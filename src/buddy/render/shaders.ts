// Lens Buddy: the shaders (WebGL 2, GLSL ES 3.00). Three programs share one way of painting:
//
//   1. the figure  one triangle over the canvas; the neck, torso, arms and legs are soft 2D shapes
//                  worked out per pixel between the joints render/body.ts hands over, so the outline
//                  is smooth at any size and costs no geometry. The same pass draws what is worn on
//                  the body, and a second layer of it draws a hand that has come in front of the face;
//   2. the head    a mesh (render/head.ts) turned in 3D and drawn over the neck, with the eyes drawn
//                  on the face in the head's own space, so they foreshorten as it turns. Hair is the
//                  same program over its own meshes;
//   3. what the head wears   small meshes (render/wear.ts) that turn with the head.
//
// The figure and the head both call `paint()` with a place on the canvas, so the colour runs unbroken
// from the crown to the feet however it moves: the Buddy is a window onto the Lens cloud, not a
// painted doll.
//
// Units: "block" space is the layout's (render/layout.ts): origin under the chin, +y down, the head
// 0.4 tall. Output is premultiplied alpha on a transparent canvas.
import { FOOT, HAND } from "./body";
import { LASHES } from "./head";

/** A number as GLSL writes one: always with a decimal point. */
const n = (v: number): string => v.toFixed(4);
/** The first two numbers of a list as a GLSL vec2. */
const v2 = (p: readonly number[]): string => `vec2(${n(p[0])}, ${n(p[1])})`;

const COMMON = /* glsl */ `
precision highp float;

uniform vec2 uRes;        // canvas size, px
uniform vec3 uBlock;      // block origin x, y (px from the top left), one block unit in px
uniform vec3 uTint[4];    // the body's own colour: crown, face, throat, and from the hips down
uniform vec3 uOrb[6];     // the Lens cloud's blobs: middle x, y (lens radii, +y down), reach
uniform vec3 uOrbCol[6];
uniform vec4 uNebMap;     // the lens the cloud is seen through: middle x, y and radii, block units
uniform vec3 uNebula;     // how much of the cloud shows, how bright it is, how much of its colour dark glass keeps far from it
uniform vec4 uRim;        // colour, strength
uniform vec4 uFeel;       // light theme (0 or 1), edge softness, stars, shading
uniform vec4 uMat;        // what it is made of: chrome, hologram, line, gloss (each 0…1)
uniform float uPresence;  // 0 arriving and out of focus … 1 in place
uniform float uCloud;     // seconds of billow
uniform float uCut;       // 1: draw nothing, only clear what is behind (see-through looks). 2: only the shadow a hand in front throws

// Upper left, towards the viewer (+y up). Already unit length.
const vec3 LIGHT_FROM = vec3(-0.5014, 0.6217, 0.6017);
// Halfway between the light and the viewer: where a highlight sits.
const vec3 SHINE_FROM = vec3(-0.2802, 0.3474, 0.8949);
const vec3 LENS_BLACK = vec3(0.0196, 0.0196, 0.0275);

vec2 blockAt(vec2 frag) {
  return (vec2(frag.x, uRes.y - frag.y) - uBlock.xy) / uBlock.z;
}

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec3 screen(vec3 a, vec3 b) {
  return 1.0 - (1.0 - a) * (1.0 - clamp(b, 0.0, 1.0));
}

// The strongest channel, without the crease a plain max() leaves where two channels cross.
float peak(vec3 c) {
  vec3 c2 = c * c;
  return sqrt(sqrt(dot(c2, c2)));
}

// The Lens cloud at a place in the lens (|u| < 1 is inside it): six soft blobs, screen-blended,
// exactly as src/styles/lens-cloud.css stacks them. "blend" is the same cloud as one colour (the
// blobs averaged by how strongly each is felt) and how much of the place it covers: light themes
// use that, because light added to light only goes white.
vec3 cloudAt(vec2 u, out vec4 blend) {
  vec3 acc = vec3(0.0);
  vec3 sum = vec3(0.0);
  float total = 0.0;
  float clear = 1.0;
  for (int i = 0; i < 6; i++) {
    vec2 d = (u - uOrb[i].xy) / uOrb[i].z;
    float r2 = dot(d, d);
    float w = exp(-r2 * 2.4);
    acc = 1.0 - (1.0 - acc) * (1.0 - uOrbCol[i] * (w * 0.82));
    // A wider, softer share for the averaged colour, so one hue hands over to the next slowly.
    float share = exp(-r2 * 0.95);
    sum += uOrbCol[i] * share;
    total += share;
    clear *= 1.0 - share * 0.9;
  }
  blend = vec4(sum / max(total, 0.0001), 1.0 - clear);
  return acc;
}

// A few small stars that sit still and breathe, like the sparkles in the orb.
float starsAt(vec2 q) {
  const float CELL = 0.085;
  vec2 g = q / CELL;
  vec2 cell = floor(g);
  float h = hash(cell);
  if (h > 0.4) return 0.0;
  vec2 at = (vec2(hash(cell + 7.1), hash(cell + 13.7)) - 0.5) * 0.7;
  float r = length(fract(g) - 0.5 - at) * CELL;
  float size = mix(0.0022, 0.0046, hash(cell + 3.3));
  float breathe = 0.62 + 0.38 * sin(uCloud * (0.35 + h * 2.2) + h * 40.0);
  return breathe * exp(-(r * r) / (size * size));
}

vec3 tintAt(float y) {
  vec3 c = mix(uTint[0], uTint[1], smoothstep(-0.42, -0.2, y));
  c = mix(c, uTint[2], smoothstep(-0.2, 0.03, y));
  return mix(c, uTint[3], smoothstep(0.03, 1.7, y));
}

// q        where on the canvas, block units
// facing   0 on the outline … 1 facing the viewer
// n        the surface normal as the viewer sees it (+x right, +y up, +z towards the viewer)
// isHead   1 for the head, 0 for the body
// inside   how far in from the outline this is, block units
// through  comes back as how much of the shape the material keeps: 1 solid … 0 clear
// Returns straight colour and the shape's own alpha.
vec4 paint(vec2 q, float facing, vec3 n, float isHead, float inside, out float through) {
  bool light = uFeel.x > 0.5;
  // The head has its own colours, from the crown down to the chin. The body's run from the throat
  // down, so a hand held up beside the head stays the colour of the arm it belongs to.
  vec3 col = tintAt(isHead > 0.5 ? q.y : max(q.y, 0.03));
  float inner = smoothstep(0.0, 0.62, facing);

  // The dark band inside the outline is the lens's own shading. Under the chin it would read as a
  // hard jaw line across the neck, so it is eased there.
  inner = mix(inner, 1.0, 0.55 * smoothstep(0.1, -0.7, n.y) * step(0.5, isHead));

  if (uNebula.x > 0.0) {
    // Glass bends what is inside it more near its edge.
    vec2 nq = q - vec2(n.x, -n.y) * (0.05 * (1.0 - facing));
    vec4 blend;
    vec2 u = (nq - uNebMap.xy) / uNebMap.zw;
    vec3 neb = cloudAt(u, blend) * uNebula.y;
    // The lens is as big as the figure standing still. This is how far past its edge a place is:
    // 0 inside it, 1 for a hand held up or an arm held out, which would leave the cloud behind.
    float beyond = smoothstep(0.8, 1.25, length(u));
    if (light) {
      // Frosted glass: the cloud tints the white, it never darkens it.
      // Far from the cloud the glass keeps some of the nearest colour: more when the whole figure
      // shows, and the most past the lens's edge, so a hand held up is not white on white.
      vec3 hue = clamp(blend.rgb / max(peak(blend.rgb), 0.001), 0.0, 1.0);
      float kept = mix(max(0.3, uNebula.z), 0.85, beyond);
      col = mix(col, hue, clamp(max(blend.a, kept) * uNebula.y, 0.0, 1.0) * 0.92 * uNebula.x);
    } else {
      // Dark glass: the cloud floats inside and dims towards the skin, as it does in the orb.
      float well = mix(0.14, 1.0, inner);
      // Where every hue overlaps, light on light washes out to grey. Leaning on the averaged colour
      // there keeps the middle of the cloud a colour.
      vec3 glow = mix(neb, blend.rgb * peak(neb), 0.45) * well;
      glow = max(mix(vec3(dot(glow, vec3(0.299, 0.587, 0.114))), glow, 1.3), 0.0);
      // Far from the cloud the glass keeps some of the nearest colour: a little close in, where a
      // dark edge frames the face, and more when the whole figure shows, so an arm or a leg is never
      // lost against a dark stage. Past the lens's edge it keeps the most: the nearest of the cloud
      // goes with a hand held up.
      glow = max(glow, blend.rgb * (mix(uNebula.z, max(uNebula.z, 0.8), beyond) * well));
      glow += vec3(starsAt(q) * uFeel.z * well * 0.85);
      col = screen(col, glow * uNebula.x);
    }
  }

  if (uMat.x > 0.0) {
    // Polished metal, as a studio would light it: a bright sky above, a dark band below the
    // horizon, and a little light bounced back up from the floor. The horizon is tipped towards
    // the light, so a limb standing upright still has a bright side and a dark one, and every
    // edge between them is soft: a hard one draws shapes on the body that are not there.
    // The bands are broad, so a gentle turn of the surface (a knee, a hip, the chest) is a gentle
    // change of light, never a stripe.
    float up = n.y - 0.26 * n.x + 0.14;
    vec3 sky = mix(uTint[1], uTint[0], smoothstep(0.0, 1.0, up));
    vec3 ground = mix(uTint[2], uTint[3], smoothstep(-0.1, -1.0, up));
    vec3 mirror = mix(ground, sky, smoothstep(-0.95, 0.7, up));
    mirror = mix(mirror, uTint[1] * 0.82, 0.3 * smoothstep(-0.6, -0.98, up));
    col = mix(col, mirror, uMat.x);
  }

  // Soft light from the upper left. Flat is the Lens way; clay and chrome ask for some.
  float lambert = dot(n, LIGHT_FROM);
  col *= mix(1.0, 0.6 + 0.52 * clamp(lambert, -0.4, 1.0), uFeel.w);
  col += vec3(pow(max(dot(n, SHINE_FROM), 0.0), 26.0) * uMat.w * (light ? 0.3 : 0.5));

  // The rim: the edge catches the light, most on the side the light comes from.
  float edge = pow(1.0 - facing, 3.0);
  float side = dot(normalize(n.xy + vec2(0.00001)), normalize(LIGHT_FROM.xy));
  float lit = 0.36 + 0.64 * smoothstep(-0.4, 0.9, side);
  col = mix(col, uRim.rgb, clamp(edge * lit * uRim.a, 0.0, 1.0));

  through = 1.0;
  if (uMat.y > 0.0) {
    // A projection: scan lines, a brighter band that travels down it, and a body you can see past.
    float period = max(0.03, 5.0 / uBlock.z);
    float scan = 0.5 + 0.5 * sin(6.2832 * (q.y / period - uCloud * 0.5));
    float band = clamp(1.0 - abs(fract(q.y * 0.42 - uCloud * 0.08) - 0.5) * 14.0, 0.0, 1.0);
    col = mix(col, col * (0.74 + 0.4 * scan) + uRim.rgb * (0.3 * band), uMat.y);
    through = mix(1.0, clamp(0.3 + 0.7 * pow(1.0 - facing, 1.6) + 0.1 * scan + 0.2 * band, 0.0, 1.0), uMat.y);
  }
  if (uMat.z > 0.0) {
    // Only the outline, a couple of pixels wide at any size, over the faintest fill.
    float w = max(0.0095, 1.7 / uBlock.z);
    float stroke = 1.0 - smoothstep(w, w + max(0.004, 1.3 / uBlock.z), inside);
    col = mix(col, uRim.rgb, stroke * uMat.z);
    through = mix(through, max(stroke, 0.085), uMat.z);
  }

  // Out of focus while it arrives.
  float soft = uFeel.y + (1.0 - uPresence) * 0.55;
  float alpha = smoothstep(0.0, soft, facing) * smoothstep(0.0, 0.75, uPresence);
  return vec4(col, alpha);
}
`;

