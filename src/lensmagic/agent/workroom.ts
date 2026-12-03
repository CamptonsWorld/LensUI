// The Workroom skin's little scene: a pixel room where Lens Magic's helper sits at a desk and
// shows what it is doing (TribeCode's Office space, scaled down to one strip above the steps).
// Pure canvas drawing, no React: renderStrip() paints every frame of a pose side by side, and the
// panel slides that strip with CSS steps() on transform, so nothing animates from JavaScript
// (DESIGN.md §5.0 rule 7). Poses follow the run's presence, never a timer of their own.
// The person's pet from src/pets can take the helper's seat (docs/plans/agent-space.md › Workroom).

import type { MagicPresenceState } from "./presence";
import type { PetPose, PetSpec } from "../../pets/types";
import { drawPet, poseLength } from "../../pets/art/render";

export const SCENE_W = 128;
export const SCENE_H = 36;
export const FRAMES = 4;
/** The room is painted at this many canvas pixels per room pixel, so a 32 px pet fits the chair. */
export const ROOM_K = 2;

export type Scheme = "dark" | "light";

interface Palette {
  wall: string; wallEdge: string; floorA: string; floorB: string; sky: string; star: string; frame: string;
  desk: string; deskEdge: string; metal: string; screen: string; screenDim: string; ink: string;
  shell: string; shellEdge: string; body: string; chair: string; plant: string; pot: string;
  books: string[]; lens: string[]; bubble: string; bubbleEdge: string;
  amber: string; emerald: string; rose: string;
}

const DARK: Palette = {
  wall: "#17171c", wallEdge: "#222229", floorA: "#101014", floorB: "#141419", sky: "#1b2240", star: "#c7d2fe", frame: "#2c2c35",
  desk: "#3a3129", deskEdge: "#2a231d", metal: "#55555f", screen: "#0b0d12", screenDim: "#1a1d26", ink: "#a1a1aa",
  shell: "#d4d4d8", shellEdge: "#8b8b94", body: "#3f3f48", chair: "#26262d", plant: "#3f7a55", pot: "#6b4a3a",
  books: ["#7c5cff", "#38bdf8", "#f59e0b", "#e4e4e7", "#fb7185"], lens: ["#a78bfa", "#60a5fa", "#22d3ee", "#34d399"],
  bubble: "#fafafa", bubbleEdge: "#a1a1aa", amber: "#fbbf24", emerald: "#34d399", rose: "#fb7185",
};

const LIGHT: Palette = {
  wall: "#efeff2", wallEdge: "#dcdce2", floorA: "#e4e4e9", floorB: "#dadae0", sky: "#cfe3ff", star: "#ffffff", frame: "#c4c4cc",
  desk: "#b08a66", deskEdge: "#8d6c4f", metal: "#9a9aa4", screen: "#1f2230", screenDim: "#3a3e4f", ink: "#c7cad6",
  shell: "#fafafa", shellEdge: "#9a9aa4", body: "#6b6b76", chair: "#a3a3ad", plant: "#3f8a5a", pot: "#a9765a",
  books: ["#6d4cff", "#0ea5e9", "#d97706", "#52525b", "#e11d48"], lens: ["#8b5cf6", "#3b82f6", "#06b6d4", "#10b981"],
  bubble: "#ffffff", bubbleEdge: "#71717a", amber: "#d97706", emerald: "#15803d", rose: "#be123c",
};

const HEAD = ["..XXXX..", ".XXXXXX.", "XXXXXXXX", "XXXXXXXX", "XXXXXXXX", "XXXXXXXX", ".XXXXXX.", "..XXXX.."];

type Px = (x: number, y: number, w: number, h: number, c: string) => void;

function room(px: Px, p: Palette): void {
  px(0, 0, SCENE_W, 21, p.wall);
  px(0, 20, SCENE_W, 1, p.wallEdge);
  for (let y = 21; y < SCENE_H; y += 4) for (let x = 0; x < SCENE_W; x += 4) px(x, y, 4, 4, ((x + y) / 4) % 2 ? p.floorA : p.floorB);
  // Window with a sky.
  px(7, 3, 24, 13, p.frame);
  px(8, 4, 22, 11, p.sky);
  px(18, 4, 1, 11, p.frame);
  px(8, 9, 22, 1, p.frame);
  px(11, 6, 1, 1, p.star);
  px(25, 5, 1, 1, p.star);
  px(22, 12, 1, 1, p.star);
  // Shelf of books.
  px(98, 12, 22, 1, p.deskEdge);
  p.books.forEach((c, i) => px(99 + i * 4, 6 + (i % 2), 3, 6 - (i % 2), c));
  // Plant.
  px(120, 26, 5, 6, p.pot);
  px(119, 20, 2, 6, p.plant);
  px(122, 18, 2, 8, p.plant);
  px(124, 21, 2, 5, p.plant);
  // Desk, monitor, keyboard.
  px(40, 22, 46, 2, p.desk);
  px(40, 24, 46, 1, p.deskEdge);
  px(42, 25, 2, 9, p.deskEdge);
  px(82, 25, 2, 9, p.deskEdge);
  px(52, 9, 22, 12, p.metal);
  px(53, 10, 20, 10, p.screen);
  px(61, 21, 4, 1, p.metal);
  px(66, 21, 12, 1, p.metal);
  // Chair.
  px(92, 16, 3, 12, p.chair);
  px(86, 27, 9, 2, p.chair);
  px(89, 29, 2, 5, p.chair);
}

function head(px: Px, p: Palette, x: number, y: number, blink: boolean): void {
  HEAD.forEach((row, j) => [...row].forEach((ch, i) => ch === "X" && px(x + i, y + j, 1, 1, i === 0 || j === 7 ? p.shellEdge : p.shell)));
  // The lens face looks left at the screen: four bands, Lens's one rainbow moment.
  p.lens.forEach((c, j) => px(x + 1, y + 2 + j, 3, 1, blink && j > 0 && j < 3 ? p.shellEdge : c));
}

