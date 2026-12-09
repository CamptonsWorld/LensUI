// Lens Chat looks: the built-in themes, the theme maker's options, the tokens a conversation is
// painted with, and the `chat` part of a `.lenstheme` file (src/themes/lenstheme.ts), so a chat
// theme is saved, shared and edited in Lens Studio like every other look. Pure: no Tauri, no DOM.
// Reference: docs/CHAT_THEMES.md. Tested in src/__tests__/chatThemes.test.ts.
import { contrastRatio } from "../../themes/packs";

export type ChatFamily = "Lens" | "Light" | "Night" | "Colour" | "Material" | "True looks";

export interface ChatTheme {
  id: string;
  label: string;
  family: ChatFamily;
  /** One plain line for the card. */
  blurb: string;
  /** Behind the conversation. */
  bg: string;
  /** Their bubbles, the composer and the chat list's picked row. */
  surface: string;
  /** Your bubbles. */
  mine: string;
  /** Text on the background (names, day chips, the composer). */
  text: string;
  /** Options the theme starts from; the person can change every one. */
  start?: Partial<ChatOptions>;
}

const t = (id: string, label: string, family: ChatFamily, bg: string, surface: string, mine: string, text: string, blurb: string, start?: Partial<ChatOptions>): ChatTheme => ({ id, label, family, bg, surface, mine, text, blurb, start });

/** Every built-in chat theme. To add one, append a line; the tests check it reads well. */
export const CHAT_THEMES: readonly ChatTheme[] = [
  t("obsidian", "Obsidian", "Lens", "#09090b", "#17171b", "#fafafa", "#fafafa", "Lens's own: matte black, white bubbles."),
  t("graphite", "Graphite", "Lens", "#131316", "#22222a", "#d4d4d8", "#f4f4f5", "A step lighter, softer on the eyes."),
  t("alabaster", "Alabaster", "Light", "#f4f4f5", "#ffffff", "#18181b", "#18181b", "Lens in daylight."),
  t("paper", "Paper", "Light", "#f3ecdc", "#fffaf0", "#3b3225", "#2b2418", "Warm paper and ink."),
  t("linen", "Linen", "Light", "#eeeae4", "#faf8f5", "#5b6b5a", "#262622", "Quiet off-white with sage."),
  t("rose", "Rose", "Light", "#fbeff1", "#ffffff", "#b8405e", "#3a1620", "Soft pink, deep rose bubbles."),
  t("sky", "Sky", "Light", "#eaf3fb", "#ffffff", "#1f6fc2", "#11263a", "Clear blue on white."),
  t("mint", "Mint", "Light", "#e9f6ef", "#ffffff", "#1f7a55", "#10291e", "Fresh green on white."),
  t("midnight", "Midnight", "Night", "#0b1020", "#161d33", "#8fb4ff", "#eef2ff", "Deep navy, pale blue bubbles."),
  t("dusk", "Dusk", "Night", "#1a1224", "#291c38", "#d9a0f0", "#f6edfb", "Violet evening."),
  t("forest", "Forest", "Night", "#0d1712", "#17261d", "#7fd6a0", "#ecf7ef", "Dark green, leaf-light bubbles."),
  t("ocean", "Ocean", "Night", "#061a21", "#0e2a34", "#6fd3e8", "#e8f8fb", "Deep teal."),
  t("ember", "Ember", "Night", "#190d0b", "#2a1613", "#ff9b6a", "#fdeee8", "Coals and warm orange."),
  t("plum", "Plum", "Night", "#1c0f17", "#2d1926", "#f08fb5", "#fbeaf1", "Dark berry."),
  t("sunset", "Sunset", "Colour", "#2a1420", "#3d1d2c", "#ffb057", "#fff1e3", "Magenta dusk, amber bubbles."),
  t("citrus", "Citrus", "Colour", "#fdf7da", "#fffdf2", "#d9480f", "#33260a", "Lemon and blood orange."),
  t("lagoon", "Lagoon", "Colour", "#dff4f1", "#f6fffd", "#0b7285", "#0b2a2e", "Shallow water."),
  t("grape", "Grape", "Colour", "#efe6fb", "#fbf8ff", "#6741d9", "#22123f", "Bright violet."),
  t("saddle", "Saddle", "Material", "#2a1a10", "#3b2617", "#e8a25c", "#f7ead9", "Leather, to go with the Saddle finish."),
  t("slate", "Slate", "Material", "#1d2227", "#2a3138", "#9fb3c8", "#eef2f6", "Cool stone."),
  t("oak", "Oak", "Material", "#e6d3b3", "#f4e6cc", "#6b4423", "#2e1f10", "Pale wood, walnut bubbles."),
  t("bevel", "Bevel 95", "True looks", "#c0c0c0", "#ffffff", "#000080", "#000000", "Grey panels and navy, as it was.", { bubbles: "square", tails: false, font: "system", density: "compact", avatars: "square" }),
  t("terminal", "Terminal", "True looks", "#000000", "#0c0f0c", "#35e07a", "#c9f7d8", "Green on black, fixed width.", { bubbles: "plain", tails: false, font: "mono", density: "compact", avatars: "none" }),
  t("buddy", "Buddy list", "True looks", "#eef3fb", "#ffffff", "#2f6fd0", "#10233f", "A 2003 messenger window.", { bubbles: "plain", tails: false, font: "system", density: "compact", groupColors: true }),
  t("pager", "Pager", "True looks", "#b7c4a1", "#c9d5b5", "#263018", "#1c2412", "A pocket screen: dark ink on green glass.", { bubbles: "square", tails: false, font: "mono", avatars: "none" }),
];

