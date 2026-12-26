// Lens Buddy (src/buddy, docs/plans/lens-buddy.md): the looks, the two heads, hair, what it wears,
// the framing, the reel, what is remembered, the studio's words and the release gate. All pure: no
// canvas, no window.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import {
  LENS_BLACK, LENS_CLOUD, LENS_CLOUD_BLOBS, LENS_CLOUD_HSL, LENS_CLOUD_LOOPS, LOOKS, MATERIAL_COPY, PALETTE_COPY,
  brightness, cloudAt, colourfulness, drawnByHand, hsl, lookById, lookFor, paintFor, paletteHues, paletteStops, parseColour, toHsl,
  type PaintedFrom, type RGB,
} from "../buddy/looks";
import { MOOD_LABEL, MOVES, moveById } from "../buddy/moves";
import { REEL, REEL_SECONDS, cuesBetween, type ReelCue } from "../buddy/reel";
import { BUILDS, HAND, handShape, soleY } from "../buddy/render/body";
import { PRESSED, STANDS_UP, WAVES, buildHair, hairCover, lockAt, lockTip, waveEdge } from "../buddy/render/hair";
import { EYE_SHAPES, HEAD, HEADS, LASHES, buildHead, headField, headNormal, headRadius } from "../buddy/render/head";
import { HEAD_H, HEAD_Y, SHOTS, SHOT_COPY, blendFrame, fullness, layoutFor, lookAt, onHead, withHeadroom } from "../buddy/render/layout";
import { chain, identity, mul, perspective, project, rotationX, rotationY, rotationZ, scaling, translation } from "../buddy/render/mat4";
import { MeshBuilder, SLOT, meshProblems, smoothPath, spin, type Mesh } from "../buddy/render/mesh";
import { CLOUD_KEPT, CLOUD_KEPT_FULL } from "../buddy/render/arrange";
import { afterFirstFigure, BODY_UNIFORMS, figureShown, figureWasShown, HEAD_UNIFORMS, SQUARES_UNIFORMS, WEAR_UNIFORMS } from "../buddy/render/renderer";
import { BODY_FRAGMENT, BODY_VERTEX, bodyFragment, HEAD_FRAGMENT, HEAD_VERTEX, roundFragment, SQUARES_FRAGMENT, WEAR_FRAGMENT, WEAR_VERTEX } from "../buddy/render/shaders";
import { LIVELY } from "../buddy/render/bodyWear";
import { BODY_WEAR, COVERS_CROWN, FACE_WEAR, HEAD_WEAR, buildBodyWear, buildWear, riseOver, wearScale } from "../buddy/render/wearMeshes";
import { seeded } from "../buddy/spring";
import {
  NAME_MAX, OLD_SETTINGS_KEY, SETTINGS_EDITION, SETTINGS_KEY, STUDIO_TABS, defaultSettings, loadSettings, nameNow, readSettings, saveSettings, styleNow,
  tidyName, watchSettings, withStyle, writeSettings, type BuddySettings,
} from "../buddy/store";
import {
  BUBBLE_WAIT, EYES_COPY, HAIR_COPY, LENS_STATES, LEVEL_COPY, MOVES_COPY, MOVE_PARTS, REEL_KEY, RIG_BARS, RIG_KNOBS, TAB_COPY, TALK_COPY,
  backInBox, hintFor, lensStateForKey, lookLine, lookName, micLine, padWords, pictureLabel, rigIsDefault, sayPlaceholder, statusOf, wearLine, wornCount,
} from "../buddy/studio/model";
import { thumbKey } from "../buddy/studio/thumbs";
import { newSign } from "../buddy/sign";
import { BODY_COPY, BUDDY_NAME, DEFAULT_STYLE, readStyle, styleFor, withLook } from "../buddy/style";
import { BRAIN_COPY, BUDDY_BRAINS, CLAUDE_COPY, CLAUDE_WHICH } from "../buddy/talk/brains";
import { PLAN_COPY } from "../buddy/talk/plan";
import {
  BUDDY_EYES, BUDDY_HAIR, BUDDY_LEVELS, BUDDY_MATERIALS, BUDDY_PALETTES, BUDDY_SHOTS, BUDDY_TEMPERS, BUDDY_WHO, DEFAULT_RIG, WEAR_SLOTS,
  type BuddyRig, type BuddyStyle, type MagicState,
} from "../buddy/types";
import type { MicStatus } from "../buddy/voice";
import { AUTO_COPY, AUTO_WEAR, NO_WEAR, SLOT_COPY, WEAR, WEAR_COLOUR, autoCopy, inHand, noWear, noWearColour, putOn, startWear, wearById, wearFor, wearable, wearingWords } from "../buddy/wear";
import { noShape } from "../buddy/render/shape";
import { TAUGHT_PARTS, TAUGHT_RATE, TAUGHT_SECONDS } from "../buddy/taught";
import { BUDDY_ON } from "../features";
import { withoutHidden } from "../guide/hidden";
import type { GuideIndex } from "../guide/types";
import { ALL_PAGES, PAGES } from "../settings/registry";

const ROOT = join(import.meta.dir, "..", "..");
const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8");
const inUnit = (c: RGB) => c.every((v) => Number.isFinite(v) && v >= 0 && v <= 1);
const ACCENTS: Record<string, RGB> = {
  white: [0.98, 0.98, 0.98], black: [0.035, 0.035, 0.043], blue: [0.231, 0.51, 0.965], yellow: [0.98, 0.8, 0.082],
  mint: [0.29, 0.87, 0.5], rose: [0.957, 0.247, 0.369],
};
/** Every source file under a folder, as { rel, text }. */
function sourcesUnder(dir: string): { rel: string; text: string }[] {
  const out: { rel: string; text: string }[] = [];
  const walk = (d: string) => {
    for (const name of readdirSync(d).sort()) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) {
        if (name !== "__tests__" && name !== "node_modules") walk(p);
      } else if (/\.(ts|tsx)$/.test(name)) out.push({ rel: relative(ROOT, p).split("\\").join("/"), text: readFileSync(p, "utf8") });
    }
  };
  walk(join(ROOT, dir));
  return out;
}

describe("the Lens cloud", () => {
  const css = read("src/styles/lens-cloud.css");

  test("the Buddy's nebula is the orb's: the same six hues, seats and loops as lens-cloud.css", () => {
    const blobs = [...css.matchAll(/\.lens-cloud i:nth-child\((\d)\) \{[^}]*--lc-d: (\d+)s; --lc-x: (-?\d+)%; --lc-y: (-?\d+)%; background: radial-gradient\(circle, hsl\((\d+) (\d+)% (\d+)%\) 0%, transparent (\d+)%\)/g)];
    expect(blobs.length).toBe(6);
    expect(LENS_CLOUD_BLOBS.length).toBe(6);
    for (const m of blobs) {
      const b = LENS_CLOUD_BLOBS[Number(m[1]) - 1];
      expect(b.loop).toBe(Number(m[2]));
      expect([...b.seat]).toEqual([Number(m[3]), Number(m[4])]);
      expect([...b.hsl]).toEqual([Number(m[5]), Number(m[6]), Number(m[7])]);
      // Its colour has faded out 62 % of the way to the corner of its square.
      expect(Number(m[8])).toBe(62);
    }
    expect([...LENS_CLOUD_LOOPS]).toEqual(LENS_CLOUD_BLOBS.map((b) => b.loop));
    expect(LENS_CLOUD.length).toBe(6);
    for (const c of LENS_CLOUD) expect(inUnit(c)).toBe(true);
  });

  test("each blob drifts along the orb's own path", () => {
    const paths = [...css.matchAll(/@keyframes lc-([a-f]) \{ from \{ transform: translate\((-?\d+)%, (-?\d+)%\) scale\(([\d.]+)\);[^}]*\} to \{ transform: translate\((-?\d+)%, (-?\d+)%\) scale\(([\d.]+)\);/g)];
    expect(paths.map((m) => m[1])).toEqual(["a", "b", "c", "d", "e", "f"]);
    paths.forEach((m, i) => {
      const b = LENS_CLOUD_BLOBS[i];
      expect([...b.from]).toEqual([Number(m[2]), Number(m[3])]);
      expect([...b.to]).toEqual([Number(m[5]), Number(m[6])]);
      expect([...b.grow]).toEqual([Number(m[4]), Number(m[7])]);
    });
  });

  test("the whole cloud leans 12 degrees of hue each way over 17 seconds, as the orb does", () => {
    expect(css).toMatch(/animation: lc-hue 17s ease-in-out infinite alternate/);
    expect(css).toMatch(/@keyframes lc-hue \{ from \{ filter: saturate\(1\.35\) hue-rotate\(-12deg\); \} to \{ filter: saturate\(1\.35\) hue-rotate\(12deg\); \} \}/);
    const start = cloudAt(0), end = cloudAt(17), middle = cloudAt(8.5);
    LENS_CLOUD_BLOBS.forEach((b, i) => {
      const [h, s, l] = b.hsl;
      const near = (got: RGB, want: RGB) => got.forEach((v, k) => expect(v).toBeCloseTo(want[k], 6));
      near(start[i].colour, hsl((h + 348) % 360, s, l));
      near(end[i].colour, hsl((h + 12) % 360, s, l));
      near(middle[i].colour, hsl(h, s, l));
    });
  });

  test("it billows: every blob goes out along one straight line and comes back, and never jumps", () => {
    LENS_CLOUD_BLOBS.forEach((b, i) => {
      const at = (t: number) => cloudAt(t)[i];
      const a = at(0), z = at(b.loop);
      // Out, then back to exactly where it began.
      expect(at(2 * b.loop).x).toBeCloseTo(a.x, 9);
      expect(at(2 * b.loop).y).toBeCloseTo(a.y, 9);
      expect(Math.hypot(z.x - a.x, z.y - a.y)).toBeGreaterThan(0.1);
      let last = a;
      for (let t = 0.05; t <= 2 * b.loop; t += 0.05) {
        const p = at(t);
        // On the line from its start to its far end: a drift, never a spin.
        const cross = (p.x - a.x) * (z.y - a.y) - (p.y - a.y) * (z.x - a.x);
        expect(Math.abs(cross)).toBeLessThan(1e-9);
        expect(Math.hypot(p.x - last.x, p.y - last.y)).toBeLessThan(0.02);
        expect(Math.hypot(p.x, p.y)).toBeLessThan(0.75);
        expect(p.reach).toBeGreaterThan(0.3);
        expect(p.reach).toBeLessThan(0.6);
        expect(inUnit(p.colour)).toBe(true);
        last = p;
      }
    });
  });

  test("a blob eases at both ends of its path, as ease-in-out does", () => {
    const b = LENS_CLOUD_BLOBS[0];
    const x = (t: number) => cloudAt(t)[0].x;
    const startStep = Math.abs(x(0.1) - x(0));
    const middleStep = Math.abs(x(b.loop / 2 + 0.05) - x(b.loop / 2 - 0.05));
    const endStep = Math.abs(x(b.loop) - x(b.loop - 0.1));
    expect(startStep).toBeLessThan(middleStep / 5);
    expect(endStep).toBeLessThan(middleStep / 5);
  });

  test("another set of colours rides the same paths: only the hues change", () => {
    for (const palette of BUDDY_PALETTES) {
      const mine = cloudAt(5.5, paletteHues(palette, ACCENTS.blue)), lens = cloudAt(5.5);
      mine.forEach((blob, i) => {
        expect(blob.x).toBe(lens[i].x);
        expect(blob.y).toBe(lens[i].y);
        expect(blob.reach).toBe(lens[i].reach);
        expect(inUnit(blob.colour)).toBe(true);
      });
    }
  });
});

describe("reading colours", () => {
  test("hex, rgb() and the browser's color(srgb …) all read; anything else is null", () => {
    expect(parseColour("#fff")).toEqual([1, 1, 1]);
    expect(parseColour(" #09090B ")!.map((v) => Math.round(v * 255))).toEqual([9, 9, 11]);
    expect(parseColour("rgb(250, 250, 250)")!.map((v) => Math.round(v * 255))).toEqual([250, 250, 250]);
    expect(parseColour("rgb(12 34 56 / 0.5)")!.map((v) => Math.round(v * 255))).toEqual([12, 34, 56]);
    expect(parseColour("rgba(255, 0, 128, 0.4)")!.map((v) => Math.round(v * 255))).toEqual([255, 0, 128]);
    expect(parseColour("color(srgb 0.5 0.25 1)")).toEqual([0.5, 0.25, 1]);
    expect(parseColour("color(srgb 0.98 0.98 0.98 / 0.6)")).toEqual([0.98, 0.98, 0.98]);
    // A mix can land a hair outside 0…1.
    expect(parseColour("color(srgb 1.02 -0.01 0.5)")).toEqual([1, 0, 0.5]);
    for (const junk of ["", "red", "#12", "#12345", "hsl(0 0% 0%)", "color(display-p3 1 0 0)", "rgb()"]) expect(parseColour(junk)).toBeNull();
  });

  test("hsl is CSS's hsl, and a colour turned to hsl and back is the same colour", () => {
    const near = (got: readonly number[], want: readonly number[]) => got.forEach((v, i) => expect(v).toBeCloseTo(want[i], 6));
    near(hsl(0, 100, 50), [1, 0, 0]);
    near(hsl(120, 100, 50), [0, 1, 0]);
    near(hsl(240, 100, 50), [0, 0, 1]);
    near(hsl(0, 0, 50), [0.5, 0.5, 0.5]);
    near(hsl(0, 95, 60), [0.98, 0.22, 0.22]);
    expect(brightness([1, 1, 1])).toBeCloseTo(1, 6);
    expect(brightness([0, 0, 0])).toBe(0);
    expect(colourfulness([0.4, 0.4, 0.4])).toBe(0);
    expect(colourfulness([1, 0, 0])).toBe(1);
    for (const c of [...Object.values(ACCENTS), ...LENS_CLOUD]) {
      const [h, s, l] = toHsl(c);
      near(hsl(h, s, l), c);
    }
    expect(toHsl([0.5, 0.5, 0.5])).toEqual([0, 0, 50]);
  });
});

describe("looks: what it is made of, and its colours", () => {
  // Colours a person might pick for themselves, as far as they go: white, black, grey, pastel and loud.
  const OWN = { white: "#ffffff", black: "#000000", grey: "#808080", pastel: "#ffd6e8", yellow: "#ffff00", blue: "#0000ff" };
  const every = (run: (look: PaintedFrom, light: boolean, accent: RGB, name: string) => void) => {
    for (const material of BUDDY_MATERIALS) {
      for (const light of [false, true]) {
        for (const palette of BUDDY_PALETTES) {
          for (const [who, accent] of Object.entries(ACCENTS)) run({ material, palette }, light, accent, `${material}, ${palette}, ${light ? "light" : "dark"}, ${who} accent`);
        }
        for (const [name, one] of Object.entries(OWN)) {
          for (const [other, two] of Object.entries(OWN)) {
            run({ material, palette: "own", own: [one, two, one, two, one, two] }, light, ACCENTS.blue, `${material}, ${name} and ${other} of its own, ${light ? "light" : "dark"}`);
          }
        }
      }
    }
  };

  test("nine materials and ten ready sets of colours, each with a name and one plain line", () => {
    expect([...BUDDY_MATERIALS]).toEqual(["glass", "matte", "clay", "chrome", "hologram", "line", "cartoon", "pencil", "pixel"]);
    expect(BUDDY_PALETTES.length).toBe(10);
    expect(BUDDY_PALETTES[0]).toBe("lens");
    expect(BUDDY_PALETTES).toContain("accent");
    expect(BUDDY_PALETTES).toContain("mono");
    for (const m of BUDDY_MATERIALS) expect(MATERIAL_COPY[m].label.length).toBeGreaterThan(0);
    for (const p of BUDDY_PALETTES) expect(PALETTE_COPY[p].line.length).toBeGreaterThan(0);
    expect(new Set(BUDDY_PALETTES.map((p) => PALETTE_COPY[p].label)).size).toBe(BUDDY_PALETTES.length);
  });

  test("every pair has a paint for dark and light themes, and every value in it is usable", () => {
    every((look, light, accent, name) => {
      const p = paintFor(look, light, accent);
      expect(p.tint.length).toBe(4);
      expect(p.wear.length).toBe(4);
      expect(p.hues.length).toBe(6);
      for (const c of [...p.tint, ...p.wear, p.rim, p.eye, p.halo, p.hair, p.floor]) {
        if (!inUnit(c)) throw new Error(`${name}: a colour is outside 0…1.`);
      }
      for (const v of [p.nebula, p.rimStrength, p.haloStrength, p.stars, p.chrome, p.holo, p.cel, p.pencil, p.glint, p.gloss, p.shade, p.hairCover, p.floorStrength]) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }
      // Over 1 the line goes round a solid figure (buddyDrawn.test.ts).
      expect(p.line).toBeGreaterThanOrEqual(0);
      expect(p.line).toBeLessThan(2);
      expect(p.edge).toBeGreaterThan(0);
      expect(p.edge).toBeLessThan(0.5);
      for (const [h, s, l] of p.hues) {
        expect(h).toBeGreaterThanOrEqual(0);
        expect(h).toBeLessThan(360);
        expect(s).toBeGreaterThanOrEqual(0);
        expect(s).toBeLessThanOrEqual(100);
        expect(l).toBeGreaterThanOrEqual(0);
        expect(l).toBeLessThanOrEqual(100);
      }
    });
  });

  test("each material is one thing: only glass and the hologram hold a cloud, only chrome mirrors, only line is an outline", () => {
    for (const palette of BUDDY_PALETTES) {
      for (const light of [false, true]) {
        const of = (material: (typeof BUDDY_MATERIALS)[number]) => paintFor({ material, palette }, light, ACCENTS.blue);
        expect(of("glass").nebula).toBe(1);
        for (const m of ["matte", "clay", "chrome", "line", "cartoon", "pencil", "pixel"] as const) expect(of(m).nebula).toBe(0);
        expect(of("hologram").nebula).toBe(palette === "mono" ? 0 : 0.45);
        for (const m of BUDDY_MATERIALS) {
          expect(of(m).chrome).toBe(m === "chrome" ? 1 : 0);
          expect(of(m).holo).toBe(m === "hologram" ? 1 : 0);
          if (!drawnByHand(m)) expect(of(m).line).toBe(m === "line" ? 1 : 0);
          expect(of(m).cel).toBe(drawnByHand(m) ? 1 : 0);
        }
        // Clay is the soft, lit one; matte is flat.
        expect(of("clay").shade).toBeGreaterThan(0.5);
        expect(of("matte").shade).toBe(0);
        expect(of("matte").gloss).toBe(0);
      }
    }
  });

  test("Nebula is the Lens cloud in the orb's own black glass, with stars only where there is a night", () => {
    const nebula = lookById("nebula")!;
    expect({ material: nebula.material, palette: nebula.palette }).toEqual({ material: "glass", palette: "lens" });
    expect(paletteHues("lens")).toBe(LENS_CLOUD_HSL);
    expect(paintFor(nebula, false).tint.every((c) => c === LENS_BLACK)).toBe(true);
    expect(paintFor(nebula, false).stars).toBe(1);
    expect(paintFor(nebula, true).stars).toBe(0);
    // Every glass look sits in the same dark glass; only the cloud inside changes.
    for (const palette of BUDDY_PALETTES) expect(paintFor({ material: "glass", palette }, false).tint[1]).toBe(LENS_BLACK);
  });

  test("Mono has no colour in it at all, whatever it is made of and whatever the accent", () => {
    for (const material of BUDDY_MATERIALS) {
      for (const light of [false, true]) {
        const p = paintFor({ material, palette: "mono" }, light, ACCENTS.rose);
        for (const c of [...p.tint, p.rim, p.eye, p.hair, ...p.wear]) expect(colourfulness(c)).toBeLessThan(0.04);
        for (const [, s] of p.hues) expect(s).toBe(0);
      }
    }
  });

  test("a white, black or grey accent shows no colour, exactly as it does on a switch", () => {
    for (const material of BUDDY_MATERIALS) {
      for (const light of [false, true]) {
        for (const accent of [ACCENTS.white, ACCENTS.black, [0.5, 0.5, 0.5] as RGB]) {
          const p = paintFor({ material, palette: "accent" }, light, accent);
          for (const c of [...p.tint, p.rim, ...p.wear]) expect(colourfulness(c)).toBeLessThan(0.06);
          for (const [, s] of p.hues) expect(s).toBe(0);
        }
      }
    }
  });

  test("the Accent colours keep the accent's own hue, on solid looks and in the cloud", () => {
    for (const light of [false, true]) {
      const face = paintFor({ material: "matte", palette: "accent" }, light, ACCENTS.blue).tint[1];
      expect(face[2]).toBeGreaterThan(face[1]);
      expect(face[1]).toBeGreaterThan(face[0]);
    }
    const [blue] = toHsl(ACCENTS.blue);
    for (const [h] of paletteHues("accent", ACCENTS.blue)) {
      const away = Math.min(Math.abs(h - blue), 360 - Math.abs(h - blue));
      expect(away).toBeLessThanOrEqual(22.001);
    }
    expect(paletteStops("accent", ACCENTS.rose)).toEqual([ACCENTS.rose, ACCENTS.rose, ACCENTS.rose, ACCENTS.rose]);
  });

  test("the eyes can always be seen on a solid face: lit on a dark one, ink on a pale one", () => {
    every((look, light, accent, name) => {
      if (look.material !== "matte" && look.material !== "clay" && look.material !== "chrome") return;
      const p = paintFor(look, light, accent);
      const gap = Math.abs(brightness(p.eye) - brightness(p.tint[1]));
      if (gap < 0.3) throw new Error(`${name}: the eyes are only ${gap.toFixed(2)} from the face.`);
      // Ink eyes throw no light.
      if (brightness(p.eye) < 0.2) expect(p.haloStrength).toBe(0);
    });
  });

  test("an outline can be seen against the desktop it is drawn on", () => {
    for (const palette of BUDDY_PALETTES) {
      for (const [, accent] of Object.entries(ACCENTS)) {
        // Drawn in light on a dark desktop and in ink on a pale one.
        expect(brightness(paintFor({ material: "line", palette }, false, accent).rim)).toBeGreaterThan(0.3);
        expect(brightness(paintFor({ material: "line", palette }, true, accent).rim)).toBeLessThan(0.7);
      }
    }
    // Whatever the person picks for it, black on a dark desktop and white on a pale one too.
    for (const one of Object.values(OWN)) {
      const line = { material: "line", palette: "own", own: Array<string>(6).fill(one) } as const;
      expect(brightness(paintFor(line, false).rim)).toBeGreaterThan(0.3);
      expect(brightness(paintFor(line, true).rim)).toBeLessThan(0.7);
    }
  });

  test("a pale colour is turned down on a dark desktop, so the Buddy never glares", () => {
    const p = paintFor({ material: "matte", palette: "accent" }, false, ACCENTS.white);
    for (const c of p.tint) expect(brightness(c)).toBeLessThan(0.85);
    // A strong colour is left alone.
    const blue = paintFor({ material: "matte", palette: "accent" }, false, ACCENTS.blue);
    expect(colourfulness(blue.tint[1])).toBeGreaterThan(0.4);
  });

  test("the pool under its feet is light on a dark desktop and a shadow on a pale one", () => {
    every((look, light, accent) => {
      const p = paintFor(look, light, accent);
      if (light) expect(brightness(p.floor)).toBe(0);
      else expect(brightness(p.floor)).toBeGreaterThan(0.2);
      expect(p.floorStrength).toBeLessThan(0.3);
    });
  });

  test("twenty-five ready-made looks, five full rows: each has its own name and its own pair, and the first three are the ones wave 1 had", () => {
    expect(LOOKS.length).toBe(25);
    expect(LOOKS.slice(0, 3).map((l) => l.id)).toEqual(["nebula", "obsidian", "accent"]);
    expect(new Set(LOOKS.map((l) => l.id)).size).toBe(LOOKS.length);
    expect(new Set(LOOKS.map((l) => l.label)).size).toBe(LOOKS.length);
    expect(new Set(LOOKS.map((l) => `${l.material}/${l.palette}`)).size).toBe(LOOKS.length);
    for (const l of LOOKS) {
      expect(BUDDY_MATERIALS).toContain(l.material);
      expect(BUDDY_PALETTES).toContain(l.palette);
      if (l.eyes) expect(BUDDY_EYES).toContain(l.eyes);
      expect(lookById(l.id)).toBe(l);
      expect(lookFor(l.material, l.palette)).toBe(l);
    }
    // Every material is in at least one ready-made look.
    for (const m of BUDDY_MATERIALS) expect(LOOKS.some((l) => l.material === m)).toBe(true);
    expect(lookById("plaid")).toBeNull();
    expect(lookFor("line", "ember")).toBeNull();
  });
});

