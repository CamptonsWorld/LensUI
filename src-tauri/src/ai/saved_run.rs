//! Save this run (docs/plans/conduct-lens.md §5): the steps Lens took once, kept as a routine.
//!
//! A saved step is a tool and its details, not words, so running it again needs no AI and does the
//! same thing. Only the person saves one, from a finished run. Every step is checked when it is
//! saved and again each time it runs, because `magic.json` can be edited by hand. Then it goes
//! through the same runner as any other step: the same approvals, Pause and Undo.

use super::magic::SavedStep;
use super::tools;
use crate::control::tools::{self as control, Call, ShelfAction};
use serde::{Deserialize, Serialize};
use serde_json::Value;

/// One step as the Save as routine sheet shows it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
pub struct SavedStepPreview {
    pub summary: String,
    /// Everything else the step keeps (a note's whole text, each setting), when the summary
    /// doesn't already say it.
    pub detail: String,
    /// It can be saved. When it can't, `reason` says why.
    pub ok: bool,
    pub reason: String,
}

const LOOKED: &str = "It only looked something up.";
const ONE_WINDOW: &str = "It works on one particular window.";
const ONE_PAGE: &str = "It works on one web page.";
const ONE_CHANGE: &str = "It took back one particular change.";
const NOT_YET: &str = "Routines can't repeat this one yet.";

/// The step, tidied and ready to run, or why a routine can't keep it. A tool nobody has listed
/// here is refused, so a new one can't slip into routines unnoticed.
pub fn check(step: &SavedStep) -> Result<SavedStep, String> {
    let args = tools::validate(&step.tool, &step.args)?;
    if control::is_control_tool(&step.tool) {
        let why = match control::parse(&step.tool, &args)? {
            Call::Set { .. } | Call::App { .. } | Call::Preset(_) | Call::SnapshotSave(_) | Call::SnapshotRestore(_) => None,
            Call::Shelf(ShelfAction::Add { .. }) => None,
            Call::Shelf(_) | Call::List { .. } | Call::Get { .. } | Call::Windows => Some(LOOKED),
            Call::Window { .. } => Some(ONE_WINDOW),
            Call::Browser(_) => Some(ONE_PAGE),
            Call::Undo(_) => Some(ONE_CHANGE),
            _ => Some(NOT_YET),
        };
        if let Some(why) = why {
            return Err(why.into());
        }
    } else if step.tool == "search_files" {
        return Err(LOOKED.into());
    }
    Ok(SavedStep { tool: step.tool.clone(), args })
}

fn value_words(v: &Value) -> String {
    match v {
        Value::String(s) => s.clone(),
        Value::Bool(true) => "on".into(),
        Value::Bool(false) => "off".into(),
        other => other.to_string(),
    }
}

/// A setting's name as Settings writes it.
fn label(path: &str) -> String {
    use crate::control::catalogue as c;
    c::FIELDS.iter().find(|f| f.0 == path).map(|f| f.1.to_string()).unwrap_or_else(|| c::auto_label(path))
}

/// What the one-line summary leaves out. The person sees all of it before they press Save.
fn detail(step: &SavedStep) -> String {
    let s = |k: &str| step.args.get(k).and_then(Value::as_str).unwrap_or("").trim().to_string();
    let join = |parts: Vec<String>| parts.into_iter().filter(|p| !p.is_empty()).collect::<Vec<_>>().join("\n");
    if step.tool == "create_note" {
        return join(vec![s("title"), s("text")]);
    }
    if !control::is_control_tool(&step.tool) {
        return String::new();
    }
    match control::parse(&step.tool, &step.args) {
        Ok(Call::Set { changes }) => changes.iter().map(|(k, v)| format!("{}: {}", label(k), value_words(v))).collect::<Vec<_>>().join("\n"),
        Ok(Call::Shelf(ShelfAction::Add { title, text, url })) => join(vec![title, text, url.unwrap_or_default()]),
        _ => String::new(),
    }
}

/// What each step of a run would keep. Runs nothing.
pub fn preview(steps: &[SavedStep]) -> Vec<SavedStepPreview> {
    steps
        .iter()
        .map(|step| match check(step) {
            Ok(step) => SavedStepPreview { summary: summary(&step), detail: detail(&step), ok: true, reason: String::new() },
            Err(reason) => SavedStepPreview { summary: summary(step), detail: String::new(), ok: false, reason },
        })
        .collect()
}

