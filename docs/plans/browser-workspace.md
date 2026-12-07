# Lens Browser as a workspace: the "+" flyout, Lens docs, your own AI, Lens accounts

Study plan and hand-off for Campton's 2026-12-06 ask: a flyout at the foot of the left pane that
turns Lens Browser into an all-round productivity hub (docs and more, rivalling Notion), talking to
Lens through people's own Google or Claude plans, Lens accounts and profiles that unify chat and
apps, Lens Browser pinned on fresh installs, and panes you can size.

Branch `claude/project-thread-mjo9pk`. Code: `src/browser/workspace.ts` (pure, tested),
`CreateFlyout.tsx`, `DocView.tsx`, `docAi.ts`, `workspace.css` (the pane edge is the shared `PaneGrip` from the layouts work); wiring in `Sidebar.tsx` and
`BrowserSurface.tsx`. Test: `src/__tests__/browserWorkspace.test.ts`. Screenshots: parity scenes
`make`, `doc`, `doc-empty` (`tools/parity/browser/shoot.mjs`).

## 1. Where it stands (hand-off)

| Wave | What | State |
| --- | --- | --- |
| 1 | "+" key in the pane's foot (turns into a close key): New tab, New doc (Ctrl Alt N), New task list, New folder, New space; Ask anything with Lens / Claude app / Claude on the web / Gemini; recent docs | Built, PR open |
| 1 | Lens docs: blocks (text, 3 headings, task, bullets, numbers, quote, callout, code, divider), "/" menu, Markdown shortcuts, Enter/Backspace rules, copy as Markdown, full width, ask Lens about a doc, saved on this PC (localStorage `lens.browser.docs`) | Built, PR open |
| 1b | Docs look like the documents people know (Campton 2026-12-06): slim toolbar tight to the frame (text style, task, lists, quote, callout, code, divider, @, Ask Claude, Write with Lens, zoom, outline, copy, delete, close); a page centred on a canvas (816 px at 100%, drag either edge 560–1200, zoom 75–150%); headings outline beside the page when there's room; "@" mentions docs, tabs and dates (mentioned docs/tabs show as chips under the text, click to open); "/" offers Ask Claude first, then Write with Lens (streams Markdown back as real blocks), then block kinds | Built, PR 83 |
| 1 | Drag the left pane's edge to size it (live, saved on release; arrows/Shift arrows; double-click resets); range now 200–440 px | Built, PR open |
| 1 | Lens Browser pinned to the Dock on fresh installs | Already true (`config.rs` default pins, `browser_pin()` first; an ordinary pin you can unpin). Test added so it stays true |
| 2 | Docs list in the pane (a DOCS section under Chats), search docs from Search anything, drag a doc into a folder, doc icons/covers | Planned |
| 2 | Docs move from localStorage to files on disk (`%APPDATA%\LensUI\docs\*.json` via a Rust command) so they survive a WebView reset and can sync | Planned |
| 3 | More things "+" makes: Board (a canvas for images, links and notes), Table (a simple database view), Clip (save a page's selection into a doc) | Planned |
| 3 | Size every pane: Settings' section list, the doc's column (drag its edges), Lens chat's column, split view (already). Coordinate with the "every browser layout" thread, which owns layouts and panes | Planned |
| 4 | Lens accounts (§6) | Plan only |

## 2. Research: the best tools, looks and UX

Read for ideas only; nothing copied, no other product's names or branding.

- **Notion-style block editors (open source):** BlockNote (Tiptap/ProseMirror, Notion-like blocks
  out of the box, MPL), Tiptap (headless, MIT core), AFFiNE (docs + whiteboard in one, the "edgeless"
  idea), AppFlowy (Flutter, local-first), Anytype (local-first, encrypted, own identity keys).
  Common wins: "/" to insert, Markdown shortcuts, drag handles, one block kind per line, a
  calm wide-margin reading column, everything local first.
  Choice for Lens: wave 1 is our own tiny block model (no new dependency, ~400 lines, tested). If docs
  grow into rich text (bold, links inline, tables), adopt **Tiptap core** (MIT, headless so it wears
  Lens's look) rather than a styled kit. Keep our block JSON as the stored format.
- **storytold's ArtCraft** (github.com/storytold/artcraft, "the IDE for artists"): crafting over
  prompting, 2D/3D composition, layers, pick-your-model. Already in the Lens Store's ArtCraft suite
  with WordCraft, DeckCraft and GridCraft (credit storytold). Lesson for Lens: the Board in wave 3 should
  be a composition surface (drag images, cut-outs, notes) and hand off to ArtCraft for generation,
  not grow its own image models. WordCraft is the long-writing companion: a doc's "Open in WordCraft"
  is a wave 3 hand-off.
- **Browser sidebars with a "+" menu:** the reference Campton sent shows a make-menu above the pane's
  foot with the first row highlighted and shortcuts on the right. Lens's version uses Lens words
  (doc, task list, folder, space) and adds the ask box, which no browser menu has.

## 2b. AI in the page, Claude first

Campton prefers Claude because it hooks up most easily. In a doc, "Ask Claude" (toolbar and "/") opens
Claude's own app with the ask and the doc as Markdown typed in (`docAi.ts` `askClaudeApp`, Lens Magic's
`claude_via: "app"` hand-off; falls back to claude.ai in a tab). "Write with Lens" streams an answer into
the page through `ai_ask` on the browser's AI pick (`engineRequest`), so a Claude API key, ChatGPT,
Gemini key or a local model all work, and the answer lands as headings, lists and tasks. The "+" Ask
box lists Claude first too. Across Lens, the same hand-off is what Lens Magic already uses.
Wave 2: rich inline text (bold, links, real mention chips) via Tiptap core; Claude reaches docs through
the Lens MCP connector (read/append a doc) so an answer in the Claude app can land back in the page.

## 3. What "+" makes, and why these

Tab, doc, task list, folder, space are the five things people make every day in a browser workspace.
The ask box sits in the same flyout so "make something" and "ask for something" are one key. Recent
docs close the loop until the pane gets its own DOCS section (wave 2).

## 4. Sizing panes

The pane's edge sets `--lb-side` on the root while dragging; the page's ResizeObserver moves the tab
webview live, and the width saves once on release (one settings write, not one per pixel). Keys:
←/→ 8 px, Shift 32 px, Home/End min/max. Double-click: default (272). The Customise slider uses the
same range. Next panes to size: §1 wave 3.

## 5. Talking to Lens with your own AI plan

What each company allows (checked 2026-12-06):

- **Anthropic / Claude:** third-party apps must not offer Claude.ai sign-in or route requests through
  Free/Pro/Max credentials (code.claude.com/docs/en/legal-and-compliance). Settled Lens policy
  (PR 265). So "Claude app" uses Lens Magic's `claude_via: "app"` hand-off (opens Claude for Windows
  with the question typed, never sent for you; Claude then uses Lens through the Lens connector), and
  "Claude on the web" opens `claude.ai/new?q=` in a Lens Browser tab where you are signed in yourself.
  If the app hand-off fails, the web route opens instead.
