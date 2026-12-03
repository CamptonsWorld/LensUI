// Lens Pets: the surfaces a pet can stand on and climb (docs/plans/pets.md §5). Pure geometry over PetWorld.
// Coordinates: logical px of one display's pet window. A pet's anchor is its feet: x = centre, y = bottom.
import type { PetSettings, PetWorld, Rect } from "../types";

export type Floor = PetWorld["floors"][number];
export type Wall = PetWorld["walls"][number];
export interface Box { w: number; h: number }

/** A 32px sprite at 2x zoom; the surface passes the real size. */
export const DEFAULT_BOX: Box = { w: 64, h: 64 };
/** Windows smaller than this are tool tips and popups, not furniture. */
export const MIN_WINDOW = { w: 120, h: 80 };

const covers = (f: Floor, x: number) => x >= f.x && x <= f.x + f.w;

/** The ground, which every world has; synthesised if a hand-made world forgot it. */
export function groundOf(world: PetWorld): Floor {
  return world.floors.find((f) => f.kind === "ground") ?? { x: 0, y: world.height, w: world.width, kind: "ground" };
}

/** The highest floor at or below y under x. minY drops floors too close to the top for the pet to fit under. */
export function floorBelow(world: PetWorld, x: number, y: number, minY = 0): Floor {
  let best: Floor | null = null;
  for (const f of world.floors) {
    if (f.y < y - 0.5 || f.y < minY || f.y > world.height || !covers(f, x)) continue;
    if (!best || f.y < best.y) best = f;
  }
  return best ?? groundOf(world);
}

/** The floor the feet rest on right now, or null if it moved or closed under the pet. */
export function floorAt(world: PetWorld, x: number, y: number, tol = 0.5): Floor | null {
  for (const f of world.floors) if (Math.abs(f.y - y) <= tol && covers(f, x)) return f;
  if (Math.abs(y - world.height) <= tol) return groundOf(world);
  return null;
}

/** The first floor crossed while falling from yFrom to yTo, so a fast fall can't tunnel through a thin window top. */
export function landing(world: PetWorld, x: number, yFrom: number, yTo: number, minY = 0): Floor | null {
  if (yTo < yFrom) return null;
  const f = floorBelow(world, x, yFrom, minY);
  return f.y <= yTo ? f : null;
}

/** Pets never leave the screen (the eSheep bug): the whole box stays inside the display. */
export function clampToDisplay(world: PetWorld, x: number, y: number, box: Box = DEFAULT_BOX): { x: number; y: number } {
  const hw = Math.min(box.w / 2, world.width / 2);
  const h = Math.min(box.h, world.height);
  return { x: Math.min(Math.max(x, hw), world.width - hw), y: Math.min(Math.max(y, h), world.height) };
}

/** Home, placed on a real floor and on screen. */
export function nearestHome(world: PetWorld, box: Box = DEFAULT_BOX): { x: number; y: number } {
  const c = clampToDisplay(world, world.home.x, world.home.y, box);
  return { x: c.x, y: floorBelow(world, c.x, c.y, box.h).y };
}

/** A climbable wall within reach of the pet's side in direction dir, overlapping its body. */
export function wallAt(world: PetWorld, x: number, y: number, dir: 1 | -1, box: Box = DEFAULT_BOX, reach = 4): Wall | null {
  const side = dir === 1 ? "right" : "left";
  const edge = x + (dir * box.w) / 2;
  for (const w of world.walls) {
    if (w.side !== side || Math.abs(w.x - edge) > reach) continue;
    if (y > w.y && y - box.h < w.y + w.h) return w;
  }
  return null;
}

export interface WorldInput {
  /** The work area (the display minus the taskbar), in logical px. Ground is its bottom. */
  width: number;
  height: number;
  dock?: Rect;
  topbar?: Rect;
  /** Visible top-level windows, any order. */
  windows: Rect[];
  walkOn: PetSettings["walkOn"];
}

/**
 * Builds floors and walls. Wall `side` is the side of the pet the wall is on while it climbs: a window's left edge
 * is a "right" wall (the pet is outside it, to its left), the display's left edge is a "left" wall.
 */
export function worldFrom(input: WorldInput): PetWorld {
  const { width, height, dock, topbar, windows, walkOn } = input;
  const floors: Floor[] = [{ x: 0, y: height, w: width, kind: "ground" }];
  const walls: Wall[] = [
    { x: 0, y: 0, h: height, side: "left" },
    { x: width, y: 0, h: height, side: "right" },
  ];
  const clipX = (r: Rect) => {
    const x0 = Math.max(0, r.x), x1 = Math.min(width, r.x + r.w);
    return x1 > x0 ? { x: x0, w: x1 - x0 } : null;
  };

  if (dock && walkOn.dock) {
    const c = clipX(dock);
    if (c && dock.y > 0 && dock.y < height) floors.push({ ...c, y: dock.y, kind: "dock" });
  }
  // The Top Bar hugs the top of the screen, so its top edge would put the pet off screen: it sits on the lower lip.
  const barBottom = topbar ? topbar.y + topbar.h : -Infinity;
  if (topbar && walkOn.topbar) {
    const c = clipX(topbar);
    if (c && barBottom > 0 && barBottom < height) floors.push({ ...c, y: barBottom, kind: "topbar" });
  }
  if (walkOn.windows) {
    for (const r of windows) {
      if (r.w < MIN_WINDOW.w || r.h < MIN_WINDOW.h) continue;
      const c = clipX(r);
      if (!c) continue;
      const underBar = topbar && r.y < barBottom && r.x < topbar.x + topbar.w && r.x + r.w > topbar.x;
      if (!underBar && r.y > 0 && r.y < height) floors.push({ ...c, y: r.y, kind: "window" });
      const y0 = Math.max(0, r.y), y1 = Math.min(height, r.y + r.h);
      if (y1 <= y0) continue;
      if (r.x > 0 && r.x < width) walls.push({ x: r.x, y: y0, h: y1 - y0, side: "right" });
      if (r.x + r.w > 0 && r.x + r.w < width) walls.push({ x: r.x + r.w, y: y0, h: y1 - y0, side: "left" });
    }
  }

  // Home is the right end of the Dock's rim when there is one, else the bottom-right corner, clear of the Start area.
  const dockFloor = floors.find((f) => f.kind === "dock");
  const home = dockFloor ? { x: dockFloor.x + dockFloor.w - 40, y: dockFloor.y } : { x: width - 48, y: height };
  return { width, height, floors, walls, home };
}
