# Lens Browser settings: assessment and plan

Study plan for Campton's ask of 2026-12-04: Lens Browser's settings should be as complete as Chrome's ("all of the panes and options and intricacies, ons and offs that a browser would"), and the bottom-left icons should make sense, carry Lens tooltips and use the raised matte keys (DESIGN.md §4.2).

Status: wave 1 built (PR 49, branch `claude/project-thread-krdfqx`); wave 1.5 built: full-screen Settings, the profile page and passwords from a file (video review 2026-12-04 18:57, asks 9, 10 and the profile half of 13). Keep this file current as waves land.

## 1. Where Lens is today

Inside the browser, the gear opens three tabs: **Make it yours** (theme, tabs, sidebar, frame), **Import** and **AI**. Everything else lives one app away, in Lens Settings › Lens Magic › Lens Browser (`src/components/BrowserCard.tsx`): sleep, search engine, ad and tracker blocking, site icons, right-click menu, Magic hold, mini player, page buttons, link rules, what is sent, site permissions and two history buttons.

So most of the behaviour exists; it is just not where a browser person looks, and the panes Chrome people expect (cookies, passwords, downloads, start-up, accessibility, reset) are missing.

## 2. The five browsers compared

What each puts in settings, grouped the way people look for things. ✓ has it, ◐ partly, · no.

| Pane | Chrome | Edge | Brave | Safari | Arc | Lens before | Lens after wave 1 |
|---|---|---|---|---|---|---|---|
| You and sync / profiles | ✓ | ✓ | ✓ | ◐ | ✓ spaces | ◐ spaces | ✓ spaces, no sync (by design) |
| Import | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Appearance and themes | ✓ | ✓ | ✓ | ◐ | ✓ | ✓ | ✓ |
| Search engine, custom engines | ✓ | ✓ | ✓ | ◐ | ✓ | ◐ 5 engines, Settings app only | ✓ incl. your own address |
| Address bar suggestions | ✓ | ✓ | ✓ | ✓ | ✓ | · | ✓ |
| Privacy guide / clear data | ✓ | ✓ | ✓ | ✓ | ◐ | ◐ history only | ✓ time range, cookies, cache, permissions |
| Tracking prevention levels | ◐ 3rd-party cookies | ✓ basic/balanced/strict | ✓ shields | ✓ ITP | ◐ | ✓ filter lists | ✓ lists + engine level |
| Do Not Track / Global Privacy Control | ✓ DNT | ✓ | ✓ GPC | · | · | · | ✓ both |
| HTTPS-first | ✓ | ✓ | ✓ | ✓ | ✓ | · | ✓ |
| Safe browsing / SmartScreen | ✓ | ✓ | ✓ | ✓ | ✓ | engine default | ✓ switch |
| Site permissions and defaults | ✓ | ✓ | ✓ | ✓ | ◐ | ◐ saved answers only | ✓ per-kind default + saved answers |
| JavaScript on/off | ✓ | ✓ | ✓ | ✓ | · | · | ✓ |
| Cookies, block third-party | ✓ | ✓ | ✓ | ✓ | ◐ | · | ✓ via strict level |
| Passwords and autofill | ✓ manager | ✓ manager | ✓ | ✓ Passwords app | ✓ | · | ◐ save and fill switches (no manager yet) |
| Downloads: folder, ask each time | ✓ | ✓ | ✓ | ✓ | ✓ | ◐ rules | ✓ |
| On start-up | ✓ | ✓ | ✓ | ✓ | ◐ | · | ✓ |
| New tab page options | ✓ | ✓ | ✓ | ✓ | · | ◐ backdrop | ✓ |
| Tabs and performance (sleep, memory) | ✓ | ✓ sleeping tabs | ✓ | ◐ | ✓ archive | ◐ Settings app | ✓ |
| Languages, spell check, translate | ✓ | ✓ | ✓ | ✓ | ◐ | · (Lens Typing) | ◐ link to Typing; site languages wave 2 |
| Accessibility | ✓ | ✓ | ✓ | ✓ | · | ◐ zoom | ✓ zoom, focus rings, link underlines, calmer pages, link preview |
| Touch: pinch and swipe | ✓ | ✓ | ✓ | ✓ | ✓ | engine default | ✓ |
| System: default browser, hardware | ✓ | ✓ | ✓ | ✓ | ✓ | ◐ | ✓ default browser |
| Extensions | ✓ | ✓ | ✓ | ✓ | ✓ | · | wave 2 |
| Reset settings | ✓ | ✓ | ✓ | ✓ | · | · | ✓ |
| About (version, updates) | ✓ | ✓ | ✓ | ✓ | ✓ | · | ✓ |
| Lens on pages (menu, Magic, marks) | · | ◐ Copilot | ◐ Leo | · | ◐ | ◐ Settings app | ✓ |

