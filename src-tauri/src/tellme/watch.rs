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
    /// The minute's notices in the Notification Center: whose each is, and its id there.
    notices: Vec<(u64, String)>,
}

/// Takes out the notices of what is done or called off. "Closing Notepad in a minute" is of no use later.
fn over(notices: &mut Vec<(u64, String)>, waits: &Waits) -> Vec<String> {
    let up = |id: u64| waits.items.iter().any(|w| w.id == id && w.soon());
    let (stay, go): (Vec<_>, Vec<_>) = std::mem::take(notices).into_iter().partition(|(id, _)| up(*id));
    *notices = stay;
    go.into_iter().map(|(_, note)| note).collect()
}

fn path() -> std::path::PathBuf {
    crate::config::config_dir().join("tellme.json")
}

fn state() -> MutexGuard<'static, State> {
    static S: OnceLock<Mutex<State>> = OnceLock::new();
    S.get_or_init(|| Mutex::new(State { waits: crate::keep::load(&path()), running: false, notices: Vec::new() })).lock().unwrap_or_else(|e| e.into_inner())
}

fn keep(waits: &mut Waits) {
    waits.looked = now_ms();
    if let Err(e) = crate::keep::save(&path(), waits) {
        crate::tester::log("warn", "timers", &format!("What Lens is waiting for wasn't saved: {e}"));
    }
}

/// One row of the list, for Lens Timer.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Waiting {
    pub id: u64,
    /// "Blender to close", or "Shutting down in a minute" once it is so far.
    pub label: String,
    /// What Lens does then: "shut down the PC". Nothing when it only tells.
    pub then: String,
    /// "every hour": it comes again and again. Nothing when it comes once.
    pub often: String,
    /// It has happened, and the minute's notice is up.
    pub soon: bool,
    /// When it comes, in Unix ms, where that is known: at a time, and every so often.
    pub at: Option<i64>,
    /// Unix ms.
    pub asked_at: i64,
}

fn rows(items: &[Wait]) -> Vec<Waiting> {
    items.iter().map(row).collect()
}

fn row(w: &Wait) -> Waiting {
    let soon = w.soon();
    let then = match (w.then.is_empty(), w.remind.is_empty()) {
        (false, _) => then::words(&w.then),
        (_, false) => format!("remind you {}", to_you(&w.remind)),
        _ => String::new(),
    };
    let label = w.what.label();
    let at = match w.what {
        For::Every { next: at, .. } | For::Time { at, .. } => Some(at),
        _ => None,
    };
    if let For::Every { .. } = w.what {
        return Waiting { id: w.id, label: capital(&then), then: String::new(), often: label, soon, at, asked_at: w.asked_at };
    }
    // A file's name stays as it is.
    let named = label.split(' ').next().is_some_and(|word| word.contains('.'));
    let label = if soon { then::notice(&w.then).0 } else if named { label } else { capital(&label) };
    Waiting { id: w.id, label, then, often: String::new(), soon, at, asked_at: w.asked_at }
}

/// Whether the list has to be written down and shown anew. One that comes again is written down with its next
/// time too, or it could be done twice. "Every hour" begins anew at every look while nobody is at the PC, and
/// again when Lens starts.
fn differs(before: &[Wait], after: &[Wait]) -> bool {
    let shown = |w: &[Wait]| rows(w).into_iter().map(|r| Waiting { at: r.at.filter(|_| r.often.is_empty()), ..r }).collect::<Vec<_>>();
    shown(before) != shown(after)
}

/// The list has changed.
fn publish(app: &AppHandle) {
    let (rows, over) = {
        let State { waits, notices, .. } = &mut *state();
        (rows(&waits.items), over(notices, waits))
    };
    let _ = app.emit(EV_LIST, rows);
    crate::commands::notifications::take_back(app, &over);
}

/// Lens has started. Goes on waiting for what was asked before an update or a restart of Lens, says
/// what is over ([`Waits::resume`]), and says what Lens did last if that ended Windows.
pub fn init(app: &AppHandle) {
    let session = pc::session();
    let say: Vec<Told> = {
        let mut st = state();
        let ended = !session.is_empty() && st.waits.session != session;
        let did = st.waits.did.take().filter(|_| ended).map(|d| told(d.title, d.body));
        let over = st.waits.resume(&session, now_ms());
        if ended || over.is_some() {
            keep(&mut st.waits);
        }
        did.into_iter().chain(over).collect()
    };
    for t in &say {
        notify(app, t, Vec::new());
    }
    start(app);
}

