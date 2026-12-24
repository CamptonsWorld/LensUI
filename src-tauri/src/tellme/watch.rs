//! The list of what Lens is waiting for, and the thread that looks (docs/plans/tell-me-when.md).
//! The thread runs only while something is waited for.

use super::*;
use std::sync::{Mutex, MutexGuard, OnceLock};
use std::time::Duration;
use tauri::{AppHandle, Emitter};

/// The list changed (`Vec<Waiting>`).
pub const EV_LIST: &str = "lens://tellme";
/// Something has happened ([`News`]).
pub const EV_TOLD: &str = "lens://told";

/// How often Lens looks: at first, after ten minutes, and when all there is to do is read a window.
const LOOK_MS: u64 = 2_000;
const LATER_MS: u64 = 5_000;
const SOON_MS: i64 = 10 * 60_000;
/// How far each has got is written down this often. A restart of Lens loses no more than that.
const KEEP_MS: i64 = 60_000;

pub fn now_ms() -> i64 {
    crate::coreapps::now_ms()
}

struct State {
    waits: Waits,
    running: bool,
}

fn path() -> std::path::PathBuf {
    crate::config::config_dir().join("tellme.json")
}

fn state() -> MutexGuard<'static, State> {
    static S: OnceLock<Mutex<State>> = OnceLock::new();
    S.get_or_init(|| Mutex::new(State { waits: crate::keep::load(&path()), running: false })).lock().unwrap_or_else(|e| e.into_inner())
}

fn keep(waits: &Waits) {
    if let Err(e) = crate::keep::save(&path(), waits) {
        crate::tester::log("warn", "timers", &format!("What Lens is waiting for wasn't saved: {e}"));
    }
}

/// One row of the list, for Lens Timer.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Waiting {
    pub id: u64,
    /// "Blender to close".
    pub label: String,
    /// Unix ms.
    pub asked_at: i64,
}

fn rows(waits: &Waits) -> Vec<Waiting> {
    waits.items.iter().map(|w| Waiting { id: w.id, label: capital(&w.what.label()), asked_at: w.asked_at }).collect()
}

fn publish(app: &AppHandle) {
    let _ = app.emit(EV_LIST, rows(&state().waits));
}

/// Lens has started. Goes on waiting for what was asked before an update or a restart of Lens; a new
/// sign-in to Windows ends all of it, and Lens says so once.
pub fn init(app: &AppHandle) {
    let session = pc::session();
    let gone = {
        let mut st = state();
        if session.is_empty() {
            None
        } else {
            let gone = st.waits.new_session(&session);
            if gone.is_some() {
                keep(&st.waits);
            }
            gone
        }
    };
    if let Some(t) = gone {
        notify(app, &t);
    }
    start(app);
}

/// `tell_when`: begins to wait. Gives back what to say.
pub fn ask(app: &AppHandle, args: &Value) -> Result<String, String> {
    let mut pc = pc::Real::default();
    let now = now_ms();
    let what = match begin(args, &mut pc, now)? {
        Begun::Already(line) => return Ok(line),
        Begun::Waits(what) => what,
    };
    let line = what.promise(&mut pc);
    let aloud = crate::presence::tool::current_actor().kind == "voice";
    {
        let mut st = state();
        st.waits.add(what, aloud, now)?;
        keep(&st.waits);
    }
    publish(app);
    start(app);
    Ok(format!("{line} Say \"stop waiting\" to call it off."))
}

/// What Lens is waiting for, in a sentence.
pub fn words() -> String {
    state().waits.words()
}

/// "Stop waiting for Blender", or for everything when `by` is empty.
pub fn stop(app: &AppHandle, by: &str) -> String {
    let line = {
        let mut st = state();
        if st.waits.items.is_empty() {
            return "Lens isn't waiting for anything.".into();
        }
        let ids = st.waits.meant(by);
        if ids.is_empty() {
            return format!("Lens isn't waiting for that. {}", st.waits.words().replace("Lens is", "It is"));
        }
        let was: Vec<String> = st.waits.items.iter().filter(|w| ids.contains(&w.id)).map(|w| w.what.label()).collect();
        st.waits.items.retain(|w| !ids.contains(&w.id));
        keep(&st.waits);
        format!("Lens has stopped waiting for {}.", list(&was))
    };
    publish(app);
    line
}

#[tauri::command]
pub(crate) fn tellme_list() -> Vec<Waiting> {
    rows(&state().waits)
}

/// Takes one off the list (Lens Timer's key).
#[tauri::command]
pub(crate) fn tellme_stop(app: AppHandle, id: u64) -> Vec<Waiting> {
    let left = {
        let mut st = state();
        st.waits.items.retain(|w| w.id != id);
        keep(&st.waits);
        rows(&st.waits)
    };
    publish(&app);
    left
}

/// Shows a finished download in File Explorer. Only a file by its name, in Downloads.
#[tauri::command]
pub(crate) fn tellme_show(file: String) -> Result<(), String> {
    let gone = "That file isn't in Downloads any more.";
    if file.trim().is_empty() || file.contains(['\\', '/', ':', '"']) || file == ".." {
        return Err(gone.into());
    }
    let path = crate::desktop_shortcut::known_folder("downloads").map(|d| d.join(&file)).filter(|p| p.is_file()).ok_or(gone)?;
    crate::win_windows::launch_path_advanced(&path.to_string_lossy(), "reveal")
}

/// Brings the window something happened in to the front ("Blender looks done" › Show it).
#[tauri::command]
pub(crate) fn tellme_front(hwnd: i64) -> Result<(), String> {
    if !crate::win_windows::list_running_windows().iter().any(|w| w.hwnd as i64 == hwnd) {
        return Err("That window has closed.".into());
    }
    crate::win_windows::bring_forward(hwnd as isize);
    Ok(())
}

