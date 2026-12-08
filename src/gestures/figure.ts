// The stick figure the gestures setup and Practice draw instead of your picture: your body (head,
// shoulders, arms) from the small body model, and your hand with each finger in its own colour and
// every joint as a point. Both come in your own view (mirrored), as 0..1 of the camera's frame.
import type { Hand } from "./classify";

/** 33 body points from MediaPipe Pose: x, y, and how sure the model is that the point is in view. */
export type Body = [number, number, number][];

/** Points the body model is less sure of than this are left out. */
const SURE = 0.5;

/** Thumb, index, middle, ring, little finger: each from the palm out. */
export const FINGERS: number[][] = [
  [0, 1, 2, 3, 4],
  [5, 6, 7, 8],
  [9, 10, 11, 12],
  [13, 14, 15, 16],
  [17, 18, 19, 20],
];
const PALM = [0, 5, 9, 13, 17];
export const FINGER_COLORS = ["#f472b6", "#fb923c", "#facc15", "#4ade80", "#38bdf8"];
const PALM_COLOR = "#a78bfa";

/** Body lines: [from, to, colour]. Shoulders and hips in violet, your left side cyan, right pink. */
export const BODY_LINES: [number, number, string][] = [
  [11, 12, PALM_COLOR],
  [11, 23, PALM_COLOR],
  [12, 24, PALM_COLOR],
  [23, 24, PALM_COLOR],
  [11, 13, "#22d3ee"],
  [13, 15, "#22d3ee"],
  [12, 14, "#f472b6"],
  [14, 16, "#f472b6"],
  [23, 25, "#22d3ee"],
  [25, 27, "#22d3ee"],
  [24, 26, "#f472b6"],
  [26, 28, "#f472b6"],
];

/** Parses the gestures window's body points; null when no one is in view. */
export function toBody(pts: unknown): Body | null {
  if (!Array.isArray(pts) || pts.length < 99) return null;
  const body: Body = [];
  for (let i = 0; i < 33; i++) body.push([Number(pts[i * 3]), Number(pts[i * 3 + 1]), Number(pts[i * 3 + 2])]);
  return body;
}

/** Where the head goes: between the ears (or around the nose), sized to the shoulders. */
export function headOf(body: Body): { x: number; y: number; r: number } | null {
  const sure = (i: number) => body[i] && body[i][2] >= SURE;
  if (!sure(0) && !(sure(7) && sure(8))) return null;
  const x = sure(7) && sure(8) ? (body[7][0] + body[8][0]) / 2 : body[0][0];
  const y = sure(7) && sure(8) ? (body[7][1] + body[8][1]) / 2 : body[0][1];
  const shoulders = sure(11) && sure(12) ? Math.hypot(body[11][0] - body[12][0], body[11][1] - body[12][1]) : 0;
  const ears = sure(7) && sure(8) ? Math.hypot(body[7][0] - body[8][0], body[7][1] - body[8][1]) : 0;
  const r = Math.max(ears * 0.75, shoulders * 0.28, 0.04);
  return { x, y, r };
}

/**
 * Draws the figure. `ink` is the colour for the head and neck (the text colour, so the figure reads
 * on light looks too). Leaves the canvas clear where nothing is in view.
 */