export const DEFAULT_CHAT_THEME = "obsidian";
export const chatThemeById = (id: string | undefined | null): ChatTheme | undefined => CHAT_THEMES.find((x) => x.id === id);

// ---------------------------------------------------------------- the maker's options

export const BUBBLES = ["round", "soft", "square", "plain"] as const;
export const DENSITIES = ["cosy", "compact"] as const;
export const FONTS = ["lens", "system", "serif", "mono"] as const;
export const BACKDROPS = ["plain", "dots", "lines", "grid", "diagonal", "checks", "waves", "gradient", "wallpaper"] as const;
export const AVATARS = ["circle", "square", "none"] as const;
export const TIMES = ["bubble", "side", "hover"] as const;
export const SOUNDS = ["soft", "classic", "none"] as const;
export const TEXT_SIZE = { min: 12, max: 20, default: 14 } as const;
export const FILLS = ["solid", "gradient"] as const;
export const WIDTHS = ["narrow", "normal", "wide"] as const;
export const ALIGNS = ["sides", "left"] as const;
export const EMOJI_SIZES = ["normal", "large"] as const;
export const COMPOSERS = ["card", "pill", "line"] as const;
export const HEADERS = ["bar", "minimal"] as const;
export const RECEIPTS = ["ticks", "none"] as const;
export const DAYS = ["chip", "line", "none"] as const;
export const WEIGHTS = ["normal", "medium", "bold"] as const;
export const LEADINGS = ["tight", "normal", "loose"] as const;
export const SHADOWS = ["none", "soft", "lifted"] as const;
/** Corner size in px when the person sets their own; -1 means "the bubble shape's own". */
export const RADIUS = { min: -1, max: 24, default: -1 } as const;
export const OPACITY = { min: 60, max: 100, default: 100 } as const;
export const DEFAULT_QUICK = "\u{1F44D}";

export interface ChatOptions {
  /** `round` has a tail corner; `plain` drops the bubble and reads as lines of text. */
  bubbles: (typeof BUBBLES)[number];
  tails: boolean;
  density: (typeof DENSITIES)[number];
  /** Message text size in px. */
  textSize: number;
  font: (typeof FONTS)[number];
  backdrop: (typeof BACKDROPS)[number];
  /** How much the wallpaper is dimmed behind a chat, 40 to 95 %. Never blurred. */
  backdropDim: number;
  avatars: (typeof AVATARS)[number];
  /** Where a message's time shows: inside the bubble, in a column at the side, or on hover. */
  times: (typeof TIMES)[number];
  /** In groups, each person's name gets its own colour. */
  groupColors: boolean;
  sounds: (typeof SOUNDS)[number];
  /** Your bubbles as one colour, or fading into a second (`mine2`). */
  fill: (typeof FILLS)[number];
  /** The second colour of a gradient bubble, or null for one Lens picks from the first. */
  mine2: string | null;
  /** Their bubbles in a colour of your own, or null for the theme's. */
  theirs: string | null;
  /** Links in a colour of your own, or null for the theme's. */
  link: string | null;
  /** The second colour of a gradient backdrop, or null for one Lens picks. */
  bg2: string | null;
  /** Corner size in px, or -1 for the bubble shape's own. */
  radius: number;
  /** How solid bubbles are, 60 to 100 %. Text never fades with them. */
  opacity: number;
  /** How wide a bubble may grow. */
  width: (typeof WIDTHS)[number];
  /** Yours on the right and theirs on the left, or everything on the left like a transcript. */
  align: (typeof ALIGNS)[number];
  /** A message that is only emoji shows them large. */
  emoji: (typeof EMOJI_SIZES)[number];
  composer: (typeof COMPOSERS)[number];
  header: (typeof HEADERS)[number];
  receipts: (typeof RECEIPTS)[number];
  /** How a new day is marked in the conversation. */
  days: (typeof DAYS)[number];
  weight: (typeof WEIGHTS)[number];
  leading: (typeof LEADINGS)[number];
  shadow: (typeof SHADOWS)[number];
  /** New messages ease in. */
  motion: boolean;
  /** Names above messages in groups. */
  names: boolean;
  /** The one-press reaction for this look. */
  quick: string;
}

