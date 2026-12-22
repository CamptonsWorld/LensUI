//! Why Lens ended (docs/FAILSAFE.md §11). A Lens that is killed or crashes in native code writes
//! nothing itself: no panic report, often no Windows error event. The guardian reads the exit
//! code of the process it watched and keeps one line per end in
//! `%APPDATA%\LensUI\crashes\exits.log`, and when it closes a frozen Lens it first keeps a small
//! snapshot of it (a minidump, the newest three) in the same folder.

use std::path::PathBuf;

/// The most snapshots of frozen Lenses kept.
pub const KEEP_DUMPS: usize = 3;
const LOG_MAX_BYTES: u64 = 64 * 1024;

/// Pure: a plain reason for a process exit code.
pub fn reason(code: u32) -> &'static str {
    match code {
        0 => "it exited normally",
        1 => "it was ended from outside (Task Manager, taskkill, or the guardian after a freeze)",
        0xFFFF_FFFF => "it was ended from outside (PowerShell's Stop-Process or another program)",
        0x4000_0015 => "it aborted itself (fatal error)",
        0xC000_0005 => "it crashed: access violation",
        0xC000_00FD => "it crashed: stack overflow",
        0xC000_0409 => "it crashed: fail-fast or abort (stack buffer overrun, a Rust abort, or a WebView2 fail-fast)",
        0xC000_0374 => "it crashed: heap corruption",
        0xC000_001D => "it crashed: illegal instruction",
        0xC000_0094 => "it crashed: integer divide by zero",
        0xC000_0017 | 0xC000_009A => "it ran out of memory",
        0xC000_013A => "it was ended by Ctrl+C or its console closing",
        0xC000_0142 => "it could not start (DLL initialisation failed)",
        0xCFFF_FFFF => "it was ended by Windows (the app stopped responding and was closed)",
        0x8000_0003 => "it hit a breakpoint",
        _ if code & 0xC000_0000 == 0xC000_0000 => "it crashed (a Windows exception code)",
        _ => "it exited with an unusual code",
    }
}

/// Pure: `0xC0000005 (it crashed: access violation)`.
pub fn describe(code: u32) -> String {
    if code < 0x1000 {
        format!("exit code {code}, {}", reason(code))
    } else {
        format!("exit code 0x{code:08X}, {}", reason(code))
    }
}

/// Pure: one line of exits.log.
pub fn line(unix_secs: u64, pid: u32, code: u32, clean: bool) -> String {
    let how = if clean { "after putting things back" } else { "without putting things back" };
    format!("{unix_secs} Lens {pid} ended {how}: {}", describe(code))
}

pub fn crashes_dir() -> PathBuf {
    #[cfg(test)]
    {
        std::env::temp_dir().join(format!("lensui-test-{}", std::process::id())).join("crashes")
    }
    #[cfg(not(test))]
    {
        crate::config::config_dir().join("crashes")
    }
}

/// One line in exits.log (kept under 64 KB, one older file kept).
pub fn record(pid: u32, code: u32, clean: bool) {
    use std::io::Write;
    let dir = crashes_dir();
    let _ = std::fs::create_dir_all(&dir);
    let path = dir.join("exits.log");
    if std::fs::metadata(&path).map(|m| m.len() > LOG_MAX_BYTES).unwrap_or(false) {
        let _ = std::fs::rename(&path, dir.join("exits.old.log"));
    }
    let secs = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(&path) {
        let _ = writeln!(f, "{}", line(secs, pid, code, clean));
    }
    if !clean || code != 0 {
        super::log(&format!("Lens {pid}: {}", describe(code)));
    }
}

/// Pure: which dumps to delete so only the newest `keep` remain (names sort by time).
pub fn dumps_to_prune(mut names: Vec<String>, keep: usize) -> Vec<String> {
    names.retain(|n| n.starts_with("frozen-") && n.ends_with(".dmp"));
    names.sort();
    let extra = names.len().saturating_sub(keep);
    names.into_iter().take(extra).collect()
}

