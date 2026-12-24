// Lens Buddy: the renderer. Draws one pose into a WebGL 2 canvas, transparent behind the Buddy, so
// it sits on any Lens surface. It owns no behaviour: the engine decides the pose, this draws it.
//
// A frame, back to front: what is worn on the back, and any hair that hangs behind the shoulders;
// the figure (one triangle, its shape worked out per pixel) with what it wears at its neck; the head
// (a 6,000-vertex mesh) with its hair and what it wears; then what a hand holds, and a hand that has
// come in front of the face. Seen from behind, the back's things come last instead. Meshes are built
// the first time they are needed and kept; nothing is read back from the GPU.
import { cloudAt, type LookPaint, type RGB } from "../looks";
import type { BuddyPose, BuddyRig, BuddyStyle, BuddyWho, WearSlot } from "../types";
import { wearMain, type WearItem } from "../wear";
import { DEPTH, J, bodyRig, jointDepths, newBodyRig } from "./body";
import { LIVELY } from "./bodyWear";
import { TURN_SIDE, buildFor, headScale, turnedBuild } from "./shape";
import { STANDS_UP, buildHair } from "./hair";
import { EYE_SHAPES, HEAD, HEADS, HEAD_RINGS, HEAD_SEGMENTS, buildHead } from "./head";
import { HEAD_H, fullness, layoutFor, type Frame, type Layout } from "./layout";
import { HAIR_LOOSE, WEAR_LOOSE, bendOf, trailOf, type Loose } from "./loose";
import { chain, identity, project, rotationX, rotationY, rotationZ, scaling, translation, type Mat4 } from "./mat4";
import { BODY_VERTEX, bodyFragment, HEAD_FRAGMENT, HEAD_VERTEX, roundFragment, WEAR_FRAGMENT, WEAR_VERTEX } from "./shaders";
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
}

/** The canvas cannot draw the Buddy: no WebGL 2, or the graphics driver refused the shaders. */
export class BuddyRenderError extends Error {}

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

const COMMON_UNIFORMS = [
  "uRes", "uBlock", "uTint", "uOrb", "uOrbCol", "uNebMap", "uNebula", "uRim", "uFeel", "uMat", "uPresence", "uCloud", "uCut",
] as const;
/** Every value each shader is handed. A test keeps these equal to what the shaders declare. */
export const BODY_UNIFORMS = [
  ...COMMON_UNIFORMS, "uBody", "uFrame", "uTorso", "uJ", "uArm", "uLeg", "uEnds", "uHands", "uFloor", "uGround", "uOne", "uOpacity",
] as const;
/** The round body's (shaders.ts roundFragment): the figure's, and how it is turned. */
export const ROUND_UNIFORMS = [...BODY_UNIFORMS, "uJz", "uSpin", "uDepth"] as const;
/**
 * One body at every angle. A view that can be turned draws the round body facing you too, once it
 * has compiled; until then (and where it never compiles) the flat figure stands in. When the round
 * body arrives after the flat one has been seen, it fades in over this long, once.
 */
export const ROUND_FADE_MS = 300;

export const HEAD_UNIFORMS = [
  ...COMMON_UNIFORMS, "uSee", "uTurn", "uEyeShape", "uEye", "uLids", "uEyeCol", "uHalo", "uHair", "uPart", "uHaloReach", "uFace", "uHang", "uTrail",
] as const;
export const WEAR_UNIFORMS = ["uSee", "uTurn", "uHang", "uTrail", "uOrb", "uOrbCol", "uWearCol", "uRim", "uPiece", "uPresence", "uCloud"] as const;

/** How far off the eye is from what is on the body, in block units. The body is seen straight on, so it is far. */
const FAR_OFF = 40;

interface Program<N extends string> {
  program: WebGLProgram;
  at: Record<N, WebGLUniformLocation | null>;
}

/** A mesh on the GPU. */
interface Shape {
  vao: WebGLVertexArrayObject;
  count: number;
}

/** Something worn, ready to draw: its mesh, its colour, and where it is. */
interface Worn {
  shape: Shape;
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
}

