// Lens Buddy studio: small pictures of the Buddy. Every look in the Look panel is shown as the Buddy
// itself wearing it, drawn by the same renderer as the stage, so a picture can never promise a look
// the stage doesn't deliver. One hidden canvas draws them all, one at a time, and each is kept as an
// image: a panel of sixteen pictures costs one WebGL context, not sixteen. Where there is no graphics
// card to draw them, the processor does, as it does the stage.
import { useEffect, useRef, useState } from "react";
import { BuddyEngine, byItself } from "../engine";
import { paintFor, type RGB } from "../looks";
import { HEADS } from "../render/head";
import { bodyRig, soleY } from "../render/body";
import { graspBox, graspOf } from "../render/grasp";
import { STILL, partsOf } from "../reach";
import { SHOTS, fitFigure, frameAround, goneOver, layoutFor, withHeadroom, type Box, type Frame } from "../render/layout";
import { benchFor, type Drawer } from "../render/drawer";
import { afterFirstFigure, BuddyRenderError } from "../render/renderer";
import { buildFor, headScale, shapeKey } from "../render/shape";
import { riseOver } from "../render/wearMeshes";
import type { ClipAct } from "../clip";
import { goingFor } from "../gait";
import { moveById, type MoveGroup, type MoveId } from "../moves";
import { edgeY } from "../seat";
import { holdsSign, signNow } from "../sign";
import { STRETCHES, togetherPose, type Step, type TogetherKind } from "../together";
import { type Around, type BuddyPose, type BuddyRig, type BuddyShot, type BuddyStyle, type BuddyTemper, type MagicState, type WearSlot } from "../types";
import { inHand, wearNow, type Hold, type WearItem } from "../wear";

/** Head and shoulders, a touch wider than the bust shot, so the colours of the chest show too. */
const THUMB_FRAME: Frame = { zoom: 1.12, aim: 0.0 };
/** Pictures are drawn at this many device pixels square, sharp at twice the size they are shown. */
export const THUMB_PX = 168;
/** No more than this many are kept: every thing, outfit and look, twice over. A theme change draws new ones. */
const KEEP = 400;

let bench: { canvas: HTMLCanvasElement; renderer: Drawer; pose: BuddyPose; rig: BuddyRig } | null = null;
let cannot = false;
const made = new Map<string, string>();

/** On a sign in a small picture: ten past ten, as on a watch in a shop window, and five minutes left. These are kept, so a real clock would stand still. */
const ON_SIGN: { around: Pick<Around, "timer">; at: Date } = { around: { timer: { endsAtMs: null, remainingMs: 300_000, done: false } }, at: new Date(2026, 0, 1, 10, 10) };

/** What makes one picture different from another. */
export function thumbKey(style: BuddyStyle, light: boolean, accent: RGB): string {
  const worn = Object.values(style.wear).join(",");
  const tint = style.palette === "accent" ? accent.map((v) => Math.round(v * 255)).join(".") : style.palette === "own" ? (style.own ?? []).join(".") : "";
  const tints = Object.values(style.wearColour).join(",");
  const sign = holdsSign(style) ? signNow(style, ON_SIGN.around, ON_SIGN.at) : "";
  return [style.who, style.material, style.palette, style.eyes, style.hair, style.hairColour, style.lashes ? 1 : 0, style.mouth ? 1 : 0, worn, tints, shapeKey(style.shape), light ? "L" : "D", tint, sign].join("|");
}

/** What it does in a picture of a move: one of its own, what it shows for Lens, or standing there to be looked at from every side. */
export type ThumbAct = ClipAct | MoveId | Exclude<MagicState, "idle"> | TogetherKind | GoesAct;

