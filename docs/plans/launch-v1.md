# Development mode and the v1 launch: study plan

Status: **development mode started** (2026-12-04, PR 42): "Update when I'm away" built, batch merges in DESIGN.md §9.6. Companion to [end-to-end-experience.md](end-to-end-experience.md), which
covers setup, AI, calls, Lens Chat and the fresh-install machine. Hand-off:
[docs/handoff/end-to-end-experience.md](../handoff/end-to-end-experience.md).

## 1. The ask (Campton, 2026-12-04, verbatim)

> We are in development mode, so let's push in batches / version iterations and keep my currently running one
> up to date with all changes at all times at your recommended refresh rate, so we don't have to keep building
> over and over and over. On GitHub, we can just version iterate until we have the grand launch plan, which is
> accompanied by videos and snappy, flat mat commercial iterations of everything. So build this grand launch
> plan and understand our new development mode philosophy. We're sort of cramming in features, polishing
> things, testing things before we launch, which would be version 1, Lens Magic Desktop. Is this a solid plan?
> Find holes, suggest, and teach me.

## 2. Is it a solid plan? The candid answer

**The direction is right.** Build fast on main, batch the merges, let your PC follow along by itself, and
launch once with a polished 1.0 and real videos. That is how good small products ship.

**Three holes would sink it if left alone:**

1. **"Cram, polish, test" has no end.** Without a date when new features stop, each new feature makes the
   polish and testing of the others start over. The fix is a **feature freeze**: a date after which only fixes
   and polish merge. Everything not ready by then ships labelled Preview or waits for 1.1.
2. **Your PC still builds Lens itself.** The "stable copy" is compiled in `Desktop\LensUI` through Remote
   Control. That is the "building over and over". CI already builds, signs and publishes every good main
   commit; your PC should just *install* those (4.2). No compiling on your PC at all.
3. **The name.** `IDENTITY.md` says the product is **Lens**, and Lens Magic is the name of its AI. Calling the
   whole product "Lens Magic Desktop" makes the AI the product and clashes with the copy rules everywhere.
   Suggested: the release is **Lens 1.0**, the headline is Lens Magic with its own brand line, "A little magic across your desktop." (imported from `src/lensmagic/brand.ts`, never paraphrased), and "Lens Desktop" stays a descriptor
   (still open in COMBINATOR.md). Your call (decision 3).

**And three smaller ones:** commercials recorded before the freeze go stale within days (record them in
the freeze); all real-PC testing happens on one PC (CAMPTOP), so a second Windows (the Sandbox in the
companion plan, a laptop at 125–150 %) matters; and the code-signing certificate has a waiting time you don't
control, so it should start now.

## 3. Teaching: the four ideas this rests on

- **Channels.** A *channel* is a stream of builds an installed Lens follows. **Main** gets a new build
  whenever main passes CI (testers, you). **Stable** gets only numbered releases (strangers). Your PC on main
  means you always run the newest good build without building it.
- **Batches.** Instead of merging each PR the moment it's green, merge a group together at set times. One
  CI run checks the group, one build ships it, and your PC restarts once, not ten times.
- **The gate.** A build reaches anyone only if it boots cleanly and passes the Windows feature run on a fresh
  runner (DESIGN.md §9.2). That is why "always current" stays safe.
- **Freeze.** Two weeks before launch, the door closes to new features. Bugs found in that window get fixed
  instead of being buried under new ones. Every serious launch does this.

## 4. Development mode

### 4.1 How work lands

| Step | Rule |
|---|---|
| Threads build | On their own branches, PRs open early as drafts. Cheap Linux checks on every push. |
| Ready | When done, the PR gets the `ready` label once: the Windows build, e2e and visual run. |
| Batch merge | **Twice a day, around 12:00 and 20:00 your time**: every green, reviewed PR merges together. |
| Ship the batch | Right after a batch, run `robustness` by hand; when it passes, `main-channel` publishes the build. About 1–2 hours from merge to your PC. The nightly run still catches anything else. |
| Your PC | Picks it up (4.2). |

The repo is now public, so standard GitHub runners cost nothing; the frugal rules in DESIGN.md §9.6 still
matter because they keep runs fast and queues short, not because of a bill.

### 4.2 Keeping your running Lens current, without building

- **Switch your daily Lens to the installed copy on the main channel** (install the latest `main-build`
  once; it installs per user, separate from the source folder). It already checks hourly.
