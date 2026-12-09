// The Forum and Chat pages: one real Lens window each (a frame from live/app/), shown at its true
// size and scaled to fit, with a row of scenes above it. The frame follows the site's light/dark switch.
import { isLight } from "./site.js";

const preset = () => (isLight() ? "alabaster-daylight" : "obsidian");
/** forum.html#topic/12 opens that topic in the frame (data-deep="topic"). */
const deep = (box) => (box.dataset.deep === "topic" && /^#topic\/(\d+)$/.exec(location.hash)?.[1]) || "";
const url = (src, box) => new URL(`live/app/${src}&preset=${preset()}${deep(box) ? `&topic=${deep(box)}` : ""}`, document.baseURI).href;

for (const box of document.querySelectorAll("[data-cm]")) {
  const stage = box.querySelector(".xstage"), holder = stage.querySelector(".xf");
  const inner = Object.assign(document.createElement("div"), { className: "xstage-in" });
  inner.append(holder);
  stage.append(inner);
  const frame = document.createElement("iframe");
  frame.title = holder.getAttribute("aria-label");
  holder.append(frame);
  const fit = () => {
    const W = +stage.dataset.w, H = +stage.dataset.h, k = Math.min(1, stage.clientWidth / W);
    inner.style.width = `${W}px`; inner.style.height = `${H}px`;
    inner.style.transform = `scale(${k})`;
    inner.style.left = `${Math.max(0, (stage.clientWidth - W * k) / 2)}px`;
    stage.style.height = `${Math.round(H * k)}px`;
  };
  const show = (src) => { holder.dataset.xf = src; holder.classList.remove("is-ready"); frame.src = url(src, box); fit(); };
  new ResizeObserver(fit).observe(stage);
  addEventListener("message", (e) => { if (e.origin === location.origin && e.source === frame.contentWindow && e.data?.lens === "win" && e.data.a === "ready") holder.classList.add("is-ready"); });
  for (const b of box.querySelectorAll(".cm-scenes button")) {
    b.addEventListener("click", () => {
      box.querySelectorAll(".cm-scenes button").forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
      stage.dataset.w = b.dataset.w; stage.dataset.h = b.dataset.h;
      holder.setAttribute("aria-label", b.dataset.label); frame.title = b.dataset.label;
      show(b.dataset.src);
    });
  }
  new MutationObserver(() => show(holder.dataset.xf)).observe(document.documentElement, { attributes: true, attributeFilter: ["data-scheme"] });
  if (box.dataset.deep) addEventListener("hashchange", () => show(holder.dataset.xf));
  show(holder.dataset.xf);
}