Best ideas worth taking:

- **Chrome:** a search box over every setting; the "Privacy guide" walkthrough; "Clear browsing data" with a time range.
- **Edge:** tracking prevention as three plain levels; sleeping tabs with a "never sleep these sites" list.
- **Brave:** a per-site shield in the address bar (Lens already has it) and GPC on by default.
- **Safari:** a short list of panes with few choices each; per-site settings for the current site in one menu.
- **Arc:** settings feel like part of the browser, not a web page; archive instead of close.

## 3. Browser functions Lens is missing (beyond settings)

| Function | Who has it | Plan |
|---|---|---|
| Password manager (view, edit, export) | all | Wave 3. Engine can save and fill; viewing needs Lens's own vault. Campton's open decision from the browser plan. |
| Extensions | all | Wave 2. The engine can load unpacked extensions per profile; needs a store-free install flow. |
| Private window | all | Wave 2. A throwaway space with in-memory storage. |
| Clear data when you close | Chrome, Edge, Brave, Safari | Wave 2. Needs a clean point before tabs open again. |
| Site languages / translate | all | Wave 2 (languages header); translate uses Lens Magic if the AI is on. |
| Print and Save as PDF | all | Wave 2: the engine has both; needs a menu entry. |
| Never-sleep sites | Edge | Wave 2. |
| Pop-up blocking control | all | Wave 2. |
| Cast | Chrome, Edge | Not planned. |
| Reading list | Chrome, Safari | Covered by bookmarks and archive. |
| Sync across devices | all but Arc's own | Not planned: nothing syncs (IDENTITY). |

## 4. How settings are laid out

Full screen, like the Lens Store (video review 2026-12-04 18:57, ask 9: "a full-screen multi-tab experience, the left pane and then a pane within this of different settings"). The gear in the foot opens Settings: the left pane slides from your tabs into the list of sections, with a raised **Tabs** key on top to slide back; the page card shows the open section with "Search settings" and a close key pinned on top. The tab's page is hidden while Settings is open (the overlay, as for the store). With tabs on top or the icon stack there is no full left pane, so the page lists the sections at its own side.

Entry points: the gear opens **Appearance** (what it opened before); the profile key in the foot opens **Profile**; the start page's Import, the menus and shortcuts that opened the old Make it yours, Import and AI tabs open those sections. Opening a tab, the store or pressing either key again closes Settings.

