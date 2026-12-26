//! Main-thread watch.
//!
//! Every Lens window talks to the backend through the main thread: WebView2 raises each page's
//! IPC requests there, Tauri runs every non-async `#[tauri::command]` there, and every window
//! call (show, hide, move) is answered there. When something holds the main thread, *every*
//! Lens window stops at once: the Dock, the Top Bar, Settings, Snip and the flyouts all freeze
//! together, and anything that waits for a page to answer (the load guard's heartbeat) wrongly
//! concludes the pages are dead.
//!
//! Campton's log showed exactly that after a snip: the Dock, Top Bar and desktop tab were all
//! judged "stopped answering" within a second of each other and reloaded while the main thread
//! was stuck, which lost their state and could end with the Windows taskbar restored.
//!
//! This module does two things:
//! * it names the culprit: a sync command, or a job sent to the main thread with [`on_main`], that
//!   holds it longer than [`SLOW_COMMAND`] is logged with its name, and a stall longer than
//!   [`STALL`] is logged with what was running at the time: that work, the window being built, or
//!   the whole PC having paused (this watch's own short sleep ran long too);
//! * it tells the load guard when the main thread is (or just was) stuck, so a page that could
//!   not answer because of it is not reloaded (`loadguard::liveness`).

use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

use tauri::AppHandle;

/// A sync command that holds the main thread this long is logged.
pub(crate) const SLOW_COMMAND: Duration = Duration::from_millis(250);
/// The main thread not answering a ping for this long is a stall.
pub(crate) const STALL: Duration = Duration::from_secs(2);
/// How often the watch pings the main thread.
const PING_EVERY: Duration = Duration::from_millis(500);
/// The same slow command is logged at most this often.
const SLOW_LOG_EVERY: Duration = Duration::from_secs(30);

fn epoch() -> Instant {
    static E: OnceLock<Instant> = OnceLock::new();
    *E.get_or_init(Instant::now)
}

/// Milliseconds since the first call, never 0 (0 means "none" in the atomics below).
fn now_ms() -> u64 {
    epoch().elapsed().as_millis() as u64 + 1
}

/// When the outstanding ping was sent (0: none outstanding).
static PING_SENT_MS: AtomicU64 = AtomicU64::new(0);
/// When the last stall ended (0: none yet).
static STALL_ENDED_MS: AtomicU64 = AtomicU64::new(0);
static STARTED: AtomicBool = AtomicBool::new(false);

/// What the main thread is running right now, and since when: the innermost last.
static RUNNING: Mutex<Vec<(String, Instant)>> = Mutex::new(Vec::new());
/// This watch's own sleep running this much over means the whole PC paused, not only Lens.
const PC_PAUSE: Duration = Duration::from_millis(1500);

fn slow_logged() -> &'static Mutex<HashMap<String, Instant>> {
    static M: OnceLock<Mutex<HashMap<String, Instant>>> = OnceLock::new();
    M.get_or_init(|| Mutex::new(HashMap::new()))
}

/// Pure: is a command that ran this long worth a log line?
pub(crate) fn is_slow(elapsed: Duration) -> bool {
    elapsed >= SLOW_COMMAND
}

/// Pure: log this slow command again? (`last`: when it was last logged.)
pub(crate) fn should_log_again(last: Option<Instant>, now: Instant) -> bool {
    last.map_or(true, |t| now.saturating_duration_since(t) >= SLOW_LOG_EVERY)
}

/// Pure: how long the outstanding ping has gone unanswered (`sent_ms` 0: none outstanding).
pub(crate) fn unanswered_for(sent_ms: u64, now_ms: u64) -> Option<Duration> {
    (sent_ms != 0).then(|| Duration::from_millis(now_ms.saturating_sub(sent_ms)))
}

