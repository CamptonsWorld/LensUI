// Lens family mirrors (docs/plans/family-repos.md): copies parts of LensUI, with their history,
// into their own repos on every published release. Run by .github/workflows/family-sync.yml.
//
//   node tools/family/sync.mjs [--only <Name>] [--dry-run]
//
// Needs: git, git-filter-repo, gh; FAMILY_SYNC_TOKEN (contents + pages write on the mirrors);
// TAG (the Lens version, e.g. v0.7.2). Without --dry-run it force-pushes each mirror's main:
// a mirror is read-only by design, so its main is rebuilt from LensUI every time.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..", "..");
const args = process.argv.slice(2);
const only = args.includes("--only") ? args[args.indexOf("--only") + 1] : process.env.ONLY || "";
const dry = args.includes("--dry-run");
const TAG = process.env.TAG || run("git", ["describe", "--tags", "--abbrev=0"], ROOT).trim();
const TOKEN = process.env.FAMILY_SYNC_TOKEN || "";
const NAME = "CamptonsWorld";
const EMAIL = "14542623+CamptonsWorld@users.noreply.github.com";
const ident = { GIT_AUTHOR_NAME: NAME, GIT_AUTHOR_EMAIL: EMAIL, GIT_COMMITTER_NAME: NAME, GIT_COMMITTER_EMAIL: EMAIL };

function run(cmd, argv, cwd, env = {}) {
  return execFileSync(cmd, argv, { cwd, env: { ...process.env, ...env }, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], maxBuffer: 1 << 28 });
}
function log(m) {
  console.log(`[family] ${m}`);
}

/** Pure: a `*` glob (no `**`) as a RegExp over repo paths. */
export function globToRegExp(glob) {
  return new RegExp("^" + glob.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*") + "$");
}

/** Pure: which of an entry's paths and globs exist in a tree listing. */
export function presentPaths(entry, files) {
  const paths = (entry.paths || []).filter((p) => (p.endsWith("/") ? files.some((f) => f.startsWith(p)) : files.includes(p)));
  const globs = (entry.pathGlobs || []).filter((g) => files.some((f) => globToRegExp(g).test(f)));
  return { paths, globs };
}

const config = JSON.parse(readFileSync(join(ROOT, "family", "repos.json"), "utf8"));
const sha = run("git", ["rev-parse", "HEAD"], ROOT).trim();
const files = run("git", ["ls-tree", "-r", "--name-only", "HEAD"], ROOT).split("\n").filter(Boolean);
let failed = 0;

for (const entry of config.repos) {
  if (only && entry.name !== only) continue;
  const repo = `${config.owner}/${entry.name}`;
  if (entry.hold) {
    log(`${repo}: on hold (${entry.hold}); skipped.`);
    continue;
  }
  const { paths, globs } = presentPaths(entry, files);
  if (!paths.length && !globs.length) {
    log(`${repo}: none of its folders are in ${TAG} yet; skipped.`);
    continue;
  }
  try {
    const work = mkdtempSync(join(tmpdir(), `family-${entry.name}-`));
    run("git", ["clone", "--quiet", "--no-local", ROOT, work], ROOT);
    run("git", ["checkout", "--quiet", "-B", "main", sha], work);
    const filter = ["filter-repo", "--force", "--refs", "main"];
    for (const p of paths) filter.push("--path", p);
    for (const g of globs) filter.push("--path-glob", g);
    run("git", filter, work);
    // The mirror's own front page, licence and notes go on top.
    const overlay = join(ROOT, "family", entry.name);
    if (existsSync(overlay)) for (const f of readdirSync(overlay)) cpSync(join(overlay, f), join(work, f), { recursive: true });
    cpSync(join(ROOT, "LICENSE"), join(work, "LICENSE"));
    run("git", ["add", "-A"], work);
    run("git", ["commit", "--quiet", "--allow-empty", "-m", `Lens ${TAG}: synced from CamptonsWorld/LensUI@${sha.slice(0, 8)}\n\nThis repo is a read-only copy. Send changes to https://github.com/CamptonsWorld/LensUI.`], work, ident);
    run("git", ["tag", "-f", TAG], work);
    log(`${repo}: ${paths.length + globs.length} path(s), main at ${run("git", ["rev-parse", "--short", "HEAD"], work).trim()}.`);
    if (dry) continue;

    const url = `https://x-access-token:${TOKEN}@github.com/${repo}.git`;
    run("git", ["push", "--quiet", "--force", url, "main:main", `refs/tags/${TAG}:refs/tags/${TAG}`], work);
    const gh = { GH_TOKEN: TOKEN };

    if (entry.pages) {
      run("sh", ["-c", entry.pages.build], ROOT);
      const site = mkdtempSync(join(tmpdir(), `family-${entry.name}-pages-`));
      cpSync(join(ROOT, entry.pages.dir), site, { recursive: true });
      run("git", ["init", "--quiet", "-b", "gh-pages"], site);
      run("git", ["add", "-A"], site);
      run("git", ["commit", "--quiet", "-m", `Lens ${TAG}`], site, ident);
      run("git", ["push", "--quiet", "--force", url, "gh-pages:gh-pages"], site);
      try {
        run("gh", ["api", "-X", "POST", `repos/${repo}/pages`, "-f", "source[branch]=gh-pages", "-f", "source[path]=/"], ROOT, gh);
      } catch {
        // Already on.
      }
      rmSync(site, { recursive: true, force: true });
      log(`${repo}: page published from gh-pages.`);
    }

    if (entry.release) {
      run("sh", ["-c", entry.release.build], ROOT);
      const assets = run("sh", ["-c", `ls ${entry.release.files} 2>/dev/null || true`], ROOT).split("\n").filter(Boolean);
      const notes = `Lens ${TAG}, built from CamptonsWorld/LensUI@${sha.slice(0, 8)}. Changes go to https://github.com/CamptonsWorld/LensUI.`;
      try {
        run("gh", ["release", "view", TAG, "--repo", repo], ROOT, gh);
        run("gh", ["release", "upload", TAG, ...assets, "--clobber", "--repo", repo], ROOT, gh);
      } catch {
        run("gh", ["release", "create", TAG, ...assets, "--title", `Lens ${TAG}`, "--notes", notes, "--repo", repo], ROOT, gh);
      }
      log(`${repo}: release ${TAG} with ${assets.length} file(s).`);
    }
    rmSync(work, { recursive: true, force: true });
  } catch (e) {
    failed++;
    console.error(`::error::${repo}: ${String(e.message || e).replaceAll(TOKEN || "\u0000", "***")}`);
  }
}
process.exit(failed ? 1 : 0);
