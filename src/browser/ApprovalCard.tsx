import React, { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, ChevronRight, ShieldCheck } from "lucide-react";
import type { Capabilities } from "./api";
import { holdProgress } from "./agent";

export const HOLD_MS = 900;

/** Press-and-hold (pointer, or Enter/Space held). Returns progress 0–1 and the handlers. */
function useHold(onDone: () => void, enabled = true) {
  const [downAt, setDownAt] = useState<number | null>(null);
  const [, setTick] = useState(0);
  const fired = useRef(false);
  useEffect(() => {
    if (downAt === null) return;
    let raf = 0;
    const loop = () => {
      setTick((t) => t + 1);
      if (holdProgress(downAt, Date.now(), HOLD_MS) >= 1) {
        if (!fired.current) {
          fired.current = true;
          setDownAt(null);
          onDone();
        }
        return;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [downAt, onDone]);
  const start = () => {
    if (!enabled) return;
    fired.current = false;
    setDownAt(Date.now());
  };
  const stop = () => setDownAt(null);
  return {
    progress: holdProgress(downAt, Date.now(), HOLD_MS),
    handlers: {
      onPointerDown: start,
      onPointerUp: stop,
      onPointerLeave: stop,
      onKeyDown: (e: React.KeyboardEvent) => {
        if ((e.key === "Enter" || e.key === " ") && !e.repeat) start();
      },
      onKeyUp: (e: React.KeyboardEvent) => {
        if (e.key === "Enter" || e.key === " ") stop();
      },
    },
  };
}

/** Key chip shown on every button. */
export function Key({ k }: { k: string }) {
  return <span className="lb-key" aria-hidden>{k}</span>;
}

export const CAP_ROWS: { key: keyof Capabilities | "logins"; label: string; note?: string }[] = [
  { key: "readPage", label: "Read this page" },
  { key: "search", label: "Search the web" },
  { key: "fillForms", label: "Fill in forms" },
  { key: "submit", label: "Submit, book or send", note: "Ask first" },
  { key: "payments", label: "Pay or buy" },
  { key: "logins", label: "Sign in or type passwords", note: "Never" },
];

function PaymentsRow({ on, onChange }: { on: boolean; onChange(v: boolean): void }) {
  // Turning payments on needs a hold; turning them off is instant.
  const hold = useHold(() => onChange(true), !on);
  return (
    <div className="lb-can-row lb-can-pay">
      <span className={`lb-can-box${on ? " is-on" : ""}`} aria-hidden>{on ? <Check size={11} /> : null}</span>
      <span>Pay or buy</span>
      {on ? (
        <button type="button" data-weight="light" className="lb-chip lb-push" onClick={() => onChange(false)}>Ask first · turn off <Key k="⏎" /></button>
      ) : (
        <button type="button" data-weight="medium" className="lb-chip lb-push lb-hold" {...hold.handlers} aria-label="Hold to let this task ask before paying">
          <span className="lb-hold-fill" style={{ transform: `scaleX(${hold.progress})` }} aria-hidden />
          <span className="lb-hold-label lb-never">Blocked</span>
          <Key k="hold" />
        </button>
      )}
    </div>
  );
}

/** One line for what a task may do: "read, search, fill forms · asks before submitting". Pure. */
export function taskCanBrief(caps: Capabilities): string {
  const allowed = [caps.readPage && "read", caps.search && "search", caps.fillForms && "fill forms"].filter(Boolean).join(", ") || "nothing yet";
  return `${allowed}${caps.submit ? " · asks before submitting" : " · never submits"}${caps.payments ? " · asks before paying" : ""}`;
}

/** The per-task "This task can" list. Closed until you open it (2026-12-08: it never opens by
 * itself). `quiet` (plain chat, no task running): only a small shield shows. Toggles only make the
 * agent stricter, except payments, which can be switched to "Ask first" with a hold (card numbers
 * are never typed either way). Every button is type="button", so Enter in the chat box sends. */
export function TaskCan({ caps, onChange, open: openInit = false, quiet = false }: { caps: Capabilities; onChange(c: Capabilities): void; open?: boolean; quiet?: boolean }) {
  const [open, setOpen] = useState(openInit);
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  return (
    <section ref={box} className={`lb-can${quiet ? " is-quiet" : ""}`} aria-label="This task can" onKeyDown={(e) => { if (e.key === "Escape" && open) { e.stopPropagation(); setOpen(false); } }}>
      {quiet ? (
        <button type="button" data-weight="medium" className="lb-icon-btn lb-can-shield" aria-label="What a task can do" aria-expanded={open} onClick={() => setOpen(!open)}>
          <ShieldCheck size={16} />
        </button>
      ) : (
        <button type="button" data-weight="light" className="lb-can-sum" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          <span className="lb-can-title">This task can</span>
          <span className="lb-dim lb-can-brief">{taskCanBrief(caps)}</span>
        </button>
      )}
      {open ? (
        <div className="lb-can-rows">
          {quiet ? <span className="lb-can-head">What a task on a page can do</span> : null}
          {CAP_ROWS.map((r) => {
            if (r.key === "payments") return <PaymentsRow key={r.key} on={caps.payments} onChange={(v) => onChange({ ...caps, payments: v })} />;
            const fixed = r.key === "logins";
            const on = fixed ? false : !!caps[r.key as keyof Capabilities];
            return (
              <label key={r.key} className={`lb-can-row${fixed ? " is-fixed" : ""}`}>
                <input type="checkbox" checked={on} disabled={fixed} onChange={(e) => !fixed && onChange({ ...caps, [r.key]: e.target.checked })} />
                <span className="lb-can-box" aria-hidden>{on ? <Check size={11} /> : null}</span>
                <span>{r.label}</span>
                {r.note ? <span className={`lb-mono lb-push ${fixed ? "lb-never" : "lb-dim"}`}>{r.note}</span> : null}
              </label>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
