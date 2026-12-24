// The part of a Guide entry worth reading: its first sentence or two. The rest is there for search.
import type { GuideEntry } from "./types";

const LINE_MAX = 230;

/** What a sentence of an entry is for finding it by, not for reading: old names, and which list it is in. */
const TAIL = /^(?:Called .+ before Lens|A dock style\.|Theme pack \()/;

/** The first sentence or two of an entry, without the lists of labels some of them end with. */
export function leadOf(e: Pick<GuideEntry, "text" | "kind" | "title">, max = LINE_MAX): string {
  const out: string[] = [];
  for (const part of e.text.replace(/\s+/g, " ").trim().split(/(?<=[.!?])\s+(?=[A-Z“"])/)) {
    // A card's line runs on into its labels: "Keyboard shortcuts. Shortcuts."
    const label = e.kind === "card" && (part.split(" ").length < 3 || part.replace(/\.$/, "") === e.title);
    if (part.includes(" · ") || label || TAIL.test(part) || out.length === (e.kind === "lesson" ? 1 : 3)) break;
    if (out.length && out.join(" ").length + part.length + 1 > max) break;
    out.push(part);
  }
  return out.join(" ").trim();
}
