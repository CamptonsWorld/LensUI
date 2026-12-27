# Releasing Lens

This covers how a version gets from `main` to an installer people can download, how updates are
signed, and what is still left to wire. Keep it current when the workflow changes.

## One-time setup (repository owner)

The updater only installs files signed with the project's minisign key. The private key never goes
into the repository.

1. Create the key pair on your own machine (one command, from the repo root):

   ```
   bun run tauri signer generate -w ~/.tauri/lensui.key
   ```

   It asks for a password and writes `~/.tauri/lensui.key` (private) and `~/.tauri/lensui.key.pub`
   (public). Back up the private key and password somewhere safe. If you lose them, existing
   installs can't verify future updates and users must reinstall by hand.

2. In GitHub → Settings → Secrets and variables → Actions:

   | Kind     | Name                                 | Value                                   |
   |----------|--------------------------------------|-----------------------------------------|
   | Secret   | `TAURI_SIGNING_PRIVATE_KEY`          | full contents of `lensui.key`           |
   | Secret   | `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | the password (leave empty if none)      |
   | Variable | `TAURI_UPDATER_PUBKEY`               | full contents of `lensui.key.pub`       |

   With the GitHub CLI: `gh secret set TAURI_SIGNING_PRIVATE_KEY < ~/.tauri/lensui.key`,
   `gh secret set TAURI_SIGNING_PRIVATE_KEY_PASSWORD`, and
   `gh variable set TAURI_UPDATER_PUBKEY < ~/.tauri/lensui.key.pub`.

   `tauri.conf.json` keeps `plugins.updater.pubkey` empty on purpose: the release workflow injects
   the public key at build time, so local builds work without one. A build with an empty key never
   checks or downloads: Settings › Help & Feedback › Updates shows "Updates aren't available in this
   build" with the reason (releases aren't signed yet, or a development build) and a button to the
   Releases page. `win_update::tests::the_update_path_is_consistent` pins the endpoint, the empty
   key and the three version numbers.

## Releasing before the key exists

The signing key is only needed for in-app updates. Without it, `release.yml` still builds the
NSIS and MSI installers and attaches them (with `SHA256SUMS.txt`, no `.sig`, no `latest.json`) to
a draft release (not a pre-release, so `/releases/latest` finds it once published). People can download and install Lens from
it; the in-app updater stays off in that build and points to the Releases page. Once the key is
set up, the next tag produces a normal signed release.

## winget

`release.yml` writes three winget manifests for the NSIS installer
(`tools/release/gen-winget.mjs`, package `CamptonsWorld.LensDesktop`, per-user, silent install) and
attaches them to the draft release as `winget-CamptonsWorld.LensDesktop*.yaml`. Publishing them
needs a person's GitHub account, so after the release is published:

1. Download the three `winget-*.yaml` files from the release and drop the `winget-` prefix.
2. Check them: `winget validate --manifest <folder>` and, on a test PC,
   `winget install --manifest <folder>`.
3. Submit: `wingetcreate submit <folder>` (or a pull request to `microsoft/winget-pkgs` under
   `manifests/c/CamptonsWorld/LensDesktop/<version>/`).

Until the first submission is accepted, the README keeps saying winget comes later.

## Installer smoke test

`.github/workflows/installer.yml` builds both installers and runs `tools/installer/smoke.ps1` on a
clean `windows-latest` runner: silent install, first launch, install over a running Lens, the
wizard's **Uninstall before installing** (settings must survive it), uninstall with Lens running (the
uninstaller must run `lens-ui.exe --remove-changes` with no failed step, and `tools/e2e/probe.ps1`
must find Windows as it was), the MSI, then **Uninstall Lens completely** (none of Lens's folders or
keys may be left). It runs on pull
requests that touch the installer, on every `v*` tag, monthly, and by hand (Actions › installer ›
Run workflow). Screenshots, logs and the installers are uploaded as the `installer-smoke` artifact,
and the setup alone as `Lens-setup`, for a try on a real PC.
Still test on a real Windows 11 VM before publishing: the runner is Windows Server.

Then `tools/installer/update.ps1` does what someone who has Lens does. It installs the newest published
version before this one, gives it about 40 settings, a wallpaper picture, a window rule and an alarm, and
lets it run. Then it updates it twice from a clean start: with the setup started as Lens's updater starts
it, and by clicking through the setup while the older Lens runs. Every setting and every file the test
put there must be as it was. No other file may be gone, but for the two that are there only while Lens
hides the taskbar or moves desktop icons aside. The new Lens must come up by itself, and after an
uninstall Windows must be as it was before the older version came. Under **Run workflow**, the first box
updates from another published version (`v0.7.4`). The second takes the id of an earlier run, the number
at the end of its address, and does only this part with that run's installers, in a few minutes.

The installer look lives in `src-tauri/windows/` (BMPs drawn by `tools/installer/make_art.py`) and
its behaviour in `src-tauri/windows/hooks.nsh`.

### Running a setup over another version

Running a setup by hand keeps settings and the changes Lens made to Windows, as an in-app update does:

- **Upgrade.** The wizard installs over the version already there and doesn't ask about it. This
  works from any older version. Picking another folder takes the old copy off first, with what named
  that folder: the Claude app connection, the browser link, right-click entries, lens:// links and
  the default browser are set again in Settings.
- **Downgrade.** The wizard still asks. From 0.7.7 on both answers keep settings: an uninstaller
  that a setup runs in place (`_?=<folder>`) counts as an update. Pressing **Cancel** after the old
  version was taken off gives Windows back and leaves the settings.
- **Same version.** **Uninstall** on that page is a real uninstall.
- **From the .msi.** The setup always removes the .msi first, so Windows is given back. From an .msi of
  0.7.7 or later the settings stay as they were, and Lens applies them again when it starts.

An uninstall from Windows Settings or the Start menu, a silent one (`/S`), and one with **Delete the
application data** ticked (or `/DELETEAPPDATA`) always undo every change. The wizard's part hangs on
Tauri's installer template (tauri-cli 2.12.6): after a tauri-cli update, run a setup over an older
Lens once and check that **Next** on the first page goes to the folder page.

## Cutting a release

Each release has a page of its own, `docs/plans/release-x.y.z.md`: what is in, what isn't, and the
table of what was tried by hand (below). Every release meets
[`docs/SAFETY_STANDARDS.md`](SAFETY_STANDARDS.md) first.

**Get it ready, on its branch**

1. **Version** in `package.json`, `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json`, all three the
   same, then any cargo command, which writes it into `src-tauri/Cargo.lock`.
2. **Notes.** Move the `Unreleased` notes in `CHANGELOG.md` under the new version, with the date. Run
   `node tools/setup/whats-new.mjs`: setup shows them after an update. Re-read [claims.md](claims.md)
   against them: if behaviour a claim describes changed, fix the claim or the code first.
3. **What testers see.** Write `docs/tester/LATEST.json` for this version: what is new and about ten
   things to try. In `docs/tester/known-issues.json`, add `until` to each issue this version
   fixes. Then `node tools/changelog/gen.mjs --placeholder` ([TESTER_HUB.md](TESTER_HUB.md)).
4. **Generated files:** `node tools/credits/gen.mjs`, `node tools/guide/build-index.mjs`,
   `node tools/site/gen-user-docs.mjs`, `node tools/site/gen-readme.mjs`, `node tools/brain/refresh.mjs`.

**Test exactly what goes out**

5. Merge `main` into the branch, open its pull request into `main` and give it the `ready` label: that
   runs the full Windows check. `release.yml` refuses a tag whose files never passed it
   (`tools/release/windows-check.mjs`), so change nothing on the branch or on `main` between the check
   and the merge, not even one word in a doc.
6. Try it by hand. The installer for that is in the pull request's `installer` run, which starts because
   the version changed. Write the results in the pull request for now.

**Release it.** Merging, the tag and publishing each need Campton's yes.

7. Merge, then tag what was merged. On Campton's PC:
   `git fetch origin main && git tag v0.7.7 origin/main && git push origin v0.7.7`.

   A cloud session can't push a tag, and GitHub's website makes one only when a release is published. So
   publish it as a pre-release, which neither the updater nor the website offers. Campton opens
   [a new release](https://github.com/CamptonsWorld/LensUI/releases/new), types `v0.7.7` under Choose a
   tag and picks Create new tag on publish, with `main` as the target. Then Campton pastes the CHANGELOG
   section and, under it, the text of `.github/release-notes-install.md` with the version filled in, ticks
   **Set as a pre-release** and publishes.
8. `release.yml` first checks that the list for testers is this version's and that the full Windows check
   passed. Then, on `windows-latest`, it:
   - rebuilds `lens_dwm_hook.dll` from source,
   - runs `tauri build --bundles nsis,msi` with `createUpdaterArtifacts` on and the public key
     injected, signing with `TAURI_SIGNING_PRIVATE_KEY`,
   - collects the `.exe`, `.msi`, their `.sig` files, a `latest.json` pointing at the NSIS
     installer, and `SHA256SUMS.txt`,
   - creates a **draft** release with those files, or adds them to the release if there is one already
     (the pre-release from step 7, or one from an earlier run).
9. `release-check.yml` starts by itself and tries that release's own signed installers on two clean
   Windows machines. Wait until it is green, then run the same check in the Windows 11 VM
   (`tools/vm/README.md`).
10. Open the draft, paste the CHANGELOG section and publish. A pre-release: edit it, untick **Set as a
    pre-release** and save. Installed copies only see the update from then on, because the updater reads
    `releases/latest/download/latest.json`, which skips drafts and pre-releases. `site-on-release.yml`
    rebuilds the website with the new version: open its download page once.
    The notes point downloaders to the installer `.exe` only, never to the `.bat` launchers in the
    repository (those start a development build). Signed installers can still see SmartScreen's
    "unrecognized app" note until downloads build reputation, so keep the More info › Run anyway
    steps in the install help.

**What was tried by hand.** Each release's plan page holds a copy of this table (for 0.7.7,
[release-0.7.7.md](plans/release-0.7.7.md), Try the installer). The first six lines are the release checklist
in [SAFETY_STANDARDS.md](SAFETY_STANDARDS.md). A release goes out when every line has a result, or says why it
was left out. Keep the results in the pull request until the tag is there, because any change on `main` before
then means running the whole Windows check again. Then copy them into the plan page on `main`.

| Check | On | Who, when | Result |
|---|---|---|---|
| A new Windows 11 PC or VM, standard account: install, setup with **Skip**. Windows looks as before, other apps' windows too | | | |
| The same with **Finish** | | | |
| A PC without WebView2: Lens says so, or the installer adds it | | | |
| 8 GB of memory, built-in graphics: the PC stays quick through the first start | | | |
| Lens ended in Task Manager while the taskbar is hidden: the taskbar is back within 6 seconds | | | |
| Uninstall: every change Lens made is gone | | | |
| Update from the version before: settings, Dock and look are as they were | | | |
| A day of normal use, with one sleep: Dock and Top Bar are there, memory in the log is within its limit | | | |

## Updates inside the app

Settings › Help & Feedback › Updates sets the mode (stored in `%APPDATA%\LensUI\updates.json`):

- **Off:** never contacts the network.
- **Tell me** (default): checks at most once a day. When a newer signed release exists, the Top
  Bar shows a "Lens 0.x.y available" pill and one notification. Download, then Restart to update.
- **Get it ready:** checks once a day and downloads the update in the background. The download
  is verified against the updater key before Lens keeps it.

Nothing installs until the person chooses **Restart to update**: the Top Bar pill, the "Lens
0.x.y is ready" notification (opens the Updates card), the Updates card, or `/update` in Command.
Restart to update puts the desktop back the way Lens found it (the same steps as Quit: hooks off,
taskbar back, Explorer back if Lens is the shell), runs the verified installer, and the installer
starts Lens again. If installing fails, Lens starts again on the old version. "Check for
updates…" in the tray menu opens the Updates card and checks.

The Updates card shows the release notes (the `notes` in `latest.json`, from the CHANGELOG
section pasted into the release) under "What's new". Every window gets the same state from
`win_update` through `lens://update-state` (`src/update/useLensUpdate.ts`).

