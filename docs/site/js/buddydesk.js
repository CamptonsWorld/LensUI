// Lens Buddy on a live Lens desktop (buddy-desk.html, built only with LENS_SITE_BUDDY=1): the real
// Dock, Top Bar, windows and backdrop from js/desk.js, full screen, with the Buddy as Lens's own body
// on top. It has three forms:
//   torso   the phone's Buddy: the whole figure, cut at the hips by the bottom of the screen, in a corner
//   full    standing on its feet where something happens (the Dock, beside a window, Lens Command)
//   orb     the Lens orb with its eyes: how it travels (with a trail) and one of the ways it idles
// It is always the same figure: moving between places it folds into the orb at its head, flies, and
// unfolds where it lands, so nothing pops. A mock-up of the plan's suggested features
// (docs/plans/lens-buddy.md, "the thirteenth ask"): the desktop is the real Lens; where the Buddy goes is
// the idea. Talk uses Lens's own sample lines. Nothing here touches your computer or is sent anywhere.
//   ?side=left       the corner on the left (right by default)
//   ?scene=<n>       start at a scene (1-based)    ?hold=1   stop after it
import { createDesk, getPacks } from "./desk.js";
import { reducedMotion } from "./site.js";

const B = window.LensBuddy;
const q = new URLSearchParams(location.search);
const HOME_SIDE = q.get("side") === "left" ? "left" : "right";
let side = HOME_SIDE;
const still = reducedMotion();
const $ = (s) => document.querySelector(s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const W = () => innerWidth, H = () => innerHeight;
/** Anything moving checks this: a new scene (or a jump to one) moves it on, and old tweens stop. */
let epoch = 0;

const desk = createDesk($("#bdk-desk"), { label: "A live Lens desktop with Lens Buddy", layout: [], hint: false, minDesktop: 0, running: [], dockLift: 10 });
desk.setFull(true);

// ---- the Buddy ---------------------------------------------------------------------------------
const box = $("#bdk-buddy");
const fig = $("#bdk-fig");
const orb = $("#bdk-orb");
const orbIn = orb.querySelector(".bdk-orb-in");
const eyes = orb.querySelector(".bdk-eyes");
const orbBody = orb.querySelector(".bdk-orb-body");
/** The nebula's own drift, sped up while the orb flies (as the Guide orb's does on hover). */
const cloudRate = (r) => { for (const a of orb.querySelector(".lens-cloud").getAnimations({ subtree: true })) a.playbackRate = r; };
const bubble = $("#bdk-bubble");
const cap = $("#bdk-cap");
const capK = $("#bdk-cap-k");
const startStyle = () => B.withLook(B.styleFor("ray"), B.LOOKS.find((l) => l.id === "nebula"));
let style = B ? startStyle() : null;
let view = null;
if (B) {
  // Always the full shot: the torso in the corner is the same figure, cut by the screen's edge, so
  // its arms are whole and nothing changes shape when it stands up.
  view = B.mount(fig, { style, shot: "full", light: false, level: "lively", turnable: false, follow: false, maxDpr: 1.5 });
  if (!view.ok) view = null;
}
if (!view) $("#bdk-none").hidden = false;

// The full shot's framing (src/buddy/render/layout.ts): in a box `h` tall and 0.633 h wide, one block
// unit is h / 3.656 and the block's origin (the chin line) sits 1.058 units down. Head centre at
// block y −0.2, head top −0.4, soles 1.94.
const FULL = 3.656, ASPECT = 0.633, ORIGIN = 1.058;
const boxAt = (u, cx, oy) => { const h = FULL * u, w = h * ASPECT; return { x: cx - w / 2, y: oy - ORIGIN * u, w, h, u }; };
const headOf = (r) => ({ x: r.x + r.w / 2, y: r.y + (ORIGIN - 0.2) * r.u, top: r.y + (ORIGIN - 0.4) * r.u, r: 0.17 * r.u });
/** Standing: about a fifth of the screen tall, 130-250 px. */
const standU = () => clamp(H() * 0.21, 130, 250) / 2.34;
/** Standing with its soles at (x, feetY), kept on screen with room for its arms. */
function standAt(x, feetY) {
  const u = standU();
  return boxAt(u, clamp(x, 0.7 * u + 8, W() - 0.7 * u - 8), clamp(feetY, 0.5 * H(), H() - 8) - 1.94 * u);
}
/** The phone's Buddy: from just over its head down to its hips, cut by the bottom of the screen. */
function torsoRect(s = side) {
  const vis = clamp(Math.min(H() * 0.34, W() * 0.42), 170, 360);
  const u = vis / 1.38;
  const cx = s === "right" ? W() - 1.02 * u - 6 : 1.02 * u + 6;
  return boxAt(u, cx, H() - vis + 0.5 * u);
}
const orbD = () => clamp(Math.min(H(), W()) * 0.075, 48, 80);
/** Where the orb rests in a corner: low, clear of the Dock. */
const cornerOrb = (s = side) => ({ x: s === "right" ? W() - orbD() * 1.2 : orbD() * 1.2, y: H() - orbD() * 1.6 });

let form = "torso";
let rect = torsoRect();
let orbAt = { x: 0, y: 0 };
function place(r) {
  rect = r;
  Object.assign(box.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
}
function placeOrb(p) {
  orbAt = p;
  const d = orbD();
  orb.style.setProperty("--d", `${d}px`);
  Object.assign(orb.style, { left: `${p.x - d / 2}px`, top: `${p.y - d / 2}px` });
}
place(rect);
addEventListener("resize", () => {
  sizeTrail();
  if (form === "torso") place(torsoRect());
  else if (form === "orb") placeOrb({ x: clamp(orbAt.x, orbD(), W() - orbD()), y: clamp(orbAt.y, orbD(), H() - orbD()) });
  else place(standAt(rect.x + rect.w / 2, rect.y + (ORIGIN + 1.94) * rect.u));
  if (!bubble.hidden) say(bubble.textContent);
});

// ---- the trail ------------------------------------------------------------------------------------
// Sparks in the Lens cloud's six hues, laid down behind the orb as it flies, and a burst when it folds
// or unfolds. Drawn only while there are any.
const tc = $("#bdk-trail");
const tx = tc.getContext("2d");
const HUES = [0, 45, 140, 195, 255, 306];
let sparks = [], trailRaf = 0, trailLast = 0, hueAt = 0;
function sizeTrail() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  tc.width = Math.round(W() * dpr); tc.height = Math.round(H() * dpr);
  tx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
sizeTrail();
function spark(x, y, n, speed, size = 1) {
  if (still) return;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random() * 0.7);
    sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 10, life: 1, fade: 0.9 + Math.random() * 0.9, r: (1.4 + Math.random() * 2.6) * size, h: HUES[hueAt++ % 6], white: Math.random() < 0.18 });
  }
  if (!trailRaf) { trailLast = 0; trailRaf = requestAnimationFrame(drawTrail); }
}
function drawTrail(now) {
  const dt = trailLast ? Math.min(0.05, (now - trailLast) / 1000) : 0.016;
  trailLast = now;
  tx.clearRect(0, 0, W(), H());
  tx.globalCompositeOperation = "lighter";
  for (const p of sparks) {
    p.life -= dt * p.fade;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= 0.96; p.vy = p.vy * 0.96 + 14 * dt;
    if (p.life <= 0) continue;
    const r = p.r * (0.4 + 0.6 * p.life);
    tx.fillStyle = p.white ? `rgba(255,255,255,${p.life * 0.9})` : `hsla(${p.h}, 95%, 66%, ${p.life * 0.75})`;
    tx.beginPath(); tx.arc(p.x, p.y, r, 0, Math.PI * 2); tx.fill();
    tx.fillStyle = `hsla(${p.h}, 95%, 66%, ${p.life * 0.12})`;
    tx.beginPath(); tx.arc(p.x, p.y, r * 3.2, 0, Math.PI * 2); tx.fill();
  }
  sparks = sparks.filter((p) => p.life > 0);
  trailRaf = sparks.length ? requestAnimationFrame(drawTrail) : 0;
  if (!trailRaf) tx.clearRect(0, 0, W(), H());
}