export const BODY_VERTEX = /* glsl */ `#version 300 es
// One triangle that covers the canvas.
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

export const BODY_FRAGMENT = /* glsl */ `#version 300 es
${COMMON}
uniform vec4 uBody;       // where the neck leaves the head (x, y), the middle of the shoulders (x), how far the upper body has dropped
uniform vec4 uFrame;      // the slope to the shoulders: middle y, radii; how much of the whole figure shows (0 bust … 1 full)
uniform vec4 uTorso[3];   // chest, waist, hips: middle x, y, half width, half height
uniform vec2 uJ[16];      // the joints (render/body.ts)
uniform vec4 uArm;        // an arm's radius at the shoulder, the elbow and the wrist; a hand's length
uniform vec4 uLeg;        // a leg's radius at the hip, the knee, the calf and the ankle
uniform vec3 uEnds;       // half the neck's width, a foot's length, how far the left hand is closed round what it holds (0…1)
uniform vec4 uHands;      // left hand in front (0…1), right hand in front; which edge each thumb is on (−1…1), left then right
uniform vec4 uFloor;      // the pool under the feet: colour, strength
uniform vec4 uGround;     // its middle x, y and half width; how high the feet are (0…1)
uniform vec3 uWearCol[4]; // what it wears: the main colour, the metal, the dark parts, the parts that glow
uniform vec3 uWearMain[3]; // the main colour of the thing at the neck, on the back and in the hand
uniform ivec4 uWear;      // what is worn at the neck, on the back and in the hand (render/wear.ts); the layer (each layer is its own program now: bodyFragment)
// Always 1 (renderer.ts). Loops count to it, so the compiler can't see how many times they run and
// keeps them as loops. Unrolled, every sample of the figure was a whole copy of it, and Windows'
// shader compiler took a minute and a half over this shader, with the window frozen meanwhile.
uniform int uOne;
// How much of this figure shows (0…1): 1, except while the flat figure and the round body hand
// over to each other a little way off the front (renderer.ts ROUND_FROM … ROUND_TO).
uniform float uOpacity;
out vec4 outColour;

float sdRound(vec2 p, vec2 size, float r) {
  vec2 d = abs(p) - size + r;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r;
}

// The smaller of two distances, with the crease between them rounded off over k.
float melt(float a, float b, float k) {
  // Cubic, so the bend is smooth to the second order: a mirror finish shows no line where it starts.
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * h * k * (1.0 / 6.0);
}

// How far p is from the line a to b, and how far along it the nearest point is (0 at a … 1 at b).
float along(vec2 p, vec2 a, vec2 b, out float t) {
  vec2 ab = b - a;
  t = clamp(dot(p - a, ab) / max(dot(ab, ab), 0.000001), 0.0, 1.0);
  return length(p - a - ab * t);
}

// A limb: a line from a to b that is ra thick at a and rb thick at b.
float seg(vec2 p, vec2 a, vec2 b, float ra, float rb) {
  float t;
  float d = along(p, a, b, t);
  return d - mix(ra, rb, t);
}

// An oval. Close to a true distance near its edge, which is where it matters.
float ell(vec2 p, vec2 c, vec2 r) {
  vec2 q = p - c;
  float k0 = length(q / r);
  float k1 = length(q / (r * r));
  return k0 < 0.0001 ? -min(r.x, r.y) : k0 * (k0 - 1.0) / k1;
}

vec2 turn(vec2 p, float a) {
  float c = cos(a), s = sin(a);
  return vec2(c * p.x + s * p.y, c * p.y - s * p.x);
}

// A five-pointed star, r to its points. +y is down here, as everywhere in this pass.
float star(vec2 p, float r) {
  const vec2 k1 = vec2(0.809016994, -0.587785252);
  const vec2 k2 = vec2(-0.809016994, -0.587785252);
  p.y = -p.y;
  p.x = abs(p.x);
  p -= 2.0 * max(dot(k1, p), 0.0) * k1;
  p -= 2.0 * max(dot(k2, p), 0.0) * k2;
  p.x = abs(p.x);
  p.y -= r;
  vec2 ba = 0.46 * vec2(0.587785252, 0.809016994) - vec2(0.0, 1.0);
  float h = clamp(dot(p, ba) / dot(ba, ba), 0.0, r);
  return length(p - ba * h) * sign(p.y * ba.x - p.x * ba.y);
}

// A hand (0 is the left of the screen): a mitten, drawn in its own space, where x runs along the
// forearm from the wrist and y across it towards the thumb, both in hand lengths (render/body.ts
// HAND). uHands.z and .w say which edge the thumb is on: as one passes through 0 that hand turns
// over, and for a moment it is a plain paddle with its thumb behind it.
float handAt(vec2 q, int i) {
  int k = i * 3;
  vec2 w = uJ[k + 2];
  vec2 u = w - uJ[k + 1];
  u /= max(length(u), 0.000001);
  float side = i == 0 ? -1.0 : 1.0;
  vec2 lean = vec2(1.0, i == 0 ? uHands.z : uHands.w);
  vec2 p = vec2(dot(q - w, u), dot(q - w, vec2(-u.y, u.x)) * side) / uArm.w;
  float d = ell(p, ${v2(HAND.palm)} * lean, ${v2(HAND.palm.slice(2))});
  // Only the left hand holds things. Closed round one, its fingers fold in and its thumb lies over them.
  float g = i == 0 ? uEnds.z : 0.0;
  vec2 f0 = ${v2(HAND.fingers[0])} * lean;
  vec2 f1 = mix(${v2(HAND.fingers[1])}, ${v2(HAND.fist.fingers[0])}, g) * lean;
  vec2 f2 = mix(${v2(HAND.fingers[2])}, ${v2(HAND.fist.fingers[1])}, g) * lean;
  float r1 = mix(${n(HAND.fingers[1][2])}, ${n(HAND.fist.fingers[0][2])}, g), r2 = mix(${n(HAND.fingers[2][2])}, ${n(HAND.fist.fingers[1][2])}, g);
  float fingers = min(seg(p, f0, f1, ${n(HAND.fingers[0][2])}, r1), seg(p, f1, f2, r1, r2));
  d = melt(d, fingers, 0.09);
  // The thumb joins with less of a web, so the gap between it and the fingers stays a gap.
  vec2 tip = mix(${v2(HAND.thumb[1])}, ${v2(HAND.fist.thumb)}, g) * lean;
  d = melt(d, seg(p, ${v2(HAND.thumb[0])} * lean, tip, ${n(HAND.thumb[0][2])}, mix(${n(HAND.thumb[1][2])}, ${n(HAND.fist.thumb[2])}, g)), mix(0.03, 0.08, g));
  return d * uArm.w;
}
// The forearm and hand of one arm: it keeps its width below the elbow, then thins to the wrist.
// With hand true, only the hand.
float lowerAt(vec2 q, int i, bool hand) {
  float h = handAt(q, i);
  if (hand) return h;
  int k = i * 3;
  float t;
  float d = along(q, uJ[k + 1], uJ[k + 2], t) - mix(uArm.y * 0.85, uArm.z, smoothstep(0.15, 1.0, t));
  return melt(d, h, 0.012);
}
float foreAt(vec2 q, int i) {
  return lowerAt(q, i, false);
}
float upperAt(vec2 q, int i) {
  int k = i * 3;
  // A little narrower at the elbow by what the melt with the forearm adds there (figureArmsAt).
  return seg(q, uJ[k], uJ[k + 1], uArm.x, uArm.y * 0.85);
}
float legAt(vec2 q, int i) {
  int k = 6 + i * 3;
  float t;
  // The thigh thins towards the knee, slowly at first.
  // The knee is one smooth turn, as on the round body: thigh and shin melt over a wide reach, each a
  // little narrower at the knee by what the melt adds there, so there is no knot and no ring.
  // Both come into the knee level, with no slope, so it never shows as a ring.
  float kr = uLeg.y * 0.9;
  float d = along(q, uJ[k], uJ[k + 1], t) - mix(uLeg.x, kr, smoothstep(0.0, 1.0, t));
  // The shin swells a little at the calf, then thins to the ankle.
  float shin = along(q, uJ[k + 1], uJ[k + 2], t);
  float calf = (uLeg.z - kr) * smoothstep(0.1, 0.42, t) * (1.0 - smoothstep(0.42, 0.88, t));
  d = melt(d, shin - mix(kr, uLeg.w, smoothstep(0.35, 1.0, t)) - calf, uLeg.y * 0.9);
  // The foot, in foot lengths from the ankle: x out to the side, y down (render/body.ts FOOT). The
  // heel carries on from the shin; the front of the foot turns out, lies flat, and melts into both.
  float len = uEnds.y;
  vec2 p = (q - uJ[k + 2]) * vec2(i == 0 ? -1.0 : 1.0, 1.0) / len;
  d = min(d, seg(p, vec2(0.0), ${v2(FOOT.heel)}, uLeg.w / len, ${n(FOOT.heel[2])}) * len);
  float front = seg(p, vec2(${n(FOOT.ball[0])}, ${n(FOOT.sole - FOOT.ball[1])}), vec2(${n(FOOT.toes[0])}, ${n(FOOT.sole - FOOT.toes[1])}), ${n(FOOT.ball[1])}, ${n(FOOT.toes[1])}) * len;
  return melt(d, front, 0.06);
}

