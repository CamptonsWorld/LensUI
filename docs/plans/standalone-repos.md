# Standalone repos for each part of Lens: study plan

| | |
|---|---|
| Status | **Paused by Campton (5 December 2026) until the repos can be created.** Waves 1 and 2 built on `claude/project-thread-2jrje9` (PR 64): manifest, split tool, mirror workflow, top and bottom docs for all 7 parts. No mirror is live: the GitHub repos don't exist yet. |
| Owner | Campton decides; the thread "Split Lens into standalone repos" keeps this page current |
| Written | 5 December 2026, on `main` at `74dab0b` |
| Related | [standalone/parts.json](../../standalone/parts.json), [tools/standalone/split.mjs](../../tools/standalone/split.mjs), [.github/workflows/standalone-mirrors.yml](../../.github/workflows/standalone-mirrors.yml), CAMPTON_PHILOSOPHY.md §12 and §13 ("shared GitHub organisation", open), DESIGN.md §9.6 (frugal CI) |
| Handoff | [§9](#9-handoff) on this page |

How to keep it current: a new part, a new seam or a changed decision goes into this page in the same PR. The table in §4 is printed by `node tools/standalone/split.mjs --report`; paste it again when parts change.

---

## 1. The ask

Campton, 5 December 2026 (the standalone repo part of a longer message; the website feedback zone, the daily dashboard and the Lens Mobile testing plan are their own threads):

> As a standard, have each individual part of Lens be its own standalone repo as well, in case anyone wants to yoke out the most of each, including the doc, which comes with the top doc and bottom doc. And adjacent features include all adjacent features that matter for each aspect of the repo, have the browser be its own thing, for example [...] That is, make sure that we keep all of our docs, readmes, and website up to date. [...] Study GitHub repos for this, do it in waves with agents, as well as everything else.

**Reading taken:** "top doc" is the repo's `README.md` (what the part is, what you get, how to run it, for people) and "bottom doc" is `DOCS.md` (how it's built, every file, the seams into Lens, for builders and agents). Both sit at the root of every standalone repo. If Campton meant something else, only the two file names change.

## 2. What it's for

Someone who loves Lens Browser (or Lens Music, or the pets) should be able to open one small repo, read what it is in a minute, see every file it's made of, and fork just that. Lens stays one product and one repo where all the work happens; the standalone repos are always-current views of it. Nobody has to keep two copies in step by hand.

**Terms**

- **Monorepo:** one repo that holds many parts (Lens is one).
- **Mirror:** a repo rebuilt automatically from another. People read and fork it; changes go upstream.
- **Subtree split:** copying one folder of a repo, with its history, into its own repo.
- **Closure:** a part's own files plus every file they import, followed until nothing is missing.
- **Seam:** a place where a part reaches into shared Lens code (the approval card, themes, the Rust core).

## 3. Research: how good projects do it

