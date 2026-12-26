// DESIGN.md §9.6 (CI budget) as a test: every workflow cancels the run a new push replaces, every
// job has a time limit, Windows jobs on a pull request wait for a label, and macOS never runs for
// a pull request. Reads .github/workflows/*.yml; nothing here talks to GitHub.
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const DIR = join(import.meta.dir, "../../.github/workflows");

type Job = { "runs-on"?: unknown; "timeout-minutes"?: number; if?: string; strategy?: { matrix?: Record<string, unknown> }; steps?: { name?: string; run?: string; "timeout-minutes"?: number }[] };
type Workflow = { on: Record<string, unknown>; concurrency?: { group?: string; "cancel-in-progress"?: unknown }; jobs: Record<string, Job> };

const files = readdirSync(DIR).filter((f) => f.endsWith(".yml")).sort();
const raw = (f: string) => readFileSync(join(DIR, f), "utf8");
// YAML reads a bare `on:` key as `true` in some parsers; quote-free workflows need both spellings.
const load = (f: string): Workflow => {
  const doc = Bun.YAML.parse(raw(f)) as Record<string, unknown>;
  return { ...(doc as object), on: (doc.on ?? doc.true ?? {}) as Record<string, unknown> } as Workflow;
};

/** Workflows that queue instead of cancelling, and why (DESIGN.md §9.6 rule 3). */
const QUEUES: Record<string, string> = {
  "release.yml": "a tag with half its installers",
  "brain.yml": "a pushed branch without its PR text",
  "feedback-claude.yml": "an issue half labelled",
  "family-sync.yml": "a mirror with half a release and no tag",
};

/** Everything a job can run on, with matrix expressions spelled out. */
function runners(job: Job): string {
  return `${JSON.stringify(job["runs-on"] ?? "")} ${JSON.stringify(job.strategy?.matrix ?? {})}`;
}

describe("DESIGN.md §9.6: CI budget", () => {
  test("there are workflows to check", () => {
    expect(files.length).toBeGreaterThan(5);
  });

  for (const f of files) {
    const wf = load(f);
    const jobs = Object.entries(wf.jobs);

    test(`${f}: a new push cancels the old run`, () => {
      expect(wf.concurrency?.group, "needs a concurrency group").toBeTruthy();
      if (f in QUEUES) {
        expect(wf.concurrency?.["cancel-in-progress"]).toBe(false);
        // The reason is written next to it, so nobody "fixes" it.
        expect(raw(f)).toMatch(/[Nn]ever cancelled/);
      } else {
        expect(wf.concurrency?.["cancel-in-progress"]).toBe(true);
      }
    });

    test(`${f}: every job has a time limit`, () => {
      for (const [name, job] of jobs) {
        expect(job["timeout-minutes"], `job ${name}`).toBeGreaterThan(0);
        expect(job["timeout-minutes"], `job ${name}`).toBeLessThanOrEqual(60);
      }
    });

    test(`${f}: no test suite runs on pushes to main`, () => {
      const push = wf.on.push as { branches?: string[] } | undefined;
      // Pages deploys the site from main; that is a publish, not a test run.
      if (f !== "pages.yml") expect(push?.branches ?? []).not.toContain("main");
    });

    if ("pull_request" in wf.on) {
      test(`${f}: on a pull request, Windows waits for a label and macOS never runs`, () => {
        for (const [name, job] of jobs) {
          const on = runners(job);
          if (/windows/.test(on)) {
            const gatedHere = /labels\.\*\.name, '(ready|caption-e2e)'\)/.test(job.if ?? "");
            // e2e.yml decides once in its `gate` job, which every heavy job needs.
            const gatedByGate = /needs\.gate\.outputs\.go == 'true'/.test(job.if ?? "") && /labels\.\*\.name, 'ready'\)/.test(raw(f));
            expect(gatedHere || gatedByGate, `job ${name} runs on Windows without the label`).toBe(true);
          }
          if (/macos/.test(on)) {
            // Only as the not-a-pull-request branch of a matrix expression.
            expect(on, `job ${name}`).toMatch(/github\.event_name == 'pull_request' && '\[[^\]]*\]' \|\| '\[[^\]]*macos/);
            expect(on.split("||")[0], `job ${name}`).not.toMatch(/macos/);
          }
        }
      });
    }
  }

  // docs/RELEASING.md: a version can go out as a pre-release first, and a bad one is taken back.
  test("what follows a release also runs when a pre-release becomes the release", () => {
    const types = (f: string) => (load(f).on.release as { types: string[] }).types;
    const after = files.filter((f) => "release" in load(f).on);
    expect(after).toEqual(["family-sync.yml", "site-on-release.yml"]);
    for (const f of after) expect(types(f), f).toContain("released");
    // The website stops offering one that is made a pre-release again, or deleted.
    expect(types("site-on-release.yml")).toEqual(expect.arrayContaining(["edited", "deleted"]));
    expect(load("site-on-release.yml").jobs["rebuild-site"].if).toBeUndefined();
  });

  test("the test tools install has a time limit and one retry wherever a job downloads a browser", () => {
    const script = readFileSync(join(DIR, "../../tools/test/install-test-tools.sh"), "utf8");
    expect(script).toMatch(/timeout --kill-after=\d+ "\$LIMIT" npx playwright install/);
    expect(script).toMatch(/for n in 1 2; do/);
    // build.yml is left as it is until its open PR lands; the others go through the script.
    for (const f of files.filter((f) => f !== "build.yml")) {
      for (const [name, job] of Object.entries(load(f).jobs)) {
        for (const step of job.steps ?? []) {
          if (!/playwright install(?! --help)/.test(step.run ?? "") && !/install-test-tools\.sh/.test(step.run ?? "")) continue;
          expect(step.run, `${f} › ${name} › ${step.name}`).toMatch(/install-test-tools\.sh/);
          expect(step["timeout-minutes"], `${f} › ${name} › ${step.name}`).toBeGreaterThan(0);
        }
      }
    }
  });
});
