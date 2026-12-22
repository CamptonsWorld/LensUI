// The Magic selection bar (docs/plans/SELECTION_BAR.md): Copy (and Paste or Cut where they'd
// work), Search, your actions and More, in one matte pill just below the end of a selection.
// Words on the buttons by default, and drawn against what is behind it: a light bar over a dark
// page, a dark bar over a light one (§1.1).
// Window label "bubble" (non-activating: the app keeps the caret, the selection and the keys).
//
// The backend sends lens://selection/bar with what the bar may offer (never the text). The page
// lays itself out invisibly, reports its size (selection_bar_fit), and only then is the window
// placed and shown without activation; the pill then rises 4 px from the selection end. It leaves
// the same way: the page fades out, and only once nothing is drawn does the window go
// (selection_bar_gone). So the window is only ever shown or hidden while it is empty, and no old
// frame can flash.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { emit, listen } from "@tauri-apps/api/event";
import {
  ArrowLeftRight, Check, ClipboardPaste, Code, Copy, Equal, FolderOpen, Globe, Mail, MoreHorizontal, Palette, Scissors, Search, type LucideIcon,
} from "lucide-react";
import { useLensState } from "../../hooks/useLensState";
import { ActionIcon } from "../../context/ActionIcon";
import { contextMenuGet, contextMenuRecordUse } from "../../context/contract";
import { DEFAULT_PREFS, type MenuPrefs, type UsageCounts } from "../../context/actions";
import { clearPose, glide, glideOut, type GlideHandle } from "../../ui/motion";
import type { BarPlaced, BarShow } from "../../types/generated";
import { CONFIRMS, CONFIRM_MS, barSettings, barView, hotkeyHint, pageKey, riseFrom, runFor, weightOf, type BarButton } from "./model";
import { oops } from "../../ui/oops";
import { press } from "./press";
import "./selectionBar.css";

export const EVT_SHOW = "lens://selection/bar";
export const EVT_HIDE = "lens://selection/bar-hide";
export const EVT_NEAR = "lens://selection/bar-near";

/** Rust: `commands::selection_bar::BarHide`. */
interface BarHide {
  seq: number;
  reason: string;
}

/** Resolves once what was just drawn is on screen; a hidden window draws nothing, so never waits long. */
function painted(): Promise<void> {
  return new Promise((done) => {
    const t = window.setTimeout(done, 50);
    requestAnimationFrame(() => requestAnimationFrame(() => { window.clearTimeout(t); done(); }));
  });
}

const ICONS: Record<string, LucideIcon> = {
  scissors: Scissors, copy: Copy, "clipboard-paste": ClipboardPaste, search: Search, globe: Globe, mail: Mail, palette: Palette,
  "folder-open": FolderOpen, equal: Equal, "arrow-left-right": ArrowLeftRight, code: Code,
};

function Icon({ name }: { name: string }) {
  const I = ICONS[name];
  return I ? <I size={15} strokeWidth={2.4} aria-hidden /> : <ActionIcon name={name} size={15} />;
}

export interface SelectionBarInitial {
  show: BarShow;
  /** Parity scenes: start with More open, or a hover tip shown. */
  more?: boolean;
  tip?: string;
  above?: boolean;
  /** Parity scenes: settings on top of the config's. */
  settings?: Partial<import("../../types/generated").SelectionBarConfig>;
  /** Drawn inside a page (the Settings preview), not as the bar's own window. */
  embedded?: boolean;
}

