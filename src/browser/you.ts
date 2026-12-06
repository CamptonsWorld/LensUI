// Who is using Lens Browser, for the picture at the top of the pane and its You menu. Today it is
// the Windows account (name and picture, `browser_account`). Lens ID (docs/plans/lens-accounts.md,
// PR 82) will hand its profile in here and win, so the pane never needs its own profile model.
// Pure; tested in src/__tests__/browserYou.test.ts.
import type { BrowserAccount } from "./api";

export interface You {
  name: string;
  initials: string;
  /** A data: or file URL for the picture, or null for initials. */
  picture: string | null;
  /** Where it came from: the Windows account now, a Lens ID profile later. */
  source: "windows" | "lens-id" | "none";
}

/** The parts of a Lens ID profile the pane uses (PR 82 fills this in). */
export interface LensIdProfile {
  name?: string | null;
  picture?: string | null;
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "";
  const first = [...parts[0]][0] ?? "";
  const last = parts.length > 1 ? ([...parts[parts.length - 1]][0] ?? "") : "";
  return (first + last).toUpperCase();
}

const okPicture = (p: unknown): string | null => (typeof p === "string" && /^(data:image\/|https?:|file:|asset:)/.test(p) ? p : null);

/** The person: a Lens ID profile when there is one, else the Windows account, else "You". */
export function youOf(account?: BrowserAccount | null, lensId?: LensIdProfile | null): You {
  const idName = lensId?.name?.trim();
  if (lensId && (idName || okPicture(lensId.picture))) {
    const name = idName || account?.name?.trim() || "You";
    return { name, initials: initialsOf(name), picture: okPicture(lensId.picture) ?? okPicture(account?.picture), source: "lens-id" };
  }
  const name = account?.name?.trim();
  if (name) return { name, initials: account?.initials?.trim() || initialsOf(name), picture: okPicture(account?.picture), source: "windows" };
  return { name: "You", initials: "", picture: null, source: "none" };
}
