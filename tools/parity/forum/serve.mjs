// The forum rig's server: the real Lens server (tools/lens-server) on an in-memory database,
// filled with sample people and topics, and the built harness on the same address.
//   bun tools/parity/forum/serve.mjs [port]      prints "ready <port>" when it is up
import { Database } from "bun:sqlite";
import { readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { handle } from "../../lens-server/src/worker.mjs";
import { sqlite } from "../../lens-server/src/core.mjs";
import { seedBoards } from "../../lens-server/src/forum.mjs";
import { makeIdentity } from "../../lens-server/testkit.mjs";

const here = import.meta.dir;
const port = Number(process.argv[2]) || 8798;
const AUD = `http://127.0.0.1:${port}`;
const NOW = Date.UTC(2026, 11, 9, 17, 0, 0);
const MIN = 60_000, HOUR = 3600_000, DAY = 24 * HOUR;

const database = new Database(":memory:");
database.exec(readFileSync(join(here, "../../lens-server/schema.sql"), "utf8"));
const db = sqlite(database);
await seedBoards(db);
const maker = await makeIdentity("Campton", NOW - 40 * DAY);
const env = { SECRET: "rig-only", AUDIENCE: AUD, MAKERS: maker.id };

const call = async (now, method, path, body, session) => {
  const headers = { "content-type": "application/json" };
  if (session) headers.authorization = `Bearer ${session}`;
  const res = await handle(new Request(AUD + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env, { db, now });
  const data = await res.json();
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${JSON.stringify(data)}`);
  return data;
};
const join_ = async (who, now) => {
  const c = await call(now, "POST", "/auth/challenge");
  const r = await call(now, "POST", "/auth/sign-in", { card: who.card, proof: await who.prove(c.audience, c.challenge, now) });
  return r.session;
};
const TONES = ["#2563eb", "#7c3aed", "#db2777", "#c2410c", "#15803d", "#0e7490"];
let tone = 0;
const person = async (name, daysAgo) => {
  const who = await makeIdentity(name, NOW - daysAgo * DAY, { kind: "color", color: TONES[tone++ % TONES.length] });
  return { who, name, session: await join_(who, NOW - daysAgo * DAY) };
};

const campton = { who: maker, name: "Campton", session: await join_(maker, NOW - 20 * DAY) };
const [rhea, mori, juno, ibby, tal, you] = await Promise.all([person("Rhea Okafor", 30), person("Mori", 22), person("Juno Park", 18), person("Ibby", 12), person("Tal Reyes", 9), person("Orion", 14)]);

let t = NOW - 8 * DAY;
const at = (step = 7 * MIN) => (t += step);
const topic = async (p, board, title, body, extra = {}) => (await call(at(3 * HOUR), "POST", "/forum/topics", { board, title, body, ...extra }, p.session)).topic;
const reply = async (p, id, body, reply_to) => (await call(at(), "POST", `/forum/topics/${id}/posts`, { body, reply_to }, p.session)).post;
const react = (p, post, kind) => call(at(MIN), "POST", `/forum/posts/${post}/react`, { kind, on: true }, p.session);

const news = await topic(campton, "news", "Lens 0.7 is close: what's in it", "Liquid glass, six desktop layouts, a setup that covers everything, and the Dock no longer flickers on wake.\n\nThe full list is in the notes. Tell us what breaks.", { tags: ["release"] });
await call(at(), "POST", `/forum/mod/topics/${news}`, { pinned: true }, campton.session);

const dock = await topic(rhea, "help", "Dock hides behind a full-screen game on the second screen", "Since yesterday the Dock stays **behind** anything full screen on my second monitor. The first screen is fine.\n\n- Windows 11 24H2\n- Two screens, 150 % and 100 %\n- Dock at the bottom, auto-hide off\n\nIs there a setting I missed?", { tags: ["dock", "displays"] });
const first = await reply(mori, dock, "Same here, but only when the game runs in *borderless* mode. Real full screen is fine.");
await reply(rhea, dock, "Borderless for me too. Good catch.", first);
const fix = await reply(campton, dock, "That's the full-screen guard reading the wrong screen. Until 0.7:\n\n1. Open **Settings › Dock & Bar**\n2. Turn on `Stay above full-screen apps`\n3. Pick the second screen under **Show on**\n\n> Is there a setting I missed?\n\nNo, it's ours. The fix is in the next build.");
await reply(juno, dock, "Worked first try. Thank you.", fix);
await reply(tal, dock, "Confirming on three screens as well.");
await call(at(), "POST", `/forum/topics/${dock}/answer`, { post: fix }, rhea.session);
for (const p of [rhea, mori, juno, tal, ibby]) await react(p, fix, "helpful");
await react(rhea, fix, "thanks");
await react(juno, first, "same");

const poll = await topic(juno, "ideas", "Should the Bar show the weather by default?", "I keep turning it on for every new desk. Curious what everyone else does.", { tags: ["bar"], poll: { question: "Weather on the Bar from the start?", choices: ["Yes, on by default", "Offer it in setup", "No, keep the Bar quiet"], days: 14 } });
await call(at(), "POST", `/forum/topics/${poll}/vote`, { choice: 1 }, rhea.session);
await call(at(), "POST", `/forum/topics/${poll}/vote`, { choice: 1 }, mori.session);
await call(at(), "POST", `/forum/topics/${poll}/vote`, { choice: 0 }, tal.session);
await call(at(), "POST", `/forum/topics/${poll}/vote`, { choice: 2 }, ibby.session);
await reply(ibby, poll, "Quiet by default, please. Setup already offers it.");

const desk = await topic(ibby, "desks", "My desk: Bevel 95 with the Linux panel layout", "Old-school buttons, new-school everything else. The look file is in the Themes board if you want it.", { tags: ["showcase"] });
await reply(tal, desk, "The caption buttons really sell it.");
const theme = await topic(tal, "themes", "Paper Lantern: a warm light look for long days", "Cream paper, ink text, one soft red for what's on. Works with Liquid and with matte.\n\nDrop the `.lenstheme` on the Dock to try it; Undo puts your own look back.", { tags: ["light", "lenstheme"] });
await reply(rhea, theme, "The contrast is lovely. Using it at work now.");
await reply(you, theme, "Does it carry a chat look too?");
const mine = await topic(you, "help", "Can Lens Music follow the screen I'm on?", "The music pill stays on screen one. I'd like it to move with the window I'm using.", { tags: ["music"] });
const ans = await reply(mori, mine, "@Orion not yet, but **Settings › Music › Show on** lets you pin it to any one screen.");
await topic(mori, "plugins", "A plugin that turns the Shelf into a clipboard ring", "Early, but it works: every copy lands on the Shelf, newest first. Source and notes inside.", { tags: ["shelf"] });
await topic(rhea, "browser", "Lens Browser: tabs as apps is the best idea in here", "Pinned my mail and calendar as apps. They finally feel like programs, not tabs.");
await topic(juno, "help", "Night colours don't switch back in the morning", "Stays warm until I toggle it by hand. Location is off, schedule is 21:00 to 07:00.", { tags: ["colour"] });
await topic(tal, "lounge", "What's on your second screen right now?", "Mine: the Monitor app and a very long playlist.");
await react(you, ans, "thanks");
await call(NOW - 20 * MIN, "POST", `/forum/topics/${dock}/follow`, { level: "all" }, you.session);
await call(NOW - 20 * MIN, "POST", `/forum/topics/${theme}/save`, { on: true }, you.session);
await reply(campton, mine, "Following the active screen is on the list for after 0.7.");

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
Bun.serve({
  port,
  hostname: "127.0.0.1",
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/__rig") return Response.json({ session: you.session, me: { name: "Orion", picture: { kind: "color", color: "#0e7490" }, short: (await call(NOW, "GET", "/auth/me", undefined, you.session)).member.short }, now: NOW, topics: { dock, poll, mine } });
    if (url.pathname.startsWith("/out/")) {
      const file = join(here, normalize(url.pathname));
      if (!file.startsWith(join(here, "out"))) return new Response(null, { status: 403 });
      try {
        return new Response(readFileSync(file), { headers: { "content-type": TYPES[extname(file)] ?? "application/octet-stream" } });
      } catch {
        return new Response(null, { status: 404 });
      }
    }
    return handle(request, env, { db, now: NOW });
  },
});
console.log(`ready ${port}`);
