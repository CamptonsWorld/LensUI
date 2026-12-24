// Lens Buddy: the round body, so it can be turned all the way round (render/shaders.ts roundFragment).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { CHIN, HANGING } from "../buddy/arms";
import { AHEAD, BUILDS, DEPTH, J, JOINTS, bodyRig } from "../buddy/render/body";
import { ROUND_FADE_MS, ROUND_UNIFORMS } from "../buddy/render/renderer";
import { THROWN } from "../buddy/render/rim";
import { HEAD_FRAGMENT, roundFragment } from "../buddy/render/shaders";

const rest = {
  armL: HANGING.arm, armOnL: HANGING.armOn, foreL: HANGING.fore, foreOnL: HANGING.foreOn, armR: HANGING.arm, armOnR: HANGING.armOn, foreR: HANGING.fore, foreOnR: HANGING.foreOn,
  hop: 0, sway: 0, crouch: 0, bodyShift: 0, breath: 0,
};

describe("the round body", () => {
  test("standing at rest, every joint is in the plane the figure stands in", () => {
    const b = BUILDS.ray;
    const z = bodyRig(rest, b).depths;
    expect(z.length).toBe(JOINTS);
    // Its arms hang a touch forwards, as a person's do, and its feet point forwards as well as out.
    for (let k = 0; k < JOINTS; k++) {
      if (k === J.footL || k === J.footR) expect(z[k]).toBeGreaterThan(0.03);
      else expect(Math.abs(z[k])).toBeLessThan(0.1);
    }
  });

  test("a hand brought in front is in front from the side too, on an arm as long as ever", () => {
    const b = BUILDS.ray;
    // A hand at its chin: the elbow down by its side, the hand come forward.
    const rig = bodyRig({ ...rest, armL: CHIN.arm, armOnL: CHIN.armOn, foreL: CHIN.fore, foreOnL: CHIN.foreOn }, b), z = rig.depths;
    const at = (k: number) => [rig.joints[k * 2], rig.joints[k * 2 + 1], z[k]];
    const len = (a: number[], c: number[]) => Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]);
    expect(len(at(J.shoulderL), at(J.elbowL))).toBeCloseTo(b.upperArm, 3);
    expect(len(at(J.elbowL), at(J.wristL))).toBeCloseTo(b.foreArm, 3);
    // And it is out in front of the chest.
    expect(z[J.handL]).toBeGreaterThan(b.chest[1] * DEPTH.chest);
    expect(z[J.handL]).toBeCloseTo(AHEAD, 1);
    // The other arm hangs as it did.
    expect(Math.abs(z[J.wristR])).toBeLessThan(0.1);
  });

  test("bent knees come forward, and the feet stay where they stand", () => {
    const b = BUILDS.iris;
    const z = bodyRig({ ...rest, crouch: 1 }, b).depths;
    expect(z[J.kneeL]).toBeGreaterThan(0.1);
    expect(z[J.kneeR]).toBeGreaterThan(0.1);
    expect(z[J.ankleL]).toBe(0);
  });

  test("it is handed the figure's values and how it is turned, and keeps its loops as loops", () => {
    const src = roundFragment();
    for (const u of ROUND_UNIFORMS) expect(src).toMatch(new RegExp(`uniform [a-z0-9]+ ${u}[\\[;]`));
    // The ray and the slope are walked in loops that count to uOne (see the flat figure's), so
    // Windows' shader compiler keeps them as loops.
    expect(src).toContain("for (int k = 0; k < 72 * uOne; k++) {");
    // The slope's four samples, the point and three places behind it share one loop: the figure is
    // written out twice in all, which keeps the compile short.
    expect(src).toContain("for (int k = 0; k < 8 * uOne; k++) {");
    expect(src.match(/roundAt\(/g)?.length).toBe(3);
    // Painted exactly as the flat figure and the head are.
    expect(src).toContain("vec4 c = paint(q, facing, nv, 0.0, depth, through);");
  });

  test("a hand in front of the body has a clean edge and a soft shadow, and only a see-through look shows its outline", () => {
    const src = roundFragment();
    // What is behind an edge is looked for in the whole figure, also while only the hands are drawn.
    expect(src).toContain("float solid = 1.0 - max(uMat.y, min(uMat.z, 1.0));");
    expect(src).toContain("hands && (k < 5 || solid < 0.5)");
    expect(src).toContain("float inside = hit ? 1.0 - smoothstep(-0.01, 0.01, behind) : 0.0;");
    // The shadow is on what is behind the arm, never on the arm. The hands' own pass has none, and a body that is only a line has none to throw.
    // It is as wide and as dark as the flat figure's and the processor's (render/rim.ts THROWN).
    const [far, dark] = [THROWN.far, THROWN.dark].map((v) => v.toFixed(4));
    expect(src).toContain(`float shadow = hands || lined ? 0.0 : exp(-max(beside, 0.0) / ${far}) * smoothstep(0.03, 0.12, at - besideT) * smoothstep(0.01, 0.05, two.y);`);
    expect(src).toContain(`c.rgb *= 1.0 - ${dark} * shadow;`);
  });

  test("in the studio the round body faces you too, and the flat figure only stands in until it compiles", () => {
    const r = readFileSync("src/buddy/render/renderer.ts", "utf8");
    // It fades in once, and only if the flat figure was seen first.
    expect(ROUND_FADE_MS).toBeGreaterThan(0);
    expect(ROUND_FADE_MS).toBeLessThanOrEqual(400);
    expect(r).toContain("this.flatSeen ? Math.min(1, (now - this.roundSince) / ROUND_FADE_MS) : 1");
    // The small pictures never turn: their bench never builds it.
    expect(readFileSync("src/buddy/studio/thumbs.ts", "utf8")).toContain("{ keep: true, round: false }");
    // Everywhere else it is drawn when the body turns (render/handOver.ts).
    for (const file of ["src/buddy/BuddyView.tsx", "src/buddy/embed.ts"]) expect(readFileSync(file, "utf8")).toMatch(/round: (opts\.)?turnable \|\| "turning"/);
  });

  test("seen from behind there is no face: the eyes, the lashes and the mouth are only on the front", () => {
    expect(HEAD_FRAGMENT).toContain("float front = smoothstep(0.0, 0.14, vHead.z) * uFace.x;");
    // The head's back faces are culled, so its far side is never drawn through it.
    const r = readFileSync("src/buddy/render/renderer.ts", "utf8");
    expect(r).toContain("gl.cullFace(side === \"inside\" ? gl.FRONT : gl.BACK);");
    // Long hair is in front of the back when it is seen from behind.
    expect(r).toContain("const fromFront = facing >= 0;");
    expect(r).toMatch(/if \(fromFront\) wear\(neckAndBack, 1, true\);\s+else \{[^}]+hairBehind\(\);/);
  });
});

