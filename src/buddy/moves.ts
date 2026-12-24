// Lens Buddy: the moves. Each is a short clip layered on top of whatever the Buddy is already doing
// (looking at you, idling, following the look pad), written as a pure function of time so it can be
// tested without a canvas. Moods are the held poses that show what Lens is doing.
import { BIG_MOVES, DISCO_S, foot, FLOSS_S, JACK_S, SQUAT_S, STRIDE_S, TWIST_S, type BigMoveId } from "./bigMoves";
import { APART, BROW, CHIN, EAR, HANGING, HEART, KEYS, MIDDLE, MOUTH, OVER, TOGETHER, TURN, WHO_KNOWS, arm, armRound, between, handAt, through, tilt, withHand } from "./arms";
import { FIVE_S, fivingAlone, type Five } from "./five";
import { HOP_HIGH } from "./render/body";
import { SIT_S, UP_S, sitting } from "./seat";
import { DEG, lid, mix, smooth, swell } from "./spring";
import { noDelta, type MagicState, type PoseDelta, type TalkPhase } from "./types";

export { arm, reach } from "./arms";

export type MoveId =
  | "blink" | "blinkTwice" | "winkLeft" | "winkRight" | "squint" | "surprised"
  | "smile" | "laugh" | "think" | "listen" | "yawn"
  | "tilt" | "nod" | "shake" | "lookAround" | "peek" | "pat"
  | "hello" | "point" | "shrug" | "cheer" | "clap" | "dance" | "bow" | "salute" | "jump" | "stretch" | "sit"
  | Five
  | BigMoveId
  | "doze" | "sleep";

export type MoveGroup = "eyes" | "face" | "head" | "hands" | "body" | "dances" | "rest";

export interface Move {
  id: MoveId;
  /** What the Buddy does, in the words a person would use. */
  label: string;
  group: MoveGroup;
  /** One key that plays it while the Buddy window is in front. There are more moves than keys, so some have none. */
  key?: string;
  /** Clip length in seconds. Sleep holds until something wakes the Buddy. */
  seconds: number;
  /** The moment that shows it best in a picture that doesn't move, in seconds from its start. */
  best: number;
  /** How long one time of it takes, for a move that goes on for as long as it is asked to: ten jumping jacks, a dance for a minute. */
  each?: number;
  /** It can be kept up: a hug for ten seconds is one long hug. */
  holds?: true;
}

/** A move that goes on for longer than it does by itself. */
export interface LongMove {
  move: MoveId;
  seconds: number;
}

