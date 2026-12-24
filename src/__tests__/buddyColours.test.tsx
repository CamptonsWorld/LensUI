// Buddy's own colours (src/buddy/own.ts), its hair colour, the panels they are chosen in
// (src/buddy/studio/LookTab.tsx) and asking for all of it in words (src/buddy/talk/restyle.ts).
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { HAIR_COLOUR, brightness, colourfulness, drawnByHand, paintFor, paletteStops, toHsl, type RGB } from "../buddy/looks";
import { OWN_COUNT, colourWords, hexOf, mixSix, ownParts, readOwn, rgbOf, sixAround, sixFrom, sixOf } from "../buddy/own";
import { noShape } from "../buddy/render/shape";
import { rollStyle } from "../buddy/share";
import { readStyle, styleFor } from "../buddy/style";
import { HAIR_COLOUR_COPY, OWN_COPY, lookLine, lookName } from "../buddy/studio/model";
import { ColourTab, FaceTab } from "../buddy/studio/LookTab";
import { dressAsked } from "../buddy/talk/dress";
import type { TalkPorts } from "../buddy/talk/ports";
import { wallpaperAsked } from "../buddy/talk/restyle";
import { TalkRunner } from "../buddy/talk/runner";
import { BUDDY_MATERIALS, BUDDY_PALETTES, WEAR_COLOURS, type BuddyStyle, type OwnColours } from "../buddy/types";
import { wallpaperShown } from "../buddy/wallpaper";
import { ColorWheel } from "../components/ColorWheel";

const SIX: OwnColours = ["#ff8a3d", "#2a4bd8", "#40c080", "#40a0ff", "#c050ff", "#ffd040"];
const ACCENT: RGB = [0.38, 0.65, 0.98];
const bare = styleFor("ray");
const long = styleFor("iris");
/** 0…1 over and over, the same each time. */
const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const near = (a: RGB, b: RGB, by = 0.012) => a.every((v, i) => Math.abs(v - b[i]) <= by);

