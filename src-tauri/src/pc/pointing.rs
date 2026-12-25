//! "Tell me as I point" (docs/plans/buddy-watches-you.md): Lens says what each thing is that the pointer rests on, one
//! after the other, until they have had enough. This decides when to look and whether what is there is news, by where the
//! pointer is and since when. It asks Windows nothing, so all of it is tested here. `win::point` does the looking.

use super::model::inside;

/// The pointer rests once it hasn't moved for this long. Shorter than for one question: they are going over things.
const RESTS: u64 = 450;
/// Nothing new for this long: they have had enough, or have forgotten that it is on.
pub const ENOUGH: u64 = 90_000;
/// A hand on a mouse is never quite still.
const STILL: i32 = 3;

/// What there is to say about the thing under the pointer, and where that is.
#[derive(Debug, Clone, PartialEq)]
pub struct Told {
    pub rect: [i32; 4],
    pub words: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Due {
    /// Look at what is under the pointer now.
    Look,
    Nothing,
    /// Nothing new for so long that it ends here.
    End,
}

/// One round of it.
pub struct Pointing {
    at: (i32, i32),
    since: u64,
    /// This spot has been looked at.
    looked: bool,
    on: Option<Told>,
    news: u64,
}

impl Pointing {
    pub fn new(at: (i32, i32), now: u64) -> Pointing {
        Pointing { at, since: now, looked: false, on: None, news: now }
    }

    fn holds(&self, rect: &[i32; 4]) -> bool {
        inside(&[self.at.0, self.at.1, 1, 1], rect)
    }

    /// Every time the pointer is asked about. `now` in ms.
    pub fn tick(&mut self, now: u64, at: (i32, i32)) -> Due {
        if !self.rests_at(at) {
            (self.at, self.since, self.looked) = (at, now, false);
            self.on = self.on.take().filter(|t| self.holds(&t.rect));
        }
        if now.saturating_sub(self.news) >= ENOUGH {
            return Due::End;
        }
        if self.looked || now.saturating_sub(self.since) < RESTS {
            return Due::Nothing;
        }
        self.looked = true;
        Due::Look
    }

    /// The pointer hasn't gone on since it rested there.
    pub fn rests_at(&self, at: (i32, i32)) -> bool {
        (self.at.0 - at.0).abs() <= STILL && (self.at.1 - at.1).abs() <= STILL
    }

    /// What the look came to. True: that is news. What they have moved on from meanwhile isn't.
    pub fn found(&mut self, told: Told, at: (i32, i32), now: u64) -> bool {
        if !inside(&[at.0, at.1, 1, 1], &told.rect) {
            return false;
        }
        let new = self.on.as_ref() != Some(&told);
        if new {
            self.news = now;
        }
        self.on = Some(told);
        new
    }

    /// The thing is somewhere else now, or gone. With another one under a pointer that hasn't moved, that one is next.
    pub fn moved(&mut self, rect: Option<[i32; 4]>, now: u64) {
        let Some(on) = self.on.as_mut() else { return };
        match rect {
            Some(r) => on.rect = r,
            None => self.on = None,
        }
        if self.on.as_ref().is_none_or(|t| !self.holds(&t.rect)) {
            (self.on, self.since) = (None, now);
            self.looked = false;
        }
    }

    /// It was switched on or opened, so there may be something else to say about it.
    pub fn changed(&mut self) {
        self.looked = false;
    }

