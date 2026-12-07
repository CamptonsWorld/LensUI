// Lens Browser against Chrome, head to head, on one PC (docs/BENCHMARKS.md, "Against Chrome").
//
// What it measures, the same way in both browsers, over the Chrome DevTools protocol:
//   speed        per site: TTFB (responseStart), FCP, LCP, DOMContentLoaded, load, CLS, and the
//                wall time from "go" to the load event. Cold (HTTP cache off for the page) and warm
//                (cache on, second visit). Runs alternate Chrome/Lens/Lens/Chrome so network drift
//                hits both equally. Medians per site; the geometric mean of Lens/Chrome ratios
//                across sites is the headline.
//   fidelity     the same pages at the same size (1280x800, scale 1) screenshotted in both; the
//                share of pixels that differ (pixelmatch, threshold 0.1). Ads that Lens blocks show
//                up here, so the stable pages are the honest check.
//   features     web platform features both engines report (codecs, DRM, WebGPU, WebAuthn…).
//   back/forward whether Back restores the page from the back/forward cache (bfcache: the page
//                comes back as it was, no reload) and how long Back takes, on a local page and on
//                Wikipedia. Anything in Lens that stops pages entering the cache shows up here,
//                with the engine's own reasons (notRestoredReasons).
//
// Lens's own extra cost before a page starts (creating a tab's webview) is not visible to the
// page; Lens logs it as "browser: tab … webview ready in N ms" in %APPDATA%\LensUI\logs\lens.log.
//
// How to run (Windows, Lens and Chrome installed):
//   1. Quit Lens. Start it with a DevTools port on Lens Browser's pages:
//        set LENS_BENCH_CDP=9340 && "%LOCALAPPDATA%\Lens UI\lens-ui.exe"
//      Open Lens Browser and leave one tab open on any page (the test drives that tab).
//   2. In a folder outside the repo: npm i --no-save playwright-core pngjs pixelmatch
//      then: node <repo>\tools\perf\vs-chrome.mjs   (NODE_PATH=<that folder>\node_modules)
//   Options (env): VS_RUNS (default 5), VS_SITES (comma list), VS_OUT (folder), CHROME (path).
//
// Lens's cookies and sign-ins are never touched: the test only turns the page's HTTP cache off
// for cold runs (Network.setCacheDisabled), it never clears anything.
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(join(process.env.NODE_PATH || process.cwd(), "x.js"));
const need = (m) => {
  try {
    return require(m);
  } catch {
    console.error(`Missing ${m}. Run: npm i --no-save playwright-core pngjs pixelmatch (and set NODE_PATH).`);
    process.exit(2);
  }
};
const { chromium } = need("playwright-core");
const { PNG } = need("pngjs");
const pixelmatchMod = need("pixelmatch");
const pixelmatch = pixelmatchMod.default || pixelmatchMod;

const RUNS = Number(process.env.VS_RUNS || 5);
const LENS_CDP = `http://127.0.0.1:${process.env.LENS_BENCH_CDP || 9340}`;
const CHROME_PORT = 9341;
const OUT = resolve(process.env.VS_OUT || join(import.meta.dirname, "out"));
const SITES = (process.env.VS_SITES ||
  [
    "https://en.wikipedia.org/wiki/Web_browser",
    "https://developer.mozilla.org/en-US/docs/Web/HTML",
    "https://github.com/",
    "https://www.youtube.com/",
    "https://www.reddit.com/",
    "https://www.bbc.com/news",
    "https://www.amazon.com/",
    "https://www.google.com/search?q=weather",
  ].join(",")).split(",").map((s) => s.trim()).filter(Boolean);
// Pages whose pixels don't change between two loads a minute apart.
const STABLE = ["LOCAL", "https://en.wikipedia.org/wiki/Web_browser", "https://developer.mozilla.org/en-US/docs/Web/HTML"];

