// Settings › Pets and the Pet studio: the pure rules (src/pets/studio/studio.ts) and the page in the Settings registry.
import { describe, expect, test, mock } from "bun:test";
import { readFileSync } from "node:fs";

mock.module("@tauri-apps/api/core", () => ({ invoke: async () => null, convertFileSrc: (p: string) => p, transformCallback: () => 0 }));
mock.module("@tauri-apps/api/event", () => ({ listen: async () => () => {}, emit: async () => {} }));

import { DEFAULT_PET_SETTINGS, PET_LEVELS, type PetSpec } from "../pets/types";
import { STARTER_PETS } from "../pets/art/starters";
import { describeToSpec } from "../pets/art/describe";
import { CODEX_CELL } from "../pets/art/codex";
import {
  adoptSettings,
  aiConfigured,
  bonesKey,
  exportFileName,
  exportPet,
  extractJson,
  idForShelf,
  importCodex,
  importPetText,
  LEVEL_COPY,
  LEVEL_LABEL,
  LEVEL_OPTIONS,
  looksLikeCodex,
  makeFromWords,
  NO_AI_LINE,
  parseAiPet,
  parseSoul,
  petSettingsOf,
  pickAiProvider,
  planAdopt,
  planImport,
  previewMaker,
  readPets,
  shouldAskSoul,
  soulPrompt,
  STUDIO_POSES,
  POSE_LABEL,
  tweakPet,
} from "../pets/studio/studio";
import { ALL_PAGES, PAGES, resolveTarget } from "../settings/registry";
import { PETS_ON } from "../features";
import { GUIDE_INDEX } from "../guide/indexData";
import { withoutHidden } from "../guide/hidden";
import { buildIndex, search } from "../settings/search";
import { PAGE_COMPONENTS } from "../settings/pages";
import { AGENT_PRIMER, AGENT_PRIMER_FULL } from "../chat/primer";

const mochi = STARTER_PETS[0];
// A 1×1 transparent PNG.
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

describe("the ladder in words", () => {
  test("every level has a label and one plain line, with no exclamation marks", () => {
    for (const l of PET_LEVELS) {
      expect(LEVEL_LABEL[l].length).toBeGreaterThan(1);
      expect(LEVEL_COPY[l].length).toBeGreaterThan(20);
      expect(LEVEL_COPY[l].endsWith(".")).toBe(true);
      expect(LEVEL_COPY[l]).not.toContain("!");
    }
    expect(LEVEL_OPTIONS.map((o) => o.label)).toEqual(["Off", "Resting", "Passive", "Lively", "Showtime"]);
    expect(LEVEL_COPY.passive).toBe("Stays near its spot, looks around, naps, and reacts when Lens Magic is working.");
  });

  test("the pose strip names every pose", () => {
    expect([...STUDIO_POSES]).toEqual(["idle", "walk", "sit", "sleep", "think", "ask", "happy"]);
    for (const p of STUDIO_POSES) expect(POSE_LABEL[p]).toBeTruthy();
  });

  test("saved settings fill in what an older config misses", () => {
    expect(petSettingsOf(undefined)).toEqual(DEFAULT_PET_SETTINGS);
    const s = petSettingsOf({ enabled: true, level: "bogus" as never, walkOn: { dock: false } as never, zoom: 9 });
    expect(s.level).toBe("passive");
    expect(s.walkOn).toEqual({ dock: false, topbar: true, windows: true });
    expect(s.zoom).toBe(4);
  });
});

