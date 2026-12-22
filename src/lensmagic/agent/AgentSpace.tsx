// The Agent Space: one contained column where Lens Magic shows a run from goal to result.
// Header (who, what, how long, Pause and Stop), a progress line, the steps, the one thing that
// needs you, the answer, and a box to steer. Nothing floats loose over the page and nothing
// else draws an agent's work: the Lens Magic flyout, Lens Browser's chats and Command all mount
// this (docs/plans/agent-space.md). Presentational: the host owns the run and the actions.

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, Check, CircleDashed, GraduationCap, Hand, Loader2, Minus, Pause, Play, Square, Undo2, X } from "lucide-react";
import { Button, IconButton } from "../../ui/Button";
import { LensOrb } from "../../presence/LensOrb";
import {
  currentStep, elapsedLabel, isLive, narrate, presenceOf, progress, undoableSteps, waitingStep,
  type AgentRun, type AgentStep,
} from "./harness";
import { emitPresence } from "./presence";
import { stripUrl, type Scheme } from "./workroom";
import type { PetSpec } from "../../pets/types";
import "./agentSpace.css";

export type AgentSkin = "matte" | "workroom";

export interface AgentSpaceProps {
  run: AgentRun;
  skin?: AgentSkin;
  /** Narrow hosts (the 420 px flyout): tighter rows, the answer clamps. */
  compact?: boolean;
  /** Teach me as you go: each step shows how to do it by hand. */
  teach?: boolean;
  onTeach?: (next: boolean) => void;
  /** A host's own approval card (Lens Browser's hold-to-approve) replaces the built-in one. */
  approval?: React.ReactNode;
  onApprove?: (stepId: string) => void;
  onDeny?: (stepId: string) => void;
  onPause?: () => void;
  onResume?: () => void;
  onStop?: () => void;
  onUndo?: (stepId: string) => void;
  onUndoAll?: () => void;
  /** How the last Undo all went: "3 of 4 undone. …" */
  undoNote?: string;
  onSteer?: (text: string) => void;
  /** Where the words went, in plain words: "Stays on this PC", "Sent to OpenAI". */
  privacy?: string;
  /** Broadcast presence (lens-magic:presence) for pets and the orb. One host per window does. */
  broadcast?: boolean;
  /** The scheme for the Workroom's pixels; read from the page when not given. */
  scheme?: Scheme;
  /** Under the answer: a card the host adds (Keep this in mind?). */
  extra?: React.ReactNode;
  /** Footer buttons the host adds once the run has ended (Open in Command, Clear). */
  actions?: React.ReactNode;
  /** The person's pet (src/pets) sits in the Workroom instead of Magic's helper. */
  pet?: PetSpec | null;
  /** Fixed clock for screenshots and tests. */
  now?: number;
}

const STATE_LABEL: Record<AgentStep["state"], string> = {
  queued: "Up next",
  running: "Working",
  waiting: "Needs your OK",
  ok: "Done",
  failed: "Didn't work",
  skipped: "Skipped",
};

function StepGlyph({ state }: { state: AgentStep["state"] }) {
  const p = { size: 13, strokeWidth: 2.6, "aria-hidden": true } as const;
  switch (state) {
    case "ok":
      return <Check {...p} />;
    case "failed":
      return <X {...p} />;
    case "waiting":
      return <Hand {...p} />;
    case "running":
      return <Loader2 {...p} className="as-spin" />;
    case "skipped":
      return <Minus {...p} />;
    default:
      return <CircleDashed {...p} />;
  }
}

