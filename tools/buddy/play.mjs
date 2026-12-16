// Lens Buddy playground: the Buddy's pages running on this machine with no Lens at all, rebuilt and
// reloaded as you edit. Work on the Buddy here, then check it in Lens.
//
//   bun run buddy:play            http://127.0.0.1:5180/play
//   bun run buddy:play -- --lan   also on this PC's Wi-Fi address, to open the phone page on a real
//                                 phone (only on a network you trust: anyone on it can open the page)
//   PORT=5190 bun run buddy:play  another port (or -- --port 5190)
//   bun run buddy:play -- --app   the studio as the Lens Buddy app shows it (apps/buddy, appPorts.ts)
//
// What it serves:
//   /play          the playground: the phone, the studio and a few switches side by side
//   /phone.html    Lens Mobile's phone page (src-tauri/src/mobile/page), read fresh on every request,
//                  with a stand-in PC on the other end (play/fakepc.js) in place of Lens
//
// The Lens Buddy app (apps/buddy) uses the same pages: `bun run buddy:app` opens its window on this
// server, and its build lays the same paths out as files (apps/buddy/build-web.mjs).
//   /lensbuddy.js  the Buddy's figure, rebuilt from src/buddy whenever it changes (tools/buddy/entry.ts)
//   /studio/       the Lens Buddy studio on mocked Lens Core (tools/parity/buddy/entry.tsx, the preview)
//   /studio/show.html  just the Buddy, full screen, playing the show for recording (show.tsx)
//   /studio/desk.html  the Buddy as Lens's body on a mock Lens desktop (desk.tsx)
//
// The phone page keeps Lens's own Content-Security-Policy, so a style or script the real page would
// refuse is refused here too. The one change: it may also connect back to this server, for reloads
// and for the playground's switches.
import { context } from "esbuild";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { connect } from "node:net";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, watch, writeFileSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { dirname, extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const pageDir = join(root, "src-tauri", "src", "mobile", "page");
const playDir = join(here, "play");
const app = process.argv.includes("--app");
const portAt = process.argv.indexOf("--port");
const port = Number(portAt > 0 ? process.argv[portAt + 1] : process.env.PORT) || 5180;
const out = join(here, app ? ".play-app" : ".play");
const lan = process.argv.includes("--lan");
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, "studio"), { recursive: true });

const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".map": "application/json" };
const CSP = (host) =>
  `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src ws://${host} 'self'; manifest-src 'self'; form-action 'none'; base-uri 'none'`;

// ── Live reload: each page listens on /__play/events and hears what changed ──────────────────────
const listeners = new Set();
function tell(what, data = {}) {
  const line = `data: ${JSON.stringify({ what, ...data })}\n\n`;
  for (const res of listeners) res.write(line);
}

// What the playground's switches chose. The stand-in PC reads it when the phone connects, and hears
// of each change, so a real phone on --lan follows the switches too.
let state = { buddy: "", level: "full", pace: 1 };
const stateFile = join(out, "state.json");

