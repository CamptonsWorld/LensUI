//! Every voice command Lens understands: shown by "Lens, help", listed (and switchable) in the
//! Voice settings card, and used for "did you mean" suggestions. Standard library only.

pub struct CommandInfo {
    /// Stable id: the intent action, or a voice-only command id.
    pub id: &'static str,
    pub group: &'static str,
    pub title: &'static str,
    /// What to say (the first one is shown in help).
    pub examples: &'static [&'static str],
    /// "low" runs straight away, "confirm" asks first, "guarded" runs only into safe targets.
    pub risk: &'static str,
}

#[cfg(test)]
pub const GROUPS: &[&str] = &["Windows", "Apps", "Desktop", "Look", "System", "Shelf & clipboard", "Ask & Command", "Voice"];

pub const COMMANDS: &[CommandInfo] = &[
    // Windows
    CommandInfo { id: "window_action", group: "Windows", title: "Minimise, restore, pin", examples: &["minimise this", "restore", "pin this on top", "unpin this window", "minimise chrome"], risk: "low" },
    CommandInfo { id: "close_app", group: "Windows", title: "Close a window or app", examples: &["close this window", "close notepad"], risk: "confirm" },
    CommandInfo { id: "snap_window", group: "Windows", title: "Snap or maximise the window", examples: &["snap left", "maximise this", "snap right", "move window to the top left", "centre this"], risk: "low" },
    CommandInfo { id: "move_window", group: "Windows", title: "Move to another monitor or workspace", examples: &["move this to the next monitor", "move this window to workspace two"], risk: "low" },
    CommandInfo { id: "arrange_windows", group: "Windows", title: "Arrange windows", examples: &["arrange windows", "grid layout", "side by side"], risk: "low" },
    CommandInfo { id: "show_desktop", group: "Windows", title: "Show the desktop", examples: &["show desktop", "minimise everything"], risk: "low" },
    // Apps
    CommandInfo { id: "open_app", group: "Apps", title: "Open an app", examples: &["open spotify", "launch visual studio code"], risk: "low" },
    CommandInfo { id: "switch_app", group: "Apps", title: "Switch to an app", examples: &["switch to chrome", "go to slack"], risk: "low" },
    CommandInfo { id: "search_files", group: "Apps", title: "Find files and apps", examples: &["find budget", "where is my resume"], risk: "low" },
    CommandInfo { id: "pin_app", group: "Apps", title: "Pin an app to the Dock", examples: &["pin spotify to the dock", "take word off the dock"], risk: "low" },
    CommandInfo { id: "web_search", group: "Apps", title: "Search the web", examples: &["search the web for tide times", "search youtube for cat videos", "directions to the airport"], risk: "low" },
    CommandInfo { id: "open_site", group: "Apps", title: "Open a website", examples: &["go to wikipedia dot org"], risk: "low" },
    // Desktop
    CommandInfo { id: "switch_workspace", group: "Desktop", title: "Switch workspace", examples: &["workspace two", "next workspace", "previous workspace"], risk: "low" },
    CommandInfo { id: "virtual_desktop", group: "Desktop", title: "New desktop", examples: &["new desktop", "close this desktop"], risk: "low" },
    CommandInfo { id: "open_overview", group: "Desktop", title: "Overview", examples: &["overview", "show all windows"], risk: "low" },
    CommandInfo { id: "next_wallpaper", group: "Desktop", title: "Next wallpaper", examples: &["next wallpaper"], risk: "low" },
    CommandInfo { id: "set_wallpaper_scene", group: "Desktop", title: "Moving wallpaper", examples: &["play the lagoon backdrop", "night drive"], risk: "low" },
    CommandInfo { id: "set_calm_mode", group: "Desktop", title: "Calm mode", examples: &["calm mode", "calm mode off"], risk: "low" },
    CommandInfo { id: "desktop_icons", group: "Desktop", title: "Desktop icons", examples: &["hide the desktop icons", "show the desktop icons"], risk: "low" },
    CommandInfo { id: "hide_taskbar", group: "Desktop", title: "The Windows taskbar", examples: &["hide the taskbar", "bring back the taskbar"], risk: "confirm" },
    CommandInfo { id: "make_backdrop", group: "Look", title: "Make a backdrop", examples: &["make me a calm blue aurora backdrop", "create a pink gradient"], risk: "low" },
    // Look
    CommandInfo { id: "set_color_mode", group: "Look", title: "Dark or light mode", examples: &["dark mode", "light mode"], risk: "low" },
    CommandInfo { id: "set_theme_pack", group: "Look", title: "Theme", examples: &["theme tokyo night", "use the nord theme"], risk: "low" },
    CommandInfo { id: "set_accent", group: "Look", title: "Accent colour", examples: &["accent purple", "change the accent colour to teal"], risk: "low" },
    CommandInfo { id: "set_dock_style", group: "Look", title: "Dock style", examples: &["make the dock slim", "switch the dock to taskbar"], risk: "low" },
    CommandInfo { id: "change_setting", group: "Look", title: "Change a Lens setting", examples: &["hide the dock", "bigger text", "make the dock wooden", "turn off animations"], risk: "low" },
    // System
    CommandInfo { id: "set_volume", group: "System", title: "Volume", examples: &["volume thirty percent", "louder", "turn it down"], risk: "low" },
    CommandInfo { id: "set_mute", group: "System", title: "Mute sound", examples: &["mute", "unmute"], risk: "low" },
    CommandInfo { id: "app_volume", group: "System", title: "One app's sound", examples: &["mute spotify", "turn chrome down", "set discord to forty percent"], risk: "low" },
    CommandInfo { id: "switch_sound", group: "System", title: "Where sound plays", examples: &["switch the sound to my headphones", "use the speakers"], risk: "low" },
    CommandInfo { id: "control_music", group: "System", title: "Music and videos", examples: &["pause the music", "next song", "pause spotify"], risk: "low" },
    CommandInfo { id: "set_brightness", group: "System", title: "Brightness", examples: &["brightness sixty", "dim the screen"], risk: "low" },
    CommandInfo { id: "set_dnd", group: "System", title: "Do Not Disturb", examples: &["do not disturb", "do not disturb for thirty minutes", "no notifications until five"], risk: "low" },
    CommandInfo { id: "set_focus_mode", group: "System", title: "Focus mode", examples: &["focus mode on", "help me focus"], risk: "low" },
    CommandInfo { id: "set_night_light", group: "System", title: "Night light", examples: &["night light on", "turn off the night light"], risk: "low" },
    CommandInfo { id: "set_radio", group: "System", title: "Wi-Fi and Bluetooth", examples: &["turn on bluetooth", "wifi off"], risk: "low" },
    CommandInfo { id: "start_timer", group: "System", title: "Timers", examples: &["timer for five minutes", "pomodoro"], risk: "low" },
    CommandInfo { id: "set_alarm", group: "System", title: "Alarms and reminders", examples: &["set an alarm for seven", "wake me up at half past six", "remind me to call mum at five"], risk: "low" },
    CommandInfo { id: "change_timer", group: "System", title: "Stop or pause a timer", examples: &["cancel the timer", "pause the timer", "turn off the alarm"], risk: "low" },
    CommandInfo { id: "tell_when", group: "System", title: "Tell me when", examples: &["tell me when the download is done", "tell me when blender closes", "tell me when the battery reaches eighty percent", "remind me to stretch every hour"], risk: "low" },
    CommandInfo { id: "when_do", group: "System", title: "Do something later", examples: &["when the download is done shut down my pc", "pause the music in twenty minutes", "open slack when i'm back", "turn on dark mode every day at eight pm"], risk: "confirm" },
    CommandInfo { id: "waiting", group: "System", title: "What Lens is waiting for", examples: &["what are you waiting for", "stop waiting", "stop reminding me"], risk: "low" },
    CommandInfo { id: "catch_up", group: "System", title: "What you missed, and your day", examples: &["what did i miss", "what's my day like", "what's on tomorrow"], risk: "low" },
    CommandInfo { id: "take_screenshot", group: "System", title: "Screenshots and recordings", examples: &["take a screenshot", "record my screen", "stop recording"], risk: "low" },
    CommandInfo { id: "open_settings_page", group: "System", title: "Open settings", examples: &["open display settings", "open dock settings"], risk: "low" },
    CommandInfo { id: "lock_screen", group: "System", title: "Lock the PC", examples: &["lock the screen"], risk: "confirm" },
    CommandInfo { id: "power", group: "System", title: "Sleep, restart or shut down", examples: &["put the computer to sleep", "restart my pc", "shut down my pc", "sign out"], risk: "confirm" },
    CommandInfo { id: "create_note", group: "System", title: "Take a note", examples: &["take a note buy milk"], risk: "confirm" },
    CommandInfo { id: "calculate", group: "System", title: "Maths and units", examples: &["what's twelve times seven", "five km in miles"], risk: "low" },
    // Shelf & clipboard
    CommandInfo { id: "shelf_add", group: "Shelf & clipboard", title: "Add the selection to the Shelf", examples: &["add this to the shelf"], risk: "low" },
    CommandInfo { id: "shelf_open", group: "Shelf & clipboard", title: "Open the Shelf", examples: &["open the shelf"], risk: "low" },
    CommandInfo { id: "shelf_clear", group: "Shelf & clipboard", title: "Clear the Shelf", examples: &["clear the shelf"], risk: "confirm" },
    CommandInfo { id: "paste_last_clip", group: "Shelf & clipboard", title: "Paste the last clip", examples: &["paste the last clip"], risk: "guarded" },
    CommandInfo { id: "dictate", group: "Shelf & clipboard", title: "Type what you say", examples: &["type see you at five"], risk: "guarded" },
    // Ask & Command
    CommandInfo { id: "summarize", group: "Ask & Command", title: "Summarise", examples: &["summarise this page", "summarise the selection"], risk: "low" },
    CommandInfo { id: "ask", group: "Ask & Command", title: "Ask a question", examples: &["ask what's a good name for a cat", "why is the sky blue"], risk: "low" },
    CommandInfo { id: "read_back", group: "Ask & Command", title: "Read the answer aloud", examples: &["read that back"], risk: "low" },
    CommandInfo { id: "converse", group: "Ask & Command", title: "Conversation mode", examples: &["let's talk", "end the conversation"], risk: "low" },
    // Voice
    CommandInfo { id: "help", group: "Voice", title: "What can I say?", examples: &["help", "what can I say"], risk: "low" },
    CommandInfo { id: "undo", group: "Voice", title: "Undo the last action", examples: &["undo", "undo that"], risk: "low" },
    CommandInfo { id: "confirm", group: "Voice", title: "Answer a question", examples: &["yes", "no", "cancel"], risk: "low" },
    CommandInfo { id: "pause_agents", group: "Voice", title: "Pause agents", examples: &["pause agents"], risk: "low" },
    CommandInfo { id: "stop_listening", group: "Voice", title: "Stop listening", examples: &["stop listening", "mute the mic"], risk: "low" },
];