fn notify(app: &AppHandle, t: &Told) {
    let show = t.show.as_ref().map(|s| match s {
        Show::File(f) => (format!("told.file:{f}"), "Show it".to_string()),
        Show::Window(h) => (format!("told.window:{h}"), "Show it".to_string()),
    });
    crate::commands::notifications::push_with(app, &t.title, &t.body, "Lens Timer", "told", show.into_iter().collect());
}

/// What other windows hear when something has happened (Lens Buddy, on the desktop).
#[derive(Clone, Serialize)]
struct News {
    title: String,
    /// Lens Voice was asked, and says it.
    aloud: bool,
}

fn tell(app: &AppHandle, w: &Wait, t: &Told) {
    crate::tester::log("info", "timers", &format!("Told after {} s: {}", (now_ms() - w.asked_at) / 1000, w.what.kind()));
    notify(app, t);
    let _ = app.emit(EV_TOLD, News { title: t.title.clone(), aloud: w.aloud });
    if w.aloud {
        crate::voice::tell_aloud(&format!("{}.", t.title));
    }
}

/// How long until the next look.
fn pause(items: &[Wait], now: i64) -> Duration {
    let reading = items.iter().all(|w| matches!(w.what, For::Says { .. }));
    let later = items.iter().all(|w| now - w.asked_at > SOON_MS);
    Duration::from_millis(if reading || later { LATER_MS } else { LOOK_MS })
}

/// What one look found, put back into the list. One that was taken off or asked again meanwhile
/// stays as it is now.
fn settle(waits: &mut Waits, before: &[Wait], after: Vec<Wait>) {
    for was in before {
        let Some(at) = waits.items.iter().position(|w| w.id == was.id && w.asked_at == was.asked_at) else { continue };
        match after.iter().find(|w| w.id == was.id) {
            Some(now) => waits.items[at] = now.clone(),
            None => {
                waits.items.remove(at);
            }
        }
    }
}

/// Starts looking, if there is something to look for and nobody is.
fn start(app: &AppHandle) {
    {
        let mut st = state();
        if st.running || st.waits.items.is_empty() {
            return;
        }
        st.running = true;
    }
    /// However the thread ends, the next ask can start another.
    struct Ends;
    impl Drop for Ends {
        fn drop(&mut self) {
            state().running = false;
        }
    }
    let app = app.clone();
    let begun = std::thread::Builder::new().name("tell-me-when".into()).spawn(move || {
        let _ends = Ends;
        run(&app);
    });
    if let Err(e) = begun {
        state().running = false;
        crate::tester::log("error", "timers", &format!("Lens can't watch for anything: {e}"));
    }
}

fn run(app: &AppHandle) {
    let mut pc = pc::Real::default();
    let (mut last, mut kept) = (now_ms(), now_ms());
    loop {
        let before = state().waits.items.clone();
        std::thread::sleep(pause(&before, now_ms()));
        let before = {
            let mut st = state();
            if st.waits.items.is_empty() {
                // Said while the list is held, so an ask that comes now starts a new thread.
                st.running = false;
                return;
            }
            st.waits.items.clone()
        };
        let now = now_ms();
        let mut after = before.clone();
        // Without the list held: reading a window or asking a player can take a moment.
        let say = look(&mut after, &mut pc, now, now - last);
        last = now;
        let fewer = after.len() < before.len();
        {
            let mut st = state();
            settle(&mut st.waits, &before, after);
            if fewer || now - kept > KEEP_MS {
                kept = now;
                keep(&st.waits);
            }
        }
        for (w, t) in &say {
            tell(app, w, t);
        }
        if fewer {
            publish(app);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn wait(id: u64, asked_at: i64) -> Wait {
        Wait { id, asked_at, aloud: false, what: For::Online { on: true, held: 0 } }
    }

    #[test]
    fn a_look_leaves_what_changed_meanwhile() {
        let mut waits = Waits { items: vec![wait(1, 10), wait(2, 10), wait(3, 10), wait(4, 10)], ..Default::default() };
        let before = waits.items.clone();
        // While Lens looked, 2 was taken off, 3 was asked again and 5 is new. 1 and 3 are over.
        waits.items.remove(1);
        waits.items[1].asked_at = 99;
        waits.items.push(wait(5, 99));
        let mut four = wait(4, 10);
        four.what = For::Online { on: true, held: 1 };
        settle(&mut waits, &before, vec![wait(2, 10), four.clone()]);
        assert_eq!(waits.items, vec![wait(3, 99), four, wait(5, 99)]);
    }

    #[test]
    fn looks_come_further_apart_after_a_while() {
        let now = 100 * 60_000;
        assert_eq!(pause(&[wait(1, now - 5_000)], now).as_millis() as u64, LOOK_MS);
        assert_eq!(pause(&[wait(1, 0)], now).as_millis() as u64, LATER_MS);
        assert_eq!(pause(&[wait(1, 0), wait(2, now)], now).as_millis() as u64, LOOK_MS);
        let mut says = wait(1, now);
        says.what = For::Says { app: "Edge".into(), hwnd: 1, words: "ready".into(), gone: false, held: 0 };
        assert_eq!(pause(&[says], now).as_millis() as u64, LATER_MS);
    }

    #[test]
    fn only_a_file_in_downloads_is_shown() {
        for bad in ["", "..", "..\\secret.txt", "a/b", "C:\\Windows\\win.ini", "x\" /root", "not there at all.zip"] {
            assert!(tellme_show(bad.into()).is_err(), "{bad}");
        }
    }
}
