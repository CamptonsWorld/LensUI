// Lens Chat looks (src/chat/themes/chatThemes.ts): every built-in theme and every option reads
// well, a look survives a round trip through a .lenstheme file, and a hostile file can't break a
// chat. Docs: docs/CHAT_THEMES.md.
import { describe, expect, test } from "bun:test";
import {
  AVATARS, BACKDROPS, BUBBLES, CHAT_THEMES, DEFAULT_LOOK, DEFAULT_LOOKS, DENSITIES, FONTS, LOOK_CONTROLS, MAKER_MORE, MAKER_SIMPLE, MAX_SAVED,
  chatFromPart, chatPart, chatThemeById, chatTokens, clearChatLook, colorsOf, inkOn, lookFor, looksFrom, nameColorIndex, readable, saveLook, setLook, withTheme,
  type ChatLook,
} from "../chat/themes/chatThemes";
import { contrastRatio } from "../themes/packs";
import { themeParts } from "../themes/lenstheme";

const PAIRS: [string, string][] = [
  ["--chat-text", "--chat-bg"],
  ["--chat-sub", "--chat-bg"],
  ["--chat-link", "--chat-bg"],
  ["--chat-composer-ink", "--chat-composer"],
];

function checkReadable(look: ChatLook, label: string) {
  const k = chatTokens(look);
  const on = (fill: string) => (fill === "transparent" ? k["--chat-bg"] : fill);
  const pairs = [...PAIRS.map(([a, b]) => [k[a], k[b]]), [k["--chat-theirs-ink"], on(k["--chat-theirs"])], [k["--chat-theirs-sub"], on(k["--chat-theirs"])], [k["--chat-mine-ink"], on(k["--chat-mine"])], [k["--chat-mine-sub"], on(k["--chat-mine"])]];
  for (let i = 0; i < 8; i++) pairs.push([k[`--chat-name-${i}`], on(k["--chat-theirs"])]);
  for (const [ink, fill] of pairs) {
    const ratio = contrastRatio(ink, fill);
    if (ratio < 4.5) throw new Error(`${label}: ${ink} on ${fill} is ${ratio.toFixed(2)}:1`);
  }
}

describe("built-in chat themes", () => {
  test("there is a sweeping set, in families, with unique ids and a blurb each", () => {
    expect(CHAT_THEMES.length).toBeGreaterThanOrEqual(24);
    expect(new Set(CHAT_THEMES.map((t) => t.id)).size).toBe(CHAT_THEMES.length);
    expect(new Set(CHAT_THEMES.map((t) => t.family))).toEqual(new Set(["Lens", "Light", "Night", "Colour", "Material", "True looks"]));
    for (const t of CHAT_THEMES) expect(t.blurb.length).toBeGreaterThan(8);
    expect(chatThemeById(DEFAULT_LOOK.theme)?.label).toBe("Obsidian");
  });

  test("every theme reads at 4.5:1 with every bubble shape, with and without group colours", () => {
    for (const theme of CHAT_THEMES) {
      for (const bubbles of BUBBLES) {
        for (const groupColors of [false, true]) checkReadable({ ...withTheme(DEFAULT_LOOK, theme.id), bubbles, groupColors }, `${theme.id}/${bubbles}`);
      }
    }
  });

  test("any colour for your bubbles stays readable on any theme", () => {
    const wheel = ["#000000", "#ffffff", "#ff0000", "#00ff00", "#0000ff", "#ffff00", "#ff00ff", "#00ffff", "#808080", "#7f7f00"];
    for (const theme of CHAT_THEMES) for (const mine of wheel) for (const bubbles of ["round", "plain"] as const) checkReadable({ ...withTheme(DEFAULT_LOOK, theme.id), mine, bubbles }, `${theme.id}/${mine}`);
  });

  test("a bubble the colour of the background gets an edge", () => {
    const k = chatTokens({ ...DEFAULT_LOOK, mine: "#09090b" });
    expect(k["--chat-mine-edge"]).not.toBe("transparent");
    expect(chatTokens(DEFAULT_LOOK)["--chat-mine-edge"]).toBe("transparent");
  });
});

