// Lens Buddy: the renderer. Draws one pose into a WebGL 2 canvas, transparent behind the Buddy, so
// it sits on any Lens surface. It owns no behaviour: the engine decides the pose, this draws it.
//
// Where everything is comes from arrange.ts. A frame, back to front: what is worn on the back, and any
// hair that hangs behind the shoulders; the figure (one triangle, its shape worked out per pixel) with
// what it wears at its neck; the head (a 6,000-vertex mesh) with its hair and what it wears; then what
// a hand holds, and a hand that has come in front of the face. Seen from behind, the back's things
// come last instead. Nothing is read back from the GPU. Where there is no WebGL 2 the same picture is
// drawn by the processor, in the same order (paper.ts).
import type { RGB } from "../looks";
import { FAR_OFF, arrange, type Arranged, type MeshData, type Scene, type Worn } from "./arrange";
import { DEPTH, J, newBodyRig, newSeen, palmSeen, seenFrom, slopeOf } from "./body";
import { INK_COPIES, WIRE, arrived, beatOf, lineWide, squareOf } from "./byHand";
import { CardClock, SHARPNESS, TIMED, cardName, isStandIn, nextSharpness, tidyCard, typical } from "./card";
import type { Drawer } from "./drawer";
import { HandOver, ROUND_MOST_MS, litAcross } from "./handOver";
import { EYE_SHAPES, HEAD } from "./head";
import { HEAD_H, layoutFor, type Layout } from "./layout";
import { HAIR_LOOSE, bendOf, type Loose } from "./loose";
import { BODY_VERTEX, bodyFragment, HEAD_FRAGMENT, HEAD_VERTEX, roundFragment, SQUARES_FRAGMENT, WEAR_FRAGMENT, WEAR_VERTEX, WORDS_FRAGMENT, WORDS_VERTEX } from "./shaders";
import { Writer, placeOf, type Written } from "./writing";

/** The canvas cannot draw the Buddy: no WebGL 2, or the graphics driver refused the shaders. */
export class BuddyRenderError extends Error {}

const COMMON_UNIFORMS = [
  "uRes", "uBlock", "uTint", "uOrb", "uOrbCol", "uNebMap", "uNebula", "uRim", "uFeel", "uMat", "uPresence", "uCloud", "uSharp", "uCut",
] as const;
const FIGURE_UNIFORMS = [
  ...COMMON_UNIFORMS, "uBody", "uFrame", "uSlope", "uTorso", "uJ", "uArm", "uLeg", "uEnds", "uHands", "uHand", "uToe", "uFloor", "uGround", "uOne", "uOpacity",
] as const;
/** Every value each shader is handed. A test keeps these equal to what the shaders declare. */
export const BODY_UNIFORMS = [...FIGURE_UNIFORMS, "uPalm", "uWay"] as const;
/** The round body's (shaders.ts roundFragment): the figure's, how far it is towards the viewer, and how it is turned. */
export const ROUND_UNIFORMS = [...FIGURE_UNIFORMS, "uJz", "uAcross", "uSpin", "uDepth", "uFeet"] as const;
/**
 * One body at every angle. A view that can be turned by hand draws the round body facing you too, once
 * it has compiled; until then (and where it never compiles) the flat figure stands in, turned as well.
 * When the round body arrives after the flat one has been seen, it fades in over this long, once.
 */
export const ROUND_FADE_MS = 300;
/** Where the figure turns only as it moves (handOver.ts), the round body is compiled when it is first wanted, or once the view has been there this long. */
const ROUND_LATER_MS = 5000;

export const HEAD_UNIFORMS = [
  ...COMMON_UNIFORMS, "uSee", "uTurn", "uEyeShape", "uEye", "uLids", "uEyeCol", "uHalo", "uHair", "uPart", "uHaloReach", "uFace", "uHang", "uTrail", "uInk",
] as const;
export const WEAR_UNIFORMS = ["uSee", "uTurn", "uHang", "uTrail", "uFloor", "uInk", "uWire", "uOrb", "uOrbCol", "uWearCol", "uRim", "uPiece", "uLine", "uUnit", "uPresence", "uCloud"] as const;
export const SQUARES_UNIFORMS = ["uPic", "uSquare", "uLine"] as const;
export const WORDS_UNIFORMS = ["uPlace", "uWay", "uPic", "uShown"] as const;

