//! "Uninstall Lens completely" (`lens-ui.exe --uninstall-completely`): one way to take Lens off a
//! PC and leave nothing behind. docs/FAILSAFE.md §13.
//!
//! It is in the Start menu (Lens › Uninstall Lens completely) and beside lens-ui.exe in the install
//! folder. In order:
//!
//! 1. Asks once to go ahead, then whether to keep a backup of the settings in Documents.
//! 2. Asks the running Lens to quit (`--quit`), and gives Windows back (`--give-windows-back`):
//!    taskbar (auto-hide only if it was the person's own), desktop icons, wallpaper, Explorer.
//!    Lens's own processes only: apps started from the Dock are the person's and stay open.
//! 3. Saves the backup, if asked for (`Documents\LensUI-<date>.lensbackup`, no keys or tokens).
//! 4. Undoes every change Lens made to Windows (the change registry, `crate::changes`), then
//!    deletes Lens's data: `%APPDATA%\LensUI` (unless an undo failed: its backups live there),
//!    `%LOCALAPPDATA%\LensUI`, the WebView2 data in `%LOCALAPPDATA%\com.lens.ui`, Lens's files in
//!    `%TEMP%`, the downloaded tools beside lens-ui.exe and `HKCU\Software\LensUI`.
//! 5. Hands over to the uninstaller (`uninstall.exe /P /DELETEAPPDATA`), which removes the program,
//!    its shortcuts and its entry in Installed apps. Installed from the .msi, there is no
//!    uninstall.exe: Windows' Installed apps page opens instead, with Lens UI to pick.
//!
//! What stays: apps installed through Lens Apps, files the person saved (snips, downloads, backups)
//! and the log of this run, `%TEMP%\LensUI-uninstall.log`.

use std::path::{Path, PathBuf};

pub const FLAG: &str = "--uninstall-completely";
/// Skips both questions (for scripts): `--yes` alone keeps no backup, `--yes --keep-backup` keeps one.
pub const YES_FLAG: &str = "--yes";
pub const KEEP_BACKUP_FLAG: &str = "--keep-backup";
pub const LINK_NAME: &str = "Uninstall Lens completely.lnk";
pub const LINK_DESCRIPTION: &str = "Close Lens, give Windows back and remove Lens and everything it saved";

/// What the run was asked to do.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Ask {
    /// Skip the questions.
    pub quiet: bool,
    pub keep_backup: bool,
}

/// Pure: reads the flags. `None` when this process is not the full uninstall.
pub fn parse(args: &[String]) -> Option<Ask> {
    if !args.first().is_some_and(|a| a.eq_ignore_ascii_case(FLAG)) {
        return None;
    }
    let has = |f: &str| args.iter().any(|a| a.eq_ignore_ascii_case(f));
    Some(Ask { quiet: has(YES_FLAG), keep_backup: has(KEEP_BACKUP_FLAG) })
}

/// Pure: the folders Lens keeps outside `%APPDATA%\LensUI`, given `%LOCALAPPDATA%`, `%APPDATA%`,
/// `%TEMP%` and the folder lens-ui.exe is in. Each one is Lens's alone.
pub fn leftover_dirs(local: Option<&Path>, roaming: Option<&Path>, temp: &Path, exe_dir: Option<&Path>) -> Vec<PathBuf> {
    let mut out = Vec::new();
    if let Some(local) = local {
        // Guardian journals, the Claude chat folder, downloaded tools, a dev build's update tree.
        out.push(local.join("LensUI"));
        // WebView2 data of Lens's own windows (Tauri keeps it under the bundle id).
        out.push(local.join("com.lens.ui"));
    }
    if let Some(roaming) = roaming {
        out.push(roaming.join("com.lens.ui"));
    }
    out.push(temp.join("LensUI-apps"));
    out.push(temp.join("LensUI-battery"));
    out.push(temp.join(crate::buddy::sticker::FOLDER));
    if let Some(dir) = exe_dir {
        // yt-dlp and friends, fetched by Lens after install, so the uninstaller doesn't know them.
        out.push(dir.join("tools"));
    }
    out
}

