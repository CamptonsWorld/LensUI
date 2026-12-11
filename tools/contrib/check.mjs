#!/usr/bin/env node
// Contribution check (docs/BUILD_WITH_AI.md): the checks a change sent from outside must pass,
// and a summary to paste into the pull request. Runs the same rules locally and in CI.
//
//   bun run contrib:check                     check this branch against origin/main and run its tests
//   node tools/contrib/check.mjs --quick      rules only (no tests, no type check)
//   node tools/contrib/check.mjs --ci --base origin/main --head <sha>
//                                              CI: rules only, reads PR_BODY and MAINTAINER from the env
//
// Rules live in pure functions below so src/__tests__/contribCheck.test.ts can test them.
import { execFileSync, spawnSync } from "node:child_process";
import { appendFileSync } from "node:fs";

/** Changed lines above this want a split (CONTRIBUTING.md › Sign-off, AI and credit). */
export const MAX_LINES = 1500;
/** Generated files don't count toward the size limit. */
export const GENERATED = [/^src\/types\/generated\.ts$/, /^bun\.lock$/, /^src-tauri\/Cargo\.lock$/, /^guide\/index\.json$/, /^src\/generated\//, /^public\/guide-index\.json$/];
/** Never committed: programs and libraries. */
export const BINARY = /\.(exe|dll|so|dylib|msi|msix|appx|scr|com|sys|bin|node|jar|pyd)$/i;
/** Changes to these need the owner's OK (dependencies). */
export const DEPENDENCY_FILES = [/^package\.json$/, /^bun\.lock$/, /(^|\/)Cargo\.toml$/, /(^|\/)Cargo\.lock$/, /(^|\/)requirements[^/]*\.txt$/];
/** Mirrors .github/CODEOWNERS: always Campton's own review. */
export const SENSITIVE = [/^src-tauri\//, /^src\/identity\//, /^src\/control\//, /^src\/update\//, /^tools\/lens-server\//, /^tools\/report-relay\//, /^tools\/contrib\//, /^\.github\//, /^AGENTS\.md$/, /^PRIVACY\.md$/, /^SECURITY\.md$/, /^LICENSE$/, /^scripts\//, /\.bat$/];
/** Added lines that look like a secret or a personal path. */
export const LEAKS = [
  [/\bsk-(ant|proj|live)-[A-Za-z0-9_-]{16,}/, "an API key"],
  [/\bgh[pousr]_[A-Za-z0-9]{30,}/, "a GitHub token"],
  [/\bAKIA[0-9A-Z]{16}\b/, "an AWS key"],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "a private key"],
  [/\bxox[abpr]-[A-Za-z0-9-]{10,}/, "a Slack token"],
  [/[A-Za-z]:\\\\?Users\\\\?(?!Public\b|Default\b|<|%|\$|you\b|name\b|USERNAME\b)[A-Za-z0-9._-]+/i, "a personal Windows path"],
];

/** `git diff --numstat -z`-free parse of plain `--numstat` output. */
export function parseNumstat(text) {
  return text
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [a, d, ...rest] = line.split("\t");
      const path = rest.join("\t");
      const binary = a === "-" && d === "-";
      return { path, added: binary ? 0 : Number(a), deleted: binary ? 0 : Number(d), binary };
    });
}

/** Lines of `git log --format=%H%x00%an%x00%B%x1e`: one record per commit. */
export function parseCommits(text) {
  return text
    .split("\x1e")
    .map((r) => r.replace(/^\n+/, ""))
    .filter((r) => r.includes("\x00"))
    .map((r) => {
      const [sha, author, body] = r.split("\x00");
      return { sha, author, body: body ?? "" };
    });
}

const isGenerated = (p) => GENERATED.some((re) => re.test(p));
const isMerge = (c) => /^Merge (branch|pull request|remote-tracking)/.test(c.body);

