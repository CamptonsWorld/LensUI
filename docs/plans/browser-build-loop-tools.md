# Build loop tools for coding agents: study plan

Status: **building wave 1** (branch `claude/browser-build-loop-tools`) · Owner thread: Lens Browser as the home for Claude Code and other coding agents

## The ask

Campton, 2026-12-08: "Let's also make sure that our built-in agentic wrapper in our browser works flawlessly with Claude Code and its app and website creation abilities, or really any program in this dual split window schema, editing locally on the computer with our fully built out website features."

## What it's for

Someone asks Claude Code (or Codex, or any agent) to build or fix a website in a folder on their PC. The agent edits the files with its own tools, then needs to see the result: load the page again, find out whether it threw an error, and put it next to the thing it is matching (the design, the old site, the docs). Before this, an agent connected to Lens could open and read a page but not reload it, could not see the console at all, and could not use split view, so it had to ask the person to look.

## Research

- **Claude in Chrome and the Claude desktop browser** offer `read_console_messages` (filtered, with a pattern), `navigate` and screenshots. The console read is the step agents lean on most after an edit.
- **Playwright MCP and Chrome DevTools MCP** expose `browser_console_messages`, reload and tabs. They capture through the DevTools protocol (`Runtime.consoleAPICalled`, `Runtime.exceptionThrown`), so the call site in DevTools stays right.
- **Cursor and Windsurf previews** put the running app beside the editor and feed console errors back to the agent.
- **Lens already had**: `lens_browser_navigate`, `lens_browser_read`, `lens_browser_screenshot`, `lens_browser_act`; split view up to four tabs (`browser_split`, docs/plans/tab-tools.md); hard reload over the DevTools protocol (`commands::browser::hard_reload`); a page agent injected before page scripts.

## Gaps filled

- **Reload** waits up to 10 s for the new document to finish loading (the page agent gives each document an id), so a console read right after sees the fresh page. It reports `loaded: false` when the page took longer.
- **Console** is a ring of 200 lines per page, each cut to 1,000 characters; values are shown one level deep (10 keys or items) so logging a big object costs next to nothing. A call returns 50 lines by default (1–200), `level: errors` for errors only, and at most 40,000 characters, keeping the newest. Uncaught errors, unhandled promise rejections and resources that failed to load (images, scripts, styles) are included.
- **Console text is untrusted**: it goes through the agent-safety scan and is wrapped like page text (`browser_untrusted`). Banking pages and private Spaces come back as "can't access", as for a read.
- **Split** takes the same address rules as navigate (no `file:`, `data:`, `javascript:`, `about:`, browser pages), then Lens Browser's own `open_tab` check (http and https only). The new tab opens right after the one it sits beside, in the same Space, and the original tab stays active.
- **Tiers**: reload and split are `browse` (low risk, reversible, not read-only, so a confirm-all person still sees the card); console is `read_pages` and read-only. All three are No AI.
- **No shell, no files**: none of these runs a command or reads or writes a file. The agent edits files with its own tools.
- **Rate limits and audit**: the same as every tool (40 calls a minute, one `mcp-audit.jsonl` line per call).
- **Localhost**: `http://localhost:5173` and the like open as they type them; the reload goes to the same address.

## Design

No new screens. Split view looks as it does when a person picks "Open link in split view". The approval card, when it shows, reads "Reload the page on <site>" or "Open localhost:5173 beside the page".

## Waves

- **Wave 1 (this branch)**: `lens_browser_reload`, `lens_browser_console`, `lens_browser_split`, `lens browse reload|console|split`; tests in `src-tauri/src/control/tests.rs`, `agent_cli.rs`, `control/safety.rs` and `src/__tests__/browserBuildLoop.test.ts`.
- **Wave 2**: capture through the DevTools protocol on Windows (`Runtime.consoleAPICalled`, `Runtime.exceptionThrown`, `Log.entryAdded` for network errors), so DevTools keeps the right call site and failed `fetch` calls show; keep the page hook as the fallback.
- **Wave 3**: a "dev server" helper: Lens notices a localhost tab and offers Reload on save and a small console strip for the person, sharing this buffer.

## Decisions

- 2026-12-08: console capture lives in the page agent (one script, already injected before page scripts) rather than the DevTools protocol, so it works now and is testable on any OS. Known cost: DevTools shows Lens's wrapper as the source line of `console.*` calls. **Open**: move to the DevTools protocol in wave 2.
- 2026-12-08: the field for split is `input`, the same as `lens_browser_navigate`, so searches work too.

## Proof

- `cargo test --lib` in `src-tauri` (Linux): parsing, gating, needs, the MCP tool list, the console text cap, the CLI mapping.
- `bun test src/__tests__/browserBuildLoop.test.ts`: the page agent's ring buffer, error capture, shallow values, re-entrancy.
- Not yet checked on a real PC: the reload wait against a live dev server, hard reload over WebView2, split layout with a localhost page.
