// "Keep this in mind?": after a run, Lens may offer one line from what the person said for their
// living notes (Flint's "a statement with a fact in it" rule, docs/plans/agent-space.md › Living
// notes). Rules only, no model, nothing saved until the person taps Add. Never offered while
// living notes are off.

const PATTERNS: RegExp[] = [
  /\b(?:please\s+)?(?:remember|keep in mind|note)\s+(?:that\s+)?(.{6,})/i,
  /\b(call me\s+[\p{L}'-]{2,30})\b/iu,
  /\b(i\s+(?:prefer|like|always|never|usually|use|work in|work on|live in|write in|speak)\b.{3,})/i,
  /\b(my\s+(?:name|work|projects?|files?|music|time ?zone|editor|browser)\s+(?:is|are|lives?|sits?)\b.{2,})/i,
];

function tidy(s: string): string {
  let t = s.replace(/\s+/g, " ").trim().replace(/[\s,;:]+$/, "");
  // Cut at the first sentence end, so the ask that follows doesn't come along.
  const end = t.search(/[.!?](\s|$)/);
  if (end > 0) t = t.slice(0, end);
  if (t.length > 140) t = `${t.slice(0, 139).replace(/\s+\S*$/, "")}…`;
  t = t.charAt(0).toUpperCase() + t.slice(1);
  return /[.!?…]$/.test(t) ? t : `${t}.`;
}

/** One line worth keeping from what the person typed, or null. */
export function noteFrom(text: string): string | null {
  for (const re of PATTERNS) {
    const m = re.exec(text);
    if (m?.[1]) {
      const line = tidy(m[1]);
      if (line.replace(/[^\p{L}]/gu, "").length >= 6) return line;
    }
  }
  return null;
}

/** True when the notes already say this (case and punctuation aside). */
export function alreadyNoted(notes: string, line: string): boolean {
  const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  return norm(notes).includes(norm(line));
}

/** The notes with the line added on its own line. */
export function appendNote(notes: string, line: string): string {
  const body = notes.replace(/\s+$/, "");
  return body ? `${body}\n${line}` : line;
}
