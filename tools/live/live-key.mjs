// The name of the Lens program a commit needs: a short hash of everything compiled into it. Two
// commits that differ only in the interface have the same key, so Lens Live keeps its program and
// the dev server shows the change. Used by .github/workflows/live-build.yml (names the build) and
// tools/live/live-exe.ps1 (finds it). docs/plans/lens-live.md.
//   bun tools/live/live-key.mjs [commit]
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

/** Files and folders compiled into lens-ui.exe. The workflow's `paths` lists the same ones. */
export const INPUTS = [
  ".github/workflows/live-build.yml",
  "AGENTS.md",
  "catalog/apps/catalog.json",
  "docs/brand/lens-logo.svg",
  "docs/pet.md",
  "extensions/browser/src/content",
  "plugins/examples",
  "public/boot.html",
  "src/context/actions.catalog.json",
  "src-tauri",
  "tools/learn/glossary.json",
  "windhawk",
];

export function liveKey(commit = "HEAD", cwd = process.cwd()) {
  const tree = execFileSync("git", ["ls-tree", commit, "--", ...INPUTS], { cwd, encoding: "utf8" });
  return createHash("sha256").update(tree.replace(/\r/g, "")).digest("hex").slice(0, 16);
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("tools/live/live-key.mjs")) console.log(liveKey(process.argv[2]));
