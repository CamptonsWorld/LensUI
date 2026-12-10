// The credits reel: Lens's open source credits rolling up the screen like the end of a film.
// Framework-free so the same file runs in Settings › About (CreditsPanel.tsx) and on the website
// (tools/site/build.mjs bundles it to live/credits-reel.js). Always dark, like a cinema.
//
// Keys: Space pauses, ↑/↓ change speed, Home starts over, Esc closes. With reduced motion it
// doesn't roll: the same credits sit in a column you scroll yourself.
import { reelBlocks, type Credits, type ReelBlock } from "./model";

const CSS = `
.lcr{position:fixed;inset:0;z-index:2147483000;background:#050507;color:#f4f4f5;overflow:hidden;font:400 17px/1.5 "Segoe UI Variable Text","Segoe UI",system-ui,sans-serif;-webkit-font-smoothing:antialiased;opacity:0;transition:opacity .5s ease}
.lcr.on{opacity:1}
.lcr::before,.lcr::after{content:"";position:absolute;left:0;right:0;height:22vh;z-index:2;pointer-events:none}
.lcr::before{top:0;background:linear-gradient(#050507,transparent)}
.lcr::after{bottom:0;background:linear-gradient(transparent,#050507)}
.lcr-glow{position:absolute;left:50%;bottom:-40vh;width:120vw;height:70vh;transform:translateX(-50%);border-radius:50%;background:radial-gradient(closest-side,rgb(129 140 248/.16),rgb(192 132 252/.07) 55%,transparent);pointer-events:none}
.lcr-roll{position:absolute;left:0;right:0;top:0;padding:100vh 24px 60vh;will-change:transform}
.lcr.still .lcr-roll{position:static;height:100%;overflow:auto;padding:18vh 24px 30vh;transform:none!important}
.lcr-col{max-width:760px;margin:0 auto;text-align:center}
.lcr-title{margin:0 0 8vh;font-weight:700;font-size:clamp(48px,9vw,104px);letter-spacing:-.04em;line-height:1.05}
.lcr-title span{display:inline-block;padding:0 .04em .06em;background:linear-gradient(90deg,#ff5f6d,#ff9f43,#ffd43b,#3ddc97,#38bdf8,#818cf8,#c084fc);-webkit-background-clip:text;background-clip:text;color:transparent}
.lcr-col>.lcr-title:last-child{margin:14vh 0 0}
.lcr-title small{display:block;margin-top:14px;font-size:15px;font-weight:500;letter-spacing:.32em;text-transform:uppercase;color:#8e8e98}
.lcr-h{margin:13vh 0 4vh;font-size:13px;font-weight:600;letter-spacing:.32em;text-transform:uppercase;color:#8e8e98}
.lcr-pairs{display:grid;grid-template-columns:1fr 1fr;column-gap:28px;row-gap:14px;margin:0}
.lcr-pairs dt{text-align:right;font-weight:650;color:#f4f4f5}
.lcr-pairs dd{margin:0;text-align:left;color:#b6b6bf}
.lcr-names{display:grid;grid-template-columns:repeat(var(--cols,3),1fr);gap:10px 28px;margin:0;padding:0;list-style:none;color:#d4d4d8;font-size:15px}
.lcr-names li{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lcr-line{max-width:34ch;margin:0 auto;font-size:20px;color:#d4d4d8;text-wrap:balance}
.lcr-bar{position:absolute;right:20px;bottom:20px;z-index:3;display:flex;gap:6px;opacity:.35;transition:opacity .25s}
.lcr:hover .lcr-bar,.lcr-bar:focus-within{opacity:1}
.lcr-bar button{display:grid;place-items:center;height:36px;min-width:36px;padding:0 12px;border:0;border-radius:999px;background:rgb(255 255 255/.1);color:#f4f4f5;font:600 13px/1 inherit;font-family:inherit;cursor:pointer}
.lcr-bar button:hover{background:rgb(255 255 255/.18)}
.lcr-bar button:focus-visible{outline:2px solid #818cf8;outline-offset:2px}
@media (max-width:640px){.lcr-names{--cols:2!important}.lcr-pairs{grid-template-columns:1fr;row-gap:2px}.lcr-pairs dt,.lcr-pairs dd{text-align:center}.lcr-pairs dd{margin-bottom:12px}}
`;

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

