// Lens Buddy: the shaders (WebGL 2, GLSL ES 3.00):
//
//   1. the figure  one triangle over the canvas; the neck, torso, arms and legs are soft shapes
//                  worked out per pixel between the joints render/body.ts hands over, so the outline
//                  is smooth at any size and costs no geometry. A second program draws a hand that
//                  has come in front of the face, or that is closed round what it holds;
//   2. the head    a mesh (render/head.ts) turned in 3D and drawn over the neck, with the eyes drawn
//                  on the face in the head's own space, so they foreshorten as it turns. Hair is the
//                  same program over its own meshes;
//   3. what it wears   small meshes (render/wearMeshes.ts) that turn with the head or the body, all
//                  through one small shader of their own. Nothing worn is drawn by the figure's
//                  shader: every line there costs a graphics driver time before the first picture.
//
// The figure and the head both call `paint()` with a place on the canvas, so the colour runs unbroken
// from the crown to the feet however it moves: the Buddy is a window onto the Lens cloud, not a
// painted doll.
//
// Units: "block" space is the layout's (render/layout.ts): origin under the chin, +y down, the head
// 0.4 tall. Output is premultiplied alpha on a transparent canvas.
import { ARMPIT, BENDS, FOOT, HAND, J } from "./body";
import { LASHES } from "./head";
import { LYING } from "./loose";
import { SLOT } from "./mesh";
import { LINE, SOFT_STEPS, STROKE, UNEVEN } from "./byHand";
import { RIM, RIM_KEPT, RIM_LIGHTER, RIM_OWN, THROWN } from "./rim";

/** A number as GLSL writes one: always with a decimal point. */
const n = (v: number): string => v.toFixed(4);
/** The first two numbers of a list as a GLSL vec2. */
const v2 = (p: readonly number[]): string => `vec2(${n(p[0])}, ${n(p[1])})`;

/** Where the light comes from: the upper left, towards the viewer (+y up). Already unit length. */
export const LIGHT_FROM = [-0.5014, 0.6217, 0.6017] as const;
/** Halfway between the light and the viewer: where a highlight sits. */
export const SHINE_FROM = [-0.2802, 0.3474, 0.8949] as const;
const v3 = (p: readonly number[]): string => `vec3(${p.map(n).join(", ")})`;

/** The Lens cloud: its blobs, and its colour at a place in the lens it is seen through. */
const CLOUD = /* glsl */ `
uniform vec3 uOrb[6];     // the Lens cloud's blobs: middle x, y (lens radii, +y down), reach
uniform vec3 uOrbCol[6];

const vec3 LIGHT_FROM = ${v3(LIGHT_FROM)};
const vec3 SHINE_FROM = ${v3(SHINE_FROM)};
const vec3 LENS_BLACK = vec3(0.0196, 0.0196, 0.0275);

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
`;

/** The looks that are drawn by hand (looks.ts): light in two flat steps, and a pencil's strokes. */
const BY_HAND = /* glsl */ `
// Light as a cartoon has it: all of it, or none.
float flatLight(float lambert) {
  return smoothstep(-0.02, 0.03, lambert);
}
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
// Strokes side by side along x, each with a weight of its own that comes and goes on its way along y.
float strokes(vec2 p, float beat) {
  float own = hash(vec2(floor(p.x), beat));
  return smoothstep(0.5, 0.12, abs(fract(p.x) - 0.5)) * (0.62 + 0.38 * sin(p.y * 0.55 + own * 40.0));
}
// Something in pencil, or in chalk on a dark desktop: its colour, thin all over, under slanted
// strokes, with others across them in the shade (a pencil) or where the light lands (chalk). "wide"
// is how far apart they are. It is drawn again a few times a second.
vec3 pencil(vec3 col, vec2 q, float wide, float lit, float t, bool light) {
  float beat = floor(t * 5.0);
  vec2 p = (q + 0.004 * sin(q.yx * 29.0 + beat * vec2(2.4, 1.7))) / wide;
  float much = 0.36 + 0.5 * strokes(vec2(p.x * 0.5 + p.y, p.x - p.y * 0.5), beat);
  much += (light ? 1.0 - lit : 0.6 * lit) * (0.12 + 0.5 * strokes(vec2(p.y * 0.4 - p.x, p.y + p.x * 0.4), beat + 7.0));
  return mix(vec3(light ? 0.985 : 0.09), col, min(much, 1.0));
}
`;