/// Pure: single files Lens leaves in `%TEMP%`.
pub fn leftover_temp_files(temp: &Path) -> Vec<PathBuf> {
    ["lens-relaunch.ps1", "lens-update-build.ps1", "lens-update-build.out"].iter().map(|f| temp.join(f)).collect()
}

/// Lens's own registry key (HKCU). Everything else Lens writes there is a row in the change registry.
pub const REGISTRY_KEY: &str = "Software\\LensUI";

/// Pure: the uninstaller beside lens-ui.exe and its arguments: a progress window with no
/// questions (`/P`), and Lens's data goes too (`/DELETEAPPDATA`, read by windows/hooks.nsh: Tauri's
/// uninstaller has only the tick box, on a page `/P` skips).
pub fn uninstaller(exe_dir: &Path) -> (PathBuf, [&'static str; 2]) {
    (exe_dir.join("uninstall.exe"), ["/P", "/DELETEAPPDATA"])
}

/// `<install folder>\Uninstall Lens completely.lnk` (release builds only: a development build's
/// exe moves with every rebuild, and its folder is a build folder).
pub fn install_folder_link() -> Option<PathBuf> {
    if cfg!(debug_assertions) {
        return None;
    }
    let exe = std::env::current_exe().ok()?;
    Some(exe.parent()?.join(LINK_NAME))
}

/// Checked first thing at startup (lib.rs), before anything of Lens starts.
pub fn early_exit_code() -> Option<i32> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let ask = parse(&args)?;
    Some(run(ask))
}

/// One line of the log.
fn step(log: &mut Vec<crate::win_uninstall::UninstallStep>, name: &str, res: Result<String, String>) {
    let ok = res.is_ok();
    log.push(crate::win_uninstall::UninstallStep { step: name.into(), ok, detail: res.unwrap_or_else(|e| e) });
}

/// Deletes a folder, trying again for a few seconds: WebView2 and the guardian may still be
/// letting go of their files just after Lens quit.
fn remove_dir_patiently(dir: &Path) -> Result<String, String> {
    if !dir.exists() {
        return Ok(format!("{} was not there", dir.display()));
    }
    let mut last = String::new();
    for _ in 0..12 {
        match std::fs::remove_dir_all(dir) {
            Ok(()) => return Ok(format!("Deleted {}", dir.display())),
            Err(e) if !dir.exists() => return Ok(format!("Deleted {} ({e})", dir.display())),
            Err(e) => last = e.to_string(),
        }
        std::thread::sleep(std::time::Duration::from_millis(500));
    }
    Err(format!("Couldn't delete {}: {last}", dir.display()))
}

