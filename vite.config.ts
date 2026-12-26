import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { desktopEngine } from "./tools/dev/desktop-engine";
import { cameraModels } from "./tools/gestures/vite";
import { hiddenWorlds } from "./tools/worlds/vite";

const host = process.env.TAURI_DEV_HOST;

export default defineConfig(({ command }) => ({
  plugins: [react(), desktopEngine(), hiddenWorlds(), cameraModels()],
  clearScreen: false,
  define: {
    // Lens Mission Control (docs/MISSION_CONTROL.md) is compiled in only for the dev server that
    // Launch-Lens-UI.bat starts with LENS_ADMIN=1. `vite build` (every release and edition) always
    // gets false, so the surface and its code are left out of the bundle (tools/mission/guard.mjs).
    __LENS_ADMIN__: JSON.stringify(command === "serve" && process.env.LENS_ADMIN === "1"),
    // Lens Pets are hidden until they are complete and tested (src/features.ts). LENS_PETS=1 shows
    // them, in the dev server or a build; src-tauri reads the same variable.
    __LENS_PETS__: JSON.stringify(process.env.LENS_PETS === "1"),
    // Lens Forum and chat between people are hidden until the Lens server is live (src/features.ts).
    __LENS_COMMUNITY__: JSON.stringify(process.env.LENS_COMMUNITY === "1"),
    // Lens Arcade is hidden for now (src/features.ts). LENS_ARCADE=1 shows it; src-tauri reads the
    // same variable.
    __LENS_ARCADE__: JSON.stringify(process.env.LENS_ARCADE === "1"),
    // Save as routine is on in Lens Live (the dev server) and hidden in builds until it has been
    // tried on a real PC (src/features.ts). LENS_SAVE_RUN=1 shows it in a build.
    __LENS_SAVE_RUN__: JSON.stringify(command === "serve" || process.env.LENS_SAVE_RUN === "1"),
    // Backdrop Lab's worlds are on in Lens Live (the dev server) and hidden in builds until they are
    // finished (src/features.ts). LENS_WORLDS=1 shows them in a build.
    __LENS_WORLDS__: JSON.stringify(command === "serve" || process.env.LENS_WORLDS === "1"),
    // What Lens Apps can set up after an install is hidden until Lens uses it (src/features.ts).
    __LENS_APP_SETUP__: JSON.stringify(process.env.LENS_APP_SETUP === "1"),
    // Lens working in other apps is hidden until Pause and Undo work with it (src/features.ts).
    __LENS_PC_CONTROL__: JSON.stringify(process.env.LENS_PC_CONTROL === "1"),
    // Lens Buddy is hidden until it is complete and tested (src/features.ts). LENS_BUDDY=1 compiles
    // its window in; without it the surface and its code are left out of the bundle.
    __LENS_BUDDY__: JSON.stringify(process.env.LENS_BUDDY === "1"),
  },
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
}));
