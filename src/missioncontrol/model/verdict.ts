// Feedback verdicts: Claude reads every new report (.github/workflows/feedback-claude.yml) and labels it
// approved or declined, with its reason in a hidden line of its note. Mission Control's Feedback page
// shows the ones that need Campton: agree or overrule, each one press through the usual confirm sheet.
// Plan: docs/plans/feedback-hub.md (wave 3).
import type { Issue, WriteAction } from "./types";

export type Verdict = "approved" | "declined" | "waiting";
export type Kind = "bug" | "idea" | "feedback";

export interface FeedbackItem {
  number: number;
  title: string;
  url?: string;
  kind: Kind;
  verdict: Verdict;
  /** Campton has already acted: closed, or put on the fix round / the plan. */
  decided: boolean;
  area: string | null;
  severity: "high" | "medium" | "low" | null;
  duplicate: boolean;
  needsInfo: boolean;
  at: string;
  body: string;
}

const names = (i: Issue) => i.labels.map((l) => l.name);

export function kindOf(labels: string[]): Kind | null {
  if (labels.includes("bug") || labels.includes("tester-report")) return "bug";
  if (labels.includes("enhancement")) return "idea";
  if (labels.includes("feedback")) return "feedback";
  return null;
}

export function toItem(i: Issue): FeedbackItem | null {
  if (i.pull_request) return null;
  const l = names(i);
  const kind = kindOf(l);
  if (!kind || l.includes("dashboard")) return null;
  const sev = l.find((n) => n.startsWith("sev:"))?.slice(4);
  return {
    number: i.number,
    title: i.title,
    url: i.html_url,
    kind,
    verdict: l.includes("declined") ? "declined" : l.includes("approved") ? "approved" : "waiting",
    decided: i.state !== "open" || l.includes("fix-round") || l.includes("planned"),
    area: l.find((n) => n.startsWith("area:"))?.slice(5) ?? null,
    severity: sev === "high" || sev === "medium" || sev === "low" ? sev : null,
    duplicate: l.includes("possible-duplicate"),
    needsInfo: l.includes("needs-info"),
    at: (i.created_at ?? i.updated_at ?? "").slice(0, 10),
    body: (i.body ?? "").replace(/<sub>[\s\S]*?<\/sub>/g, "").replace(/^###\s.*$/gm, "").trim().slice(0, 600),
  };
}

const SEV = { high: 0, medium: 1, low: 2 } as const;
/** Needs you first (Claude declined before approved: a wrong "no" loses a report), then the rest. */
export function queue(issues: Issue[]): { needsYou: FeedbackItem[]; waiting: FeedbackItem[]; done: FeedbackItem[] } {
  const items = issues.map(toItem).filter((x): x is FeedbackItem => !!x);
  const rank = (x: FeedbackItem) => (x.verdict === "declined" ? 0 : 1) * 10 + (x.severity ? SEV[x.severity] : 3);
  return {
    needsYou: items.filter((x) => !x.decided && x.verdict !== "waiting").sort((a, b) => rank(a) - rank(b) || b.number - a.number),
    waiting: items.filter((x) => !x.decided && x.verdict === "waiting").sort((a, b) => b.number - a.number),
    done: items.filter((x) => x.decided).sort((a, b) => b.number - a.number).slice(0, 30),
  };
}

/** Claude's reason, from the hidden line in its note: <!-- lens-verdict: declined: duplicate of #12 -->. */
export function reasonFrom(comments: { body?: string | null }[]): { verdict: Verdict; reason: string; note: string } | null {
  for (const c of [...comments].reverse()) {
    const b = c.body ?? "";
    if (!b.includes("lens-triage-note")) continue;
    const m = /<!--\s*lens-verdict:\s*(approved|declined)\s*:\s*([\s\S]*?)-->/.exec(b);
    const note = b.replace(/<!--[\s\S]*?-->/g, "").trim();
    return { verdict: (m?.[1] as Verdict) ?? "waiting", reason: (m?.[2] ?? "").trim(), note };
  }
  return null;
}

/** Where a yes puts it: bugs on the fix round, ideas and feedback on the plan. */
const yesLabel = (x: FeedbackItem) => (x.kind === "bug" ? "fix-round" : "planned");

/** The write each button makes. Agree follows Claude; overrule does the opposite. */
export function actionFor(x: FeedbackItem, choice: "agree" | "overrule"): WriteAction {
  const yes = (x.verdict === "approved") === (choice === "agree");
  if (yes) return { kind: "label", issue: x.number, labels: [yesLabel(x)] };
  // Claude's reason is written for Campton, so the sender gets a kind line instead.
  return { kind: "close", issue: x.number, note: "Thanks for sending this. It doesn't fit Lens right now, but it's read and kept.", notPlanned: true };
}

/** What the buttons say, so the choice is clear before the confirm sheet. */
export function buttonText(x: FeedbackItem): { agree: string; overrule: string } {
  const yes = x.kind === "bug" ? "Fix it" : "Add to plan";
  return x.verdict === "approved" ? { agree: yes, overrule: "Decline" } : { agree: "Decline", overrule: yes };
}