// How softly an arm joins the body where the light is concerned (0 is the left of the screen). An
// arm that hangs lies against the chest above the armpit, and two outlines that close together
// would be shaded as a seam between them. So near the shoulder, on the armpit's side of the arm, the
// two are lit as one mass; further down the arm they are two again.
float joinAt(vec2 q, int i) {
  int k = i * 3;
  vec2 from = q - uJ[k];
  vec2 u = uJ[k + 1] - uJ[k];
  u /= max(length(u), 0.000001);
  float pit = dot(from, vec2(-u.y, u.x)) * (i == 0 ? -1.0 : 1.0);
  float near = 1.0 - smoothstep(0.1, 0.24, length(from));
  return mix(0.02, 0.11, near * smoothstep(-0.015, 0.03, pit));
}

// How much an upper arm hangs: 1 straight down along the side, 0 out to the side or raised.
float hangs(int i) {
  vec2 u = uJ[i * 3 + 1] - uJ[i * 3];
  return smoothstep(0.55, 0.85, u.y / max(length(u), 0.000001));
}

// The trunk from the front as one outline: at every height as wide as the chest, the waist and the
// hips are where each is, easing from one to the next, with rounded ends (the round body's trunk(),
// seen face on). Built from a slab, an oval and a bar it read as a box with a belt; this tapers to
// the waist and out to the hips in one contour.
float trunkFlat(vec2 q) {
  vec4 c = uTorso[0], w = uTorso[1], h = uTorso[2];
  float top = c.y - c.w, bottom = h.y + h.w;
  float y = clamp(q.y, top, bottom);
  float a = smoothstep(c.y, w.y, y), b = smoothstep(w.y, h.y, y);
  vec2 row = mix(mix(c.xz, w.xz, a), h.xz, b);
  float side = abs(q.x - row.x) - row.y;
  float ends = max(top - q.y, q.y - bottom);
  // A smooth maximum, so the ends are rounded, not cut.
  float k = 0.12;
  float m = max(k - abs(side - ends), 0.0) / k;
  return max(side, ends) + m * m * k * 0.25;
}

// The figure: neck, shoulders, torso, arms and legs, melted into one. x is negative inside its
// outline. y is the same measure as the light sees it (see joinAt), never nearer the edge than x.
vec3 figureArmsAt(vec2 q) {
  vec2 s = vec2(q.x - uBody.z, q.y - uBody.w);
  // The neck is short. It leans from under the jaw to the middle of the shoulders, and widens a
  // little on the way.
  float down = smoothstep(uBody.y, uBody.w + 0.1, q.y);
  float nx = mix(uBody.x, uBody.z, down);
  float wide = uEnds.x + 0.02 * smoothstep(0.0, 0.1, s.y);
  float neck = sdRound(vec2(q.x - nx, s.y - 0.03), vec2(wide, 0.13), 0.05);
  // The slope from the neck out to the shoulders.
  vec2 t = (s - vec2(0.0, uFrame.x)) / uFrame.yz;
  float d = melt(neck, (length(t) - 1.0) * uFrame.z, 0.09);
  // The chest is a rounded slab, the waist an oval, and the hips a bar with round ends. Its flat
  // underside is the top of the notch the legs part at.
  d = melt(d, trunkFlat(q), 0.09);
  // An arm joins the shoulder with hardly a web, so it leaves a clean gap beside the body. The legs
  // stay apart from each other, and in the middle they join the hips with hardly a crease, so the
  // notch between them keeps its corners.
  // The two sides in a loop, so each limb is compiled once (see uOne).
  float u[2], f[2];
  float legs = 1e5;
  for (int i = 0; i < 2 * uOne; i++) {
    u[i] = upperAt(q, i);
    f[i] = foreAt(q, i);
    legs = min(legs, legAt(q, i));
  }
  // The elbow is one smooth turn, not two tubes meeting (the round body's melt, seen from the front).
  for (int i = 0; i < 2 * uOne; i++) f[i] = melt(f[i], u[i], uArm.y * 0.8);
  float u0 = u[0], u1 = u[1], f0 = f[0], f1 = f[1];
  // A forearm that has come in front crosses the slit between the arm and the chest, and what was
  // left of the slit above it showed as a speck. So a narrow slit closes as the hand comes forward;
  // a wide one, with the elbow well out, stays open. Close in, where the figure melts away below
  // the shoulders, the top of each slit would show as a dark spike in what is left: it closes too.
  // That wide join is only for an arm that hangs: raised (a wave, a cheer) it would fill the armpit
  // with a web, so there the arm leaves the shoulder with its own round cap.
  float bust = 1.0 - uFrame.w;
  vec2 hang = vec2(hangs(0), hangs(1));
  float edge = melt(melt(d, u0, mix(mix(0.02, 0.07, uHands.x), 0.16, bust * hang.x)), u1, mix(mix(0.02, 0.07, uHands.y), 0.16, bust * hang.y));
  edge = melt(melt(edge, f0, 0.02), f1, 0.02);
  float lit = melt(melt(d, min(u0, f0), joinAt(q, 0)), min(u1, f1), joinAt(q, 1));
  // Out at the sides the hips run into the thighs with no dent.
  float flank = mix(0.008, 0.06, smoothstep(0.04, 0.14, abs(q.x - uTorso[2].x)));
  // And how far the nearest arm is, upper or lower, either side.
  return vec3(melt(edge, legs, flank), melt(lit, legs, flank), min(min(u0, f0), min(u1, f1)));
}
vec2 figureAt(vec2 q) {
  return figureArmsAt(q).xy;
}

// The slope of a distance at q, from samples e either side of it: +x, -x, +y, -y. Each is walked
// in a loop (see uOne), so a part is compiled once for all four samples.
vec2 nearby(int k, float e) {
  return k == 0 ? vec2(e, 0.0) : k == 1 ? vec2(-e, 0.0) : k == 2 ? vec2(0.0, e) : vec2(0.0, -e);
}
// Two slopes in one walk: over a step of e (.xy), then, for chrome only, over w (.zw; see main).
vec4 figureSlopes(vec2 q, float e, float w) {
  vec4 g = vec4(0.0);
  int n = uMat.x > 0.0 ? 8 : 4;
  for (int k = 0; k < n * uOne; k++) {
    float step_ = k < 4 ? e : w;
    vec2 o = nearby(k - k / 4 * 4, step_);
    vec2 v = o / step_ * figureAt(q + o).y;
    if (k < 4) g.xy += v;
    else g.zw += v;
  }
  return g;
}
vec4 lowerSlopes(vec2 q, int i, bool hand, float e, float w) {
  vec4 g = vec4(0.0);
  int n = uMat.x > 0.0 ? 8 : 4;
  for (int k = 0; k < n * uOne; k++) {
    float step_ = k < 4 ? e : w;
    vec2 o = nearby(k - k / 4 * 4, step_);
    vec2 v = o / step_ * lowerAt(q + o, i, hand);
    if (k < 4) g.xy += v;
    else g.zw += v;
  }
  return g;
}

// Close in, the figure melts away below the shoulders, sooner at the sides, so what is left is a
// bust and not a pair of arms cut short. From further back it does not: the whole of it shows.
float goneAt(vec2 q) {
  float x = q.x - uBody.z;
  return smoothstep(0.22, 0.45, q.y - uBody.w + 0.9 * x * x) * (1.0 - uFrame.w);
}

float cover(float d) {
  return clamp(0.5 - d * uBlock.z, 0.0, 1.0);
}

// One thing laid over what is there so far. Colours are straight; "acc" is premultiplied.
vec4 over(vec4 acc, vec3 col, float a) {
  return vec4(col * a, a) + acc * (1.0 - a);
}

// A flat thing given a little form: a touch darker close to its edge.
vec3 form(vec3 col, float d) {
  return col * (0.84 + 0.16 * smoothstep(0.0, -0.022, d));
}

// A soft part of the figure laid over what is there: it clears what is behind it first, so a
// see-through look never shows one part of itself through another.
// "d" is its outline and "lit" how far in the light takes a place to be (the same, for most parts).
// "rounded" is 1 for most of it and falls to 0 along the middle of a thin part (see main).
vec4 soft(vec4 acc, vec2 q, float d, float lit, vec2 slope, float fade, float rounded) {
  vec2 out2 = normalize(slope + vec2(0.000001));
  // A soft slab: it turns away from the viewer only close to its outline. A mirror needs more of a
  // curve to show anything, so chrome turns sooner.
  float turn = clamp(-lit / mix(0.042, 0.1, uMat.x), 0.0, 1.0);
  // A mirror shows every crease, so chrome eases into its flat middle; the others keep the crisper turn.
  float facing = mix(sqrt(turn), sin(1.5708 * turn), uMat.x);
  float lean = sqrt(max(1.0 - facing * facing, 0.0)) * rounded;
  // Gentler than a true bevel, so soft light never draws a hard ledge along the shoulders.
  float tilt = mix(0.55, 0.8, uMat.x);
  vec3 n = normalize(vec3(out2.x * lean * tilt, -out2.y * lean * tilt, facing + 0.3));
  float through;
  vec4 c = paint(q, facing, n, 0.0, max(-lit, 0.0), through);
  float shape = c.a * cover(d) * fade;
  if (uCut > 0.5) return vec4(0.0, 0.0, 0.0, max(acc.a, shape));
  return acc * (1.0 - shape) + vec4(c.rgb, 1.0) * (shape * through);
}

// ── What is worn on the body ──────────────────────────────────────────────────────────────────

