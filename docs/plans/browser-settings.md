# Lens Browser settings: assessment and plan

Study plan for Campton's ask of 2026-12-04: Lens Browser's settings should be as complete as Chrome's ("all of the panes and options and intricacies, ons and offs that a browser would"), and the bottom-left icons should make sense, carry Lens tooltips and use the raised matte keys (DESIGN.md §4.2).

Status: wave 1 in progress (branch `claude/project-thread-krdfqx`). Keep this file current as waves land.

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

One settings page inside the browser, opened by the gear: a short list of panes on the left of the sheet, the pane on the right, and "Search settings" on top. Panes, in order:

1. **You and spaces** — spaces with separate sign-ins, import, run setup again
2. **Look** — today's Make it yours panel
3. **Search** — engine, your own engine, address bar suggestions, ask in the address bar
4. **Privacy** — tracking level, blocking lists, Do Not Track and GPC, HTTPS first, unsafe-site check, site icons, what is sent, clear browsing data
5. **Site settings** — what sites may ask for (camera, microphone, location, notifications, clipboard, several downloads), JavaScript, saved answers, per-site zoom, sites where blocking is off
6. **Passwords and forms** — offer to save passwords, fill in forms
7. **Downloads** — where files go, ask each time, show downloads when one starts, rules
8. **Start-up and new tab** — continue where you left off, a new tab, or chosen pages
9. **Tabs and memory** — sleep, awake at most, archive, mini player, link rules
10. **Accessibility** — page zoom, focus rings, underline links, calmer pages, link address at the bottom, pinch and swipe
11. **Lens on pages** — right-click menu, Magic hold, Lens buttons on pages
12. **AI** — today's AI panel
13. **System** — default browser, languages and typing (link to Lens Typing)
14. **Reset** — put browser settings back (keeps tabs, bookmarks and history)
15. **About** — version and what the browser runs on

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
| Show downloads when one starts | `downloadsOpenPanel` | frame opens the Downloads list on the event |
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

The foot of the left pane: Downloads, Library, Start page, Find and tidy, New folder, Settings. They become `.lens-raised.is-icon.is-small` keys with a Lens tooltip above each (name plus shortcut), aligned to the key so the first one never runs off the window. "Library" says what's in it; the tooltip names bookmarks, history and notes.

## 7. Waves

- **Wave 1 (this PR):** the settings page and all panes above, every switch wired; foot keys and tooltips; tests.
- **Wave 2:** extensions, private window, clear on close, site languages, print and PDF, never-sleep sites, pop-ups.
- **Wave 3:** password manager (needs Campton's call), privacy guide walkthrough.

## 8. Not yet seen on a real PC

Engine switches are checked by a Windows `cargo check` and unit tests, not on Campton's PC. Needs a real-PC pass: tracking level strict on a news site, HTTPS upgrade, ask-where-to-save dialog, clear browsing data.