Wiring: `BrowserSurface` holds `settingsAt: PaneId | null` (the store's pattern: `store: StoreSectionId | null`), `Sidebar` gets `settings`, `onSettingsSection`, `onSettingsClose`, `onProfile` and draws `<SettingsNav>` (src/browser/settings/SettingsNav.tsx) in place of the tabs. The old `panel` values `customise`, `import` and `ai` are turned into a section on arrival, so nothing that called them broke.

Sections, in order:

1. **Profile** — who you are on this PC (the Windows account's name and picture), this space's name and colour, sync (off: nothing syncs), Lens account (there is none to sign in to), switch space, new space, import, run setup again
2. **Appearance** — the old Make it yours panel
3. **Import** — bookmarks, history, open and pinned tabs, Arc spaces, search engine and home page (ImportPanel), then Passwords (§4.1)
4. **Search** — engine, your own engine, address bar suggestions, ask in the address bar
5. **Privacy** — tracking level, blocking lists, Do Not Track and GPC, HTTPS first, unsafe-site check, site icons, what is sent, clear browsing data
6. **Site settings** — what sites may ask for (camera, microphone, location, notifications, clipboard, several downloads), JavaScript, saved answers, per-site zoom, sites where blocking is off
7. **Passwords and forms** — offer to save passwords, fill in forms, passwords from another browser (opens Import)
8. **Downloads** — where files go, ask each time, show downloads when they're done, files that open by themselves, rules
9. **Start-up and new tab** — continue where you left off, a new tab, or chosen pages
10. **Tabs and memory** — sleep, awake at most, archive, mini player, link rules
11. **Accessibility** — page zoom, focus rings, underline links, calmer pages, link address at the bottom, pinch and swipe
12. **Lens on pages** — right-click menu, Magic hold, Lens buttons on pages
13. **AI** — today's AI panel
14. **System** — default browser, languages and typing (link to Lens Typing)
15. **Reset** — put browser settings back (keeps tabs, bookmarks and history)
16. **About** — version and what the browser runs on

### 4.1 Passwords from another browser (ask 10)

What import can read today: bookmarks (with folders), history, open and pinned tabs, Arc spaces, folders, splits and rules, and the default search engine and home page, from Chrome, Edge, Brave, Opera, Vivaldi, Firefox and Arc (`src-tauri/src/browser/import/`). It never opens a credential store: `ALLOWED` lists the only files it reads and `NEVER` lists Login Data, logins.json, key4.db and the cookie files (tested).

Why not read Chrome's passwords directly: Chrome and Edge seal them with DPAPI plus, since Chrome 127, app-bound encryption that only Chrome's own elevated service can open; Firefox seals them with key4.db and an optional primary password. Getting round either means acting like malware, so Lens won't.

The safe route is the file every browser can save: Chrome and Edge (Settings › Passwords › Export passwords), Firefox (Passwords › ⋯ › Export passwords) and Safari write a `.csv`.

- **Wave 1.5 (built):** Import › Passwords explains where to find Export passwords, takes the file with a file picker, and `summarisePasswordsCsv` (src/browser/settings/passwordsCsv.ts) reads it in memory and returns only counts: passwords, sites, rows skipped, which browser wrote it. No password, user name or note leaves that function, is shown, logged or kept; the text is dropped once counted (tested). The page says plainly that nothing is kept yet and to delete the file afterwards.
- **Wave 2 (built, 2026-12-06, Campton: "make sure that people can share or copy over their logins from anything else during the setup process"):** saved. `src-tauri/src/browser/passwords.rs` keeps every sign-in in one file sealed to the Windows account with DPAPI (`%APPDATA%\LensUI\browser\passwords.bin`, the existing `ai::secrets::Protector`). Windows' Open box picks the file and the backend reads it, so the passwords file never passes through the frame's web page; the frame only ever gets counts and user names. Reads Chrome, Edge, Firefox, Safari, Bitwarden, 1Password, LastPass, Proton Pass and Dashlane exports (header detection, tested). Setup's import step has "Your passwords" (Add passwords file → counts → sealed on Done); Settings › Import adds a file at any time; Settings › Passwords shows how many are saved, says where the file lives, and has Remove all (two presses). On a sign-in page (the page agent reports a visible password box) a key appears in the address bar: one saved sign-in fills at once, several open a list in the left pane with Forget. Filling is its own script run by `browser_passwords_fill`, not a page-agent op, so Lens's AI still can't type a password. A sign-in fills only on its own site (same host or a subdomain either way) and only on https unless it was saved for http. Clear browsing data › Saved passwords › All time removes them too.
- **Wave 3:** view, edit and export saved passwords behind Windows Hello.

Copy follows VOICE_AND_STYLE §8: spaces keep "separate sign-ins", tabs "sleep", "blocked" and "trackers and ads". No engine names in copy.

## 5. How each switch reaches real behaviour

| Setting | Field | Wired in |
|---|---|---|
| Tracking level | `trackingLevel` | per profile, every live tab and each new one (`browser/prefs.rs`) |
| Do Not Track and GPC | `doNotTrack` | request headers in the request filter + `navigator.globalPrivacyControl` in the page |
| HTTPS first | `httpsFirst` | navigation check upgrades `http://` (not localhost or LAN) |
| Unsafe-site check | `safeBrowsing` | engine reputation check per tab |
| JavaScript | `javascript` | engine script switch per tab (Lens's own page helpers still run) |
| Save passwords, fill forms | `savePasswords`, `autofill` | per profile |
| Download folder, ask each time | `downloadFolder`, `askWhereToSave` | download handler (save dialog when asked) |
| Show downloads when they're done | `downloadsOpenPanel` | the pop-out comes for five seconds when everything is in (docs/plans/browser-downloads.md) |
| Files that open by themselves | `autoOpenTypes` | set from a download's menu, cleared here; never a kind that runs |
| On start-up | `startup`, `startupPages` | first frame open each run |
| Address bar suggestions | `suggestions` | the address bar's own list (history, bookmarks, tabs; nothing sent) |
| Focus rings, underline links, calmer pages | `pageAccess` | one page style, added at load and pushed to open tabs |
| Link address when pointing | `statusBar` | engine status bar per tab |
| Pinch and swipe | `pinchZoom`, `swipeNav` | engine switches per tab |
| Default for each site permission | `permissionDefaults` | `permissions::decide` before asking |
| Clear browsing data | command | engine clear per profile of each live space + Lens history, downloads list, permissions |
| Reset | command | settings back to defaults, keeps tabs, spaces, bookmarks, history |

All new fields are `#[serde(default)]`, so older `state.json` files still load.

## 6. Bottom-left keys

Main's newer foot won the merge (PR 59: profile, start page, Lens Store, downloads while waiting, settings, in the Obsidian look of frameLook.css), so PR 49's foot restyle (footKeys.css, the Ask Lens row and the profile row) was dropped; the foot's own look pass is another agent's (ask 13). This pass fixes the profile key: it opened the space menu at the top left; it now opens the profile page (Settings › Profile), and stays pressed while that page is open. The gear stays pressed while any other section is open.

**2026-12-08, the gear (docs/plans/settings-overhaul.md).** The settings gear is always on screen: first at the bottom left of the left pane in every shape of it (full foot, the slim row when the foot's other keys are off, the icon rail, the floating peek), and in the top row before the window buttons when no pane is on show (tabs on top, or the pane tucked away). The pane's top-right gear is gone, so there is one gear, not two. Settings are saved as changes (`browser_settings_patch`, `src/browser/settingsSave.ts`), never as a whole copy.

## 7. Waves

- **Wave 1 (PR 49):** the settings page and all panes above, every switch wired; tests.
- **Wave 1.5 (video review 18:57):** full screen with the sections in the left pane; Make it yours is Appearance; Import is a section with Passwords from a file (counts only); the profile page, with space name and colour (`browser_space_set`) and switch space; parity scenes `settings`, `profile`, `settings-import`, `settings-horizontal`.
- **Wave 2:** extensions, private window, clear on close, site languages, print and PDF, never-sleep sites, pop-ups.
- **Wave 2 also:** the space colour shown in the left pane's space switcher. (Saving imported passwords is built, §4.1; one store for the browser rather than one per space, so setup can save them before spaces exist.)
- **Wave 3:** view, edit and export saved passwords behind Windows Hello; offer to save a password typed into a sign-in form into the same store; privacy guide walkthrough.

## 8. Not yet seen on a real PC

Engine switches are checked by a Windows `cargo check` and unit tests, not on Campton's PC. Needs a real-PC pass: tracking level strict on a news site, HTTPS upgrade, ask-where-to-save dialog, clear browsing data. From wave 1.5: the tab's page stays hidden while Settings is open, renaming and colouring a space saves across a restart, the passwords file picker opens in the WebView, and the Windows account picture shows on the profile page.
