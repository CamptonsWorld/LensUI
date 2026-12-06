// Bundles the real frontend (src/main.tsx) with Tauri APIs replaced by mocks, so every surface can be
// rendered in a normal browser. Output: tools/parity/out/harness.html?surface=<name>&preset=<pack>.
import { build } from "esbuild";
import { copyFileSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");
const out = join(here, "out");
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

await build({
  entryPoints: [join(root, "src/main.tsx")],
  bundle: true,
  outdir: out,
  format: "esm",
  splitting: true,
  jsx: "automatic",
  loader: { ".css": "css" },
  alias: {
    "@tauri-apps/api/core": join(here, "mock/core.ts"),
    "@tauri-apps/api/event": join(here, "mock/event.ts"),
    "@tauri-apps/api/window": join(here, "mock/window.ts"),
  },
  define: { "process.env.NODE_ENV": '"production"' },
  logLevel: "warning",
});

// Assets referenced with new URL("./x.png", import.meta.url) resolve next to the flat chunks.
copyFileSync(join(root, "src/setup/lens-icon.png"), join(out, "lens-icon.png"));

// Every stylesheet the page needs, main.css first. esbuild also writes each lazy surface's CSS as
// its own file, but today main.css already holds every one of those rules (the global stylesheet
// imports them), and linking all 88 files (6.9 MB) cost about 480 ms of every surface's first
// paint (docs/plans/performance.md). A file is linked only when main.css lacks one of its rules.
const ruleList = (t) => t.replace(/\/\*[\s\S]*?\*\//g, "").split(/\}\s*\n/).map((r) => r.trim()).filter(Boolean);
const mainCss = existsSync(join(out, "main.css")) ? readFileSync(join(out, "main.css"), "utf8") : "";
const css = ["main.css", ...readdirSync(out)
  .filter((f) => f.endsWith(".css") && f !== "main.css")
  .sort((a, b) => a.localeCompare(b))
  .filter((f) => ruleList(readFileSync(join(out, f), "utf8")).some((r) => !mainCss.includes(r)))].filter((f) => existsSync(join(out, f)));
writeFileSync(
  join(out, "harness.html"),
  `<!DOCTYPE html><html><head><meta charset="utf-8">${css.map((c) => `<link rel="stylesheet" href="${c}">`).join("")}</head><body><div id="root"></div><script type="module" src="main.js"></script></body></html>`
);
console.log(`[parity] built ${readdirSync(out).length} files into ${out}`);
