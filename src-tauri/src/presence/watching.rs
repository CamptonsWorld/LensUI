//! What shows that Lens watches (docs/plans/buddy-watches-you.md, "What you see"): a bar at the top of the screen, with what
//! was noted last and the keys for it, and a short ring round each thing that became a step. No bar, no watching. Once it is
//! over the bar asks what to do with the steps, unless a Buddy on the desktop does.

use crate::pc::watch::session::{WatchHow, WatchNews};
use std::time::Duration;
use tauri::{AppHandle, Emitter};

/// How it goes, for the bar and for every page with a talk.
pub const EVT_WATCH: &str = "lens://pc/watch";
/// The bar's window.
pub const BAR: &str = "watchbar";

/// The bar asks this long, and then it is in the way. What was learned waits longer: they can still say "keep it".
const ASKS: Duration = Duration::from_secs(5 * 60);
/// So long it says how it ended when there is nothing to ask.
const SAYS: Duration = Duration::from_secs(6);

/// How long the bar stays with these news. None: for as long as Lens watches.
fn stays(news: &WatchNews) -> Option<Duration> {
    match news.how {
        how if !how.is_over() => None,
        // A Buddy says it, and has keys of its own for it.
        _ if news.said => Some(Duration::ZERO),
        WatchHow::Dropped => Some(Duration::ZERO),
        WatchHow::Kept => Some(SAYS),
        _ if news.steps.is_empty() => Some(SAYS),
        _ => Some(ASKS),
    }
}

/// Something came of what was learned, somewhere: a step less, kept, or forgotten. Everybody hears of it.
pub fn say(app: &AppHandle, news: &WatchNews) {
    #[cfg(windows)]
    on::keep_up(app, news);
    let _ = app.emit(EVT_WATCH, news);
}

/// Whether somebody on the screen says what comes of it: the bar, or a Buddy who stands on the desktop.
pub fn says() -> bool {
    #[cfg(windows)]
    let up = on::is_up();
    #[cfg(not(windows))]
    let up = false;
    up || crate::buddy::desk::going::is_here()
}

#[cfg(windows)]
pub use on::{begin, drag, page};