fn summary(step: &SavedStep) -> String {
    match control::is_control_tool(&step.tool).then(|| control::parse(&step.tool, &step.args)) {
        // Window numbers, paths and undo ids mean nothing to the person.
        Some(Ok(Call::Window { .. })) => "Change a window".into(),
        Some(Ok(Call::Get { .. })) => "Read Lens settings".into(),
        Some(Ok(Call::Undo(_))) => "Undo a change".into(),
        // Each setting is in the detail; one line stays readable.
        Some(Ok(Call::Set { changes })) => format!("Change {} Lens setting{}", changes.len(), if changes.len() == 1 { "" } else { "s" }),
        _ => tools::describe(&step.tool, &step.args),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn step(tool: &str, args: Value) -> SavedStep {
        SavedStep { tool: tool.into(), args }
    }

    #[test]
    fn steps_that_mean_the_same_next_time_can_be_saved() {
        for (tool, args) in [
            ("launch_app", json!({ "name": "Spotify" })),
            ("snap_window", json!({ "slot": "left" })),
            ("set_volume", json!({ "level": 20 })),
            ("create_note", json!({ "text": "Stand-up at ten" })),
            ("lens_app", json!({ "action": "launch", "name": "Spotify" })),
            ("lens_set", json!({ "changes": { "dock.style": "slim" } })),
            ("lens_apply_preset", json!({ "id": "focus" })),
            ("lens_shelf", json!({ "action": "add", "text": "Milk" })),
        ] {
            assert!(check(&step(tool, args)).is_ok(), "{tool} should be savable");
        }
    }

    #[test]
    fn steps_that_only_made_sense_once_say_why() {
        for (tool, args, why) in [
            ("lens_window_action", json!({ "hwnd": 4128, "action": "minimize" }), ONE_WINDOW),
            ("lens_browser_navigate", json!({ "input": "https://example.com" }), ONE_PAGE),
            ("lens_browser_read", json!({}), ONE_PAGE),
            ("search_files", json!({ "query": "tax" }), LOOKED),
            ("lens_windows", json!({}), LOOKED),
            ("lens_shelf", json!({ "action": "list" }), LOOKED),
            ("lens_undo", json!({}), ONE_CHANGE),
        ] {
            assert_eq!(check(&step(tool, args)).unwrap_err(), why, "{tool}");
        }
    }

    #[test]
    fn a_bad_step_is_refused() {
        for (tool, args) in [
            ("run_shell", json!({ "command": "dir" })),
            ("delete_file", json!({ "path": "C:\\x" })),
            ("made_up", json!({})),
            ("launch_app", json!({ "name": "C:\\evil.exe" })),
            ("set_volume", json!({ "level": 900 })),
            ("set_volume", json!("loud")),
            ("send_to_cloud", json!({})),
        ] {
            assert!(check(&step(tool, args)).is_err(), "{tool} must be refused");
        }
    }

    /// Every tool Lens has is either listed as savable above or refused with a reason in words.
    #[test]
    fn a_tool_the_check_has_not_met_is_refused() {
        for t in control::TOOLS.iter().filter(|t| t.read_only) {
            assert!(check(&step(t.name, json!({}))).is_err(), "{} only reads", t.name);
        }
    }

    #[test]
    fn the_person_sees_everything_a_step_keeps() {
        let long = "word ".repeat(100);
        let p = preview(&[
            step("create_note", json!({ "title": "Shopping", "text": long })),
            step("lens_set", json!({ "changes": { "dock.style": "slim", "topBar.autoHide": "overlap" } })),
            step("launch_app", json!({ "name": "Spotify" })),
        ]);
        assert!(p[0].detail.starts_with("Shopping\n") && p[0].detail.contains(long.trim()));
        assert_eq!(p[1].summary, "Change 2 Lens settings");
        assert!(p[1].detail.contains("Dock style: slim") && p[1].detail.contains("Top bar auto-hide: overlap"));
        assert_eq!((p[2].summary.as_str(), p[2].detail.as_str()), ("Open Spotify", ""));
    }
}
