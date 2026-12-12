// Google apps in the + list (2026-12-09, ORION): for someone signed in to Google in Lens Browser,
// the list that unfolds from + offers Docs, Sheets, Slides and the rest as tiles, plus the Google
// files you opened lately, each opening as a tab. Off until you turn it on, in Settings › Profile
// or on the "Bring your stuff" setup step. Plan: docs/plans/google-apps.md.
//
// Lens never signs in to Google and never asks Google for anything here: a tile is a plain link
// to the app (Google asks you to sign in if you aren't), and "Recent" comes from Lens's own history
// on this PC. Listing your Drive files straight from Google would need Google's permission
// screens and app review; that is a later, separate choice (the plan's §5).
//
// Pure; tested in src/__tests__/googleApps.test.ts.
import type { HistoryEntry } from "./api";

export type GoogleAppId = "docs" | "sheets" | "slides" | "forms" | "drive" | "gmail" | "calendar" | "meet" | "keep" | "photos";

export interface GoogleApp {
  id: GoogleAppId;
  name: string;
  line: string;
  /** Home page for account `u` (0 = the first account you signed in with). */
  home(u: number): string;
  /** A new blank file, when the app has one. */
  make?(u: number): string;
  /** What a "new" tile makes, in plain words. */
  makeLine?: string;
  /** The tile's tint. Lens draws its own plain glyph on it, not Google's logo (docs/plans/google-apps.md §3). */
  tint: string;
  /** How Lens tells this app's files apart in history (path segment after the host). */
  file?: { host: string; kind: string };
}

const q = (u: number) => (u > 0 ? `?authuser=${u}` : "");

export const GOOGLE_APPS: GoogleApp[] = [
  { id: "docs", tint: "#4f7df3", makeLine: "A new document", name: "Docs", line: "Your Google Docs", home: (u) => `https://docs.google.com/document/u/${u}/`, make: (u) => `https://docs.google.com/document/u/${u}/create`, file: { host: "docs.google.com", kind: "document" } },
  { id: "sheets", tint: "#2f9e5b", makeLine: "A new spreadsheet", name: "Sheets", line: "Your Google Sheets", home: (u) => `https://docs.google.com/spreadsheets/u/${u}/`, make: (u) => `https://docs.google.com/spreadsheets/u/${u}/create`, file: { host: "docs.google.com", kind: "spreadsheets" } },
  { id: "slides", tint: "#e8a91c", makeLine: "A new presentation", name: "Slides", line: "Your Google Slides", home: (u) => `https://docs.google.com/presentation/u/${u}/`, make: (u) => `https://docs.google.com/presentation/u/${u}/create`, file: { host: "docs.google.com", kind: "presentation" } },
  { id: "forms", tint: "#7a55c9", makeLine: "A new form", name: "Forms", line: "Your Google Forms", home: (u) => `https://docs.google.com/forms/u/${u}/`, make: (u) => `https://docs.google.com/forms/u/${u}/create`, file: { host: "docs.google.com", kind: "forms" } },
  { id: "drive", tint: "#3c8bd9", name: "Drive", line: "Everything in your Google Drive", home: (u) => `https://drive.google.com/drive/u/${u}/my-drive`, file: { host: "drive.google.com", kind: "file" } },
  { id: "gmail", tint: "#d9473b", makeLine: "A new email", name: "Gmail", line: "Your inbox", home: (u) => `https://mail.google.com/mail/u/${u}/`, make: (u) => `https://mail.google.com/mail/u/${u}/?view=cm&fs=1` },
  { id: "calendar", tint: "#3f74e0", makeLine: "A new event", name: "Calendar", line: "Your Google Calendar", home: (u) => `https://calendar.google.com/calendar/u/${u}/r`, make: (u) => `https://calendar.google.com/calendar/u/${u}/r/eventedit` },
  { id: "meet", tint: "#1f9a7a", makeLine: "A new call", name: "Meet", line: "Start or join a call", home: (u) => `https://meet.google.com/${q(u)}`, make: (u) => `https://meet.google.com/new${q(u)}` },
  { id: "keep", tint: "#e2b21d", name: "Keep", line: "Your Google Keep notes", home: (u) => `https://keep.google.com/u/${u}/` },
  { id: "photos", tint: "#d65a8a", name: "Photos", line: "Your Google Photos", home: (u) => `https://photos.google.com/u/${u}/` },
];

/** Shown when you first turn it on: the four people reach for most, then mail and calendar. */
export const DEFAULT_GOOGLE_APPS: GoogleAppId[] = ["docs", "sheets", "slides", "drive", "gmail", "calendar"];

/** Most accounts the account picker offers (Google numbers them 0, 1, 2… in sign-in order). */
export const GOOGLE_ACCOUNTS = 5;
/** Most recent files the list shows. */
export const GOOGLE_RECENT = 3;

export interface GoogleAppsPrefs {
  /** The Google tiles show in the + list. Off by default. */
  on: boolean;
  /** Which apps, in this order. */
  apps: GoogleAppId[];
  /** A tile opens the app's home (your files) or a new blank file. */
  opens: "home" | "new";
  /** The Google files you opened lately in Lens Browser, from Lens's history on this PC. */
  recent: boolean;
  /** Which signed-in Google account (0 = the first you signed in with). */
  account: number;
}