/** What shows a temper best in a still picture: a move, and how far into it. */
const TEMPER_POSE: Record<BuddyTemper, [MoveId, number]> = { calm: ["blink", 1], curious: ["peek", 1], sleepy: ["doze", 1.15], playful: ["winkRight", 0.42] };
/** The moment that shows what it does for Lens best, in seconds. */
const LENS_BEST: Record<Exclude<MagicState, "idle">, number> = { thinking: 1.6, acting: 1.2, waiting: 1.4, done: 0.45, error: 0.4 };
const forLens = (act: ThumbAct): act is Exclude<MagicState, "idle"> => act in LENS_BEST;
/** What shows best what it does together with the person: half a breath in, one of the stretches, and a look out of the window. */
const TOGETHER_BEST: Record<TogetherKind, Pick<Step, "pose" | "best" | "air">> = { breathe: { air: 0.5 }, stretch: STRETCHES.leanL, eyes: STRETCHES.away };
const withYou = (act: ThumbAct): act is TogetherKind => act in TOGETHER_BEST;
/** Where it can be sent on the desktop: to the pointer, along with it, onto the Dock, for a walk (`Goal`). */
export type GoesAct = "pointer" | "follow" | "dock" | "walk";
/** What shows each best: so many block units a second, to the right or the left, and so long into it. On the Dock it sits. */
const GOES_BEST: Record<GoesAct, { speed: number; t: number }> = { pointer: { speed: 6.4, t: 1.12 }, follow: { speed: -1.9, t: 1.3 }, dock: { speed: 0, t: 1.2 }, walk: { speed: 1.9, t: 1.3 } };
const goesThere = (act: ThumbAct): act is GoesAct => act in GOES_BEST;

