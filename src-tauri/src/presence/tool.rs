//! Maps Lens assistant / voice tool calls (`ai::tools`) to presence steps, and carries "who is
//! acting" for the current thread so one hook in `LensToolHost::run` serves the AI runner, voice,
//! the magic menu and MCP's legacy tools alike. Pure apart from the thread-local.

use std::cell::RefCell;

use serde_json::Value;

use super::pause::Origin;
use super::{Actor, Step, StepKind};

thread_local! {
    /// The actor, and the name the undo record is kept under.
    static CURRENT: RefCell<Option<(Actor, String)>> = const { RefCell::new(None) };
    static ORIGIN: std::cell::Cell<Origin> = const { std::cell::Cell::new(Origin::Agent) };
    static REQUEST: RefCell<Option<String>> = const { RefCell::new(None) };
}

/// Runs `f` as a step of this request to Lens's own AI, so that one which waits for the person ends when they call the
/// request off.
pub fn with_request<R>(id: &str, f: impl FnOnce() -> R) -> R {
    struct Back(Option<String>);
    impl Drop for Back {
        fn drop(&mut self) {
            REQUEST.with(|c| *c.borrow_mut() = self.0.take());
        }
    }
    let _back = Back(REQUEST.with(|c| c.replace(Some(id.to_string()))));
    f()
}

/// The request this thread is taking a step for. Read it before handing work to another thread, like [`current_origin`].
pub fn current_request() -> Option<String> {
    REQUEST.with(|c| c.borrow().clone())
}

/// Runs `f` with `origin` as who decided on the steps taken on this thread. Pause holds an
/// agent's steps and never the person's (`super::pause`); without this a step counts as an agent's.
pub fn with_origin<R>(origin: Origin, f: impl FnOnce() -> R) -> R {
    struct Back(Origin);
    impl Drop for Back {
        fn drop(&mut self) {
            ORIGIN.with(|c| c.set(self.0));
        }
    }
    let _back = Back(ORIGIN.with(|c| c.replace(origin)));
    f()
}

/// Who decided on the step this thread is taking. Read it before handing work to another thread.
pub fn current_origin() -> Origin {
    ORIGIN.with(|c| c.get())
}

/// Runs `f` with `actor` as the presence actor for tool calls made on this thread.
pub fn with_actor<R>(actor: Actor, f: impl FnOnce() -> R) -> R {
    let name = actor.kind.clone();
    acting((actor, name), f)
}

/// Runs `f` as a connected app, by the name it goes by in Lens: the banner says who it is, and
/// "undo that" from the same app finds the step again.
pub fn with_client<R>(client: &str, f: impl FnOnce() -> R) -> R {
    acting((Actor::from_client(client), client.to_string()), f)
}

fn acting<R>(who: (Actor, String), f: impl FnOnce() -> R) -> R {
    struct Back(Option<(Actor, String)>);
    impl Drop for Back {
        fn drop(&mut self) {
            CURRENT.with(|c| *c.borrow_mut() = self.0.take());
        }
    }
    let _back = Back(CURRENT.with(|c| c.replace(Some(who))));
    f()
}

/// The actor for this thread (Lens itself unless a caller said otherwise).
pub fn current_actor() -> Actor {
    CURRENT.with(|c| c.borrow().as_ref().map(|w| w.0.clone())).unwrap_or_else(Actor::lens)
}

/// The name this thread's steps are recorded under.
pub fn current_client() -> String {
    CURRENT.with(|c| c.borrow().as_ref().map(|w| w.1.clone())).unwrap_or_else(|| Actor::lens().kind)
}

