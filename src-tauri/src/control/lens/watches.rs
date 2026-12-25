//! "Watch me" (docs/plans/buddy-watches-you.md): it begins, it is told something, and what it learned is kept, done, read out
//! or forgotten. Everybody who hears the person's own words asks here: a talk with Buddy, Lens search and Lens Voice.

use super::{grants, log};
use crate::ai::magic::{self, Learned};
use crate::control::grants::Decision;
use crate::control::{Capability, Risk};
use crate::pc::watch::session::{self, WatchHow, WatchNews};
use crate::pc::watch::{wish, Wish};
use crate::presence::watching;
use serde::Serialize;
use tauri::{AppHandle, Emitter};

const GO_AHEAD: &str = "Go ahead, I'm watching. Press Done when that's all.";
const NOTHING: &str = "There's nothing to keep any more.";
const NO_SUCH_STEP: &str = "There's no such step.";

/// What came of the sentence.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum WatchCame {
    /// Lens watches from now on.
    Watches,
    /// It was told something, and that is all there is to it.
    Said,
    /// It is over, and there are steps to keep or not.
    Learned,
    /// They asked which steps those are.
    Listed,
    /// There is a routine of that name.
    Taken,
    /// It is a routine now.
    Kept,
    /// They want to have it done: whoever asked runs the steps.
    Try,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct WatchAnswer {
    pub came: WatchCame,
    pub text: String,
    /// What was learned, while that waits for them.
    pub learned: Option<WatchNews>,
}

fn answer(came: WatchCame, text: impl Into<String>) -> WatchAnswer {
    WatchAnswer { came, text: text.into(), learned: session::waiting() }
}

/// `None`: the sentence is about something else.
pub fn watch(app: &AppHandle, say: &str) -> Result<Option<WatchAnswer>, String> {
    if !crate::pc::available() {
        return Ok(None);
    }
    let Some(wish) = wish(say, session::watching().is_some(), session::waiting().is_some()) else { return Ok(None) };
    Ok(Some(match wish {
        Wish::Start(name) => {
            // Their own switch for what Lens may use holds here too.
            let mine = grants().lock().unwrap_or_else(|e| e.into_inner()).decide_at("internal", &[Capability::UseApps], Risk::Low, None, crate::win_mcp::now_ms());
            if let Decision::Block(why) = mine {
                return Err(why);
            }
            watching::begin(app, name)?;
            // What they do stays out of the log: it is theirs until they keep it.
            log("internal", "watch_me", "Watch what you do until you say done", "approved", None);
            answer(WatchCame::Watches, GO_AHEAD)
        }
        Wish::Word(word) => match session::ask(word).or_else(session::waiting) {
            Some(news) if news.how.is_over() => over(&news),
            Some(news) => answer(WatchCame::Said, news.line),
            None => answer(WatchCame::Said, NOTHING),
        },
        Wish::Keep(name) => keep(app, name, Clash::Ask)?,
        Wish::Replace => keep(app, None, Clash::Replace)?,
        Wish::Both => keep(app, None, Clash::Both)?,
        Wish::Try => answer(WatchCame::Try, ""),
        Wish::List => answer(WatchCame::Listed, session::waiting().map_or(NOTHING.into(), |n| listed(&n.steps))),
        Wish::Without(which) => match session::without(which) {
            Some(news) => {
                watching::say(app, &news);
                let more = if news.steps.is_empty() { "That was the only step, so there's nothing left to keep.".into() } else { news.sums_up() };
                answer(if news.steps.is_empty() { WatchCame::Said } else { WatchCame::Learned }, format!("{}. {more}", news.line))
            }
            None => answer(WatchCame::Learned, NO_SUCH_STEP),
        },
        Wish::Forget => {
            if let Some(news) = session::waiting().filter(|n| session::forget(n.id)) {
                watching::say(app, &WatchNews { how: WatchHow::Dropped, steps: vec![], line: String::new(), ..news });
            }
            answer(WatchCame::Said, "Forgotten.")
        }
    }))
}

fn over(news: &WatchNews) -> WatchAnswer {
    answer(if news.how == WatchHow::Dropped || news.steps.is_empty() { WatchCame::Said } else { WatchCame::Learned }, news.sums_up())
}

/// `1. click "Format"`, a line for each.
fn listed(steps: &[String]) -> String {
    steps.iter().enumerate().map(|(i, s)| format!("{}. {s}", i + 1)).collect::<Vec<_>>().join("\n")
}

/// What to do when there is a routine of that name.
#[derive(Clone, Copy, PartialEq)]
enum Clash {
    Ask,
    /// That one goes.
    Replace,
    /// This one gets a number.
    Both,
}

/// The names to try, one after the other.
fn names(name: &str, numbers: bool) -> Vec<String> {
    std::iter::once(name.to_string()).chain((2..=9).filter(|_| numbers).map(|n| format!("{name} {n}"))).collect()
}

/// Makes a routine of it. `name`: what they said now.
fn keep(app: &AppHandle, name: Option<String>, clash: Clash) -> Result<WatchAnswer, String> {
    let Some(news) = session::waiting() else { return Ok(answer(WatchCame::Said, NOTHING)) };
    let theirs = name.is_some() || news.named;
    let name = name.or(news.name.clone()).unwrap_or_else(|| "What you showed me".into());
    // A name that only says what it is about gives way to one that is there.
    for name in names(&name, clash == Clash::Both || (clash == Clash::Ask && !theirs)) {
        if let Learned::Kept(routine, store) = magic::add_learned(&name, &news.steps, clash == Clash::Replace)? {
            session::forget(news.id);
            let _ = app.emit("lens://magic-updated", &store);
            let text = format!("Kept as \"{0}\". Say \"run {0}\" and I'll do it again.", routine.name);
            watching::say(app, &WatchNews { how: WatchHow::Kept, name: Some(routine.name), line: text.clone(), ..news });
            return Ok(answer(WatchCame::Kept, text));
        }
    }
    session::name_it(news.id, &name);
    Ok(answer(WatchCame::Taken, format!("You have a routine called \"{name}\" already. Replace it, keep both, or give this one another name?")))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_steps_are_read_out_by_number() {
        assert_eq!(listed(&["go to Notepad".into(), "click \"Format\"".into()]), "1. go to Notepad\n2. click \"Format\"");
        assert_eq!(listed(&[]), "");
    }

    #[test]
    fn a_name_that_is_taken_gets_a_number_only_when_it_may() {
        assert_eq!(names("Weekly report", false), ["Weekly report"]);
        let numbered = names("Weekly report", true);
        assert_eq!((numbered.len(), numbered[0].as_str(), numbered[1].as_str(), numbered[8].as_str()), (9, "Weekly report", "Weekly report 2", "Weekly report 9"));
    }
}
