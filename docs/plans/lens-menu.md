# The Lens orb at the top left: Dashboard and Lens menu

> Status: **wave 1 built** (branch `claude/project-thread-utpxxt`, on top of PR 56). Owner: thread "Move the Lens orb to the top left as a dashboard". Handoff at §8.

## 1. Campton's ask (2026-12-04)

"Move the top right lens orb to the very top left. It is now an extended window that opens the dashboard if clicked, or if right-clicked creates the series of relevant options that one might expect from that top left option… building the dashboard with the apps from the browser store. It opens the browser if it is the user's request to add apps there. Make the flow for this very simple." For the next milestone update.

## 2. Research: what a top-left system menu holds

| macOS Apple menu | Windows Start right-click (Win+X) | Lens menu |
|---|---|---|
| About This Mac | System | **About Lens** (Settings › Help & Feedback) |
| System Settings… | Settings | **Settings…** |
| App Store… | (Microsoft Store from Start) | **Lens Store…** (Lens Browser, store pane) |
| (Siri / Spotlight) | Search | **Ask Lens…** (Lens Magic) |
| Recent Items | — | left out: the Dashboard and Search already show what's recent |
| Force Quit… | Task Manager | **Force quit…** (Lens Monitor, which ends tasks) |
| Sleep, Restart…, Shut Down… | Shut down or sign out › | **Sleep, Restart…, Shut down…** |
| Lock Screen, Log Out… | Sign out, Lock | **Lock, Sign out…** |
| — | Terminal, Device Manager, Disk Management, Event Viewer… | left out: admin tools, not for most people (IDENTITY "human first") |

Rules kept from both: the ellipsis marks a row that opens a window or asks again; Restart, Shut down and Sign out need a second click within 4 s ("Click again to restart"), like Lens's other power buttons, and are never forced, so apps with unsaved work still ask.

## 3. The orb and the menu

- `src/topbar/LensOrbButton.tsx`: first thing in `.topbar-left`. Click → `browser_open` (Lens Browser, the core surface, Campton 2026-12-06). The old Dashboard window is retired; Home is Lens Browser's new tab. Right-click, the Menu key or Shift+F10 → `toggle_lens_menu { anchorX }` (the orb's left edge in physical pixels, so it lines up on any display).
- The old right-hand orb (`LensMagicButton`) and the separate Dashboard button are gone from the bar. Lens Magic keeps its three doors (DESIGN.md §3.8): the orb now reaches it through the Dashboard's Ask Lens line and the menu's Ask Lens row.
- `lensmenu` window (`src-tauri/src/commands/lens_menu.rs`, tauri.conf `create: false`, 248 × 364): under the bar at the top-left, built on first open, closes on a pick, Esc or focus moving away. `src/lensmenu/` (model.ts is pure and tested). It wears the Dock's finish (it is in FINISH_SURFACES and carries `.lens-ctx-menu`).

## 4. The Dashboard

The Dashboard (`src/dashboard/`) now always opens, as a full-height panel at the **left** edge. Top to bottom:

1. **Ask Lens**: a recessed pill; opens Lens Magic.
2. **Apps**: Lens's own apps, then apps from the Lens Store that are on this PC (`homeApps`), each with its real icon. **Add apps** opens Lens Browser on the store's Apps section.
3. **Widgets**: the widgets you added from the store (`PluginSlot slot="widgets"`); empty state "No widgets yet. Add one from the Lens Store." **Add widgets** opens the store's Plugins section.
4. The Magic lanes (Inbox, Feeds, Today, Shelf…) only while `magicWaves.dashboard` is on.

## 5. Opening the store in Lens Browser (the seam with the store and browser threads)

`src/shell/openStore.ts`: `openStoreInBrowser(section)` writes `{section, at}` to localStorage `lens.browser.pendingStore`, calls `browser_open`, then emits `lens://browser/store { section }`. **The browser side is owned by thread "Make Lens Browser load pages fast" (branch `claude/project-thread-0xl5xw`)**: in `BrowserSurface` it should `listen(STORE_EVENT, e => setStore(e.payload.section))` and on mount `const s = takePendingStore(); if (s) setStore(s)`. Until that lands, Add apps opens Lens Browser without the store pane.

## 6. Waves

1. (this) Orb at the top left, Lens menu, Dashboard home with apps, widgets and Add apps.
2. Pick which apps sit on the Dashboard (right-click a tile: Remove; drag to reorder), and "Add to Dashboard" on a store app page.
3. Lens Store apps' own widgets (manifest v2 `contributes`, plugins.md wave 2) show up under Widgets.
4. Recent items (files and apps) as an optional Dashboard row, if Campton wants it.

## 7. Tests and proof

- `src/__tests__/lensMenu.test.ts` (menu model, home apps, store link, wiring); `lens_menu.rs` and `dashboard.rs` unit tests.
- Screenshots: `node tools/parity/build.mjs && ROBUST_PLAYWRIGHT=… node tools/parity/lensmenu/shoot.mjs` (dark and light). Before/after sheet: `docs/screenshots/lens-orb-menu-before-after.png`.
- Not yet run on a real PC: the menu's placement on a second display and the power rows.

## 8. Handoff

Done: everything in wave 1. Open: the browser listener (§5), a real-PC check, waves 2–4.