/// `tell_when`: begins to wait. Gives back what to say.
pub fn ask(app: &AppHandle, args: &Value) -> Result<String, String> {
    begin_waiting(app, args, args["label"].as_str().unwrap_or(""), Vec::new())
}

/// `when_do` and `when_ask`: the same, with something to do then.
pub fn put_off(app: &AppHandle, args: &Value) -> Result<String, String> {
    begin_waiting(app, &args["when"], "", then::calls_in(args).ok_or(then::CANT)?)
}

fn begin_waiting(app: &AppHandle, when: &Value, remind: &str, then: Vec<then::Call>) -> Result<String, String> {
    let mut pc = pc::Real::default();
    let now = now_ms();
    let aloud = crate::presence::tool::current_actor().kind == "voice";
    let what = match begin(when, &mut pc, now)? {
        Begun::Already(line) => return Ok(already(app, line, then, now)),
        Begun::Waits(what) => what,
    };
    let new = Wait { aloud, remind: remind.into(), then, ..Wait::new(what, now) };
    let line = new.promise(&mut pc);
    let back = if matches!(new.what, For::Every { .. }) { "\"stop reminding me\" to end it" } else { "\"stop waiting\" to call it off" };
    {
        let mut st = state();
        st.waits.add(new)?;
        keep(&mut st.waits);
    }
    publish(app);
    start(app);
    Ok(format!("{line} Say {back}."))
}

/// It is so already ("You're online already."). What needs no card is done at once.
fn already(app: &AppHandle, line: String, then: Vec<then::Call>, now: i64) -> String {
    if then.is_empty() {
        return line;
    }
    if then::asks(&then) {
        return format!("{line} Say \"{}\" if you want it now.", then::words(&then));
    }
    let w = Wait { then, ..Wait::new(For::Time { at: now, shown: String::new(), days: 0, minute: 0 }, now) };
    then::host::run(app, &w, &told(line.trim_end_matches('.'), "")).aloud
}

/// What Lens is waiting for, in a sentence.
pub fn words() -> String {
    state().waits.words()
}

/// "Stop waiting for Blender", or for everything when `by` is empty.
pub fn stop(app: &AppHandle, by: &str) -> String {
    let line = {
        let mut st = state();
        let line = st.waits.stop(by);
        keep(&mut st.waits);
        line
    };
    publish(app);
    line
}

/// "Stop", said while a minute's notice is up. Gives back what to say, when there was one.
pub fn stop_notice(app: &AppHandle) -> Option<String> {
    let up = state().waits.stop_words().is_some();
    up.then(|| stop(app, NOTICE))
}

/// The same, typed: the command it comes to, and `None` while no notice is up.
pub fn stop_typed(t: &str) -> Option<crate::ai::intent::RawIntent> {
    const STOP: &[&str] = &["stop", "stop it", "stop that", "cancel", "cancel it", "cancel that", "no", "no don't", "don't", "don't do it", "do not", "wait", "not now", "never mind", "nevermind", "abort"];
    if !STOP.contains(&t) {
        return None;
    }
    let summary = state().waits.stop_words()?;
    use crate::ai::intent::ArgV;
    let stop = crate::ai::everyday::intent("waiting", &[("do", ArgV::S("stop".into())), ("for", ArgV::S(NOTICE.into()))], 1.0);
    Some(crate::ai::intent::RawIntent { summary, ..stop })
}

#[tauri::command]
pub(crate) fn tellme_list() -> Vec<Waiting> {
    rows(&state().waits.items)
}

