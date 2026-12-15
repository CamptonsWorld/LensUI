// Lens Buddy app (apps/buddy): lays the app's pages out in apps/buddy/dist for its build, at the same
// paths the playground's server gives them (tools/buddy/play.mjs), from the same sources. There is
// no copy of the Buddy here: the studio is src/buddy through the parity harness's preview
// (tools/parity/buddy/entry.tsx, built with __BUDDY_APP__), and the phone is Lens Mobile's own page
// (src-tauri/src/mobile/page) on the playground's stand-in PC.
//
//   node apps/buddy/build-web.mjs      (bun run buddy:app:build runs it first)
//
//   studio/        the Lens Buddy studio, the app's window
//   play/          the playground's switches and phone, the studio's Phone view (?app=1)
//   phone.html     Lens Mobile's phone page, with the stand-in PC; its files sit at the root,
//                  where the page asks for them (/mobile.css, /seal.js, /lensbuddy.js, ...)
import { build } from "esbuild";
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const dist = join(here, "dist");
const parity = join(root, "tools", "parity");
const play = join(root, "tools", "buddy", "play");
const page = join(root, "src-tauri", "src", "mobile", "page");
rmSync(dist, { recursive: true, force: true });
for (const d of ["studio", "play", "__play"]) mkdirSync(join(dist, d), { recursive: true });

const define = { "process.env.NODE_ENV": '"production"', __LENS_PETS__: "false", __LENS_BUDDY__: "true" };
await Promise.all([
  // The studio, as the app shows it.
  build({
    entryPoints: [join(parity, "buddy", "entry.tsx")],
    bundle: true,
    format: "esm",
    jsx: "automatic",
    minify: true,
    outdir: join(dist, "studio"),
    loader: { ".css": "css" },
    alias: {
      "@tauri-apps/api/core": join(parity, "buddy", "core.ts"),
      "@tauri-apps/api/event": join(parity, "mock", "event.ts"),
      "@tauri-apps/api/window": join(parity, "mock", "window.ts"),
    },
    define: { ...define, __BUDDY_PREVIEW__: "true", __BUDDY_APP__: "true" },
    logLevel: "warning",
  }),
  // The figure the phone page loads, fresh from src/buddy.
  build({ entryPoints: [join(root, "tools", "buddy", "entry.ts")], bundle: true, format: "iife", minify: true, charset: "ascii", target: "es2020", outfile: join(dist, "lensbuddy.js"), define, logLevel: "warning" }),
  // The switches, with no server to tell.
  build({ entryPoints: [join(play, "hub.ts")], bundle: true, format: "iife", minify: true, target: "es2020", outfile: join(dist, "play", "hub.js"), define: { ...define, __PLAY_STATIC__: "true" }, logLevel: "warning" }),
]);

writeFileSync(
  join(dist, "studio", "index.html"),
  `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Lens Buddy</title><link rel="icon" href="data:,"><link rel="stylesheet" href="entry.css"><style>html,body,#root{height:100%;margin:0}</style></head><body><div id="root"></div><script type="module" src="entry.js"></script></body></html>`,
);
writeFileSync(join(dist, "index.html"), `<!DOCTYPE html><meta charset="utf-8"><meta http-equiv="refresh" content="0; url=studio/index.html"><title>Lens Buddy</title>`);
copyFileSync(join(play, "hub.html"), join(dist, "play", "index.html"));
copyFileSync(join(play, "hub.css"), join(dist, "play", "hub.css"));
// The stand-in PC and the reloader know they are in the app, where there is no server to ask.
for (const f of ["fakepc.js", "reload.js"]) writeFileSync(join(dist, "__play", f), "window.__playStatic = true;\n" + readFileSync(join(play, f), "utf8"));
// The phone page as Lens serves it, less the copy of the figure kept in the repository.
for (const f of readdirSync(page)) if (f !== "index.html" && f !== "lensbuddy.js") copyFileSync(join(page, f), join(dist, f));
writeFileSync(
  join(dist, "phone.html"),
  readFileSync(join(page, "index.html"), "utf8").replace(
    '<script src="/mobile.js"></script>',
    '<script src="/__play/fakepc.js"></script><script src="/mobile.js"></script>',
  ),
);
console.log(`[buddy app] pages in ${dist}`);
