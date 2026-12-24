// Lens Buddy: its colours, hair, face and build, by saying so. "Turn blue and pink", "dye your hair
// red", "tie your hair up", "have round eyes", "be made of clay", "make your head bigger". Read here,
// with no AI. Only a whole sentence about the Buddy counts: "make it blue" and "go dark" are about
// Lens, so they are left to Lens (dress.ts reads what it wears and which look it has on).
import { MATERIAL_COPY } from "../looks";
import { hexOf, mixSix, rgbOf, sixAround } from "../own";
import { SHAPE_COPY, SHAPE_PRESETS } from "../render/shape";
import { BUDDY_PALETTES, type BuddyEyes, type BuddyHair, type BuddyMaterial, type BuddyPalette, type BuddyShape, type BuddyStyle, type WearColour } from "../types";

export interface Restyled {
  style: BuddyStyle;
  line: string;
}

// ── Colours ────────────────────────────────────────────────────────────────────────────────────

/** Colours people name. */
const COLOURS: Record<string, string> = {
  red: "#ef4238", crimson: "#c8203f", scarlet: "#f5392b", orange: "#ff8a2a", amber: "#ffb020", yellow: "#ffd83a", gold: "#f2b632", golden: "#f2b632", lime: "#a4e034",
  green: "#36c468", mint: "#7ff0c0", emerald: "#1fb875", olive: "#8a9a3a", teal: "#1fb5a8", turquoise: "#2fd6cf", cyan: "#26d0f0", "sky blue": "#5cc0ff", blue: "#3b74ff", navy: "#1f3180",
  "navy blue": "#1f3180", indigo: "#5548e8", violet: "#8a5bff", purple: "#9a4dff", lavender: "#c3b1ff", lilac: "#cdb0ff", magenta: "#ff3dd0", pink: "#ff74b8", "hot pink": "#ff2f92", rose: "#ff7a90",
  peach: "#ffb08a", coral: "#ff7a5c", brown: "#8a5632", chocolate: "#5c3620", beige: "#e2cba4", cream: "#fff0d0", black: "#101014", white: "#f7f7fb", grey: "#8f929c", gray: "#8f929c", silver: "#c4c8d2",
};
/** One colour that already is a set. */
const SET_OF: Record<string, BuddyPalette> = { gold: "gold", golden: "gold", rose: "rose" };

/** One colour as it was said, "light blue" and "dark green" too, or null when it is no colour. */
function colourSaid(words: string): string | null {
  if (Object.hasOwn(COLOURS, words)) return COLOURS[words];
  const said = /^(light|pale|pastel|soft|baby|dark|deep|bright|neon) (.+)$/.exec(words);
  if (!said || !Object.hasOwn(COLOURS, said[2])) return null;
  const c = rgbOf(COLOURS[said[2]]);
  const [to, by] = /^(?:dark|deep)$/.test(said[1]) ? [0, 0.42] : /^(?:bright|neon)$/.test(said[1]) ? [1, 0.06] : [1, 0.48];
  return hexOf([c[0] + (to - c[0]) * by, c[1] + (to - c[1]) * by, c[2] + (to - c[2]) * by]);
}

/** Up to three colours out of "blue", "blue and pink" or "red, white and blue". Null when any of it is something else. */
function coloursSaid(words: string): { names: string[]; six: readonly string[] } | null {
  const names = words.split(/\s*(?:,| and | with | & )\s*(?:and )?/).map((w) => w.trim()).filter(Boolean);
  if (!names.length || names.length > 3) return null;
  const hexes = names.map(colourSaid);
  return hexes.every((h): h is string => h !== null) ? { names, six: sixAround(hexes.map(rgbOf)) } : null;
}

const listed = (names: readonly string[]): string => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0]);
const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

const TURN = /^(?:be|go|turn|become|(?:turn|make|paint|colou?r|dye) yourself) (?:all )?(.+)$/;
const YOUR_COLOUR = /^(?:change|make|turn|set|paint) your (?:whole )?(?:body|skin|colou?rs?|body colou?r|skin colou?r)(?: to| into)? (.+)$/;
const RAINBOW = /^(?:(?:every|all the) colou?rs?(?: at once)?|(?:the )?rainbow|a rainbow|rainbow colou?rs?|colou?rful)$/;