export const MOVES: readonly Move[] = [
  { id: "blink", label: "Blink", group: "eyes", key: "B", seconds: 0.24, best: 0.1 },
  { id: "blinkTwice", label: "Blink twice", group: "eyes", key: "V", seconds: 0.62, best: 0.1 },
  { id: "winkLeft", label: "Wink left", group: "eyes", key: "Q", seconds: 0.95, best: 0.3 },
  { id: "winkRight", label: "Wink right", group: "eyes", key: "E", seconds: 0.95, best: 0.3 },
  { id: "squint", label: "Squint", group: "eyes", key: "X", seconds: 1.8, best: 0.8, holds: true },
  { id: "surprised", label: "Surprised", group: "eyes", key: "O", seconds: 1.5, best: 0.6 },
  { id: "smile", label: "Smile", group: "face", key: "S", seconds: 2.0, best: 0.7, holds: true },
  { id: "laugh", label: "Laugh", group: "face", key: "F", seconds: 2.2, best: 0.9, holds: true },
  { id: "think", label: "Think", group: "face", key: "K", seconds: 3.0, best: 1.6, holds: true },
  { id: "listen", label: "Listen", group: "face", key: "L", seconds: 3.2, best: 1.6, holds: true },
  { id: "yawn", label: "Yawn", group: "face", key: "Y", seconds: 3.2, best: 1.6 },
  { id: "sulk", label: "Sulk", group: "face", seconds: 3.4, best: 1.6, holds: true },
  { id: "tilt", label: "Tilt", group: "head", key: "T", seconds: 1.8, best: 0.8, holds: true },
  { id: "nod", label: "Nod", group: "head", key: "N", seconds: 1.3, best: 0.35, each: 1 / 1.9 },
  { id: "shake", label: "Shake", group: "head", key: "H", seconds: 1.4, best: 0.36, each: 1 / 2.1 },
  { id: "lookAround", label: "Look around", group: "head", key: "A", seconds: 3.2, best: 1.0 },
  { id: "peek", label: "Peek", group: "head", key: "I", seconds: 2.4, best: 1.0, holds: true },
  { id: "pat", label: "Head pat", group: "head", key: "8", seconds: 3.2, best: 0.8, holds: true },
  { id: "hello", label: "Wave hello", group: "hands", key: "G", seconds: 2.4, best: 1.1, each: 1 / 2.1 },
  { id: "highFive", label: "High five", group: "hands", seconds: FIVE_S, best: 0.75 },
  { id: "fistBump", label: "Fist bump", group: "hands", seconds: FIVE_S, best: 0.75 },
  { id: "downLow", label: "Down low", group: "hands", seconds: FIVE_S, best: 0.75 },
  { id: "thumbsUp", label: "Thumbs up", group: "hands", seconds: 1.9, best: 0.8, holds: true },
  { id: "clap", label: "Clap", group: "hands", key: "M", seconds: 2.4, best: 1.2, each: 1 / 2.3 },
  { id: "point", label: "Point", group: "hands", key: "P", seconds: 2.2, best: 0.9, holds: true },
  { id: "salute", label: "Salute", group: "hands", key: "6", seconds: 1.9, best: 0.8, holds: true },
  { id: "shrug", label: "Shrug", group: "hands", key: "U", seconds: 1.8, best: 0.8, holds: true },
  { id: "heart", label: "Heart", group: "hands", seconds: 2.8, best: 1.4, holds: true },
  { id: "kiss", label: "Blow a kiss", group: "hands", seconds: 2.2, best: 0.95 },
  { id: "hug", label: "Hug", group: "hands", seconds: 3.2, best: 1.8, holds: true },
  { id: "flex", label: "Flex", group: "hands", seconds: 2.9, best: 0.6, holds: true },
  { id: "shush", label: "Shh", group: "hands", seconds: 2.3, best: 1.2, holds: true },
  { id: "facepalm", label: "Facepalm", group: "hands", seconds: 2.6, best: 1.2, holds: true },
  { id: "cheer", label: "Cheer", group: "body", key: "C", seconds: 2.2, best: 0.7, holds: true },
  { id: "bow", label: "Bow", group: "body", key: "W", seconds: 2.4, best: 1.1, holds: true },
  { id: "jump", label: "Jump", group: "body", key: "J", seconds: 1.5, best: 0.72 },
  { id: "stretch", label: "Stretch", group: "body", key: "R", seconds: 3.0, best: 1.15, holds: true },
  { id: "backflip", label: "Backflip", group: "body", key: "9", seconds: 2.5, best: 0.9 },
  { id: "twirl", label: "Twirl", group: "body", seconds: 2.3, best: 1.0 },
  { id: "kick", label: "Kick", group: "body", seconds: 1.7, best: 0.8 },
  { id: "jacks", label: "Jumping jacks", group: "body", seconds: 3.4, best: 0.45, each: JACK_S },
  { id: "squats", label: "Squats", group: "body", seconds: 3.4, best: 0.8, each: SQUAT_S },
  { id: "balance", label: "Balance", group: "body", seconds: 3.8, best: 1.9, holds: true },
  { id: "float", label: "Float", group: "body", seconds: 5, best: 2.5, holds: true },
  { id: "run", label: "Run", group: "body", seconds: 3.2, best: 0.9, each: STRIDE_S },
  { id: "superhero", label: "Superhero", group: "body", seconds: 3.0, best: 1.2, holds: true },
  { id: "sit", label: "Sit down", group: "body", seconds: 4.6, best: 2.2, holds: true },
  { id: "dance", label: "Dance", group: "dances", key: "D", seconds: 4.4, best: 1.5, each: 1 / 1.05 },
  { id: "moonwalk", label: "Moonwalk", group: "dances", seconds: 5.0, best: 1.3 },
  { id: "robot", label: "Robot", group: "dances", seconds: 3.5, best: 1.0, each: 3.08 },
  { id: "floss", label: "Floss", group: "dances", seconds: 3.8, best: 0.6, each: FLOSS_S },
  { id: "dab", label: "Dab", group: "dances", seconds: 1.7, best: 0.8 },
  { id: "airGuitar", label: "Air guitar", group: "dances", seconds: 4.4, best: 1.2, each: 1 / 1.7 },
  { id: "disco", label: "Disco", group: "dances", seconds: 4.8, best: 0.5, each: 4 * DISCO_S },
  { id: "chicken", label: "Chicken dance", group: "dances", seconds: 4.4, best: 1.8, each: 4.4 },
  { id: "twist", label: "Twist", group: "dances", seconds: 4.0, best: 1.6, each: TWIST_S },
  { id: "doze", label: "Doze off", group: "rest", key: "7", seconds: 4.6, best: 2.0 },
  { id: "sleep", label: "Sleep", group: "rest", key: "Z", seconds: Infinity, best: 2.4 },
];