| Project | How | What we take |
|---|---|---|
| **Laravel** (`laravel/framework` → `illuminate/*`) and **Symfony** | [splitsh-lite](https://github.com/splitsh/lite) splits each folder, with history, into a read-only repo on every push. A bot closes pull requests on the split repos and points to the main repo. | Read-only mirrors, automatic on push, pull requests redirected. |
| **Tauri** (`plugins-workspace` → `tauri-plugin-sql`, `tauri-plugin-cli`, …) | Each plugin is mirrored to its own repo, marked as generated, "contribute in plugins-workspace". | Same stack as Lens; proves the mirror pattern reads well to Tauri developers. |
| **Google Copybara**, **Meta ShipIt** ([adeira/shipit](https://github.com/adeira/shipit)) | Export a chosen set of files, with path rewrites, from a private monorepo to a public repo. Dagster runs it [both ways, hub-and-spoke](https://dagster.io/blog/monorepos-the-hub-and-spoke-model-and-copybara). | Exporting a curated *set of files*, not one folder. |
| **git subtree**, **Josh** | Built-in subtree split; Josh serves virtual sub-repos through a proxy. | Simple, but folder-only. |

**What we learned from Lens's own code.** A plain folder split doesn't work for Lens. `src/browser` alone has 449 imports into other Lens folders (buttons, motion, themes, the approval card, the store pane, Lens Magic), and the Rust host reaches 35 backend modules. A split of the folder would be full of dangling imports. Laravel's packages work because each declares its dependencies in `composer.json`; Lens's parts share one app.

**Choice:** a Copybara-style closure export, written as one small Node script with no new dependencies (Copybara needs Java and Bazel, which would break the frugal-CI rule). For each part, the script follows every import from the part's own code and copies exactly what's needed, at the same paths. Mirrors are read-only, pushed as one commit per Lens commit ("Sync from LensUI@abc1234: …"), and close pull requests with a pointer back to Lens, like Laravel.

Snapshot commits instead of full history: a closure has no single folder history to keep, and the Lens history stays one click away in each commit message.

## 4. The parts

| Part | Repo | Files in repo | Its own | Carried from Lens | Rust modules | Type-checks on its own |
|---|---|---:|---:|---:|---:|---|
| Lens Browser | `lens-browser` | 528 | 78 | 450 | 35 | yes |
| Lens Music | `lens-music` | 357 | 53 | 304 | 45 | yes |
| Lens Snip | `lens-snip` | 298 | 40 | 258 | 35 | yes |
| Lens Chat | `lens-chat` | 121 | 18 | 103 | 8 | yes |
| Lens Mobile | `lens-mobile` | 250 | 16 | 234 | 47 | yes |
| Lens Pets | `lens-pets` | 278 | 34 | 244 | 38 | yes |
| Lens Apps (store + plugins) | `lens-apps` | 249 | 56 | 193 | 1 | yes |

"Type-checks on its own" means: the built repo, with only its own `package.json` installed, passes `tsc --noEmit` (checked 5 December 2026 for all 7). The workflow repeats that check before every push, so a mirror is never pushed broken.

**Adjacent features** are what the closure carries. Lens Browser brings the approval card, the Lens orb, Agent Space, Magic snip and the store pane because it uses them; Lens Chat brings the pet art its characters wear. Nothing is chosen by hand, so nothing is forgotten when a part grows. Each part's `extra` list in `parts.json` adds what imports can't find: its docs, its extension, its catalogue.

**Every standalone repo holds:** `README.md` (top doc), `DOCS.md` (bottom doc), `MIRROR.json` (every file and the Lens commit it came from), `LICENSE` (MIT), `DESIGN.md`, `CAMPTON_PHILOSOPHY.md`, `docs/VOICE_AND_STYLE.md`, a trimmed `package.json` and the pull-request redirect workflow.

**Later candidates:** Lens Kit (the shared buttons, motion, themes, approval card and AI client that every part carries; see wave 3), Lens Voice, Camera gestures, Backdrop Lab / Zen scenes, Lens Magic Agent Space.

## 5. Gaps filled

- **Keeping docs current.** The check fails CI when a live part has no `README.md` or `DOCS.md`. Wave 2 adds a check that each `DOCS.md` file map still matches the real files.
- **Pull requests on mirrors.** Closed politely with the same path in Lens; issues stay open on both.
- **The Rust side doesn't build alone yet.** Lens's backend is one crate where `commands` and `config` reach almost every module. The mirror carries the part's real Rust modules for reading and stops at those hubs (`rustSeams` in `parts.json`). Making a host that builds on its own is wave 3.
- **Secrets.** One fine-grained token, limited to the mirror repos and to "Contents: read and write". Without it the workflow checks and stops; nothing fails.
- **CI cost.** One Ubuntu job, about a minute for the check; the push step adds an `npm install` and a type-check per live part. Path filters keep it off unrelated changes (DESIGN.md §9.6).
- **Identity.** Mirror commits are made as CamptonsWorld (noreply email), never the PC's git identity.
- **Website.** Each part's page on the site (and the future lensdesktop.com) links its standalone repo once live.

## 6. Waves

**Wave 1: the machine and Lens Browser** (this PR)
- `standalone/parts.json`: the 7 parts, their repos, roots, extras, Rust seams.
- `tools/standalone/split.mjs`: `--check`, `--report`, `--part`, `--all`.
- `.github/workflows/standalone-mirrors.yml`: check on PRs, type-check and push live parts on `main`.
- `tools/standalone/mirror-prs.yml`: the redirect workflow every mirror carries.
- `standalone/browser/README.md` and `DOCS.md`.
- Done when: Campton creates `lens-browser` and the token (§8), `live: true` is set, and the first sync lands.

**Wave 2: docs for the other six** (built 5 December 2026, 3 agents with 2 parts each)
- Top and bottom docs for Music, Snip, Chat, Mobile, Pets and Lens Apps, each checked by the `lens-voice` agent.
- Also done: `voice-lint` now scans every standalone README; the split follows Rust `include_str!` files; Lens Apps carries its screens (`src/apps`) and `plugins/`; Lens Pets carries `docs/pet.md`.
- Still to do: the `DOCS.md` file-map check. Each part goes live once its repo exists.

**Wave 3: Lens Kit and a runnable Lens Browser**
- Move the shared pieces every part carries (`src/ui`, `src/themes`, `src/i18n`, `src/approval`, `src/components`, `src/ai/client`) behind one `lens-kit` part, so the per-part closures shrink and the shared look has its own repo.
- A `lens-core` Rust crate with a small host trait in place of the `commands`/`config` hubs, and a tiny Tauri host per part (`standalone/browser/host/`) that opens only that window. Done when `lens-browser` runs from its own repo on Windows.

**Wave 4: the rest runnable, and releases**
- Hosts for the other parts, release builds per repo, links from the website and README.

## 7. Decisions

- 2026-12-05 decided (thread): closure export, read-only mirrors, snapshot commits, top doc = `README.md`, bottom doc = `DOCS.md`.
- 2026-12-05 decided (Campton, "standalone for camptonsworld"): the repos live at `CamptonsWorld/lens-<part>`. They can move to an organisation later; GitHub redirects old links.
- 2026-12-05 tried: cloud sessions can't create repos (the GitHub API refuses `user/repos` for this session), so §8 stays Campton's.

## 8. Your steps (Campton)

Cloud sessions can't create GitHub repos, so these three are yours. About 5 minutes.

1. **Create the repo.** Go to [github.com/new](https://github.com/new). Owner: CamptonsWorld. Name: `lens-browser`. Public. Leave "Add a README", .gitignore and licence all off, so it's empty. Create. Repeat for the others when their docs land: `lens-music`, `lens-snip`, `lens-chat`, `lens-mobile`, `lens-pets`, `lens-apps`. Creating all seven now is fine; empty repos wait.
2. **Make the token.** Go to [github.com/settings/personal-access-tokens/new](https://github.com/settings/personal-access-tokens/new). Name: `Lens mirrors`. Expiration: 1 year. Resource owner: CamptonsWorld. Repository access: "Only select repositories", pick the `lens-*` repos. Permissions › Repository › Contents: Read and write. Generate and copy it.
3. **Save it in LensUI.** Go to [LensUI › Settings › Secrets and variables › Actions](https://github.com/CamptonsWorld/LensUI/settings/secrets/actions) › New repository secret. Name: `LENS_MIRROR_TOKEN`. Paste. Save.

Then tell the thread. It sets `"live": true` for Lens Browser, runs the workflow once, and checks the repo. When you add more repos later, edit the token's repository list to include them.

## 9. Handoff

- **State:** paused by Campton until they can create repos. Waves 1 and 2 are on `claude/project-thread-2jrje9` (PR 64). Nothing pushed to any mirror; every part has `live: false`.
- **Try it:** `node tools/standalone/split.mjs --report`, then `--part browser --out /tmp/sa` and read `/tmp/sa/browser`.
- **To resume:** Campton does §8 (repos + token) → set `live: true` per part in `standalone/parts.json` → run the Standalone repos workflow by hand once → check each repo. Then wave 3.
- **Doc drift found while writing wave 2** (fix in Lens, not here): docs/MUSIC.md and docs/SNIP.md command counts are stale; docs/LENS_APPS.md says 51 apps (catalogue has 53); docs/PLUGINS.md still describes a `srcdoc` sandbox and says "Control Center"; `src-tauri/src/mobile/ws.rs` comment points at a `server.rs` that doesn't exist; the comment atop `src/chat/agents.ts` says every character uses the Settings AI (the code gives each its own).
- **Watch:** a part's closure grows when it imports something new; the report shows it. If a carried file count jumps, look for a new import that should be a seam instead.

## 10. Proof

- `node tools/standalone/split.mjs --check`: all 7 parts collect, 0 unresolved imports.
- All 7 built repos pass `tsc --noEmit` with only their own `package.json` installed (5 December 2026, cloud, rechecked after wave 2).
- Not yet run: the push step (needs the repos and token), the Rust side on its own (wave 3), anything on a real PC.
