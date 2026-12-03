
import { fileURLToPath as __f } from "node:url";
const __K = __f(new URL("../", import.meta.url));
const __REPO = __f(new URL("../../", import.meta.url));
// Builds kit/assets/data.js: icon SVGs and screenshot list, so the gallery works from file://.
import { readFileSync, readdirSync, writeFileSync, mkdirSync, copyFileSync } from "node:fs";
const K = __K;
mkdirSync(K + "assets", { recursive: true });
// tokens/ is a copy of Lens's real CSS: refresh it from the repo on every build so it never drifts.
for (const f of ["styles/tokens.css", "styles/motion.css", "styles/lens-cloud.css", "styles/elevation.css", "dock/finishes.css", "dock/DockFinishPreview.css", "presence/lensOrb.css"])
  copyFileSync(__REPO + "src/" + f, K + "tokens/" + f.split("/")[1]);
const ids = JSON.parse(readFileSync(__K + "tools/appids.json", "utf8"));
const apps = Object.fromEntries(ids.map((id) => [id, readFileSync(K + `icons/svg/lens-${id}.svg`, "utf8")]));
const util = {};
for (const f of readdirSync(K + "icons/utility")) {
  const s = readFileSync(K + "icons/utility/" + f, "utf8");
  util[f.replace(".svg", "")] = (s.match(/<svg[\s\S]*?>([\s\S]*)<\/svg>/) || [])[1].replace(/\s+/g, " ").trim();
}
const fsrc = readFileSync(__REPO + "src/dock/finishes.ts", "utf8");
const finishes = [...fsrc.matchAll(/\{ id: "([a-z]+)", label: "([^"]+)", family: "([a-z]+)", ink: "([a-z]+)", description: "([^"]+)"/g)].map((m) => ({ id: m[1], label: m[2], family: m[3], ink: m[4], d: m[5] }));
const edges = [...fsrc.matchAll(/\{ id: "([a-z]+)", label: "([^"]+)", description: "([^"]+)" \}/g)].map((m) => ({ id: m[1], label: m[2], d: m[3] }));
const shots = readdirSync(K + "screenshots").filter((f) => f.endsWith(".jpg")).sort();
writeFileSync(K + "assets/data.js", `window.KIT_DATA = ${JSON.stringify({ apps, util, shots, finishes, edges })};\n`);
console.log(finishes.length, edges.length, ids.length, Object.keys(util).length, shots.length);
