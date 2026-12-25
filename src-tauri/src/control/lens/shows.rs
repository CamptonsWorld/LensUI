//! Showing the person something in an app (docs/plans/buddy-shows-you.md): what they asked for themselves ([`show`]), and
//! a step that an AI takes them through ([`step`]). Lens presses nothing here, but for "Do it for me".

use super::{asks_first, grants, log, LensDesktop};
use crate::control::grants::Decision;
use crate::control::{Capability, Risk};
use crate::pc::show::{Ask, ShowNeed};
use crate::pc::showing::{End, Over, ShowAnswer, ShowWord, Want, HAD_DONE};
use crate::pc::{On, PcCall, Reply, Target};
use crate::presence::pause::Origin;
use crate::presence::{ring, tool, Actor};
use serde_json::json;
use std::time::Duration;
use tauri::AppHandle;

/// How long the ring stays on something that the person asked for and hasn't pressed.
const SHOWS_FOR: Duration = Duration::from_secs(60);
/// How long a step waits for them. An AI app gives up on a call after a minute, and Lens's own AI doesn't.
const WAITS: Duration = Duration::from_secs(180);
const WAITS_OUTSIDE: Duration = Duration::from_secs(45);
/// An app needs a moment to show what a press did.
const AFTER: Duration = Duration::from_millis(300);
const AFTER_LOOKS: u32 = 5;

/// Shows the person what they asked about in an app, or tells them what a thing is (`pc::show`). They asked, so there is no
/// card. Their own switch for what Lens may use holds here too. `said`: a Buddy on the desktop says the words. `None`: the
/// sentence is about something else.
pub fn show(app: &AppHandle, say: &str, typed: bool, need: ShowNeed, said: bool) -> Result<Option<ShowAnswer>, String> {
    let Some(ask) = crate::pc::available().then(|| crate::pc::show::read(say, &crate::pc::is_open)).flatten() else { return Ok(None) };
    let mine = grants().lock().unwrap_or_else(|e| e.into_inner()).decide_at("internal", &[Capability::UseApps], Risk::Low, None, crate::win_mcp::now_ms());
    let loose = ask.is_loose();
    if let Decision::Block(why) = mine {
        // A sentence that can be about something else has to go on to whoever knows about that.
        return if ask.is_plain() { Err(why) } else { Ok(Some(ShowAnswer { loose, news: None })) };
    }
    if loose && need == ShowNeed::Exact {
        return Ok(Some(ShowAnswer { loose, news: None }));
    }
    let need = ask.need(need);
    let each = ask == Ask::Each;
    let shown = ring::show(app, None, said, Want { ask, typed, need, say: None, wait: SHOWS_FOR, guard: None })?;
    if let Some(s) = shown.as_ref().filter(|s| each || !s.news.app.is_empty()) {
        // What was asked for stays out of it: that can be a mail's subject.
        let what = if each { "Say what things are as you point at them".into() } else { format!("Show something in {}", crate::win_mcp::clean_text(&s.news.app, 60)) };
        log("internal", "lens_pc_show", &what, "approved", None);
    }
    Ok(Some(ShowAnswer { loose, news: shown.map(|s| s.news) }))
}

/// Rings a control for the person, with what an AI says about it, and waits until they have used it. The answer says how that
/// went and what the window has now, so that the AI can go on with the next step.
pub(super) fn step(d: &LensDesktop, client: &str, call: &PcCall) -> Result<Reply, String> {
    let PcCall::Show { target, on, say, wait } = call else { return Err("There is nothing to show.".into()) };
    let window = crate::pc::target(call)?.hwnd;
    let view = match target {
        Target::View(id) => Some(id.clone()),
        Target::Window(_) => None,
    };
    let actor = Actor::from_client(client);
    let longest = if actor.is_external() { WAITS_OUTSIDE } else { WAITS };
    let wait = wait.map_or(longest, |s| Duration::from_secs(s).min(longest));
    // The Buddy on the desktop says what Lens's own AI says. Another app's words stand at the ring, with its name.
    let said = !actor.is_external() && crate::buddy::desk::going::is_here();
    let want = Want { ask: Ask::Step { window: Some(window.to_string()), view: view.clone(), on: on.clone() }, typed: false, need: ShowNeed::Any, say: say.clone(), wait, guard: Some(d.pc_guard(client)) };
    let shown = ring::show(&d.app, Some(actor), said, want)?.ok_or("There is nothing to show.")?;
    let (name, kind) = (shown.news.name.as_str(), shown.news.kind.as_str());
    let types = matches!(kind, "field" | "text area");
    let over = shown.over.recv().map_err(|_| "Lens lost sight of that window. Look at it again.")?;
    let text = match &over {
        Over::Stopped(why) => return Err(why.clone()),
        Over::Said(ShowWord::Stop) | Over::End(End::Closed) => return Ok(Reply { text: over.told(name, types, wait), ..Reply::default() }),
        Over::Said(ShowWord::DoIt) if !types => match done_for_them(d, view.as_deref(), window, on) {
            Some(done) => return Ok(done),
            None => over.told(name, types, wait),
        },
        _ => over.told(name, types, wait),
    };
    let used = matches!(over, Over::End(End::Used) | Over::Said(ShowWord::Done));
    Ok(match window_now(d, client, window, view, used) {
        Some(now) => Reply { text: format!("{text}\n{}", now.text), ..now },
        None => Reply { text, ..Reply::default() },
    })
}

/// "Do it for me" is the person's own press on the control that is ringed, so it goes like one they typed. `None`: it needs
/// their OK, or something to type that only the AI knows, and then the AI does it the usual way.
fn done_for_them(d: &LensDesktop, view: Option<&str>, window: i64, on: &On) -> Option<Reply> {
    let mut step = json!({ "do": "click" });
    match on {
        On::Number(n) => step["on"] = json!(n),
        // "=7" is a control that is called 7.
        On::Name(n) => step["on"] = json!(format!("={n}")),
        On::Nth(n, nth) => (step["on"], step["nth"]) = (json!(format!("={n}")), json!(nth)),
        On::Spot(..) => return None,
    }
    let mut args = json!({ "steps": [step] });
    match view {
        Some(v) => args["view"] = json!(v),
        None => args["window"] = json!(window),
    }
    if asks_first(&d.app, "internal", "lens_pc_do", &args).unwrap_or(true) {
        return None;
    }
    let done = tool::with_origin(Origin::Person, || super::run(&d.app, "internal", "lens_pc_do", &args, "approved")).ok()?;
    let part = |k: &str| done.structured.as_ref().and_then(|s| s[k].as_str()).map(str::to_string);
    Some(Reply { text: format!("{HAD_DONE} {}", done.text), view: part("view"), url: part("source"), ..Reply::default() })
}

/// What the window has now: only what changed for an AI that has seen it before. After a press Lens looks until it shows
/// something else, for as long as an app usually takes for that.
fn window_now(d: &LensDesktop, client: &str, window: i64, since: Option<String>, used: bool) -> Option<Reply> {
    for looks in 1.. {
        std::thread::sleep(AFTER);
        let look = PcCall::Look { window: Some(window.to_string()), find: None, picture: false, since: since.clone() };
        let now = crate::pc::run(look, d.pc_guard(client)).ok()?;
        if !used || looks >= AFTER_LOOKS || since.is_none() || now.view != since {
            return Some(now);
        }
    }
    None
}
