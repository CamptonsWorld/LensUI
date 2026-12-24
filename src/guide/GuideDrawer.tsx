// The Guide as a right-hand drawer inside a surface (Settings by default). Opens on
// `lens://guide/open` (from Command "/guide", the "?" buttons, voice "Lens, how do I…"). The ring
// "Show me" draws is not here: main.tsx mounts one layer in every window. See docs/GUIDE.md.
import React, { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { GuidePanel, type GuideContext } from "./GuidePanel";
import { GUIDE_EVENTS, sayReading, type GuideAsk } from "./coach";
import { loadProgress, updateProgress } from "./progress";
import "./guide.css";

/** How often an open Guide says it is still open, in case the window it is in goes without a word. */
const SAY_MS = 4 * 60_000;

export interface GuideDrawerProps {
  config?: unknown;
  context?: GuideContext;
  aiEnabled?: boolean;
  /** Parity/testing: start open. */
  initiallyOpen?: boolean;
}

export const GuideDrawer: React.FC<GuideDrawerProps> = ({ config, context, aiEnabled, initiallyOpen }) => {
  const [open, setOpen] = useState(!!initiallyOpen);
  /** What it was opened on. The panel is not there to hear that until it is open. */
  const [ask, setAsk] = useState<GuideAsk>({});
  const [enabled, setEnabled] = useState<boolean | null>(initiallyOpen ? true : null);

  useEffect(() => {
    if (enabled === null) loadProgress().then((p) => setEnabled(p.enabled)).catch(() => setEnabled(false));
  }, [enabled]);

  useEffect(() => {
    const show = (asked: GuideAsk | undefined) => {
      setAsk(asked ?? {});
      // Asking for the Guide ("Ask the Guide", "?", /guide) is the person turning it on: it is
      // offline and local, and doing nothing on a click read as broken. Already on, it just opens.
      loadProgress()
        .then((p) => (p.enabled ? p : updateProgress((fresh) => ({ ...fresh, enabled: true }))))
        .then(() => {
          setEnabled(true);
          setOpen(true);
        })
        .catch(() => {
          setEnabled(true);
          setOpen(true);
        });
    };
    const onLocal = (e: Event) => show((e as CustomEvent<GuideAsk>).detail);
    window.addEventListener(GUIDE_EVENTS.open, onLocal);
    let un: (() => void) | null = null;
    let alive = true;
    listen<GuideAsk>(GUIDE_EVENTS.open, (e) => show(e.payload))
      .then((u) => (alive ? (un = u) : u()))
      .catch(() => {});
    return () => {
      alive = false;
      window.removeEventListener(GUIDE_EVENTS.open, onLocal);
      un?.();
    };
  }, []);

  const reading = open && !!enabled;
  useEffect(() => {
    if (!reading) return;
    const say = () => void sayReading(!document.hidden);
    say();
    const still = window.setInterval(say, SAY_MS);
    document.addEventListener("visibilitychange", say);
    return () => {
      window.clearInterval(still);
      document.removeEventListener("visibilitychange", say);
      void sayReading(false);
    };
  }, [reading]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open]);

  return (
    <>
      {reading && (
        <aside className="guide-drawer" aria-label="Guide" data-guide-id="guide">
          <GuidePanel config={config} context={context} aiEnabled={aiEnabled} initialQuery={ask.query} initialLesson={ask.lesson} onClose={() => setOpen(false)} />
        </aside>
      )}
    </>
  );
};

export default GuideDrawer;
