//! Spoken commands that another part of Lens carries out: the Shelf, a summary, the list of what to
//! say, and a question for the AI while the conversation view is off. They were events that nothing
//! listened to, so Lens said "Opened the Shelf." and nothing opened. Each one is a call now, and says
//! what came of it.

use super::{grammar::Target, winops};
use crate::app::{conversation, notices};
use crate::ai::everyday::{host::open_lens, LensWindow};
use crate::ai::tools::{lens::LensToolHost, ToolHost};
use crate::commands::{clip, shelf};
use serde_json::{json, Map, Value};
use tauri::AppHandle;

pub(super) fn open_shelf(app: &AppHandle) -> Result<String, String> {
    open_lens(app, LensWindow::Shelf).map(|_| "Opened the Shelf.".into())
}

/// What is selected in the app in front, kept on the Shelf.
pub(super) fn selection_to_shelf(app: &AppHandle) -> Result<String, String> {
    clip::selection_to_shelf(app.clone(), None).map(|_| "Added the selection to the Shelf.".into())
}

/// Once the person said yes. What they pinned stays.
pub(super) fn clear_shelf(app: &AppHandle) -> Result<String, String> {
    shelf::shelf_clear(app.clone(), crate::shelf::model::DEFAULT_SHELF.into(), Some(false)).map(cleared)
}

fn cleared(things: usize) -> String {
    match things {
        0 => "Nothing to clear on the Shelf. What you pinned stays.".into(),
        1 => "Cleared 1 thing from the Shelf.".into(),
        n => format!("Cleared {n} things from the Shelf."),
    }
}

/// "Lens, help": the list of what to say, over the app the person is in. It stays until they close
/// it, with its own key, with Esc in any app, or with "stop".
pub(super) fn show_help(app: &AppHandle) -> Result<String, String> {
    if conversation::in_the_way(&winops::front()) {
        return Err(NOT_OVER_THIS.into());
    }
    crate::app::setup::when_page_ready(app, notices::VOICE, || super::help(true));
    let h = app.clone();
    crate::failsafe::thread::spawn(move || {
        if notices::voice_shows(&h) && crate::presence::esc::pressed_while(|| notices::voice_is_up(&h)) {
            super::help(false);
        }
    });
    Ok("Here's what you can say.".into())
}

const NOT_OVER_THIS: &str = "The list doesn't open over a game or a full-screen app. Ask again on the desktop.";

/// A question for the AI, with the words it is about.
#[derive(Debug, Clone, Default, PartialEq)]
pub(super) struct Question {
    pub text: String,
    /// `AiContext`, as the person asked for it: what is selected, or what a window says.
    pub about: Map<String, Value>,
    /// What those words are, for the line under the answer ("Reading the selection…").
    pub source: Option<&'static str>,
}

impl Question {
    pub(super) fn plain(text: &str) -> Question {
        Question { text: text.into(), ..Default::default() }
    }

    fn summary(field: &str, words: String, source: &'static str) -> Question {
        let about = Map::from_iter([(field.to_string(), Value::String(words))]);
        Question { text: "Summarise this in a few short sentences.".into(), about, source: Some(source) }
    }
}

/// "Summarise this page", "summarise the selection", or just "summarise": what is selected, else
/// what the window in front says, where Lens can read it.
pub(super) fn to_summarise(app: &AppHandle, what: Target) -> Result<Question, String> {
    if what != Target::Page {
        if let Some(words) = clip::selection_read().text.filter(|t| !t.trim().is_empty()) {
            return Ok(Question::summary("selection", words, "the selection"));
        }
    }
    if what != Target::Selection && crate::pc::available() {
        let words = LensToolHost { app: app.clone() }.read_window(THIS_WINDOW)?;
        return Ok(Question::summary("page_text", words, "the window in front"));
    }
    Err(SELECT_FIRST.into())
}

/// How a person asks for the window in front (`pc::instant::reads`).
const THIS_WINDOW: &str = "read this window to me";
const SELECT_FIRST: &str = "Select the words first, then say \"summarise the selection\".";

/// Lens Command answers it, as if it had been typed there.
pub(super) fn ask_in_command(app: &AppHandle, q: Question) -> Result<(), String> {
    let open = json!({ "layout": "full", "mode": "ask", "text": q.text, "run": true, "about": q.about });
    let h = app.clone();
    crate::app::mainwatch::on_main(app, "opening Command by voice", move || crate::app::integration::show_command(&h, open)).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn clearing_the_shelf_says_how_much_went() {
        assert_eq!(cleared(0), "Nothing to clear on the Shelf. What you pinned stays.");
        assert_eq!(cleared(1), "Cleared 1 thing from the Shelf.");
        assert_eq!(cleared(12), "Cleared 12 things from the Shelf.");
    }

    #[test]
    fn a_summary_carries_the_words_it_is_about() {
        let q = Question::summary("page_text", "Trains run late today.".into(), "the window in front");
        let about: crate::ai::AiContext = serde_json::from_value(Value::Object(q.about.clone())).unwrap();
        assert_eq!(about.fields(), ["page_text"]);
        assert!(q.text.starts_with("Summarise"));
        assert_eq!(Question::plain("How tall is it?").about, Map::new());
        // The sentence that picks the window in front is one Lens still reads that way.
        assert_eq!(crate::pc::instant::reads(THIS_WINDOW, &|_| false), Some(None));
        // Not read as something else when a person says what they are told to say.
        let said = SELECT_FIRST.split('"').nth(1).unwrap();
        let heard = super::super::grammar::interpret(said, &Default::default());
        assert_eq!(heard.command, Some(super::super::grammar::VoiceCommand::Summarize(Target::Selection)));
    }

    /// The bug this file is for: an event in `mod.rs` that no page of Lens listens to.
    #[test]
    fn every_event_for_a_page_is_one_a_page_hears() {
        let here = include_str!("mod.rs");
        let heard_by = [include_str!("../../../src/voice/useConversation.ts"), include_str!("../../../src/voice/useVoiceHud.ts")];
        let actions: Vec<&str> = here.split("apply_ui(\"").skip(1).filter_map(|s| s.split('"').next()).collect();
        assert!(actions.len() >= 3, "{actions:?}");
        for a in actions {
            assert!(heard_by.iter().any(|page| page.contains(&format!("action === \"{a}\""))), "no page hears \"{a}\"");
        }
    }
}