function coloursAsked(s: string, now: BuddyStyle): Restyled | null {
  if (/^(?:(?:match|take|use|wear) (?:my|the) (?:lens |own )?accent(?: colou?rs?)?|match my (?:lens )?colou?rs|(?:match|go with) lens)$/.test(s)) {
    return { style: { ...now, palette: "accent" }, line: "Your accent it is. I change when it does." };
  }
  if (/^(?:(?:mix|pick|try|give yourself|get|take) (?:some |a few )?(?:new|other|different) colou?rs|(?:change|mix|shuffle|swap) your colou?rs|new colou?rs)$/.test(s)) {
    return { style: { ...now, palette: "own", own: mixSix() }, line: 'New ones. Say "change your colours" for others, or "undo".' };
  }
  const set = /^(?:wear|use|put on|take|try|change to|switch to) (?:the |your )?(.+?) colou?rs$/.exec(s);
  const ready = set && BUDDY_PALETTES.find((p) => p === set[1] && p !== "accent");
  if (ready) return { style: { ...now, palette: ready }, line: `${capital(ready)} it is.` };
  const said = YOUR_COLOUR.exec(s)?.[1] ?? TURN.exec(s)?.[1] ?? (set ? set[1] : null);
  if (!said) return null;
  if (RAINBOW.test(said)) return { style: { ...now, palette: "lens" }, line: "Every colour at once, like Lens itself." };
  const got = coloursSaid(said);
  if (!got) return null;
  const line = `${capital(listed(got.names))} it is.`;
  if (got.names.length === 1 && Object.hasOwn(SET_OF, got.names[0])) return { style: { ...now, palette: SET_OF[got.names[0]] }, line };
  return { style: { ...now, palette: "own", own: got.six }, line };
}