/// Never offered as a "did you mean": the names are the person's own.
pub const ROUTINES: &[CommandInfo] = &[CommandInfo { id: crate::ai::ROUTINE, group: "Ask & Command", title: "Run one of your routines", examples: &["run focus", "start my wind down routine"], risk: "low" }];

/// What works in other apps' windows (`pc/instant.rs`). Listed only where this Lens has that, and
/// never offered as a "did you mean": the words after "click" are the app's own.
pub const IN_APPS: &[CommandInfo] = &[
    CommandInfo { id: crate::ai::USE_APP, group: "Apps", title: "Click, type and scroll in an app", examples: &["click save", "type hello in notepad", "scroll down"], risk: "confirm" },
    CommandInfo { id: crate::ai::READ_APP, group: "Apps", title: "Read a window to you", examples: &["read this window to me"], risk: "low" },
    CommandInfo { id: crate::ai::SHOW_APP, group: "Apps", title: "Show you things in an app", examples: &["what's this button", "which app is this", "where's my mouse", "where is print in notepad"], risk: "low" },
    CommandInfo { id: crate::ai::WATCH, group: "Apps", title: "Learn what you do, for a routine", examples: &["watch me", "let me show you how to do the weekly report"], risk: "low" },
];

/// Lens Buddy on the desktop. Listed only where this Lens has one.
pub const BUDDY: &[CommandInfo] = &[
    CommandInfo { id: "desk_buddy", group: "Desktop", title: "Lens Buddy on your desktop", examples: &["show buddy", "hide buddy", "hide buddy for an hour", "make buddy peek over the dock", "make buddy bigger", "show buddy in recordings"], risk: "low" },
    CommandInfo { id: "ask_buddy", group: "Desktop", title: "Talk to Lens Buddy", examples: &["buddy tell me a joke", "hey buddy dance", "buddy come here", "put buddy on the dock", "ask buddy what time it is", "make buddy blue"], risk: "low" },
];