const BY_ID = new Map(MOVES.map((m) => [m.id, m]));
const BY_KEY = new Map(MOVES.flatMap((m) => (m.key ? [[m.key, m] as const] : [])));

export function moveById(id: MoveId): Move {
  return BY_ID.get(id)!;
}

/** The move a key plays, or null. Keys with Ctrl, Alt or Win held belong to Windows and Lens, not the Buddy. */
export function moveForKey(key: string, mods: { ctrl?: boolean; alt?: boolean; meta?: boolean } = {}): Move | null {
  if (mods.ctrl || mods.alt || mods.meta || key.length !== 1) return null;
  return BY_KEY.get(key.toUpperCase()) ?? null;
}

/** What a move that goes on needs besides its times: to begin, and to come to rest. */
const EASE_S = 0.2;

/** A move `n` times over: one that goes on is that much longer, and any other is played that many times. */
export function times(id: MoveId, n: number): readonly (MoveId | LongMove)[] {
  const { each } = moveById(id);
  return each ? [{ move: id, seconds: n * each + EASE_S }] : Array.from({ length: n }, () => id);
}

/** A move for about `seconds`: kept up for that long, or a whole number of times. */
export function lasting(id: MoveId, seconds: number): readonly (MoveId | LongMove)[] {
  const { each, holds, seconds: one } = moveById(id);
  if (holds) return [{ move: id, seconds: Math.max(one, seconds) }];
  return Number.isFinite(one) ? times(id, Math.max(1, Math.round((seconds - (each ? EASE_S : 0)) / (each ?? one)))) : [id];
}

/** The same move in no more than `most` seconds, or as near to that as once is. */
export function shorter({ move, seconds }: LongMove, most: number): LongMove {
  const { each } = moveById(move);
  return { move, seconds: Math.min(seconds, each ? Math.max(1, Math.floor((most - EASE_S) / each)) * each + EASE_S : most) };
}

/** Arms up and out, palms to the ceiling. */
const REACHED = withHand({ arm: 2.78, fore: 0.12 }, [0.5, -0.85, 0], [-0.2, -0.35, 0.9]);
/** A flat hand on the side of its thigh, and off it. */
const ON_THIGH = handAt(0.25, 0.93, 0.1, "out", [-0.1, 1, 0.15], [-0.9, 0, -0.4]), OFF_THIGH = handAt(0.4, 0.82, 0.2, "out", [0.1, 1, 0.3], [-0.9, 0, -0.4]);
/** How long a bend to each side takes. */
const BEND_S = 2.4;

/**
 * What `id` adds to the pose `t` seconds after it began, in a clip `len` long. Nothing before it starts or
 * after it ends. With something in its left hand (`handFull`), what takes two hands is done with the other.
 */