/** Asked to take its colours from the picture on the desktop. That needs the picture, so the talk does it (runner.ts). */
export const wallpaperAsked = (say: string): boolean =>
  /^(?:(?:please|can you|could you) )?(?:match|go with|wear|take (?:your )?colou?rs from|use (?:the )?colou?rs (?:from|of)|look like|blend in with) (?:my|the) (?:wallpaper|desktop(?: picture| background)?|background)(?:'s colou?rs)?(?: please)?[.!?]*$/i.test(say.trim());

// ── Hair ───────────────────────────────────────────────────────────────────────────────────────

const HAIR_COLOURS: Record<string, WearColour> = {
  black: "ink", dark: "ink", grey: "silver", gray: "silver", silver: "silver", white: "snow", brown: "brown", brunette: "brown", red: "red", ginger: "orange", orange: "orange", auburn: "orange", copper: "orange",
  blonde: "gold", blond: "gold", golden: "gold", gold: "gold", yellow: "gold", fair: "gold", green: "green", blue: "blue", violet: "violet", purple: "violet", pink: "pink",
};
const HAIR_STYLES: Record<string, BuddyHair> = {
  crop: "crop", short: "crop", "buzz cut": "crop", cropped: "crop", bob: "bob", waves: "waves", wavy: "waves", curly: "waves", curls: "waves", loose: "waves", ponytail: "pony", "pony tail": "pony", pony: "pony",
  bun: "bun", "top knot": "bun", topknot: "bun", long: "long", straight: "long", "long straight": "long", "long wavy": "waves", "long curly": "waves",
};
const HAIR_LINE: Record<BuddyHair, string> = {
  none: "Off it comes.", crop: "Short all over. It's light.", bob: "A bob. It swings a little.", waves: "Waves, down to my shoulders.", pony: "Tied back in a ponytail.", bun: "Up in a bun.", long: "Long, down my back.",
};
/** What grows when it is asked for hair in a colour and has none. */
const grown = (now: BuddyStyle): BuddyHair => (now.hair !== "none" ? now.hair : now.who === "iris" ? "waves" : "crop");

function hairAsked(s: string, now: BuddyStyle): Restyled | null {
  const style = (hair: BuddyHair): Restyled => ({ style: { ...now, hair }, line: HAIR_LINE[hair] });
  const dyed = (word: string, hair = grown(now)): Restyled => ({ style: { ...now, hair, hairColour: HAIR_COLOURS[word] }, line: `${capital(word)} hair it is.` });

  if (/^(?:shave (?:your head|your hair|it off|your hair off)|take your hair off|lose the hair|(?:be|go) bald|have no hair|no hair)$/.test(s)) return now.hair === "none" ? { style: now, line: "There's no hair to lose." } : style("none");
  if (/^(?:cut|trim) your hair(?: short| off)?$|^(?:get|have) a haircut$/.test(s)) return style(now.hair === "none" || now.hair === "crop" ? "none" : now.hair === "bob" || now.hair === "bun" || now.hair === "pony" ? "crop" : "bob");
  if (/^grow (?:your hair|some hair|your hair out|hair)(?: long| longer)?$/.test(s)) return style(now.hair === "none" ? "crop" : now.hair === "crop" ? "bob" : "long");
  if (/^(?:tie|put|wear|pin) your hair up$/.test(s)) return style("bun");
  if (/^(?:tie|put|wear|pull) your hair back$/.test(s)) return style("pony");
  if (/^(?:let|wear|put|take) your hair down$/.test(s)) return style("waves");
  const tied = /^(?:tie|put|wear|do|style|have) your hair (?:up |back )?(?:in|into|as|like) (?:a |an )?(.+)$/.exec(s);
  if (tied && Object.hasOwn(HAIR_STYLES, tied[1])) return style(HAIR_STYLES[tied[1]]);

  const dye = /^(?:dye|colou?r|paint|make|turn|change) (?:your hair )(?:to )?(.+)$/.exec(s);
  if (dye && Object.hasOwn(HAIR_COLOURS, dye[1])) return dyed(dye[1]);
  if (dye && Object.hasOwn(HAIR_STYLES, dye[1])) return style(HAIR_STYLES[dye[1]]);
  if (dye && /^(?:its (?:own|natural|normal) colou?r|(?:your|the) (?:look's|own|natural|normal) colou?r|natural|normal|match(?: your look)?)$/.test(dye[1])) return { style: { ...now, hairColour: "look" }, line: "It matches the rest of me again." };
  const only = /^(?:be|go|become|turn) (?:a )?(blonde|blond|ginger|brunette|redhead)$/.exec(s);
  if (only) return dyed(only[1] === "redhead" ? "red" : only[1]);

  // "Have long blue hair", "give yourself a ponytail", "try red hair", "have a bun".
  const have = /^(?:have|get|give yourself|grow|wear|put on|try|try on|go for|do) (?:a |an |some )?(.+?)(?: hair| haircut| hairstyle| hairdo)?$/.exec(s);
  if (!have) return null;
  const named = / (?:hair|haircut|hairstyle|hairdo)$/.test(s);
  const words = have[1];
  // Without the word "hair" only what is nothing else counts: a bun, a bob, a ponytail.
  if (Object.hasOwn(HAIR_STYLES, words) && (named || /^(?:bob|waves|curls|ponytail|pony tail|bun|top knot|topknot|buzz cut|crop)$/.test(words))) return style(HAIR_STYLES[words]);
  if (!named) return null;
  if (Object.hasOwn(HAIR_COLOURS, words)) return dyed(words);
  const both = /^(.+?),? ([a-z]+)$/.exec(words);
  if (both && Object.hasOwn(HAIR_STYLES, both[1]) && Object.hasOwn(HAIR_COLOURS, both[2])) return { ...dyed(both[2], HAIR_STYLES[both[1]]), line: `${capital(both[1])} ${both[2]} hair it is.` };
  return null;
}

// ── Eyes, lashes and mouth ─────────────────────────────────────────────────────────────────────

const EYES: Record<string, BuddyEyes> = { round: "round", wide: "wide", big: "wide", pill: "pill", tall: "pill", oval: "pill", normal: "pill", dot: "dot", small: "dot", tiny: "dot", little: "dot" };

function faceAsked(s: string, now: BuddyStyle): Restyled | null {
  const eyes = /^(?:have|get|give yourself|try|wear) (?:some )?(.+) eyes$/.exec(s) ?? /^make your eyes (.+)$/.exec(s);
  if (eyes && Object.hasOwn(EYES, eyes[1])) return { style: { ...now, eyes: EYES[eyes[1]] }, line: "I can see you better now." };
  const lashes = /^(?:(have|wear|put on|get|give yourself|grow)|(lose|take off|remove|no)) (?:some |your |the |long )?(?:eye)?lashes$/.exec(s);
  if (lashes) return { style: { ...now, lashes: !!lashes[1] }, line: lashes[1] ? "Three on each side." : "Gone." };
  const mouth = /^(?:(have|show|get|give yourself)|(hide|lose|take off|remove|no)) (?:a |your |the )?mouth$/.exec(s);
  if (mouth) return { style: { ...now, mouth: !!mouth[1] }, line: mouth[1] ? "There. Now I can smile." : "I smile with my eyes now." };
  return null;
}

// ── What it is made of, and how it is built ────────────────────────────────────────────────────

const MATERIALS: Record<string, BuddyMaterial> = {
  glass: "glass", matte: "matte", matt: "matte", clay: "clay", plasticine: "clay", chrome: "chrome", metal: "chrome", mirror: "chrome", hologram: "hologram", light: "hologram", line: "line", lines: "line", "one line": "line",
};
/** What it can be drawn as, in the words people use for each. */
const DRAWN: Record<string, BuddyMaterial> = {
  cartoon: "cartoon", cartoonish: "cartoon", toon: "cartoon", comic: "cartoon", "comic book": "cartoon", "cartoon character": "cartoon", ink: "cartoon",
  pencil: "pencil", pencils: "pencil", "pencil drawing": "pencil", "pencil sketch": "pencil", sketch: "pencil", sketched: "pencil", drawing: "pencil", crayon: "pencil", crayons: "pencil", chalk: "pencil", "coloured pencil": "pencil", "colored pencil": "pencil", "coloured pencils": "pencil", "colored pencils": "pencil",
  pixel: "pixel", pixels: "pixel", "pixel art": "pixel", pixelated: "pixel", "8 bit": "pixel", "8-bit": "pixel", "16 bit": "pixel", "16-bit": "pixel", "old game": "pixel", "old video game": "pixel", "game character": "pixel", "video game character": "pixel",
};
/** "Be short" is left out: it is how people ask for a shorter answer. */
const BUILDS: Record<string, string> = {
  small: "small", little: "small", tiny: "small", tall: "tall", taller: "tall", sturdy: "sturdy", strong: "sturdy", muscular: "sturdy", buff: "sturdy", slim: "slim", thin: "slim", skinny: "slim", round: "round", chubby: "round", cuddly: "round",
};
const PARTS: Record<string, keyof BuddyShape> = {
  head: "head", shoulders: "shoulders", waist: "waist", middle: "waist", belly: "waist", hips: "hips", torso: "torso", body: "torso", arms: "arms", legs: "legs", limbs: "limbs", muscles: "limbs", hands: "hands", feet: "hands", "hands and feet": "hands",
};
const MORE = "bigger|larger|longer|wider|broader|thicker|stronger";
const LESS = "smaller|shorter|narrower|thinner|slimmer|finer";
/** How far one ask moves a part, out of 1. */
const NUDGE = 0.4;

function buildAsked(s: string, now: BuddyStyle): Restyled | null {
  const made = /^(?:be|become|turn into|turn yourself into|change into|change to) (?:made (?:out )?of |out of )?(.+)$/.exec(s);
  if (made && / of /.test(s) && Object.hasOwn(MATERIALS, made[1])) return material(now, MATERIALS[made[1]]);
  if (made && /^(?:glass|matte|matt|clay|metal)$/.test(made[1])) return material(now, MATERIALS[made[1]]);

  const drawn = /^(?:(?:be )?drawn (?:as|in|like)|draw yourself (?:as|in|like)|(?:be |become )?made (?:out )?of|be|become|go|turn into|turn yourself into|change into|change to|look like|make yourself(?: into)?) (?:a |an |from an? |something from an? )?(.+)$/.exec(s);
  if (drawn && Object.hasOwn(DRAWN, drawn[1])) return material(now, DRAWN[drawn[1]]);

  if (/^(?:go back to|have|be back in) (?:your (?:own|normal|usual) (?:shape|body|build|size)|normal size)$|^(?:put|change) your (?:shape|body) back$/.test(s)) {
    return { style: { ...now, shape: { ...SHAPE_PRESETS[0].shape } }, line: "Back in my own shape." };
  }
  const build = /^(?:be|become|get|make yourself|turn yourself) (?:a bit |a little |more |really |very )?([a-z]+)$/.exec(s);
  const ready = build && Object.hasOwn(BUILDS, build[1]) ? SHAPE_PRESETS.find((p) => p.id === BUILDS[build[1]]) : null;
  if (ready) return { style: { ...now, shape: { ...ready.shape } }, line: ready.line };
  if (build && (build[1] === "slender" || build[1] === "broad")) return { style: { ...now, who: build[1] === "broad" ? "ray" : "iris" }, line: `${capital(build[1])} it is.` };

  const have = new RegExp(`^(?:have|get|give yourself|grow) (?:a |some )?(?:much |a bit |a little |even )?(${MORE}|${LESS}) (.+)$`).exec(s);
  const make = new RegExp(`^make your (.+?) (?:much |a bit |a little |even )?(${MORE}|${LESS})$`).exec(s);
  const [word, part] = have ? [have[1], have[2]] : make ? [make[2], make[1]] : [null, null];
  if (!word || !part || !Object.hasOwn(PARTS, part)) return null;
  const key = PARTS[part];
  const up = new RegExp(`^(?:${MORE})$`).test(word);
  const to = Math.min(1, Math.max(-1, Math.round((now.shape[key] + (up ? NUDGE : -NUDGE)) * 100) / 100));
  if (to === now.shape[key]) return { style: now, line: "That's as far as it goes." };
  return { style: { ...now, shape: { ...now.shape, [key]: to } }, line: `${up ? SHAPE_COPY[key].more : SHAPE_COPY[key].less}. How is that?` };
}

const material = (now: BuddyStyle, to: BuddyMaterial): Restyled => ({ style: { ...now, material: to }, line: `${MATERIAL_COPY[to].label}. ${MATERIAL_COPY[to].line}` });

/** What the person asked it to look like, besides what it wears and its ready looks, and what it says as it changes. */
export function restyleAsked(plain: string, now: BuddyStyle): Restyled | null {
  return hairAsked(plain, now) ?? faceAsked(plain, now) ?? buildAsked(plain, now) ?? coloursAsked(plain, now);
}
