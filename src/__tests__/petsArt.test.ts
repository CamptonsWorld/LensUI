// Lens Pets art engine (src/pets/art, docs/plans/pets.md §4 and §6).
import { describe, expect, test } from "bun:test";
import { PET_POSES, type PetPose, type PetSpec } from "../pets/types";
import { generateFrames, MAX_COLORS } from "../pets/art/generate";
import { STARTER_PETS } from "../pets/art/starters";
import { rollPet } from "../pets/art/roll";
import { sanitizePetSpec } from "../pets/art/validate";
import { describeToSpec, PET_SPEC_JSON_SCHEMA, petPrompt } from "../pets/art/describe";
import { codexToSpec, CODEX_ROWS } from "../pets/art/codex";
import { contrast, ramp, toLch } from "../pets/art/palette";

/** Poses with no effect glyphs (dots, Z, !, sparkles, hearts): every opaque pixel must touch another. */
const BODY_POSES: PetPose[] = ["idle", "blink", "look", "lookUp", "walk", "run", "sit", "jump", "fall", "land", "drag", "climb", "wave"];

function checkPet(spec: PetSpec) {
  const f = generateFrames(spec);
  expect(f.size).toBe(spec.size);
  expect(f.palette.length - 1).toBeLessThanOrEqual(MAX_COLORS);
  for (const c of f.palette.slice(1)) {
    expect(c).toMatch(/^#[0-9a-f]{6}$/);
    expect(c).not.toBe("#000000");
  }
  for (const pose of PET_POSES) {
    const frames = f.poses[pose];
    expect(frames.length).toBeGreaterThan(0);
    for (const fr of frames) {
      expect(fr.w).toBe(spec.size);
      expect(fr.h).toBe(spec.size);
      expect(fr.px.length).toBe(fr.w * fr.h);
      expect(fr.ms).toBeGreaterThan(0);
      let opaque = 0;
      for (const p of fr.px) {
        expect(p).toBeLessThan(f.palette.length);
        if (p) opaque++;
      }
      expect(opaque).toBeGreaterThan(spec.size * 4);
      if (BODY_POSES.includes(pose)) expect(orphans(fr.px, fr.w, fr.h)).toBe(0);
    }
  }
}

function orphans(px: Uint8Array, w: number, h: number): number {
  let n = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!px[y * w + x]) continue;
      const nb = (x > 0 && px[y * w + x - 1]) || (x < w - 1 && px[y * w + x + 1]) || (y > 0 && px[(y - 1) * w + x]) || (y < h - 1 && px[(y + 1) * w + x]);
      if (!nb) n++;
    }
  return n;
}

describe("palette", () => {
  test("ramps go dark to light, shadows lean cool, lights lean warm, outline is never black", () => {
    for (const base of ["#e07a3c", "#6aa9e0", "#7cb85c", "#8792a6", "#f2a9c0", "#ece0c6"]) {
      const r = ramp(base);
      expect(r.length).toBe(5);
      const L = r.map((c) => toLch(c).l);
      for (let i = 1; i < 5; i++) expect(L[i]).toBeGreaterThanOrEqual(L[i - 1] - 1e-3);
      expect(r[0]).not.toBe("#000000");
      expect(contrast(r[0], r[2])).toBeGreaterThan(1.6);
    }
    // orange: the shadow turns away from yellow (cooler), the highlight toward it
    const o = ramp("#e07a3c").map((c) => toLch(c).h);
    expect(o[1]).toBeLessThan(o[2]);
    expect(o[4]).toBeGreaterThan(o[2]);
  });
});

