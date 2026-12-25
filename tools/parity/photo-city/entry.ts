// Photo City harness (docs/plans/photo-city.md): the real City Night scene module, full viewport.
//   ?iso=<instant>&lat=&lon=&weather=   window.render(iso) repaints at another instant.
import { LIVING_SCENES } from "../../../src/playground/living/module";
import { setPreviewTime, writeLiving } from "../../../src/playground/living/settings";

const q = new URLSearchParams(location.search);
writeLiving({
  location: { mode: "manual", latitude: Number(q.get("lat") ?? "51.5"), longitude: Number(q.get("lon") ?? "-0.1"), label: "" },
  weather: { online: false, manual: (q.get("weather") ?? "clear") as never },
  motion: "still",
});
addEventListener("lens:photo-city-ready", () => ((window as any).__photoReady = true));
const iso = q.get("iso") ?? new Date().toISOString();
setPreviewTime(new Date(iso));
const c = document.createElement("canvas");
c.style.width = "100vw";
c.style.height = "100vh";
document.getElementById("root")!.append(c);
const mod = LIVING_SCENES.find((m) => m.id === "living-city-night")!;
const pal = { accent: { r: 255, g: 198, b: 112 }, base: { r: 10, g: 12, b: 22 }, elevated: { r: 20, g: 22, b: 32 }, fg: { r: 255, g: 255, b: 255 }, dark: true };
const inst = mod.create({ canvas: c, width: innerWidth, height: innerHeight, dpr: 1, palette: pal, options: {}, seed: 7, preview: q.get("preview") === "1" });
(window as any).render = (when: string) => {
  setPreviewTime(new Date(when));
  inst.render();
};
(window as any).ready = true;
