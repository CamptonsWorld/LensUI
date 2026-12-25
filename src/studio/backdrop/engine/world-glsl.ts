/**
 * The shaders that draw a world as pixel art (docs/plans/splat-worlds.md).
 *
 * WORLD_VS / WORLD_FS put every disc into two pictures: what each pixel is (surface, tone, how much
 * of its light comes from lamps, material) and how far away it is. The depth buffer decides what is
 * in front, so nothing is ever sorted. COMPOSE_FS then colours that on the art's own grid, over the
 * look. ENLARGE_FS makes the finished art larger by whole pixels, for pictures and films.
 */
import { LAYER_GLSL } from "./glsl";
import { LAMPLIT_ROWS } from "./world-colours";
import { DISC, SURFACES, WORLD_LIMITS } from "./world-file";
import { GRASS_ROW, TREE_ROW } from "./world-weather";

const surface = (name: (typeof SURFACES)[number]) => SURFACES.indexOf(name);
const { parts, bursts, materials, lamps } = WORLD_LIMITS;
/** Rings on the water that can run at once. */
export const RINGS = 4;

export const WORLD_VS = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
layout(location = 0) in uvec4 aDisc;
uniform mat4 uView;
uniform vec3 uEye;
uniform vec3 uLow;
uniform vec3 uSize;
uniform float uLargest;
uniform vec2 uLens;               // one unit from the eye: its share of half the height, and its pixels
uniform vec4 uMat[${materials}];  // surface (+16 when soft), gain, glow, lamp group
uniform mat3x4 uPart[${parts}];     // what x, y and z become: a place times this is where it is now
uniform uvec2 uCarried;           // one bit for each part that goes with somebody who runs, swims or flies
uniform vec4 uBurst[${bursts}];   // seconds since it began (below 0: not now), speed, gravity, seconds it lasts
uniform mat3x4 uThrown[${bursts}]; // where it is thrown from, and which way
uniform float uWhole[${bursts}];  // 1 when discs that start together keep together
uniform vec3 uKey;                // where the Moon or the Sun stands
uniform vec2 uDay;                // its light, and light from all around
uniform vec2 uLamps;              // how bright each group of lamps is
uniform float uPhase;             // 0 to TAU over the loop
uniform float uBeat;              // the loop in lots of 20 seconds
uniform vec3 uFall;
uniform vec4 uDrift;
uniform vec4 uRise;               // smoke, steam, bubbles, sparks
uniform vec2 uRainWave;
uniform vec4 uPointer;            // where the pointer is (-1 to 1), how much it's felt, width / height
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec2 uWeather;            // how much snow lies, and whether the world has its own rain and flakes
flat out vec4 vWhat;
out vec2 vAt;

const float TAU = 6.28318530718;

vec3 unfold(vec2 e) {
  vec3 v = vec3(e, 1.0 - abs(e.x) - abs(e.y));
  if (v.z < 0.0) v.xy = (1.0 - abs(v.yx)) * vec2(v.x >= 0.0 ? 1.0 : -1.0, v.y >= 0.0 ? 1.0 : -1.0);
  return normalize(v);
}
float rand(float p) { return fract(sin(p * 127.1) * 43758.5453); }
// Whole repeats in one loop, so the last frame meets the first.
float times(float in20) { return max(1.0, floor(in20 * uBeat + 0.5)); }
float run(float in20, float start) { return fract(uPhase / TAU * times(in20) + start); }

