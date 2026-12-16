// The Lens website's Buddy studio page (buddy-studio.html) on its own, on this PC, rebuilt and reloaded as you
// edit: for fixing the site's Buddy demo without building or publishing the site.
//
//   bun run buddy:site                 http://127.0.0.1:5182/ (or the next free port)
//   PORT=5190 bun run buddy:site       another port
//
// The page is made from the site's own sources, so a fix made here is the fix to the site:
//   tools/site/content/buddy.mjs   the page (read fresh on every request)
//   tools/site/lib/layout.mjs      the site's frame round it
//   docs/site/css/site.css         its styles      docs/site/js/buddy.js   its controls and talk
//   /js/lensbuddy.js               the figure, built here in memory from tools/buddy/entry.ts and
//                                  src/buddy whenever they change (the same build as tools/buddy/build.mjs)
//   /js/buddystudio.js, /css/buddystudio.css
//                                  the studio, the app's own, built in memory from tools/buddy/site and
//                                  src whenever they change (tools/buddy/site/build.mjs)
// Run both builds to write the site's copies when you are done.
// Only this server and its reload are extra, and none of it goes into the site. It listens on
// 127.0.0.1 only, and nothing on the page is sent anywhere.
import { context } from "esbuild";
import { SITE_STUDIO } from "./site/config.mjs";
import { scopeCss } from "./site/scope.mjs";
import { createServer } from "node:http";
import { existsSync, mkdtempSync, readFileSync, statSync, watch } from "node:fs";
import { tmpdir } from "node:os";
import { buildBrand } from "../site/lib/logo.mjs";
import { dirname, extname, join, normalize, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const site = join(root, "docs", "site");
const want = Number(process.env.PORT) || 5182;

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".webp": "image/webp", ".json": "application/json" };

// The figure, as tools/buddy/build.mjs builds it, kept in memory.
let figure = "";
const clients = new Set();
const reload = () => {
  for (const res of clients) res.write("data: reload\n\n");
};
const ctx = await context({
  entryPoints: [join(root, "tools/buddy/entry.ts")],
  bundle: true,
  format: "iife",
  charset: "ascii",
  target: "es2020",
  platform: "browser",
  write: false,
  sourcemap: "inline",
  define: { "process.env.NODE_ENV": '"development"', __LENS_PETS__: "false", __LENS_BUDDY__: "true" },
  logLevel: "warning",
  plugins: [
    {
      name: "keep",
      setup(b) {
        b.onEnd((r) => {
          if (r.errors.length) return;
          figure = r.outputFiles[0].text;
          console.log(`[buddy:site] figure built (${(figure.length / 1024).toFixed(0)} KB)`);
          reload();
        });
      },
    },
  ],
});
await ctx.watch();

// The studio, as tools/buddy/site/build.mjs builds it, kept in memory too.
const studio = { js: "", css: "" };
const studioCtx = await context({
  ...SITE_STUDIO,
  minify: false,
  sourcemap: "inline",
  write: false,
  outdir: join(site, "js"),
  entryNames: "buddystudio",
  plugins: [
    {
      name: "keep",
      setup(b) {
        b.onEnd((r) => {
          if (r.errors.length) return;
          studio.js = r.outputFiles.find((f) => f.path.endsWith(".js")).text;
          studio.css = scopeCss(r.outputFiles.find((f) => f.path.endsWith(".css")).text);
          console.log(`[buddy:site] studio built (${(studio.js.length / 1024).toFixed(0)} KB)`);
          reload();
        });
      },
    },
  ],
});
await studioCtx.watch();

// The page itself, from the site's sources, read fresh each time.
async function pageHtml() {
  const stamp = Date.now();
  const { page } = await import(`${pathToFileURL(join(root, "tools/site/lib/layout.mjs")).href}?t=${stamp}`);
  const { buddyStudioPage } = await import(`${pathToFileURL(join(root, "tools/site/content/buddy.mjs")).href}?t=${stamp}`);
  const html = page({ title: "Lens Buddy", desc: "Lens Buddy, on this PC for fixing.", path: "buddy.html", body: buddyStudioPage(), scripts: ["js/lensbuddy.js", "js/buddy.js"] });
  const glue = `<script>new EventSource("/__reload").onmessage=function(){location.reload()}</script>`;
  const note = `<div class="bd-dev" role="note">Hotfix page on this PC: edits to the site's Buddy page and to src/buddy show here at once. Not published.</div>`;
  return html
    .replace(/<body([^>]*)>/, (m) => `${m}${note}`)
    .replace("</body>", `${glue}</body>`)
    .replace("</head>", `<style>.bd-dev{padding:6px 14px;background:#2a2340;color:#e9e4ff;font:600 12px/1.4 system-ui;text-align:center}</style></head>`);
}

// The site's pictures that its build makes (the logo's overlay and the like), made once into a
// folder of this PC's own temp, never into docs/site.
const made = mkdtempSync(join(tmpdir(), "lens-buddy-site-"));
buildBrand(root, made);

// The site's own files (styles, scripts, pictures), from docs/site, the made pictures and docs.
function fileFor(path) {
  const rel = normalize(decodeURIComponent(path)).replace(/^[\\/]+/, "");
  if (rel.split(sep).includes("..")) return null;
  for (const base of [site, made, join(root, "docs")]) {
    const f = join(base, rel);
    if (f.startsWith(base) && existsSync(f) && statSync(f).isFile()) return f;
  }
  return null;
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://127.0.0.1");
  try {
    if (url.pathname === "/__reload") {
      res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store", Connection: "keep-alive" });
      res.write(": hi\n\n");
      clients.add(res);
      req.on("close", () => clients.delete(res));
      return;
    }
    if (url.pathname === "/" || url.pathname === "/buddy.html") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
      res.end(await pageHtml());
      return;
    }
    if (url.pathname === "/js/lensbuddy.js") {
      res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-store" });
      res.end(figure);
      return;
    }
    if (url.pathname === "/js/buddystudio.js" || url.pathname === "/css/buddystudio.css") {
      const js = url.pathname.endsWith(".js");
      res.writeHead(200, { "Content-Type": `${js ? "text/javascript" : "text/css"}; charset=utf-8`, "Cache-Control": "no-store" });
      res.end(js ? studio.js : studio.css);
      return;
    }
    const f = fileFor(url.pathname);
    if (!f) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { "Content-Type": TYPES[extname(f)] ?? "application/octet-stream", "Cache-Control": "no-store" });
    res.end(readFileSync(f));
  } catch (e) {
    res.writeHead(500, { "Content-Type": "text/plain" }).end(String(e?.stack ?? e));
  }
});

// The page's own files reload it; src/buddy reloads it once the figure is built again (above).
const pageFiles = [join(root, "tools/site/content/buddy.mjs"), join(root, "tools/site/lib/layout.mjs"), join(site, "js/buddy.js"), join(site, "css/site.css")];
let soon = 0;
for (const f of pageFiles)
  watch(f, () => {
    clearTimeout(soon);
    soon = setTimeout(reload, 120);
  });

function listen(port, tries = 20) {
  server.once("error", (e) => {
    if (e.code === "EADDRINUSE" && tries > 0) listen(port + 1, tries - 1);
    else throw e;
  });
  server.listen(port, "127.0.0.1", () => console.log(`[buddy:site] http://127.0.0.1:${port}/`));
}
listen(want);
