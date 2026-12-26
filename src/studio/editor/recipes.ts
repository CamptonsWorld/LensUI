// Lens Magic in Studio with no AI at all (CAMPTON_PHILOSOPHY: works with no AI, better with one).
// Plain words map to change lists: "warmer", "cosy autumn desk", "bigger Dock", "Mac buttons",
// "more contrast", a colour name. Lens Magic with a model (magic.ts) climbs past these only when
// none of them fit. Every change still goes through the draft's checks (model.ts withChanges).
import { packById } from "../../themes/packs";
import { frameOf, packChanges, type Values } from "./model";

export interface Suggestion {
  /** What Lens Magic says about it, in a sentence. */
  say: string;
  changes: Record<string, unknown>;
  /** Which tier answered: "recipe" (no AI) or the AI's name. */
  tier: string;
}

const COLOURS: [RegExp, string][] = [
  [/\b(red|crimson)\b/, "#F87171"],
  [/\b(orange|tangerine)\b/, "#F97316"],
  [/\b(amber|gold|yellow)\b/, "#F59E0B"],
  [/\b(green|emerald|mint)\b/, "#34D399"],
  [/\b(teal|cyan|aqua)\b/, "#22D3EE"],
  [/\b(blue|azure|sky)\b/, "#60A5FA"],
  [/\b(purple|violet|lilac)\b/, "#A78BFA"],
  [/\b(pink|rose|magenta)\b/, "#F472B6"],
  [/\b(white|monochrome|mono)\b/, "#FAFAFA"],
];

const pack = (id: string, v: Values) => (packById(id) ? packChanges(id, v) : {});

interface Recipe {
  match: RegExp;
  say: string;
  changes: (v: Values) => Record<string, unknown>;
}

const RECIPES: Recipe[] = [
  {
    match: /\b(autumn|fall|cosy|cozy|warm(er)?|fireside)\b/,
    say: "A warm desk: Gruvbox colours, an amber accent and an oak Dock.",
    changes: (v) => ({ ...pack("gruvbox-warm", v), "theme.accentMode": "custom", "theme.customAccent": "#F59E0B", "dock.finish": "grove", "theme.borderRadius": 12, "chat.theme": "ember" }),
  },
  {
    match: /\b(cool(er)?|ocean|arctic|winter|icy|nord)\b/,
    say: "A cool desk: Nord Frost colours, a cyan accent and a frosted Dock.",
    changes: (v) => ({ ...pack("nord-frost", v), "theme.accentMode": "custom", "theme.customAccent": "#22D3EE", "dock.finish": "liquid", "chat.theme": "ocean" }),
  },
  {
    match: /\b(neon|cyber(punk)?|synth|arcade)\b/,
    say: "Neon: Hyprland Neon colours and a glowing Dock rim.",
    changes: (v) => ({ ...pack("hyprland-neon", v), "dock.finish": "neon", ...(frameOf(v) === "windows" ? {} : { "windowControls.frameStyle": "neon" }), "chat.theme": "midnight" }),
  },
  {
    match: /\b(calm|quiet|minimal|clean|focus(ed)?|zen)\b/,
    say: "Calm: Graphite colours, less animation and a still Dock.",
    changes: (v) => ({ ...pack("graphite", v), "theme.motion": "reduce", "dock.magnification": "off", "dock.launchAnimation": "none", "windowStyling.dimInactive": 15, "chat.theme": "graphite" }),
  },
  {
    match: /\b(light|bright|day(light)?|white desk)\b/,
    say: "A light desk: Alabaster Daylight.",
    changes: (v) => ({ ...pack("alabaster-daylight", v), "chat.theme": "alabaster" }),
  },
  {
    match: /\b(dark|night|black|oled)\b/,
    say: "A dark desk: Midnight, true black for night work.",
    changes: (v) => ({ ...pack("midnight", v), "chat.theme": "midnight" }),
  },
  {
    match: /\b(retro|95|98|classic windows|old windows)\b/,
    say: "Bevel 95: the classic grey look. It suggests a taskbar; say \"taskbar\" to use one.",
    changes: (v) => ({ ...pack("look-bevel-95", v), "chat.theme": "bevel" }),
  },
  {
    match: /\b(mac|macos|apple)\b/,
    say: "Mac feel: buttons on the left, a floating Dock that magnifies.",
    changes: () => ({ "windowControls.position": "top-left", "windowControls.order": "red-yellow-green", "dock.style": "floating", "dock.magnification": "classic", "topBar.enabled": true }),
  },
  {
    match: /\b(taskbar|windows layout|like windows)\b/,
    say: "A full-width taskbar at the bottom, like Windows.",
    changes: () => ({ "dock.style": "taskbar", "dock.position": "bottom", "dock.finish": "shelf" }),
  },
  {
    match: /\b(bigger|larger|large) (dock|icons)\b/,
    say: "A bigger Dock.",
    changes: (v) => ({ "dock.iconSize": Math.min(96, Number(v["dock.iconSize"] ?? 40) + 8) }),
  },
  {
    match: /\b(smaller|small|tiny) (dock|icons)\b/,
    say: "A smaller Dock.",
    changes: (v) => ({ "dock.iconSize": Math.max(24, Number(v["dock.iconSize"] ?? 40) - 8) }),
  },
  {
    match: /\b(more contrast|high contrast|easier to read|readable)\b/,
    say: "High contrast and solid surfaces, so text is easier to read.",
    changes: () => ({ "theme.contrast": "high", "theme.glassOpacity": 1 }),
  },
  {
    match: /\b(round(er)?|soft(er)?)\b/,
    say: "Rounder corners everywhere.",
    changes: (v) => ({ "theme.borderRadius": Math.min(20, Number(v["theme.borderRadius"] ?? 8) + 6) }),
  },
  {
    match: /\b(sharp(er)?|square)\b/,
    say: "Sharper corners.",
    changes: () => ({ "theme.borderRadius": 2 }),
  },
  {
    match: /\b(more glass|see.?through|transparent)\b/,
    say: "More see-through glass.",
    changes: () => ({ "theme.glassOpacity": 0.78, "theme.blurPx": 24 }),
  },
  {
    match: /\b(solid|opaque|less glass)\b/,
    say: "Solid surfaces, no see-through.",
    changes: () => ({ "theme.glassOpacity": 1 }),
  },
  {
    match: /\b(lively|playful|bouncy|fun)\b/,
    say: "A livelier feel: full animation, a magnifying Dock and a bounce when apps open.",
    changes: () => ({ "theme.motion": "full", "dock.magnification": "classic", "dock.launchAnimation": "bounce" }),
  },
];

/** The recipes that match the words, merged in order (later words win on the same setting). */
export function fromRecipes(words: string, values: Values): Suggestion | null {
  const w = words.toLowerCase();
  const said: string[] = [];
  let changes: Record<string, unknown> = {};
  for (const r of RECIPES) {
    if (!r.match.test(w)) continue;
    said.push(r.say);
    changes = { ...changes, ...r.changes(values) };
  }
  for (const [re, hex] of COLOURS) {
    if (!re.test(w)) continue;
    changes = { ...changes, "theme.accentMode": "custom", "theme.customAccent": hex };
    said.push(`Accent: ${hex}.`);
    break;
  }
  if (!said.length) return null;
  return { say: said.join(" "), changes, tier: "recipe" };
}

/** Short asks offered as chips under the Lens Magic box. */
export const QUICK_ASKS = ["Cosy autumn desk", "Calm and minimal", "Neon night", "Mac feel", "More contrast", "Bigger Dock"];
