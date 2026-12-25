// Someone in front of the camera, acted: what the models would say of a person who looks about, winks,
// smiles and waves (src/buddy/sight.ts). For pictures and checks of "Copy me" with no camera to hand.
//
//   sight=acted     they are in view from the start
//   sight=nobody    the camera is on and nobody is there
//   sight=none      no camera (any key of NO_SIGHT, sense.ts)
//   sight=camera    the real thing, with the browser's own camera
import { Mirror, type FaceSeen } from "../../../src/buddy/mirror";
import { NO_SIGHT, SightError, type NoSight } from "../../../src/buddy/sense";
import { openSight, type Look, type OpenSight } from "../../../src/buddy/sight";
import { Lesson, type TaughtMove } from "../../../src/buddy/taught";

const wave = (t: number, every: number, at = 0): number => Math.sin(((t + at) / every) * Math.PI * 2);
const bump = (t: number, every: number, from: number, long: number): number => (((t % every) + every) % every > from && t % every < from + long ? 1 : 0);

/** The face of someone `t` seconds in. */
function faceAt(t: number): FaceSeen {
  const wink = bump(t, 6, 3, 0.7), blink = bump(t, 3.1, 1, 0.14), smile = bump(t, 6, 2.4, 2);
  return {
    yaw: 0.45 * wave(t, 5), pitch: -0.12 + 0.12 * wave(t, 3.7), roll: 0.22 * wave(t, 4.1, 1), x: 0.5 + 0.03 * wave(t, 4), y: 0.42, far: 55,
    shapes: {
      eyeBlinkLeft: 0.12 + 0.6 * blink, eyeBlinkRight: 0.12 + 0.6 * Math.max(blink, wink), mouthSmileLeft: 0.05 + 0.8 * smile, mouthSmileRight: 0.05 + 0.8 * smile,
      jawOpen: 0.02 + 0.4 * bump(t, 6, 4.8, 0.8), browOuterUpLeft: 0.06, browOuterUpRight: 0.06,
    },
  };
}

/** Their body, mirrored: one arm waves, the other hangs. */
function bodyAt(t: number): number[][] {
  const b = Array.from({ length: 33 }, () => [0.5, 0.5, 0.05]);
  const put = (i: number, x: number, y: number) => (b[i] = [x, y, 0.99]);
  put(0, 0.5, 0.42);
  put(7, 0.44, 0.4);
  put(8, 0.56, 0.4);
  put(11, 0.36, 0.72);
  put(12, 0.64, 0.72);
  put(13, 0.3, 0.95);
  put(14, 0.76, 0.66);
  put(16, 0.8 + 0.06 * wave(t, 0.8), 0.36);
  return b;
}

const lookAt = (t: number, dt: number, every: number): Look => ({ dt, wide: 4 / 3, ...(every % 3 ? { face: faceAt(t) } : { body: bodyAt(t) }) });

export function actedSight(how: string | null): OpenSight | undefined {
  if (how === null) return undefined;
  if (how === "camera") return openSight;
  return async ({ see, signal }) => {
    await new Promise((soon) => setTimeout(soon, 300));
    if (how in NO_SIGHT) throw new SightError(how as NoSight);
    let n = 0, last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now(), dt = (now - last) / 1000;
      last = now;
      n++;
      see(how === "nobody" ? { dt, wide: 4 / 3, face: null, body: null } : lookAt(now / 1000, dt, n));
    }, 33);
    signal.addEventListener("abort", () => window.clearInterval(timer));
  };
}

/** taught=The floss|Silly wave: moves it has been taught, each the same person waving at another moment. */
export const actedMoves = (names: string): TaughtMove[] =>
  names.split("|").map((name, i) => {
    const mirror = new Mirror(), lesson = new Lesson(), dt = 1 / 30;
    let t = i * 1.7, whole = false;
    for (let n = 0; !whole; n++, t += dt) {
      const copy = mirror.see(dt, lookAt(t, dt, n));
      whole = t > i * 1.7 + 1 && lesson.add(copy?.delta ?? null, dt);
    }
    return { id: `t${i}`, name, frames: lesson.frames() };
  });
