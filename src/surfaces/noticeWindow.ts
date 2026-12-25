// The see-through windows a notification is drawn in (src-tauri/src/app/notices.rs,
// docs/plans/notifications.md). The page tells Lens Core which part its cards fill; clicks anywhere
// else in the window go to the app underneath.
import { useEffect, useRef, type RefObject } from "react";
import { invoke } from "@tauri-apps/api/core";
import { quiet } from "../failsafe/calls";

export type Area = [number, number, number, number];

/** Pure: the smallest box around `boxes` (x, y, width, height), or null when there are none. */
export function areaOf(boxes: { left: number; top: number; right: number; bottom: number }[]): Area | null {
  const real = boxes.filter((b) => b.right > b.left && b.bottom > b.top);
  if (!real.length) return null;
  const l = Math.floor(Math.min(...real.map((b) => b.left)));
  const t = Math.floor(Math.min(...real.map((b) => b.top)));
  return [l, t, Math.ceil(Math.max(...real.map((b) => b.right))) - l, Math.ceil(Math.max(...real.map((b) => b.bottom))) - t];
}

/** Layout box of an element inside the page: unlike getBoundingClientRect it ignores a slide in progress. */
function restBox(el: HTMLElement) {
  let left = 0;
  let top = 0;
  for (let n: HTMLElement | null = el; n; n = n.offsetParent as HTMLElement | null) {
    left += n.offsetLeft;
    top += n.offsetTop;
  }
  return { left, top, right: left + el.offsetWidth, bottom: top + el.offsetHeight };
}

/** Keeps Lens Core told where the elements matching `selector` inside `root` are. */
export function useNoticeArea(label: "notifications" | "approval" | "voicehud", root: RefObject<HTMLElement | null>, selector: string): void {
  const last = useRef<string | null>(null);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const report = () => {
      const area = areaOf(Array.from(el.querySelectorAll<HTMLElement>(selector)).map(restBox));
      const key = JSON.stringify(area);
      if (key === last.current) return;
      last.current = key;
      invoke("notice_area_cmd", { label, area }).catch(quiet);
    };
    const sizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(report);
    const track = () => {
      sizes?.disconnect();
      el.querySelectorAll(selector).forEach((n) => sizes?.observe(n));
      report();
    };
    const nodes = new MutationObserver(track);
    nodes.observe(el, { childList: true, subtree: true, attributeFilter: ["data-leaving"] });
    track();
    return () => {
      nodes.disconnect();
      sizes?.disconnect();
    };
  }, [label, root, selector]);
}