// ---- moving between forms ---------------------------------------------------------------------------
const EASE = "cubic-bezier(.22, 1, .36, 1)";
/** A tween on the page's clock that stops if a new scene starts. */
function tween(ms, f) {
  const mine = epoch;
  return new Promise((done) => {
    const t0 = performance.now();
    const step = (now) => {
      if (mine !== epoch) return done(false);
      const t = Math.min(1, (now - t0) / ms);
      f(t);
      if (t < 1) requestAnimationFrame(step); else done(true);
    };
    requestAnimationFrame(step);
  });
}
/** The figure (torso or standing) folds into the orb at its head. */
async function fold() {
  if (form === "orb") return;
  const h = headOf(rect);
  placeOrb({ x: h.x, y: h.y });
  orb.hidden = false;
  orb.classList.remove("is-asleep");
  if (still) { box.style.opacity = "0"; form = "orb"; return; }
  box.style.transformOrigin = `${rect.w / 2}px ${h.y - rect.y}px`;
  const k = (h.r * 2) / orbD();
  spark(h.x, h.y, 26, 160);
  const a = box.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scale(.35)" }], { duration: 360, easing: "cubic-bezier(.4, 0, .2, 1)", fill: "forwards" });
  const b = orbIn.animate([{ transform: `scale(${k})`, opacity: 0 }, { transform: "scale(1)", opacity: 1 }], { duration: 420, easing: EASE });
  form = "orb";
  await Promise.all([a.finished, b.finished]).catch(() => {});
  box.style.opacity = "0";
  a.cancel();
}
/** The orb opens into the figure at `to` (it flies to that head first, if it isn't there). */
async function unfold(to, as = "full") {
  const h = headOf(to);
  if (Math.hypot(orbAt.x - h.x, orbAt.y - h.y) > 4) await fly(h.x, h.y);
  place(to);
  form = as;
  orb.classList.remove("is-float", "is-asleep");
  if (still) { box.style.opacity = "1"; orb.hidden = true; return; }
  box.style.transformOrigin = `${to.w / 2}px ${h.y - to.y}px`;
  box.style.opacity = "1";
  spark(h.x, h.y, 30, 190);
  const k = (h.r * 2) / orbD();
  const a = box.animate([{ opacity: 0, transform: "scale(.35)" }, { opacity: 1, transform: "none" }], { duration: 460, easing: EASE });
  const b = orbIn.animate([{ transform: "scale(1)", opacity: 1 }, { transform: `scale(${k})`, opacity: 0 }], { duration: 300, easing: "cubic-bezier(.4, 0, .2, 1)", fill: "forwards" });
  await Promise.all([a.finished, b.finished]).catch(() => {});
  orb.hidden = true;
  b.cancel();
}
/** The orb flies to (x, y) on an arc, leaving a trail, its eyes on where it is going. */
async function fly(x, y) {
  if (form !== "orb") await fold();
  const from = { ...orbAt };
  const dx = x - from.x, dy = y - from.y, dist = Math.hypot(dx, dy);
  if (dist < 2) return;
  if (still) { placeOrb({ x, y }); return; }
  // The arc bows upward, more for a longer flight.
  const lift = clamp(dist * 0.35, 40, 220);
  const c = { x: from.x + dx / 2, y: Math.max(orbD(), Math.min(from.y, y) - lift) };
  const ms = clamp(380 + dist * 0.55, 520, 1150);
  orb.classList.remove("is-float");
  look(dx / dist, dy / dist);
  // A crouch before it goes: it squashes down a little, like a ball about to bounce.
  await orbBody.animate([{ transform: "none" }, { transform: "scale(1.1, .9)" }], { duration: 130, easing: "cubic-bezier(.4, 0, .2, 1)", fill: "forwards" }).finished.catch(() => {});
  orb.classList.add("is-flying");
  let lastX = from.x, lastY = from.y, sq = 0;
  const done = await tween(ms, (t) => {
    const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
    const u = 1 - e;
    const px = u * u * from.x + 2 * u * e * c.x + e * e * x;
    const py = u * u * from.y + 2 * u * e * c.y + e * e * y;
    placeOrb({ x: px, y: py });
    const sp = Math.hypot(px - lastX, py - lastY);
    // It stretches along the way it is going, more the faster it goes, and eases between frames
    // so the stretch never flickers; the nebula inside swirls faster mid-flight.
    sq += (clamp(sp / 46, 0, 0.16) - sq) * 0.35;
    const a = Math.atan2(py - lastY, px - lastX);
    if (sp > 0.01) orbBody.style.transform = `rotate(${a}rad) scale(${1 + sq}, ${1 - sq * 0.75}) rotate(${-a}rad)`;
    cloudRate(1 + 2 * Math.sin(Math.PI * t));
    const n = Math.min(6, 1 + Math.floor(sp / 6));
    for (let i = 0; i < n; i++) spark(lastX + ((px - lastX) * i) / n, lastY + ((py - lastY) * i) / n, 1, 26, 1.1);
    lastX = px; lastY = py;
  });
  orb.classList.remove("is-flying");
  cloudRate(1);
  for (const an of orbBody.getAnimations()) an.cancel();
  const was = orbBody.style.transform || "none";
  orbBody.style.transform = "";
  look(null);
  if (!done) return;
  // It lands with a soft squash and a wobble back to round.
  await orbBody.animate([{ transform: was }, { transform: "scale(1.12, .88)", offset: 0.3 }, { transform: "scale(.96, 1.04)", offset: 0.65 }, { transform: "none" }], { duration: 460, easing: "ease-out" }).finished.catch(() => {});
}
/** Goes to a figure place: folds, flies, unfolds. */
const travel = async (to, as = "full") => { await fly(headOf(to).x, headOf(to).y); await unfold(to, as); };
const toCorner = () => travel(torsoRect(), "torso");

