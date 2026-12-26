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
changes (Lens Browser, Settings, Dock, any React) show up in a second or two. When the program
itself changes (Rust), GitHub builds it and Lens restarts into it.

## 2. Three steps from a change to everyone

| Step | What runs | How a change gets there | Who uses it |
|---|---|---|---|
| **Live** | `tools/live/Lens-Live.bat` in a folder on the release branch | Push to the release branch; Live pulls it within a minute (once GitHub has built it, if Rust changed) | The maintainer, every day |
| **Next** | Signed nightly build (`main-channel.yml`, "Every update to main") | Nightly, after the robustness run passes | Testers who choose it |
| **Stable** | Signed release from GitHub Releases | `release.yml` when a version is tagged | Everyone |

One branch per release (`release/<version>`) carries the work. Agents push interface fixes there
and the maintainer sees them in Lens Live straight away; the release merges that branch to main.

## 3. One Lens at a time

Live and the installed Lens can't run together: both draw a Dock and Top Bar, hook the shell
and share `%APPDATA%\LensUI`. So they take turns:

- **Lens-Live.bat** downloads the newest program while the current Lens keeps running, catches the
  folder up with its branch, copies `%APPDATA%\LensUI` to `%APPDATA%\LensUI-backups\before-live-<time>` (newest 5
  kept, files over 50 MB skipped), starts `live-pull.ps1`, closes the running Lens and starts
  `live-run.ps1`, which runs the dev server and Lens without a window. Mission Control stays out:
  the `admin` feature is for debug builds only. Quitting Lens closes Lens Live.
- **Lens-Stable.bat** closes Lens Live and starts the installed Lens.
- After a Windows restart, the installed Lens starts as usual: Lens Live never takes its place at sign-in,
  and gives it back where an older Lens Live took it (`startup_block_reason` and `heal_stale_run_entry`,
  `src-tauri/src/app/autostart_guard.rs`). Double-click Lens Live to go back.

Both use the same settings, so what you set in one is there in the other. A Live change that
changes the settings format reaches the installed Lens before its release does; the backup is
the way back.

## 4. Following the branch (`tools/live/live-pull.ps1`)

- Every minute: fetch the branch; fast-forward only. A folder with local commits, local edits
  or a rewritten branch is left alone and the reason goes in `.dev\live-pull.log`.
- `bun.lock` changed: runs `bun install` after the pull.
- The program changed (`src-tauri/` and the few other files compiled into it, listed in
  `tools/live/live-key.mjs`): the pull waits until `.github/workflows/live-build.yml` has built it,
  so the interface never runs ahead of its program. Then Lens quits, `live-run.ps1` puts the new
  program in place and starts it. The log says what a pull waits for. If that build fails, nothing
  changes on the PC until a later push builds.
  While a game or a video is full screen, the restart waits until it isn't.
- A new program that ends with an error in its first minute, or gets stuck while starting, is
  replaced by the one before (`.dev\live-run.log`).
- Stops by itself once Lens Live has been closed for five minutes. One follower per folder.

**Why GitHub builds it.** On 23 December 2026 CAMPTOP couldn't compile Lens: the last step passed 4.5 GB
of memory and was still growing. Nothing is compiled on that PC for Lens Live any more. The program is a
plain `cargo build --release`: without `tauri build` it opens the dev server's address, like `tauri dev`.

## 5. Inside Lens

`LENS_LIVE_BRANCH` (set by Lens-Live.bat) turns off the source-folder update check in
`win_update.rs`: Lens Live never offers "Restart to update" or rebuilds main beside itself, and
Settings › Updates says which branch it follows.

Lens Live also turns on two features that released builds hide, so Campton can use them while they are
being built: Lens Buddy (`LENS_BUDDY=1`) and fast PC control (`LENS_PC_CONTROL=1`), both set in
Lens-Live.bat (interface) and `live-build.yml` (program). Set one to 0 before starting to leave its interface out. Save as routine and the worlds in Backdrop Lab
([splat-worlds.md](splat-worlds.md)) are on through the dev server.

## 6. Safety

- Nothing changes the installed, signed Lens or its updates. Live has no updater key and never
  installs anything.
- Live only runs code from this repository's branch, pulled over git from GitHub, and a program that
  `live-build.yml` built from a push to this repository. `live-exe.ps1` refuses one from a pull request.
- The settings copy is taken before every switch.

## 7. Keeping the disk clear (Rust cleanups)

On 10 December 2026 CAMPTOP's C: drive hit 0 bytes: every worktree kept its own `src-tauri\target`
(2-27 GB each, about 110 GB in all). Three rules keep that from coming back:

- **One shared build folder for worktrees.** Agent worktrees run `cargo check` and `cargo test` with
  `CARGO_TARGET_DIR=%USERPROFILE%\.lens-target`, so dependencies compile once for all of them. Folders that
  make a Lens exe (Lens Live, `Build-Lens-UI.bat`) keep their own `src-tauri\target`, because Lens finds its
  source folder from where its exe sits.
- **`tools/dev/rust-cleanup.ps1`** reports by default and acts with `-Apply`. A worktree whose commit is
  already in `origin/main` or an `origin/release/*` branch, with no local edits and untouched for a day, is
  removed (its branch stays). Any other worktree untouched for a day loses only its build folders. Running
  Lens folders, Lens Live folders and the main clone are never touched. The shared folder is emptied past
  40 GB when idle. It warns (exit code 2) under 30 GB free.
- **When it runs:** a daily Windows
  task ("Lens Rust cleanup", 3:30 AM) runs it with `-Apply`. Agents remove their own worktree once its
  work lands.
