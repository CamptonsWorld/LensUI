// Takes the pictures out of a try-out's log (tests/e2e/buddy.mjs with PICTURES=1).
//   gh api repos/<owner>/<repo>/actions/jobs/<id>/logs > log.txt
//   node tools/e2e/pictures.mjs log.txt <folder>
// Prints the rest of the log, without the runner's times.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [log, folder = "pictures"] = process.argv.slice(2);
mkdirSync(folder, { recursive: true });
const found = new Map();
for (const raw of readFileSync(log, "utf8").split(/\r?\n/)) {
  const line = raw.replace(/^\uFEFF?\d{4}-\d\d-\d\dT[\d:.]+Z /, "");
  const m = line.match(/^\[\[picture (\S+) (\d+)\/(\d+)\]\](.*)$/);
  if (!m) {
    console.log(line);
    continue;
  }
  const [, name, n, of, data] = m;
  const parts = found.get(name) ?? Array(Number(of)).fill("");
  parts[Number(n) - 1] = data;
  found.set(name, parts);
  if (Number(n) === Number(of)) console.log(`(picture: ${name}.jpg)`);
}
for (const [name, parts] of found) {
  const data = Buffer.from(parts.join(""), "base64");
  writeFileSync(join(folder, `${name.replace(/[^\w-]/g, "_")}.${data.subarray(0, 3).toString("latin1") === "GIF" ? "gif" : "jpg"}`), data);
}
console.error(`${found.size} pictures in ${folder}`);