    /// The thing that the pointer is on, once something was said about it.
    pub fn on(&self) -> Option<&Told> {
        self.on.as_ref()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const BOLD: [i32; 4] = [100, 100, 40, 40];
    const ITALIC: [i32; 4] = [140, 100, 40, 40];

    fn told(rect: [i32; 4], words: &str) -> Told {
        Told { rect, words: words.into() }
    }
    /// The first thing that is due with the pointer held at `at` from `from`, and when.
    fn rest(p: &mut Pointing, at: (i32, i32), from: u64) -> (Due, u64) {
        (from..from + ENOUGH + 1).step_by(16).map(|t| (p.tick(t, at), t)).find(|(due, _)| *due != Due::Nothing).expect("something is due in the end")
    }

    #[test]
    fn it_looks_once_the_pointer_rests_and_only_once() {
        let mut p = Pointing::new((10, 10), 0);
        let (due, t) = rest(&mut p, (120, 120), 0);
        assert_eq!(due, Due::Look);
        assert!((RESTS..RESTS + 40).contains(&t), "{t}");
        assert!(p.found(told(BOLD, "Bold"), (120, 120), t));
        assert_eq!(p.on().map(|t| t.words.as_str()), Some("Bold"));
        // A hand that isn't quite still goes nowhere.
        assert!((1..40).all(|i| p.tick(t + 16 * i, (120 + (i % 3) as i32, 121)) == Due::Nothing));
        assert!(p.rests_at((122, 119)) && !p.rests_at((126, 120)));
    }

    #[test]
    fn a_pointer_on_its_way_is_left_alone() {
        let mut p = Pointing::new((0, 0), 0);
        assert!((0..200).all(|i| p.tick(16 * i, (10 * i as i32, 40)) == Due::Nothing));
    }

    #[test]
    fn another_thing_is_news_and_the_same_one_is_not() {
        let mut p = Pointing::new((120, 120), 0);
        let (_, t) = rest(&mut p, (120, 120), 0);
        assert!(p.found(told(BOLD, "Bold"), (120, 120), t));
        // Somewhere else on the same thing.
        let (due, t) = rest(&mut p, (130, 130), t);
        assert_eq!(due, Due::Look);
        assert!(p.on().is_some(), "the ring stays while they are on it");
        assert!(!p.found(told(BOLD, "Bold"), (130, 130), t));
        // The next one: the ring is gone as soon as the pointer is.
        p.tick(t + 16, (150, 120));
        assert_eq!(p.on(), None);
        let (_, t) = rest(&mut p, (150, 120), t + 16);
        assert!(p.found(told(ITALIC, "Italic"), (150, 120), t));
        // And back: they want to read that one again.
        let (_, t) = rest(&mut p, (120, 120), t);
        assert!(p.found(told(BOLD, "Bold"), (120, 120), t));
    }

    #[test]
    fn what_they_have_left_while_lens_looked_is_no_news() {
        let mut p = Pointing::new((120, 120), 0);
        let (_, t) = rest(&mut p, (120, 120), 0);
        assert!(!p.found(told(BOLD, "Bold"), (400, 120), t + 300));
        assert_eq!(p.on(), None);
    }

    #[test]
    fn a_thing_that_scrolls_away_makes_room_for_the_next() {
        let mut p = Pointing::new((120, 120), 0);
        let (_, t) = rest(&mut p, (120, 120), 0);
        p.found(told(BOLD, "First row"), (120, 120), t);
        // Up a little: it is still under the pointer.
        p.moved(Some([100, 90, 40, 40]), t + 100);
        assert_eq!(p.on().map(|t| t.rect), Some([100, 90, 40, 40]));
        assert_eq!(p.tick(t + 1_000, (120, 120)), Due::Nothing);
        // Away, with the pointer where it was.
        p.moved(Some([100, 40, 40, 40]), t + 1_100);
        assert_eq!(p.on(), None);
        assert_eq!(p.tick(t + 1_200, (120, 120)), Due::Nothing, "not while it is still scrolling");
        assert_eq!(rest(&mut p, (120, 120), t + 1_200).0, Due::Look);
        assert!(p.found(told(BOLD, "Fourth row"), (120, 120), t + 1_600));
        // Closed, with its window.
        p.moved(None, t + 1_700);
        assert_eq!(p.on(), None);
        assert_eq!(rest(&mut p, (120, 120), t + 1_700).0, Due::Look);
        // Nothing is ringed: there is nothing to move.
        p.moved(None, t + 9_000);
        assert_eq!(p.tick(t + 9_001, (120, 120)), Due::Nothing);
    }

    #[test]
    fn a_switch_that_they_press_is_told_anew() {
        let mut p = Pointing::new((120, 120), 0);
        let (_, t) = rest(&mut p, (120, 120), 0);
        p.found(told(BOLD, "That's \"Word Wrap\". It's off."), (120, 120), t);
        p.changed();
        assert_eq!(p.tick(t + 16, (120, 120)), Due::Look);
        assert!(p.found(told(BOLD, "That's \"Word Wrap\". It's on."), (120, 120), t + 20));
        p.changed();
        assert_eq!(p.tick(t + 40, (120, 120)), Due::Look);
        assert!(!p.found(told(BOLD, "That's \"Word Wrap\". It's on."), (120, 120), t + 50), "nothing else to say");
    }

    #[test]
    fn it_ends_by_itself_once_there_is_nothing_new() {
        let mut p = Pointing::new((120, 120), 0);
        let (_, t) = rest(&mut p, (120, 120), 0);
        p.found(told(BOLD, "Bold"), (120, 120), t);
        let (due, end) = rest(&mut p, (120, 120), t + 16);
        assert_eq!(due, Due::End);
        assert!((ENOUGH..ENOUGH + 40).contains(&(end - t)), "a minute and a half after the last one: {end}");
        // Each new thing starts that again.
        let mut p = Pointing::new((0, 0), 0);
        for i in 0..40u64 {
            let (at, now) = ((200 + 50 * i as i32, 120), i * (ENOUGH / 2));
            let (due, t) = rest(&mut p, at, now);
            assert_eq!(due, Due::Look, "{i}");
            assert!(p.found(told([at.0 - 5, 110, 20, 20], "x"), at, t));
        }
    }
}