/** How the Buddy stands for a picture: at rest, with its arm holding something, in the manner of a temper, or in the middle of a move. */
function poseFor(hold: Hold | null, temper?: BuddyTemper, act?: ThumbAct): { pose: BuddyPose; rig: BuddyRig } {
  const engine = new BuddyEngine({ seed: 7 });
  engine.hold = hold;
  engine.settle();
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) engine.step(1 / 60);
  };
  run(hold ? 2 : 0.6);
  if (temper) {
    engine.temper = temper;
    run(1);
    engine.perform(TEMPER_POSE[temper][0]);
    run(TEMPER_POSE[temper][1]);
  }
  if (act && withYou(act)) {
    const step: Step = { say: "", how: "", aloud: "", seconds: 5, ...TOGETHER_BEST[act] };
    engine.join(() => togetherPose(act, [step], { step: 0, t: step.seconds, since: step.seconds, waits: null, over: null, from: null }, true));
    run(1.5);
  } else if (act && goesThere(act)) {
    const { speed, t } = GOES_BEST[act];
    if (speed) {
      // As fast as that all the while: a leg of a way, in block units.
      const does = goingFor([{ kind: "feet", secs: 3, dx: speed * 3, dy: 0, up: 0, down: 0, top: 0, px: 1 }], 1);
      for (let i = 0; i <= t * 60; i++) {
        engine.desk(does(i / 60));
        engine.step(1 / 60);
      }
    } else {
      engine.sit("edge");
      run(t);
    }
  } else if (act && act !== "round") {
    if (forLens(act)) engine.setMagic(act);
    else engine.perform(byItself(act));
    run(forLens(act) ? LENS_BEST[act] : moveById(act).best);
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
export function heldFrame({ id, hold }: Pick<WearItem, "id" | "hold">, pose: BuddyPose, style: Pick<BuddyStyle, "who" | "shape">): Frame {
  const build = buildFor(style.who, style.shape);
  return frameAround(graspBox(id, graspOf(hold, build, bodyRig(pose, build))));
}

/** How near each kind of move is looked at: the least of it that is in the picture, in block units, from the crown down. */
const LEAST: Record<MoveGroup, number> = { eyes: 0.5, face: 0.7, head: 0.8, rest: 0.8, hands: 1.15, body: 2.3, dances: 2.3 };
/** A hand is in the picture of what is done with the hands, or by the face, once it is higher than this. */
const RAISED = 0.72;
/** What each is looked at as. A sulk is mostly its folded arms, and with a sign in its hands what is on that is to be read. */
const groupOf = (act: ThumbAct, sign: boolean): MoveGroup => {
  const group = act === "round" || withYou(act) || goesThere(act) ? "body" : forLens(act) || act === "sulk" ? "hands" : moveById(act).group;
  return sign && LEAST[group] < LEAST.hands ? "hands" : group;
};

/** Where the picture of a move looks: at all that it reaches, no nearer than the others of its kind. */
export function actFrame(act: ThumbAct, pose: BuddyPose, style: BuddyStyle): Frame {
  const { head, hands, held, legs } = partsOf(style, pose);
  const group = groupOf(act, Boolean(inHand(style)?.hold?.both)), whole = group === "body" || group === "dances", up = group === "hands" || group === "face";
  // Whole, all of it is in it, and the ground it stands on or is up in the air from. Closer, its hands are when they are up.
  const all: Box[] = [head, ...[...hands, ...held].filter((box) => whole || (up && box.y0 < RAISED)), ...(whole ? legs : [])];
  const x0 = Math.min(...all.map((b) => b.x0)), x1 = Math.max(...all.map((b) => b.x1)), y0 = Math.min(...all.map((b) => b.y0));
  const y1 = Math.max(y0 + LEAST[group], ...(whole ? [soleY(buildFor(style.who, style.shape)), ...all.map((b) => b.y1)] : []));
  const size = Math.max(x1 - x0, y1 - y0) * 1.08, unit = THUMB_PX / size;
  return { zoom: unit / layoutFor(THUMB_PX, THUMB_PX, { zoom: 1, aim: 0 }).unit, aim: (y0 + y1) / 2, side: (x0 + x1) / 2, whole: whole || group === "hands" };
}

/** What a picture is of: a style, and one place looked at closely, a temper or a move. */
export interface Thumb {
  style: BuddyStyle;
  item?: ThumbItem;
  temper?: BuddyTemper;
  act?: ThumbAct;
}

/** Ways of standing that have been worked out: for each thing it can hold, each temper and each move. */
const standing = new Map<string, { pose: BuddyPose; rig: BuddyRig }>();
function standFor(hold: string, held: Hold | null, { temper, act }: Pick<Thumb, "temper" | "act">): { pose: BuddyPose; rig: BuddyRig } {
  const key = `${hold}|${temper ?? ""}|${act ?? ""}`, stand = standing.get(key) ?? poseFor(held, temper, act);
  standing.set(key, stand);
  return stand;
}

/** What makes one picture a different one: what it is of, and how it is drawn. */
const pictureKey = ({ style, item, temper, act }: Thumb, light: boolean, accent: RGB): string => `${item ?? ""}|${temper ?? ""}|${act ?? ""}#${thumbKey(style, light, accent)}`;

/** A canvas a picture is put on that has more to it: one that is turned, for a move that goes over, or with a Dock to sit on. */
let table: HTMLCanvasElement | null = null;
function onTable(paint: (g: CanvasRenderingContext2D) => void): HTMLCanvasElement | null {
  table ??= document.createElement("canvas");
  table.width = table.height = THUMB_PX;
  const g = table.getContext("2d");
  if (g) paint(g);
  return g && table;
}
/** The Dock in a picture, as thick as this and drawn in this. */
const DOCK_PX = 30, DOCK_INK = { light: "rgba(24, 28, 38, 0.16)", dark: "rgba(255, 255, 255, 0.2)" };

/** A picture of the Buddy, as a data URL, or null where the Buddy can't be drawn. */
export function thumbFor(of: Thumb, light: boolean, accent: RGB): string | null {
  const { style, item, act } = of, key = pictureKey(of, light, accent);
  const had = made.get(key);
  if (had) return had;
  const b = open();
  if (!b || !b.renderer.ready) return null;
  if (b.canvas.width !== THUMB_PX) b.canvas.width = b.canvas.height = THUMB_PX;
  const held = item === "hand" || item === "whole" || act ? inHand(style) : null;
  const stand = held?.hold || of.temper || act ? standFor(held?.hold ? held.id : "", held?.hold ?? null, of) : { pose: b.pose, rig: b.rig };
  // Room over the head for its hair and its hat, as on the stage. A picture of one thing looks straight at it.
  const frame = act
    ? actFrame(act, stand.pose, style)
    : item === "hand"
    ? held ? heldFrame(held, stand.pose, style) : ITEM_FRAMES.whole
    : item
    ? ITEM_FRAMES[item]
    : withHeadroom(THUMB_FRAME, riseOver(HEADS[style.who], style.hair, style.wear.head), THUMB_PX, THUMB_PX, b.rig.size * headScale(style.shape));
  const paint = paintFor(style, light, accent);
  b.renderer.draw({ pose: stand.pose, rig: stand.rig, style, paint, light, frame, held, words: held && signNow(style, ON_SIGN.around, ON_SIGN.at) }, 2);
  const l = layoutFor(THUMB_PX, THUMB_PX, frame, 1, 1, stand.pose.glide), over = goneOver(l, frame, stand.pose, paint.squares > 0);
  const turned = over && onTable((g) => {
    g.translate(over.x, over.y);
    g.rotate(over.angle);
    g.drawImage(b.canvas, -over.x, -over.y);
  });
  // Its legs hang before it.
  const sat = act === "dock" && onTable((g) => {
    g.fillStyle = DOCK_INK[light ? "light" : "dark"];
    g.beginPath();
    g.roundRect(6, l.y + edgeY(buildFor(style.who, style.shape)) * l.unit, THUMB_PX - 12, DOCK_PX, 10);
    g.fill();
    g.drawImage(b.canvas, 0, 0);
  });
  const url = (turned || sat || b.canvas).toDataURL("image/png");
  if (made.size >= KEEP) made.delete(made.keys().next().value as string);
  made.set(key, url);
  return url;
}

/**
 * A large picture of the Buddy as it stands, for saving: `px` square, nothing behind it. Null where
 * the Buddy can't be drawn.
 */
export function portraitFor(of: BuddyStyle, light: boolean, accent: RGB, shot: BuddyShot, px = 1024): string | null {
  const b = open();
  if (!b || !b.renderer.ready) return null;
  b.canvas.width = b.canvas.height = px;
  const style = wearNow(of, STILL), held = inHand(style), size = b.rig.size * headScale(style.shape);
  const fitted = fitFigure(shot, SHOTS[shot], soleY(buildFor(style.who, style.shape)), !!held?.hold?.both);
  const frame = withHeadroom(fitted, riseOver(HEADS[style.who], style.hair, style.wear.head), px, px, size);
  const stand = held?.hold ? poseFor(held.hold) : { pose: b.pose, rig: b.rig };
  b.renderer.draw({ pose: stand.pose, rig: stand.rig, style, paint: paintFor(style, light, accent), light, frame, held, words: signNow(style, STILL.around) }, 1.5);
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
export function useThumbs(list: readonly ({ id: string } & Thumb)[], light: boolean, accent: RGB): Record<string, string> {
  const [pictures, setPictures] = useState<Record<string, string>>({});
  // After the first set, a change waits for the person to stop (a slider being dragged changes the
  // style many times a second); the pictures they have keep showing meanwhile.
  const started = useRef(false);
  // The list is rebuilt on every render; what matters is whether any picture would differ.
  const want = list.map((l) => `${l.id}=${pictureKey(l, light, accent)}`).join(";");
  useEffect(() => {
    let alive = true;
    let stop = () => {};
    const next = (i: number) => {
      if (!alive || i >= list.length) return;
      const { id, ...of } = list[i];
      // Its own shaders may still be compiling: it asks again in a moment.
      const b = open();
      if (b && !b.renderer.ready) {
        const t = window.setTimeout(() => next(i), 120);
        stop = () => window.clearTimeout(t);
        return;
      }
      const url = thumbFor(of, light, accent);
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