describe("generator", () => {
  test("every starter draws every pose, in bounds, ≤16 colours, no orphans", () => {
    expect(STARTER_PETS.length).toBe(12);
    expect(new Set(STARTER_PETS.map((p) => p.body)).size).toBeGreaterThanOrEqual(10);
    for (const s of STARTER_PETS) {
      checkPet(s);
      checkPet({ ...s, size: 48 });
    }
  });
  test("50 rolled pets draw every pose", () => {
    for (let i = 0; i < 50; i++) checkPet(rollPet(i * 97 + 3));
  });
  test("deterministic for a spec, and the seed and colours change it", () => {
    const s = STARTER_PETS[3];
    const a = generateFrames(s);
    const b = generateFrames(JSON.parse(JSON.stringify(s)));
    expect(b.palette).toEqual(a.palette);
    expect([...b.poses.walk[2].px]).toEqual([...a.poses.walk[2].px]);
    const c = generateFrames({ ...s, colors: { ...s.colors, body: "#5f8fd6" } });
    expect(c.palette).not.toEqual(a.palette);
  });
  test("idle breathes, blink closes the eyes, walk has 6 frames that differ", () => {
    const f = generateFrames(STARTER_PETS[0]);
    expect(f.poses.idle.length).toBe(4);
    expect([...f.poses.idle[0].px]).not.toEqual([...f.poses.idle[2].px]);
    expect([...f.poses.blink[1].px]).not.toEqual([...f.poses.idle[0].px]);
    expect(f.poses.walk.length).toBe(6);
    expect(new Set(f.poses.walk.map((w) => [...w.px].join(","))).size).toBeGreaterThan(2);
  });
  test("starters read on dark and light desktops (outline vs background)", () => {
    for (const s of STARTER_PETS) {
      const f = generateFrames(s);
      const best = Math.max(...f.palette.slice(1).map((c) => contrast(c, "#09090b")));
      const bestLight = Math.max(...f.palette.slice(1).map((c) => contrast(c, "#fafafa")));
      expect(best).toBeGreaterThan(4);
      expect(bestLight).toBeGreaterThan(4);
    }
  });
});

describe("poses read (walk, sleep, Magic marks)", () => {
  const byId = (id: string) => STARTER_PETS.find((p) => p.id === id)!;
  const rows = (fr: { px: Uint8Array; w: number; h: number }, y0: number, y1: number) => {
    const out: number[] = [];
    for (let y = y0; y < y1; y++) for (let x = 0; x < fr.w; x++) out.push(fr.px[y * fr.w + x]);
    return out;
  };
  const topRow = (fr: { px: Uint8Array; w: number; h: number }) => {
    for (let y = 0; y < fr.h; y++) for (let x = 0; x < fr.w; x++) if (fr.px[y * fr.w + x]) return y;
    return fr.h;
  };
  const asym = (fr: { px: Uint8Array; w: number; h: number }) => {
    let n = 0;
    for (let y = 0; y < fr.h; y++) for (let x = 0; x < fr.w / 2; x++) if (!!fr.px[y * fr.w + x] !== !!fr.px[y * fr.w + fr.w - 1 - x]) n++;
    return n;
  };
  test("walk turns toward travel, the feet step and the body bobs 1 px", () => {
    for (const id of ["ember", "juniper", "biscuit", "clover", "tide", "peony", "pip", "bolt"]) {
      for (const size of [32, 48] as const) {
        const f = generateFrames({ ...byId(id), size });
        const w = f.poses.walk;
        expect(w.length).toBe(6);
        // turned: far less mirror-symmetric than the front-facing idle
        expect(asym(w[0])).toBeGreaterThan(asym(f.poses.idle[0]) + size);
        // the feet rows change between the two contact frames
        expect(rows(w[0], size - 4, size)).not.toEqual(rows(w[3], size - 4, size));
        // contact → down: the top of the body sinks one pixel
        const bob = w.map(topRow);
        expect(Math.max(...bob) - Math.min(...bob)).toBeGreaterThanOrEqual(1);
        expect(f.poses.run.length).toBe(4);
      }
    }
  });
  test("sleep breathes by colour, not by outline", () => {
    for (const id of ["ember", "juniper", "mochi", "bolt"]) {
      const s = generateFrames(byId(id)).poses.sleep;
      const mask = (fr: (typeof s)[0]) => rows(fr, 20, 32).map((p) => (p ? 1 : 0));
      // the lower half (the loaf, away from the drifting Z) keeps its shape every frame
      for (const fr of s) expect(mask(fr)).toEqual(mask(s[0]));
      // and the shading moves somewhere in the cycle
      expect(new Set(s.map((fr) => rows(fr, 16, 32).join(","))).size).toBeGreaterThan(1);
    }
  });
  test("a robot's happy and sleeping eyes glow on its visor", () => {
    const spec = byId("bolt");
    const f = generateFrames(spec);
    const glow = ramp(spec.colors.accessory!)[3];
    const near = f.palette.map((c) => (c.startsWith("#") ? contrast(c, glow) : 99));
    const gi = near.indexOf(Math.min(...near));
    for (const pose of ["happy", "sleep"] as const) {
      const fr = f.poses[pose][0];
      let n = 0;
      for (let y = 8; y < 24; y++) for (let x = 11; x < 21; x++) if (fr.px[y * fr.w + x] === gi) n++;
      expect(n).toBeGreaterThanOrEqual(4);
    }
  });
  test("think's dots are at least 2 px so they read at 2x", () => {
    const fr = generateFrames(byId("mochi")).poses.think[2];
    const f = generateFrames(byId("mochi"));
    const white = f.palette.indexOf("#fffaf0");
    let blocks = 0;
    for (let y = 0; y < fr.h - 1; y++)
      for (let x = 0; x < fr.w - 1; x++) {
        const at = (dx: number, dy: number) => fr.px[(y + dy) * fr.w + x + dx] === white;
        if (at(0, 0) && at(1, 0) && at(0, 1) && at(1, 1)) blocks++;
      }
    expect(blocks).toBeGreaterThanOrEqual(3);
  });
});