interface Program<N extends string> {
  program: WebGLProgram;
  at: Record<N, WebGLUniformLocation | null>;
}

/** A mesh on the GPU. */
interface Shape {
  vao: WebGLVertexArrayObject;
  count: number;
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

export class BuddyRenderer implements Drawer {
  /** A graphics card keeps up with any screen. One that is slow draws less finely instead (`sharp`). */
  readonly mostFps = Infinity;
  readonly byProcessor = false;
  readonly card: string;
  readyMs = 0;
  roundMs = 0;
  /** When the graphics driver was handed the shaders, and then the round body. */
  private handedAt = 0;
  private roundAt = 0;
  private readonly clock: CardClock | null;
  private timed: number[] = [];
  private took: number | null = null;
  /** How long the round before took, if it was drawn as finely as now. */
  private before: number | null = null;
  private sharpness = SHARPNESS.length - 1;
  everyMs = 0;
  private readonly gl: WebGL2RenderingContext;
  private body: Program<(typeof BODY_UNIFORMS)[number]> | null = null;
  /** The body shader's second program: the hands that have come in front of the head (shaders.ts bodyFragment). */
  private front: Program<(typeof BODY_UNIFORMS)[number]> | null = null;
  private head: Program<(typeof HEAD_UNIFORMS)[number]> | null = null;
  private wear: Program<(typeof WEAR_UNIFORMS)[number]> | null = null;
  /**
   * The round body, for a figure turned away from the viewer. It is compiled once the rest is
   * ready, away from the page, so it never holds up the first picture. Until then, or on a graphics
   * driver that will not build it, the flat figure is drawn, turned.
   */
  private round: Program<(typeof ROUND_UNIFORMS)[number]> | null = null;
  private roundLinking: Started | null = null;
  private roundFailed = false;
  /** When the round body was first drawn, and whether the flat figure had been seen before it. */
  private roundSince = 0;
  private flatSeen = false;
  /** Set where the figure turns only as it moves: which of its two bodies it shows. */
  private readonly turning: HandOver | null;
  /** The round body is drawn facing the viewer, for the look it has; and that took the graphics card too long. */
  private forLook = false;
  private dear = false;
  private readonly seen = newSeen();
  private readonly palms = new Float32Array(10);
  private readonly palm = new Float32Array(5);
  private bodyShape: WebGLVertexArrayObject | null = null;
  /** The meshes that are on the GPU so far. */
  private readonly shapeFor = new Map<MeshData, Shape>();
  private buffers: WebGLBuffer[] = [];
  private shapes: WebGLVertexArrayObject[] = [];
  /** For the pixel look: the small picture, and what lays it out in squares. Made the first time that look is drawn. */
  private squares: { program: Program<(typeof SQUARES_UNIFORMS)[number]>; frame: WebGLFramebuffer; picture: WebGLTexture; depth: WebGLRenderbuffer; w: number; h: number } | null = null;
  /** For the words on a sign: made the first time there are any. */
  private words: { program: Program<(typeof WORDS_UNIFORMS)[number]>; picture: WebGLTexture; painted: number } | null = null;
  private readonly writer = new Writer();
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
   * cheaper every frame. `round` is for a view that can be turned by hand, or "turning" for one that
   * turns only as it moves. `real` turns down a program that stands in for a graphics card (card.ts),
   * and keeps an eye on how long the real one takes.
   */
  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly onTrouble?: (why: BuddyRenderError) => void,
    { keep = false, round = true, real = false }: { keep?: boolean; round?: boolean | "turning"; real?: boolean } = {},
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
    const name = cardName(gl);
    if (real && isStandIn(name)) throw new BuddyRenderError("There is no graphics card here.");
    this.card = tidyCard(name);
    // Pictures that are kept are not hurried, so they are not timed either.
    this.clock = keep || !real ? null : new CardClock(gl);
    this.parallel = gl.getExtension("KHR_parallel_shader_compile");
    // Only a figure that turns needs the round body (the small pictures never do). In the middle of a move
    // is no time to wait for it, so where it can't be compiled away from the page the flat one stays.
    this.turning = round === "turning" ? new HandOver() : null;
    this.roundFailed = !round || (this.turning !== null && !this.parallel);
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
    return layoutFor(this.gl.drawingBufferWidth, this.gl.drawingBufferHeight, scene.frame, scene.pose.presence, scene.pose.grow, scene.pose.glide);
  }