#[cfg(windows)]
mod on {
    use super::super::ring::Round;
    use super::super::{geom, win, PRect};
    use super::*;
    use crate::app::fastwin::FastWin as _;
    use crate::pc::keys::Chord;
    use crate::pc::showing::{self, Ring, ShowWord};
    use crate::pc::watch::session::{self, Bar};
    use crate::pc::watch::BAR_TITLE;
    use crate::pets::{env, win::platform};
    use std::sync::atomic::{AtomicBool, AtomicU64, AtomicUsize, Ordering};
    use std::sync::Mutex;
    use std::time::Instant;
    use tauri::Manager;
    use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut};

    /// The bar, in logical px: a line of `session::LINE` letters fits beside its three keys.
    const SIZE: (f64, f64) = (700.0, 44.0);
    /// The ring round what was noted: long enough to see, and gone before the next one.
    const MARKS: Duration = Duration::from_millis(650);
    /// Rings of its own, apart from those that show somebody something.
    const RINGS: u64 = 1 << 40;
    /// Between two steps while it is dragged.
    const STEP: Duration = Duration::from_millis(8);

    /// The bar's page is there, and has asked how it stands.
    static DRAWS: AtomicBool = AtomicBool::new(false);
    /// When the bar goes. None: Lens watches, or it is gone.
    static UNTIL: Mutex<Option<Instant>> = Mutex::new(None);
    static UP: AtomicBool = AtomicBool::new(false);
    /// Something waits for the end of that.
    static WAITS: AtomicBool = AtomicBool::new(false);
    static MARK: AtomicUsize = AtomicUsize::new(0);

    /// Watches what they do until they say that they are done. The answer comes once the bar is up.
    pub fn begin(app: &AppHandle, name: Option<String>) -> Result<WatchNews, String> {
        // Whoever is about to show Lens something isn't being shown anything any more.
        showing::say(None, ShowWord::Stop);
        // The ring's window takes a moment to load, and the first thing they press should have one.
        win::ensure(app, win::OVERLAY, win::TITLE, true);
        crate::pc::win::watch::watch(name, Box::new(OnTop { app: app.clone(), id: AtomicU64::new(0) }))
    }

    /// For a page that has only just opened.
    pub fn page(label: &str) -> Option<WatchNews> {
        if label == BAR {
            DRAWS.store(true, Ordering::Relaxed);
        }
        session::watching().or_else(session::waiting)
    }

    /// The person drags the bar out of the way of what is under it. Follows the pointer until the button is up: Windows' own way
    /// looks frozen in a window that never takes the keyboard.
    pub fn drag(app: &AppHandle) {
        let Some(bar) = app.get_webview_window(BAR) else { return };
        let (Some(from), Ok(at)) = (env::cursor(), bar.fast_outer_position()) else { return };
        while env::button_down() {
            if let Some(to) = env::cursor() {
                platform::move_to(&bar, at.x + to.0 - from.0, at.y + to.1 - from.1);
            }
            std::thread::sleep(STEP);
        }
    }

    struct OnTop {
        app: AppHandle,
        id: AtomicU64,
    }

    impl Bar for OnTop {
        fn up(&self, news: &WatchNews) {
            self.id.store(news.id, Ordering::Relaxed);
            *until() = None;
            let Some(bar) = win::ensure(&self.app, BAR, BAR_TITLE, false) else { return };
            let screens = win::monitors();
            let at = env::cursor().map(|(x, y)| PRect { x, y, w: 1, h: 1 }).unwrap_or_default();
            if let Some(m) = geom::monitor_for(&screens, at) {
                // An app that drives Lens has its own bar there.
                let taken = self.app.get_webview_window(win::BANNER).is_some_and(|b| b.fast_is_visible().unwrap_or(false));
                win::on_top_of(&bar, &m, SIZE, if taken { win::BANNER_H + win::TOP } else { 0.0 });
            }
            win::show_no_activate(&bar);
            UP.store(true, Ordering::Relaxed);
            let _ = self.app.emit(EVT_WATCH, news);
        }

        fn gone(&self) {
            away(&self.app);
            let id = self.id.load(Ordering::Relaxed);
            let _ = self.app.emit(EVT_WATCH, WatchNews { id, how: WatchHow::Dropped, name: None, named: false, steps: vec![], line: String::new(), said: false });
        }

        fn tell(&self, news: &WatchNews) {
            let news = WatchNews { said: crate::buddy::desk::going::is_here(), ..news.clone() };
            session::went(&news);
            say(&self.app, &news);
        }

        fn shows(&self) -> bool {
            DRAWS.load(Ordering::Relaxed) && self.app.get_webview_window(BAR).is_some_and(|b| b.fast_is_visible().unwrap_or(false))
        }

        fn mark(&self, rect: [i32; 4]) {
            let (show, step) = (RINGS | self.id.load(Ordering::Relaxed), MARK.fetch_add(1, Ordering::Relaxed));
            let ring = Ring { id: show, step, rect, words: String::new(), round: false, goes: false, opens: false, many: true };
            let round = Round::of(show, Some(&ring), None, true, win::env(), &win::monitors());
            win::ring(&self.app, round.clone());
            let app = self.app.clone();
            let _ = std::thread::Builder::new().name("lens-pc-mark".into()).spawn(move || {
                std::thread::sleep(MARKS);
                if win::ring_now().is_some_and(|now| (now.show, now.step) == (show, step)) {
                    win::ring(&app, round.nowhere());
                }
            });
        }

        fn takes(&self, key: &Chord) -> bool {
            key.words().parse::<Shortcut>().is_ok_and(|s| self.app.global_shortcut().is_registered(s))
        }
    }

    fn until() -> std::sync::MutexGuard<'static, Option<Instant>> {
        UNTIL.lock().unwrap_or_else(|e| e.into_inner())
    }

    pub(super) fn is_up() -> bool {
        UP.load(Ordering::Relaxed)
    }

    fn away(app: &AppHandle) {
        *until() = None;
        UP.store(false, Ordering::Relaxed);
        if let Some(bar) = app.get_webview_window(BAR) {
            win::hide(&bar);
        }
    }

    /// Leaves the bar up for as long as these news need it there.
    pub(super) fn keep_up(app: &AppHandle, news: &WatchNews) {
        let Some(stays) = stays(news) else {
            *until() = None;
            return;
        };
        if stays.is_zero() {
            return away(app);
        }
        let mut at = until();
        *at = Some(Instant::now() + stays);
        if WAITS.swap(true, Ordering::AcqRel) {
            return;
        }
        drop(at);
        let app = app.clone();
        let _ = std::thread::Builder::new().name("lens-watch-bar".into()).spawn(move || loop {
            std::thread::sleep(Duration::from_millis(250));
            let mut at = until();
            if at.is_some_and(|at| at > Instant::now()) {
                continue;
            }
            // With the time still held, so that a new one can't come in between and wait for nobody.
            WAITS.store(false, Ordering::Release);
            let goes = at.take().is_some();
            drop(at);
            if goes {
                away(&app);
            }
            break;
        });
    }
}

/// Watching needs Windows.
#[cfg(not(windows))]
pub fn begin(_: &AppHandle, _: Option<String>) -> Result<WatchNews, String> {
    Err("Watching what you do needs Lens on Windows.".into())
}

#[cfg(not(windows))]
pub fn page(_: &str) -> Option<WatchNews> {
    None
}

#[cfg(not(windows))]
pub fn drag(_: &AppHandle) {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_bar_stays_as_long_as_lens_watches_and_then_asks() {
        let news = |how, steps: usize, said| WatchNews { id: 1, how, name: None, named: false, steps: vec!["press Enter".into(); steps], line: String::new(), said };
        for how in [WatchHow::On, WatchHow::Noted, WatchHow::Not, WatchHow::Back] {
            assert_eq!((stays(&news(how, 0, false)), stays(&news(how, 2, true))), (None, None), "{how:?}");
        }
        for how in [WatchHow::Done, WatchHow::Stopped, WatchHow::Ended, WatchHow::Changed] {
            assert_eq!(stays(&news(how, 2, false)), Some(ASKS), "{how:?}");
            assert_eq!(stays(&news(how, 0, false)), Some(SAYS), "nothing to keep: {how:?}");
            assert_eq!(stays(&news(how, 2, true)), Some(Duration::ZERO), "a Buddy asks: {how:?}");
        }
        assert_eq!(stays(&news(WatchHow::Kept, 2, false)), Some(SAYS));
        assert_eq!(stays(&news(WatchHow::Dropped, 0, false)), Some(Duration::ZERO));
    }
}