describe("six colours of its own", () => {
  test("six hex colours are read, and anything else is not six colours", () => {
    expect(readOwn(SIX.map((c) => c.toUpperCase()))).toEqual(SIX);
    for (const junk of [null, undefined, "", "#112233", [], SIX.slice(1), [...SIX, "#000000"], [...SIX.slice(1), "red"], [...SIX.slice(1), "#12345"], [...SIX.slice(1), 7], [...SIX.slice(1), "url(x)"]]) {
      expect(readOwn(junk)).toBeNull();
    }
  });

  test("a style keeps them while another set is on, and never wears colours it does not have", () => {
    expect(readStyle({ palette: "own", own: SIX })).toMatchObject({ palette: "own", own: SIX });
    expect(readStyle({ palette: "tide", own: SIX })).toMatchObject({ palette: "tide", own: SIX });
    expect(readStyle({ palette: "own" })).toMatchObject({ palette: "lens", own: null });
    expect(readStyle({ palette: "own", own: ["#112233"] })).toMatchObject({ palette: "lens", own: null });
  });

  test("starting from a set changes nothing: its six colours, worn as its own, are painted the same", () => {
    for (const palette of BUDDY_PALETTES) {
      const own = sixOf(palette, ACCENT);
      expect(readOwn(own)).toEqual(own);
      const was = paletteStops(palette, ACCENT), is = paletteStops("own", ACCENT, own);
      if (palette !== "accent") for (let i = 0; i < 4; i++) expect(near(was[i], is[i])).toBe(true);
      // The first is the one a solid body wears.
      expect(near(rgbOf(own[0]), was[1])).toBe(true);
    }
    expect(sixOf("own", ACCENT, SIX)).toBe(SIX);
    // Asked for before there are any: the Lens cloud, never nothing.
    expect(sixOf("own", ACCENT, null)).toEqual(sixOf("lens", ACCENT));
  });

  test("a solid body wears the first, with the second on its crown and in its hair; glass shows all six", () => {
    const matte = paintFor({ material: "matte", palette: "own", own: ["#ff0000", "#0000ff", ...SIX.slice(2)] }, false);
    expect(matte.tint[1][0]).toBeGreaterThan(0.5);
    expect(matte.tint[1][2]).toBeLessThan(0.1);
    expect(matte.tint[0][2]).toBeGreaterThan(matte.tint[0][0]);
    expect(matte.hair[2]).toBeGreaterThan(0.4);
    const glass = paintFor({ material: "glass", palette: "own", own: SIX }, true);
    expect(glass.hues.map(([h]) => Math.round(h)).sort()).toEqual(SIX.map((c) => Math.round(toHsl(rgbOf(c))[0])).sort());
    for (const m of BUDDY_MATERIALS) expect(ownParts(m).length).toBe(m === "glass" || m === "hologram" ? OWN_COUNT : drawnByHand(m) ? 3 : 2);
  });

  test("the eyes on frosted glass turn to ink when the colours over the face are pale", () => {
    const eye = (own: string, light: boolean) => brightness(paintFor({ material: "glass", palette: "own", own: Array<string>(6).fill(own) }, light).eye);
    expect(eye("#ffd6e8", true)).toBeLessThan(0.2);
    expect(eye("#d02060", true)).toBe(1);
    expect(eye("#ffffff", false)).toBeLessThan(0.2);
    expect(eye("#d02060", false)).toBe(1);
  });

  test("a colour has a name a screen reader can say", () => {
    for (const [hex, words] of [
      ["#000000", "black"], ["#ffffff", "white"], ["#808080", "grey"], ["#2b2b2b", "dark grey"], ["#d8d8d8", "pale grey"], ["#ff0000", "red"], ["#ff8a2a", "orange"], ["#5c3620", "brown"], ["#ffe000", "yellow"],
      ["#00c040", "green"], ["#0a3d1a", "dark green"], ["#1fb5a8", "teal"], ["#3b74ff", "blue"], ["#c5d8ff", "pale blue"], ["#8a5bff", "violet"], ["#ff3dd0", "magenta"], ["#ff74a8", "pink"], ["#ffd6d6", "pale pink"],
    ]) expect({ hex, words: colourWords(rgbOf(hex)) }).toEqual({ hex, words });
    expect(hexOf([1, 0.5, 0])).toBe("#ff8000");
  });

  test("six mixed by chance are always six real colours that can be seen, and differ from each other", () => {
    const rand = seeded(20261224);
    for (let i = 0; i < 300; i++) {
      const six = mixSix(rand);
      expect(readOwn(six)).toEqual(six);
      expect(new Set(six).size).toBe(OWN_COUNT);
      for (const c of six) {
        expect(colourfulness(rgbOf(c))).toBeGreaterThan(0.25);
        expect(brightness(rgbOf(c))).toBeGreaterThan(0.03);
      }
    }
  });

  test("Surprise me tries colours of its own and hair colours too, and what it makes can be read back", () => {
    const rand = seeded(7);
    const rolled = Array.from({ length: 200 }, () => rollStyle(rand));
    for (const s of rolled) expect(readStyle(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(rolled.some((s) => s.palette === "own")).toBe(true);
    expect(rolled.some((s) => s.hairColour !== "look")).toBe(true);
  });
});

describe("six colours from a picture", () => {
  /** A picture of bands: [share, red, green, blue]. */
  const bands = (...list: readonly (readonly [number, number, number, number])[]): number[] => list.flatMap(([n, r, g, b]) => Array.from({ length: n }, () => [r, g, b, 255]).flat());
  const hues = (six: OwnColours) => six.map((c) => toHsl(rgbOf(c))[0]);

  test("what there is most of comes first, and all the strong colours are found", () => {
    const six = sixFrom(bands([600, 40, 90, 220], [200, 230, 60, 60], [200, 240, 190, 40], [100, 30, 160, 90]))!;
    expect(readOwn(six)).toEqual(six);
    const [first, ...rest] = hues(six);
    expect(Math.abs(first - 223)).toBeLessThan(6);
    for (const want of [0, 45, 148]) expect(rest.some((h) => Math.min(Math.abs(h - want), 360 - Math.abs(h - want)) < 12)).toBe(true);
  });

  test("a sky that fades counts as much as a wall of one colour", () => {
    const sky: number[] = [];
    // Three quarters of it runs from violet to orange, a quarter is one flat green.
    for (let i = 0; i < 750; i++) sky.push(90 + Math.round((i / 750) * 165), 50 + Math.round((i / 750) * 80), 170 - Math.round((i / 750) * 120), 255);
    const [first] = hues(sixFrom([...sky, ...bands([250, 40, 130, 80])])!);
    expect(first < 60 || first > 250).toBe(true);
  });

  test("a grey picture gives greys, one colour gives steps of it, and nothing to read gives nothing", () => {
    for (const c of sixFrom(bands([300, 40, 40, 42], [300, 150, 150, 150], [200, 230, 230, 230]))!) expect(colourfulness(rgbOf(c))).toBeLessThan(0.02);
    const blue = sixFrom(bands([500, 30, 60, 200]))!;
    expect(new Set(blue).size).toBe(OWN_COUNT);
    for (const h of hues(blue)) expect(Math.abs(h - 229)).toBeLessThan(8);
    expect(sixFrom([])).toBeNull();
    expect(sixFrom([10, 20, 30, 0, 200, 100, 50, 0])).toBeNull();
  });

  test("the desktop's picture is the one that is showing: Lens's own when it draws one, else Windows'", () => {
    const now = (enabled: boolean, scene: string, path: string | null, kind: string | null) => wallpaperShown({ settings: { enabled, scene }, path, kind });
    expect(now(true, "", "C:\\w\\beach.jpg", "image")).toBe("picture");
    expect(now(true, "", "C:\\w\\sea.mp4", "video")).toBe("moving");
    expect(now(true, "aurora", "C:\\w\\beach.jpg", "image")).toBe("moving");
    expect(now(true, "", null, null)).toBe("windows");
    expect(now(false, "aurora", "C:\\w\\beach.jpg", "image")).toBe("windows");
    expect(wallpaperShown(null)).toBe("windows");
  });

  test("a mostly black picture still gives its one bright colour first", () => {
    const [first] = sixFrom(bands([900, 6, 6, 8], [100, 240, 60, 160]))!;
    expect(Math.abs(toHsl(rgbOf(first))[0] - 327)).toBeLessThan(8);
  });
});

describe("hair in a colour of its own", () => {
  test("eleven colours, each named as hair is, that the look has no say in", () => {
    expect(new Set(WEAR_COLOURS.map((c) => HAIR_COLOUR_COPY[c])).size).toBe(WEAR_COLOURS.length);
    expect(HAIR_COLOUR_COPY.gold).toBe("Blonde");
    for (const colour of WEAR_COLOURS) {
      if (colour === "look") continue;
      for (const material of BUDDY_MATERIALS) {
        const paints = [false, true].map((light) => paintFor({ material, palette: "tide", hairColour: colour }, light));
        for (const p of paints) {
          expect(p.hair).toEqual(HAIR_COLOUR[colour]);
          expect(p.hairCover).toBe(drawnByHand(material) ? 1 : 0.9);
        }
      }
    }
    // Left to the look, it is as it was before hair had a colour.
    expect(paintFor({ material: "glass", palette: "tide", hairColour: "look" }, false)).toEqual(paintFor({ material: "glass", palette: "tide" }, false));
  });
});

describe("the Look and Face panels", () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, "document");
  beforeAll(() => void Object.defineProperty(globalThis, "document", { configurable: true, value: { documentElement: { dataset: { scheme: "dark" } } } }));
  afterAll(() => {
    if (had) Object.defineProperty(globalThis, "document", had);
    else Reflect.deleteProperty(globalThis, "document");
  });
  const look = (style: BuddyStyle, wallpaper?: TalkPorts["wallpaper"]) => renderToStaticMarkup(<ColourTab style={style} onStyle={() => undefined} wallpaper={wallpaper} />);
  const face = (style: BuddyStyle) => renderToStaticMarkup(<FaceTab style={style} onStyle={() => undefined} />);
  const count = (page: string, what: string) => page.split(what).length - 1;

  test("glass has six dots to change and a solid body two, each with its colour in words", () => {
    const glass = look(bare);
    expect(count(glass, 'aria-label="First colour: ')).toBe(1);
    expect(count(glass, " colour: ")).toBe(6);
    const matte = look({ ...bare, material: "matte", palette: "own", own: SIX });
    expect(matte).toContain('aria-label="Body: orange"');
    expect(matte).toContain('aria-label="Crown and hair: blue"');
    expect(count(matte, " colour: ")).toBe(0);
    // The wheel waits for a dot to be pressed.
    expect(glass).not.toContain('role="slider"');
  });

  test("its own set is there once it has been made, and each place colours come from has one key", () => {
    expect(look(bare)).not.toContain('data-choice="own"');
    expect(look({ ...bare, own: SIX })).toContain('data-choice="own"');
    const page = look({ ...bare, palette: "accent" }, () => Promise.resolve(SIX));
    expect(page).toMatch(/<button[^>]*data-choice="from-accent"[^>]*aria-pressed="true"/);
    // The accent is one key, not a swatch as well. (The one with that name is a ready-made look.)
    expect(count(page, 'data-choice="accent"')).toBe(1);
    expect(count(page, 'data-choice="from-')).toBe(4);
    // Where there is no desktop there is no key for its wallpaper.
    expect(look(bare)).not.toContain('data-choice="from-wallpaper"');
    expect(OWN_COPY.picture.name).toContain("stays on this PC");
  });

  test("every hairstyle has its own picture tile, and there are colours only when there is hair", () => {
    const page = face(long);
    for (const h of ["none", "crop", "bob", "waves", "pony", "bun", "long"]) expect(page).toContain(`data-choice="${h}"`);
    expect(page).toContain('aria-label="Hair colour"');
    expect(page).toContain('aria-label="Ginger"');
    expect(face(bare)).not.toContain('aria-label="Hair colour"');
  });

  test("a look of its own colours has a name and a line", () => {
    expect(lookName({ material: "clay", palette: "own" })).toBe("Clay, Your own");
    expect(lookLine({ material: "clay", palette: "own" })).toBe("Your own colours, in clay.");
  });

  test("the Color Wheel can be turned with the keyboard, says what it colours, and offers Windows' accent only where that is a choice", () => {
    const page = renderToStaticMarkup(<ColorWheel value="#2a4bd8" label="Crown and hair" onSelectColor={() => undefined} />);
    expect(count(page, 'role="slider"')).toBe(2);
    expect(count(page, 'tabindex="0"')).toBe(2);
    expect(page).toContain('aria-label="Crown and hair: hue"');
    expect(page).toContain('aria-label="Crown and hair: Silver"');
    expect(page).not.toContain("Windows");
    const accent = renderToStaticMarkup(<ColorWheel value="#FAFAFA" windowsAccentHex="#0078D4" accentMode="custom" onSelectColor={() => undefined} onSelectWindowsLive={() => undefined} />);
    expect(accent).toContain("sync Windows accent (#0078D4)");
    expect(accent).toMatch(/aria-label="Accent: Pure White" aria-pressed="true"/);
  });
});

