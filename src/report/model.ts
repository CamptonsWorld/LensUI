// Help & Feedback › Report a problem or share an idea (docs/REPORTING.md). Pure parts, unit-tested in src/__tests__/report.test.ts.
// The report text itself is built and redacted in Rust (src-tauri/src/report.rs) so the preview
// is exactly what gets shared.
import type { ReportPreview, ReportRequest } from "../types/generated";

export type { ReportPreview, ReportRequest };

export interface Attachment {
  key: keyof Pick<ReportRequest, "includeSystem" | "includeLog" | "includeCrash" | "includeSelfTest" | "includeSettings">;
  label: string;
  desc: string;
}

/** What can be attached, in the order the sheet lists it. */
export const ATTACHMENTS: Attachment[] = [
  { key: "includeSystem", label: "Lens and Windows versions", desc: "Lens version, Windows build and WebView2." },
  { key: "includeLog", label: "Recent log", desc: "The last 200 lines of this session's log." },
  { key: "includeCrash", label: "Latest crash report", desc: "Only if Lens has crashed on this PC." },
  { key: "includeSelfTest", label: "Self-test", desc: "A read-only health check of Lens." },
  { key: "includeSettings", label: "Which features are on", desc: "Switches and choices only: no text, paths, names or keys." },
];

export type ReportKind = "problem" | "idea" | "feedback";

/** The three things a person can send from Help & Feedback, with the words the sheet uses for each. */
export const KINDS: { id: ReportKind; label: string; ask: string; placeholder: string; intro: string; send: string }[] = [
  {
    id: "problem",
    label: "Something's wrong",
    ask: "What happened?",
    placeholder: "What happened, and what were you doing? For example: the Dock stayed open after I closed Settings.",
    intro: "Tell us what went wrong.",
    send: "Write a few words about what happened to send the report.",
  },
  {
    id: "idea",
    label: "An idea",
    ask: "What would make Lens better for you?",
    placeholder: "What would make Lens better for you? For example: I'd love the Shelf to remember things after a restart.",
    intro: "Ideas shape what gets built next, big or small.",
    send: "Write a few words about your idea to send it.",
  },
  {
    id: "feedback",
    label: "Feedback",
    ask: "What's on your mind?",
    placeholder: "Setting up the Dock was quick, but I couldn't find…",
    intro: "Anything you love, anything confusing, anything at all.",
    send: "Write a few words to send your feedback.",
  },
];

/** The one switch the sheet shows: the parts that help fix a problem. The rest stay under "See exactly what's sent". */
export const DETAILS = {
  label: "Include details that help fix it",
  desc: "Lens and Windows versions, the recent log and the latest crash, with names and keys removed.",
};
const DETAIL_KEYS = ["includeSystem", "includeLog", "includeCrash"] as const;
export const detailsOn = (r: ReportRequest) => DETAIL_KEYS.every((k) => r[k]);
export const withDetails = (r: ReportRequest, on: boolean): ReportRequest => ({ ...r, includeSystem: on, includeLog: on, includeCrash: on });

export const kindOf = (id: string | undefined) => KINDS.find((k) => k.id === id) ?? KINDS[0];

/**
 * A fresh report. A problem attaches versions, log and the latest crash; the slower or more
 * personal parts stay off. An idea or feedback attaches only the versions.
 */
export function emptyRequest(kind: ReportKind = "problem"): ReportRequest {
  const problem = kind === "problem";
  return {
    kind,
    whatHappened: "",
    steps: "",
    includeSystem: true,
    includeLog: problem,
    includeCrash: problem,
    includeSelfTest: false,
    includeSettings: false,
  };
}

/** Can the report be sent yet? Needs a few words about what happened. */
export function canSend(req: ReportRequest): boolean {
  return req.whatHappened.trim().length >= 4;
}

/** What the sheet says once a report is sent. */
export function sentNote(id: string, contact: string): string {
  const ref = id ? ` (${id})` : "";
  return contact.trim()
    ? `Sent${ref}. Thank you! Campton reads every one, and you'll hear back at ${contact.trim()}.`
    : `Sent${ref}. Thank you! Campton reads every one.`;
}

/** What "Open on GitHub" will tell the person before their browser opens. */
export function openNote(p: ReportPreview | null): string {
  if (!p) return "";
  return p.needsPaste
    ? "The report is long, so it's on your clipboard. Paste it into the issue where it says so."
    : "Your browser opens a new GitHub issue with the report filled in. Nothing is sent until you submit it there.";
}

/** What Troubleshoot › Export logs puts in the zip (mirrors `report::log_bundle` in Rust). */
export const LOG_BUNDLE: [string, string][] = [
  ["system.txt", "Lens, Windows and WebView2 versions."],
  ["session-log.txt", "What Lens noted since it started."],
  ["lens.log", "The log file Lens keeps on disk (the last 5,000 lines)."],
  ["settings.txt", "Which features are on: switches and short choices only."],
  ["crashes/", "The latest five crash reports, if Lens has crashed."],
  ["README.txt", "What each file is."],
];
