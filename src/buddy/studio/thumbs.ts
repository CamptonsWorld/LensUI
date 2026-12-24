// Lens Buddy studio: small pictures of the Buddy. Every look in the Look panel is shown as the Buddy
// itself wearing it, drawn by the same renderer as the stage, so a picture can never promise a look
// the stage doesn't deliver. One hidden canvas draws them all, one at a time, and each is kept as an
// image: a panel of sixteen pictures costs one WebGL context, not sixteen. Where there is no graphics
// card to draw them, the processor does, as it does the stage.
import { useEffect, useRef, useState } from "react";
import { BuddyEngine } from "../engine";
import { paintFor, type RGB } from "../looks";
import { HEADS } from "../render/head";
import { J, bodyRig, soleY } from "../render/body";
import { SHOTS, fitFigure, frameAround, withHeadroom, type Frame } from "../render/layout";
import { benchFor, type Drawer } from "../render/drawer";
import { afterFirstFigure, BuddyRenderError } from "../render/renderer";
import { buildFor, headScale, shapeKey } from "../render/shape";
import { heldBox, riseOver, wearScale } from "../render/wearMeshes";
import type { MoveId } from "../moves";
import type { BuddyPose, BuddyRig, BuddyShot, BuddyStyle, BuddyTemper, WearSlot } from "../types";
import { inHand, wearById, type Hold } from "../wear";

/** Head and shoulders, a touch wider than the bust shot, so the colours of the chest show too. */
const THUMB_FRAME: Frame = { zoom: 1.12, aim: 0.0 };
/** Pictures are drawn at this many device pixels square, sharp at twice the size they are shown. */
export const THUMB_PX = 168;
/** No more than this many are kept: every thing, outfit and look, twice over. A theme change draws new ones. */
const KEEP = 400;

let bench: { canvas: HTMLCanvasElement; renderer: Drawer; pose: BuddyPose; rig: BuddyRig } | null = null;
let cannot = false;
const made = new Map<string, string>();

/** What makes one picture different from another. */
export function thumbKey(style: BuddyStyle, light: boolean, accent: RGB): string {
  const worn = Object.values(style.wear).join(",");
  const tint = style.palette === "accent" ? accent.map((v) => Math.round(v * 255)).join(".") : style.palette === "own" ? (style.own ?? []).join(".") : "";
  const tints = Object.values(style.wearColour).join(",");
  return [style.who, style.material, style.palette, style.eyes, style.hair, style.hairColour, style.lashes ? 1 : 0, style.mouth ? 1 : 0, worn, tints, shapeKey(style.shape), light ? "L" : "D", tint].join("|");
}

/** What shows a temper best in a still picture: a move, and how far into it. */
const TEMPER_POSE: Record<BuddyTemper, [MoveId, number]> = { calm: ["blink", 1], curious: ["peek", 1], sleepy: ["doze", 1.15], playful: ["winkRight", 0.42] };

/** How the Buddy stands for a picture: at rest, with its arm holding something, or in the manner of a temper. */
function poseFor(hold: Hold | null, temper?: BuddyTemper): { pose: BuddyPose; rig: BuddyRig } {
  const engine = new BuddyEngine({ seed: 7 });
  engine.hold = hold;
  engine.settle();
  const run = (frames: number) => {
    for (let i = 0; i < frames; i++) engine.step(1 / 60);
  };
  run(hold ? 120 : 36);
  if (temper) {
    engine.temper = temper;
    run(60);
    engine.perform(TEMPER_POSE[temper][0]);
    run(Math.round(TEMPER_POSE[temper][1] * 60));
  }
  return { pose: { ...engine.pose }, rig: { ...engine.rig } };
}

function open(): typeof bench {
  if (bench || cannot) return bench;
  try {
    // If the graphics driver drops the context, the next picture starts a fresh bench.
    const { canvas, drawer } = benchFor(THUMB_PX, THUMB_PX, () => {
      bench = null;
    }, { keep: true, round: false });
    bench = { canvas, renderer: drawer, ...poseFor(null) };
  } catch (e) {
    // There is no canvas at all: the tiles keep their plain colour swatches. Anything else is a real bug.
    if (!(e instanceof BuddyRenderError)) throw e;
    cannot = true;
  }
  return bench;
}

/** What a picture is of: one place, looked at closely, its hair, or the whole figure in an outfit. */
export type ThumbItem = WearSlot | "hair" | "whole";

/** Where the picture of one thing looks: close on the place it is worn. An outfit is seen from the hat to the knees. */
export const ITEM_FRAMES: Record<Exclude<ThumbItem, "hand">, Frame> = {
  whole: { zoom: 0.6, aim: 0.37 },
  hair: { zoom: 1.28, aim: -0.14 },
  head: { zoom: 1.5, aim: -0.34 },
  face: { zoom: 2.3, aim: -0.215 },
  neck: { zoom: 1.55, aim: 0.13 },
  back: { zoom: 0.62, aim: 0.46 },
};

/** Where the picture of something in the hand looks: it hangs, stands or floats wherever the arm that holds it is. */
export function heldFrame(id: string, pose: BuddyPose, style: Pick<BuddyStyle, "who" | "shape">): Frame {
  const build = buildFor(style.who, style.shape);
  const at = bodyRig(pose, build).joints;
  const x = at[J.handL * 2], y = at[J.handL * 2 + 1];
  const [k] = wearScale(build, "hand");
  const box = heldBox(id);
  return frameAround({ x0: x + box.x0 * k, x1: x + box.x1 * k, y0: y + box.y0 * k, y1: y + box.y1 * k });
}