describe("asking for it in words", () => {
  const after = (say: string, now: BuddyStyle = long) => {
    const got = dressAsked(say, now);
    return got?.to.style ? { ...got.to.style } : got ? "only words" : null;
  };

  test("colours: one, two or three, light or dark, a set by its name, or new ones", () => {
    const main = (say: string) => {
      const s = after(say) as BuddyStyle;
      return s.palette === "own" ? colourWords(rgbOf(s.own![0])) : s.palette;
    };
    expect(["be blue", "Turn blue and pink.", "go red, white and blue", "paint yourself light green", "change your colour to dark blue", "make your skin purple", "be a rainbow", "make yourself gold", "wear the tide colours", "match my accent"].map(main)).toEqual([
      "blue", "blue", "red", "pale green", "dark blue", "violet", "lens", "gold", "tide", "accent",
    ]);
    const two = after("turn blue and pink") as BuddyStyle;
    expect(two.own!.map((c) => colourWords(rgbOf(c)))).toContain("pink");
    expect((after("change your colours") as BuddyStyle).palette).toBe("own");
    for (const c of [["#ff0000"], ["#ff0000", "#00ff00"], ["#101014", "#f7f7fb", "#ff0000"]]) expect(readOwn(sixAround(c.map(rgbOf)))).not.toBeNull();
  });

  test("hair: its colour, its style, both at once, and none", () => {
    const hair = (say: string, now?: BuddyStyle) => {
      const s = after(say, now) as BuddyStyle;
      return `${s.hair} ${s.hairColour}`;
    };
    expect(["dye your hair red", "have blonde hair", "be a redhead", "go ginger", "give yourself a ponytail", "tie your hair up", "put your hair back", "cut your hair", "grow your hair", "wear your hair in a bun", "have long blue hair"].map((s) => hair(s))).toEqual([
      "waves red", "waves gold", "waves red", "waves orange", "pony look", "bun look", "pony look", "bob look", "long look", "bun look", "long blue",
    ]);
    expect(hair("shave your head")).toBe("none look");
    // With no hair to dye, some grows first.
    expect(hair("have pink hair", bare)).toBe("crop pink");
    expect(hair("make your hair natural", { ...long, hairColour: "green" })).toBe("waves look");
    expect(dressAsked("shave your head", bare)).toEqual({ to: {}, line: "There's no hair to lose." });
  });

  test("face, material and build", () => {
    expect(after("have round eyes")).toMatchObject({ eyes: "round" });
    expect(after("lose the lashes")).toMatchObject({ lashes: false });
    expect(after("hide your mouth")).toMatchObject({ mouth: false });
    expect(after("be made of clay")).toMatchObject({ material: "clay", palette: "lens" });
    expect(after("be tall")).toMatchObject({ shape: { legs: 1 } });
    expect(after("make your head bigger")).toMatchObject({ shape: { ...noShape(), head: 0.4 } });
    expect(after("have shorter legs", { ...long, shape: { ...noShape(), legs: -0.8 } })).toMatchObject({ shape: { legs: -1 } });
    expect(after("have shorter legs", { ...long, shape: { ...noShape(), legs: -1 } })).toBe("only words");
    expect(after("be broad")).toMatchObject({ who: "ray" });
  });

  test("a hat keeps its own colour words, and what is about Lens or about talking is left alone", () => {
    expect(after("make your hat red", { ...long, wear: { ...long.wear, head: "cap" } })).toMatchObject({ wearColour: { head: "red" }, palette: "lens" });
    for (const say of ["make it blue", "go dark", "turn off the lights", "change the colour to blue", "change to blue", "make the text bigger", "be short", "be quiet", "have a good day", "get some rest", "go back", "turn left", "be happy", "match my theme", "use a light theme", "why is the sky blue"]) {
      expect({ say, does: dressAsked(say, long) }).toEqual({ say, does: null });
    }
  });

  test("every line it answers with is short, plain and has no exclamation mark", () => {
    for (const say of ["be blue", "dye your hair red", "shave your head", "grow your hair", "have round eyes", "wear lashes", "show your mouth", "be glass", "be tiny", "have bigger hands", "match my accent", "new colours", "tie your hair up"]) {
      const { line } = dressAsked(say, long)!;
      expect(line).toMatch(/^[A-Z][^!—]{2,70}[.?]$/);
    }
  });

  test("matching the wallpaper reads it here, wears its six colours, and can be undone", async () => {
    for (const say of ["match my wallpaper", "Take your colours from my wallpaper.", "blend in with the desktop", "please go with my background"]) expect({ say, is: wallpaperAsked(say) }).toEqual({ say, is: true });
    for (const say of ["change my wallpaper", "what is my wallpaper", "match my accent", "use my wallpaper as the lock screen"]) expect({ say, is: wallpaperAsked(say) }).toEqual({ say, is: false });
    let style: BuddyStyle = long;
    let six: OwnColours | null = SIX;
    const ports: TalkPorts = { brains: ["lens"], ask: () => Promise.reject(new Error("Nothing should be asked.")), speak: null, voices: [], listen: null, wallpaper: () => Promise.resolve(six) };
    const options = () => ({ name: "Pip", brain: "lens" as const, speak: false, voice: "", dress: { now: style, change: (to: { style?: BuddyStyle }) => { style = to.style ?? style; runner.options = options(); } } });
    const runner: TalkRunner = new TalkRunner({ setTalk: () => undefined, word: () => undefined }, ports, options());
    const say = async (text: string) => {
      runner.send(text);
      for (let i = 0; i < 20; i++) await Promise.resolve();
      await new Promise((r) => setTimeout(r, 5));
      return runner.state.reply;
    };
    expect(await say("match my wallpaper")).toBe("Now we match.");
    expect(style).toMatchObject({ palette: "own", own: SIX });
    expect(await say("undo")).toBe("Back to how I was.");
    expect(style).toEqual(long);
    six = null;
    expect(await say("match my wallpaper")).toBe("I couldn't read your wallpaper.");
    expect(style).toEqual(long);
  });
});
