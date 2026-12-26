// Lens Studio, the everything editor (docs/plans/lens-studio.md): every look setting has a part, the
// draft only takes values the checks allow, Lens Magic's recipes and AI answers stay inside those
// checks, desks round-trip, and Lens Chat's options come from Lens Chat's own list.
import { describe, expect, test } from "bun:test";
import { LOOK_SETTINGS, cleanValue, lookSetting, partOf } from "../studio/editor/catalogue";
import { CHAT_CONTROLS, CHAT_GROUPS } from "../studio/editor/chatLook";
import { batches } from "../studio/editor/apply";
import { changesBetween, fromAI, packChanges, packDockOffer, putBack, withChanges, withTheme } from "../studio/editor/model";
import { PARTS, SIMPLE } from "../studio/editor/parts";
import { QUICK_ASKS, fromRecipes } from "../studio/editor/recipes";
import { magicPrompt, parseAnswer, settingsBrief } from "../studio/editor/magic";
import { deskFile, deskValues } from "../studio/editor/desks";
import { themeParts } from "../themes/lenstheme";
import { THEME_PACKS, applyPackWith, applyThemePack } from "../themes/packs";
import { sampleConfig } from "./fixtures";
import { LOOK_CONTROLS, MAKER_MORE, MAKER_SIMPLE } from "../chat/themes/chatThemes";

describe("catalogue", () => {
  test("every look setting Lens Control knows lands in a part", () => {
    expect(LOOK_SETTINGS.length).toBeGreaterThan(60);
    const homeless = LOOK_SETTINGS.filter((s) => !s.part).map((s) => s.path);
    expect(homeless).toEqual([]);
  });

  test("every part a setting lands in is on the rail", () => {
    const ids = new Set(PARTS.map((p) => p.id));
    for (const s of LOOK_SETTINGS) expect(ids.has(s.part)).toBe(true);
    expect(PARTS.map((p) => p.id)).toEqual(["looks", "desktop", "dock", "windows", "chat", "icons", "colour", "motion", "share"]);
  });

  test("Simple only shows real settings", () => {
    for (const [part, controls] of Object.entries(SIMPLE)) {
      for (const c of controls ?? []) {
        const s = lookSetting(c.path);
        expect(s, `${part}: ${c.path}`).toBeDefined();
        expect(s!.part).toBe(part as never);
      }
    }
  });

  test("motion settings sit in Motion, not Dock", () => {
    expect(partOf("dock.magnification")).toBe("motion");
    expect(partOf("dock.iconSize")).toBe("dock");
    expect(partOf("theme.preset")).toBe("looks");
  });

  test("cleanValue keeps good values and refuses bad ones", () => {
    const en = LOOK_SETTINGS.find((s) => s.schema.enum?.length);
    expect(en).toBeDefined();
    expect(cleanValue(en!.path, en!.schema.enum![0])).toEqual(en!.schema.enum![0]);
    expect(cleanValue(en!.path, "surely-not-a-choice")).toBeNull();
    const num = LOOK_SETTINGS.find((s) => s.schema.type === "number" && typeof s.schema.maximum === "number");
    if (num) expect(cleanValue(num.path, 1e9)).toBe(num.schema.maximum);
    expect(cleanValue("dock.style", { evil: true })).toBeNull();
  });
});