describe("the theme maker", () => {
  test("true looks start in character, and picking a theme keeps your text size", () => {
    const terminal = withTheme({ ...DEFAULT_LOOK, textSize: 17 }, "terminal");
    expect(terminal).toMatchObject({ theme: "terminal", bubbles: "plain", font: "mono", textSize: 17, mine: null });
    expect(withTheme(terminal, "obsidian")).toMatchObject({ bubbles: "round", font: "lens", textSize: 17 });
    expect(withTheme(terminal, "nope")).toBe(terminal);
  });

  test("shape, spacing, size and font become tokens; following Lens leaves colours to the window", () => {
    const k = chatTokens({ ...DEFAULT_LOOK, bubbles: "square", density: "compact", textSize: 99, font: "mono", avatars: "none" });
    expect(k).toMatchObject({ "--chat-radius": "3px", "--chat-radius-tail": "3px", "--chat-gap": "3px", "--chat-size": "20px", "--chat-avatar": "0px" });
    expect(k["--chat-font"]).toContain("Consolas");
    expect(chatTokens(DEFAULT_LOOK)["--chat-radius-tail"]).toBe("5px");
    expect(chatTokens({ ...DEFAULT_LOOK, tails: false })["--chat-radius-tail"]).toBe("18px");
    const follow = chatTokens({ ...DEFAULT_LOOK, follow: true });
    expect(follow["--chat-bg"]).toBeUndefined();
    expect(follow["--chat-radius"]).toBe("18px");
  });

  test("simple first: five choices up front, the rest under More options, nothing left out", () => {
    const all = new Set<string>([...MAKER_SIMPLE, ...MAKER_MORE]);
    for (const key of Object.keys(DEFAULT_LOOK)) if (!["theme", "follow", "name"].includes(key)) expect(all.has(key)).toBe(true);
    expect(MAKER_SIMPLE.length).toBeLessThanOrEqual(5);
  });

  test("every option is described once as data, with a label for every value, so Studio and the look page can't drift", () => {
    const keys = LOOK_CONTROLS.map((c) => c.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const key of [...MAKER_SIMPLE, ...MAKER_MORE]) if (key !== "colors") expect(keys).toContain(key);
    for (const c of LOOK_CONTROLS) {
      expect([...MAKER_SIMPLE, ...MAKER_MORE] as string[]).toContain(c.key);
      expect(c.level === "simple").toBe((MAKER_SIMPLE as readonly string[]).includes(c.key));
      if (c.kind === "choice") for (const v of c.values) expect(c.labels[v]).toBeTruthy();
      expect(c.title).not.toMatch(/!/);
    }
  });

  test("a faded or gradient bubble still reads: the ink is fitted to both ends and to the faded fill", () => {
    for (const theme of CHAT_THEMES) {
      for (const opacity of [60, 80, 100]) {
        for (const mine2 of [null, "#000000", "#ffffff", "#ff00ff"]) {
          const k = chatTokens({ ...withTheme(DEFAULT_LOOK, theme.id), fill: "gradient", mine2, opacity, bubbles: "round" });
          const [, a, b] = /linear-gradient\(160deg, (#[0-9a-f]{6}), (#[0-9a-f]{6})\)/.exec(k["--chat-mine-image"])!;
          expect(contrastRatio(k["--chat-mine-ink"], a)).toBeGreaterThanOrEqual(4.5);
          expect(contrastRatio(k["--chat-mine-ink"], b)).toBeGreaterThanOrEqual(4.5);
          expect(contrastRatio(k["--chat-theirs-ink"], k["--chat-theirs"])).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
    expect(chatTokens(DEFAULT_LOOK)["--chat-mine-image"]).toBe("none");
  });

  test("corners, width, weight, line spacing and shadow become tokens; own colours for their bubbles and links are fitted", () => {
    const k = chatTokens({ ...DEFAULT_LOOK, radius: 99, width: "wide", weight: "bold", leading: "loose", shadow: "lifted", theirs: "#ffff00", link: "#101010" });
    expect(k).toMatchObject({ "--chat-radius": "24px", "--chat-weight": "650", "--chat-theirs": "#ffff00" });
    expect(k["--chat-max"]).toContain("94%");
    expect(Number(k["--chat-line-height"])).toBeGreaterThan(1.6);
    expect(k["--chat-shadow"]).not.toBe("none");
    expect(contrastRatio(k["--chat-theirs-ink"], "#ffff00")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(k["--chat-link"], k["--chat-bg"])).toBeGreaterThanOrEqual(4.5);
    expect(chatTokens({ ...DEFAULT_LOOK, radius: -1 })["--chat-radius"]).toBe("18px");
    expect(chatTokens({ ...DEFAULT_LOOK, bubbles: "plain", radius: 12 })["--chat-radius"]).toBe("0px");
  });

  test("the one-press reaction must be an emoji; a file can't put words or markup there", () => {
    expect(chatFromPart({ quick: "\u{1F525}" }).quick).toBe("\u{1F525}");
    for (const bad of ["ok", "<b>", "", 5, "\u{1F525}".repeat(9)]) expect(chatFromPart({ quick: bad }).quick).toBe(DEFAULT_LOOK.quick);
    expect(chatFromPart({ radius: 500, opacity: 1, width: "huge", align: "top", mine2: "red", fill: "plaid" })).toMatchObject({ radius: 24, opacity: 60, width: "normal", align: "sides", mine2: null, fill: "solid" });
  });

  test("one chat can wear its own look, and go back", () => {
    const saddle = withTheme(DEFAULT_LOOK, "saddle");
    let looks = setLook(DEFAULT_LOOKS, saddle, "juno");
    expect(lookFor(looks, "juno").theme).toBe("saddle");
    expect(lookFor(looks, "mori").theme).toBe("obsidian");
    looks = clearChatLook(looks, "juno");
    expect(lookFor(looks, "juno").theme).toBe("obsidian");
    expect(setLook(looks, saddle).all.theme).toBe("saddle");
  });

  test("Save as mine keeps the colours under a name, newest first, same name replaces", () => {
    let looks = saveLook(DEFAULT_LOOKS, { ...withTheme(DEFAULT_LOOK, "dusk"), mine: "#ff8800" }, "  Evening  ");
    expect(looks.saved[0]).toMatchObject({ theme: "custom", name: "Evening", colors: { bg: "#1a1224", mine: "#ff8800" } });
    looks = saveLook(looks, withTheme(DEFAULT_LOOK, "mint"), "Evening");
    expect(looks.saved.length).toBe(1);
    for (let i = 0; i < MAX_SAVED + 5; i++) looks = saveLook(looks, DEFAULT_LOOK, `Look ${i}`);
    expect(looks.saved.length).toBe(MAX_SAVED);
  });

  test("a person in a group keeps the same name colour", () => {
    expect(nameColorIndex("did:key:z6MkA")).toBe(nameColorIndex("did:key:z6MkA"));
    expect(nameColorIndex("did:key:z6MkA")).toBeLessThan(8);
  });
});

describe("the chat part of a .lenstheme file", () => {
  test("a look round-trips, and the file's card names the part", () => {
    const look: ChatLook = { ...withTheme(DEFAULT_LOOK, "bevel"), mine: "#123456", textSize: 16, backdrop: "grid", name: "Office" };
    const file = JSON.parse(JSON.stringify({ lenstheme: 1, name: "Office", chat: chatPart(look) }));
    expect(chatFromPart(file.chat)).toEqual(look);
    expect(themeParts(file)).toEqual(["chat"]);
    const custom = saveLook(DEFAULT_LOOKS, look, "Mine").saved[0];
    expect(chatFromPart(JSON.parse(JSON.stringify(chatPart(custom))))).toEqual(custom);
  });

  test("a hostile file can't set anything outside the allowed values", () => {
    const got = chatFromPart({ theme: "<script>", mine: "url(javascript:1)", bubbles: "huge", textSize: 4000, font: "Comic; }", backdrop: "https://x", backdropDim: -5, avatars: 7, name: "x".repeat(500) + "\u0007", colors: { bg: "red" }, extra: { deep: true } });
    expect(got).toEqual({ ...DEFAULT_LOOK, textSize: 20, backdropDim: 40, name: "x".repeat(40), colors: undefined });
    expect(() => chatFromPart("nope")).toThrow();
    expect(chatFromPart({ theme: "custom" }).theme).toBe("obsidian");
    for (const v of Object.values(chatTokens(got))) expect(v).not.toMatch(/url|script|;|\}/);
  });

  test("saved looks read back, dropping what is damaged", () => {
    const looks = looksFrom({ all: { theme: "forest" }, byChat: { juno: { theme: "saddle" }, bad: 5 }, saved: [{ theme: "dusk" }, { theme: "custom", colors: { bg: "#000000", surface: "#111111", mine: "#eeeeee", text: "#ffffff" }, name: "Mine" }] });
    expect(looks.all.theme).toBe("forest");
    expect(Object.keys(looks.byChat)).toEqual(["juno"]);
    expect(looks.saved.map((s) => s.name)).toEqual(["Mine"]);
    expect(looksFrom(null)).toEqual(DEFAULT_LOOKS);
  });

  test("helpers", () => {
    expect(inkOn("#ffffff")).toBe("#09090b");
    expect(inkOn("#000080")).toBe("#fafafa");
    expect(contrastRatio(readable("#777777", "#808080"), "#808080")).toBeGreaterThanOrEqual(4.5);
    expect(colorsOf({ ...DEFAULT_LOOK, mine: "#ff0000" }).mine).toBe("#ff0000");
    expect([BUBBLES.length, DENSITIES.length, FONTS.length, BACKDROPS.length, AVATARS.length]).toEqual([4, 2, 4, 9, 3]);
  });
});