#[cfg(windows)]
fn run(ask: Ask) -> i32 {
    use crate::win_uninstall::{data_deletion_blocked, delete_lens_data, uninstall_log, UninstallStep};

    let keep_backup = if ask.quiet {
        ask.keep_backup
    } else {
        if !win::confirm(
            "Uninstall Lens completely?\n\n\
             Lens closes, Windows gets its taskbar, desktop icons and wallpaper back, and Lens is removed with \
             everything it saved: settings, themes, Lens Browser data and logs.\n\n\
             Apps you installed through Lens and files you saved stay.",
        ) {
            return 0;
        }
        win::yes_no(
            "Keep a backup of your settings?\n\n\
             Yes saves one .lensbackup file in Documents, so a later Lens can bring them back. \
             No removes them with the rest.",
        )
    };

    let mut log: Vec<UninstallStep> = Vec::new();

    // 1. Lens quits by itself, then Windows is put back. Never the process tree: apps started
    //    from the Dock are Lens's children and the person's.
    if !crate::guardian::handback::give_back(false) {
        win::tell(
            "Lens is still running, so nothing was removed. Close Lens from its menu or Task Manager, \
             then run Uninstall Lens completely again.",
        );
        return 1;
    }
    step(&mut log, "Close Lens and give Windows back", Ok("Lens is closed; taskbar, desktop icons and wallpaper are back".into()));

    // 2. The backup, before anything is deleted.
    let data = crate::config::config_dir();
    if keep_backup && data.exists() {
        let out = crate::win_backup::default_backup_path();
        let res = crate::win_backup::export_backup_to(&data, &out, false).map(|(p, _)| format!("Saved {}", p.display()));
        let failed = res.is_err();
        step(&mut log, "Settings backup", res);
        if failed {
            let _ = std::fs::write(std::env::temp_dir().join("LensUI-uninstall.log"), uninstall_log(&log));
            win::tell(
                "The settings backup couldn't be saved, so Lens was left installed. \
                 The details are in %TEMP%\\LensUI-uninstall.log.",
            );
            return 1;
        }
    }

    // 3. Every change Lens made to Windows, then Lens's data.
    let mut cfg = crate::config::load_config();
    let undo = crate::win_uninstall::remove_all_lens_changes(&mut cfg);
    let blocked = data_deletion_blocked(&undo);
    log.extend(undo);
    match blocked {
        None => step(&mut log, "Lens data", delete_lens_data()),
        Some(why) => log.push(UninstallStep { step: "Lens data".into(), ok: false, detail: why }),
    }
    let temp = std::env::temp_dir();
    let local = std::env::var_os("LOCALAPPDATA").map(PathBuf::from);
    let roaming = std::env::var_os("APPDATA").map(PathBuf::from);
    let exe_dir = std::env::current_exe().ok().and_then(|e| e.parent().map(Path::to_path_buf));
    for dir in leftover_dirs(local.as_deref(), roaming.as_deref(), &temp, exe_dir.as_deref()) {
        step(&mut log, "Lens files", remove_dir_patiently(&dir));
    }
    for f in leftover_temp_files(&temp) {
        let _ = std::fs::remove_file(f);
    }
    step(&mut log, "Lens registry key", win::delete_registry_key(REGISTRY_KEY));

    // 4. The program itself. Everything is said before the uninstaller starts: it closes every
    //    lens-ui.exe it finds, and this one has to be gone so the program can be deleted.
    let uninstall = exe_dir.as_deref().map(uninstaller).filter(|(exe, _)| exe.is_file());
    let _ = std::fs::write(temp.join("LensUI-uninstall.log"), uninstall_log(&log));
    let failed: Vec<&str> = log.iter().filter(|s| !s.ok).map(|s| s.step.as_str()).collect();
    if !failed.is_empty() {
        win::tell(&format!(
            "Lens is almost gone. These couldn't be finished: {}. The details are in %TEMP%\\LensUI-uninstall.log.",
            failed.join(", ")
        ));
    }
    let code = if failed.is_empty() { 0 } else { 1 };
    if let Some((exe, args)) = uninstall {
        if std::process::Command::new(&exe).args(args).spawn().is_ok() {
            return code;
        }
    }
    // The .msi (or a build run from source): Windows removes the program from Installed apps.
    let _ = std::process::Command::new("explorer.exe").arg("ms-settings:appsfeatures").spawn();
    win::tell(
        "Lens's changes and data are gone. To remove the program too, pick Lens UI in Installed apps \
         and choose Uninstall.",
    );
    code
}

#[cfg(not(windows))]
fn run(_ask: Ask) -> i32 {
    eprintln!("Uninstall Lens completely runs on Windows only.");
    1
}

#[cfg(windows)]
mod win {
    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    fn message_box(text: &str, kind: u32) -> i32 {
        use windows::core::PCWSTR;
        use windows::Win32::UI::WindowsAndMessaging::{MessageBoxW, MESSAGEBOX_STYLE};
        let (t, c) = (wide(text), wide("Uninstall Lens"));
        unsafe { MessageBoxW(None, PCWSTR(t.as_ptr()), PCWSTR(c.as_ptr()), MESSAGEBOX_STYLE(kind)).0 }
    }

    const MB_OKCANCEL: u32 = 0x1;
    const MB_YESNO: u32 = 0x4;
    const MB_ICONWARNING: u32 = 0x30;
    const MB_ICONQUESTION: u32 = 0x20;
    const MB_ICONINFORMATION: u32 = 0x40;
    const MB_DEFBUTTON2: u32 = 0x100;
    const MB_TOPMOST: u32 = 0x4_0000;
    const IDOK: i32 = 1;
    const IDYES: i32 = 6;

