// Lens Buddy: the graphics card that draws it. What it is called, whether there is one at all, how long
// it takes over a picture, and how finely it is asked to draw because of that.

/** What the graphics driver calls itself, or "" where it won't say. */
export function cardName(gl: WebGL2RenderingContext): string {
  const more = gl.getExtension("WEBGL_debug_renderer_info");
  return String(gl.getParameter(more ? more.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? "");
}

/**
 * Whether that is a program standing in for a graphics card that isn't there: on Windows the Microsoft
 * Basic Render Driver, in a virtual PC or over Remote Desktop. It draws every pixel of the shaders on the
 * processor, with all the processor has. The Buddy's own drawing (paper.ts) asks for a small part of that.
 */
export const isStandIn = (name: string): boolean => /swiftshader|llvmpipe|basic render|software/i.test(name);

/** "ANGLE (NVIDIA, NVIDIA GeForce RTX 3070 (0x00002484) Direct3D11 vs_5_0 ps_5_0, D3D11)", as it says on the box: "NVIDIA GeForce RTX 3070". */
export function tidyCard(name: string): string {
  const inside = /^ANGLE \((.*)\)$/.exec(name.trim())?.[1] ?? name;
  const [maker, card] = inside.split(", ");
  return (card ?? maker)
    .replace(/\s*\(0x[0-9a-f]+\)/gi, "")
    .replace(/\s+(?:Direct3D|OpenGL|Vulkan).*$/i, "")
    .replace(/\((?:R|TM)\)/gi, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
}

// ── How long a picture takes ───────────────────────────────────────────────────────────────────

/** One picture in this many is timed. */
const EACH = 6;
/** No more than this many answers are waited for at once: a graphics card gives them a few pictures later. */
const WAITING = 4;

interface Timer {
  TIME_ELAPSED_EXT: number;
  GPU_DISJOINT_EXT: number;
}

/** Times pictures on the graphics card itself, where it can be asked. Nothing waits for an answer. */
export class CardClock {
  private readonly timer: Timer | null;
  private asked: WebGLQuery[] = [];
  private turn = 0;
  private timing = false;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.timer = gl.getExtension("EXT_disjoint_timer_query_webgl2") as Timer | null;
  }

  /** The picture that is about to be drawn. Say when it is done with `end`. */
  begin(): void {
    const { gl, timer } = this;
    if (!timer || this.asked.length >= WAITING || this.turn++ % EACH) return;
    const q = gl.createQuery();
    if (!q) return;
    gl.beginQuery(timer.TIME_ELAPSED_EXT, q);
    this.asked.push(q);
    this.timing = true;
  }

  end(): void {
    if (!this.timing || !this.timer) return;
    this.gl.endQuery(this.timer.TIME_ELAPSED_EXT);
    this.timing = false;
  }

  /** What has been answered since the last time, in ms each. Empty between pictures that are timed. */
  answers(): number[] {
    const { gl, timer } = this, got: number[] = [];
    while (timer && this.asked.length && gl.getQueryParameter(this.asked[0], gl.QUERY_RESULT_AVAILABLE) === true) {
      const q = this.asked.shift()!, ms = Number(gl.getQueryParameter(q, gl.QUERY_RESULT)) / 1e6;
      gl.deleteQuery(q);
      // Something came between (the card changed its speed, the PC slept): these say nothing.
      if (gl.getParameter(timer.GPU_DISJOINT_EXT) === true) this.forget();
      else if (ms > 0) got.push(ms);
    }
    return got;
  }

  /** Lets go of what was still being waited for. */
  forget(): void {
    for (const q of this.asked) this.gl.deleteQuery(q);
    this.asked = [];
  }
}

// ── How finely it draws ────────────────────────────────────────────────────────────────────────

/** How much of the screen's own fineness it can be asked for, from the least to the most. */
export const SHARPNESS = [0.5, 0.6, 0.7, 0.85, 1] as const;
/** A screen that shows more than this many pictures a second gets fewer from a slow card, not coarser ones. */
export const SMOOTH_MS = 1000 / 60;
/** The part of the time between two pictures that one may take: up to the first it stays as it is, and after a step it aims for the second. */
const TOO_LONG = 0.88;
const ROOM = 0.62;
/** Finer again only when that would take no more than this. The gap to the others keeps it from going back and forth. */
const PLENTY = 0.5;
/** How many pictures are timed before that is looked at: about a second and a half of them. */
export const TIMED = 14;

/** How long it takes over a picture when nothing gets in its way. */
export const typical = (took: readonly number[]): number => [...took].sort((a, b) => a - b)[took.length >> 2];

/**
 * How finely to draw next, from how long the pictures took in the last two rounds and how much time there
 * is for each. One slow round proves nothing: an idle card runs slowly to save power, and only speeds up
 * once it is asked for more.
 */
export function nextSharpness(now: number, tookMs: number, beforeMs: number | null, everyMs: number): number {
  // Never more than two pictures of a screen: while a card draws one, everything else on the screen waits.
  const time = Math.min(Math.max(everyMs, SMOOTH_MS), 2 * SMOOTH_MS);
  const at = (step: number, ms: number): number => ms * (SHARPNESS[step] / SHARPNESS[now]) ** 2;
  const surely = beforeMs === null ? 0 : Math.min(tookMs, beforeMs);
  if (surely > time * TOO_LONG) {
    let to = now;
    while (to > 0 && at(to, surely) > time * ROOM) to--;
    return to;
  }
  const up = now + 1;
  return up < SHARPNESS.length && at(up, tookMs) < time * PLENTY ? up : now;
}
