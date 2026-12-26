// What people who try Lens are told about a version: what to test (docs/tester/LATEST.json, written for
// each release) and what doesn't work yet (docs/tester/known-issues.json). Lens's Tester Hub and the
// website both read it from here, so the two never tell different stories (docs/TESTER_HUB.md).
import { readFileSync } from "node:fs";

const read = (file) => JSON.parse(readFileSync(new URL(`../../docs/tester/${file}`, import.meta.url), "utf8"));
const parts = (v) => String(v ?? "").replace(/^v/, "").split(".").map((n) => parseInt(n, 10) || 0);

/** Whether version `a` comes before `b`. */
export function before(a, b) {
  const [x, y] = [parts(a), parts(b)];
  const i = [0, 1, 2].find((n) => (x[n] ?? 0) !== (y[n] ?? 0));
  return i !== undefined && (x[i] ?? 0) < (y[i] ?? 0);
}

/** What doesn't work yet in a version. One with `until`, the version that fixes it, leaves by itself. */
export const knownIssues = (version) => read("known-issues.json").filter((k) => !k.until || !version || before(version, k.until));

/** The list for testers, with the known issues in it. */
export function testerNotes(version) {
  return { ...read("LATEST.json"), known_issues: knownIssues(version).map((k) => `${k.title}. ${k.detail}`) };
}
