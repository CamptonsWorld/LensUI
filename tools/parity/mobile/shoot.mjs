// Screenshots of the Lens Mobile phone page (src-tauri/src/mobile/page) with a fake PC on the
// other end of the WebSocket that speaks the real sealed protocol (seal.js).
//   ROBUST_PLAYWRIGHT=/opt/node22/lib/node_modules/playwright/index.mjs node tools/parity/mobile/shoot.mjs [outdir]
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../..");
const pageDir = path.join(root, "src-tauri/src/mobile/page");
const out = path.resolve(process.argv[2] || path.join(here, "shots"));
fs.mkdirSync(out, { recursive: true });
const pwPath = process.env.ROBUST_PLAYWRIGHT;
const { chromium } = pwPath ? await import(pathToFileURL(pwPath).href) : createRequire(import.meta.url)("playwright");

// A shared Buddy as Lens hands it to the phone: "lensbuddy:" and base64url of its name and look.
const BUDDY =
  "lensbuddy:" +
  Buffer.from(JSON.stringify({ lensBuddy: 1, name: "Juno", style: { who: "iris", material: "glass", palette: "lens", eyes: "pill", lashes: true, hair: "waves", wear: { head: "headphones", face: "none", neck: "scarf", back: "none", hand: "none" }, wearColour: { head: "snow", neck: "gold" } } })).toString("base64url");
const KEY = "A".repeat(43);
const ID = "0123456789abcdef";
const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml" };

// Runs in the page before its scripts: a WebSocket that answers like Lens does.
const fakePc = (scenario) => {
  const tile = (glyph, bg) =>
    "data:image/svg+xml;base64," +
    btoa(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="11" fill="${bg}"/><text x="24" y="31" font-size="20" text-anchor="middle" fill="#fff" font-family="Arial">${glyph}</text></svg>`);
  const apps = [
    ["Edge", "e", "#0b7bd6", true], ["Files", "F", "#d39b22", true], ["Spotify", "S", "#1db954", true], ["VS Code", "VS", "#2a7bd1", false],
    ["Discord", "D", "#5865f2", false], ["Steam", "St", "#1b2838", false], ["Lens Browser", "L", "#18181b", true], ["Notes", "N", "#18181b", false],
  ].map(([name, g, bg, running], i) => ({ id: "a" + i, name, icon: tile(g, bg), running }));
  const windows = [
    { id: "w1", app: "Spotify", title: "Harbour Lights - Neon Coast", icon: apps[2].icon, front: false },
    { id: "w2", app: "Lens Browser", title: "Lens - a calm desktop for Windows", icon: apps[6].icon, front: true },
    { id: "w3", app: "Files", title: "Downloads", icon: apps[1].icon, front: false },
  ];
  const art = "data:image/svg+xml;base64," + btoa(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0f172a"/><stop offset=".55" stop-color="#7c3aed"/><stop offset="1" stop-color="#f472b6"/></linearGradient></defs><rect width="300" height="300" fill="url(#g)"/><circle cx="210" cy="96" r="44" fill="#fde68a" opacity=".9"/><path d="M0 230 L70 170 L130 210 L200 150 L300 220 L300 300 L0 300Z" fill="#0b1020" opacity=".85"/></svg>`);
  const NativeWS = window.WebSocket;
  class FakeWS {
    constructor(url) {
      this.readyState = 0;
      this.ctr = 0;
      this.binaryType = "arraybuffer";
      // Like Lens: a key for this connection from the stored key, the challenge and the page's n=.
      const n = /[?&]n=([0-9a-f]{32})/.exec(String(url || ""));
      this.aad = new Uint8Array(16).fill(9);
      this.key = window.LensSeal.sessionKey(window.LensSeal.fromB64url("A".repeat(43)), this.aad, window.LensSeal.fromHex(n ? n[1] : "00".repeat(16)));
      setTimeout(() => {
        this.readyState = 1;
        this.onmessage?.({ data: JSON.stringify({ t: "challenge", c: "09".repeat(16), pc: "CAMPTOP" }) });
      }, 30);
    }
    push(obj) {
      const key = this.key;
      const f = window.LensSeal.frame(key, 1, this.ctr++, new TextEncoder().encode(JSON.stringify(obj)), this.aad);
      this.onmessage?.({ data: f.buffer });
    }
    send(bytes) {
      const key = this.key;
      const got = window.LensSeal.unframe(key, 0, new Uint8Array(bytes), this.aad);
      const m = JSON.parse(new TextDecoder().decode(got.plain));
      (window.__sent ||= []).push(m);
      if (m.t === "hello") {
        // A PC whose Lens has a Buddy names it in the welcome (an empty line means "as it comes").
        this.push({ t: "welcome", pc: "CAMPTOP", level: scenario.level || "full", apps, ...(typeof scenario.buddy === "string" ? { buddy: scenario.buddy } : {}) });
        this.push({ t: "now", title: "Harbour Lights", artist: "Neon Coast", app: "Spotify", playing: true, positionMs: 83000, durationMs: 214000, volume: 62 });
        this.push({ t: "art", url: art });
        this.push({ t: "windows", list: windows });
      }
      if (m.t === "list") this.push({ t: "windows", list: windows });
      if (m.t === "agents") {
        const now = Date.now();
        this.push({
          t: "agents",
          waiting: [{ id: "q1", client: "Claude", at: now - 20000, text: "Move 14 screenshots from Desktop into Pictures\\Screenshots.", held: !!scenario.paused }],
          apps: ["Claude Desktop"],
          paused: !!scenario.paused,
          running: [{ id: "r1", goal: "Sum up this week's downloads" }],
          recent: [
            { client: "TribeCode", tool: "open_app", outcome: "approved", ts: now - 300000 },
            { client: "ai", tool: "snap_window", outcome: "ok", ts: now - 1500000 },
            { client: "Claude", tool: "close_window", outcome: "declined", ok: false, ts: now - 3600000 },
          ],
        });
      }
    }
    close() {}
  }
  window.WebSocket = FakeWS;
  window.__NativeWS = NativeWS;
};