- **New: "Update when I'm away"** (a main-channel-only switch, on for you): when an update is waiting and
  the PC has been idle 10 minutes or is locked, Lens restarts into it with the same quiet switch as Restart to
  update (DESIGN.md §9.4). You come back to the newest build. Never during a full-screen app or a game.
- **Recommended refresh rate: hourly checks, applied when idle**, so in practice the newest batch is running
  within an hour or two of the merge, twice a day. Faster than that only adds restarts, not value.
- Keep the source folder for testing a single PR by hand, not as your daily Lens.

### 4.3 Version numbers

Every main build already has its own number (`0.5.2-main.<run>`), so each iteration is traceable "to the
100th decimal" with no manual step. Numbered releases mark milestones only:

| Version | Meaning | Gate (from the launch assessment) |
|---|---|---|
| 0.6 | Dependable on your PC | Test sessions 1–7 pass, 0.5.1 updates itself cleanly |
| 0.7 | First strangers (10–20 people) | Stable channel default, Troubleshoot, safety gate proven, certificate in hand |
| 0.8 | **Feature freeze** | Everything for 1.0 merged; the rest labelled Preview |
| 0.9 | Release candidate | Beta top bugs closed, a week crash-free, commercials recorded |
| 1.0 | Launch | Signed installers, winget live, two weeks with only fixes |

Releases are published from GitHub's releases page (cloud threads can't push tags), which runs `release.yml`.

## 5. The v1 launch plan

### 5.1 What 1.0 promises

The launch core: Dock, Top Bar, Settings, themes and finishes, Backdrop Lab (with 3D scenes if they pass QA),
Snip, setup and updates. **Lens Magic** is the headline, opt-in, any model, local by default. Lens Browser
as a companion. Lens Chat, calls, Voice, Mobile, gestures and Arcade ship as **Preview** unless they pass a
real-PC session before the freeze. The label is "Preview" with the tooltip "Not yet tested on a real PC."

### 5.2 Videos and commercials

Flat matte, snappy, real: every shot is the real app, never a mock-up (the claims register,
`docs/claims.md`, applies to ads too).

- **How they're made:** the site already runs Lens's real surfaces, and `tools/media/record.mjs` records
  them. Add a small Remotion project (`tools/media/films/`) that composes those recordings with Lens's type
  (Nunito), Obsidian and Alabaster looks, hairline cards and the open/close motion tokens. No glows, no
  gradients, no stock footage.
- **The set:** one 45-second hero film; one 10–15-second cut per launch-core feature; vertical 9:16 versions
  for short-video sites; silent-first with captions; licensed music only.
- **Iterations:** films rebuild from the recordings, so a UI change means re-record and re-render, not
  re-edit. Draft cuts during 0.8; final cuts recorded on the 0.9 build.
- **Where they go:** README hero, the site's top section, the GitHub release, the launch posts.

### 5.3 Launch week

1. Two weeks before: freeze holds; final films; README and site truth sweep; winget submission.
2. Launch day: release 1.0 on the stable channel; site and README live; posts where Windows customisers are
   (the communities that already know Windhawk, Rainmeter and similar tools), plus a show-and-tell post.
3. The week after: daily bug triage from Export logs reports; a 1.0.1 if anything P0 shows up.

## 6. Waves for this plan

| Rank | Wave | Size |
|---|---|---|
| 1 | Your PC on the installed main channel + "Update when I'm away" | small, LensUI |
| 2 | Batch-merge routine written into DESIGN.md §9.6 and the coordinator's habits | docs only |
| 3 | Fresh machine (companion plan, rank 1) | 1 thread |
| 4 | Stable channel default for new installs | half a thread |
| 5 | Films pipeline (`tools/media/films/`), first hero draft | 1 thread |
| 6 | Freeze date set, Preview labels in the app | small |

## 7. Decisions for Campton

1. **Freeze date** for 1.0 (suggested: four weeks out, so 1.0 lands about six weeks from now).
2. **Batch times**: twice a day at 12:00 and 20:00 your time (recommended), or once nightly.
3. **The name**: "Lens 1.0" with Lens Magic as the headline (recommended), or "Lens Magic Desktop".
4. **Your daily Lens**: the installed main-channel copy updating itself while you're away (recommended), or
   keep the compiled source copy.
