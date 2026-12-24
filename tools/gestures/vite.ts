// The camera's models for the dev server (fetch-model.mjs). A build fetches them before it starts
// (package.json, prebuild), but Lens Live runs the dev server and never builds, so camera gestures
// and the Buddy's "Copy me" would have nothing to look with there. It runs beside the server: the
// pages don't wait for it, and with no network only the camera's part is missing.
import { spawn } from "node:child_process";
import { join } from "node:path";
import type { Plugin } from "vite";

export function cameraModels(): Plugin {
  return {
    name: "lens-camera-models",
    apply: "serve",
    configureServer({ config }) {
      spawn(process.execPath, [join(config.root, "tools/gestures/fetch-model.mjs")], { stdio: "inherit", windowsHide: true }).on("error", (e: Error) =>
        config.logger.warn(`[gestures] couldn't look for the camera's models (${e.message})`),
      );
    },
  };
}