describe("adopt and Undo", () => {
  test("adopt makes the pet active and turns it on; Off comes back at Passive", () => {
    const off = { ...DEFAULT_PET_SETTINGS, level: "off" as const };
    expect(adoptSettings(off, "ember")).toMatchObject({ active: "ember", enabled: true, level: "passive" });
    const lively = { ...DEFAULT_PET_SETTINGS, level: "lively" as const, enabled: true, active: "mochi" };
    expect(adoptSettings(lively, "ember").level).toBe("lively");
  });

  test("undo restores the previous active pet and every other setting", () => {
    const prev = { ...DEFAULT_PET_SETTINGS, enabled: true, active: "mochi", level: "resting" as const, zoom: 3 };
    const step = planAdopt(prev, "ember");
    expect(step.next.active).toBe("ember");
    expect(step.undo).toEqual(prev);
    expect(step.undo.active).toBe("mochi");
    // Undo is a copy: changing the next settings never changes what Undo puts back.
    step.next.walkOn.dock = false;
    expect(step.undo.walkOn.dock).toBe(true);
    // No pet before: Undo turns it back off.
    const none = planAdopt(DEFAULT_PET_SETTINGS, "pip");
    expect(none.undo).toMatchObject({ active: null, enabled: false });
  });

  test("a different pet never overwrites one on the shelf; the same pet keeps its id", () => {
    const shelf: PetSpec[] = [mochi];
    expect(idForShelf({ ...mochi, name: "Renamed" }, shelf)).toBe("mochi");
    const tweaked = tweakPet(mochi, { colors: { ...mochi.colors, body: "#6aa9e0" } });
    expect(bonesKey(tweaked)).not.toBe(bonesKey(mochi));
    expect(idForShelf(tweaked, shelf)).toBe("mochi-2");
    expect(idForShelf(tweaked, [...shelf, { ...tweaked, id: "mochi-2" }])).toBe("mochi-2");
    expect(idForShelf(tweakPet(mochi, { ears: "pointy" }), [...shelf, { ...tweaked, id: "mochi-2" }])).toBe("mochi-3");
  });
});

describe("describe it: the AI's reply, or the keyword map", () => {
  const aiPet = { v: 1, name: "Sable", body: "moth", size: 32, colors: { body: "#ece0c6", accent: "#3f8f8a" }, ears: "none", tail: "none", head: "none", back: "wings", marking: "none", eyes: "sleepy", accessory: "scarf", personality: { energy: 0.2, curiosity: 0.5, shyness: 0.6, playfulness: 0.3, sleepiness: 0.9 }, seed: 42 };

  test("a reply in code fences with a sentence around it is read and sanitized", () => {
    const reply = "Here is your pet:\n```json\n" + JSON.stringify(aiPet) + "\n```\nEnjoy.";
    const r = parseAiPet(reply);
    expect("spec" in r).toBe(true);
    if ("spec" in r) {
      expect(r.spec.body).toBe("moth");
      expect(r.spec.accessory).toBe("scarf");
      expect(r.spec.v).toBe(1);
    }
  });

  test("bad values are clamped by the gate, and a painted sheet is never taken from an AI", () => {
    const r = parseAiPet(JSON.stringify({ ...aiPet, ears: "laser", personality: { energy: 7 }, sheet: { png: PNG, frame: 32, rows: { idle: 0 }, frames: { idle: 1 } } }));
    expect("spec" in r).toBe(true);
    if ("spec" in r) {
      expect(r.spec.ears).toBe("none");
      expect(r.spec.personality.energy).toBe(1);
      expect(r.spec.sheet).toBeUndefined();
    }
  });

  test("an AI pet is used, marked as made by AI", () => {
    const made = makeFromWords("a sleepy moth with a teal scarf", JSON.stringify(aiPet), 7);
    expect(made.viaAi).toBe(true);
    expect(made.spec.name).toBe("Sable");
    expect(made.spec.id.startsWith("ai-")).toBe(true);
    expect(made.spec.about).toBe("a sleepy moth with a teal scarf");
  });

  test("bad JSON, no JSON, or no AI at all falls back to the keyword map", () => {
    const words = "a sleepy moth with a teal scarf";
    for (const reply of ["{not json", "I can't do that.", "", null, undefined, '{"colors": {"body": "red"}}']) {
      const made = makeFromWords(words, reply, 7);
      expect(made.viaAi).toBe(false);
      expect(made.spec).toEqual(describeToSpec(words, 7));
    }
    expect(NO_AI_LINE).toBe("Made from the words Lens knows. Pick an AI in Lens Magic and it can design from anything you write.");
  });

  test("extractJson finds the first balanced object, braces in strings included", () => {
    expect(extractJson('x {"a": "}{", "b": {"c": 1}} y {"d": 2}')).toBe('{"a": "}{", "b": {"c": 1}}');
    expect(extractJson("no braces")).toBeNull();
    expect(extractJson('{"open": 1')).toBeNull();
  });

  test("which AI may be asked", () => {
    const providers = [
      { id: "script", kind: "script", available: true, label: "Built in" },
      { id: "local", kind: "local", available: false, label: "Ollama" },
      { id: "claude", kind: "claude", available: true, label: "Claude" },
    ];
    expect(pickAiProvider(null)).toBeNull();
    expect(pickAiProvider({ providers, active: "off" })).toBeNull();
    expect(pickAiProvider({ providers, active: "script" })).toBeNull();
    expect(pickAiProvider({ providers, active: "local" })).toBeNull();
    expect(pickAiProvider({ providers, active: "claude" })?.id).toBe("claude");
    expect(aiConfigured({ enabled: true, provider: "claude" })).toBe(true);
    expect(aiConfigured({ enabled: true, provider: "script" })).toBe(false);
    expect(aiConfigured({ enabled: false, provider: "local" })).toBe(false);
    expect(aiConfigured(undefined)).toBe(false);
  });

  test("the soul: asked only with an AI and the default name; the reply is clamped", () => {
    expect(shouldAskSoul(true, false)).toBe(true);
    expect(shouldAskSoul(true, true)).toBe(false);
    expect(shouldAskSoul(false, false)).toBe(false);
    expect(soulPrompt(mochi)).toContain("blob");
    expect(parseSoul('{"name": "Dumpling the Magnificent Destroyer of Worlds", "about": "Loves naps."}')).toEqual({ name: "Dumpling the Magnificent", about: "Loves naps." });
    expect(parseSoul('{"name": ""}')).toBeNull();
    expect(parseSoul("nope")).toBeNull();
  });
});