### The main channel (main, once a night)

Settings › Help & Feedback › Updates has two channels:

- **Releases only** (the default for a new install of a release, from 0.7): checks daily against
  the newest published release (`tauri.conf.json`).
- **Every update to main:** checks hourly against `releases/download/main-build/latest.json`
  (`win_update::MAIN_ENDPOINT`). A fresh install of a main build (`Lens-main-setup.exe`) starts
  here, because `main-channel.yml` compiles it with `LENS_DEFAULT_CHANNEL=main`. Copies whose
  `updates.json` was saved before 0.7 without a channel keep following main.

`.github/workflows/main-channel.yml` runs once a night, after the nightly check has passed on main, or by
hand. It builds the NSIS installer at version `<next patch>-main.<run number>` (above the last release, below the next one), signs it
with the updater key and replaces `Lens-main-setup.exe` and `latest.json` on the rolling
`main-build` pre-release, installer first. The pre-release never becomes "Latest", so the README's
download link stays on the newest published release. Without the signing key the workflow skips,
green. The same "Restart to update" pill and notification then appear on installed copies.

### Builds run from the source folder

A Lens built from a clone of the repository (`Launch-Lens-UI.bat` or `Build-Lens-UI.bat`) has no
update key, so it follows `origin/main` instead (`src-tauri/src/source_update.rs`). A minute
after start and then every 30 minutes (unless updates are **Off**) it runs `git fetch origin main`.
When main has new commits, the Top Bar shows **Update available** (and the Updates card **Get
main …**), with the new commit subjects under "What's new" and a line saying what the update will do
to this folder. In "Get it ready" mode Lens starts on it by itself.

