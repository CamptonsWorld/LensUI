#!/usr/bin/env node
// Stops a release that the full Windows check never saw (docs/RELEASING.md). release.yml runs it
// before it builds anything:
//
//   node tools/release/windows-check.mjs v0.7.7                # a tag
//   node tools/release/windows-check.mjs <commit> --repo o/n   # any commit, from anywhere
//
// The check is .github/workflows/e2e.yml ("robustness"). It runs on pull requests, each night and by
// hand, never on the merged commit itself. So what counts is a passed run on the same files (the same
// git tree), whichever commit it was. A run whose Windows part was skipped doesn't count.
//
// A pull request's run builds its branch merged with main, and GitHub only says what the branch held. A
// tag on main has the branch's files only if the branch held all of main, and then the run built just
// those. So a tag that isn't on main is refused: its files may never have been built together with main's.
// Needs GH_TOKEN and `actions: read`.
import { execFileSync } from "node:child_process";

const args = process.argv.slice(2);
const at = args.indexOf("--repo");
const repo = at >= 0 ? args.splice(at, 2)[1] : process.env.GITHUB_REPOSITORY;
const ref = args[0];
if (!ref || !repo) {
  console.error("usage: windows-check.mjs <tag or commit> [--repo owner/name]");
  process.exit(2);
}
const api = (path) => JSON.parse(execFileSync("gh", ["api", `repos/${repo}/${path}`], { encoding: "utf8", maxBuffer: 1 << 26, stdio: ["ignore", "pipe", "ignore"] }));

let commit;
try {
  commit = api(`commits/${encodeURIComponent(ref)}`);
} catch {
  console.error(`::error::${repo} has no tag or commit called ${ref}.`);
  process.exit(2);
}
const tree = commit.commit.tree.sha;
console.log(`${ref} is ${commit.sha.slice(0, 8)}: "${commit.commit.message.split("\n")[0]}"`);
if (/^v\d/.test(ref) && !["ahead", "identical"].includes(api(`compare/${commit.sha}...main?per_page=1`).status)) {
  console.error(`::error::${ref} isn't on main. Tag what was merged: git fetch origin main && git tag -f ${ref} origin/main && git push -f origin ${ref} (docs/RELEASING.md, step 7).`);
  process.exit(1);
}

const WINDOWS = "End-to-end on Windows";
let near = "";
for (let page = 1; page <= 3; page++) {
  const { workflow_runs: runs } = api(`actions/workflows/e2e.yml/runs?status=success&per_page=100&page=${page}`);
  for (const run of runs.filter((r) => r.head_commit?.tree_id === tree)) {
    const { jobs } = api(`actions/runs/${run.id}/jobs?per_page=50`);
    const done = jobs.find((j) => j.name.startsWith(WINDOWS))?.conclusion ?? "missing";
    if (done === "success") {
      console.log(`The full Windows check passed on these files: ${run.html_url}`);
      process.exit(0);
    }
    near = `${run.html_url} passed, but its Windows part was "${done}".`;
  }
  if (runs.length < 100) break;
}
console.error(`::error::The full Windows check has not passed on these files. ${near}`);
console.error("Run it on the tag (Actions > robustness > Run workflow), wait until it is green, then run this release again.");
process.exit(1);