export function SelectionBar({ initial }: { initial?: SelectionBarInitial } = {}) {
  const { config } = useLensState();
  const settings = useMemo(() => barSettings(initial?.settings ? ({ ...config, selectionBar: { ...(config as { selectionBar?: object } | null)?.selectionBar, ...initial.settings } } as never) : config), [config, initial?.settings]);
  const [show, setShow] = useState<BarShow | null>(initial?.show ?? null);
  const [moreOpen, setMoreOpen] = useState(!!initial?.more);
  const [tip, setTip] = useState<{ id: string; text: string } | null>(initial?.tip ? { id: "paste", text: initial.tip } : null);
  const [prefs, setPrefs] = useState<MenuPrefs>(DEFAULT_PREFS);
  const [usage, setUsage] = useState<UsageCounts>({});
  const pill = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const fitted = useRef<string>("");
  /** The bar's window is on screen for this offer (0 = none). */
  const up = useRef(0);
  /** Closed before its window had answered. */
  const closed = useRef(0);
  const motion = useRef<GlideHandle | null>(null);
  const [near, setNear] = useState(true);
  const [moreUp, setMoreUp] = useState(false);
  /** The button whose action just worked. */
  const [done, setDone] = useState<string | null>(null);
  const preview = !!initial;

  useEffect(() => {
    if (preview) return;
    let alive = true;
    const subs = [
      listen<BarShow>(EVT_SHOW, (e) => {
        motion.current?.cancel();
        motion.current = null;
        setMoreOpen(false);
        setMoreUp(false);
        setTip(null);
        setDone(null);
        setNear(true);
        setShow(e.payload);
      }),
      listen<BarHide>(EVT_HIDE, async (e) => {
        const { seq } = e.payload;
        closed.current = seq;
        if (up.current !== seq) return;
        motion.current?.cancel();
        const out = glideOut(pill.current, { y: 2, opacity: 0 }, { duration: "exit", ease: "close" });
        motion.current = out;
        await out.finished;
        // A newer selection took the window during the fade: it is that one's now.
        if (up.current !== seq || motion.current !== out) return;
        up.current = 0;
        setShow((cur) => (cur?.seq === seq ? null : cur));
        setMoreOpen(false);
        await painted();
        void invoke("selection_bar_gone", { seq }).catch(oops("selection bar close"));
      }),
      listen<boolean>(EVT_NEAR, (e) => setNear(e.payload)),
    ];
    // A window built for the first selection mounts after the event: ask for it.
    invoke<BarShow | null>("selection_bar_state").then((s) => alive && s && setShow((cur) => cur ?? s)).catch(() => {});
    contextMenuGet()
      .then((m) => {
        if (!alive) return;
        if (m?.prefs) setPrefs({ ...DEFAULT_PREFS, ...m.prefs });
        setUsage(m?.usage ?? {});
      })
      .catch(() => {});
    return () => {
      alive = false;
      subs.forEach((p) => p.then((u) => u()).catch(() => {}));
    };
  }, [preview]);

  const view = useMemo(() => (show ? barView(show, settings, prefs, usage) : null), [show, settings, prefs, usage]);

  // Measure, then ask the backend to place and show the window; then rise into place.
  useLayoutEffect(() => {
    if (!show || !pill.current || !box.current) return;
    const key = `${show.seq}:${moreOpen ? 1 : 0}`;
    if (fitted.current === key) return;
    fitted.current = key;
    const el = pill.current;
    if (preview) {
      glide(el, { y: riseFrom(!!initial?.above), opacity: 0 }, { y: 0, opacity: 1 }, { duration: "pop", ease: "open" });
      return;
    }
    // The pill's own size: Lens Core adds the see-through edge its shadow needs.
    // Words rarely end on a whole pixel and offsetWidth rounds, sometimes down: the window would come
    // out a pixel short. The computed size keeps the fraction and ignores the rise's transform.
    const roundUp = (exact: string, whole: number) => Math.ceil(Math.max(whole, parseFloat(exact) || 0));
    const fit = () => {
      const { width, height } = getComputedStyle(el);
      return invoke<BarPlaced>("selection_bar_fit", { seq: show.seq, width: roundUp(width, el.offsetWidth), height: roundUp(height, el.offsetHeight) });
    };
    if (up.current === show.seq) {
      void fit().catch(oops("selection bar resize")); // More opened or closed
      return;
    }
    // Invisible until the window is in place. If the last bar's window is still up, let it draw
    // empty before it moves.
    clearPose(el);
    el.style.opacity = "0";
    const wait = up.current ? painted() : Promise.resolve();
    void wait
      .then(() => (fitted.current === key ? fit() : null))
      .then((p) => {
        if (!p || fitted.current !== key) return;
        if (!p.shown) {
          setShow((cur) => (cur?.seq === show.seq ? null : cur));
          return;
        }
        if (closed.current === show.seq) {
          setShow((cur) => (cur?.seq === show.seq ? null : cur));
          void invoke("selection_bar_gone", { seq: show.seq }).catch(oops("selection bar close"));
          return;
        }
        up.current = show.seq;
        setMoreUp(p.moreUp);
        clearPose(el);
        motion.current = glide(el, { y: riseFrom(p.above), opacity: 0 }, { y: 0, opacity: 1 }, { duration: "pop", ease: "open" });
      })
      .catch(() => {});
  }, [show, moreOpen, preview, initial?.above]);

  if (!show || !view) return null;

  const hideBar = (reason: string) => {
    if (!preview) void invoke("selection_bar_hide", { reason }).catch(() => {});
  };

  const run = async (b: BarButton) => {
    if (preview) return;
    if (settings.learn && b.kind !== "clip" && b.kind !== "more") void contextMenuRecordUse(b.id).catch(() => {});
    const r = runFor(b, view.preview);
    try {
      switch (r.type) {
        case "more":
          setMoreOpen((o) => !o);
          return;
        case "backend":
          await invoke<string>("selection_bar_run", { action: r.action });
          if (r.action in CONFIRMS) {
            setDone(b.id);
            const seq = show.seq;
            window.setTimeout(() => up.current === seq && hideBar("action"), CONFIRM_MS);
          }
          return;
        case "search":
          await invoke("magic_search_open", { query: null, action: null });
          return;
        case "answer":
          await invoke("magic_search_open", { query: null, action: r.action });
          return;
        case "browser":
          hideBar("action");
          await invoke("browser_open", { url: r.url });
          return;
        case "command":
          hideBar("action");
          await invoke("show_command_cmd", { payload: { layout: "mini", anchor: "cursor", text: r.text || undefined } });
          return;
      }
    } catch (e) {
      hideBar("action");
      void emit("lens://shelf/notice", String(e)).catch(() => {});
    }
  };

  const hover = (b: BarButton) => {
    if (view.labels === "hover") setTip({ id: b.id, text: b.label });
    if (b.id === "paste" && show.pastePreview && !preview) {
      invoke<string | null>("selection_bar_paste_preview")
        .then((t) => t && setTip({ id: "paste", text: `Paste “${t}”` }))
        .catch(() => {});
    }
  };

  // One status line under the buttons, the same height whatever it says (so the window never
  // resizes on hover): the smart preview, or the label of the button you point at. A bar whose
  // buttons already carry their words has no line unless there is a preview to show.
  const words = view.labels === "always" || view.labels === "text";
  const statusLine = !!(view.preview?.preview || view.labels === "hover" || (show.pastePreview && !words));

  const button = (b: BarButton) => {
    const hint = hotkeyHint(b.hotkey);
    const ticked = done === b.id;
    return (
      <button
        key={b.id}
        type="button"
        className={`sbar-btn is-${b.kind}${words || b.kind === "search" ? " has-label" : ""}${ticked ? " is-done" : ""}`}
        aria-label={hint ? `${b.name ?? b.label} (${b.hotkey})` : b.name ?? b.label}
        {...press(weightOf(b))}
        onClick={() => void run(b)}
        onPointerEnter={() => hover(b)}
        onPointerOut={() => setTip((t) => (t?.id === b.id ? null : t))}
        onFocus={() => hover(b)}
      >
        {view.labels === "text" ? null : ticked ? <Check size={15} strokeWidth={2.8} aria-hidden /> : <Icon name={b.icon} />}
        {ticked && view.labels === "text" ? <span className="sbar-tick"><Check size={15} strokeWidth={2.8} aria-hidden /></span> : null}
        {words || b.kind === "search" ? <span className="sbar-label">{b.label}</span> : null}
        {hint ? <span className="sbar-key">{hint}</span> : null}
      </button>
    );
  };

  return (
    <div
      ref={box}
      className={`sbar-root${moreOpen ? " is-more" : ""}${moreUp ? " is-up" : ""}${near || moreOpen ? "" : " is-far"}${initial?.embedded ? " is-embedded" : ""}`}
      data-tone={view.tone ?? undefined}
      data-size={view.size}
      data-labels={view.labels}
      onKeyDown={(e) => {
        if (pageKey(e.key) === "hide") {
          e.preventDefault();
          hideBar("esc");
        }
      }}
    >
      <div ref={pill} className="sbar" role="toolbar" aria-label={`Selection bar: ${show.chars.toLocaleString()} characters selected`}>
        <span className="sbar-said" role="status">{done ? CONFIRMS[done] : ""}</span>
        <div className="sbar-row">
          {view.clipboard.length ? <div className="sbar-group">{view.clipboard.map(button)}</div> : null}
          {view.search ? <div className="sbar-group">{button(view.search)}</div> : null}
          {view.actions.length ? <div className="sbar-group">{view.actions.map(button)}</div> : null}
          <div className="sbar-group">
            <button
              type="button"
              className={`sbar-btn is-more${moreOpen ? " is-on" : ""}`}
              aria-label={moreOpen ? "Fewer actions" : "More actions"}
              aria-expanded={moreOpen}
              {...press("medium")}
              onClick={() => void run({ id: "more", kind: "more", label: "More", icon: "", hotkey: "", backend: false, provider: "" })}
            >
              <MoreHorizontal size={15} strokeWidth={2.4} aria-hidden />
            </button>
          </div>
        </div>
        {statusLine ? (
          <div className="sbar-preview" aria-live="polite">
            {!tip && view.preview?.kind === "colour" ? <span className="sbar-swatch" ref={(el) => el?.style.setProperty("--swatch", view.preview?.value ?? "transparent")} /> : null}
            <span className={`sbar-preview-text${tip ? " is-tip" : ""}`}>{tip ? tip.text : view.preview?.preview || "\u00a0"}</span>
          </div>
        ) : null}
        {moreOpen ? (
          <div className="sbar-more" role="menu" aria-label="All Magic actions for the selection">
            {view.more.map((b) => (
              <button key={b.id} type="button" role="menuitem" className="sbar-more-row" {...press("light")} onClick={() => void run(b)}>
                {done === b.id ? <Check size={15} strokeWidth={2.8} aria-hidden /> : <Icon name={b.icon} />}
                <span className="sbar-more-label">{b.label}</span>
                {b.hotkey ? <span className="sbar-key">{hotkeyHint(b.hotkey)}</span> : null}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default SelectionBar;
