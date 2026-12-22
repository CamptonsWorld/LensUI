// The site build of the studio, shared by build.mjs and the hotfix server (tools/buddy/site-dev.mjs).
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
export const ROOT = join(here, "..", "..", "..");
const stub = join(here, "tauri.ts");
export const SITE_STUDIO = {
  entryPoints: [join(here, "studio.tsx")],
  bundle: true,
  format: "iife",
  jsx: "automatic",
  minify: true,
  target: "es2020",
  charset: "ascii",
  legalComments: "none",
  loader: { ".css": "css", ".woff2": "empty", ".woff": "empty", ".ttf": "empty", ".png": "empty", ".svg": "empty" },
  alias: { "@tauri-apps/api/core": stub, "@tauri-apps/api/event": stub, "@tauri-apps/api/window": stub, "@tauri-apps/api/webviewWindow": stub },
  define: { "process.env.NODE_ENV": '"production"', __BUDDY_PREVIEW__: "true", __LENS_PETS__: "false", __LENS_BUDDY__: "true" },
  logLevel: "warning",
};

