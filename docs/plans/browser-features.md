# Lens Browser features people ask for: study plan

Status: researching · Owner thread: Lens Browser feature research (December 2026)

Goes with [browser-audit-0.6.md](browser-audit-0.6.md) (speed, layout and the first gap list),
[../browser-plan/PLAN.md](../browser-plan/PLAN.md) and
[../research/BROWSER_DELTA.md](../research/BROWSER_DELTA.md). This file ranks what people ask
browsers for in 2025 and 2026, checks each against what Lens Browser already does, and sorts the
rest into waves.

## The ask

Campton has asked for these, and they are marked **★ Campton** in the table:

- YouTube bonus buttons
- Post actions on X and Reddit: copy, summarise, grab the video
- A transcript downloader
- A video downloader
- An ad blocker

## What it's for

Someone moves to Lens Browser from Chrome, Edge or Arc. They expect the things they used to add
with extensions (an ad blocker, dark pages, a speed control, a password manager) to be there
already, and the things their old browser did well (spaces, side by side, Little Arc) to carry
over. Arc stops on 22 December 2026, so for the next few weeks there is a crowd of people looking
for a new home. If Lens Browser covers the top of this list without asking them to hunt for
extensions, it wins them on day one.

## Research

How this was done: web searches across Reddit (r/browsers, r/ArcBrowser, r/zen_browser,
r/vivaldibrowser, r/brave_browser), Mozilla Connect's top-voted ideas, Vivaldi and Brave forums,
browser feature pages (Arc, Zen, Vivaldi, Brave, Edge, Opera, Chrome) and the Chrome Web Store and
Firefox add-on listings for the most installed extensions. X/Twitter threads did not show up in
search in a usable way, so X is not cited; the same asks appear on Reddit and in the forums.
Ranking weighs how often a request turns up across sources, how many people use the extension
that fills it today, and how well it fits Lens. Vote counts were not read for every source, so the
ranks are judgement, not a tally.

What stood out:

1. **Ad blocking is the first thing people check.** Chrome turning off uBlock Origin (Manifest V2
   end of life, 2025) pushed people to Brave, Firefox and others. Lens blocks requests but not
   page elements yet, so empty ad boxes and YouTube ads are the visible gap.
2. **Arc refugees want four things:** spaces with pinned tabs, a Little Arc style small window
   for links from other apps, Boosts (restyle or zap parts of a site) and a command bar. Lens has
   spaces and Arc import; Peek, Boosts and a proper command bar are missing.
3. **The most installed extensions are a to-do list.** uBlock Origin, Dark Reader, a password
   manager, SponsorBlock, Return YouTube Dislike, Video Speed Controller and OneTab each fill a gap
   most browsers leave. Building the useful part of each into Lens is the strongest single move.
4. **Side by side is now table stakes.** Chrome shipped split view in February 2026; Vivaldi and
   Brave let you tile and stack. Lens has two-up only.
5. **Passwords are the blocker for switching.** WebView2 turns password saving off by default and
   Lens has no answer yet beyond "use your password manager's site".
6. **Honey lost trust** (affiliate link swapping, late 2024 into 2025). A coupon finder would cost
   Lens more trust than it earns.

### WebView2 facts that shape the plan

- Request blocking: `WebResourceRequested` (already used by `browser/blocklist/`). Element hiding
  needs a style sheet injected per page from the page agent (cosmetic rules).
- Extensions: `AreBrowserExtensionsEnabled` and `AddBrowserExtension` load unpacked extensions per
  profile. No Chrome Web Store, and no toolbar button or popup is drawn for them.
- Passwords and autofill: `IsPasswordAutosaveEnabled` and `IsGeneralAutofillEnabled` per profile,
  off by default. Passkeys work through Windows Hello (WebAuthn).