export const DEFAULT_GOOGLE_PREFS: GoogleAppsPrefs = { on: false, apps: DEFAULT_GOOGLE_APPS, opens: "home", recent: true, account: 0 };

/** Saved prefs, cleaned: unknown apps dropped, nothing twice, values in range. */
export function googlePrefs(saved?: Partial<GoogleAppsPrefs> | null): GoogleAppsPrefs {
  const p = { ...DEFAULT_GOOGLE_PREFS, ...(saved ?? {}) };
  const known = new Set(GOOGLE_APPS.map((a) => a.id));
  const apps = (Array.isArray(p.apps) ? p.apps : DEFAULT_GOOGLE_APPS).filter((a, i, all) => known.has(a) && all.indexOf(a) === i);
  const account = Number.isFinite(p.account) ? Math.max(0, Math.min(GOOGLE_ACCOUNTS - 1, Math.round(p.account))) : 0;
  return { on: !!p.on, apps, opens: p.opens === "new" ? "new" : "home", recent: p.recent !== false, account };
}

/** Turned on from setup or the switch: on, with what you had before (or the defaults). */
export function turnOn(saved?: Partial<GoogleAppsPrefs> | null): GoogleAppsPrefs {
  const p = googlePrefs(saved);
  return { ...p, on: true, apps: p.apps.length ? p.apps : DEFAULT_GOOGLE_APPS };
}

/** One app in or out, keeping the catalogue's order. */
export function toggleApp(p: GoogleAppsPrefs, id: GoogleAppId): GoogleAppsPrefs {
  const has = p.apps.includes(id);
  const next = new Set(has ? p.apps.filter((a) => a !== id) : [...p.apps, id]);
  return { ...p, apps: GOOGLE_APPS.map((a) => a.id).filter((a) => next.has(a)) };
}

export interface GoogleTile {
  id: GoogleAppId;
  tint: string;
  name: string;
  line: string;
  url: string;
}

/** The tiles for the + list, or none while it is off. */
export function googleTiles(p: GoogleAppsPrefs): GoogleTile[] {
  if (!p.on) return [];
  return p.apps
    .map((id) => GOOGLE_APPS.find((a) => a.id === id))
    .filter((a): a is GoogleApp => !!a)
    .map((a) => {
      const make = p.opens === "new" && a.make;
      return { id: a.id, tint: a.tint, name: a.name, line: make ? a.makeLine ?? a.line : a.line, url: make ? a.make!(p.account) : a.home(p.account) };
    });
}

export interface GoogleFile {
  app: GoogleAppId;
  /** The file's id in Google, so the same file never shows twice. */
  id: string;
  title: string;
  url: string;
  lastVisitMs: number;
}

const SUFFIX = / [-–] Google (Docs|Sheets|Slides|Forms|Drive)$/;

/** Which app a history address is a file of, and the file's id. */
export function googleFileOf(url: string): { app: GoogleAppId; id: string } | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;
  const parts = u.pathname.split("/").filter(Boolean);
  // /document/d/<id>/edit, /document/u/1/d/<id>/edit, /file/d/<id>/view
  const kind = parts[0];
  const d = parts.indexOf("d");
  const id = d > 0 ? parts[d + 1] : undefined;
  if (!id || !/^[A-Za-z0-9_-]{10,}$/.test(id)) return null;
  const app = GOOGLE_APPS.find((a) => a.file && a.file.host === u.hostname && a.file.kind === kind);
  return app ? { app: app.id, id } : null;
}

/**
 * The Google files you opened lately, newest first, from Lens's own history: only apps you kept
 * in the list, each file once, at most `max`. A title without a name ("Untitled document") is kept;
 * an empty one reads as the app's name.
 */
export function googleRecents(entries: HistoryEntry[], p: GoogleAppsPrefs, max = GOOGLE_RECENT): GoogleFile[] {
  if (!p.on || !p.recent) return [];
  const apps = new Set(p.apps);
  const seen = new Set<string>();
  const out: GoogleFile[] = [];
  for (const e of [...entries].sort((a, b) => b.lastVisitMs - a.lastVisitMs)) {
    const f = googleFileOf(e.url);
    if (!f || !apps.has(f.app) || seen.has(f.id)) continue;
    seen.add(f.id);
    const app = GOOGLE_APPS.find((a) => a.id === f.app)!;
    const title = e.title.replace(SUFFIX, "").trim() || `A file in Google ${app.name}`;
    out.push({ app: f.app, id: f.id, title, url: e.url, lastVisitMs: e.lastVisitMs });
    if (out.length >= max) break;
  }
  return out;
}

/** What Lens asks its own history for, to find recent Google files. */
export const RECENT_QUERIES = ["docs.google.com/", "drive.google.com/file/"];

/**
 * Google's own sign-in page, opened in a tab of the Space you're in (2026-12-10). Google asks for
 * the account and password itself; Lens never sees them. Already signed in: Google shows your
 * account page instead, so the same button also answers "which account is this Space on?".
 * Tested on ORION's PC 12-10: Google sign-in works in Lens Browser (WebView2 reports itself as Edge).
 */
export const GOOGLE_SIGN_IN = "https://accounts.google.com/ServiceLogin?continue=https%3A%2F%2Fmyaccount.google.com%2F";