/// Pure: the log line for a stall. `building`: windows being built now; `paused`: how long the
/// whole PC paused in it.
pub(crate) fn describe_stall(age: Duration, running: Option<(&str, Duration)>, building: &[String], paused: Duration) -> String {
    let what = match running {
        Some((name, d)) => format!("running {name} for {}ms", d.as_millis()),
        None if !building.is_empty() => format!("building the {} window", building.join(" and ")),
        None if !paused.is_zero() => format!("the whole PC paused for {:.1}s", paused.as_secs_f64()),
        None => "no Lens command is running, so a window call or an internal task holds it".to_string(),
    };
    format!(
        "[Lens UI] The main thread has not answered for {:.1}s ({what}). Every Lens window waits until it is free.",
        age.as_secs_f64()
    )
}

/// Runs `f` on the main thread, under a name the log can give when it takes too long. Use this
/// instead of `run_on_main_thread`.
pub(crate) fn on_main<R: tauri::Runtime>(app: &tauri::AppHandle<R>, name: &'static str, f: impl FnOnce() + Send + 'static) -> tauri::Result<()> {
    app.run_on_main_thread(move || {
        let _running = command_started(name);
        f();
    })
}

/// Marks a command as running on the main thread for as long as the guard lives.
pub(crate) struct CommandGuard {
    name: String,
    started: Instant,
}

/// Called by the IPC handler around every command. Sync commands run inside the handler, so
/// the guard spans the whole command; async ones return at once and are never reported.
pub(crate) fn command_started(name: &str) -> CommandGuard {
    let started = Instant::now();
    if let Ok(mut r) = RUNNING.lock() {
        r.push((name.to_string(), started));
    }
    CommandGuard { name: name.to_string(), started }
}

impl Drop for CommandGuard {
    fn drop(&mut self) {
        if let Ok(mut r) = RUNNING.lock() {
            if let Some(i) = r.iter().rposition(|(n, t)| *n == self.name && *t == self.started) {
                r.remove(i);
            }
        }
        let elapsed = self.started.elapsed();
        if !is_slow(elapsed) {
            return;
        }
        let now = Instant::now();
        let log = {
            let mut m = slow_logged().lock().unwrap_or_else(|e| e.into_inner());
            let again = should_log_again(m.get(&self.name).copied(), now);
            if again {
                m.insert(self.name.clone(), now);
            }
            again
        };
        if log {
            eprintln!(
                "[Lens UI] {} held the main thread for {}ms; every Lens window waited for it (make it async).",
                self.name,
                elapsed.as_millis()
            );
            crate::tester::log("warn", "mainthread", &format!("{} held the main thread {}ms", self.name, elapsed.as_millis()));
        }
    }
}

/// What is running on the main thread now, and for how long (never blocks).
pub(crate) fn running_command() -> Option<(String, Duration)> {
    RUNNING.try_lock().ok().and_then(|r| r.last().map(|(n, t)| (n.clone(), t.elapsed())))
}

/// How long the main thread has been stuck right now (None: it answers, or the watch is off).
pub(crate) fn stalled_for() -> Option<Duration> {
    unanswered_for(PING_SENT_MS.load(Ordering::SeqCst), now_ms()).filter(|d| *d >= STALL)
}

/// True while the main thread is stuck, or when a stall ended within `window`.
pub(crate) fn stalled_within(window: Duration) -> bool {
    if stalled_for().is_some() {
        return true;
    }
    let ended = STALL_ENDED_MS.load(Ordering::SeqCst);
    ended != 0 && now_ms().saturating_sub(ended) <= window.as_millis() as u64
}