vec4 backWear(vec2 q, vec4 acc, float fade) {
  int id = uWear.y;
  vec2 s = vec2(q.x - uBody.z, q.y - uBody.w);
  if (id == 1) {
    // A cape: from the shoulders to the shins. It hangs inside the arms, then opens out below the
    // hands, its hem in slow folds. Its top lies along the shoulders.
    float t = clamp((s.y - 0.08) / 1.48, 0.0, 1.0);
    float x = s.x + (uBody.z - uTorso[2].x) * 1.4 * t * t;
    float hem = 1.56 + 0.018 * sin(x * 21.0 + uCloud * 0.7);
    float d = max(abs(x) - (uFrame.y - 0.012 + 0.03 * t + 0.21 * t * t), s.y - hem);
    // Over the shoulders it shows as a thin collar either side of the neck, and is gone by the arms.
    vec2 e = (s - vec2(0.0, uFrame.x)) / (uFrame.yz + vec2(-0.03, 0.016));
    if (s.y < uFrame.x) d = max(d, (length(e) - 1.0) * uFrame.z);
    vec3 col = uWearMain[1] * (0.66 + 0.1 * sin(x * 27.0 + 0.6) + 0.08 * t);
    acc = over(acc, col, cover(d) * fade);
  } else if (id == 2) {
    // A backpack: seen from the front it shows over the shoulders and at the sides.
    float d = sdRound(s - vec2(0.0, 0.4), vec2(uTorso[0].z + 0.045, 0.37), 0.14);
    acc = over(acc, form(uWearMain[1] * 0.8, d), cover(d) * fade);
  } else if (id == 3) {
    // Small wings behind the shoulders, three feathers a side, that open and close a little.
    float beat = 0.07 * sin(uCloud * 1.3);
    vec2 p = vec2(abs(s.x), s.y);
    float d = 1.0;
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float a = 0.62 - fi * 0.4 + beat * (1.0 + fi * 0.3);
      float len = 0.24 - fi * 0.03;
      vec2 r = turn(p - vec2(0.15, 0.34), -a) - vec2(len, 0.0);
      d = min(d, ell(r, vec2(0.0), vec2(len, 0.066 - fi * 0.007)));
    }
    acc = over(acc, form(uWearCol[3], d), cover(d) * fade);
  }
  return acc;
}

vec4 neckWear(vec2 q, vec4 acc, float fade) {
  int id = uWear.x;
  vec2 s = vec2(q.x - uBody.z, q.y - uBody.w);
  float nw = uEnds.x;
  if (uWear.y == 2) {
    // The backpack's straps come over the shoulders and go under the arms.
    vec2 p = vec2(abs(s.x), s.y);
    float d = seg(p, vec2(nw + 0.058, 0.098), vec2(uTorso[0].z - 0.03, 0.47), 0.02, 0.02);
    acc = over(acc, form(uWearCol[2], d), cover(d) * fade);
  }
  if (id == 1) {
    // A scarf: once round the neck, one end hanging.
    float wrap = sdRound(s - vec2(0.0, 0.078), vec2(nw + 0.056, 0.05), 0.048);
    float tail = sdRound(s - vec2(-0.066, 0.25), vec2(0.042, 0.14), 0.012);
    float d = min(wrap, tail);
    vec3 col = uWearMain[0];
    // Two stripes near the end of the hanging part.
    float stripes = smoothstep(0.308, 0.312, s.y) - smoothstep(0.328, 0.332, s.y) + smoothstep(0.344, 0.348, s.y) - smoothstep(0.364, 0.368, s.y);
    col = mix(col, uWearCol[3], 0.7 * stripes * step(0.0, wrap));
    // The wrap sits over the hanging end.
    col *= 0.9 + 0.1 * smoothstep(0.0, 0.02, wrap);
    acc = over(acc, form(col, d), cover(d) * fade);
  } else if (id == 2) {
    // A bow tie, where the neck meets the chest.
    vec2 p = s - vec2(0.0, 0.118);
    float wings = max(abs(p.y) - (0.012 + 0.4 * abs(p.x)), abs(p.x) - 0.082) - 0.006;
    acc = over(acc, form(uWearMain[0], wings), cover(wings) * fade);
    float knot = sdRound(p, vec2(0.018, 0.022), 0.008);
    acc = over(acc, uWearCol[2], cover(knot) * fade);
  } else if (id == 3) {
    // A tie: a small knot and a long blade that ends in a point above the waist.
    vec2 p = s - vec2(0.0, 0.11);
    float knot = max(abs(p.x) - (0.032 - 0.25 * p.y), abs(p.y) - 0.026) - 0.004;
    float y = p.y - 0.02;
    float wide = y < 0.38 ? mix(0.022, 0.054, clamp(y / 0.38, 0.0, 1.0)) : 0.054 * (1.0 - (y - 0.38) / 0.065);
    float blade = max(abs(p.x) - wide, max(-y, y - 0.445));
    acc = over(acc, form(uWearMain[0], blade), cover(blade) * fade);
    acc = over(acc, uWearMain[0] * 0.78, cover(knot) * fade);
  } else if (id == 4) {
    // A pendant on a fine chain: a small lens with the cloud in it.
    vec2 c = vec2(0.0, 0.31);
    vec2 p = vec2(abs(s.x), s.y);
    float chain = seg(p, vec2(nw + 0.012, 0.075), c + vec2(0.0, -0.03), 0.0045, 0.0045);
    acc = over(acc, uWearCol[1], cover(chain) * fade);
    float r = length(s - c);
    vec4 blend;
    vec3 cloud = screen(LENS_BLACK, cloudAt((s - c) / 0.05, blend) * 1.25);
    acc = over(acc, cloud, cover(r - 0.036) * fade);
    acc = over(acc, uWearCol[1], cover(abs(r - 0.036) - 0.0075) * fade);
  }
  return acc;
}

// What the left hand holds. "h" is the middle of that hand.
vec4 handWear(vec2 q, vec4 acc, float fade) {
  int id = uWear.z;
  vec2 h = uJ[12];
  vec2 p = q - h;
  if (id == 1) {
    // A magnifier: a lens of its own, with the cloud in the glass.
    vec2 c = vec2(-0.018, -0.268);
    float handle = seg(p, vec2(0.008, 0.085), vec2(-0.012, -0.17), 0.016, 0.013);
    acc = over(acc, form(uWearCol[2], handle), cover(handle) * fade);
    float r = length(p - c);
    vec4 blend;
    vec3 cloud = cloudAt((p - c) / 0.11, blend);
    vec3 glass = mix(uWearCol[3], cloud, 0.55) ;
    acc = over(acc, glass, cover(r - 0.086) * fade * 0.4);
    float glint = seg(p - c, vec2(-0.048, -0.03), vec2(-0.022, -0.055), 0.007, 0.007);
    acc = over(acc, vec3(1.0), cover(glint) * fade * 0.55);
    acc = over(acc, form(uWearCol[1], abs(r - 0.086) - 0.013), cover(abs(r - 0.086) - 0.013) * fade);
  } else if (id == 2) {
    // A mug, with a little steam.
    vec2 c = vec2(0.0, -0.088);
    for (int i = 0; i < 2; i++) {
      float fi = float(i);
      vec2 w = p - c - vec2(-0.02 + fi * 0.04, -0.075);
      float rise = clamp(-w.y / 0.11, 0.0, 1.0);
      float wisp = abs(w.x - 0.012 * sin(w.y * 55.0 + uCloud * 1.6 + fi * 2.0)) - 0.006;
      float a = cover(max(wisp, max(w.y, -w.y - 0.11))) * (1.0 - rise) * rise * 2.2;
      acc = over(acc, uWearCol[3], a * fade * 0.5);
    }
    float ear = abs(length(p - c - vec2(-0.066, 0.0)) - 0.03) - 0.011;
    acc = over(acc, form(uWearMain[2], ear), cover(max(ear, p.x - c.x + 0.05)) * fade);
    float cup = sdRound(p - c, vec2(0.058, 0.064), 0.02);
    acc = over(acc, form(uWearMain[2], cup), cover(cup) * fade);
    float lip = sdRound(p - c - vec2(0.0, -0.05), vec2(0.046, 0.007), 0.007);
    acc = over(acc, uWearCol[2], cover(lip) * fade * 0.55);
  } else if (id == 3) {
    // A balloon on a string. It leans one way, then the other.
    float drift = 0.022 * sin(uCloud * 0.8);
    vec2 top = vec2(-0.05 + drift, -0.93);
    float cord = seg(p, vec2(0.004, 0.075), top + vec2(0.0, 0.16), 0.0035, 0.0035);
    acc = over(acc, uWearCol[1], cover(cord) * fade * 0.9);
    vec2 b = p - top;
    float skin = ell(b, vec2(0.0), vec2(0.122, 0.148));
    float knot = max(abs(b.x) - (b.y - 0.138) * 0.9, b.y - 0.168);
    acc = over(acc, uWearMain[2] * 0.8, cover(max(knot, 0.14 - b.y)) * fade);
    acc = over(acc, form(uWearMain[2], skin), cover(skin) * fade * 0.94);
    float glint = ell(turn(b - vec2(-0.05, -0.066), 0.6), vec2(0.0), vec2(0.016, 0.036));
    acc = over(acc, vec3(1.0), cover(glint) * fade * 0.5);
  } else if (id == 4) {
    // A wand with a star on it, for Lens Magic.
    vec2 u = vec2(-0.3746, -0.9272);
    float stick = seg(p, -u * 0.095, u * 0.3, 0.009, 0.007);
    acc = over(acc, form(uWearCol[2], stick), cover(stick) * fade);
    vec2 t = p - u * 0.35;
    float pulse = 0.5 + 0.5 * sin(uCloud * 2.1);
    acc = over(acc, uWearCol[3], exp(-dot(t, t) / 0.006) * (0.3 + 0.2 * pulse) * fade);
    float tip = star(turn(t, 0.2), 0.056);
    acc = over(acc, uWearCol[3], cover(tip - 0.004) * fade);
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      vec2 at = vec2(cos(fi * 2.4 + 0.7), sin(fi * 2.4 + 0.7)) * (0.1 + 0.02 * fi);
      float tw = max(0.0, sin(uCloud * (1.3 + fi * 0.5) + fi * 2.0));
      float spark = star(t - at, 0.02 * tw);
      acc = over(acc, uWearCol[3], cover(spark) * fade * tw);
    }
  } else if (id == 5) {
    // A lantern that hangs from the hand and throws a little light.
    vec2 c = vec2(0.0, 0.205);
    vec2 l = p - c;
    float light = exp(-dot(l, l) / 0.03) * (0.2 + 0.05 * sin(uCloud * 1.7)) * (1.0 - 0.6 * uFeel.x);
    acc = over(acc, uWearCol[3], light * fade);
    float loop_ = abs(length(p - vec2(0.0, 0.09)) - 0.044) - 0.006;
    acc = over(acc, uWearCol[1], cover(max(loop_, 0.03 - p.y)) * fade);
    float cage = sdRound(l, vec2(0.046, 0.062), 0.016);
    acc = over(acc, form(uWearCol[1], cage), cover(cage) * fade);
    float flame = sdRound(l, vec2(0.032, 0.046), 0.012);
    acc = over(acc, uWearCol[3], cover(flame) * fade);
    float bar = min(abs(l.x) - 0.004, sdRound(l - vec2(0.0, -0.066), vec2(0.03, 0.012), 0.006));
    acc = over(acc, uWearCol[1], cover(max(bar, cage)) * fade);
    float cap = sdRound(l - vec2(0.0, -0.07), vec2(0.03, 0.013), 0.006);
    acc = over(acc, uWearCol[2], cover(cap) * fade);
  } else if (id == 6) {
    // A book under the arm.
    vec2 c = vec2(0.012, -0.105);
    float cov = sdRound(p - c, vec2(0.078, 0.104), 0.012);
    acc = over(acc, form(uWearMain[2], cov), cover(cov) * fade);
    float pages = sdRound(p - c - vec2(0.064, 0.0), vec2(0.008, 0.094), 0.004);
    acc = over(acc, uWearCol[3], cover(pages) * fade * 0.85);
    float mark = abs(length(p - c - vec2(-0.008, -0.03)) - 0.022) - 0.005;
    acc = over(acc, uWearCol[1], cover(mark) * fade);
  }
  return acc;
}

