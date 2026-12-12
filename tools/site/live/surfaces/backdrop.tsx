// The real Backdrop Lab for the website (src/studio/StudioSurface on its Backdrop Lab view). Everything
// runs here in the visitor's browser on the same engine and state as in Lens (src/studio/backdrop):
// exports, share codes and "Make a theme" download as files, and "Set as live wallpaper" hands the look to
// the page, which plays it behind the section (docs/site/js/backdroplab.js).
import "./embed";
import "../../../../src/styles/tokens.css";
import "../../../../src/styles/global.css";
import "../../../../src/styles/raised.css";
import "../../../../src/styles/flyoutFinish.css";
import React from "react";
import ReactDOM from "react-dom/client";
import { BackdropLab } from "../../../../src/studio/backdrop/ui/BackdropLab";
import { runDiag } from "./backdrop-diag";
import { BackdropRenderer, MODES, defaultState } from "../../../../src/studio/backdrop/engine";

const W = globalThis as any;
const up = (m: unknown) => { try { window.parent?.postMessage(m, location.origin); } catch { /* no host */ } };

/** Saves bytes as a download in the visitor's browser; answers where it went, for the Lab's own toast. */
function download(name: string, ext: string, data: string, type: string): string {
  const b64 = data.includes("base64,") ? data.split("base64,")[1] : data;
  const isText = type.startsWith("application/json");
  const blob = isText ? new Blob([data], { type }) : new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type });
  const a = document.createElement("a");
  const file = `${name.replace(/[\\/:*?"<>|]+/g, " ").trim() || "Backdrop"}.${ext}`;
  a.href = URL.createObjectURL(blob);
  a.download = file;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
  return `your Downloads folder (${file})`;
}
const TYPES: Record<string, string> = { png: "image/png", webm: "video/webm", mp4: "video/mp4", lensbg: "application/json" };

// The wallpaper this page plays: the Lab reads it back the way it reads Lens's.
let wallpaper: any = null;
W.__lensSiteCmd = {
  studio_save_export: (a: any) => download(a.name, a.ext, a.data, TYPES[a.ext] ?? "application/octet-stream"),
  studio_save_still_wallpaper: (a: any) => { up({ lens: "backdrop-still", png: a.data }); return `Backdrop - ${a.name}.png`; },
  save_theme_file_cmd: (a: any) => download(a.name, "lenstheme", a.json, "application/json"),
  studio_open_exports_folder: () => null,
  get_wallpaper_state_cmd: () => ({ settings: wallpaper ?? { enabled: false, file: "", fit: "cover", blur: 0, dim: 0, saturation: 100, pauseWhenCovered: true, pauseOnBattery: true, accentHex: "", followAccent: false, scene: "", sceneOptions: {}, fps: 30, calm: false, interactive: false, ripples: false, workspaceScenes: {}, idleEnabled: false, idleMinutes: 10, idleScene: "" }, path: null, kind: null, attached: !!wallpaper?.enabled, folder: "" }),
  set_wallpaper_settings_cmd: (a: any) => {
    wallpaper = a.settings;
    up({ lens: "backdrop-wallpaper", settings: a.settings });
    return W.__lensSiteCmd.get_wallpaper_state_cmd();
  },
};
// The page can put a look in (a preset from its own buttons) or take the wallpaper away.
addEventListener("message", (e) => {
  if (e.origin !== location.origin || !e.data || e.data.lens !== "backdrop-clear") return;
  wallpaper = wallpaper ? { ...wallpaper, enabled: false } : null;
});

// backdrop.html?stills=1 draws nothing by itself: tools/site/shoot-backdrop-looks.mjs asks it for a still
// of each look (the pictures the page shows where the live Lab stays off).
const STILLS = new URLSearchParams(location.search).get("stills") === "1";
if (STILLS) {
  W.__lensLooks = MODES.map((m) => ({ id: m.id, name: m.name, family: m.family, blurb: m.blurb }));
  W.__lensStill = (id: string, w = 640, h = 400) => {
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const r = new BackdropRenderer(c, { preserve: true });
    r.replace(defaultState(id as never)); for (let i = 0; i < 3; i++) r.render(4 + i * 0.05);
    const url = c.toDataURL("image/png"); r.dispose();
    return url;
  };
}
// The Lab's look tiles aren't drawn live here (one graphics context only), so a tile showing a look as
// it comes (the Looks list) gets that look's still from docs/media/backdrop. Those stills are drawn
// with the default colours; the Looks list compares shapes, so that is what they show. Presets and your
// own looks keep their colours as a gradient.
const plain = (s: any) => { const { stops: _s, space: _p, name: _n, ...rest } = s ?? {}; return JSON.stringify(rest); };
const LOOK_KEYS = new Map(MODES.map((m) => [m.id as string, plain(defaultState(m.id))]));
const stillOf = (s: any): string | null =>
  LOOK_KEYS.get(s?.mode) === plain(s) ? new URL(`../../media/backdrop/${s.mode}.webp`, location.href).href : null;

// backdrop.html?diag=1 is the graphics check instead of the Lab (see backdrop-diag.ts).
const DIAG = STILLS || new URLSearchParams(location.search).get("diag") === "1";
if (STILLS) up({ lens: "win", a: "ready" });
else if (DIAG) { runDiag(document.getElementById("root")!); up({ lens: "win", a: "ready" }); }
// The page keeps a note that a start is under way; this says the Lab came up and is still alive.
else setTimeout(() => up({ lens: "backdrop-alive" }), 5000);
// Backdrop Lab as the Studio window draws it, without the window's own buttons: on the page it isn't a window.
if (!DIAG) ReactDOM.createRoot(document.getElementById("root")!).render(
  <div className="lens-glass bd-studio" data-studio-view="backdrop">
    <BackdropLab windowControls={null} stillOf={stillOf} />
  </div>,
);
