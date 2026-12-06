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
| 1 | **Per-app identity for AI apps** (one token per connected app, grants keyed by it) | AI, S1 | Today a grant follows the name an app gives itself, so "This task can" is advisory between AI apps. | 2 |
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

None of these is fixed. Each changes what a person or an AI app sees, or costs something, so
each needs a call.

| # | What | The choice | Days |
|---|---|---|---|
| AI S1 | Grants follow the name an AI app gives itself. An app that says it is "Claude Code" gets Claude Code's grants. (It can no longer say it is Lens.) | (a) Accept, and say on the Connect card that grants are per name. (b) One token per connected app, grants keyed by token: the clean one. (c) Key grants by the program's path on Windows. | (b) 2 |
| AI S2 | Lens Mobile's page loads over plain HTTP. Someone who controls the Wi-Fi during that load can swap the page and then holds the key. | HTTPS with a self-made certificate pinned through the QR code, or a small native app. How much friction on the phone is fine? | 3 to 4 |
| AI S3 | A phone at "Everything" can approve any waiting request, AI apps' included. | Add "Phones may answer approvals", off by default? | 0.5 |
| AI S4 | A saved offline page can still load pictures, styles and fonts from the web when opened, so its owner learns when it was read. | Tighten the saved page's rules (breaks archives whose pictures weren't saved inside), or keep as is and say so. | about 1 (not sized in the audit) |
| AI S5 | The stdio bridge resends a tool call after a 90 s timeout, so a slow tool can run twice. | Answer with an error on a timeout and retry only when the connection dropped. Changes what the AI app sees. | about 0.5 (the audit says small) |
| Browser 1 | A web page can still frame or fetch Lens's own app (`tauri.localhost`, `asset.localhost`) inside itself. Framed, Lens's pages run with every command (clickjacking). | Add `frame-ancestors 'self'` to the CSP in `tauri.conf.json` (small, needs a PC check that no Lens page frames another), then refuse Lens's own hosts for tab webviews (needs a small wry/Tauri patch or a check of the calling page in the commands that matter). | 1 plus a PC check |
| Browser 2 | "Check for unsafe sites" may do nothing: the engine starts with SmartScreen switched off. | Turn SmartScreen back on for tabs when the switch is on. Measure the cost per page load on a PC first; if it is high, pick between speed and the check, or change the switch's words. | 0.5 |

Suggested order: Browser 1 (`frame-ancestors`) and AI S5 are small and safe; AI S1 (b) next; then
AI S3; AI S2 and Browser 2 after a PC measurement; AI S4 last.