describe("a style: one Buddy's whole look", () => {
  test("both bodies start in Nebula; the slender one starts with hair and lashes, and anyone can have either", () => {
    expect([...BUDDY_WHO]).toEqual(["ray", "iris"]);
    expect(DEFAULT_STYLE.ray).toEqual({ who: "ray", material: "glass", palette: "lens", own: null, eyes: "pill", lashes: false, mouth: true, hair: "none", hairColour: "look", wear: startWear(), wearColour: noWearColour(), sign: newSign(), shape: noShape() });
    expect(DEFAULT_STYLE.iris).toEqual({ who: "iris", material: "glass", palette: "lens", own: null, eyes: "pill", lashes: true, mouth: true, hair: "waves", hairColour: "look", wear: startWear(), wearColour: noWearColour(), sign: newSign(), shape: noShape() });
    expect(BODY_COPY.ray.name).toBe("Broad");
    expect(BODY_COPY.iris.name).toBe("Slender");
    expect(BUDDY_NAME).toBe("Buddy");
    // Hair and lashes are ordinary choices: on the broad body they read back as they were set.
    expect(readStyle({ who: "ray", hair: "waves", lashes: true })).toMatchObject({ who: "ray", hair: "waves", lashes: true });
    // A fresh style each time: dressing one Buddy never dresses the default.
    const mine = styleFor("ray");
    mine.wear.head = "cap";
    expect(DEFAULT_STYLE.ray.wear.head).toBe(AUTO_WEAR);
    expect(styleFor("ray").wear.head).toBe(AUTO_WEAR);
  });

  test("a ready-made look changes what it is made of and its colours, and the eyes only when it has a say", () => {
    const iris: BuddyStyle = { ...styleFor("iris"), eyes: "dot", wear: { ...noWear(), head: "bow" } };
    const chrome = withLook(iris, lookById("chrome")!);
    expect(chrome).toEqual({ ...iris, material: "chrome", palette: "mono" });
    expect(withLook(iris, lookById("petal")!).eyes).toBe("round");
    // Hair, lashes and what it wears are the Buddy's own, not the look's.
    expect(chrome.hair).toBe("waves");
    expect(chrome.wear.head).toBe("bow");
  });

  test("a style read back from anything: what is missing or unknown falls back one choice at a time", () => {
    for (const who of BUDDY_WHO) {
      for (const junk of [null, undefined, 7, "x", [], {}]) expect(readStyle(junk, who)).toEqual(DEFAULT_STYLE[who]);
    }
    const full: BuddyStyle = { who: "iris", material: "clay", palette: "rose", own: ["#112233", "#445566", "#778899", "#aabbcc", "#ddeeff", "#102030"], eyes: "round", lashes: false, mouth: false, hair: "pony", hairColour: "red", wear: { head: "crown", face: "glasses", neck: "scarf", back: "cape", hand: AUTO_WEAR },
      wearColour: { head: "gold", face: "look", neck: "red", back: "ink", hand: "look" },
      sign: { shows: "time", words: "Back in five", was: "wand" },
      shape: { ...noShape(), legs: 0.5, head: -1, waist: 0.25 },
    };
    expect(readStyle(JSON.parse(JSON.stringify(full)))).toEqual(full);
    expect(readStyle({ who: "iris", material: "plaid", palette: 3, eyes: "square", lashes: "yes", hair: "mullet" })).toEqual(DEFAULT_STYLE.iris);
    expect(readStyle({ material: "chrome" }, "iris")).toEqual({ ...DEFAULT_STYLE.iris, material: "chrome" });
    // Wave 1 kept only a look's name.
    expect(readStyle({ look: "obsidian" })).toEqual({ ...DEFAULT_STYLE.ray, material: "matte", palette: "mono" });
    expect(readStyle({ look: "accent" }).palette).toBe("accent");
    expect(readStyle({ look: "plaid" })).toEqual(DEFAULT_STYLE.ray);
  });

  test("it can only wear a thing in the place that thing goes", () => {
    const worn = readStyle({ wear: { head: "glasses", face: "cap", neck: "wand", back: "auto", hand: "cape", feet: "boots" } }).wear;
    expect(worn).toEqual(startWear());
    expect(readStyle({ wear: { hand: "auto" } }).wear.hand).toBe(AUTO_WEAR);
    // Nothing is a choice too, and stays one.
    expect(readStyle({ wear: { head: "none", face: "none", neck: "none", hand: "none" } }).wear).toEqual(noWear());
    expect(readStyle({ wear: "everything" }).wear).toEqual(startWear());
  });
});