Getting it never opens a console window and Lens keeps running throughout; the pill shows a ring
with the percentage and the Updates card the step:

1. **Get the code.** Fetch main, then tidy the folder so the move can't be refused, without
   deleting anyone's work: files the build rewrites (`src/tester/buildInfo.ts`) and local edits that
   already match main are reset, other edits to tracked files go into `git stash`, untracked files
   that main now adds move to `.dev\update-backup\<time>\`. A folder on another branch is switched
   to main (the branch stays), and commits that would be left behind (a diverged main, a detached
   HEAD) are kept on a `lens-backup/...` branch first.
2. **Build.** `tools/build/build-lens.ps1 -NoBundle -KeepRunning -LowMemory` runs hidden and at
   below-normal priority (fewer parallel jobs, and the compiler gives way to the desktop so it
   doesn't stutter). The running exe is renamed to `lens-ui.exe.old` (Windows allows that) and a
   copy is put back at `lens-ui.exe`, so the folder always has a Lens that starts even if the build
   never finishes (the PC signs out or sleeps); the build replaces the copy. The build's output goes
   to a file, so it carries on even if Lens goes away.
   A **dev build** (`tauri dev`) is never changed in place: editing its files makes `tauri dev`
   kill Lens and recompile while every window reloads. Step 1 is skipped for it; instead main is
   checked out in a side folder (a git worktree at `%LOCALAPPDATA%\LensUI\update-tree`, reused
   each time) and built there into this folder's `src-tauri\target\release` (sharing its compiled
   dependencies), while the dev build runs on untouched. After the switch (step 3) Lens runs as
   that release build, `tauri dev` ends with the old Lens, and the new Lens then moves the dev
   folder to main with the same careful tidy as step 1. Launch-Lens-UI.bat starts the dev build
   again. Progress is read
   from the build log every second; the long compile follows the clock against the last compile's
   time (`.dev\last-compile-secs`), easing towards 97% so it never stalls or claims to be done early.
3. **Update ready.** The pill says so; clicking it swaps without a gap: this Lens lets go of
   everything system-wide (hooks, hotkeys, tray, MCP server, pointer, window styling) but keeps its
   Dock, bars and wallpaper on screen and the taskbar hidden, starts the new exe at once and exits
   only when the new one reports its start-up windows built (`LENS_SWAP_READY_FILE`), so the new
   Dock replaces the old one in place. If the new Lens exits instead, the taskbar comes back and
   the previous build (`lens-ui.exe.old`, or Launch-Lens-UI.bat for a dev build) is started. Nothing switches before that click. If Lens
   closes or crashes while it builds, the build's helper starts the new (or, on failure, the
   previous) exe itself, so the desktop is never left without Lens.

If any step fails, Lens stays as it was and says why in plain words (the build's full log is in
`build-logs\`). A pulled but unbuilt update stays offered.

### Rollback

1. Download the previous version's `.exe` (or `.msi`, if Lens was installed from one) from the
   Releases page and run it. If the version you're leaving is older than 0.7.7, pick
   **Do not uninstall** when it asks, because that version's uninstaller turns Lens's features off.
   From 0.7.7 on, settings in `%APPDATA%\LensUI` are kept whichever you pick.
2. Set Updates to **Off** so it doesn't upgrade again, until the fixed version is out.
3. If Lens won't start at all, **Give Windows back** in the Start menu's Lens folder puts Windows back
   first (a copy built from source has `Restore-Windows-Shell.bat` and `Restore-Windows-Taskbar.bat`).
   Back up your settings (Settings › Help & Feedback › Back up & restore) before downgrading across a
   settings-format change.

To pull a bad release: mark it as pre-release or delete it on GitHub. `latest/download` then points at
the previous published release, and clients on "Tell me" stop being offered the bad one. Give the
website a few minutes to rebuild, then open its download page. If it still offers the bad one, run
Actions › Pages › Run workflow.

## Code signing (Authenticode)

The minisign key above only protects the updater. Windows SmartScreen looks at Authenticode
signatures on the `.exe`/`.msi`; unsigned installers show "Windows protected your PC".

Lens signs with **Azure Artifact Signing** (formerly Trusted Signing). The signature names the
person whose identity Microsoft validated. The release workflow signs the app exe, the NSIS
installer and uninstaller, and the MSI. It does this through `bundle.windows.signCommand` →
[`tools/signing/sign.ps1`](../tools/signing/sign.ps1), before the updater signatures are made, so
each `.sig` matches the signed file. Then "Check code signatures" fails the release if any of them
isn't `Valid`.

**How it logs in:** GitHub OIDC, with no client secret. The Entra app registration
`lens-github-signing` has a federated credential for subject
`repo:CamptonsWorld/LensUI:environment:release`, and the release job runs in environment
`release`. The app holds the **Artifact Signing Certificate Profile Signer** role on the
`lens-signing` account. `sign.ps1` fetches a fresh OIDC token for every file, because a build
outlives a single token.

**Azure side (done Dec 2026):** subscription "Lens Subscription", resource group and Artifact
Signing account `lens-signing` (West US 2, Basic, endpoint `https://wus2.codesigning.azure.net/`),
an Individual/Public identity validation (renew it yearly in the portal before it expires), and the
Public Trust certificate profile `lens-public`. Street address and postal code are left off the
certificate. Azure issues short-lived certificates and rotates them by itself. Each signature carries
a timestamp from `http://timestamp.acs.microsoft.com`, so it stays valid after its certificate expires.