- **Google / Gemini:** the Gemini CLI terms say third-party software reaching Gemini through Gemini
  plan sign-in (OAuth) breaks the terms and can get the account suspended; Google's Antigravity terms
  (§6, reported 2 Dec 2026) ban using plan OAuth tokens outside Google's own runtime, and allow MCP
  servers as extensions. So Lens never signs in to a Gemini plan. "Gemini" opens
  `gemini.google.com/app` in a tab, signed in as you, with the question copied (the site takes no typed
  ask in its link). Gemini on a Google AI Studio key stays in Settings › Lens Magic, as today.
  Later (wave 3): a Lens MCP server listing for Gemini CLI/Antigravity, so Google's own tools can use
  Lens the way Claude does, which the terms allow.
- **Lens:** answers in a new Lens chat in the middle, with whatever Lens Magic uses (local model by
  default).

## 6. Lens accounts and profiles (plan, wave 4)

The full design now lives in its own thread and plan: `docs/plans/lens-accounts.md` (Lens ID, PR 82).
That plan wins where the two differ; this section is what the browser needs from it.

Goal: one "you" across Lens chat, Lens apps, TribeCode and the browser, made on your PC first, put
online only if you want.

- **Made locally:** on first run Lens makes an Ed25519 key pair (Windows DPAPI-sealed private key in
  Lens's existing sealed store). Your Lens ID is the public key's short fingerprint
  (`lens:7Q4M-K2XD-…`). Profile = name, picture, colour, signed with the key. No server, no email.
- **Easy to take online:** two doors, both optional.
  1. *Drag and drop:* Settings › You shows your profile card; drag it out to a file (`you.lensid`,
     public parts only) or onto a site/app that accepts it.
  2. *Lens Browser does it for you:* when a Lens site (lensdesktop.com, Lens Mobile, TribeCode) asks
     "who are you?", Lens Browser answers with a signed challenge (like a passkey, but your own key).
     One OK, no password.
- **Unify chat and apps:** Lens Chat, TribeCode tribes and Lens Relay address people by Lens ID; the
  store remembers what you installed against it; a second PC joins by scanning a QR code from the
  first (key copied over the existing Lens Mobile pairing channel, end to end).
- **Never:** telemetry, a Lens-run password database, or selling the profile. Recovery is a printed
  recovery phrase (or a second device), stated up front.
- Open questions for Campton: recovery phrase vs second device as the default; whether Lens IDs show
  in TribeCode's people list from day one.

## 7. Dashboard vs Lens Browser

Settled by Campton on 2026-12-06: the orb's left click now opens Lens Browser as Lens's core thing;
the widget center lives on inside the new design. That switch belongs to the Dashboard thread; this
plan only makes the browser worth landing in (docs, tasks, ask box).

## 8. Checks

- `bun test src/__tests__/browserWorkspace.test.ts` (14 tests).
- `node tools/parity/browser/build.mjs && PARITY_SCENES=sidebar,make,doc,doc-empty node tools/parity/browser/shoot.mjs`.
- Not tried on a real PC yet: the live drag (tab webview following the edge) and the Claude app hand-off.
