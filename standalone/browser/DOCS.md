# Lens Browser: how it works

The bottom doc. [README.md](README.md) says what Lens Browser is; this says how it's built, where each piece lives, and how it plugs into the rest of Lens. Written for builders and for AI agents working on the code.

## Shape

```
Lens Browser window ("browser")                    one native window
 ├─ browser-ui   React webview                     left pane · top bar · settings · approval card
 └─ tab-<id>     one WebView2 child per live tab    the page, placed over the content area
```

- **Pages get no IPC.** Tab webviews have no Tauri capability (`src-tauri/capabilities/browser.json` grants only `browser-ui`). Lens reaches a page only by calling the page agent injected at start (`src-tauri/src/browser/page_agent.js`). Lens pulls; the page never pushes.
- **Spaces are profiles.** Each space has its own WebView2 user-data folder under `%APPDATA%\LensUI\browser\profiles\space-<id>\`.
- **Sleeping tabs.** Every 30 s the host closes the webviews of tabs that should sleep and keeps URL, title, zoom and scroll.
- **Files.** `state.json` and `history.json`, written atomically. An unreadable file is moved aside, never overwritten.

The full design, honest limits and memory targets are in [`docs/LENS_BROWSER.md`](docs/LENS_BROWSER.md).

## Map of the code

### Window (`src/browser/`)

| File | Job |
|---|---|
| `BrowserSurface.tsx` | The window: tab strip, left pane, page area, side panels |
| `Sidebar.tsx`, `TabStrip.tsx`, `Lists.tsx` | Spaces, vertical tabs, folders, bookmarks |
| `BrowserSetup.tsx`, `setupFlow.ts` | The full-screen first run |
| `CustomisePanel.tsx`, `themes.ts`, `accentLook.ts`, `frameLook.css` | Looks (Obsidian and the rest), accent, frame |
| `AiPanel.tsx`, `tabAi.ts`, `chats.ts`, `TranscriptPanel.tsx`, `reader.ts` | Ask Lens about a page, transcripts, reader view |
| `AgentPanel.tsx`, `agent.ts`, `ApprovalCard.tsx`, `approvalShape.ts`, `guard.ts` | Lens doing a task on the page, and the card that waits for you |
| `SplitView.tsx`, `split.ts` | Two tabs side by side |
| `SitePermissions.tsx`, `siteActions.ts`, `linkRules.ts` | Per-site permissions and link rules |
| `ImportPanel.tsx` | Import from Chrome, Edge and Firefox |
| `StoreBoundary.tsx` | The seam to the Lens Apps store pane (see "Seams") |
| `api.ts`, `model.ts`, `nav.ts` | Calls into the Rust host and the shared tab model |

### Host (`src-tauri/src/browser/`)

| File | Job |
|---|---|
| `host.rs` | Creates the window and the tab webviews, places and sleeps them |
| `model.rs`, `store.rs`, `titles.rs`, `icons.rs` | Tabs, spaces, history, titles and favicons |
| `import/` | Bookmarks and history from other browsers |
| `media_dl.rs` | Video downloads (off until you turn them on) |
| `filter.rs`, `blocklist/`, `net.rs` | Content blocking: EasyList/EasyPrivacy matcher and element hiding |
| `permissions.rs`, `gating.rs` | Site permissions and what the page agent may do |
| `agent_control.rs`, `page_agent.js` | Lens working on the page, hardened against hostile pages |
| `auto_pip.rs`, `auto_pip.js` | The mini player on tab switch |
| `default_browser.rs` | Registers Lens Browser so you can pick it as your default in Windows |

## Seams: where the browser meets the rest of Lens

The browser imports a few things that belong to all of Lens. They are copied into this repo exactly, so nothing dangles, but they are Lens's to change:

| Seam | From | Why the browser needs it |
|---|---|---|
| Buttons, motion, toasts | `src/ui/`, `src/components/` | The shared look and the open/close motion |
| Themes and accent | `src/themes/`, `src/style/` | Light/dark, the person's accent |
| Approval card | `src/approval/`, `src/agentsafe/` | One card for every place Lens waits for you |
| Lens Magic | `src/ai/`, `src/lensmagic/`, `src/presence/` | The AI the person picked, the Lens orb, Agent Space |
| Store pane | `src/store/`, `src/apps/`, `src/plugins/` | Lens Apps opens inside the browser's left pane |
| Rust core | `src-tauri/src/{media,bridge,snip,clip,failsafe,...}` | Downloads, the bridge to the extension, Magic snip, crash safety |

`MIRROR.json` lists every carried file and the Rust modules the host reaches. The Rust host is part of Lens's single crate today, so the copy here reads correctly but doesn't build on its own yet. Turning these seams into a small shared kit and a host that opens only the browser is wave 3 of the [standalone repos plan](https://github.com/CamptonsWorld/LensUI/blob/main/docs/plans/standalone-repos.md).

## Tests

The browser's tests live in Lens (`src/__tests__/browser*`, the Windows e2e job and the vs-Chrome head-to-head in `docs/BENCHMARKS.md`). They run on every Lens change before this repo is rebuilt.

## For AI agents

Work in [Lens](https://github.com/CamptonsWorld/LensUI), not here. Read its `AGENTS.md` (the safety contract), `DESIGN.md` and `docs/VOICE_AND_STYLE.md` (§8 covers Lens Browser) before changing a screen. `LENS_FOR_AGENTS.md` describes everything Lens does.