describe("the head stays on the neck", () => {
  test("both bodies' necks rise to the head's own neck point, and the round one turns it into its own space", () => {
    const src = readFileSync(new URL("../buddy/render/renderer.ts", import.meta.url), "utf8");
    // The flat body and the round body are both given the head's projected neck point, in the one place their values are set.
    expect(src.match(/gl\.uniform4f\(b\.uBody, neckX, neckY, at\.shoulderX, at\.drop\)/g)?.length).toBe(1);
    expect(src.match(/figureValues\(p, /g)?.length).toBe(2);
    expect(src).not.toContain("gl.uniform4f(b.uBody, at.headX");
    const round = roundFragment();
    expect(round).toContain("vec3 top = vec3(uSpin.z + uSpin.x * seen, uBody.y, uSpin.y * seen);");
    // Seen from in front, that top lands back on the head's neck point at every turn.
    for (let a = 0; a < Math.PI * 2; a += 0.3) {
      const c = Math.cos(a), s = Math.sin(a), axis = 0.02, neckX = 0.07;
      const seen = neckX - axis;
      const top = [axis + c * seen, s * seen];
      // toView: x' = c*x + s*z about the axis.
      const back = axis + c * (top[0] - axis) + s * top[1];
      expect(Math.abs(back - neckX)).toBeLessThan(1e-9);
    }
  });
});

describe("one smooth surface", () => {
  test("the trunk is one surface and every limb eases its thickness, so a shiny look shows no band or ring", () => {
    const round = roundFragment();
    expect(round).toContain("float trunk(vec3 p)");
    expect(round).toContain("d = melt(d, trunk(p), 0.09);");
    expect(round).not.toContain("slab(");
    // Thigh and shin, upper arm and forearm: eased, flat at the joints, and one smooth turn where they meet.
    expect(round).toContain("float thigh = length(u) - taper(uLeg.x, uLeg.y, t), shin = length(v) - shinWide(s)");
    expect(round).toContain("a = melt(a, upper, own);");
    // The melt is cubic: smooth to the second order, so a mirror shows no line where it starts.
    expect(round).toContain("h * h * h * k");
    expect(round).toContain("length(v) - taper(uArm.y, uArm.z, s)");
  });
});

describe("the shoulders and the hand-over", () => {
  test("a raised arm gets no web in the pit; the round shoulder is one cap, lit as one with the chest", () => {
    const flat = readFileSync(new URL("../buddy/render/shaders.ts", import.meta.url), "utf8");
    expect(flat).toContain("float hangs(int i)");
    expect(flat).toContain("vec2(0.16), bust * hang)");
    const round = roundFragment();
    expect(round).toContain("float cap = 1.0 - smoothstep(0.05, mix(0.18, 0.3, lit), length(p - sh));");
    expect(round).toContain("if (k < 4) g += e * f.x;");
    expect(round).toContain("float inside = hit ?");
  });

  test("while the round body fades in over the flat one, both start fully shown", () => {
    const src = readFileSync(new URL("../buddy/render/renderer.ts", import.meta.url), "utf8");
    expect(src).toContain("gl.uniform1f(b.uOpacity, 1);");
    expect(src).toContain("if (over < 1) figure(false, Math.min(1, 2 * (1 - over)));");
    expect(roundFragment()).toContain("outColour = acc * uOpacity;");
  });
});
