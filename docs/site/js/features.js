// features.html: clips play only when asked (click, or hover with a mouse), and the side list
// marks the section you're reading.
import { reducedMotion } from "./site.js";

{
  const fine = matchMedia("(hover: hover) and (pointer: fine)");
  const playing = new Set();
  const label = (f, from, to) => { const b = f.querySelector(".clip-play"); b.setAttribute("aria-label", b.getAttribute("aria-label").replace(from, to)); };
  const stop = (f) => { f.querySelector("video").pause(); f.classList.remove("is-playing"); playing.delete(f); label(f, /^Pause/, "Play"); };
  const play = (f) => f.querySelector("video").play().then(() => { f.classList.add("is-playing"); playing.add(f); label(f, /^Play/, "Pause"); }).catch(() => {});
  for (const f of document.querySelectorAll("[data-clip]")) {
    let pinned = false;
    const toggle = () => { if (playing.has(f)) { pinned = false; stop(f); } else { pinned = true; play(f); } };
    f.querySelector(".clip-play").addEventListener("click", toggle);
    f.querySelector("video").addEventListener("click", toggle);
    f.addEventListener("pointerenter", () => { if (fine.matches && !reducedMotion() && !playing.has(f)) play(f); });
    f.addEventListener("pointerleave", () => { if (!pinned && playing.has(f)) stop(f); });
  }
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (!e.isIntersecting && playing.has(e.target)) stop(e.target); }), { threshold: 0.1 });
  document.querySelectorAll("[data-clip]").forEach((f) => io.observe(f));
}

{
  const links = new Map([...document.querySelectorAll(".ft-nav a[href^='#']")].map((a) => [a.getAttribute("href").slice(1), a]));
  const secs = [...links.keys()].map((id) => document.getElementById(id)).filter(Boolean);
  const mark = () => {
    const nav = document.querySelector(".ft-nav"), row = nav && getComputedStyle(nav).position === "sticky" && nav.scrollWidth > nav.clientWidth;
    const head = 72 + (row ? nav.offsetHeight : 0) + 24;
    let cur = secs[0];
    for (const s of secs) if (s.getBoundingClientRect().top - head <= 0) cur = s;
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) cur = secs[secs.length - 1];
    for (const [id, a] of links) a.toggleAttribute("aria-current", id === cur?.id);
    const a = links.get(cur?.id);
    if (a && nav) {
      const r = a.getBoundingClientRect(), n = nav.getBoundingClientRect();
      if (nav.scrollWidth > nav.clientWidth + 1 && (r.left < n.left || r.right > n.right)) nav.scrollLeft += r.left - n.left - n.width / 2 + r.width / 2;
      else if (nav.scrollHeight > nav.clientHeight + 1 && (r.top < n.top || r.bottom > n.bottom)) nav.scrollTop += r.top - n.top - n.height / 2;
    }
  };
  let raf = 0;
  addEventListener("scroll", () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; mark(); }); }, { passive: true });
  mark();
}
