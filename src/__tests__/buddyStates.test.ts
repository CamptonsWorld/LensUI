// Lens Buddy: its states (src/buddy/states.ts) and its mouth.
import { describe, expect, test } from "bun:test";
import { BuddyEngine } from "../buddy/engine";
import { HEAD_FRAGMENT } from "../buddy/render/shaders";
import { readBuddyFile, writeBuddyFile } from "../buddy/share";
import { BUDDY_STATES, ENTER_FROM, ENTER_SECONDS, STATE_LOOPS, enterGrow, mouthOpen, stateFor, stateLayer } from "../buddy/states";
import { newSign } from "../buddy/sign";
import { readStyle, styleFor } from "../buddy/style";

const run = (e: BuddyEngine, seconds: number, each?: () => void): void => {
  for (let t = 0; t < seconds; t += 1 / 60) {
    e.step(1 / 60);
    each?.();
  }
};
const cause = { connecting: false, talk: "idle", magic: "idle", entering: false } as const;

describe("which state shows", () => {
  test("the four, in the video's order: three loop, the entrance plays once", () => {
    expect([...BUDDY_STATES]).toEqual(["loading", "idle", "searching", "enter"]);
    expect(STATE_LOOPS).toEqual({ loading: true, idle: true, searching: true, enter: false });
  });

  test("the entrance wins, then a brain connecting, then thinking; otherwise idle", () => {
    expect(stateFor(cause)).toBe("idle");
    expect(stateFor({ ...cause, talk: "thinking" })).toBe("searching");
    expect(stateFor({ ...cause, connecting: true, talk: "thinking" })).toBe("loading");
    expect(stateFor({ ...cause, entering: true, connecting: true, talk: "thinking" })).toBe("enter");
    for (const talk of ["idle", "listening", "speaking"] as const) expect(stateFor({ ...cause, talk })).toBe("idle");
    // What Lens Magic is doing has its own moods: it does not change the state.
    expect(stateFor({ ...cause, magic: "thinking" })).toBe("idle");
  });

  test("the engine follows: thinking is searching, a brain connecting is loading", () => {
    const e = new BuddyEngine({ seed: 3 });
    e.settle();
    run(e, 0.2);
    expect(e.state).toBe("idle");
    e.setTalk("thinking");
    run(e, 0.2);
    expect(e.state).toBe("searching");
    e.connecting = true;
    run(e, 0.2);
    expect(e.state).toBe("loading");
    e.connecting = false;
    e.setTalk("speaking");
    run(e, 0.2);
    expect(e.state).toBe("idle");
  });

  test("when it first appears it makes its entrance, then it is idle", () => {
    const e = new BuddyEngine({ seed: 3 });
    e.enter();
    e.step(1 / 60);
    expect(e.state).toBe("enter");
    run(e, ENTER_SECONDS);
    expect(e.state).toBe("idle");
    // Already in place, asking it to enter again changes nothing.
    e.enter();
    e.step(1 / 60);
    expect(e.state).toBe("idle");
  });
});