function block(b: ReelBlock): HTMLElement {
  switch (b.kind) {
    case "title": {
      const h = el("h2", "lcr-title");
      h.append(el("span", undefined, b.text));
      if (b.sub) h.append(el("small", undefined, b.sub));
      return h;
    }
    case "heading":
      return el("h3", "lcr-h", b.text);
    case "pairs": {
      const dl = el("dl", "lcr-pairs");
      for (const [a, z] of b.rows) dl.append(el("dt", undefined, a), el("dd", undefined, z));
      return dl;
    }
    case "names": {
      const ul = el("ul", "lcr-names");
      ul.style.setProperty("--cols", String(b.cols));
      for (const n of b.names) ul.append(el("li", undefined, n));
      return ul;
    }
    case "line":
      return el("p", "lcr-line", b.text);
  }
}

export interface ReelOptions {
  maker?: string;
  /** Pixels per second at normal speed. */
  speed?: number;
  /** Called after the reel has closed (Esc, the close button, or the end). */
  onClose?: () => void;
  /** Force the still (scroll-it-yourself) version; defaults to the reduced-motion setting. */
  still?: boolean;
}

/** Opens the reel over the whole page. Returns a function that closes it. */
export function playCredits(credits: Credits, opts: ReelOptions = {}): () => void {
  const doc = document;
  if (!doc.getElementById("lcr-css")) {
    const s = el("style");
    s.id = "lcr-css";
    s.textContent = CSS;
    doc.head.append(s);
  }
  const still = opts.still ?? matchMedia("(prefers-reduced-motion: reduce)").matches;
  const root = el("div", `lcr${still ? " still" : ""}`);
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  root.setAttribute("aria-label", "Open source credits");
  root.tabIndex = -1;
  const roll = el("div", "lcr-roll");
  const col = el("div", "lcr-col");
  for (const b of reelBlocks(credits, opts.maker)) col.append(block(b));
  roll.append(col);
  const bar = el("div", "lcr-bar");
  const pauseBtn = el("button", undefined, "Pause");
  const slower = el("button", undefined, "−");
  const faster = el("button", undefined, "+");
  const close = el("button", undefined, "Close");
  slower.setAttribute("aria-label", "Slower");
  faster.setAttribute("aria-label", "Faster");
  if (still) bar.append(close);
  else bar.append(slower, pauseBtn, faster, close);
  root.append(el("div", "lcr-glow"), roll, bar);
  const before = doc.activeElement as HTMLElement | null;
  doc.body.append(root);
  requestAnimationFrame(() => root.classList.add("on"));
  root.focus();

  const base = opts.speed ?? 46;
  let rate = 1;
  let paused = false;
  let y = 0;
  let last = performance.now();
  let raf = 0;
  let closed = false;

  // The reel stops with its last line ("Thank you.") in the middle of the screen.
  const endY = () => { const last = col.lastElementChild as HTMLElement | null; return last ? Math.max(0, last.offsetTop + last.offsetHeight / 2 - root.clientHeight / 2) : 0; };
  const tick = (t: number) => {
    const dt = Math.min(0.1, (t - last) / 1000);
    last = t;
    if (!paused) {
      y += base * rate * dt;
      const end = endY();
      if (y >= end) { y = end; paused = true; pauseBtn.textContent = "Play"; }
      roll.style.transform = `translate3d(0,${-y}px,0)`;
    }
    raf = requestAnimationFrame(tick);
  };
  const setPaused = (p: boolean) => { paused = p; pauseBtn.textContent = p ? "Play" : "Pause"; if (!p && y >= endY() - 1) y = 0; };
  const speed = (d: number) => { rate = Math.max(0.25, Math.min(6, rate * (d > 0 ? 1.5 : 1 / 1.5))); };

  const done = () => {
    if (closed) return;
    closed = true;
    cancelAnimationFrame(raf);
    doc.removeEventListener("keydown", onKey, true);
    root.classList.remove("on");
    setTimeout(() => root.remove(), 450);
    before?.focus?.();
    opts.onClose?.();
  };
  const onKey = (e: KeyboardEvent) => {
    const k = e.key;
    if (k === "Escape") done();
    else if (still) return;
    else if (k === " " || k === "k") setPaused(!paused);
    else if (k === "ArrowUp" || k === "+" || k === "=") speed(1);
    else if (k === "ArrowDown" || k === "-") speed(-1);
    else if (k === "Home") { y = 0; setPaused(false); }
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  doc.addEventListener("keydown", onKey, true);
  pauseBtn.onclick = () => setPaused(!paused);
  slower.onclick = () => speed(-1);
  faster.onclick = () => speed(1);
  close.onclick = done;
  // A wheel nudges the reel instead of fighting it.
  if (!still) root.addEventListener("wheel", (e) => { y = Math.max(0, Math.min(endY(), y + e.deltaY)); roll.style.transform = `translate3d(0,${-y}px,0)`; e.preventDefault(); }, { passive: false });
  if (!still) raf = requestAnimationFrame((t) => { last = t; tick(t); });
  return done;
}