// ---- where it looks, what it wears, what it says ------------------------------------------------------
let held = false;
/** Looks toward a direction (-1…1 each way), or back at the pointer with null. */
function look(x, y = 0) {
  held = x != null;
  if (x == null) { view?.engine.attend(null, "pad"); eyes.style.setProperty("--ex", "0px"); eyes.style.setProperty("--ey", "0px"); return; }
  view?.engine.attend({ x, y }, "pad");
  const d = orbD();
  eyes.style.setProperty("--ex", `${x * d * 0.16}px`);
  eyes.style.setProperty("--ey", `${y * d * 0.12}px`);
}
// With nothing to look at, it watches the pointer, from its head or the orb.
let pendingPtr = 0;
addEventListener("pointermove", (e) => {
  if (held || pendingPtr) return;
  pendingPtr = requestAnimationFrame(() => {
    pendingPtr = 0;
    if (held) return;
    const h = form === "orb" ? orbAt : headOf(rect);
    const x = clamp((e.clientX - h.x) / (W() * 0.35), -1, 1), y = clamp((e.clientY - h.y) / (H() * 0.35), -1, 1);
    view?.engine.attend({ x, y }, "pad");
    const d = orbD();
    eyes.style.setProperty("--ex", `${x * d * 0.16}px`);
    eyes.style.setProperty("--ey", `${y * d * 0.12}px`);
  });
});
const wear = (slot, id) => { if (!view) return; style = { ...style, wear: { ...style.wear, [slot]: id } }; view.setStyle(style); };
const dress = (id) => { if (!view) return; style = B.withLook(style, B.LOOKS.find((l) => l.id === id)); view.setStyle(style); };
/** A speech bubble beside its head (or the orb), on the side with room. */
function say(text) {
  if (!text) { bubble.hidden = true; return; }
  bubble.hidden = false;
  bubble.textContent = text;
  const a = form === "orb" ? { x: orbAt.x, y: orbAt.y, r: orbD() / 2 } : headOf(rect);
  const bw = bubble.offsetWidth, bh = bubble.offsetHeight;
  const toLeft = a.x > W() / 2;
  const left = toLeft ? a.x - a.r - 14 - bw : a.x + a.r + 14;
  bubble.classList.toggle("is-right", !toLeft);
  bubble.style.setProperty("--bx", `${clamp(left, 8, W() - bw - 8)}px`);
  bubble.style.setProperty("--by", `${clamp(a.y - bh * 0.8, 130, H() - bh - 8)}px`);
}
function caption(k, t) { capK.textContent = k; cap.querySelector("span").textContent = t; }