export function drawFigure(c: HTMLCanvasElement | null, hand: Hand | null, body: Body | null, ink?: string) {
  const ctx = c?.getContext("2d");
  if (!c || !ctx) return;
  const w = c.width;
  const h = c.height;
  const s = w / 320;
  ctx.clearRect(0, 0, w, h);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const line = (ax: number, ay: number, bx: number, by: number, color: string, width: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width * s;
    ctx.beginPath();
    ctx.moveTo(ax * w, ay * h);
    ctx.lineTo(bx * w, by * h);
    ctx.stroke();
  };
  const dot = (x: number, y: number, color: string, r: number) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x * w, y * h, r * s, 0, Math.PI * 2);
    ctx.fill();
  };
  const head = ink || "#fafafa";

  if (body) {
    const sure = (i: number) => body[i][2] >= SURE;
    ctx.shadowBlur = 10 * s;
    for (const [a, b, color] of BODY_LINES) {
      if (!sure(a) || !sure(b)) continue;
      ctx.shadowColor = color;
      line(body[a][0], body[a][1], body[b][0], body[b][1], color, 6);
    }
    const top = headOf(body);
    if (top) {
      ctx.shadowColor = PALM_COLOR;
      // The neck, from the chin to between the shoulders.
      if (sure(11) && sure(12)) {
        const nx = (body[11][0] + body[12][0]) / 2;
        const ny = (body[11][1] + body[12][1]) / 2;
        line(top.x, top.y + top.r * (w / h), nx, ny, head, 5);
      }
      ctx.strokeStyle = head;
      ctx.lineWidth = 5 * s;
      ctx.beginPath();
      ctx.ellipse(top.x * w, top.y * h, top.r * w, top.r * w, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    for (const i of [11, 12, 13, 14, 15, 16, 23, 24]) if (sure(i)) dot(body[i][0], body[i][1], head, 4.5);
  }

  if (hand) {
    // The palm, lightly filled, so the hand reads as a hand and not a tangle.
    ctx.fillStyle = "rgba(167, 139, 250, 0.22)";
    ctx.beginPath();
    PALM.forEach((i, n) => (n ? ctx.lineTo(hand[i][0] * w, hand[i][1] * h) : ctx.moveTo(hand[i][0] * w, hand[i][1] * h)));
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 8 * s;
    ctx.shadowColor = PALM_COLOR;
    for (let n = 0; n < PALM.length; n++) {
      const a = hand[PALM[n]];
      const b = hand[PALM[(n + 1) % PALM.length]];
      line(a[0], a[1], b[0], b[1], PALM_COLOR, 3.5);
    }
    FINGERS.forEach((chain, f) => {
      const color = FINGER_COLORS[f];
      ctx.shadowColor = color;
      for (let k = 1; k < chain.length; k++) line(hand[chain[k - 1]][0], hand[chain[k - 1]][1], hand[chain[k]][0], hand[chain[k]][1], color, 4);
    });
    ctx.shadowBlur = 0;
    FINGERS.forEach((chain, f) => {
      for (const i of chain) {
        dot(hand[i][0], hand[i][1], FINGER_COLORS[f], 5);
        dot(hand[i][0], hand[i][1], "#ffffff", 2);
      }
    });
  }
}

/** Moves `from` toward `to` by `k` (0..1), point by point. A null or new shape snaps. */
export function ease<T extends number[][]>(from: T | null, to: T | null, k: number): T | null {
  if (!to || !from || from.length !== to.length) return to;
  return to.map((p, i) => p.map((v, j) => (j < 2 ? from[i][j] + (v - from[i][j]) * k : v))) as T;
}

/** How fast the drawn figure catches up with the camera: most of the way within this long. */
const HAND_MS = 45;
const BODY_MS = 140;

/**
 * Draws the figure every screen frame, gliding between the camera's checks, so it moves smoothly
 * and follows at once even when the camera is slower than the screen. Stops by itself when
 * nothing has come for a second, and when `stop()` is called.
 */
export class FigureView {
  private hand: Hand | null = null;
  private body: Body | null = null;
  private shownHand: Hand | null = null;
  private shownBody: Body | null = null;
  private raf = 0;
  private last = 0;
  private fedAt = 0;
  constructor(private canvas: () => HTMLCanvasElement | null) {}

  setHand(hand: Hand | null) {
    this.hand = hand;
    this.kick();
  }
  setBody(body: Body | null) {
    this.body = body;
    this.kick();
  }
  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.hand = this.body = this.shownHand = this.shownBody = null;
    drawFigure(this.canvas(), null, null);
  }

  private kick() {
    this.fedAt = performance.now();
    if (!this.raf) {
      this.last = this.fedAt;
      this.raf = requestAnimationFrame(this.frame);
    }
  }
  private frame = (now: number) => {
    const dt = Math.min(100, Math.max(0, now - this.last));
    this.last = now;
    this.shownHand = ease(this.shownHand, this.hand, 1 - Math.exp(-dt / HAND_MS));
    this.shownBody = ease(this.shownBody, this.body, 1 - Math.exp(-dt / BODY_MS));
    const c = this.canvas();
    drawFigure(c, this.shownHand, this.shownBody, c ? getComputedStyle(c).color : undefined);
    this.raf = now - this.fedAt < 1000 ? requestAnimationFrame(this.frame) : 0;
  };
}
