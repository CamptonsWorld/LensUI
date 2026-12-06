//! "Start Lens?" at sign-in (docs/plans/start-ask.md, DESIGN.md §9.4).
//!
//! A Lens started by "Start with Windows" asks first. A small card in the Dock's finish comes up in
//! the middle of the screen with two buttons: Start Lens and Not now. Nothing of Lens shows until
//! the person answers: the Dock, Top Bar and desktop tab load hidden behind the card, the taskbar
//! stays, other apps' windows keep their look. So Start is instant (the pages are usually ready by
//! the time the button is pressed), and Not now quits Lens with nothing to put back.
//!
//! When it asks: only on sign-in launches (`--autostart`), once setup has been finished, not
//! during an update switch, and only while `func.askOnStartup` is on (on by default; "Start
//! without asking" on the card or Settings turns it off).
//!
//! It never traps Lens: if the card can't be built, or its page never says it is on screen, Lens
//! starts as it would without the ask.

use std::sync::atomic::AtomicIsize;
#[cfg(windows)]
use std::sync::atomic::Ordering;
use std::sync::{Condvar, Mutex};
use std::time::Duration;

use tauri::{AppHandle, Manager};

#[cfg(windows)]
use crate::app::fastwin::FastWin as _;

pub(crate) const LABEL: &str = "startask";

/// How long the card's page has to come on screen before Lens starts without it.
pub(crate) const PAGE_DEADLINE: Duration = Duration::from_secs(12);

/// What the person said, or why there was no question.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Answer {
    /// Not asked (or not yet): Lens starts as usual.
    NotAsked,
    /// Waiting for a button.
    Waiting,
    Start,
    NotNow,
}

static ANSWER: Mutex<Answer> = Mutex::new(Answer::NotAsked);
static ANSWERED: Condvar = Condvar::new();
/// The page has drawn the card and the window is on screen.
static ON_SCREEN: Mutex<bool> = Mutex::new(false);
#[cfg_attr(not(windows), allow(dead_code))]
static HWND_RAW: AtomicIsize = AtomicIsize::new(0);

fn answer() -> std::sync::MutexGuard<'static, Answer> {
    ANSWER.lock().unwrap_or_else(|e| e.into_inner())
}

/// Pure: whether this start asks "Start Lens?".
pub(crate) fn wanted(autostart: bool, ask_on: bool, setup_done: bool, swapping: bool, as_shell: bool) -> bool {
    autostart && ask_on && setup_done && !swapping && !as_shell
}

/// Pure: what the reveal does with an answer once the wait is over (true: go on and take over).
pub(crate) fn goes_on(a: Answer) -> bool {
    !matches!(a, Answer::NotNow)
}

/// Builds the card (hidden; it comes on screen once its page has drawn it) and returns true when
/// this start asks. Call first thing in setup, in place of the loading bar.
pub(crate) fn begin(app: &AppHandle, running_as_shell: bool) -> bool {
    let (ask_on, setup_done) = {
        let st = app.state::<crate::app::AppState>();
        let cfg = st.config.lock().unwrap_or_else(|e| e.into_inner());
        (cfg.func.ask_on_startup, cfg.onboarding_completed)
    };
    let autostart = crate::app::autostart_guard::has_autostart_arg(std::env::args());
    let swapping = std::env::var_os(crate::source_update::SWAP_READY_ENV).is_some();
    if !wanted(autostart, ask_on, setup_done, swapping, running_as_shell) {
        return false;
    }
    let Some(win) = crate::app::setup::build_window_from_config(app, LABEL) else {
        eprintln!("[Lens UI] The \"Start Lens?\" card could not open; starting without asking.");
        return false;
    };
    #[cfg(windows)]
    if let Ok(h) = win.fast_hwnd() {
        HWND_RAW.store(h.0 as isize, Ordering::SeqCst);
    }
    let _ = win;
    *answer() = Answer::Waiting;
    crate::tester::log("info", "startup", "asking \"Start Lens?\"");
    // A page that never draws the card must not leave Lens waiting for an answer nobody can give.
    let late = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(PAGE_DEADLINE);
        // Decided under the answer lock, as `start_ask_ready` does: the card either came up in
        // time or is given up on, never both.
        let gave_up = {
            let mut cur = answer();
            let waiting = *cur == Answer::Waiting && !*ON_SCREEN.lock().unwrap_or_else(|e| e.into_inner());
            if waiting {
                *cur = Answer::Start;
                ANSWERED.notify_all();
            }
            waiting
        };
        if gave_up {
            eprintln!("[Lens UI] The \"Start Lens?\" card did not come up; starting without asking.");
            // Its hidden window (and page) used to stay for the whole run.
            close_card(&late);
        }
    });
    true
}