export const DEFAULT_OPTIONS: ChatOptions = { bubbles: "round", tails: true, density: "cosy", textSize: TEXT_SIZE.default, font: "lens", backdrop: "plain", backdropDim: 80, avatars: "circle", times: "bubble", groupColors: false, sounds: "soft", fill: "solid", mine2: null, theirs: null, link: null, bg2: null, radius: RADIUS.default, opacity: OPACITY.default, width: "normal", align: "sides", emoji: "large", composer: "card", header: "bar", receipts: "ticks", days: "chip", weight: "normal", leading: "normal", shadow: "none", motion: true, names: true, quick: DEFAULT_QUICK };

export interface ChatColors {
  bg: string;
  surface: string;
  mine: string;
  text: string;
}

/** One look: a theme (built in, or colours of your own), your bubble colour, and the options. */
export interface ChatLook extends ChatOptions {
  /** A built-in theme id, or "custom" with `colors`. */
  theme: string;
  /** Wear the desktop's theme instead (the window's own tokens); `theme` is kept for when this is turned off. */
  follow: boolean;
  /** Your own colours, when `theme` is "custom". */
  colors?: ChatColors;
  /** Your bubbles in another colour than the theme's, or null for the theme's. */
  mine: string | null;
  /** The name of a look you saved or opened from a file. */
  name?: string;
}

export const DEFAULT_LOOK: ChatLook = { theme: DEFAULT_CHAT_THEME, follow: false, mine: null, ...DEFAULT_OPTIONS };

/** Picking a theme keeps your own choices, except where the theme has a starting point of its own (Terminal is fixed width). */
export function withTheme(look: ChatLook, themeId: string): ChatLook {
  const theme = chatThemeById(themeId);
  if (!theme) return look;
  return { ...look, ...DEFAULT_OPTIONS, textSize: look.textSize, sounds: look.sounds, quick: look.quick, motion: look.motion, emoji: look.emoji, receipts: look.receipts, ...theme.start, theme: theme.id, follow: false, mine: null, colors: undefined, name: undefined };
}

/** Every chat's look, plus the chats that wear their own. */
export interface ChatLooks {
  all: ChatLook;
  byChat: Record<string, ChatLook>;
  /** Looks the person saved with "Save as mine". */
  saved: ChatLook[];
}
export const DEFAULT_LOOKS: ChatLooks = { all: DEFAULT_LOOK, byChat: {}, saved: [] };
export const MAX_SAVED = 40;

export const lookFor = (looks: ChatLooks, chatId: string): ChatLook => looks.byChat[chatId] ?? looks.all;

export function setLook(looks: ChatLooks, look: ChatLook, chatId?: string): ChatLooks {
  if (!chatId) return { ...looks, all: look };
  return { ...looks, byChat: { ...looks.byChat, [chatId]: look } };
}

/** Back to the look every chat wears. */
export function clearChatLook(looks: ChatLooks, chatId: string): ChatLooks {
  const { [chatId]: _gone, ...rest } = looks.byChat;
  return { ...looks, byChat: rest };
}

export function saveLook(looks: ChatLooks, look: ChatLook, name: string): ChatLooks {
  const clean = cleanName(name) || "My look";
  const colors = colorsOf(look);
  const mine: ChatLook = { ...look, theme: "custom", follow: false, colors, name: clean };
  return { ...looks, saved: [mine, ...looks.saved.filter((s) => s.name !== clean)].slice(0, MAX_SAVED) };
}

