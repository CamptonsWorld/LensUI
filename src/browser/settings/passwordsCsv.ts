// Passwords from another browser, wave 1 (docs/plans/browser-settings.md §Passwords): read the
// passwords file Chrome, Edge, Firefox or Safari saves (.csv) and say what is in it. Only counts
// leave this file: never a password, a user name or a note. Nothing is kept; the text is dropped as
// soon as the counts are worked out. Saving them into Lens's sealed store is wave 2.

export type CsvSource = "chrome" | "firefox" | "safari" | "other";

export type CsvSummary =
  | { ok: true; source: CsvSource; count: number; sites: number; skipped: number }
  | { ok: false; reason: string };

/** Bigger than any real passwords file; a guard against picking the wrong file. */
export const MAX_CSV_BYTES = 5 * 1024 * 1024;

/** RFC 4180 rows: commas, quotes doubled inside quoted fields, CRLF or LF line ends. */
export function csvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const t = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) {
      if (c === '"') {
        if (t[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f.trim() !== ""));
}

/** Which browser wrote the file, from its header row. */
export function csvSource(header: string[]): CsvSource {
  const h = header.map((x) => x.trim().toLowerCase());
  if (h.includes("httprealm") || h.includes("formactionorigin")) return "firefox";
  if (h.includes("otpauth") || (h[0] === "title" && h.includes("url"))) return "safari";
  if (h[0] === "name" && h.includes("url") && h.includes("password")) return "chrome";
  return "other";
}

function hostOf(u: string): string | null {
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(u) ? u : `https://${u}`);
    return url.hostname || null;
  } catch {
    // Not a web address (an app sign-in, say): it counts as skipped.
    return null;
  }
}

/** Counts what a passwords file holds. Rows without a web address or a password are skipped. */
export function summarisePasswordsCsv(text: string): CsvSummary {
  const rows = csvRows(text);
  if (!rows.length) return { ok: false, reason: "That file is empty." };
  const header = rows[0].map((x) => x.trim().toLowerCase());
  const col = (...names: string[]) => header.findIndex((h) => names.includes(h));
  const url = col("url", "login_uri", "website", "origin");
  const pass = col("password", "login_password");
  if (url < 0 || pass < 0) return { ok: false, reason: "That doesn't look like a passwords file. It needs a url column and a password column." };
  const sites = new Set<string>();
  let count = 0;
  let skipped = 0;
  for (const r of rows.slice(1)) {
    const host = hostOf((r[url] ?? "").trim());
    if (!host || !(r[pass] ?? "")) {
      skipped++;
      continue;
    }
    count++;
    sites.add(host.replace(/^www\./, ""));
  }
  return { ok: true, source: csvSource(rows[0]), count, sites: sites.size, skipped };
}

export const SOURCE_LABEL: Record<CsvSource, string> = { chrome: "Chrome or Edge", firefox: "Firefox", safari: "Safari", other: "another password manager" };