const COMMON = /* glsl */ `
precision highp float;
${CLOUD}
${BY_HAND}

uniform vec2 uRes;        // canvas size, px
uniform vec4 uBlock;      // block origin x, y (px from the top left), one block unit in px; how much of it is in pencil (0…1)
uniform vec3 uTint[4];    // the body's own colour: crown, face, throat, and from the hips down
uniform vec4 uNebMap;     // the lens the cloud is seen through: middle x, y and radii, block units
uniform vec4 uNebula;     // how much of the cloud shows, how bright it is, how much of its colour dark glass keeps far from it; light in two flat steps (0…1)
uniform vec4 uRim;        // colour, strength
uniform vec4 uFeel;       // light theme (0 or 1), edge softness, stars, shading
uniform vec4 uMat;        // what it is made of: chrome, hologram, line, gloss (each 0…1; over 1 the line goes round a solid figure)
uniform float uPresence;  // 0 arriving and out of focus … 1 in place
uniform float uCloud;     // seconds of billow
uniform float uSharp;     // 1 in big squares (byHand.ts): nothing about it is soft
uniform float uCut;       // 1: draw nothing, only clear what is behind (see-through looks). 2: only the shadow a hand in front throws. 3: only the line round hair

vec2 blockAt(vec2 frag) {
  return (vec2(frag.x, uRes.y - frag.y) - uBlock.xy) / uBlock.z;
}

vec3 screen(vec3 a, vec3 b) {
  return 1.0 - (1.0 - a) * (1.0 - clamp(b, 0.0, 1.0));
}

// The strongest channel, without the crease a plain max() leaves where two channels cross.
float peak(vec3 c) {
  vec3 c2 = c * c;
  return sqrt(sqrt(dot(c2, c2)));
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

// How wide the line round a look is there: a couple of pixels at any size, and wider round a solid
// figure (uMat.z is over 1, and says how much wider). A pencil's is uneven.
float lineWide(vec2 q) {
  float beat = floor(uCloud * 5.0);
  return max(${n(LINE[0])}, ${n(LINE[1])} / uBlock.z) * max(uMat.z, 1.0) * (1.0 + ${n(UNEVEN)} * uBlock.w * sin(q.x * 27.0 + beat * 3.1) * sin(q.y * 33.0 - beat * 1.3));
}
// Over how much its inner edge is soft.
float lineSoft() {
  return max(0.004, 1.3 / uBlock.z);
}
// How much of it is outside the outline: half of it round a solid figure, or a finger would be all line.
float lineOut(vec2 q) {
  return uMat.z > 1.0 ? 0.5 * lineWide(q) : 0.0;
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
  // Its own colour there, before any light or shade.
  vec3 skin = col;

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
      skin = col;
    } else {
      // Dark glass: the cloud floats inside and dims towards the skin, as it does in the orb.
      float well = mix(0.14, 1.0, inner);
      // Where every hue overlaps, light on light washes out to grey. Leaning on the averaged colour
      // there keeps the middle of the cloud a colour.
      vec3 glow = mix(neb, blend.rgb * peak(neb), 0.45);
      glow = max(mix(vec3(dot(glow, vec3(0.299, 0.587, 0.114))), glow, 1.3), 0.0);
      // Far from the cloud the glass keeps some of the nearest colour: a little close in, where a
      // dark edge frames the face, and more when the whole figure shows, so an arm or a leg is never
      // lost against a dark stage. Past the lens's edge it keeps the most: the nearest of the cloud
      // goes with a hand held up.
      glow = max(glow, blend.rgb * mix(uNebula.z, max(uNebula.z, 0.8), beyond));
      skin = screen(col, glow * uNebula.x);
      col = screen(col, (glow + starsAt(q) * uFeel.z * 0.85) * (well * uNebula.x));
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
  float lambert = clamp(dot(n, LIGHT_FROM), -0.4, 1.0), shine = pow(max(dot(n, SHINE_FROM), 0.0), 26.0);
  if (uNebula.w > 0.0) {
    lambert = flatLight(lambert);
    if (uBlock.w > 0.0) col = pencil(col, q, max(${n(STROKE[0])}, ${n(STROKE[1])} / uBlock.z), lambert, uCloud, light);
    // As bright as it is where the light lands.
    lambert *= 0.77;
    shine = smoothstep(0.5, 0.56, shine) * isHead;
  }
  col *= mix(1.0, 0.6 + 0.52 * lambert, uFeel.w);
  col += vec3(shine * uMat.w * (light ? 0.3 : 0.5));

  // The rim: the edge catches the light, most on the side the light comes from. It is a hair's breadth
  // at any size, and more than half of it is the body's own colour (rim.ts).
  float edge = pow(1.0 - clamp(inside * max(${n(1 / RIM.wide)}, uBlock.z / ${n(RIM.most)}), 0.0, 1.0), 3.0);
  float side = dot(normalize(n.xy + vec2(0.00001)), normalize(LIGHT_FROM.xy));
  float lit = 0.36 + 0.64 * smoothstep(-0.4, 0.9, side);
  col = mix(col, mix(uRim.rgb, screen(skin, vec3(${n(RIM_LIGHTER)})), ${n(RIM_OWN)}), clamp(edge * lit * uRim.a * ${n(RIM_KEPT)}, 0.0, 1.0));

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
    // Only the outline, over the faintest fill. Over 1 the fill is solid.
    float drawn = min(uMat.z, 1.0), bold = step(1.001, uMat.z), w = lineWide(q);
    float stroke = 1.0 - smoothstep(-0.5, 0.5, (inside - w) / lineSoft());
    col = mix(col, uRim.rgb, stroke * drawn);
    through = mix(through, max(stroke, mix(0.085, 1.0, bold)), drawn);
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
uniform vec3 uFrame;      // the slope to the shoulders: middle y, half its height; how much of the whole figure shows (0 bust … 1 full)
uniform vec4 uSlope;      // half its width, left then right: less over an arm that is raised; and how far each arm is (0…1)
uniform vec4 uTorso[3];   // chest, waist, hips: middle x, y, half width, half height
uniform vec2 uJ[16];      // the joints (render/body.ts)
uniform vec4 uArm;        // an arm's radius at the shoulder, the elbow and the wrist; a hand's length
uniform vec4 uLeg;        // a leg's radius at the hip, the knee, the calf and the ankle
uniform vec3 uEnds;       // half the neck's width, a foot's length; how many hands hold something (0, 1 for the left one, 2)
uniform vec4 uHands;      // left hand in front (0…1), right hand in front; a hand's length for how thick each one looks (render/body.ts palmSeen)
uniform vec4 uHand[6];    // the shape of each hand, left then right (render/body.ts handShape): the fingers' two far points, then the thumb's tip and its web
uniform vec4 uToe;        // how far the toes are up, left foot then right: the cosine and sine
uniform vec4 uFloor;      // the pool under the feet: colour, strength
uniform vec4 uGround;     // its middle x, y and half width; how high the feet are (0…1)
// Always 1 (renderer.ts). Loops count to it, so the compiler can't see how many times they run and
// keeps them as loops. Unrolled, every sample of the figure was a whole copy of it, and Windows'
// shader compiler took a minute and a half over this shader, with the window frozen meanwhile.
uniform int uOne;
// How much of this figure shows (0…1): 1, except while the flat figure and the round body hand
// over to each other a little way off the front (renderer.ts ROUND_FROM … ROUND_TO).
uniform float uOpacity;
out vec4 outColour;

// <flat>
uniform vec4 uPalm[2];    // each hand as it is seen, left then right: one hand length along it, one across it to the thumb (render/body.ts palmSeen)
uniform vec2 uWay;        // how far each foot is seen to point to the right, for one length of it
float sdRound(vec2 p, vec2 size, float r) {
  vec2 d = abs(p) - size + r;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r;
}
// </flat>

// The smaller of two distances, with the crease between them rounded off over k.
float melt(float a, float b, float k) {
  // Cubic, so the bend is smooth to the second order: a mirror finish shows no line where it starts.
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * h * k * (1.0 / 6.0);
}

// How much two bones that meet are to melt into each other, from how far p is from each and which way.
// Outside the bend both are nearest at the joint they share, so its round end is all there is; inside
// it they are reached from different ways, and the crease between them is filled over k. A plain melt
// swelled every joint into a bead.
float bend(float apart, float k) {
  return max(k * clamp(2.0 - 2.0 * apart, 0.0, 1.0), 0.00001);
}
// How thick a limb is along the way (t, 0…1) from one joint to the next: it eases from ra to rb, and is
// level at both ends, so where two of them meet the outline carries on with no corner.
float taper(float ra, float rb, float t) {
  return mix(ra, rb, t * t * (3.0 - 2.0 * t));
}
// The shin: it swells at the calf, then thins to the ankle.
float shinWide(float t) {
  return t < 0.4 ? taper(uLeg.y, uLeg.z, t / 0.4) : taper(uLeg.z, uLeg.w, (t - 0.4) / 0.6);
}
// The trunk at a height: its middle and half its width, easing from the chest to the waist to the hips,
// and which of them it is at (0, 1, 2).
vec3 rowAt(float y) {
  vec4 c = uTorso[0], w = uTorso[1], h = uTorso[2];
  float a = smoothstep(c.y, w.y, y), b = smoothstep(w.y, h.y, y);
  return vec3(mix(mix(c.xz, w.xz, a), h.xz, b), a + b);
}
// How far a place at height y is from it, from how far it is to the side: with rounded ends, not cut.
float ended(float side, float y) {
  float ends = max(uTorso[0].y - uTorso[0].w - y, y - uTorso[2].y - uTorso[2].w), k = 0.14, m = max(k - abs(side - ends), 0.0) / k;
  return max(side, ends) + m * m * k * 0.25;
}

// <flat>
// The way to p from the line a to b, and how far along it the nearest point is (0 at a … 1 at b).
vec2 off(vec2 p, vec2 a, vec2 b, out float t) {
  vec2 ab = b - a;
  t = clamp(dot(p - a, ab) / max(dot(ab, ab), 0.000001), 0.0, 1.0);
  return p - a - ab * t;
}
float alike(vec2 u, vec2 v) {
  return dot(u, v) / max(length(u) * length(v), 0.000001);
}

// A limb: a line from a to b that is ra thick at a and rb thick at b.
float seg(vec2 p, vec2 a, vec2 b, float ra, float rb) {
  float t;
  float d = length(off(p, a, b, t));
  return d - mix(ra, rb, t);
}

// A hand (0 is the left of the screen): a mitten in a plane, where x runs along the hand from the
// wrist and y across it towards the thumb, both in hand lengths (render/body.ts
// HAND). uPalm lays that plane out as it is seen, so a hand that points at you is short and one that
// turns over is edge on for a moment.
float handAt(vec2 q, int i) {
  int k = i * 3;
  mat2 lay = mat2(uPalm[i].xy, uPalm[i].zw);
  vec2 p = q - uJ[k + 2];
  float wide = i == 0 ? uHands.z : uHands.w;
  vec4 f1 = uHand[k], f2 = uHand[k + 1], tip = uHand[k + 2];
  float d = seg(p, lay * ${v2([HAND.palm[0] - HAND.palm[2] + HAND.palm[3], HAND.palm[1]])}, lay * ${v2([HAND.palm[0] + HAND.palm[2] - HAND.palm[3], HAND.palm[1]])}, ${n(HAND.palm[3])} * wide, ${n(HAND.palm[3])} * wide);
  vec2 knuckle = lay * f1.xy;
  float fingers = min(seg(p, lay * ${v2(HAND.fingers[0])}, knuckle, ${n(HAND.fingers[0][2])} * wide, f1.z * wide), seg(p, knuckle, lay * f2.xy, f1.z * wide, f2.z * wide));
  d = melt(d, fingers, 0.09 * uArm.w);
  // The thumb joins with less of a web, so the gap between it and the fingers stays a gap.
  return melt(d, seg(p, lay * ${v2(HAND.thumb[0])}, lay * tip.xy, ${n(HAND.thumb[0][2])} * wide, tip.z * wide), tip.w * uArm.w);
}
// The forearm and hand of one arm. With hand true, only the hand.
float lowerAt(vec2 q, int i, bool hand) {
  float h = handAt(q, i);
  if (hand) return h;
  int k = i * 3;
  float t;
  float d = length(off(q, uJ[k + 1], uJ[k + 2], t));
  return melt(d - taper(uArm.y, uArm.z, t), h, 0.012);
}
// Its upper arm, and how far the two melt into each other here.
vec2 upperAt(vec2 q, int i) {
  int k = i * 3;
  float t, s;
  vec2 u = off(q, uJ[k], uJ[k + 1], t), v = off(q, uJ[k + 1], uJ[k + 2], s);
  return vec2(length(u) - taper(uArm.x, uArm.y, t), bend(alike(u, v), ${n(BENDS.elbow)}));
}
float legAt(vec2 q, int i) {
  int k = 6 + i * 3;
  float t, s, r, len = uEnds.y;
  // The foot, in foot lengths from the ankle: the way it points, and down (render/body.ts FOOT).
  vec2 toe = (i == 0 ? uToe.xy : uToe.zw) * len, way = vec2(i == 0 ? uWay.x : uWay.y, 1.0);
  vec2 out_ = way * vec2(toe.x, -toe.y), down = way * vec2(toe.y, toe.x), ankle = uJ[k + 2];
  vec2 u = off(q, uJ[k], uJ[k + 1], t), v = off(q, uJ[k + 1], ankle, s), w = off(q, ankle, ankle + out_ * ${n(FOOT.heel[0])} + down * ${n(FOOT.heel[1])}, r);
  float thigh = length(u) - taper(uLeg.x, uLeg.y, t), shin = length(v) - shinWide(s), heel = length(w) - taper(uLeg.w, ${n(FOOT.heel[2])} * len, r);
  float d = min(melt(thigh, shin, bend(alike(u, v), ${n(BENDS.knee)})), melt(shin, heel, bend(alike(v, w), ${n(BENDS.ankle)})));
  // The front of the foot lies flat and melts into the heel and the shin.
  return melt(d, seg(q, ankle + out_ * ${n(FOOT.ball[0])} + down * ${n(FOOT.sole - FOOT.ball[1])}, ankle + out_ * ${n(FOOT.toes[0])} + down * ${n(FOOT.sole - FOOT.toes[1])}, ${n(FOOT.ball[1])} * len, ${n(FOOT.toes[1])} * len), 0.06);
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
  vec2 t = (s - vec2(0.0, uFrame.x)) / vec2(s.x < 0.0 ? uSlope.x : uSlope.y, uFrame.y);
  float d = melt(neck, (length(t) - 1.0) * uFrame.y, 0.07);
  // The trunk in one line from the chest to the hips. Its flat underside is the top of the notch the legs part at.
  vec3 row = rowAt(q.y);
  d = melt(d, ended(abs(q.x - row.x) - row.y, q.y), 0.09);
  // An arm joins the shoulder with hardly a web, so it leaves a clean gap beside the body. The legs
  // stay apart from each other, and in the middle they join the hips with hardly a crease, so the
  // notch between them keeps its corners.
  // The two sides in a loop, so each limb is compiled once (see uOne).
  vec2 u[2];
  float f[2], legs = 1e5;
  for (int i = 0; i < 2 * uOne; i++) {
    u[i] = upperAt(q, i);
    f[i] = lowerAt(q, i, false);
    legs = min(legs, legAt(q, i));
  }
  float u0 = u[0].x, u1 = u[1].x, f0 = f[0], f1 = f[1];
  // A forearm that has come in front crosses the slit between the arm and the chest, and what was
  // left of the slit above it showed as a speck. So a narrow slit closes as the hand comes forward;
  // a wide one, with the elbow well out, stays open. Close in, where the figure melts away below
  // the shoulders, the top of each slit would show as a dark spike in what is left: it closes too.
  // That wide join is only for an arm that hangs: raised (a wave, a cheer) it would fill the armpit
  // with a web, so there the arm leaves the shoulder with its own round cap.
  // Under a raised arm the side of the chest comes up with it, in one soft curve.
  float bust = 1.0 - uFrame.z;
  vec2 hang = vec2(hangs(0), hangs(1)), web = mix(mix(mix(vec2(0.02), vec2(0.07), uHands.xy), vec2(0.16), bust * hang), vec2(${n(ARMPIT)}), uSlope.zw);
  float edge = melt(melt(d, u0, web.x), u1, web.y);
  edge = melt(melt(edge, f0, max(0.02, u[0].y)), f1, max(0.02, u[1].y));
  float lit = melt(melt(d, melt(u0, f0, u[0].y), joinAt(q, 0)), melt(u1, f1, u[1].y), joinAt(q, 1));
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
// An arm that has come in front starts at the elbow, where it is still one with its upper arm. So how far a
// place is from the forearm and hand (.x) is not how far in it is (.y): round the elbow the whole arm is
// measured for that, or the forearm's round end would have an edge across the arm.
vec2 armAt(vec2 q, int i, bool hand) {
  float d = lowerAt(q, i, hand);
  if (hand) return vec2(d);
  vec2 u = upperAt(q, i);
  return vec2(d, mix(melt(d, u.x, u.y), d, smoothstep(1.1, 2.4, length(q - uJ[i * 3 + 1]) / uArm.y)));
}
vec4 lowerSlopes(vec2 q, int i, bool hand, float e, float w) {
  vec4 g = vec4(0.0);
  int n = uMat.x > 0.0 ? 8 : 4;
  for (int k = 0; k < n * uOne; k++) {
    float step_ = k < 4 ? e : w;
    vec2 o = nearby(k - k / 4 * 4, step_);
    vec2 v = o / step_ * armAt(q + o, i, hand).y;
    if (k < 4) g.xy += v;
    else g.zw += v;
  }
  return g;
}
// </flat>

// Close in, the figure melts away below the shoulders, sooner at the sides, so what is left is a
// bust and not a pair of arms cut short. From further back it does not: the whole of it shows.
float goneAt(vec2 q) {
  float x = q.x - uBody.z, gone = smoothstep(0.22, 0.45, q.y - uBody.w + 0.9 * x * x);
  return mix(gone, step(0.4, gone), uSharp) * (1.0 - uFrame.z);
}

float cover(float d) {
  return clamp(0.5 - d * uBlock.z * (1.0 + 9.0 * uSharp), 0.0, 1.0);
}
// How fast a distance grows from pixel to pixel. Where parts melt into each other it is less than it says it
// is, and a line that goes by it was twice as wide there: round a shoulder most of all.
float growing(float d) {
  return length(vec2(dFdx(d), dFdy(d))) * uBlock.z;
}

// The pool under the feet, at a place measured in its own half widths: soft, or flat with an edge.
float poolAt(vec2 g) {
  float pool = exp(-dot(g, g) * 1.5);
  return mix(pool, smoothstep(0.36, 0.42, pool), uNebula.w) * uFloor.a * uFrame.z * (1.0 - 0.45 * uGround.w);
}

// One thing laid over what is there so far. Colours are straight; "acc" is premultiplied.
vec4 over(vec4 acc, vec3 col, float a) {
  return vec4(col * a, a) + acc * (1.0 - a);
}

// <flat>
// A soft part of the figure laid over what is there: it clears what is behind it first, so a
// see-through look never shows one part of itself through another.
// "d" is where it ends, "inside" how far in from its outline a place is, and "lit" how far in the light takes
// it to be (all the same, for most parts).
// "rounded" is 1 for most of it and falls to 0 along the middle of a thin part (see main).
vec4 soft(vec4 acc, vec2 q, float d, float inside, float lit, vec2 slope, float fade, float rounded) {
  vec2 out2 = normalize(slope + vec2(0.000001));
  // A soft slab: it turns away from the viewer only close to its outline. A mirror needs more of a
  // curve to show anything, so chrome turns sooner.
  // A cartoon's shade is a wide band down one side of it.
  float deep = max(uMat.x, uNebula.w), turn = clamp(-lit / mix(0.042, 0.1, deep), 0.0, 1.0);
  // A mirror shows every crease, so chrome eases into its flat middle; the others keep the crisper turn.
  float facing = mix(sqrt(turn), sin(1.5708 * turn), uMat.x), depth = -inside;
  float lean = sqrt(max(1.0 - facing * facing, 0.0)) * rounded;
  // Gentler than a true bevel, so soft light never draws a hard ledge along the shoulders.
  float tilt = mix(0.55, 0.8, deep);
  vec3 n = normalize(vec3(out2.x * lean * tilt, -out2.y * lean * tilt, facing + 0.3 * (1.0 - uNebula.w)));
  if (uMat.z > 0.0) {
    // A line goes by the outline alone, and is as wide as on the body that is turned (ROUND_PARTS).
    float w = lineWide(q);
    d -= lineOut(q);
    depth = w + (0.5 - clamp((w + inside - lineOut(q)) * uBlock.z, 0.0, 1.0)) * lineSoft();
    facing = 1.0;
  }
  float through;
  vec4 c = paint(q, facing, n, 0.0, depth, through);
  float shape = c.a * cover(d) * fade;
  if (uCut > 0.5) return vec4(0.0, 0.0, 0.0, max(acc.a, shape));
  return acc * (1.0 - shape) + vec4(c.rgb, 1.0) * (shape * through);
}
// 1 on most of a part, and nothing along its middle, where its two sides meet and the slope turns over: flat
// colour showed that as a row of dots down a forearm, and a mirror as a crease.
float roundedBy(vec4 slopes, float e, float w) {
  float r = mix(1.0, clamp(0.7 * length(slopes.xy) / e, 0.0, 1.0), uNebula.w);
  return uMat.x > 0.0 ? mix(r, clamp(length(slopes.zw) / (2.0 * w), 0.0, 1.0), uMat.x) : r;
}
// </flat>

void main() {
  vec2 q = blockAt(gl_FragCoord.xy);
  float fade = 1.0 - goneAt(q);
  float here = smoothstep(0.0, 0.75, uPresence);
  // Measured over a wide step, so the slope is smooth where the parts melt together. Flat colour ends in
  // one line down a limb and across a hand, so it takes a wider one.
  float e = mix(0.018, 0.032, uNebula.w);
  // A mirror shows a crease down the middle of a thin limb, where its two sides meet before either
  // has turned to face the viewer. Measured over a step wider than a limb, the slope fades to
  // nothing along that middle, so chrome turns through facing the viewer the way a round arm does.
  // Only chrome pays for the extra measuring.
  const float W = 0.06;
  vec4 acc = vec4(0.0);

#if FRONT == 0
  {
    vec3 at = figureArmsAt(q);
    float d = at.x / clamp(growing(at.x), 0.4, 1.5);
    // The top of the neck is behind the jaw. It fades out there, so it never shows through a head
    // that is still arriving or has a soft outline. A hand held up beside the head is behind
    // nothing: where an arm is the nearest part of the figure, nothing fades.
    float arms = at.z;
    float tucked = max(smoothstep(uBody.y + 0.02, uBody.y + 0.1, q.y), 1.0 - smoothstep(0.0, 0.03, arms - at.x));
    if (uCut < 0.5) {
      if (uFloor.a > 0.0 && uFrame.z > 0.01) {
        // The pool of light (or shadow) under the feet. It tightens as the feet leave the ground.
        vec2 g = (q - uGround.xy) / vec2(uGround.z * (1.0 - 0.3 * uGround.w), 0.055 * (1.0 - 0.3 * uGround.w));
        acc = over(acc, uFloor.rgb, poolAt(g) * here);
      }
    }
    if (d < 2.0 / uBlock.z + lineOut(q)) {
      vec4 slopes = figureSlopes(q, e, W);
      acc = soft(acc, q, d, d, at.y, slopes.xy, fade * tucked, roundedBy(slopes, e, W));
    }
  }
#else
  {
    if (uCut > 1.5) {
      // The soft shadow a hand in front throws on what is behind it, down and away from the light.
      vec2 qs = q - vec2(0.012, 0.017);
      float shade = 0.0;
      // For each arm the forearm, where it has come forward, and the hand on its own while it holds
      // something. One loop, so the arm is compiled once for all four (see uOne).
      for (int j = 0; j < 4 * uOne; j++) {
        int i = j / 2;
        bool hand = j % 2 == 1;
        float w = hand ? step(float(i) + 0.5, uEnds.z) : i == 0 ? uHands.x : uHands.y;
        // None at the elbow, where the arm is not in front of anything yet.
        float t;
        off(qs, uJ[i * 3 + 1], uJ[i * 3 + 2], t);
        if (w > 0.004) shade = max(shade, w * exp(-max(lowerAt(qs, i, hand), 0.0) / ${n(THROWN.far)}) * (hand ? 1.0 : smoothstep(0.05, 0.6, t)));
      }
      outColour = vec4(0.0, 0.0, 0.0, ${n(THROWN.dark)} * shade * fade * here * uOpacity);
      return;
    }
    // In front of the head, and of what is held. Each arm in turn: the hand on its own while it
    // holds something and the arm is not yet forward, then the forearm with its hand once it has
    // come forward.
    // One loop and one soft(), so the arm and its light are compiled once for all of them.
    for (int j = 0; j < 4 * uOne; j++) {
      int i = j / 2;
      bool hand = j % 2 == 0;
      float w = i == 0 ? uHands.x : uHands.y;
      if (hand ? !(uEnds.z > float(i) + 0.5 && w < 0.996) : !(w > 0.004)) continue;
      vec2 at = armAt(q, i, hand);
      float d = at.x / clamp(growing(at.x), 0.4, 1.5);
      if (d < 2.0 / uBlock.z + lineOut(q)) {
        vec4 slopes = lowerSlopes(q, i, hand, e, W);
        acc = soft(acc, q, d, at.y / clamp(growing(at.y), 0.4, 1.5), at.y, slopes.xy, hand ? fade : fade * w, roundedBy(slopes, e, W));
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
// and that place is lit and painted exactly as the flat figure is, with the same paint().

const ROUND_PARTS = /* glsl */ `
uniform float uJz[16];    // how far each joint is towards the viewer
uniform vec3 uAcross[2];  // the way across each hand to its thumb, left hand then right (render/body.ts thumbWay)
uniform vec2 uFeet[2];    // which way each foot points: to the right, and towards the viewer
uniform vec4 uSpin;       // the cosine and sine of the turn, the x it turns about, 1 to draw only the hands that have come in front
uniform vec4 uDepth;      // half the depth of the chest, the waist, the hips and the slope to the shoulders
float thinner = 0.0;      // how much of a line round it is inside its outline (0 where it has none)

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
// The way to p from the line a to b, and how far along it the nearest point is (0 at a … 1 at b).
vec3 off(vec3 p, vec3 a, vec3 b, out float t) {
  vec3 ab = b - a;
  t = clamp(dot(p - a, ab) / max(dot(ab, ab), 0.000001), 0.0, 1.0);
  return p - a - ab * t;
}
float alike(vec3 u, vec3 v) {
  return dot(u, v) / max(length(u) * length(v), 0.000001);
}
// A limb: from a to b, ra thick at a and rb thick at b.
float limb(vec3 p, vec3 a, vec3 b, float ra, float rb) {
  float t;
  float d = length(off(p, a, b, t));
  return d - mix(ra, rb, t);
}
// An oval in three dimensions, close to a true distance near its surface.
float egg(vec3 p, vec3 r) {
  float k0 = length(p / r);
  float k1 = length(p / (r * r));
  return k0 < 0.0001 ? -min(r.x, min(r.y, r.z)) : k0 * (k0 - 1.0) / k1;
}
// The trunk as one surface: at every height an oval as wide and as deep as it is there. Built from
// parts (a slab, an egg, a slab) its slope jumped where they met, and a shiny look showed every join
// as a band across the body.
float trunk(vec3 p) {
  vec3 row = rowAt(p.y);
  vec2 r = vec2(row.y, row.z < 1.0 ? mix(uDepth.x, uDepth.y, row.z) : mix(uDepth.y, uDepth.z, row.z - 1.0));
  return ended((length(vec2(p.x - row.x, p.z) / r) - 1.0) * min(r.x, r.y), p.y);
}