describe("sanitizePetSpec", () => {
  const good = STARTER_PETS[2];
  test("passes a good spec through unchanged in substance", () => {
    const r = sanitizePetSpec(good);
    expect("spec" in r).toBe(true);
    if ("spec" in r) {
      expect(r.spec.body).toBe(good.body);
      expect(r.spec.colors.body).toBe(good.colors.body);
      expect(r.spec.accessory).toBe("scarf");
    }
  });
  test("rejects bad colours, web addresses and huge sheets", () => {
    expect("error" in sanitizePetSpec({ ...good, colors: { body: "red", accent: "#000000" } })).toBe(true);
    expect("error" in sanitizePetSpec({ ...good, colors: { body: "#12345", accent: "#000000" } })).toBe(true);
    expect("error" in sanitizePetSpec({ ...good, colors: { ...good.colors, eye: "url(x)" } })).toBe(true);
    const sheet = { frame: 32, rows: { idle: 0 }, frames: { idle: 4 } };
    expect("error" in sanitizePetSpec({ ...good, sheet: { ...sheet, png: "https://example.com/pet.png" } })).toBe(true);
    expect("error" in sanitizePetSpec({ ...good, sheet: { ...sheet, png: "data:image/svg+xml;base64,AAAA" } })).toBe(true);
    expect("error" in sanitizePetSpec({ ...good, sheet: { ...sheet, png: "data:image/png;base64," + "A".repeat(2 * 1024 * 1024) } })).toBe(true);
    expect("spec" in sanitizePetSpec({ ...good, sheet: { ...sheet, png: "data:image/png;base64,iVBORw0KGgo=" } })).toBe(true);
    expect("error" in sanitizePetSpec("not json")).toBe(true);
    expect("error" in sanitizePetSpec([1, 2])).toBe(true);
  });
  test("unknown enums fall back to defaults; numbers and text are clamped", () => {
    const r = sanitizePetSpec({
      ...good, body: "unicorn", ears: "wings", eyes: "laser", accessory: "sword", size: 64,
      name: "A very long name that goes on and on forever", about: "x".repeat(500),
      shape: { round: 9, tall: -1 }, personality: { energy: 7, curiosity: "a", shyness: -3 }, seed: -5,
    });
    expect("spec" in r).toBe(true);
    if (!("spec" in r)) return;
    expect(r.spec.body).toBe("blob");
    expect(r.spec.ears).toBe("none");
    expect(r.spec.eyes).toBe("round");
    expect(r.spec.accessory).toBe("none");
    expect(r.spec.size).toBe(32);
    expect(r.spec.name.length).toBeLessThanOrEqual(24);
    expect(r.spec.about!.length).toBeLessThanOrEqual(200);
    expect(r.spec.shape).toEqual({ round: 1.2, tall: 0.8 });
    expect(r.spec.personality.energy).toBe(1);
    expect(r.spec.personality.curiosity).toBe(0.5);
    expect(r.spec.personality.shyness).toBe(0);
    expect(r.spec.seed).toBeGreaterThanOrEqual(0);
    checkPet(r.spec);
  });
  test("accepts JSON text (what an AI returns)", () => {
    const r = sanitizePetSpec(JSON.stringify(good));
    expect("spec" in r).toBe(true);
  });
});