**Repository settings** (Settings › Secrets and variables › Actions › Variables):
- `AZURE_CLIENT_ID`: Application (client) ID of `lens-github-signing`
- `AZURE_TENANT_ID`: Directory (tenant) ID

Without both, the release fails. Lens never ships an unsigned installer by accident. The endpoint,
account and profile names are in `release.yml`.

**What gets signed and checked:** `lens_dwm_hook.dll` is signed right after it is rebuilt, because
`lens-ui.exe` embeds it. Tauri then signs `lens-ui.exe`, the NSIS uninstaller and installer, and the
MSI. "Check code signatures" unpacks both installers and checks the `lens-ui.exe` inside each, because Tauri signs a patched copy per installer and then restores the one in `target/release`. It requires every shipped file to be `Valid` with a timestamp, from the
Microsoft ID Verified issuer, with the same publisher, and to pass `signtool verify /pa`. "Check
updater signatures match the signed files" ([`verify_updater_sig.py`](../tools/signing/verify_updater_sig.py))
confirms each `.sig` matches the signed bytes and the app's updater key. `SHA256SUMS.txt` is
written from the signed files.

**Signing an older release:** Actions › release › Run workflow (from `main`) with the tag, e.g.
`v0.7.2`. The signing script comes from the workflow's commit, so tags made before signing existed
are signed too. The release already exists, so the rebuilt, signed files replace its assets
(`--clobber`), along with fresh `.sig`, `latest.json`, checksums and winget manifests. The files of
v0.7.2 and v0.7.3 never passed the full Windows check, so for those two, also tick "Build it although
the full Windows check never passed on these files". Then start `release-check` by hand with the same tag:
the one that starts by itself looks for a release called `main` and fails.

