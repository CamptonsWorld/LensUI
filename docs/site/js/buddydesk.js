// Lens Buddy on a live Lens desktop (buddy-desk.html, built only with LENS_SITE_BUDDY=1): the real
// Dock, Top Bar, windows and backdrop from js/desk.js, full screen, with the Buddy as Lens's own body
// on top. At rest it is the phone's Buddy, head and shoulders in a bottom corner; when Lens does
// something it hops out, full body, to where it happens (the Dock, a window, Lens Command, the
// approval card), then hops back. A mock-up of the plan's suggested features (docs/plans/lens-buddy.md,
// "the thirteenth ask"): the desktop is the real Lens; where the Buddy goes is the idea.
// Talk uses Lens's own sample lines. Nothing here touches your computer or is sent anywhere.
//   ?side=left       the corner on the left (right by default)
//   ?scene=<n>       start at a scene (1-based)    ?hold=1   start paused
import { createDesk, getPacks } from "./desk.js";
import { reducedMotion } from "./site.js";

const B = window.LensBuddy;
const q = new URLSearchParams(location.search);
const SIDE = q.get("side") === "left" ? "left" : "right";
const still = reducedMotion();
const $ = (s) => document.querySelector(s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const desk = createDesk($("#bdk-desk"), { label: "A live Lens desktop with Lens Buddy", layout: [], hint: false, minDesktop: 0, running: [] });
desk.setFull(true);

// ---- the Buddy ---------------------------------------------------------------------------------
const box = $("#bdk-buddy");
const fig = $("#bdk-fig");
const bubble = $("#bdk-bubble");
const cap = $("#bdk-cap");
const capK = $("#bdk-cap-k");
let style = B ? B.withLook(B.styleFor("ray"), B.LOOKS.find((l) => l.id === "nebula")) : null;
let view = null;
let form = "corner";
if (B) {
  view = B.mount(fig, { style, shot: "bust", light: false, level: "lively", turnable: false, follow: true });
  if (!view.ok) view = null;
}
if (!view) $("#bdk-none").hidden = false;

const W = () => innerWidth, H = () => innerHeight;
/** The figure's height standing full: a fifth of the screen, 150-260 px. Its box is measured from the renderer
 *  (a full shot's figure fills 64.5% of its box, feet 17.7% up, the box 0.633 as wide as tall). */
const figH = () => Math.max(150, Math.min(260, H() * 0.22));
const fullBox = () => { const h = figH() / 0.645; return { w: h * 0.633, h }; };
/** The phone's Buddy: head and shoulders, cut by the screen's bottom edge, in a corner. */
function cornerRect() {
  const s = Math.max(190, Math.min(300, H() * 0.3));
  return { x: SIDE === "right" ? W() - s - 18 : 18, y: H() - s + s * 0.06, w: s, h: s };
}
/** Standing full body with its feet at (x, feetY). */
function standAt(x, feetY) {
  const b = fullBox();
  return { x: Math.max(4, Math.min(W() - b.w - 4, x - b.w / 2)), y: feetY - b.h * (1 - 0.177), w: b.w, h: b.h };
}
let rect = cornerRect();
function place(r) {
  rect = r;
  Object.assign(box.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
}
place(rect);
addEventListener("resize", () => place(form === "corner" ? cornerRect() : rect));

/** Hops to a new place (and a new form), in an arc, like a jump. */
async function hop(to, shot) {
  const from = rect;
  form = shot === "full" ? "full" : "corner";
  if (view) view.setShot(shot);
  if (view && !still) view.perform("jump");
  place(to);
  if (still) return;
  const sx = from.w / to.w, dx = from.x - to.x + (from.w - to.w) / 2, dy = from.y - to.y + (from.h - to.h) / 2;
  const lift = Math.max(80, Math.abs(dx) * 0.18);
  const a = box.animate([
    { transform: `translate(${dx}px, ${dy}px) scale(${sx})` },
    { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - lift}px) scale(${(sx + 1) / 2})`, offset: 0.5 },
    { transform: "none" },
  ], { duration: 720, easing: "cubic-bezier(.3,.7,.4,1)" });
  await a.finished.catch(() => {});
}
const toCorner = () => hop(cornerRect(), "bust");
const wear = (slot, id) => { if (!view) return; style = { ...style, wear: { ...style.wear, [slot]: id } }; view.setStyle(style); };
const look = (id) => { if (!view) return; style = B.withLook(style, B.LOOKS.find((l) => l.id === id)); view.setStyle(style); };
const gaze = (x, y) => view?.engine.attend(x == null ? null : { x, y }, "pad");
function say(text) {
  if (!text) { bubble.hidden = true; return; }
  bubble.hidden = false;
  bubble.textContent = text;
  const r = box.getBoundingClientRect();
  bubble.style.setProperty("--bx", `${SIDE === "right" ? Math.min(r.left + r.width * 0.2, W() - 340) : r.left + r.width * 0.55}px`);
  bubble.style.setProperty("--by", `${H() - r.top + 6 - (form === "corner" ? r.height * 0.18 : 0)}px`);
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

// ---- the scenes -------------------------------------------------------------------------------------
const SCENES = [
  ["Lens Buddy", "The Buddy from your phone, on your desktop: head and shoulders in the corner.", async (run) => {
    await sleep(900); if (run.off) return;
    view?.perform("hello");
    await sleep(3200);
  }],
  ["Lens Music", "Music starts. It hops onto the Dock, headphones on.", async (run) => {
    desk.open("music", [0.2, 0.08]);
    await sleep(1600); if (run.off) return;
    const p = desk.dockIconAt("music");
    wear("head", "headphones");
    await hop(standAt(p ? p.x : W() / 2, dockTop()), "full"); if (run.off) return;
    view?.perform("nod");
    await sleep(1400); if (run.off) return;
    view?.perform("dance");
    await sleep(4600); if (run.off) return;
    wear("head", "none");
    await toCorner(); if (run.off) return;
    const m = desk.byApp("music");
    if (m) desk.close(m.id);
    await sleep(1200);
  }],
  ["Lens Command", "Ask Lens. It stands by while Lens looks, then while it works.", async (run) => {
    wear("head", "none");
    desk.openCmd();
    await sleep(700); if (run.off) return;
    const c = desk.overs?.cmd?.el?.getBoundingClientRect?.();
    const at = c && c.width ? standAt(c.right + 70, c.bottom) : standAt(W() * 0.75, H() * 0.6);
    wear("hand", "auto");
    await hop(at, "full"); if (run.off) return;
    gaze(-0.9, 0.2);
    view?.setMagic("thinking");
    await sleep(2600); if (run.off) return;
    view?.setMagic("acting");
    await sleep(2600); if (run.off) return;
    view?.setMagic("done");
    view?.perform("cheer");
    gaze(null);
    await sleep(2000); if (run.off) return;
    desk.closeOver("cmd");
    view?.setMagic("idle");
    wear("hand", "none");
    await toCorner();
  }],
  ["Needs your OK", "Lens needs your OK. It goes to the card and waits with you.", async (run) => {
    desk.open("approval", [0.36, 0.1]);
    await sleep(1100); if (run.off) return;
    const r = winRect("approval");
    const at = r ? standAt(r.left - 70, r.bottom) : standAt(W() * 0.3, H() * 0.7);
    await hop(at, "full"); if (run.off) return;
    gaze(1, 0.3);
    view?.setMagic("waiting");
    view?.perform("point");
    await sleep(4200); if (run.off) return;
    view?.setMagic("done");
    view?.perform("nod");
    gaze(null);
    const w = desk.byApp("approval");
    if (w) desk.close(w.id);
    await sleep(900); if (run.off) return;
    view?.setMagic("idle");
    await toCorner();
  }],
  ["Focus", "A Focus session: a mug, and it keeps quiet in the corner.", async (run) => {
    desk.open("timer", [0.62, 0.08]);
    wear("hand", "mug");
    await sleep(800); if (run.off) return;
    gaze(SIDE === "right" ? -0.4 : 0.4, 0.9);
    await sleep(4200); if (run.off) return;
    gaze(null);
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
    look("chrome");
    view?.perform("surprised");
    await sleep(3600); if (run.off) return;
    const dark = ps.find((p) => p.id === "obsidian");
    if (dark) desk.setPack(dark);
    view?.setLook(false);
    look("nebula");
    view?.perform("smile");
    await sleep(2400);
  }],
  ["New backdrop", "A new backdrop. It jumps up for a look.", async (run) => {
    desk.nextWallpaper();
    await hop(standAt(W() * 0.5, dockTop()), "full"); if (run.off) return;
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
  ["Away", "You've stepped away. It naps until you're back.", async (run) => {
    view?.perform("sleep");
    await sleep(5200); if (run.off) return;
    view?.perform("stretch");
    await sleep(2400);
  }],
];

// ---- playing them -----------------------------------------------------------------------------------
const nav = $("#bdk-scenes");
nav.innerHTML = SCENES.map(([k], i) => `<button type="button" class="bdk-sc" data-i="${i}" title="${k}">${i + 1}</button>`).join("");
const playBtn = $("#bdk-play");
let run = { off: true };
let paused = q.get("hold") === "1";
function reset() {
  for (const w of [...desk.wins.values()]) desk.close(w.id);
  desk.closeOver("cmd");
  say("");
  gaze(null);
  view?.setMagic("idle");
  view?.setTalk("idle");
  if (view) { style = B.withLook(B.styleFor("ray"), B.LOOKS.find((l) => l.id === "nebula")); view.setStyle(style); view.setShot("bust"); }
  view?.setLook(false);
  form = "corner";
  place(cornerRect());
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
nav.addEventListener("click", (e) => { const b = e.target.closest(".bdk-sc"); if (b) playFrom(+b.dataset.i); });
playBtn.addEventListener("click", () => { paused = !paused; playBtn.setAttribute("aria-pressed", String(paused)); playBtn.title = paused ? "Play the scenes" : "Stop after this scene"; if (!paused && run.off) playFrom(0); });
playBtn.setAttribute("aria-pressed", String(paused));
addEventListener("keydown", (e) => { if (e.key === "Escape") location.href = "buddy.html"; });

// Start once the desk's Dock has drawn, so the first hop knows where it is.
const start = Math.max(0, Math.min(SCENES.length - 1, (Number(q.get("scene")) || 1) - 1));
setTimeout(() => (paused && start === 0 ? (caption(SCENES[0][0], SCENES[0][1]), nav.querySelector(".bdk-sc").setAttribute("aria-current", "step")) : playFrom(start)), 1800);