export const median = (xs) => {
  const s = xs.filter((x) => typeof x === "number" && Number.isFinite(x)).sort((a, b) => a - b);
  if (!s.length) return null;
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
export const geomean = (xs) => {
  const s = xs.filter((x) => x > 0 && Number.isFinite(x));
  return s.length ? Math.exp(s.reduce((a, x) => a + Math.log(x), 0) / s.length) : null;
};

/** A fixed local page (text, an image, a font stack): the network-free control. */
function localPage() {
  const p = "The harbour came alive at dawn; boats rose on the tide while gulls argued over the nets. ".repeat(6);
  const svg = encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="200"><rect width="640" height="200" fill="#2a2a33"/><circle cx="320" cy="100" r="70" fill="#8a7cff"/></svg>');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Lens vs Chrome</title><style>body{font:16px/1.5 system-ui,sans-serif;margin:32px;max-width:760px}h1{font-size:28px}</style></head><body><h1>Same bytes, two browsers</h1><img src="data:image/svg+xml,${svg}" width="640" height="200" alt="">${Array.from({ length: 10 }, (_, i) => `<h2>Section ${i + 1}</h2><p>${p}</p>`).join("")}</body></html>`;
}
function serveLocal() {
  // "/bf…" pages may enter the back/forward cache ("no-store" keeps a page out of it in Chrome).
  const server = createServer((q, res) => res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": q.url.startsWith("/bf") ? "no-cache" : "no-store" }).end(localPage()));
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => ok({ url: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() })));
}

// Read after the load event plus a settle, inside the page. LCP and CLS come from buffered
// observers, the same entries Chrome's Web Vitals library reads.
const METRICS = `new Promise((done) => {
  const n = performance.getEntriesByType("navigation")[0] || {};
  const fcp = (performance.getEntriesByName("first-contentful-paint")[0] || {}).startTime ?? null;
  let lcp = null, cls = 0;
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) lcp = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true }); } catch {}
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) cls += e.value; }).observe({ type: "layout-shift", buffered: true }); } catch {}
  setTimeout(() => {
    const res = performance.getEntriesByType("resource");
    done({ ttfb: n.responseStart ?? null, dcl: n.domContentLoadedEventEnd ?? null, load: n.loadEventEnd ?? null, fcp, lcp, cls: Math.round(cls * 1000) / 1000,
      requests: res.length + 1, kb: Math.round((res.reduce((a, r) => a + (r.transferSize || 0), 0) + (n.transferSize || 0)) / 1024) });
  }, 50);
})`;

const FEATURES = `(async () => {
  const v = document.createElement("video"), a = document.createElement("audio");
  const drm = async (ks) => { try { await navigator.requestMediaKeySystemAccess(ks, [{ initDataTypes: ["cenc"], videoCapabilities: [{ contentType: 'video/mp4; codecs="avc1.42E01E"' }] }]); return true; } catch { return false; } };
  let webgpu = false; try { webgpu = !!(navigator.gpu && await navigator.gpu.requestAdapter()); } catch {}
  return {
    "H.264": !!v.canPlayType('video/mp4; codecs="avc1.42E01E"'), "HEVC": !!v.canPlayType('video/mp4; codecs="hvc1.1.6.L93.B0"'),
    "VP9": !!v.canPlayType('video/webm; codecs="vp9"'), "AV1": !!v.canPlayType('video/mp4; codecs="av01.0.05M.08"'),
    "AAC": !!a.canPlayType('audio/mp4; codecs="mp4a.40.2"'), "Opus": !!a.canPlayType('audio/webm; codecs="opus"'),
    "Widevine DRM (Netflix, Spotify, Disney+)": await drm("com.widevine.alpha"), "PlayReady DRM": await drm("com.microsoft.playready.recommendation"),
    "WebGL 2": !!document.createElement("canvas").getContext("webgl2"), "WebGPU": webgpu, "WebCodecs": "VideoDecoder" in window,
    "WebAssembly": typeof WebAssembly === "object", "Service workers": "serviceWorker" in navigator, "Notifications": "Notification" in window,
    "WebAuthn / passkeys": "PublicKeyCredential" in window, "Payment Request": "PaymentRequest" in window, "Picture in picture": "pictureInPictureEnabled" in document,
    "Fullscreen": !!document.fullscreenEnabled, "Screen capture": !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia),
    "File System Access": "showOpenFilePicker" in window, "WebUSB": "usb" in navigator, "WebHID": "hid" in navigator, "Web Serial": "serial" in navigator,
    "Web Bluetooth": "bluetooth" in navigator, "Speech recognition": "webkitSpeechRecognition" in window || "SpeechRecognition" in window,
    "Speech synthesis": "speechSynthesis" in window, "Gamepad": "getGamepads" in navigator, "WebXR": "xr" in navigator, "Web Share": "share" in navigator,
    "Clipboard": !!(navigator.clipboard && navigator.clipboard.writeText), "Web Locks": "locks" in navigator, "IndexedDB": "indexedDB" in window,
    "View transitions": "startViewTransition" in document, "Popover": HTMLElement.prototype.hasOwnProperty("popover"),
  };
})()`;

