//! Keeps development builds out of Windows sign-in (B-21).
//!
//! A debug build (`src-tauri\target\debug\lens-ui.exe`) loads its pages from the Vite dev server
//! (`devUrl`, http://localhost:1420). Registered under `HKCU\...\Run` it starts at sign-in with no
//! dev server, and every Lens window shows WebView2's "can't reach this page" screen on top of the
//! desktop. This module:
//! - refuses to register a development build to start with Windows ([`startup_block_reason`]);
//! - removes a stale `Run\LensUI` entry that points at a debug build, at every launch;
//! - makes a debug build that was started at sign-in clean up after itself and exit;
//! - checks the dev server is up before a debug build creates any window.

use std::time::{Duration, Instant};

/// Added to the `Run` command so a sign-in launch can be told apart from a manual one.
pub(crate) const AUTOSTART_ARG: &str = "--autostart";

/// Shown wherever "Start with Windows" can be turned on from a development build.
pub(crate) const DEV_BUILD_MESSAGE: &str =
    "Start with Windows needs the installed or release build. Run Build-Lens-UI.bat first.";

/// The same in Lens Live (docs/plans/lens-live.md), whose settings the installed Lens shares.
pub(crate) const LENS_LIVE_MESSAGE: &str = "Only the installed Lens can start with Windows. This is Lens Live.";

#[cfg(windows)]
const RUN_KEY: &str = "Software\\Microsoft\\Windows\\CurrentVersion\\Run";
#[cfg(windows)]
const RUN_APPROVED_KEY: &str =
    "Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run";
#[cfg(windows)]
const RUN_VALUE: &str = "LensUI";

/// True for a program path inside a Cargo debug build folder.
pub(crate) fn is_dev_exe_path(path: &str) -> bool {
    let p = path.replace('/', "\\").to_lowercase();
    p.contains("\\target\\debug\\")
}

/// The program path of a `Run` value: the quoted part, or everything before the first ` --`.
pub(crate) fn run_value_exe(value: &str) -> String {
    let v = value.trim();
    if let Some(rest) = v.strip_prefix('"') {
        return rest.split('"').next().unwrap_or("").to_string();
    }
    match v.find(" --") {
        Some(i) => v[..i].trim().to_string(),
        None => v.to_string(),
    }
}

/// True when a `Run` value would start a development build.
pub(crate) fn run_value_is_dev(value: &str) -> bool {
    is_dev_exe_path(&run_value_exe(value))
}

/// The `Run` command Lens writes: the quoted program and [`AUTOSTART_ARG`].
pub(crate) fn run_value_for(exe: &str) -> String {
    format!("\"{}\" {}", exe, AUTOSTART_ARG)
}

pub(crate) fn has_autostart_arg<I, S>(args: I) -> bool
where
    I: IntoIterator<Item = S>,
    S: AsRef<str>,
{
    args.into_iter().any(|a| a.as_ref().eq_ignore_ascii_case(AUTOSTART_ARG))
}

/// Why "Start with Windows" can't be turned on for this program, if it can't.
pub(crate) fn startup_block_reason_for(exe: &str, debug_build: bool) -> Option<String> {
    if debug_build || is_dev_exe_path(exe) {
        return Some(DEV_BUILD_MESSAGE.to_string());
    }
    if exe.trim().is_empty() {
        return Some("Lens could not find its own program file.".to_string());
    }
    None
}

fn current_exe_string() -> String {
    std::env::current_exe()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_default()
}

/// Lens Live: a release build with its pages on the dev server.
fn is_lens_live() -> bool {
    cfg!(not(debug_assertions)) && tauri::is_dev()
}

/// Why "Start with Windows" can't be turned on right now, if it can't. Lens Live used to take the
/// installed Lens's place at sign-in, found no dev server there and ended, so no Lens started.
pub(crate) fn startup_block_reason() -> Option<String> {
    if is_lens_live() {
        return Some(LENS_LIVE_MESSAGE.to_string());
    }
    startup_block_reason_for(&current_exe_string(), cfg!(debug_assertions))
}

/// Settings asks this before offering "Start with Windows".
#[tauri::command]
pub(crate) fn startup_block_reason_cmd() -> Option<String> {
    startup_block_reason()
}