// A word at a time, the way the Buddy talks everywhere (src/buddy/talk): Lens's own sample line.
async function talk(heard, reply, run) {
  say(`“${heard}”`);
  view?.setTalk("listening");
  await sleep(1600); if (run.off) return;
  view?.setTalk("thinking");
  say("…");
  await sleep(1200); if (run.off) return;
  view?.setTalk("speaking");
  const words = reply.split(/\s+/);
  for (let i = 1; i <= words.length; i++) {
    say(words.slice(0, i).join(" "));
    view?.engine.word();
    await sleep(260); if (run.off) return;
  }
  view?.setTalk("idle");
  await sleep(1800);
  say("");
}

// ---- where things are on the live desk ------------------------------------------------------------
const dockTop = () => { const f = desk.frame.getBoundingClientRect(); try { const p = desk.frame.contentDocument.querySelector(".dock-pill"); if (p) return f.top + p.getBoundingClientRect().top; } catch { /* not loaded */ } return H() - 72; };
const winRect = (app) => desk.byApp(app)?.el.getBoundingClientRect() ?? null;
/** Waits (up to `ms`) for a window to draw, so it never hops to an empty frame. */
async function drawn(app, ms = 9000) {
  const t0 = performance.now();
  while (performance.now() - t0 < ms) { if (desk.byApp(app)?.ready) return true; await sleep(120); }
  return false;
}
/** A window's place, as a share of the screen, that keeps it clear of the corner and the Dock. */
const spot = (fx, fy) => [side === "right" ? fx : 1 - fx - 0.4, Math.max(fy, 64 / Math.max(200, H() - 120))];

