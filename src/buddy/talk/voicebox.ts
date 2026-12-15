// Lens Buddy: voices from Voicebox. Voicebox is an open-source voice studio (MIT,
// github.com/jamiepine/voicebox) that runs on the person's own PC and answers at a local address.
// When it is running, the voices made in it can be the Buddy's voice. Lens bundles none of it and
// installs nothing: it only asks the copy the person already runs, on this PC, and nothing here
// reaches the internet. With Voicebox closed, the Buddy speaks in Lens Voice as before.

/** Voicebox listens here, on this PC only. */
export const VOICEBOX_URL = "http://127.0.0.1:17493";
/** What Lens calls itself when it asks. */
const CLIENT = { "X-Voicebox-Client-Id": "lens-buddy" } as const;
/** How a Voicebox voice is written in the Buddy's settings: this, then the voice's name. */
export const VOICEBOX_PREFIX = "voicebox:";
/** A PC without Voicebox answers at once; one that is busy gets this long. */
const LIST_WAIT_MS = 1500;
const SPEAK_WAIT_MS = 30_000;
/** A line longer than this is cut at a sentence before it is said. */
export const SPEAK_MAX = 600;

export interface VoiceChoice {
  id: string;
  label: string;
}

/** Voice names out of whatever shape Voicebox's list has: a list, or a list under "profiles". Never throws. */
export function profileNames(body: unknown): string[] {
  const inner = (body as { profiles?: unknown } | null)?.profiles;
  const list: unknown[] = Array.isArray(body) ? body : Array.isArray(inner) ? inner : [];
  const names = list
    .map((p) => (typeof p === "string" ? p : p && typeof p === "object" ? (p as { name?: unknown }).name : null))
    .filter((n): n is string => typeof n === "string" && n.trim().length > 0)
    .map((n) => n.replace(/\s+/g, " ").trim().slice(0, 60));
  return [...new Set(names)].slice(0, 40);
}

export const voiceboxId = (name: string): string => `${VOICEBOX_PREFIX}${name}`;
/** The Voicebox voice a setting names, or null when it names another kind of voice. */
export const voiceboxName = (voice: string): string | null => (voice.startsWith(VOICEBOX_PREFIX) && voice.length > VOICEBOX_PREFIX.length ? voice.slice(VOICEBOX_PREFIX.length) : null);

/** The voices Voicebox has, or none when it is not running. */
export async function voiceboxVoices(fetcher: typeof fetch = fetch): Promise<VoiceChoice[]> {
  try {
    const res = await fetcher(`${VOICEBOX_URL}/profiles`, { headers: CLIENT, signal: AbortSignal.timeout(LIST_WAIT_MS) });
    if (!res.ok) return [];
    return profileNames(await res.json()).map((name) => ({ id: voiceboxId(name), label: name }));
  } catch {
    // Not running, or not answering: there are no Voicebox voices right now.
    return [];
  }
}

/** A line as it is best said: no code, no link addresses, no marks, and not longer than a short answer. */
export function speakable(text: string, max = SPEAK_MAX): string {
  const plain = text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "a link")
    .replace(/[*_#>|]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (plain.length <= max) return plain;
  const cut = plain.slice(0, max);
  const stop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("? "), cut.lastIndexOf("! "));
  return stop > max * 0.5 ? cut.slice(0, stop + 1) : cut.trimEnd();
}

/**
 * Asks Voicebox to say a line in one of its voices. Voicebox plays it itself, on this PC. Resolves
 * true once Voicebox has taken the line, false when it could not (closed, or no such voice), so the
 * caller can say it another way.
 */
export async function voiceboxSay(text: string, name: string, signal: AbortSignal, fetcher: typeof fetch = fetch): Promise<boolean> {
  const line = speakable(text);
  if (!line || !name || signal.aborted) return false;
  try {
    const res = await fetcher(`${VOICEBOX_URL}/speak`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...CLIENT },
      body: JSON.stringify({ text: line, profile: name }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(SPEAK_WAIT_MS)]),
    });
    return res.ok;
  } catch {
    // Closed, stopped by the person, or too slow: not said by Voicebox.
    return false;
  }
}