/// Deletes `Run\LensUI` (and its Task Manager on/off switch) when it points at a debug build, and
/// gives the place back to the installed Lens when Lens Live finds itself there.
/// Runs at every launch, from any build. Returns true when something was changed.
#[cfg(windows)]
pub(crate) fn heal_stale_run_entry() -> bool {
    let Some(value) = crate::win_shell::read_hkcu_string(RUN_KEY, RUN_VALUE) else {
        return false;
    };
    if is_lens_live() && run_value_exe(&value).eq_ignore_ascii_case(&current_exe_string()) {
        let installed = format!("{}\\Lens UI\\lens-ui.exe", std::env::var("LOCALAPPDATA").unwrap_or_default());
        if std::path::Path::new(&installed).is_file() {
            return crate::win_shell::write_hkcu_string(RUN_KEY, RUN_VALUE, &run_value_for(&installed)).is_ok();
        }
    } else if !run_value_is_dev(&value) {
        return false;
    }
    crate::win_shell::delete_hkcu_value(RUN_KEY, RUN_VALUE);
    crate::win_shell::delete_hkcu_value(RUN_APPROVED_KEY, RUN_VALUE);
    eprintln!("[Lens UI] Removed a start-with-Windows entry that pointed at a development build.");
    true
}

#[cfg(not(windows))]
pub(crate) fn heal_stale_run_entry() -> bool {
    false
}

/// Writes Lens's own `Run` entry, and the key it goes in: a new Windows account can be without one,
/// and there the switch was on while nothing started Lens.
#[cfg(windows)]
pub(crate) fn add_run_entry() -> Result<(), String> {
    crate::win_shell::write_hkcu_string(RUN_KEY, RUN_VALUE, &run_value_for(&current_exe_string()))
}

/// Removes Lens's own `Run` entry and its Task Manager switch.
#[cfg(windows)]
pub(crate) fn remove_run_entry() {
    crate::win_shell::delete_hkcu_value(RUN_KEY, RUN_VALUE);
    crate::win_shell::delete_hkcu_value(RUN_APPROVED_KEY, RUN_VALUE);
}

#[cfg(not(windows))]
pub(crate) fn remove_run_entry() {}

// ---------------------------------------------------------------------------------------------
// "Start with Windows" is the only thing that starts Lens at sign-in (docs/plans/clean-startup.md)
// ---------------------------------------------------------------------------------------------

/// What a start does with Lens's `Run` entry, given the stored "Start with Windows" setting.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum RunEntryFix {
    Leave,
    /// The setting is off but an entry is left (an older Lens, another copy of Lens, a restored
    /// backup): it goes, and a sign-in start that came from it stops before anything shows.
    Remove,
    /// An entry from an older Lens without [`AUTOSTART_ARG`]: its starts looked like a click on
    /// the shortcut, so they skipped the sign-in wait and the "Start Lens?" card. Rewritten.
    AddArg(String),
}

/// Pure: the fix for `value` (the `Run\LensUI` value, if any). `setting_on` is None when the
/// settings could not be read, and then nothing is touched.
pub(crate) fn run_entry_fix(value: Option<&str>, setting_on: Option<bool>) -> RunEntryFix {
    let (Some(v), Some(on)) = (value, setting_on) else {
        return RunEntryFix::Leave;
    };
    if !on {
        return RunEntryFix::Remove;
    }
    let rest = v.trim().strip_prefix('"').map(|r| r.split_once('"').map_or("", |(_, a)| a)).unwrap_or(v);
    if has_autostart_arg(rest.split_whitespace()) {
        RunEntryFix::Leave
    } else {
        RunEntryFix::AddArg(run_value_for(&run_value_exe(v)))
    }
}

/// Pure: the stored "Start with Windows" switch in the settings file's text (None: unreadable).
pub(crate) fn stored_run_on_startup(config_text: &str) -> Option<bool> {
    let doc: serde_json::Value = serde_json::from_str(config_text).ok()?;
    Some(doc.get("func")?.get("runOnStartup").and_then(|v| v.as_bool()).unwrap_or(false))
}

