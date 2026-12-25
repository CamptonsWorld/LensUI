// Lens Buddy: what was said, without the words around it that say nothing.

/** A sentence without the words around it that say nothing: "please", "can you", "again". */
export const bare = (say: string): string =>
  say
    .toLowerCase()
    .replace(/[.!?]+$/, "")
    .replace(/^(please|can you|could you|now)\s+/, "")
    .replace(/,?\s+(for me|again|please)$/, "")
    .trim();

const QUOTED = /^(["“'‘])(.+)["”'’]$/;
/** What stands between quotes, where all of it does. */
export const inQuotes = (said: string): string | null => QUOTED.exec(said.trim().replace(/(["”'’])[.!?]$/, "$1"))?.[2].trim() ?? null;

/** A question to someone else, so its question mark is part of the words. */
const ASKS = /^(?:who|what|where|when|why|how|which|is|are|am|do|does|did|can|could|any(?:one|body)?|want|need|got|ready|really|hungry|lunch|coffee)\b/i;

/**
 * Words someone wants written, on a sign or a sticker: without their quotes, without the full stop a
 * microphone puts behind them, and with a capital. `question`: the whole sentence was one ("can you hold
 * a sign that says hello?"), so its question mark isn't theirs.
 */
export function asWritten(said: string, question = false): string {
  const quoted = inQuotes(said);
  if (quoted !== null) return quoted;
  const plain = /[.!?] /.test(said) ? said.trim() : said.trim().replace(/(?<![.\s])\.$/, "");
  const words = question && !ASKS.test(plain) ? plain.replace(/\?$/, "") : plain;
  // "iPhone" and "lens.app" are written the way they are.
  return /^[a-z]+(?=[\s,!?'’]|$)/.test(words) ? words.charAt(0).toUpperCase() + words.slice(1) : words;
}
