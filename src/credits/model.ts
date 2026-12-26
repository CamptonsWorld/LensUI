// Lens's open source credits: the shape of src/credits/credits.json (written by
// tools/credits/gen.mjs) and the pure helpers both the Settings page and the website use.
// Plan and rules: docs/plans/credits.md.

export type CreditTier = "foundation" | "inside" | "data" | "fonts" | "ideas";

export interface FeaturedCredit {
  id: string;
  name: string;
  by: string;
  url: string;
  /** "owner/repo" on GitHub, when it has one. */
  repo: string | null;
  tier: CreditTier;
  /** What it does in Lens, in one plain line. */
  line: string;
  licence: string;
  version: string | null;
  /** About Lens Buddy only, so it shows where Lens Buddy does (`shownCredits`). */
  buddy?: true;
}

export interface ProjectCredit {
  name: string;
  repo: string;
  gh: string | null;
  licence: string;
  by: string;
  desc: string;
  /** A build tool: credited, but none of it ships in the app. */
  tool: boolean;
  funding: string | null;
  /** "name@version" for every package of this project in the build; " (build tool)" marks one that doesn't ship. */
  packages: string[];
}

export interface Credits {
  lockHash: string;
  counts: { projects: number; packages: number; crates: number; npm: number; tools: number; people: number };
  licences: { name: string; n: number }[];
  tiers: { id: CreditTier; title: string; line: string }[];
  featured: FeaturedCredit[];
  projects: ProjectCredit[];
  people: string[];
}

/** The credits to show: the ones about Lens Buddy only where Lens Buddy itself shows. */
export function shownCredits(c: Credits, buddy: boolean): Credits {
  return buddy ? c : { ...c, featured: c.featured.filter((f) => !f.buddy) };
}

/** Licence families as shares of the shipped packages, largest first; the small ones fold into "Other". */
export function licenceShares(c: Pick<Credits, "licences">, keep = 5): { name: string; n: number; pct: number }[] {
  const total = c.licences.reduce((s, l) => s + l.n, 0) || 1;
  const head = c.licences.slice(0, keep);
  const rest = c.licences.slice(keep).reduce((s, l) => s + l.n, 0);
  const rows = rest ? [...head, { name: "Other", n: rest }] : head;
  return rows.map((l) => ({ ...l, pct: Math.round((l.n / total) * 1000) / 10 }));
}

/** Projects matching a search (name, maker, licence, package or description) and a licence family. */
export function filterProjects(list: ProjectCredit[], query: string, licence = ""): ProjectCredit[] {
  const q = query.trim().toLowerCase();
  const lf = licence.toLowerCase();
  return list.filter((p) => {
    if (lf && !p.licence.toLowerCase().includes(lf)) return false;
    if (!q) return true;
    return [p.name, p.by, p.licence, p.gh ?? "", p.desc, ...p.packages].some((s) => s.toLowerCase().includes(q));
  });
}

export type ReelBlock =
  | { kind: "title"; text: string; sub?: string }
  | { kind: "heading"; text: string }
  | { kind: "pairs"; rows: [string, string][] }
  | { kind: "names"; names: string[]; cols: number }
  | { kind: "line"; text: string };

/** The rolling credits, top to bottom: Lens, its maker, the featured tiers, every project, every person, and you. */
export function reelBlocks(c: Credits, maker = "Campton"): ReelBlock[] {
  const out: ReelBlock[] = [{ kind: "title", text: "Lens", sub: "the everything open-source desktop" }, { kind: "pairs", rows: [["Made by", maker]] }];
  for (const t of c.tiers) {
    const rows = c.featured.filter((f) => f.tier === t.id).map((f) => [f.name, f.by] as [string, string]);
    if (!rows.length) continue;
    out.push({ kind: "heading", text: t.title }, { kind: "pairs", rows });
  }
  const shown = new Set(c.featured.map((f) => f.name.toLowerCase()));
  const rest = c.projects.filter((p) => !p.tool && !shown.has(p.name.toLowerCase())).map((p) => p.name);
  out.push({ kind: "heading", text: `And ${rest.length} more projects` }, { kind: "names", names: rest, cols: 3 });
  if (c.people.length) out.push({ kind: "heading", text: "Written by" }, { kind: "names", names: c.people, cols: 3 });
  out.push(
    { kind: "heading", text: "And you" },
    { kind: "line", text: "Everyone who tests Lens, reports a bug, suggests an idea or builds a piece of it." },
    { kind: "title", text: "Thank you." },
  );
  return out;
}
