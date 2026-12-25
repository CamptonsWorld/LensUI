# Open source credits

Lens is built on hundreds of open source packages, open datasets, fonts and other people's ideas. This plan covers how Lens credits all of them. The credits show in two places, both drawn from one generated file:

- **Settings › Help & Feedback › Open source** (`src/credits/CreditsPanel.tsx`)
- **The website's Credits page** (`credits.html`, linked from every page's footer; `tools/site/content/credits.mjs`, `docs/site/js/credits.js`)

## What a person sees

1. **One line of thanks with the real numbers.** For example: 343 packages, 211 projects, 138 named people.
2. **The licence mix.** A thin bar in the logo's colours. Pressing a licence filters the list below it.
3. **The projects people know**, in five groups: the foundation, inside Lens, open data, type, and learned from. Each card says what the project does *in Lens* in one plain line, names its makers and licence, and links to its repository.
4. **Every project.** Each project in the Windows build is listed with its makers and licence, and the list can be searched. Crates from the same repository group into one project, so the 10 `tauri-*` crates show as Tauri.
5. **Licence texts.** `public/credits/THIRD_PARTY_LICENSES.txt` ships in the app. Each distinct licence text appears once, followed by every package it covers.
6. **Roll the credits.** The credits roll up the screen like the end of a film: Lens, its maker, each group, every project, every named author, then "And you" (the testers, reporters and builders) and "Thank you." Space pauses, ↑/↓ change the speed and Esc closes. With reduced motion turned on, the credits don't roll; they appear as a column you scroll yourself. The code (`src/credits/reel.ts`) has no framework, so the website uses the same file, bundled to `live/credits-reel.js`.

## How it stays true

- `node tools/credits/gen.mjs` (`bun run credits`) reads `cargo metadata --filter-platform x86_64-pc-windows-msvc`. It keeps only the normal and build dependencies, because test-only crates never ship. It also reads the npm packages in `dependencies` along with their own dependencies, and the build tools listed in `devDependencies`, which are credited by name only. It joins all of this with the hand-picked list in `tools/credits/featured.mjs`.
- A hand-picked entry with `present` is left out until that path exists. Entries marked `buddy` (broski, Voicebox) show only where Lens Buddy does: a build with `LENS_BUDDY=1`, or the site with `LENS_SITE_BUDDY=1`.
- A hand-picked entry that names `crates` or `npm` packages fails the generator if none of those packages is in the build.
- `prebuild` runs `gen.mjs --if-stale`, which rewrites the file only when the lock files changed and never fails the build. `bun run credits:check` and `src/__tests__/credits.test.ts` fail when `credits.json` is out of date with the lock files.
- The output is deterministic, with no dates, so a diff shows exactly which credit changed.

## Rules

- Credit ideas too. If a feature was learned from another project, it goes in "Learned from", even when none of its code was used (docs/THIRD_PARTY_NOTICES.md has the longer notes).
- No e-mail addresses on the page or in the app.
- When an open dataset's licence asks for attribution (Open-Meteo CC BY 4.0, OpenStreetMap ODbL, Wikipedia CC BY-SA), the credit appears here *and* where the data shows.

## Later

- Avatars for the top maintainers (from GitHub, at build time) on the website only, if they stay fast.
- A "Support them" link on projects that publish a funding link (`funding` is already in the data for npm).