export function sampleMove(id: MoveId, t: number, len = moveById(id).seconds, handFull = false): PoseDelta {
  const d = noDelta();
  if (t <= 0 || t >= len) return d;
  switch (id) {
    case "blink":
      d.blinkL = d.blinkR = lid(t, 0, len);
      break;

    case "blinkTwice":
      d.blinkL = d.blinkR = Math.max(lid(t, 0, 0.22), lid(t, 0.34, 0.26));
      break;

    case "winkLeft":
    case "winkRight": {
      const e = swell(t, len, 0.14, 0.32);
      const left = id === "winkLeft";
      if (left) {
        d.blinkL = e;
        d.blinkR = 0.18 * e;
      } else {
        d.blinkR = e;
        d.blinkL = 0.18 * e;
      }
      // The head tips towards the eye that winks.
      d.roll = (left ? 6 : -6) * DEG * e;
      d.smile = 0.3 * e;
      d.lift = 0.008 * e;
      break;
    }

    case "squint": {
      const e = swell(t, len, 0.22, 0.4);
      d.squint = 0.8 * e;
      d.lean = 0.045 * e;
      d.pitch = -3 * DEG * e;
      break;
    }

    case "surprised": {
      const e = swell(t, len, 0.07, 0.6);
      d.wide = 0.3 * e;
      d.pitch = 7 * DEG * e;
      d.lift = 0.03 * e;
      d.lean = -0.05 * e;
      d.glow = 0.5 * e;
      d.energy = 0.5 * e;
      break;
    }

    case "smile": {
      const e = swell(t, len, 0.2, 0.45);
      d.smile = e;
      d.pitch = 4 * DEG * e;
      d.roll = 3 * DEG * Math.sin(2.6 * t) * e;
      d.lift = 0.012 * e;
      d.glow = 0.12 * e;
      break;
    }

    case "laugh": {
      const e = swell(t, len, 0.18, 0.5);
      // The head goes back, the shoulders shake, and a hand goes to its middle.
      const shake = Math.sin(TURN * 4.2 * t);
      d.smile = e;
      d.squint = 0.35 * e;
      d.pitch = (9 + 2 * shake) * DEG * e;
      d.lift = (0.008 + 0.009 * shake) * e;
      d.crouch = 0.1 * (0.5 + 0.5 * shake) * e;
      d.mouth = (0.55 + 0.3 * shake) * e;
      d.roll = 4 * DEG * Math.sin(2.1 * t) * e;
      d.glow = 0.2 * e;
      d.energy = 0.4 * e;
      d.shrugL = d.shrugR = 0.014 * (1 + shake) * e;
      arm(d, "R", MIDDLE, swell(t, len, 0.3, 0.5));
      break;
    }

    case "yawn": {
      // In, a long way open, and out again; a hand comes up to cover it.
      const e = swell(t, len, 0.9, 0.9);
      d.mouth = swell(t - 0.35, len - 0.9, 0.7, 0.6);
      d.squint = 0.75 * e;
      d.blinkL = d.blinkR = 0.82 * swell(t - 0.5, len - 1.1, 0.5, 0.6);
      d.pitch = 10 * DEG * e;
      d.lift = 0.014 * e;
      d.roll = -4 * DEG * e;
      d.glow = -0.15 * e;
      arm(d, "R", MOUTH, swell(t - 0.25, len - 0.6, 0.6, 0.6));
      break;
    }

    case "think": {
      const e = swell(t, len, 0.3, 0.5);
      d.look = { x: 0.5, y: 0.6 };
      d.lookWeight = e;
      d.roll = -5 * DEG * e;
      d.squint = 0.25 * e;
      d.iris = e;
      d.energy = 0.7 * e;
      d.glow = (0.2 + 0.2 * Math.sin(5.5 * t)) * e;
      // A hand under the chin.
      arm(d, "R", CHIN, swell(t, len, 0.45, 0.5));
      break;
    }

    case "listen": {
      const e = swell(t, len, 0.25, 0.45);
      d.lean = 0.07 * e;
      d.roll = -7 * DEG * e;
      d.wide = 0.05 * e;
      d.glow = (0.15 + 0.3 * (0.5 + 0.5 * Math.sin(4.6 * t))) * e;
      // A hand cupped to the ear, and the head tipped towards it.
      arm(d, "R", EAR, swell(t, len, 0.4, 0.5));
      break;
    }

    case "hello": {
      const e = swell(t, len, 0.16, 0.5);
      // An elbow out to the side, the hand up beside the head, and the forearm waves.
      const up = swell(t, len, 0.3, 0.45);
      // The springs round off a beat this quick, so it is asked to go further than it gets.
      arm(d, "R", { arm: 1.35, fore: 1.5 + 0.95 * Math.sin(TURN * 2.1 * t) * swell(t, len, 0.5, 0.5) }, up);
      d.roll = -5 * DEG * e;
      // Its weight goes to the other foot, and the shoulder up with the arm.
      d.sway = -0.012 * e;
      d.hips = -0.025 * e;
      tilt(d, 0.016 * e);
      d.smile = smooth(0.1, 0.5, t) * e;
      d.lift = 0.02 * e;
      d.wide = 0.08 * e;
      d.glow = 0.25 * e;
      d.energy = 0.4 * e;
      break;
    }

    case "point": {
      const e = swell(t, len, 0.28, 0.45);
      // An arm straight out, a finger at the end of it, and a look along it.
      arm(d, "R", { arm: 1.78, fore: 0.02 }, e);
      d.curlR = d.fingerR = e;
      d.look = { x: 0.9, y: 0.1 };
      d.lookWeight = e;
      d.sway = 0.018 * e;
      d.hips = -0.03 * e;
      d.roll = -3 * DEG * e;
      break;
    }

    case "shrug": {
      const e = swell(t, len, 0.2, 0.45);
      // Elbows in, both forearms out, palms up, and the head sinks between the shoulders.
      for (const side of ["L", "R"] as const) arm(d, side, WHO_KNOWS, e);
      d.lift = -0.022 * e;
      d.shrugL = d.shrugR = 0.045 * e;
      d.roll = 7 * DEG * e;
      d.squint = 0.2 * e;
      d.pitch = 3 * DEG * e;
      break;
    }

    case "cheer": {
      const e = swell(t, len, 0.16, 0.5);
      // Both arms up, and a small hop on each beat with a push of the hands in it.
      const beat = Math.abs(Math.sin(TURN * 1.1 * t));
      for (const side of ["L", "R"] as const) arm(d, side, { arm: 2.2 + 0.5 * beat, fore: 1.15 - 1.05 * beat }, e);
      d.brisk = 0.45 * e;
      d.hop = 0.07 * beat * swell(t, len, 0.2, 0.7);
      d.smile = e;
      d.pitch = 5 * DEG * e;
      d.glow = 0.3 * e;
      d.energy = 0.6 * e;
      break;
    }

    case "clap": {
      const e = swell(t, len, 0.22, 0.4);
      // Two hands in front, together and apart. They are sprung (engine.ts), which rounds off a beat
      // this quick, so they are asked to go further than they get. They come up apart.
      const beat = Math.cos(TURN * 2.3 * (t - 0.3)), claps = smooth(0.3, 0.45, t) * (1 - smooth(len - 0.45, len - 0.3, t));
      const open = mix(1.3, 0.3 + 1.05 * beat, claps);
      // With something in one hand, the other claps on its thigh.
      if (handFull) arm(d, "R", between(ON_THIGH, OFF_THIGH, open), e);
      else for (const side of ["L", "R"] as const) armRound(d, side, between(TOGETHER, APART, open), e);
      d.smile = e;
      d.pitch = 3 * DEG * e;
      d.lift = -0.008 * beat * e;
      d.roll = 3 * DEG * Math.sin(3 * t) * e;
      d.glow = 0.2 * e;
      d.energy = 0.4 * e;
      break;
    }

    case "dance": {
      const e = swell(t, len, 0.35, 0.6);
      // Side to side on a slow beat: the hips lead, the arms answer, the head tips the other way.
      const beat = TURN * 1.05 * t;
      const s = Math.sin(beat);
      d.sway = 0.04 * s * e;
      d.hips = 0.075 * Math.sin(beat + 0.4) * e;
      tilt(d, -0.024 * s * e);
      d.roll = -7 * DEG * s * e;
      d.hop = 0.03 * Math.abs(Math.cos(beat)) * e;
      d.crouch = 0.22 * Math.abs(s) * e;
      arm(d, "L", { arm: 0.85 + 0.5 * s, fore: 1.2 - 0.35 * s }, e);
      arm(d, "R", { arm: 0.85 - 0.5 * s, fore: 1.2 + 0.35 * s }, e);
      d.smile = 0.8 * e;
      d.energy = 0.7 * e;
      d.glow = 0.15 * e;
      break;
    }

    case "sit":
      sitting(d, "floor", Math.min(1, t / SIT_S, (len - t) / UP_S), t);
      break;

    case "highFive":
    case "fistBump":
    case "downLow":
      return fivingAlone(id, t);

    case "bow": {
      const e = swell(t, len, 0.5, 0.6);
      // A hand on the chest, the head and shoulders down.
      arm(d, "R", HEART, swell(t, len, 0.35, 0.5));
      d.pitch = -27 * DEG * e;
      d.lift = -0.035 * e;
      d.crouch = 0.14 * e;
      d.lean = 0.09 * e;
      d.blinkL = d.blinkR = 0.85 * smooth(0.3, 0.7, e);
      break;
    }

    case "salute": {
      const e = swell(t, len, 0.16, 0.4);
      // Up straight, eyes ahead, the hand to the brow and down again.
      arm(d, "R", BROW, swell(t, len, 0.22, 0.35));
      d.look = { x: 0, y: 0.12 };
      d.lookWeight = 0.9 * e;
      d.lift = 0.02 * e;
      d.pitch = 3 * DEG * e;
      break;
    }

    case "jump": {
      // Down, up, down, and up again: the knees take the landing.
      const down = swell(t, 0.42, 0.2, 0.14);
      const air = t > 0.36 && t < 1.02 ? Math.sin((Math.PI * (t - 0.36)) / 0.66) : 0;
      const land = swell(t - 0.98, 0.5, 0.08, 0.36);
      d.crouch = Math.max(0.85 * down, 0.6 * land);
      d.hop = HOP_HIGH * air;
      const up = smooth(0.25, 0.5, t) * (1 - smooth(0.95, 1.3, t));
      // The arms swing back as it goes down, up with the jump, and out for the landing.
      const back = { arm: 0.26, armOn: -0.75, fore: 0, foreOn: 0.25 }, high = { arm: 2.2, armOn: 0.5, fore: 0.3 }, out = { arm: 0.8, armOn: 0.35, fore: 0.3, foreOn: 0.3 };
      for (const side of ["L", "R"] as const) through(d, side, t, [[0.24, back], [0.52, high], [0.82, high], [1.08, out], [len, HANGING]]);
      d.wide = 0.15 * air;
      d.smile = 0.6 * up;
      d.lift = 0.01 * air;
      break;
    }

    case "stretch": {
      const e = swell(t, len, 0.7, 0.8);
      // Arms up and out with the palms to the ceiling, the head back, up on the toes, and a slow bend to each side:
      // the hips go the other way, and the arm on the outside goes over the head.
      const held = len - 0.7, bend = Math.sin((TURN * Math.max(1, Math.round(held / BEND_S)) * (t - 0.35)) / held) * e;
      arm(d, "L", between(REACHED, OVER, Math.max(0, bend)), e);
      arm(d, "R", between(REACHED, OVER, Math.max(0, -bend)), e);
      d.pitch = 9 * DEG * e;
      d.roll = -12 * DEG * bend;
      d.hop = 0.025 * e;
      d.sway = 0.085 * bend;
      d.hips = -0.07 * bend;
      tilt(d, -0.045 * bend);
      d.squint = 0.7 * e;
      d.smile = 0.3 * e;
      break;
    }

    case "tilt": {
      const e = swell(t, len, 0.28, 0.45);
      d.roll = 15 * DEG * e;
      d.yaw = -5 * DEG * e;
      d.pitch = 2 * DEG * e;
      d.wide = 0.05 * e;
      break;
    }

    case "nod": {
      const e = swell(t, len, 0.12, 0.35);
      d.pitch = -10 * DEG * Math.sin(TURN * 1.9 * t) * e;
      d.blinkL = d.blinkR = 0.12 * e;
      break;
    }

    case "shake": {
      const e = swell(t, len, 0.12, 0.4);
      d.yaw = 14 * DEG * Math.sin(TURN * 2.1 * t) * e;
      d.squint = 0.25 * e;
      break;
    }

    case "lookAround": {
      // Left, rest there, right, rest there, back to you. A blink on the way across.
      let x: number;
      if (t < 0.45) x = -smooth(0, 0.45, t);
      else if (t < 1.25) x = -1;
      else if (t < 1.8) x = -1 + 2 * smooth(1.25, 1.8, t);
      else if (t < 2.6) x = 1;
      else x = 1 - smooth(2.6, 3.2, t);
      d.look = { x: 0.85 * x, y: 0.05 };
      d.lookWeight = swell(t, len, 0.15, 0.35);
      d.blinkL = d.blinkR = lid(t, 1.3, 0.22);
      break;
    }

    case "peek": {
      const e = swell(t, len, 0.35, 0.5);
      // Leans over to one side to see past something, and looks at you from there.
      d.sway = 0.085 * e;
      d.hips = -0.05 * e;
      tilt(d, -0.03 * e);
      d.roll = -15 * DEG * e;
      d.yaw = -9 * DEG * e;
      d.lean = 0.09 * e;
      d.lift = -0.01 * e;
      d.crouch = 0.3 * e;
      // An arm out behind it, for balance.
      arm(d, "L", { arm: 0.62, armOn: -0.2, fore: 0.3, foreOn: 0.2 }, e);
      d.look = { x: 0, y: 0.08 };
      d.lookWeight = 0.8 * e;
      d.wide = 0.16 * e;
      d.blinkL = d.blinkR = lid(t, 1.2, 0.24);
      break;
    }

    case "pat":
      return stroked(Math.sin(TURN * 0.6 * t), swell(t, len, 0.35, 0.7));

    case "doze": {
      // The lids go, then the head. It starts awake, and looks as if nothing had happened.
      const under = swell(t, 3.4, 1.7, 0.12);
      const start = swell(t - 3.3, 1.2, 0.08, 0.8);
      d.blinkL = d.blinkR = Math.max(smooth(0, 0.8, under), lid(t, 3.95, 0.2));
      d.pitch = (-15 * smooth(0.35, 1, under) + 8 * start) * DEG;
      d.roll = 5 * DEG * under;
      d.lift = -0.016 * under + 0.02 * start;
      d.wide = 0.22 * start;
      d.glow = -0.3 * under + 0.3 * start;
      d.energy = -0.25 * under;
      break;
    }

    case "sleep":
      // Held by the engine (sleeping), not played as a clip.
      break;

    default:
      BIG_MOVES[id](d, t, len, handFull);
  }
  return d;
}

