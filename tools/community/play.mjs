// Lens Chat and Lens Forum playground: both windows running on this machine with no Lens at all,
// rebuilt and reloaded as you edit. Work on Chat and Forum here, then check them in Lens.
//
//   bun run community:play             http://127.0.0.1:5190/play
//   PORT=5191 bun run community:play   another port (or -- --port 5191)
//
// What it serves:
//   /play            the playground: Chat and Forum side by side, with a scene and look picker
//   /w/chat/         Lens Chat on sample chats (tools/parity/chat/entry.tsx, ?scene=&preset=)
//   /w/forum/        Lens Forum against the real Lens server code on an in-memory database
//                    (tools/parity/forum/seed.mjs, the same sample forum the screenshots use)
//
// Every page listens on /__play/events and reloads itself when its build changes. A build with an
// error keeps the last good one on screen and says so in this terminal.
// Needs bun (the sample forum uses bun:sqlite).
import { context } from "esbuild";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, watch } from "node:fs";
import { dirname, extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const parity = join(root, "tools", "parity");
const playDir = join(here, "play");
const portAt = process.argv.indexOf("--port");
const port = Number(portAt > 0 ? process.argv[portAt + 1] : process.env.PORT) || 5190;
const out = join(here, ".play");
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".map": "application/json" };

// ── Live reload ──────────────────────────────────────────────────────────────────────────────────
const listeners = new Set();
const enc = new TextEncoder();
function tell(what) {
  const line = enc.encode(`data: ${JSON.stringify({ what })}\n\n`);
  for (const c of listeners) {
    try { c.enqueue(line); } catch { listeners.delete(c); }
  }
}

// ── Builds ───────────────────────────────────────────────────────────────────────────────────────
const firsts = [];
const told = (what) => ({
  name: "tell",
  setup(b) {
    let first = true;
    let ready;
    firsts.push(new Promise((ok) => (ready = ok)));
    b.onEnd((r) => {
      ready();
      if (r.errors.length) return console.log(`[play] ${what}: ${r.errors.length} error(s), keeping the last good build`);
      if (!first) console.log(`[play] rebuilt ${what}`);
      first = false;
      tell(what);
    });
  },
});
const define = { "process.env.NODE_ENV": '"development"', __LENS_PETS__: "false", __LENS_BUDDY__: "false", __LENS_COMMUNITY__: "true", __LENS_ARCADE__: "false" };
const alias = {
  "@tauri-apps/api/core": join(parity, "mock", "core.ts"),
  "@tauri-apps/api/event": join(parity, "mock", "event.ts"),
  "@tauri-apps/api/window": join(parity, "mock", "window.ts"),
};
const app = (what) =>
  context({
    entryPoints: [join(parity, what, "entry.tsx")],
    bundle: true,
    format: "esm",
    jsx: "automatic",
    outdir: join(out, what),
    sourcemap: "linked",
    loader: { ".css": "css", ".png": "dataurl", ".svg": "dataurl" },
    alias,
    define,
    logLevel: "warning",
    plugins: [told(what)],
  });
const builds = await Promise.all([app("chat"), app("forum")]);
await Promise.all(builds.map((b) => b.watch()));
await Promise.all(firsts);

let hubTimer = 0;
watch(playDir, () => {
  clearTimeout(hubTimer);
  hubTimer = setTimeout(() => tell("hub"), 120);
});

// ── The sample forum ─────────────────────────────────────────────────────────────────────────────
const { seed } = await import(join(parity, "forum", "seed.mjs"));
const rig = await seed(`http://127.0.0.1:${port}`);

// ── The server ───────────────────────────────────────────────────────────────────────────────────
function inside(base, rel) {
  const p = normalize(join(base, rel));
  return p === base || p.startsWith(base + sep) ? p : null;
}
function file(p) {
  if (!p || !existsSync(p) || !statSync(p).isFile()) return new Response("Not here", { status: 404 });
  return new Response(readFileSync(p), { headers: { "Content-Type": TYPES[extname(p)] || "application/octet-stream", "Cache-Control": "no-store" } });
}
const harness = (what, bg) =>
  new Response(
    `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Lens ${what === "chat" ? "Chat" : "Forum"} (playground)</title><link rel="icon" href="data:,"><link rel="stylesheet" href="entry.css"><style>html,body,#root{height:100%;margin:0}body{background:${bg}}</style></head><body><div id="root"></div><script type="module" src="entry.js"></script><script src="/__play/reload.js" data-what="${what}"></script></body></html>`,
    { headers: { "Content-Type": TYPES[".html"], "Cache-Control": "no-store" } },
  );

Bun.serve({
  port,
  hostname: "127.0.0.1",
  idleTimeout: 0,
  async fetch(request) {
    const url = new URL(request.url);
    const path = decodeURIComponent(url.pathname);
    if (path === "/__play/events") {
      let me;
      const stream = new ReadableStream({
        start(c) {
          me = c;
          listeners.add(c);
          c.enqueue(enc.encode(": hello\n\n"));
        },
        cancel() {
          listeners.delete(me);
        },
      });
      return new Response(stream, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-store" } });
    }
    if (path === "/__play/reload.js") return file(join(playDir, "reload.js"));
    if (path === "/") return Response.redirect("/play", 302);
    if (path === "/play" || path === "/play/") return file(join(playDir, "hub.html"));
    if (path.startsWith("/play/")) return file(inside(playDir, path.slice(6)));
    if (path === "/__rig") return Response.json({ session: rig.you.session, me: { name: "Orion", picture: { kind: "color", color: "#0e7490" }, short: rig.short }, now: rig.NOW, topics: rig.topics });
    for (const what of ["chat", "forum"]) {
      const at = `/w/${what}/`;
      if (path === at || path === `${at}index.html`) return harness(what, what === "chat" ? "#1b1b1f" : "#2a2a30");
      if (path.startsWith(at)) return file(inside(join(out, what), path.slice(at.length)));
    }
    // Everything else is the Lens server's own routes (/forum/..., /relay/...), for the forum window.
    return rig.fetch(request);
  },
});
console.log(`[play] Lens Chat and Forum playground: http://127.0.0.1:${port}/play`);