/// Takes one off the list (Lens Timer's key).
#[tauri::command]
pub(crate) fn tellme_stop(app: AppHandle, id: u64) -> Vec<Waiting> {
    let left = {
        let mut st = state();
        st.waits.items.retain(|w| w.id != id);
        keep(&mut st.waits);
        rows(&st.waits.items)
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

/// `more`: buttons besides Show it. Gives back its id in the Notification Center.
fn notify(app: &AppHandle, t: &Told, more: Vec<(String, String)>) -> String {
    let show = t.show.as_ref().map(|s| match s {
        Show::File(f) => (format!("told.file:{f}"), "Show it".to_string()),
        Show::Window(h) => (format!("told.window:{h}"), "Show it".to_string()),
    });
    crate::commands::notifications::push_with(app, &t.title, &t.body, "Lens Timer", "told", show.into_iter().chain(more).collect())
}

/// What other windows hear when something has happened (Lens Buddy, on the desktop).
#[derive(Clone, Serialize)]
struct Heard {
    title: String,
    /// All of it, as it is said aloud: what happened and what Lens did then.
    said: String,
    /// A minute's notice, so it is of no use later.
    soon: bool,
    /// Lens Voice was asked, and says it.
    aloud: bool,
}

/// `said`: what is said aloud, for somebody who asked aloud.
fn tell(app: &AppHandle, w: &Wait, t: &Told, said: String, buttons: Vec<(String, String)>) {
    crate::tester::log("info", "timers", &format!("Told after {} s: {}", (now_ms() - w.asked_at) / 1000, w.what.kind()));
    let note = notify(app, t, buttons);
    if w.soon() {
        state().notices.push((w.id, note));
    }
    if w.aloud {
        crate::voice::tell_aloud(&said);
    }
    let _ = app.emit(EV_TOLD, Heard { title: t.title.clone(), said, soon: w.soon(), aloud: w.aloud });
}

fn handle(app: &AppHandle, news: News) {
    match news {
        News::Say(w, t) => {
            let enough = matches!(w.what, For::Every { .. }).then(|| (format!("told.enough:{}", w.id), "Stop reminding me".to_string()));
            tell(app, &w, &t, format!("{}.", t.title), enough.into_iter().collect());
        }
        News::Notice(w, t) => tell(app, &w, &t, format!("{}. {}", t.title, t.body), vec![(format!("told.stop:{}", w.id), "Stop".into())]),
        News::Do(w, t) => {
            // On its own thread: opening an app can take a moment, and there may be others to look at.
            let app = app.clone();
            let begun = std::thread::Builder::new().name("lens-then".into()).spawn(move || follow_up(&app, &w, &t));
            if let Err(e) = begun {
                crate::tester::log("error", "timers", &format!("Lens couldn't do what was to follow: {e}"));
            }
        }
    }
}

/// Does what follows, and says so.
fn follow_up(app: &AppHandle, w: &Wait, t: &Told) {
    let (zone, day24) = pc::Real::default().clock();
    let ends = then::did(&w.then, &t.title, &time_words(now_ms(), zone, day24));
    let leaving = ends.is_some();
    if leaving {
        // Lens won't be there to say it.
        let mut st = state();
        st.waits.did = ends;
        keep(&mut st.waits);
    }
    let done = then::host::run(app, w, t);
    if leaving && done.ok {
        // An app with unsaved work can hold Windows back, and the person can change their mind.
        std::thread::sleep(STAYED);
    } else {
        let undo = (!done.undo.is_empty()).then(|| (format!("told.undo:{}", done.undo.join(",")), "Undo".to_string()));
        // Its notice is over.
        tell(app, &Wait { due: None, ..w.clone() }, &done.told, done.aloud, undo.into_iter().collect());
    }
    if leaving {
        let mut st = state();
        st.waits.did = None;
        keep(&mut st.waits);
    }
}

/// Windows is still running this long after Lens shut it down: it was stopped.
const STAYED: Duration = Duration::from_secs(5 * 60);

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

/// Leaves out the news of what was taken off, or asked again, while Lens looked. Stop has to mean stop
/// up to the last moment.
fn still_wanted(waits: &Waits, news: Vec<News>) -> Vec<News> {
    let wanted = |w: &Wait| waits.items.iter().any(|n| n.id == w.id && n.asked_at == w.asked_at);
    news.into_iter().filter(|n| matches!(n, News::Say(w, _) | News::Notice(w, _) | News::Do(w, _) if wanted(w))).collect()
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
        let news = look(&mut after, &mut pc, now, now - last);
        last = now;
        let changed = differs(&before, &after);
        let news = {
            let mut st = state();
            let news = still_wanted(&st.waits, news);
            settle(&mut st.waits, &before, after);
            if changed || now - kept > KEEP_MS {
                kept = now;
                keep(&mut st.waits);
            }
            news
        };
        if changed {
            publish(app);
        }
        for n in news {
            handle(app, n);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn wait(id: u64, asked_at: i64) -> Wait {
        Wait { id, ..Wait::new(For::Online { on: true, held: 0 }, asked_at) }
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
    fn a_list_is_written_down_when_there_is_something_new() {
        let every = |next| Wait { remind: "to stretch".into(), ..Wait::new(For::Every { every: 3_600_000, next }, 0) };
        let daily = |at| Wait::new(For::Time { at, shown: "at 23:00".into(), days: 0x7F, minute: 1380 }, 0);
        // Nobody is at the PC, so the hour begins anew at every look.
        assert!(!differs(&[every(1), daily(1)], &[every(2), daily(1)]));
        // Done for today: written down at once, or it would be done twice.
        assert!(differs(&[every(1), daily(1)], &[every(1), daily(2)]));
        assert!(differs(&[every(1), daily(1)], &[every(1)]));
    }

    #[test]
    fn a_notice_goes_from_the_list_once_it_is_over() {
        let soon = |id| Wait { due: Some(Due { what: "It is 23:00".into(), at: Some(9) }), ..wait(id, 0) };
        let mut notices = vec![(1, "n-1".to_string()), (2, "n-2".to_string()), (3, "n-3".to_string())];
        // 1 is still counting down, 2 was called off, and 3 comes again tomorrow.
        let waits = Waits { items: vec![soon(1), wait(3, 0)], ..Default::default() };
        assert_eq!(over(&mut notices, &waits), vec!["n-2".to_string(), "n-3".to_string()]);
        assert_eq!(notices, vec![(1, "n-1".to_string())]);
        assert!(over(&mut notices, &waits).is_empty());
    }

    #[test]
    fn a_row_says_what_it_waits_for_and_what_follows() {
        let made = Coming { file: "blender.zip.crdownload".into(), ..Default::default() };
        let one = For::Download { files: vec![Tracked { was: made, ..Default::default() }], games: Vec::new(), done: Vec::new(), ready: Vec::new(), stopped: 0, stalled: false, since: 0 };
        let shutdown = vec![then::Call { tool: "power".into(), args: json!({ "do": "shutdown" }) }];
        let mut w = Wait { then: shutdown, ..Wait::new(one, 0) };
        let said = |w: &Wait| (row(w).label, row(w).then, row(w).soon);
        assert_eq!(said(&w), ("blender.zip to download".into(), "shut down the PC".into(), false));
        w.due = Some(Due { what: "blender.zip has finished downloading".into(), at: None });
        assert!(!row(&w).soon, "a game is in front, so the minute hasn't begun");
        w.due = Some(Due { what: "blender.zip has finished downloading".into(), at: Some(9) });
        assert_eq!(said(&w), ("Shutting down in a minute".into(), "shut down the PC".into(), true));
        // Another download has begun, so its notice goes: that changes the list, as all of these do.
        assert_ne!(rows(&[w.clone()]), rows(&[Wait { due: None, ..w }]));
        let w = Wait { remind: "to call my mum".into(), ..wait(1, 0) };
        assert_eq!(said(&w), ("The internet to come back".into(), "remind you to call your mum".into(), false));
    }

    #[test]
    fn stop_means_stop_up_to_the_last_moment() {
        let mut waits = Waits { items: vec![wait(1, 10), wait(2, 10), wait(3, 10)], ..Default::default() };
        let news = |id| News::Do(wait(id, 10), told("Blender has closed", ""));
        let found = vec![news(1), news(2), news(3)];
        // While Lens looked, 1 was stopped and 3 was asked again.
        waits.items.remove(0);
        waits.items[1].asked_at = 99;
        assert_eq!(still_wanted(&waits, found), vec![news(2)]);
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
