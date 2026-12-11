/**
 * Who made a shared look, desk or plugin (docs/BUILD_WITH_AI.md › Credit).
 *
 * Any shared file may carry, beside its own fields:
 *   "by": { "name": "Ada", "lensId": "did:key:z6Mk…", "url": "https://github.com/ada" },
 *   "licence": "MIT",
 *   "madeWith": "Claude Code"
 * `by` may also be a plain name string. Nothing here is trusted: every field is cleaned,
 * clamped and dropped if it doesn't fit. A Lens ID here is only a claim until a signature
 * check (a later wave) marks it `verified`.
 */

/** Open licences a shared file may use. Anything else counts as the default. */
export const LICENCES = ["MIT", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause", "CC0-1.0", "CC-BY-4.0", "CC-BY-SA-4.0"] as const;
export type Licence = (typeof LICENCES)[number];
/** Lens is MIT, so a shared file without a licence is too. */
export const DEFAULT_LICENCE: Licence = "MIT";

export interface Maker {
  name: string;
  /** did:key Lens ID, as claimed by the file. */
  lensId: string | null;
  /** An https page about the maker (GitHub, site). */
  url: string | null;
}

export interface Credit {
  /** null = no maker named ("Unknown maker"). */
  by: Maker | null;
  licence: Licence;
  /** True when the file named its licence; false when it fell back to the default. */
  licenceStated: boolean;
  /** Which AI helped, as the maker put it. */
  madeWith: string | null;
  /** Set by a signature check; parsing alone never verifies. */
  verified: false;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Printable text, no control or bidi-override characters, trimmed to `max`. */
export function cleanText(v: unknown, max: number): string {
  if (typeof v !== "string") return "";
  return v
    .replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩﻿]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max)
    .trim();
}

const LENS_ID = /^did:key:z[1-9A-HJ-NP-Za-km-z]{40,60}$/;
const URL_OK = /^https:\/\/[A-Za-z0-9.-]+(?::\d+)?(\/[^\s"'<>\\]*)?$/;

function maker(v: unknown): Maker | null {
  if (typeof v === "string") {
    const name = cleanText(v, 60);
    return name ? { name, lensId: null, url: null } : null;
  }
  if (!isObj(v)) return null;
  const name = cleanText(v.name, 60);
  const lensId = typeof v.lensId === "string" && LENS_ID.test(v.lensId) ? v.lensId : null;
  const url = typeof v.url === "string" && v.url.length <= 300 && URL_OK.test(v.url) ? v.url : null;
  if (!name && !lensId) return null;
  return { name: name || "Lens ID " + lensId!.slice(-6), lensId, url };
}

/** Reads the credit fields of any shared file. Never throws. */
export function readCredit(raw: unknown): Credit {
  const r = isObj(raw) ? raw : {};
  // Older plugin manifests and gallery entries name the maker in `author`.
  const by = maker(r.by) ?? maker(r.author);
  const stated = typeof r.licence === "string" ? LICENCES.find((l) => l.toLowerCase() === r.licence!.toString().trim().toLowerCase()) : undefined;
  const madeWith = cleanText(r.madeWith, 40) || null;
  return { by, licence: stated ?? DEFAULT_LICENCE, licenceStated: !!stated, madeWith, verified: false };
}

/** The fields to write into a file being shared. Empty parts are left out. */
export function creditFields(c: { name?: string; lensId?: string | null; url?: string | null; licence?: string; madeWith?: string | null }): Record<string, unknown> {
  const read = readCredit({ by: { name: c.name, lensId: c.lensId, url: c.url }, licence: c.licence, madeWith: c.madeWith });
  const out: Record<string, unknown> = {};
  if (read.by) {
    const by: Record<string, string> = { name: read.by.name };
    if (read.by.lensId) by.lensId = read.by.lensId;
    if (read.by.url) by.url = read.by.url;
    out.by = by;
  }
  out.licence = read.licence;
  if (read.madeWith) out.madeWith = read.madeWith;
  return out;
}

/** One line for a card: "By Ada · MIT · made with Claude Code". */
export function creditLine(c: Credit): string {
  const parts = [c.by ? `By ${c.by.name}` : "Unknown maker", c.licence];
  if (c.madeWith) parts.push(`made with ${c.madeWith}`);
  return parts.join(" · ");
}
