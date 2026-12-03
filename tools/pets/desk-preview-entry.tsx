// Page for tools/pets/desk-preview.mjs: the real PetSurface over a fake desktop, with Tauri mocked. Rust's
// events (pet://env, pet://world, pet://settings) and Lens Magic's presence are sent from the script through
// window.__pet.emit; every pet_set_hit_rect report lands in window.__pet.hits.
import { mockIPC, mockWindows } from "@tauri-apps/api/mocks";
import { emit } from "@tauri-apps/api/event";
import React from "react";
import ReactDOM from "react-dom/client";
import "../../src/styles/tokens.css";
import "../../src/styles/global.css";

type Rect = { x: number; y: number; w: number; h: number };
const W = window as unknown as {
  __pet: { hits: (Rect & { held: boolean | null; t: number })[]; emit: typeof emit; world: unknown; env: unknown; ready: boolean };
  __petWorld: unknown;
};
const hits: W["__pet"]["hits"] = [];
const env = {
  fullscreen: false, game: false, locked: false, presenting: false, dnd: false, meeting: false, focus: false,
  onBattery: false, batterySaver: false, reducedMotion: false, idleMs: 0,
};
mockWindows("pet-main");
mockIPC(
  (cmd, args) => {
    const a = (args ?? {}) as Record<string, unknown>;
    switch (cmd) {
      case "pet_env": return env;
      case "pet_world": return W.__petWorld;
      case "pet_list": return [];
      case "pet_set_hit_rect":
        hits.push({ x: a.x as number, y: a.y as number, w: a.w as number, h: a.h as number, held: (a.held as boolean) ?? null, t: performance.now() });
        return null;
      default: return null;
    }
  },
  { shouldMockEvents: true },
);
W.__pet = { hits, emit, world: null, env, ready: false };

// The fake desktop behind the pet window: a Dock pill and two windows, drawn from the same world facts.
const world = W.__petWorld as { dock: Rect; topBar: Rect; windows: Rect[] };
const desk = document.getElementById("desk")!;
const box = (r: Rect, cls: string, label = "") => {
  const d = document.createElement("div");
  d.className = cls;
  Object.assign(d.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
  if (label) d.innerHTML = `<div class="bar"><i></i><i></i><i></i><span>${label}</span></div>`;
  desk.appendChild(d);
};
world.windows.forEach((r, i) => box(r, "win", i ? "Notes" : "Files"));
box(world.topBar, "topbar");
box(world.dock, "dock");

import("../../src/surfaces/PetSurface").then(({ PetSurface }) => {
  ReactDOM.createRoot(document.getElementById("root")!).render(<PetSurface />);
  W.__pet.ready = true;
});
