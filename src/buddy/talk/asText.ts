// Lens Buddy: a talk as plain text, to paste somewhere or to save. Pure: what the Voice panel shows
// under "This talk", with who it was with and when at the top. What was private left the talk when it
// was said (remember.ts), so it is not in here either.
import type { TalkTurn } from "./machine";

export function talkAsText(name: string, turns: readonly TalkTurn[], when: Date): string {
  const day = when.toLocaleString(undefined, { dateStyle: "long", timeStyle: "short" });
  return [`A talk with ${name}, ${day}`, ...turns.map((t) => `${t.from === "you" ? "You" : name}: ${t.text}`)].join("\n\n");
}

const two = (n: number): string => String(n).padStart(2, "0");

/** What the file is called: "Talk with Pip 2026-12-24.txt". Only what a file name can hold on Windows. */
export function talkFileName(name: string, when: Date): string {
  // eslint-disable-next-line no-control-regex
  const safe = name.replace(/[<>:"/\\|?*\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim();
  return `Talk with ${safe || "Buddy"} ${when.getFullYear()}-${two(when.getMonth() + 1)}-${two(when.getDate())}.txt`;
}
