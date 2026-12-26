import { useEffect, useId, useLayoutEffect, useRef } from "react";
import { reducedMotion } from "../ui/motion/tokens";
import { HERO_NEBULA_URL, HERO_TWINKLES, HERO_URL, heroOverlay } from "./heroLogo";
import "./heroOrb.css";

// The Lens orb at hero size, alive the way the website's hero logo is (docs/site/js/logo.js, 2026-12-09
// ORION: "give browser orb our same effect as hero image on site including mouse over effects"):
//   - the nebula slowly turns (one turn in ~80 s), flows (a warp that eases in and out over ~15 s) and drifts
//     ±15° in hue over ~20 s, drawn by a tiny WebGL shader inside the glass;
//   - a few stars twinkle, drawn in the same pass; the bezel, vignette and the rest of the stars stay still
//     on top and are painted once (twinkling them there repainted the whole layer 60 times a second);
//   - pointing at it speeds the nebula up to 1.6×, the glass glare leans towards the pointer, and the orb
//     tips back a little (scale 1.03, −4°) with the site's soft lilac glow behind it.
// It costs nothing when it can't be seen: it starts after the page is idle, runs only while on screen in a
// visible window, draws at 15 fps at rest and sleeps in between (full rate only while pointed at), and never
// starts with reduced motion (Windows animation effects off, or Lens set to reduce). Without WebGL the still
// art stays.

const VERT = "attribute vec2 p; varying vec2 v; void main(){ v = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }";
// The site's shader, so the two move alike, plus the twinkling stars.
const FRAG = `precision mediump float;
varying vec2 v;
uniform sampler2D tex;
uniform float t;
uniform float warp;
uniform float hue;
uniform float px;
uniform vec4 stars[${HERO_TWINKLES.length}];
const float GLASS = 400.0 / 512.0;
vec3 hueRotate(vec3 c, float a) {
  const mat3 toYIQ = mat3(0.299, 0.596, 0.211, 0.587, -0.274, -0.523, 0.114, -0.322, 0.312);
  const mat3 toRGB = mat3(1.0, 1.0, 1.0, 0.956, -0.272, -1.106, 0.621, -0.647, 1.703);
  vec3 y = toYIQ * c;
  float h = atan(y.z, y.y) + a, ch = length(y.yz);
  return toRGB * vec3(y.x, ch * cos(h), ch * sin(h));
}
void main() {
  vec2 q = (v - 0.5) * GLASS;
  float a = t * 6.2831853 / 80.0;
  q = mat2(cos(a), -sin(a), sin(a), cos(a)) * q;
  vec2 w = vec2(sin(q.y * 9.0 + t * 0.37) + 0.6 * sin(q.x * 13.0 - t * 0.29 + 1.7),
                cos(q.x * 8.0 - t * 0.31) + 0.6 * cos(q.y * 12.0 + t * 0.41 + 0.9));
  q += w * mix(0.018, 0.034, warp);
  vec3 c = texture2D(tex, q + 0.5).rgb;
  c = hueRotate(c, hue);
  for (int i = 0; i < ${HERO_TWINKLES.length}; i++) {
    // A disc with a soft edge; smaller than a pixel, a dot as bright as the part of it the star covers.
    float r = stars[i].z * px, d = distance(v, stars[i].xy) * px;
    float cover = r < 0.5 ? 3.0 * r * r * clamp(1.0 - d, 0.0, 1.0) : clamp(r + 0.5 - d, 0.0, 1.0);
    c = mix(c, vec3(1.0), cover * stars[i].w);
  }
  gl_FragColor = vec4(c, 1.0);
}`;

/** Where the glass starts in the art, and how wide it is: the canvas covers exactly that. */
const GLASS_AT = 56, GLASS_W = 400;

/** The twinkling stars for the shader (x, y from the bottom left, radius, opacity) after `s` seconds: each
 *  dims to almost nothing and back, at its own pace. */
export function twinkles(s: number): Float32Array {
  return new Float32Array(HERO_TWINKLES.flatMap((k) => [
    (k.x - GLASS_AT) / GLASS_W,
    1 - (k.y - GLASS_AT) / GLASS_W,
    k.r / GLASS_W,
    k.o + (0.08 - k.o) * (0.5 - 0.5 * Math.cos((s * Math.PI) / k.d)),
  ]));
}

