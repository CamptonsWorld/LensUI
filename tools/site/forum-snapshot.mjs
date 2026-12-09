// Takes the website's forum preview: asks the real Lens server (tools/lens-server), filled with the
// forum rig's sample topics (tools/parity/forum/seed.mjs), everything a signed-out reader can ask
// for, and keeps the answers in tools/site/content/forum-snapshot.json. The site's forum page
// (live/surfaces/forum.tsx) reads from that file, so the page works with no server anywhere.
//   bun tools/site/forum-snapshot.mjs
// Run it again whenever the forum's routes, the sample topics or what a topic carries change.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { seed } from "../parity/forum/seed.mjs";

export const AUD = "https://forum.preview.invalid";
const rig = await seed(AUD);
const answers = {};
const get = async (path) => {
  const res = await rig.fetch(new Request(AUD + path, { headers: { accept: "application/json" } }));
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return (answers[path] = await res.json());
};
/** Query keys in a-z order: the preview page sorts the app's own query the same way before it looks one up. */
const list = (q) => "/forum/topics" + (Object.keys(q).length ? "?" + Object.keys(q).sort().map((k) => `${k}=${encodeURIComponent(q[k])}`).join("&") : "");

const boards = await get("/forum/boards");
const all = await get(list({}));
const SORTS = ["latest", "top", "new"];
for (const sort of SORTS) {
  await get(list({ sort }));
  await get(list({ sort, view: "unanswered" }));
  for (const b of boards) await get(list({ board: b.id, sort }));
}
const people = new Set();
for (const t of all.topics) {
  const page = await get(`/forum/topics/${t.id}`);
  for (const p of page.posts) people.add(p.author);
}
for (const id of people) await get(`/forum/members/${encodeURIComponent(id)}`);

const file = join(import.meta.dir, "content/forum-snapshot.json");
writeFileSync(file, JSON.stringify({ note: "Made by tools/site/forum-snapshot.mjs from the forum rig's sample topics. Not real people or posts.", now: rig.NOW, answers }, null, 1) + "\n");
console.log(`[site] forum preview: ${Object.keys(answers).length} answers, ${all.topics.length} topics → ${file}`);
process.exit(0);
