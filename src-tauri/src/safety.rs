//! Processes Lens never ends, whoever asks (Force quit, Lens Monitor's End task, an agent):
//! Windows itself, Explorer, and security software (docs/SAFETY_STANDARDS.md S3). Ending one of
//! these takes down the desktop, crashes Windows or switches protection off.

/// Lower-case image names that are never ended.
pub const PROTECTED: &[&str] = &[
    // Windows' core: ending these crashes or signs out the session.
    "system", "registry", "smss.exe", "csrss.exe", "wininit.exe", "winlogon.exe", "services.exe", "lsass.exe",
    "lsaiso.exe", "svchost.exe", "fontdrvhost.exe", "dwm.exe", "memcompression", "secure system", "sihost.exe",
    "ctfmon.exe", "audiodg.exe", "spoolsv.exe", "wudfhost.exe", "dllhost.exe", "runtimebroker.exe",
    "taskhostw.exe", "conhost.exe", "userinit.exe", "logonui.exe", "lockapp.exe",
    // The desktop and taskbar.
    "explorer.exe", "shellexperiencehost.exe", "startmenuexperiencehost.exe", "searchhost.exe",
    "searchapp.exe", "textinputhost.exe", "shellhost.exe",
    // Security software.
    "msmpeng.exe", "nissrv.exe", "securityhealthservice.exe", "securityhealthsystray.exe", "mssense.exe",
    "smartscreen.exe", "mpdefendercoreservice.exe",
];

/// True for an image name (with or without a folder) Lens must never end.
pub fn is_protected_name(name: &str) -> bool {
    let base = name.rsplit(['\\', '/']).next().unwrap_or(name).trim().to_ascii_lowercase();
    PROTECTED.contains(&base.as_str())
}

/// True for a process id Lens must never end: low system ids, Lens itself, and any protected name.
/// A process that can't be looked up counts as protected.
pub fn is_protected_pid(pid: u32) -> bool {
    if pid < 100 || pid == std::process::id() {
        return true;
    }
    let mut sys = sysinfo::System::new();
    let p = sysinfo::Pid::from_u32(pid);
    sys.refresh_processes(sysinfo::ProcessesToUpdate::Some(&[p]), true);
    match sys.process(p) {
        Some(proc_) => is_protected_name(&proc_.name().to_string_lossy()),
        None => true,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn explorer_and_windows_core_are_protected() {
        for n in ["explorer.exe", "EXPLORER.EXE", r"C:\Windows\explorer.exe", "csrss.exe", "lsass.exe", "MsMpEng.exe", "svchost.exe"] {
            assert!(is_protected_name(n), "{n}");
        }
        for n in ["notepad.exe", "chrome.exe", r"C:\Games\game.exe", "lens-ui.exe"] {
            assert!(!is_protected_name(n), "{n}");
        }
        assert!(is_protected_pid(4) && is_protected_pid(std::process::id()));
    }
}