void main() {
  vec2 q = blockAt(gl_FragCoord.xy);
  float fade = 1.0 - goneAt(q);
  float here = smoothstep(0.0, 0.75, uPresence);
  // Measured over a wide step, so the slope is smooth where the parts melt together.
  const float E = 0.018;
  // A mirror shows a crease down the middle of a thin limb, where its two sides meet before either
  // has turned to face the viewer. Measured over a step wider than a limb, the slope fades to
  // nothing along that middle, so chrome turns through facing the viewer the way a round arm does.
  // Only chrome pays for the extra measuring.
  const float W = 0.06;
  vec4 acc = vec4(0.0);

#if FRONT == 0
  {
    vec3 at = figureArmsAt(q);
    float d = at.x;
    // The top of the neck is behind the jaw. It fades out there, so it never shows through a head
    // that is still arriving or has a soft outline. A hand held up beside the head is behind
    // nothing: where an arm is the nearest part of the figure, nothing fades.
    float arms = at.z;
    float tucked = max(smoothstep(uBody.y + 0.02, uBody.y + 0.1, q.y), 1.0 - smoothstep(0.0, 0.03, arms - d));
    if (uCut < 0.5) {
      if (uFloor.a > 0.0 && uFrame.w > 0.01) {
        // The pool of light (or shadow) under the feet. It tightens as the feet leave the ground.
        vec2 g = (q - uGround.xy) / vec2(uGround.z * (1.0 - 0.3 * uGround.w), 0.055 * (1.0 - 0.3 * uGround.w));
        float pool = exp(-dot(g, g) * 1.5) * uFloor.a * uFrame.w * (1.0 - 0.45 * uGround.w) * here;
        acc = over(acc, uFloor.rgb, pool);
      }
      if (uWear.y != 0) acc = backWear(q, acc, fade * here);
    }
    if (d < 2.0 / uBlock.z) {
      vec4 slopes = figureSlopes(q, E, W);
      vec2 slope = slopes.xy;
      float rounded = 1.0;
      if (uMat.x > 0.0) {
        vec2 wide = slopes.zw;
        rounded = mix(1.0, clamp(length(wide) / (2.0 * W), 0.0, 1.0), uMat.x);
      }
      acc = soft(acc, q, d, at.y, slope, fade * tucked, rounded);
    }
    if (uCut < 0.5 && (uWear.x != 0 || uWear.y == 2)) acc = neckWear(q, acc, fade * here);
  }
#else
  {
    if (uCut > 1.5) {
      // The soft shadow a hand in front throws on what is behind it, down and away from the light.
      vec2 qs = q - vec2(0.012, 0.017);
      float shade = 0.0;
      // The left forearm, the left hand when it holds something, then the right forearm: each that
      // has come forward. One loop, so the arm is compiled once for all three (see uOne).
      for (int j = 0; j < 3 * uOne; j++) {
        int i = j == 2 ? 1 : 0;
        bool hand = j == 1;
        float w = hand ? (uWear.z != 0 ? 1.0 : 0.0) : i == 0 ? uHands.x : uHands.y;
        if (w > 0.004) shade = max(shade, w * exp(-max(lowerAt(qs, i, hand), 0.0) / 0.03));
      }
      outColour = vec4(0.0, 0.0, 0.0, 0.34 * shade * fade * here * uOpacity);
      return;
    }
    // In front of the head: what the left hand holds, then any hand that has come forward.
    if (uCut < 0.5 && uWear.z != 0) acc = handWear(q, acc, fade * here);
    // Each arm in turn: the hand on its own while it holds something and the arm is not yet forward
    // (only the left hand holds things), then the forearm with its hand once it has come forward.
    // One loop and one soft(), so the arm and its light are compiled once for all of them.
    for (int j = 0; j < 4 * uOne; j++) {
      int i = j / 2;
      bool hand = j % 2 == 0;
      float w = i == 0 ? uHands.x : uHands.y;
      if (hand ? !(i == 0 && uWear.z != 0 && w < 0.996) : !(w > 0.004)) continue;
      float d = lowerAt(q, i, hand);
      if (d < 2.0 / uBlock.z) {
        vec4 slopes = lowerSlopes(q, i, hand, E, W);
        vec2 slope = slopes.xy;
        float rounded = 1.0;
        if (uMat.x > 0.0) {
          vec2 wide = slopes.zw;
          rounded = mix(1.0, clamp(length(wide) / (2.0 * W), 0.0, 1.0), uMat.x);
        }
        acc = soft(acc, q, d, d, slope, hand ? fade : fade * w, rounded);
      }
    }
  }
#endif
  outColour = acc * uOpacity;
}
`;

/**
 * The body shader, as one of its two programs: the figure (front false), drawn behind the head,
 * and the hands that have come in front of it (front true), drawn after. Each is its own program
 * so each compiles on its own: as one, Windows' shader compiler took ten times as long.
 */
export function bodyFragment(front: boolean): string {
  return BODY_FRAGMENT.replace("#version 300 es\n", `#version 300 es\n#define FRONT ${front ? 1 : 0}\n`);
}

// ── The round body ───────────────────────────────────────────────────────────────────────────
//
// The figure above is drawn from the front: its parts are flat shapes, so turned far to the side it
// would be a sliver. The round body is the same figure as a solid, from the same joints and the same
// measurements, so it can be turned all the way round. Each pixel follows a ray into it and stops
// where it meets the surface (a distance field: capsules, ovals and rounded boxes melted together),
// and that place is lit and painted exactly as the flat figure is, with the same paint(). What is
// worn on the body is drawn as it is on the flat figure, on a sheet that turns with the body: the
// cape and the bag on a sheet behind the back, what is at the neck on one at the chest, what the
// hand holds on one at the hand. The renderer draws the flat figure facing the viewer and this once
// it is turned, so everything seen from the front stays exactly as it was.

