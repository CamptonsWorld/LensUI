# Audits

2026-12-06. Three read-throughs of Lens, each with its own file: what was fixed in the pass, what
was found and left, what is missing, and what needs a Windows PC to confirm.

| Audit | Fixed in the pass | File |
|---|---|---|
| The desktop shell | 10: the person's taskbar auto-hide kept, a tray peek that lasts, the wallpaper back after Explorer restarts, the sign-in gate clock, the Start Lens card, update status, show desktop order, toasts, the calculator | [`shell.md`](shell.md) |
| Lens Browser | 5: tabs kept off Lens's own addresses, a closed Glance window cleaned up, a sleep race, the store's temp file, the Ctrl Shift L hint | [`browser.md`](browser.md) |
| Lens Magic and AI | 13: a key per phone connection, AI apps can't pose as Lens, approval tokens kept from AI apps, `command.*` grants ask first, MCP fixes, the AI stream cap, the voice ticker | [`ai.md`](ai.md) |

Nothing in these passes ran on a Windows PC. Each file ends with its own "Needs a Windows PC
check" list.

## Missing: the top 10 across all three

Ranked by what a person loses without it, then by cost. Days are agent-days, from the audits.

| # | What | Area | Why first | Days |
|---|---|---|---|---|
| 1 | ~~Per-app identity for AI apps~~ **Done** (see "Security: fixed after the decision") | AI, S1 | Each connected app has its own token; grants follow the token. | done |
| 2 | **Engine crash and hang recovery** in Lens Browser (`ProcessFailed`, auto reload, a plain message) | Browser 1 | A dying browser process takes every tab in the space with no word. | 1 |
| 3 | **A real-PC shell soak in CI** (kill Explorer, kill Lens, hang Lens, unplug a display, change scale, sleep, sign out; then check the taskbar, wallpaper, icons and auto-hide) | Shell 2 | The guardian has unit tests and no end-to-end proof. It would have caught most of the shell fixes. | 4 |
| 4 | **Stop that really stops** an AI answer, with idle timeouts | AI 2 | Stop does nothing while a model loads or thinks; the model keeps the GPU. | 1 to 1.5 |
| 5 | **One "Explorer restarted" signal** every part re-syncs from | Shell 1 | Lens comes back whole after an Explorer crash, with fewer polls. | 2 |
| 6 | **Tabs sleep under memory pressure**, heaviest idle first, suspended before closed | Browser 2 | Memory is where Lens Browser loses to Chrome on a small PC. | 2 |
| 7 | **HTTPS for Lens Mobile**, certificate pinned through the QR code | AI 3, S2 | Closes the plain-HTTP page load; also unlocks the phone's microphone and camera. | 3 to 4 |
| 8 | **Update rollback**: keep the last build, offer "Go back" after two failed starts | Shell 6 | An update can never strand a person. | 3 |
| 9 | **Requests off the UI thread** (native blocking rules) | Browser 3 | The one thing that can make page loads slower than Chrome. | 3 |
| 10 | **Private space** in Lens Browser (throwaway profile, Ctrl+Shift+N) | Browser 5 | Expected of any browser, and cheap with a profile per space. | 1.5 |

Next in line: retry and backoff for AI provider errors (AI 4, 1 day), session restore that
survives a crash (Browser 6, 3 days), i18n through the shell pages and tray menu (Shell 3, 3 days),
the guardian putting desktop icons back (Shell 4, 2 days).

Already done elsewhere: Shell 5 (display changes by event) landed with Wave B's window-state core
(`docs/plans/performance.md`, "Wave B: one window-state core"). The 2 s check stays as a safety
net only.

## Security: needs Campton's decision

Each changes what a person or an AI app sees, or costs something, so each needs a call. Three
were decided ("fix the safe three now") and are in the next section.

| # | What | The choice | Days |
|---|---|---|---|
| AI S2 | Lens Mobile's page loads over plain HTTP. Someone who controls the Wi-Fi during that load can swap the page and then holds the key. | HTTPS with a self-made certificate pinned through the QR code, or a small native app. How much friction on the phone is fine? | 3 to 4 |
| AI S3 | A phone at "Everything" can approve any waiting request, AI apps' included. | Add "Phones may answer approvals", off by default? | 0.5 |
| AI S4 | A saved offline page can still load pictures, styles and fonts from the web when opened, so its owner learns when it was read. | Tighten the saved page's rules (breaks archives whose pictures weren't saved inside), or keep as is and say so. | about 1 (not sized in the audit) |
| Browser 2 | "Check for unsafe sites" may do nothing: the engine starts with SmartScreen switched off. | Turn SmartScreen back on for tabs when the switch is on. Measure the cost per page load on a PC first; if it is high, pick between speed and the check, or change the switch's words. | 0.5 |

Suggested order: AI S3; AI S2 and Browser 2 after a PC measurement; AI S4 last.

## Security: fixed after the decision

Campton's call: fix the safe three now. Details and tests are in [`ai.md`](ai.md) and
[`browser.md`](browser.md).

| # | What changed | What the person does |
|---|---|---|
| Browser 1 | No page but Lens's own can frame Lens (`frame-ancestors 'self'`). Inside a tab, Lens's app answers with an empty 403, and nothing in a tab can run a Lens command. One part is left: a page that guesses the full path can still load a file from `asset.localhost` (wallpapers, plug-in frames, app media). That needs a small wry patch or a PC check of the request hook. | Nothing. |
| AI S5 | The stdio bridge sends each request once. On a 90 s timeout, or when the connection closes after the request went out, the AI app gets a JSON-RPC error that says it was not sent again. It sends again only when the request never left. | Nothing. An AI app may now see an error where it used to wait; the tool no longer runs twice. |
| AI S1 (b) | Each connected app has its own token, written into its config by Connect. Grants are saved under the token, not the name. An app with no token is "An unverified app": standard permissions, asked every time, nothing remembered. Grants saved by name move to the token on the app's first connection. | Open Settings › Lens Magic and press **Fix** (or Connect) for Claude Desktop and Claude Code once, then restart Claude Desktop. Other AI apps: copy the setup from Settings again. Until then they still work, as unverified apps that ask first. |
