// Lens Buddy: the round body, so it can be turned all the way round (render/shaders.ts roundFragment).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { BUILDS, DEPTH, J, JOINTS, bodyRig, jointDepths } from "../buddy/render/body";
import { ROUND_FADE_MS, ROUND_UNIFORMS } from "../buddy/render/renderer";
import { HEAD_FRAGMENT, roundFragment } from "../buddy/render/shaders";

const rest = { armL: 0.17, foreL: -0.05, armR: 0.17, foreR: -0.05, handL: 0, handR: 0, hop: 0, sway: 0, crouch: 0, bodyShift: 0, breath: 0 };

describe("the round body", () => {
  test("standing at rest, every joint is in the plane the figure stands in", () => {
    const b = BUILDS.ray;
    const z = jointDepths(b, bodyRig(rest, b));
    expect(z.length).toBe(JOINTS);
    for (const v of z) expect(Math.abs(v)).toBeLessThan(0.02);
  });

  test("a hand brought in front gets back the depth it lost, so it is in front from the side too", () => {
    const b = BUILDS.ray;
    // How the mug is held (wear.ts): the forearm across the chest, the hand come forward.
    const rig = bodyRig({ ...rest, armL: 0.34, foreL: -1.9, handL: 1 }, b);
    const z = jointDepths(b, rig);
    // The arm is its true length in three dimensions.
    const at = (k: number) => [rig.joints[k * 2], rig.joints[k * 2 + 1], z[k]];
    const len = (a: number[], c: number[]) => Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]);
    expect(len(at(J.shoulderL), at(J.elbowL))).toBeCloseTo(b.upperArm, 3);
    expect(len(at(J.elbowL), at(J.wristL))).toBeCloseTo(b.foreArm, 3);
    // And it is out in front of the chest.
    expect(z[J.wristL]).toBeGreaterThan(b.chest[1] * DEPTH.chest);
    expect(z[J.handL]).toBeGreaterThan(z[J.wristL]);
    // The other arm hangs as it did.
    expect(z[J.wristR]).toBeLessThan(0.02);
  });

  test("bent knees come forward, and the feet stay where they stand", () => {
    const b = BUILDS.iris;
    const z = jointDepths(b, bodyRig({ ...rest, crouch: 1 }, b));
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
    expect(src).toContain("float shadow = hands || lined ? 0.0 : smoothstep(0.08, 0.0, beside) * smoothstep(0.04, 0.2, at - besideT) * smoothstep(0.02, 0.14, two.y);");
  });

  test("one body at every angle: the round body faces you too, and the flat figure only stands in until it compiles", () => {
    const r = readFileSync("src/buddy/render/renderer.ts", "utf8");
    expect(r).toContain("const round = this.roundBody();");
    expect(r).not.toContain("ROUND_FROM");
    // It fades in once, and only if the flat figure was seen first.
    expect(ROUND_FADE_MS).toBeGreaterThan(0);
    expect(ROUND_FADE_MS).toBeLessThanOrEqual(400);
    expect(r).toContain("over = this.flatSeen ? Math.min(1, (now - this.roundSince) / ROUND_FADE_MS) : 1;");
    // The small pictures never turn: their bench never builds it.
    expect(readFileSync("src/buddy/studio/thumbs.ts", "utf8")).toContain("{ keep: true, round: false }");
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
    // The flat body and the round body are both given the head's projected neck point.
    expect(src.match(/gl\.uniform4f\(b\.uBody, neckX, neckY, at\.shoulderX, at\.drop\)/g)?.length).toBe(2);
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
    // Thigh and shin, upper arm and forearm: eased, flat at the joints.
    expect(round).toContain("taper(p, hip, knee, uLeg.x, kr)");
    // The melt is cubic: smooth to the second order, so a mirror shows no line where it starts.
    expect(round).toContain("h * h * h * k");
    expect(round).toContain("swell(p, knee, ankle, kr, uLeg.z, uLeg.w, 0.4)");
    expect(round).toContain("taper(p, el, wr, hands ? uArm.y : uArm.y * 0.85, uArm.z)");
  });
});

describe("the shoulders and the hand-over", () => {
  test("a raised arm gets no web in the pit; the round shoulder is one cap, lit as one with the chest", () => {
    const flat = readFileSync(new URL("../buddy/render/shaders.ts", import.meta.url), "utf8");
    expect(flat).toContain("float hangs(int i)");
    expect(flat).toContain("0.16, bust * hang.x");
    const round = roundFragment();
    expect(round).toContain("float upper = taper(p, sh, el, uArm.x, uArm.y * 0.85);");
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