/// Writes a minidump of the process `pid` (threads and their stacks, no full memory) into the
/// crashes folder and keeps the newest three. Returns the file name.
#[cfg(windows)]
pub fn write_minidump(pid: u32) -> Option<String> {
    #[link(name = "dbghelp")]
    extern "system" {
        #[link_name = "MiniDumpWriteDump"]
        fn guardian_MiniDumpWriteDump(
            process: isize,
            pid: u32,
            file: isize,
            kind: u32,
            exception: *const std::ffi::c_void,
            user: *const std::ffi::c_void,
            callback: *const std::ffi::c_void,
        ) -> i32;
    }
    #[link(name = "kernel32")]
    extern "system" {
        #[link_name = "OpenProcess"]
        fn guardian_dump_OpenProcess(access: u32, inherit: i32, pid: u32) -> isize;
        #[link_name = "CloseHandle"]
        fn guardian_dump_CloseHandle(h: isize) -> i32;
    }
    const PROCESS_QUERY_INFORMATION: u32 = 0x0400;
    const PROCESS_VM_READ: u32 = 0x0010;
    const MINIDUMP_NORMAL: u32 = 0x0000_0000;
    const MINIDUMP_WITH_THREAD_INFO: u32 = 0x0000_1000;
    use std::os::windows::io::AsRawHandle;

    let dir = crashes_dir();
    std::fs::create_dir_all(&dir).ok()?;
    let ms = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0);
    let name = format!("frozen-{ms:015}-{pid}.dmp");
    let path = dir.join(&name);
    let file = std::fs::File::create(&path).ok()?;
    let ok = unsafe {
        let h = guardian_dump_OpenProcess(PROCESS_QUERY_INFORMATION | PROCESS_VM_READ, 0, pid);
        if h == 0 {
            false
        } else {
            let r = guardian_MiniDumpWriteDump(
                h,
                pid,
                file.as_raw_handle() as isize,
                MINIDUMP_NORMAL | MINIDUMP_WITH_THREAD_INFO,
                std::ptr::null(),
                std::ptr::null(),
                std::ptr::null(),
            );
            guardian_dump_CloseHandle(h);
            r != 0
        }
    };
    drop(file);
    if !ok {
        let _ = std::fs::remove_file(&path);
        return None;
    }
    if let Ok(rd) = std::fs::read_dir(&dir) {
        let names = rd.flatten().map(|e| e.file_name().to_string_lossy().to_string()).collect();
        for old in dumps_to_prune(names, KEEP_DUMPS) {
            let _ = std::fs::remove_file(dir.join(old));
        }
    }
    Some(name)
}

#[cfg(not(windows))]
pub fn write_minidump(_pid: u32) -> Option<String> {
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exit_codes_get_a_plain_reason() {
        assert_eq!(describe(1), "exit code 1, it was ended from outside (Task Manager, taskkill, or the guardian after a freeze)");
        assert!(describe(0xFFFF_FFFF).contains("ended from outside"), "Stop-Process is not a crash");
        assert_eq!(describe(0xC000_0005), "exit code 0xC0000005, it crashed: access violation");
        assert!(describe(0xC000_00FD).contains("stack overflow"));
        assert!(describe(0xC000_0409).contains("fail-fast"));
        assert!(describe(0xCFFF_FFFF).contains("stopped responding"));
        assert!(describe(0xC0DE_0001).contains("Windows exception"));
        assert!(describe(42).contains("unusual"));
    }

    #[test]
    fn an_exit_line_says_how_it_ended() {
        assert_eq!(line(100, 7, 0, true), "100 Lens 7 ended after putting things back: exit code 0, it exited normally");
        assert!(line(100, 7, 1, false).contains("without putting things back: exit code 1"));
    }

    #[test]
    fn exits_are_logged() {
        record(77, 0xC000_0005, false);
        let text = std::fs::read_to_string(crashes_dir().join("exits.log")).unwrap();
        assert!(text.contains("Lens 77 ended without putting things back: exit code 0xC0000005"));
    }

    #[test]
    fn only_the_newest_three_dumps_are_kept() {
        let names = vec![
            "frozen-000000000000001-1.dmp".to_string(),
            "frozen-000000000000004-1.dmp".to_string(),
            "exits.log".to_string(),
            "frozen-000000000000002-1.dmp".to_string(),
            "frozen-000000000000003-1.dmp".to_string(),
            "crash-000000000000009.txt".to_string(),
        ];
        assert_eq!(dumps_to_prune(names, KEEP_DUMPS), vec!["frozen-000000000000001-1.dmp".to_string()]);
    }
}