describe("share: .lenspet and Codex pets", () => {
  test("export and import round trip", () => {
    const pet = tweakPet(STARTER_PETS[2], { name: "Ember Two" });
    const text = exportPet(pet);
    expect(exportFileName(pet)).toBe("ember-two.lenspet");
    const back = importPetText(text);
    expect("spec" in back).toBe(true);
    if ("spec" in back) expect(back.spec).toEqual(pet);
  });

  test("a broken file or a Codex pet.json alone is refused with a plain line", () => {
    const bad = importPetText("{oops");
    expect("error" in bad && bad.error).toBe("That file isn't a pet.");
    const codexAlone = importPetText(JSON.stringify({ id: "tux", displayName: "Tux", spritesheetPath: "spritesheet.webp" }));
    expect("error" in codexAlone && codexAlone.error).toContain("Codex pet");
    expect(looksLikeCodex({ displayName: "Tux" })).toBe(true);
    expect(looksLikeCodex(mochi)).toBe(false);
    const noColour = importPetText(JSON.stringify({ name: "X", body: "cat" }));
    expect("error" in noColour).toBe(true);
  });

  test("planImport tells a Codex pet from .lenspet files", () => {
    expect(planImport([{ name: "pet.json" }, { name: "spritesheet.webp" }])).toEqual({ kind: "codex", json: 0, image: 1 });
    expect(planImport([{ name: "a.lenspet" }, { name: "b.json" }])).toEqual({ kind: "pets", files: [0, 1] });
    expect(planImport([{ name: "spritesheet.png" }]).kind).toBe("error");
    expect(planImport([{ name: "notes.txt" }]).kind).toBe("error");
  });

  test("a Codex pet comes in as a painted sheet with Codex's cells", () => {
    const r = importCodex(JSON.stringify({ id: "tux", displayName: "Tux", description: "A penguin." }), PNG);
    expect("spec" in r).toBe(true);
    if ("spec" in r) {
      expect(r.spec.name).toBe("Tux");
      expect(r.spec.sheet?.frame).toBe(CODEX_CELL.w);
      expect(r.spec.sheet?.frameH).toBe(CODEX_CELL.h);
      expect(r.spec.sheet?.png.startsWith("data:image/png;base64,")).toBe(true);
    }
    // A sheet halved to fit the size limit halves its cells too.
    const half = importCodex(JSON.stringify({ displayName: "Tux" }), PNG, 0.5);
    if ("spec" in half) {
      expect(half.spec.sheet?.frame).toBe(96);
      expect(half.spec.sheet?.frameH).toBe(104);
    } else throw new Error(half.error);
    expect("error" in importCodex("{", PNG)).toBe(true);
    // A web address is never a sheet.
    expect("error" in importCodex(JSON.stringify({ displayName: "Tux" }), "https://example.com/sheet.png")).toBe(true);
  });

  test("previews say which app made them; broken shelf rows are skipped", () => {
    expect(previewMaker({ madeBy: "Claude Desktop" })).toBe("Claude Desktop");
    expect(previewMaker({})).toBe("an AI app");
    const rows = readPets([mochi, { nope: true }, mochi, STARTER_PETS[1]]);
    expect(rows.map((r) => r.spec.id)).toEqual(["mochi", "pip"]);
  });

  test("a tweak the gate refuses keeps the old value", () => {
    const t = tweakPet(mochi, { colors: { ...mochi.colors, body: "not a colour" } });
    expect(t.colors.body).toBe(mochi.colors.body);
    expect(tweakPet(mochi, { body: "cat" }).body).toBe("cat");
  });
});