// A hand, as handAt draws it, given a little thickness: the palm, the fingers and the thumb lie in one
// plane, that runs from the wrist to where it grips.
float roundHand(vec3 p, int i) {
  int k = i * 3;
  vec3 w = jointAt(k + 2), u = normalize(jointAt(${J.handL} + i) - w);
  // Thinner front to back than across: a mitten, not a ball.
  vec3 h = vec3(dot(p - w, u), dot(p - w, uAcross[i]), dot(p - w, cross(u, uAcross[i])) * ${n(HAND.flat)}) / uArm.w;
  float d = egg(h - vec3(${v2(HAND.palm)}, 0.0), vec3(${v2(HAND.palm.slice(2))}, 0.229));
  vec4 f1 = uHand[k], f2 = uHand[k + 1], tip = uHand[k + 2];
  const vec3 FLAT = vec3(1.0, 1.0, 0.0);
  d = melt(d, min(limb(h, vec3(${v2(HAND.fingers[0])}, 0.0), f1.xyz * FLAT, ${n(HAND.fingers[0][2])}, f1.z), limb(h, f1.xyz * FLAT, f2.xyz * FLAT, f1.z, f2.z)), 0.09);
  d = melt(d, limb(h, vec3(${v2(HAND.thumb[0])}, 0.0), tip.xyz * FLAT, ${n(HAND.thumb[0][2])}, tip.z), tip.w);
  // Squashed front to back, so a step this long can't pass through it. What a line takes of it stays whole.
  return (d * uArm.w + thinner) * ${n(0.99 / HAND.flat)} - thinner;
}

