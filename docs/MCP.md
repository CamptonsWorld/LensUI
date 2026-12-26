# Lens as an MCP server

Lens can let AI apps (Claude Desktop and other [Model Context Protocol](https://modelcontextprotocol.io) clients)
see your open windows and make a small set of reversible desktop changes. It is **off by default**:
Control Center › Agents & MCP › "Allow AI apps to connect".

## How it works

```
Claude Desktop ──stdio──▶ lens-ui.exe --mcp-stdio ──loopback TCP + token──▶ running Lens
```

* The AI app launches `lens-ui.exe --mcp-stdio`. With that flag Lens does **not** start the shell; the process
  is a thin bridge that forwards each JSON-RPC line to the running Lens and exits when stdin closes.
* While MCP is switched on, Lens listens on `127.0.0.1` on a random port and writes the port plus a random
  256-bit token to `%APPDATA%\LensUI\mcp-endpoint.json`. Every connection must present the token first.
  Switching MCP off (or quitting) closes the port and deletes the file.
* Each connected app has its own token (see "One token per app" below). The bridge is started with
  `--app <token>` and shows it to Lens; Lens names the connection from the token, not from the name it gives.
* The bridge sends each request once. If Lens takes longer than 90 seconds, or the connection closes after the
  request went out, the app gets JSON-RPC error `-32001` ("… was not sent again …", `data.resent: false`).
  It should check what happened (`get_action_status`, or read the state) before it tries again.
* While the person has **paused agents** (the Lens menu, the banner, `Ctrl+Alt+Pause` or their phone), every tool
  call, reads included, is answered at once with "Paused in Lens by the person. Don't retry until they say so."
  Requests already waiting for an OK stay, and their 10 minutes stop counting. Only the person can resume.
* A desktop tool that changed something Lens can put back ends its text with `Undo id: …`. Pass that id to
  `lens_undo`, or call `lens_undo` with no id for this app's own last change (never another app's).
* If Lens is not running or MCP is off, the bridge still answers (so the AI app doesn't hang): every tool
  returns "Lens isn't running, or its MCP server is switched off".
* Why stdio + loopback instead of only HTTP: stdio is what every MCP client supports for local servers and
  needs no new crates; the loopback hop is plain `std::net` with no async runtime. All protocol logic is in
  `src-tauri/src/win_mcp.rs`.

## Protocol support

* Legacy handshake revisions via `initialize`: 2025-11-25, 2025-06-18, 2025-03-26, 2024-11-05 (an unknown
  requested version gets 2025-11-25).
* Modern stateless revision 2026-07-28: `server/discover`, per-request `_meta` protocol version,
  `UnsupportedProtocolVersionError` (-32022) for unknown versions, `resultType: "complete"` on results.
* Tools only (no resources or prompts). `tools/list` is static and ordered.

## Tools

| Tool | What it does | Runs |
| :--- | :--- | :--- |
| `list_windows` | Open app windows: hwnd, title, app, focused/minimized/maximized | Directly (read-only) |
| `search` | Installed apps and indexed file **names/paths** (never contents) | Directly (read-only) |
| `get_action_status` | Outcome of a queued request | Directly (read-only) |
| `focus_window` | Focus a window Lens itself lists | Directly* |
| `tile_windows` | focus-stack, split, thirds, grid, smart-group | Directly* |
| `apply_theme_pack` | Any built-in or custom theme pack | Directly* |
| `set_volume` | 0–100 | Directly* |
| `set_brightness` | 10–100 | Directly* |
| `toggle_night_light` | On, off, or toggle | Directly* |
| `switch_workspace` | Number, name, next/prev (needs Lens workspaces) | Directly* |
| `run_action` | Plain-language request through Lens' action router | **Always waits for your approval** |
| `lens_studio_open` | Opens Lens Studio, the editor for your whole look, optionally on a part (looks, desktop, dock, windows, chat, icons, colour, motion, share) | Directly (it changes nothing) |
| `lens_studio_draft` | What you have open in Lens Studio and your draft (changes not applied yet) | Directly (read-only) |
| `lens_studio_propose` | Suggests look changes for your Studio draft. They wait on a card: Show me puts them on the preview, and only your Apply changes the desktop. Never custom CSS | As your "This task can" grants allow (Change look) |
| `lens_pet_list` | Your desktop pets (id, name, body, size), which one is adopted, and whether the pet is on and how lively | Directly (read-only) |
| `lens_pet_create` | Designs a desktop pet from a PetSpec (format: the `lens://pet/spec` resource). It lands as a **preview** you keep or discard in Lens; it never replaces your pet | As your "This task can" grants allow (Change settings) |
| `lens_pet_set_level` | How lively the pet is: off, resting, passive, lively, showtime (one undo). Lens still calms it in games, full screen, meetings and Do Not Disturb | As your "This task can" grants allow (Change settings) |
| `lens_pet_say` | Says something to you through your pet: it shows in the pet chat and, as one safe line, in a bubble over the pet | Directly (it changes nothing on your PC) |
| `lens_pet_do` | Asks your pet for one move now (hop onto the Dock, go behind it, climb a window, walk, run, drop from the top, nap, wave, go home) | Directly (read-only) |
| `lens_pet_listen` | Reads what you wrote to connected apps in the pet chat since the app last listened; can wait up to 20 seconds for a new message | Directly (read-only) |
| `lens_pet_status` | Shows what the app is doing through your pet (thinking, working, needs you, done). Lapses 30 seconds after the last one. Only when you switched on Settings › Pets › AI apps may show on your pet | Directly (read-only) |
| `lens_pet_release` | Takes the app's status off your pet now | Directly (read-only) |
| `lens_pet_capabilities` | Lists what a pet understands: states, moves, poses, limits | Directly (read-only) |
| `lens_pet_get` | Reads one of your pets' designs (never its painted picture) | Directly (read-only) |
| `lens_pet_validate` | Checks a pet design without saving anything | Directly (read-only) |

\* With "Ask me before every change" on, these also wait for approval.

Resources: `lens://settings/catalogue`, `lens://theme/current`, `lens://shelf/items` and `lens://pet/spec` (how to
design a Lens desktop pet: the PetSpec fields and art direction, in plain words).

Approvals appear in the MCP card and as a Lens notification. Requests expire after 10 minutes; at most 5 can wait
at once; identical pending requests are merged.

## From a terminal: `lens` (Claude Code, Codex, scripts)

`lens-ui.exe --cli browse read`, `… browse click 12`, `… computer windows`: a command-line client of
this same server for your own coding agent, one client per terminal, using the Lens Control tools
(`lens_browser_tabs/read/screenshot/transcript/navigate/act`, `lens_windows`, `lens_window_action`).
Setup for Claude Code and Codex, the commands, and measured token costs: [AGENT_CLI.md](AGENT_CLI.md).

## Security model

* **Off by default, loopback only, token-gated.** The port binds to 127.0.0.1; a connection without the token
  from the endpoint file is closed before any message is read. The token file is in your user profile, so other
  programs running as you can read it — the same trust level as any app you run.
* **No dangerous capabilities exist.** There is no tool that runs commands or scripts, opens or deletes files,
  closes windows, kills processes, changes accounts or Windows settings beyond volume/brightness/night light.
  `run_action` goes through the same router as Dock search and only after you click Approve.
* **Validated input.** Every argument is type- and range-checked (unknown tools are a protocol error); text is
  stripped of control characters and length-capped; window ids must belong to a window Lens currently lists.
* **Rate-limited.** 40 tool calls per minute per connection, 32 connections at once, 256 KB per message. One app too many is told so instead of "Lens isn't running".
* **Audited.** Each call is logged to `%APPDATA%\LensUI\mcp-audit.jsonl` (client name, tool, short argument
  summary, outcome — no secrets; rotated at 512 KB) and shown in the card.

## Connect Claude Desktop

The card shows a ready-made snippet with the real path. It looks like:

```json
{
  "mcpServers": {
    "lens-ui": {
      "command": "C:\\Program Files\\Lens UI\\lens-ui.exe",
      "args": ["--mcp-stdio", "--app", "<the token Lens made for this app>"]
    }
  }
}
```

## One token per app

Permissions ("This task can", the three presets, site trusts) belong to a token, not to a name.

* Lens makes one token for Claude Desktop, one for Claude Code and one for other AI apps, the first time you
  connect each. Connect writes it into that app's own config (`--app <token>` after `--mcp-stdio`). The
  terminal command (`lens-ui.exe --cli`) reads it from the `LENS_APP_TOKEN` environment variable.
* A connection that shows Claude Desktop's token is Claude Desktop, whatever it calls itself. A connection with
  no token is **an unverified app**: it gets the standard permissions (reading runs, every change asks first),
  nothing you saved applies to it, and the approval card says it is unverified.
* **Connected before this change?** Open Settings › Lens Magic and press **Fix** next to Claude Desktop and
  Claude Code, once. Restart Claude Desktop afterwards. For another AI app, copy the setup from Settings again.
  Your choices for each app carry over the first time it connects with its token.
* Disconnect ends the app's token. A copy of the old config no longer opens anything.
* The limit: a program running as you that reads another app's config file can copy its token. That is the
  same trust level as the endpoint file.

## Windows 11 agent registry (not wired yet)

Windows 11 (build 26220.7262+, pre-release) has an On-device Agent Registry; local servers are added with
`odr.exe mcp add <mcpb-manifest.json>`, and unpackaged apps are expected to ship an MCP bundle (MCPB) manifest
([Microsoft docs](https://learn.microsoft.com/en-nz/windows/ai/mcp/servers/mcp-manual)). Lens does not register
itself yet. A manifest would point its stdio command at `lens-ui.exe` with `--mcp-stdio`; check the MCPB schema
(github.com/anthropics/mcpb) before shipping one — not verified here.

## Known limits

* `apply_theme_pack` is applied by the Dock window (theme packs live in the frontend); if the Dock window isn't
  running the call reports success but nothing changes.
* `search` for apps is a simple name match; the Launcher's fuzzy ranking runs in the frontend.
* Night light is Lens's own, on every screen; Windows' built-in Night light is separate and isn't read. A screen in HDR takes no warmth, and the call says so.