/** Ways of standing that have been worked out: for each thing it can hold, and each temper. */
const standing = new Map<string, { pose: BuddyPose; rig: BuddyRig }>();
function standFor(key: string, hold: Hold | null, temper?: BuddyTemper): { pose: BuddyPose; rig: BuddyRig } {
  const stand = standing.get(key) ?? poseFor(hold, temper);
  standing.set(key, stand);
  return stand;
}

/** A picture of the Buddy in a style, as a data URL, or null where the Buddy can't be drawn. */
export function thumbFor(style: BuddyStyle, light: boolean, accent: RGB, item: ThumbItem | null = null, temper?: BuddyTemper): string | null {
  const key = `${item ?? ""}${temper ?? ""}#${thumbKey(style, light, accent)}`;
  const had = made.get(key);
  if (had) return had;
  const b = open();
  if (!b || !b.renderer.ready) return null;
  if (b.canvas.width !== THUMB_PX) b.canvas.width = b.canvas.height = THUMB_PX;
  const held = item === "hand" || item === "whole" ? wearById(style.wear.hand) : null;
  const stand = held?.hold ? standFor(held.id, held.hold) : temper ? standFor(temper, null, temper) : { pose: b.pose, rig: b.rig };
  // Room over the head for its hair and its hat, as on the stage. A picture of one thing looks straight at it.
  const frame = item === "hand"
    ? held ? heldFrame(held.id, stand.pose, style) : ITEM_FRAMES.whole
    : item
    ? ITEM_FRAMES[item]
    : withHeadroom(THUMB_FRAME, riseOver(HEADS[style.who], style.hair, style.wear.head), THUMB_PX, THUMB_PX, b.rig.size * headScale(style.shape));
  b.renderer.draw({ pose: stand.pose, rig: stand.rig, style, paint: paintFor(style, light, accent), light, frame, held }, 2);
  const url = b.canvas.toDataURL("image/png");
  if (made.size >= KEEP) made.delete(made.keys().next().value as string);
  made.set(key, url);
  return url;
}

/**
 * A large picture of the Buddy as it stands, for saving: `px` square, nothing behind it. Null where
 * the Buddy can't be drawn.
 */
export function portraitFor(style: BuddyStyle, light: boolean, accent: RGB, shot: BuddyShot, px = 1024): string | null {
  const b = open();
  if (!b || !b.renderer.ready) return null;
  b.canvas.width = b.canvas.height = px;
  const size = b.rig.size * headScale(style.shape);
  const fitted = fitFigure(shot, SHOTS[shot], soleY(buildFor(style.who, style.shape)));
  const frame = withHeadroom(fitted, riseOver(HEADS[style.who], style.hair, style.wear.head), px, px, size);
  const held = inHand(style);
  const stand = held?.hold ? poseFor(held.hold) : { pose: b.pose, rig: b.rig };
  b.renderer.draw({ pose: stand.pose, rig: stand.rig, style, paint: paintFor(style, light, accent), light, frame, held }, 1.5);
  const url = b.canvas.toDataURL("image/png");
  b.canvas.width = b.canvas.height = THUMB_PX;
  return url;
}

/** The next quiet moment, when the page has nothing more pressing to do. */
const quietly = (go: () => void): (() => void) => {
  if (typeof requestIdleCallback === "function") {
    const id = requestIdleCallback(go, { timeout: 200 });
    return () => cancelIdleCallback(id);
  }
  const id = window.setTimeout(go, 16);
  return () => window.clearTimeout(id);
};

/**
 * Pictures for a list of styles, by id. None is drawn before the Buddy itself is on the stage; then
 * they arrive one by one, a quiet moment apart, so opening the panel never holds the window still.
 * Until one arrives its tile shows a plain swatch.
 */
export function useThumbs(list: readonly { id: string; style: BuddyStyle; item?: ThumbItem; temper?: BuddyTemper }[], light: boolean, accent: RGB): Record<string, string> {
  const [pictures, setPictures] = useState<Record<string, string>>({});
  // After the first set, a change waits for the person to stop (a slider being dragged changes the
  // style many times a second); the pictures they have keep showing meanwhile.
  const started = useRef(false);
  // The list is rebuilt on every render; what matters is whether any picture would differ.
  const want = list.map((l) => `${l.id}=${l.item ?? ""}${l.temper ?? ""}#${thumbKey(l.style, light, accent)}`).join(";");
  useEffect(() => {
    let alive = true;
    let stop = () => {};
    const next = (i: number) => {
      if (!alive || i >= list.length) return;
      const { id, style, item, temper } = list[i];
      // Its own shaders may still be compiling: it asks again in a moment.
      const b = open();
      if (b && !b.renderer.ready) {
        const t = window.setTimeout(() => next(i), 120);
        stop = () => window.clearTimeout(t);
        return;
      }
      const url = thumbFor(style, light, accent, item ?? null, temper);
      if (url) setPictures((p) => (p[id] === url ? p : { ...p, [id]: url }));
      stop = quietly(() => next(i + 1));
    };
    const begin = () => {
      if (alive) stop = quietly(() => next(0));
    };
    if (started.current) {
      const t = window.setTimeout(begin, 300);
      stop = () => window.clearTimeout(t);
    } else {
      started.current = true;
      void afterFirstFigure().then(begin);
    }
    return () => {
      alive = false;
      stop();
    };
    // `want` stands for the list, the scheme and the accent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [want]);
  return pictures;
}