const ROUND_PARTS = /* glsl */ `
uniform float uJz[16];    // how far each joint is towards the viewer (render/body.ts jointDepths)
uniform vec4 uSpin;       // the cosine and sine of the turn, the x it turns about, 1 to draw only the hands that have come in front
uniform vec4 uDepth;      // half the depth of the chest, the waist, the hips and the slope to the shoulders

vec3 jointAt(int k) {
  return vec3(uJ[k], uJz[k]);
}
// From the viewer's space to the body's, and back: a turn about the upright axis.
vec3 toBody(vec3 v) {
  return vec3(uSpin.x * v.x - uSpin.y * v.z, v.y, uSpin.y * v.x + uSpin.x * v.z);
}
vec3 toView(vec3 v) {
  return vec3(uSpin.x * v.x + uSpin.y * v.z, v.y, uSpin.x * v.z - uSpin.y * v.x);
}
// A limb: from a to b, ra thick at a and rb thick at b.
float limb(vec3 p, vec3 a, vec3 b, float ra, float rb) {
  vec3 ab = b - a;
  float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 0.000001), 0.0, 1.0);
  return length(p - a - ab * t) - mix(ra, rb, t);
}
// An oval in three dimensions, close to a true distance near its surface.
float egg(vec3 p, vec3 r) {
  float k0 = length(p / r);
  float k1 = length(p / (r * r));
  return k0 < 0.0001 ? -min(r.x, min(r.y, r.z)) : k0 * (k0 - 1.0) / k1;
}
// The trunk as one surface: at every height an oval as wide and as deep as the chest, the waist and
// the hips are where each is, easing from one to the next, with rounded ends. Built from parts (a
// slab, an egg, a slab) its slope jumped where they met, and a shiny look showed every join as a
// band across the body.
float trunk(vec3 p) {
  vec4 c = uTorso[0], w = uTorso[1], h = uTorso[2];
  float top = c.y - c.w, bottom = h.y + h.w;
  float y = clamp(p.y, top, bottom);
  float a = smoothstep(c.y, w.y, y), b = smoothstep(w.y, h.y, y);
  vec3 row = mix(mix(vec3(c.x, c.z, uDepth.x), vec3(w.x, w.z, uDepth.y), a), vec3(h.x, h.z, uDepth.z), b);
  vec2 r = row.yz;
  float side = (length(vec2(p.x - row.x, p.z) / r) - 1.0) * min(r.x, r.y);
  float ends = max(top - p.y, p.y - bottom);
  // A smooth maximum, so the ends are rounded, not cut.
  float k = 0.14;
  float m = max(k - abs(side - ends), 0.0) / k;
  return max(side, ends) + m * m * k * 0.25;
}
// A limb whose thickness eases from ra at a to rb at b, flat at both ends, so where two limbs meet
// at a joint with the same thickness the surface carries on with no crease. A plain cone per part
// changed its slope at every joint, and a shiny look showed each as a ring.
float taper(vec3 p, vec3 a, vec3 b, float ra, float rb) {
  vec3 ab = b - a;
  float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 0.000001), 0.0, 1.0);
  return length(p - a - ab * t) - mix(ra, rb, t * t * (3.0 - 2.0 * t));
}
// The same, through a third thickness rm at the share mid of the way: a calf.
float swell(vec3 p, vec3 a, vec3 b, float ra, float rm, float rb, float mid) {
  vec3 ab = b - a;
  float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 0.000001), 0.0, 1.0);
  float u = t < mid ? t / mid : (t - mid) / (1.0 - mid);
  u = u * u * (3.0 - 2.0 * u);
  return length(p - a - ab * t) - (t < mid ? mix(ra, rm, u) : mix(rm, rb, u));
}

// A hand, as handAt draws it, given a little thickness: the palm, the fingers and the thumb lie in a
// plane through the forearm.
float roundHand(vec3 p, int i) {
  int k = i * 3;
  vec3 w = jointAt(k + 2);
  vec3 u = w - jointAt(k + 1);
  u /= max(length(u), 0.000001);
  vec3 v = vec3(-u.y, u.x, 0.0);
  v /= max(length(v), 0.000001);
  vec3 o = cross(u, v);
  float side = i == 0 ? -1.0 : 1.0;
  float lean = i == 0 ? uHands.z : uHands.w;
  // Thinner front to back than across: a mitten, not a ball.
  vec3 h = vec3(dot(p - w, u), dot(p - w, v) * side, dot(p - w, o) * 2.2) / uArm.w;
  float g = i == 0 ? uEnds.z : 0.0;
  vec3 l = vec3(1.0, lean, 1.0);
  float d = egg(h - vec3(${v2(HAND.palm)}, 0.0) * l, vec3(${v2(HAND.palm.slice(2))}, 0.229));
  vec3 f0 = vec3(${v2(HAND.fingers[0])}, 0.0) * l;
  vec3 f1 = vec3(mix(${v2(HAND.fingers[1])}, ${v2(HAND.fist.fingers[0])}, g), 0.0) * l;
  vec3 f2 = vec3(mix(${v2(HAND.fingers[2])}, ${v2(HAND.fist.fingers[1])}, g), 0.0) * l;
  float r1 = mix(${n(HAND.fingers[1][2])}, ${n(HAND.fist.fingers[0][2])}, g), r2 = mix(${n(HAND.fingers[2][2])}, ${n(HAND.fist.fingers[1][2])}, g);
  d = melt(d, min(limb(h, f0, f1, ${n(HAND.fingers[0][2])}, r1), limb(h, f1, f2, r1, r2)), 0.09);
  vec3 tip = vec3(mix(${v2(HAND.thumb[1])}, ${v2(HAND.fist.thumb)}, g), 0.0) * l;
  d = melt(d, limb(h, vec3(${v2(HAND.thumb[0])}, 0.0) * l, tip, ${n(HAND.thumb[0][2])}, mix(${n(HAND.thumb[1][2])}, ${n(HAND.fist.thumb[2])}, g)), mix(0.03, 0.08, g));
  // Squashed front to back, so a step this long can't pass through it.
  return d * uArm.w * 0.45;
}

// The whole figure as a solid: how far p is from its surface (.x), and from its nearest arm (.y).
// With uSpin.w set, only the forearms and hands that have come in front of the body.
vec2 roundAt(vec3 p, float lit) {
  bool hands = uSpin.w > 0.5;
  float d = 1e5;
  if (!hands) {
    // The neck, from under the jaw to the middle of the shoulders, then the slope out to them. Its
    // top is where the head's own neck is, as the viewer sees it (uBody.xy), turned into the body's
    // space, so the head sits on it however both have turned.
    float seen = uBody.x - uSpin.z;
    vec3 top = vec3(uSpin.z + uSpin.x * seen, uBody.y, uSpin.y * seen);
    float neck = limb(p, top, vec3(uBody.z, uBody.w + 0.12, 0.0), uEnds.x, uEnds.x + 0.02);
    d = melt(neck, egg(p - vec3(uBody.z, uBody.w + uFrame.x, 0.0), vec3(uFrame.y, uFrame.z, uDepth.w)), 0.07);
    d = melt(d, trunk(p), 0.12);
  }
  float arms = 1e5, legs = 1e5, fores = 1e5;
  // The two sides in a loop, so each limb is compiled once (see uOne).
  for (int i = 0; i < 2 * uOne; i++) {
    int k = i * 3;
    float side = i == 0 ? -1.0 : 1.0;
    float forward = i == 0 ? uHands.x : uHands.y;
    if (!hands || forward > 0.004) {
      vec3 sh = jointAt(k), el = jointAt(k + 1), wr = jointAt(k + 2);
      float a = melt(taper(p, el, wr, hands ? uArm.y : uArm.y * 0.85, uArm.z), roundHand(p, i), 0.04);
      if (!hands) {
        // The upper arm leaves the shoulder in one round cap: melted in more at the shoulder, and
        // less on the way to the elbow, so there is no crease round the cap and no web in the pit.
        float upper = taper(p, sh, el, uArm.x, uArm.y * 0.85);
        // For the light (lit = 1) the two are one mass further down: an arm against the chest is
        // not shaded as a ring round the shoulder seen from the side, as on the flat figure.
        float cap = 1.0 - smoothstep(0.05, mix(0.18, 0.3, lit), length(p - sh));
        d = melt(d, upper, mix(0.045, mix(0.09, 0.15, lit), cap));
        fores = min(fores, a);
        // The elbow is one smooth turn, not two tubes meeting.
        a = melt(a, upper, uArm.y * 0.9);
      }
      arms = min(arms, a);
    }
    if (!hands) {
      int m = 6 + i * 3;
      vec3 hip = jointAt(m), knee = jointAt(m + 1), ankle = jointAt(m + 2);
      // The thigh, then the shin with its calf, eased into each other at the knee.
      // The knee is one smooth turn: the two melt over a wide reach, and each is a little narrower
      // at the knee by what the melt adds there, so there is no ring and no bulge.
      float kr = uLeg.y * 0.9;
      float leg = melt(taper(p, hip, knee, uLeg.x, kr), swell(p, knee, ankle, kr, uLeg.z, uLeg.w, 0.4), uLeg.y * 0.9);
      // The foot points forward and turns out, as the flat figure's does to the side.
      float len = uEnds.y;
      vec3 out_ = normalize(vec3(side * 0.7, 0.0, 0.72)) * len;
      vec3 down = vec3(0.0, len, 0.0);
      float heel = limb(p, ankle, ankle + out_ * ${n(FOOT.heel[0])} + down * ${n(FOOT.heel[1])}, uLeg.w, ${n(FOOT.heel[2])} * len);
      vec3 ball = ankle + out_ * ${n(FOOT.ball[0])} + down * ${n(FOOT.sole - FOOT.ball[1])};
      vec3 toes = ankle + out_ * ${n(FOOT.toes[0])} + down * ${n(FOOT.sole - FOOT.toes[1])};
      leg = melt(leg, melt(heel, limb(p, ball, toes, ${n(FOOT.ball[1])} * len, ${n(FOOT.toes[1])} * len), 0.06 * len), uLeg.w * 0.8);
      legs = min(legs, leg);
    }
  }
  if (hands) return vec2(arms, arms);
  // Forearms melt into the body a little more than on the flat figure: seen from the side, an arm
  // lies along the chest, and a hard crease there read as a seam.
  d = melt(d, fores, 0.055);
  d = melt(d, legs, 0.07);
  return vec2(d, arms);
}

// One sheet of what is worn: what is drawn where the ray meets it, and how far along the ray that
// is (t, far away when it does not). What is on the back and at the neck is on a sheet curved round
// the body, half an upright oval tube behind it or in front of it, so seen from the side it is still
// there, round the body's edge. What the hand holds is on a card at the hand (below).
vec4 sheetAt(vec3 ro, vec3 rd, float z, int which, float fade, out float t) {
  t = 1e5;
  float s = -1.0;
  if (which < 2) {
    // The tube, about the upright through the shoulders. On the back it is as wide as a cape's hem
    // and stands off the body by what is worn there: a cape flares out on its way down, a backpack
    // and wings stand out behind, so seen from the side each is a panel, not a line. At the neck it
    // is about as wide as the neck: a scarf, a tie or a pendant then wraps round it, and from the
    // side it still shows as a band (on a tube as wide as the hem it was a sliver at the front). With a
    // backpack its straps are on the neck's sheet, so that one is a little wider.
    float drop = clamp((ro.y - uTorso[0].y) / max(uTorso[2].y + 0.55 - uTorso[0].y, 0.1), 0.0, 1.0);
    float out_ = uWear.y == 1 ? 0.01 + 0.19 * drop * drop
      : uWear.y == 2 ? 0.12 : uWear.y == 3 ? 0.15 : 0.0;
    // A backpack is narrower than the tube a cape needs: on the wide one, seen side on, it was a line.
    vec2 r = which == 0 ? vec2(uWear.y == 2 ? 0.2 : 0.6, abs(z) + out_) : vec2(uWear.y == 2 ? 0.2 : 0.15, abs(z) + 0.03);
    vec2 o = vec2(ro.x - uBody.z, ro.z) / r, d = vec2(rd.x, rd.z) / r;
    float a = dot(d, d), b = 2.0 * dot(o, d), c = dot(o, o) - 1.0;
    float k = b * b - 4.0 * a * c;
    if (k < 0.0 || a < 0.000001) return vec4(0.0);
    k = sqrt(k);
    float s0 = (-b - k) / (2.0 * a), s1 = (-b + k) / (2.0 * a);
    // The half on the sheet's side of the body: behind it for the back, in front for the neck.
    float side = which == 0 ? -1.0 : 1.0;
    if (s0 > 0.0 && (ro.z + rd.z * s0) * side > 0.0) s = s0;
    else if (s1 > 0.0 && (ro.z + rd.z * s1) * side > 0.0) s = s1;
  } else {
    // What the hand holds is on a card that always faces the viewer, where the turned body puts the
    // hand: narrower side on and mirrored from behind, so it never goes edge on and away.
    vec2 h = uJ[12];
    vec3 hv = toView(vec3(h.x - uSpin.z, h.y, z));
    vec3 rv = toView(vec3(ro.x - uSpin.z, ro.y, ro.z));
    float squeeze = (uSpin.x < 0.0 ? -1.0 : 1.0) * max(abs(uSpin.x), 0.55);
    if (rv.z < hv.z) return vec4(0.0);
    t = rv.z - hv.z;
    return handWear(vec2(h.x + (rv.x - hv.x) / squeeze, ro.y), vec4(0.0), fade);
  }
  if (s < 0.0) return vec4(0.0);
  t = s;
  vec2 q = (ro + rd * s).xy;
  if (which == 0) return backWear(q, vec4(0.0), fade);
  if (which == 1) return neckWear(q, vec4(0.0), fade);
  return handWear(q, vec4(0.0), fade);
}

void main() {
  vec2 q = blockAt(gl_FragCoord.xy);
  float fade = 1.0 - goneAt(q);
  float here = smoothstep(0.0, 0.75, uPresence);
  bool hands = uSpin.w > 0.5;
  float px = 1.0 / uBlock.z;

  // The ray: from in front of the figure, straight in.
  const float FROM = 1.7;
  vec3 ro = toBody(vec3(q.x - uSpin.z, q.y, FROM));
  ro.x += uSpin.z;
  vec3 rd = toBody(vec3(0.0, 0.0, -1.0));
  float t = 0.0, near = 1e5, nearT = 0.0;
  bool hit = false, out_ = false;
  for (int k = 0; k < 72 * uOne; k++) {
    float d = roundAt(ro + rd * t, 0.0).x;
    if (d < near) {
      near = d;
      nearT = t;
    }
    if (d < 0.2 * px) {
      hit = true;
      break;
    }
    t += max(d, 0.4 * px);
    if (t > 2.0 * FROM) {
      out_ = true;
      break;
    }
  }
  // A ray that grazes an arm's edge in front of the chest creeps along it in small steps and can run
  // out of them before it reaches the chest. Left as a miss, it showed as a dark line down the side
  // of the body when turned; it is the body's own surface, so it counts as a hit.
  if (!hit && !out_ && near < 3.0 * px) hit = true;

  vec4 body = vec4(0.0);
  float bodyT = 1e5;
  if (hit || near < 1.5 * px) {
    float at = hit ? t : nearT;
    vec3 p = ro + rd * at;
    // The surface's slope, from four samples round it, then the point itself and just behind it,
    // all in one loop: each place the figure is written out is a whole copy of it for the shader
    // compiler, so it is written out twice in all (here and the march), not five times.
    vec3 g = vec3(0.0);
    vec2 two = vec2(0.0);
    float behind = 1e5;
    for (int k = 0; k < 7 * uOne; k++) {
      vec3 e = vec3(k == 0 || k == 3 ? 1.0 : -1.0, k == 0 || k == 2 ? -1.0 : 1.0, k == 0 || k == 1 ? -1.0 : 1.0);
      // Behind is looked for twice, near and further: an arm's edge with a gap behind it and the
      // chest past the gap is an edge inside the figure too, not its outline.
      vec3 at_ = k < 4 ? p + e * 0.006 : k == 4 ? p : p + rd * (k == 5 ? 0.09 : 0.24);
      vec2 f = roundAt(at_, k < 4 ? 1.0 : 0.0);
      if (k < 4) g += e * f.x;
      else if (k == 4) two = f;
      else behind = min(behind, f.x);
    }
    vec3 v = toView(normalize(g + vec3(0.0, 0.0, 0.000001)));
    // paint() takes +y up, as the viewer sees it.
    vec3 nv = vec3(v.x, -v.y, v.z);
    // A soft slab, like the flat figure: it turns away from the viewer close to its outline.
    float facing = clamp(nv.z * 1.3, 0.0, 1.0);
    // Where there is more of the body just behind (an arm against the chest seen from the side),
    // this is an edge inside the figure, not its outline: it stays solid, and only a little darker,
    // instead of fading to show the stage through as a ring.
    float inside = hit ? 1.0 - smoothstep(-0.01, 0.01, behind) : 0.0;
    facing = max(facing, 0.92 * inside);
    // The top of the neck is behind the jaw: it fades there, unless an arm is the nearest part.
    float tucked = max(smoothstep(uBody.y + 0.02, uBody.y + 0.1, p.y), 1.0 - smoothstep(0.0, 0.03, two.y - two.x));
    if (hands) tucked = 1.0;
    float through;
    vec4 c = paint(q, facing, nv, 0.0, 0.05 * facing * facing, through);
    float shape = mix(c.a, smoothstep(0.0, 0.75, uPresence), inside) * (hit ? 1.0 : cover(near)) * fade * tucked;
    if (uCut > 0.5) {
      outColour = vec4(0.0, 0.0, 0.0, shape * uOpacity);
      return;
    }
    body = vec4(c.rgb * shape * through, shape);
    bodyT = at;
  } else if (uCut > 0.5) {
    outColour = vec4(0.0);
    return;
  }

  // What is worn, on its sheets, and the body, laid down from the furthest to the nearest.
  vec4 layer[4];
  float far_[4];
  layer[0] = body;
  far_[0] = bodyT;
  float worn = fade * here;
  layer[1] = !hands && uWear.y != 0 ? sheetAt(ro, rd, -uDepth.x - 0.035, 0, worn, far_[1]) : vec4(0.0);
  // Seen from behind, what is at the neck is behind the chest; close in, where the figure melts
  // away below the shoulders, it would show through, so it goes.
  layer[2] = !hands && (uWear.x != 0 || uWear.y == 2) ? sheetAt(ro, rd, uDepth.x + 0.01, 1, worn * smoothstep(-0.15, 0.2, uSpin.x), far_[2]) : vec4(0.0);
  layer[3] = uWear.z != 0 ? sheetAt(ro, rd, uJz[12] + 0.03, 2, worn, far_[3]) : vec4(0.0);
  if (layer[1].a <= 0.0) far_[1] = 1e5;
  if (layer[2].a <= 0.0) far_[2] = 1e5;
  if (layer[3].a <= 0.0) far_[3] = 1e5;
  vec4 acc = vec4(0.0);
  if (!hands && uFloor.a > 0.0 && uFrame.w > 0.01) {
    vec2 gq = (q - uGround.xy) / vec2(uGround.z * (1.0 - 0.3 * uGround.w), 0.055 * (1.0 - 0.3 * uGround.w));
    float pool = exp(-dot(gq, gq) * 1.5) * uFloor.a * uFrame.w * (1.0 - 0.45 * uGround.w) * here;
    acc = over(acc, uFloor.rgb, pool);
  }
  // Four layers: each time round, the furthest left.
  for (int k = 0; k < 4 * uOne; k++) {
    int f = 0;
    float most = -1.0;
    for (int j = 0; j < 4; j++) {
      if (far_[j] < 1e4 + 1.0 && far_[j] > most) {
        most = far_[j];
        f = j;
      }
    }
    if (most < 0.0) break;
    vec4 l = f == 0 ? layer[0] : f == 1 ? layer[1] : f == 2 ? layer[2] : layer[3];
    acc = l + acc * (1.0 - l.a);
    if (f == 0) far_[0] = -2.0;
    else if (f == 1) far_[1] = -2.0;
    else if (f == 2) far_[2] = -2.0;
    else far_[3] = -2.0;
  }
  outColour = acc * uOpacity;
}
`;