// ---- the scenes -------------------------------------------------------------------------------------
const SCENES = [
  ["Lens Buddy", "The Buddy from your phone, on your desktop: torso up, in the corner.", async (run) => {
    await sleep(900); if (run.off) return;
    view?.perform("hello");
    await sleep(3200);
  }],
  ["Lens Music", "Music starts. It flies to the Dock, puts its headphones on and dances.", async (run) => {
    desk.open("music", spot(0.12, 0.08));
    await drawn("music"); if (run.off) return;
    await sleep(500); if (run.off) return;
    const p = desk.dockIconAt("music");
    wear("head", "headphones");
    await travel(standAt(p ? p.x : W() / 2, dockTop())); if (run.off) return;
    view?.perform("nod");
    await sleep(1400); if (run.off) return;
    view?.perform("dance");
    await sleep(4600); if (run.off) return;
    await toCorner(); if (run.off) return;
    wear("head", "none");
    const m = desk.byApp("music");
    if (m) desk.close(m.id);
    await sleep(900);
  }],
  ["Lens Command", "Ask Lens. It stands by while Lens looks, then while it works.", async (run) => {
    desk.openCmd();
    await sleep(900); if (run.off) return;
    const c = desk.overs?.cmd?.el?.getBoundingClientRect?.();
    const right = c && c.width && c.right + 140 < W();
    const at = c && c.width ? standAt(right ? c.right + 70 : c.left - 70, c.bottom + 40) : standAt(W() * 0.75, H() * 0.6);
    wear("hand", "auto");
    await travel(at); if (run.off) return;
    look(right ? -0.9 : 0.9, 0.2);
    view?.setMagic("thinking");
    await sleep(2600); if (run.off) return;
    view?.setMagic("acting");
    await sleep(2600); if (run.off) return;
    view?.setMagic("done");
    view?.perform("cheer");
    look(null);
    await sleep(2000); if (run.off) return;
    desk.closeOver("cmd");
    view?.setMagic("idle");
    wear("hand", "none");
    await toCorner();
  }],
  ["Needs your OK", "Lens needs your OK. It goes to the card and waits with you.", async (run) => {
    desk.open("approval", spot(0.34, 0.1));
    await drawn("approval"); if (run.off) return;
    await sleep(300); if (run.off) return;
    const r = winRect("approval");
    const leftRoom = r && r.left > 150;
    const at = r ? standAt(leftRoom ? r.left - 70 : r.right + 70, r.bottom) : standAt(W() * 0.3, H() * 0.7);
    await travel(at); if (run.off) return;
    look(leftRoom ? 1 : -1, 0.3);
    view?.setMagic("waiting");
    view?.perform("point");
    await sleep(4200); if (run.off) return;
    view?.setMagic("done");
    view?.perform("nod");
    look(null);
    const w = desk.byApp("approval");
    if (w) desk.close(w.id);
    await sleep(900); if (run.off) return;
    view?.setMagic("idle");
    await toCorner();
  }],
  ["Focus", "A Focus session: a mug, and it keeps quiet in the corner.", async (run) => {
    desk.open("timer", spot(0.56, 0.08));
    wear("hand", "mug");
    await drawn("timer", 4000); if (run.off) return;
    look(side === "right" ? -0.5 : 0.5, -0.3);
    await sleep(4200); if (run.off) return;
    look(null);
    const w = desk.byApp("timer");
    if (w) desk.close(w.id);
    wear("hand", "none");
    await sleep(800);
  }],
  ["Your theme", "Change the theme and it changes with it.", async (run) => {
    const ps = await getPacks();
    const light = ps.find((p) => p.id === "alabaster-daylight");
    if (light) desk.setPack(light);
    view?.setLook(true);
    dress("chrome");
    view?.perform("surprised");
    await sleep(3600); if (run.off) return;
    const dark = ps.find((p) => p.id === "obsidian");
    if (dark) desk.setPack(dark);
    view?.setLook(false);
    dress("nebula");
    view?.perform("smile");
    await sleep(2400);
  }],
  ["New backdrop", "A new backdrop. It flies up for a look.", async (run) => {
    desk.nextWallpaper();
    await travel(standAt(W() * 0.5, dockTop())); if (run.off) return;
    view?.perform("lookAround");
    await sleep(3400); if (run.off) return;
    view?.perform("cheer");
    await sleep(2200); if (run.off) return;
    desk.resetWallpaper();
    await toCorner();
  }],
  ["Talk", "Talk to it, as on your phone.", async (run) => {
    await talk("What can you do?", "I can wave, dance, dress up and talk. For things done on your PC, Lens Magic is the one to ask.", run);
  }],
  ["Idle forms", "Left alone, it changes form: an orb that floats, a drift round the desk, a nap, then the other corner.", async (run) => {
    await sleep(800); if (run.off) return;
    await fold(); if (run.off) return;
    await fly(cornerOrb().x, cornerOrb().y); if (run.off) return;
    orb.classList.add("is-float");
    await sleep(2600); if (run.off) return;
    await fly(W() * 0.5, H() * 0.3); if (run.off) return;
    orb.classList.add("is-float");
    look(side === "right" ? -0.6 : 0.6, 0.4);
    await sleep(1600); if (run.off) return;
    look(null);
    const other = side === "right" ? "left" : "right";
    await fly(cornerOrb(other).x, cornerOrb(other).y); if (run.off) return;
    orb.classList.add("is-float", "is-asleep");
    held = true;
    await sleep(4200); if (run.off) return;
    held = false;
    orb.classList.remove("is-asleep");
    side = other;
    await unfold(torsoRect(), "torso"); if (run.off) return;
    view?.perform("stretch");
    await sleep(3000);
  }],
];