  get tookMs(): number | null {
    return this.took;
  }
  get sharp(): number {
    return SHARPNESS[this.sharpness];
  }

  draw(scene: Scene): void {
    const gl = this.gl;
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    if (!this.ready || w < 2 || h < 2) return;
    this.clock?.begin();
    this.paint(scene, w, h);
    this.clock?.end();
    this.pace();
  }

  /** Hears how long the last pictures took, and settles how finely the next ones are drawn. */
  private pace(): void {
    const { clock, timed } = this;
    if (!clock) return;
    timed.push(...clock.answers());
    if (timed.length < TIMED) return;
    const took = typical(timed);
    timed.length = 0;
    this.took = took;
    // Too much for something that stands there all day: from here on the flat figure faces the viewer, as fine as before.
    if (this.forLook && this.before !== null && Math.min(took, this.before) > ROUND_MOST_MS) {
      this.dear = true;
      this.before = null;
      clock.forget();
      return;
    }
    const next = nextSharpness(this.sharpness, took, this.before, this.everyMs), same = next === this.sharpness;
    this.before = same ? took : null;
    this.sharpness = next;
    // What is still being timed was drawn the old way.
    if (!same) clock.forget();
  }

  private paint(scene: Scene, w: number, h: number): void {
    const gl = this.gl;
    const square = squareOf(scene.paint, this.layout(scene).unit);
    if (square < 2) {
      this.write(this.picture(scene, w, h), w, h, w, h);
      return;
    }
    // In squares: drawn small, and laid out large.
    const sw = Math.max(2, Math.ceil(w / square)), sh = Math.max(2, Math.ceil(h / square)), s = this.small(sw, sh);
    gl.bindFramebuffer(gl.FRAMEBUFFER, s.frame);
    const written = this.picture(scene, sw, sh);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    const { program, at } = s.program, [r, g, b] = scene.paint.rim;
    gl.useProgram(program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, s.picture);
    gl.uniform1i(at.uPic, 0);
    gl.uniform4f(at.uSquare, square, h, sh, arrived(scene.pose.presence));
    gl.uniform3f(at.uLine, r, g, b);
    gl.bindVertexArray(this.bodyShape);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    this.write(written, sw * square, sh * square, w, h);
  }