describe("the draft", () => {
  test("withChanges refuses settings Studio doesn't edit and bad values", () => {
    const m = withChanges({}, { "ai.apiKey": "x", "dock.style": "nope", "dock.position": "left" });
    expect(m.values["dock.position"]).toBe("left");
    expect(m.values["ai.apiKey"]).toBeUndefined();
    expect(m.refused.map((r) => r.path).sort()).toEqual(["ai.apiKey", "dock.style"]);
  });

  test("changesBetween lists only what moved", () => {
    expect(changesBetween({ a: 1, b: [1] }, { a: 1, b: [1], c: true })).toEqual([{ path: "c", from: undefined, to: true }]);
  });

  const at = (config: unknown, path: string) => path.split(".").reduce((v, key) => (v as Record<string, unknown>)[key] as unknown, config);

  // Apply writes all of it, and a moment later the Dock lays the theme on with the settings it drew last. The
  // theme's own accent and frames used to win over what was picked with it.
  test("what is picked together with a theme stays as it was picked", () => {
    const live = sampleConfig();
    for (const pack of THEME_PACKS.filter((p) => p.id !== live.theme.preset)) {
      const paths = Object.keys({ ...packChanges(pack.id, {}), "theme.customAccent": "" });
      const base = Object.fromEntries(paths.map((path) => [path, at(live, path)]));
      const picked = { "theme.accentMode": "custom", "theme.customAccent": "#F472B6", "windowControls.frameStyle": "windows", "theme.borderRadius": base["theme.borderRadius"] };
      const present = { ...base, ...packChanges(pack.id, base), ...picked };
      const sent = batches(base, present);
      expect(sent.length).toBe(1);
      expect(sent[0]["theme.borderRadius"], "put back to what the desktop has now").toBe(base["theme.borderRadius"]);
      const { "theme.preset": id, ...asked } = sent[0];
      const written = applyPackWith(live, "no-such-theme", sent[0]);
      for (const drawn of [live, written]) {
        const next = applyPackWith(drawn, String(id), asked);
        for (const [path, value] of Object.entries(present)) expect(at(next, path), `${pack.id}: ${path}`).toEqual(value);
      }
    }
    // With no theme in it, only what moved is sent.
    expect(batches({ a: 1, b: 2 }, { a: 1, b: 3, "chat.x": 1 })).toEqual([{ b: 3 }]);
  });

  // An AI suggests one that way, and so does Theme pack in Advanced. Its accent, corners and icons stayed behind.
  test("a theme suggested by its name alone arrives whole", () => {
    const live = sampleConfig();
    for (const pack of THEME_PACKS.filter((p) => p.id !== live.theme.preset)) {
      const paths = Object.keys({ ...packChanges(pack.id, {}), "theme.customAccent": "" });
      const base = Object.fromEntries(paths.map((path) => [path, at(live, path)]));
      const apply = (asked: Record<string, unknown>) => {
        const m = withChanges(base, withTheme(base, asked));
        expect(m.refused, pack.id).toEqual([]);
        const { "theme.preset": id, ...rest } = batches(base, m.values)[0];
        return applyPackWith(live, String(id), rest);
      };
      const whole = applyThemePack(live, pack.id);
      expect(paths.map((path) => at(apply({ "theme.preset": pack.id }), path)), pack.id).toEqual(paths.map((path) => at(whole, path)));
      const pink = apply({ "theme.preset": pack.id, "theme.accentMode": "custom", "theme.customAccent": "#F472B6" });
      expect([pink.theme.customAccent, pink.theme.borderRadius, pink.folderStyle?.theme], pack.id).toEqual(["#F472B6", whole.theme.borderRadius, whole.folderStyle?.theme]);
      // A colour given with it is used, also with a theme that follows Windows' accent.
      const { accentMode, customAccent } = apply({ "theme.preset": pack.id, "theme.customAccent": "#F472B6" }).theme;
      expect([accentMode, customAccent], pack.id).toEqual(["custom", "#F472B6"]);
    }
    // The AI hears that a theme brings all of that, so it can give what should stay.
    expect(magicPrompt("dracula, but keep my accent colour", {})).toContain("A theme brings its own accent colour");
    // Any other change is left as it is.
    expect(withTheme({ "theme.preset": "obsidian" }, { "theme.preset": "obsidian", "dock.iconSize": 40 })).toEqual({ "theme.preset": "obsidian", "dock.iconSize": 40 });
  });

  test("putting a theme back takes back all it set, and nothing picked by hand", () => {
    const first = { ...packChanges("obsidian", {}), "theme.customAccent": "#34D399" };
    for (const from of THEME_PACKS) {
      const base = { ...first, ...packChanges(from.id, {}) };
      for (const pack of THEME_PACKS.filter((p) => p.id !== from.id)) {
        const whole = withTheme(base, { "theme.preset": pack.id });
        const after = (picked: Record<string, unknown>) => {
          const draft = { ...base, ...whole, ...picked };
          return changesBetween(base, { ...draft, ...putBack(base, draft, "theme.preset") });
        };
        expect(after({}), `${from.id} to ${pack.id}`).toEqual([]);
        const mine = { "theme.borderRadius": 19, "windowControls.frameStyle": "windows" };
        expect(Object.fromEntries(after(mine).map((c) => [c.path, c.to])), `${from.id} to ${pack.id}`).toEqual(mine);
        const rose = { "theme.accentMode": "custom", "theme.customAccent": "#F472B7" };
        const { "theme.accentMode": mode = base["theme.accentMode"], "theme.customAccent": colour } = Object.fromEntries(after(rose).map((c) => [c.path, c.to]));
        expect([mode, colour], `${from.id} to ${pack.id}`).toEqual(["custom", "#F472B7"]);
      }
    }
    // Any other setting goes back alone.
    expect(putBack({ "dock.iconSize": 40 }, { "dock.iconSize": 60, "theme.preset": "nord-frost" }, "dock.iconSize")).toEqual({ "dock.iconSize": 40 });
  });

  // Studio was open, and then Windows' own frames were picked in Settings (docs/SAFETY_STANDARDS.md S4).
  test("a theme from a Studio that was open leaves Windows' own frames alone", () => {
    const live = sampleConfig();
    live.windowControls.frameStyle = "windows";
    for (const seen of ["obsidian-hairline", "neon", "none"]) {
      for (const pack of THEME_PACKS) {
        const base = { "theme.preset": "no-such-theme", "windowControls.frameStyle": seen };
        const [sent] = batches(base, { ...base, ...packChanges(pack.id, base) });
        expect(sent["windowControls.frameStyle"], `${pack.id} over ${seen}`).toBeUndefined();
        expect(applyPackWith(live, pack.id, sent).windowControls.frameStyle, pack.id).toBe("windows");
        // One picked by hand is sent.
        const other = pack.frameStyle === "neon" ? "accent-glow" : "neon";
        const [mine] = batches(base, { ...base, ...packChanges(pack.id, base), "windowControls.frameStyle": other });
        expect(mine["windowControls.frameStyle"], pack.id).toBe(other);
      }
    }
  });

  test("a look never moves the Dock; it only offers one", () => {
    for (const p of THEME_PACKS) {
      const ch = packChanges(p.id, {});
      for (const k of Object.keys(ch)) expect(["dock.style", "dock.position", "dock.iconSize"]).not.toContain(k);
      const offer = packDockOffer(p.id);
      if (offer) for (const k of Object.keys(offer)) expect(k.startsWith("dock.")).toBe(true);
    }
  });
});

