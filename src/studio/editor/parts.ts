// The nine parts of Lens Studio and what Simple mode shows for each (docs/plans/lens-studio.md).
// Simple is a short, curated list of big choices per part; Advanced is every catalogue setting of
// the part (catalogue.ts). Every Simple control names a catalogue path (or a Lens Chat look key), so
// Simple never reaches a setting Advanced can't (DESIGN §4.3: move, don't remove).
import { BUDDY_ON } from "../../features";
import type { PartId } from "./catalogue";

export interface Part {
  id: PartId;
  label: string;
  /** The key's second line: what's inside, in a few words. */
  sub: string;
  /** One sentence at the top of the settings pane. */
  intro: string;
}

/**
 * Lens Buddy's place on the rail. Only there in a build with the Buddy in it (src/features.ts), so
 * a hidden Buddy is nowhere in Lens Studio either.
 */
export const BUDDY_PART: Part = { id: "buddy", label: "Lens Buddy", sub: "Look, shape, what it wears", intro: "Your Lens Buddy: how it looks, how it is built and what it wears." };

const SHIPPED_PARTS: readonly Part[] = [
  { id: "looks", label: "Looks", sub: "Start from a whole look", intro: "Pick a whole look: colours, materials and window buttons together. A look never moves your Dock; it can offer one." },
  { id: "desktop", label: "Desktop", sub: "Wallpaper, scenes, dimming", intro: "What sits behind your windows." },
  { id: "dock", label: "Dock & bar", sub: "Shape, material, size, Top Bar", intro: "How your Dock and Top Bar look and behave, on every screen." },
  { id: "windows", label: "Windows", sub: "Frames, buttons, borders", intro: "Window buttons, frames and borders, for Lens and, when you allow it, your other apps." },
  { id: "chat", label: "Lens Chat", sub: "Bubbles, backdrops, sounds", intro: "How Lens Chat looks and sounds. The same look as Lens Chat's own theme maker." },
  { id: "icons", label: "Icons & pointer", sub: "App tiles, folders, cursor", intro: "The tiles behind app icons, Dock folders and your mouse pointer's effects." },
  { id: "colour", label: "Colour & type", sub: "Accent, glass, font, size", intro: "Your accent, how much of it Lens shows, and how Lens's surfaces and text look." },
  { id: "motion", label: "Motion & feel", sub: "Animation, Dock feel", intro: "How things move: animation, the Dock's magnify and launch feel." },
  { id: "share", label: "Save & share", sub: "Desks, files", intro: "Keep this desk to come back to, or send it to someone as a file." },
];

/** The Buddy sits just before Save & share, which stays last. */
export const PARTS: readonly Part[] = BUDDY_ON ? [...SHIPPED_PARTS.slice(0, -1), BUDDY_PART, ...SHIPPED_PARTS.slice(-1)] : SHIPPED_PARTS;

export function partById(id: string): Part {
  return PARTS.find((p) => p.id === id) ?? PARTS[0];
}

/** How a Simple control is drawn. */
export type SimpleKind = "chips" | "swatches" | "slider" | "toggle" | "finishes" | "shapes";

export interface SimpleControl {
  path: string;
  title: string;
  kind: SimpleKind;
  /** For chips: the values offered, in order, with their words (others stay in Advanced). */
  options?: { value: string | number | boolean; label: string }[];
  /** For sliders: the unit shown after the number. */
  unit?: string;
}

const ch = (value: string, label: string) => ({ value, label });