  /** The words on its card, over the finished picture of a canvas `w` × `h`. The picture they were laid out for covers `wide` × `high` of it. */
  private write(written: Written | null, wide: number, high: number, w: number, h: number): void {
    if (!written) return;
    const gl = this.gl;
    if (!this.words) {
      const picture = gl.createTexture();
      if (!picture) throw new BuddyRenderError("The graphics driver would not make room for the Buddy.");
      this.words = { program: this.finish(this.start(WORDS_VERTEX, WORDS_FRAGMENT), WORDS_UNIFORMS), picture, painted: 0 };
    }
    const { words, writer } = this, { x, y, across, down } = placeOf(written.see, wide, high), { program, at } = words.program;
    const painted = writer.write(written, Math.hypot(...across));
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, words.picture);
    if (words.painted !== writer.painted) {
      words.painted = writer.painted;
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, painted);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(program);
    gl.uniform4f(at.uPlace, x, y, w, h);
    gl.uniform4f(at.uWay, ...across, ...down);
    gl.uniform1i(at.uPic, 0);
    gl.uniform1f(at.uShown, written.shown);
    gl.bindVertexArray(this.bodyShape);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  /** Room for a picture this many squares wide and high. */
  private small(w: number, h: number): NonNullable<BuddyRenderer["squares"]> {
    const gl = this.gl;
    if (!this.squares) {
      const frame = gl.createFramebuffer(), picture = gl.createTexture(), depth = gl.createRenderbuffer();
      if (!frame || !picture || !depth) throw new BuddyRenderError("The graphics driver would not make room for the Buddy.");
      this.squares = { program: this.finish(this.start(BODY_VERTEX, SQUARES_FRAGMENT), SQUARES_UNIFORMS), frame, picture, depth, w: 0, h: 0 };
    }
    const s = this.squares;
    if (s.w === w && s.h === h) return s;
    s.w = w;
    s.h = h;
    gl.bindTexture(gl.TEXTURE_2D, s.picture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindRenderbuffer(gl.RENDERBUFFER, s.depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, s.frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, s.picture, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, s.depth);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return s;
  }

  /** One picture, this many pixels wide and high, on whatever is being drawn on. The words on its card are still to come. */
  private picture(scene: Scene, w: number, h: number): Written | null {
    const gl = this.gl;
    if (!this.body || !this.front || !this.head || !this.wear) return null;
    const { pose, paint, style, held } = scene, aside = Math.sin(pose.bodyTurn), both = held?.hold?.both !== undefined;
    // How much of the round body is wanted, and whether it is there: the flat figure stands in until it has compiled, or where it can't.
    const lit = !this.dear && litAcross(paint, scene.rig.shading), wanted = this.turning ? this.turning.at(pose.bodyTurn, lit, performance.now()) : 1;
    if (this.turning && (wanted > 0 || performance.now() - this.roundAt > ROUND_LATER_MS)) this.startRound();
    const round = wanted > 0 ? this.roundBody() : null;
    this.forLook = this.turning !== null && lit && round !== null;
    const {
      rig, l, facing, build, at, hands, toes, floor, ground, full, see, turn, trailing, neckX, neckY, head, hair, onHead, roundNeck, back, neckAndBack, behindBody, inHand, handSeen, written, cloud,
    } = arrange(scene, w, h, this.joints);
    this.billow(cloud);
    // A look you can see through must never show one part of the Buddy through another, so each
    // part first clears what is behind it.
    const seeThrough = paint.holo > 0 || (paint.line > 0 && paint.line <= 1);
    // How far to each side the line round hair and clothes goes, in halves of the canvas.
    const line = lineWide(paint, l.unit), inkX = (2 * line) / w, inkY = (2 * line) / h, beat = beatOf(pose.cloud);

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
      this.common(u, scene, l, w, h, cloud);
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
      gl.uniform4f(u.uFace, pose.face, pose.mouth, paint.glint, pose.inner);
      gl.uniform4f(u.uInk, 0, 0, 0, 0);
    };
    /**
     * Draws meshes with the head's program: once to clear what is behind, when the look is
     * see-through, then for real. `side` is which faces: the head only has an outside; hair is seen
     * from both (the inside of a bob shows beside the jaw).
     */
    const drawHead = (meshes: readonly MeshData[], isHair: boolean, side: "outside" | "inside" = "outside", loose?: Loose): void => {
      const u = this.head!.at;
      const bend = bendOf(loose, turn, trailing);
      gl.uniform4fv(u.uHang, bend, 0, 4);
      gl.uniform4fv(u.uTrail, bend, 4, 4);
      gl.uniform4f(u.uPart, isHair ? 1 : 0, style.lashes ? 1 : 0, 0.16 * rig.size, style.mouth ? 1 : 0);
      gl.enable(gl.CULL_FACE);
      gl.cullFace(side === "inside" ? gl.FRONT : gl.BACK);
      for (const mesh of meshes) {
        const shape = this.shape(mesh);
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
    /** The line round hair, in a look that is drawn by hand. What is drawn after it covers all of it but its edge, so it leaves no depth. */
    const inkHair = (meshes: readonly MeshData[], loose?: Loose): void => {
      const u = this.head!.at, bend = bendOf(loose, turn, trailing);
      gl.uniform4fv(u.uHang, bend, 0, 4);
      gl.uniform4fv(u.uTrail, bend, 4, 4);
      gl.uniform4f(u.uPart, 1, 0, 0.16 * rig.size, 0);
      gl.uniform4f(u.uInk, inkX, inkY, paint.pencil, beat);
      gl.uniform1f(u.uCut, 3);
      gl.disable(gl.CULL_FACE);
      gl.depthMask(false);
      for (const mesh of meshes) {
        const shape = this.shape(mesh);
        gl.bindVertexArray(shape.vao);
        gl.drawElementsInstanced(gl.TRIANGLES, shape.count, gl.UNSIGNED_SHORT, 0, INK_COPIES);
      }
      gl.depthMask(true);
      gl.uniform1f(u.uCut, 0);
      gl.uniform4f(u.uInk, 0, 0, 0, 0);
    };

    const hangs = HAIR_LOOSE[style.hair];
    // Hair that hangs behind the shoulders: its inside, then its outside, so a soft edge on the
    // outside always has the inside behind it, whatever order the mesh is in.
    const hairBehind = (): void => {
      if (!hair.back.length) return;
      gl.enable(gl.DEPTH_TEST);
      headUniforms();
      if (paint.inked) inkHair(hair.back, hangs?.back);
      drawHead(hair.back, true, "inside", hangs?.back);
      drawHead(hair.back, true, "outside", hangs?.back);
    };
    const x0 = Math.max(0, Math.floor(l.x - 1.25 * l.unit)), x1 = Math.min(w, Math.ceil(l.x + 1.25 * l.unit));
    const y0 = Math.max(0, Math.floor(l.y - 1.05 * l.unit)), y1 = Math.min(h, Math.ceil(l.y + (at.ground[1] + 0.18) * l.unit));
    const reach = x1 > x0 && y1 > y0;
    // A hand in front of the face, and what the left hand holds, are drawn after the head while the
    // figure is facing the viewer at all. Turned away, the head is in front of them.
    const handsAfter = reach && (held !== null || at.front[0] > 0.004 || at.front[1] > 0.004) && facing > 0.15;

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
      // Skis on the back of one that sits end at the floor.
      const ends = h - ground;
      if (ends > 0) {
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(0, Math.round(ends), w, h);
      }
      const u = wearProgram.at;
      gl.useProgram(wearProgram.program);
      paint.wear.forEach((c: RGB, i) => this.wearCol.set(c, i * 3));
      paint.natural.forEach((c: RGB, i) => this.wearCol.set(c, 12 + i * 3));
      // On a dark desktop the dark parts of a hat need an edge to be seen at all.
      gl.uniform4f(u.uRim, paint.rim[0], paint.rim[1], paint.rim[2], scene.light ? 0.15 : 1);
      gl.uniform1f(u.uPresence, pose.presence);
      gl.uniform1f(u.uCloud, pose.cloud);
      gl.uniform2f(u.uUnit, l.unit, paint.squares > 0 ? 1 : 0);
      gl.uniform3fv(u.uOrb, this.orb);
      gl.uniform3fv(u.uOrbCol, this.orbCol);
      for (const thing of things) {
        gl.uniformMatrix4fv(u.uSee, false, thing.see);
        gl.uniformMatrix4fv(u.uTurn, false, thing.turn);
        gl.uniform4f(u.uPiece, half * thing.part[0], half * thing.part[1], thing.away, thing.melt);
        gl.uniform4fv(u.uHang, thing.bend, 0, 4);
        gl.uniform4fv(u.uTrail, thing.bend, 4, 4);
        gl.uniform1f(u.uFloor, thing.floor);
        this.wearCol.set(thing.main, 0);
        gl.uniform3fv(u.uWearCol, this.wearCol);
        // In big squares a string narrower than one would come and go along its way.
        const s = thing.see;
        gl.uniform4f(u.uWire, paint.squares > 0 ? WIRE : 0, (Math.hypot(s[0], s[4], s[8]) * 0.5 * w) / s[15], 2 / w, 2 / h);
        const shape = this.shape(thing.mesh);
        gl.bindVertexArray(shape.vao);
        const [r, g, b] = paint.rim;
        if (paint.inked) {
          // The line round it first. It leaves no depth, so the thing itself covers all of it but its
          // edge. Where a thing is parted in two, neither half has a line along the cut.
          const cut = (1.5 * line * Math.hypot(...thing.part)) / (Math.max(thing.part[1], 0.001) * l.unit * (thing.away === FAR_OFF ? 1 : HEAD_H * rig.size));
          gl.uniform4f(u.uPiece, half * thing.part[0], half * thing.part[1], thing.away - half * cut, thing.melt);
          gl.uniform4f(u.uInk, inkX, inkY, paint.pencil, beat);
          gl.uniform4f(u.uLine, r, g, b, 1);
          gl.depthMask(false);
          gl.drawElementsInstanced(gl.TRIANGLES, shape.count, gl.UNSIGNED_SHORT, 0, INK_COPIES);
          gl.depthMask(true);
          gl.uniform4f(u.uPiece, half * thing.part[0], half * thing.part[1], thing.away, thing.melt);
        }
        gl.uniform4f(u.uInk, 0, 0, 0, 0);
        gl.uniform4f(u.uLine, r, g, b, paint.pencil > 0 ? 3 : paint.cel > 0 ? 2 : 0);
        gl.drawElements(gl.TRIANGLES, shape.count, gl.UNSIGNED_SHORT, 0);
      }
      gl.disable(gl.SCISSOR_TEST);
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
    // Where the flat figure's parts are seen, and each hand: which way it points on the canvas, and the way across it.
    const { palms } = this, seen = seenFrom(build, at, pose.bodyTurn, this.seen);
    for (const i of [0, 1]) {
      const wr = i ? J.wristR : J.wristL, grip = J.handL + i, j = seen.joints;
      palmSeen(build, at, i, j[grip * 2] - j[wr * 2], j[grip * 2 + 1] - j[wr * 2 + 1], facing, aside, this.palm);
      palms.set(this.palm.subarray(0, 4), i * 4);
      palms[8 + i] = this.palm[4];
    }
    // The figure's values. The hands in front are drawn by a program of their own, handed the same.
    const figureValues = (p: Program<(typeof FIGURE_UNIFORMS)[number]>, joints: Float32Array, torso: Float32Array, slope: ArrayLike<number>) => {
      const b = p.at;
      gl.useProgram(p.program);
      this.common(b, scene, l, w, h, cloud);
      gl.uniform4f(b.uBody, neckX, neckY, at.shoulderX, at.drop);
      gl.uniform3f(b.uFrame, build.slope[0], build.slope[2], full);
      gl.uniform4f(b.uSlope, slope[0], slope[1], at.raised[0], at.raised[1]);
      gl.uniform4fv(b.uTorso, torso);
      gl.uniform2fv(b.uJ, joints);
      gl.uniform4f(b.uArm, build.armThick[0], build.armThick[1], build.armThick[2], build.hand);
      gl.uniform4f(b.uLeg, build.legThick[0], build.legThick[1], build.legThick[2], build.legThick[3]);
      gl.uniform3f(b.uEnds, build.neck, build.foot, !held ? 0 : both ? 2 : 1);
      gl.uniform4f(b.uHands, at.front[0], at.front[1], palms[8], palms[9]);
      gl.uniform4fv(b.uHand, hands);
      gl.uniform4f(b.uToe, ...toes);
      gl.uniform4f(b.uFloor, paint.floor[0], paint.floor[1], paint.floor[2], floor);
      gl.uniform4f(b.uGround, at.ground[0], at.ground[1], at.ground[2], at.ground[3]);
      gl.uniform1f(b.uOpacity, 1);
    };
    const bodyValues = (p: Program<(typeof BODY_UNIFORMS)[number]>) => {
      figureValues(p, seen.joints, seen.torso, seen.slope);
      gl.uniform4fv(p.at.uPalm, palms.subarray(0, 8));
      gl.uniform2fv(p.at.uWay, seen.ways);
    };
    // The round body is handed the same, and how it is turned.
    const roundValues = (p: Program<(typeof ROUND_UNIFORMS)[number]>, handsOnly: boolean) => {
      figureValues(p, at.joints, at.torso, slopeOf(build, at));
      const b = p.at;
      gl.uniform1fv(b.uJz, at.depths);
      gl.uniform3fv(b.uAcross, at.palms);
      gl.uniform2fv(b.uFeet, at.feet);
      gl.uniform4f(b.uSpin, facing, aside, at.shoulderX, handsOnly ? 1 : 0);
      gl.uniform4f(b.uDepth, build.chest[1] * DEPTH.chest, build.waist[1] * DEPTH.waist, build.hips[1] * DEPTH.hips, build.chest[1] * DEPTH.chest * DEPTH.slope);
    };
    // 0 all flat … 1 all round: it takes over as the figure turns, and fades in once if the flat figure was seen before it had compiled.
    let over = 0;
    if (round) {
      const now = performance.now();
      if (!this.roundSince) this.roundSince = now;
      over = Math.min(wanted, this.flatSeen ? Math.min(1, (now - this.roundSince) / ROUND_FADE_MS) : 1);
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
    drawHead([head], false);
    if (hair.front.length && paint.inked) {
      inkHair(hair.front, hangs?.front);
      drawHead(hair.front, true, "inside", hangs?.front);
    }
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
    if (round && over >= 0.5 && (handsAfter || holding)) {
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(x0, h - y1, x1 - x0, y1 - y0);
      roundValues(round, true);
      // From the side only the hand that holds something: the other is beyond the head. What is held in
      // both has its forearms behind it.
      if (both || !handsAfter) gl.uniform4f(round.at.uHands, both ? 0 : at.front[0], 0, palms[8], palms[9]);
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
      if (both) gl.uniform4f(b.uHands, 0, 0, palms[8], palms[9]);
      gl.bindVertexArray(this.bodyShape);
      if (!paint.cel) {
        // First its shadow: what is behind gets darker and no more solid.
        gl.uniform1f(b.uCut, 2);
        gl.blendFuncSeparate(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.uniform1f(b.uCut, 0);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      }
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
    return written;
  }

  /** Lets go of everything on the GPU. The canvas can be thrown away afterwards. */
  dispose(): void {
    this.canvas.removeEventListener("webglcontextlost", this.onLost);
    this.canvas.removeEventListener("webglcontextrestored", this.onRestored);
    this.release();
  }

  // ── Inside ───────────────────────────────────────────────────────────────────────────────────

  /** Where the Lens cloud's colours are this frame: one cloud, for the figure, the head and any lens it wears. */
  private billow(cloud: Arranged["cloud"]): void {
    cloud.blobs.forEach((b, i) => {
      this.orb[i * 3] = b.x;
      this.orb[i * 3 + 1] = b.y;
      this.orb[i * 3 + 2] = b.reach;
      this.orbCol.set(b.colour, i * 3);
    });
  }

  private common(
    at: Record<(typeof COMMON_UNIFORMS)[number], WebGLUniformLocation | null>,
    scene: Scene, l: Layout, w: number, h: number, cloud: Arranged["cloud"],
  ): void {
    const gl = this.gl;
    const { pose, rig, paint, light } = scene;
    gl.uniform2f(at.uRes, w, h);
    gl.uniform4f(at.uBlock, l.x, l.y, l.unit, paint.pencil);
    paint.tint.forEach((c: RGB, i) => this.tint.set(c, i * 3));
    gl.uniform3fv(at.uTint, this.tint);
    gl.uniform3fv(at.uOrb, this.orb);
    gl.uniform3fv(at.uOrbCol, this.orbCol);
    gl.uniform4f(at.uNebMap, cloud.x, cloud.y, cloud.rx, cloud.ry);
    gl.uniform4f(at.uNebula, paint.nebula, cloud.bright, cloud.kept, paint.cel);
    gl.uniform4f(at.uRim, paint.rim[0], paint.rim[1], paint.rim[2], paint.rimStrength);
    gl.uniform4f(at.uFeel, light ? 1 : 0, paint.edge, paint.stars, Math.min(1, rig.shading + paint.shade));
    gl.uniform4f(at.uMat, paint.chrome, paint.holo, paint.line, paint.gloss);
    gl.uniform1f(at.uPresence, pose.presence);
    gl.uniform1f(at.uCloud, pose.cloud);
    gl.uniform1f(at.uSharp, paint.squares > 0 ? 1 : 0);
    gl.uniform1f(at.uCut, 0);
  }

  /** A mesh on the GPU, put there the first time it is drawn. One with no `extra` (the head) reads 1 for it at every vertex. */
  private shape(mesh: MeshData): Shape {
    const there = this.shapeFor.get(mesh);
    if (there) return there;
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
    if (mesh.thin) {
      fill(gl.ARRAY_BUFFER, mesh.thin);
      gl.enableVertexAttribArray(3);
      gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 0, 0);
    }
    fill(gl.ELEMENT_ARRAY_BUFFER, mesh.indices);
    gl.bindVertexArray(null);
    const shape = { vao, count: mesh.indices.length };
    this.shapeFor.set(mesh, shape);
    return shape;
  }

  /**
   * Hands the shaders to the graphics driver. Where it can compile them away from the page, they are
   * picked up when done (settle, from ready); elsewhere they are waited for here. On Windows the
   * body's take seconds the first time (Chromium keeps them for next time), and waiting here froze
   * the whole window meanwhile.
   */
  private build(): void {
    const gl = this.gl;
    this.handedAt = performance.now();
    this.linking = {
      body: this.start(BODY_VERTEX, bodyFragment(false)),
      front: this.start(BODY_VERTEX, bodyFragment(true)),
      head: this.start(HEAD_VERTEX, HEAD_FRAGMENT),
      wear: this.start(WEAR_VERTEX, WEAR_FRAGMENT),
    };
    // The figure's triangle is made in its vertex shader, so its shape holds nothing.
    this.bodyShape = gl.createVertexArray();
    // What a mesh without its own third and fourth attributes reads there.
    gl.vertexAttrib1f(2, 1);
    gl.vertexAttrib1f(3, 0);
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
    this.roundAt = performance.now();
    this.readyMs = this.roundAt - this.handedAt;
    // The round body next, away from the page: it is only needed once the figure is turned.
    if (!this.turning) this.startRound();
    // The body shader's loops count to this (shaders.ts uOne). It keeps its value from here on.
    for (const p of [this.body, this.front]) {
      this.gl.useProgram(p.program);
      this.gl.uniform1i(p.at.uOne, 1);
    }
  }

  private startRound(): void {
    if (this.round || this.roundLinking || this.roundFailed) return;
    this.roundAt = performance.now();
    try {
      this.roundLinking = this.start(BODY_VERTEX, roundFragment());
    } catch {
      this.roundFailed = true;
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
    this.roundMs = performance.now() - this.roundAt;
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
    this.squares = this.words = null;
    this.shapeFor.clear();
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
    if (this.squares) {
      gl.deleteProgram(this.squares.program.program);
      gl.deleteFramebuffer(this.squares.frame);
      gl.deleteTexture(this.squares.picture);
      gl.deleteRenderbuffer(this.squares.depth);
    }
    if (this.words) {
      gl.deleteProgram(this.words.program.program);
      gl.deleteTexture(this.words.picture);
    }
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
    this.clock?.forget();
    this.lost = false;
    try {
      this.build();
    } catch (e) {
      this.lost = true;
      this.onTrouble?.(e instanceof BuddyRenderError ? e : new BuddyRenderError(String(e)));
    }
  };
}
