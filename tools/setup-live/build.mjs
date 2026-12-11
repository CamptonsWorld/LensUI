// Builds the real Lens windows setup shows as its demos (the Dock, the Top Bar, Lens Browser, Lens
// Music, Backdrop Lab) on a pretend backend, into public/setup-live/ (not committed). Same build as
// the website's live demos (tools/site/live/build-live.mjs), with setup's own bridge (./core.ts).
// Runs before `bun run dev` / `bun run build` and when the Startup Lab starts. About 2 seconds.
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildApp } from "../site/live/build-live.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");
const s = (n) => join(here, "surfaces", n);
const t = Date.now();
await buildApp(join(root, "public"), {
  dir: "setup-live",
  core: join(here, "core.ts"),
  entries: { shell: s("shell.ts"), browser: s("browser.ts"), music: s("music.ts"), command: s("command.ts"), dock: s("dock.tsx") },
});
console.log(`[setup-live] built in ${Date.now() - t} ms`);
