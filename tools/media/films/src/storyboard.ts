// The whole film on one page: order, length and words of every scene.
// Iterate here first. Lengths are in frames at 30 fps (30 = one second).
// Copy follows docs/VOICE_AND_STYLE.md: sentence case, headlines of six words or fewer,
// full stops on sentences, none on labels, and Lens Magic's lines imported, never paraphrased.
import { MAGIC_SUBLINE, MAGIC_TAGLINE } from "../../../../src/lensmagic/brand";

export const FPS = 30;

export const SITE = "lensdesktop.com";

export const SCENES = [
  { id: "open", frames: 105 },
  { id: "docks", frames: 165 },
  { id: "settings", frames: 120 },
  { id: "themes", frames: 165 },
  { id: "browser", frames: 210 },
  { id: "store", frames: 135 },
  { id: "magic", frames: 135 },
  { id: "wallpapers", frames: 210 },
  { id: "end", frames: 105 },
] as const;

export type SceneId = (typeof SCENES)[number]["id"];

/** Frames two neighbouring scenes overlap by (a quick crossfade, never a long dissolve). */
export const OVERLAP = 8;

export const COPY = {
  open: { word: "Lens", line: "Your desktop, your way." },
  docks: {
    kicker: "The Dock",
    title: "Eight styles.",
    styles: ["Floating", "Slim", "Taskbar", "Studio", "Minimal", "Split", "Islands", "Unified"],
    finishes: "24 finishes. Matte by default.",
  },
  settings: {
    kicker: "Make it yours",
    title: "Every look, one place.",
    line: "Style, finish, rim and accent. Changes show as you pick.",
  },
  themes: {
    kicker: "Themes",
    retroTitle: "Old favourites, rebuilt.",
    linuxTitle: "Linux favourites too.",
    retro: [
      { id: "look-bevel-95", name: "Bevel 95", note: "90s bevels" },
      { id: "look-gel-candy", name: "Gel Candy", note: "Glossy gel, 2001" },
      { id: "look-sky-glass", name: "Sky Glass", note: "Glossy glass, 2009" },
      { id: "look-phosphor", name: "Phosphor", note: "A CRT terminal" },
    ],
    linux: [
      { id: "catppuccin-mocha", name: "Catppuccin Mocha" },
      { id: "tokyo-night", name: "Tokyo Night" },
      { id: "hyprland-neon", name: "Hyprland Neon" },
      { id: "gruvbox-warm", name: "Gruvbox Warm" },
    ],
  },
  browser: {
    kicker: "Lens Browser",
    title: "Shape it any way.",
    line: "Six layouts in one click. Your colours, your new tab.",
    tools: ["Split view", "Reader", "Command palette", "Find", "QR codes", "Read aloud", "Blocker", "Picture in picture"],
    toolsTitle: "Work tools, built in.",
  },
  store: {
    kicker: "Lens Apps",
    title: "Free, open apps. One store.",
    apps: [
      { img: "media/apps/artcraft.webp", name: "ArtCraft", by: "storytold" },
      { img: "media/apps/wordcraft.webp", name: "WordCraft", by: "storytold" },
      { img: "media/apps/deckcraft.webp", name: "DeckCraft", by: "storytold" },
      { img: "media/apps/concat.webp", name: "Concat", by: "jub0t" },
      { img: "media/apps/affine.webp", name: "AFFiNE", by: "toeverything" },
      { img: "media/apps/ollama.webp", name: "Ollama", by: "Ollama" },
    ],
  },
  magic: { kicker: "Lens Magic", tagline: MAGIC_TAGLINE, subline: MAGIC_SUBLINE },
  wallpapers: {
    kicker: "Lens Studio",
    title: "Make your own wallpaper.",
    galaxy: "Particle galaxy",
    living: "Follows the real sun",
    livingPainter: "living-city-night",
  },
  end: { site: SITE, line: "Free and open source for Windows." },
};

/** Where each scene starts, after overlaps. */
export function sceneStarts(): Record<SceneId, number> {
  const out = {} as Record<SceneId, number>;
  let at = 0;
  for (const s of SCENES) {
    out[s.id] = at;
    at += s.frames - OVERLAP;
  }
  return out;
}

export function totalFrames(): number {
  return SCENES.reduce((n, s) => n + s.frames, 0) - OVERLAP * (SCENES.length - 1);
}