/// Every command this Lens has.
pub fn commands() -> impl Iterator<Item = &'static CommandInfo> {
    COMMANDS.iter().chain(ROUTINES).chain(IN_APPS.iter().filter(|_| crate::pc::available())).chain(BUDDY.iter().filter(|_| crate::buddy::available()))
}

/// The catalog id a parsed intent action belongs to (volume up/down share "set_volume", …).
pub fn id_for_action(action: &str) -> &str {
    match action {
        "change_volume" => "set_volume",
        "change_brightness" => "set_brightness",
        "convert" => "calculate",
        "show_taskbar" => "hide_taskbar",
        "when_ask" => "when_do",
        other => other,
    }
}

/// Every example phrase, for "did you mean".
pub fn all_examples() -> Vec<&'static str> {
    COMMANDS.iter().flat_map(|c| c.examples.iter().copied()).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ids_unique_and_grouped() {
        let every = || COMMANDS.iter().chain(ROUTINES).chain(IN_APPS).chain(BUDDY);
        let mut ids: Vec<&str> = every().map(|c| c.id).collect();
        ids.sort();
        ids.dedup();
        assert_eq!(ids.len(), every().count());
        for c in every() {
            assert!(GROUPS.contains(&c.group), "{}", c.id);
            assert!(!c.examples.is_empty(), "{}", c.id);
            assert!(["low", "confirm", "guarded"].contains(&c.risk), "{}", c.id);
        }
        assert!(all_examples().len() > 60);
    }

    /// Every tool only the person's own sentence runs is in the list, so it can be switched off,
    /// and every sentence the list offers for one works.
    #[test]
    fn what_only_you_can_ask_for_is_listed() {
        use crate::ai::tools::{risk_of, tool_for_intent, Risk};
        use crate::voice::grammar::{interpret, Options, VoiceCommand};
        for t in crate::ai::everyday::TOOLS {
            let c = COMMANDS.iter().chain(BUDDY).find(|c| c.id == id_for_action(t.name)).unwrap_or_else(|| panic!("{} isn't in the list", t.name));
            assert!(c.risk == "confirm" || risk_of(t.name) == Risk::Low, "{}", t.name);
            if !commands().any(|listed| listed.id == c.id) {
                continue; // a Lens without the Buddy
            }
            for said in c.examples {
                let Some(VoiceCommand::Intent(i)) = interpret(said, &Options::default()).command else { panic!("\"{said}\" doesn't work") };
                assert_eq!(id_for_action(i.action), c.id, "\"{said}\"");
                assert!(tool_for_intent(&i).is_some(), "\"{said}\"");
            }
        }
    }

    /// Every sentence in the list works, said as it is written there.
    #[test]
    fn every_example_does_what_it_is_listed_under() {
        use crate::voice::grammar::{interpret, Options, VoiceCommand};
        let mut wrong = Vec::new();
        for c in COMMANDS.iter().chain(BUDDY.iter().filter(|_| crate::buddy::available())) {
            for said in c.examples {
                let read = interpret(said, &Options::default()).command;
                let id = match &read {
                    Some(VoiceCommand::Intent(i)) => id_for_action(i.action),
                    Some(other) => other.id(),
                    None => "nothing",
                };
                if id != c.id {
                    wrong.push(format!("\"{said}\" is {id}, not {}", c.id));
                }
            }
        }
        assert!(wrong.is_empty(), "{}", wrong.join("\n"));
    }

    /// What testers are asked to type and say works, and the question among it does nothing.
    #[test]
    fn every_sentence_in_the_testers_list_works() {
        use crate::voice::grammar::{interpret, Options, VoiceCommand};
        let list: serde_json::Value = serde_json::from_str(include_str!("../../../docs/tester/LATEST.json")).unwrap();
        let texts = |key: &str, field: &str| list[key].as_array().unwrap().iter().map(|s| s[field].as_str().unwrap_or_default().to_string()).collect::<Vec<_>>();
        let said: Vec<String> = [texts("changes", "detail"), texts("test_steps", "steps")].concat().iter().flat_map(|t| t.split('"').skip(1).step_by(2).map(str::to_string).collect::<Vec<_>>()).collect();
        assert!(said.len() > 8, "{said:?}");
        for s in &said {
            // A setting to look for, and a question.
            let only_words = ["icon size", "what is focus mode"].contains(&s.as_str());
            let read = interpret(s, &Options::default()).command;
            assert_eq!(matches!(read, None | Some(VoiceCommand::Ask(_))), only_words, "\"{s}\" is {read:?}");
        }
    }

    #[test]
    fn their_routines_are_listed_and_never_a_did_you_mean() {
        use crate::ai::magic::{asked_for, MagicStore, Routine};
        let store = || MagicStore { routines: ["Focus", "Wind down"].map(|n| Routine { name: n.into(), ..Default::default() }).into(), ..Default::default() };
        for said in ROUTINES[0].examples {
            assert!(asked_for(said, false, store).is_some(), "the list offers \"{said}\", so it has to work");
            assert!(!all_examples().contains(said));
        }
        assert!(commands().any(|c| c.id == crate::ai::ROUTINE));
    }

    #[test]
    fn commands_for_other_apps_are_listed_only_where_lens_has_them() {
        let listed = commands().any(|c| c.id == crate::ai::USE_APP);
        assert_eq!(listed, crate::pc::available());
        for id in ["desk_buddy", "ask_buddy"] {
            assert_eq!(commands().any(|c| c.id == id), crate::buddy::available(), "{id}");
        }
        for c in IN_APPS {
            for said in c.examples {
                if !crate::pc::available() {
                    continue; // hidden, "watch me" is about something else
                }
                let read = crate::ai::watch_intent(said).or_else(|| crate::ai::pc_intent_for(said, &|_| true)).map(|i| i.action);
                assert_eq!(read.as_deref(), Some(c.id), "the list offers \"{said}\", so it has to work");
            }
        }
    }
}
