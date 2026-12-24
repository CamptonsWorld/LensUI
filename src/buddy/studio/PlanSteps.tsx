// Lens Buddy studio: what the Claude plan brain needs, under the brain picker. Two steps, each
// ticked off by Lens as it finds it done: Claude Code on this PC, and a sign-in with a Claude plan.
// Lens checks when this shows and again whenever the window comes back to the front, which is where
// the person returns to from Terminal or from Claude Code's own sign-in.
//
// The words and the order are Lens chat's (src/browser/ChatPage.tsx, PlanSetup), so the same route
// is set up the same way wherever it is met. What to show, and when to ask again, is decided in
// talk/plan.ts (PlanWatch); this is the view of it.
import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Check } from "lucide-react";
import { Button, Segmented } from "../../ui";
import { logFail } from "../../failsafe/calls";
import { CLAUDE_COPY, CLAUDE_WHICH, type ClaudeWhich } from "../talk/brains";
import { CLAUDE_CODE_INSTALL, PLAN_COPY, PlanWatch, type PlanPort } from "../talk/plan";

const TICK = { size: 12, strokeWidth: 3, "aria-hidden": true } as const;

export const PlanSteps: React.FC<{ port: PlanPort; which: ClaudeWhich; onWhich: (which: ClaudeWhich) => void }> = ({ port, which, onWhich }) => {
  const watch = useMemo(() => new PlanWatch(port, logFail("Lens Buddy", "check for Claude Code")), [port]);
  const { step, state, checking } = useSyncExternalStore(watch.watch, watch.now, watch.now);
  const [copied, setCopied] = useState(false);
  const [trouble, setTrouble] = useState<string | null>(null);
  const shown = useRef(true);
  useEffect(() => {
    shown.current = true;
    return () => {
      shown.current = false;
    };
  }, []);

  const ready = step === "ready";
  useEffect(() => {
    void watch.check();
  }, [watch]);
  // Back from Terminal or from the sign-in window: look again, until there is nothing left to do.
  useEffect(() => {
    if (ready) return;
    const back = () => void watch.check();
    window.addEventListener("focus", back);
    return () => window.removeEventListener("focus", back);
  }, [ready, watch]);

  const copy = () => {
    setTrouble(null);
    port.copy(CLAUDE_CODE_INSTALL).then(
      () => shown.current && setCopied(true),
      (e: unknown) => {
        logFail("Lens Buddy", "copy the command")(e);
        if (shown.current) setTrouble(PLAN_COPY.copyFailed);
      },
    );
  };
  const signIn = () => {
    setTrouble(null);
    port.signIn().catch((e: unknown) => {
      logFail("Lens Buddy", "open Claude Code's sign-in")(e);
      if (shown.current) setTrouble(PLAN_COPY.signInFailed);
    });
  };

  const installed = !!state?.installed;
  return (
    <div className="bst-plan" data-step={step}>
      <p className="bst-line">{PLAN_COPY.what}</p>
      {step === "checking" || step === "unknown" ? (
        <p className="bst-line" role="status">
          {step === "checking" ? PLAN_COPY.checking : PLAN_COPY.unknown}
        </p>
      ) : (
        <ol className="bst-plan-steps" aria-live="polite">
          <li className={installed ? "is-done" : undefined}>
            <span className="bst-plan-mark" aria-hidden>
              {installed ? <Check {...TICK} /> : "1"}
            </span>
            <span className="bst-plan-words">
              <b>{installed ? PLAN_COPY.got : PLAN_COPY.get}</b>
              {installed ? null : (
                <>
                  <span>{PLAN_COPY.getLine}</span>
                  <span className="bst-plan-cmd">
                    <code>{CLAUDE_CODE_INSTALL}</code>
                    <Button size="sm" onClick={copy}>
                      {copied ? PLAN_COPY.copied : PLAN_COPY.copy}
                    </Button>
                  </span>
                  {state?.npmOnly ? <span>{PLAN_COPY.npm}</span> : null}
                </>
              )}
            </span>
          </li>
          <li className={ready ? "is-done" : undefined}>
            <span className="bst-plan-mark" aria-hidden>
              {ready ? <Check {...TICK} /> : "2"}
            </span>
            <span className="bst-plan-words">
              <b>{ready ? (state?.signedIn ? PLAN_COPY.signedIn : PLAN_COPY.signedInOther) : PLAN_COPY.signIn}</b>
              {ready ? null : (
                <>
                  <span>{PLAN_COPY.signInLine}</span>
                  <span className="bst-plan-cmd">
                    <Button size="sm" disabled={!installed} onClick={signIn}>
                      {PLAN_COPY.signInKey}
                    </Button>
                  </span>
                </>
              )}
            </span>
          </li>
        </ol>
      )}
      {trouble ? (
        <p className="bst-line is-trouble" role="alert">
          {trouble}
        </p>
      ) : null}
      {ready ? (
        <p className="bst-line">{state?.signedIn ? PLAN_COPY.counts : PLAN_COPY.countsOther}</p>
      ) : step === "checking" ? null : (
        <p className="bst-plan-foot">
          {step === "unknown" ? null : <span className="bst-line">{PLAN_COPY.needs}</span>}
          <Button variant="ghost" size="sm" pending={checking} onClick={() => void watch.check()}>
            {PLAN_COPY.again}
          </Button>
        </p>
      )}
      {ready || step === "unknown" ? (
        <>
          <Segmented<ClaudeWhich>
            label={PLAN_COPY.which}
            className="bst-level"
            value={which}
            options={CLAUDE_WHICH.map((w) => ({ id: w, label: CLAUDE_COPY[w].label }))}
            onChange={onWhich}
          />
          <p className="bst-line">{CLAUDE_COPY[which].line}</p>
        </>
      ) : null}
    </div>
  );
};
