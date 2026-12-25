//! The ring round the one thing that Lens is showing somebody in an app (docs/plans/buddy-shows-you.md, "The ring"). It
//! isn't a step of an agent: nothing is pressed, so it starts no run and there is no orb to stop. It shows with "Lens at
//! work" off too, because somebody asked to be shown something. Over a full screen app and on a locked PC it is nowhere,
//! like every step.

use super::geom::{self, LRect, PRect, ScreenArea};
use super::{Actor, Env};
use crate::pc::showing::Ring;
use serde::Serialize;

/// Where the ring is (`Round`), for the overlay and for a Buddy on the desktop.
pub const EVT_RING: &str = "lens://presence/ring";
/// How it goes (`pc::showing::ShowNews`), for whoever asked.
#[cfg_attr(not(windows), allow(dead_code))]
pub const EVT_SHOW: &str = "lens://pc/show";

/// The ring as the overlay draws it.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Round {
    /// Which show it is, and which thing in it. Another one comes in anew instead of sliding over from the last.
    pub show: u64,
    pub step: usize,
    /// Logical px on `monitor`. None: it is nowhere just now.
    pub target: Option<LRect>,
    pub monitor: Option<ScreenArea>,
    /// What stands at it. None: a Buddy says it.
    pub words: Option<String>,
    /// Round the pointer: it closes in on it.
    pub round: bool,
    /// One of many that they point at: it comes in quietly.
    pub many: bool,
}

/// How much of what an AI says about a step stands at the ring.
const WORDS_MAX: usize = 160;

impl Round {
    pub fn nowhere(&self) -> Round {
        Round { target: None, monitor: None, words: None, ..self.clone() }
    }

    /// `by`: the AI that shows it, when that is somebody else's. `said`: a Buddy says the words.
    pub fn of(show: u64, ring: Option<&Ring>, by: Option<&Actor>, said: bool, env: Env, monitors: &[ScreenArea]) -> Round {
        let none = Round { show, step: ring.map_or(0, |r| r.step), target: None, monitor: None, words: None, round: false, many: false };
        let Some(r) = ring.filter(|_| !env.fullscreen && !env.locked) else { return none };
        let rect = PRect { x: r.rect[0], y: r.rect[1], w: r.rect[2], h: r.rect[3] };
        let Some(m) = geom::monitor_for(monitors, rect) else { return none };
        let words = match by.filter(|a| a.is_external()) {
            // Whose words these are has to show, whoever says them too.
            Some(a) => Some(format!("{} · {}", a.label, r.words)),
            None => Some(r.words.clone()).filter(|w| (r.many || !said) && !w.is_empty()),
        };
        Round { target: Some(geom::to_local(rect, &m)), monitor: Some(m), words: words.map(|w| w.chars().filter(|c| !c.is_control()).take(WORDS_MAX).collect()), round: r.round, many: r.many, ..none }
    }
}

/// Shows somebody something in an app, with the ring on this PC's screens. `by`: the AI that shows it; None when the person
/// asked. `said`: a Buddy on the desktop says the words. `None`: Lens isn't as sure as `want` has it be.
#[cfg(windows)]
pub fn show(app: &tauri::AppHandle, by: Option<Actor>, said: bool, want: crate::pc::showing::Want) -> Result<Option<crate::pc::showing::Shown>, String> {
    use crate::pc::showing::Stage as _;
    let stage = OnScreen { app: app.clone(), by, said, sent: Default::default() };
    // Nobody asked for an AI's step in so many words, so its first line is news like the rest.
    let first = stage.by.is_some().then(|| OnScreen { app: app.clone(), by: stage.by.clone(), said, sent: Default::default() });
    let shown = crate::pc::win::point::show(want, Box::new(stage))?;
    if let (Some(first), Some(shown)) = (first, &shown) {
        first.tell(&shown.news);
    }
    Ok(shown)
}

#[cfg(not(windows))]
pub fn show(_: &tauri::AppHandle, _: Option<Actor>, _: bool, _: crate::pc::showing::Want) -> Result<Option<crate::pc::showing::Shown>, String> {
    Err("Using other apps needs Lens on Windows.".into())
}

/// This PC's screens as the stage for it.
#[cfg(windows)]
struct OnScreen {
    app: tauri::AppHandle,
    by: Option<Actor>,
    said: bool,
    /// The thing that a Buddy on the desktop was sent to last.
    sent: std::cell::Cell<Option<(u64, usize)>>,
}