/// Starts the watch thread once.
pub(crate) fn start(app: &AppHandle) {
    if STARTED.swap(true, Ordering::SeqCst) {
        return;
    }
    let app = app.clone();
    let _ = std::thread::Builder::new().name("lens-mainwatch".into()).spawn(move || {
        let mut reported: Option<Instant> = None;
        // How long the whole PC paused since the main thread last answered.
        let mut paused = Duration::ZERO;
        loop {
            let before = Instant::now();
            std::thread::sleep(PING_EVERY);
            crate::perf_counters::bump(crate::perf_counters::Counter::SafetyChecks);
            let over = before.elapsed().saturating_sub(PING_EVERY);
            let sent = PING_SENT_MS.load(Ordering::SeqCst);
            if sent == 0 {
                paused = Duration::ZERO;
                if let Some(at) = reported.take() {
                    eprintln!("[Lens UI] The main thread is free again after {:.1}s.", at.elapsed().as_secs_f64() + STALL.as_secs_f64());
                    STALL_ENDED_MS.store(now_ms(), Ordering::SeqCst);
                }
                PING_SENT_MS.store(now_ms(), Ordering::SeqCst);
                if app
                    .run_on_main_thread(|| PING_SENT_MS.store(0, Ordering::SeqCst))
                    .is_err()
                {
                    // The event loop is gone (quitting).
                    PING_SENT_MS.store(0, Ordering::SeqCst);
                    return;
                }
                continue;
            }
            if over >= PC_PAUSE {
                paused += over;
            }
            if let Some(age) = stalled_for() {
                if reported.is_none() {
                    let running = running_command();
                    let mut building: Vec<String> = crate::app::setup::windows_being_built();
                    building.sort_unstable();
                    let line = describe_stall(age, running.as_ref().map(|(n, d)| (n.as_str(), *d)), &building, paused);
                    eprintln!("{line}");
                    crate::tester::log("error", "mainthread", &line);
                    reported = Some(Instant::now());
                }
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_slow_commands_are_logged() {
        assert!(!is_slow(Duration::from_millis(20)));
        assert!(!is_slow(Duration::from_millis(249)));
        assert!(is_slow(Duration::from_millis(250)));
        assert!(is_slow(Duration::from_secs(4)));
    }

    #[test]
    fn the_same_slow_command_is_not_logged_on_every_call() {
        let now = Instant::now();
        assert!(should_log_again(None, now));
        assert!(!should_log_again(Some(now), now + Duration::from_secs(5)));
        assert!(should_log_again(Some(now), now + SLOW_LOG_EVERY));
    }

    #[test]
    fn a_ping_is_unanswered_only_while_outstanding() {
        assert_eq!(unanswered_for(0, 10_000), None);
        assert_eq!(unanswered_for(4_000, 10_000), Some(Duration::from_secs(6)));
        // A clock read just before the ping was stored never underflows.
        assert_eq!(unanswered_for(10_001, 10_000), Some(Duration::ZERO));
    }

    #[test]
    fn a_stall_names_the_command_holding_the_main_thread() {
        let none: [String; 0] = [];
        let line = describe_stall(Duration::from_millis(3400), Some(("snip_record_stop", Duration::from_millis(3300))), &none, Duration::ZERO);
        assert!(line.contains("3.4s"), "{line}");
        assert!(line.contains("snip_record_stop"), "{line}");
        let line = describe_stall(Duration::from_secs(5), None, &none, Duration::ZERO);
        assert!(line.contains("no Lens command"), "{line}");
        let line = describe_stall(Duration::from_secs(5), None, &["settings".to_string()], Duration::from_secs(3));
        assert!(line.contains("building the settings window"), "{line}");
        let line = describe_stall(Duration::from_secs(5), None, &none, Duration::from_secs(4));
        assert!(line.contains("the whole PC paused for 4.0s"), "{line}");
    }

    #[test]
    fn every_job_sent_to_the_main_thread_has_a_name() {
        // These run on the UI thread already or send nothing but an answer: the watch's own ping,
        // the load guard's, frame_guard's window call and the freeze used in tests.
        let allowed = ["mainwatch.rs", "loadguard.rs", "frame_guard.rs", "hang_cloak.rs"];
        fn walk(dir: &std::path::Path, out: &mut Vec<(String, String)>) {
            for e in std::fs::read_dir(dir).unwrap().flatten() {
                let p = e.path();
                if p.is_dir() {
                    walk(&p, out);
                } else if p.extension().is_some_and(|x| x == "rs") {
                    out.push((p.file_name().unwrap().to_string_lossy().into_owned(), std::fs::read_to_string(&p).unwrap_or_default()));
                }
            }
        }
        let mut files = Vec::new();
        walk(&std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("src"), &mut files);
        let call = concat!(".run_on_main", "_thread(");
        let unnamed: Vec<&String> = files.iter().filter(|(n, t)| !allowed.contains(&n.as_str()) && t.contains(call)).map(|(n, _)| n).collect();
        assert!(unnamed.is_empty(), "use mainwatch::on_main with a name in {unnamed:?}");
    }

    #[test]
    fn the_guard_records_and_clears_the_running_command() {
        {
            let _g = command_started("mainwatch_test_cmd");
            let r = running_command();
            // Another test may run a guard at the same moment; only check ours when it is there.
            if let Some((name, _)) = r {
                if name == "mainwatch_test_cmd" {
                    assert!(running_command().is_some());
                }
            }
        }
        assert_ne!(running_command().map(|(n, _)| n), Some("mainwatch_test_cmd".to_string()));
    }

    /// Every non-async `#[tauri::command]` in src-tauri/src: (file, name, body).
    fn sync_commands() -> Vec<(String, String, String)> {
        fn walk(dir: &std::path::Path, out: &mut Vec<(String, String)>) {
            for e in std::fs::read_dir(dir).unwrap().flatten() {
                let p = e.path();
                if p.is_dir() {
                    if p.file_name().is_some_and(|n| n == "tests") {
                        continue;
                    }
                    walk(&p, out);
                } else if p.extension().is_some_and(|x| x == "rs") {
                    out.push((p.display().to_string(), std::fs::read_to_string(&p).unwrap_or_default()));
                }
            }
        }
        let mut files = Vec::new();
        walk(&std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("src"), &mut files);
        let mut out = Vec::new();
        for (path, text) in files {
            let mut rest = text.as_str();
            while let Some(i) = rest.find("#[tauri::command") {
                let after = &rest[i..];
                let attr_end = after.find(']').unwrap_or(0);
                let attr = &after[..attr_end];
                let Some(fn_at) = after.find("fn ") else { break };
                let head = &after[..fn_at];
                let name: String = after[fn_at + 3..].chars().take_while(|c| c.is_alphanumeric() || *c == '_').collect();
                // The body: from the first '{' after the signature to its matching '}'.
                let mut body = String::new();
                if let Some(open) = after[fn_at..].find('{') {
                    let mut depth = 0;
                    for (k, c) in after[fn_at + open..].char_indices() {
                        match c {
                            '{' => depth += 1,
                            '}' => {
                                depth -= 1;
                                if depth == 0 {
                                    body = after[fn_at + open..fn_at + open + k].to_string();
                                    break;
                                }
                            }
                            _ => {}
                        }
                    }
                }
                if !attr.contains("async") && !head.contains("async ") {
                    out.push((path.clone(), name, body));
                }
                rest = &after[fn_at + 3..];
            }
        }
        out
    }

    #[test]
    fn sync_commands_never_wait_on_the_main_thread() {
        // A non-async command runs on the main thread, and every Lens window waits while it does.
        // Waiting for a program to finish (ffmpeg stopping a recording, converting a GIF) or
        // sleeping there froze the whole desktop. Mark such a command `#[tauri::command(async)]`.
        let commands = sync_commands();
        assert!(commands.len() > 100, "the scan found the commands ({})", commands.len());
        let mut offenders = Vec::new();
        for (path, name, body) in &commands {
            if body.contains("thread::spawn") || body.contains("spawn_blocking") {
                continue; // the wait happens on another thread
            }
            let runs_and_waits = body.contains("Command::new") && (body.contains(".status()") || body.contains(".output()") || body.contains(".wait()"));
            if runs_and_waits || body.contains("thread::sleep(") || body.contains(".recv()") {
                offenders.push(format!("{name} ({path})"));
            }
        }
        assert!(offenders.is_empty(), "sync commands that block the main thread: {offenders:#?}");
    }

    #[test]
    fn without_the_watch_nothing_counts_as_stalled() {
        // Unit tests never start the watch thread: no ping is outstanding.
        assert!(stalled_for().is_none());
    }
}
