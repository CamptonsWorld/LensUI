//! Key presses an AI may ask for: "ctrl+s", "enter", "f5". Pure and unit-tested.

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Chord {
    pub ctrl: bool,
    pub alt: bool,
    pub shift: bool,
    /// Windows virtual-key code.
    pub vk: u16,
}

pub const ENTER: u16 = 0x0D;
pub const ESC: u16 = 0x1B;
pub const SPACE: u16 = 0x20;
pub const DELETE: u16 = 0x2E;
const TAB: u16 = 0x09;
const F4: u16 = 0x73;

const NAMED: &[(&str, u16)] = &[
    ("enter", ENTER), ("return", ENTER), ("esc", ESC), ("escape", ESC), ("tab", TAB), ("space", SPACE), ("backspace", 0x08),
    ("delete", DELETE), ("del", DELETE), ("insert", 0x2D), ("home", 0x24), ("end", 0x23), ("pageup", 0x21), ("pagedown", 0x22),
    ("left", 0x25), ("up", 0x26), ("right", 0x27), ("down", 0x28), ("plus", 0xBB), ("minus", 0xBD),
];

/// Reads "ctrl+shift+s". Refuses what leaves the app (the Windows key, Alt+Tab, Ctrl+Alt+Delete),
/// closes it, or deletes for good.
pub fn parse(s: &str) -> Result<Chord, String> {
    let mut c = Chord { ctrl: false, alt: false, shift: false, vk: 0 };
    for p in s.split('+').map(|p| p.trim().to_lowercase()) {
        match p.as_str() {
            "ctrl" | "control" => c.ctrl = true,
            "alt" => c.alt = true,
            "shift" => c.shift = true,
            "win" | "windows" | "meta" | "super" | "cmd" => return Err("Lens never presses the Windows key for an AI. Use lens_app to open apps and lens_window_action for windows.".into()),
            k => {
                if c.vk != 0 {
                    return Err("One key at a time, with ctrl, alt or shift: \"ctrl+s\". Use type for text.".into());
                }
                c.vk = key(k).ok_or_else(|| format!("Unknown key \"{}\". Try enter, tab, esc, up, down, f5 or ctrl+s.", crate::win_mcp::clean_text(k, 20)))?;
            }
        }
    }
    if c.vk == 0 {
        return Err("Which key? For example \"ctrl+s\" or \"enter\".".into());
    }
    let printable = matches!(c.vk, 0x30..=0x39 | 0x41..=0x5A | 0xBB | 0xBD);
    if printable && !c.ctrl && !c.alt {
        return Err("Use a type step for text; key is for keys such as enter or ctrl+s.".into());
    }
    if c.ctrl && c.alt {
        return Err("Lens doesn't press Ctrl+Alt keys for an AI: they belong to Windows and to Lens.".into());
    }
    if (c.alt && matches!(c.vk, TAB | ESC | SPACE)) || (c.ctrl && c.vk == ESC) {
        return Err("That key leaves the app. Use lens_window_action to switch windows.".into());
    }
    if c.alt && c.vk == F4 {
        return Err("Use lens_window_action with close; the person sees a card for it.".into());
    }
    if c.shift && c.vk == DELETE {
        return Err("Shift+Delete deletes for good, so Lens never presses it for an AI.".into());
    }
    Ok(c)
}

fn key(k: &str) -> Option<u16> {
    if let Some((_, vk)) = NAMED.iter().find(|(n, _)| *n == k) {
        return Some(*vk);
    }
    if let Some(n) = k.strip_prefix('f').and_then(|n| n.parse::<u16>().ok()) {
        return (1..=12).contains(&n).then(|| 0x6F + n);
    }
    let mut it = k.chars();
    match (it.next(), it.next()) {
        (Some(c), None) if c.is_ascii_alphanumeric() => Some(c.to_ascii_uppercase() as u16),
        _ => None,
    }
}

impl Chord {
    pub fn words(&self) -> String {
        let mut p: Vec<String> = Vec::new();
        for (on, n) in [(self.ctrl, "Ctrl"), (self.alt, "Alt"), (self.shift, "Shift")] {
            if on {
                p.push(n.into());
            }
        }
        p.push(match self.vk {
            0x70..=0x7B => format!("F{}", self.vk - 0x6F),
            0x30..=0x39 | 0x41..=0x5A => (self.vk as u8 as char).to_string(),
            vk => NAMED
                .iter()
                .find(|(_, v)| *v == vk)
                .map(|(n, _)| n[..1].to_uppercase() + &n[1..])
                .unwrap_or_default(),
        });
        p.join("+")
    }
}