**If signing fails:** `AADSTS70021` (no matching federated identity record) means the subject
doesn't match. Check that the job still says `environment: release` and the credential's subject
is exactly the one above. A 403 from the signing endpoint means the role assignment is missing or
was made on the wrong resource.

## winget (later versions)

The package is `CamptonsWorld.LensDesktop` (see "winget" above; `tools/release/gen-winget.mjs` is
the source of truth). After the first submission is accepted, each release attaches fresh
manifests the same way; submit them with `wingetcreate submit <folder>`. An unsigned installer is
accepted but gets extra review.

## Microsoft Store / MSIX

Tauri 2 does not produce MSIX directly. Two routes:
- Submit the NSIS/MSI as a Win32 app in Partner Center (simplest; Store hosts the installer link).
- Repackage with the MSIX Packaging Tool. The Store tile logos (`Square*Logo.png`, `StoreLogo.png`)
  are already in `src-tauri/icons/`.

Lens replaces the shell, hooks DWM and can hide the taskbar. Store policy and MSIX containerisation
are likely to block parts of that (shell replacement, DLL injection), so expect a reduced Store build or
a rejection; winget and GitHub Releases remain the main channels.

## Content Security Policy

`app.security.csp` in `tauri.conf.json` (production) is:

| Directive     | Allows | Why |
|---------------|--------|-----|
| `default-src` | `'self' ipc: http://ipc.localhost` | app bundle + Tauri IPC |
| `script-src`  | `'self'` | bundled JS only; no inline, no eval |
| `style-src`   | `'self' 'unsafe-inline'` | React inline styles, user custom CSS, theme `<style>` tags |
| `img-src`     | `'self' asset: http://asset.localhost data: blob:` | icons, wallpapers, thumbnails |
| `media-src`   | `'self' asset: http://asset.localhost blob:` | video wallpapers |
| `font-src`    | `'self' data:` | bundled fonts |
| `connect-src` | `'self' ipc: http://ipc.localhost http://localhost:* http://127.0.0.1:*` | IPC, local AI (Ollama 11434, LM Studio 1234) |
| `frame-src`   | `'self' asset: http://asset.localhost` + Discord, Telegram, Messenger, Google Messages, WhatsApp, Slack web + `localhost:*` | plugin frames, HTML wallpapers, Messaging hub, local TribeCode pane |
| `worker-src`, `object-src` | `'none'` | |
| `base-uri`    | `'self'` | |
| `form-action` | `'none'` | |

