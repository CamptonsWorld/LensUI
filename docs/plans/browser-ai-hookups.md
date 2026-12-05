# Lens Browser: use your AI, and let your AI apps use Lens Browser

Status: wave 1 built (not yet tested on a real PC) · Owner: Lens Browser wave 2, ask #15 of the
2026-12-04 video review

## The ask

Campton, video review 2026-12-04 (2:40): Lens Browser should "work with Lens intelligence as well
as allow people to hook in their Claude desktop, ChatGPT and Gemini/Google programs".

Two directions, so two parts:

1. **Use your AI.** Lens answers in the browser with the model the person picks: Lens on this PC,
   Claude, ChatGPT or Gemini, on their own key.
2. **Let your AI apps use Lens Browser.** The AI apps people already have (Claude Desktop first)
   can read the page they have open and work in their tabs, through Lens's MCP server.

## What each app can connect to today (checked 2026-12-05)

Facts move fast here; re-check before changing the copy.

| App | Can it use Lens on this PC? | How | Source |
|---|---|---|---|
| **Claude Desktop** (Windows) | Yes | Local (stdio) MCP servers in `%APPDATA%\Claude\claude_desktop_config.json`, or a Desktop Extension (`.mcpb`) installed in one click. Lens already writes the config entry (`bridge/claude_config.rs`: preview, hash-confirmed write, backup). | [Local MCP servers on Claude Desktop](https://support.claude.com/en/articles/10949351-getting-started-with-local-mcp-servers-on-claude-desktop), [Desktop extensions](https://www.anthropic.com/engineering/desktop-extensions) |
| **Claude Code** | Yes | `claude mcp add --scope user` (Lens's Connect Claude pop-out already does it). | existing `claude_code_connect` |
| **ChatGPT** (web and desktop) | Not directly | ChatGPT connects to **remote** MCP servers only: a public HTTPS endpoint or OpenAI's Secure MCP Tunnel, added at chatgpt.com/plugins. Full MCP is Business and Enterprise/Edu; Pro gets read/fetch only. No stdio, web only. | [Developer mode and full MCP client support](https://help.openai.com/en/articles/12584461-developer-mode-apps-and-full-mcp-client-support-in-chatgpt), [Developer mode guide](https://developers.openai.com/api/docs/guides/developer-mode) |
| **Codex** (OpenAI) | Yes | `codex mcp add lens-ui -- "<lens-ui.exe>" --mcp-stdio` (already in `connectAi.ts`). | existing |
| **Gemini app** (web, Windows app since Sept 2026) | No | Connects to a fixed list of Google-chosen services (Workspace's seven MCP partners, connected apps); no custom or local MCP. | [Workspace: connect to more tools](https://workspaceupdates.googleblog.com/2026/09/connect-to-more-tools-with-gemini-in-Google-Workspace.html), [Gemini app for Windows](https://blog.google/innovation-and-ai/products/gemini-app/the-gemini-app-is-now-available-for-windows/) |
| **Gemini CLI** | Yes | `mcpServers` in `~/.gemini/settings.json` (user) or `.gemini/settings.json` (project); also `gemini mcp add [-s user] <name> <command> [args]`. | [MCP servers with Gemini CLI](https://www.geminicli.com/docs/tools/mcp-server) |

Keys for "Use your AI":

| Row | Endpoint Lens uses | Key | Notes |
|---|---|---|---|
| Lens | Ollama / LM Studio / llama.cpp on this PC (auto-detected) | none | Nothing leaves the PC. |
| Claude | Anthropic Messages API | Anthropic API key (console.anthropic.com) | Billed per use, apart from a Claude plan. A Claude plan can't be used by other apps (Anthropic's policy), which is why the browser row is key-only and Claude Desktop is the plan route. |
| ChatGPT | `https://api.openai.com/v1` (OpenAI preset) | OpenAI API key | Billed apart from a ChatGPT plan. The preset's default `gpt-4o-mini` is deprecated and shuts down 2027-01-14 ([OpenAI deprecations](https://developers.openai.com/api/docs/deprecations)): see Open. |
| Gemini | `https://generativelanguage.googleapis.com/v1beta/openai/` (Gemini preset, OpenAI-compatible; streaming and tools supported) | Google AI Studio key | Free tier. Default model moved from `gemini-2.5-flash` to Google's `gemini-flash-latest` alias so a retired version never breaks it ([OpenAI compatibility](https://ai.google.dev/gemini-api/docs/openai), [latest model](https://ai.google.dev/gemini-api/docs/latest-model)). |

## What Lens already had

- Provider plumbing: `claude` (key, app or Code route), `cloud` presets (OpenAI, Gemini, OpenRouter,
  Groq, Mistral) on OpenAI-compatible endpoints, `local`. Keys in the DPAPI store (`ai/secrets.rs`).
  `AiRequest` already took per-ask `provider`, `cloud_preset` and `model` overrides (Lens Chat agents).
- An MCP server with a tool registry (`win_mcp.rs::tool_defs`) that already includes Lens Control's
  `lens_browser_tabs`, `lens_browser_read`, `lens_browser_screenshot`, `lens_browser_transcript`
  (read-only, capability ReadPages) and `lens_browser_navigate`, `lens_browser_act` (gated:
  client grants, then `browser/gating.rs` on what the live page says, then the approval card;
  sign-ins, passwords and payments blocked over MCP). So no new MCP tool was needed.
- Connect Claude (`ConnectAiSheet.tsx`, `ConnectClaudeCard.tsx`): status, preview and
  hash-confirmed write of Claude Desktop's config.

## Decisions

- **The browser's pick is the browser's.** `BrowserAi.engine` (`""` = follow Lens Magic) becomes
  per-ask overrides in the Ask panel, so picking Gemini in the browser doesn't change the orb.
  Added `AiRequest.claude_via` so a browser Claude ask answers in the page even when Lens Magic
  sends Claude asks to the Claude app.
- **The only global change is the one the ask can't run without**: Lens Magic on, and Local only
  becoming Ask each time for a cloud row. The row says so before the press ("This turns on Lens
  Magic, and Lens asks before it sends a page.").
- **Claude Desktop in two presses**: the first shows the exact entry and the file; the second writes
  it with the previewed file's hash, keeps a backup, and turns on Connections from AI apps.
- **Honest rows for ChatGPT and Gemini**: say what their apps can't do yet, and give the one path
  that works from this PC (Codex, Gemini CLI). Setup text is hidden behind "Set up" so the first
  screen stays calm.
- **Self-contained component** (`src/browser/AiHookups.tsx`, pure logic in `hookups.ts`) rendered
  by `AiPanel`, so it moves into the full-screen Settings as is.
- Copy leads with what the person gets and calls the helper Lens; safety is said once, on this
  screen, as a fact ("Passwords and payments stay yours, and anything that sends or books waits for you.").

## Built (wave 1)

- `src/browser/AiHookups.tsx`, `src/browser/hookups.ts`, `src/browser/hookups.css`.
- `AiPanel.tsx` renders it in place of the old provider list ("Lens Magic settings" button kept);
  "Agent in new tabs" renamed "Lens in new tabs" (voice: no "agent" in copy).
- `AgentPanel.tsx` sends `engineRequest(engine)` on both asks; `BrowserSurface.tsx` passes
  `engine={ai.engine}` (one line).
- Rust: `BrowserAi.engine` (repaired to a known value), `AiRequest.claude_via` override, Gemini
  default model `gemini-flash-latest`; unit tests in `ai/tests.rs` and `browser/tests.rs`.
- Tests: `src/__tests__/browserAiHookups.test.ts`. Parity scene `ai-hookups`.

## Open

- **Windows check**: Connect Claude Desktop end to end (preview, write, restart Claude, Claude
  calls `lens_browser_read` on the open tab); a Gemini key through the OpenAI-compatible endpoint
  with `gemini-flash-latest`; a Claude key ask from the browser while Lens Magic uses the Claude app.
- **OpenAI default model**: `gpt-4o-mini` shuts down 2027-01-14. Pick the replacement once it's
  confirmed in the OpenAI model list and update `cloud.rs` (one constant).
- **The page summary in BrowserSurface** still asks `provider: "local"`; route it through the pick.
- **ChatGPT proper**: would need Lens's connector reachable over HTTPS (Secure MCP Tunnel or a
  relay), which conflicts with local-first. Revisit only if OpenAI ships local MCP in the desktop app.
- **Claude Desktop Extension (`.mcpb`)** for a one-click install without touching the config file.
- **Model picker per row** (e.g. Claude Sonnet vs Opus): today each row uses Lens Magic's model
  for that provider.
- **Gemini app**: revisit when it accepts custom or local MCP.
