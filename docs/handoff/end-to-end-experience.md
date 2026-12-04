# Hand-off: end-to-end experience and the v1 launch

Updated 2026-12-04. Plans: [docs/plans/end-to-end-experience.md](../plans/end-to-end-experience.md) (setup,
AI accounts, TribeCode live canvas, calls and Lens Relay, Lens Chat, fresh-install machine, glitch gates) and
[docs/plans/launch-v1.md](../plans/launch-v1.md) (development mode, channels, batches, versions, launch, films).

## State

- 2026-12-04 Campton chose "Dev mode, then fresh machine". Built on PR 42: "Update when I'm away" (update
  mode `away` in `win_update.rs`: `away_restart_due`, `start_away_watch`; chip in `UpdatesCard.tsx`;
  docs/RELEASING.md), batch merges (DESIGN.md §9.6 rule 9), `tools/fresh/` (see its README) and
  `installer.yml` running `run.ps1` + `ladder.ps1`. Nothing of it has run on Windows yet: the PR's
  `ready` run is the first check. Rust not compiled here (no GTK).
- To use it on CAMPTOP: install the latest main build once, Settings › Help & Feedback › Updates ›
  Update when I'm away; double-click `tools\fresh\Lens-Fresh.bat` (needs Windows 11 Pro + Sandbox on). Branch `claude/project-thread-u6gavv` (LensUI). Copies on Campton's PC:
  `Desktop\LensUI-handoff\end-to-end\`.
- Still open for Campton: freeze date, the name, relay choice, CAMPTOP's Windows edition, offline mailbox, AI gateway.

## Facts found (so nobody looks again)

- TribeCode already has full mesh calls, video and screen share (`server/calls.js`, `app/ui/huddle.js`,
  `docs/VOICE-VIDEO.md`); only TURN is manual (coturn). Lens Chat has no call code at all.
- Cloudflare Realtime TURN: 1,000 GB a month free, then $0.05/GB, passes up to 48 h. Durable Objects on
  Workers Free: 100k requests a day, incoming WebSocket messages 20:1, 13,000 GB-s a day, 5 GB SQLite; hard
  stop at the limit. Metered Open Relay: 20 GB a month, sign-up needed.
- Windows Sandbox: `.wsb` with MappedFolders, LogonCommand, vGPU, MemoryInMB; `wsb` CLI from Windows 11 24H2
  (`start --config`, `exec`, `share`, `stop`). Needs Pro/Enterprise/Education. It copies the host's Windows,
  so it can't test Windows 10.
- CamptonsWorld/LensUI is public (free standard runners). Main channel: nightly after robustness, version
  `<next patch>-main.<run>`, installed copies check hourly (`win_update.rs`).
- Setup's AI page is tour-only today (`docs/SETUP.md`).

## Next

Get PR 42's `ready` run green (build, e2e, installer with the new fresh run and ladder). Then the rest of
§8.2 (setup walk + goldens), then wave 2 "Pick your AI" in setup and the AI accounts overlay.