function useClock(live: boolean, fixed?: number): number {
  const [now, setNow] = useState(() => fixed ?? Date.now());
  useEffect(() => {
    if (fixed !== undefined || !live) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [live, fixed]);
  return fixed ?? now;
}

function pageScheme(): Scheme {
  try {
    return document.documentElement.dataset.scheme === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

function Workroom({ run, scheme, pet }: { run: AgentRun; scheme: Scheme; pet?: PetSpec | null }) {
  const state = presenceOf(run, 0).state;
  const url = useMemo(() => stripUrl(state, scheme, pet), [state, scheme, pet]);
  return (
    <div className="as-room" data-state={state} aria-hidden="true">
      {url ? <img className="as-room-strip" src={url} alt="" draggable={false} /> : null}
    </div>
  );
}

export function AgentSpace(props: AgentSpaceProps) {
  const { run, skin = "matte", compact = false, teach = false } = props;
  const live = isLive(run);
  const now = useClock(live, props.now);
  const { done, total } = progress(run);
  const waiting = waitingStep(run);
  const current = currentStep(run);
  const undoable = undoableSteps(run);
  const [draft, setDraft] = useState("");
  const listRef = useRef<HTMLOListElement>(null);
  const fillRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (props.broadcast) void emitPresence(presenceOf(run, Date.now()));
  }, [props.broadcast, run.phase, current?.label]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep the step in progress in view as the list grows (no smooth scroll: it is a list update).
  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(".as-step.is-running, .as-step.is-waiting");
    el?.scrollIntoView?.({ block: "nearest" });
  }, [current?.id]);

  const elapsed = run.startedAt ? elapsedLabel((run.endedAt ?? now) - run.startedAt) : "";
  const pct = total ? Math.round((done / total) * 100) : run.phase === "done" ? 100 : 0;
  useEffect(() => {
    fillRef.current?.style.setProperty("transform", `scaleX(${pct / 100})`);
  }, [pct]);
  const steer = () => {
    const t = draft.trim();
    if (!t || !props.onSteer) return;
    props.onSteer(t);
    setDraft("");
  };

  return (
    <section
      className={`as${compact ? " is-compact" : ""}`}
      data-as-skin={skin}
      data-phase={run.phase}
      aria-label="Lens Magic at work"
    >
      {skin === "workroom" ? <Workroom run={run} scheme={props.scheme ?? pageScheme()} pet={props.pet} /> : null}

      <header className="as-head">
        {skin === "matte" ? <LensOrb size={22} className="as-orb" /> : null}
        <div className="as-head-text">
          <h3 className="as-goal">{run.goal || "Lens Magic"}</h3>
          <p className="as-now" aria-live="polite">
            {narrate(run)}
          </p>
        </div>
        <div className="as-head-side">
          {elapsed ? <span className="as-time">{elapsed}</span> : null}
          {props.onTeach ? (
            <IconButton
              label={teach ? "Stop teaching as I go" : "Teach me as I go"}
              icon={<GraduationCap size={14} strokeWidth={2.4} />}
              size="sm"
              className={`as-teach-btn${teach ? " is-on" : ""}`}
              aria-pressed={teach}
              onClick={() => props.onTeach?.(!teach)}
            />
          ) : null}
          {live && run.phase !== "paused" && props.onPause ? (
            <IconButton label="Pause" icon={<Pause size={14} strokeWidth={2.6} />} size="sm" onClick={props.onPause} />
          ) : null}
          {run.phase === "paused" && props.onResume ? (
            <IconButton label="Go on" icon={<Play size={14} strokeWidth={2.6} />} size="sm" onClick={props.onResume} />
          ) : null}
          {live && props.onStop ? (
            <IconButton label="Stop" icon={<Square size={12} strokeWidth={2.8} />} size="sm" onClick={props.onStop} />
          ) : null}
        </div>
      </header>

      <div className="as-track" role="progressbar" aria-label="Progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
        <span className="as-fill" ref={fillRef} />
      </div>

      {run.steps.length ? (
        <ol className="as-steps" ref={listRef}>
          {run.steps.map((s) => (
            <li key={s.id} className={`as-step is-${s.state}${s.undone === "undone" ? " is-undone" : ""}`}>
              <span className="as-glyph" aria-label={STATE_LABEL[s.state]} role="img">
                <StepGlyph state={s.state} />
              </span>
              <div className="as-step-text">
                <span className="as-step-label">{s.label}</span>
                {s.detail ? <span className="as-step-detail">{s.detail}</span> : null}
                {teach && s.teach ? (
                  <span className="as-teach">
                    <GraduationCap size={11} strokeWidth={2.4} aria-hidden /> {s.teach}
                  </span>
                ) : null}
              </div>
              {s.undoId && s.state === "ok" && (!s.undone || s.undone === "busy") && props.onUndo ? (
                <Button variant="ghost" size="sm" className="as-undo" disabled={s.undone === "busy"} icon={<Undo2 size={12} strokeWidth={2.6} />} onClick={() => props.onUndo?.(s.id)}>
                  Undo
                </Button>
              ) : null}
            </li>
          ))}
        </ol>
      ) : run.phase === "thinking" ? (
        <div className="as-thinking" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      ) : null}

      {waiting ? (
        props.approval ?? (
          <div className="as-ok" role="group" aria-label="Needs your OK">
            <div className="as-ok-text">
              <span className="as-ok-kicker">Needs your OK</span>
              <span className="as-ok-what">{waiting.label}</span>
            </div>
            <div className="as-ok-btns">
              <Button variant="ghost" size="sm" onClick={() => props.onDeny?.(waiting.id)}>
                Not now
              </Button>
              <Button variant="primary" size="sm" onClick={() => props.onApprove?.(waiting.id)}>
                Allow
              </Button>
            </div>
          </div>
        )
      ) : null}

      {run.answer ? <div className={`as-answer${compact ? " is-clamped" : ""}`}>{run.answer}</div> : null}

      {(run.by || props.privacy) && !live ? (
        <p className="as-by">
          {[run.by ? `Answered by ${run.by}` : "", props.privacy ?? ""].filter(Boolean).join(". ")}
        </p>
      ) : null}

      {props.extra ?? null}

      {props.undoNote ? (
        <p className="as-by" role="status">
          {props.undoNote}
        </p>
      ) : null}

      <footer className="as-foot">
        {live && props.onSteer ? (
          <div className="as-steer">
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  steer();
                }
              }}
              placeholder="Change the plan, or add a detail"
              aria-label="Steer Lens Magic"
              spellCheck={false}
            />
            <IconButton label="Send" icon={<ArrowUp size={14} strokeWidth={2.8} />} size="sm" variant="default" disabled={!draft.trim()} onClick={steer} />
          </div>
        ) : (
          <>
            {undoable.length > 1 && props.onUndoAll ? (
              <Button size="sm" icon={<Undo2 size={13} strokeWidth={2.6} />} onClick={props.onUndoAll}>
                Undo all {undoable.length}
              </Button>
            ) : null}
            {props.actions ? <div className="as-extra-actions">{props.actions}</div> : null}
          </>
        )}
      </footer>
    </section>
  );
}