// ---------------------------------------------------------------- colour

const HEX = /^#[0-9a-f]{6}$/i;
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hex = (c: number[]) => "#" + c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("");

/** `a` moved `amount` (0 to 1) of the way to `b`. */
export function mix(a: string, b: string, amount: number): string {
  const [x, y] = [rgb(a), rgb(b)];
  return hex(x.map((v, i) => v + (y[i] - v) * amount));
}

/** Black or white, whichever reads better on `on`. */
export const inkOn = (on: string): string => (contrastRatio("#09090b", on) >= contrastRatio("#fafafa", on) ? "#09090b" : "#fafafa");

/** `color` pushed towards the readable ink until it has `min` contrast on `on`. */
export function readable(color: string, on: string, min = 4.5): string {
  const ink = inkOn(on);
  for (let step = 0; step <= 10; step++) {
    const c = mix(color, ink, step / 10);
    if (contrastRatio(c, on) >= min) return c;
  }
  return ink;
}

/** The four colours a look paints with: a built-in theme's, or your own. */
export function colorsOf(look: ChatLook): ChatColors {
  const theme = chatThemeById(look.theme) ?? chatThemeById(DEFAULT_CHAT_THEME)!;
  const base = look.theme === "custom" && look.colors ? look.colors : { bg: theme.bg, surface: theme.surface, mine: theme.mine, text: theme.text };
  return { ...base, mine: look.mine ?? base.mine };
}

// ---------------------------------------------------------------- tokens

const FONT_STACKS: Record<ChatOptions["font"], string> = {
  lens: '"Arial Rounded MT Bold", "Arial Rounded", "Segoe UI Variable", system-ui, sans-serif',
  system: '"Segoe UI Variable", "Segoe UI", system-ui, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  mono: '"Cascadia Code", Consolas, monospace',
};

const RADII: Record<ChatOptions["bubbles"], [number, number]> = { round: [18, 5], soft: [10, 10], square: [3, 3], plain: [0, 0] };

const GROUP_HUES = ["#60a5fa", "#34d399", "#fbbf24", "#fb7185", "#a78bfa", "#38bdf8", "#f97316", "#4ade80"];

/**
 * The CSS variables a conversation is painted with. Every text colour is fitted to what it sits
 * on (4.5:1, DESIGN §4.1's rule), so no theme, own colour or file can make a chat unreadable.
 * With `follow`, colours are left out and the chat wears the window's own Lens tokens.
 */