/**
 * A hand on its head: its eyes close, it smiles, and the head leans into the hand. `side` is where
 * the hand is on it (−1…1 across), and `e` how much of this shows.
 */
export function stroked(side: number, e: number): PoseDelta {
  const d = noDelta();
  // Its eyes stay put: they don't chase a hand that goes back and forth over them.
  d.look = { x: 0.1 * side, y: 0 };
  d.lookWeight = e;
  d.smile = e;
  d.roll = -13 * DEG * side * e;
  d.pitch = -5 * DEG * e;
  d.lift = 0.012 * e;
  d.sway = 0.02 * side * e;
  d.glow = 0.3 * e;
  d.energy = 0.35 * e;
  return d;
}

/** The pose of a sleeping Buddy, `t` seconds after it nodded off: lids shut, head bowed, lights low. */
export function sleeping(t: number): PoseDelta {
  const d = noDelta();
  const e = smooth(0, 1.3, t);
  d.blinkL = d.blinkR = e;
  d.pitch = (-13 + 1.6 * Math.sin(1.05 * t)) * DEG * e;
  d.roll = 5 * DEG * e;
  d.lift = -0.018 * e;
  d.glow = -0.5 * e;
  d.energy = -0.45 * e;
  return d;
}

/** How long the one-shot moods last, in seconds. The same lengths the pet uses (src/pets/life/magicLink.ts). */
export const MOOD_SECONDS = { done: 1.2, error: 1.0 } as const;
/** How long it waits for the person before it taps its foot. */
const WAITS_S = 6;

