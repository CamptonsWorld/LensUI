import React, { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { ApprovalCard } from "./ApprovalCard";
import { PlanCard } from "./PlanCard";
import { planFromRequests, planKey, stepFromRequest } from "./plan";
import { allowForSession, approveRequest, denyMcp, trustSimilar, undoChange, usePendingApprovals } from "./api";
import type { ApprovalRequest } from "./model";
import "./ApprovalCard.css";
import { useLensState } from "../hooks/useLensState";
import { setAgentsPaused } from "../presence/paused";
import { hideSurface, logFail, quiet } from "../failsafe/calls";
import { PresenceList } from "../ui/motion";
import { useSurfaceExitAck } from "../ui/motion/useSurfaceTransition";
import { useNoticeArea } from "../surfaces/noticeWindow";

/** True from the moment the window is on screen until it closes, so the card slides in where it can be seen. */
function useOnScreen(waiting: boolean): boolean {
  const [up, setUp] = useState(false);
  const live = useRef(false);
  useEffect(() => {
    const un = listen<{ label: string; state: string }>("lens://surface-glide", (e) => {
      if (e.payload?.label !== "approval") return;
      if (e.payload.state === "open") {
        live.current = true;
        setUp(true);
      } else if (e.payload.state === "closing") {
        live.current = false;
        setUp(false);
      } else if (!live.current) {
        setUp(false);
      }
    });
    return () => {
      un.then((f) => f()).catch(quiet);
    };
  }, []);
  // A window shown before this page was listening: the card is drawn anyway.
  useEffect(() => {
    if (up || !waiting) return;
    const t = window.setTimeout(() => setUp(true), 1000);
    return () => window.clearTimeout(t);
  }, [up, waiting]);
  return up;
}

/** Enter and Esc work only while the window has the keyboard: their hints show only then. */
function useHasKeys(): boolean {
  const [has, setHas] = useState(() => typeof document !== "undefined" && document.hasFocus());
  useEffect(() => {
    const on = () => setHas(true);
    const off = () => setHas(false);
    window.addEventListener("focus", on);
    window.addEventListener("blur", off);
    return () => {
      window.removeEventListener("focus", on);
      window.removeEventListener("blur", off);
    };
  }, []);
  return has;
}

/**
 * "Needs your OK" in the corner of the screen: MCP requests that arrive while Lens is in the
 * background, and anything Lens's own assistant, the bridge inbox or Lens Apps is waiting on
 * (window label `approval`, docs/CLAUDE_CONTROL.md, docs/plans/notifications.md). Shows the oldest
 * pending request; hides itself when the queue is empty.
 */
export const ApprovalSurface: React.FC = () => {
  // Theme tokens (data-scheme, pack colours) and live updates, like every other surface.
  useLensState();
  const { requests, refresh } = usePendingApprovals();
  const first = requests[requests.length - 1];
  const up = useOnScreen(requests.length > 0);
  const hasKeys = useHasKeys();
  useSurfaceExitAck("approval"); // the window goes once the last card has slid out

  const drew = useRef(false);
  useEffect(() => {
    if (requests.length > 0) {
      drew.current = drew.current || up;
      return;
    }
    if (!up) return;
    // Closing at once hands the keyboard back while the last card slides out. Opened with nothing
    // to show, it waits for the list to load before it gives up.
    const t = window.setTimeout(() => void hideSurface("approval"), drew.current ? 0 : 1500);
    drew.current = false;
    return () => window.clearTimeout(t);
  }, [requests.length, up]);

  const shell = useRef<HTMLElement>(null);
  useNoticeArea("approval", shell, ".ap-slot");

  // Asked for with a key: the keyboard lands on the card, so Esc and Enter work at once.
  useEffect(() => {
    if (hasKeys && up) shell.current?.querySelector<HTMLElement>(".ap-card[tabindex]")?.focus({ preventScroll: true });
  }, [hasKeys, up, first?.id]);

  // Several waiting steps of one assistant plan: one list with an Allow / Deny per step.
  const [answered, setAnswered] = useState<Record<string, "approved" | "denied">>({});
  const plan = planFromRequests(requests, first);
  const shown = up && first ? [{ key: plan ? `plan-${planKey(first.reference)}` : first.id, first, plan, waiting: requests.length }] : [];

  const planCard = (reqs: ApprovalRequest[], source: string) => (
    <PlanCard
      source={source}
      held={reqs.some((r) => r.held)}
      onResume={() => void setAgentsPaused(false).catch(logFail("Needs your OK", "resume agents"))}
      steps={reqs.map((r, i) => stepFromRequest(r, i, answered[r.id]))}
      onDecide={async (id, approve) => {
        const req = reqs.find((r) => r.id === id);
        if (!req) return;
        setAnswered((a) => ({ ...a, [id]: approve ? "approved" : "denied" }));
        // Each step is approved with its own token; a refused approval leaves it waiting.
        const ok = approve ? await approveRequest(req).catch(() => false) : (await denyMcp(id), true);
        if (!ok) setAnswered((a) => { const { [id]: _gone, ...rest } = a; return rest; });
        window.setTimeout(refresh, 600);
      }}
    />
  );

  return (
    <main ref={shell} className={`ap-window${hasKeys ? " has-keys" : ""}`}>
      <PresenceList className="ap-stack" itemClassName="ap-slot" items={shown} getKey={(s) => s.key} enter={{ x: 26, scale: 0.98, opacity: 0 }} exit={{ x: 18, scale: 0.98, opacity: 0 }}>
        {({ first: req, plan: steps, waiting }) =>
          steps ? (
            planCard(steps, req.source)
          ) : (
            <ApprovalCard
              request={req}
              note={waiting > 1 ? `1 of ${waiting}` : undefined}
              onApprove={async () => {
                const ok = await approveRequest(req);
                window.setTimeout(refresh, 900);
                return ok;
              }}
              onDeny={() => {
                denyMcp(req.id).finally(() => window.setTimeout(refresh, 600));
              }}
              // An app Lens can't verify is asked each time: nothing is remembered for it.
              onAllowSession={req.preview.source?.kind === "unverified" ? undefined : (caps) => allowForSession(req.preview.source?.client ?? req.source, caps)}
              onApproveSimilar={async (span) => {
                if (req.preview.similar) await trustSimilar(req.preview.source?.client ?? req.source, req.preview.similar, span);
              }}
              onUndo={() => {
                undoChange().catch(() => undefined);
              }}
            />
          )
        }
      </PresenceList>
    </main>
  );
};

export default ApprovalSurface;