// The whole figure as a solid: how far p is from its surface (.x), from its nearest arm (.y) and by
// roundHand's short measure from its nearest hand (.z). Or only the arms that have come in front of the
// body: .y is then how much nearer the forearm is than the upper arm.
vec3 roundAt(vec3 p, float lit, bool hands) {
  float d = 1e5;
  if (!hands) {
    // The neck, from under the jaw to the middle of the shoulders, then the slope out to them. Its
    // top is where the head's own neck is, as the viewer sees it (uBody.xy), turned into the body's
    // space, so the head sits on it however both have turned.
    float seen = uBody.x - uSpin.z;
    vec3 top = vec3(uSpin.z + uSpin.x * seen, uBody.y, uSpin.y * seen);
    float neck = limb(p, top, vec3(uBody.z, uBody.w + 0.12, 0.0), uEnds.x - 0.014, uEnds.x + 0.02);
    d = melt(neck, egg(p - vec3(uBody.z, uBody.w + uFrame.x, 0.0), vec3(p.x < uBody.z ? uSlope.x : uSlope.y, uFrame.y, uDepth.w)), 0.07);
    d = melt(d, trunk(p), 0.09);
  }
  float arms = 1e5, legs = 1e5, palms = 1e5, ahead = 0.0, fore[2], join[2];
  // The two sides in a loop, so each limb is compiled once (see uOne).
  for (int i = 0; i < 2 * uOne; i++) {
    int k = i * 3;
    // An arm that has come forward, and a hand that holds something, go over what is drawn already. What is
    // held in both hands has only the hands themselves in front of it (renderer.ts).
    bool on = !hands || (i == 0 ? uHands.x : uHands.y) > 0.004;
    if (on || uEnds.z > float(i) + 0.5) {
      vec3 sh = jointAt(k), el = jointAt(k + 1), wr = jointAt(k + 2);
      float t, s;
      vec3 v = off(p, el, wr, s);
      float palm = roundHand(p, i), a = on ? melt(length(v) - taper(uArm.y, uArm.z, s), palm, 0.04) : palm;
      palms = min(palms, palm);
      vec3 u = off(p, sh, el, t);
      // The elbow is one smooth turn, not two tubes meeting.
      float upper = length(u) - taper(uArm.x, uArm.y, t), own = bend(alike(u, v), ${n(BENDS.elbow)});
      if (!hands) {
        // The upper arm leaves the shoulder in one round cap: melted in more at the shoulder, and
        // less on the way to the elbow, so there is no crease round the cap and no web in the pit.
        // For the light (lit = 1) the two are one mass further down: an arm against the chest is
        // not shaded as a ring round the shoulder seen from the side, as on the flat figure.
        float cap = 1.0 - smoothstep(0.05, mix(0.18, 0.3, lit), length(p - sh));
        d = melt(d, upper, mix(0.03, mix(0.075, 0.13, lit), cap));
        // A forearm that lies against the trunk melts into it a little more than on the flat figure: seen
        // from the side, a hard crease there read as a seam. A hand never does, or it would grow a web.
        fore[i] = a;
        join[i] = mix(own, max(own, 0.035), smoothstep(0.0, 0.03, upper - d) * smoothstep(0.0, 0.03, palm - a));
      }
      float nearer = upper - a;
      a = melt(a, upper, own);
      if (a < arms) ahead = nearer;
      arms = min(arms, a);
    }
    if (!hands) {
      int m = 6 + i * 3;
      vec3 hip = jointAt(m), knee = jointAt(m + 1), ankle = jointAt(m + 2);
      // The foot points forward and turns out, or in under the other leg (render/body.ts FOOT).
      float len = uEnds.y, t, s, r;
      vec2 toe = (i == 0 ? uToe.xy : uToe.zw) * len;
      vec3 way = vec3(uFeet[i], 0.0).xzy, out_ = way * toe.x - vec3(0.0, toe.y, 0.0), down = way * toe.y + vec3(0.0, toe.x, 0.0);
      // The thigh, the shin with its calf and the heel, eased into each other at the knee and the ankle.
      vec3 u = off(p, hip, knee, t), v = off(p, knee, ankle, s), w = off(p, ankle, ankle + out_ * ${n(FOOT.heel[0])} + down * ${n(FOOT.heel[1])}, r);
      float thigh = length(u) - taper(uLeg.x, uLeg.y, t), shin = length(v) - shinWide(s), heel = length(w) - taper(uLeg.w, ${n(FOOT.heel[2])} * len, r);
      float leg = min(melt(thigh, shin, bend(alike(u, v), ${n(BENDS.knee)})), melt(shin, heel, bend(alike(v, w), ${n(BENDS.ankle)})));
      vec3 ball = ankle + out_ * ${n(FOOT.ball[0])} + down * ${n(FOOT.sole - FOOT.ball[1])};
      vec3 toes = ankle + out_ * ${n(FOOT.toes[0])} + down * ${n(FOOT.sole - FOOT.toes[1])};
      legs = min(legs, melt(leg, limb(p, ball, toes, ${n(FOOT.ball[1])} * len, ${n(FOOT.toes[1])} * len), 0.06));
    }
  }
  if (hands) return vec3(arms, ahead, palms);
  // The legs before the hands that hang beside them, with a sharper corner where they part.
  d = melt(d, legs, mix(0.03, 0.07, smoothstep(0.04, 0.14, abs(p.x - uTorso[2].x))));
  d = melt(melt(d, fore[0], join[0]), fore[1], join[1]);
  return vec3(d, arms, palms);
}
// How far that place is from the surface in full, beside a hand as well.
float inFull(vec3 f) {
  return f.x / mix(${n(0.99 / HAND.flat)}, 1.0, smoothstep(0.0, 0.012, f.z - f.x));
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
  float t = 0.0, near = 1e5, nearT = 0.0, beside = 1e5, besideT = 0.0;
  bool hit = false;
  // A look with a line is thinner by what is inside of it, and the line then goes round that. How far off a ray
  // passes is how far its pixel is from the outline, so the line is as wide on a finger as on the
  // chest: the way a surface faces can't tell that, because a thin limb turns away in less room.
  // The nearest it came to a part it then went past, on its way to what is behind, is kept too: an
  // arm in front of the chest has a line round it.
  bool lined = uMat.z > 0.0;
  // Beside a hand that is measured in full (see roundHand), or its line would be twice as wide.
  float line = lined ? lineWide(q) : 0.0, last = 1e5, lastT = 0.0, past = 1e5, pastT = 0.0, off = 1e5, lastOff = 0.0, pastOff = 1e5;
  thinner = line - lineOut(q);
  for (int k = 0; k < 72 * uOne; k++) {
    vec3 f = roundAt(ro + rd * t, 0.0, hands) + thinner;
    float d = f.x, full = lined ? inFull(f) : d;
    if (lined && d > last && last < past) {
      past = last;
      pastT = lastT;
      pastOff = lastOff;
    }
    last = d;
    lastT = t;
    lastOff = full;
    if (d < near) {
      near = d;
      nearT = t;
      off = full;
    }
    if (f.y < beside) {
      beside = f.y;
      besideT = t;
    }
    if (d < 0.2 * px) {
      hit = true;
      break;
    }
    t += max(d, 0.4 * px);
    if (t > 2.0 * FROM) break;
  }

  near = off;
  past = pastOff;
  // Where that distance grows slowly the line's outer edge would be a blur.
  float grows = clamp(growing(near), 0.2, 1.0);

  vec4 acc = vec4(0.0);
  if (!hands && uCut < 0.5 && uFloor.a > 0.0 && uFrame.z > 0.01) {
    vec2 gq = (q - uGround.xy) / vec2(uGround.z * (1.0 - 0.3 * uGround.w), 0.055 * (1.0 - 0.3 * uGround.w));
    acc = over(acc, uFloor.rgb, poolAt(gq) * here);
  }
  if (hit || near < line + 1.5 * px) {
    float at = hit ? t : nearT;
    vec3 p = ro + rd * at;
    // The surface's slope, from four samples round it, then the point itself and three places behind
    // it, all in one loop: each place the figure is written out is a whole copy of it for the shader
    // compiler, so it is written out twice in all (here and the march), not eight times.
    vec3 g = vec3(0.0);
    vec3 two = vec3(0.0);
    float behind = 1.0, close = 0.0;
    // A look that is only light or only a line is told by its edges: only what is close behind counts.
    float solid = 1.0 - max(uMat.y, min(uMat.z, 1.0));
    // Flat colour ends in one line down a limb, so that is taken from further round.
    float wide = mix(0.006, 0.022, uNebula.w);
    // Where a leg bends towards you it is nearly a corner, and its light changed there within a few pixels, as if it
    // wore boots. At a knee and an ankle it is taken from further round as well.
    float knees = min(length(p - jointAt(7)), length(p - jointAt(10))), ankles = min(length(p - jointAt(8)), length(p - jointAt(11)));
    wide = max(wide, max(0.055 * (1.0 - smoothstep(0.08, 0.24, knees)), 0.03 * (1.0 - smoothstep(0.06, 0.13, ankles))));
    for (int k = 0; k < 8 * uOne; k++) {
      vec3 e = vec3(k == 0 || k == 3, k != 0 && k != 2, k > 1) * 2.0 - 1.0;
      vec3 at_ = k < 4 ? p + e * wide : k == 4 ? p : p + rd * (0.09 + 0.17 * solid * float(k - 5));
      vec3 f = roundAt(at_, k < 4 ? 1.0 : 0.0, hands && (k < 5 || solid < 0.5));
      if (k < 4) g += e * f.x;
      else if (k == 4) two = f;
      else behind = min(behind, f.x);
      if (k == 5) close = inFull(f);
    }
    vec3 v = toView(normalize(g + vec3(0.0, 0.0, 0.000001)));
    // paint() takes +y up, as the viewer sees it.
    vec3 nv = vec3(v.x, -v.y, v.z);
    // A soft slab, like the flat figure: it turns away from the viewer close to its outline.
    float facing = clamp(nv.z * 1.3, 0.0, 1.0);
    // At the outline a thin limb turns away within less than a pixel: the light and the dark there
    // are taken as the pixel sees them, all at once, or they break up into dots.
    facing = min(sqrt(facing * facing + 10.0 * px * solid), 1.0);
    // Where there is more of the body behind (an arm against the chest seen from the side, two hands
    // that clap well in front of it), this is an edge inside the figure, not its outline: it stays
    // solid, and only a little darker, instead of fading to show the stage through as a ring.
    float inside = hit ? 1.0 - smoothstep(-0.01, 0.01, behind) : 0.0;
    facing = max(facing, 0.75 * inside);
    // The top of the neck is behind the jaw: it fades there, unless an arm is the nearest part.
    float tucked = max(smoothstep(uBody.y + 0.02, uBody.y + 0.1, p.y), 1.0 - smoothstep(0.0, 0.03, two.y - two.x));
    // The upper arm is only there for the elbow's sake (see armAt).
    if (hands) tucked = smoothstep(-0.02, 0.0, two.y);
    // How far in from the outline it is, for the light along the edge: on something round, that is told by
    // how the surface faces and by how round it is there, which the place just behind it tells.
    float round_ = min((0.0081 - close * close) / max(2.0 * (close + 0.09 * nv.z), 0.0001), 1.0);
    float depth = hit ? mix(round_ * (1.0 - sqrt(max(1.0 - nv.z * nv.z, 0.0))), 1.0, inside) : 0.0;
    if (lined) {
      // 1 on the line, round the figure or round a part in front of another, and 0 on what it goes round.
      float by = hit ? past : near;
      float on = clamp(by / px, 0.0, 1.0) * (hit ? clamp((line - by) / px + 0.5, 0.0, 1.0) * smoothstep(0.02, 0.09, at - pastT) : 1.0);
      depth = line + (0.5 - on) * lineSoft();
      facing = 1.0;
    }
    float through;
    vec4 c = paint(q, facing, nv, 0.0, depth, through);
    // An arm in front of the body has the body's own colour, place for place. A soft shadow on what
    // is behind it shows where it is, the same as on the flat figure.
    float shadow = hands || lined ? 0.0 : exp(-max(beside, 0.0) / ${n(THROWN.far)}) * smoothstep(0.03, 0.12, at - besideT) * smoothstep(0.01, 0.05, two.y);
    // In flat colour it is flat as well.
    shadow = mix(shadow, 1.5 * step(0.5, shadow), uNebula.w);
    c.rgb *= 1.0 - ${n(THROWN.dark)} * shadow;
    float shape = mix(c.a, smoothstep(0.0, 0.75, uPresence), inside) * (hit ? 1.0 : lined ? cover((near - line) / grows) : cover(near)) * fade * tucked;
    // As soft() lays a part of the flat figure down: what is behind it goes first, so a see-through
    // look shows the page through the figure and never one part of the figure through another.
    if (uCut > 0.5) acc = vec4(0.0, 0.0, 0.0, shape);
    else acc = acc * (1.0 - shape) + vec4(c.rgb, 1.0) * (shape * through);
  }
  outColour = acc * uOpacity;
}
`;

/**
 * The round body's program: what it shares with the flat figure (everything of BODY_FRAGMENT before
 * its main, less what is between "// <flat>" and "// </flat>") and the solid that is turned all the
 * way round.
 */
export function roundFragment(): string {
  return BODY_FRAGMENT.slice(0, BODY_FRAGMENT.indexOf("void main() {")).replace(/\/\/ <flat>[^]*?\/\/ <\/flat>\n/g, "") + ROUND_PARTS;
}

/**
 * What hangs loose bends (render/loose.ts): not at all where it is held, and all the way at its loose
 * end, which is behind the body when that moves. A stiff thing has uHang at zero and stays as it is.
 */
const LOOSE = /* glsl */ `
uniform vec4 uHang;    // how loose a place is: so much for each of its x, y and z, from w on
uniform vec4 uTrail;   // where the loose end goes (x, y, z), and how far round (radians)
float looseAt(vec3 p) {
  float l = clamp(dot(uHang.xyz, p) + uHang.w, 0.0, 1.3);
  return 1.25 * l * l / (l + 0.25);
}
vec3 roundBy(vec3 p, float a) {
  float c = cos(a), s = sin(a);
  return vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x);
}
`;

/** The line round hair and what is worn, in the looks that are drawn by hand: which of its copies this is (byHand.ts INK_COPIES). */
const INK = /* glsl */ `
uniform vec4 uInk;     // how far to the side (x and y, in halves of the canvas; 0 for the thing itself), how uneven the line is, and which one this is
vec4 inkAt(vec4 at) {
  float a = float(gl_InstanceID) * 0.785398;
  return at + vec4(vec2(cos(a), sin(a)) * uInk.xy * (gl_InstanceID < 8 ? 1.0 : 0.5) * (1.0 - uInk.z * (0.5 + 0.5 * sin(a * 5.0 + uInk.w * 2.4))) * at.w, 0.0, 0.0);
}
`;

export const HEAD_VERTEX = /* glsl */ `#version 300 es
layout(location = 0) in vec3 aPlace;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in float aCover;   // hair only: 1 where there is hair, 0 where the skin shows
uniform mat4 uSee;    // head space to the canvas
uniform mat4 uTurn;   // head space to the viewer's space
${LOOSE}
${INK}
out vec3 vHead;
out vec3 vNormal;
out vec3 vSeen;
out float vCover;
void main() {
  vHead = aPlace;
  vCover = aCover;
  float loose = looseAt(aPlace);
  vec4 at = vec4(roundBy(aPlace, uTrail.w * loose) + uTrail.xyz * loose, 1.0);
  vec4 seen = uTurn * at;
  vSeen = seen.xyz;
  vNormal = mat3(uTurn) * roundBy(aNormal, uTrail.w * loose);
  gl_Position = inkAt(uSee * at);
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
uniform vec4 uFace;       // how much of the face shows, how open the mouth is, how much of a small light its eyes have, the light inside the head (src/buddy/states.ts)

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
    float soften = fwidth(vCover) * (1.0 - 0.9 * uSharp) + 0.0001;
    float there = smoothstep(0.5 - soften, 0.5 + soften, vCover);
    if (there < 0.004) discard;
    vec3 hair = uHair.rgb * (0.84 + 0.34 * clamp(dot(n, LIGHT_FROM), -0.2, 1.0));
    // A colour of its own has lighter streaks through it, thin at the crown and clearer in the lengths.
    float at = atan(vHead.x, vHead.z + 0.05);
    float strand = sin(at * 15.0 + 0.9 * sin(vHead.y * 6.0)) + sin(at * 37.0 - vHead.y * 3.0);
    hair = mix(hair, hair * 1.12 + 0.1, smoothstep(0.35, 1.7, strand) * smoothstep(0.5, -0.2, vHead.y) * smoothstep(0.7, 0.9, uHair.a));
    if (uNebula.w > 0.0) {
      // Drawn by hand: light in two flat steps, as on the body.
      float lit = flatLight(dot(n, LIGHT_FROM));
      hair = uBlock.w > 0.0 ? pencil(uHair.rgb, q, max(${n(STROKE[0])}, ${n(STROKE[1])} / uBlock.z), lit, uCloud, uFeel.x > 0.5) : uHair.rgb * (0.66 + 0.34 * lit);
    }
    col = mix(col, hair, uHair.a);
    a *= there;
    if (uCut > 0.5) {
      // Only that it is there: what clears what is behind it, or (over 2) the line round it, which is
      // drawn many times over itself.
      a = uCut > 2.0 ? pow(a, 12.0) : a;
      outColour = vec4(uRim.rgb * a, a);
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
  // In big squares lashes would be specks.
  if (uPart.y > 0.5 && uSharp < 0.5) {
    dl = min(dl, lashAt(pl, -1.0, uLids.x));
    dr = min(dr, lashAt(pr, 1.0, uLids.y));
  }
  float d = min(dl, dr);
  // How wide a big square is on the face, and nothing where the look has none.
  float square = uSharp * fwidth(vHead.x);
  vec2 pe = dl < dr ? pl : pr;
  // The mouth rides with the eyes, a little less far. Off, it is far enough away to change nothing.
  float dm = uPart.w > 0.5 ? mouthAt(vHead.xy - vec2(0.0, uEyeShape.y - 0.135) - gaze * 0.8, uLids.z, uFace.y) : 1e4;
  float front = smoothstep(0.0, 0.14, vHead.z) * uFace.x;
  float blur = (1.0 - uPresence) * 0.03;
  float aa = fwidth(d) * mix(0.75, 0.05, uSharp) + 0.00002 + blur;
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
  // Eyes in ink have a small light in them, towards where the light comes from.
  float w = uEyeShape.z * uEye.z;
  eye = mix(eye, vec3(1.0), uFace.z * (1.0 - smoothstep(-aa, aa, length(pe - vec2(-0.28, 0.42) * vec2(w, uEyeShape.w * uEye.z)) - max(0.3 * w, 0.56 * square))));
  col = mix(col, eye, core * uEyeCol.a);
  // The mouth, in the same light as the eyes.
  float am = fwidth(dm) * mix(0.75, 0.05, uSharp) + 0.00002 + blur;
  // A line thinner than a square is as wide as one.
  dm -= 0.42 * square;
  float mouth = (1.0 - smoothstep(-am, am, dm)) * front;
  col = mix(col, uEyeCol.rgb, mouth * uEyeCol.a);
  core = max(core, mouth);
  // A see-through head keeps its eyes, and the light around them.
  through = max(through, max(core * uEyeCol.a, min(halo * 0.8, 0.8)));

  outColour = vec4(col, 1.0) * (a * through);
}
`;

/** The words on its card (writing.ts): a picture with four corners, laid over what is drawn. */
export const WORDS_VERTEX = /* glsl */ `#version 300 es
uniform vec4 uPlace;   // the upper left corner, in px from the top left of the canvas, and the canvas
uniform vec4 uWay;     // from there to the upper right corner, and to the lower left one
out vec2 vAt;
void main() {
  vAt = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  vec2 p = (uPlace.xy + vAt.x * uWay.xy + vAt.y * uWay.zw) / uPlace.zw;
  gl_Position = vec4(p.x * 2.0 - 1.0, 1.0 - p.y * 2.0, 0.0, 1.0);
}
`;
export const WORDS_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uPic;
uniform float uShown;
in vec2 vAt;
out vec4 outColour;
void main() {
  outColour = texture(uPic, vAt) * uShown;
}
`;

/**
 * The pixel look: the picture was drawn small, a pixel for each square, and is laid out large here
 * (byHand.ts is the same for the processor). A square is all there or not at all, the empty ones
 * beside the figure make its line, and what is soft comes in steps.
 */
export const SQUARES_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uPic;
uniform vec4 uSquare;  // how wide a square is and how high the canvas is, in px; how many squares high the picture is; how far the Buddy has arrived
uniform vec3 uLine;
out vec4 outColour;
vec4 at(ivec2 p) {
  return texelFetch(uPic, clamp(p, ivec2(0), textureSize(uPic, 0) - 1), 0);
}
bool solid(ivec2 p) {
  return at(p).a > mix(fract(dot(vec2(p.x, int(uSquare.z) - 1 - p.y), vec2(0.7548777, 0.5698403))), 0.5, uSquare.w);
}
void main() {
  // Squares are counted from the top left, as on the processor.
  ivec2 p = ivec2(gl_FragCoord.x, uSquare.y - gl_FragCoord.y) / int(uSquare.x);
  p.y = int(uSquare.z) - 1 - p.y;
  vec4 c = at(p);
  if (solid(p)) outColour = vec4(c.rgb / max(c.a, 0.001), 1.0);
  else if (solid(p + ivec2(1, 0)) || solid(p - ivec2(1, 0)) || solid(p + ivec2(0, 1)) || solid(p - ivec2(0, 1))) outColour = vec4(uLine, 1.0);
  else outColour = c * floor(c.a * ${n(SOFT_STEPS)} + 0.5) / (${n(SOFT_STEPS)} * max(c.a, 0.001));
}
`;

export const WEAR_VERTEX = /* glsl */ `#version 300 es
layout(location = 0) in vec3 aPlace;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in float aSlot;   // what this part is made of (mesh.ts SLOT)
layout(location = 3) in float aThin;   // how thick the string or the wire is that this is on, 0 for anything else
uniform mat4 uSee;
uniform mat4 uTurn;
uniform float uCloud;
uniform vec4 uWire;    // how many px wide a string is at least, half of it (0: as it is); px to one unit of the mesh; two px of the canvas, across and down
uniform float uFloor;  // how high the floor is, for cloth that lies down there (loose.ts LYING)
${LOOSE}
${INK}
out vec3 vNormal;
out vec3 vSeen;
out float vSlot;
void main() {
  vSlot = aSlot;
  float loose = looseAt(aPlace);
  vec4 at = vec4(roundBy(aPlace, uTrail.w * loose) + uTrail.xyz * loose, 1.0);
  // Steam winds as it rises.
  if (int(aSlot + 0.5) == ${SLOT.mist}) at.x += 0.007 * sin(aPlace.y * 46.0 - uCloud * 1.9 + aPlace.x * 60.0);
  float left = max(uFloor - at.y, 0.0);
  at.x *= 1.0 - ${n(LYING.drawnIn)} * left;
  at.yz += vec2(left + ${n(LYING.high)} * min(left * 10.0, 1.0) * max(cos(at.x * ${n(LYING.across)}), 0.0), -${n(LYING.behind)} * left);
  vec4 seen = uTurn * at;
  vSeen = seen.xyz;
  vNormal = mat3(uTurn) * mix(roundBy(aNormal, uTrail.w * loose), vec3(0.0, 1.0, 0.0), min(left * 25.0, 1.0));
  gl_Position = inkAt(uSee * at);
  if (aThin > 0.0) gl_Position.xy += normalize(vNormal).xy * max(uWire.x - aThin * uWire.y, 0.0) * uWire.zw * gl_Position.w;
}
`;

export const WEAR_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
${CLOUD}
${BY_HAND}
uniform vec3 uWearCol[7];  // main, metal, dark, glow, snow, wood, leaf
uniform vec4 uRim;         // the look's rim colour, and how strongly the dark parts catch it
uniform vec4 uPiece;       // which half to draw: how much x and z count for a place to be in it (0 and 0: all of it), and how far off its middle is; how soon it melts away with the body close in (0 never, 1 as the body does)
uniform vec4 uLine;        // looks drawn by hand: the line's colour, and what this is (0 not one of them, 1 the line round a thing, 2 the thing in flat colour, 3 in pencil)
uniform vec2 uUnit;        // one block unit in px; 1 in big squares, where nothing is soft
uniform float uPresence;
uniform float uCloud;
in vec3 vNormal;
in vec3 vSeen;
in float vSlot;
out vec4 outColour;

void main() {
  // A thing that goes round the body or the head is drawn in two halves, one before it and one after.
  if (uPiece.x * vSeen.x + uPiece.y * (vSeen.z + uPiece.z) < 0.0) discard;
  int slot = int(vSlot + 0.5);
  vec3 n = normalize(vNormal);
  // Thin things (a brim, a crown) are seen from both sides: light whichever side is being looked at.
  bool within = dot(n, vSeen) > 0.0;
  if (within) n = -n;
  // Only the near side of a ball of cloud, steam or light: the far side would show through it twice.
  if (within && slot >= ${SLOT.cloud}) discard;
  // What is seen through, or is only light, has no line round it.
  bool clear = slot == ${SLOT.darkGlass} || slot == ${SLOT.clearGlass} || slot == ${SLOT.tint} || slot >= ${SLOT.cloudGlass};
  if (uLine.a == 1.0 && clear) discard;
  float facing = clamp(dot(n, normalize(-vSeen)), 0.0, 1.0);
  float lambert = clamp(dot(n, LIGHT_FROM), -0.3, 1.0);
  float shine = pow(max(dot(n, SHINE_FROM), 0.0), 30.0);
  float edge = pow(1.0 - facing, 2.5), lit = flatLight(lambert);
  if (uLine.a > 0.0) {
    lambert = lit * 0.95;
    shine = smoothstep(0.5, 0.56, shine);
    edge = clear ? edge : 0.0;
  }
  vec3 col;
  float a = 1.0;
  if (slot == ${SLOT.metal}) {
    // Metal: brighter towards its edge, with a highlight.
    col = uWearCol[1] * (0.6 + 0.4 * lambert) + vec3(0.3 * edge + 0.55 * shine);
  } else if (slot == ${SLOT.glow}) {
    // The parts that glow are not lit by anything.
    col = uWearCol[3] * (0.92 + 0.08 * sin(uCloud * 2.0));
  } else if (slot == ${SLOT.darkGlass}) {
    // Dark glass: the eyes still show through it, dimly.
    col = uWearCol[2] * 0.5 + vec3(0.4 * shine) + uRim.rgb * (0.35 * edge * uRim.a);
    a = 0.8;
  } else if (slot == ${SLOT.clearGlass}) {
    // Clear glass: only a sheen, and an edge. On a pale desktop that edge is grey, or a ball of it would be lost.
    col = mix(mix(vec3(0.4, 0.42, 0.48), vec3(1.0), uRim.a), vec3(1.0), shine);
    a = 0.07 + 0.5 * shine + mix(0.42, 0.12, uRim.a) * edge;
  } else if (slot == ${SLOT.tint}) {
    // Glass of the thing's own colour.
    col = uWearCol[0] * 0.8 + vec3(0.5 * shine);
    a = 0.46 + 0.3 * shine + 0.2 * edge;
  } else if (slot == ${SLOT.shine}) {
    // The thing's own colour, polished.
    col = uWearCol[0] * (0.66 + 0.4 * lambert) + uWearCol[0] * (0.25 * edge) + vec3(0.1 * edge + 0.62 * shine);
  } else if (slot == ${SLOT.dark}) {
    // The dark parts catch the rim light, so a black hat still has an outline on a black desktop.
    col = uWearCol[2] * (0.7 + 0.4 * lambert) + uRim.rgb * (0.55 * edge * uRim.a) + vec3(0.12 * shine);
  } else if (slot == ${SLOT.cloud} || slot == ${SLOT.cloudGlass}) {
    // A lens of its own, with the same cloud in it as the Buddy has. The way a ball faces is where
    // on its disc a place is.
    vec4 blend;
    vec3 cloud = cloudAt(vec2(n.x, -n.y) * 0.72, blend);
    if (slot == ${SLOT.cloud}) col = 1.0 - (1.0 - LENS_BLACK) * (1.0 - clamp(cloud * 1.25, 0.0, 1.0)) + vec3(0.6 * shine);
    else {
      col = mix(uWearCol[3], cloud, 0.55) + vec3(0.6 * shine);
      a = 0.4 + 0.5 * shine;
    }
  } else if (slot == ${SLOT.mist}) {
    col = uWearCol[3];
    a = 0.4 * facing * facing;
  } else if (slot == ${SLOT.halo}) {
    // Light in the air: brightest in the middle, nothing at its edge, and hardly there in daylight.
    col = uWearCol[3];
    a = pow(facing, 5.0) * (0.3 + 0.06 * sin(uCloud * 1.9)) * mix(0.4, 1.0, uRim.a);
  } else {
    // Cloth: soft light from the upper left, a little of its own colour at the edge where it turns
    // away, and the faintest sheen, so a hat reads as a round thing and not a flat patch. It is the
    // main colour, a deeper shade of it, or snow, wood or leaf.
    vec3 cloth = slot == ${SLOT.main} || (slot == ${SLOT.lined} && !within) ? uWearCol[0] : slot == ${SLOT.deep} || slot == ${SLOT.lined} ? uWearCol[0] * 0.6 : uWearCol[slot - ${SLOT.snow - 4}];
    col = cloth * (0.6 + 0.42 * lambert) + cloth * (0.3 * edge) + vec3(0.07 * shine + 0.05 * edge);
  }
  if (uLine.a == 3.0 && !clear) col = pencil(col, gl_FragCoord.xy * vec2(1.0, -1.0) / uUnit.x, max(${n(STROKE[0])}, ${n(STROKE[1])} / uUnit.x), lit, uCloud, uRim.a < 0.5);
  // Close in, what is on the body melts away with it below the shoulders (goneAt, above).
  float gone = smoothstep(0.22, 0.45, 0.9 * vSeen.x * vSeen.x - vSeen.y);
  a *= smoothstep(0.0, 0.75, uPresence) * max(1.0 - uPiece.w * mix(gone, step(0.4, gone), uUnit.y), 0.0);
  if (uLine.a == 1.0) {
    // Drawn many times over itself, and gone before the thing itself is, or the line would show
    // through what is left of it.
    col = uLine.rgb;
    a = pow(a, 12.0);
  }
  outColour = vec4(col * a, a);
}
`;