/// Every start, before the sign-in wait: brings the `Run` entry in line with the setting. A
/// sign-in start whose setting is off removes the entry and returns an exit code: nothing of Lens
/// starts, shows or hooks, and the next sign-in is plain Windows.
pub(crate) fn respect_startup_setting(running_as_shell: bool) -> Option<i32> {
    #[cfg(windows)]
    {
        let value = crate::win_shell::read_hkcu_string(RUN_KEY, RUN_VALUE);
        let setting = std::fs::read_to_string(crate::config::config_path())
            .ok()
            .and_then(|t| stored_run_on_startup(&t));
        match run_entry_fix(value.as_deref(), setting) {
            RunEntryFix::Leave => {}
            RunEntryFix::Remove => {
                remove_run_entry();
                eprintln!("[Lens UI] Start with Windows is off: removed the sign-in entry that was left.");
            }
            RunEntryFix::AddArg(v) => {
                if crate::win_shell::write_hkcu_string(RUN_KEY, RUN_VALUE, &v).is_ok() {
                    eprintln!("[Lens UI] Updated the sign-in entry so a sign-in start waits and asks first.");
                }
            }
        }
        if !running_as_shell && has_autostart_arg(std::env::args()) && setting == Some(false) {
            eprintln!("[Lens UI] Started at sign-in although Start with Windows is off; not starting.");
            return Some(0);
        }
    }
    let _ = running_as_shell;
    None
}

/// Set just before an update installs: the installer starts the new Lens with this Lens's own
/// arguments, so after an update chosen at a sign-in start it would wait and ask "Start Lens?"
/// all over again, seconds after the person was using Lens.
fn update_restart_marker() -> std::path::PathBuf {
    crate::config::config_dir().join("update-restart.marker")
}

/// How long the marker counts: an installer that takes longer than this is not "a second ago".
pub(crate) const UPDATE_RESTART_FRESH: Duration = Duration::from_secs(10 * 60);

pub(crate) fn note_update_restart() {
    let _ = std::fs::write(update_restart_marker(), b"1");
}

/// The update didn't install, so the next start is the same version again.
pub(crate) fn forget_update_restart() {
    let _ = std::fs::remove_file(update_restart_marker());
}

/// Pure: a marker written `age` ago still counts.
pub(crate) fn update_restart_fresh(age: Option<Duration>) -> bool {
    age.is_some_and(|a| a <= UPDATE_RESTART_FRESH)
}

/// True once for the start that follows an update install (the marker is used up).
pub(crate) fn take_update_restart() -> bool {
    static TAKEN: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    *TAKEN.get_or_init(|| {
        let path = update_restart_marker();
        let age = std::fs::metadata(&path)
            .and_then(|m| m.modified())
            .ok()
            .and_then(|t| std::time::SystemTime::now().duration_since(t).ok());
        let exists = path.exists();
        if exists {
            let _ = std::fs::remove_file(&path);
        }
        exists && update_restart_fresh(age)
    })
}

/// A development build started at sign-in (by the `Run` entry or as the shell) undoes that
/// registration and exits before creating any window. Returns the exit code when it should exit.
pub(crate) fn dev_signin_exit_code(running_as_shell: bool) -> Option<i32> {
    if !cfg!(debug_assertions) {
        return None;
    }
    if !(has_autostart_arg(std::env::args()) || running_as_shell) {
        return None;
    }
    // The end-to-end test runs a debug build with --autostart to exercise the sign-in gate.
    if !running_as_shell && std::env::var_os("LENS_E2E_ALLOW_AUTOSTART").is_some() {
        return None;
    }
    remove_run_entry();
    if running_as_shell {
        let _ = crate::win_shell::disable_shell_mode();
        let _ = crate::win_shell::start_explorer_as_shell(false, true);
    }
    eprintln!("[Lens UI] A development build was started at sign-in; removed that and exiting.");
    Some(0)
}

// ---------------------------------------------------------------------------------------------
// Dev server check (debug builds)
// ---------------------------------------------------------------------------------------------

