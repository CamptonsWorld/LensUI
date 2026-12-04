//! One-key snipping: a single key with no modifier (Home, End, Insert, Pause, Scroll Lock or
//! F13–F24) that starts Lens Snip, like the Home key many people already give Snipping Tool.
//!
//! Only keys that nothing types with are offered. The key is a global hotkey while Lens Snip is
//! on, so the chosen key stops doing its usual job in other apps (Home no longer jumps to the start
//! of a line); Settings says so next to the choice.
//!
//! PowerToys Keyboard Manager often carries the old mapping (Home → Win+Shift+S). Its keyboard
//! hook sees the key before any app, so Lens would never get it. `powertoys_conflict` reads the
//! Keyboard Manager file (read only) so Settings can say exactly what to change.

/// The keys Lens offers, with their Windows virtual-key codes.
pub const KEYS: &[(&str, u32)] = &[
    ("Home", 0x24),
    ("End", 0x23),
    ("Insert", 0x2D),
    ("Pause", 0x13),
    ("ScrollLock", 0x91),
    ("F13", 0x7C),
    ("F14", 0x7D),
    ("F15", 0x7E),
    ("F16", 0x7F),
    ("F17", 0x80),
    ("F18", 0x81),
    ("F19", 0x82),
    ("F20", 0x83),
    ("F21", 0x84),
    ("F22", 0x85),
    ("F23", 0x86),
    ("F24", 0x87),
];

/// The canonical name of an offered key ("home", " Home " → "Home"), or `None`.
pub fn normalize(key: &str) -> Option<&'static str> {
    let k: String = key.chars().filter(|c| !c.is_whitespace()).collect::<String>().to_ascii_lowercase();
    let k = if k == "scroll" || k == "scrolllock" || k == "scrlk" { "scrolllock".to_string() } else { k };
    KEYS.iter().find(|(n, _)| n.to_ascii_lowercase() == k).map(|(n, _)| *n)
}

pub fn vk(key: &str) -> Option<u32> {
    let n = normalize(key)?;
    KEYS.iter().find(|(k, _)| *k == n).map(|(_, v)| *v)
}

/// What PowerToys Keyboard Manager does with the key, if anything.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PowerToysMapping {
    /// What the key is mapped to, as PowerToys stores it ("91;16;83" = Win+Shift+S).
    pub to: String,
    /// It is Snipping Tool's own shortcut (Win+Shift+S).
    pub snipping_tool: bool,
}

/// Reads a Keyboard Manager profile (`%LOCALAPPDATA%\Microsoft\PowerToys\Keyboard Manager\<name>.json`)
/// and returns the remap that takes `key`, if any. Bad or unknown files give `None`.
pub fn powertoys_conflict(profile_json: &str, key: &str) -> Option<PowerToysMapping> {
    let code = vk(key)?.to_string();
    let v: serde_json::Value = serde_json::from_str(profile_json).ok()?;
    let maps = v.get("remapKeys")?.get("inProcess")?.as_array()?;
    for m in maps {
        if m.get("originalKeys").and_then(|o| o.as_str()).map(str::trim) == Some(code.as_str()) {
            let to = m
                .get("newRemapKeys")
                .and_then(|t| t.as_str())
                .or_else(|| m.get("newRemapString").and_then(|t| t.as_str()))
                .unwrap_or("")
                .to_string();
            let mut parts: Vec<&str> = to.split(';').map(str::trim).collect();
            parts.sort_unstable();
            // Win (91 left / 92 right), Shift (16 / 160 / 161), S (83).
            let win = parts.iter().any(|p| *p == "91" || *p == "92");
            let shift = parts.iter().any(|p| *p == "16" || *p == "160" || *p == "161");
            let s = parts.contains(&"83");
            return Some(PowerToysMapping { snipping_tool: win && shift && s && parts.len() == 3, to });
        }
    }
    None
}

/// The profile Keyboard Manager uses: `activeConfiguration` in its settings.json, else "default".
pub fn active_profile(settings_json: Option<&str>) -> String {
    settings_json
        .and_then(|s| serde_json::from_str::<serde_json::Value>(s).ok())
        .and_then(|v| v.get("activeConfiguration").and_then(|a| a.as_str()).map(str::to_string))
        .filter(|n| !n.is_empty() && n.chars().all(|c| c.is_alphanumeric() || c == ' ' || c == '-' || c == '_'))
        .unwrap_or_else(|| "default".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_typing_free_keys() {
        assert_eq!(normalize(" home "), Some("Home"));
        assert_eq!(normalize("Scroll Lock"), Some("ScrollLock"));
        assert_eq!(normalize("f24"), Some("F24"));
        for bad in ["", "A", "Space", "F1", "F12", "Enter", "Ctrl+Home", "Delete"] {
            assert_eq!(normalize(bad), None, "{bad}");
        }
        assert_eq!(vk("Home"), Some(0x24));
    }

    #[test]
    fn finds_the_powertoys_home_to_snipping_tool_remap() {
        let json = r#"{"remapKeys":{"inProcess":[{"originalKeys":"20","newRemapKeys":"27"},{"originalKeys":"36","newRemapKeys":"91;16;83"}]},"remapShortcuts":{"global":[],"appSpecific":[]}}"#;
        let m = powertoys_conflict(json, "Home").unwrap();
        assert!(m.snipping_tool);
        assert_eq!(m.to, "91;16;83");
        assert_eq!(powertoys_conflict(json, "End"), None);
        // Mapped somewhere else: still a conflict, but not Snipping Tool.
        let other = r#"{"remapKeys":{"inProcess":[{"originalKeys":"36","newRemapKeys":"35"}]}}"#;
        assert!(!powertoys_conflict(other, "Home").unwrap().snipping_tool);
        assert_eq!(powertoys_conflict("not json", "Home"), None);
        assert_eq!(powertoys_conflict("{}", "Home"), None);
    }

    #[test]
    fn active_profile_falls_back_to_default() {
        assert_eq!(active_profile(Some(r#"{"activeConfiguration":"work"}"#)), "work");
        assert_eq!(active_profile(Some(r#"{"activeConfiguration":"..\\evil"}"#)), "default");
        assert_eq!(active_profile(None), "default");
    }
}