void main() {
  vec3 p = vec3(float(aDisc.x & 65535u), float(aDisc.x >> 16u), float(aDisc.y & 65535u)) / 65535.0 * uSize + uLow;
  vec3 n = unfold(vec2(float((aDisc.y >> 16u) & 255u), float(aDisc.y >> 24u)) / 255.0 * 2.0 - 1.0);
  float r = float(aDisc.z & 255u) / 255.0 * uLargest;
  int m = int((aDisc.z >> 8u) & 255u);
  float open = float((aDisc.z >> 16u) & 255u) / 255.0;
  float sun = float(aDisc.z >> 24u) / 255.0;
  vec2 lamp = vec2(float(aDisc.w & 255u), float((aDisc.w >> 8u) & 255u)) / 255.0;
  int moves = int((aDisc.w >> 16u) & 255u);
  float ph = float(aDisc.w >> 24u) / 255.0;

  float shine = uMat[m].z;
  float lift = 0.0;          // a little lighter or darker while it moves
  float feels = 0.0;         // how far the pointer pushes it (below 0: draws it closer)
  float streak = 1.0;
  bool faces = false;        // turns to the eye
  bool warm = false;         // goes with one of those
  float own = rand(ph * 91.7 + p.x * 3.1 + p.z * 5.3);
  vec3 place = p;            // where it is, and faces, before anything moves
  vec3 lay = n;
  if (uWeather.y < 0.5 && (moves == ${DISC.rain} || moves == ${DISC.ripple} || moves == ${DISC.drift})) r = 0.0;

  if (moves == ${DISC.sway}) {
    // Snow weighs down what sways.
    float far = ph * (1.0 - 0.5 * uWeather.x);
    p.x += far * 0.075 * sin(uPhase * times(3.0) + p.x * 1.1 + p.y * 0.6);
    p.z += far * 0.05 * sin(uPhase * times(2.0) + p.z * 1.3);
    feels = 0.22 * ph;
  } else if (moves == ${DISC.fall}) {
    float t = run(uFall.z, ph);
    vec2 out_ = normalize(n.xz + vec2(1e-5, 0.0));
    float aside = rand(ph * 73.1) - 0.5;
    p += vec3(out_.x * uFall.x * t, -uFall.y * t * t, out_.y * uFall.x * t) + vec3(-out_.y, 0.0, out_.x) * aside * t * 0.15;
    r *= 1.0 + 0.25 * t;
    lift = 0.22 * sin(ph * 91.0) - 0.12 * t;
    if (rand(ph * 41.3 + 0.7) < t * t * 1.25 - 0.1) r = 0.0;
    faces = true;
  } else if (moves == ${DISC.smoke} || moves == ${DISC.steam}) {
    bool smoke = moves == ${DISC.smoke};
    float t = run(smoke ? 3.0 : 5.0, ph);
    float a = rand(ph * 91.7) * TAU;
    float wide = smoke ? 0.03 + 0.24 * t : 0.02 + 0.13 * t;
    p += vec3((smoke ? 0.62 * t * t : 0.18 * t) + wide * cos(a) + 0.05 * sin(TAU * t + a), (smoke ? uRise.x : uRise.y) * t, wide * sin(a));
    r *= 0.45 + t;
    if (rand(ph * 57.0 + 0.3) < t * 1.05 - 0.05) r = 0.0;
    lift = 0.2 * (rand(ph * 33.0) - 0.4);
    feels = 0.5 * t;
    faces = true;
  } else if (moves == ${DISC.firefly}) {
    float t = uPhase * times(1.0 + floor(ph * 3.0)) + ph * 80.0;
    p += vec3(0.28 * sin(t), 0.16 * sin(t * 2.0 + 1.0), 0.28 * cos(t));
    shine *= step(0.15, sin(uPhase * times(4.0 + floor(ph * 4.0)) + ph * 40.0) + uPointer.z * 0.4);
    if (shine < 0.05) r = 0.0;
    feels = -0.75;
    faces = true;
  } else if (moves == ${DISC.glint}) {
    lift = 0.16 * sin(uPhase * times(4.0) + p.x * 9.0 + sin(p.z * 7.0) * 2.0) + 0.12 * sin(uPhase * times(3.0) - p.z * 13.0);
  } else if (moves == ${DISC.rain}) {
    float t = run(15.0, ph);
    p += vec3(0.125 * uRainWave.x, uRainWave.x, 0.0) * (1.0 - t);
    streak = 6.5;
    feels = 0.45;
    faces = true;
  } else if (moves == ${DISC.ripple}) {
    float t = run(15.0, ph);
    r *= t < 0.34 ? 0.35 + t * 2.4 : 0.0;
    lift = 0.25 * (1.0 - t * 3.0);
  } else if (moves == ${DISC.drift}) {
    float t = run(uDrift.w, ph);
    float a = own * TAU;
    p.y += uDrift.x > 0.0 ? uDrift.x * (1.0 - t) : -uDrift.x * t;
    p.x += uDrift.y * sin(TAU * t * 2.0 + a) - uDrift.z * (1.0 - t);
    p.z += uDrift.y * cos(TAU * t * 2.0 + a * 1.7);
    if (uDrift.y > 0.1) n = normalize(vec3(sin(TAU * t * 4.0 + a), 0.7 * cos(TAU * t * 5.0 + a), 0.6));
    else faces = true;
    feels = 0.7;
  } else if (moves == ${DISC.bubble}) {
    float t = run(3.0 + floor(own * 4.0), ph);
    p += vec3(0.07 * sin(TAU * (t * 3.0 + own)), uRise.z * t, 0.07 * cos(TAU * (t * 2.0 + own)));
    r *= t > 0.96 ? 0.0 : 0.55 + 0.6 * t;
    feels = 0.4;
    faces = true;
  } else if (moves == ${DISC.spark}) {
    float t = run(8.0 + floor(own * 5.0), ph);
    p += vec3(0.28 * t * sin(own * TAU + t * 5.0), uRise.w * t, 0.28 * t * cos(own * TAU + t * 4.0));
    r *= rand(ph * 57.0 + own) < t * 1.1 - 0.1 ? 0.0 : 1.0 - 0.6 * t;
    feels = 0.4 * t;
    faces = true;
  } else if (moves == ${DISC.flame}) {
    float f = sin(uPhase * times(24.0 + floor(own * 9.0)) + ph * TAU);
    p += vec3(r * 0.5 * sin(uPhase * times(19.0) + own * TAU), r * 0.9 * f, 0.0);
    r *= 0.85 + 0.25 * f;
    lift = 0.1 * f;
    faces = true;
  } else if (moves == ${DISC.flutter}) {
    float who = rand(ph * 17.3);
    float t = uPhase * times(2.0 + floor(who * 2.0)) + who * TAU;
    p += vec3(0.7 * sin(t) + 0.22 * sin(3.0 * t), 0.26 * sin(2.0 * t + 1.0), 0.6 * cos(t) + 0.2 * cos(2.0 * t));
    r *= 0.45 + 0.55 * abs(sin(uPhase * times(26.0) + who * 9.0));
    feels = 0.9;
    faces = true;
  } else if (moves == ${DISC.twinkle}) {
    shine *= run(9.0, ph) < 0.62 ? 1.0 : 0.16;
  } else if (moves == ${DISC.wave}) {
    float a = uPhase * times(4.0) + p.x * 1.7 + p.z * 0.6;
    float b = uPhase * times(3.0) - p.z * 2.1 + p.x * 0.5;
    p.y += uRainWave.y * (sin(a) + 0.6 * sin(b));
    lift = 0.13 * cos(a) + 0.09 * cos(b) + 0.05 * sin(uPhase * times(5.0) + p.x * 8.0 + p.z * 6.0);
  } else if (moves >= ${DISC.burst} && moves < ${DISC.more}) {
    int which = moves - ${DISC.burst};
    vec4 b = uBurst[which];
    if (uWhole[which] > 0.5) own = rand(ph * 91.7);
    float t = b.x - ph * 0.22 * b.w;
    float lasts = b.w * (0.5 + 0.28 * own);
    if (b.x < 0.0 || t < 0.0 || t > lasts) r = 0.0;
    p = vec4(p + n * b.y * t * (0.55 + 0.45 * rand(own * 7.0)), 1.0) * uThrown[which] - vec3(0.0, 0.5 * b.z * t * t, 0.0);
    r *= 1.0 - 0.5 * t / lasts;
    // Sparks, lava and fire cool on their way.
    shine *= 1.0 - 0.8 * t / lasts;
    faces = true;
  } else if (moves >= ${DISC.part}) {
    int part = moves - (moves < ${DISC.more} ? ${DISC.part} : ${DISC.more - 32});
    p = vec4(p, 1.0) * uPart[part];
    n = vec4(n, 0.0) * uPart[part];
    warm = ((part < 32 ? uCarried.x >> part : uCarried.y >> (part - 32)) & 1u) == 1u;
  }

  vWhat = vec4(0.0);
  vAt = vec2(0.0);
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  // Flames, sparks and beams of light are gone when their lamps are off. The red of a flame shines 0.8,
  // everything else 1; a coloured bulb shines 0.9 and stays, dark.
  if ((shine > 0.97 || abs(shine - 0.8) < 0.03) && uMat[m].x > 15.5 && uMat[m].w > -0.5 && (uMat[m].w < 0.5 ? uLamps.x : uLamps.y) < 0.08) return;
  if (r <= 0.0) return;
  vec4 mid = uView * vec4(p, 1.0);
  if (feels != 0.0 && uPointer.z > 0.0) {
    vec2 from = (mid.xy / mid.w - uPointer.xy) * vec2(uPointer.w, 1.0);
    float near = uPointer.z * exp(-dot(from, from) * (feels < 0.0 ? 7.0 : 24.0));
    // Pushed aside by the pointer. Fireflies come part of the way to it instead.
    vec2 by = feels < 0.0 ? from * mid.w / uLens.x : from / (length(from) + 0.02);
    p += (uRight * by.x + uUp * by.y) * near * feels;
  }
  vec3 v = normalize(uEye - p);
  if (faces) n = v;
  else if (moves == ${DISC.drift} && dot(n, v) < 0.0) n = -n;
  if (dot(n, v) < 0.03) return;
  // A little larger than it is, and never smaller than a pixel, so the sky doesn't show between neighbours.
  r = max(r * 1.08, 0.72 * mid.w / uLens.y);
  vec3 across = normalize(cross(abs(n.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), n));
  vec3 along = cross(n, across);
  if (streak > 1.0) {
    along = normalize(vec3(0.12, 1.0, 0.0));
    across = normalize(cross(along, n)) * 0.55;
    along *= streak;
  }
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0;
  vAt = corner;
  gl_Position = uView * vec4(p + (across * corner.x + along * corner.y) * r, 1.0);

  float gain = uMat[m].y;
  int kind = int(uMat[m].x + 0.5);
  int id = m + 1 + (moves >= ${DISC.part} ? 40 : 0);
  // Trees take one of three colours, a few leaves of each in the next. What lies flat on the ground is grass.
  if (kind == ${TREE_ROW} && lay.y > 0.85 && place.y < 0.35) kind = ${GRASS_ROW};
  else if (kind == ${TREE_ROW}) {
    float which = sin(place.x * 1.9 + 1.0) + sin(place.z * 2.3 + 2.1) + 0.6 * sin(place.y * 2.1 + place.x) + 1.5 * (rand(place.x * 7.0 + place.y * 13.0 + place.z * 3.0) - 0.5);
    kind += which < -0.5 ? 0 : which < 0.75 ? 1 : 2;
  }
  // Snow lies on what faces up and sees the sky: not on water, not on a lit window or a neon sign, and not on
  // somebody who goes about.
  if (uWeather.x > 0.0 && !faces && !warm && kind < 16 && kind != ${surface("water")} && shine < (kind == ${surface("light")} ? 0.3 : 0.9)) {
    float ragged = 0.1 * (sin(place.x * 7.0 + 2.0 * sin(place.z * 4.0)) + sin(place.z * 6.0 + place.y * 5.0));
    if (min(lay.y, n.y) * smoothstep(0.1, 0.4, open) > 1.0 - 0.5 * uWeather.x + ragged) {
      kind = ${surface("snow")};
      gain = 1.4;
      shine = max(shine, 0.26);
      id = 90;
    }
  } else if (uWeather.x > 0.0 && warm && kind > 15 && lay.y > 0.97) {
    // The shadow that somebody takes along falls on the snow then.
    kind = 16 + ${surface("snow")};
    gain = 0.8;
  }
  // What tumbles or always faces the eye takes the light as if it lay in the open.
  vec3 lies = faces || moves == ${DISC.drift} ? normalize(uKey + vec3(0.0, 1.2, 0.0)) : n;
  float day = uDay.y * open * (0.72 + 0.28 * lies.y) + uDay.x * sun * max(0.0, dot(lies, uKey));
  float lit = dot(lamp, uLamps);
  float group = uMat[m].w;
  float on = group < -0.5 ? 1.0 : group < 0.5 ? uLamps.x : uLamps.y;
  float tone = 1.0 - (1.0 - clamp(day * gain, 0.0, 1.0)) * exp(-lit * 1.25 * gain);
  tone = clamp(tone + lift * (0.35 + tone), 0.0, 1.0);
  float glows = clamp(shine * min(on, 1.0), 0.0, 1.0);
  tone = mix(tone, 1.0, glows);
  float byLamp = clamp(lit / (lit + day * 0.9 + 0.02), 0.0, 1.0);
  // A lamp shines in the lamps' colour; a neon sign or a flame in its own.
  if (group > -0.5 && kind == ${surface("light")}) byLamp = mix(byLamp, 1.0, step(0.3, glows));
  else byLamp *= 1.0 - glows;
  vWhat = vec4(float(kind), tone * 255.0, byLamp * 255.0, float(id)) / 255.0;
}`;

export const WORLD_FS = /* glsl */ `#version 300 es
precision mediump float;
flat in vec4 vWhat;
in vec2 vAt;
out vec4 outWhat;
void main() {
  if (dot(vAt, vAt) > 1.0) discard;
  outWhat = vWhat;
}`;

/** Two samples each way for every pixel of the art, so edges don't crawl. */
export const SAMPLES = 2;

export const COMPOSE_FS = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uA;             // the look, and its second look
uniform sampler2D uB;
uniform sampler2D uWhat;
uniform highp sampler2D uDepth;
uniform sampler2D uPalette;
uniform vec2 uRes;
uniform vec2 uNearFar;
uniform float uInk;
uniform float uDither;
uniform float uSkySteps;
uniform float uSkyLight;
uniform vec4 uLampAt[${lamps}];   // where on the art, how far away, how large its halo is
uniform vec2 uLampHow[${lamps}];  // its halo's strength, its group
uniform int uLampCount;
uniform vec2 uLamps;
uniform vec3 uLampColour;
uniform float uPulse;
uniform vec3 uEye;                // the ray through a pixel: uRay + uRayX * x + uRayY * y
uniform vec3 uRay;
uniform vec3 uRayX;
uniform vec3 uRayY;
uniform vec4 uGlow;               // light the pointer carries: where, how strong
uniform float uGlowReach;         // how far it reaches
uniform vec4 uHover;              // what would answer a touch: where, how far it reaches
uniform vec4 uRings[${RINGS}];    // rings on the water: where, seconds since they began (below 0: none)
uniform vec4 uMist;               // its colour, how thick it is
uniform vec4 uMistOver;           // the middle of the world, how far it reaches, and where the loop is (0 to TAU)
out vec4 outColor;
${LAYER_GLSL}
float away(float z) {
  return z >= 1.0 ? 1e5 : 2.0 * uNearFar.x * uNearFar.y / (uNearFar.y + uNearFar.x - (z * 2.0 - 1.0) * (uNearFar.y - uNearFar.x));
}
// How far away a pixel is: the second nearest of its samples, so a gap one sample wide is no edge.
float behind(ivec2 at, ivec2 last) {
  ivec2 q = clamp(at, ivec2(0), last) * ${SAMPLES};
  vec2 a = vec2(texelFetch(uDepth, q, 0).r, texelFetch(uDepth, q + ivec2(1, 0), 0).r);
  vec2 b = vec2(texelFetch(uDepth, q + ivec2(0, 1), 0).r, texelFetch(uDepth, q + 1, 0).r);
  float second = max(min(a.x, a.y), min(b.x, b.y));
  return away(min(second, min(max(a.x, a.y), max(b.x, b.y))));
}

// How thick the mist is over a place on the ground: long wisps that drift by.
float wisps(vec2 p) {
  float t = uMistOver.w;
  return 0.5 + 0.24 * sin(p.x * 1.2 + 1.6 * sin(p.y * 1.1 + t) + t) + 0.18 * sin(p.y * 2.7 - p.x * 1.5 - 2.0 * t) + 0.12 * sin(p.x * 3.9 + p.y * 2.2 + t);
}
vec3 inMist(vec3 col, float thick, float grid) {
  return mix(col, uMist.rgb, clamp(floor(thick * uMist.w * 6.0 + grid + 0.5), 0.0, 5.0) / 6.0);
}

void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  ivec2 last = ivec2(uRes) - 1;
  float grid = bayer4(gl_FragCoord.xy) - 0.5;

  // One surface wins the pixel, never a mix of two: the one most samples agree on, the nearest first.
  vec4 what[4];
  float depth[4];
  for (int i = 0; i < 4; i++) {
    ivec2 q = at * ${SAMPLES} + ivec2(i & 1, i >> 1);
    what[i] = texelFetch(uWhat, q, 0);
    depth[i] = texelFetch(uDepth, q, 0).r;
  }
  int best = 0;
  int most = -1;
  for (int i = 0; i < 4; i++) {
    int same = 0;
    for (int j = 0; j < 4; j++) if (what[i].a == what[j].a) same++;
    if (same > most || (same == most && depth[i] < depth[best])) { most = same; best = i; }
  }
  float tone = 0.0;
  float byLamp = 0.0;
  for (int i = 0; i < 4; i++) if (what[i].a == what[best].a) { tone += what[i].g; byLamp += what[i].b; }
  tone /= float(most);
  byLamp /= float(most);
  float d = away(depth[best]);

  vec3 col;
  if (what[best].a > 0.0) {
    int kind = int(what[best].r * 255.0 + 0.5);
    int row = kind & 15;
    bool soft = kind > 15;
    vec3 place = uEye + (uRay + uRayX * gl_FragCoord.x + uRayY * gl_FragCoord.y) * d;
    if (uGlow.w > 0.0) {
      float near = max(0.0, 1.0 - distance(place, uGlow.xyz) / uGlowReach);
      float glow = uGlow.w * near * near * 1.5;
      byLamp = clamp(byLamp + glow / (glow + tone * 0.7 + 0.05), 0.0, 1.0);
      tone = 1.0 - (1.0 - tone) * exp(-glow);
    }
    if (row == ${surface("water")}) {
      for (int i = 0; i < ${RINGS}; i++) {
        if (uRings[i].w < 0.0 || abs(place.y - uRings[i].y) > 0.35) continue;
        float r = distance(place.xz, uRings[i].xz);
        float t = uRings[i].w;
        float band = max(1.0 - abs(r - t * 0.85) / 0.07, 0.7 - abs(r - t * 0.85 + 0.24) / 0.08);
        tone += max(0.0, band) * 0.6 * max(0.0, 1.0 - t / 2.2);
      }
    }
    // An outline where something stands in front of something further away. Something only three
    // pixels wide gets none: a gull or a rope would be all outline.
    float drop = 0.0;
    float edge = 0.10 + d * 0.012;
    for (int i = 0; i < 4 && !soft; i++) {
      ivec2 to = ivec2(i == 0 ? 1 : i == 1 ? -1 : 0, i == 2 ? 1 : i == 3 ? -1 : 0);
      float here = behind(at + to, last) - d;
      if (here < edge) continue;
      bool thin = false;
      for (int k = 1; k < 4; k++) thin = thin || behind(at - to * k, last) - d > edge * 2.0;
      if (!thin) drop = max(drop, here);
    }
    int tint = int(clamp(floor(tone * 7.0 + grid * uDither + 0.5), 0.0, 7.0));
    bool lamplit = byLamp + grid * 0.5 > 0.5;
    if (drop > 0.0) {
      if (uHover.w > 0.0 && distance(place, uHover.xyz) < uHover.w) { row = ${surface("light")}; tint = 7; lamplit = true; }
      else if (row != ${surface("light")}) tint = max(0, tint - int((drop > 1e3 ? 3.0 : 2.0) * uInk + 0.5));
    }
    col = texelFetch(uPalette, ivec2(tint, row + (lamplit ? ${LAMPLIT_ROWS} : 0)), 0).rgb;
    if (uMist.w > 0.0) {
      // It lies on the ground, spills over the edge a little, and is thicker the further away a thing is.
      float back = clamp((d - uNearFar.x - 3.0) / max(1.0, uNearFar.y - uNearFar.x - 9.0), 0.0, 1.0);
      float low = exp(-max(0.0, place.y) * 0.9) * smoothstep(-0.7, 0.1, place.y);
      col = inMist(col, (0.35 + 1.1 * back) * wisps(place.xz) * low + 0.25 * back, grid);
    }
  } else {
    vec2 uv = gl_FragCoord.xy / uRes;
    col = texture(uA, uv).rgb;
    if (uLayer > 0) col = withLayer(col, texture(uB, uv).rgb, uv);
    if (uSkySteps > 0.0) {
      // A calm sky: few steps of light, so it doesn't compete with the world in front of it.
      col = clamp(col, 0.0, 1.0);
      float light = max(col.r, max(col.g, col.b));
      if (light > 0.001) col *= max(0.0, floor(light * uSkySteps + grid * 0.9 + 0.5)) / uSkySteps / light;
    }
    col *= uSkyLight;
    if (uMist.w > 0.0) {
      // It reaches past the edge of the world, at the height of a knee.
      vec3 ray = uRay + uRayX * gl_FragCoord.x + uRayY * gl_FragCoord.y;
      vec2 over = uEye.xz + ray.xz * ((0.2 - uEye.y) / min(ray.y, -0.001));
      float past = distance(over, uMistOver.xy) / uMistOver.z;
      col = inMist(col, 1.1 * wisps(over) * (1.0 - smoothstep(0.75, 1.35, past)), grid);
    }
  }

  // Halos: flat bands of light in the air, never a soft blur.
  float halo = 0.0;
  for (int i = 0; i < ${lamps}; i++) {
    if (i >= uLampCount) break;
    if (uLampAt[i].z > d + 0.35) continue;
    float near = max(0.0, 1.0 - distance(gl_FragCoord.xy, uLampAt[i].xy) / max(1.0, uLampAt[i].w));
    halo += near * near * uLampHow[i].x * (uLampHow[i].y < 0.5 ? uLamps.x : uLamps.y) * (1.0 + uPulse * 1.2);
  }
  halo = max(0.0, floor(halo * 5.0 + grid * 1.1 + 0.4)) / 5.0;
  col = 1.0 - (1.0 - col) * (1.0 - clamp(uLampColour * halo * 0.62, 0.0, 1.0));
  outColor = vec4(col, 1.0);
}`;

export const ENLARGE_FS = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uArt;
uniform float uPixel;             // how many pixels of the picture one pixel of the art is
uniform float uHeight;
out vec4 outColor;
void main() {
  // Counted from the top left, as a page does, so the art starts in the same corner.
  ivec2 size = textureSize(uArt, 0);
  ivec2 at = ivec2(gl_FragCoord.x / uPixel, float(size.y) - (uHeight - gl_FragCoord.y) / uPixel);
  outColor = texelFetch(uArt, clamp(at, ivec2(0), size - 1), 0);
}`;
