# Audit: Lens Magic and AI

Scope: `src-tauri/src/{ai,magic,magic_waves,agentsafe,mission,control,presence,voice,bridge,mobile,shelf,clip}`, `win_mcp.rs`, `agent_cli.rs`, and the pages under `src/{magic,lensmagic,ai,chat,missioncontrol,approval,command,voice,presence}`.

Read end to end for security: `win_mcp.rs`, `mobile/`, `bridge/ipc.rs` and `native_host.rs`, `ai/mod.rs` (runner and approvals), `ai/secrets.rs`, `ai/providers/`, `ai/sse.rs`, `control/{grants,catalogue,engine}.rs`, `commands/ai.rs`, `shelf/archive.rs`, `voice/{capture,converse,winops}.rs`, the approval card. The rest (`magic/`, `magic_waves/`, `clip/`, `presence/`, `mission/` parsers, most pages) was skimmed for the hunt list only, not line by line.

What held up: the approval path (one-time step tokens bound to the exact arguments, checked by the runner right before the tool runs), API keys (DPAPI, never serialised or logged), no shell from model output anywhere (PowerShell and git take text on stdin or as fixed argument lists), Magic and MCP and Lens Mobile all off by default, no telemetry host anywhere in the area, the MCP and bridge sockets (loopback, 256-bit token first, a line protocol a web page can't speak, so no CSRF through localhost).

## SECURITY

Fixed in this pass (details under Fixed):

1. **Lens Mobile reused its cipher key and nonce on every connection.** Someone on the same Wi-Fi who recorded two sessions could read what was typed and, with a little more work, forge commands (keystrokes on the PC).
2. **An AI app could name itself "Lens" (or "internal", "you", "…voice…") and be treated as Lens's own assistant**: looser defaults, and reads of banking pages and private Spaces that outside apps are refused.
3. **`get_action_status` handed the approval token to the AI app**, and let it read requests raised inside Lens.
4. **Phones at the "Media, apps and games" level were sent every waiting approval with its token.**
5. **An AI app could switch on "attach my clipboard / page to every ask" or reroute a command to a cloud AI as a low-risk settings change** (no card on the "trusted with undo" preset).

Needs a decision (not fixed):

- **S1. Grants are keyed by the name an AI app gives itself.** Every MCP client reads the same token from `mcp-endpoint.json`, then says who it is in `clientInfo.name` (and, on the stateless revision, can change it per request). An app that calls itself "Claude Code" gets Claude Code's grants, including "trusted with undo". The fix in this pass only stops it claiming to be Lens. Options: (a) accept it and say on the Connect card that grants are per name, not per program; (b) one token per connected app, minted when the person connects it (the bridge would pass `--client <id>`), and key grants by token; (c) on Windows, look up the peer process of the loopback socket (`GetExtendedTcpTable`) and key grants by executable path. (b) is the clean one, about 2 agent-days.
- **S2. Lens Mobile serves its page over plain HTTP.** Already documented in `mobile/mod.rs`: an attacker who controls the network while the phone loads the page can swap the JavaScript and then holds the key. The session-key fix does not change this. HTTPS with a self-made certificate pinned through the QR code, or a small native wrapper, is the way out. Decision: how much friction on the phone is acceptable.
- **S3. A phone at "Everything" can approve any waiting request, including ones from AI apps.** By design (`docs/MOBILE.md`), but it makes a paired phone as strong as the keyboard. Worth a separate switch ("phones may answer approvals"), default off. 0.5 agent-day.
- **S4. Saved offline pages can still phone home.** `shelf/archive.rs` strips scripts and adds `script-src 'none'`, but the CSP does not stop images, stylesheets, fonts or `<meta http-equiv="refresh">` from reaching the network when the archive is opened, so the page's owner learns when (and from which IP) it was read. The hand-written handler stripper also misses `<img/onerror=…>` (slash instead of a space); the CSP covers that today, so it is defence in depth only. Tightening to `default-src 'none'; img-src data:; style-src 'unsafe-inline'` would break archives whose images weren't inlined, which is why it needs a call.
- **S5. The stdio bridge can run a tool twice.** `run_stdio_bridge` reconnects and resends the same line whenever `forward` returns nothing. A tool that takes longer than the 90 s read timeout (Lens busy, a slow browser read) is sent again and runs a second time. Retry only when the write failed or the socket closed; on a timeout answer with an error. Small, but it changes what the AI app sees, so listed here.

## Fixed

| Where | Bug | Fix | Test |
|---|---|---|---|
| `mobile/seal.rs:40` `session_key`, `mobile/mod.rs:471,536`, `mobile/page/seal.js` `sessionKey`, `mobile/page/mobile.js` `connect` | Frames were sealed with the phone's stored key and counters that restart at 0 on every connection, so (key, nonce) pairs repeated across connections. With ChaCha20-Poly1305 that gives away the XOR of plaintexts and the one-time MAC key. The challenge was only associated data, which does not help. A second "challenge" message inside one connection also reset the phone's counter. | Each connection seals with its own key, made from the stored key, the PC's challenge and a random value the phone sends in the socket address (`n=`). Either side's fresh randomness is enough, so a replayed challenge from a fake PC still gives a new key. The phone takes one challenge per connection. A page left open across the update is told to reload (HTTP 400), and keeps its pairing. | `mobile::seal::tests::each_connection_gets_its_own_key` and `phone_nonce_is_32_hex_digits`; `src/__tests__/mobileSeal.test.ts` (same bytes in JS and Rust); end to end in Chromium against the real server: pair, sealed both ways, reconnect with the remembered key, used code refused. |
| `mobile/mod.rs:658` `admit` | "One code, one phone" had a gap: two connections that picked up the QR key before either finished both got in and both were remembered. | `admit` checks the code is still the waiting one before using it up. | Covered by the end-to-end run (used code refused); the race itself has no unit test. |
| `mobile/mod.rs:1078` `pusher` | The Agents push (waiting requests, their approval tokens, the audit tail) went to every phone, including "Media, apps and games" phones that may not answer them. | Pushed only while the level is Everything. | None (needs the hub; one-line guard). |
| `win_mcp.rs:1145` `wire_client_name` | The handshake name went straight into `client_kind` / `client_of`, where "Lens…", "internal", "you" and "…voice…" mean Lens itself. An outside app with such a name got `internal` defaults (Shelf and page reads without asking) and `external = false` in `control/tools.rs`, which is the check that keeps outside apps off banking pages and private Spaces. | Names that would read as Lens's own assistant or voice become "Other app" at the socket, for both protocol revisions. | `win_mcp::tests::an_outside_app_cannot_take_lens_own_name` |
| `win_mcp.rs:581,627` `status_for_client` | `get_action_status` returned the whole queue record as structured content, token included (the doc comment says AI apps never get it), for any id, including requests raised by Lens's own assistant, the bridge inbox or a Lens App. | Token removed; local requests answer "no request with that id". | `win_mcp::tests::an_ai_app_never_sees_an_approval_token_or_lens_own_requests` |
| `win_mcp.rs:699` `enqueue` | A request was "already waiting" if any pending record had the same text, whoever raised it. A second app (or an app matching the wording of one of Lens's own requests) was handed the other request's id, and its own call was reported with that request's outcome. | Only the same app's own pending request counts as a duplicate. | Same test (same app joins, another app gets its own). |
| `win_mcp.rs:1318` `read_capped_line_into` | The server reads with a 1 s timeout and started a new buffer on every call, so a line still arriving when the timeout hit lost its first half; the rest was then answered with "Parse error". | The partial line is kept across timeouts. | `win_mcp::tests::a_line_split_by_a_read_timeout_is_kept_whole` |
| `win_mcp.rs:1403` | The connection count was decremented after `serve_connection` returned. A panic in a tool skipped it; four panics and no AI app could connect until Lens restarted. | Counted down by a drop guard. | None (needs a panicking host). |
| `control/engine.rs:72` `stricter_children`, `control/catalogue.rs:74` | `command` is written as one map with a Low rule. That let an AI app set `command.autoAttach` (clipboard, page and window attached to every ask) and `command.providers` (which AI answers a command) without a card on "trusted with undo". | Keys of a whole-map setting that have a stricter rule of their own now count; `command.autoAttach` and `command.providers` are Confirm. | `control::tests::what_rides_along_with_an_ask_always_asks_first` |
| `ai/providers/mod.rs:194` `read_stream_lines` | `read_line` read a whole line into memory before the 1 MB cap was checked, so a server that never sent a line break could fill memory. Bytes that weren't UTF-8 ended the answer with "The AI stream was interrupted". | Reads through the buffer and stops at the cap; bad bytes are replaced. | `ai::providers::tests::stream_lines_are_capped_and_tolerant` |
| `voice/mod.rs:1502` `tick_loop` | The voice ticker woke ten times a second for ever, also with voice off (the default). | Once a second while voice is off; unchanged while it is on. Turning voice on can take up to 1 s longer to start its timers. | None (timing only). |
| `win_mcp.rs:1747` | The "An AI app is asking Lens" notification used an em dash (`docs/VOICE_AND_STYLE.md`). | Two sentences. | `bun run lint:voice` (clean; it does not read Rust strings). |
| `tools/site/mobile-demo.js`, `tools/parity/mobile/shoot.mjs` | The two pretend PCs spoke the old sealing and would have sat on "Connecting". | They make the connection key the same way. | `shoot.mjs` run: 11 shots, page shows "Connected". No pixel change. |

No change to how anything looks or moves.

## Found, not fixed

- **Stop does not stop a silent stream** (`ai/providers/mod.rs` `post_stream`). Cancel is only looked at when a line arrives. While a local model loads or thinks, Stop does nothing until the next token or the 300 to 600 s timeout, and the model keeps the GPU. Needs the read on another thread (or an async client) so the socket can be dropped. 1 agent-day.
- **A whole answer must fit in the request timeout.** reqwest's blocking `timeout` covers the full body, so a long local answer is cut at 10 minutes and a long Claude one at 5. Use a connect timeout plus a per-read idle timeout instead.
- **A new HTTP client (and TLS setup) per request** in `HttpTransport::client`. Share one per timeout class; saves tens of milliseconds on every ask.
- **No limit on runs at once** (`commands/ai.rs` `ai_ask`). Each ask is a thread; a paired phone can send 400 messages a second and each `ask` starts one. Cap live runs (8?) and answer "Lens is busy".
- **`ai_ask` thread panic leaks the run id**: `runtime().finish` is not behind a guard, so a panicking provider leaves the id in `live()` (the phone's Agents tab shows it for ever).
- **Lens Mobile, slow headers**: `serve` allows 5 s per read with no overall deadline and no cap on unauthenticated threads, so a device on the LAN can hold many threads open by sending one byte every few seconds. Add a 10 s deadline for the whole head.
- **MCP queue dedup still ignores arguments**: the same app asking twice with the same wording but different arguments gets the first request's id. What is shown is what runs, so it is safe, only confusing for the app.
- **SSE parser has no cap on an event's data lines** (`ai/sse.rs`): a stream of `data:` lines with no blank line grows without bound (each line is capped at 1 MB, the count is not).
- **Wake listening polls the microphone every 10 ms** (`voice/capture.rs`). Event-driven capture (`AUDCLNT_STREAMFLAGS_EVENTCALLBACK`) would wake only when audio is ready. Needs a PC to measure.
- **Em dashes in words people read**, outside what the voice lint sees: `ai/intent.rs:565` (intent summary), `bridge/protocol.rs:444` ("Nothing to … — select text"), `bridge/prompt.rs:45`, `mission/plan.rs:112`, `control/tools.rs:883`. Tests assert on some of these strings, so they were left.
- **`tools/parity/mobile/e2e.mjs` is out of date** (not this change): the page opens on Desk now, so `#pad`, `[data-key]` and `.win` are not where the script looks. It passes up to "paired and connected". A trimmed copy was used for the checks above.
- **Commit trailer**: the common brief names "Claude Opus 5.5"; the session's own attribution says the model is Fable 5.2, which is what the commit carries.

## Missing (ranked)

1. **Per-app identity for MCP clients** (S1). Without it "This task can" grants are advisory between AI apps. 2 agent-days.
2. **Stop that really stops**, plus idle timeouts instead of whole-answer timeouts. The most visible AI rough edge. 1 to 1.5 agent-days.
3. **HTTPS for Lens Mobile** (S2), certificate pinned through the QR code. Also unlocks the phone's microphone and camera. 3 to 4 agent-days.
4. **Retry and backoff for provider errors** (429, 529, dropped connection before the first token), with a plain line while waiting. Today one 429 ends the ask. 1 agent-day.
5. **Offline behaviour stated up front**: with a cloud AI picked and no network, the ask fails after the connect timeout (8 s). Check reachability when Lens Magic opens and offer the local model or the script engine. 1 agent-day.
6. **Fuzz tests for the hand-written parsers** that face other programs: `mobile/ws.rs`, `mobile/proto.rs`, `bridge/protocol.rs`, `win_mcp::handle_line`, `shelf/archive.rs`. `proptest` is already a dev dependency. 1 agent-day.
7. **"Phones may answer approvals" switch** (S3). 0.5 agent-day.
8. **Audit log for approvals answered from a phone** saying which phone. The MCP audit line records "approved" only. 0.5 agent-day.
9. **A limit on what one ask can spend**: `MAX_ROUNDS` caps tool rounds, nothing caps tokens across rounds. Show the running count and stop at a ceiling the person sets. 1 agent-day.

## Needs a Windows PC check

- **Lens Mobile on a real phone**: pair by QR, type, reload the page, lock and unlock the phone (reconnect). Then update Lens with the page still open on the phone: it should say it can't connect until reloaded, and keep its pairing after the reload. iOS Safari and Android Chrome (both have `crypto.getRandomValues` on plain HTTP; worth seeing once).
- **The approval window and focus** (`win_mcp.rs` `pending_changed` calls `show()`): when an AI app asks while you are typing in another app, does "Needs your OK" take the keyboard? If it does, a Space or Enter meant for the other app could land on a focused button. The card does not focus itself, so this should be safe; it needs eyes.
- **Claude Desktop and Claude Code still connect and keep their grants** after the name rule (names with "claude" are untouched). An app whose name contains "voice" or starts with "lens" now shows as "Other app" on the card.
- **Voice**: turn it on in Settings and use push-to-talk within the first second; the HUD should behave as before.
- **Stop during a local model's first load** (Ollama, cold): confirms the "Stop does not stop a silent stream" finding and how long it lasts.
- Nothing here was run on Windows. `cargo check --lib --target x86_64-pc-windows-msvc` passes from Linux.
