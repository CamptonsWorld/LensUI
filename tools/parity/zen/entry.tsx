// Harness for tools/parity/zen/shoot.mjs. `?preset=<id>&t=<seconds>` draws one scene full-window;
// `?ui=1` shows the Studio's 3D scenes tab on mocked Tauri calls.
import { ZEN_PRESETS, zenPresetById } from "../../../src/studio/zen/engine/presets";

declare global {
  interface Window {
    __zen?: { ready: boolean; error?: string; triangles?: number; ms?: number };
  }
}

const q = new URLSearchParams(location.search);
window.__zen = { ready: false };

async function scene() {
  const preset = zenPresetById(q.get("preset")) ?? ZEN_PRESETS[0];
  const quality = (q.get("quality") as "low" | "balanced" | "high") || "balanced";
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "display:block;width:100vw;height:100vh";
  document.getElementById("root")!.append(canvas);
  const { ZenRenderer } = await import("../../../src/studio/zen/engine/renderer");
  const r = new ZenRenderer(canvas, { quality, preserve: true });
  const patch = q.get("patch") ? JSON.parse(q.get("patch")!) : {};
  const { normaliseScene } = await import("../../../src/studio/zen/engine/spec");
  r.setScene(normaliseScene({ ...preset.scene, ...patch }));
  r.setSize(innerWidth, innerHeight, 1);
  const t = Number(q.get("t") ?? 4);
  const t0 = performance.now();
  for (let i = 0; i < 5; i++) r.render(t);
  window.__zen = { ready: true, triangles: r.triangles, ms: (performance.now() - t0) / 5 };
}

async function ui() {
  const React = await import("react");
  const { createRoot } = await import("react-dom/client");
  const { ZenLab } = await import("../../../src/studio/zen/ui/ZenLab");
  await import("../../../src/styles/global.css").catch(() => {});
  createRoot(document.getElementById("root")!).render(React.createElement("div", { className: "lens-glass bd-studio" }, React.createElement(ZenLab, { windowControls: null })));
  setTimeout(() => (window.__zen = { ready: true }), 1500);
}

(q.get("ui") ? ui() : scene()).catch((e) => (window.__zen = { ready: true, error: String(e?.stack ?? e) }));