/** Lens's own words for each mood, as the pet's bubble says them. */
export const MOOD_LABEL: Record<MagicState, string | null> = {
  idle: null,
  thinking: "Thinking",
  acting: "Working on it",
  waiting: "Needs your OK",
  done: "Done",
  error: "Hit a snag",
};

/**
 * What Lens is doing, shown on the Buddy `t` seconds after the state began. Thinking, working and
 * waiting hold for as long as the state does; done and a snag play once and end.
 */
export function mood(state: MagicState, t: number): PoseDelta {
  const d = noDelta();
  if (t < 0) return d;
  switch (state) {
    case "idle":
      break;

    case "thinking": {
      // Eyes up and to the side, the nebula in them.
      const e = smooth(0, 0.4, t);
      d.look = { x: 0.45 + 0.12 * Math.sin(0.6 * t), y: 0.55 };
      d.lookWeight = 0.85 * e;
      d.roll = (-4 + 1.5 * Math.sin(0.9 * t)) * DEG * e;
      d.squint = 0.2 * e;
      d.iris = e;
      d.energy = 0.8 * e;
      d.glow = (0.15 + 0.15 * Math.sin(4 * t)) * e;
      arm(d, "R", CHIN, smooth(0.1, 0.7, t));
      break;
    }

    case "acting": {
      // Head down over the work, eyes moving across it.
      const e = smooth(0, 0.4, t);
      d.look = { x: 0.25 * Math.sin(1.3 * t), y: -0.35 };
      d.lookWeight = 0.8 * e;
      d.lean = 0.04 * e;
      d.pitch = -4 * DEG * e;
      d.squint = 0.15 * e;
      d.iris = 0.7 * e;
      d.energy = 1.1 * e;
      d.glow = 0.1 * e;
      // Both hands out in front, busy: they type from the wrist.
      const busy = smooth(0.1, 0.6, t);
      arm(d, "L", { ...KEYS, wristOn: KEYS.wristOn + 0.3 * Math.sin(9 * t) }, busy);
      arm(d, "R", { ...KEYS, wristOn: KEYS.wristOn + 0.3 * Math.sin(9 * t + 2) }, busy);
      break;
    }

    case "waiting": {
      // Looks straight at you and stays there. This one needs a person, so it never times out.
      const e = smooth(0, 0.35, t);
      d.look = { x: 0, y: 0.12 };
      d.lookWeight = 0.9 * e;
      d.wide = 0.12 * e;
      d.lift = (0.014 + 0.006 * Math.sin(2.2 * t)) * e;
      d.roll = 4 * DEG * Math.sin(0.7 * t) * e;
      d.glow = (0.2 + 0.25 * (0.5 + 0.5 * Math.sin(2.4 * t))) * e;
      const beat = t % 3.2;
      d.blinkL = d.blinkR = Math.max(lid(beat, 2.4, 0.2), lid(beat, 2.7, 0.22));
      // A hand up, the way you would ask for a moment of someone's time.
      arm(d, "R", { arm: 2.05, fore: 0.62 + 0.06 * Math.sin(2.2 * t) }, smooth(0.05, 0.6, t));
      // After a while it taps its foot, now and then.
      if (t > WAITS_S) foot(d, "R", 0.02 * smooth(0, 0.4, t - WAITS_S), 0, 0, 0.6 * Math.max(0, Math.sin(TURN * 2.1 * t)) * swell((t - WAITS_S) % 5.2, 1.9, 0.2, 0.25));
      break;
    }

    case "done": {
      const len = MOOD_SECONDS.done;
      const e = swell(t, len, 0.12, 0.4);
      d.smile = e;
      d.pitch = -9 * DEG * Math.sin(Math.PI * Math.min(1, t / 0.55)) * e;
      d.glow = 0.3 * e;
      d.energy = 0.6 * e;
      // Both arms up for a moment, and the heels leave the ground.
      for (const side of ["L", "R"] as const) arm(d, side, { arm: 2.5, fore: 0.3 }, e);
      // Nothing once it is over: a sine of a half turn is only nearly zero.
      d.hop = t < len ? 0.045 * Math.sin((Math.PI * t) / len) : 0;
      break;
    }

    case "error": {
      const len = MOOD_SECONDS.error;
      const e = swell(t, len, 0.1, 0.35);
      d.yaw = 9 * DEG * Math.sin(TURN * 2.4 * t) * e;
      d.squint = 0.45 * e;
      d.pitch = -3 * DEG * e;
      d.glow = -0.2 * e;
      d.energy = -0.3 * e;
      for (const side of ["L", "R"] as const) arm(d, side, WHO_KNOWS, 0.85 * e);
      break;
    }
  }
  return d;
}

