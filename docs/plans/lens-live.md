# Lens Live: changes on the maintainer's PC within a minute

| | |
|---|---|
| Status | **Built** (scripts + one Rust gate). Used on Campton's PC. |
| Owner | The maintainer decides; agents keep this page current |
| Written | 10 December 2026, on `release/0.7.2` |
| Related | [RELEASING.md](../RELEASING.md), `src-tauri/src/source_update.rs`, `src-tauri/src/win_update.rs` |

## 1. Why

An installed Lens has its interface built into the exe, so every fix waited for a release, a
download and a restart. Lens Live runs Lens from a source folder with the dev server: interface
changes (Lens Browser, Settings, Dock, any React) show up in a second or two, and Rust changes
rebuild and restart Lens by themselves.

## 2. Three steps from a change to everyone

| Step | What runs | How a change gets there | Who uses it |
|---|---|---|---|
| **Live** | `tools/live/Lens-Live.bat` in a folder on the release branch | Push to the release branch; Live pulls it within a minute | The maintainer, every day |
| **Next** | Signed nightly build (`main-channel.yml`, "Every update to main") | Nightly, after the robustness run passes | Testers who choose it |
| **Stable** | Signed release from GitHub Releases | `release.yml` when a version is tagged | Everyone |

One branch per release (`release/<version>`) carries the work. Agents push interface fixes there
and the maintainer sees them in Lens Live straight away; the release merges that branch to main.

## 3. One Lens at a time

Live and the installed Lens can't run together: both draw a Dock and Top Bar, hook the shell
and share `%APPDATA%\LensUI`. So they take turns:

- **Lens-Live.bat** catches the folder up with its branch, builds while the current Lens keeps
  running, copies `%APPDATA%\LensUI` to `%APPDATA%\LensUI-backups\before-live-<time>` (newest 5
  kept, files over 50 MB skipped), starts `live-pull.ps1`, closes the running Lens and starts
  Lens Live (`tauri dev --release --features admin`, so Rust runs at release speed). Closing its
  window closes Lens Live.
- **Lens-Stable.bat** closes Lens Live and starts the installed Lens.
- After a Windows restart, the installed Lens starts as usual. Double-click Lens Live to go back.

Both use the same settings, so what you set in one is there in the other. A Live change that
changes the settings format reaches the installed Lens before its release does; the backup is
the way back.

## 4. Following the branch (`tools/live/live-pull.ps1`)

- Every minute: fetch the branch; fast-forward only. A folder with local commits, local edits
  or a rewritten branch is left alone and the reason goes in `.dev\live-pull.log`.
- `bun.lock` changed: runs `bun install` after the pull.
- Rust changed (`src-tauri/`): `tauri dev` rebuilds and restarts Lens Live; the log says so.
- Stops by itself once Lens Live has been closed for five minutes. One follower per folder.

## 5. Inside Lens

`LENS_LIVE_BRANCH` (set by Lens-Live.bat) turns off the source-folder update check in
`win_update.rs`: Lens Live never offers "Restart to update" or rebuilds main beside itself, and
Settings › Updates says which branch it follows.

## 6. Safety

- Nothing changes the installed, signed Lens or its updates. Live has no updater key and never
  installs anything.
- Live only runs code from this repository's branch, pulled over git from GitHub.
- The settings copy is taken before every switch.