/**
 * The round body's program: the flat figure's parts (everything of BODY_FRAGMENT before its main)
 * and the solid that is turned all the way round.
 */
export function roundFragment(): string {
  return BODY_FRAGMENT.slice(0, BODY_FRAGMENT.indexOf("void main() {")) + ROUND_PARTS;
}

export const HEAD_VERTEX = /* glsl */ `#version 300 es
layout(location = 0) in vec3 aPlace;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in float aCover;   // hair only: 1 where there is hair, 0 where the skin shows
uniform mat4 uSee;    // head space to the canvas
uniform mat4 uTurn;   // head space to the viewer's space
out vec3 vHead;
out vec3 vNormal;
out vec3 vSeen;
out float vCover;
void main() {
  vHead = aPlace;
  vCover = aCover;
  vec4 seen = uTurn * vec4(aPlace, 1.0);
  vSeen = seen.xyz;
  vNormal = mat3(uTurn) * aNormal;
  gl_Position = uSee * vec4(aPlace, 1.0);
}
`;

export const HEAD_FRAGMENT = /* glsl */ `#version 300 es
${COMMON}
uniform vec4 uEyeShape;   // half the gap between the eyes, their height on the face, half width, half height
uniform vec4 uEye;        // where they look (x, y), their size, how much of the cloud shows in them
uniform vec4 uLids;       // left shut, right shut, smile, squint ("left" is the left of the screen)
uniform vec4 uEyeCol;     // colour, brightness
uniform vec4 uHalo;       // colour, strength
uniform vec4 uHair;       // hair: colour, how much of it covers the body's own
uniform vec4 uPart;       // 1 for hair (0 for the head), lashes (0 or 1), the head's radius in block units, a mouth (0 or 1)
uniform float uHaloReach; // head units
uniform vec4 uFace;       // how much of the face shows, how open the mouth is, unused, the light inside the head (src/buddy/states.ts)

in vec3 vHead;
in vec3 vNormal;
in vec3 vSeen;
in float vCover;
out vec4 outColour;

float sdRound(vec2 p, vec2 size, float r) {
  vec2 d = abs(p) - size + r;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r;
}

// An arch, open below: happy eyes. sc is the sine and cosine of half its sweep.
float sdArch(vec2 p, vec2 sc, float radius, float thick) {
  p.x = abs(p.x);
  return (sc.y * p.x > sc.x * p.y ? length(p - sc * radius) : abs(length(p) - radius)) - thick;
}

float sdLine(vec2 p, vec2 a, vec2 b) {
  vec2 ab = b - a;
  return length(p - a - ab * clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0));
}

// One eye. p is measured from its middle, in head units. Negative inside.
float eyeAt(vec2 p, float shut) {
  float w = uEyeShape.z * uEye.z;
  float h = uEyeShape.w * uEye.z;
  // A lid closing turns the upright pill into a lying one: shorter, and a little wider.
  float hh = mix(h, 0.0078, shut);
  float ww = w * (1.0 + 0.34 * shut);
  float pill = sdRound(p, vec2(ww, hh), min(ww, hh));
  // Squint: both lids come in flat.
  float lids = max(p.y - mix(h * 1.5, h * 0.02, uLids.w), -p.y - mix(h * 1.5, h * 0.5, uLids.w));
  pill = max(pill, lids);
  float radius = w * 1.32;
  float arch = sdArch(p + vec2(0.0, radius * 0.6), vec2(0.8829, 0.4695), radius, h * 0.2);
  return mix(pill, arch, uLids.z * (1.0 - shut));
}

// Three lashes on top of an eye, fanned towards its outer corner. "outer" is +1 when that corner
// is towards +x. They stand on the eye's top edge as it is now: the pill's, a lid's when it squints
// or shuts, or the arch's when it smiles.
float lashAt(vec2 p, float outer, float shut) {
  float w0 = uEyeShape.z * uEye.z, h0 = uEyeShape.w * uEye.z;
  float w = w0 * (1.0 + 0.34 * shut);
  float h = mix(h0, 0.0078, shut);
  float r = min(w, h);
  float lid = mix(h0 * 1.5, h0 * 0.02, uLids.w);
  float smile = uLids.z * (1.0 - shut);
  float radius = w0 * 1.32;
  vec2 o = vec2(p.x * outer, p.y);
  float d = 1.0;
  for (int i = 0; i < ${LASHES.count}; i++) {
    float fi = float(i);
    // Where it stands: a third of the way in from the middle, over the middle of the outer half, and near the corner.
    float x = w * (${n(LASHES.from)} + ${n(LASHES.step)} * fi);
    float ex = max(abs(x) - (w - r), 0.0);
    float top = min(h - r + sqrt(max(r * r - ex * ex, 0.0)), lid);
    float arch = sqrt(max(radius * radius - x * x, 0.0)) - radius * 0.6 + h0 * 0.2;
    float y = mix(top, arch, smile);
    // Which way it leans, from straight up: the first a little inwards, the last well out.
    float lean = ${n(LASHES.lean)} + ${n(LASHES.fan)} * fi;
    float len = ${n(LASHES.length)} - ${n(LASHES.shorter)} * abs(fi - ${n((LASHES.count - 1) / 2)});
    d = min(d, sdLine(o, vec2(x, y - 0.006), vec2(x + sin(lean) * len, y + cos(lean) * len)));
  }
  return d - ${n(LASHES.thick)};
}

// The mouth: a small, thin smile under the eyes, open by "open" (0…1) as it speaks. Its corners
// lift further with the smile. p is measured from its middle, in head units, +y up. Negative inside.
float mouthAt(vec2 p, float smile, float open) {
  float hw = 0.05 * (1.0 + 0.12 * smile);
  float k = 4.0 + 7.0 * smile;
  float xc = clamp(p.x, -hw, hw);
  float top = k * xc * xc;
  float bottom = top - open * 0.034 * (1.0 - xc * xc / (hw * hw));
  float dy = max(p.y - top, bottom - p.y);
  float dx = abs(p.x) - hw;
  return length(max(vec2(dx, dy), 0.0)) + min(max(dx, dy), 0.0) - 0.0052;
}

// Light moving inside glass: a few slow, warped ripples whose bright folds drift and curl. p is on
// the face, in head units. Still when the billow is (reduced motion).
float innerLightAt(vec2 p, float t) {
  // It drifts and folds; like the cloud, it never turns as a whole.
  vec2 q = p * 13.0 + vec2(sin(t * 0.23), cos(t * 0.19)) * 1.2;
  float c = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    q += 0.6 * vec2(sin(q.y * 1.3 + t * (0.5 + 0.2 * fi) + fi * 1.7), cos(q.x * 1.2 - t * (0.45 + 0.15 * fi) + fi * 2.3));
    c += pow(0.5 + 0.5 * sin(q.x + 0.6 * q.y + t * 0.3), 5.0);
  }
  return c / 3.0;
}

void main() {
  vec3 n = normalize(vNormal);
  // Hair is drawn from both sides, so its normal is turned to whichever side is being looked at.
  if (uPart.x > 0.5 && dot(n, vSeen) > 0.0) n = -n;
  float facing = clamp(dot(n, normalize(-vSeen)), 0.0, 1.0);
  vec2 q = blockAt(gl_FragCoord.xy);
  // How far in from the outline, for a ball this size seen from the front.
  float inside = uPart.z * (1.0 - sqrt(max(1.0 - facing * facing, 0.0)));
  float through;
  vec4 c = paint(q, facing, n, 1.0, inside, through);
  vec3 col = c.rgb;
  float a = c.a;

  if (uPart.x > 0.5) {
    // Hair: the same glass or clay as the body, with its own colour laid over. It ends where the
    // mesh says it does, drawn as a soft line however coarse the mesh is.
    float soften = fwidth(vCover) + 0.0001;
    float there = smoothstep(0.5 - soften, 0.5 + soften, vCover);
    if (there < 0.004) discard;
    col = mix(col, uHair.rgb * (0.84 + 0.34 * clamp(dot(n, LIGHT_FROM), -0.2, 1.0)), uHair.a);
    a *= there;
    if (uCut > 0.5) {
      outColour = vec4(0.0, 0.0, 0.0, a);
      return;
    }
    outColour = vec4(col, 1.0) * (a * through);
    return;
  }
  if (uCut > 0.5) {
    outColour = vec4(0.0, 0.0, 0.0, a);
    return;
  }

  // While it loads, light drifts inside the head, brightest in the middle of the face.
  if (uFace.w > 0.001) {
    vec2 mid = vHead.xy - vec2(0.0, -0.07);
    float near = exp(-dot(mid, mid) / 0.045) * 0.85 + 0.15;
    float glow = innerLightAt(vHead.xy, uCloud) * near * uFace.w * (0.35 + 0.65 * facing);
    vec3 light = mix(uEyeCol.rgb, vec3(1.0), 0.35);
    col = uFeel.x > 0.5 ? mix(col, light, clamp(glow, 0.0, 1.0) * 0.8) : screen(col, light * glow * 1.6);
    through = max(through, min(glow, 0.8));
  }

  // The eyes sit on the front of the face and ride over it as they look around.
  vec2 gaze = uEye.xy * vec2(0.024, 0.019);
  vec2 pl = vHead.xy - vec2(-uEyeShape.x, uEyeShape.y) - gaze;
  vec2 pr = vHead.xy - vec2(uEyeShape.x, uEyeShape.y) - gaze;
  float dl = eyeAt(pl, uLids.x);
  float dr = eyeAt(pr, uLids.y);
  if (uPart.y > 0.5) {
    dl = min(dl, lashAt(pl, -1.0, uLids.x));
    dr = min(dr, lashAt(pr, 1.0, uLids.y));
  }
  float d = min(dl, dr);
  vec2 pe = dl < dr ? pl : pr;
  // The mouth rides with the eyes, a little less far. Off, it is far enough away to change nothing.
  float dm = uPart.w > 0.5 ? mouthAt(vHead.xy - vec2(0.0, uEyeShape.y - 0.135) - gaze * 0.8, uLids.z, uFace.y) : 1e4;
  float front = smoothstep(0.0, 0.14, vHead.z) * uFace.x;
  float blur = (1.0 - uPresence) * 0.03;
  float aa = fwidth(d) * 0.75 + 0.00002 + blur;
  float core = (1.0 - smoothstep(-aa, aa, d)) * front;

  float halo = exp(-max(min(d, dm), 0.0) / (uHaloReach + blur)) * uHalo.a * front;
  if (uFeel.x > 0.5) col = mix(col, uHalo.rgb, clamp(halo, 0.0, 1.0) * 0.9);
  else col = screen(col, uHalo.rgb * halo);

  vec3 eye = uEyeCol.rgb;
  if (uEye.w > 0.001) {
    // Lens is thinking: each eye becomes a small lens. A look with the cloud in it shows the cloud
    // there; the others stay in their own colours and show a plain ring.
    vec2 u = vec2(pe.x, -pe.y) / (vec2(uEyeShape.z, uEyeShape.w) * uEye.z);
    vec4 blend;
    vec3 lens = mix(col, screen(LENS_BLACK, cloudAt(u * 0.62, blend) * 1.5), uNebula.x);
    float ring = smoothstep(-0.0105, -0.0055, d);
    lens = mix(lens, uEyeCol.rgb, ring);
    eye = mix(eye, lens, uEye.w);
  }
  col = mix(col, eye, core * uEyeCol.a);
  // The mouth, in the same light as the eyes.
  float am = fwidth(dm) * 0.75 + 0.00002 + blur;
  float mouth = (1.0 - smoothstep(-am, am, dm)) * front;
  col = mix(col, uEyeCol.rgb, mouth * uEyeCol.a);
  core = max(core, mouth);
  // A see-through head keeps its eyes, and the light around them.
  through = max(through, max(core * uEyeCol.a, min(halo * 0.8, 0.8)));

  outColour = vec4(col, 1.0) * (a * through);
}
`;

