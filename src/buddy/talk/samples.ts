// Lens Buddy: the few lines it has where no real brain can answer (the preview, the app's tester and
// the Lens website's Buddy page). Each is plain about being one of a few, and none of them is sent
// anywhere: they are chosen here from what was typed.

/** Where the line is shown changes only what it says about getting a real answer. */
export type SampleWhere = "preview" | "site";

/** A sample answer to what was said, in the Buddy's name. */
export function stockReply(say: string, name: string, where: SampleWhere = "preview"): string {
  const s = say.toLowerCase();
  if (/\b(hi|hello|hey|good (morning|evening|afternoon))\b/.test(s)) return `Hello. I'm ${name}. It's good to see you.`;
  if (/your name|who are you|what are you/.test(s)) return `I'm ${name}, a Lens Buddy. I keep you company while Lens does the work.`;
  if (/what can you do|help/.test(s)) return "I can wave, dance, dress up and talk. For things done on your PC, Lens Magic is the one to ask.";
  if (/\b(dance|wave|jump|bow|cheer|stretch)\b/.test(s)) return where === "site" ? "Press a move under me and I'll do it." : "Open the Moves panel and press a key. I'll do the rest.";
  if (/thank/.test(s)) return "Any time.";
  return where === "site"
    ? "On this page I only know a few lines. In Lens I answer with the AI you choose."
    : "In this preview, Lens only knows a few lines. Pick Claude in the Talk panel and I'll answer properly.";
}

/** The move that goes with a sample answer, if one does. */
export function stockMove(say: string): "hello" | "dance" | "cheer" | "bow" | "jump" | "think" | null {
  const s = say.toLowerCase();
  if (/\b(hi|hello|hey)\b/.test(s)) return "hello";
  for (const m of ["dance", "cheer", "bow", "jump"] as const) if (s.includes(m)) return m;
  if (/\?$/.test(s.trim())) return "think";
  return null;
}
