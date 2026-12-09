# Lens Browser and Dia: study plan

Status: waves 1–2 built, Fable pass done, in review (not yet tried on a real PC) · Owner thread: "Match Dia browser's features in Lens Browser" (branch `claude/project-thread-ywylye`)

## The ask

Campton, 2026-12-06 00:33 UTC:

> Radically assess the complete feature set of Dia browser and build it out with a Fable pass at the end. You know how we do.

Coordinator's framing (same day): research Dia's full set (chat with tabs, skills, memory, writing help, tab-aware asks), gap-analyse against Lens Browser, build what's missing in Lens's own way, finish with a Fable pass. Lens rules hold: local-first, any model, never telemetry; copy per `docs/VOICE_AND_STYLE.md`; no Dia branding or UI art; Claude only through the sanctioned app/MCP route. Stay out of the areas owned by the open browser threads: PR 81 (video review), layouts/themes/panes, the bottom productivity flyout and AI subscriptions.

## What it's for

Dia's whole pitch is "chat with your tabs": ask across several open pages at once, keep favourite prompts as one-word skills, and steer an answer while it is still coming. Lens Browser already acts on pages better than Dia does (gated agent, approval cards, Agent Space), but its chat answered one page at a time, forgot the conversation between turns, and had a dead attach button. People coming from Arc on 22 December will try Dia and Lens side by side; the chat is where they will compare.

## Research

Full inventory with sources (Dia changelog Mac 1.50–1.60 / Windows 1.0–1.9, PiunikaWeb, TechCrunch, a review blog): `/mnt/project-files/dia-parity/research.md`. Latest Dia seen: Mac 1.60.0 and Windows 1.9.0, 3 Dec 2026.

What matters:

- **Chat with tabs.** Type `@` to add a tab; the open page is included at once. PDFs, images and Office files can be attached.
- **Skills.** Saved instructions run on demand, built-in and custom (Windows 1.2.0, 15 Oct 2026).
- **Queue and steer.** Send more while an answer is running; queued messages can be edited, reordered or sent now.
- **Chat manages tab groups** in plain words (group, rename, collapse, dissolve).
- **Search history and old chats** from chat.
- **Memory is being retired** (Mac 1.50.0 started deleting memory data). Dia's model is hidden and there is no model picker. AI is moving behind a paid plan.
- **Arc carry-overs:** pinned tabs, Peek, link rules, auto picture-in-picture, nested tab groups (8 deep), focus mode, hover previews, custom shortcuts, export tabs to Markdown, Esc closes an empty new tab, daily tab clean-up.
- **Cloud integrations** (Atlassian, Figma, Slack, Notion, Calendar, Morning Brief): all run through Dia's servers.
- **No dedicated writing help** in any source.

## Gap analysis

| Dia | Lens Browser before this plan | Wave |
|---|---|---|
| `@` tabs as chat context | One page only (the open tab) | 1 |
| Open page attached at once | Agent read it per turn; questions went through the agent loop | 1 |
| Conversation memory between turns | Each ask stood alone | 1 |
| Skills, built-in + custom | Six fixed right-click asks | 1 |
| Queue, edit, send now | Steer while a task runs; questions couldn't queue | 1 |
| Search history from chat | History panel only | 1 (`@history`) |
| Chat organises tab groups | Sidebar Tidy / Group by site (fixed rules) | 1 (`/organise`) |
| Memory (retiring) | None, by design | 1, Lens's way: **Notes for Lens** you write yourself, never learned |
| Attach PDFs, images, Office files | `+` button did nothing | 2 (text and Markdown files first; PDF needs a Rust text extractor) |
| Save page as PDF from chat | None | 2 (WebView2 PrintToPdf) |
| Export tabs to Markdown | None | 2 |
| Share an answer as an image or PDF | Copy, Add to Shelf | 2 (Save as Markdown) |
| Search old chats | Chats list, no search | 2 |
| Writing help | Right-click Rewrite (page text only) | 2: write in any text field (Rewrite, Fix, Shorter, Friendlier) and put it back |
| Peek, link rules, auto PiP, pinned tabs, split | Already in Lens | done |
| Focus mode, hover previews, nested folders, custom shortcuts, Ctrl+Tab switcher | Owned by the layouts thread / PR 81 | not here |
| Esc closes an empty new tab, daily clean-up | Not yet | 2 if not taken |
| Cloud integrations, Morning Brief | Out of scope: local-first. Lens's MCP connector already lets Claude Desktop read and work in tabs | never (as cloud) |
| Model picker | Lens has one (Lens, Claude, ChatGPT, Gemini) | Lens is ahead |