export const WEAR_VERTEX = /* glsl */ `#version 300 es
layout(location = 0) in vec3 aPlace;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in float aSlot;   // which of its colours this part wears
uniform mat4 uSee;
uniform mat4 uTurn;
out vec3 vNormal;
out vec3 vSeen;
out float vSlot;
void main() {
  vSlot = aSlot;
  vec4 seen = uTurn * vec4(aPlace, 1.0);
  vSeen = seen.xyz;
  vNormal = mat3(uTurn) * aNormal;
  gl_Position = uSee * vec4(aPlace, 1.0);
}
`;

export const WEAR_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
uniform vec3 uWearCol[4];  // main, metal, dark, glow
uniform vec4 uRim;         // the look's rim colour, and how strongly the dark parts catch it
uniform float uPresence;
uniform float uCloud;
in vec3 vNormal;
in vec3 vSeen;
in float vSlot;
out vec4 outColour;

const vec3 LIGHT_FROM = vec3(-0.5014, 0.6217, 0.6017);
const vec3 SHINE_FROM = vec3(-0.2802, 0.3474, 0.8949);

void main() {
  vec3 n = normalize(vNormal);
  // Thin things (a brim, a crown) are seen from both sides: light whichever side is being looked at.
  if (dot(n, vSeen) > 0.0) n = -n;
  int slot = int(vSlot + 0.5);
  float facing = clamp(dot(n, normalize(-vSeen)), 0.0, 1.0);
  float lambert = clamp(dot(n, LIGHT_FROM), -0.3, 1.0);
  float shine = pow(max(dot(n, SHINE_FROM), 0.0), 30.0);
  float edge = pow(1.0 - facing, 2.5);
  vec3 col;
  float a = 1.0;
  if (slot == 1) {
    // Metal: brighter towards its edge, with a highlight.
    col = uWearCol[1] * (0.6 + 0.4 * lambert) + vec3(0.3 * edge + 0.55 * shine);
  } else if (slot == 3) {
    // The parts that glow are not lit by anything.
    col = uWearCol[3] * (0.92 + 0.08 * sin(uCloud * 2.0));
  } else if (slot == 4) {
    // Dark glass: the eyes still show through it, dimly.
    col = uWearCol[2] * 0.5 + vec3(0.4 * shine) + uRim.rgb * (0.35 * edge * uRim.a);
    a = 0.8;
  } else if (slot == 5) {
    // Clear glass: only a sheen.
    col = vec3(1.0);
    a = 0.07 + 0.5 * shine + 0.12 * edge;
  } else if (slot == 2) {
    // The dark parts catch the rim light, so a black hat still has an outline on a black desktop.
    col = uWearCol[2] * (0.7 + 0.4 * lambert) + uRim.rgb * (0.55 * edge * uRim.a) + vec3(0.12 * shine);
  } else {
    // Cloth: soft light from the upper left, a little of its own colour at the edge where it turns
    // away, and the faintest sheen, so a hat reads as a round thing and not a flat patch.
    col = uWearCol[0] * (0.6 + 0.42 * lambert) + uWearCol[0] * (0.3 * edge) + vec3(0.07 * shine + 0.05 * edge);
  }
  a *= smoothstep(0.0, 0.75, uPresence);
  outColour = vec4(col * a, a);
}
`;