/// Short "Theme → Nord" style label for settings-like tools; None means use the tool summary.
pub fn setting_chip(tool: &str, args: &Value) -> Option<String> {
    let s = |k: &str| args.get(k).and_then(Value::as_str).unwrap_or("").to_string();
    let n = |k: &str| args.get(k).and_then(Value::as_i64);
    let b = |k: &str| args.get(k).and_then(Value::as_bool);
    let onoff = |v: Option<bool>| match v {
        Some(true) => "on",
        Some(false) => "off",
        None => "toggle",
    };
    Some(match tool {
        "set_theme_pack" => format!("Theme → {}", pretty(&s("id"))),
        "set_color_mode" => format!("Mode → {}", pretty(&s("mode"))),
        "set_accent" => format!("Accent → {}", s("color")),
        "set_dock_style" => format!("Dock → {}", pretty(&s("style"))),
        "set_wallpaper_scene" => format!("Scene → {}", pretty(&s("scene"))),
        "set_night_light" => format!("Night light → {}", onoff(b("enabled"))),
        "set_focus_mode" => format!("Focus → {}", onoff(b("enabled"))),
        "set_calm_mode" => format!("Calm → {}", onoff(b("enabled"))),
        "set_dnd" => format!("Do Not Disturb → {}", onoff(b("enabled"))),
        "set_mute" => format!("Sound → {}", if b("muted") == Some(true) { "muted" } else { "on" }),
        "set_volume" | "set_brightness" => {
            let what = if tool == "set_volume" { "Volume" } else { "Brightness" };
            match (n("level"), n("delta")) {
                (Some(l), _) => format!("{what} → {l}%"),
                (_, Some(d)) => format!("{what} {}{}%", if d >= 0 { "+" } else { "" }, d),
                _ => what.to_string(),
            }
        }
        _ => return None,
    })
}

fn pretty(id: &str) -> String {
    let t = id.trim().replace(['-', '_'], " ");
    let mut out = String::new();
    for (i, w) in t.split_whitespace().enumerate() {
        if i > 0 {
            out.push(' ');
        }
        let mut c = w.chars();
        if let Some(f) = c.next() {
            out.extend(f.to_uppercase());
            out.push_str(c.as_str());
        }
    }
    out.chars().take(40).collect()
}

/// The step to show for a tool call. Tools that only read (search, overview) still get a light
/// "travel" step so the user sees Lens is doing something.
pub fn step_for_tool(tool: &str, args: &Value, summary: &str) -> Step {
    let kind = match tool {
        "snap_window" | "arrange_windows" | "move_window" | "window_action" | "maximize" | "minimize" | "restore" | "pin"
        | "next_monitor" | "prev_monitor" | "show_desktop" | "workspace" | "switch_workspace" | "virtual_desktop" => StepKind::Window,
        "launch_app" | "open_app" | "focus_app" | "switch_app" | "close_app" | "open_overview" | "open_settings_page" | "open_site" | "web_search" | "take_screenshot" | "desk_buddy" | "ask_buddy" => StepKind::Click,
        "create_note" => StepKind::Type,
        "control_music" | "app_volume" | "switch_sound" | "desktop_icons" | "show_taskbar" | "hide_taskbar" | "pin_app" | "power" => StepKind::Setting,
        t if t.starts_with("set_") || t.starts_with("change_") || t == "next_wallpaper" || t == "start_timer" || t == "lock_screen" => {
            StepKind::Setting
        }
        _ => StepKind::Travel,
    };
    let label = setting_chip(tool, args).unwrap_or_else(|| summary.chars().take(80).collect());
    let mut s = Step::new(kind, label.clone());
    if kind == StepKind::Setting {
        s.settings = vec![label];
    }
    if kind == StepKind::Type {
        s.text = args.get("text").and_then(Value::as_str).map(|t| t.chars().take(200).collect());
    }
    s
}

#[cfg(test)]
mod request_tests {
    use super::*;

    #[test]
    fn a_step_knows_which_request_it_is_for_and_only_while_it_runs() {
        assert_eq!(current_request(), None);
        let inner = with_request("ai-1", || (current_request(), with_request("ai-2", current_request), current_request()));
        assert_eq!(inner, (Some("ai-1".into()), Some("ai-2".into()), Some("ai-1".into())));
        let _ = std::panic::catch_unwind(|| with_request("ai-3", || panic!("a step that breaks")));
        assert_eq!(current_request(), None);
    }
}

/// Snap slot from `snap_window` args, for the window ghost destination.
pub fn snap_slot(tool: &str, args: &Value) -> Option<String> {
    if tool != "snap_window" {
        return None;
    }
    args.get("slot").and_then(Value::as_str).map(|s| s.to_string())
}
