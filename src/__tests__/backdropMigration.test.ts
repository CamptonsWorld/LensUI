import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PACK_MAP, SCENE_TO_PRESET, noticeText, presetIdFor, swapLivingPacks } from "../studio/backdrop/migration";
import { presetById } from "../studio/backdrop/engine/presets";
import { packById } from "../themes/packs";
import type { LensConfig } from "../types/lens";
import { sampleConfig } from "./fixtures";
import { WONDER_SCENES, wonderById } from "../playground/wonders";
import { PRESET_TO_WONDER, THEME_GLOW_WONDER, wonderFor } from "../playground/wonders/retired";
import { allPresets } from "../studio/backdrop/engine/presets";

const RUST = readFileSync(join(import.meta.dir, "..", "..", "src-tauri", "src", "backdrop_migration.rs"), "utf8");

describe("0.6 Backdrop Lab migration (frontend half)", () => {
  test("the pack table matches Lens Core's and every target is a real pack", () => {
    const rust = Object.fromEntries([...RUST.matchAll(/\("(living-[a-z-]+)", "([a-z0-9-]+)"\)/g)].map((m) => [m[1], m[2]]));
    expect(rust).toEqual(PACK_MAP);
    for (const to of Object.values(PACK_MAP)) expect(packById(to)?.id).toBe(to);
  });

  test("every retired scene maps to a preset Backdrop Lab has", async () => {
    const { presetById } = await import("../studio/backdrop/engine/presets");
    for (const m of RUST.matchAll(/\("([a-z-]+)", "([a-z-]+)", "([^"]+)", (true|false)\)/g)) expect(presetById(m[2])?.id).toBe(m[2]);
  });

  test("notice says what it became, with the pack's name", () => {
    expect(noticeText({ fromScene: "aurora", presetName: "Polar Curtain", packFrom: null, packTo: null, interactive: false })).toBe("Live wallpapers now come from Backdrop Lab. Yours is now Polar Curtain.");
    expect(noticeText({ fromScene: "", presetName: "", packFrom: "living-sky", packTo: "tokyo-night", interactive: false })).toContain(packById("tokyo-night")!.label);
  });

  test("living packs swap in the theme and the day/night schedule; others stay", () => {
    const base = sampleConfig();
    const cfg = { ...base, theme: { ...base.theme, preset: "living-sky" }, themeSchedule: { enabled: true, dayPack: "living-golden-hour", nightPack: "graphite" } } as LensConfig;
    const next = swapLivingPacks(cfg);
    expect(next.theme.preset).toBe("tokyo-night");
    expect(next.themeSchedule?.dayPack).toBe("gruvbox-warm");
    expect(next.themeSchedule?.nightPack).toBe("graphite");
    const plain = { ...base, theme: { ...base.theme, preset: "graphite" }, themeSchedule: null } as LensConfig;
    expect(swapLivingPacks(plain)).toBe(plain);
  });
});

describe("naming a look in Command or voice", () => {
  const INTENT = readFileSync(join(import.meta.dir, "..", "..", "src-tauri", "src", "ai", "intent.rs"), "utf8");
  test("the scene table matches Lens Core's and every target is a real preset", () => {
    const rust = Object.fromEntries([...RUST.matchAll(/\("([a-z-]+)", "([a-z-]+)", "[^"]+", (?:true|false)\)/g)].map((m) => [m[1], m[2]]));
    expect(rust).toEqual(SCENE_TO_PRESET);
    for (const to of Object.values(SCENE_TO_PRESET)) expect(presetById(to)?.id).toBe(to);
  });
  test("every wallpaper Command knows by name is a real interactive wallpaper, with its real name", () => {
    const looks = [...INTENT.matchAll(/\], "([a-z-]+)", "([^"]+)"\),/g)];
    expect(looks.length).toBe(WONDER_SCENES.length);
    for (const [, id, name] of looks) expect(wonderById(id)?.name).toBe(name);
  });
  test("old scene ids and preset ids both resolve", () => {
    expect(presetIdFor("aurora")).toBe("nature-polar-curtain");
    expect(presetIdFor("soft-lagoon")).toBe("soft-lagoon");
    expect(presetIdFor("nope")).toBeNull();
  });
});

describe("0.7: the interactive wallpapers replace the built-in sets", () => {
  test("every built-in look has an interactive wallpaper, and Lens Core's table says the same", () => {
    const rust = [...RUST.matchAll(/\("([a-z0-9-]+)", "([^"]+)", "(wonder-[a-z-]+)"\),/g)].map((m) => [m[1], m[2], m[3]] as const);
    expect(Object.fromEntries(rust.map(([p, , w]) => [p, w]))).toEqual(PRESET_TO_WONDER);
    expect(wonderFor("pack-nord-frost")).toBe(THEME_GLOW_WONDER);
    for (const p of allPresets().filter((x) => !x.id.startsWith("pack-"))) {
      expect(wonderById(PRESET_TO_WONDER[p.id])).toBeDefined();
      // Lens Core finds a look played from Backdrop Lab by its name.
      expect(rust.find(([id]) => id === p.id)?.[1]).toBe(p.name);
    }
  });
  test("Lens Core knows every interactive wallpaper by its real name", () => {
    const names = Object.fromEntries([...RUST.matchAll(/\("(wonder-[a-z-]+)", "([^"]+)"\),/g)].map((m) => [m[1], m[2]]));
    expect(names).toEqual(Object.fromEntries(WONDER_SCENES.map((w) => [w.id, w.name])));
    expect(RUST).toContain(`THEME_GLOW_WONDER: &str = "${THEME_GLOW_WONDER}"`);
  });
  test("old ids of every kind resolve to an interactive wallpaper", () => {
    expect(wonderFor("nature-moon-sea")).toBe("wonder-sea");
    expect(wonderFor("aurora")).toBe(PRESET_TO_WONDER["nature-polar-curtain"]);
    expect(wonderFor("ambient")).toBe(THEME_GLOW_WONDER);
    expect(wonderFor("wonder-rain")).toBe("wonder-rain");
    expect(wonderFor("custom")).toBeNull();
    expect(wonderFor("")).toBeNull();
    for (const id of Object.keys(SCENE_TO_PRESET)) expect(wonderById(wonderFor(id)!)).toBeDefined();
  });
  test("the notice names the new wallpaper", () => {
    expect(noticeText({ fromScene: "backdrop", presetName: "Moon Sea", packFrom: null, packTo: null, interactive: true })).toBe(
      "Your wallpaper is now Moon Sea, the closest of Lens's new interactive wallpapers."
    );
  });
});