- Private windows: `IsInPrivateModeEnabled` on the controller options.
- Dark pages: `PreferredColorScheme` per profile only helps sites that ship a dark theme; the rest
  need an injected theme (Dark Reader's engine is MIT).
- Mute: `IsMuted` per webview. Volume above 100 % needs a Web Audio gain injected into the page.
- No built-in page translator (Edge's Translator is not part of WebView2), no built-in reading
  list or sync.

## The ranked list

Lens column: **yes** (built), **partial** (some of it), **no**. File is where it lives today.
Effort: **S** (days), **M** (a week or two), **L** (more, or needs a product yes).

| # | Feature | Who asks (one source) | Lens | Where | Effort | WebView2 notes |
|---|---|---|---|---|---|---|
| 1 | **Ad blocker that also hides ad boxes and YouTube ads** ★ Campton | Chrome dropped uBlock Origin ([The Register](https://www.theregister.com/2025/02/24/google_v2_eol_v3_rollout/)) | partial | `src-tauri/src/browser/blocklist/`, `filter.rs` | M | Requests already go through `WebResourceRequested`. Add cosmetic rules (EasyList `##` selectors) as a style sheet the page agent injects, plus a small YouTube ad skipper. YouTube changes often, so it needs a list Lens can update without a release. |
| 2 | **Password manager and passkeys** | Top Arc-switcher worry ([Supasidebar](https://supasidebar.com/blog/switching-from-arc-browser)) | no | (none) | M | Turn on `IsPasswordAutosaveEnabled` per space, locked behind Windows Hello. Passkeys already work. Bitwarden's extension could load unpacked (see #12). |
| 3 | **YouTube bonus buttons**: skip sponsors, dislike count, speed, loop, frame grab ★ Campton | SponsorBlock ([Firefox add-ons](https://addons.mozilla.org/en-US/firefox/addon/sponsorblock/)), Return YouTube Dislike ([Chrome Web Store](https://chromewebstore.google.com/detail/return-youtube-dislike/gebbhagfogifgggkldgodflihgfeippi)) | partial | `extensions/browser/src/content/marksLogic.js` (yt row: transcript, chapters, link at this moment, copy frame), `src-tauri/src/browser/host.rs` | M | All page-side. SponsorBlock's and Return YouTube Dislike's public data mean a request to their servers with the video ID, so both are off until turned on and are listed in the privacy table. |
| 4 | **Post actions on X and Reddit**: copy, summarise, grab video ★ Campton | X video savers are a crowded add-on shelf ([Firefox add-ons](https://addons.mozilla.org/en-US/firefox/addon/x-video-twitter-downloader)) | partial | `marksLogic.js` adapters `x` and `reddit` (Copy as Markdown, Summarise, Translate, Shelf) | S | Copy and summarise exist. Missing: copy post text plain, copy thread, and save the post's video (X and Reddit serve plain MP4 or HLS without DRM). |
| 5 | **Video downloader** ★ Campton | Same add-on shelf as #4 ([Firefox add-ons](https://addons.mozilla.org/firefox/addon/twiter-x-video-downloader)) | partial | `marksLogic.js` `mediaSaveAllowed` (plain files only), `src-tauri/src/media/setup.rs` (yt-dlp, terms notice) | M | Plain video files save today. Streams (HLS, DASH) go through the yt-dlp the person set up, with the same terms notice transcription uses. Never DRM, never Netflix-style services. YouTube stays behind the notice and off by default. |
| 6 | **Transcript downloader** ★ Campton | YouTube summary and transcript tools sit in the top installs ([Chrome Web Store](https://chromewebstore.google.com/detail/youtube-summary-with-chat/nmmicjeknamkfloonkhhcjmomieiodli)) | yes, YouTube only | `src/browser/TranscriptPanel.tsx`, `captions.ts` | S | Already saves `.txt`, `.srt`, `.md`. Add: one click from the video's own bar, pick the language, whole playlist to a folder, and other sites with caption tracks (Vimeo, TED, any `<track>`). |
| 7 | **Spaces and vertical tabs** | Brave added vertical tabs after years of asks ([Brave](https://brave.com/blog/vertical-tabs/)) | yes | `src/browser/Sidebar.tsx`, `model.ts` | (done) | Keep; make right-click actions easier to find. |
| 8 | **Side by side with more than two, and saved pairs** | Vivaldi's tiling ([Vivaldi](https://vivaldi.com/blog/resizable-tab-tiling/)) | partial | `src/browser/SplitView.tsx`, `split.ts` | M | Each pane is its own child webview, so 3-up, stacked and 2×2 are layout work. |
| 9 | **Bring your Arc over** | Arc stops 22 December ([9to5Mac](https://9to5mac.com/2026/10/22/arc-browser-gets-a-sunset-date-and-users-have-two-months-to-move-on/)) | yes | `src-tauri/src/browser/import/`, `src/browser/ImportPanel.tsx` | S | Imports Arc spaces, pinned tabs and folders. Add an Arc-only welcome and a one-page "where's my Arc feature" map. |
| 10 | **Peek: links from other apps open small** (Little Arc) | Why people stay on Arc ([PiunikaWeb](https://piunikaweb.com/2026/09/03/why-i-still-use-arc-browser/)) | no | (planned, BROWSER_DELTA #1) | M | A second small window with one child webview; promote to a tab without reloading. |
| 11 | **Dark pages on every site** | Dark Reader ([Chrome Web Store](https://chromewebstore.google.com/detail/dark-reader/eimadpbcbfnmbkopoojfekhnkhdbieeh)) | no | (none) | M | `PreferredColorScheme` for sites with a dark theme; Dark Reader's MIT engine as an injected script for the rest, per site, with an off switch. |
| 12 | **A few chosen extensions** (uBlock Origin Lite, Dark Reader, Bitwarden) | WebView2 extension support ([Microsoft spec](https://github.com/MicrosoftEdge/WebView2Feedback/blob/main/specs/Extensions.md)) | no | (none) | L | Unpacked only; Lens has to draw their button and settings. Needs a product yes (audit §3). |
| 13 | **Video speed on any site** | Video Speed Controller ([Chrome Web Store](https://chrome.google.com/webstore/detail/video-speed-controller/nffaoalbilbmmfgbnbgppjihopabppdk)) | no | (none) | S | `playbackRate` from the page agent; S/D keys and a speed chip in the mini player. Remembered per site. |
| 14 | **Command bar and tab search** | An Arc feature people try to rebuild ([Supercharge](https://www.superchargebrowser.com/library/arc-browser-dead-get-features-in-chrome/)) | partial | `src/browser/nav.ts` (address bar offers "Switch to tab") | S | Grow the address bar into Ctrl+K: tabs, history, bookmarks, actions ("Mute tab", "Side by side with…"). Shortcut only works while the frame has focus until `AcceleratorKeyPressed` lands. |
| 15 | **Cookie banners closed for you** | Brave does it built in ([Brave](https://brave.com/privacy-updates/21-blocking-cookie-notices/)) | no | (none) | M | Cosmetic rules (EasyList Cookie) once #1 lands, plus a "reject all" clicker. Consent-O-Matic's rules are MIT. |
| 16 | **Customisable shortcuts that work while a page has focus** | #2 top Firefox idea ([Mozilla Connect](https://connect.mozilla.org/t5/discussions/mozilla-connect-monthly-recap-top-voted-ideas-for-december-2025/td-p/114952)) | no | `BrowserSurface.tsx` (fixed list) | M | `AcceleratorKeyPressed` first (audit P2), then a keymap page shared with Lens. |
| 17 | **Boosts: restyle or zap parts of a site** | Arc's Boosts ([PiunikaWeb](https://piunikaweb.com/2026/09/03/why-i-still-use-arc-browser/)) | no | (planned 0.7) | M | CSS per site through the page agent; zap = pick an element, save a selector. Undo per site. |
| 18 | **Mini player and video pop-out** | Opera's video popout ([MacRumors](https://macrumors.com/2026/04/22/opera-one-volume-booster-video-popout/)) | yes | `src-tauri/src/browser/auto_pip.rs`, `auto_pip.js` | (done) | Add speed and skip-sponsor buttons to the mini player (#3, #13). |
| 19 | **Per-tab volume and boost** | Opera's volume booster ([MacRumors](https://macrumors.com/2026/04/22/opera-one-volume-booster-video-popout/)) | partial | mute: `browser_tab_mute` (`src/browser/api.ts`) | S | `IsMuted` exists. Volume and boost need a Web Audio gain node injected into the page. |
| 20 | **Sleeping tabs and low memory** | Edge's sleeping tabs ([Microsoft](https://www.microsoft.com/en-us/edge/features)) | yes | `src-tauri/src/browser/host.rs` | (done) | Two-step sleep and memory targets are in audit P3. |
| 21 | **Ask about the page in a side panel** | Chrome's Gemini push ([TechCrunch](https://www.techcrunch.com/2026/01/28/chrome-takes-on-ai-browsers-with-tighter-gemini-integration-agentic-features-for-autonomous-tasks/)) | yes | `src/browser/AiPanel.tsx`, `AgentPanel.tsx` | (done) | The right-hand Lens pane (audit §1). |
| 22 | **Link previews** (Zen's Glance) | Zen's headline feature ([Zen](https://zen-browser.app/welcome/)) | yes | `src/browser/BrowserSurface.tsx` (glance), `page_agent.js` | (done) | Keep. |
| 23 | **Reader view and read aloud** | Edge's accessibility tools ([Microsoft](https://www.microsoft.com/edge/features/accessibility)) | yes | `src/browser/reader.ts`, `BrowserSurface.tsx` (read aloud) | S | Read aloud uses the system voices. Add highlight-as-it-reads and speed. |
| 24 | **Translate the whole page** | A long-running Firefox ask ([Mozilla Connect](https://connect.mozilla.org/t5/discussions/where-s-firefox-going-next-you-tell-us/m-p/100948)) | partial | right-click Translate (`BrowserSurface.tsx`) | M | No built-in translator in WebView2. Translate text nodes in place with the chosen model, local by default; show original on hover. |
| 25 | **Tab groups, folders, tidy and auto-archive** | Opera's Tab Islands ([Opera](https://opera.com/features/tab-islands)) | yes | `src/browser/Sidebar.tsx`, `tabAi.ts`, `Lists.tsx` | (done) | Keep. |
| 26 | **Save tabs for later** (OneTab) and session restore | Firefox ideas thread ([Mozilla Connect](https://connect.mozilla.org/t5/discussions/where-s-firefox-going-next-you-tell-us/m-p/100977)) | yes | `src/browser/api.ts` (reopen closed), `src-tauri/src/browser/store.rs`, archive in `Lists.tsx` | S | Add "Save these tabs as a folder and close them" in one step. |
| 27 | **Private window** | Every browser has one; asked again in r/browsers threads ([Reddit](https://www.reddit.com/r/linuxquestions/comments/1jt0vzs/)) | no | (none) | S | `IsInPrivateModeEnabled`; no history, no state saved, Lens off unless turned on there. |
| 28 | **PDF notes and highlights** | Chrome added PDF markup ([TechCrunch](https://www.techcrunch.com/2026/02/19/as-browser-wars-heat-up-chrome-adds-new-productivity-features/)) | partial | notes in `BrowserSurface.tsx` (work on PDFs) | M | WebView2's PDF viewer has limited ink; Lens PDF as a built-in tab (desktop-browser.md). |
| 29 | **Web panels** (a site pinned in a side panel) | Vivaldi's panels ([Vivaldi](https://vivaldi.com/features/tab-management/)) | no | (none) | M | One more child webview in the left pane. Clashes with "right pane is Lens only", so on the left. |
| 30 | **Full-page screenshot** | A staple in Google's favourite extensions ([Google](https://blog.google/products/chrome/our-favorite-chrome-extensions-of-2025/)) | partial | Magic snip (`src/browser/magicSnip.ts`, `magic_snip.js`) | S | DevTools `Page.captureScreenshot` with `captureBeyondViewport`, saved or sent to the Shelf. |
| 31 | **Clean link copy** (strip tracking bits) | Top Firefox idea ([Mozilla Connect](https://connect.mozilla.org/t5/discussions/mozilla-connect-monthly-recap-top-voted-ideas-for-december-2025/td-p/114952)) | no | (planned, BROWSER_DELTA #14) | S | Pure string work on copy and share. |
| 32 | **Space lock** | Zen and Firefox wish lists ([Reddit](https://www.reddit.com/r/zen_browser/comments/1hf3g6a/zen_features_wish_list/)) | yes | `src/browser/Sidebar.tsx` (Lock this space) | (done) | Keep. |

## Wave 1 (build now)

The five Campton asks plus the gaps that stop people switching, each small enough to finish and
test without a Windows hardware pass blocking it.

1. **Ad blocker, finished** (#1). Cosmetic rules from EasyList through the page agent, a
   YouTube ad skipper, and a list Lens can update weekly with the filter lists. Shield shows what
   was blocked: "Lens blocked 14 trackers and 3 ads on this page."
2. **YouTube bonus buttons** (#3). A small Lens row under the video: speed, loop, copy frame,
   link at this moment, transcript, and two opt-ins: skip sponsors (SponsorBlock data) and show
   dislikes (Return YouTube Dislike data). Both opt-ins appear in the privacy table.
3. **X and Reddit post actions** (#4). On every post: Copy text, Copy as Markdown, Summarise,
   Save video. Thread view gets Copy thread and Summarise thread.
4. **Video downloader** (#5). Save video on plain files right away; streams through the
   person's yt-dlp after the terms notice. Downloads land in the Downloads list with progress.
5. **Transcript downloader** (#6). One click from the video's own bar, language picker, playlist
   to a folder, and caption tracks on other sites.
6. **Video speed on any site** (#13). Speed chip, S/D keys, remembered per site, also in the mini
   player.
7. **Dark pages** (#11). Use the site's own dark theme where it has one; otherwise an injected
   theme, per site, off with one click.
8. **Command bar** (#14). Ctrl+K for tabs, history, bookmarks and actions, built on the address
   bar's suggestions.
9. **Passwords and passkeys** (#2). Password saving per space behind Windows Hello; a clear line
   in setup about passkeys and password manager sites.
10. **Arc welcome** (#9). Arc-only first run and a "where's my Arc feature" page, timed for the
    22 December shutdown.

Also in Wave 1 if time allows: clean link copy (#31), private window (#27), save tabs as a
folder (#26).

Tests: page-agent unit tests for each new row (bun), fixture pages for X, Reddit and YouTube
markup, cosmetic-rule parser tests in Rust, and a privacy test that SponsorBlock and dislike
requests never go out while their switches are off. Done when each is merged with a parity scene
and the privacy table updated.

## Wave 2

- Peek for links from other apps (#10).
- Side by side: 3-up, stacked, 2×2, saved pairs (#8).
- Cookie banners closed for you (#15), on top of Wave 1's cosmetic rules.
- Shortcuts that work while a page has focus, then a keymap page (#16).
- Translate the whole page (#24).
- Per-tab volume and boost (#19).
- Full-page screenshot to the Shelf (#30).
- Read aloud with highlight and speed (#23).

## Later

- Boosts: restyle and zap per site (#17), 0.7 as planned.
- A short list of chosen extensions (#12), once Campton says yes.
- Web panels on the left (#29).
- PDF notes and highlights as Lens PDF (#28).

## Won't do, and why

| Idea | Why not |
|---|---|
| Coupon finder (Honey style) | Honey swapped creators' affiliate links and lost millions of users over it ([9to5Google](https://9to5google.com/2025/01/03/honey-paypal-chrome-extension-lost-users/)). It needs a shopping partner and affiliate money, which is the opposite of no telemetry. |
| Chrome Web Store, open to any extension | WebView2 can't install from the store and has no popup or toolbar support; open extensions also break the safety model. A short chosen list stays possible (Later). |
| Cloud sync of tabs and passwords | Lens is local and sends nothing. Export and import between PCs is fine; a Lens sync server is not. |
| Downloading DRM video (Netflix, Prime, Disney+, Spotify) | Illegal to break in most places, and the stream is encrypted anyway. `mediaSaveAllowed` already refuses it. |
| YouTube downloads on by default | YouTube's terms don't allow it. It stays behind the person's own yt-dlp and the terms notice, off until they turn it on. |
| Grammar checking as a built-in service | WebView2 already spell-checks, and Rewrite in the right-click menu covers the rest with the AI the person picked. A Grammarly clone would send every keystroke somewhere. |
| Crypto wallet and rewards (Brave style) | Not what Lens is for, and it adds money flows near the agent. |

## Gaps filled

- **Privacy table.** Every new outside request (SponsorBlock, Return YouTube Dislike, cosmetic
  and cookie lists) goes through `browser/net.rs`, shows in Settings › Lens Browser › Privacy, and
  is off until the person turns it on, except filter lists, which follow the existing ad blocker
  switch.
- **Agent safety.** New page buttons are Lens's own UI in a closed shadow root, like the
  right-click menu. The agent never presses Save video or Download for you without the approval
  card.
- **Where it's found.** YouTube and post buttons sit on the page; everything else is in the
  command bar and right-click. Settings › Lens Browser gets one "On YouTube, X and Reddit"
  section with each switch.
- **Words.** "Blocked", "trackers and ads", "Save video", "Skip sponsors", "Side by side",
  "Peek". No "downloader" in UI copy; the button says what it does.

## Decisions

- 2026-12-04: list ranked and waves proposed.
- 2026-12-04, Campton: SponsorBlock and Return YouTube Dislike ship as opt-ins, off by default
  (they send the video's id to outside servers).
- 2026-12-04, Campton: YouTube video downloads go through Lens's existing yt-dlp setup and its
  terms notice, off until the person turns them on. Never DRM.
- 2026-12-04, Campton: yes to the short chosen list of extensions: uBlock Origin Lite, Dark Reader
  and Bitwarden (unpacked, loaded with WebView2's extension support; Wave 2).

## Proof

Research only so far. Nothing here was built or run on a real PC.

## Built: widgets on the new tab (2026-12-04)
The new-tab page shows the Dashboard's Widgets lane: the same list Lens keeps for the Dashboard and the desktop widgets, so adding, moving or removing one anywhere changes it everywhere (`lens://widgets-changed`). Fetching stays Lens's job with the same approvals and kill switch. Make it yours › Widgets turns it off (`appearance.newtabWidgets`, on by default). Next: a compact one-row mode, and the tour/info cards in the same column.
