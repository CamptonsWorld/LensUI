// The store's Submit section, as data: what someone can send in (a thing they made, or a thing they
// want) and the GitHub links that carry it. GitHub Issues is the only backend, the same as the
// feedback hub (docs/plans/feedback-hub.md): Lens opens a prefilled issue form in the browser and
// the person presses Submit there, so nothing leaves the PC on its own. The forms live in
// .github/ISSUE_TEMPLATE/store-submission.yml and store-request.yml; tools/feedback/lib.cjs sorts
// them onto the daily Feedback dashboard. Plan: docs/plans/store-refresh.md §5.
import { LENS_REPO } from "../report/founder";

/** What a submission or a request is about. The labels are the issue forms' dropdown options, word for word. */
export const SUBMIT_KINDS = [
  { id: "app", label: "App", hint: "A program for Windows, free to get" },
  { id: "plugin", label: "Plugin", hint: "Something for the Top Bar, the Dock or the Widget Drawer" },
  { id: "theme", label: "Theme", hint: "A .lenstheme look for Lens or Lens Browser" },
  { id: "wallpaper", label: "Wallpaper", hint: "A picture, a living wallpaper or a Backdrop Lab look" },
  { id: "game", label: "Game", hint: "Something for Lens Arcade" },
] as const;

export type SubmitKind = (typeof SUBMIT_KINDS)[number]["id"];

export const kindLabel = (k: SubmitKind): string => SUBMIT_KINDS.find((x) => x.id === k)?.label ?? "App";

export interface Submission {
  kind: SubmitKind;
  name: string;
  /** Where it lives: a GitHub repo, a release or a download page. */
  link: string;
  /** What it does, in a line. */
  line: string;
}

export interface Request {
  kind: SubmitKind;
  /** What they'd like in the store. */
  what: string;
  /** Optional: an app or site it's like. */
  like?: string;
}

const clip = (s: string, n: number) => s.replace(/\s+/g, " ").trim().slice(0, n);

/** A link someone typed, made safe to send: https only, or empty. */
export function cleanLink(raw: string): string {
  const s = raw.trim();
  if (!s) return "";
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`;
  try {
    const u = new URL(withScheme);
    return u.protocol === "https:" && u.hostname.includes(".") ? u.toString() : "";
  } catch {
    return "";
  }
}

/** Ready to send: a name, a line, and a link Lens can read. */
export const submissionReady = (s: Submission): boolean => !!clip(s.name, 80) && !!clip(s.line, 200) && !!cleanLink(s.link);

export const requestReady = (r: Request): boolean => clip(r.what, 300).length >= 3;

function issueUrl(template: string, title: string, fields: Record<string, string>): string {
  const q = new URLSearchParams({ template, title });
  for (const [k, v] of Object.entries(fields)) if (v) q.set(k, v);
  return `${LENS_REPO}/issues/new?${q.toString()}`;
}

/** The prefilled "Submit to Lens Apps" issue form. */
export function submissionUrl(s: Submission): string {
  const kind = kindLabel(s.kind);
  return issueUrl("store-submission.yml", `${kind}: ${clip(s.name, 80)}`, {
    kind,
    name: clip(s.name, 80),
    link: cleanLink(s.link),
    what: clip(s.line, 200),
  });
}

/** The prefilled "Ask for something in Lens Apps" issue form. */
export function requestUrl(r: Request): string {
  const kind = kindLabel(r.kind);
  return issueUrl("store-request.yml", `Wanted (${kind.toLowerCase()}): ${clip(r.what, 70)}`, {
    kind,
    what: clip(r.what, 300),
    like: clip(r.like ?? "", 120),
  });
}

/** Every submission and request, newest first, on GitHub. */
export const SUBMISSIONS_URL = `${LENS_REPO}/issues?q=is%3Aissue+label%3Asubmission`;
export const REQUESTS_URL = `${LENS_REPO}/issues?q=is%3Aissue+label%3Arequest+sort%3Areactions-%2B1-desc`;

/** How a submission becomes a listing, shown as three steps on the page. */
export const REVIEW_STEPS = [
  { title: "You send it", line: "A short form on GitHub, filled in from here. You see every word first." },
  { title: "Campton reads it", line: "Every one gets a yes or a no, with the reason, on the same issue." },
  { title: "It joins the store", line: "Listed with your name as the maker, at the version that was read." },
] as const;