fn settle(a: Answer) -> bool {
    let mut cur = answer();
    if *cur != Answer::Waiting {
        return false;
    }
    *cur = a;
    ANSWERED.notify_all();
    true
}

/// Blocks the reveal until the person answers. Returns false for Not now (Lens is quitting).
pub(crate) fn wait() -> bool {
    let mut cur = answer();
    while *cur == Answer::Waiting {
        cur = ANSWERED.wait(cur).unwrap_or_else(|e| e.into_inner());
    }
    goes_on(*cur)
}

/// Whether this start asked (and got an answer, or is waiting for one).
pub(crate) fn asked() -> bool {
    *answer() != Answer::NotAsked
}

/// The card's page has drawn it: centre it on the main display and bring it up, focused, so Enter
/// starts Lens and Esc says not now.
#[tauri::command]
pub(crate) fn start_ask_ready(app: AppHandle) {
    let Some(win) = app.get_webview_window(LABEL) else { return };
    {
        let cur = answer();
        if *cur != Answer::Waiting {
            return;
        }
        *ON_SCREEN.lock().unwrap_or_else(|e| e.into_inner()) = true;
    }
    let _ = win.center();
    let _ = win.show();
    let _ = win.set_focus();
}

/// The person's answer. `stop_asking`: start without asking from now on (only with Start).
#[tauri::command]
pub(crate) fn start_ask_answer(app: AppHandle, start: bool, stop_asking: bool) {
    let a = if start { Answer::Start } else { Answer::NotNow };
    if start && stop_asking {
        let st = app.state::<crate::app::AppState>();
        let snapshot = {
            let mut cfg = st.config.lock().unwrap_or_else(|e| e.into_inner());
            cfg.func.ask_on_startup = false;
            cfg.clone()
        };
        if let Err(e) = crate::config::save_config(&snapshot) {
            eprintln!("[Lens UI] Could not save \"start without asking\": {e}");
        }
    }
    if !settle(a) {
        // Already answered or given up on: a card still on screen must not stay there.
        close_card(&app);
        return;
    }
    crate::tester::log("info", "startup", if start { "Start Lens? -> start" } else { "Start Lens? -> not now" });
    close_card(&app);
    if !start {
        // Nothing was shown or changed yet, but quit the same way as Quit does, so the hooks and
        // services setup started are stopped cleanly.
        let h = app.clone();
        let _ = app.run_on_main_thread(move || {
            crate::commands::power::quit_lens(h);
        });
    }
}

fn close_card(app: &AppHandle) {
    let Some(win) = app.get_webview_window(LABEL) else { return };
    // The card fades out on its own page first (the press already started it).
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(160));
        #[cfg(windows)]
        {
            let raw = HWND_RAW.load(Ordering::SeqCst);
            if raw != 0 {
                use windows::Win32::Foundation::HWND;
                use windows::Win32::UI::WindowsAndMessaging::{ShowWindowAsync, SW_HIDE};
                unsafe {
                    let _ = ShowWindowAsync(HWND(raw as *mut _), SW_HIDE);
                }
            }
        }
        let _ = win.hide();
        let _ = win.destroy();
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_sign_in_start_asks() {
        assert!(wanted(true, true, true, false, false));
        assert!(!wanted(false, true, true, false, false), "started by hand: the person already chose");
        assert!(!wanted(true, false, true, false, false), "start without asking is on");
        assert!(!wanted(true, true, false, false, false), "setup not finished yet");
        assert!(!wanted(true, true, true, true, false), "an update switch never asks");
        assert!(!wanted(true, true, true, false, true), "Lens as the shell never asks");
    }

    #[test]
    fn a_card_given_up_on_is_closed_and_never_left_on_screen() {
        let me = include_str!("start_ask.rs");
        let me = &me[..me.find("#[cfg(test)]").unwrap()];
        let begin = &me[me.find("pub(crate) fn begin").unwrap()..me.find("fn settle").unwrap()];
        assert!(begin.contains("close_card(&late)"), "the hidden card window goes when its page is late");
        let ready = &me[me.find("pub(crate) fn start_ask_ready").unwrap()..me.find("pub(crate) fn start_ask_answer").unwrap()];
        let (flag, show) = (ready.find("ON_SCREEN").unwrap(), ready.find("win.show()").unwrap());
        assert!(ready.find("let cur = answer();").unwrap() < flag && flag < show, "on screen is claimed under the answer lock, before the show");
        let ans = &me[me.find("pub(crate) fn start_ask_answer").unwrap()..];
        let refused = &ans[ans.find("if !settle(a)").unwrap()..];
        assert!(refused[..refused.find("return;").unwrap()].contains("close_card(&app)"));
    }

    #[test]
    fn only_not_now_stops_the_take_over() {
        assert!(goes_on(Answer::Start));
        assert!(goes_on(Answer::NotAsked));
        assert!(!goes_on(Answer::NotNow));
    }
}