/** The nebula drawn once to a 384 px canvas (the site's nebula.webp size), shared by every orb. */
let nebula: Promise<HTMLCanvasElement> | null = null;
function nebulaTexture(): Promise<HTMLCanvasElement> {
  nebula ??= new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = c.height = 384;
      const g = c.getContext("2d");
      if (!g) return rej(new Error("no 2d"));
      g.drawImage(img, 0, 0, 384, 384);
      res(c);
    };
    img.onerror = () => rej(new Error("nebula"));
    img.src = HERO_NEBULA_URL;
  });
  nebula.catch(() => { nebula = null; });
  return nebula;
}

/** At rest the nebula moves less than a pixel in this long. */
const REST_MS = 1000 / 15;
/** Woken this much early, so the frame asked for then is the one wanted. */
const WAKE_EARLY_MS = 10;
/** On a page that is laid out but hidden (Lens Browser keeps its chat page behind the open tab), how often it
 *  looks whether it can be seen again. An IntersectionObserver counts such a page as on screen. */
const HIDDEN_LOOK_MS = 1000;

/** Brings one orb to life. Returns the clean-up. */
function liven(host: HTMLElement, overlayHtml: string, prefix: string, speedBase: number): () => void {
  let dead = false;
  const off: Array<() => void> = [];
  const cleanup = () => { dead = true; off.forEach((f) => f()); };
  const go = () => void nebulaTexture().then((src) => {
    if (dead) return;
    const canvas = document.createElement("canvas");
    canvas.className = "lb-orb-nebula";
    canvas.setAttribute("aria-hidden", "true");
    const gl = canvas.getContext("webgl", { alpha: false, antialias: false, powerPreference: "low-power", preserveDrawingBuffer: false });
    if (!gl) return;
    const sh = (type: number, s: string) => { const x = gl.createShader(type)!; gl.shaderSource(x, s); gl.compileShader(x); return x; };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [k, val] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src);
    const U = { t: gl.getUniformLocation(prog, "t"), warp: gl.getUniformLocation(prog, "warp"), hue: gl.getUniformLocation(prog, "hue"), px: gl.getUniformLocation(prog, "px"), stars: gl.getUniformLocation(prog, "stars") };

    host.insertAdjacentHTML("beforeend", overlayHtml);
    host.prepend(canvas);
    const overlay = host.querySelector(".lb-orb-overlay");
    const glare = host.querySelector(`#${prefix}glare`);
    off.push(() => { canvas.remove(); overlay?.remove(); host.classList.remove("is-live"); gl.getExtension("WEBGL_lose_context")?.loseContext(); });

    const size = () => {
      const px = Math.round(canvas.clientWidth * Math.min(2, devicePixelRatio || 1));
      if (px > 0 && canvas.width !== px) { canvas.width = canvas.height = px; gl.viewport(0, 0, px, px); paint(); }
    };
    let t = 0, sky = 0, speed = speedBase, target = speedBase, last = 0, raf = 0, nap = 0, onScreen = true, hovered = false, cost = 0, frames = 0;
    const ease = (x: number) => 0.5 - 0.5 * Math.cos(x);
    const paint = () => {
      gl.uniform1f(U.t, t);
      gl.uniform1f(U.warp, ease((t * 6.2831853) / 15));
      gl.uniform1f(U.hue, Math.sin((t * 6.2831853) / 20) * 0.2618);
      gl.uniform1f(U.px, canvas.width);
      gl.uniform4fv(U.stars, twinkles(sky));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    const seen = () => host.checkVisibility?.({ visibilityProperty: true }) ?? true;
    // Pointed at, every frame; at rest it sleeps until the next one worth drawing, and while hidden it
    // only looks now and then.
    const next = () => {
      nap = 0;
      if (!seen()) { last = 0; nap = window.setTimeout(next, HIDDEN_LOOK_MS); }
      else if (hovered) raf = requestAnimationFrame(draw);
      else nap = window.setTimeout(() => { nap = 0; raf = requestAnimationFrame(draw); }, REST_MS - WAKE_EARLY_MS);
    };
    const draw = (now: number) => {
      raf = 0;
      const t0 = performance.now();
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      speed += (target - speed) * Math.min(1, dt * 3);
      t += dt * speed;
      sky += dt;
      paint();
      cost += performance.now() - t0;
      frames++;
      next();
    };
    const running = () => raf !== 0 || nap !== 0;
    const start = () => {
      // A page that asks for the still art (the website's desk, which already runs its own live logo) keeps it.
      if (running() || !onScreen || document.hidden || reducedMotion() || document.documentElement.dataset.heroOrb === "still") return;
      last = 0;
      raf = requestAnimationFrame(draw);
    };
    const stop = () => { cancelAnimationFrame(raf); clearTimeout(nap); raf = nap = 0; };
    off.push(stop);

    const ro = new ResizeObserver(size);
    ro.observe(canvas);
    off.push(() => ro.disconnect());
    size();
    paint();
    host.classList.add("is-live");

    const io = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; onScreen ? start() : stop(); });
    io.observe(host);
    off.push(() => io.disconnect());
    const onVis = () => (document.hidden ? stop() : start());
    document.addEventListener("visibilitychange", onVis);
    off.push(() => document.removeEventListener("visibilitychange", onVis));
    // Lens's own motion switch sets data-motion on the root; follow it live.
    const mo = new MutationObserver(() => (reducedMotion() ? stop() : start()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-motion"] });
    off.push(() => mo.disconnect());

    const lean = (cx: number, cy: number) => { glare?.setAttribute("cx", cx.toFixed(3)); glare?.setAttribute("cy", cy.toFixed(3)); };
    const enter = () => {
      hovered = true;
      target = speedBase * 1.6;
      if (nap) { clearTimeout(nap); nap = 0; raf = requestAnimationFrame(draw); }
    };
    const leave = () => { hovered = false; target = speedBase; lean(0.3, 0.22); };
    const move = (e: PointerEvent) => {
      if (!glare || reducedMotion()) return;
      const r = host.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      lean(0.3 + (x - 0.3) * 0.25, 0.22 + (y - 0.22) * 0.25);
    };
    host.addEventListener("pointerenter", enter);
    host.addEventListener("pointerleave", leave);
    host.addEventListener("pointermove", move);
    off.push(() => { host.removeEventListener("pointerenter", enter); host.removeEventListener("pointerleave", leave); host.removeEventListener("pointermove", move); });
    // For checks and screenshots: the average main-thread cost of one frame.
    (host as HTMLElement & { orbStats?: () => unknown }).orbStats = () => ({ frames, avgMs: frames ? cost / frames : 0, running: running() });
    start();
  }).catch(() => { /* No art or no WebGL: the still logo stays, which is the whole fallback. */ });

  // Like the site: the still art paints first, the live layers come once the page is idle. With reduced
  // motion nothing starts until motion is allowed again.
  const later = () => {
    if (dead) return;
    if (!reducedMotion()) return go();
    const mo = new MutationObserver(() => { if (!reducedMotion()) { mo.disconnect(); go(); } });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-motion"] });
    off.push(() => mo.disconnect());
  };
  if ("requestIdleCallback" in window) {
    const id = requestIdleCallback(later, { timeout: 2500 });
    off.push(() => cancelIdleCallback(id));
  } else {
    const id = setTimeout(later, 600);
    off.push(() => clearTimeout(id));
  }
  return cleanup;
}

/** The Lens orb at hero size: the still art first, alive once the page is idle (see the top of this file). */
export function HeroOrb({ size, className = "", speed = 0.8 }: { size: number; className?: string; speed?: number }) {
  const host = useRef<HTMLSpanElement>(null);
  const prefix = `ho${useId().replace(/[^\w-]/g, "")}-`;
  // The size rides on a custom property (a class such as .lb-mark-logo may still set its own width).
  useLayoutEffect(() => { host.current?.style.setProperty("--orb", `${size}px`); }, [size]);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    return liven(el, heroOverlay(prefix), prefix, speed);
  }, [prefix, speed]);
  return (
    <span ref={host} className={`lb-orb ${className}`.trim()} aria-hidden>
      <img className="lb-orb-poster" src={HERO_URL} width={size} height={size} alt="" draggable={false} />
    </span>
  );
}