/// The port of `build.devUrl` in tauri.conf.json (1420 when it can't be read).
pub(crate) fn dev_port_from_conf(conf: &str) -> u16 {
    serde_json::from_str::<serde_json::Value>(conf)
        .ok()
        .and_then(|v| v["build"]["devUrl"].as_str().map(str::to_string))
        .and_then(|url| dev_port_from_url(&url))
        .unwrap_or(1420)
}

/// The port of an http(s) URL with an explicit port.
pub(crate) fn dev_port_from_url(url: &str) -> Option<u16> {
    let after_scheme = url.split("://").nth(1)?;
    let host_port = after_scheme.split('/').next()?;
    let port = host_port.rsplit(':').next()?;
    port.parse().ok()
}

fn dev_port() -> u16 {
    dev_port_from_conf(include_str!("../../tauri.conf.json"))
}

/// True when something is listening on the dev server port (IPv4 or IPv6 loopback).
pub(crate) fn dev_server_reachable(timeout: Duration) -> bool {
    use std::net::{SocketAddr, TcpStream};
    let port = dev_port();
    let addrs: [SocketAddr; 2] = [
        SocketAddr::from(([127, 0, 0, 1], port)),
        SocketAddr::from(([0, 0, 0, 0, 0, 0, 0, 1], port)),
    ];
    addrs.iter().any(|a| TcpStream::connect_timeout(a, timeout).is_ok())
}

/// Waits up to `total` for the dev server.
pub(crate) fn wait_for_dev_server(total: Duration) -> bool {
    let started = Instant::now();
    loop {
        if dev_server_reachable(Duration::from_millis(400)) {
            return true;
        }
        if started.elapsed() >= total {
            return false;
        }
        std::thread::sleep(Duration::from_millis(500));
    }
}