describe("Settings › Pets in the registry", () => {
  // Pets are built but hidden until they ship (src/features.ts); these check the page as it will be.
  const index = buildIndex(ALL_PAGES);
  test("a Lens page with its five sections and a page component", () => {
    const p = ALL_PAGES.find((x) => x.id === "pets")!;
    expect(p.id).toBe("pets");
    expect(p.group).toBe("lens");
    expect(p.label).toBe("Pets");
    expect(p.sections.map((s) => s.label)).toEqual(["Your pet", "How lively", "Make a pet", "Your pets", "Where it goes"]);
    expect(ALL_PAGES.filter((x) => x.id === "pets").length).toBe(1);
    expect(PAGE_COMPONENTS.pets).toBeTruthy();
  });

  test.each(["shimeji", "codex pet", "desktop pet", "mascot", "pet"])("search %p finds Pets first", (q) => {
    const r = search(q, index, 5);
    expect(r.length).toBeGreaterThan(0);
    expect(r[0].page).toBe("pets");
  });
});

describe("Pets stay hidden until they ship", () => {
  test("off unless the build sets LENS_PETS=1", () => {
    expect(PETS_ON).toBe(false);
  });

  test("no Settings page, search result or deep link", () => {
    expect(PAGES.some((p) => p.id === "pets")).toBe(false);
    expect(resolveTarget("pets")).toBeNull();
    expect(resolveTarget("lens://settings/pets#make")).toBeNull();
    for (const q of ["desktop pet", "shimeji", "pet maker"]) {
      expect(search(q, buildIndex(), 5).some((r) => r.page === "pets")).toBe(false);
    }
  });

  test("the Guide and Lens Magic's answers leave Pets out", () => {
    expect(GUIDE_INDEX.tabs.some((t) => t.id === "pets")).toBe(false);
    expect(GUIDE_INDEX.entries.some((e) => e.target?.tab === "pets" || e.source === "docs/PETS.md" || e.source === "docs/pet.md")).toBe(false);
    // The same filter, with the flags on (Pets, and Lens Buddy beside it), gives everything back.
    const raw = JSON.parse(readFileSync(new URL("../guide/index.json", import.meta.url), "utf8"));
    expect(withoutHidden(raw, true, true, true, true, true)).toBe(raw);
    expect(withoutHidden(raw, false).entries.length).toBe(GUIDE_INDEX.entries.length);
    expect(raw.entries.some((e: { target?: { tab?: string } }) => e.target?.tab === "pets")).toBe(true);
  });

  test("the agent primer doesn't offer a desktop pet", () => {
    expect(AGENT_PRIMER).not.toContain("lens_pet_create");
    expect(AGENT_PRIMER_FULL).toContain("lens_pet_create");
  });
});