test("a theme in Studio leaves Windows' own frames on other apps alone", () => {
  const own = { "windowControls.frameStyle": "windows" };
  for (const p of THEME_PACKS) {
    expect(packChanges(p.id, own)["windowControls.frameStyle"], p.id).toBe("windows");
    expect(packChanges(p.id, { "windowControls.frameStyle": "none" })["windowControls.frameStyle"], p.id).toBe(p.frameStyle);
  }
  for (const ask of QUICK_ASKS) {
    const after = withChanges(own, fromRecipes(ask.toLowerCase(), own)!.changes).values;
    expect(after["windowControls.frameStyle"], ask).toBe("windows");
  }
  // The AI hears the same rule, and only then.
  expect(magicPrompt("neon night", own)).toContain("leave windowControls.frameStyle out");
  expect(magicPrompt("neon night", {})).not.toContain("leave windowControls.frameStyle out");
  expect(fromRecipes("neon", {})!.changes["windowControls.frameStyle"]).toBe("neon");
});

describe("Lens Magic", () => {
  test("every quick ask has a recipe, and every recipe passes the checks", () => {
    for (const ask of QUICK_ASKS) {
      const s = fromRecipes(ask.toLowerCase(), {});
      expect(s, ask).not.toBeNull();
      const m = withChanges({}, s!.changes);
      expect(m.refused, ask).toEqual([]);
    }
  });

  test("an AI can't suggest a careful setting, even if it tries", () => {
    expect(fromAI({ "theme.customCss": "body{}", "dock.position": "left" })).toEqual({ "dock.position": "left" });
  });

  test("an AI answer is read only from its JSON, and bad settings are refused later", () => {
    const got = parseAnswer('Sure!\n```json\n{"say":"Warmer.","changes":{"theme.customAccent":"#F97316","rm -rf":"/"}}\n```');
    expect(got?.say).toBe("Warmer.");
    expect(withChanges({}, got!.changes).refused.map((r) => r.path)).toEqual(["rm -rf"]);
    expect(parseAnswer("no json here")).toBeNull();
  });

  test("the brief names every look setting and every chat option", () => {
    const brief = settingsBrief();
    for (const s of LOOK_SETTINGS.filter((x) => !x.hidden && !x.careful)) expect(brief).toContain(s.path);
    expect(brief).not.toContain("theme.customCss");
    for (const c of CHAT_CONTROLS) expect(brief).toContain(`chat.${c.key}`);
  });
});

describe("desks", () => {
  test("a desk is a .lenstheme with a desk part, and opens back as the same draft", () => {
    const values = { "dock.position": "left", "theme.customAccent": "#F97316" };
    const file = deskFile("Night coding", values);
    expect(file.lenstheme).toBe(1);
    expect(themeParts(file)).toContain("desk");
    const back = deskValues(JSON.parse(JSON.stringify(file)), {});
    expect(back?.values).toEqual(values);
    expect(back?.skipped).toBe(0);
  });

  test("a desk file can't carry anything but look settings", () => {
    const back = deskValues({ lenstheme: 1, desk: { v: 1, values: { "ai.apiKey": "x", "dock.position": "top" } } }, {});
    expect(back?.values).toEqual({ "dock.position": "top" });
    expect(back?.skipped).toBe(1);
    expect(deskValues({ lenstheme: 1 }, {})).toBeNull();
  });
});

describe("Lens Chat part", () => {
  test("Studio draws every chat look option Lens Chat lists", () => {
    expect(CHAT_CONTROLS).toBe(LOOK_CONTROLS);
    const keys = new Set(CHAT_CONTROLS.map((c) => c.key as string));
    for (const k of [...MAKER_SIMPLE, ...MAKER_MORE]) if (k !== "colors") expect(keys.has(k as string), k as string).toBe(true);
    for (const c of CHAT_CONTROLS) expect(CHAT_GROUPS).toContain(c.group);
  });

  test("chat values pass Lens Chat's own checks", () => {
    const choice = CHAT_CONTROLS.find((c) => c.kind === "choice");
    if (choice && choice.kind === "choice") {
      expect(withChanges({}, { [`chat.${choice.key}`]: choice.values[0] }).refused).toEqual([]);
      expect(withChanges({}, { [`chat.${choice.key}`]: "not-an-option" }).refused.length).toBe(1);
    }
    expect(withChanges({}, { "chat.notAThing": 1 }).refused.length).toBe(1);
  });
});
