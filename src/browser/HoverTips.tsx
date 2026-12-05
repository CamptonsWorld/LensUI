// Hover tooltips for the whole Lens Browser frame (2026-12-05, Campton: "needs hover tooltips").
//
// One listener for the frame instead of a wrapper on every button. Any button, link or
// role="button" that has an aria-label (or a data-tip) gets a small Obsidian pill after a short
// rest, the same way Chrome shows its own. Once one has shown, the next one shows at once while
// the pointer moves along a row of icons. A control whose visible text already says the same
// thing gets no pill, and a truncated tab or chat name shows its full text.
//
// The page is a separate native view drawn above this frame, so a pill never lands on the page
// area unless the control itself sits inside it (the new tab, Settings): it tries below, above,
// right and left, and takes the first spot that stays on the frame. DESIGN.md: never a native
// title tooltip; aria-label carries the meaning, so the pill is hidden from screen readers.
import { useEffect, useRef, useState } from "react";

const TARGET = "button, a[href], [role='button'], [role='menuitem'], [role='tab'], [data-tip]";
const REST_MS = 450;
const WARM_MS = 600;
const GAP = 8;
const EDGE = 6;

type Rect = { left: number; top: number; right: number; bottom: number };
type Tip = { text: string; x: number; y: number; side: Side };
type Side = "below" | "above" | "right" | "left";

const norm = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim().toLowerCase();

/** The words a pill would show for this control, or "" when it needs none. */
export function tipText(el: Element): string {
  if (el.closest("[data-no-tip]")) return "";
  if ((el as HTMLButtonElement).disabled && !el.hasAttribute("data-tip")) return "";
  const explicit = el.getAttribute("data-tip");
  if (explicit) return explicit.trim();
  const label = el.getAttribute("aria-label")?.trim() ?? "";
  const visible = norm(el.textContent);
  // A truncated name (tab, chat, folder) shows in full.
  const name = el.querySelector<HTMLElement>(".lb-tab-title, .lb-hchat-title, .lb-tile-name");
  if (name && name.scrollWidth > name.clientWidth + 1) return name.textContent?.trim() ?? "";
  if (!label) return "";
  // Visible text that already says it: no pill.
  if (visible && (visible === norm(label) || norm(label).startsWith(visible) && visible.length >= norm(label).length * 0.6)) return "";
  return label;
}

const overlaps = (a: Rect, b: Rect) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

/** Where the pill goes: the first side that fits the window and stays off the page area. */
export function placeTip(target: Rect, size: { w: number; h: number }, win: { w: number; h: number }, avoid: Rect | null): { x: number; y: number; side: Side } {
  const cx = (target.left + target.right) / 2;
  const cy = (target.top + target.bottom) / 2;
  const clampX = (x: number) => Math.min(Math.max(EDGE, x), win.w - size.w - EDGE);
  const clampY = (y: number) => Math.min(Math.max(EDGE, y), win.h - size.h - EDGE);
  const spots: { side: Side; x: number; y: number }[] = [
    { side: "below", x: clampX(cx - size.w / 2), y: target.bottom + GAP },
    { side: "above", x: clampX(cx - size.w / 2), y: target.top - GAP - size.h },
    { side: "right", x: target.right + GAP, y: clampY(cy - size.h / 2) },
    { side: "left", x: target.left - GAP - size.w, y: clampY(cy - size.h / 2) },
  ];
  const fits = (s: { x: number; y: number }) => {
    const r = { left: s.x, top: s.y, right: s.x + size.w, bottom: s.y + size.h };
    if (r.left < EDGE - 0.5 || r.top < EDGE - 0.5 || r.right > win.w - EDGE + 0.5 || r.bottom > win.h - EDGE + 0.5) return false;
    return !avoid || !overlaps(r, avoid);
  };
  const pick = spots.find(fits) ?? spots.find((s) => s.y >= 0 && s.y + size.h <= win.h) ?? spots[0];
  return { side: pick.side, x: Math.round(pick.x), y: Math.round(pick.y) };
}

export function HoverTips({ root }: { root: React.RefObject<HTMLElement | null> }) {
  const [tip, setTip] = useState<Tip | null>(null);
  const [measure, setMeasure] = useState<{ text: string; el: Element } | null>(null);
  const pillRef = useRef<HTMLDivElement | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const current = useRef<Element | null>(null);
  const lastHide = useRef(0);

  useEffect(() => {
    const host = root.current;
    if (!host) return;
    const clear = () => {
      window.clearTimeout(timer.current);
      if (current.current) lastHide.current = performance.now();
      current.current = null;
      setMeasure(null);
      setTip(null);
    };
    const arm = (el: Element) => {
      if (current.current === el) return;
      const text = tipText(el);
      window.clearTimeout(timer.current);
      if (!text) {
        if (current.current) clear();
        return;
      }
      const warm = performance.now() - lastHide.current < WARM_MS || current.current !== null;
      current.current = el;
      setTip(null);
      if (!warm) setMeasure(null);
      const show = () => {
        if (current.current === el && el.isConnected) setMeasure({ text, el });
      };
      if (warm) show();
      else timer.current = window.setTimeout(show, REST_MS);
    };
    const over = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const el = (e.target as Element | null)?.closest?.(TARGET);
      if (el && host.contains(el)) arm(el);
      else if (current.current) clear();
    };
    const focus = (e: FocusEvent) => {
      const el = e.target as Element | null;
      if (el && el.matches?.(":focus-visible") && el.matches(TARGET)) arm(el);
    };
    const leave = (e: PointerEvent) => {
      if (!e.relatedTarget || !host.contains(e.relatedTarget as Node)) clear();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter" || e.key === " ") clear();
    };
    host.addEventListener("pointerover", over);
    host.addEventListener("pointerleave", leave);
    host.addEventListener("pointerdown", clear, true);
    host.addEventListener("focusin", focus);
    host.addEventListener("focusout", clear);
    host.addEventListener("wheel", clear, { passive: true });
    window.addEventListener("keydown", key, true);
    window.addEventListener("blur", clear);
    window.addEventListener("resize", clear);
    return () => {
      window.clearTimeout(timer.current);
      host.removeEventListener("pointerover", over);
      host.removeEventListener("pointerleave", leave);
      host.removeEventListener("pointerdown", clear, true);
      host.removeEventListener("focusin", focus);
      host.removeEventListener("focusout", clear);
      host.removeEventListener("wheel", clear);
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("blur", clear);
      window.removeEventListener("resize", clear);
    };
  }, [root]);

  // Measure the pill off screen, then place it.
  useEffect(() => {
    if (!measure || !pillRef.current) return;
    const pill = pillRef.current.getBoundingClientRect();
    const t = measure.el.getBoundingClientRect();
    const page = root.current?.querySelector(".lb-page");
    const avoid = page && !page.contains(measure.el) ? page.getBoundingClientRect() : null;
    const spot = placeTip(t, { w: pill.width, h: pill.height }, { w: window.innerWidth, h: window.innerHeight }, avoid);
    setTip({ text: measure.text, ...spot });
  }, [measure, root]);

  if (!measure) return null;
  return (
    <div
      ref={pillRef}
      className={`lb-hovertip${tip ? ` is-shown is-${tip.side}` : ""}`}
      aria-hidden="true"
      style={tip ? { left: tip.x, top: tip.y } : { left: -9999, top: -9999 }}
    >
      {measure.text}
    </div>
  );
}
