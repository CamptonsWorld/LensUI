// Every slide the commercials can use, in one place. A cut (cuts.ts) is a pick and order of these.
// Shots are real Lens renders (npm run shoot) or the store's own app screenshots.
// Regions are in the source image's pixels: [left, top, width].
import { MAGIC_SUBLINE, MAGIC_TAGLINE } from "../../../../../src/lensmagic/brand";
import { TONE } from "./palette";
import type { Slide } from "./types";

const B: [number, number] = [2880, 1720]; // Lens Browser shots, 1440x860 at 2x
const D: [number, number] = [1920, 1080]; // desks

export const SITE = "lensdesktop.com";

// Dock close-ups (npm run shoot:docks): each style in the Frost glass finish over the galaxy, 3840x2160.
// r is the close-up around that style's Dock; tall is the 9:16 crop.
export const DOCK_STYLES: { id: string; label: string; r: [number, number, number]; tall: [number, number, number] }[] = [
  { id: "floating", label: "Floating", r: [870, 979, 2100], tall: [1112, 293, 1615] },
  { id: "slim", label: "Slim", r: [870, 979, 2100], tall: [1112, 293, 1615] },
  { id: "taskbar", label: "Taskbar", r: [720, 810, 2400], tall: [985, 0, 1869] },
  { id: "studio", label: "Studio", r: [720, 810, 2400], tall: [985, 0, 1869] },
  { id: "minimal", label: "Minimal", r: [870, 979, 2100], tall: [1112, 293, 1615] },
  { id: "split", label: "Split", r: [1040, 584, 2800], tall: [1300, 0, 1869] },
  { id: "islands", label: "Islands", r: [1040, 584, 2800], tall: [1300, 0, 1869] },
  { id: "unified", label: "Unified", r: [570, 810, 2700], tall: [985, 0, 1869] },
];

// Swatches sampled from each desk: wallpaper, title bar, window, accent, Dock.
const LOOKS = [
  { id: "look-bevel-95", label: "Bevel 95", swatches: ["#018e8e", "#082193", "#b4b4b4", "#6e75cb", "#c1c1c1"] },
  { id: "look-gel-candy", label: "Gel Candy", swatches: ["#1770df", "#eeeeee", "#d7dbde", "#737c8c", "#7d7c81"] },
  { id: "look-sky-glass", label: "Sky Glass", swatches: ["#0758de", "#bdd7ee", "#c9d6e6", "#adbed4", "#1c3e6b"] },
  { id: "look-phosphor", label: "Phosphor", swatches: ["#010302", "#0a2e17", "#121e18", "#4ab06b", "#09160f"] },
  { id: "look-neon-tiles", label: "Neon Tiles", swatches: ["#4a1773", "#2c2d5e", "#3f2e61", "#a3b0d2", "#8698a2"] },
  { id: "look-frost-glass", label: "Frost Glass", swatches: ["#a791b6", "#4e5258", "#4f5359", "#61666d", "#d9d0de"] },
  { id: "catppuccin-mocha", label: "Catppuccin Mocha", swatches: ["#1e1e2e", "#282838", "#42424e", "#565462", "#95959e"] },
  { id: "tokyo-night", label: "Tokyo Night", swatches: ["#1a1b26", "#252531", "#3d3e47", "#4c505e", "#92949a"] },
  { id: "hyprland-neon", label: "Hyprland Neon", swatches: ["#0a0b12", "#16171d", "#303238", "#384951", "#8e8f93"] },
  { id: "gruvbox-warm", label: "Gruvbox Warm", swatches: ["#282828", "#323232", "#494949", "#655b51", "#3e3e3e"] },
];