/**
 * A conversation, shown on the Buddy `t` seconds into a phase. `beat` is the seconds since the last
 * word it spoke (Lens's voice says which word it is on), so it moves with its own speech. Thinking is
 * not here: while it thinks of an answer it shows Lens's own thinking mood.
 */
export function talking(phase: TalkPhase, t: number, beat = Infinity): PoseDelta {
  const d = noDelta();
  if (t < 0) return d;
  if (phase === "listening") {
    // Leans in, a hand to the ear, eyes on you.
    const e = smooth(0, 0.35, t);
    d.lean = 0.06 * e;
    d.roll = -6 * DEG * e;
    d.wide = 0.07 * e;
    d.look = { x: 0, y: 0.06 };
    d.lookWeight = 0.75 * e;
    d.glow = (0.18 + 0.14 * Math.sin(3.2 * t)) * e;
    arm(d, "R", EAR, smooth(0.05, 0.55, t));
  } else if (phase === "speaking") {
    // An open hand that moves as it talks, and a small nod on each word.
    const e = smooth(0, 0.3, t);
    const word = Number.isFinite(beat) ? Math.exp(-Math.max(0, beat) * 7) : 0;
    d.look = { x: 0, y: 0.05 };
    d.lookWeight = 0.7 * e;
    d.pitch = (-3.2 * word + 1.2 * Math.sin(2.1 * t)) * DEG * e;
    d.roll = 2.4 * DEG * Math.sin(1.3 * t) * e;
    d.lift = 0.006 * word * e;
    d.smile = 0.22 * e;
    d.glow = (0.12 + 0.28 * word) * e;
    d.energy = 0.35 * e;
    arm(d, "R", { arm: 0.42 + 0.08 * Math.sin(1.7 * t), armOn: 0.1, fore: 1.1 + 0.22 * Math.sin(2.9 * t) + 0.12 * word, foreOn: 0.7 + 0.12 * Math.sin(2.3 * t) }, e);
  }
  return d;
}
