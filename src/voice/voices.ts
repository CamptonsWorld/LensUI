// The voices a PC has, in words a person knows them by. Windows writes "Microsoft Zira Desktop" and
// "en-US"; people say Zira, and English.
import type { SpokenVoice } from "./contract";

/** "Microsoft Aria (Natural) - English (United States)" is Aria (Natural). */
export function voiceLabel(name: string): string {
  const short = name
    .replace(/^Microsoft\s+/i, "")
    .replace(/\s+-\s+.*$/, "")
    .replace(/\s+Desktop$/i, "")
    .trim();
  return short || name.trim();
}

/** "en-US" in the person's own words: "English (US)". A tag nothing knows stays as it is. */
export function languageLabel(tag: string, locale?: string): string {
  try {
    return new Intl.DisplayNames(locale ? [locale] : undefined, { type: "language", languageDisplay: "standard", style: "short" }).of(tag) ?? tag;
  } catch {
    return tag; // no language by that name
  }
}

const base = (tag: string): string => tag.toLowerCase().split("-")[0];

/** The person's own languages first, in their order, then the rest by language. Voices of one language stay as Windows has them. */
export function sortedVoices(voices: readonly SpokenVoice[], languages: readonly string[]): SpokenVoice[] {
  const mine = [...new Set(languages.map(base))];
  const rank = (v: SpokenVoice): number => {
    const at = mine.indexOf(base(v.language));
    return at < 0 ? mine.length : at;
  };
  return voices
    .map((v, i) => ({ v, i }))
    .sort((a, b) => rank(a.v) - rank(b.v) || (rank(a.v) === mine.length ? a.v.language.localeCompare(b.v.language) : 0) || a.i - b.i)
    .map(({ v }) => v);
}

/** The voice a setting names, under its older name too. */
export function voiceNamed(voices: readonly SpokenVoice[], name: string): SpokenVoice | undefined {
  const plain = (n: string) => n.trim().toLowerCase().replace(/ desktop$/, "");
  return voices.find((v) => plain(v.name) === plain(name));
}