interface MeshData {
  positions: Float32Array;
  normals: Float32Array;
  extra?: Float32Array;
  indices: Uint16Array;
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

let shown = false;
const whenShown: (() => void)[] = [];
/** A view says so once it has drawn the Buddy where it can be seen (BuddyView). */
export function figureShown(): void {
  if (shown) return;
  shown = true;
  // For the Performance panel: how long the Buddy took to appear.
  performance.mark?.("lens-buddy:first-figure");
  for (const go of whenShown.splice(0)) go();
}
/**
 * Waits for the first Buddy drawn where it can be seen, or `most` milliseconds where none is. The
 * studio's small pictures wait on this: the Buddy itself comes first.
 */
export function afterFirstFigure(most = 2500): Promise<void> {
  if (shown) return Promise.resolve();
  return new Promise((go) => {
    const t = setTimeout(go, most);
    whenShown.push(() => {
      clearTimeout(t);
      go();
    });
  });
}
/** Whether a view has drawn the Buddy yet. */
export function figureWasShown(): boolean {
  return shown;
}

/** A program handed to the graphics driver, not yet known to have compiled. */
interface Started {
  program: WebGLProgram;
  vs: WebGLShader;
  fs: WebGLShader;
}
interface Linking {
  body: Started;
  front: Started;
  head: Started;
  wear: Started;
}

export class BuddyRenderer {
  private readonly gl: WebGL2RenderingContext;
  private body: Program<(typeof BODY_UNIFORMS)[number]> | null = null;
  /** The body shader's second program: the hands that have come in front of the head (shaders.ts bodyFragment). */
  private front: Program<(typeof BODY_UNIFORMS)[number]> | null = null;
  private head: Program<(typeof HEAD_UNIFORMS)[number]> | null = null;
  private wear: Program<(typeof WEAR_UNIFORMS)[number]> | null = null;
  /**
   * The round body, for a figure turned away from the viewer. It is compiled once the rest is
   * ready, away from the page, so it never holds up the first picture. Until then, or on a graphics
   * driver that will not build it, the flat figure is drawn, turned as far as it can be.
   */
  private round: Program<(typeof ROUND_UNIFORMS)[number]> | null = null;
  private roundLinking: Started | null = null;
  private roundFailed = false;
  /** When the round body was first drawn, and whether the flat figure had been seen before it. */
  private roundSince = 0;
  private flatSeen = false;
  private readonly depths = new Float32Array(16);
  private bodyShape: WebGLVertexArrayObject | null = null;
  private readonly heads = new Map<BuddyWho, Shape>();
  private readonly hairs = new Map<string, { front: Shape[]; back: Shape[] }>();
  private readonly wears = new Map<string, Shape | null>();
  private readonly bodyWears = new Map<string, Shape | null>();
  private buffers: WebGLBuffer[] = [];
  private shapes: WebGLVertexArrayObject[] = [];
  private lost = false;
  /** Programs the graphics driver is still compiling, away from the page (KHR_parallel_shader_compile). */
  private linking: Linking | null = null;
  private readonly parallel: { COMPLETION_STATUS_KHR: number } | null;
  private readonly tint = new Float32Array(12);
  private readonly orb = new Float32Array(18);
  private readonly orbCol = new Float32Array(18);
  private readonly wearCol = new Float32Array(21);
  private readonly joints = newBodyRig();