export const SIMPLE: Partial<Record<PartId, SimpleControl[]>> = {
  desktop: [
    {
      path: "wallpaper.scene",
      title: "Moving scene",
      kind: "chips",
      options: [ch("", "None"), ch("aurora", "Aurora"), ch("flow", "Flow"), ch("constellation", "Stars"), ch("rain", "Rain"), ch("sand", "Sand")],
    },
    { path: "wallpaper.dim", title: "Dim the wallpaper", kind: "slider", unit: "%" },
    { path: "wallpaper.blur", title: "Soften the wallpaper", kind: "slider", unit: "px" },
    { path: "wallpaper.followAccent", title: "Scene follows my accent", kind: "toggle" },
  ],
  dock: [
    { path: "dock.style", title: "Shape", kind: "shapes" },
    { path: "dock.finish", title: "Material", kind: "finishes" },
    { path: "dock.iconSize", title: "Icon size", kind: "slider", unit: "px" },
    { path: "dock.position", title: "Edge", kind: "chips", options: [ch("bottom", "Bottom"), ch("left", "Left"), ch("right", "Right"), ch("top", "Top")] },
    { path: "dock.autoHide", title: "Hide the Dock", kind: "chips", options: [ch("never", "Never"), ch("smart", "When covered"), ch("always", "Always")] },
    { path: "topBar.enabled", title: "Top Bar", kind: "toggle" },
  ],
  windows: [
    {
      path: "windowControls.style",
      title: "Window buttons",
      kind: "chips",
      options: [ch("traffic-classic", "Colour"), ch("traffic-muted", "Muted"), ch("minimal-dots", "Dots"), ch("accent-pills", "Accent")],
    },
    { path: "windowControls.position", title: "Button side", kind: "chips", options: [ch("top-right", "Right"), ch("top-left", "Left")] },
    {
      path: "windowControls.frameStyle",
      title: "Window frame",
      kind: "chips",
      options: [ch("obsidian-hairline", "Hairline"), ch("accent-glow", "Accent glow"), ch("neon", "Neon"), ch("none", "None"), ch("windows", "Windows' own")],
    },
    { path: "windowStyling.dimInactive", title: "Dim windows you're not using", kind: "slider", unit: "%" },
  ],
  icons: [
    {
      path: "iconStyle.theme",
      title: "App tiles",
      kind: "chips",
      options: [ch("obsidian-squircle", "Obsidian"), ch("frosted-glass", "Frosted"), ch("monochrome", "Mono"), ch("accent-duotone", "Accent"), ch("native", "None")],
    },
    { path: "iconStyle.shape", title: "Tile shape", kind: "chips", options: [ch("squircle", "Squircle"), ch("rounded", "Rounded"), ch("circle", "Circle"), ch("borderless", "No tile")] },
    {
      path: "folderStyle.theme",
      title: "Dock folders",
      kind: "chips",
      options: [ch("accent", "Accent"), ch("obsidian", "Obsidian"), ch("cobalt", "Cobalt"), ch("emerald", "Emerald"), ch("amber", "Amber"), ch("rose", "Rose")],
    },
    { path: "cursorFx.glowTrail", title: "Pointer glow trail", kind: "toggle" },
    { path: "cursorFx.shakeToFind", title: "Shake to find the pointer", kind: "toggle" },
  ],
  colour: [
    { path: "theme.customAccent", title: "Accent", kind: "swatches" },
    { path: "theme.accentStrength", title: "How much accent", kind: "chips", options: [ch("subtle", "Subtle"), ch("balanced", "Balanced"), ch("vivid", "Vivid")] },
    { path: "theme.borderRadius", title: "Roundness", kind: "slider", unit: "px" },
    { path: "theme.glassOpacity", title: "Solid or see-through", kind: "slider" },
    { path: "theme.uiScale", title: "Text and panel size", kind: "slider", unit: "%" },
  ],
  motion: [
    { path: "theme.motion", title: "Animation", kind: "chips", options: [ch("system", "Like Windows"), ch("reduce", "Less"), ch("full", "Full")] },
    { path: "dock.magnification", title: "Dock magnify", kind: "chips", options: [ch("off", "Off"), ch("subtle", "Subtle"), ch("classic", "Classic")] },
    { path: "dock.launchAnimation", title: "When an app opens", kind: "chips", options: [ch("none", "Still"), ch("lift", "Lift"), ch("bounce", "Bounce"), ch("jelly", "Jelly")] },
  ],
};

/** Accent swatches offered in Simple (any colour is one click away in Advanced). */
export const ACCENT_SWATCHES: { name: string; hex: string }[] = [
  { name: "Blue", hex: "#60A5FA" },
  { name: "Cyan", hex: "#22D3EE" },
  { name: "Emerald", hex: "#34D399" },
  { name: "Amber", hex: "#F59E0B" },
  { name: "Orange", hex: "#F97316" },
  { name: "Rose", hex: "#F472B6" },
  { name: "Violet", hex: "#A78BFA" },
  { name: "White", hex: "#FAFAFA" },
];

/** Dock shapes shown in Simple, in order (all eight are in Advanced). */
export const SIMPLE_DOCK_STYLES = ["floating", "slim", "taskbar", "islands", "minimal", "split"] as const;

/** Dock finishes shown in Simple: two of each family, the rest in Advanced. */
export const SIMPLE_DOCK_FINISHES = ["matte", "classic", "liquid", "hairline", "neon", "tint", "grove", "brushed"] as const;