type R = [number, number, number];
// Desks: push in past the wallpaper onto the windows, so the look fills the frame.
const desk = (id: string, label: string, sub: string): Slide => ({
  kind: "shot", frames: 50, src: `shots/desk-${id}.webp`, size: D, from: [160, 20, 1600], to: [300, 40, 1380], tall: [60, 60, 900], label, sub, tone: TONE.paper,
});
const browser = (scene: string, label: string, sub: string, from?: R, to?: R, frames = 54, tall?: R): Slide => ({
  kind: "shot", frames, src: `shots/browser-${scene}.webp`, size: B, from, to, tall, label, sub, tone: TONE.blue,
});
const app = (file: string, size: [number, number], label: string, by: string, from?: R, tall?: R): Slide => ({
  kind: "shot", frames: 50, src: `apps/${file}.webp`, size, from, tall, label, sub: by, tone: TONE.orange,
});

export const S = {
  logo: { kind: "logo", frames: 36 } as Slide,
  logoLine: { kind: "logo", frames: 66, line: "The everything desktop." } as Slide,

  tDock: { kind: "title", frames: 40, bg: TONE.blue, kicker: "The Dock", text: "8 styles." } as Slide,
  // Each style holds `each` frames; the last one holds the rest, so the finishes line can be read.
  dock: { kind: "dock", frames: 7 * 32 + 70, each: 32, styles: DOCK_STYLES, tone: TONE.blue, finishes: "Every style in 24 finishes. Matte by default." } as Slide,
  dockFast: { kind: "dock", frames: 7 * 28 + 60, each: 28, styles: DOCK_STYLES, tone: TONE.blue, finishes: "24 finishes. Matte by default." } as Slide,

  // Themes in one held shot: the Settings corner recolours in place, the swatch corner follows.
  looks: { kind: "looks", frames: 10 * 26 + 30, each: 26, looks: LOOKS, r: [140, 120, 1000], tall: [140, 120, 760], label: "Themes", sub: "Retro and Linux looks, one click" } as Slide,
  tThemes: { kind: "title", frames: 40, bg: TONE.violet, kicker: "Themes", text: "Old favourites, rebuilt." } as Slide,
  bevel: desk("look-bevel-95", "Bevel 95", "90s bevels, navy title bars"),
  gel: desk("look-gel-candy", "Gel Candy", "Glossy gel, 2001"),
  sky: desk("look-sky-glass", "Sky Glass", "Glossy glass, 2009"),
  phosphor: desk("look-phosphor", "Phosphor", "A green CRT terminal"),
  neon: desk("look-neon-tiles", "Neon Tiles", "Glowing tiles after dark"),
  frost: desk("look-frost-glass", "Frost Glass", "Milky frosted panels"),
  tLinux: { kind: "title", frames: 40, bg: TONE.teal, kicker: "Themes", text: "Linux favourites too." } as Slide,
  catppuccin: desk("catppuccin-mocha", "Catppuccin Mocha", "Soft pastel mauve"),
  tokyo: desk("tokyo-night", "Tokyo Night", "Deep navy, neon-city blue"),
  hyprland: desk("hyprland-neon", "Hyprland Neon", "Glowing cyan borders"),
  gruvbox: desk("gruvbox-warm", "Gruvbox Warm", "Retro warm grey and orange"),

  tBrowser: { kind: "title", frames: 42, bg: TONE.blue, kicker: "Lens Browser", text: "Shape it any way.", sub: "6 layouts, one click." } as Slide,
  newtab: browser("newtab-custom", "Your new tab", "Clock, a note and your sites", [0, 0, 2880], [700, 380, 1980], 54, [900, 300, 1200]),
  layoutSide: browser("layout-sidebar", "Sidebar", "Layout 1 of 6", undefined, undefined, 40, [0, 0, 1480]),
  layoutTop: browser("layout-top", "Tabs on top", "Layout 2 of 6", undefined, undefined, 40, [0, 0, 1480]),
  layoutRail: browser("layout-rail", "Icon rail", "Layout 3 of 6", undefined, undefined, 40, [0, 0, 1480]),
  // The left pane, close up.
  paneTop: browser("find", "One pane for everything", "Search, pinned apps and your tabs", [0, 0, 820], [0, 30, 720], 54, [0, 0, 600]),
  paneFolders: browser("find", "Tab folders", "Group tabs, open the whole group", [0, 680, 820], [0, 720, 720], 54, [0, 640, 600]),
  paneChats: browser("find", "Chats and music", "Talk to Lens and play music from the pane", [0, 1110, 1100], [0, 1180, 960], 54, [0, 1100, 540]),
  split: browser("split", "Split view", "Two pages side by side", [0, 0, 2880], [700, 90, 2180]),
  palette: browser("palette", "Command palette", "Tabs, history and actions, one box", [0, 0, 2880], [540, 180, 2000], 54, [790, 90, 1300]),
  find: browser("find", "Find", "Every match, right on the page", [500, 100, 2380], [500, 160, 1700]),
  qr: browser("qr", "QR codes", "Send any page to your phone", [0, 0, 2880], [1480, 100, 1400], 54, [2180, 150, 700]),
  reader: browser("reader", "Reader", "Just the words", [0, 0, 2880], [500, 90, 2000]),
  readAloud: browser("read-aloud", "Read aloud", "Lens reads the page to you", [0, 0, 2880], [700, 60, 2180]),
  transcript: browser("transcript", "YouTube transcripts", "Timestamps you can click", [0, 0, 2880], [0, 0, 1900]),
  calc: browser("search-calc", "Answers as you type", "Sums, units and places in the search box", [0, 0, 2880], [700, 0, 1800]),
  languages: browser("settings-languages", "Learn a language", "Words swap as you browse", [0, 0, 2880], [800, 100, 1900]),
  // Lens docs (PR 83): the page and its checklist. The toolbar stays out of frame.
  tDocs: { kind: "title", frames: 40, bg: TONE.yellow, kicker: "Lens Browser", text: "Lens docs." } as Slide,
  docs: { kind: "shot", frames: 54, src: "shots/browser-docs.webp", size: [1440, 860], from: [150, 130, 1100], to: [160, 140, 960], tall: [520, 140, 620], label: "Plan beside your tabs", sub: "Outline, lists and to-dos", tone: TONE.yellow } as Slide,
  docsList: { kind: "shot", frames: 50, src: "shots/browser-docs.webp", size: [1440, 860], from: [480, 340, 800], to: [520, 360, 700], tall: [560, 370, 520], label: "Tick things off", sub: "Checklists right in the doc", tone: TONE.yellow } as Slide,

  tApps: { kind: "title", frames: 40, bg: TONE.orange, kicker: "Lens Apps", text: "Free, open apps. One store." } as Slide,
  photocraft: app("photocraft", [1920, 1200], "PhotoCraft", "by storytold", [0, 0, 1920], [350, 40, 1000]),
  wordcraft: app("wordcraft", [1920, 1200], "WordCraft", "by storytold"),
  deckcraft: app("deckcraft", [1600, 1000], "DeckCraft", "by storytold"),
  gridcraft: app("gridcraft", [1920, 1200], "GridCraft", "by storytold"),
  filmcraft: app("filmcraft", [1920, 1028], "FilmCraft", "by storytold"),
  concat: app("concat", [1920, 1068], "Concat", "Video editor by jub0t", [80, 30, 1760]),

  magic: { kind: "magic", frames: 66, tagline: MAGIC_TAGLINE, subline: MAGIC_SUBLINE, shot: "lens/magic-flyout.jpg" } as Slide,

  tStudio: { kind: "title", frames: 40, bg: TONE.pink, kicker: "Lens Studio", text: "Make your own wallpaper." } as Slide,
  galaxy: { kind: "galaxy", frames: 60, label: "Particle galaxy", tone: TONE.yellow } as Slide,
  living: { kind: "living", frames: 66, label: "Follows the real sun", tone: TONE.yellow, painter: "living-city-night", fromIso: "2026-06-21T18:42:00Z", toIso: "2026-06-21T22:00:00Z", video: "lens/photo-city-dusk.mp4" } as Slide,

  end: { kind: "end", frames: 66, site: SITE, line: "Free and open source for Windows." } as Slide,
};
