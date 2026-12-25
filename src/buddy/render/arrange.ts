// Lens Buddy: where everything is for one frame. The pose, the look and the canvas come in, and out
// come the figure's joints, the head's place, and each thing that is worn: its mesh, its colour and
// how it is turned. Nothing here draws. The renderer hands it to the graphics card (renderer.ts), and
// where there is none the drawing on paper is made from the same (drawn.ts), so the two agree.
//
// Meshes are built the first time they are needed and kept, one of each for every view in a window.
import { cloudAt, type CloudBlobNow, type LookPaint, type RGB } from "../looks";
import { edgeY } from "../seat";
import type { BuddyPose, BuddyRig, BuddyStyle, BuddyWho, WearSlot } from "../types";
import { wearMain, type WearItem } from "../wear";
import { DEPTH, J, bodyRig, handShape, newBodyRig, type BodyRig, type Build } from "./body";
import { LIVELY } from "./bodyWear";
import { STANDS_UP, buildHair } from "./hair";
import { HEAD, HEADS, HEAD_RINGS, HEAD_SEGMENTS, buildHead } from "./head";
import { HEAD_H, floorUnder, fullness, layoutFor, type Frame, type Layout } from "./layout";
import { LYING, NO_FLOOR, WEAR_LOOSE, bendOf, trailOf, type Trail } from "./loose";
import { chain, identity, project, rotationX, rotationY, rotationZ, scaling, translation, type Mat4 } from "./mat4";
import { TOSS_MIDDLE } from "./props";
import { buildFor, headScale } from "./shape";
import { inkFor, type Written } from "./writing";
import { graspOf } from "./grasp";
import { COVERS_CROWN, HEAD_WEAR, ROUND_NECK, buildBodyWear, buildWear, wearScale } from "./wearMeshes";

/** Everything one frame needs. */
export interface Scene {
  pose: Readonly<BuddyPose>;
  rig: Readonly<BuddyRig>;
  /** Which body, which eyes and hair, and what it wears. */
  style: BuddyStyle;
  paint: LookPaint;
  /** The theme's scheme: light themes get frosted glass, dark themes dark glass. */
  light: boolean;
  frame: Frame;
  /** What is in its hand right now (wear.ts `inHand`), or null. */
  held: WearItem | null;
  /** How big what is in each place is drawn, while it comes or goes (changing.ts). Full size without it. */
  sizes?: Readonly<Record<WearSlot, number>>;
  /** What is on the sign it holds, when it holds one (sign.ts `signNow`). */
  words?: string | null;
}

export interface MeshData {
  positions: Float32Array;
  normals: Float32Array;
  /** What each vertex is made of (a thing that is worn), or how much of the hair is there. The head has none. */
  extra?: Float32Array;
  /** How thick the tube is that a vertex is on (mesh.ts). */
  thin?: Float32Array;
  indices: Uint16Array;
}

/** Something worn, ready to draw: its mesh, its colour, and where it is. */
export interface Worn {
  mesh: MeshData;
  main: RGB;
  see: Mat4;
  turn: Mat4;
  /** How far off its middle is. */
  away: number;
  /** What parts its near half from its far one: how much x and z count, as the viewer sees them. */
  part: readonly [number, number];
  /** How much of it melts away below the shoulders, as the body does close in: 0 none, 1 with the body, more for sooner. */
  melt: number;
  /** What it bends by where it hangs loose (loose.ts `bendOf`). */
  bend: Float32Array;
  /** How high the floor is, in its own space, for cloth that lies down there. */
  floor: number;
}

export interface Hair {
  front: readonly MeshData[];
  back: readonly MeshData[];
}

