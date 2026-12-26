# Lens family repos: standalone parts, synced on every release

| | |
|---|---|
| Status | **Built** (workflow + list). Repos created 10 December 2026; they fill on the next published release. |
| Owner | The maintainer decides; agents keep this page current |
| Written | 10 December 2026, on `release/0.7.2` |
| Related | [lens-live.md](lens-live.md), [RELEASING.md](../RELEASING.md), `family/repos.json`, `tools/family/sync.mjs`, `.github/workflows/family-sync.yml` |

## 1. The rule

LensUI is the only place work happens. Parts that build or run on their own get a public repo under
CamptonsWorld that is a **read-only copy**: every time a Lens release is published, the part's folders are
copied there with their history, its own README goes on top, and the repo is tagged with the Lens version.
Changes always go to LensUI as pull requests; each mirror's README says so. Nothing drifts, and there is one
branch per release to look after, not one per repo.

## 2. The family

| Repo | What it holds | Runs on its own as |
|---|---|---|
| [LensDocs](https://github.com/CamptonsWorld/LensDocs) | `docs/`, `guide/`, design and policy pages | Pages to read on GitHub |
| [LensBackdropLab](https://github.com/CamptonsWorld/LensBackdropLab) | Backdrop Lab engine, harness, tests, doc | A web page on GitHub Pages |
| [LensBuddy](https://github.com/CamptonsWorld/LensBuddy) | Buddy format, renderer, starter Buddies, tools | On hold until Buddy lands in LensUI and its folder list is final |
| [LensExtension](https://github.com/CamptonsWorld/LensExtension) | `extensions/browser/` | Zips for Chrome, Edge and Firefox on its Releases page |
| [LensPlugins](https://github.com/CamptonsWorld/LensPlugins) | `plugins/`, `catalog/plugins/`, plugin doc | Plugin folders people copy |
| [LensThemes](https://github.com/CamptonsWorld/LensThemes) | Community theme packs and theme guides | Theme files and guides |

**Later:** LensBrowser, once a standalone `lens-browser.exe` exists. Lens Browser shares UI, AI and the
approval layer with the rest of Lens, so a copy of its folder alone can't build; its repo would carry releases,
docs and issues. Lens Mobile, Music, Mission Control and the shell stay in LensUI only.

## 3. How a sync runs

1. A human publishes the draft release that `release.yml` made. A pre-release waits until it becomes the release.
2. `family-sync.yml` (Linux, a few minutes) checks out the tag and runs `node tools/family/sync.mjs`.
3. For each entry in `family/repos.json` that isn't on `hold`: clone, `git filter-repo` down to its paths
   (history kept), copy `family/<Name>/` and `LICENSE` on top, commit as CamptonsWorld, force-push `main`
   and the tag. Paths not in the release yet are skipped.
4. `pages` entries build and force-push `gh-pages`; `release` entries build and attach files to a release.

By hand: Actions › family-sync › Run workflow (a tag, and one repo if you like). Locally:
`TAG=v0.7.2 node tools/family/sync.mjs --dry-run` shows what each repo would get without pushing
(needs `pip install git-filter-repo`).

## 4. Setup (once)

`secrets.FAMILY_SYNC_TOKEN` on CamptonsWorld/LensUI: a fine-grained token owned by CamptonsWorld, for the six
repos above, with **Contents** and **Pages** read and write. Without it the workflow skips, green.

## 5. Adding a part

Add an entry to `family/repos.json` (name, about, paths, and `pages` or `release` if it builds), add
`family/<Name>/README.md`, create the empty public repo, then run the workflow by hand.