## Gaps filled (what Dia doesn't do that Lens must)

- **Every tab is untrusted.** Each mentioned tab is wrapped on its own (`wrapUntrusted`) so text in one page can't pose as the user or as another tab.
- **Sleeping tabs aren't woken behind your back.** A sleeping tab sends its title and address only, and the chip says "asleep".
- **A budget.** Mentioned tabs share the same 60,000-character page budget a single page had, split evenly, so a local model isn't flooded.
- **Notes for Lens, not memory.** Nothing is learned. You add a note (or say "remember that …" and press Keep), you see every note, you delete any. Notes stay in the frame's storage on this PC. No "gets to know you" copy (VOICE §3.2 rule 7).
- **Skills are plain text you own**, kept on this PC, never synced.
- **Tab organising is a plan first.** `/organise` asks the model for folders, shows the plan in the chat, and nothing moves until Make folders (same path as the sidebar's Group by site).
- **Questions answer, tasks act.** A question (or any ask with `@` tabs, a skill or `@history`) gets an answer with the conversation so far. A task still goes to the gated page agent.

## Design

- Composer: chips above the input for the open page and each `@` tab (favicon letter, title, ×). `@` opens a list of this space's tabs plus "History"; `/` opens skills plus "New skill" and "Notes for Lens". Arrow keys, Enter or Tab to pick, Esc to close. Same raised keys and recessed pill input as the rest of the browser (DESIGN §4.2).
- Queue: queued messages sit as small rows above the composer with "Send now" and ×.
- Copy (VOICE §3, §8): empty state "Ask about this page, compare your tabs, or hand Lens a task." Type `@` to add tabs, `/` for skills.

## Waves

**Wave 1: chat with your tabs** ✓ built
- `src/browser/ask/` pure modules, unit-tested: `mentions.ts` (`@` parsing, ranking, context building with per-tab budget), `skills.ts` (built-ins, custom skills, `/` parsing), `notes.ts` (Notes for Lens, "remember" command), `queue.ts`, `route.ts` (question vs task), `organise.ts` (model reply → tab plan).
- `AgentPanel.tsx`: chips, pickers, queue, answer mode with conversation, skills editor, notes sheet, organise plan card.
- `BrowserSurface.tsx`: passes the space's tabs and an apply hook (minimal lines; PR 81 touches this file).
- Done when: unit tests pass, type check clean, voice lint clean, parity screenshot before/after.

**Wave 2: files and export** ✓ built
- Attach text files (paperclip: .txt, .md, .csv, .json, .html, read in the frame, 200,000 characters each, sharing the page budget). `/export` writes this space's tabs as Markdown (No AI). Answers render Markdown (tables added to `src/ai/MarkdownLite.tsx`) and save as Markdown into Downloads (`browser_save_texts`).

**Wave 3: Fable pass** ✓ done (see below)

**Later (not built):** PDFs and images as attachments (needs a Rust text extractor / vision model check), save the page as PDF (WebView2 PrintToPdf), search old chats (Sidebar.tsx, after PR 81 lands), write in any text field and put the result back (page_agent.js + the right-click thread), Esc closes an empty new tab, voice in the composer (the mic is still a placeholder).

## Fable pass (2026-12-06)

Read the whole chat path again after waves 1–2. Fixed in this PR:
- "Send now" could let the stopped answer's late events land in the next one: it now keeps the text written so far as an answer and resets the request before sending.
- A note kept or a "no folders" line rendered as an empty Agent Space run (any `say` makes a run): these lines are now plain Lens lines without Copy/Shelf.
- Answers showed raw Markdown (`**bold**`, pipe tables): they now render with MarkdownLite, links open in a new tab.
- The hidden file input showed as "Choose Files" because `.lb-compose input { all: unset }` beat the `hidden` attribute.
- Tab marks used the site's first letter ("D" for dashboard.stripe…); they now use the tab's name, like the left pane.
- The empty state's safety paragraph moved out (VOICE §3.2 rule 3: said once, on the approval card); it now says what you can do.
- The `/` list showed only 8 of 11 rows; it is taller now.

Suggestions (ranked):
1. **Search old chats** in the left pane's Chats (Dia has it; small once PR 81 merges).
2. **PDF attachments** via a small Rust extractor (pdf-extract crate, MIT/Apache) so contracts and receipts work offline.
3. **Save page as PDF** with WebView2 PrintToPdf (also unblocks Ctrl+P).
4. **Write anywhere:** right-click in a text field › Rewrite / Fix / Shorter, and Lens puts the result back (a gated `type` action on the focused field).
5. **Skill sharing** through the Lens store as plain text files, once plugins wave 3 (signed registry) lands.
6. **Per-skill model**, so a quick local model handles Summarise and a cloud one handles Compare.
7. **Chat-driven tab actions beyond folders** (close, pin, sleep by description), each as a plan with Apply, reusing `TabProposal`.

## Chat tab and redesign (2026-12-07)

Campton, verbatim (04:34 UTC): "radically design upgrade this remove the dot matrix styling and prefer our cosmic glassmorphic here with our stylized chat in box and left side typical a/i chat sorting area for the chats and any brain hookup if not hiookuped menu opnboarding slides fullsccreen minimal easy information"

Campton (04:35): "openig a chat with lens breaks the browser cant go other spaces or swap tabs have the chat be a tab like any other browser tabm, have docs work this way too"

Campton (04:44): "chat with lens should take to a new tab but the screen then shifts into a mode like chat gpt where its the chatbar and the talking a.i etc as if its a new tab, and the 'apps' should be our built in docs and other relevent things as the productivity case" (the + menu's apps list is the layouts thread's, PR 109).

**What was wrong.** The chat was an overlay over the page (`chatView`). Space switches never cleared it and the tab row's click didn't either, so the chat stayed on top while the page under it changed.

**Built.**
- `src/browser/lensTabModel.ts`: Lens tabs `{id, kind: "chat" | "doc", ref, spaceId}` with one tab in front per space (`front`), kept in the frame's storage (`lens.browser.lensTabs.v1`), no page view. Any change of the open page tab in the same space puts the page in front; a space switch shows that space's own front. `chatView` is now derived from the front tab, so every old `setChatView` call keeps working.
- `LensTabs.tsx`: the rows in the tab row (`TabStrip lensTabs`) and the pane (`Sidebar lensTabs`), Lens mark, × and middle-click close.
- `ChatPage.tsx` + `chatPage.css`: SpaceField stars, glass panels (wash, hairline, lit top edge, no blur), chat list grouped by `chatGroups()`, a brain pill, the hello with skill starts, and AskComposer `boxed` (chips, words and keys in one panel; "This task can" with the keys, switches opening above).
- `brain.ts` + slides: `brainOf(status, engine, keys)` decides whether an AI can answer (Offline commands can't). When none can: Chat with Lens, Who answers?, connect (key or Ollama), You're set.
- Docs: hook ready (`openLensTab(st, "doc", id, space)`); wired when PR 83 lands, whichever merges second.

**Screens.** `/mnt/project-files/dia-parity/chat-tab/` (0 before, 1 chat tab, 2–3 slides, 4 light, 5 answer).

## Round 2: projects, files, coding, setup (2026-12-07)

Campton, verbatim (18:39 UTC): "make this text white not grey, show what foldered projects look like, add coding capabilities and linking with anyones model or subscription easy setup prompts slide screens, first screen intro to this area"

Campton (18:40): "when this is the preview hover effect, make where the mouse lands the keep pane open button, budging the profile dropdown until clicked, then returning the pane icon to its original seat"

Campton (18:41): "in this area show relevant other options like 'files' or media uploads with the note that it is local only never sent to server unless requested for by their own model and capabilities,"

**Built.**
- Chat names in the list are white (`--lens-fg-strong`); group labels stay secondary.
- Projects: `chats.ts` `ChatProject` (`lens.browser.chatProjects.v1`), `fileChat`, `addProject`, `removeProject`. Folder rows above the dated groups, a + for a new chat in a project, Move to project on each chat row. Removing a project returns its chats to the dated list.
- Files: `chatFiles.ts` (`lens.browser.chatFiles.v1`, 40 files, 1.5M characters). A Files row under the search opens the list with the note "Files stay on this PC. A file only leaves it when you send an ask with it, and only to the AI you picked." Clicking a file adds it to the next ask; files attached with the paperclip join the list. Text and code only for now; images and other media are a later wave (they need a model that reads images).
- Coding: code files attach (`CODE_EXT`), /code, /fix and /review skills, and a Save key on every code block (`codeFile`). Kinds Windows runs on a double-click (.js, .bat, .cmd, .ps1, .vbs, .sh) save as .txt; the Rust `write_texts` allow-list enforces it.
- Setup: a first-visit intro ("Welcome to Lens chat", four cards), then How should Lens answer? with three paths: On this PC (Ollama), With a key (Claude, ChatGPT, Gemini, OpenRouter, Groq, Mistral), With your plan (Claude Desktop through Lens's connector; ChatGPT and Gemini plans open their own site in a tab). Lens never signs in to a Claude or Gemini plan itself (their terms forbid it).
- Hover preview: while the pane peeks, Keep the pane open sits first in the top row where the pointer lands; the profile moves right. Once kept open, the hide key returns to the right end.

**Screens.** `/mnt/project-files/dia-parity/chat-tab/round2/`.

## Decisions

- 2026-12-06: Notes for Lens replace Dia's memory; nothing is learned automatically (Campton's standing rule: learning from the user is not the core).
- 2026-12-06: No cloud integrations. Claude Desktop and other MCP apps already reach Lens tabs through Lens's connector.

## Proof

- Unit tests: `src/__tests__/browserAsk.test.ts` (21 tests: parsing, ranking, budget, untrusted wrapping, skills, notes, routing, queue, organise parsing, files, export, Markdown tables).
- Type check clean, voice lint clean, all `src/__tests__` pass.
- Screenshots (parity harness, `?ask=1` mock answers): `/mnt/project-files/dia-parity/shots/`.
- Not yet tried on a real PC: reading other tabs through WebView2, History search, Downloads save, file picker.

## Message options (2026-12-09)

Campton, verbatim (00:55 UTC): "in lens chat in the browser add underneath optons to the messages" and "with this spacing, no thumbs u p or down or redo though, our own" (with a picture of another chat app's row: thumbs up, thumbs down, redo, copy, more).

**Built.** One row of 16 px outline icons on a 32 px step under each message (`.lb-reply-actions`, ask.css), the first icon lined up with the words. No thumbs and no redo: Lens has nothing to send a rating to, and Retry is gone from the row.
- Under Lens's reply, always shown: Copy, Read aloud (when the player is there), Add to Shelf, More. More opens a menu (up when the reply sits low): Copy as plain text (`plainOf`), Ask about this (puts “About ‘first words…’:” in the chat box, `quoteOf`), Save to Downloads (.md).
- Under your own message, shown when you point at it or tab to it: Copy and Edit in the chat box (the words go back in the box to change and send again).
- AskComposer takes `fill {seq, text}` for both. `plainOf`/`quoteOf` in `ask/export.ts`, tested in browserAsk.test.ts.