export function chatTokens(look: ChatLook): Record<string, string> {
  const [big, tail] = RADII[look.bubbles];
  const cosy = look.density === "cosy";
  const size = clamp(look.textSize, TEXT_SIZE.min, TEXT_SIZE.max, TEXT_SIZE.default);
  const own = look.bubbles !== "plain" && Number.isFinite(look.radius) && look.radius >= 0 ? Math.min(RADIUS.max, Math.round(look.radius)) : null;
  const corner = own ?? big;
  const leading = { tight: -0.12, normal: 0, loose: 0.18 }[look.leading] ?? 0;
  const shape: Record<string, string> = {
    "--chat-radius": `${corner}px`,
    "--chat-radius-tail": `${look.tails && look.bubbles === "round" ? Math.min(tail, corner) : corner}px`,
    "--chat-max": { narrow: "min(62%, 360px)", normal: "min(80%, 460px)", wide: "min(94%, 640px)" }[look.width] ?? "min(80%, 460px)",
    "--chat-weight": { normal: "400", medium: "500", bold: "650" }[look.weight] ?? "400",
    "--chat-shadow": { none: "none", soft: "0 1px 2px rgb(0 0 0 / 0.18)", lifted: "0 4px 12px rgb(0 0 0 / 0.28)" }[look.shadow] ?? "none",
    "--chat-pad": look.bubbles === "plain" ? (cosy ? "4px 0" : "1px 0") : cosy ? "9px 13px" : "6px 10px",
    "--chat-gap": cosy ? "8px" : "3px",
    "--chat-size": `${size}px`,
    "--chat-line-height": String(Math.round(((cosy ? 1.5 : 1.4) + leading) * 100) / 100),
    "--chat-font": FONT_STACKS[look.font],
    "--chat-avatar": look.avatars === "none" ? "0px" : cosy ? "34px" : "26px",
    "--chat-avatar-radius": look.avatars === "square" ? "8px" : "50%",
    "--chat-dim": `${clamp(look.backdropDim, 40, 95, 80)}%`,
  };
  if (look.follow) return shape;

  const base = colorsOf(look);
  const c = { ...base, surface: look.theirs ?? base.surface };
  const light = inkOn(c.bg) === "#09090b";
  const line = mix(c.bg, inkOn(c.bg), light ? 0.16 : 0.13);
  const plain = look.bubbles === "plain";
  // Plain bubbles have no fill, so "your" text carries your colour instead, fitted to the background.
  const fade = clamp(look.opacity, OPACITY.min, OPACITY.max, OPACITY.default);
  // A faded bubble is the colour mixed toward the background, so the text on it is fitted to what is really there.
  const faded = (fill: string) => (fade >= 100 ? fill : mix(c.bg, fill, fade / 100));
  // A mid-tone fill can leave neither ink readable; it is nudged away from its ink until one is.
  const fit = (fill: string): string => {
    const on = inkOn(fill);
    const away = on === "#09090b" ? "#ffffff" : "#000000";
    let out = fill;
    for (let i = 0; i < 12 && contrastRatio(on, out) < 4.5; i++) out = mix(out, away, 0.08);
    return out;
  };
  c.mine = fit(faded(c.mine));
  c.surface = faded(c.surface);
  const ink = inkOn(c.mine);
  // The far end of a gradient is pulled back toward the near end until the same ink reads on both.
  let end = faded(look.mine2 ?? mix(c.mine, light ? "#000000" : "#ffffff", 0.22));
  for (let i = 0; i < 10 && contrastRatio(ink, end) < 4.5; i++) end = mix(end, c.mine, 0.35);
  if (contrastRatio(ink, end) < 4.5) end = c.mine;
  const gradient = !plain && look.fill === "gradient";
  const bg2 = look.bg2 ?? mix(c.bg, light ? "#000000" : "#ffffff", 0.08);
  const mineFill = plain ? "transparent" : c.mine;
  const mineInk = plain ? readable(c.mine, c.bg) : inkOn(c.mine);
  const theirsFill = plain ? "transparent" : c.surface;
  const theirsOn = plain ? c.bg : c.surface;
  const tokens: Record<string, string> = {
    ...shape,
    "--chat-bg": c.bg,
    "--chat-surface": c.surface,
    "--chat-text": readable(c.text, c.bg),
    "--chat-sub": readable(mix(c.text, c.bg, 0.4), c.bg),
    "--chat-line": line,
    "--chat-theirs": theirsFill,
    "--chat-theirs-ink": readable(c.text, theirsOn),
    "--chat-theirs-sub": readable(mix(c.text, theirsOn, 0.4), theirsOn),
    "--chat-theirs-edge": plain ? "transparent" : line,
    "--chat-mine": mineFill,
    "--chat-mine-ink": mineInk,
    "--chat-mine-sub": plain ? readable(mix(c.mine, c.bg, 0.3), c.bg) : readable(mix(mineInk, c.mine, 0.3), c.mine),
    // A bubble nearly the colour of the background gets a hairline so it still reads as a shape.
    "--chat-mine-edge": !plain && contrastRatio(c.mine, c.bg) < 1.3 ? line : "transparent",
    "--chat-mine-image": gradient ? `linear-gradient(160deg, ${c.mine}, ${end})` : "none",
    "--chat-bg2": bg2,
    "--chat-link": readable(look.link ?? (light ? "#1d4ed8" : "#93c5fd"), c.bg),
    "--chat-composer": c.surface,
    "--chat-composer-ink": readable(c.text, c.surface),
    "--chat-scheme": light ? "light" : "dark",
  };
  GROUP_HUES.forEach((h, i) => (tokens[`--chat-name-${i}`] = look.groupColors ? readable(h, theirsOn) : tokens["--chat-theirs-ink"]));
  return tokens;
}

/** Which of the eight name colours a person gets in a group: the same one every time. */
export function nameColorIndex(memberId: string): number {
  let h = 0;
  for (let i = 0; i < memberId.length; i++) h = (h * 31 + memberId.charCodeAt(i)) >>> 0;
  return h % GROUP_HUES.length;
}