describe("describe it", () => {
  test("a sleepy teal moth with a scarf", () => {
    const s = describeToSpec("a sleepy teal moth with a scarf", 4);
    expect(s.body).toBe("moth");
    expect(s.eyes).toBe("sleepy");
    expect(s.accessory).toBe("scarf");
    expect(s.personality.sleepiness).toBeGreaterThan(0.7);
    const h = toLch(s.colors.body).h;
    expect(h).toBeGreaterThan(160);
    expect(h).toBeLessThan(220);
    expect("spec" in sanitizePetSpec(s)).toBe(true);
    checkPet(s);
  });
  test("colours go to the thing they describe; moods and parts map", () => {
    const s = describeToSpec("a shy orange fox with a blue bow and stripes", 1);
    expect(s.body).toBe("fox");
    expect(s.colors.accessory).toBe("#5f8fd6");
    expect(s.accessory).toBe("bow");
    expect(s.marking).toBe("stripes");
    expect(s.personality.shyness).toBeGreaterThan(0.7);
    const d = describeToSpec("hyper dragon with wings and horns named Zip", 2);
    expect(d.body).toBe("dragon");
    expect(d.name).toBe("Zip");
    expect(d.eyes).toBe("sparkle");
    expect(d.back).toBe("wings");
    expect(d.head).toBe("horns");
  });
  test("nonsense still makes a valid pet", () => {
    for (const t of ["", "qwerty zxcv", "<script>alert(1)</script>", "🐸🐸🐸"]) {
      const s = describeToSpec(t, 9);
      expect("spec" in sanitizePetSpec(s)).toBe(true);
    }
  });
  test("schema and prompt", () => {
    expect(PET_SPEC_JSON_SCHEMA.properties.body.enum).toContain("axolotl");
    expect("sheet" in PET_SPEC_JSON_SCHEMA.properties).toBe(false);
    const p = petPrompt("a frog in a hat");
    expect(p.system).toContain("JSON");
    expect(p.system).toContain('"axolotl"');
    expect(p.user).toContain("a frog in a hat");
  });
});

describe("Codex pets", () => {
  test("rows map to poses; others fall back to idle", () => {
    expect(CODEX_ROWS.length).toBe(9);
    const r = codexToSpec({ id: "bytey", displayName: "Bytey", description: "a pet" }, "data:image/png;base64,iVBORw0KGgo=");
    expect("spec" in r).toBe(true);
    if (!("spec" in r)) return;
    const sh = r.spec.sheet!;
    expect(r.spec.name).toBe("Bytey");
    expect(sh.frame).toBe(192);
    expect(sh.frameH).toBe(208);
    expect(sh.rows.idle).toBe(0);
    expect(sh.rows.walk).toBe(1);
    expect(sh.rows.wave).toBe(3);
    expect(sh.rows.oops).toBe(5);
    expect(sh.rows.ask).toBe(6);
    expect(sh.rows.work).toBe(7);
    expect(sh.rows.happy).toBe(8);
    expect(sh.frames.walk).toBe(8);
    expect(sh.rows.drag).toBeUndefined();
    expect("error" in codexToSpec({}, "https://example.com/sheet.png")).toBe(true);
  });
});
