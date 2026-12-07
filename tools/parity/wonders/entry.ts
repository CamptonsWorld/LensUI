// Interactive wallpapers gallery for screenshots and clips (docs/plans/interactive-wallpapers.md).
//   ?scene=<id>&t=<seconds>&mx=&my=&click=x,y&opt=key:value,...  one full-viewport frame, drawn
// exactly as the wallpaper draws it (same runner, same internal resolution).
// window.step(seconds, mx?, my?, down?) advances the clock with the cursor at (mx, my) 0..1.
import { createRunner } from "../../../src/playground/runner";
import { sceneById } from "../../../src/playground/registry";
import { defaultOptions } from "../../../src/playground/types";

const q = new URLSearchParams(location.search);
const id = q.get("scene") ?? "wonder-glass";
const mod = sceneById(id);
if (!mod) throw new Error(`no scene ${id}`);
const root = document.getElementById("root")!;
root.style.cssText = `position:fixed;inset:0`;
const c = document.createElement("canvas");
c.style.cssText = "width:100%;height:100%;display:block";
root.append(c);
const options = defaultOptions(mod);
for (const kv of (q.get("opt") ?? "").split(",").filter(Boolean)) {
  const [k, v] = kv.split(":");
  options[k] = v === "true" ? true : v === "false" ? false : isNaN(Number(v)) ? v : Number(v);
}
const palette = { accent: { r: 120, g: 140, b: 255 }, base: { r: 18, g: 18, b: 24 }, elevated: { r: 30, g: 30, b: 38 }, fg: { r: 240, g: 240, b: 245 }, dark: true };
const runner = createRunner({ canvas: c, module: mod, options, palette, fps: 30, seed: Number(q.get("seed") ?? 7), preview: q.get("preview") === "1", dprCap: 1 });
runner.setPaused(true);
const W = innerWidth, H = innerHeight;
function step(seconds: number, mx?: number, my?: number, down = false) {
  const n = Math.max(1, Math.round(seconds * 30));
  for (let i = 0; i < n; i++) {
    if (mx !== undefined && my !== undefined) runner.push({ kind: "move", x: mx * W, y: my * H, button: -1, buttons: down ? 1 : 0, delta: 0, alt: false });
    runner.advance(1, 1 / 30);
  }
}
function click(x: number, y: number) {
  runner.push({ kind: "down", x: x * W, y: y * H, button: 0, buttons: 1, delta: 0, alt: false });
  runner.push({ kind: "up", x: x * W, y: y * H, button: 0, buttons: 0, delta: 0, alt: false });
}
(window as any).step = step;
(window as any).click = click;
(window as any).drag = (pts: [number, number][], secondsEach = 1 / 30) => {
  for (const [x, y] of pts) step(secondsEach, x, y, true);
};
// Let images (Paper's noise texture) decode before the clock starts.
await new Promise((r) => setTimeout(r, 400));
const t = Number(q.get("t") ?? 4);
const mx = q.get("mx"), my = q.get("my");
if (q.get("path") === "swirl") {
  // A cursor that sweeps a figure of eight for the whole time (clips of the interaction).
  const n = Math.round(t * 30);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 * Number(q.get("loops") ?? 1.5);
    step(1 / 30, 0.5 + 0.32 * Math.sin(a), 0.5 + 0.25 * Math.sin(a * 2));
  }
} else step(t, mx ? Number(mx) : undefined, my ? Number(my) : undefined);
const ck = q.get("click");
if (ck) {
  const [x, y] = ck.split(",").map(Number);
  click(x, y);
  step(Number(q.get("after") ?? 0.6), x, y);
}
(window as any).ready = true;