/**
 * The rules. `files` from parseNumstat, `commits` from parseCommits, `addedLines` = [{ path, text }],
 * `prBody` only in CI. Returns { errors, warnings, notes } as plain sentences.
 */
export function evaluate({ files, commits, addedLines = [], prBody = null, maintainer = false }) {
  const errors = [];
  const warnings = [];
  const notes = [];

  if (files.length === 0) warnings.push("No changes found against the base branch.");

  // Size
  const counted = files.filter((f) => !isGenerated(f.path));
  const lines = counted.reduce((n, f) => n + f.added + f.deleted, 0);
  if (lines > MAX_LINES) {
    warnings.push(`${lines} changed lines (limit about ${MAX_LINES}). Split it, or say in the PR why it can't be split.`);
  }

  // Binaries
  for (const f of files) {
    if (BINARY.test(f.path)) errors.push(`${f.path}: programs and libraries are never committed.`);
  }

  // Dependencies
  // package.json counts only when a version line changed (a new script is not a dependency).
  const VERSION_LINE = /^\s*"[@\w./-]+":\s*"(?:[\^~<>=]*\d|npm:|git|https?:|file:|link:|workspace:)/;
  const deps = files
    .filter((f) => DEPENDENCY_FILES.some((re) => re.test(f.path)))
    .filter((f) => f.path !== "package.json" || addedLines.length === 0 || addedLines.some((l) => l.path === "package.json" && VERSION_LINE.test(l.text)))
    .map((f) => f.path);
  if (deps.length) warnings.push(`Dependencies changed (${deps.join(", ")}). Say in the PR what was added and why; Campton has to agree.`);

  // Leaks
  for (const { path, text } of addedLines) {
    for (const [re, what] of LEAKS) {
      if (re.test(text)) {
        errors.push(`${path}: an added line looks like ${what}. Remove it${what.includes("path") ? "" : " (and replace the key if it was real)"}.`);
        break;
      }
    }
  }

  // Sign-off (maintainers commit as CamptonsWorld and are exempt)
  if (!maintainer) {
    const unsigned = commits.filter((c) => !isMerge(c) && !/^Signed-off-by: .+ <[^>]+>\s*$/m.test(c.body));
    for (const c of unsigned) {
      errors.push(`Commit ${c.sha.slice(0, 7)} has no Signed-off-by line. Fix: git commit --amend -s (or git rebase --signoff <base>).`);
    }
  }

  // Plan for features
  const newSource = files.filter((f) => /^(src|src-tauri\/src)\//.test(f.path) && !/__tests__/.test(f.path) && f.deleted === 0 && f.added > 0);
  const sourceAdded = files.filter((f) => /^(src|src-tauri\/src)\//.test(f.path)).reduce((n, f) => n + f.added, 0);
  const hasPlan = files.some((f) => /^docs\/plans\/[^/]+\.md$/.test(f.path)) || (prBody != null && /docs\/plans\/[\w.-]+\.md/.test(prBody));
  if ((sourceAdded > 300 || newSource.length >= 3) && !hasPlan) {
    warnings.push("This looks like a feature: add or link its study plan, docs/plans/<feature>.md (CAMPTON_PHILOSOPHY.md §12).");
  }

  // AI disclosure (CI only, where the PR body is known)
  if (prBody != null && !maintainer) {
    const m = prBody.match(/^\s*AI:[ \t]*(\S.*)$/m);
    if (!m) errors.push('The PR body needs its "AI:" line filled in: the tool that helped, or "none".');
  }

  // Sensitive paths
  const sensitive = files.filter((f) => SENSITIVE.some((re) => re.test(f.path))).map((f) => f.path);
  if (sensitive.length) notes.push(`Touches paths that always get Campton's own review: ${sensitive.slice(0, 8).join(", ")}${sensitive.length > 8 ? ", …" : ""}.`);

  const tools = [...new Set(commits.flatMap((c) => [...c.body.matchAll(/^Assisted-by: *(.+)$/gm)].map((m) => m[1].trim())))];
  if (tools.length) notes.push(`AI named in commits: ${tools.join(", ")}.`);

  return { errors, warnings, notes, lines, files: files.length };
}

/** The markdown summary for the PR body and the CI step summary. */
export function summary(result, extra = []) {
  const out = ["### Contribution check", ""];
  out.push(`${result.files} files, ${result.lines} changed lines (generated files not counted).`, "");
  const list = (title, items) => {
    if (!items.length) return;
    out.push(`**${title}**`, ...items.map((s) => `- ${s}`), "");
  };
  list("Must fix", result.errors);
  list("Look at", result.warnings);
  list("For the reviewer", result.notes);
  list("Ran", extra);
  if (!result.errors.length && !result.warnings.length) out.push("Nothing to fix.", "");
  return out.join("\n");
}

// ---------------------------------------------------------------------------------------------

function git(args) {
  return execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

function addedLinesOf(range) {
  const out = [];
  let path = null;
  for (const line of git(["diff", "--unified=0", "--no-color", range]).split("\n")) {
    if (line.startsWith("+++ ")) path = line.slice(4).replace(/^b\//, "");
    else if (line.startsWith("+") && path && path !== "/dev/null") out.push({ path, text: line.slice(1) });
  }
  return out;
}

function run(cmd, args) {
  const r = spawnSync(cmd, args, { stdio: "inherit", shell: process.platform === "win32" });
  return r.status === 0;
}

function main() {
  const argv = process.argv.slice(2);
  const opt = (name, dflt) => {
    const i = argv.indexOf(name);
    return i >= 0 && argv[i + 1] ? argv[i + 1] : dflt;
  };
  const ci = argv.includes("--ci");
  const quick = ci || argv.includes("--quick");
  const base = opt("--base", "origin/main");
  const head = opt("--head", "HEAD");
  const range = `${base}...${head}`;

  let files, commits, added;
  try {
    files = parseNumstat(git(["diff", "--numstat", range]));
    commits = parseCommits(git(["log", "--format=%H%x00%an%x00%B%x1e", `${base}..${head}`]));
    added = addedLinesOf(range);
  } catch (e) {
    console.error(`Can't compare with ${base}. Fetch it first (git fetch origin main) or pass --base <ref>.`);
    process.exit(2);
  }

  const result = evaluate({
    files,
    commits,
    addedLines: added,
    prBody: ci ? process.env.PR_BODY ?? "" : null,
    maintainer: ci && process.env.MAINTAINER === "true",
  });

  const ran = [];
  if (!quick) {
    const touched = files.map((f) => f.path);
    const words = touched.filter((p) => /^(src\/.*\.(tsx?|mjs)|README\.md|docs\/guide-for-users\/.*\.md)$/.test(p));
    if (words.length) {
      if (run("node", ["tools/polish/voice-lint.mjs", ...words])) ran.push("Voice lint on changed files: pass");
      else result.errors.push("Voice lint found banned phrases (see above).");
    }
    if (touched.some((p) => /\.(tsx?)$/.test(p))) {
      if (run("bunx", ["tsc", "--noEmit"])) ran.push("Type check: pass");
      else result.errors.push("Type check failed (see above).");
    }
    if (touched.some((p) => p.startsWith("src/"))) {
      if (run("bun", ["test", "src/__tests__"])) ran.push("Frontend tests: pass");
      else result.errors.push("Frontend tests failed (see above).");
    }
    if (touched.some((p) => p.startsWith("src-tauri/"))) {
      ran.push("Rust changed: run cargo check --manifest-path src-tauri/Cargo.toml on Windows before sending.");
    }
  }

  const text = summary(result, ran);
  console.log(`\n${text}`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
  process.exit(result.errors.length ? 1 : 0);
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("check.mjs")) main();