    /// OK / Cancel, Cancel first: removing Lens is never one stray Enter away.
    pub(super) fn confirm(text: &str) -> bool {
        message_box(text, MB_OKCANCEL | MB_ICONWARNING | MB_DEFBUTTON2 | MB_TOPMOST) == IDOK
    }

    /// Yes / No, Yes first (keeping a backup is the safe answer).
    pub(super) fn yes_no(text: &str) -> bool {
        message_box(text, MB_YESNO | MB_ICONQUESTION | MB_TOPMOST) == IDYES
    }

    pub(super) fn tell(text: &str) {
        message_box(text, MB_ICONINFORMATION | MB_TOPMOST);
    }

    /// Deletes an HKCU key and everything under it. Fine when it isn't there.
    pub(super) fn delete_registry_key(subkey: &str) -> Result<String, String> {
        use windows::core::PCWSTR;
        use windows::Win32::Foundation::ERROR_FILE_NOT_FOUND;
        use windows::Win32::System::Registry::{RegDeleteTreeW, HKEY_CURRENT_USER};
        let k = wide(subkey);
        let rc = unsafe { RegDeleteTreeW(HKEY_CURRENT_USER, PCWSTR(k.as_ptr())) };
        if rc.is_ok() {
            Ok(format!("Deleted HKCU\\{subkey}"))
        } else if rc == ERROR_FILE_NOT_FOUND {
            Ok(format!("HKCU\\{subkey} was not there"))
        } else {
            Err(format!("Couldn't delete HKCU\\{subkey}: {}", rc.to_hresult().message()))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn args(a: &[&str]) -> Vec<String> {
        a.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn only_the_flag_starts_it() {
        assert_eq!(parse(&args(&[])), None);
        assert_eq!(parse(&args(&["--quit"])), None);
        assert_eq!(parse(&args(&["--yes", FLAG])), None, "the flag comes first, like the guardian's");
        assert_eq!(parse(&args(&[FLAG])), Some(Ask { quiet: false, keep_backup: false }));
        assert_eq!(parse(&args(&["--Uninstall-Completely", "--YES", "--keep-backup"])), Some(Ask { quiet: true, keep_backup: true }));
    }

    #[test]
    fn leftovers_are_lens_folders_only() {
        let dirs = leftover_dirs(
            Some(Path::new("L")),
            Some(Path::new("R")),
            Path::new("T"),
            Some(Path::new("I")),
        );
        for d in &dirs {
            let name = d.file_name().unwrap().to_string_lossy().to_lowercase();
            assert!(
                name.contains("lens") || name == "tools",
                "{} is not a folder Lens owns",
                d.display()
            );
        }
        // Never a whole profile folder, the install folder itself, or Lens's roaming data (that
        // one goes through delete_lens_data, which refuses unexpected paths and failed undos).
        assert!(!dirs.iter().any(|d| d == Path::new("L") || d == Path::new("R") || d == Path::new("T") || d == Path::new("I")));
        assert!(!dirs.contains(&Path::new("R").join("LensUI")));
        assert!(dirs.contains(&Path::new("L").join("com.lens.ui")), "WebView2 data goes too");
    }

    #[test]
    fn the_uninstaller_runs_without_questions_and_takes_the_data() {
        let (exe, a) = uninstaller(Path::new("I"));
        assert_eq!(exe, Path::new("I").join("uninstall.exe"));
        assert_eq!(a, ["/P", "/DELETEAPPDATA"]);
        let hooks = include_str!("../windows/hooks.nsh");
        assert!(hooks.contains("${GetOptions} $CMDLINE \"/DELETEAPPDATA\""), "the uninstaller reads the flag");
    }

    #[test]
    fn the_bundle_id_matches_tauri_conf() {
        let conf = include_str!("../tauri.conf.json");
        assert!(conf.contains("\"identifier\": \"com.lens.ui\""), "leftover_dirs names the WebView2 folder by the bundle id");
    }

    #[test]
    fn it_runs_before_lens_starts() {
        let lib = include_str!("lib.rs");
        let early = lib.find("full_uninstall::early_exit_code()").expect("lib.rs checks the flag");
        let shell = lib.find("win_uninstall::early_exit_code()").unwrap();
        assert!(early < shell, "checked before the installer's own flags, long before Lens starts");
    }
}
