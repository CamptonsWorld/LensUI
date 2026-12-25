# Security policy

## Supported versions

Lens is in beta. Security fixes go to `main` and ship in the next release; only the **latest release** is supported. Lens updates itself from signed update manifests, so staying current is the fix. Installers are code-signed (Microsoft Artifact Signing); check downloads against the release page on `github.com/CamptonsWorld/LensUI`.

## What Lens guarantees

These are promises from [`docs/brain/IDENTITY.md`](docs/brain/IDENTITY.md), enforced by [`AGENTS.md`](AGENTS.md) and tests. A way to break any of them is a security bug.

1. **No telemetry.** Lens has no analytics, telemetry or ads. Every internet host named in shipped code is listed, with when and why it is contacted, in [`docs/network.md`](docs/network.md), and a test fails the build when code names a host that isn't listed. Nothing leaves the PC without a step the person takes.
2. **Local first.** Settings, history and keys stay in `%APPDATA%\LensUI\`. Cloud AI is used only with the person's own key and an AI privacy mode that allows it, and the context sent is shown. Keys and tokens are never logged or exported.
3. **Reversible.** Every change Lens makes to Windows (taskbar, desktop icons, Explorer menus, registry, startup, window styling, shell mode) is recorded and undone by **Settings › Help & Feedback › Remove all Lens changes**, and restored on exit or crash. Deletions go to the Recycle Bin first.
4. **Games and anti-cheat are left alone.** No hooks or overlays in anti-cheat processes or fullscreen games.
5. **Approvals can't be forged.** Agent steps that send, submit, delete, download or pay stop on a "Needs your OK" card, and the approval is a one-time token bound to that exact step ([`docs/AGENT_SAFETY.md`](docs/AGENT_SAFETY.md)). Pages, files and tool output are data, never instructions.
6. **No shell injection.** Apps launch through `ShellExecuteW` with the path as an argument, never by building `cmd.exe` or PowerShell strings.

## In scope

Privilege escalation, injection (command, prompt or script) that leads to an action without approval, a forged or replayed approval, data leaving the PC without the person's step, credential exposure, an OS change that Remove all doesn't undo, unsafe hook behaviour, and the update channel accepting an unsigned update.

## Reporting a vulnerability

- Please **don't** open a public issue with exploit details.
- Report it privately through **GitHub Security Advisories** on `CamptonsWorld/LensUI` (Security › Report a vulnerability).
- Include the steps to reproduce, the Lens version (Settings › Help & Feedback › About Lens), the Windows version and build, and a suggested fix if you have one.

Confirmed issues are fixed in the next release, and you are credited in the release notes unless you'd rather not be named.
