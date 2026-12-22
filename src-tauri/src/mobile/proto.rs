//! What a paired phone may ask for, validated. Every message is checked here before anything
//! touches the PC: unknown types, out-of-range numbers, unknown keys and over-long text are
//! refused. Pure and unit-tested.

use serde_json::Value;

/// What a phone is allowed to do (Settings › Lens Mobile › What phones can do).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Level {
    /// Trackpad, keyboard, media, apps, Lens actions and games.
    Full,
    /// Media, apps, Lens actions, slides and games. No free pointer or typing.
    Remote,
}

impl Level {
    pub fn parse(s: &str) -> Level {
        if s == "remote" {
            Level::Remote
        } else {
            Level::Full
        }
    }
    pub fn as_str(self) -> &'static str {
        match self {
            Level::Full => "full",
            Level::Remote => "remote",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Button {
    Left,
    Right,
    Middle,
}

/// Named keys the phone can press. Letters and digits come as `Char`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Key {
    Named(u16),
    Char(char),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct Mods {
    pub ctrl: bool,
    pub alt: bool,
    pub shift: bool,
    pub win: bool,
}

#[derive(Debug, Clone, PartialEq)]
pub enum Cmd {
    Hello { name: String },
    Ping,
    Move { dx: i32, dy: i32 },
    Button { b: Button, down: bool },
    Click { b: Button },
    Scroll { dx: i32, dy: i32 },
    Text(String),
    Key { key: Key, mods: Mods },
    Media { action: &'static str, value: Option<f64> },
    Volume(u32),
    Launch(String),
    Focus(String),
    Lens(&'static str),
    Voice { down: bool },
    List,
    Pad { x: f32, y: f32, a: bool, b: bool },
    Arcade { open: Option<&'static str> },
    Forget,
    /// One picture of the PC's screen, at most `w` pixels wide (the phone asks for the next one
    /// when this one arrives, so a slow phone gets fewer pictures instead of a queue).
    Frame { w: u32 },
    /// Moves the pointer to a spot on the screen: 0..1 across and down (a tap on the Desk view).
    Point { x: f32, y: f32 },
    /// A message to Lens from the phone's Chat. `a` is the phone's own id for it; `ctx` is the
    /// chat so far, so Lens can follow on.
    Ask { a: String, s: String, ctx: String },
    /// Stops one Lens run (`Some(id)`) or everything Lens is doing (`None`).
    Stop(Option<String>),
    /// Pauses every agent (`true`) or lets them go on.
    Pause(bool),
    /// Allows or turns down a request waiting in Lens's approval queue.
    Decide { id: String, ok: bool, token: Option<String> },
    /// What agents are doing and what waits for the person.
    Agents,
    /// Closes, minimises or maximises one open window (the phone's window lists).
    Window { id: String, action: &'static str },
    /// Changes the PC's look from the phone's settings: a theme pack, light or dark, the accent
    /// colour, or undoing one of those (`v` is then the undo id Lens gave for it).
    Look { k: &'static str, v: String },
    /// Lens Music from the phone's Media tab.
    Music(MusicAsk),
    /// Claude mode: the Claude app on this PC, from the phone (claude.rs).
    Claude(ClaudeAsk),
}

/// What Claude mode may ask. Ids are the ones Lens gave in its last look at the Claude app
/// (claude.rs `id_for`); Lens looks again and presses only an element that still has that id.
#[derive(Debug, Clone, PartialEq)]
pub enum ClaudeAsk {
    /// Whether Claude is open and in front, and, with `true`, keep sending what it shows.
    Watch(bool),
    /// Opens Claude, or brings it to the front.
    Open,
    /// Opens a chat or project, or picks Claude or Code (a sidebar link, the switch, a tab).
    Go(String),
    /// A new chat.
    New,
    /// Claude's own Stop.
    Stop,
    /// One of the answers Claude is waiting for (Allow, Deny, a question card's choice).
    Press(String),
    /// Types a message into Claude's box and sends it. `reply`: the side panel's reply box.
    Send { s: String, reply: bool },
}

/// What the phone's Media tab may ask of Lens Music, beyond the transport keys in `Cmd::Media`.
#[derive(Debug, Clone, PartialEq)]
pub enum MusicAsk {
    /// Which app to show and control (one of the ids Lens listed).
    Source(String),
    /// Sleep timer: pause after `min` minutes (0 clears it), or at the end of this song.
    Sleep { min: u32, end: bool },
    Shuffle(bool),
    /// 0 off, 1 this song, 2 the list.
    Repeat(u8),
    /// The words of the song that is playing.
    Lyrics,
    /// Played before (Lens Music's history).
    Played,
    /// Opens Lens Music on the PC.
    Open,
}

impl Cmd {
    /// Whether this needs the Full level (free pointer and typing). Slide keys and media keys
    /// are allowed at Remote level.
    pub fn needs_full(&self) -> bool {
        match self {
            Cmd::Move { .. } | Cmd::Button { .. } | Cmd::Click { .. } | Cmd::Scroll { .. } | Cmd::Text(_) => true,
            // The screen, Lens's chat and the agents act as the person at the PC.
            Cmd::Frame { .. } | Cmd::Point { .. } | Cmd::Ask { .. } | Cmd::Stop(_) | Cmd::Pause(_) | Cmd::Decide { .. } | Cmd::Agents => true,
            // Closing someone's window is acting as them at the PC, not a remote.
            Cmd::Window { .. } => true,
            // The PC's look is the person's own setting, not a remote's.
            Cmd::Look { .. } => true,
            // Reading and pressing Claude is acting as the person; opening it is a remote's job.
            Cmd::Claude(a) => !matches!(a, ClaudeAsk::Watch(false) | ClaudeAsk::Open),
            Cmd::Key { key, mods } => !(is_slide_key(*key) && *mods == Mods::default()),
            _ => false,
        }
    }
}

// Windows virtual-key codes.
pub const VK_BACK: u16 = 0x08;
pub const VK_TAB: u16 = 0x09;
pub const VK_RETURN: u16 = 0x0D;
pub const VK_ESCAPE: u16 = 0x1B;
pub const VK_SPACE: u16 = 0x20;
pub const VK_PRIOR: u16 = 0x21;
pub const VK_NEXT: u16 = 0x22;
pub const VK_END: u16 = 0x23;
pub const VK_HOME: u16 = 0x24;
pub const VK_LEFT: u16 = 0x25;
pub const VK_UP: u16 = 0x26;
pub const VK_RIGHT: u16 = 0x27;
pub const VK_DOWN: u16 = 0x28;
pub const VK_DELETE: u16 = 0x2E;
pub const VK_F1: u16 = 0x70;

/// Slide controls: arrows, Page Up/Down, Space, F5, Esc and B (black screen).
pub fn is_slide_key(k: Key) -> bool {
    match k {
        Key::Named(vk) => matches!(vk, VK_LEFT | VK_RIGHT | VK_UP | VK_DOWN | VK_PRIOR | VK_NEXT | VK_SPACE | VK_ESCAPE) || vk == VK_F1 + 4,
        Key::Char(c) => c == 'b',
    }
}

pub fn parse_key(name: &str) -> Option<Key> {
    let vk = match name {
        "backspace" => VK_BACK,
        "tab" => VK_TAB,
        "enter" => VK_RETURN,
        "esc" => VK_ESCAPE,
        "space" => VK_SPACE,
        "pageup" => VK_PRIOR,
        "pagedown" => VK_NEXT,
        "end" => VK_END,
        "home" => VK_HOME,
        "left" => VK_LEFT,
        "up" => VK_UP,
        "right" => VK_RIGHT,
        "down" => VK_DOWN,
        "delete" => VK_DELETE,
        f if f.len() >= 2 && f.len() <= 3 && f.starts_with('f') => {
            let n: u16 = f[1..].parse().ok()?;
            if !(1..=12).contains(&n) {
                return None;
            }
            VK_F1 + n - 1
        }
        c => {
            let mut it = c.chars();
            let ch = it.next()?;
            if it.next().is_some() || !(ch.is_ascii_lowercase() || ch.is_ascii_digit()) {
                return None;
            }
            return Some(Key::Char(ch));
        }
    };
    Some(Key::Named(vk))
}

fn parse_mods(v: &Value) -> Option<Mods> {
    let mut m = Mods::default();
    for x in v.as_array().map(|a| a.as_slice()).unwrap_or(&[]) {
        match x.as_str()? {
            "ctrl" => m.ctrl = true,
            "alt" => m.alt = true,
            "shift" => m.shift = true,
            "win" => m.win = true,
            _ => return None,
        }
    }
    Some(m)
}

fn button(v: &Value) -> Option<Button> {
    Some(match v.as_str()? {
        "left" => Button::Left,
        "right" => Button::Right,
        "middle" => Button::Middle,
        _ => return None,
    })
}

fn int(v: &Value, lim: i64) -> Option<i32> {
    let n = v.as_f64().filter(|n| n.is_finite())?;
    Some(n.round().clamp(-(lim as f64), lim as f64) as i32)
}

/// Lens actions a phone (or a gesture) may run. All low risk and undoable by doing it again.
pub const LENS_ACTIONS: [&str; 8] = ["overview", "launcher", "desktop_next", "desktop_prev", "show_desktop", "snip", "lock", "command"];

pub const GAMES: [&str; 3] = ["stars", "duel", "says"];

pub fn parse(msg: &[u8]) -> Option<Cmd> {
    if msg.len() > 4096 {
        return None;
    }
    let v: Value = serde_json::from_slice(msg).ok()?;
    let t = v.get("t")?.as_str()?;
    Some(match t {
        "hello" => Cmd::Hello { name: v.get("name").and_then(|n| n.as_str()).unwrap_or("Phone").chars().filter(|c| !c.is_control()).take(40).collect() },
        "ping" => Cmd::Ping,
        "move" => Cmd::Move { dx: int(v.get("dx")?, 4000)?, dy: int(v.get("dy")?, 4000)? },
        "button" => Cmd::Button { b: button(v.get("b")?)?, down: v.get("down")?.as_bool()? },
        "click" => Cmd::Click { b: button(v.get("b")?)? },
        "scroll" => Cmd::Scroll { dx: int(v.get("dx")?, 2000)?, dy: int(v.get("dy")?, 2000)? },
        "text" => {
            let s: String = v.get("s")?.as_str()?.chars().filter(|c| !c.is_control()).collect();
            if s.is_empty() || s.chars().count() > 256 {
                return None;
            }
            Cmd::Text(s)
        }
        "key" => Cmd::Key { key: parse_key(v.get("k")?.as_str()?)?, mods: parse_mods(v.get("mods").unwrap_or(&Value::Null))? },
        "media" => {
            let a = v.get("a")?.as_str()?;
            let action: &'static str = match a {
                "play_pause" => "play_pause",
                "next" => "next",
                "prev" => "prev",
                "mute" => "mute",
                "vol_up" => "vol_up",
                "vol_down" => "vol_down",
                "seek" => "seek",
                _ => return None,
            };
            let value = v.get("v").and_then(|x| x.as_f64()).filter(|x| x.is_finite() && *x >= 0.0 && *x <= 86_400_000.0);
            if action == "seek" && value.is_none() {
                return None;
            }
            Cmd::Media { action, value }
        }
        "volume" => Cmd::Volume(v.get("v")?.as_f64().filter(|x| (0.0..=100.0).contains(x))? as u32),
        "launch" => Cmd::Launch(short_id(v.get("id")?)?),
        "focus" => Cmd::Focus(short_id(v.get("id")?)?),
        "lens" => {
            let a = v.get("a")?.as_str()?;
            Cmd::Lens(*LENS_ACTIONS.iter().find(|x| **x == a)?)
        }
        "voice" => Cmd::Voice { down: v.get("down")?.as_bool()? },
        "list" => Cmd::List,
        "pad" => {
            let f = |k: &str| v.get(k).and_then(|x| x.as_f64()).filter(|x| x.is_finite()).map(|x| x.clamp(-1.0, 1.0) as f32);
            Cmd::Pad { x: f("x")?, y: f("y")?, a: v.get("a").and_then(|x| x.as_bool()).unwrap_or(false), b: v.get("b").and_then(|x| x.as_bool()).unwrap_or(false) }
        }
        "arcade" => match v.get("a")?.as_str()? {
            "open" => {
                let g = v.get("game")?.as_str()?;
                Cmd::Arcade { open: Some(*GAMES.iter().find(|x| **x == g)?) }
            }
            "leave" => Cmd::Arcade { open: None },
            _ => return None,
        },
        "forget" => Cmd::Forget,
        "frame" => Cmd::Frame { w: v.get("w").and_then(|w| w.as_f64()).filter(|w| w.is_finite()).unwrap_or(960.0).clamp(320.0, 1600.0) as u32 },
        "point" => {
            let f = |k: &str| v.get(k).and_then(|x| x.as_f64()).filter(|x| x.is_finite()).map(|x| x.clamp(0.0, 1.0) as f32);
            Cmd::Point { x: f("x")?, y: f("y")? }
        }
        "ask" => {
            let s = clean(v.get("s")?.as_str()?, 1000);
            if s.trim().is_empty() {
                return None;
            }
            Cmd::Ask { a: short_id(v.get("a")?)?, s, ctx: clean(v.get("ctx").and_then(|c| c.as_str()).unwrap_or(""), 2400) }
        }
        "stop" => Cmd::Stop(match v.get("id") {
            Some(Value::String(_)) => Some(token_id(v.get("id")?)?),
            _ => None,
        }),
        "pause" => Cmd::Pause(v.get("on")?.as_bool()?),
        "decide" => Cmd::Decide {
            id: token_id(v.get("id")?)?,
            ok: v.get("ok")?.as_bool()?,
            token: v.get("token").and_then(token_id),
        },
        "agents" => Cmd::Agents,
        "look" => {
            let val = v.get("v")?.as_str()?;
            let (k, ok) = match v.get("k")?.as_str()? {
                "pack" => ("pack", !val.is_empty() && val.len() <= 48 && val.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')),
                "accent" => ("accent", is_hex(val)),
                "mode" => ("mode", val == "light" || val == "dark"),
                "undo" => ("undo", !val.is_empty() && val.len() <= 60 && val.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')),
                _ => return None,
            };
            if !ok {
                return None;
            }
            Cmd::Look { k, v: val.to_string() }
        }
        "music" => Cmd::Music(match v.get("a")?.as_str()? {
            "source" => {
                let id = v.get("id")?.as_str()?;
                if id.is_empty() || id.len() > 200 || id.chars().any(|c| c.is_control()) {
                    return None;
                }
                MusicAsk::Source(id.to_string())
            }
            "sleep" => MusicAsk::Sleep {
                min: v.get("min").and_then(|x| x.as_f64()).filter(|x| x.is_finite() && (0.0..=720.0).contains(x)).unwrap_or(0.0) as u32,
                end: v.get("end").and_then(|x| x.as_bool()).unwrap_or(false),
            },
            "shuffle" => MusicAsk::Shuffle(v.get("on")?.as_bool()?),
            "repeat" => MusicAsk::Repeat(v.get("v")?.as_u64().filter(|x| *x <= 2)? as u8),
            "lyrics" => MusicAsk::Lyrics,
            "played" => MusicAsk::Played,
            "open" => MusicAsk::Open,
            _ => return None,
        }),
        "claude" => Cmd::Claude(match v.get("a")?.as_str()? {
            "watch" => ClaudeAsk::Watch(v.get("on")?.as_bool()?),
            "open" => ClaudeAsk::Open,
            "go" => ClaudeAsk::Go(claude_id(v.get("id")?)?),
            "new" => ClaudeAsk::New,
            "stop" => ClaudeAsk::Stop,
            "press" => ClaudeAsk::Press(claude_id(v.get("id")?)?),
            "send" => {
                let s = clean(v.get("s")?.as_str()?, 3000);
                if s.trim().is_empty() {
                    return None;
                }
                ClaudeAsk::Send { s, reply: v.get("reply").and_then(|r| r.as_bool()).unwrap_or(false) }
            }
            _ => return None,
        }),
        "win" => Cmd::Window {
            id: short_id(v.get("id")?)?,
            action: match v.get("a")?.as_str()? {
                "close" => "close",
                "minimize" => "minimize",
                "maximize" => "maximize",
                _ => return None,
            },
        },
        _ => return None,
    })
}

/// A colour as #rrggbb.
pub fn is_hex(s: &str) -> bool {
    s.len() == 7 && s.starts_with('#') && s[1..].bytes().all(|b| b.is_ascii_hexdigit())
}

/// Keeps line breaks (a chat message can have them) but no other control characters.
fn clean(s: &str, max_chars: usize) -> String {
    s.chars().filter(|c| *c == '\n' || !c.is_control()).take(max_chars).collect()
}

/// Ids and one-time tokens from Lens itself ("ai-1234-5", "lens-99-3"): letters, digits, - and _.
fn token_id(v: &Value) -> Option<String> {
    let s = v.as_str()?;
    if s.is_empty() || s.len() > 128 || !s.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') {
        return None;
    }
    Some(s.to_string())
}

/// An element id from claude.rs: twelve hex digits.
fn claude_id(v: &Value) -> Option<String> {
    let s = v.as_str()?;
    (s.len() == 12 && s.bytes().all(|b| b.is_ascii_hexdigit())).then(|| s.to_string())
}

fn short_id(v: &Value) -> Option<String> {
    let s = v.as_str()?;
    if s.is_empty() || s.len() > 32 || !s.chars().all(|c| c.is_ascii_alphanumeric()) {
        return None;
    }
    Some(s.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn p(s: &str) -> Option<Cmd> {
        parse(s.as_bytes())
    }

    #[test]
    fn screen_chat_and_agents() {
        assert_eq!(p(r#"{"t":"frame","w":5000}"#), Some(Cmd::Frame { w: 1600 }));
        assert_eq!(p(r#"{"t":"frame"}"#), Some(Cmd::Frame { w: 960 }));
        assert_eq!(p(r#"{"t":"point","x":0.5,"y":2}"#), Some(Cmd::Point { x: 0.5, y: 1.0 }));
        assert_eq!(p(r#"{"t":"point","x":0.5}"#), None);
        assert_eq!(p(r#"{"t":"ask","a":"m1","s":"Tidy my\nwindows\u0007","ctx":"You: hi"}"#), Some(Cmd::Ask { a: "m1".into(), s: "Tidy my\nwindows".into(), ctx: "You: hi".into() }));
        assert_eq!(p(r#"{"t":"ask","a":"m1","s":"   "}"#), None);
        assert_eq!(p(r#"{"t":"ask","a":"m-1","s":"hi"}"#), None);
        assert_eq!(p(r#"{"t":"stop"}"#), Some(Cmd::Stop(None)));
        assert_eq!(p(r#"{"t":"pause","on":true}"#), Some(Cmd::Pause(true)));
        assert_eq!(p(r#"{"t":"pause","on":false}"#), Some(Cmd::Pause(false)));
        assert_eq!(p(r#"{"t":"pause"}"#), None, "Resume is never a guess");
        assert_eq!(p(r#"{"t":"stop","id":"ai-123-4"}"#), Some(Cmd::Stop(Some("ai-123-4".into()))));
        assert_eq!(p(r#"{"t":"stop","id":"ai 1"}"#), None);
        assert_eq!(p(r#"{"t":"look","k":"pack","v":"nord-frost"}"#), Some(Cmd::Look { k: "pack", v: "nord-frost".into() }));
        assert_eq!(p(r#"{"t":"look","k":"pack","v":"../x"}"#), None);
        assert_eq!(p(r##"{"t":"look","k":"accent","v":"#A78BFA"}"##), Some(Cmd::Look { k: "accent", v: "#A78BFA".into() }));
        assert_eq!(p(r#"{"t":"look","k":"accent","v":"red"}"#), None);
        assert_eq!(p(r#"{"t":"look","k":"mode","v":"light"}"#), Some(Cmd::Look { k: "mode", v: "light".into() }));
        assert_eq!(p(r#"{"t":"look","k":"mode","v":"sepia"}"#), None);
        assert_eq!(p(r#"{"t":"look","k":"css","v":"x"}"#), None);
        assert!(p(r#"{"t":"look","k":"mode","v":"dark"}"#).unwrap().needs_full());
        assert_eq!(p(r#"{"t":"music","a":"sleep","min":30}"#), Some(Cmd::Music(MusicAsk::Sleep { min: 30, end: false })));
        assert_eq!(p(r#"{"t":"music","a":"sleep","end":true}"#), Some(Cmd::Music(MusicAsk::Sleep { min: 0, end: true })));
        assert_eq!(p(r#"{"t":"music","a":"repeat","v":3}"#), None);
        assert_eq!(p(r#"{"t":"music","a":"source","id":"Spotify.exe"}"#), Some(Cmd::Music(MusicAsk::Source("Spotify.exe".into()))));
        assert_eq!(p(r#"{"t":"music","a":"delete"}"#), None);
        assert!(!p(r#"{"t":"music","a":"lyrics"}"#).unwrap().needs_full());
        assert_eq!(p(r#"{"t":"win","id":"w123","a":"close"}"#), Some(Cmd::Window { id: "w123".into(), action: "close" }));
        assert_eq!(p(r#"{"t":"win","id":"w123","a":"minimize"}"#), Some(Cmd::Window { id: "w123".into(), action: "minimize" }));
        assert_eq!(p(r#"{"t":"win","id":"w123","a":"kill"}"#), None);
        assert_eq!(p(r#"{"t":"win","id":"w-1","a":"close"}"#), None);
        assert!(p(r#"{"t":"win","id":"w1","a":"close"}"#).unwrap().needs_full());
        assert_eq!(p(r#"{"t":"decide","id":"lens-9-2","ok":true,"token":"abc123"}"#), Some(Cmd::Decide { id: "lens-9-2".into(), ok: true, token: Some("abc123".into()) }));
        assert_eq!(p(r#"{"t":"decide","id":"lens-9-2"}"#), None);
        assert_eq!(p(r#"{"t":"agents"}"#), Some(Cmd::Agents));
        // All of it acts as the person at the PC, so Remote-only phones can't.
        for c in [Cmd::Frame { w: 960 }, Cmd::Point { x: 0.0, y: 0.0 }, Cmd::Agents, Cmd::Stop(None), Cmd::Pause(true), Cmd::Pause(false)] {
            assert!(c.needs_full());
        }
    }

    #[test]
    fn claude_mode() {
        let c = |a: ClaudeAsk| Some(Cmd::Claude(a));
        assert_eq!(p(r#"{"t":"claude","a":"watch","on":true}"#), c(ClaudeAsk::Watch(true)));
        assert_eq!(p(r#"{"t":"claude","a":"go","id":"0a1b2c3d4e5f"}"#), c(ClaudeAsk::Go("0a1b2c3d4e5f".into())));
        assert_eq!(p(r#"{"t":"claude","a":"press","id":"0a1b2c3d4e5f"}"#), c(ClaudeAsk::Press("0a1b2c3d4e5f".into())));
        assert_eq!(p(r#"{"t":"claude","a":"send","s":"Run the tests\nthen push","reply":true}"#), c(ClaudeAsk::Send { s: "Run the tests\nthen push".into(), reply: true }));
        assert_eq!(p(r#"{"t":"claude","a":"stop"}"#), c(ClaudeAsk::Stop));
        // Ids are Lens's own twelve hex digits; nothing else gets pressed.
        assert_eq!(p(r#"{"t":"claude","a":"press","id":"Allow"}"#), None);
        assert_eq!(p(r#"{"t":"claude","a":"go","id":"0a1b2c3d4e5f0"}"#), None);
        assert_eq!(p(r#"{"t":"claude","a":"send","s":"  "}"#), None);
        assert_eq!(p(r#"{"t":"claude","a":"delete"}"#), None);
        // Seeing and pressing Claude needs Everything; asking whether it's open, or opening it, doesn't.
        assert!(!p(r#"{"t":"claude","a":"open"}"#).unwrap().needs_full());
        assert!(!p(r#"{"t":"claude","a":"watch","on":false}"#).unwrap().needs_full());
        for a in [r#"{"t":"claude","a":"watch","on":true}"#, r#"{"t":"claude","a":"stop"}"#, r#"{"t":"claude","a":"new"}"#, r#"{"t":"claude","a":"send","s":"hi"}"#] {
            assert!(p(a).unwrap().needs_full(), "{a}");
        }
    }

    #[test]
    fn pointer_and_keys() {
        assert_eq!(p(r#"{"t":"move","dx":12.4,"dy":-3}"#), Some(Cmd::Move { dx: 12, dy: -3 }));
        assert_eq!(p(r#"{"t":"move","dx":1e9,"dy":0}"#), Some(Cmd::Move { dx: 4000, dy: 0 }));
        assert_eq!(p(r#"{"t":"click","b":"right"}"#), Some(Cmd::Click { b: Button::Right }));
        assert_eq!(p(r#"{"t":"button","b":"left","down":true}"#), Some(Cmd::Button { b: Button::Left, down: true }));
        assert_eq!(p(r#"{"t":"key","k":"c","mods":["ctrl"]}"#), Some(Cmd::Key { key: Key::Char('c'), mods: Mods { ctrl: true, ..Default::default() } }));
        assert_eq!(p(r#"{"t":"key","k":"f5"}"#), Some(Cmd::Key { key: Key::Named(0x74), mods: Mods::default() }));
        assert_eq!(p(r#"{"t":"key","k":"enter","mods":[]}"#), Some(Cmd::Key { key: Key::Named(VK_RETURN), mods: Mods::default() }));
        assert_eq!(p(r#"{"t":"text","s":"Hi \u0007there"}"#), Some(Cmd::Text("Hi there".into())));
    }

    #[test]
    fn refuses_anything_else() {
        assert_eq!(p(r#"{"t":"key","k":"f13"}"#), None);
        assert_eq!(p(r#"{"t":"key","k":"C"}"#), None);
        assert_eq!(p(r#"{"t":"key","k":"a","mods":["hyper"]}"#), None);
        assert_eq!(p(r#"{"t":"text","s":""}"#), None);
        assert_eq!(p(&format!(r#"{{"t":"text","s":"{}"}}"#, "x".repeat(300))), None);
        assert_eq!(p(r#"{"t":"lens","a":"format_c"}"#), None);
        assert_eq!(p(r#"{"t":"launch","id":"../../cmd.exe"}"#), None);
        assert_eq!(p(r#"{"t":"run","cmd":"calc"}"#), None);
        assert_eq!(p(r#"{"t":"media","a":"seek"}"#), None);
        assert_eq!(p(r#"{"t":"volume","v":140}"#), None);
        assert_eq!(p(r#"{"t":"arcade","a":"open","game":"doom"}"#), None);
        assert_eq!(p("not json"), None);
    }

    #[test]
    fn remote_level_keeps_slides_and_media_only() {
        assert!(p(r#"{"t":"move","dx":1,"dy":1}"#).unwrap().needs_full());
        assert!(p(r#"{"t":"text","s":"hi"}"#).unwrap().needs_full());
        assert!(p(r#"{"t":"key","k":"c","mods":["ctrl"]}"#).unwrap().needs_full());
        assert!(!p(r#"{"t":"key","k":"right"}"#).unwrap().needs_full());
        assert!(!p(r#"{"t":"key","k":"f5"}"#).unwrap().needs_full());
        assert!(!p(r#"{"t":"key","k":"b"}"#).unwrap().needs_full());
        assert!(!p(r#"{"t":"media","a":"play_pause"}"#).unwrap().needs_full());
        assert!(!p(r#"{"t":"pad","x":0.5,"y":-2,"a":true}"#).unwrap().needs_full());
        assert_eq!(p(r#"{"t":"pad","x":0.5,"y":-2,"a":true}"#), Some(Cmd::Pad { x: 0.5, y: -1.0, a: true, b: false }));
    }
}