// ---- playing them -----------------------------------------------------------------------------------
const nav = $("#bdk-scenes");
nav.innerHTML = SCENES.map(([k], i) => `<button type="button" class="bdk-sc" data-i="${i}" title="${k}" aria-label="${k}">${i + 1}</button>`).join("");
const playBtn = $("#bdk-play");
// The caption sits on the same row as the scene keys, so it never covers a window.
const navW = () => document.documentElement.style.setProperty("--bdk-nav-w", `${$(".bdk-top").offsetWidth}px`);
navW();
addEventListener("resize", navW);
let run = { off: true };
let paused = q.get("hold") === "1";
function reset() {
  epoch++;
  for (const w of [...desk.wins.values()]) desk.close(w.id);
  desk.closeOver("cmd");
  say("");
  look(null);
  view?.setMagic("idle");
  view?.setTalk("idle");
  if (view) { style = startStyle(); view.setStyle(style); view.setLook(false); }
  for (const a of [...box.getAnimations(), ...orbIn.getAnimations(), ...orbBody.getAnimations()]) a.cancel();
  orbBody.style.transform = "";
  orb.classList.remove("is-flying");
  cloudRate(1);
  side = HOME_SIDE;
  form = "torso";
  box.style.opacity = "1";
  orb.hidden = true;
  orb.classList.remove("is-float", "is-asleep");
  place(torsoRect());
  // A scene cut short (a scene key, or a jump) leaves no theme or backdrop behind it.
  desk.resetWallpaper();
  if (desk.pack && desk.pack.id !== "obsidian") getPacks().then((ps) => { const dark = ps.find((p) => p.id === "obsidian"); if (dark) desk.setPack(dark); }).catch(() => {});
}
async function playFrom(i) {
  run.off = true;
  const me = (run = { off: false });
  reset();
  for (let n = i; !me.off; n = (n + 1) % SCENES.length) {
    nav.querySelectorAll(".bdk-sc").forEach((b, k) => b.setAttribute("aria-current", k === n ? "step" : "false"));
    caption(SCENES[n][0], SCENES[n][1]);
    await SCENES[n][2](me);
    if (me.off) return;
    await sleep(900);
    if (paused) { me.off = true; return; }
  }
}
// A key pressed while the desk is still loading picks the scene it starts on, instead of playing
// over empty frames and then being replaced by the first scene.
let loaded = false, picked = -1;
nav.addEventListener("click", (e) => { const b = e.target.closest(".bdk-sc"); if (!b) return; if (loaded) playFrom(+b.dataset.i); else picked = +b.dataset.i; });
playBtn.addEventListener("click", () => { paused = !paused; playBtn.setAttribute("aria-pressed", String(paused)); playBtn.title = paused ? "Play the scenes" : "Stop after this scene"; if (!paused && run.off && loaded) playFrom(0); });
playBtn.setAttribute("aria-pressed", String(paused));
addEventListener("keydown", (e) => { if (e.key === "Escape") location.href = "buddy.html"; });

// Start once the live Dock and Top Bar have drawn (the whole Lens interface loads first, which can take
// a while), so the first scene never plays over empty frames.
const start = clamp((Number(q.get("scene")) || 1) - 1, 0, SCENES.length - 1);
(async () => {
  caption("Lens Buddy", "Starting a live Lens desktop…");
  const t0 = performance.now();
  while (performance.now() - t0 < 30000) {
    if (desk.root.classList.contains("dock-live") && desk.root.classList.contains("top-live")) break;
    await sleep(200);
  }
  await sleep(600);
  loaded = true;
  playFrom(picked >= 0 ? picked : start);
})();
