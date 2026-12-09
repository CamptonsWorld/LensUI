// The frame every feature setup shares (docs/SETUP.md, "Feature setups"): the same full-screen
// slides as Lens setup. Skip setup top right, Back and Next in the bottom corners, one slim tab per
// page between them, Esc leaves, Alt+←/→ change page, and slides swap in the direction of travel.
import React, { useEffect, useRef } from "react";
import { ArrowRight, ChevronLeft, X } from "lucide-react";
import { Cosmos } from "../Tour";
import { glideIn, swapDirection, swapIn } from "../../ui/motion";
import "../../surfaces/ControlCenterSurface.css";
import "../setup.css";
import "../tour.css";
import "./featureSetup.css";

export interface SlidePage {
  id: string;
  label: string;
}

export interface SetupSlidesProps {
  /** What the dialog is called, e.g. "Set up camera gestures". */
  title: string;
  pages: readonly SlidePage[];
  index: number;
  onIndex: (i: number) => void;
  /** Skip setup (or Esc): leave with nothing changed. */
  onSkipAll: () => void;
  /** Next on the last page. */
  onFinish: () => void;
  /** Overrides the Next button's words on some pages ("Turn on the camera"). */
  nextLabel?: string;
  /** "Skip this step" shows on these pages. */
  skippable?: (id: string) => boolean;
  onSkipStep?: () => void;
  children: React.ReactNode;
  /** The person's accent, as Lens setup wears it (the window has no theme of its own). */
  accent?: string;
}

export const SetupSlides: React.FC<SetupSlidesProps> = ({ title, pages, index, onIndex, onSkipAll, onFinish, nextLabel, skippable, onSkipStep, children, accent }) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (accent) rootRef.current?.style.setProperty("--lens-accent", accent);
  }, [accent]);
  const prev = useRef(-1);
  const last = pages.length - 1;
  const page = pages[Math.min(index, last)];

  useEffect(() => {
    stageRef.current?.querySelector<HTMLElement>("h1")?.focus();
    const dir = swapDirection(prev.current, index);
    prev.current = index;
    if (dir === "none") glideIn(stageRef.current, { y: 12, opacity: 0 });
    else swapIn(stageRef.current, dir);
  }, [index]);

  const next = () => (index >= last ? onFinish() : onIndex(index + 1));
  const back = () => index > 0 && onIndex(index - 1);
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape" && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
      e.preventDefault();
      onSkipAll();
    } else if (e.altKey && e.key === "ArrowRight") {
      e.preventDefault();
      next();
    } else if (e.altKey && e.key === "ArrowLeft") {
      e.preventDefault();
      back();
    }
  };
  const stepOf = `step ${index + 1} of ${pages.length}`;

  return (
    <div className="wiz wiz-full fsu" role="dialog" aria-modal="true" aria-label={title} onKeyDown={onKeyDown} data-setup-page={page.id} ref={rootRef}>
      <Cosmos />
      <div className="wiz-aurora" aria-hidden />
      <header className="wiz-top tour-top">
        <button data-weight="light" type="button" className="tour-skip-all" onClick={onSkipAll} data-setup-skip aria-label="Skip setup">
          Skip setup <X size={13} aria-hidden />
        </button>
      </header>

      <div className="wiz-stage" ref={stageRef}>
        {children}
      </div>

      <footer className="wiz-foot tour-foot">
        <button data-weight="light" type="button" className="tour-nav tour-back" onClick={back} disabled={index === 0}>
          <ChevronLeft size={16} aria-hidden /> Back
        </button>
        <div className="tour-tabs-wrap">
          <ol className="tour-tabs" aria-label={`Setup steps, ${stepOf}`}>
            {pages.map((p, i) => (
              <li key={p.id} className="tour-tab-item">
                <button
                  data-weight="light"
                  type="button"
                  className={`tour-tab ${i === index ? "is-now" : i < index ? "is-done" : ""}`}
                  aria-current={i === index ? "step" : undefined}
                  aria-label={`Step ${i + 1}: ${p.label}`}
                  onClick={() => onIndex(i)}
                >
                  <span className="tour-tab-bar" aria-hidden />
                  <span className="tour-tab-label" aria-hidden>
                    {p.label}
                  </span>
                </button>
              </li>
            ))}
          </ol>
          {skippable?.(page.id) && index < last && (
            <button data-weight="light" type="button" className="tour-skip-step" onClick={onSkipStep ?? next}>
              Skip this step
            </button>
          )}
        </div>
        <button data-weight="medium" type="button" className="tour-nav tour-next" data-wiz-next onClick={next}>
          {nextLabel ?? (index >= last ? "Finish" : "Next")} {index < last && <ArrowRight size={16} aria-hidden />}
        </button>
      </footer>
    </div>
  );
};

/** The heading every slide opens with: eyebrow, title, one lead line. */
export const SlideHead: React.FC<{ eyebrow: string; title: string; lead: React.ReactNode; sub?: React.ReactNode }> = ({ eyebrow, title, lead, sub }) => (
  <>
    <div className="wiz-eyebrow">{eyebrow}</div>
    <h1 className="wiz-h2" tabIndex={-1}>
      {title}
    </h1>
    <p className="wiz-lead">{lead}</p>
    {sub && <p className="wiz-sub">{sub}</p>}
  </>
);

/** One thing to try on a tutorial slide: ticks itself when Lens sees it done. */
export const TryItem: React.FC<{ done: boolean; icon?: React.ReactNode; title: string; line: string; state?: string }> = ({ done, icon, title, line, state }) => (
  <li className={`fsu-try ${done ? "is-done" : ""}`}>
    <span className="fsu-try-icon" aria-hidden>
      {icon}
    </span>
    <span className="fsu-try-text">
      <b>{title}</b>
      <span>{line}</span>
    </span>
    {state !== "" && <span className="fsu-try-state">{state ?? (done ? "Done" : "Try it")}</span>}
  </li>
);

/** The finish slide's big check and summary rows ("Label: value"). */
export const DoneSlide: React.FC<{ title: string; sub: string; rows: string[] }> = ({ title, sub, rows }) => (
  <div className="wiz-slide wiz-slide-wide wiz-done">
    <div className="wiz-burst" aria-hidden>
      {Array.from({ length: 10 }, (_, i) => (
        <i key={i} className={`wiz-spark wiz-spark-${i}`} />
      ))}
      <span className="wiz-done-mark">
        <svg width={30} height={30} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 6 9 17l-5-5" />
        </svg>
      </span>
    </div>
    <div>
      <h1 className="wiz-h2" tabIndex={-1}>
        {title}
      </h1>
      <p className="wiz-sub">{sub}</p>
    </div>
    {rows.length > 0 && (
      <div className="cc-card wiz-summary">
        {rows.map((line) => {
          const [label, ...rest] = line.split(": ");
          return (
            <div key={line} className="wiz-summary-row">
              <span>{label}</span>
              <span className="tux-value">{rest.join(": ")}</span>
            </div>
          );
        })}
      </div>
    )}
  </div>
);