// ---------------------------------------------------------------- the theme file

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const one = <T extends string>(v: unknown, opts: readonly T[], d: T): T => (opts.includes(v as T) ? (v as T) : d);
const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
function clamp(v: unknown, min: number, max: number, d: number): number {
  return typeof v === "number" && Number.isFinite(v) ? Math.round(Math.min(max, Math.max(min, v))) : d;
}
const color = (v: unknown): string | null => (typeof v === "string" && HEX.test(v) ? v.toLowerCase() : null);
/** One emoji (or a short emoji sequence): no letters, digits or markup. */
export const isEmojiText = (v: unknown): v is string => typeof v === "string" && v.length > 0 && [...v].length <= 8 && !/[\u0000-\u007f]/.test(v);
const cleanName = (v: unknown): string => (typeof v === "string" ? [...v].filter((ch) => ch >= " " && ch !== "\u007f").join("").trim().slice(0, 40) : "");

/** The `chat` part of a `.lenstheme` file: the look itself, nothing personal (no chats, no names of people). */
export type ChatPart = ChatLook;
export const chatPart = (look: ChatLook): ChatPart => ({ ...look });

/**
 * A look read from anywhere that isn't trusted: a theme file, saved settings, a link. Every field
 * is checked; anything missing or wrong falls back to `cur`. Never throws on bad fields.
 */
export function chatFromPart(raw: unknown, cur: ChatLook = DEFAULT_LOOK): ChatLook {
  if (!isObj(raw)) throw new Error("This theme file has no Lens Chat look.");
  const rc = isObj(raw.colors) ? raw.colors : null;
  const colors = rc && color(rc.bg) && color(rc.surface) && color(rc.mine) && color(rc.text) ? { bg: color(rc.bg)!, surface: color(rc.surface)!, mine: color(rc.mine)!, text: color(rc.text)! } : undefined;
  const wanted = typeof raw.theme === "string" ? raw.theme : cur.theme;
  const theme = wanted === "custom" ? (colors ? "custom" : cur.theme === "custom" ? DEFAULT_CHAT_THEME : cur.theme) : (chatThemeById(wanted)?.id ?? (cur.theme === "custom" ? DEFAULT_CHAT_THEME : cur.theme));
  const name = cleanName(raw.name);
  return {
    theme,
    follow: bool(raw.follow, cur.follow),
    colors: theme === "custom" ? colors : undefined,
    mine: raw.mine === null ? null : (color(raw.mine) ?? cur.mine),
    name: name || undefined,
    bubbles: one(raw.bubbles, BUBBLES, cur.bubbles),
    tails: bool(raw.tails, cur.tails),
    density: one(raw.density, DENSITIES, cur.density),
    textSize: clamp(raw.textSize, TEXT_SIZE.min, TEXT_SIZE.max, cur.textSize),
    font: one(raw.font, FONTS, cur.font),
    backdrop: one(raw.backdrop, BACKDROPS, cur.backdrop),
    backdropDim: clamp(raw.backdropDim, 40, 95, cur.backdropDim),
    avatars: one(raw.avatars, AVATARS, cur.avatars),
    times: one(raw.times, TIMES, cur.times),
    groupColors: bool(raw.groupColors, cur.groupColors),
    sounds: one(raw.sounds, SOUNDS, cur.sounds),
    fill: one(raw.fill, FILLS, cur.fill),
    mine2: raw.mine2 === null ? null : (color(raw.mine2) ?? cur.mine2),
    theirs: raw.theirs === null ? null : (color(raw.theirs) ?? cur.theirs),
    link: raw.link === null ? null : (color(raw.link) ?? cur.link),
    bg2: raw.bg2 === null ? null : (color(raw.bg2) ?? cur.bg2),
    radius: clamp(raw.radius, RADIUS.min, RADIUS.max, cur.radius),
    opacity: clamp(raw.opacity, OPACITY.min, OPACITY.max, cur.opacity),
    width: one(raw.width, WIDTHS, cur.width),
    align: one(raw.align, ALIGNS, cur.align),
    emoji: one(raw.emoji, EMOJI_SIZES, cur.emoji),
    composer: one(raw.composer, COMPOSERS, cur.composer),
    header: one(raw.header, HEADERS, cur.header),
    receipts: one(raw.receipts, RECEIPTS, cur.receipts),
    days: one(raw.days, DAYS, cur.days),
    weight: one(raw.weight, WEIGHTS, cur.weight),
    leading: one(raw.leading, LEADINGS, cur.leading),
    shadow: one(raw.shadow, SHADOWS, cur.shadow),
    motion: bool(raw.motion, cur.motion),
    names: bool(raw.names, cur.names),
    quick: isEmojiText(raw.quick) ? raw.quick : cur.quick,
  };
}

