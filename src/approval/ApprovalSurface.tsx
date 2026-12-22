import React, { useEffect, useRef, useState } from "react";
import { ApprovalCard } from "./ApprovalCard";
import { PlanCard } from "./PlanCard";
import { planFromRequests, stepFromRequest } from "./plan";
import { allowForSession, approveRequest, denyMcp, trustSimilar, undoChange, usePendingApprovals } from "./api";
import "./ApprovalCard.css";
import { useLensState } from "../hooks/useLensState";
import { logFail } from "../failsafe/calls";
import { PAUSED_TITLE, setAgentsPaused } from "../presence/paused";

/**
 * The standalone topmost "Needs your OK" window: MCP requests that arrive while Lens is in the
 * background, and anything Lens's own assistant, the bridge inbox or Lens Apps is waiting on (window label `approval`, see docs/CLAUDE_CONTROL.md). Shows the oldest pending
 * request; hides itself when the queue is empty.
 */
export const ApprovalSurface: React.FC = () => {
  // Theme tokens (data-scheme, pack colours) and live updates, like every other surface.
  useLensState();
  const { requests, refresh } = usePendingApprovals();
  const first = requests[requests.length - 1];

  useEffect(() => {
    if (requests.length > 0) return;
    import("@tauri-apps/api/window")
      .then(({ getCurrentWindow }) => getCurrentWindow().hide())
      .catch(() => undefined);
  }, [requests.length]);

  // Fit the window to the card. It is transparent and always on top, so a window taller than its
  // card left an empty see-through box over the chat or page below that still caught clicks.
  const shell = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = shell.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let last = 0;
    const fit = () => {
      const h = Math.min(Math.ceil(el.getBoundingClientRect().height), Math.floor(window.screen.availHeight * 0.9));
      if (h < 40 || Math.abs(h - last) < 2) return;
      last = h;
      import("@tauri-apps/api/window")
        .then(({ getCurrentWindow, LogicalSize }) => getCurrentWindow().setSize(new LogicalSize(520, h)))
        .catch(logFail("Needs your OK", "fit the window to the card"));
    };
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    fit();
    return () => ro.disconnect();
  });

  // Several waiting steps of one assistant plan: one list with an Allow / Deny per step.
  const [answered, setAnswered] = useState<Record<string, "approved" | "denied">>({});
  const plan = planFromRequests(requests, first);

  if (!first) return <main ref={shell} className="ap-window" />;
  if (plan) {
    return (
      <main ref={shell} className="ap-window">
        {plan.some((r) => r.held) ? (
          <p className="ap-queue">
            {PAUSED_TITLE} ·{" "}
            <button type="button" className="ap-link" onClick={() => void setAgentsPaused(false).catch(logFail("Needs your OK", "resume agents"))}>
              Resume agents
            </button>
          </p>
        ) : null}
        <PlanCard
          key={plan.map((r) => r.id).join("|")}
          source={first.source}
          steps={plan.map((r, i) => stepFromRequest(r, i, answered[r.id]))}
          onDecide={async (id, approve) => {
            const req = plan.find((r) => r.id === id);
            if (!req) return;
            setAnswered((a) => ({ ...a, [id]: approve ? "approved" : "denied" }));
            // Each step is approved with its own token; a refused approval leaves it waiting.
            const ok = approve ? await approveRequest(req).catch(() => false) : (await denyMcp(id), true);
            if (!ok) setAnswered((a) => { const { [id]: _gone, ...rest } = a; return rest; });
            window.setTimeout(refresh, 600);
          }}
        />
      </main>
    );
  }
  return (
    <main ref={shell} className="ap-window">
      {requests.length > 1 ? <p className="ap-queue">{requests.length} requests waiting · oldest first</p> : null}
      <ApprovalCard
        key={first.id}
        request={first}
        onApprove={async () => {
          const ok = await approveRequest(first);
          window.setTimeout(refresh, 900);
          return ok;
        }}
        onDeny={() => {
          denyMcp(first.id).finally(() => window.setTimeout(refresh, 600));
        }}
        // An app Lens can't verify is asked each time: nothing is remembered for it.
        onAllowSession={first.preview.source?.kind === "unverified" ? undefined : (caps) => allowForSession(first.preview.source?.client ?? first.source, caps)}
        onApproveSimilar={async (span) => {
          if (first.preview.similar) await trustSimilar(first.preview.source?.client ?? first.source, first.preview.similar, span);
        }}
        onUndo={() => {
          undoChange().catch(() => undefined);
        }}
      />
    </main>
  );
};

export default ApprovalSurface;