describe("what it wears", () => {
  test("one thing in each of five places, ninety-two things in all, each named and described plainly", () => {
    expect([...WEAR_SLOTS]).toEqual(["head", "face", "neck", "back", "hand"]);
    expect(WEAR.length).toBe(92);
    expect(WEAR_SLOTS.map((slot) => wearFor(slot).length)).toEqual([30, 14, 12, 11, 25]);
    expect(new Set(WEAR.map((w) => w.id)).size).toBe(WEAR.length);
    expect(new Set(WEAR.map((w) => w.label)).size).toBe(WEAR.length);
    for (const slot of WEAR_SLOTS) {
      expect(wearFor(slot).length).toBeGreaterThanOrEqual(3);
      expect(SLOT_COPY[slot].label.length).toBeGreaterThan(0);
      expect(SLOT_COPY[slot].none).toBe("Nothing");
    }
    for (const w of WEAR) {
      expect(WEAR_SLOTS).toContain(w.slot);
      expect(w.id).toMatch(/^[a-z]+$/);
      expect(w.id).not.toBe(NO_WEAR);
      expect(w.id).not.toBe(AUTO_WEAR);
      expect(wearById(w.id)).toBe(w);
      expect(wearable(w.slot, w.id)).toBe(true);
      // One plain sentence or two, short enough for the line under the choices.
      expect(w.line).toMatch(/^[A-Z].*\.$/);
      expect(w.line.length).toBeLessThan(48);
      if (w.own) expect(w.own in WEAR_COLOUR).toBe(true);
    }
    expect(wearById("boots")).toBeNull();
  });

  test("a thing comes in its own colour, and a colour the person picked for that place stays", () => {
    const bare = { ...styleFor("ray"), wear: noWear() };
    const santa = putOn(bare, "head", "santa");
    expect([santa.wear.head, santa.wearColour.head]).toEqual(["santa", "red"]);
    // The next hat has no colour of its own, so the red goes with the Santa hat.
    expect(putOn(santa, "head", "cap").wearColour.head).toBe("look");
    expect(putOn(santa, "head", "straw").wearColour.head).toBe("gold");
    expect(putOn(santa, "head", NO_WEAR).wearColour.head).toBe("look");
    // Blue was the person's own idea: it stays whatever is put on.
    const blue = { ...santa, wearColour: { ...santa.wearColour, head: "blue" as const } };
    expect(putOn(blue, "head", "cap").wearColour.head).toBe("blue");
    expect(putOn(blue, "head", "straw").wearColour.head).toBe("blue");
    // Only that place changes, and the style it was given is left as it was.
    expect({ ...santa.wear, head: NO_WEAR }).toEqual(noWear());
    expect(bare.wear).toEqual(noWear());
    expect(bare.wearColour).toEqual(noWearColour());
  });

  test("every place can go bare; every one but its back can follow Lens, and starts that way", () => {
    for (const slot of WEAR_SLOTS) {
      expect(wearable(slot, NO_WEAR)).toBe(true);
      expect(wearable(slot, AUTO_WEAR)).toBe(slot !== "back");
      expect(autoCopy(slot) !== null).toBe(slot !== "back");
      expect(wearable(slot, "boots")).toBe(false);
    }
    expect(wearable("head", "glasses")).toBe(false);
    expect(Object.values(noWear())).toEqual(["none", "none", "none", "none", "none"]);
    expect(startWear()).toEqual({ head: AUTO_WEAR, face: AUTO_WEAR, neck: AUTO_WEAR, back: NO_WEAR, hand: AUTO_WEAR });
  });

  test("what is in its hand is a thing for the hand, or nothing", () => {
    expect(inHand({ wear: { ...noWear(), hand: "mug" } })?.id).toBe("mug");
    // What follows Lens is looked up first (`wearNow`, buddyFollows.test.ts).
    for (const hand of [NO_WEAR, AUTO_WEAR, "cap"]) expect(inHand({ wear: { ...noWear(), hand } })).toBeNull();
  });

  test("what is at the neck, on the back and in the hand is a mesh too, made once for both bodies", () => {
    /** How far from the middle of the neck (or of the hand) each may reach, across, up and down, and to the front and back. */
    const room = { neck: [0.25, [-0.6, 0.02], 0.3], back: [0.65, [-1.6, 0.4], 0.45], hand: [0.55, [-0.5, 1.1], 0.45] } as const;
    for (const slot of ["neck", "back", "hand"] as const) {
      expect([...BODY_WEAR[slot]].sort()).toEqual(wearFor(slot).map((w) => w.id).sort());
      for (const id of BODY_WEAR[slot]) {
        const m = buildBodyWear(id)!;
        expect({ id, problems: meshProblems(m) }).toEqual({ id, problems: [] });
        expect(m.indices.length).toBeGreaterThan(300);
        // Its corners are counted in 16 bits on the graphics card.
        expect(m.positions.length / 3).toBeLessThan(65536);
        for (const s of m.extra) expect(Object.values(SLOT)).toContain(s as (typeof SLOT)[keyof typeof SLOT]);
        const [wide, [low, high], deep] = room[slot];
        for (let i = 0; i < m.positions.length; i += 3) {
          const [x, y, z] = [m.positions[i], m.positions[i + 1], m.positions[i + 2]];
          if (Math.abs(x) > wide || y < low || y > high || Math.abs(z) > deep) throw new Error(`${id} reaches ${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}`);
        }
        // Made once and kept: a second Buddy wearing it costs nothing more.
        expect(buildBodyWear(id)).toBe(m);
      }
    }
    for (const w of [...wearFor("head"), ...wearFor("face")]) expect(buildBodyWear(w.id)).toBeNull();
    expect(buildBodyWear(NO_WEAR)).toBeNull();
    // On the body it was made for it is exactly its own size, and it follows a broader or a narrower one.
    for (const slot of ["neck", "back", "hand"] as const) expect([...wearScale(BUILDS.ray, slot)]).toEqual([1, 1, 1]);
    expect(wearScale(BUILDS.iris, "back")[0]).toBeCloseTo(BUILDS.iris.chest[1] / BUILDS.ray.chest[1], 9);
    expect(wearScale({ ...BUILDS.ray, hand: BUILDS.ray.hand * 1.5 }, "hand")[0]).toBeCloseTo(1.3, 9);
  });

  test("everything held has a way of holding it, and only things that exist move by themselves", () => {
    for (const w of WEAR) expect({ id: w.id, held: w.hold !== undefined }).toEqual({ id: w.id, held: w.slot === "hand" });
    const onBody = [...BODY_WEAR.neck, ...BODY_WEAR.back, ...BODY_WEAR.hand];
    for (const [id, life] of Object.entries(LIVELY)) {
      expect(onBody).toContain(id);
      // A small, slow movement: no more than a few degrees, once every few seconds.
      expect(life.far).toBeLessThanOrEqual(0.2);
      expect(life.pace).toBeLessThan(2);
    }
  });

  test("the body's shaders draw the body and nothing it wears, so they stay small", () => {
    // On a real graphics card in Windows the body's shaders are what a first start waits for: what it
    // wears is meshes, drawn by one short program of their own.
    // Measured without comments, which the compiler never sees.
    const code = (src: string) => src.replace(/\/\/[^\n]*/g, "").replace(/\s+/g, " ").length;
    for (const src of [BODY_FRAGMENT, bodyFragment(true), roundFragment()]) {
      expect(src).not.toMatch(/uWear|backWear|neckWear|handWear/);
      expect(code(src)).toBeLessThan(16_000);
    }
    // The round body has none of what only the flat figure is made of.
    expect(roundFragment()).not.toMatch(/float (?:sdRound|along|seg|handAt|legAt|joinAt)\(|vec4 soft\(|<\/?flat>/);
    expect(code(WEAR_FRAGMENT)).toBeLessThan(4_500);
  });

  test("a hand closes round a handle or a string, and lies open under a mug or a book", () => {
    const grips = Object.fromEntries(wearFor("hand").map((w) => [w.id, w.hold!.grip]));
    // What stands on the hand: cups, books, and small things shown to you.
    const open_ = ["mug", "book", "controller", "popcorn", "teddy", "coconut", "gift", "globe"];
    expect(Object.keys(grips).filter((id) => grips[id] === 0).sort()).toEqual([...open_].sort());
    expect(Object.values(grips).every((g) => g === 0 || g === 1)).toBe(true);
    // A fist is about three quarters of an open hand long: the fingers fold in, and the thumb lies over them.
    const open = HAND.fingers[2][0] + HAND.fingers[2][2], fist = HAND.fist.fingers[1][0] + HAND.fist.fingers[1][2];
    expect(fist / open).toBeGreaterThan(0.65);
    expect(fist / open).toBeLessThan(0.85);
    expect(HAND.fist.thumb[0]).toBeLessThan(HAND.thumb[1][0]);
    expect(HAND.fist.thumb[1]).toBeLessThan(HAND.thumb[1][1]);
    // What it holds is inside the fist: the place a hand grips is short of the folded fingers.
    expect(HAND.grip).toBeGreaterThan(HAND.palm[0]);
    expect(HAND.grip).toBeLessThan(HAND.fist.fingers[1][0]);
    // The left hand holds, or both do, and one that holds something keeps hold of it whatever the move asks of a hand.
    const shut = handShape({ curl: 1, finger: 0, thumb: 0 });
    for (const [curl, finger, thumb] of [[0, 0, 0], [0.5, 0, 0], [1, 1, 0], [0, 0, 1]]) expect(handShape({ curl, finger, thumb }, 1)).toEqual(shut);
    expect(read("src/buddy/render/arrange.ts")).toContain("thumb: pose.thumbL }, hold?.grip ?? 0, hands, 0);");
    expect(read("src/buddy/render/arrange.ts")).toContain("thumb: pose.thumbR }, hold?.both ? hold.grip : 0, hands, 12);");
    // Both ways of drawing the body go by that shape.
    for (const drawn of [BODY_FRAGMENT, roundFragment()]) expect(drawn).toContain("uniform vec4 uHand[6];");
  });

  test("everything for the head and the face is a mesh that fits either head", () => {
    expect([...HEAD_WEAR].sort()).toEqual(wearFor("head").map((w) => w.id).sort());
    expect([...FACE_WEAR].sort()).toEqual(wearFor("face").map((w) => w.id).sort());
    for (const who of BUDDY_WHO) {
      const f = HEADS[who];
      for (const id of [...HEAD_WEAR, ...FACE_WEAR]) {
        const m = buildWear(id, f)!;
        expect({ id, who, problems: meshProblems(m) }).toEqual({ id, who, problems: [] });
        expect(m.indices.length).toBeGreaterThan(30);
        // Each part takes one of the wear shader's six colours.
        for (const slot of m.extra) expect(Object.values(SLOT)).toContain(slot as (typeof SLOT)[keyof typeof SLOT]);
        let lowY = 9, highY = -9, frontZ = -9, outside = 0;
        for (let i = 0; i < m.positions.length; i += 3) {
          lowY = Math.min(lowY, m.positions[i + 1]);
          highY = Math.max(highY, m.positions[i + 1]);
          frontZ = Math.max(frontZ, m.positions[i + 2]);
          if (headField([m.positions[i], m.positions[i + 1], m.positions[i + 2]], f) > -0.02) outside++;
        }
        // It is worn on the head, not floating a head away from it, and most of it shows.
        expect(lowY).toBeGreaterThan(-0.75);
        expect(highY).toBeLessThan(1.3);
        expect(outside / (m.positions.length / 3)).toBeGreaterThan(0.5);
        if ((FACE_WEAR as readonly string[]).includes(id)) {
          // On the face: in front of the skin, over the eyes, or below them for what sits on the nose, the lip or a cheek.
          expect(frontZ).toBeGreaterThan(0.3);
          expect(lowY).toBeLessThan(HEAD.eyeY);
          if (["nose", "moustache", "whiskers", "plaster"].includes(id)) expect(highY).toBeGreaterThan(HEAD.eyeY - 0.2);
          else expect(highY).toBeGreaterThan(HEAD.eyeY);
        } else {
          // On the head: it is above the eyes (a headband is the lowest of them, round the brow).
          expect(highY).toBeGreaterThan(HEAD.eyeY + 0.2);
        }
      }
    }
    // What the body wears turns with the body, not the head.
    for (const w of [...wearFor("neck"), ...wearFor("back"), ...wearFor("hand")]) expect(buildWear(w.id, HEADS.ray)).toBeNull();
    expect(buildWear(NO_WEAR, HEADS.ray)).toBeNull();
  });

  test("a hat goes on over the hair: lifted by the hair on the crown, and never buried in it", () => {
    const o = HEAD.origin;
    /** How much of a mesh is on or outside the hair (or the skin, where there is none). A few hundred places on it are enough to say. */
    const showing = (m: Mesh, who: BuddyWho, hair: BuddyHair, id: string): number => {
      const cover = hairCover(hair, HEADS[who], COVERS_CROWN.includes(id));
      const count = m.positions.length / 3, every = Math.max(1, Math.floor(count / 400)) | 1;
      let out = 0, looked = 0;
      for (let v = 0; v < count; v += every) {
        const i = v * 3;
        looked++;
        const d: [number, number, number] = [m.positions[i] - o[0], m.positions[i + 1] - o[1], m.positions[i + 2] - o[2]];
        const len = Math.hypot(d[0], d[1], d[2]);
        if (len - cover.reach([d[0] / len, d[1] / len, d[2] / len]) > -0.004) out++;
      }
      return out / looked;
    };
    const top = (m: Mesh): number => {
      let high = -9;
      for (let i = 1; i < m.positions.length; i += 3) high = Math.max(high, m.positions[i]);
      return high;
    };
    for (const who of BUDDY_WHO) {
      const f = HEADS[who];
      for (const hair of BUDDY_HAIR) {
        for (const id of HEAD_WEAR) {
          const on = buildWear(id, f, hair)!, bare = buildWear(id, f, "none")!;
          expect({ id, who, hair, problems: meshProblems(on) }).toEqual({ id, who, hair, problems: [] });
          // As much of it shows over hair as on a bare head.
          expect(showing(on, who, hair, id)).toBeGreaterThan(showing(bare, who, "none", id) - 0.1);
          // What sits on top of the head sits that much higher: exactly the hair's thickness there,
          // as the hair lies under that hat (one that covers the crown presses it flat).
          const crown = hairCover(hair, f, COVERS_CROWN.includes(id)).crown;
          if (["cap", "beanie", "tophat", "party"].includes(id)) expect(top(on) - top(bare)).toBeCloseTo(crown, 5);
          // A crown rests on the hair: level hair lifts it by its thickness; hair that is fuller on one side lifts it more.
          if (id === "crown") {
            if (hair === "waves") expect(top(on) - top(bare)).toBeGreaterThan(crown);
            else expect(top(on) - top(bare)).toBeCloseTo(crown, 5);
          }
        }
        // A cap, a beanie and the band of the headphones wrap the head, so nearly all of each is outside the hair.
        for (const id of ["cap", "beanie", "headphones"]) expect(showing(buildWear(id, f, hair)!, who, hair, id)).toBeGreaterThan(0.9);
        // So is a crown, whose band shows all the way round whatever is under it.
        expect(showing(buildWear("crown", f, hair)!, who, hair, "crown")).toBeGreaterThan(0.9);
      }
      // Waves is lifted on the side it sweeps to. A crown rests on both sides of it and tips towards
      // the lower one (the viewer's right), where on level hair it sits level.
      const lean = (hair: BuddyHair): number => {
        const m = buildWear("crown", f, hair)!;
        let left = -9, right = -9;
        for (let i = 0; i < m.positions.length; i += 3) {
          if (m.positions[i] < -0.2) left = Math.max(left, m.positions[i + 1]);
          if (m.positions[i] > 0.2) right = Math.max(right, m.positions[i + 1]);
        }
        return left - right;
      };
      expect(lean("waves")).toBeGreaterThan(0.05);
      expect(lean("waves")).toBeLessThan(0.14);
      for (const hair of BUDDY_HAIR.filter((h) => h !== "waves")) expect(Math.abs(lean(hair))).toBeLessThan(0.02);
      // Under a cap or a beanie the lift is pressed flat. Left as it is, a fifth of the hat would be inside the hair.
      for (const id of ["cap", "beanie"]) {
        const hat = buildWear(id, f, "waves")!;
        const loose = hairCover("waves", f);
        let buried = 0;
        for (let i = 0; i < hat.positions.length; i += 3) {
          const d: [number, number, number] = [hat.positions[i] - o[0], hat.positions[i + 1] - o[1], hat.positions[i + 2] - o[2]];
          const len = Math.hypot(d[0], d[1], d[2]);
          if (len - loose.reach([d[0] / len, d[1] / len, d[2] / len]) <= -0.004) buried++;
        }
        expect(buried / (hat.positions.length / 3)).toBeGreaterThan(0.1);
        expect(showing(hat, who, "waves", id)).toBeGreaterThan(0.95);
      }
      // With no hair named, a hat is built for a bare head.
      for (const id of HEAD_WEAR) expect(buildWear(id, f)!.positions).toEqual(buildWear(id, f, "none")!.positions);
    }
  }, 20_000);

  test("a halo floats clear of whatever is highest: the crown, the hair on it, or a bun", () => {
    for (const who of BUDDY_WHO) {
      const f = HEADS[who];
      for (const hair of BUDDY_HAIR) {
        const halo = buildWear("halo", f, hair)!;
        let low = 9;
        for (let i = 1; i < halo.positions.length; i += 3) low = Math.min(low, halo.positions[i]);
        expect(low).toBeGreaterThan(hairCover(hair, f).top + 0.02);
      }
      // Over a bun it is higher than over anything else.
      expect(riseOver(f, "bun", "halo")).toBeGreaterThan(riseOver(f, "long", "halo") + 0.05);
    }
  });

  test("glasses sit on the face, under the hair: the same whatever the hair is", () => {
    for (const who of BUDDY_WHO) {
      const f = HEADS[who];
      for (const id of FACE_WEAR) {
        const bare = buildWear(id, f, "none")!;
        for (const hair of BUDDY_HAIR) expect(buildWear(id, f, hair)!.positions).toEqual(bare.positions);
      }
    }
  });

  test("how far the head reaches above its bare crown, with its hair and its hat", () => {
    for (const who of BUDDY_WHO) {
      const f = HEADS[who];
      // Bare, it is the crown itself (the mesh is a hair's breadth over the round number).
      expect(riseOver(f, "none", NO_WEAR)).toBeGreaterThanOrEqual(0);
      expect(riseOver(f, "none", NO_WEAR)).toBeLessThan(0.01);
      for (const hair of BUDDY_HAIR) {
        const alone = riseOver(f, hair, NO_WEAR);
        expect(alone).toBeCloseTo(Math.max(0, hairCover(hair, f).top - HEAD.top), 9);
        for (const id of HEAD_WEAR) {
          const rise = riseOver(f, hair, id);
          expect(Number.isFinite(rise) && rise >= 0 && rise < 0.5).toBe(true);
          // The same answer every time it is asked.
          expect(riseOver(f, hair, id)).toBe(rise);
          // Never less than the hair alone, unless the hat tucks a bun away.
          if (!(hair === "bun" && COVERS_CROWN.includes(id))) expect(rise).toBeGreaterThanOrEqual(alone);
        }
        // Things on the face add nothing over the head.
        for (const id of FACE_WEAR) expect(riseOver(f, hair, id)).toBe(alone);
        // Tall hats are tall.
        expect(riseOver(f, hair, "tophat")).toBeGreaterThan(riseOver(f, hair, "cap") + 0.2);
        expect(riseOver(f, hair, "party")).toBeGreaterThan(riseOver(f, hair, "crown"));
      }
    }
  });

  test("a picture of a look is drawn again only when something that shows has changed", () => {
    const base = styleFor("iris");
    const key = (s: BuddyStyle, light = false, accent: RGB = ACCENTS.blue) => thumbKey(s, light, accent);
    expect(key(base)).toBe(key({ ...base, wear: { ...base.wear } }));
    const changes: BuddyStyle[] = [
      { ...base, who: "ray" }, { ...base, material: "clay" }, { ...base, palette: "ember" }, { ...base, eyes: "dot" },
      { ...base, hair: "long" }, { ...base, hairColour: "pink" }, { ...base, palette: "own", own: Array<string>(6).fill("#112233") }, { ...base, lashes: false }, { ...base, wear: { ...base.wear, head: "cap" } },
    ];
    for (const c of changes) expect(key(c)).not.toBe(key(base));
    expect(key(base, true)).not.toBe(key(base, false));
    // Colours of its own only matter while they are on, and the accent only to the colours that follow it.
    expect(key({ ...base, own: Array<string>(6).fill("#112233") })).toBe(key(base));
    expect(key(base, false, ACCENTS.rose)).toBe(key(base, false, ACCENTS.blue));
    const accent = { ...base, palette: "accent" as const };
    expect(key(accent, false, ACCENTS.rose)).not.toBe(key(accent, false, ACCENTS.blue));
  });
});

describe("the two heads", () => {
  for (const who of BUDDY_WHO) {
    const f = HEADS[who];
    const mesh = buildHead(32, 48, f);
    const P = mesh.positions, N = mesh.normals;

    test(`${who}: one head tall, crown near the top, chin near the bottom, widest across the skull`, () => {
      let minX = 9, maxX = -9, minY = 9, maxY = -9, widestY = 0;
      for (let i = 0; i < P.length; i += 3) {
        if (P[i] > maxX) {
          maxX = P[i];
          widestY = P[i + 1];
        }
        minX = Math.min(minX, P[i]);
        minY = Math.min(minY, P[i + 1]);
        maxY = Math.max(maxY, P[i + 1]);
      }
      expect(maxY).toBeGreaterThan(HEAD.top - 0.02);
      expect(maxY).toBeLessThan(HEAD.top + 0.02);
      expect(minY).toBeGreaterThan(HEAD.bottom - 0.03);
      expect(minY).toBeLessThan(HEAD.bottom + 0.03);
      // Taller than wide, and widest above the eyes.
      expect(maxX - minX).toBeGreaterThan(0.6);
      expect(maxX - minX).toBeLessThan(0.8);
      expect(widestY).toBeGreaterThan(HEAD.eyeY);
    });

    test(`${who}: every vertex is on the skin, with a unit normal that points out, and every triangle faces out`, () => {
      const o = HEAD.origin;
      for (let i = 0; i < P.length; i += 3) {
        const p: [number, number, number] = [P[i], P[i + 1], P[i + 2]];
        expect(Math.abs(headField(p, f))).toBeLessThan(1e-4);
        expect(Math.hypot(N[i], N[i + 1], N[i + 2])).toBeCloseTo(1, 4);
        const out = [p[0] - o[0], p[1] - o[1], p[2] - o[2]];
        const dot = (out[0] * N[i] + out[1] * N[i + 1] + out[2] * N[i + 2]) / Math.hypot(out[0], out[1], out[2]);
        expect(dot).toBeGreaterThan(0.5);
      }
      let flat = 0;
      for (let i = 0; i < mesh.indices.length; i += 3) {
        const a = mesh.indices[i] * 3, b = mesh.indices[i + 1] * 3, c = mesh.indices[i + 2] * 3;
        const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
        const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        if (Math.hypot(nx, ny, nz) < 1e-9) {
          flat++;
          continue;
        }
        const cx = (P[a] + P[b] + P[c]) / 3 - o[0], cy = (P[a + 1] + P[b + 1] + P[c + 1]) / 3 - o[1], cz = (P[a + 2] + P[b + 2] + P[c + 2]) / 3 - o[2];
        expect(nx * cx + ny * cy + nz * cz).toBeGreaterThan(0);
      }
      // Only the slivers that meet at the crown and the chin have no area: one per segment at each.
      expect(flat).toBe(96);
      expect(mesh.indices.length).toBe(32 * 48 * 6);
      expect(Math.max(...mesh.indices)).toBe(P.length / 3 - 1);
    });

    test(`${who}: the left side is the mirror of the right`, () => {
      const rnd = seeded(7);
      for (let i = 0; i < 40; i++) {
        const x = rnd() * 2 - 1, y = rnd() * 2 - 1, z = rnd() * 2 - 1;
        const len = Math.hypot(x, y, z) || 1;
        expect(headRadius([x / len, y / len, z / len], f)).toBeCloseTo(headRadius([-x / len, y / len, z / len], f), 9);
      }
    });

    test(`${who}: every shape of eye sits on the front of the face, where the skin still faces you`, () => {
      const skinZ = (x: number, y: number) => {
        let lo = 0, hi = 1;
        for (let i = 0; i < 40; i++) {
          const mid = (lo + hi) / 2;
          if (headField([x, y, mid], f) < 0) lo = mid;
          else hi = mid;
        }
        return (lo + hi) / 2;
      };
      for (const eyes of BUDDY_EYES) {
        const [w, h] = EYE_SHAPES[eyes];
        for (const side of [-1, 1]) {
          const x = side * HEAD.eyeX;
          expect(headNormal([x, HEAD.eyeY, skinZ(x, HEAD.eyeY)], f)[2]).toBeGreaterThan(0.8);
          const outer = side * (HEAD.eyeX + w);
          expect(headNormal([outer, HEAD.eyeY, skinZ(outer, HEAD.eyeY)], f)[2]).toBeGreaterThan(0.6);
        }
        // The eyes are apart, neither crosses the middle of the face, and none is taller than a lid can cover.
        expect(HEAD.eyeX - w).toBeGreaterThan(0.05);
        expect(h).toBeLessThanOrEqual(0.07);
      }
    });
  }

  test("Iris has the same skull as Ray with a narrower jaw and a smaller chin", () => {
    expect(HEADS.iris.jaw.radii[0]).toBeLessThan(HEADS.ray.jaw.radii[0]);
    expect(HEADS.iris.chin.radii[0]).toBeLessThan(HEADS.ray.chin.radii[0]);
    expect(Math.abs(HEADS.iris.skull.radii[1] - HEADS.ray.skull.radii[1])).toBeLessThan(0.01);
    // At the cheek, level with the mouth, her face is the narrower one.
    const cheek = (who: "ray" | "iris") => headRadius([0.94, -0.34, 0], HEADS[who]);
    expect(cheek("iris")).toBeLessThan(cheek("ray"));
  });

  test("the pill is the eye the head was drawn with; the mesh fits 16-bit indices, and one that could not is refused", () => {
    expect([...EYE_SHAPES.pill]).toEqual([HEAD.eyeW, HEAD.eyeH]);
    expect(Object.keys(EYE_SHAPES).sort()).toEqual([...BUDDY_EYES].sort());
    expect((64 + 1) * (96 + 1)).toBeLessThan(65536);
    expect(() => buildHead(300, 300)).toThrow();
  });
});

describe("lashes", () => {
  /** Each lash: where it stands (in eye half-widths towards the outer corner), how it leans from straight up, and how long it is. */
  const lash = Array.from({ length: LASHES.count }, (_, i) => ({
    at: LASHES.from + LASHES.step * i,
    lean: LASHES.lean + LASHES.fan * i,
    length: LASHES.length - LASHES.shorter * Math.abs(i - (LASHES.count - 1) / 2),
  }));

  test("three on top of each eye, fanned towards its outer corner", () => {
    expect(LASHES.count).toBe(3);
    // They stand on the eye, spread over more than half of it, the last near its outer corner.
    for (const l of lash) expect(Math.abs(l.at)).toBeLessThan(0.9);
    expect(lash[2].at - lash[0].at).toBeGreaterThan(1);
    expect(lash[2].at).toBeGreaterThan(0.6);
    expect(lash[0].at).toBeLessThan(0);
    // Fanned: the first leans a little inwards, the last well out, each further than the one before, and all of them up.
    expect(lash[0].lean).toBeLessThan(0);
    expect(lash[0].lean).toBeGreaterThan(-0.4);
    expect(lash[2].lean).toBeGreaterThan(0.6);
    for (let i = 1; i < lash.length; i++) expect(lash[i].lean).toBeGreaterThan(lash[i - 1].lean + 0.3);
    for (const l of lash) expect(Math.abs(l.lean)).toBeLessThan(1);
    // The middle one is the longest. Each is long enough to see beside the eye and shorter than the eye is tall.
    expect(lash[1].length).toBeGreaterThan(lash[0].length);
    expect(lash[0].length).toBe(lash[2].length);
    for (const l of lash) {
      expect(l.length).toBeGreaterThan(0.025);
      expect(l.length).toBeLessThan(EYE_SHAPES.dot[1] * 2);
    }
    // A lash is a fine line: much thinner than it is long.
    expect(LASHES.thick * 2).toBeLessThan(lash[0].length / 2.5);
    expect(LASHES.thick * 2).toBeGreaterThan(0.008);
  });

  test("they read as three whatever the shape of the eye: feet and tips well apart", () => {
    for (const shape of BUDDY_EYES) {
      const [w] = EYE_SHAPES[shape];
      const feet = lash.map((l) => w * l.at);
      const tips = lash.map((l) => [w * l.at + Math.sin(l.lean) * l.length, Math.cos(l.lean) * l.length]);
      for (let i = 1; i < lash.length; i++) {
        // A lash's width of air between one foot and the next, and more than two between the tips.
        expect(feet[i] - feet[i - 1]).toBeGreaterThan(LASHES.thick * 2 * 1.8);
        expect(Math.hypot(tips[i][0] - tips[i - 1][0], tips[i][1] - tips[i - 1][1])).toBeGreaterThan(LASHES.thick * 2 * 3);
        // Tips run on towards the outer corner in the order the feet do: no two lashes cross.
        expect(tips[i][0]).toBeGreaterThan(tips[i - 1][0]);
      }
      // The outermost tip stays beside its own eye: nowhere near the other one, and inside the face.
      expect(HEAD.eyeX + tips[2][0]).toBeLessThan(HEAD.eyeX + w + 0.04);
      expect(HEAD.eyeX + tips[0][0]).toBeGreaterThan(0.05);
    }
  });

  test("the shader draws exactly those, on the eye's top edge as it is now, and only for a Buddy that has them", () => {
    expect(HEAD_FRAGMENT).toContain("float lashAt(vec2 p, float outer, float shut) {");
    expect(HEAD_FRAGMENT).toContain(`for (int i = 0; i < ${LASHES.count}; i++) {`);
    const from = HEAD_FRAGMENT.indexOf("float lashAt(");
    const body = HEAD_FRAGMENT.slice(from, HEAD_FRAGMENT.indexOf("\n}\n", from));
    // Each number the lashes are made of comes from LASHES, written into the shader as it is built.
    for (const v of [LASHES.from, LASHES.step, LASHES.lean, LASHES.fan, LASHES.length, LASHES.shorter, LASHES.thick]) expect(body).toContain(v.toFixed(4));
    // They follow the eye: wider as it shuts, down with a lid that squints, up on the arch of a smile.
    expect(body).toContain("float w = w0 * (1.0 + 0.34 * shut);");
    expect(body).toContain("float lid = mix(h0 * 1.5, h0 * 0.02, uLids.w);");
    expect(body).toContain("float y = mix(top, arch, smile);");
    // One eye's outer corner is to the left, the other's to the right.
    expect(HEAD_FRAGMENT).toMatch(/if \(uPart\.y > 0\.5 && uSharp < 0\.5\) \{\s+dl = min\(dl, lashAt\(pl, -1\.0, uLids\.x\)\);\s+dr = min\(dr, lashAt\(pr, 1\.0, uLids\.y\)\);\s+\}/);
    expect(read("src/buddy/render/renderer.ts")).toContain("gl.uniform4f(u.uPart, isHair ? 1 : 0, style.lashes ? 1 : 0, 0.16 * rig.size, style.mouth ? 1 : 0);");
    // Iris has them, Ray does not, and either can be changed.
    expect(DEFAULT_STYLE.iris.lashes).toBe(true);
    expect(DEFAULT_STYLE.ray.lashes).toBe(false);
  });
});

describe("hair", () => {
  const all = (m: { front: Mesh[]; back: Mesh[] }) => [...m.front, ...m.back];

  test("seven styles, and 'none' is no hair at all", () => {
    expect([...BUDDY_HAIR]).toEqual(["none", "crop", "bob", "waves", "pony", "bun", "long"]);
    expect(BUDDY_HAIR.map((h) => HAIR_COPY[h])).toEqual(["None", "Crop", "Bob", "Waves", "Ponytail", "Bun", "Long"]);
    for (const who of BUDDY_WHO) expect(buildHair("none", HEADS[who])).toEqual({ front: [], back: [] });
    for (const h of BUDDY_HAIR) expect(HAIR_COPY[h].length).toBeGreaterThan(0);
  });

  test("every style fits either head: whole meshes, never inside the skin", () => {
    for (const who of BUDDY_WHO) {
      const f = HEADS[who];
      for (const style of BUDDY_HAIR.filter((h) => h !== "none")) {
        const hair = buildHair(style, f);
        expect(hair.front.length).toBeGreaterThan(0);
        for (const m of all(hair)) {
          expect({ who, style, problems: meshProblems(m) }).toEqual({ who, style, problems: [] });
          expect(m.indices.length).toBeGreaterThan(0);
          for (const e of m.extra) {
            expect(e).toBeGreaterThanOrEqual(0);
            expect(e).toBeLessThanOrEqual(1);
          }
        }
        // The shell over the head: one vertex for every vertex of the head, on or outside the skin.
        const shell = hair.front[0];
        expect(shell.positions.length).toBe(buildHead(undefined, undefined, f).positions.length);
        let hairy = 0, bare = 0;
        for (let v = 0; v < shell.extra.length; v++) {
          const p: [number, number, number] = [shell.positions[v * 3], shell.positions[v * 3 + 1], shell.positions[v * 3 + 2]];
          expect(headField(p, f)).toBeGreaterThan(-1e-3);
          if (shell.extra[v] > 0.5) hairy++;
          else bare++;
        }
        // Hair grows on some of the head and leaves the face bare.
        expect(hairy).toBeGreaterThan(shell.extra.length * 0.2);
        expect(bare).toBeGreaterThan(shell.extra.length * 0.15);
      }
    }
  });

  test("the face is always left open: no hair over the eyes", () => {
    for (const who of BUDDY_WHO) {
      const f = HEADS[who];
      for (const style of BUDDY_HAIR.filter((h) => h !== "none")) {
        const shell = buildHair(style, f).front[0];
        for (let v = 0; v < shell.extra.length; v++) {
          const x = shell.positions[v * 3], y = shell.positions[v * 3 + 1], z = shell.positions[v * 3 + 2];
          const onTheEyes = z > 0.2 && Math.abs(Math.abs(x) - HEAD.eyeX) < 0.05 && Math.abs(y - HEAD.eyeY) < 0.06;
          if (onTheEyes) expect({ who, style, cover: shell.extra[v] }).toEqual({ who, style, cover: 0 });
        }
      }
    }
  });

  test("a ponytail and long hair fall behind the shoulders; a bun sits on top", () => {
    const f = HEADS.iris;
    expect(buildHair("crop", f).back).toEqual([]);
    expect(buildHair("bob", f).back).toEqual([]);
    const lowest = (m: Mesh) => {
      let low = 9;
      for (let i = 1; i < m.positions.length; i += 3) low = Math.min(low, m.positions[i]);
      return low;
    };
    const tail = buildHair("pony", f).back[0], length = buildHair("long", f).back[0];
    expect(lowest(tail)).toBeLessThan(-0.3);
    expect(lowest(length)).toBeLessThan(HEAD.bottom - 0.3);
    const bun = buildHair("bun", f).front[1];
    expect(lowest(bun)).toBeGreaterThan(0.3);
    // Loose parts are all hair.
    for (const m of [tail, length, bun]) expect(m.extra.every((e) => e === 1)).toBe(true);
  });
});

describe("Waves, the hair Iris starts with", () => {
  const o = HEAD.origin;
  const towards = (x: number, y: number, z = 0): [number, number, number] => {
    const d = [x - o[0], y - o[1], z - o[2]], len = Math.hypot(d[0], d[1], d[2]);
    return [d[0] / len, d[1] / len, d[2] / len];
  };
  /** How far the hair of a mesh reaches each way: only where there is hair. */
  const span = (m: Mesh) => {
    const s = { x: [9, -9], y: [9, -9], z: [9, -9] };
    for (let v = 0; v < m.extra.length; v++) {
      if (m.extra[v] < 0.5) continue;
      (["x", "y", "z"] as const).forEach((k, i) => {
        s[k][0] = Math.min(s[k][0], m.positions[v * 3 + i]);
        s[k][1] = Math.max(s[k][1], m.positions[v * 3 + i]);
      });
    }
    return s;
  };
  /** A sheet is a grid: every vertex of a row is at one height. How many there are in a row. */
  const perRow = (m: Mesh): number => {
    let count = 1;
    while (count < m.extra.length && m.positions[count * 3 + 1] === m.positions[1]) count++;
    return count;
  };

  test("it is to the shoulders: a shell over the head, a sheet over each shoulder and one down the back", () => {
    expect(DEFAULT_STYLE.iris.hair).toBe("waves");
    for (const who of BUDDY_WHO) {
      const hair = buildHair("waves", HEADS[who]);
      // Over the head; a sheet over each shoulder and the hair's thickness beside each cheek, drawn
      // with the head and so in front of the body; and the rest down the back, drawn behind it.
      expect(hair.front.length).toBe(5);
      expect(hair.back.length).toBe(1);
      const [shell, right, left] = hair.front, back = hair.back[0];
      expect(span(right).x[0]).toBeGreaterThan(0.1);
      expect(span(left).x[1]).toBeLessThan(-0.1);
      expect(span(back).z[1]).toBeLessThan(0);
      for (const m of [right, left, back]) {
        // They come out from under the shell at the temples…
        expect(span(m).y[1]).toBeGreaterThan(0);
        expect(span(m).y[1]).toBeLessThan(WAVES.rise + 0.01);
        // …and end on the shoulders: well below the chin (−0.5), above where the arms begin (about −1.1).
        expect(span(m).y[0]).toBeLessThan(-0.9);
        expect(span(m).y[0]).toBeGreaterThan(-1.1);
        expect(span(m).y[0]).toBeGreaterThan(WAVES.foot);
      }
      // The shell ends below the ears, where the lengths have already taken over.
      expect(span(shell).y[0]).toBeLessThan(WAVES.ends);
      expect(span(shell).y[0]).toBeGreaterThan(-0.5);
      // Full at the sides: wider than the head where it flares, and never as wide as the shoulders (about 0.78).
      for (const wide of [span(right).x[1], -span(left).x[0]]) {
        expect(wide).toBeGreaterThan(0.5);
        expect(wide).toBeLessThan(0.7);
      }
      // The three sheets meet behind the ears, on the same line, so nothing shows between them.
      const seamOf = (m: Mesh, last: boolean): number[] => {
        const n = perRow(m), out: number[] = [];
        for (let v = last ? n - 1 : 0; v < m.extra.length; v += n) out.push(m.positions[v * 3], m.positions[v * 3 + 1], m.positions[v * 3 + 2], m.extra[v]);
        return out;
      };
      expect(seamOf(right, true)).toEqual(seamOf(back, false));
      expect(seamOf(back, true)).toEqual(seamOf(left, false));
    }
  });

  test("it is parted to one side: thinnest along the parting, and lifted where it sweeps to", () => {
    expect(WAVES.part).toBeGreaterThan(0.05);
    expect(WAVES.part).toBeLessThan(0.15);
    for (const who of BUDDY_WHO) {
      const f = HEADS[who];
      const cover = hairCover("waves", f);
      const thick = (x: number, z = 0): number => cover.reach(towards(x, 0.5, z)) - headRadius(towards(x, 0.5, z), f);
      for (const z of [-0.1, 0, 0.1]) {
        expect(thick(WAVES.part, z)).toBeLessThan(thick(WAVES.part + 0.08, z) - 0.008);
        expect(thick(WAVES.part, z)).toBeLessThan(thick(WAVES.part - 0.08, z) - 0.008);
      }
      // The lift is on the other side of the parting from the short side.
      expect(thick(-0.25)).toBeGreaterThan(thick(0.25) + 0.05);
      /** How low the hair comes on the forehead at one place across it: the lowest height at which the skin there is under hair. */
      const hairline = (style: BuddyHair, x: number): number => {
        const hair = hairCover(style, f);
        let low = 9;
        for (let y = 0.45; y > 0.05; y -= 0.004) {
          let lo = 0, hi = 0.7;
          for (let i = 0; i < 30; i++) {
            const mid = (lo + hi) / 2;
            if (headField([x, y, mid], f) < 0) lo = mid;
            else hi = mid;
          }
          const d = towards(x, y, lo);
          if (hair.reach(d) - headRadius(d, f) > 0.012) low = y;
        }
        return low;
      };
      // The hairline is highest at the parting. From there it falls away quickly on the short side and
      // sweeps across the forehead on the long one, so over the brows it is lower on the long side.
      const top = hairline("waves", WAVES.part);
      expect(top).toBeGreaterThan(0.25);
      expect(top).toBeLessThan(0.35);
      expect(hairline("waves", -0.12)).toBeLessThan(hairline("waves", 0.12) - 0.04);
      expect(hairline("waves", -0.2)).toBeLessThan(hairline("waves", 0.2) - 0.04);
      for (const x of [-0.2, -0.12, 0.2]) expect(hairline("waves", x)).toBeLessThan(top - 0.01);
      // It stays above the eyes all the way across.
      for (const x of [-0.2, -0.12, 0, 0.12, 0.2]) expect(hairline("waves", x)).toBeGreaterThan(HEAD.eyeY + EYE_SHAPES.pill[1] + 0.1);
      // A bob's fringe, for one, is the same on both sides.
      for (const x of [0.05, 0.12, 0.2]) expect(hairline("bob", -x)).toBeCloseTo(hairline("bob", x), 6);
    }
  });

  test("it is wavy: going down any part of it the hair swings out and in again, more than once", () => {
    for (const who of BUDDY_WHO) {
      const hair = buildHair("waves", HEADS[who]);
      for (const m of [hair.front[1], hair.front[2], hair.back[0]]) {
        const n = perRow(m);
        for (const part of [0.25, 0.5, 0.75]) {
          // How far out from the line it hangs round, row by row going down, between the ears and the shoulders.
          const out: number[] = [];
          for (let v = Math.round(part * (n - 1)); v < m.extra.length; v += n) {
            const y = m.positions[v * 3 + 1];
            if (m.extra[v] >= 0.5 && y < -0.25 && y > -0.95) out.push(Math.hypot(m.positions[v * 3], m.positions[v * 3 + 2] - WAVES.axis));
          }
          let turns = 0, way = 0;
          for (let i = 1; i < out.length; i++) {
            const now = Math.sign(out[i] - out[i - 1]);
            if (now !== 0 && way !== 0 && now !== way) turns++;
            if (now !== 0) way = now;
          }
          expect(out.length).toBeGreaterThan(20);
          expect(turns).toBeGreaterThanOrEqual(2);
          // A wave is a swing of some hundredths of a head: enough to see, never a zigzag.
          expect(Math.max(...out) - Math.min(...out)).toBeGreaterThan(0.05);
          for (let i = 1; i < out.length; i++) expect(Math.abs(out[i] - out[i - 1])).toBeLessThan(0.06);
        }
      }
    }
    // One wave is nearly half a head from crest to crest, so there are about two of them between the ears and the shoulders.
    expect((WAVES.ends - WAVES.length) / WAVES.wave).toBeGreaterThan(1.4);
    expect((WAVES.ends - WAVES.length) / WAVES.wave).toBeLessThan(2.2);
  });

  test("it falls in locks: sixteen round the head, numbered in order, each with a tip of its own", () => {
    for (const y of [-0.3, -0.5, -0.8]) {
      const ids: number[] = [];
      for (let a = 0; a < Math.PI * 2; a += 0.004) {
        const { id, across } = lockAt(a, y);
        expect(across).toBeGreaterThanOrEqual(-1);
        expect(across).toBeLessThan(1);
        if (ids[ids.length - 1] !== id) ids.push(id);
      }
      for (let i = 1; i < ids.length; i++) expect(ids[i]).toBe(ids[i - 1] + 1);
      // Sixteen, or seventeen where the first one is met again at the end of the turn.
      expect(ids.length).toBeGreaterThanOrEqual(WAVES.locks);
      expect(ids.length).toBeLessThanOrEqual(WAVES.locks + 1);
    }
    // A lock sways as it falls: followed straight down, the place it is across the lock moves one way and back.
    const across = [-0.3, -0.4, -0.5, -0.6, -0.7].map((y) => lockAt(1.3, y)).map((l) => l.id + (l.across + 1) / 2);
    expect(Math.max(...across) - Math.min(...across)).toBeGreaterThan(0.2);
    expect(Math.max(...across) - Math.min(...across)).toBeLessThan(0.5);
    // The tips are on the shoulders, spread over a tenth of a head, and no lock ends level with the one beside it.
    const tips = Array.from({ length: WAVES.locks + 1 }, (_, id) => lockTip(id));
    for (const t of tips) expect(Math.abs(t - WAVES.length)).toBeLessThan(0.06);
    expect(Math.max(...tips) - Math.min(...tips)).toBeGreaterThan(0.08);
    for (let id = 0; id < WAVES.locks; id++) expect(Math.abs(lockTip(id) - lockTip(id + 1))).toBeGreaterThan(0.004);
    // The sheets carry on below the longest of them, so no tip is cut off by the sheet's own edge.
    expect(WAVES.foot).toBeLessThan(Math.min(...tips) - 0.05);
  });

  test("the face is left open: the hair's edge comes forward from the temple, in across the cheek, and out again at the ends", () => {
    for (const side of [-1, 1]) {
      const temple = waveEdge(WAVES.rise, side), eyes = waveEdge(HEAD.eyeY, side), jaw = waveEdge(-0.62, side), ends = waveEdge(-1, side);
      // At the height of the eyes it is well clear of them, lashes and all.
      expect(eyes).toBeGreaterThan(HEAD.eyeX + EYE_SHAPES.wide[0] + 0.05);
      expect(temple).toBeGreaterThan(eyes);
      expect(jaw).toBeLessThan(eyes - 0.05);
      expect(ends).toBeGreaterThan(jaw + 0.05);
      // It never closes over the neck, and never opens wider than the head.
      for (let y = WAVES.rise; y >= WAVES.foot; y -= 0.02) {
        expect(waveEdge(y, side)).toBeGreaterThan(0.15);
        expect(waveEdge(y, side)).toBeLessThan(0.36);
      }
    }
    // The two sides are alike, a wave out of step with each other, never mirror images all the way down.
    let apart = 0;
    for (let y = WAVES.rise; y >= WAVES.foot; y -= 0.02) apart = Math.max(apart, Math.abs(waveEdge(y, 1) - waveEdge(y, -1)));
    expect(apart).toBeGreaterThan(0.005);
    expect(apart).toBeLessThan(0.03);
    for (const who of BUDDY_WHO) {
      const hair = buildHair("waves", HEADS[who]);
      // The sheets over the shoulders stop at that edge: in front of the ears no hair is nearer the middle than it.
      for (const [m, side] of [[hair.front[1], 1], [hair.front[2], -1]] as const) {
        for (let v = 0; v < m.extra.length; v++) {
          const x = m.positions[v * 3], y = m.positions[v * 3 + 1], z = m.positions[v * 3 + 2];
          if (m.extra[v] >= 0.5 && z > WAVES.axis + 1e-4) expect(x * side).toBeGreaterThan(waveEdge(y, side) - 1e-4);
        }
      }
      // The hair has thickness there: a wall runs straight back from the edge to the ears, facing the middle of the face.
      for (const [wall, side] of [[hair.front[3], 1], [hair.front[4], -1]] as const) {
        expect(meshProblems(wall)).toEqual([]);
        for (let v = 0; v < wall.extra.length; v++) {
          const x = wall.positions[v * 3], y = wall.positions[v * 3 + 1], z = wall.positions[v * 3 + 2];
          expect(x * side).toBeCloseTo(waveEdge(y, side), 3);
          expect(z).toBeGreaterThanOrEqual(0.02 - 1e-6);
          expect(wall.normals[v * 3] * side).toBeLessThan(-0.9);
        }
        // Every triangle of it is wound to face the middle.
        for (let i = 0; i < wall.indices.length; i += 3) {
          const [a, b, c] = [wall.indices[i], wall.indices[i + 1], wall.indices[i + 2]].map((k) => [wall.positions[k * 3], wall.positions[k * 3 + 1], wall.positions[k * 3 + 2]]);
          const facing = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
          expect(facing * side).toBeLessThanOrEqual(0);
        }
      }
    }
  });

  test("its sheets face outwards, and are lit as the shell is where they lie on it", () => {
    for (const who of BUDDY_WHO) {
      const hair = buildHair("waves", HEADS[who]);
      for (const m of [hair.front[1], hair.front[2], hair.back[0]]) {
        // Wound counter-clockwise seen from outside: every triangle faces away from the line the hair hangs round.
        for (let i = 0; i < m.indices.length; i += 3) {
          const [a, b, c] = [m.indices[i], m.indices[i + 1], m.indices[i + 2]].map((k) => [m.positions[k * 3], m.positions[k * 3 + 1], m.positions[k * 3 + 2]]);
          const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
          const nx = u[1] * w[2] - u[2] * w[1], nz = u[0] * w[1] - u[1] * w[0];
          expect(nx * a[0] + nz * (a[2] - WAVES.axis)).toBeGreaterThanOrEqual(0);
        }
        // Every normal is a unit, and points away from that line too.
        for (let v = 0; v < m.extra.length; v++) {
          const nx = m.normals[v * 3], ny = m.normals[v * 3 + 1], nz = m.normals[v * 3 + 2];
          expect(Math.hypot(nx, ny, nz)).toBeCloseTo(1, 4);
          if (m.extra[v] >= 0.5) expect(nx * m.positions[v * 3] + nz * (m.positions[v * 3 + 2] - WAVES.axis)).toBeGreaterThan(0);
        }
      }
    }
  });
});

describe("hair, under a hat", () => {
  test("under a hat that covers the crown a bun is tucked away and the lift of Waves is pressed flat; a band, a bow or a pair of ears leaves the hair alone", () => {
    for (const id of COVERS_CROWN) expect((HEAD_WEAR as readonly string[]).includes(id)).toBe(true);
    // Every hat with a crown of its own does; what is only set on the head, or goes round it, does not.
    expect(HEAD_WEAR.filter((id) => !COVERS_CROWN.includes(id)).sort()).toEqual([
      "antenna", "antlers", "blossoms", "bow", "bunny", "cat", "cloud", "crown", "earmuffs", "flower", "halo", "headband", "headphones", "helmet", "horns", "party", "sprout",
    ]);
    expect([...STANDS_UP]).toEqual(["bun", "waves"]);
    expect([...PRESSED]).toEqual(["waves"]);
    for (const style of PRESSED) expect(STANDS_UP.includes(style)).toBe(true);
    for (const who of BUDDY_WHO) {
      const f = HEADS[who];
      const out = buildHair("bun", f), tucked = buildHair("bun", f, true);
      expect(out.front.length).toBe(2);
      expect(tucked.front.length).toBe(1);
      // The hair over the head is the same either way: only the ball on top goes.
      expect(tucked.front[0]).toBe(out.front[0]);
      expect(hairCover("bun", f, true).top).toBeLessThan(hairCover("bun", f).top - 0.08);
      // Waves keeps every part, and its lengths are the very same meshes: only the shell over the head is another shape.
      const loose = buildHair("waves", f), pressed = buildHair("waves", f, true);
      expect(pressed.front.length).toBe(loose.front.length);
      for (let i = 1; i < loose.front.length; i++) expect(pressed.front[i]).toBe(loose.front[i]);
      expect(pressed.back).toEqual(loose.back);
      expect(pressed.back[0]).toBe(loose.back[0]);
      expect(pressed.front[0]).not.toBe(loose.front[0]);
      expect(meshProblems(pressed.front[0])).toEqual([]);
      expect(pressed.front[0].positions.length).toBe(loose.front[0].positions.length);
      // Pressed, it lies as close over the crown as a bob does, and is lower than it was by the lift.
      const flat = hairCover("waves", f, true), lifted = hairCover("waves", f);
      expect(flat.top).toBeLessThan(lifted.top - 0.01);
      expect(flat.crown).toBeLessThan(lifted.crown - 0.01);
      expect(Math.abs(flat.crown - hairCover("bob", f).crown)).toBeLessThan(0.01);
      // The lift is on the side the hair sweeps to (the viewer's left): that is where pressing changes it, and nowhere below the ears.
      const o = HEAD.origin;
      const towards = (x: number, y: number, z = 0): [number, number, number] => {
        const d = [x - o[0], y - o[1], z - o[2]], len = Math.hypot(d[0], d[1], d[2]);
        return [d[0] / len, d[1] / len, d[2] / len];
      };
      expect(lifted.reach(towards(-0.25, 0.5)) - flat.reach(towards(-0.25, 0.5))).toBeGreaterThan(0.05);
      expect(lifted.reach(towards(0.25, 0.5)) - flat.reach(towards(0.25, 0.5))).toBeLessThan(0.005);
      for (const x of [-0.4, 0.4]) expect(lifted.reach(towards(x, -0.1))).toBeCloseTo(flat.reach(towards(x, -0.1)), 4);
      // Nothing else stands up through a hat, so nothing else changes: it is the same hair, built once.
      for (const style of BUDDY_HAIR.filter((h) => !STANDS_UP.includes(h))) {
        expect(buildHair(style, f, true)).toBe(buildHair(style, f));
        expect(hairCover(style, f, true)).toBe(hairCover(style, f));
      }
      // Asked for again, each is the one already built.
      expect(buildHair("waves", f, true)).toBe(pressed);
      expect(buildHair("waves", f)).toBe(loose);
    }
  });

  test("what a hat is told about the hair: where its outside is, how thick it is on top, and how high it goes", () => {
    const dirs: [number, number, number][] = [];
    for (let i = 0; i < 60; i++) {
      const y = 1 - (2 * (i + 0.5)) / 60, r = Math.sqrt(1 - y * y), a = i * 2.399963;
      dirs.push([Math.cos(a) * r, y, Math.sin(a) * r]);
    }
    for (const who of BUDDY_WHO) {
      const f = HEADS[who];
      const bald = hairCover("none", f);
      expect(bald.crown).toBe(0);
      expect(bald.top).toBeCloseTo(HEAD.origin[1] + headRadius([0, 1, 0], f), 9);
      for (const d of dirs) expect(bald.reach(d)).toBe(headRadius(d, f));
      for (const style of BUDDY_HAIR.filter((h) => h !== "none")) {
        const cover = hairCover(style, f);
        // A few hundredths of a head thick on top: enough to see, never a helmet.
        expect(cover.crown).toBeGreaterThan(0.025);
        expect(cover.crown).toBeLessThan(0.07);
        expect(cover.top).toBeGreaterThanOrEqual(HEAD.origin[1] + headRadius([0, 1, 0], f) + cover.crown - 1e-9);
        // Never inside the skin, and exactly the skin where the face is left open.
        for (const d of dirs) expect(cover.reach(d)).toBeGreaterThanOrEqual(headRadius(d, f));
        const eye: [number, number, number] = [HEAD.eyeX, HEAD.eyeY - HEAD.origin[1], 0.42];
        const len = Math.hypot(eye[0], eye[1], eye[2]);
        const towardsEye: [number, number, number] = [eye[0] / len, eye[1] / len, eye[2] / len];
        expect(cover.reach(towardsEye)).toBe(headRadius(towardsEye, f));
        // It is the shell the hair is drawn with: the same reach as the mesh has along the same ray.
        const shell = buildHair(style, f).front[0];
        for (let v = 0; v < shell.extra.length; v += 97) {
          const p = [shell.positions[v * 3] - HEAD.origin[0], shell.positions[v * 3 + 1] - HEAD.origin[1], shell.positions[v * 3 + 2] - HEAD.origin[2]];
          const far = Math.hypot(p[0], p[1], p[2]);
          expect(cover.reach([p[0] / far, p[1] / far, p[2] / far])).toBeCloseTo(far, 5);
        }
      }
      // A bun stands well above the hair on the crown; the lift of Waves a little.
      expect(hairCover("bun", f).top).toBeGreaterThan(hairCover("crop", f).top + 0.08);
      expect(hairCover("waves", f).top).toBeGreaterThan(hairCover("bob", f).top + 0.01);
      expect(hairCover("waves", f).top).toBeLessThan(hairCover("bun", f).top - 0.05);
    }
  });
});

describe("the mesh kit", () => {
  test("a ball, a tube, a ring, a turned profile and a zigzag band are all whole meshes", () => {
    const makes: Record<string, (b: MeshBuilder) => void> = {
      ball: (b) => b.ball([0, 0, 0], [0.2, 0.3, 0.4], SLOT.main),
      "half a ball": (b) => b.ball([0, 0, 0], [0.2, 0.2, 0.2], SLOT.main, { from: 0, to: 0.5 }),
      tube: (b) => b.tube([[0, 0, 0], [0, 0.2, 0], [0.2, 0.3, 0]], 0.03, SLOT.metal),
      "tapered tube": (b) => b.tube([[0, 0, 0], [0, 0.2, 0], [0.2, 0.3, 0.1]], [0.04, 0.03, 0.01], SLOT.metal),
      "closed tube": (b) => b.tube([[0.2, 0, 0], [0, 0, 0.2], [-0.2, 0, 0], [0, 0, -0.2]], 0.02, SLOT.dark, { closed: true }),
      ring: (b) => b.ring([0, 0, 0], [0.2, 0.25], 0.02, SLOT.glow),
      turned: (b) => b.turned([[0.2, 0], [0.18, 0.1], [0.1, 0.25], [0.001, 0.3]], SLOT.main),
      zigzag: (b) => b.zigzag(0.2, 0, 0.05, 0.12, 5, SLOT.metal),
    };
    for (const [name, make] of Object.entries(makes)) {
      const b = new MeshBuilder();
      make(b);
      const m = b.build();
      expect({ name, problems: meshProblems(m) }).toEqual({ name, problems: [] });
      expect(m.indices.length).toBeGreaterThan(0);
      expect(b.count).toBe(m.positions.length / 3);
    }
  });

  test("a ball is as big as it was asked to be, and its normals point out", () => {
    const m = new MeshBuilder().ball([1, 2, 3], [0.2, 0.3, 0.4], SLOT.main).build();
    let maxX = -9, maxY = -9, maxZ = -9;
    for (let i = 0; i < m.positions.length; i += 3) {
      maxX = Math.max(maxX, m.positions[i] - 1);
      maxY = Math.max(maxY, m.positions[i + 1] - 2);
      maxZ = Math.max(maxZ, m.positions[i + 2] - 3);
      const out = (m.positions[i] - 1) * m.normals[i] + (m.positions[i + 1] - 2) * m.normals[i + 1] + (m.positions[i + 2] - 3) * m.normals[i + 2];
      expect(out).toBeGreaterThan(0);
    }
    expect(maxX).toBeCloseTo(0.2, 2);
    expect(maxY).toBeCloseTo(0.3, 2);
    expect(maxZ).toBeCloseTo(0.4, 2);
  });

  test("placing moves and turns what is made inside it, and placings nest", () => {
    const near = (got: readonly number[], want: readonly number[]) => want.forEach((v, i) => expect(got[i]).toBeCloseTo(v, 6));
    // About x, then y, then z.
    near(spin([0, 1, 0], [Math.PI / 2, 0, 0]), [0, 0, 1]);
    near(spin([0, 0, 1], [0, Math.PI / 2, 0]), [1, 0, 0]);
    near(spin([1, 0, 0], [0, 0, Math.PI / 2]), [0, 1, 0]);
    const plain = new MeshBuilder().ball([0, 0, 0], [0.1, 0.1, 0.1], 0).build();
    const moved = new MeshBuilder().place([1, 0, 0], [0, 0, 0], () => undefined).place([0, 2, 0], [0, 0, 0], function (this: void) {}).build();
    expect(moved.positions.length).toBe(0);
    const b = new MeshBuilder();
    b.place([1, 0, 0], [0, 0, 0], () => b.place([0, 2, 0], [0, 0, 0], () => b.ball([0, 0, 0], [0.1, 0.1, 0.1], 0)));
    const nested = b.build();
    for (let i = 0; i < plain.positions.length; i += 3) {
      expect(nested.positions[i]).toBeCloseTo(plain.positions[i] + 1, 6);
      expect(nested.positions[i + 1]).toBeCloseTo(plain.positions[i + 1] + 2, 6);
      expect(nested.positions[i + 2]).toBeCloseTo(plain.positions[i + 2], 6);
    }
    expect(meshProblems(nested)).toEqual([]);
  });

  test("a smoothed path passes through every point it was given", () => {
    const points: [number, number, number][] = [[0, 0, 0], [1, 2, 0], [2, 1, 1], [3, 3, 3]];
    const { path, radii } = smoothPath(points, [0.1, 0.2, 0.3, 0.05], 5);
    expect(path.length).toBe((points.length - 1) * 5 + 1);
    expect(radii.length).toBe(path.length);
    points.forEach((p, i) => {
      p.forEach((v, k) => expect(path[i * 5][k]).toBeCloseTo(v, 9));
    });
    expect(radii[0]).toBeCloseTo(0.1, 9);
    expect(radii[radii.length - 1]).toBeCloseTo(0.05, 9);
    for (const r of radii) expect(r).toBeGreaterThan(0);
  });

  test("a damaged mesh is caught, and one too big for 16-bit indices is refused", () => {
    const good = new MeshBuilder().ball([0, 0, 0], [0.1, 0.1, 0.1], 0).build();
    expect(meshProblems({ ...good, indices: new Uint16Array([0, 1, 60000]) }).join(" ")).toContain("past the last vertex");
    expect(meshProblems({ ...good, indices: new Uint16Array([0, 1]) }).join(" ")).toContain("whole triangles");
    expect(meshProblems({ ...good, extra: new Float32Array(1) }).join(" ")).toContain("one number per vertex");
    const nan = new Float32Array(good.positions);
    nan[4] = Number.NaN;
    expect(meshProblems({ ...good, positions: nan }).join(" ")).toContain("not a number");
    const long = new Float32Array(good.normals);
    long[0] = 3;
    expect(meshProblems({ ...good, normals: long }).join(" ")).toContain("long");
    const big = new MeshBuilder();
    for (let i = 0; i < 40; i++) big.ball([0, 0, 0], [0.1, 0.1, 0.1], 0, { rings: 40, segments: 48 });
    expect(() => big.build()).toThrow();
  });
});

describe("the maths behind the camera", () => {
  const near = (got: readonly number[], want: readonly number[]) => want.forEach((v, i) => expect(got[i]).toBeCloseTo(v, 6));

  test("moves, turns and sizes land points where they should", () => {
    near(project(identity(), [1, 2, 3]), [1, 2, 3, 1]);
    near(project(translation(1, -2, 3), [1, 1, 1]), [2, -1, 4, 1]);
    near(project(scaling(2), [1, 2, 3]), [2, 4, 6, 1]);
    // A turn about +y swings the face (+z) to the viewer's right (+x).
    near(project(rotationY(Math.PI / 2), [0, 0, 1]), [1, 0, 0, 1]);
    // A turn about +x tips the crown (+y) towards the viewer (+z).
    near(project(rotationX(Math.PI / 2), [0, 1, 0]), [0, 0, 1, 1]);
    // A turn about +z tips the crown to the viewer's left (−x).
    near(project(rotationZ(Math.PI / 2), [0, 1, 0]), [-1, 0, 0, 1]);
  });

  test("a chain applies its last matrix first", () => {
    const m = chain(translation(1, 0, 0), rotationZ(Math.PI / 2));
    near(project(m, [1, 0, 0]), [1, 1, 0, 1]);
    near(project(mul(translation(1, 0, 0), scaling(3)), [1, 1, 1]), [4, 3, 3, 1]);
  });

  test("perspective: nearer is bigger, the near and far planes are the ends of the depth range", () => {
    const m = perspective(Math.PI / 2, 1, 1, 10);
    expect(project(m, [0, 0, -1])[2]).toBeCloseTo(-1, 6);
    expect(project(m, [0, 0, -10])[2]).toBeCloseTo(1, 6);
    expect(project(m, [1, 0, -2])[0]).toBeGreaterThan(project(m, [1, 0, -4])[0]);
  });
});

describe("the shaders", () => {
  const declared = (...sources: string[]) => {
    const names = new Set<string>();
    for (const s of sources) for (const m of s.matchAll(/^\s*uniform\s+(?:(?:lowp|mediump|highp)\s+)?\w+\s+(\w+)(?:\[\d+\])?;/gm)) names.add(m[1]);
    return [...names].sort();
  };

  test("the renderer sets every value a shader declares, and no value a shader does not have", () => {
    expect(declared(BODY_VERTEX, BODY_FRAGMENT)).toEqual([...BODY_UNIFORMS].sort());
    expect(declared(HEAD_VERTEX, HEAD_FRAGMENT)).toEqual([...HEAD_UNIFORMS].sort());
    expect(declared(WEAR_VERTEX, WEAR_FRAGMENT)).toEqual([...WEAR_UNIFORMS].sort());
    expect(declared(BODY_VERTEX, SQUARES_FRAGMENT)).toEqual([...SQUARES_UNIFORMS].sort());
    for (const list of [BODY_UNIFORMS, HEAD_UNIFORMS, WEAR_UNIFORMS, SQUARES_UNIFORMS]) expect(new Set(list).size).toBe(list.length);
  });

  test("each is WebGL 2 from its first line", () => {
    for (const s of [BODY_VERTEX, BODY_FRAGMENT, HEAD_VERTEX, HEAD_FRAGMENT, WEAR_VERTEX, WEAR_FRAGMENT, SQUARES_FRAGMENT]) {
      expect(s.startsWith("#version 300 es\n")).toBe(true);
      expect(s).toContain("void main()");
    }
  });

  test("the cloud has six blobs in the shader too, and the body is handed all sixteen joints", () => {
    for (const s of [BODY_FRAGMENT, HEAD_FRAGMENT]) {
      expect(s).toMatch(/uniform vec3 uOrb\[6\];/);
      expect(s).toMatch(/uniform vec3 uOrbCol\[6\];/);
    }
    expect(BODY_FRAGMENT).toMatch(/uniform vec2 uJ\[16\];/);
  });

  test("nothing in a shader spins the cloud: it drifts, it never turns", () => {
    for (const s of [BODY_FRAGMENT, HEAD_FRAGMENT]) expect(s).not.toMatch(/rotate|mat2\s*\(\s*cos/);
  });

  test("far from the cloud the glass keeps some colour: a little close in, more for the whole figure, the most for a hand held up", () => {
    for (const s of [BODY_FRAGMENT, HEAD_FRAGMENT]) expect(s).toMatch(/uniform vec4 uNebula;/);
    expect(CLOUD_KEPT).toBeGreaterThan(0);
    expect(CLOUD_KEPT_FULL).toBeGreaterThan(CLOUD_KEPT);
    expect(CLOUD_KEPT_FULL).toBeLessThan(0.8);
    expect(read("src/buddy/render/renderer.ts")).toContain("gl.uniform4f(at.uNebula, paint.nebula, cloud.bright, cloud.kept, paint.cel);");
    expect(read("src/buddy/render/arrange.ts")).toContain("kept: lerp(CLOUD_KEPT, CLOUD_KEPT_FULL, full),");
    // Past the lens's edge it keeps at least 0.8 on dark glass and 0.85 on frosted, whatever the shot.
    expect(BODY_FRAGMENT).toContain("float beyond = smoothstep(0.8, 1.25, length(u));");
    expect(BODY_FRAGMENT).toContain("mix(uNebula.z, max(uNebula.z, 0.8), beyond)");
    expect(BODY_FRAGMENT).toContain("mix(max(0.3, uNebula.z), 0.85, beyond)");
  });

  test("a hand held up keeps the colour of its arm: the body's colours start at the throat and never climb into the head's", () => {
    expect(BODY_FRAGMENT).toContain("tintAt(isHead > 0.5 ? q.y : max(q.y, 0.03))");
  });

  test("the neck tucks in under the head, and an arm raised past it is never cut off there", () => {
    // The nearest arm, upper or lower, either side: figureArmsAt hands it back with the figure.
    expect(BODY_FRAGMENT).toContain("min(min(u0, f0), min(u1, f1))");
    expect(BODY_FRAGMENT).toMatch(/float arms = at\.z;/);
    expect(BODY_FRAGMENT).toMatch(/float tucked = max\(smoothstep\(uBody\.y \+ 0\.02, uBody\.y \+ 0\.1, q\.y\), 1\.0 - smoothstep\(0\.0, 0\.03, arms - at\.x\)\);/);
  });

  test("only chrome rounds a limb by its own width: a mirror creased down an arm draws a line that is not there", () => {
    const rounded = BODY_FRAGMENT.slice(BODY_FRAGMENT.indexOf("float roundedBy("), BODY_FRAGMENT.indexOf("void main()"));
    expect(rounded).toContain("return uMat.x > 0.0 ? mix(r, clamp(length(slopes.zw) / (2.0 * w), 0.0, 1.0), uMat.x) : r;");
    // Flat colour is a flat fill all the same: along the middle of a part, where its slope turns over, it is told so.
    expect(rounded).toContain("float r = mix(1.0, clamp(0.7 * length(slopes.xy) / e, 0.0, 1.0), uNebula.w);");
    // The figure, and a hand or forearm in front of the body (one loop draws those).
    expect([...BODY_FRAGMENT.matchAll(/roundedBy\(slopes, e, W\)/g)].length).toBe(2);
    // The wide slope is only measured for chrome.
    expect([...BODY_FRAGMENT.matchAll(/int n = uMat\.x > 0\.0 \? 8 : 4;/g)].length).toBe(2);
    expect(BODY_FRAGMENT).toContain("float lean = sqrt(max(1.0 - facing * facing, 0.0)) * rounded;");
  });

  test("no small picture is drawn before the Buddy itself is on the stage", async () => {
    const src = readFileSync("src/buddy/studio/thumbs.ts", "utf8");
    const hook = src.slice(src.indexOf("export function useThumbs"));
    // The first round of pictures starts only after the first figure frame (or a while with none).
    expect(hook).toMatch(/void afterFirstFigure\(\)\.then\(begin\)/);
    // And the stage says when it has drawn one.
    expect(readFileSync("src/buddy/BuddyView.tsx", "utf8")).toMatch(/r\.draw\([^;]+;\s+figureShown\(\);/);
    // Waiting holds until a figure is shown.
    if (!figureWasShown()) {
      let done = false;
      const wait = afterFirstFigure(60_000).then(() => (done = true));
      await new Promise((r) => setTimeout(r, 20));
      expect(done).toBe(false);
      figureShown();
      await wait;
      expect(done).toBe(true);
    }
    // Once one has been, nothing waits.
    await afterFirstFigure(60_000);
  });

  test("the body shader keeps its loops as loops, in two programs, so Windows compiles it in seconds and not minutes", () => {
    // Every loop that calls a part of the figure counts to uOne, which the compiler can't see.
    for (const m of BODY_FRAGMENT.matchAll(/for \(int \w+ = 0; \w+ < ([^;]+);/g)) {
      const body = BODY_FRAGMENT.slice(m.index, BODY_FRAGMENT.indexOf("\n  }", m.index));
      if (/figure(Arms)?At|lowerAt|upperAt|foreAt|legAt|handAt/.test(body)) expect(m[1]).toContain("uOne");
    }
    // The slopes are walked, not written out sample by sample.
    expect(BODY_FRAGMENT).not.toMatch(/figureAt\(q \+ vec2\(E/);
    expect(BODY_FRAGMENT).not.toMatch(/(hand|fore)At\(q \+ vec2\(E/);
    // Two programs from one source: the figure, and the hands in front of the head.
    expect(bodyFragment(false)).toContain("#define FRONT 0");
    expect(bodyFragment(true)).toContain("#define FRONT 1");
    expect(bodyFragment(true).startsWith("#version 300 es\n")).toBe(true);
    expect(BODY_FRAGMENT).not.toContain("uWear.w == 0");
  });

  test("hair is drawn inside first, then the head, then its outside, so a soft edge always has hair behind it", () => {
    const renderer = read("src/buddy/render/renderer.ts");
    const order = [
      'drawHead(hair.back, true, "inside", hangs?.back);',
      'drawHead(hair.back, true, "outside", hangs?.back);',
      'if (hair.front.length) drawHead(hair.front, true, "inside", hangs?.front);',
      "drawHead([head], false);",
      'if (hair.front.length) drawHead(hair.front, true, "outside", hangs?.front);',
    ].map((line) => renderer.indexOf(line));
    expect(order.every((at) => at > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(renderer).toContain('gl.cullFace(side === "inside" ? gl.FRONT : gl.BACK);');
    // The hair's own line is soft however coarse its mesh, and a see-through look never shows hair through hair.
    expect(HEAD_FRAGMENT).toContain("float there = smoothstep(0.5 - soften, 0.5 + soften, vCover);");
  });
});

describe("framing", () => {
  const CANVASES: [number, number][] = [[500, 640], [900, 500], [320, 320], [1600, 900], [280, 700]];

  test("the Buddy stands in the middle whatever the canvas, sized by its shorter side", () => {
    for (const [w, h] of CANVASES) {
      const l = layoutFor(w, h, SHOTS.bust);
      expect(l.x).toBe(w / 2);
      expect(l.headX).toBe(w / 2);
      expect(l.unit).toBeCloseTo(Math.min(h * 0.9, w * 1.2), 6);
      expect(l.headY).toBeCloseTo(l.y + HEAD_Y * l.unit, 6);
    }
    // A canvas with no size yet lays out without dividing by nothing.
    const none = layoutFor(0, 0, SHOTS.bust);
    expect(Number.isFinite(none.unit) && none.unit > 0).toBe(true);
  });

  test("three shots, each closer than the last, and all keep the whole head in a canvas of any usual shape", () => {
    expect([...BUDDY_SHOTS]).toEqual(["full", "bust", "close"]);
    expect(SHOTS.full.zoom).toBeLessThan(SHOTS.bust.zoom);
    expect(SHOTS.bust.zoom).toBeLessThan(SHOTS.close.zoom);
    for (const [w, h] of CANVASES.slice(0, 4)) {
      for (const shot of BUDDY_SHOTS) {
        const l = layoutFor(w, h, SHOTS[shot]);
        const crown = l.headY - (HEAD_H / 2) * l.unit, chin = l.headY + (HEAD_H / 2) * l.unit;
        expect(crown).toBeGreaterThan(0);
        expect(chin).toBeLessThan(h);
      }
    }
    expect(BUDDY_SHOTS.map((s) => SHOT_COPY[s])).toEqual(["Full body", "Bust", "Close-up"]);
  });

  test("the full shot shows both Buddies from crown to sole, with room to jump and to raise a hand", () => {
    for (const [w, h] of CANVASES) {
      const l = layoutFor(w, h, SHOTS.full);
      for (const who of BUDDY_WHO) {
        const b = BUILDS[who];
        const crown = l.headY - (HEAD_H / 2) * l.unit, sole = l.y + soleY(b) * l.unit;
        expect(crown).toBeGreaterThan(h * 0.04);
        expect(sole).toBeLessThan(h * 0.97);
        // Arms straight out to the sides fit too.
        const reach = b.shoulder[0] + b.upperArm + b.foreArm + b.hand;
        expect(l.x + reach * l.unit).toBeLessThan(w);
      }
    }
  });

  test("the bust shows the shoulders and melts away below them; the close-up is the face", () => {
    const [w, h] = [900, 700];
    const bust = layoutFor(w, h, SHOTS.bust);
    // The shoulders reach about 0.34 block units each side and sit about 0.25 below the chin.
    expect(bust.x + 0.34 * bust.unit).toBeLessThan(w);
    expect(bust.y + 0.25 * bust.unit).toBeLessThan(h);
    expect(bust.y + soleY(BUILDS.ray) * bust.unit).toBeGreaterThan(h);
    const close = layoutFor(w, h, SHOTS.close);
    expect(close.y + 0.25 * close.unit).toBeGreaterThan(h);
    // How much of the whole figure is drawn: all of it from far back, none of it from the bust in.
    expect(fullness(SHOTS.full)).toBe(1);
    expect(fullness(SHOTS.bust)).toBe(0);
    expect(fullness(SHOTS.close)).toBe(0);
    let last = 0;
    for (let k = 0; k <= 1; k += 0.05) {
      const f = fullness(blendFrame(SHOTS.bust, SHOTS.full, k));
      expect(f).toBeGreaterThanOrEqual(last);
      expect(f).toBeLessThanOrEqual(1);
      last = f;
    }
  });

  test("it arrives from a little lower and a touch smaller", () => {
    const here = layoutFor(800, 600, SHOTS.bust, 1), away = layoutFor(800, 600, SHOTS.bust, 0);
    expect(away.y).toBeGreaterThan(here.y);
    expect(away.unit).toBeLessThan(here.unit);
    expect(away.unit).toBeGreaterThan(here.unit * 0.9);
    // Out-of-range presence is held at the ends.
    expect(layoutFor(800, 600, SHOTS.bust, 7)).toEqual(here);
    expect(layoutFor(800, 600, SHOTS.bust, -3)).toEqual(away);
  });

  test("pointing: the middle of the head is straight ahead, right is right and up is up", () => {
    for (const shot of BUDDY_SHOTS) {
      const l = layoutFor(800, 600, SHOTS[shot]);
      expect(lookAt(l, l.headX, l.headY)).toEqual({ x: 0, y: -0 });
      expect(lookAt(l, l.headX + 100, l.headY).x).toBeGreaterThan(0);
      expect(lookAt(l, l.headX - 100, l.headY).x).toBeLessThan(0);
      expect(lookAt(l, l.headX, l.headY - 100).y).toBeGreaterThan(0);
      expect(lookAt(l, l.headX, l.headY + 100).y).toBeLessThan(0);
    }
    // The same place on the Buddy means the same look at any size.
    const l = layoutFor(800, 600, SHOTS.bust), big = layoutFor(1600, 1200, SHOTS.bust);
    expect(lookAt(big, big.headX + 0.2 * big.unit, big.headY).x).toBeCloseTo(lookAt(l, l.headX + 0.2 * l.unit, l.headY).x, 9);
  });

  test("a click counts as on the head only when it is", () => {
    for (const shot of BUDDY_SHOTS) {
      const l = layoutFor(800, 600, SHOTS[shot]);
      expect(onHead(l, l.headX, l.headY)).toBe(true);
      expect(onHead(l, l.headX + 0.14 * l.unit, l.headY)).toBe(true);
      expect(onHead(l, l.headX + 0.2 * l.unit, l.headY)).toBe(false);
      // The chest is not the head.
      expect(onHead(l, l.x, l.y + 0.25 * l.unit)).toBe(false);
      // A bigger head is a bigger target.
      expect(onHead(l, l.headX + 0.17 * l.unit, l.headY, 1.2)).toBe(true);
    }
    expect(onHead(layoutFor(800, 600, SHOTS.full), 4, 4)).toBe(false);
  });

  test("room over the head: a hat stays in the picture in the bust and the close-up, and the chin is never lost to it", () => {
    const SHAPES: [number, number][] = [[500, 640], [900, 500], [320, 320], [1600, 900], [640, 560]];
    for (const who of BUDDY_WHO) {
      const f = HEADS[who];
      for (const hair of BUDDY_HAIR) {
        for (const id of [NO_WEAR, ...HEAD_WEAR]) {
          const rise = riseOver(f, hair, id);
          for (const [w, h] of SHAPES) {
            for (const shot of BUDDY_SHOTS) {
              const frame = withHeadroom(SHOTS[shot], rise, w, h);
              const l = layoutFor(w, h, frame);
              // It only ever looks further up, and never changes how close the shot is.
              expect(frame.zoom).toBe(SHOTS[shot].zoom);
              expect(frame.aim).toBeLessThanOrEqual(SHOTS[shot].aim);
              const hatTop = l.y - (1 + rise) * HEAD_H * l.unit;
              const chin = l.y;
              // The chin stays, whatever is on the head.
              expect({ who, hair, id, shot, w, h, chin: chin < h }).toEqual({ who, hair, id, shot, w, h, chin: true });
              // From the bust out, the top of the hat is inside the picture too.
              if (shot !== "close") expect({ who, hair, id, shot, w, h, top: hatTop > 0 }).toEqual({ who, hair, id, shot, w, h, top: true });
              // In the close-up it is too, wherever the canvas is tall enough for a head and its hat.
              else if ((1 + rise) * HEAD_H * l.unit + 0.07 * l.unit < h) expect({ who, hair, id, shot, w, h, top: hatTop > 0 }).toEqual({ who, hair, id, shot, w, h, top: true });
            }
            // The full shot already has the room: it is left exactly as it is.
            expect(withHeadroom(SHOTS.full, rise, w, h)).toBe(SHOTS.full);
            // The bust still shows the shoulders.
            const bust = layoutFor(w, h, withHeadroom(SHOTS.bust, rise, w, h));
            expect(bust.y + 0.25 * bust.unit).toBeLessThan(h);
          }
        }
      }
    }
  });

  test("with nothing over the crown the shot is the shot; a bigger head asks for more room", () => {
    for (const shot of BUDDY_SHOTS) {
      for (const none of [0, -0.2, Number.NaN]) expect(withHeadroom(SHOTS[shot], none, 800, 600)).toBe(SHOTS[shot]);
    }
    const plain = withHeadroom(SHOTS.bust, 0.4, 500, 640), big = withHeadroom(SHOTS.bust, 0.4, 500, 640, 1.2);
    expect(plain.aim).toBeLessThan(SHOTS.bust.aim);
    expect(big.aim).toBeLessThan(plain.aim);
    // More on the head, more room, one step at a time.
    let last = SHOTS.bust.aim;
    for (let rise = 0.05; rise <= 0.45; rise += 0.05) {
      const aim = withHeadroom(SHOTS.bust, rise, 500, 640).aim;
      expect(aim).toBeLessThanOrEqual(last);
      last = aim;
    }
  });

  test("a change of shot eases from one frame to the other", () => {
    expect(blendFrame(SHOTS.full, SHOTS.close, 0)).toEqual(SHOTS.full);
    expect(blendFrame(SHOTS.full, SHOTS.close, 1)).toEqual(SHOTS.close);
    const half = blendFrame(SHOTS.full, SHOTS.close, 0.5);
    expect(half.zoom).toBeCloseTo((SHOTS.full.zoom + SHOTS.close.zoom) / 2, 9);
    expect(half.aim).toBeCloseTo((SHOTS.full.aim + SHOTS.close.aim) / 2, 9);
  });
});

describe("the reel", () => {
  test("it starts with the Buddy out of the frame, runs in order and ends inside its own length", () => {
    expect(REEL[0]).toEqual({ at: 0, presence: "leave", magic: "idle" });
    expect(REEL[1].presence).toBe("enter");
    expect(REEL[1].shot).toBe("full");
    for (let i = 1; i < REEL.length; i++) expect(REEL[i].at).toBeGreaterThan(REEL[i - 1].at);
    expect(REEL[REEL.length - 1].at).toBeLessThan(REEL_SECONDS);
    expect(REEL_SECONDS).toBeLessThan(40);
  });

  test("every cue is something the studio already has a button for", () => {
    const states = new Set(["idle", ...LENS_STATES.map((s) => s.id)]);
    for (const c of REEL) {
      if (c.move) expect(MOVES.some((m) => m.id === c.move)).toBe(true);
      if (c.shot) expect(BUDDY_SHOTS.includes(c.shot)).toBe(true);
      if (c.magic) expect(states.has(c.magic)).toBe(true);
      // A cue with nothing in it would be a pause written as a cue.
      expect(Boolean(c.move || c.shot || c.magic || c.presence)).toBe(true);
    }
    // It shows all three shots, every held Lens state, and something from the body, the face and the head.
    expect(new Set(REEL.map((c) => c.shot).filter(Boolean))).toEqual(new Set(BUDDY_SHOTS));
    for (const s of LENS_STATES.filter((x) => x.holds)) expect(REEL.some((c) => c.magic === s.id)).toBe(true);
    const groups = new Set(REEL.filter((c) => c.move).map((c) => moveById(c.move!).group));
    for (const g of ["body", "face", "eyes", "head"] as const) expect(groups.has(g)).toBe(true);
  });

  test("each move has time to finish before the next one starts, and the last one before the end", () => {
    const moves = REEL.filter((c) => c.move);
    moves.forEach((c, i) => {
      const ends = c.at + moveById(c.move!).seconds;
      expect(ends).toBeLessThanOrEqual(moves[i + 1]?.at ?? REEL_SECONDS);
    });
    // Sleep holds until something wakes it, so it has no place in a run that ends by itself.
    expect(REEL.some((c) => c.move === "sleep")).toBe(false);
  });

  test("moves that use the whole body are shown from far enough back to see them", () => {
    let shot = "full";
    for (const c of REEL) {
      if (c.shot) shot = c.shot;
      if (c.move && moveById(c.move).group === "body") expect({ move: c.move, shot }).toEqual({ move: c.move, shot: "full" });
    }
  });

  test("it leaves nothing held: Lens is idle again before it ends, and it finishes on its feet", () => {
    const last = [...REEL].reverse().find((c) => c.magic)!;
    expect(last.magic).toBe("idle");
    const lastHeld = [...REEL].reverse().find((c) => c.magic && c.magic !== "idle")!;
    expect(LENS_STATES.find((s) => s.id === lastHeld.magic)!.holds).toBe(false);
    expect([...REEL].reverse().find((c) => c.shot)!.shot).toBe("full");
  });

  test("every cue is handed out exactly once, however the frames fall", () => {
    for (const seed of [1, 2, 3]) {
      const rnd = seeded(seed);
      const got: ReelCue[] = [];
      let t = -1;
      let now = 0;
      while (now <= REEL_SECONDS + 1) {
        got.push(...cuesBetween(t, now));
        t = now;
        now += 0.004 + rnd() * 0.3;
      }
      expect(got).toEqual([...REEL]);
    }
    // The first frame takes the cues at 0; a later frame that starts at 0 does not take them again.
    expect(cuesBetween(-1, 0)).toEqual([REEL[0]]);
    expect(cuesBetween(0, 0.5)).toEqual([]);
    expect(cuesBetween(0, 0.55)).toEqual([REEL[1]]);
    expect(cuesBetween(5, 5)).toEqual([]);
  });
});

describe("what is remembered", () => {
  const custom = (): BuddySettings => ({
    name: "Luma",
    style: { who: "iris", material: "clay", palette: "rose", own: null, eyes: "round", lashes: true, mouth: true, hair: "long", hairColour: "violet", wear: { head: "flower", face: "none", neck: "pendant", back: "wings", hand: "auto" }, wearColour: noWearColour(), sign: { shows: "timer", words: "At lunch", was: "auto" }, shape: { ...noShape(), legs: -1, head: 1 } },
    level: "showtime",
    temper: "playful",
    shot: "close",
    follow: false,
    ownColours: true,
    tab: "voice",
    brain: "claude",
    claude: "careful",
    speak: false,
    voice: "airy",
    speed: "quicker",
    pitch: "lower",
    acts: false,
    spoken: true,
    weather: true,
    wished: "2026-03-05",
    followUp: true,
    memory: ["Call me Sam", "I like tea"],
    saved: [{ id: "k1", name: "Kit", style: { ...DEFAULT_STYLE.ray, hair: "crop" } }],
    taught: [{ id: "m1", name: "The floss", frames: btoa("a".repeat((TAUGHT_PARTS.length + 2) * TAUGHT_RATE * TAUGHT_SECONDS)) }],
  });

  test("it opens simple: one Buddy called Buddy, in Nebula, standing full length, Passive, on the Look panel, with Lens answering aloud", () => {
    const d = defaultSettings();
    expect(d).toEqual({
      name: "Buddy", style: DEFAULT_STYLE.ray,
      level: "passive", temper: "calm", shot: "full", follow: true, ownColours: false, tab: "look", brain: "lens", claude: "balanced", speak: true, voice: "", speed: "usual", pitch: "usual", followUp: false, acts: true, memory: [], spoken: false, weather: false, wished: "", saved: [], taught: [],
    });
    expect(styleNow(d)).toEqual(DEFAULT_STYLE.ray);
    expect(nameNow(d)).toBe("Buddy");
    // A fresh note each time.
    d.style.wear.head = "cap";
    expect(defaultSettings().style.wear.head).toBe(AUTO_WEAR);
  });

  test("every choice survives being stored, and anything damaged falls back one choice at a time", () => {
    for (const junk of [null, undefined, "", "not json", "[1,2]", "null", "7"]) expect(readSettings(junk)).toEqual(defaultSettings());
    expect(readSettings(writeSettings(custom()))).toEqual(custom());
    expect(readSettings(writeSettings(defaultSettings()))).toEqual(defaultSettings());
    for (const level of BUDDY_LEVELS) for (const shot of BUDDY_SHOTS) for (const tab of STUDIO_TABS) for (const brain of BUDDY_BRAINS) for (const temper of BUDDY_TEMPERS) for (const claude of CLAUDE_WHICH) {
      const s = { ...custom(), level, shot, tab, brain, claude, temper };
      expect(readSettings(writeSettings(s))).toEqual(s);
    }
    const hurt = readSettings(`{"edition":${SETTINGS_EDITION},"name":7,"level":"lively","shot":7,"follow":"yes","tab":"secrets","brain":"hal","claude":"huge","speak":1,"voice":9,"memory":"tea","style":{"material":"plaid","hair":"crop"}}`);
    expect(hurt).toEqual({ ...defaultSettings(), level: "lively", style: { ...DEFAULT_STYLE.ray, hair: "crop" } });
  });

  test("wave 1's smaller note carries over, and a newer note always wins", () => {
    expect(SETTINGS_KEY).toBe("lens.buddy.v2");
    expect(OLD_SETTINGS_KEY).toBe("lens.buddy.v1");
    const old = '{"look":"obsidian","level":"lively","shot":"wide","follow":false,"more":true}';
    const moved = readSettings(null, old);
    expect(moved).toEqual({ ...defaultSettings(), level: "lively", shot: "bust", follow: false, style: { ...DEFAULT_STYLE.ray, material: "matte", palette: "mono" } });
    expect(readSettings(null, '{"look":"nebula","shot":"close"}').shot).toBe("close");
    expect(readSettings(null, "junk")).toEqual(defaultSettings());
    expect(readSettings(writeSettings(custom()), old)).toEqual(custom());
  });

  test("a note of two Buddies becomes one: the one that was out, with its look and name; the other is kept if it was changed", () => {
    expect(SETTINGS_EDITION).toBe(4);
    const written = JSON.parse(writeSettings(defaultSettings())) as Record<string, unknown>;
    expect(written.edition).toBe(SETTINGS_EDITION);
    expect(Object.keys(written).sort()).toEqual([...Object.keys(defaultSettings()), "edition"].sort());
    expect("edition" in readSettings(writeSettings(defaultSettings()))).toBe(false);
    const ray = { who: "ray", material: "chrome", palette: "gold", eyes: "wide", lashes: false, mouth: true, hair: "crop", wear: { head: "tophat", face: "monocle", neck: "bowtie", back: "none", hand: "wand" }, wearColour: { ...noWearColour(), head: "ink", hand: "violet" }, shape: { ...noShape(), shoulders: 0.5 } };
    const two = { edition: 2, who: "iris", names: { ray: "Sol", iris: "Luma" }, styles: { ray, iris: custom().style }, level: "showtime", saved: [{ id: "k1", name: "Kit", style: DEFAULT_STYLE.ray }] };
    const one = readSettings(JSON.stringify(two));
    expect(one.name).toBe("Luma");
    expect(one.style).toEqual(custom().style);
    expect(one.level).toBe("showtime");
    // The other one was changed, so nothing of it is lost: it is kept, under its own name.
    expect(one.saved.map((b) => b.name)).toEqual(["Kit", "Sol"]);
    expect(one.saved[1].style).toEqual({ ...ray, own: null, hairColour: "look", sign: newSign() });
    // Read again, it is the same: the kept one is not kept twice.
    expect(readSettings(writeSettings(one))).toEqual(one);
    // The names the two came with are the default now; one left as it came is not kept.
    const plain = readSettings(JSON.stringify({ who: "ray", names: { ray: "Ray", iris: "Iris" }, styles: { ray: { hair: "bun" } } }));
    expect(plain.name).toBe("Buddy");
    expect(plain.style.hair).toBe("bun");
    expect(plain.saved).toEqual([]);
    // A changed one that still had the name it came with is kept under its body's name, so it can be told apart.
    const iris = readSettings(JSON.stringify({ edition: 2, who: "ray", styles: { iris: { hair: "long" } } }));
    expect(iris.saved.map((b) => [b.name, b.style.who, b.style.hair])).toEqual([["Slender Buddy", "iris", "long"]]);
    // From before Waves, the bob Iris came with became Waves; a bob chosen since stays.
    expect(readSettings(JSON.stringify({ who: "iris", styles: { iris: { hair: "bob" } } })).style.hair).toBe("waves");
    expect(readSettings(JSON.stringify({ edition: 2, who: "iris", styles: { iris: { hair: "bob" } } })).style.hair).toBe("bob");
    // A note from a later build is read as it stands.
    expect(readSettings(JSON.stringify({ edition: 9, name: "Zed", style: { hair: "bob" } })).style.hair).toBe("bob");
  });

  test("a name is one short line, and an empty one gives the Buddy its own name back", () => {
    expect(tidyName("  Sol  ")).toBe("Sol");
    expect(tidyName("Sol\n the   Bright")).toBe("Sol the Bright");
    expect(tidyName("")).toBe("Buddy");
    expect(tidyName("   ")).toBe("Buddy");
    expect(tidyName(42)).toBe("Buddy");
    expect(tidyName("x".repeat(80)).length).toBe(NAME_MAX);
    expect(tidyName(`${"x".repeat(NAME_MAX - 1)} y`)).toBe("x".repeat(NAME_MAX - 1));
    expect(readSettings(JSON.stringify({ edition: SETTINGS_EDITION, name: "  Captain   Sol  " })).name).toBe("Captain Sol");
  });

  test("restyling changes the look and nothing else", () => {
    const s = custom();
    const next = withStyle(s, { ...s.style, hair: "bun", who: "ray" });
    expect(next.style.hair).toBe("bun");
    expect(next.style.who).toBe("ray");
    expect(next.name).toBe(s.name);
    expect(s.style.hair).toBe("long");
  });

  test("the microphone, the camera and the talk are never remembered", () => {
    expect(Object.keys(defaultSettings()).sort()).toEqual(["acts", "brain", "claude", "follow", "followUp", "level", "memory", "name", "ownColours", "pitch", "saved", "shot", "speak", "speed", "spoken", "style", "tab", "taught", "temper", "voice", "weather", "wished"]);
    const kept = readSettings('{"mic":true,"microphone":true,"camera":true,"sight":true,"listening":true,"turns":[{"from":"you","text":"hi"}],"talk":"hello","heard":"x","reply":"y","key":"sk-123"}') as unknown as Record<string, unknown>;
    for (const k of ["mic", "microphone", "camera", "sight", "listening", "turns", "talk", "heard", "reply", "key"]) expect(k in kept).toBe(false);
    expect(readSettings(JSON.stringify({ voice: "x".repeat(500) })).voice.length).toBe(80);
  });

  describe("the note itself", () => {
    const g = globalThis as Record<string, unknown>;
    const before = Object.getOwnPropertyDescriptor(globalThis, "window");
    const kept = new Map<string, string>();
    const heard: ((e: { key: string | null; newValue: string | null }) => void)[] = [];
    let broken = false;
    beforeAll(() => {
      g.window = {
        localStorage: {
          getItem: (k: string) => {
            if (broken) throw new Error("storage is off");
            return kept.get(k) ?? null;
          },
          setItem: (k: string, v: string) => {
            if (broken) throw new Error("storage is full");
            kept.set(k, v);
          },
        },
        addEventListener: (_: string, fn: (typeof heard)[number]) => heard.push(fn),
        removeEventListener: (_: string, fn: (typeof heard)[number]) => heard.splice(heard.indexOf(fn), 1),
      };
    });
    afterAll(() => {
      if (before) Object.defineProperty(globalThis, "window", before);
      else delete g.window;
    });

    test("it is saved under one key and read back whole; the older note is read once and left alone", () => {
      kept.clear();
      expect(loadSettings()).toEqual(defaultSettings());
      kept.set(OLD_SETTINGS_KEY, '{"look":"accent","level":"resting"}');
      expect(loadSettings().level).toBe("resting");
      expect(loadSettings().style.palette).toBe("accent");
      saveSettings(custom());
      expect([...kept.keys()].sort()).toEqual([OLD_SETTINGS_KEY, SETTINGS_KEY]);
      expect(loadSettings()).toEqual(custom());
    });

    test("with storage off or full the choices last for the visit, and nothing breaks", () => {
      broken = true;
      expect(loadSettings()).toEqual(defaultSettings());
      expect(() => saveSettings(custom())).not.toThrow();
      broken = false;
    });

    test("a change made in another window of Lens is heard, and only for the Buddy's own note", () => {
      const got: BuddySettings[] = [];
      const stop = watchSettings((s) => got.push(s));
      expect(heard.length).toBe(1);
      heard[0]({ key: "something.else", newValue: "{}" });
      expect(got).toEqual([]);
      heard[0]({ key: SETTINGS_KEY, newValue: writeSettings(custom()) });
      expect(got).toEqual([custom()]);
      // The note was cleared somewhere else: back to the defaults.
      heard[0]({ key: SETTINGS_KEY, newValue: null });
      expect(got[1]).toEqual(defaultSettings());
      stop();
      expect(heard.length).toBe(0);
    });
  });
});

describe("the studio's words", () => {
  test("six panels, Look first, and an older panel opens the one it went into", () => {
    expect([...STUDIO_TABS]).toEqual(["look", "body", "face", "outfit", "moves", "voice"]);
    expect(STUDIO_TABS.map((t) => TAB_COPY[t].label)).toEqual(["Look", "Body", "Face", "Outfit", "Moves", "Voice"]);
    const was = (tab: string) => readSettings(`{"edition":${SETTINGS_EDITION},"tab":"${tab}"}`).tab;
    expect([was("colour"), was("shape"), was("wear"), was("talk"), was("moves"), was("share"), was("more")]).toEqual(["look", "body", "outfit", "voice", "moves", "look", "look"]);
  });

  test("the studio is one stage with a docked panel of icons, and each job has one control", () => {
    const src = readFileSync(join(import.meta.dir, "..", "buddy", "studio", "BuddyStudio.tsx"), "utf8");
    for (const words of ["Surprise me", "Undo: put the last one back", "Just the Buddy", "Fold the panel away", "Open the panel", "bst-rail", "<ShareTab", "<MoreTab", "onStartOver={startOver}"]) expect(src).toContain(words);
    // The stepper, its Back and Next, and the strip of moves under the stage are gone: Moves is a panel.
    for (const gone of ["bst-steps", "Next: ", "Try a move", "More moves", "bst-try"]) expect(src).not.toContain(gone);
    // Start over lives with the kept Buddies, once: the header has no key of its own for it.
    expect(src).not.toContain('aria-label="Start over"');
    const share = readFileSync(join(import.meta.dir, "..", "buddy", "studio", "ShareTab.tsx"), "utf8");
    expect(share).toContain("Start over");
    for (const gone of ["Roll a new one", "Put the last one back"]) expect(share).not.toContain(gone);
  });

  test("the ladder uses Lens's own words for its steps, in order, and each line says what that step adds", () => {
    expect(BUDDY_LEVELS.map((l) => LEVEL_COPY[l].label)).toEqual(["Resting", "Passive", "Lively", "Showtime"]);
    expect(LEVEL_COPY.resting.line).toContain("Keeps still");
    expect(LEVEL_COPY.passive.line).toContain("follows your pointer");
    expect(LEVEL_COPY.lively.line).toContain("by itself");
    expect(LEVEL_COPY.showtime.line).toContain("dances");
  });

  test("the reel, every Lens state and as many moves as there are keys left have one of their own", () => {
    const keys = [...MOVES.flatMap((m) => m.key ?? []), ...LENS_STATES.map((s) => s.key), REEL_KEY];
    expect(new Set(keys).size).toBe(keys.length);
    for (const k of keys) expect(k).toMatch(/^[A-Z0-9]$/);
    expect(lensStateForKey("1")!.id).toBe("thinking");
    expect(lensStateForKey("5")!.id).toBe("error");
    expect(lensStateForKey("6")).toBeNull();
    expect(lensStateForKey("B")).toBeNull();
    expect(lensStateForKey(REEL_KEY)).toBeNull();
  });

  test("the Lens buttons say what the pet's bubble says, and only the passing ones play once", () => {
    for (const s of LENS_STATES) expect(s.label).toBe(MOOD_LABEL[s.id]!);
    expect(LENS_STATES.filter((s) => !s.holds).map((s) => s.id)).toEqual(["done", "error"]);
  });

  test("every move is in one part of the moves panel, the whole body first and Lens last", () => {
    expect(MOVE_PARTS.map((p) => p.id)).toEqual(["body", "dances", "hands", "face", "head", "lens"]);
    for (const m of MOVES) expect([m.id, MOVE_PARTS.filter((p) => p.groups.includes(m.group)).length]).toEqual([m.id, 1]);
    for (const p of MOVE_PARTS) {
      const holds = p.id === "lens" ? LENS_STATES.length : MOVES.filter((m) => p.groups.includes(m.group)).length;
      // Enough to be worth a part, and no more than fit without a second look: four rows of hands, five of whole figures.
      expect([p.id, holds >= 5 && holds <= 15]).toEqual([p.id, true]);
    }
  });

  test("the status line says the one thing that matters most", () => {
    const base = { asleep: false, magic: "idle", attention: "idle", level: "passive", reel: false, talk: "idle" } as const;
    expect(statusOf(base)).toBe("Awake");
    expect(statusOf({ ...base, level: "resting" })).toBe("Resting");
    expect(statusOf({ ...base, attention: "pointer" })).toBe("Looking at your pointer");
    expect(statusOf({ ...base, attention: "pad" })).toBe("Following the look pad");
    expect(statusOf({ ...base, attention: "voice" })).toBe("Awake");
    // What Lens is doing outranks where the Buddy looks; sleep outranks that; a talk outranks sleep; the reel outranks all.
    expect(statusOf({ ...base, attention: "pointer", magic: "thinking" })).toBe("Thinking");
    expect(statusOf({ ...base, magic: "acting" })).toBe("Working on it");
    expect(statusOf({ ...base, magic: "waiting" })).toBe("Needs your OK");
    expect(statusOf({ ...base, magic: "done" })).toBe("Done");
    expect(statusOf({ ...base, magic: "error" })).toBe("Hit a snag");
    expect(statusOf({ ...base, magic: "thinking", asleep: true })).toBe("Asleep");
    expect(statusOf({ ...base, magic: "acting", talk: "listening" })).toBe("Listening");
    expect(statusOf({ ...base, talk: "thinking" })).toBe("Thinking of an answer");
    expect(statusOf({ ...base, asleep: true, talk: "speaking" })).toBe("Speaking");
    expect(statusOf({ ...base, asleep: true, talk: "speaking", reel: true })).toBe("Playing the reel");
  });

  test("the hint under the Buddy is true for the state it is in", () => {
    const base = { reel: false, asleep: false, level: "passive", follow: true, talk: "idle" } as const;
    expect(hintFor(base)).toBe("It follows your pointer. Drag to turn it, or stroke its head.");
    expect(hintFor({ ...base, follow: false })).toBe("Drag to turn it, or stroke its head.");
    // Resting never follows the pointer, whatever the switch says.
    expect(hintFor({ ...base, level: "resting" })).toContain("keeps still");
    expect(hintFor({ ...base, level: "resting" })).not.toContain("follows");
    // Asleep, it names the key that wakes it; that key is Sleep's own.
    expect(hintFor({ ...base, asleep: true })).toBe(`Asleep. Click it, or press ${moveById("sleep").key}, to wake it.`);
    expect(hintFor({ ...base, asleep: true, reel: true })).toBe(`Showing what it can do. Press ${REEL_KEY} to stop.`);
    // While it listens the hint says how to finish; while it thinks or speaks the bubble does the talking.
    expect(hintFor({ ...base, talk: "listening" })).toContain("tap the microphone again");
    expect(hintFor({ ...base, talk: "thinking" })).toBe("");
    expect(hintFor({ ...base, talk: "speaking" })).toBe("");
    // Where the processor draws it, it says so first, unless something else is going on.
    const slow = "Drawn without the graphics card, so it moves less smoothly. A driver update usually fixes that.";
    expect(hintFor({ ...base, slow: true })).toBe(slow);
    for (const other of [{ asleep: true }, { reel: true }, { talk: "listening" as const }, { talk: "thinking" as const }]) expect(hintFor({ ...base, ...other, slow: true })).not.toBe(slow);
  });

  test("a look is called by its ready-made name, or by its two halves when it is the person's own mix", () => {
    for (const l of LOOKS) {
      expect(lookName(l)).toBe(l.label);
      expect(lookLine(l)).toBe(l.line);
    }
    expect(lookName({ material: "line", palette: "ember" })).toBe("Line, Ember");
    expect(lookLine({ material: "line", palette: "ember" })).toBe("Your own mix: line in Ember.");
    for (const material of BUDDY_MATERIALS) for (const palette of BUDDY_PALETTES) expect(lookName({ material, palette }).length).toBeGreaterThan(2);
  });

  test("a screen reader hears who it is, which look it wears, what it has on and what it is doing", () => {
    const iris = styleFor("iris");
    expect(pictureLabel("Juno", iris, "Thinking")).toBe("Juno, a Lens Buddy: a soft figure with two bright eyes, in the Nebula look. Thinking.");
    const dressed: BuddyStyle = { ...iris, material: "clay", palette: "rose", wear: { head: "cap", face: "glasses", neck: "scarf", back: "none", hand: "none" } };
    expect(pictureLabel("Luma", dressed, "Awake")).toBe("Luma, a Lens Buddy: a soft figure with two bright eyes, in the Petal look, wearing a cap, glasses and a scarf. Awake.");
    for (const l of LOOKS) expect(pictureLabel("Pip", withLook(styleFor("ray"), l), "Awake")).toContain(l.label);
  });

  test("what it has on, in words", () => {
    const wearing = (wear: Partial<BuddyStyle["wear"]>) => wearingWords({ wear: { ...noWear(), ...wear } });
    expect(wearing({})).toBe("");
    expect(wearing({ head: "antenna" })).toBe("an antenna");
    expect(wearing({ head: "cap", hand: "mug" })).toBe("a cap and a mug");
    expect(wearing({ head: "halo", neck: "tie", back: "cape" })).toBe("a halo, a tie and a cape");
    // Glasses and shades come in pairs.
    expect(wearing({ face: "glasses" })).toBe("glasses");
    expect(wearing({ face: "shades", back: "wings" })).toBe("shades and wings");
    // "Follows Lens" is a rule, not a thing: it is not read out as something worn.
    expect(wearing({ hand: AUTO_WEAR })).toBe("");
    expect(wornCount({ wear: { ...noWear(), head: "cap", hand: AUTO_WEAR } })).toBe(1);
    expect(wornCount({ wear: noWear() })).toBe(0);
    for (const w of WEAR) expect(wearLine(w.id, AUTO_COPY.hand.line)).toBe(w.line);
    expect(wearLine(NO_WEAR, AUTO_COPY.hand.line)).toBe("");
    expect(wearLine(AUTO_WEAR, AUTO_COPY.hand.line)).toBe(AUTO_COPY.hand.line);
  });

  test("the loudness microphone has a plain line for every state, and says what is and is not kept", () => {
    const all: MicStatus[] = ["off", "starting", "listening", "denied", "unavailable"];
    for (const s of all) expect(micLine(s).length).toBeGreaterThan(10);
    expect(micLine("off")).toContain("Only loudness is measured");
    expect(micLine("listening")).toContain("Nothing is recorded or sent");
    expect(micLine("denied")).toContain("Windows Settings");
  });

  test("the talk says plainly what the brain can and cannot do, and that the talk is not kept", () => {
    expect(TALK_COPY.actsLine).toContain("Sending, deleting and installing wait for your OK");
    expect(TALK_COPY.kept).toContain("isn't kept");
    expect(TALK_COPY.noVoice).toContain("shown, not spoken");
    expect(sayPlaceholder("Juno")).toBe("Say something to Juno");
    expect(BUBBLE_WAIT).toEqual({ heard: "Listening", thinking: "Thinking" });
  });

  test("words that got no answer go back in the talk box, but never over what the person has typed since", () => {
    expect(backInBox("", "What can you do?")).toBe("What can you do?");
    expect(backInBox("   ", "What can you do?")).toBe("What can you do?");
    expect(backInBox("Never mind", "What can you do?")).toBe("Never mind");
  });

  test("the fill bars and knobs cover the whole rig, and a knob's number maps there and back", () => {
    const keys = [...RIG_BARS.map((b) => b.key), ...RIG_KNOBS.map((k) => k.key)].sort();
    expect(keys).toEqual((Object.keys(DEFAULT_RIG) as (keyof BuddyRig)[]).sort());
    for (const k of RIG_KNOBS) {
      for (let v = k.min; v <= k.max; v++) expect(k.fromRig(k.toRig(v))).toBe(v);
      const rest = k.fromRig(DEFAULT_RIG[k.key]);
      expect(rest).toBeGreaterThanOrEqual(k.min);
      expect(rest).toBeLessThanOrEqual(k.max);
    }
    // The knob's ends are the rig's ends: 0.8 to 1.2 for the head's size.
    const size = RIG_KNOBS.find((k) => k.key === "size")!;
    expect([size.toRig(size.min), size.toRig(size.max)]).toEqual([0.8, 1.2]);
  });

  test("'Reset the face and shape' is only offered once something has moved", () => {
    expect(rigIsDefault({ ...DEFAULT_RIG })).toBe(true);
    expect(rigIsDefault({ ...DEFAULT_RIG, smile: 0.001 })).toBe(true);
    expect(rigIsDefault({ ...DEFAULT_RIG, smile: 0.2 })).toBe(false);
    expect(rigIsDefault({ ...DEFAULT_RIG, size: 1.1 })).toBe(false);
  });

  test("the look pad says where it points", () => {
    expect(padWords(0, 0)).toBe("Straight ahead");
    expect(padWords(0.2, -0.2)).toBe("Straight ahead");
    expect(padWords(1, 0)).toBe("Looking right");
    expect(padWords(-1, 0)).toBe("Looking left");
    expect(padWords(0, 1)).toBe("Looking up");
    expect(padWords(0.5, -0.5)).toBe("Looking down and right");
    expect(padWords(-0.9, 0.9)).toBe("Looking up and left");
  });

  test("the words keep Lens's voice: plain, short, no exclamation marks, and never a helper or a companion", () => {
    const talk = (["idle", "listening", "thinking", "speaking"] as const);
    const lines = [
      ...STUDIO_TABS.flatMap((t) => [TAB_COPY[t].label, TAB_COPY[t].line]),
      ...BUDDY_LEVELS.flatMap((l) => [LEVEL_COPY[l].label, LEVEL_COPY[l].line]),
      ...LOOKS.flatMap((l) => [l.label, l.line]),
      ...BUDDY_MATERIALS.flatMap((m) => [MATERIAL_COPY[m].label, MATERIAL_COPY[m].line]),
      ...BUDDY_PALETTES.flatMap((p) => [PALETTE_COPY[p].label, PALETTE_COPY[p].line]),
      ...BUDDY_EYES.map((e) => EYES_COPY[e]),
      ...BUDDY_HAIR.map((h) => HAIR_COPY[h]),
      ...WEAR.flatMap((w) => [w.label, w.line]),
      ...WEAR_SLOTS.flatMap((s) => [SLOT_COPY[s].label, SLOT_COPY[s].none]),
      AUTO_COPY.hand.label, AUTO_COPY.hand.line,
      ...BUDDY_WHO.flatMap((w) => [BODY_COPY[w].name, BODY_COPY[w].line]),
      ...BUDDY_BRAINS.flatMap((b) => [BRAIN_COPY[b].label, BRAIN_COPY[b].line]),
      ...CLAUDE_WHICH.flatMap((c) => [CLAUDE_COPY[c].label, CLAUDE_COPY[c].line]),
      ...Object.values(TALK_COPY),
      ...Object.values(PLAN_COPY),
      ...Object.values(BUBBLE_WAIT),
      sayPlaceholder("Buddy"),
      ...MOVE_PARTS.flatMap((p) => [p.label, p.line ?? ""]),
      ...Object.values(MOVES_COPY),
      ...LENS_STATES.map((s) => s.label),
      ...MOVES.map((m) => m.label),
      ...RIG_BARS.map((b) => b.label),
      ...RIG_KNOBS.flatMap((k) => [k.label, k.line]),
      ...(["off", "starting", "listening", "denied", "unavailable"] as MicStatus[]).map(micLine),
      ...[true, false].flatMap((reel) => [true, false].flatMap((asleep) => BUDDY_LEVELS.flatMap((level) => talk.map((t) => hintFor({ reel, asleep, level, follow: true, talk: t }))))),
      ...[true, false].map((slow) => hintFor({ reel: false, asleep: false, level: "passive", follow: false, talk: "idle", slow })),
      ...Object.values(SHOT_COPY),
      lookLine({ material: "line", palette: "ember" }),
    ].filter(Boolean);
    expect(lines.length).toBeGreaterThan(200);
    for (const line of lines) {
      expect(line).not.toContain("!");
      expect(line).not.toContain("—");
      expect(line).not.toMatch(/\b(please|simply|just|oops|seamless|seamlessly|companion|assistant|helper|powerful|magical|smart)\b/i);
      expect(line[0]).toBe(line[0].toUpperCase());
      expect(line.length).toBeLessThan(130);
    }
    // A label is a few words; a line is a sentence with its full stop.
    for (const w of WEAR) {
      expect(w.label.split(" ").length).toBeLessThanOrEqual(2);
      expect(w.line.endsWith(".")).toBe(true);
    }
    for (const l of LOOKS) expect(l.line.endsWith(".")).toBe(true);
  });
});

describe("sensing (CAMPTON_PHILOSOPHY §7.4)", () => {
  /** The Buddy's own code, and the window it lives in. Its talk with Lens is checked in buddyTalk.test.ts. */
  const sources = () => [...sourcesUnder("src/buddy"), ...["src/surfaces/BuddySurface.tsx", "src/surfaces/DeskBuddySurface.tsx", "src/settings/pages/BuddyPage.tsx"].map((rel) => ({ rel, text: read(rel) }))];

  test("what the loudness microphone hears is measured and dropped: nothing in the Buddy records or sends sound", () => {
    const SOUND_OUT = /\b(MediaRecorder|XMLHttpRequest|WebSocket|EventSource|RTCPeerConnection|sendBeacon|indexedDB|sessionStorage|fetch\s*\(|createMediaStreamDestination|\.destination\b)/;
    for (const f of sources()) {
      const hit = SOUND_OUT.exec(f.text);
      if (hit) throw new Error(`${f.rel} has "${hit[0]}": the Buddy must have no way to keep or send what it senses.`);
    }
    // The sound goes into an analyser. Loudness, one number, is all that comes out.
    const voice = read("src/buddy/voice.ts");
    expect(voice).toContain("source.connect(analyser)");
    expect(voice.match(/\.connect\(/g)!.length).toBe(1);
  });

  test("the only thing stored is the note of choices, in one file", () => {
    expect(sources().filter((f) => f.text.includes("localStorage")).map((f) => f.rel)).toEqual(["src/buddy/store.ts"]);
  });

  test("Lens Core is asked from a few places only: the talk, the Claude plan brain's setup, the keys that open the studio, the look handed to the phone, the desktop's picture, the kept choices, the desktop, what the studio senses and the log", () => {
    // A call may name what it expects back (`invoke<T>(`), so that spelling counts too.
    const CALLS = /\b(invoke|aiAsk|aiCancel|voiceSay|voiceStopSpeaking|emit)\s*(?:<[^<>()]*>)?\s*\(/;
    const called = (text: string) => [...text.matchAll(/\binvoke\s*(?:<[^<>()]*>)?\s*\(\s*"([a-z_]+)"/g)].map((m) => m[1]);
    const reaches = sources().filter((f) => CALLS.test(f.text)).map((f) => f.rel).sort();
    expect(reaches).toEqual([
      "src/buddy/keepNote.ts", "src/buddy/lensSense.ts", "src/buddy/phoneLink.ts", "src/buddy/talk/lensPorts.ts", "src/buddy/talk/lensTell.ts", "src/buddy/talk/lensWalk.ts", "src/buddy/talk/planPort.ts", "src/buddy/useDesk.ts",
      "src/buddy/useDrawingLog.ts", "src/buddy/useLensDoing.ts", "src/buddy/wallpaper.ts", "src/settings/pages/BuddyPage.tsx", "src/surfaces/DeskBuddySurface.tsx",
    ]);
    // Small questions about right now: each of these only reads.
    expect([...new Set(called(read("src/buddy/talk/lensTell.ts")))].sort()).toEqual([
      "coreapp_monitor_sample", "coreapp_timers", "get_battery_cmd", "get_media_now_playing_cmd", "get_notification_center_cmd", "sys_drives_cmd",
    ]);
    // A lesson from the Guide: how Lens is set, to see that a step is done. It never changes a setting.
    expect(called(read("src/buddy/talk/lensWalk.ts"))).toEqual(["get_config"]);
    // Its choices, handed over to be kept and read back; the desktop switches; and on the desktop,
    // where the pointer may touch it, where it is held to drag it, and when its talk box is open.
    expect(called(read("src/buddy/keepNote.ts")).sort()).toEqual(["buddy_note", "buddy_note_set"]);
    expect(called(read("src/buddy/useDesk.ts")).sort()).toEqual(["buddy_desk", "buddy_desk_film", "buddy_desk_go", "buddy_desk_peek", "buddy_desk_rest", "buddy_desk_set", "buddy_desk_size"]);
    // A file made here, put on the clipboard; and what was said to it by name in search or to Lens Voice, taken once.
    expect(called(read("src/buddy/talk/lensPorts.ts")).filter((c) => c.startsWith("buddy"))).toEqual(["buddy_copy_file", "buddy_called"]);
    // What they ask about in one of their apps: Lens looks, and puts a ring round it. It is told what they say to that ring.
    // And what they want of what Lens watches them do, which begins with their own sentence, and how that stands.
    expect(called(read("src/buddy/talk/lensPorts.ts")).filter((c) => c.startsWith("pc_")).sort()).toEqual(["pc_show", "pc_show_say", "pc_watch", "pc_watch_now"]);
    // The studio's camera and microphone: whether Lens says yes to them.
    expect(called(read("src/buddy/lensSense.ts"))).toEqual(["buddy_sense"]);
    expect(called(read("src/surfaces/DeskBuddySurface.tsx")).sort()).toEqual([
      "buddy_desk_drag", "buddy_desk_hit", "buddy_desk_typing", "coreapp_timers", "get_notification_center_cmd", "open_surface",
    ]);
    // What else is going on, for what follows Lens on it: whether something plays, the timers, and whether Lens watches them do something. They only read.
    expect(called(read("src/buddy/useLensDoing.ts")).sort()).toEqual(["coreapp_timers", "get_media_now_playing_cmd", "pc_watch_now"]);
    // One line in Lens's log on this PC about how it is drawn, once a window: no word of the talk or the person.
    expect(called(read("src/buddy/useDrawingLog.ts"))).toEqual(["tester_log_push"]);
    // The desktop's picture, for its colours: where it is, or a copy of Windows' own. Read, never changed.
    expect(called(read("src/buddy/wallpaper.ts"))).toEqual(["get_wallpaper_state_cmd", "snapshot_windows_wallpaper_cmd"]);
    // The phone is handed the name and the look, as the same line a shared Buddy uses. Nothing else.
    expect(called(read("src/buddy/phoneLink.ts"))).toEqual(["buddy_share"]);
    // The page's one call opens the studio. It says nothing else to Lens Core.
    const page = read("src/settings/pages/BuddyPage.tsx");
    expect(called(page)).toEqual(["open_surface"]);
    expect(page).toContain('invoke("open_surface", { label: "buddy" })');
    // The plan brain's setup asks two things: is the person's own Claude Code here and signed in,
    // and open Claude Code's own sign-in. It never starts a program itself, and never sees a sign-in.
    const plan = read("src/buddy/talk/planPort.ts");
    expect(called(plan)).toEqual(["claude_plan_status", "claude_plan_sign_in"]);
    // The one file that may name them is the one that turns them away (tested in buddyAnswers.test.ts).
    const TURNS_AWAY = "src/buddy/talk/remember.ts";
    for (const f of sources()) {
      // What the code does, not what its notes say.
      const code = f.text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
      const hit = /(Command\.create|\.spawn\s*\(|plugin-shell|shell\.open|child_process|apiKey|api_key|ai_set_secret)/i.exec(code)
        ?? (f.rel === TURNS_AWAY ? null : /\b(token|password)\b/i.exec(code));
      if (hit) throw new Error(`${f.rel} has "${hit[0]}": the Buddy starts no program and holds no sign-in or key.`);
    }
    expect(read(TURNS_AWAY)).toMatch(/if \(SECRET\.test\(text\)\) return \{ memory, line: "I won't keep passwords/);
    // The window listens to what Lens is doing and says nothing back.
    const surface = read("src/surfaces/BuddySurface.tsx");
    expect(surface).not.toMatch(CALLS);
  });

  test("the clipboard is only ever written, and only when the person presses a Copy key or asks for it", () => {
    const writes = sources().filter((f) => /\bnavigator\.clipboard\b|execCommand/.test(f.text)).map((f) => f.rel);
    expect(writes.sort()).toEqual(["src/buddy/save.ts", "src/buddy/talk/planPort.ts"]);
    const save = read("src/buddy/save.ts");
    expect(save.match(/navigator\.clipboard\.writeText\(/g)!.length).toBe(1);
    expect(save).not.toMatch(/clipboard\.read|readText/);
    // What is copied: the Buddy's own look as text, and the talk, or its last answer, on this screen.
    // Nothing is ever read back: a Buddy comes in through a box the person pastes into themselves.
    expect(sources().filter((f) => /\bcopyText\b/.test(f.text)).map((f) => f.rel).sort()).toEqual([
      "src/buddy/save.ts", "src/buddy/studio/ShareTab.tsx", "src/buddy/studio/TalkTab.tsx", "src/buddy/talk/lensPorts.ts",
    ]);
    const used = (rel: string, what: string) => {
      const text = read(rel);
      expect([rel, text.match(/\bcopyText\(/g)?.length, text.includes(`copyText(${what})`)]).toEqual([rel, 1, true]);
    };
    used("src/buddy/studio/ShareTab.tsx", "buddyCode(name, style)");
    used("src/buddy/studio/TalkTab.tsx", "text()");
    const plan = read("src/buddy/talk/planPort.ts");
    expect(plan).toContain("navigator.clipboard.writeText(text)");
    expect(plan).not.toMatch(/clipboard\.read|readText/);
    // The one thing ever copied is the command itself.
    const steps = read("src/buddy/studio/PlanSteps.tsx");
    expect(steps.match(/port\.copy\(/g)!.length).toBe(1);
    expect(steps).toContain("port.copy(CLAUDE_CODE_INSTALL)");
  });

  test("the loudness microphone is opened in one place, and only by the person's own switch", () => {
    const asks = sources().filter((f) => f.text.includes("getUserMedia")).map((f) => f.rel).sort();
    // The other one is the camera's, which asks for no sound (below).
    expect(asks).toEqual(["src/buddy/sight.ts", "src/buddy/voice.ts"]);
    const opens = sources().filter((f) => /\bopenMic\s*\(/.test(f.text.replace(/export async function openMic\(/, ""))).map((f) => f.rel);
    expect(opens).toEqual(["src/buddy/studio/BuddyStudio.tsx"]);
    const studio = read("src/buddy/studio/BuddyStudio.tsx");
    // It starts off, and a chip shaped like the sensor shows whenever a microphone is on, whichever one it is.
    expect(studio).toContain('useState<MicStatus>("off")');
    expect(studio).toMatch(/\{listening \? \(\s*<Chip className="bst-mic" icon=\{<Mic /);
    expect(studio).toMatch(/\) : micOn \? \(\s*<Chip className="bst-mic" icon=\{<Mic /);
    // Nothing Lens does can turn it on: the window listens to Lens's events and never touches the microphone.
    expect(read("src/surfaces/BuddySurface.tsx")).not.toMatch(/onMic|openMic|getUserMedia/);
    // The Settings page has no microphone at all.
    expect(read("src/settings/pages/BuddyPage.tsx")).not.toMatch(/openMic|getUserMedia|listen\s*\(/);
  });

  test("inside Lens the Buddy listens only through Lens Voice, and the key is not shown where nothing can listen", () => {
    const ports = read("src/buddy/talk/lensPorts.ts");
    expect(ports).toMatch(/voiceDictate\(turn, hands \? "follow" : "start"\)/);
    expect(ports).not.toMatch(/getUserMedia|SpeechRecognition/);
    // The microphone key is only drawn where there is something to listen with.
    expect(read("src/buddy/studio/TalkBox.tsx")).toMatch(/\{talk\.canListen \? \(/);
  });

  /** What the code does, not what its notes say. */
  const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

  test("the camera is opened in one file, with no sound, and only its numbers come out", () => {
    const CAMERA = /video\s*:|facingMode|ImageCapture|enumerateDevices|MediaStreamTrackProcessor|createElement\("video"\)/;
    expect(sources().filter((f) => CAMERA.test(f.text)).map((f) => f.rel)).toEqual(["src/buddy/sight.ts"]);
    const sight = code(read("src/buddy/sight.ts"));
    expect(sight.match(/getUserMedia\(/g)!.length).toBe(1);
    expect(sight).toContain("getUserMedia({ audio: false, video:");
    // It has no way to draw a frame, keep it, copy it or hand it on: a frame goes into the two models and is closed.
    expect(sight).not.toMatch(/drawImage|toDataURL|toBlob|getContext\("2d"\)|createImageBitmap|ImageData|\.clone\(|copyTo|localStorage|Blob|invoke|postMessage|console\./);
    expect(sight).toMatch(/try \{\s*look\(frame, [^;]*\);\s*\} finally \{\s*frame\.close\(\);/);
    // What it hands on, and what it tells Lens's log: numbers.
    const look = sight.slice(sight.indexOf("export interface Look {"), sight.indexOf("}", sight.indexOf("export interface Look {")));
    expect(look.replace(/\s+/g, " ")).toBe("export interface Look { dt: number; face?: FaceSeen | null; body?: BodyPoints | null; wide: number; ");
    // The models are files that come with Lens. Neither they nor anything else is fetched from somewhere else.
    expect(sight).toContain('const BASE = "/mediapipe"');
    for (const f of ["src/buddy/sight.ts", "src/buddy/studio/useSight.ts"]) expect(read(f)).not.toMatch(/https?:/);
  });

  test("the camera is opened by the person alone: from the studio, after Lens has said yes, and it starts off", () => {
    // Its code isn't even loaded before that.
    expect(sources().filter((f) => /import\((["'])[^"']*\/sight\1\)/.test(f.text)).map((f) => f.rel)).toEqual(["src/surfaces/BuddySurface.tsx"]);
    expect(sources().filter((f) => /^import (?!type)[^;]*from "[^"]*\/sight"/m.test(f.text)).map((f) => f.rel)).toEqual([]);
    const hook = code(read("src/buddy/studio/useSight.ts"));
    expect(hook).toContain('useState<SightPhase>("off")');
    expect(hook).toMatch(/sense\?\.on\("camera"\) \?\? Promise\.resolve\(\)\)\s*\.then\(\(\) => \(live\(\) \? open\(/);
    // Lens ends it, the studio goes away, Buddy sleeps or nobody is there: each closes it.
    for (const ends of ["sense?.ended((because) => stop(WHY_OFF[because]))", "useEffect(() => () => stop(), [stop])", "stop(NO_SIGHT.asleep)", "stop(NO_SIGHT.alone)"]) expect(hook).toContain(ends);
    // Nothing Lens does and no answer of a model turns it on: a key, the box, or the person's own sentence.
    const opens = sources().filter((f) => /\b(?:sight|port)\.(?:copy\((?!CLAUDE_CODE)|teach\()/.test(f.text)).map((f) => f.rel);
    expect(opens.sort()).toEqual(["src/buddy/studio/BuddyStudio.tsx", "src/buddy/studio/CopyMe.tsx", "src/buddy/studio/LessonCard.tsx", "src/buddy/talk/runner.ts"]);
    // The Buddy on the desktop and the page in Settings have none: "studio" says where it is.
    expect(read("src/surfaces/DeskBuddySurface.tsx")).toContain('copying: "studio"');
    for (const f of ["src/surfaces/DeskBuddySurface.tsx", "src/settings/pages/BuddyPage.tsx"]) expect(read(f)).not.toMatch(/openSight|useSight|getUserMedia/);
  });

  test("while the camera is on, its chip is on show, with only the Buddy on show too, and a press closes it", () => {
    const studio = read("src/buddy/studio/BuddyStudio.tsx");
    expect(studio).toMatch(/\{sight && seeing \? \(\s*<Chip className="bst-mic" icon=\{<Camera [^>]*\/>\} label=\{SIGHT_COPY\.chipLabel\} onClick=\{\(\) => sight\.copy\(false\)\}>/);
    expect(studio).toContain('const seeing = sight !== null && sight.phase !== "off";');
    expect(studio).toContain("{bare ? null : senses}");
    expect(studio).toMatch(/\{bare \? \(\s*<div className="bst-bare-keys">\s*\{senses\}/);
  });

  test("the models come with a build that has the Buddy, and with no other", () => {
    const fetching = read("tools/gestures/fetch-model.mjs");
    expect(fetching).toMatch(/face_landmarker[\s\S]{0,400}flag: "LENS_BUDDY"/);
    expect(fetching).toContain("64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff");
    // Neither is kept in the repository.
    expect(read(".gitignore")).toMatch(/mediapipe/);
  });
});

describe("the release gate", () => {
  test("off unless the build sets LENS_BUDDY=1", () => {
    expect(BUDDY_ON).toBe(false);
    expect(read("vite.config.ts")).toContain('__LENS_BUDDY__: JSON.stringify(process.env.LENS_BUDDY === "1")');
    expect(read("src/features.ts")).toContain("export const BUDDY_ON");
  });

  test("the demos in setup and on the website leave out what the app leaves out", () => {
    const flags = [...read("vite.config.ts").matchAll(/^\s*__LENS_(\w+)__: JSON/gm)].map((m) => m[1]);
    expect(flags).toContain("BUDDY");
    const list = /fromEntries\((\[[^\]]*\])\.map\(\(f\) => \[`__LENS_\$\{f\}__`, "false"\]\)\)/.exec(read("tools/site/live/build-live.mjs"));
    expect(JSON.parse(list![1]).sort()).toEqual(flags.sort());
  });

  test("the studio is compiled in only behind the flag", () => {
    const main = read("src/main.tsx");
    const i = main.indexOf("buddy: lazy(");
    expect(i).toBeGreaterThan(0);
    expect(main.slice(Math.max(0, i - 200), i)).toContain('typeof __LENS_BUDDY__ !== "undefined" && __LENS_BUDDY__');
  });

  test("no page in Settings, though the page is built and ready", () => {
    expect(PAGES.some((p) => p.id === "buddy")).toBe(false);
    const page = ALL_PAGES.find((p) => p.id === "buddy")!;
    expect(page.label).toBe("Lens Buddy");
    expect(page.sections!.map((s) => s.id)).toEqual(["buddy", "look", "level", "talk", "memory"]);
    const registry = read("src/settings/registry.ts");
    expect(registry).toContain("buddy: !BUDDY_ON");
    // Every section the registry names is a section on the page.
    const source = read("src/settings/pages/BuddyPage.tsx");
    for (const s of page.sections!) expect(source).toContain(`<Section id="${s.id}"`);
    // Its code is left out of a build without the flag, the way the studio's is.
    const pages = read("src/settings/pages/index.ts");
    const at = pages.indexOf('buddy: page(() => import("./BuddyPage"), "BuddyPage")');
    expect(at).toBeGreaterThan(0);
    expect(pages.slice(Math.max(0, at - 120), at)).toContain('typeof __LENS_BUDDY__ !== "undefined" && __LENS_BUDDY__');
  });

  test("its window is declared but never built: Lens Core keeps it shut until the flag is on", () => {
    const conf = JSON.parse(read("src-tauri/tauri.conf.json")) as { app: { windows: Record<string, unknown>[] } };
    const win = conf.app.windows.find((w) => w.label === "buddy")!;
    expect(win).toBeTruthy();
    expect(win.url).toBe("index.html?surface=buddy");
    expect(win.create).toBe(false);
    expect(win.visible).toBe(false);
    expect(win.decorations).toBe(false);
    expect(win.resizable).toBe(true);
    const caps = JSON.parse(read("src-tauri/capabilities/default.json")) as { windows: string[] };
    expect(caps.windows).toContain("buddy");
    // Built on first use, never at start-up, and closed again after sitting hidden.
    const setup = read("src-tauri/src/app/setup.rs");
    for (const list of ["LAZY_LABELS", "FIRST_USE_ONLY", "REAPABLE"]) {
      const body = new RegExp(`const ${list}: \\[&str; \\d+\\] =\\s*\\[([\\s\\S]*?)\\];`).exec(setup)![1];
      expect({ list, has: body.includes('"buddy"') }).toEqual({ list, has: true });
    }
    // The one place every window is built on first use refuses it while the Buddy is hidden.
    const from = setup.indexOf("pub(crate) fn ensure_window");
    const build = setup.slice(from, setup.indexOf("lazy_building().lock()", from));
    expect(build).toContain("crate::buddy::shut(label)");
    const gate = read("src-tauri/src/buddy.rs");
    expect(gate).toContain('matches!(option_env!("LENS_BUDDY"), Some("1"))');
    expect(gate).toContain("WINDOWS.contains(&label) && !available()");
    expect(read("src-tauri/src/lib.rs")).toContain("\nmod buddy;\n");
  });

  test("nothing else in Lens reaches for the Buddy", () => {
    const allowed = new Set([
      "src/surfaces/BuddySurface.tsx", "src/surfaces/DeskBuddySurface.tsx", "src/main.tsx", "src/features.ts",
      // The page in Settings, its place in the list, and the Guide's rule for leaving it out.
      "src/settings/pages/BuddyPage.tsx", "src/settings/pages/index.ts", "src/settings/registry.ts", "src/guide/hidden.ts",
      // Wave 3, each behind the build's switch: the figure in the camera gestures setup, the choice
      // in Lens setup, and the Buddy part of Lens Studio (src/__tests__/buddyWave3.test.ts).
      "src/setup/feature/GesturesFlow.tsx", "src/setup/catalogue.ts",
      "src/studio/editor/parts.ts", "src/studio/editor/panes.tsx", "src/studio/editor/BuddyPane.tsx",
      // Behind the same switch: it waves on the last page of Lens setup, and stands in Lens Voice's
      // conversation where the person wants that (src/__tests__/buddySpoken.test.tsx).
      "src/components/SetupWizard.tsx", "src/surfaces/ConversationSurface.tsx",
      // Only the switch: with it on, search asks Lens Core about a sentence that calls somebody by name.
      "src/ai/intent.ts",
      // Only the switch again: the credits that are about the Buddy show where it does.
      "src/credits/CreditsPanel.tsx",
    ]);
    const found: string[] = [];
    for (const f of sourcesUnder("src")) {
      if (f.rel.startsWith("src/buddy/") || allowed.has(f.rel) || f.rel === "src/guide/indexData.ts") continue;
      if (/from\s+["'][^"']*\/buddy(\/|["'])/.test(f.text) || /BuddySurface|BuddyPage|BUDDY_ON/.test(f.text)) found.push(f.rel);
    }
    expect(found).toEqual([]);
    // Lens Magic, Lens Chat, the Dock and the Top Bar do not know it exists. The word alone is not
    // the Buddy: Lens Chat has a look called "Buddy list", a 2003 messenger window, and it stays.
    const MEANS_IT = /\blens[ -]?buddy\b|LENS_BUDDY|["'`]buddy["'`]\s*[,)}\]]|surface=buddy|\bbuddy(studio|page|surface|view|engine)\b/i;
    for (const dir of ["src/lensmagic", "src/chat", "src/dock", "src/topbar"]) {
      for (const f of sourcesUnder(dir)) {
        const text = f.rel === "src/chat/themes/chatThemes.ts" ? f.text.replace('t("buddy", "Buddy list",', 't("…", "…",') : f.text;
        expect({ rel: f.rel, mentions: MEANS_IT.test(text) }).toEqual({ rel: f.rel, mentions: false });
      }
    }
    expect(read("src/chat/themes/chatThemes.ts")).toContain('t("buddy", "Buddy list",');
  });

  test("the Guide, Lens Magic's map of Lens and the feature list all leave it out", () => {
    const features = JSON.parse(read("guide/features.json")) as {
      features: { id: string; name: string; surfaces?: string[]; tabs?: string[] }[];
      internal: { surfaces: Record<string, string>; tabs: Record<string, string> };
    };
    expect(features.features.some((f) => f.id === "buddy" || /buddy/i.test(f.name) || f.surfaces?.includes("buddy") || f.tabs?.includes("buddy"))).toBe(false);
    expect(features.internal.surfaces.buddy).toContain("LENS_BUDDY=1");
    expect(features.internal.tabs.buddy).toContain("LENS_BUDDY=1");
    expect(read("src-tauri/src/ai/feature_map.md")).not.toMatch(/buddy/i);
    // The page never reaches the index, and what a doc says about the Buddy is dropped from what people see.
    const raw = JSON.parse(read("src/guide/index.json")) as GuideIndex;
    expect(raw.tabs.some((t) => t.id === "buddy")).toBe(false);
    expect(raw.entries.some((e) => e.target?.tab === "buddy" || e.source === "src/settings/pages/BuddyPage.tsx")).toBe(false);
    const seen = withoutHidden(raw, true, true, false);
    expect(seen.entries.some((e) => /buddy/i.test(e.title) || /buddy/i.test(e.id))).toBe(false);
    // With the flag on, nothing is held back.
    expect(withoutHidden(raw, true, true, true, true, true)).toBe(raw);
    expect(raw.entries.length - seen.entries.length).toBeGreaterThanOrEqual(1);
  });
});
