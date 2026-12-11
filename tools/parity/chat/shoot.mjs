// Screenshots the Lens Chat gallery and, when the reference shots are on hand, lays each one at
// half opacity over Lens's version of the same layout (docs/plans/lens-chat.md §4.2).
// Run after `node tools/parity/chat/build.mjs`.
// Env: PARITY_PRESETS, CHAT_REFS (folder with ref1.png…ref6.png; default project files), SHOT_SCALE.
import { createServer } from "node:http";
import { readFile, mkdir, access } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "out");
const shots = join(here, "shots");
await mkdir(shots, { recursive: true });
const refs = process.env.CHAT_REFS || "/mnt/project-files/lens-chat/refs";
const pw = await import(process.env.ROBUST_PLAYWRIGHT || "playwright");
const chromium = pw.chromium ?? pw.default.chromium;
const PRESETS = (process.env.PARITY_PRESETS || "obsidian,alabaster-daylight").split(",");
const SCENES = ["split", "convo", "audio", "group", "emoji", "stickers", "rec", "magic", "info", "menu", "thread", "reply", "list", "about", "avatars", "look", "look-paper", "look-terminal", "look-colour", "look-more", "look-fade"];
/** Reference crops (ref file, x, y, w, h in its pixels) for the scenes that copy a layout. */
const OVERLAYS = {
  split: ["ref4.png", 30, 176, 444, 327],
  convo: ["ref1.png", 338, 14, 256, 493],
  group: ["ref3.png", 50, 18, 240, 470],
};
const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png" };
const srv = createServer(async (q, r) => {
  const path = decodeURIComponent(new URL(q.url, "http://x").pathname);
  const p = normalize(path).replace(/^([/\\])+/, "");
  const file = p.startsWith("refs/") ? join(refs, p.slice(5)) : p.startsWith("shots/") ? join(shots, p.slice(6)) : join(out, p);
  try {
    r.writeHead(200, { "content-type": T[extname(p)] || "application/octet-stream" }).end(await readFile(file));
  } catch {
    r.writeHead(404).end();
  }
});
await new Promise((r) => srv.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${srv.address().port}`;
const browser = await chromium.launch();
const scale = Number(process.env.SHOT_SCALE || 1);
let failed = 0;
const haveRefs = await access(join(refs, "ref1.png")).then(() => true, () => false);
for (const preset of PRESETS) {
  for (const scene of SCENES) {
    const pg = await browser.newPage({ viewport: { width: 900, height: 900 }, deviceScaleFactor: scale });
    await pg.emulateMedia({ reducedMotion: "reduce" });
    const errors = [];
    pg.on("pageerror", (e) => errors.push(e.message));
    await pg.goto(`${base}/harness.html?scene=${scene}&preset=${preset}`);
    await pg.waitForTimeout(400);
    errors.push(...(await pg.evaluate(() => {
      const bad = [];
      const frame = document.querySelector("#frame");
      if (!frame) return ["no frame"];
      const fr = frame.getBoundingClientRect();
      for (const el of frame.querySelectorAll(".lc-row, .lc-bubble, .lc-compose, .lc-head, .lc-pop")) {
        const r = el.getBoundingClientRect();
        if (r.width && (r.right > fr.right + 1 || r.left < fr.left - 1)) bad.push(`overflow: ${el.className}`);
      }
      return bad.slice(0, 5);
    })));
    const file = `${preset}-${scene}.png`;
    await pg.locator("#frame").screenshot({ path: join(shots, file) });
    console.log(`${errors.length ? "FAIL" : "ok  "} ${preset} ${scene}${errors.length ? " " + errors.join(" | ") : ""}`);
    if (errors.length) failed++;
    const ov = OVERLAYS[scene];
    if (ov && haveRefs && preset === "obsidian") {
      const box = await pg.locator("#frame").boundingBox();
      const [ref, x, y, w, h] = ov;
      const kx = box.width / w, ky = box.height / h;
      const dims = await refSize(ref);
      await pg.setContent(`<body style="margin:0;background:#000"><div style="position:relative;width:${box.width * 3}px;height:${box.height}px;display:flex">
        <img src="${base}/shots/${file}" style="width:${box.width}px;height:${box.height}px">
        <div style="width:${box.width}px;height:${box.height}px;background:url(${base}/refs/${ref}) ${-x * kx}px ${-y * ky}px / ${dims[0] * kx}px ${dims[1] * ky}px no-repeat"></div>
        <div style="position:relative;width:${box.width}px;height:${box.height}px">
          <img src="${base}/shots/${file}" style="position:absolute;inset:0;width:100%;height:100%">
          <div style="position:absolute;inset:0;opacity:.5;background:url(${base}/refs/${ref}) ${-x * kx}px ${-y * ky}px / ${dims[0] * kx}px ${dims[1] * ky}px no-repeat"></div>
        </div></div></body>`);
      await pg.waitForTimeout(300);
      await pg.setViewportSize({ width: Math.ceil(box.width * 3), height: Math.ceil(box.height) });
      await pg.screenshot({ path: join(shots, `overlay-${scene}.png`) });
      console.log(`     overlay ${scene} (Lens · reference · both at 50 %)`);
    }
    await pg.close();
  }
}
async function refSize(ref) {
  const b = await readFile(join(refs, ref));
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}
await browser.close();
srv.close();
process.exit(failed ? 1 : 0);
