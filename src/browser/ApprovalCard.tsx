import React, { useEffect, useRef, useState } from "react";
import type { Capabilities } from "./api";
import { holdProgress } from "./agent";

export const HOLD_MS = 900;

/** Press-and-hold (pointer, or Enter/Space held). Returns progress 0–1 and the handlers. */
export function useHold(onDone: () => void, enabled = true) {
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

/** What a task on a page may do, in Settings › AI › Tasks on pages (2026-12-08: moved out of the
 * chat). Every task starts with these and Lens Core never lets a task do more (gating.rs `within`).
 * `sub` is the line under the label, by state. */
export const CAP_ROWS: { key: keyof Capabilities | "logins"; label: string; note?: string; sub: [on: string, off: string] }[] = [
  { key: "readPage", label: "Read this page", sub: ["Lens reads the page a task is on", "Off: tasks can't read pages"] },
  { key: "search", label: "Search the web", sub: ["Lens searches when a task needs it", "Off: tasks don't search"] },
  { key: "fillForms", label: "Fill in forms", sub: ["Names, dates, party size and the like", "Off: you type everything"] },
  { key: "submit", label: "Submit, book or send", note: "Ask first", sub: ["Each one waits for your OK on the task's card", "Off: Lens stops before anything is sent"] },
  { key: "payments", label: "Pay or buy", sub: ["Each payment waits for your OK. Card numbers are never typed", "Hold to let tasks ask before paying"] },
  { key: "logins", label: "Sign in or type passwords", note: "Never", sub: ["", "Passwords stay yours. You sign in yourself"] },
];

/** The payments row's control: off needs a hold to turn on; on turns off at once. */
function PaymentsControl({ on, disabled, onChange }: { on: boolean; disabled: boolean; onChange(v: boolean): void }) {
  const hold = useHold(() => onChange(true), !on && !disabled);
  return on ? (
    <span className="lb-taskcaps-ctl">
      <span className="lb-mono lb-dim lb-taskcaps-note">Ask first</span>
      <button type="button" data-weight="medium" role="switch" aria-checked aria-label="Pay or buy: Ask first. Turn off" disabled={disabled} className="lb-switch is-on" onClick={() => onChange(false)}>
        <span />
      </button>
    </span>
  ) : (
    <span className="lb-taskcaps-ctl">
      <span className="lb-mono lb-never lb-taskcaps-note">Blocked</span>
      <button type="button" data-weight="medium" className="lb-btn lb-btn-sm lb-hold lb-taskcaps-hold" disabled={disabled} {...hold.handlers} aria-label="Hold to let tasks ask before paying">
        <span className="lb-hold-fill" style={{ transform: `scaleX(${hold.progress})` }} aria-hidden />
        <span className="lb-hold-label">Hold to allow</span>
      </button>
    </span>
  );
}

/** Settings › AI › Tasks on pages: one row per gate, label and line on the left, its control on
 * the right (the same rows as "AI only if you want it"). */
export function TaskCapsCard({ caps, onChange, disabled = false }: { caps: Capabilities; onChange(c: Capabilities): void; disabled?: boolean }) {
  return (
    <section className={`lb-card lb-toggles lb-taskcaps${disabled ? " is-off" : ""}`} aria-label="Tasks on pages">
      {CAP_ROWS.map((r) => {
        const fixed = r.key === "logins";
        const on = fixed ? false : !!caps[r.key as keyof Capabilities];
        return (
          <div key={r.key} className="lb-toggle-row" data-cap={r.key}>
            <span className="lb-toggle-text">
              <span>{r.label}</span>
              <span className="lb-dim">{on ? r.sub[0] : r.sub[1]}</span>
            </span>
            {fixed ? (
              <span className="lb-mono lb-never lb-taskcaps-note">{r.note}</span>
            ) : r.key === "payments" ? (
              <PaymentsControl on={on} disabled={disabled} onChange={(v) => onChange({ ...caps, payments: v })} />
            ) : (
              <span className="lb-taskcaps-ctl">
                {r.note && on ? <span className="lb-mono lb-dim lb-taskcaps-note">{r.note}</span> : null}
                <button type="button" data-weight="medium" role="switch" aria-checked={on} aria-label={r.label} disabled={disabled} className={`lb-switch${on ? " is-on" : ""}`} onClick={() => onChange({ ...caps, [r.key]: !on })}>
                  <span />
                </button>
              </span>
            )}
          </div>
        );
      })}
    </section>
  );
}