function screen(px: Px, p: Palette, st: MagicPresenceState, f: number): void {
  const x = 53, y = 10;
  if (st === "acting") {
    for (let i = 0; i < 4; i++) px(x + 2, y + 1 + i * 2, 4 + ((i * 7 + f * 3) % 12), 1, p.ink);
  } else if (st === "thinking") {
    for (let i = 0; i < 3; i++) px(x + 6 + i * 3, y + 5, 2, 2, i === f % 3 ? p.ink : p.screenDim);
  } else if (st === "waiting") {
    px(x + 4, y + 3, 12, 5, p.screenDim);
    px(x + 9, y + 4, 2, 2, p.amber);
    px(x + 9, y + 7, 2, 1, p.amber);
  } else if (st === "done") {
    [[5, 5], [6, 6], [7, 7], [8, 6], [9, 5], [10, 4], [11, 3], [12, 2]].forEach(([a, b]) => px(x + a + 1, y + b + 1, 1, 1, p.emerald));
  } else if (st === "error") {
    for (let i = 0; i < 5; i++) {
      px(x + 8 + i, y + 3 + i, 1, 1, p.rose);
      px(x + 12 - i, y + 3 + i, 1, 1, p.rose);
    }
  } else {
    px(x + 2, y + 2, 6, 1, p.screenDim);
    px(x + 2, y + 4, 10, 1, p.screenDim);
  }
}

function bubble(px: Px, p: Palette, st: MagicPresenceState, f: number): void {
  const bx = 75, by = 0;
  if (st !== "waiting" && st !== "done" && st !== "thinking") return;
  px(bx, by, 9, 7, p.bubbleEdge);
  px(bx + 1, by + 1, 7, 5, p.bubble);
  px(bx + 1, by + 7, 2, 1, p.bubbleEdge);
  if (st === "waiting") {
    px(bx + 4, by + 2, 1, 2, p.amber);
    px(bx + 4, by + 5, 1, 1, p.amber);
  } else if (st === "done") {
    [[2, 3], [3, 4], [4, 3], [5, 2], [6, 1]].forEach(([a, b]) => px(bx + a, by + b + 1, 1, 1, p.emerald));
  } else {
    for (let i = 0; i < 3; i++) px(bx + 2 + i * 2, by + 3, 1, 1, i <= f % 3 ? p.bubbleEdge : p.bubble);
  }
}

function helper(px: Px, p: Palette, st: MagicPresenceState, f: number): void {
  const bob = st === "done" && f % 2 ? -1 : 0;
  const hx = 84, hy = 11 + bob;
  px(85, 19 + bob, 7, 8, p.body);
  px(84, 27, 3, 5, p.body);
  head(px, p, hx, hy, st === "idle" && f === 3);
  if (st === "waiting") {
    // A raised hand: "this needs you" (TribeCode's office does the same).
    px(91, 9 - (f % 2), 2, 10, p.body);
    px(91, 7 - (f % 2), 2, 2, p.shell);
  } else if (st === "acting") {
    px(78, 20 + (f % 2), 7, 2, p.body);
    px(77, 21 + ((f + 1) % 2), 2, 1, p.shell);
  } else {
    px(80, 21, 5, 2, p.body);
  }
}

/** Which pet pose sits in for each presence (docs/plans/pets.md D3). */
export const PET_POSE_FOR: Record<MagicPresenceState, PetPose> = {
  idle: "sit",
  thinking: "think",
  acting: "work",
  waiting: "ask",
  done: "happy",
  error: "oops",
};

/**
 * Paints all frames of one pose side by side: FRAMES × SCENE_W × ROOM_K wide, SCENE_H × ROOM_K tall.
 * With a pet, the pet from src/pets takes the helper's seat at its own whole-pixel size.
 */
export function renderStrip(ctx: CanvasRenderingContext2D, st: MagicPresenceState, scheme: Scheme, pet?: PetSpec | null): void {
  const p = scheme === "light" ? LIGHT : DARK;
  const W = SCENE_W * ROOM_K;
  for (let f = 0; f < FRAMES; f++) {
    const ox = f * W;
    const px: Px = (x, y, w, h, c) => {
      ctx.fillStyle = c;
      ctx.fillRect(ox + x * ROOM_K, y * ROOM_K, w * ROOM_K, h * ROOM_K);
    };
    room(px, p);
    screen(px, p, st, f);
    if (pet) {
      const pose = PET_POSE_FOR[st];
      const n = Math.max(1, poseLength(pet, pose));
      const box = pet.size;
      // Feet on the floor beside the chair, facing the monitor (left).
      drawPet(ctx, pet, pose, f % n, 1, ox + 88 * ROOM_K - box / 2, 33 * ROOM_K - box, true);
    } else helper(px, p, st, f);
    bubble(px, p, st, f);
  }
}

/** A data URL of the strip, or "" where there is no canvas (tests). Cached per pose and scheme. */
const cache = new Map<string, string>();
export function stripUrl(st: MagicPresenceState, scheme: Scheme, pet?: PetSpec | null): string {
  const key = `${st}:${scheme}:${pet ? JSON.stringify(pet) : ""}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  let url = "";
  try {
    const c = document.createElement("canvas");
    c.width = SCENE_W * ROOM_K * FRAMES;
    c.height = SCENE_H * ROOM_K;
    const ctx = c.getContext("2d");
    if (ctx) {
      renderStrip(ctx, st, scheme, pet);
      url = c.toDataURL("image/png");
    }
  } catch {
    url = "";
  }
  cache.set(key, url);
  return url;
}