const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const shots = [
  { name: "01-trackpad", tab: "pad", toured: true },
  { name: "02-tour", tab: "pad", toured: false },
  { name: "03-keys", tab: "keys", toured: true },
  { name: "04-media", tab: "media", toured: true },
  { name: "05-slides", tab: "media", toured: true, slides: true },
  { name: "06-apps", tab: "apps", toured: true },
  { name: "07-play", tab: "play", toured: true },
  { name: "08-controller", tab: "play", toured: true, controller: true },
  { name: "09-pairing", tab: "pad", unpaired: true },
  { name: "10-settings", tab: "pad", toured: true, sheet: true },
  { name: "11-limited", tab: "pad", toured: true, level: "remote" },
  { name: "12-desk", tab: "desk", toured: true },
  { name: "13-chat", tab: "chat", toured: true },
  { name: "14-agents", tab: "agents", toured: true },
  { name: "14b-agents-paused", tab: "agents", toured: true, paused: true },
  // Lens Buddy at the top of the chat, in a build that has it: Iris, dressed, as the PC shared her.
  { name: "15-chat-buddy", tab: "chat", toured: true, buddy: BUDDY, ask: "Tidy my windows." },
  // The gear's Light look, on the busiest tabs.
  { name: "16-light-media", tab: "media", toured: true, look: "light" },
  { name: "17-light-apps", tab: "apps", toured: true, look: "light" },
  { name: "18-light-keys", tab: "keys", toured: true, look: "light" },
  { name: "19-light-settings", tab: "pad", toured: true, look: "light", sheet: true },
];
for (const s of shots) {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.route("http://192.168.1.20:43121/**", (route) => {
    const u = new URL(route.request().url());
    const f = u.pathname === "/" ? "index.html" : u.pathname.slice(1);
    const p = path.join(pageDir, f);
    if (!fs.existsSync(p)) return route.fulfill({ status: 404, body: "" });
    route.fulfill({ status: 200, contentType: types[path.extname(p)] || "application/octet-stream", body: fs.readFileSync(p) });
  });
  await page.addInitScript(fakePc, { level: s.level, buddy: s.buddy, paused: s.paused });
  await page.addInitScript((p) => localStorage.setItem("lens.mobile.prefs", JSON.stringify(p)), s.look ? { toured: !!s.toured, look: s.look } : { toured: !!s.toured });
  await page.goto("http://192.168.1.20:43121/" + (s.unpaired ? "" : `#p=${ID}.${KEY}`));
  await page.waitForTimeout(250);
  if (!s.unpaired) await page.evaluate((t) => window.__lensMobile.setTab(t), s.tab);
  if (s.slides) await page.click('[data-seg="slides"]');
  if (s.controller) await page.evaluate(() => window.__lensMobile.showController("stars"));
  if (s.sheet) await page.evaluate(() => window.__lensMobile.openSheet());
  if (s.tab === "keys") await page.fill("#type", "See you at 7 ");
  if (s.ask) {
    await page.fill("#chatin", s.ask);
    await page.click("#chatsend");
    await page.waitForTimeout(2200);
  }
  await page.waitForTimeout(450);
  await page.screenshot({ path: path.join(out, s.name + ".png") });
  await ctx.close();
}
await browser.close();
console.log("wrote", shots.length, "shots to", out);