// ── Builds ───────────────────────────────────────────────────────────────────────────────────────
// Each build says when its first round is done; the server opens once all three are.
const firsts = [];
const told = (what) => ({
  name: "tell",
  setup(b) {
    let first = true;
    let ready;
    firsts.push(new Promise((ok) => (ready = ok)));
    b.onEnd((r) => {
      ready();
      if (r.errors.length) {
        console.log(`[play] ${what}: ${r.errors.length} error(s), keeping the last good build`);
        return;
      }
      if (!first) console.log(`[play] rebuilt ${what}`);
      first = false;
      tell(what);
    });
  },
});
const define = { "process.env.NODE_ENV": '"development"', __LENS_PETS__: "false", __LENS_BUDDY__: "true" };
const figure = await context({
  entryPoints: [join(here, "entry.ts")],
  bundle: true,
  format: "iife",
  charset: "ascii",
  target: "es2020",
  outfile: join(out, "lensbuddy.js"),
  sourcemap: "linked",
  define,
  logLevel: "warning",
  plugins: [told("phone")],
});
const parity = join(root, "tools", "parity");
const studio = await context({
  entryPoints: [join(parity, "buddy", "entry.tsx"), join(parity, "buddy", "show.tsx"), join(parity, "buddy", "desk.tsx")],
  bundle: true,
  format: "esm",
  jsx: "automatic",
  outdir: join(out, "studio"),
  sourcemap: "linked",
  loader: { ".css": "css" },
  alias: {
    "@tauri-apps/api/core": join(parity, "buddy", "core.ts"),
    "@tauri-apps/api/event": join(parity, "mock", "event.ts"),
    "@tauri-apps/api/window": join(parity, "mock", "window.ts"),
  },
  define: { ...define, __BUDDY_PREVIEW__: "true", __BUDDY_APP__: String(app) },
  logLevel: "warning",
  plugins: [told("studio")],
});
const hub = await context({
  entryPoints: [join(playDir, "hub.ts")],
  bundle: true,
  format: "iife",
  target: "es2020",
  outfile: join(out, "hub.js"),
  define,
  logLevel: "warning",
  plugins: [told("hub")],
});
await Promise.all([figure.watch(), studio.watch(), hub.watch()]);
await Promise.all(firsts);
writeFileSync(
  join(out, "studio", "index.html"),
  `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Lens Buddy studio (playground)</title><link rel="icon" href="data:,"><link rel="stylesheet" href="entry.css"><style>html,body,#root{height:100%;margin:0}</style></head><body><div id="root"></div><script type="module" src="entry.js"></script><script src="/__play/reload.js" data-what="studio"></script></body></html>`,
);

// The show: just the Buddy, full screen, for recording (tools/parity/buddy/show.tsx).
writeFileSync(
  join(out, "studio", "show.html"),
  `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Lens Buddy show (playground)</title><link rel="icon" href="data:,"><link rel="stylesheet" href="show.css"><style>html,body,#root{height:100%;margin:0}</style></head><body><div id="root"></div><script type="module" src="show.js"></script><script src="/__play/reload.js" data-what="studio"></script></body></html>`,
);

// The desktop mock-up: the Buddy as Lens's body on a Lens desktop (tools/parity/buddy/desk.tsx).
writeFileSync(
  join(out, "studio", "desk.html"),
  `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Lens Buddy on the desktop (playground)</title><link rel="icon" href="data:,"><link rel="stylesheet" href="desk.css"><style>html,body,#root{height:100%;margin:0}</style></head><body><div id="root"></div><script type="module" src="desk.js"></script><script src="/__play/reload.js" data-what="studio"></script></body></html>`,
);

// The phone page and the playground's own files are read fresh, so an edit shows on the next reload.
let pageTimer = 0;
for (const dir of [pageDir, playDir]) {
  watch(dir, () => {
    clearTimeout(pageTimer);
    pageTimer = setTimeout(() => tell(dir === pageDir ? "phone" : "hub"), 120);
  });
}