/** Saved looks read back from storage (`lens.chat.looks.v1`); damaged parts fall back to defaults. */
export function looksFrom(raw: unknown): ChatLooks {
  if (!isObj(raw)) return DEFAULT_LOOKS;
  const safe = (v: unknown): ChatLook | null => {
    try {
      return chatFromPart(v, DEFAULT_LOOK);
    } catch {
      return null;
    }
  };
  const byChat: Record<string, ChatLook> = {};
  if (isObj(raw.byChat)) for (const [id, v] of Object.entries(raw.byChat).slice(0, 500)) if (id.length <= 200 && safe(v)) byChat[id] = safe(v)!;
  const saved = Array.isArray(raw.saved) ? raw.saved.map(safe).filter((x): x is ChatLook => !!x && x.theme === "custom").slice(0, MAX_SAVED) : [];
  return { all: safe(raw.all) ?? DEFAULT_LOOK, byChat, saved };
}

/** What the theme maker shows first, and what sits under "More options" (DESIGN P8). */
export const MAKER_SIMPLE = ["mine", "bubbles", "density", "textSize", "backdrop"] as const;
export const MAKER_MORE = [
  "fill", "mine2", "theirs", "radius", "opacity", "shadow", "tails", "width", "align",
  "font", "weight", "leading", "emoji", "link",
  "bg2", "backdropDim",
  "avatars", "names", "groupColors", "times", "receipts", "days",
  "composer", "header", "motion", "quick", "sounds", "colors",
] as const;

/**
 * Every option as data, so the look page, Lens Studio and the AI's settings list are all built
 * from one place. Add an option here (and to ChatOptions, DEFAULT_OPTIONS and chatFromPart) and
 * it shows up in all three.
 */
export type LookControl =
  | { key: keyof ChatLook; title: string; group: LookGroup; level: "simple" | "more"; kind: "choice"; values: readonly string[]; labels: Record<string, string> }
  | { key: keyof ChatLook; title: string; group: LookGroup; level: "simple" | "more"; kind: "toggle" }
  | { key: keyof ChatLook; title: string; group: LookGroup; level: "simple" | "more"; kind: "range"; min: number; max: number; step: number; unit: string; auto?: number }
  | { key: keyof ChatLook; title: string; group: LookGroup; level: "simple" | "more"; kind: "color"; autoLabel: string }
  | { key: keyof ChatLook; title: string; group: LookGroup; level: "simple" | "more"; kind: "emoji"; values: readonly string[] };
export type LookGroup = "Bubbles" | "Text" | "Backdrop" | "People and times" | "Window" | "Feel";
export const LOOK_GROUPS: readonly LookGroup[] = ["Bubbles", "Text", "Backdrop", "People and times", "Window", "Feel"];
export const QUICK_REACTIONS = ["\u{1F44D}", "\u{2764}\u{FE0F}", "\u{1F602}", "\u{1F62E}", "\u{1F622}", "\u{1F64F}", "\u{1F525}", "\u{1F389}", "\u{1F44F}", "\u{1F4AF}"] as const;