function findChrome() {
  const c = [process.env.CHROME, join(process.env.PROGRAMFILES || "C:\\Program Files", "Google\\Chrome\\Application\\chrome.exe"), join(process.env["PROGRAMFILES(X86)"] || "C:\\Program Files (x86)", "Google\\Chrome\\Application\\chrome.exe"), join(process.env.LOCALAPPDATA || "", "Google\\Chrome\\Application\\chrome.exe")];
  return c.find((p) => p && existsSync(p));
}

async function waitFor(url, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      if ((await fetch(`${url}/json/version`)).ok) return true;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

async function visit(b, url, cold) {
  await b.cdp.send("Network.setCacheDisabled", { cacheDisabled: cold });
  const t0 = performance.now();
  let error = null;
  try {
    await b.page.goto(url, { waitUntil: "load", timeout: 45000 });
  } catch (e) {
    error = String(e.message || e).split("\n")[0];
  }
  const wall = performance.now() - t0;
  // A failed load would report the engine's error page: count it as a failure, not a time.
  if (error) return { wall: null, error };
  await b.page.waitForTimeout(1500);
  const m = await b.page.evaluate(METRICS).catch(() => ({}));
  return { ...m, wall: Math.round(wall), error };
}

// Back/forward: open `from`, mark the page, go to `to`, press Back. A page restored from the
// back/forward cache still has the mark (its memory was kept); a reloaded one doesn't.
async function backForward(b, from, to) {
  try {
    await b.page.goto(from, { waitUntil: "load", timeout: 45000 });
    await b.page.evaluate("window.__vsMark = 1");
    await b.page.goto(to, { waitUntil: "load", timeout: 45000 });
    const t0 = performance.now();
    await b.page.goBack({ waitUntil: "load", timeout: 45000 });
    const backMs = Math.round(performance.now() - t0);
    const r = await b.page.evaluate(`(() => {
      const n = performance.getEntriesByType("navigation")[0] || {};
      const why = n.notRestoredReasons ? JSON.stringify(n.notRestoredReasons.reasons || []) : null;
      return { restored: window.__vsMark === 1, why };
    })()`);
    return { ...r, backMs };
  } catch (e) {
    return { restored: null, backMs: null, why: String(e.message || e).split("\n")[0] };
  }
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const chromePath = findChrome();
  if (!chromePath) throw new Error("Chrome wasn't found. Set CHROME to chrome.exe.");
  if (!(await waitFor(LENS_CDP, 3000))) throw new Error(`Lens isn't answering on ${LENS_CDP}. Start Lens with LENS_BENCH_CDP=9340 and open Lens Browser with one tab.`);
  const profile = mkdtempSync(join(tmpdir(), "vs-chrome-"));
  const chromeProc = spawn(chromePath, [`--remote-debugging-port=${CHROME_PORT}`, `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--window-size=1280,860", "about:blank"], { stdio: "ignore" });
  const local = await serveLocal();
  try {
    if (!(await waitFor(`http://127.0.0.1:${CHROME_PORT}`, 15000))) throw new Error("Chrome didn't open its DevTools port.");
    const open = async (name, url) => {
      const browser = await chromium.connectOverCDP(url);
      const ctx = browser.contexts()[0];
      const page = ctx.pages().find((p) => /^https?:/.test(p.url())) || ctx.pages()[0];
      if (!page) throw new Error(`${name} has no page open.`);
      return { name, browser, page, cdp: await ctx.newCDPSession(page) };
    };
    const chrome = await open("Chrome", `http://127.0.0.1:${CHROME_PORT}`);
    const lens = await open("Lens", LENS_CDP);
    const versions = {
      Chrome: (await (await fetch(`http://127.0.0.1:${CHROME_PORT}/json/version`)).json()).Browser,
      Lens: (await (await fetch(`${LENS_CDP}/json/version`)).json()).Browser,
    };
    console.log(`Chrome ${versions.Chrome} · Lens (WebView2) ${versions.Lens} · ${RUNS} runs per site`);

    // ---- speed ----
    const sites = [local.url, ...SITES];
    const raw = {};
    for (const url of sites) {
      raw[url] = { Chrome: { cold: [], warm: [] }, Lens: { cold: [], warm: [] } };
      for (let i = 0; i < RUNS; i++) {
        const order = i % 2 ? [lens, chrome] : [chrome, lens];
        for (const b of order) {
          raw[url][b.name].cold.push(await visit(b, url, true));
          raw[url][b.name].warm.push(await visit(b, url, false));
        }
      }
      const s = (b, k) => median(raw[url][b].cold.map((r) => r[k]));
      console.log(`${url.slice(0, 48).padEnd(48)} cold LCP Chrome ${s("Chrome", "lcp")?.toFixed(0)} ms · Lens ${s("Lens", "lcp")?.toFixed(0)} ms`);
    }
    const KEYS = ["ttfb", "fcp", "lcp", "dcl", "load", "wall", "cls", "requests", "kb"];
    const summary = {};
    for (const phase of ["cold", "warm"]) {
      summary[phase] = { perSite: {}, geomeanRatio: {} };
      for (const url of sites) {
        summary[phase].perSite[url] = {};
        for (const b of ["Chrome", "Lens"]) {
          const runs = raw[url][b][phase];
          summary[phase].perSite[url][b] = Object.fromEntries(KEYS.map((k) => [k, median(runs.map((r) => r[k]))]));
          summary[phase].perSite[url][b].errors = runs.filter((r) => r.error).length;
        }
      }
      for (const k of KEYS.filter((k) => k !== "cls")) {
        summary[phase].geomeanRatio[k] = geomean(sites.map((u) => {
          const c = summary[phase].perSite[u].Chrome[k], l = summary[phase].perSite[u].Lens[k];
          return c > 0 && l > 0 ? l / c : null;
        }));
      }
    }

    // ---- fidelity ----
    const fidelity = {};
    for (const u of STABLE) {
      const url = u === "LOCAL" ? local.url : u;
      const shots = {};
      for (const b of [chrome, lens]) {
        await b.cdp.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
        await b.page.goto(url, { waitUntil: "load", timeout: 45000 }).catch(() => {});
        await b.page.waitForTimeout(2000);
        shots[b.name] = PNG.sync.read(await b.page.screenshot({ type: "png" }));
        await b.cdp.send("Emulation.clearDeviceMetricsOverride");
      }
      const { Chrome: A, Lens: B } = shots;
      const w = Math.min(A.width, B.width), h = Math.min(A.height, B.height);
      const crop = (img) => {
        const o = new PNG({ width: w, height: h });
        PNG.bitblt(img, o, 0, 0, w, h, 0, 0);
        return o;
      };
      const a = crop(A), b2 = crop(B), diff = new PNG({ width: w, height: h });
      const n = pixelmatch(a.data, b2.data, diff.data, w, h, { threshold: 0.1 });
      const name = u === "LOCAL" ? "local" : new URL(u).hostname;
      writeFileSync(join(OUT, `fidelity-${name}-chrome.png`), PNG.sync.write(a));
      writeFileSync(join(OUT, `fidelity-${name}-lens.png`), PNG.sync.write(b2));
      writeFileSync(join(OUT, `fidelity-${name}-diff.png`), PNG.sync.write(diff));
      fidelity[u === "LOCAL" ? "local page" : u] = { size: `${w}x${h}`, differentPct: Math.round((n / (w * h)) * 10000) / 100 };
    }

    // ---- features ----
    await chrome.page.goto(local.url);
    await lens.page.goto(local.url);
    const fc = await chrome.page.evaluate(FEATURES), fl = await lens.page.evaluate(FEATURES);
    const features = Object.keys(fc).map((k) => ({ feature: k, Chrome: fc[k], Lens: fl[k] }));

    // ---- back/forward ----
    const bf = {};
    for (const [name, from, to] of [["local page", `${local.url}bf1`, `${local.url}bf2`], ["wikipedia.org", "https://en.wikipedia.org/wiki/Web_browser", "https://en.wikipedia.org/wiki/Web_page"]]) {
      bf[name] = { Chrome: await backForward(chrome, from, to), Lens: await backForward(lens, from, to) };
    }

    const report = { when: new Date().toISOString(), runs: RUNS, versions, summary, fidelity, features, backForward: bf, raw };
    const stamp = report.when.slice(0, 16).replace(/[:T]/g, "-");
    writeFileSync(join(OUT, `vs-chrome-${stamp}.json`), JSON.stringify(report, null, 2));
    writeFileSync(join(OUT, `vs-chrome-${stamp}.md`), markdown(report));
    console.log(`\n${markdown(report)}\nSaved to ${OUT}`);
    await chrome.browser.close().catch(() => {});
    // Disconnect from Lens without closing its page.
    await lens.cdp.detach().catch(() => {});
  } finally {
    local.close();
    chromeProc.kill();
  }
  process.exit(0);
}

const fmt = (x, k) => (x == null ? "–" : k === "cls" ? x.toFixed(3) : k === "requests" || k === "kb" ? String(Math.round(x)) : `${Math.round(x)}`);
export function markdown(r) {
  const L = [`# Lens Browser vs Chrome, ${r.when.slice(0, 10)}`, "", `Chrome ${r.versions.Chrome}; Lens on WebView2 ${r.versions.Lens}; ${r.runs} runs per site, medians. Ratio below 1.00 means Lens is faster.`, ""];
  for (const phase of ["cold", "warm"]) {
    const g = r.summary[phase].geomeanRatio;
    L.push(`## ${phase === "cold" ? "Cold (no HTTP cache)" : "Warm (second visit)"}`, "", `Geometric mean, Lens ÷ Chrome: TTFB ${g.ttfb?.toFixed(2)} · FCP ${g.fcp?.toFixed(2)} · LCP ${g.lcp?.toFixed(2)} · load ${g.load?.toFixed(2)} · go→load ${g.wall?.toFixed(2)} · requests ${g.requests?.toFixed(2)} · KB ${g.kb?.toFixed(2)}`, "");
    L.push("| Site | TTFB C / L | FCP C / L | LCP C / L | Load C / L | CLS C / L | Requests C / L |", "|---|---:|---:|---:|---:|---:|---:|");
    for (const [u, s] of Object.entries(r.summary[phase].perSite)) {
      const c = s.Chrome, l = s.Lens;
      const name = u.startsWith("http://127.0.0.1") ? "local page" : u.replace(/^https?:\/\/(www\.)?/, "").slice(0, 40);
      L.push(`| ${name}${c.errors || l.errors ? ` (errors ${c.errors}/${l.errors})` : ""} | ${fmt(c.ttfb)} / ${fmt(l.ttfb)} | ${fmt(c.fcp)} / ${fmt(l.fcp)} | ${fmt(c.lcp)} / ${fmt(l.lcp)} | ${fmt(c.load)} / ${fmt(l.load)} | ${fmt(c.cls, "cls")} / ${fmt(l.cls, "cls")} | ${fmt(c.requests, "requests")} / ${fmt(l.requests, "requests")} |`);
    }
    L.push("");
  }
  L.push("## Visual fidelity (1280x800, scale 1)", "", "| Page | Pixels that differ |", "|---|---:|");
  for (const [u, f] of Object.entries(r.fidelity)) L.push(`| ${u} | ${f.differentPct}% |`);
  if (r.backForward) {
    const yes = (x) => (x.restored == null ? "–" : x.restored ? "yes" : "no");
    L.push("", "## Back/forward cache", "", "| Page | Restored C / L | Back ms C / L | Lens not restored because |", "|---|:-:|---:|---|");
    for (const [u, x] of Object.entries(r.backForward)) L.push(`| ${u} | ${yes(x.Chrome)} / ${yes(x.Lens)} | ${fmt(x.Chrome.backMs)} / ${fmt(x.Lens.backMs)} | ${x.Lens.restored ? "" : x.Lens.why || "–"} |`);
  }
  L.push("", "## Web platform features", "", "| Feature | Chrome | Lens |", "|---|:-:|:-:|");
  for (const f of r.features) L.push(`| ${f.feature}${f.Chrome !== f.Lens ? " **(differs)**" : ""} | ${f.Chrome ? "yes" : "no"} | ${f.Lens ? "yes" : "no"} |`);
  return L.join("\n");
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, "/").replace(/^\//, "")}` || process.argv[1]?.endsWith("vs-chrome.mjs")) {
  main().catch((e) => {
    console.error(String(e.message || e));
    process.exit(1);
  });
}