`devCsp` adds `'unsafe-inline' 'unsafe-eval'` to `script-src` and the Vite websocket to
`connect-src` for `bun run tauri dev` only. `dangerousDisableAssetCspModification: ["style-src"]`
stops Tauri adding a nonce to `style-src`, which would otherwise switch off `'unsafe-inline'` and
break every inline style.

Plugins run in `<iframe sandbox="allow-scripts">` loaded from their own file, with their own meta
CSP (no network, no parent access). In the harness a hostile plugin could not reach the parent DOM,
`window.top`, cookies, `localStorage`, `__TAURI_INTERNALS__`, `fetch` to the app or asset origins, or
load images.

What this policy blocks today:
- Agents pane endpoints that are not on localhost (a remote OpenAI-compatible URL). Add the origin to
  `connect-src` if that becomes a supported setup.
- A custom Messaging-hub bridge URL that is not in the list above.

What a stricter policy would break:
- Dropping `'unsafe-inline'` from `style-src`: React `style={}` props are fine, but the custom-CSS
  feature, theme packs and the tiling card inject `<style>` text and would stop working.
- Dropping `localhost:*` from `connect-src`/`frame-src`: Ollama, LM Studio and TribeCode panes.
- Dropping the messaging origins: those Messaging hub tabs go blank (many of those sites already
  refuse to be framed; the entries only let them try).

Evidence: headless Chromium harness with the policy injected as a meta tag and Tauri APIs mocked,
every surface in two themes, 0 CSP violations; the four example plugins render and run.

## Plugin grant integrity

`%APPDATA%\LensUI\plugins.json` keeps which permissions each plugin was given. Since 0.2.0:

- A 32-byte key is made with `BCryptGenRandom` on first run and stored at
  `%APPDATA%\LensUI\plugin-grants.key`, encrypted with DPAPI (current user, extra entropy
  `LensUI plugin grants v1`). Another user, or a copy of the file on another PC, can't decrypt it.
- Each plugin's grant list (sorted, deduplicated) is signed with HMAC-SHA256 over
  `lens-plugin-grants-v1\n<id>\n<grants…>` and stored in `grant_sigs`.
- On load, a grant list whose signature is missing or wrong is dropped (comparison is constant-time).
  If the key can't be read at all, every grant is dropped.
- Upgrade: the first run that creates the key signs the grants already in the file, once. Later,
  deleting `grant_sigs` does not re-trust anything.

Limit: a program running as the same Windows user can decrypt DPAPI data too, so it could re-sign
grants. This stops plugins and casual edits from escalating, not malware already running as you.

## Release wiring

Crash reports (`win_crash`), the updater (`tauri_plugin_updater` and
`win_update::start_background_check`, started from `app/integration.rs`) and the plugin-frame
and crash-report commands (`commands/release.rs`) are registered in `src-tauri/src/lib.rs`.