export interface Arranged {
  /** The live knobs, with the head's size as this shape has it. */
  rig: BuddyRig;
  l: Layout;
  /** 1 facing the viewer … -1 facing away. */
  facing: number;
  /** The body this is, and its joints in its own space: whoever draws it turns them. */
  build: Build;
  at: BodyRig;
  /** The shape of each hand, left then right (body.ts `handShape`), and for each foot the cosine and sine of how far its toes are up. */
  hands: Float32Array;
  toes: readonly [number, number, number, number];
  /** How strong the light on the floor is. */
  floor: number;
  /** Where on the canvas the floor is, in px from its top: what the body wears and holds goes no lower. Not in the middle of a flip. */
  ground: number;
  /** 0 a bust … 1 the whole figure. */
  full: number;
  /** The head: from its own space to the canvas, and to the viewer. */
  see: Mat4;
  turn: Mat4;
  trailing: Trail;
  /** Where the neck leaves the head, in block units. */
  neckX: number;
  neckY: number;
  head: MeshData;
  hair: Hair;
  onHead: Worn[];
  /** What is on the head and goes round the neck as well (a helmet). */
  roundNeck: Worn[];
  back: Worn | null;
  atNeck: Worn | null;
  neckAndBack: Worn[];
  /** The same, for the half that is drawn before the body. */
  behindBody: Worn[];
  inHand: Worn | null;
  /** Whether the hand that holds it is on this side of the body: under 0 it is behind. */
  handSeen: number;
  /** The words on the card it holds, while its face is seen: they go over the finished picture (writing.ts). */
  written: Written | null;
  /** The Lens cloud: its colours, the lens it is seen through (block units), how bright it is, and how much of it dark glass keeps far from it. */
  cloud: { blobs: readonly CloudBlobNow[]; x: number; y: number; rx: number; ry: number; bright: number; kept: number };
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (from: number, to: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/**
 * The lens the Lens cloud is seen through: its middle and radii in block units. The orb is a circle;
 * the Buddy is taller than wide, so its lens is an upright oval. One is laid over the bust for the
 * closer shots and one over the whole figure for the full shot; the view glides between them.
 *
 * The one over the whole figure has its middle at the chest, where the colours gather, and reaches
 * down to the soles (about 1.94) and nearly out to a hand held straight out to the side (about
 * 0.95). `reach` spreads each colour that much further, so the cloud fills a lens that size.
 */
export const CLOUD_LENS = { x: 0, y: 0.07, rx: 0.64, ry: 0.92, reach: 0.8 };
export const CLOUD_LENS_FULL = { x: 0, y: 0.48, rx: 0.9, ry: 1.5, reach: 1.2 };
/**
 * How much of the cloud's nearest colour dark glass keeps where the cloud itself does not reach.
 * Close in it is a little, so a dark edge frames the face. With the whole figure showing it is
 * more: arms and legs spend their time out at the edge of the lens, and must not vanish there.
 */
export const CLOUD_KEPT = 0.22;
export const CLOUD_KEPT_FULL = 0.58;

/** How far the camera stands from the head, in head heights, at each end of the "Lens" knob. */
const CAMERA_FAR = 7.5;
const CAMERA_NEAR = 1.85;
/** What is worn ends this far under the soles (block units), which leaves room for the line round it. */
const ENDS_UNDER = 0.025;
/** How far off the eye is from what is on the body, in block units. The body is seen straight on, so it is far. */
export const FAR_OFF = 40;

const kept = <V>(make: (key: string) => V) => {
  const all = new Map<string, V>();
  return (key: string): V => {
    let one = all.get(key);
    if (one === undefined) all.set(key, (one = make(key)));
    return one;
  };
};
const headMesh = kept((who): MeshData => buildHead(HEAD_RINGS, HEAD_SEGMENTS, HEADS[who as BuddyWho]));
/** The same head with a seventh of the corners, for a small picture the processor draws (paper.ts). */
export const plainHead = kept((who): MeshData => buildHead(24, 36, HEADS[who as BuddyWho]));
const hairMesh = kept((key): Hair => {
  const [who, hair, tucked] = key.split(":");
  return buildHair(hair as BuddyStyle["hair"], HEADS[who as BuddyWho], tucked === "tucked");
});
const wearMesh = kept((key): MeshData | null => {
  const [who, id, over] = key.split(":");
  return buildWear(id, HEADS[who as BuddyWho], over as BuddyStyle["hair"]);
});
const bodyWearMesh = kept((id): MeshData | null => buildBodyWear(id));

const meshes = {
  head: (who: BuddyWho): MeshData => headMesh(who),
  hair: (who: BuddyWho, hair: BuddyStyle["hair"], tucked: boolean): Hair => hairMesh(`${who}:${hair}:${tucked ? "tucked" : "out"}`),
  // Only what is on the head is fitted to the hair. What is on the face is the same under any.
  onHead: (who: BuddyWho, id: string, hair: BuddyStyle["hair"]): MeshData | null => (id === "none" ? null : wearMesh(`${who}:${id}:${HEAD_WEAR.includes(id) ? hair : "none"}`)),
  onBody: (id: string): MeshData | null => (id === "none" ? null : bodyWearMesh(id)),
};

/** `joints` is written over, so a view can use the same each frame. */
export function arrange(scene: Scene, w: number, h: number, joints: BodyRig = newBodyRig()): Arranged {
  const { pose, paint, frame, style, held } = scene;
  // The head's size is the live knob times the shape's own.
  const rig = { ...scene.rig, size: scene.rig.size * headScale(style.shape) };
  const l = layoutFor(w, h, frame, pose.presence, pose.grow, pose.glide);
  const facing = Math.cos(pose.bodyTurn);
  const build = buildFor(style.who, style.shape);
  const at = bodyRig(pose, build, joints);
  const hands = new Float32Array(24), [toeL, toeR] = at.toes, hold = held?.hold;
  handShape({ curl: pose.curlL, finger: pose.fingerL, thumb: pose.thumbL }, hold?.grip ?? 0, hands, 0);
  handShape({ curl: pose.curlR, finger: pose.fingerR, thumb: pose.thumbR }, hold?.both ? hold.grip : 0, hands, 12);
  const full = fullness(frame);

  // The head: turned about the neck, seen by a camera straight in front of it. Its chin stays on
  // the neck whatever its size, and it rides with the body as that sways, dips or hops.
  const headPx = HEAD_H * l.unit * rig.size;
  const away = lerp(CAMERA_FAR, CAMERA_NEAR, rig.lens);
  const focal = (2 * away * headPx) / h;
  const near = Math.max(0.1, away - 1.6), far = away + 1.6;
  const lens = new Float32Array(16);
  lens[0] = (focal * h) / w;
  lens[5] = focal;
  lens[10] = (far + near) / (near - far);
  lens[11] = -1;
  lens[14] = (2 * far * near) / (near - far);
  const cx = l.x + at.headX * l.unit, cy = l.y + at.headY * l.unit - 0.5 * headPx;
  const place = translation((cx / w) * 2 - 1, 1 - (cy / h) * 2, 0);
  const [px, py, pz] = HEAD.pivot;
  const turn: Mat4 = chain(
    translation(0, pose.lift, pose.lean - away),
    translation(px, py, pz),
    rotationY(pose.yaw),
    rotationX(-pose.pitch),
    rotationZ(pose.roll),
    translation(-px, -py, -pz),
  );
  const see: Mat4 = chain(place, lens, turn);

  // Where the neck leaves the head, so the neck can follow it.
  const neck = project(see, HEAD.neck);

  // A thing on its way on or off is drawn smaller, about the middle of what it is on.
  const sized = (slot: WearSlot, m: Mat4): Mat4 => {
    const k = scene.sizes?.[slot] ?? 1;
    return k === 1 ? m : chain(m, scaling(k, k, k));
  };
  // A contrast theme has one colour for all of it, whatever colours the person gave each thing.
  const mainOf = (slot: WearSlot): RGB => (paint.plain ? paint.wear[0] : wearMain(style, slot, paint.wear[0]));
  // Long hair, a cape and a balloon come after what they hang from.
  const trailing = trailOf.head(pose, 1 / (HEAD_H * rig.size));
  const onHead = (["head", "face"] as const).flatMap((slot): Worn[] => {
    const id = style.wear[slot], mesh = meshes.onHead(style.who, id, style.hair);
    return mesh
      ? [{ mesh, main: mainOf(slot), see: sized(slot, see), turn: sized(slot, turn), away, part: [0, 1], melt: 0, bend: bendOf(WEAR_LOOSE[id], turn, trailing), floor: NO_FLOOR }]
      : [];
  });
  // What the body wears and holds, where it is a mesh of its own: seen straight on, as the body is.
  const flat = identity();
  flat[0] = (2 * l.unit) / w;
  flat[5] = (2 * l.unit) / h;
  flat[10] = -0.25;
  flat[12] = (2 * (l.x + at.shoulderX * l.unit)) / w - 1;
  flat[13] = 1 - (2 * (l.y + at.drop * l.unit)) / h;
  const spun = rotationY(pose.bodyTurn);
  // What is on its back meets the floor it stands on, or the edge it sits on.
  const onFloor = Math.abs(pose.flip) < 0.002, floorY = lerp(at.ground[1], edgeY(build), pose.edge);
  const grasp = graspOf(hold, build, at), handX = grasp.x - at.shoulderX, handY = at.drop - grasp.y;
  const handSeen = facing * grasp.z - Math.sin(pose.bodyTurn) * handX;
  // The body is wider than it is deep, so turned, its near half is not simply what is nearer the
  // viewer: it is what lies on the side of it that can be seen. That side ends where the outline
  // of an oval as wide and as deep as the chest is.
  const across = Math.sin(pose.bodyTurn), wide = 1 / build.slope[1] ** 2, deep = 1 / (build.chest[1] * DEPTH.chest) ** 2;
  const part = [across * facing * (deep - wide), across * across * wide + facing * facing * deep] as const;
  const onBody = (slot: "neck" | "back" | "hand", id: string): Worn | null => {
    const mesh = meshes.onBody(id);
    if (!mesh) return null;
    const own: Mat4[] = [spun];
    if (slot === "hand") {
      own.push(translation(handX, handY, grasp.z));
      if (hold?.both) own.push(rotationZ(grasp.tip), rotationY(grasp.turn));
    }
    const life = LIVELY[id];
    if (life) {
      const way = Math.sin(pose.cloud * life.pace) * life.far;
      const [ax, ay, az] = life.at;
      own.push(translation(ax, ay, az), life.does === "folds" ? scaling(1 - Math.abs(life.far) + way, 1, 1) : life.does === "swings" ? rotationZ(way) : rotationY(way), translation(-ax, -ay, -az));
    }
    own.push(slot === "hand" ? scaling(grasp.size) : scaling(...wearScale(build, slot)));
    // Thrown in the air, it goes round head over heels as it rises and falls, and lands as it was.
    if (slot === "hand" && pose.tossTurn) own.push(translation(0, TOSS_MIDDLE + pose.tossUp, 0), rotationX(-pose.tossTurn), translation(0, -TOSS_MIDDLE, 0));
    const placed = sized(slot, chain(...own));
    const loose = WEAR_LOOSE[id], bend = bendOf(loose, spun, slot === "hand" ? trailOf.hand(pose) : trailOf.body(pose));
    const floor = loose?.lies && onFloor ? (at.drop - floorY + LYING.over) / placed[5] : NO_FLOOR;
    return { mesh, main: mainOf(slot), see: chain(flat, placed), turn: chain(translation(0, 0, -FAR_OFF), placed), away: FAR_OFF, part, melt: 1 - full, bend, floor };
  };
  const back = onBody("back", style.wear.back);
  const atNeck = onBody("neck", style.wear.neck);
  const neckAndBack = [atNeck, back].filter((t) => t !== null);
  const inHand = held ? onBody("hand", held.id) : null;
  // A card's face is seen while it is turned to the viewer. Close in it melts away with the body, and arrives with it.
  const faces = inHand && scene.words ? inHand.turn[10] : 0, shown = smooth(0.4, 1, full) * smooth(0, 0.75, pose.presence);
  const written = inHand && scene.words && faces > 0.02 && shown > 0.004 ? { words: scene.words, ink: inkFor(paint), paper: paint.pencil > 0 ? paint.natural[0] : null, see: inHand.see, shown } : null;
  return {
    rig, l, facing, build, at, hands, toes: [Math.cos(toeL), Math.sin(toeL), Math.cos(toeR), Math.sin(toeR)], floor: paint.floorStrength * floorUnder(pose.flip) * (1 - pose.aloft), ground: onFloor ? l.y + (floorY + ENDS_UNDER * (1 - pose.edge)) * l.unit : Infinity, full, see, turn, trailing,
    neckX: ((neck[0] * 0.5 + 0.5) * w - l.x) / l.unit,
    neckY: ((0.5 - neck[1] * 0.5) * h - l.y) / l.unit,
    head: meshes.head(style.who),
    // A hat sits on the hair, and a hat that covers the crown has the bun tucked under it.
    hair: meshes.hair(style.who, style.hair, COVERS_CROWN.includes(style.wear.head) && STANDS_UP.includes(style.hair)),
    onHead,
    // Its far side is behind the neck.
    roundNeck: ROUND_NECK.includes(style.wear.head) ? onHead.slice(0, 1) : [],
    back, atNeck, neckAndBack,
    // What hangs from the neck is gone before the body in front of it starts to melt, or it would show through.
    behindBody: neckAndBack.map((t) => (t === atNeck ? { ...t, melt: t.melt * 7 } : t)),
    inHand, handSeen, written,
    cloud: {
      blobs: cloudAt(pose.cloud, paint.hues).map((b) => ({ ...b, reach: b.reach * lerp(CLOUD_LENS.reach, CLOUD_LENS_FULL.reach, full) })),
      x: CLOUD_LENS.x + pose.bodyShift * 0.5 + pose.sway * 0.6,
      y: lerp(CLOUD_LENS.y, CLOUD_LENS_FULL.y, full),
      rx: lerp(CLOUD_LENS.rx, CLOUD_LENS_FULL.rx, full),
      ry: lerp(CLOUD_LENS.ry, CLOUD_LENS_FULL.ry, full),
      bright: 0.5 + 0.58 * pose.energy,
      kept: lerp(CLOUD_KEPT, CLOUD_KEPT_FULL, full),
    },
  };
}
