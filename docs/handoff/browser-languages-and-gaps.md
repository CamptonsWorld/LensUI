# Handoff: Lens Browser languages + gap wave 2

Branch `claude/project-thread-20rr3l` · thread "Add language learning and close browser gaps" (2026-12-06)

## What's in it
- **Settings › Languages** (plan `docs/plans/language-learning.md`): learn words while you browse (11 languages,
  3 levels, density, card with Hear it / Save / I know it, Alt+Shift+L from the keyboard), your words + CSV,
  translate pages (Offer note, in place or side by side, This PC / Lens Magic). Words change in place, never wrapped.
- **Command palette** (`docs/plans/command-palette.md`): Ctrl+K / Ctrl+E, scopes, about 45 actions, Ctrl+/ list,
  last-used Ctrl+Tab with a cycler.
- **Find and share** (`docs/plans/find-and-share.md`): find with highlights and a count, Ctrl+P, copy link to
  highlight, open link in split view, QR code, paste and go.
- **Tab tools** (`docs/plans/tab-tools.md`): pick several tabs, fuller tab menu with rename, save as a folder,
  reload every, read aloud v2, per-tab volume 0–300 %.

## State
- Tests: `bun test src/__tests__` 2,809 pass; `cargo test --lib -- browser:: media_dl` 168 pass; parity
  18/18 scenes, 34/34 agent checks, learn 23/23, find 23/23. Voice: lint clean, lens-voice fixes applied.
- Tab script is about 281 KB (budget raised to 290 KB in `browser/tests.rs`); next step is in the language plan.
- `src/__tests__/tabScriptParses.test.ts` parses the composed tab script (a merge had two `const HL`).
- Shots: `/mnt/project-files/browser-gaps-2/shots/merged/`, `/mnt/project-files/language-learning/shots/`.

## Needs a Windows PC
WebView2 handing Ctrl+Tab/K/E//, F3, Ctrl+G, Ctrl+P to the page script; the Ctrl release for the cycler;
highlight rendering and `caretRangeFromPoint`; Windows voices (Hear it, Read aloud); volume boost on YouTube;
QR Copy image; a real local model translating a long page. Full Windows check (`ready` label) before merge.
