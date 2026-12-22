import React, { useEffect, useRef } from "react";
import { Ban, Check, Circle, ListChecks, Loader, ShieldAlert, X } from "lucide-react";
import { ReasonChips } from "../agentsafe/ReasonChips";
import { planTitle, stateLabel, stepAria, waitingSteps, type PlanStep } from "./plan";
import { armed } from "./model";
import "./ApprovalCard.css";

export interface PlanCardProps {
  steps: PlanStep[];
  /** Who is asking ("Lens", a client name). */
  source?: string;
  /** Answer one step. Lens Core runs it only with that step's own token. */
  onDecide: (id: string, approve: boolean) => void | Promise<void>;
  /** Agents are paused: steps can be denied, and Resume agents comes before any Allow. */
  held?: boolean;
  onResume?: () => void;
  compact?: boolean;
  /** Screenshots and tests: no entry animation. */
  still?: boolean;
}

const ICON: Record<PlanStep["state"], React.ReactNode> = {
  auto: <Circle size={12} aria-hidden />,
  waiting: <span className="ap-ask-dot" aria-hidden />,
  allowed: <Loader size={12} aria-hidden />,
  denied: <X size={13} aria-hidden />,
  done: <Check size={13} aria-hidden />,
  failed: <X size={13} aria-hidden />,
  blocked: <Ban size={12} aria-hidden />,
};

/**
 * "Needs your OK" for a plan: every step the agent proposed, in order, with what each one does
 * and an Allow / Deny on each step that waits. Steps that are safe run without asking; steps
 * Lens stopped say why. Esc denies what is still waiting.
 */
export const PlanCard: React.FC<PlanCardProps> = ({ steps, source = "Lens", onDecide, held = false, onResume, compact, still }) => {
  const root = useRef<HTMLDivElement>(null);
  const waiting = waitingSteps(steps);
  const total = steps.length;
  const firstWaiting = waiting[0]?.id;
  useEffect(() => {
    // Focus lands on the first decision, never on "Allow all".
    root.current?.querySelector<HTMLButtonElement>("[data-first-allow]")?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Allow comes back once agents are resumed: a double click on Resume never lands on it.
  const allowFrom = useRef(0);
  useEffect(() => {
    if (held) allowFrom.current = Infinity;
    else if (allowFrom.current === Infinity) allowFrom.current = performance.now();
  }, [held]);
  const mayAllow = () => !held && (allowFrom.current === 0 || armed(allowFrom.current, performance.now()));
  const all = async (approve: boolean) => {
    if (approve && !mayAllow()) return;
    for (const s of waiting) await onDecide(s.id, approve);
  };
  return (
    <div
      ref={root}
      className={`ap-card ap-plan${compact ? " is-compact" : ""}${still ? " is-still" : ""}`}
      role="group"
      aria-label={`Needs your OK: ${planTitle(steps)}`}
      onKeyDown={(e) => {
        if (e.key === "Escape" && waiting.length) {
          e.stopPropagation();
          void all(false);
        }
      }}
    >
      <header className="ap-head">
        <ListChecks size={14} className="ap-head-icon" aria-hidden />
        <span className="ap-head-title">{waiting.length ? "Needs your OK" : "Plan"}</span>
        <span className="ap-source"><span className="ap-dot" aria-hidden /><span className="ap-source-name">{source}</span></span>
      </header>
      <p className="ap-question">{planTitle(steps)}</p>
      <ol className="ap-plan-list">
        {steps.map((s) => (
          <li key={s.id} className={`ap-plan-step is-${s.state}`} aria-label={stepAria(s, total)}>
            <span className="ap-plan-n" aria-hidden>{s.index + 1}</span>
            <span className="ap-plan-body">
              <span className="ap-plan-what">{s.summary}</span>
              <span className="ap-plan-state"><span className="ap-plan-icon">{ICON[s.state]}</span>{stateLabel(s)}{s.note && (s.state === "failed" || s.state === "blocked") ? ` · ${s.note}` : ""}</span>
              {s.reasons.length ? <ReasonChips reasons={s.reasons} /> : null}
            </span>
            {s.state === "waiting" ? (
              <span className="ap-plan-actions">
                <button type="button" className="ap-btn ap-secondary ap-plan-btn lens-raised" data-weight="medium" aria-label={`Deny step ${s.index + 1}: ${s.summary}`} onClick={() => void onDecide(s.id, false)}>Deny</button>
                {held ? null : <button type="button" className="ap-btn ap-primary ap-plan-btn lens-raised is-primary" data-weight="heavy" aria-label={`Allow step ${s.index + 1}: ${s.summary}`} data-first-allow={s.id === firstWaiting ? "" : undefined} onClick={() => { if (mayAllow()) void onDecide(s.id, true); }}>Allow</button>}
              </span>
            ) : null}
          </li>
        ))}
      </ol>
      {steps.some((s) => s.state === "blocked") ? (
        <p className="ap-blocked"><ShieldAlert size={14} aria-hidden /> Lens stopped a step for safety. The rest can still run.</p>
      ) : null}
      {held && waiting.length ? (
        <p className="ap-message" role="status">Agents are paused. Resume them, then answer this.</p>
      ) : null}
      {waiting.length > 1 || (held && waiting.length) ? (
        <footer className="ap-foot">
          {waiting.length > 1 ? (
            <button type="button" className="ap-btn ap-secondary lens-raised" data-weight="medium" onClick={() => void all(false)}>
              <span className="ap-btn-label">Deny all</span>
              <kbd className="ap-kbd">Esc</kbd>
            </button>
          ) : null}
          <span className="ap-spacer" />
          {held ? (
            <button type="button" className="ap-btn ap-primary lens-raised" data-weight="medium" onClick={onResume}>
              <span className="ap-btn-label">Resume agents</span>
            </button>
          ) : (
            <button type="button" className="ap-btn ap-secondary lens-raised" data-weight="medium" onClick={() => void all(true)}>
              <span className="ap-btn-label">Allow all {waiting.length}</span>
            </button>
          )}
        </footer>
      ) : null}
    </div>
  );
};

export default PlanCard;