export const LOOK_CONTROLS: readonly LookControl[] = [
  { key: "mine", title: "Your bubbles", group: "Bubbles", level: "simple", kind: "color", autoLabel: "Theme's" },
  { key: "bubbles", title: "Bubbles", group: "Bubbles", level: "simple", kind: "choice", values: BUBBLES, labels: { round: "Round", soft: "Soft", square: "Square", plain: "No bubbles" } },
  { key: "density", title: "Spacing", group: "Bubbles", level: "simple", kind: "choice", values: DENSITIES, labels: { cosy: "Roomy", compact: "Compact" } },
  { key: "textSize", title: "Text size", group: "Text", level: "simple", kind: "range", min: TEXT_SIZE.min, max: TEXT_SIZE.max, step: 1, unit: "" },
  { key: "backdrop", title: "Backdrop", group: "Backdrop", level: "simple", kind: "choice", values: BACKDROPS, labels: { plain: "Plain", dots: "Dots", lines: "Lines", grid: "Grid", diagonal: "Stripes", checks: "Checks", waves: "Waves", gradient: "Fade", wallpaper: "My wallpaper" } },

  { key: "fill", title: "Bubble fill", group: "Bubbles", level: "more", kind: "choice", values: FILLS, labels: { solid: "One colour", gradient: "Fade" } },
  { key: "mine2", title: "Fade into", group: "Bubbles", level: "more", kind: "color", autoLabel: "Lens picks" },
  { key: "theirs", title: "Their bubbles", group: "Bubbles", level: "more", kind: "color", autoLabel: "Theme's" },
  { key: "radius", title: "Corners", group: "Bubbles", level: "more", kind: "range", min: RADIUS.min, max: RADIUS.max, step: 1, unit: "px", auto: -1 },
  { key: "opacity", title: "Solidness", group: "Bubbles", level: "more", kind: "range", min: OPACITY.min, max: OPACITY.max, step: 5, unit: "%" },
  { key: "shadow", title: "Shadow", group: "Bubbles", level: "more", kind: "choice", values: SHADOWS, labels: { none: "None", soft: "Soft", lifted: "Lifted" } },
  { key: "tails", title: "Tail corner", group: "Bubbles", level: "more", kind: "toggle" },
  { key: "width", title: "Bubble width", group: "Bubbles", level: "more", kind: "choice", values: WIDTHS, labels: { narrow: "Narrow", normal: "Normal", wide: "Wide" } },
  { key: "align", title: "Sides", group: "Bubbles", level: "more", kind: "choice", values: ALIGNS, labels: { sides: "Yours on the right", left: "All on the left" } },

  { key: "font", title: "Lettering", group: "Text", level: "more", kind: "choice", values: FONTS, labels: { lens: "Lens", system: "Windows", serif: "Serif", mono: "Fixed width" } },
  { key: "weight", title: "Boldness", group: "Text", level: "more", kind: "choice", values: WEIGHTS, labels: { normal: "Normal", medium: "Medium", bold: "Bold" } },
  { key: "leading", title: "Line spacing", group: "Text", level: "more", kind: "choice", values: LEADINGS, labels: { tight: "Tight", normal: "Normal", loose: "Loose" } },
  { key: "emoji", title: "Emoji on their own", group: "Text", level: "more", kind: "choice", values: EMOJI_SIZES, labels: { normal: "Normal", large: "Large" } },
  { key: "link", title: "Links", group: "Text", level: "more", kind: "color", autoLabel: "Theme's" },

  { key: "bg2", title: "Fade into", group: "Backdrop", level: "more", kind: "color", autoLabel: "Lens picks" },
  { key: "backdropDim", title: "Dim the wallpaper", group: "Backdrop", level: "more", kind: "range", min: 40, max: 95, step: 5, unit: "%" },

  { key: "avatars", title: "Faces", group: "People and times", level: "more", kind: "choice", values: AVATARS, labels: { circle: "Round", square: "Square", none: "None" } },
  { key: "names", title: "Names in groups", group: "People and times", level: "more", kind: "toggle" },
  { key: "groupColors", title: "A colour per person", group: "People and times", level: "more", kind: "toggle" },
  { key: "times", title: "Times", group: "People and times", level: "more", kind: "choice", values: TIMES, labels: { bubble: "In the bubble", side: "At the side", hover: "When I point" } },
  { key: "receipts", title: "Sent and read marks", group: "People and times", level: "more", kind: "choice", values: RECEIPTS, labels: { ticks: "Ticks", none: "Hidden" } },
  { key: "days", title: "New day", group: "People and times", level: "more", kind: "choice", values: DAYS, labels: { chip: "Label", line: "Line", none: "Nothing" } },

  { key: "composer", title: "Message box", group: "Window", level: "more", kind: "choice", values: COMPOSERS, labels: { card: "Card", pill: "Pill", line: "Line" } },
  { key: "header", title: "Top bar", group: "Window", level: "more", kind: "choice", values: HEADERS, labels: { bar: "Bar", minimal: "Bare" } },

  { key: "motion", title: "Messages ease in", group: "Feel", level: "more", kind: "toggle" },
  { key: "quick", title: "One-press reaction", group: "Feel", level: "more", kind: "emoji", values: QUICK_REACTIONS },
  { key: "sounds", title: "Sounds", group: "Feel", level: "more", kind: "choice", values: SOUNDS, labels: { soft: "Soft", classic: "Classic", none: "Silent" } },
];