  /**
   * `onTrouble` hears about shaders that would not build, and a canvas that came back from the
   * graphics driver and could not be set up again. A canvas without WebGL 2 throws from the
   * constructor instead. `keep` holds each picture after it is shown, so it can be copied out of the
   * canvas (the studio's small pictures); a canvas that is only looked at goes without, which is
   * cheaper every frame.
   */
  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly onTrouble?: (why: BuddyRenderError) => void,
    { keep = false, round = true }: { keep?: boolean; round?: boolean } = {},
  ) {
    const gl = canvas.getContext("webgl2", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: true,
      depth: true,
      stencil: false,
      // A desktop companion should never wake the big graphics card.
      powerPreference: "low-power",
      preserveDrawingBuffer: keep,
    });
    if (!gl) throw new BuddyRenderError("WebGL 2 is not available here.");
    this.gl = gl;
    // Only a view that can be turned needs the round body (the small pictures never are).
    this.roundFailed = !round;
    this.parallel = gl.getExtension("KHR_parallel_shader_compile");
    canvas.addEventListener("webglcontextlost", this.onLost);
    canvas.addEventListener("webglcontextrestored", this.onRestored);
    this.build();
  }

  /**
   * False while the shaders are still being compiled, and while the graphics driver has taken the
   * canvas away (a driver update, the PC waking). Asking also looks whether the compiling is done:
   * a view asks once a frame and starts drawing when it is.
   */
  get ready(): boolean {
    if (this.linking && !this.lost) this.settle();
    return !this.lost && this.body !== null && this.front !== null && this.head !== null && this.wear !== null;
  }

  /** Where the Buddy is on the canvas for a scene, in canvas pixels: the view aims the pointer with it. */
  layout(scene: Pick<Scene, "frame" | "pose">): Layout {
    return layoutFor(this.gl.drawingBufferWidth, this.gl.drawingBufferHeight, scene.frame, scene.pose.presence, scene.pose.grow);
  }

  draw(scene: Scene): void {
    const gl = this.gl;
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    if (!this.ready || !this.body || !this.front || !this.head || !this.wear || w < 2 || h < 2) return;
    const { pose, paint, frame, style, held } = scene;
    // The head's size is the live knob times the shape's own.
    const rig = { ...scene.rig, size: scene.rig.size * headScale(style.shape) };
    const l = layoutFor(w, h, frame, pose.presence, pose.grow);
    // The round body at every angle; the flat figure only until it has compiled, or where it can't.
    const facing = Math.cos(pose.bodyTurn);
    const round = this.roundBody();
    const whole = buildFor(style.who, style.shape);
    const build = round ? whole : turnedBuild(whole, pose.bodyTurn, TURN_SIDE);
    const at = bodyRig(pose, build, this.joints);
    const full = fullness(frame);
    this.billow(pose.cloud, paint, full);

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
    const neckX = ((neck[0] * 0.5 + 0.5) * w - l.x) / l.unit;
    const neckY = ((0.5 - neck[1] * 0.5) * h - l.y) / l.unit;

    const headShape = this.headOf(style.who);
    // A hat sits on the hair, and a hat that covers the crown has the bun tucked under it.
    const hair = this.hairOf(style.who, style.hair, COVERS_CROWN.includes(style.wear.head) && STANDS_UP.includes(style.hair));
    // A thing on its way on or off is drawn smaller, about the middle of what it is on.
    const sized = (slot: WearSlot, m: Mat4): Mat4 => {
      const k = scene.sizes?.[slot] ?? 1;
      return k === 1 ? m : chain(m, scaling(k, k, k));
    };
    // A contrast theme has one colour for all of it, whatever colours the person gave each thing.
    const mainOf = (slot: WearSlot) => (paint.line > 1 ? paint.wear[0] : wearMain(style, slot, paint.wear[0]));
    // Long hair, a cape and a balloon come after what they hang from.
    const trailing = trailOf.head(pose, 1 / (HEAD_H * rig.size));
    const onHead = (["head", "face"] as const).flatMap((slot): Worn[] => {
      const id = style.wear[slot], shape = this.wearOf(style.who, id, style.hair);
      return shape
        ? [{ shape, main: mainOf(slot), see: sized(slot, see), turn: sized(slot, turn), away, part: [0, 1], melt: 0, bend: bendOf(WEAR_LOOSE[id], turn, trailing) }]
        : [];
    });
    /** What is on the head and goes round the neck as well (a helmet): its far side is behind the neck. */
    const roundNeck = ROUND_NECK.includes(style.wear.head) ? onHead.slice(0, 1) : [];
    // What the body wears and holds, where it is a mesh of its own: seen straight on, as the body is.
    const flat = identity();
    flat[0] = (2 * l.unit) / w;
    flat[5] = (2 * l.unit) / h;
    flat[10] = -0.25;
    flat[12] = (2 * (l.x + at.shoulderX * l.unit)) / w - 1;
    flat[13] = 1 - (2 * (l.y + at.drop * l.unit)) / h;
    const spun = rotationY(pose.bodyTurn);
    const handX = at.joints[J.handL * 2] - at.shoulderX, handY = at.drop - at.joints[J.handL * 2 + 1];
    // The flat figure's joints are already where the viewer sees them; the round one's turn with it.
    const handZ = round ? jointDepths(build, at, this.depths)[J.handL] : 0;
    const handSeen = round ? facing * handZ - Math.sin(pose.bodyTurn) * handX : 0;
    // The body is wider than it is deep, so turned, its near half is not simply what is nearer the
    // viewer: it is what lies on the side of it that can be seen. That side ends where the outline
    // of an oval as wide and as deep as the chest is.
    const across = Math.sin(pose.bodyTurn), wide = 1 / whole.slope[1] ** 2, deep = 1 / (whole.chest[1] * DEPTH.chest) ** 2;
    const part = [across * facing * (deep - wide), across * across * wide + facing * facing * deep] as const;
    const onBody = (slot: "neck" | "back" | "hand", id: string): Worn | null => {
      const shape = this.bodyWearOf(id);
      if (!shape) return null;
      const own: Mat4[] = [spun];
      if (slot === "hand") {
        const hand = translation(handX, handY, handZ);
        if (round) own.push(hand);
        else own.unshift(hand);
      }
      const life = LIVELY[id];
      if (life) {
        const way = Math.sin(pose.cloud * life.pace) * life.far;
        const [ax, ay, az] = life.at;
        own.push(translation(ax, ay, az), life.does === "folds" ? scaling(1 - Math.abs(life.far) + way, 1, 1) : life.does === "swings" ? rotationZ(way) : rotationY(way), translation(-ax, -ay, -az));
      }
      const placed = sized(slot, chain(...own, scaling(...wearScale(whole, slot))));
      const bend = bendOf(WEAR_LOOSE[id], spun, slot === "hand" ? trailOf.hand(pose) : trailOf.body(pose));
      return { shape, main: mainOf(slot), see: chain(flat, placed), turn: chain(translation(0, 0, -FAR_OFF), placed), away: FAR_OFF, part, melt: 1 - full, bend };
    };
    const back = onBody("back", style.wear.back);
    const atNeck = onBody("neck", style.wear.neck);
    const neckAndBack = [atNeck, back].filter((t) => t !== null);
    // What hangs from the neck is gone before the body in front of it starts to melt, or it would show through.
    const behindBody = neckAndBack.map((t) => (t === atNeck ? { ...t, melt: t.melt * 7 } : t));
    const inHand = held ? onBody("hand", held.id) : null;
    // A look you can see through must never show one part of the Buddy through another, so each
    // part first clears what is behind it.
    const seeThrough = paint.holo > 0 || paint.line > 0;

    gl.viewport(0, 0, w, h);
    gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(0, 0, 0, 0);
    gl.clearDepth(1);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthFunc(gl.LEQUAL);
    gl.frontFace(gl.CCW);
    gl.cullFace(gl.BACK);

    const headUniforms = (): void => {
      const u = this.head!.at;
      gl.useProgram(this.head!.program);
      this.common(u, scene, l, w, h, full);
      gl.uniformMatrix4fv(u.uSee, false, see);
      gl.uniformMatrix4fv(u.uTurn, false, turn);
      const eye = EYE_SHAPES[style.eyes];
      gl.uniform4f(u.uEyeShape, HEAD.eyeX, HEAD.eyeY, eye[0], eye[1]);
      gl.uniform4f(u.uEye, pose.eyeX, pose.eyeY, pose.eyeScale, pose.iris);
      gl.uniform4f(u.uLids, pose.blinkL, pose.blinkR, pose.smile, pose.squint);
      const lit = Math.min(1, Math.max(0, pose.glow / 0.45));
      gl.uniform4f(u.uEyeCol, paint.eye[0], paint.eye[1], paint.eye[2], lerp(0.5, 1, lit));
      gl.uniform4f(u.uHalo, paint.halo[0], paint.halo[1], paint.halo[2], paint.haloStrength * pose.glow);
      gl.uniform4f(u.uHair, paint.hair[0], paint.hair[1], paint.hair[2], paint.hairCover);
      gl.uniform1f(u.uHaloReach, 0.006 + pose.glowWidth * 0.05);
      gl.uniform4f(u.uFace, pose.face, pose.mouth, 0, pose.inner);
    };
    /**
     * Draws meshes with the head's program: once to clear what is behind, when the look is
     * see-through, then for real. `side` is which faces: the head only has an outside; hair is seen
     * from both (the inside of a bob shows beside the jaw).
     */
    const drawHead = (shapes: readonly Shape[], isHair: boolean, side: "outside" | "inside" = "outside", loose?: Loose): void => {
      const u = this.head!.at;
      const bend = bendOf(loose, turn, trailing);
      gl.uniform4fv(u.uHang, bend, 0, 4);
      gl.uniform4fv(u.uTrail, bend, 4, 4);
      gl.uniform4f(u.uPart, isHair ? 1 : 0, style.lashes ? 1 : 0, 0.16 * rig.size, style.mouth ? 1 : 0);
      gl.enable(gl.CULL_FACE);
      gl.cullFace(side === "inside" ? gl.FRONT : gl.BACK);
      for (const shape of shapes) {
        gl.bindVertexArray(shape.vao);
        if (seeThrough) {
          gl.uniform1f(u.uCut, 1);
          gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
          gl.drawElements(gl.TRIANGLES, shape.count, gl.UNSIGNED_SHORT, 0);
          gl.uniform1f(u.uCut, 0);
          gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        }
        gl.drawElements(gl.TRIANGLES, shape.count, gl.UNSIGNED_SHORT, 0);
      }
      gl.cullFace(gl.BACK);
    };

    const hangs = HAIR_LOOSE[style.hair];
    // Hair that hangs behind the shoulders: its inside, then its outside, so a soft edge on the
    // outside always has the inside behind it, whatever order the mesh is in.
    const hairBehind = (): void => {
      if (!hair.back.length) return;
      gl.enable(gl.DEPTH_TEST);
      headUniforms();
      drawHead(hair.back, true, "inside", hangs?.back);
      drawHead(hair.back, true, "outside", hangs?.back);
    };
    const x0 = Math.max(0, Math.floor(l.x - 1.25 * l.unit)), x1 = Math.min(w, Math.ceil(l.x + 1.25 * l.unit));
    const y0 = Math.max(0, Math.floor(l.y - 1.05 * l.unit)), y1 = Math.min(h, Math.ceil(l.y + (at.ground[1] + 0.18) * l.unit));
    const reach = x1 > x0 && y1 > y0;
    // A hand in front of the face, and what the left hand holds, are drawn after the head while the
    // figure is facing the viewer at all. Turned away, the head is in front of them.
    const handsAfter = reach && (held !== null || pose.handL > 0.004 || pose.handR > 0.004) && (!round || facing > 0.15);

    const wearProgram = this.wear;
    /**
     * Draws things that are worn, each in its own colour. `half` is -1 for only what is on the far
     * side of its middle, 1 for only what is on the near side, 0 for all of it: a thing that goes
     * round the body is drawn in two halves, one before the body and one after. The figure leaves no
     * depth behind it, so `alone` starts afresh, with nothing drawn so far able to cover them.
     * Glass is last in each mesh, so what is behind it is already there.
     */
    const wear = (things: readonly Worn[], half: -1 | 0 | 1, alone: boolean): void => {
      if (!things.length) return;
      if (alone) gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      const u = wearProgram.at;
      gl.useProgram(wearProgram.program);
      paint.wear.forEach((c: RGB, i) => this.wearCol.set(c, i * 3));
      paint.natural.forEach((c: RGB, i) => this.wearCol.set(c, 12 + i * 3));
      // On a dark desktop the dark parts of a hat need an edge to be seen at all.
      gl.uniform4f(u.uRim, paint.rim[0], paint.rim[1], paint.rim[2], scene.light ? 0.15 : 1);
      gl.uniform1f(u.uPresence, pose.presence);
      gl.uniform1f(u.uCloud, pose.cloud);
      gl.uniform3fv(u.uOrb, this.orb);
      gl.uniform3fv(u.uOrbCol, this.orbCol);
      for (const thing of things) {
        gl.uniformMatrix4fv(u.uSee, false, thing.see);
        gl.uniformMatrix4fv(u.uTurn, false, thing.turn);
        gl.uniform4f(u.uPiece, half * thing.part[0], half * thing.part[1], thing.away, thing.melt);
        gl.uniform4fv(u.uHang, thing.bend, 0, 4);
        gl.uniform4fv(u.uTrail, thing.bend, 4, 4);
        this.wearCol.set(thing.main, 0);
        gl.uniform3fv(u.uWearCol, this.wearCol);
        gl.bindVertexArray(thing.shape.vao);
        gl.drawElements(gl.TRIANGLES, thing.shape.count, gl.UNSIGNED_SHORT, 0);
      }
      if (alone) gl.clear(gl.DEPTH_BUFFER_BIT);
    };

    // 1. Everything on the far side of the body: what is in a hand that is behind it, the far half of
    // what goes round it, and, facing the viewer, the hair that hangs behind the shoulders. Seen from
    // behind, the far half of what the head wears is here too: whatever hangs below the head (a
    // monocle's chain) is then behind the neck.
    const fromFront = facing >= 0;
    if (inHand && !handsAfter && handSeen < 0) wear([inHand], 0, true);
    wear(behindBody, -1, true);
    if (fromFront) {
      wear(roundNeck, -1, true);
      hairBehind();
    } else wear(onHead, -1, true);

    // 2. The figure. Only the part of the canvas it can reach is shaded.
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    // The figure's values. The hands in front are drawn by a program of their own, handed the same.
    const bodyValues = (p: Program<(typeof BODY_UNIFORMS)[number]>) => {
      const b = p.at;
      gl.useProgram(p.program);
      this.common(b, scene, l, w, h, full);
      gl.uniform4f(b.uBody, neckX, neckY, at.shoulderX, at.drop);
      gl.uniform4f(b.uFrame, build.slope[0], build.slope[1], build.slope[2], full);
      gl.uniform4fv(b.uTorso, at.torso);
      gl.uniform2fv(b.uJ, at.joints);
      gl.uniform4f(b.uArm, build.armThick[0], build.armThick[1], build.armThick[2], build.hand);
      gl.uniform4f(b.uLeg, build.legThick[0], build.legThick[1], build.legThick[2], build.legThick[3]);
      gl.uniform4f(b.uEnds, build.neck, build.foot, held?.hold?.grip ?? 0, held ? 1 : 0);
      gl.uniform4f(b.uHands, pose.handL, pose.handR, at.thumbs[0], at.thumbs[1]);
      gl.uniform4f(b.uFloor, paint.floor[0], paint.floor[1], paint.floor[2], paint.floorStrength);
      gl.uniform4f(b.uGround, at.ground[0], at.ground[1], at.ground[2], at.ground[3]);
      gl.uniform1f(b.uOpacity, 1);
    };
    // The round body is handed the same, and how it is turned.
    const roundValues = (p: Program<(typeof ROUND_UNIFORMS)[number]>, handsOnly: boolean) => {
      bodyValues(p);
      const b = p.at;
      // Its neck rises to where the head's own neck is, as the flat body's does (the shader turns
      // that into the body's space).
      gl.uniform4f(b.uBody, neckX, neckY, at.shoulderX, at.drop);
      gl.uniform1fv(b.uJz, jointDepths(build, at, this.depths));
      gl.uniform4f(b.uSpin, facing, Math.sin(pose.bodyTurn), at.shoulderX, handsOnly ? 1 : 0);
      gl.uniform4f(b.uDepth, build.chest[1] * DEPTH.chest, build.waist[1] * DEPTH.waist, build.hips[1] * DEPTH.hips, build.chest[1] * DEPTH.chest * DEPTH.slope);
    };
    // 0 all flat … 1 all round: the round body fades in once, if the flat figure was seen first.
    let over = 0;
    if (round) {
      const now = performance.now();
      if (!this.roundSince) this.roundSince = now;
      over = this.flatSeen ? Math.min(1, (now - this.roundSince) / ROUND_FADE_MS) : 1;
    } else if (reach) this.flatSeen = true;
    const figure = (isRound: boolean, opacity: number): void => {
      const p = isRound && round ? round : this.body!;
      if (isRound && round) roundValues(round, false);
      else bodyValues(this.body!);
      const b = p.at;
      gl.uniform1f(b.uOpacity, opacity);
      gl.bindVertexArray(this.bodyShape);
      if (seeThrough && hair.back.length) {
        gl.uniform1f(b.uCut, 1);
        gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.uniform1f(b.uCut, 0);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    if (reach) {
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(x0, h - y1, x1 - x0, y1 - y0);
      if (over < 1) figure(false, Math.min(1, 2 * (1 - over)));
      if (round) figure(true, Math.min(1, 2 * over));
      gl.disable(gl.SCISSOR_TEST);
    }

    // 3. The near half of what goes round the body, then the head over it, and its hair. Seen from
    // behind, the hair that hangs behind the shoulders is in front of the back, and what is on the
    // back is in front of that: it waits until the end.
    if (fromFront) wear(neckAndBack, 1, true);
    else {
      wear(neckAndBack.filter((t) => t !== back), 1, true);
      hairBehind();
    }
    gl.enable(gl.DEPTH_TEST);
    headUniforms();
    // The inside of the hair goes down before the head: the head's soft outline then has hair
    // behind it wherever hair shows past the far cheek, not a gap.
    if (hair.front.length) drawHead(hair.front, true, "inside", hangs?.front);
    drawHead([headShape], false);
    if (hair.front.length) drawHead(hair.front, true, "outside", hangs?.front);

    // 4. What the head wears. What has been drawn already is not drawn again.
    if (fromFront) {
      wear(onHead.filter((t) => !roundNeck.includes(t)), 0, false);
      wear(roundNeck, 1, false);
    } else {
      wear(onHead, 1, false);
      if (back) wear([back], 1, true);
    }
    /** What it holds is on this side of the body: it goes over the figure, and the hand over it. */
    const holding = reach && inHand !== null && (handsAfter || handSeen >= 0);
    if (holding) wear([inHand], 0, true);

    // 5. A hand that has come in front of the face, and the hand that is closed round something.
    if (round && (handsAfter || holding)) {
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(x0, h - y1, x1 - x0, y1 - y0);
      roundValues(round, true);
      // From the side only the hand that holds something: the other is beyond the head.
      if (!handsAfter) gl.uniform4f(round.at.uHands, pose.handL, 0, at.thumbs[0], at.thumbs[1]);
      gl.bindVertexArray(this.bodyShape);
      if (seeThrough) {
        gl.uniform1f(round.at.uCut, 1);
        gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.uniform1f(round.at.uCut, 0);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disable(gl.SCISSOR_TEST);
    } else if (handsAfter) {
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(x0, h - y1, x1 - x0, y1 - y0);
      bodyValues(this.front);
      const b = this.front.at;
      gl.bindVertexArray(this.bodyShape);
      // First its shadow: what is behind gets darker and no more solid.
      gl.uniform1f(b.uCut, 2);
      gl.blendFuncSeparate(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.uniform1f(b.uCut, 0);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      if (seeThrough) {
        gl.uniform1f(b.uCut, 1);
        gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.uniform1f(b.uCut, 0);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disable(gl.SCISSOR_TEST);
    }
    gl.bindVertexArray(null);
  }

  /** Lets go of everything on the GPU. The canvas can be thrown away afterwards. */
  dispose(): void {
    this.canvas.removeEventListener("webglcontextlost", this.onLost);
    this.canvas.removeEventListener("webglcontextrestored", this.onRestored);
    this.release();
  }

  // ── Inside ───────────────────────────────────────────────────────────────────────────────────

  /** Where the Lens cloud's colours are this frame: one cloud, for the figure, the head and any lens it wears. */
  private billow(seconds: number, paint: LookPaint, full: number): void {
    const reach = lerp(CLOUD_LENS.reach, CLOUD_LENS_FULL.reach, full);
    cloudAt(seconds, paint.hues).forEach((b, i) => {
      this.orb[i * 3] = b.x;
      this.orb[i * 3 + 1] = b.y;
      this.orb[i * 3 + 2] = b.reach * reach;
      this.orbCol.set(b.colour, i * 3);
    });
  }

  private common(
    at: Record<(typeof COMMON_UNIFORMS)[number], WebGLUniformLocation | null>,
    scene: Scene, l: Layout, w: number, h: number, full: number,
  ): void {
    const gl = this.gl;
    const { pose, rig, paint, light } = scene;
    gl.uniform2f(at.uRes, w, h);
    gl.uniform3f(at.uBlock, l.x, l.y, l.unit);
    paint.tint.forEach((c: RGB, i) => this.tint.set(c, i * 3));
    gl.uniform3fv(at.uTint, this.tint);
    gl.uniform3fv(at.uOrb, this.orb);
    gl.uniform3fv(at.uOrbCol, this.orbCol);
    gl.uniform4f(
      at.uNebMap,
      CLOUD_LENS.x + pose.bodyShift * 0.5 + pose.sway * 0.6,
      lerp(CLOUD_LENS.y, CLOUD_LENS_FULL.y, full),
      lerp(CLOUD_LENS.rx, CLOUD_LENS_FULL.rx, full),
      lerp(CLOUD_LENS.ry, CLOUD_LENS_FULL.ry, full),
    );
    gl.uniform3f(at.uNebula, paint.nebula, 0.5 + 0.58 * pose.energy, lerp(CLOUD_KEPT, CLOUD_KEPT_FULL, full));
    gl.uniform4f(at.uRim, paint.rim[0], paint.rim[1], paint.rim[2], paint.rimStrength);
    gl.uniform4f(at.uFeel, light ? 1 : 0, paint.edge, paint.stars, Math.min(1, rig.shading + paint.shade));
    gl.uniform4f(at.uMat, paint.chrome, paint.holo, paint.line, paint.gloss);
    gl.uniform1f(at.uPresence, pose.presence);
    gl.uniform1f(at.uCloud, pose.cloud);
    gl.uniform1f(at.uCut, 0);
  }

  private headOf(who: BuddyWho): Shape {
    let shape = this.heads.get(who);
    if (!shape) {
      shape = this.shape(buildHead(HEAD_RINGS, HEAD_SEGMENTS, HEADS[who]));
      this.heads.set(who, shape);
    }
    return shape;
  }

  private hairOf(who: BuddyWho, hair: BuddyStyle["hair"], tucked: boolean): { front: Shape[]; back: Shape[] } {
    const key = `${who}:${hair}:${tucked ? "tucked" : "out"}`;
    let shapes = this.hairs.get(key);
    if (!shapes) {
      const meshes = buildHair(hair, HEADS[who], tucked);
      shapes = { front: meshes.front.map((m) => this.shape(m)), back: meshes.back.map((m) => this.shape(m)) };
      this.hairs.set(key, shapes);
    }
    return shapes;
  }

  private wearOf(who: BuddyWho, id: string, hair: BuddyStyle["hair"]): Shape | null {
    if (id === "none") return null;
    // Only what is on the head is fitted to the hair. What is on the face is the same under any.
    const over = (HEAD_WEAR as readonly string[]).includes(id) ? hair : "none";
    const key = `${who}:${id}:${over}`;
    let shape = this.wears.get(key);
    if (shape === undefined) {
      const mesh = buildWear(id, HEADS[who], over);
      shape = mesh ? this.shape(mesh) : null;
      this.wears.set(key, shape);
    }
    return shape;
  }

  /** What is at the neck, on the back or in the hand, or null when there is nothing. */
  private bodyWearOf(id: string): Shape | null {
    if (id === "none") return null;
    let shape = this.bodyWears.get(id);
    if (shape === undefined) {
      const mesh = buildBodyWear(id);
      shape = mesh ? this.shape(mesh) : null;
      this.bodyWears.set(id, shape);
    }
    return shape;
  }

  /** Puts a mesh on the GPU. A mesh with no `extra` (the head) reads 1 for it at every vertex. */
  private shape(mesh: MeshData): Shape {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    if (!vao) throw new BuddyRenderError("The graphics driver would not make room for the Buddy.");
    this.shapes.push(vao);
    gl.bindVertexArray(vao);
    const fill = (target: number, data: Float32Array | Uint16Array): void => {
      const buffer = gl.createBuffer();
      if (!buffer) throw new BuddyRenderError("The graphics driver would not make room for the Buddy.");
      this.buffers.push(buffer);
      gl.bindBuffer(target, buffer);
      gl.bufferData(target, data, gl.STATIC_DRAW);
    };
    fill(gl.ARRAY_BUFFER, mesh.positions);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    fill(gl.ARRAY_BUFFER, mesh.normals);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
    if (mesh.extra) {
      fill(gl.ARRAY_BUFFER, mesh.extra);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 0, 0);
    } else {
      gl.disableVertexAttribArray(2);
    }
    fill(gl.ELEMENT_ARRAY_BUFFER, mesh.indices);
    gl.bindVertexArray(null);
    return { vao, count: mesh.indices.length };
  }

  /**
   * Hands the shaders to the graphics driver. Where it can compile them away from the page, they are
   * picked up when done (settle, from ready); elsewhere they are waited for here. On Windows the
   * body's take seconds the first time (Chromium keeps them for next time), and waiting here froze
   * the whole window meanwhile.
   */
  private build(): void {
    const gl = this.gl;
    this.linking = {
      body: this.start(BODY_VERTEX, bodyFragment(false)),
      front: this.start(BODY_VERTEX, bodyFragment(true)),
      head: this.start(HEAD_VERTEX, HEAD_FRAGMENT),
      wear: this.start(WEAR_VERTEX, WEAR_FRAGMENT),
    };
    // The figure's triangle is made in its vertex shader, so its shape holds nothing.
    this.bodyShape = gl.createVertexArray();
    // What a mesh without its own third attribute reads there.
    gl.vertexAttrib1f(2, 1);
    if (!this.parallel) this.settle();
  }

  /** Takes up the compiled shaders once the driver is done with all of them. */
  private settle(): void {
    const l = this.linking;
    if (!l) return;
    const done = (p: Started) => !this.parallel || this.gl.getProgramParameter(p.program, this.parallel.COMPLETION_STATUS_KHR) === true;
    if (!done(l.body) || !done(l.front) || !done(l.head) || !done(l.wear)) return;
    this.linking = null;
    try {
      this.body = this.finish(l.body, BODY_UNIFORMS);
      this.front = this.finish(l.front, BODY_UNIFORMS);
      this.head = this.finish(l.head, HEAD_UNIFORMS);
      this.wear = this.finish(l.wear, WEAR_UNIFORMS);
    } catch (e) {
      this.release();
      this.lost = true;
      if (!(e instanceof BuddyRenderError)) throw e;
      this.onTrouble?.(e);
      return;
    }
    performance.mark?.("lens-buddy:shaders-ready");
    // The round body next, away from the page: it is only needed once the figure is turned.
    if (!this.roundFailed) {
      try {
        this.roundLinking = this.start(BODY_VERTEX, roundFragment());
      } catch {
        this.roundFailed = true;
      }
    }
    // The body shader's loops count to this (shaders.ts uOne). It keeps its value from here on.
    for (const p of [this.body, this.front]) {
      this.gl.useProgram(p.program);
      this.gl.uniform1i(p.at.uOne, 1);
    }
  }

  /** The round body once it has compiled; null before then, and where it would not. */
  private roundBody(): Program<(typeof ROUND_UNIFORMS)[number]> | null {
    if (this.round || this.roundFailed || this.lost) return this.round;
    const l = this.roundLinking;
    if (!l) return null;
    if (this.parallel && this.gl.getProgramParameter(l.program, this.parallel.COMPLETION_STATUS_KHR) !== true) return null;
    this.roundLinking = null;
    try {
      this.round = this.finish(l, ROUND_UNIFORMS);
    } catch {
      // A weaker graphics driver: the flat figure stays, turned as far as it goes.
      this.roundFailed = true;
      return null;
    }
    performance.mark?.("lens-buddy:round-ready");
    this.gl.useProgram(this.round.program);
    this.gl.uniform1i(this.round.at.uOne, 1);
    return this.round;
  }

  /** Whether the figure can be turned all the way round here (the round body has compiled). */
  get turnsRound(): boolean {
    return this.roundBody() !== null;
  }

  private start(vertex: string, fragment: string): Started {
    const gl = this.gl;
    const compile = (type: number, source: string): WebGLShader => {
      const shader = gl.createShader(type);
      if (!shader) throw new BuddyRenderError("The graphics driver would not make a shader.");
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      return shader;
    };
    const program = gl.createProgram();
    if (!program) throw new BuddyRenderError("The graphics driver would not make a program.");
    const vs = compile(gl.VERTEX_SHADER, vertex);
    const fs = compile(gl.FRAGMENT_SHADER, fragment);
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    return { program, vs, fs };
  }

  private finish<N extends string>({ program, vs, fs }: Started, names: readonly N[]): Program<N> {
    const gl = this.gl;
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
      // Say which shader it was, where one did not compile.
      const why = [vs, fs].map((s) => (gl.getShaderParameter(s, gl.COMPILE_STATUS) ? "" : gl.getShaderInfoLog(s) ?? "")).join(" ").trim();
      const linked = gl.getProgramInfoLog(program) ?? "";
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteProgram(program);
      throw new BuddyRenderError(why ? `A shader did not compile. ${why}` : `The shaders did not link. ${linked.trim()}`);
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    const at = {} as Record<N, WebGLUniformLocation | null>;
    for (const name of names) at[name] = gl.getUniformLocation(program, name);
    return { program, at };
  }

  private forget(): void {
    this.body = this.front = this.head = this.wear = this.round = null;
    this.linking = this.roundLinking = null;
    this.bodyShape = null;
    this.heads.clear();
    this.hairs.clear();
    this.wears.clear();
    this.bodyWears.clear();
    this.buffers = [];
    this.shapes = [];
  }

  private release(): void {
    const gl = this.gl;
    for (const p of [this.body, this.front, this.head, this.wear, this.round]) if (p) gl.deleteProgram(p.program);
    if (this.linking) for (const p of Object.values(this.linking)) gl.deleteProgram(p.program);
    if (this.roundLinking) gl.deleteProgram(this.roundLinking.program);
    for (const b of this.buffers) gl.deleteBuffer(b);
    for (const s of this.shapes) gl.deleteVertexArray(s);
    if (this.bodyShape) gl.deleteVertexArray(this.bodyShape);
    this.forget();
  }

  private onLost = (e: Event): void => {
    // Without this the browser never gives the canvas back.
    e.preventDefault();
    this.lost = true;
  };

  private onRestored = (): void => {
    // Everything on the GPU went with the old context: start again, and rebuild meshes as they are needed.
    this.forget();
    this.lost = false;
    try {
      this.build();
    } catch (e) {
      this.lost = true;
      this.onTrouble?.(e instanceof BuddyRenderError ? e : new BuddyRenderError(String(e)));
    }
  };
}