/// Dev-server builds only: when the dev server isn't running, explain and return an exit code
/// instead of opening windows that would show WebView2's error page over the desktop.
pub(crate) fn dev_server_exit_code() -> Option<i32> {
    // Only builds that load from the dev server (`tauri dev`); `tauri build --debug` bundles
    // its pages and doesn't need one.
    if !tauri::is_dev() {
        return None;
    }
    if wait_for_dev_server(Duration::from_secs(10)) {
        return None;
    }
    let message = format!(
        "This is a development build of Lens, and its dev server (http://localhost:{}) is not \
running, so Lens can't load its windows.\n\nStart it with Launch-Lens-UI.bat, or build the \
standalone version with Build-Lens-UI.bat.",
        dev_port()
    );
    eprintln!("[Lens UI] {}", message.replace('\n', " "));
    crate::app::loadguard::notify(&message);
    Some(1)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_run_entry_follows_the_setting() {
        let new = r#""C:\Lens UI\lens-ui.exe" --autostart"#;
        let old = r#""C:\Lens UI\lens-ui.exe""#;
        assert_eq!(run_entry_fix(None, Some(true)), RunEntryFix::Leave, "no entry: setup adds it");
        assert_eq!(run_entry_fix(Some(new), None), RunEntryFix::Leave, "unreadable settings: hands off");
        assert_eq!(run_entry_fix(Some(new), Some(true)), RunEntryFix::Leave);
        assert_eq!(run_entry_fix(Some(new), Some(false)), RunEntryFix::Remove, "setting off wins");
        assert_eq!(run_entry_fix(Some(old), Some(false)), RunEntryFix::Remove);
        assert_eq!(
            run_entry_fix(Some(old), Some(true)),
            RunEntryFix::AddArg(r#""C:\Lens UI\lens-ui.exe" --autostart"#.to_string()),
            "an older entry gets the sign-in flag"
        );
        // A folder named like the flag is still a program path, not the flag.
        let odd = r#""C:\--autostart\lens-ui.exe""#;
        assert!(matches!(run_entry_fix(Some(odd), Some(true)), RunEntryFix::AddArg(_)));
    }

    #[test]
    fn reads_the_stored_start_with_windows_switch() {
        assert_eq!(stored_run_on_startup(r#"{"func":{"runOnStartup":true}}"#), Some(true));
        assert_eq!(stored_run_on_startup(r#"{"func":{"runOnStartup":false}}"#), Some(false));
        assert_eq!(stored_run_on_startup(r#"{"func":{}}"#), Some(false), "default is off");
        assert_eq!(stored_run_on_startup(r#"{}"#), None);
        assert_eq!(stored_run_on_startup("not json"), None);
    }

    #[test]
    fn only_a_recent_update_skips_the_ask() {
        assert!(update_restart_fresh(Some(Duration::from_secs(5))));
        assert!(!update_restart_fresh(Some(UPDATE_RESTART_FRESH + Duration::from_secs(1))));
        assert!(!update_restart_fresh(None));
    }

    #[test]
    fn detects_debug_build_paths() {
        assert!(is_dev_exe_path(r"C:\Users\a\Desktop\Seelen\src-tauri\target\debug\lens-ui.exe"));
        assert!(is_dev_exe_path(r"c:\x\TARGET\DEBUG\lens-ui.exe"));
        assert!(is_dev_exe_path("/home/a/src-tauri/target/debug/lens-ui"));
        assert!(!is_dev_exe_path(r"C:\x\src-tauri\target\release\lens-ui.exe"));
        assert!(!is_dev_exe_path(r"C:\Program Files\Lens UI\lens-ui.exe"));
        assert!(!is_dev_exe_path(r"C:\debug\lens-ui.exe"));
    }

    #[test]
    fn parses_run_values() {
        let old = r#""C:\Users\a\Desktop\Seelen\src-tauri\target\debug\lens-ui.exe""#;
        assert!(run_value_is_dev(old));
        assert_eq!(
            run_value_exe(r#""C:\Program Files\Lens UI\lens-ui.exe" --autostart"#),
            r"C:\Program Files\Lens UI\lens-ui.exe"
        );
        assert!(!run_value_is_dev(r#""C:\Program Files\Lens UI\lens-ui.exe" --autostart"#));
        assert!(run_value_is_dev(r"C:\a\target\debug\lens-ui.exe --autostart"));
        assert_eq!(run_value_exe(r"C:\a\lens-ui.exe"), r"C:\a\lens-ui.exe");
    }

    #[test]
    fn run_value_round_trips_and_is_detectable() {
        let v = run_value_for(r"C:\Program Files\Lens UI\lens-ui.exe");
        assert_eq!(v, r#""C:\Program Files\Lens UI\lens-ui.exe" --autostart"#);
        assert_eq!(run_value_exe(&v), r"C:\Program Files\Lens UI\lens-ui.exe");
        assert!(has_autostart_arg(v.split_whitespace().map(|s| s.trim_matches('"'))));
        assert!(has_autostart_arg(["lens-ui.exe", "--AUTOSTART"]));
        assert!(!has_autostart_arg(["lens-ui.exe", "--ask", "hi"]));
    }

    #[test]
    fn blocks_startup_for_dev_builds() {
        assert_eq!(
            startup_block_reason_for(r"C:\Program Files\Lens UI\lens-ui.exe", true).as_deref(),
            Some(DEV_BUILD_MESSAGE)
        );
        assert!(startup_block_reason_for(r"C:\a\target\debug\lens-ui.exe", false).is_some());
        assert!(startup_block_reason_for(r"C:\Program Files\Lens UI\lens-ui.exe", false).is_none());
        assert!(startup_block_reason_for("", false).is_some());
        // Lens Live is a release build, so nothing but is_dev tells it apart from the installed Lens.
        let src = include_str!("autostart_guard.rs");
        let ask = &src[src.find("fn is_lens_live()").unwrap()..src.find("fn startup_block_reason_cmd").unwrap()];
        assert!(ask.contains("cfg!(not(debug_assertions)) && tauri::is_dev()") && ask.contains("if is_lens_live()"));
    }

    #[test]
    fn reads_the_dev_port() {
        assert_eq!(dev_port_from_url("http://localhost:1420"), Some(1420));
        assert_eq!(dev_port_from_url("http://127.0.0.1:5173/"), Some(5173));
        assert_eq!(dev_port_from_url("http://localhost"), None);
        assert_eq!(dev_port_from_conf(r#"{"build":{"devUrl":"http://localhost:1999"}}"#), 1999);
        assert_eq!(dev_port_from_conf("not json"), 1420);
        assert_eq!(dev_port(), 1420);
    }
}