describe("each state, as the Buddy shows it", () => {
  test("loading: the eyes close to lines, then the face fades and light moves inside the head", () => {
    const e = new BuddyEngine({ seed: 5 });
    e.settle();
    e.show("loading");
    run(e, 0.25);
    expect(e.pose.blinkL).toBeGreaterThan(0.6);
    expect(e.pose.face).toBeGreaterThan(0.9);
    run(e, 2);
    expect(e.pose.face).toBeLessThan(0.05);
    expect(e.pose.inner).toBeGreaterThan(0.9);
    // Back to idle, the face and its eyes come back and the light goes.
    e.show("idle");
    run(e, 2);
    expect(e.pose.face).toBeGreaterThan(0.95);
    expect(e.pose.inner).toBeLessThan(0.05);
  });

  test("searching: the head tilts and rolls around, up to about 30 degrees, never the same twice", () => {
    let maxRoll = 0, maxTilt = 0, minYaw = 0, maxYaw = 0;
    for (let t = 0; t < 12; t += 0.05) {
      const d = stateLayer("searching", t, false);
      maxRoll = Math.max(maxRoll, Math.abs(d.roll));
      maxTilt = Math.max(maxTilt, Math.hypot(d.pitch, d.roll));
      minYaw = Math.min(minYaw, d.yaw);
      maxYaw = Math.max(maxYaw, d.yaw);
    }
    const deg = 180 / Math.PI;
    expect(maxRoll * deg).toBeGreaterThan(20);
    expect(maxTilt * deg).toBeLessThan(40);
    // Left and right.
    expect(minYaw).toBeLessThan(-0.3);
    expect(maxYaw).toBeGreaterThan(0.3);
  });

  test("with motion reduced every state still shows, held still: no roll going round, no light moving", () => {
    const a = stateLayer("searching", 1, true);
    const b = stateLayer("searching", 7, true);
    expect(a.roll).toBe(b.roll);
    expect(a.yaw).toBe(b.yaw);
    expect(a.yaw).not.toBe(0);
    const e = new BuddyEngine({ seed: 5 });
    e.calm = true;
    e.settle();
    e.show("loading");
    run(e, 2);
    expect(e.pose.face).toBeLessThan(0.05);
    // The billow (and the light inside, which moves with it) stands still.
    const cloud = e.pose.cloud;
    run(e, 1);
    expect(e.pose.cloud).toBe(cloud);
  });

  test("enter: small, then a touch past its size, then settled", () => {
    expect(enterGrow(0)).toBe(ENTER_FROM);
    let peak = 0, peakAt = 0;
    for (let t = 0; t <= ENTER_SECONDS; t += 0.01) {
      const g = enterGrow(t);
      if (g > peak) [peak, peakAt] = [g, t];
    }
    expect(peak).toBeGreaterThan(1.01);
    expect(peak).toBeLessThan(1.12);
    expect(peakAt).toBeGreaterThan(0.3);
    expect(Math.abs(enterGrow(ENTER_SECONDS - 0.05) - 1)).toBeLessThan(0.01);
    expect(enterGrow(ENTER_SECONDS)).toBe(1);
  });

  test("enter can be played again: from out of sight, small, and then idle", () => {
    const e = new BuddyEngine({ seed: 9 });
    e.settle();
    run(e, 0.5);
    e.show("enter");
    e.step(1 / 60);
    expect(e.state).toBe("enter");
    expect(e.pose.presence).toBeLessThan(0.2);
    expect(e.pose.grow).toBeLessThan(0.6);
    let biggest = 0;
    run(e, ENTER_SECONDS + 0.1, () => (biggest = Math.max(biggest, e.pose.grow)));
    expect(biggest).toBeGreaterThan(1.01);
    expect(e.pose.grow).toBe(1);
    expect(e.state).toBe("idle");
    expect(e.holding).toBe("idle");
    e.show(null);
    expect(e.holding).toBe(null);
  });

  test("idle: a wink now and then, among the blinks", () => {
    const e = new BuddyEngine({ seed: 11 });
    e.settle();
    e.level = "lively";
    let winks = 0;
    run(e, 240, () => {
      if (e.isPlaying("winkLeft") || e.isPlaying("winkRight")) winks++;
    });
    expect(winks).toBeGreaterThan(0);
  });
});

describe("the mouth", () => {
  test("it moves with each word it says, and rests closed otherwise", () => {
    expect(mouthOpen(-1)).toBeLessThan(0.2);
    expect(mouthOpen(0.16)).toBeGreaterThan(0.8);
    expect(mouthOpen(0.6)).toBeLessThan(0.2);
    const e = new BuddyEngine({ seed: 2 });
    e.settle();
    run(e, 0.3);
    expect(e.pose.mouth).toBeLessThan(0.02);
    e.setTalk("speaking");
    let widest = 0;
    for (let i = 0; i < 6; i++) {
      e.word();
      run(e, 0.3, () => (widest = Math.max(widest, e.pose.mouth)));
    }
    expect(widest).toBeGreaterThan(0.6);
    e.setTalk("idle");
    run(e, 0.5);
    expect(e.pose.mouth).toBeLessThan(0.02);
  });

  test("it is drawn in the eyes' light, curves more on a smile, and only for a Buddy that has one", () => {
    expect(HEAD_FRAGMENT).toContain("float mouthAt(vec2 p, float smile, float open) {");
    expect(HEAD_FRAGMENT).toMatch(/float dm = uPart\.w > 0\.5 \? mouthAt\([^;]+uLids\.z, uFace\.y\) : 1e4;/);
    expect(HEAD_FRAGMENT).toContain("col = mix(col, uEyeCol.rgb, mouth * uEyeCol.a);");
    // It fades with the face, as the eyes do.
    expect(HEAD_FRAGMENT).toContain("float front = smoothstep(0.0, 0.14, vHead.z) * uFace.x;");
  });

  test("every Buddy has one, and old saved looks read back otherwise unchanged", () => {
    expect(styleFor("ray").mouth).toBe(true);
    expect(styleFor("iris").mouth).toBe(true);
    // A look kept before there was a mouth.
    const old = { who: "iris", material: "clay", palette: "rose", eyes: "round", lashes: false, hair: "pony", wear: { head: "crown", face: "none", neck: "none", back: "none", hand: "none" }, wearColour: { head: "gold", face: "look", neck: "look", back: "look", hand: "look" }, shape: { head: 0.2, shoulders: 0, waist: 0, hips: 0, torso: 0, arms: 0, legs: 0, limbs: 0, hands: 0 } };
    const read = readStyle(old);
    expect(read).toEqual({ ...old, mouth: true, own: null, hairColour: "look", sign: newSign() } as never);
    // Turned off, it stays off, in the note and in a shared file.
    expect(readStyle({ ...old, mouth: false }).mouth).toBe(false);
    const back = readBuddyFile(writeBuddyFile("Juno", { ...read, mouth: false }));
    expect(back?.style.mouth).toBe(false);
    // Anything but true or false is the default.
    expect(readStyle({ ...old, mouth: "yes" }).mouth).toBe(true);
  });
});