#[cfg(windows)]
impl crate::pc::showing::Stage for OnScreen {
    fn ring(&self, id: u64, ring: Option<&Ring>) {
        let round = Round::of(id, ring, self.by.as_ref(), self.said, super::win::env(), &super::win::monitors());
        if let Some(r) = ring.filter(|r| r.goes && round.target.is_some()) {
            if self.sent.replace(Some((id, r.step))) != Some((id, r.step)) {
                crate::buddy::desk::going::shows(r.rect, r.opens);
            }
        }
        super::win::ring(&self.app, round);
    }

    fn tell(&self, news: &crate::pc::showing::ShowNews) {
        use tauri::Emitter;
        if news.how.is_over() {
            crate::buddy::desk::going::has_shown(self.by.is_some());
        }
        // Whose words they are has to show, and only the ring can say that: another app's steps have no keys in Lens.
        let steps = self.by.as_ref().is_some_and(|a| !a.is_external());
        let _ = self.app.emit(EVT_SHOW, crate::pc::showing::ShowNews { steps, ..news.clone() });
    }

    fn seen(&self) -> bool {
        super::win::draws()
    }

    fn esc(&self) {
        // The person's own question: the ring goes, and nothing else was going on. Where an AI shows it, that stops too.
        if self.by.is_some() {
            super::stop(&self.app);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const LEFT: ScreenArea = ScreenArea { rect: PRect { x: 0, y: 0, w: 1920, h: 1080 }, work: PRect { x: 0, y: 0, w: 1920, h: 1040 }, scale: 1.0 };
    const SHARP: ScreenArea = ScreenArea { rect: PRect { x: 1920, y: 0, w: 2560, h: 1600 }, work: PRect { x: 1920, y: 0, w: 2560, h: 1600 }, scale: 2.0 };

    fn ring(rect: [i32; 4]) -> Ring {
        Ring { id: 7, step: 1, rect, words: "Now press \"Save\".".into(), round: false, goes: true, opens: false, many: false }
    }
    fn of(ring: Option<&Ring>, by: Option<&Actor>, said: bool, env: Env) -> Round {
        Round::of(7, ring, by, said, env, &[LEFT, SHARP])
    }

    #[test]
    fn it_is_drawn_on_the_screen_that_the_thing_is_on() {
        let r = of(Some(&ring([2020, 100, 80, 40])), None, false, Env::default());
        assert_eq!((r.show, r.step, r.monitor), (7, 1, Some(SHARP)));
        assert_eq!(r.target, Some(LRect { x: 50.0, y: 50.0, w: 40.0, h: 20.0 }));
        assert_eq!(r.words.as_deref(), Some("Now press \"Save\"."));
        let r = of(Some(&ring([10, 20, 80, 40])), None, true, Env::default());
        assert_eq!((r.monitor, r.words, r.many), (Some(LEFT), None, false), "a Buddy says it");
        let r = of(Some(&Ring { many: true, ..ring([10, 20, 80, 40]) }), None, true, Env::default());
        assert_eq!((r.words.as_deref(), r.many), (Some("Now press \"Save\"."), true), "they look at their pointer, so it stands there too");
        assert_eq!(of(Some(&Ring { many: true, words: String::new(), ..ring([10, 20, 80, 40]) }), None, false, Env::default()).words, None);
    }

    #[test]
    fn it_is_nowhere_over_a_full_screen_app_and_on_a_locked_pc() {
        let there = ring([10, 20, 80, 40]);
        for env in [Env { fullscreen: true, ..Env::default() }, Env { locked: true, ..Env::default() }] {
            let r = of(Some(&there), None, false, env);
            assert_eq!((r.target, r.monitor, r.words, r.step), (None, None, None, 1));
        }
        assert!(of(Some(&there), None, false, Env { reduced_motion: true, ..Env::default() }).target.is_some());
        assert_eq!(of(None, None, false, Env::default()).target, None);
        assert_eq!(Round::of(7, Some(&there), None, false, Env::default(), &[]).target, None, "no screen at all");
    }

    #[test]
    fn it_says_which_outside_app_shows_something() {
        let claude = Actor::of_kind("claude-desktop");
        let r = of(Some(&ring([10, 20, 80, 40])), Some(&claude), true, Env::default());
        assert_eq!(r.words.as_deref(), Some("Claude Desktop · Now press \"Save\"."), "also when a Buddy says it");
        assert_eq!(of(Some(&ring([10, 20, 80, 40])), Some(&Actor::lens()), false, Env::default()).words.as_deref(), Some("Now press \"Save\"."));
        let long = Ring { words: format!("line\nbreak {}", "a".repeat(400)), ..ring([10, 20, 80, 40]) };
        let words = of(Some(&long), Some(&claude), false, Env::default()).words.unwrap();
        assert!(words.starts_with("Claude Desktop · linebreak a") && words.chars().count() == WORDS_MAX);
    }
}
