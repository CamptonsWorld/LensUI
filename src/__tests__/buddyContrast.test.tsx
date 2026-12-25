// Lens Buddy with a Windows contrast theme on (Settings > Accessibility > Contrast themes): drawn in
// that theme's own colours, with a switch to keep its look. And the shared parts of Lens that told
// something only by a shadow or a fill, which a contrast theme takes away.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { LOOKS, contrastPaint, paintFor, type ContrastColours, type RGB } from "../buddy/looks";
import { defaultSettings, readSettings, writeSettings } from "../buddy/store";
import { CONTRAST_COPY } from "../buddy/studio/model";

const read = (p: string) => readFileSync(p, "utf8");
const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as unknown as RGB;
/** WCAG's contrast between two colours. */
const against = (a: RGB, b: RGB): number => {
  const lum = (c: RGB) => {
    const [r, g, bl] = c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/** The four contrast themes Windows 11 comes with. */
const THEMES: Record<string, ContrastColours> = {
  Aquatic: { back: hex("#202020"), text: hex("#ffffff"), mark: hex("#8ee3f0") },
  Desert: { back: hex("#fffaef"), text: hex("#3d3d3d"), mark: hex("#903909") },
  Dusk: { back: hex("#2d3236"), text: hex("#ffffff"), mark: hex("#a1bfde") },
  "Night sky": { back: hex("#000000"), text: hex("#ffffff"), mark: hex("#d6b4fd") },
};

describe("in a contrast theme's colours", () => {
  test.each(Object.entries(THEMES))("%s: a line and eyes that stand out, and nothing told by light alone", (_name, theme) => {
    const p = contrastPaint(theme);
    // The body is the page's own colour, inside a line in the colour of words.
    for (const c of p.tint) expect(c).toEqual(theme.back);
    expect(against(p.rim, theme.back)).toBeGreaterThan(7);
    expect(against(p.eye, p.tint[1])).toBeGreaterThan(7);
    expect(against(p.hair, p.tint[1])).toBeGreaterThan(7);
    expect(p.hairCover).toBe(1);
    // What it wears stands off the body, lit or in its own shade, and so do the dark parts of it.
    const shaded = (c: RGB, k: number) => c.map((v) => v * k) as unknown as RGB;
    for (const worn of [p.wear[0], p.wear[1], p.wear[3]]) expect(against(worn, theme.back)).toBeGreaterThan(4.5);
    expect(against(p.wear[2], theme.back)).toBeGreaterThan(3);
    expect(against(shaded(p.wear[0], 0.6), theme.back)).toBeGreaterThan(2.5);
    // No glow, no cloud, no stars, no pool of light, no soft edge.
    expect([p.nebula, p.stars, p.haloStrength, p.floorStrength, p.chrome, p.holo, p.gloss, p.shade, p.rimStrength]).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(p.edge).toBeLessThan(0.05);
  });

  test("the figure is solid inside its line, with half of the line outside it, and what it wears is one colour only there", () => {
    for (const look of LOOKS) for (const light of [false, true]) expect(paintFor(look, light).plain).toBe(false);
    expect(contrastPaint(THEMES.Aquatic).plain).toBe(true);
    expect(contrastPaint(THEMES.Aquatic).line).toBeGreaterThan(1);
    expect(read("src/buddy/render/arrange.ts")).toContain("paint.plain ? paint.wear[0] : wearMain(style, slot, paint.wear[0])");
    const shaders = read("src/buddy/render/shaders.ts");
    expect(shaders).toContain("bold = step(1.001, uMat.z)");
    // The line is measured by how far off a pixel is, the same on a finger as on the chest.
    expect(shaders).toContain("float line = lined ? lineWide(q) : 0.0");
    // A finger is thinner than two lines: with all of the line inside there would be nothing of it.
    expect(shaders).toContain("return uMat.z > 1.0 ? 0.5 * lineWide(q) : 0.0;");
  });

  test("the colours are asked for by their names, where nothing recolours the answer", () => {
    const css = read("src/buddy/buddy.css");
    const probe = css.slice(css.indexOf(".buddy-probe.is-contrast {"));
    for (const rule of ["forced-color-adjust: none", "background: Canvas", "color: CanvasText", "solid Highlight"]) expect(probe.slice(0, 200)).toContain(rule);
    const hook = read("src/buddy/useLensLook.ts");
    expect(hook).toContain('"(forced-colors: active)"');
    // Going from one contrast theme to another announces nothing: the way back into the window is when it looks.
    expect(hook).toContain('window.addEventListener("focus", update)');
  });
});

describe("keeping its look", () => {
  test("it matches the theme until the person says otherwise, and that is remembered", () => {
    expect(defaultSettings().ownColours).toBe(false);
    const kept = { ...defaultSettings(), ownColours: true };
    expect(readSettings(writeSettings(kept)).ownColours).toBe(true);
    expect(readSettings(JSON.stringify({ ownColours: "yes" })).ownColours).toBe(false);
    expect(readSettings(JSON.stringify({ name: "Pip" })).ownColours).toBe(false);
  });

  test("the switch is in the Look panel, and only while Windows has a contrast theme on", () => {
    const tab = read("src/buddy/studio/LookTab.tsx");
    expect(tab).toContain("{theme.contrast ? <SwitchRow {...CONTRAST_COPY} checked={!ownColours} onChange={(on) => onOwnColours(!on)} /> : null}");
    expect(`${CONTRAST_COPY.title} ${CONTRAST_COPY.line}`).not.toMatch(/[!—]/);
  });

  test("everywhere Buddy lives asks the same choice", () => {
    for (const file of ["src/buddy/studio/BuddyStudio.tsx", "src/surfaces/DeskBuddySurface.tsx", "src/settings/pages/BuddyPage.tsx", "src/studio/editor/BuddyPane.tsx"])
      expect([file, read(file).includes("ownColours={settings.ownColours}")]).toEqual([file, true]);
  });
});

describe("the rest of Lens in a contrast theme", () => {
  /** The rules inside every contrast-theme block of a file. */
  const forced = (file: string) =>
    read(file)
      .split("@media (forced-colors: active) {")
      .slice(1)
      .map((s) => s.slice(0, s.indexOf("\n}\n")))
      .join("\n");

  test("a switch has a knob, a slider shows how far it is, and a key has an edge", () => {
    const shared = forced("src/styles/global.css");
    expect(shared).toContain(":is(.lens-toggle, .cc-toggle)::after");
    expect(shared).toContain(".lens-pill-fill");
    expect(shared).toContain(".sh-fill-fill");
    expect(read("src/components/PillFillBar.tsx")).toContain('className="lens-pill-fill"');
    // The key's edge is an outline, so it steps aside for the focus ring.
    expect(forced("src/styles/raised.css")).toContain(".lens-key:not(:focus-visible)");
  });

  test("the studio's own popovers, eyes and pad", () => {
    const css = forced("src/buddy/studio/studio.css");
    for (const what of [".bst-pop", ".bst-shot", ".bst-eyes i", ".bst-pad-knob"]) expect(css).toContain(what);
  });
});
