# Google apps in the + list

Status: built 2026-12-09 (patch, waits for ORION's go to land). Asked by ORION 2026-12-09: "In the browser, with Google Sign-In, allow people to open a tab from the drop-down tab list of their Google Docs, Slides, and other Google applications as a preference, with clear labeling, if they want to, within settings and the onboarding process of importing another type of account into the browser login state."

## 1. What it does

- The list that unfolds from + (NewLauncher) gets a **Google apps** group: tiles for Docs, Sheets, Slides, Drive, Gmail and Calendar by default (Forms, Meet, Keep and Photos on request), then **Recent in Google**: up to three Docs, Sheets, Slides, Forms or Drive files you opened lately in Lens Browser. Each opens as an ordinary tab.
- The group carries its own way back: a small settings button beside the heading opens Settings › Profile › Google apps (DESIGN P12).
- **Off by default.** Two places turn it on:
  - Settings › Profile › Google apps: one switch; once on, the apps to show and the recent-files switch; under More options, what a tile opens (your files, or a new blank file) and which signed-in Google account (Google's `/u/N/`, `authuser`).
  - Lens Browser setup, step "Bring your stuff" (the import step, beside bookmarks, history and passwords): one switch, "Signed in to Google? Open your Google apps from +". Done writes it; Skip leaves it off (setupFlow.ts).

## 2. What it never does

- Lens never signs in to Google, never holds a Google token and never asks Google for anything. A tile is a link; Google asks you to sign in if this space isn't signed in yet.
- Recent files come from Lens's own history on this PC (`browser_history_search`, two queries each time the list opens). Nothing leaves the PC. Clearing history clears them.
- The hosts it opens are in tools/privacy/hosts.json as kind `opens` and in docs/network.md.

## 3. Look

- Tiles are the same matte tiles as the Lens apps grid, tinted per app, with Lens's own plain lucide glyphs. Not Google's product logos (their brand terms), and not site icons (Docs, Sheets, Slides and Forms share one host, so one icon).
- Tints live in layout.css as `[data-g="<app>"] { --lb-g }` and in googleApps.ts; googleApps.test.ts keeps the two equal.

## 4. Code

- `src/browser/googleApps.ts`: catalogue, prefs cleaning, tiles, recent files (pure, tested in `src/__tests__/googleApps.test.ts`).
- `src-tauri/src/browser/prefs.rs`: `GoogleAppsPrefs` (flat `googleApps` in settings, `repair` keeps it in range).
- `NewLauncher.tsx` (render), `BrowserSurface.tsx` (history read, picks), `settings/SettingsPage.tsx` (`GoogleAppsGroup`), `setupFlow.ts` + `BrowserSetup.tsx` (setup switch).

## 5. Later (needs ORION's choice)

Listing your real Drive files, search inside Drive from the address bar, or a file picker would need Google's OAuth consent screen with Drive scopes. `drive.file` is non-sensitive; `drive.metadata.readonly` and `drive.readonly` are restricted and need Google's verification and a yearly security assessment. See the research plan doc linked from the project thread.
