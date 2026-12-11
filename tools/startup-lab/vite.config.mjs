// Startup Lab (docs/plans/startup-lab.md): the real Lens pages with the Tauri backend replaced by
// the parity mocks (tools/parity/mock), served with hot reload on its own port. It never starts
// lens-ui.exe, never reads or writes %APPDATA%\LensUI and never uses Lens's dev port (1420/1421),
// so it runs next to an installed Lens or Lens Live without touching either.
//
//   bun node_modules/vite/bin/vite.js --config tools/startup-lab/vite.config.mjs   (Startup-Lab.bat)
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { execFileSync } from "node:child_process";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");
const mock = join(root, "tools/parity/mock");
const port = Number(process.env.LENS_LAB_PORT || 1431);

// Which build the Lab is playing, shown on its panel (so a window from an older start is easy to spot).
function labBuild() {
  let commit = "unknown commit";
  try {
    commit = execFileSync("git", ["log", "-1", "--format=%h %s"], { cwd: root, encoding: "utf8" }).trim();
  } catch {
    /* not a git checkout */
  }
  const at = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return `${commit} · started ${at}`;
}

export default defineConfig({
  root,
  // Setup's demos are the real Lens windows (public/setup-live, tools/setup-live/build.mjs): build them
  // when the Lab starts, so the setup it plays shows today's Dock, Top Bar, Browser and Backdrop Lab.
  // In the config step, before Vite lists public/: built any later, the first loads miss the new files.
  plugins: [
    react(),
    {
      name: "lab-build",
      transformIndexHtml(html) {
        return html.replace("%LAB_BUILD%", labBuild().replace(/[<>&]/g, ""));
      },
    },
    {
      name: "setup-live",
      config(_, { command }) {
        if (command !== "serve") return;
        try {
          execFileSync(process.execPath, [join(root, "tools/setup-live/build.mjs")], { stdio: "inherit" });
        } catch {
          console.warn("[setup-live] build failed: showing the demos from the last build.");
        }
      },
    },
  ],
  clearScreen: false,
  // Its own cache, so it never fights the dev server Lens Live runs from the same folder.
  cacheDir: join(root, "node_modules/.vite-startup-lab"),
  define: {
    __LENS_ADMIN__: "false",
    __LENS_PETS__: JSON.stringify(process.env.LENS_PETS === "1"),
    __LENS_COMMUNITY__: JSON.stringify(process.env.LENS_COMMUNITY === "1"),
  },
  resolve: {
    alias: [
      { find: /^@tauri-apps\/api\/core$/, replacement: join(mock, "core.ts") },
      { find: /^@tauri-apps\/api\/event$/, replacement: join(mock, "event.ts") },
      { find: /^@tauri-apps\/api\/window$/, replacement: join(mock, "window.ts") },
    ],
  },
  server: {
    port,
    strictPort: true,
    host: "127.0.0.1",
    open: false,
    watch: { ignored: ["**/src-tauri/**", "**/target/**", "**/tools/parity/out/**", "**/tools/parity/**/shots/**"] },
  },
});