// ── The server ───────────────────────────────────────────────────────────────────────────────────
function inside(base, rel) {
  const p = normalize(join(base, rel));
  return p === base || p.startsWith(base + sep) ? p : null;
}
function file(res, p, extra = {}) {
  if (!p || !existsSync(p) || !statSync(p).isFile()) {
    res.writeHead(404, { "Content-Type": "text/plain" });
    return res.end("Not here");
  }
  res.writeHead(200, { "Content-Type": TYPES[extname(p)] || "application/octet-stream", "Cache-Control": "no-store", ...extra });
  res.end(readFileSync(p));
}
function body(req) {
  return new Promise((ok) => {
    let s = "";
    req.on("data", (c) => (s += c).length > 20000 && req.destroy());
    req.on("end", () => ok(s));
  });
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  const path = decodeURIComponent(url.pathname);
  if (path === "/__play/events") {
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store", Connection: "keep-alive" });
    res.write(`data: ${JSON.stringify({ what: "state", state })}\n\n`);
    listeners.add(res);
    req.on("close", () => listeners.delete(res));
    return;
  }
  if (path === "/__play/state") {
    if (req.method === "POST") {
      try {
        const next = JSON.parse(await body(req));
        state = {
          buddy: next.buddy === null || typeof next.buddy === "string" ? next.buddy : state.buddy,
          level: next.level === "remote" ? "remote" : "full",
          pace: Math.min(4, Math.max(0.25, Number(next.pace) || 1)),
        };
        writeFileSync(stateFile, JSON.stringify(state));
        tell("state", { state });
      } catch {
        res.writeHead(400);
        return res.end();
      }
    }
    res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    return res.end(JSON.stringify(state));
  }
  if (path === "/__play/fakepc.js" || path === "/__play/reload.js") return file(res, join(playDir, path.slice(8)));
  if (path === "/") {
    res.writeHead(302, { Location: "/play" });
    return res.end();
  }
  if (path === "/play" || path === "/play/" || path === "/play/index.html") return file(res, join(playDir, "hub.html"));
  if (path === "/play/hub.js") return file(res, join(out, "hub.js"));
  if (path === "/play/hub.css") return file(res, join(playDir, "hub.css"));
  if (path.startsWith("/studio/")) return file(res, inside(join(out, "studio"), path.slice(8) || "index.html"));
  // The figure the phone loads: the fresh build, not the copy kept in the repository.
  if (path === "/lensbuddy.js" || path === "/lensbuddy.js.map") return file(res, join(out, path.slice(1)), { "Content-Security-Policy": CSP(req.headers.host) });
  // The phone page itself, with the stand-in PC loaded between the sealing code and the page's own.
  if (path === "/phone.html") {
    const html = readFileSync(join(pageDir, "index.html"), "utf8").replace(
      '<script src="/mobile.js"></script>',
      '<script src="/__play/fakepc.js"></script><script src="/mobile.js"></script><script src="/__play/reload.js" data-what="phone"></script>',
    );
    res.writeHead(200, { "Content-Type": TYPES[".html"], "Cache-Control": "no-store", "Content-Security-Policy": CSP(req.headers.host) });
    return res.end(html);
  }
  return file(res, inside(pageDir, path.slice(1)), { "Content-Security-Policy": CSP(req.headers.host) });
});

// The app's Site view shows the website's Buddy page as `bun run buddy:site` serves it on 5182.
// Started here with the app when nothing answers there yet, and stopped with it.
if (app) {
  const probe = connect(5182, "127.0.0.1");
  probe.once("connect", () => probe.destroy());
  probe.once("error", () => {
    const site = spawn(process.execPath, [join(here, "site-dev.mjs")], { stdio: "inherit", env: { ...process.env, PORT: "5182" } });
    const stop = () => site.kill();
    process.once("exit", stop);
    process.once("SIGINT", () => { stop(); process.exit(0); });
  });
}

server.listen(port, lan ? "0.0.0.0" : "127.0.0.1", () => {
  console.log(app ? `\n  Lens Buddy app pages: http://127.0.0.1:${port}/studio/\n` : `\n  Lens Buddy playground: http://127.0.0.1:${port}/play\n`);
  if (lan) {
    const pair = "#p=0123456789abcdef." + "A".repeat(43);
    for (const list of Object.values(networkInterfaces())) {
      for (const a of list ?? []) {
        if (a.family === "IPv4" && !a.internal) console.log(`  On a phone on the same Wi-Fi: http://${a.address}:${port}/phone.html${pair}`);
      }
    }
    console.log("");
  }
  console.log("  Edits to src/buddy, the phone page and the studio rebuild and reload by themselves. Ctrl+C stops it.\n");
});
