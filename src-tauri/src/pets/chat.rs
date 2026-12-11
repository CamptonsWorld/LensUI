//! The pet chat (docs/plans/pets.md §10.3): one small conversation the person has through their pet.
//!
//! The person talks either to **Lens** (the AI picked in Lens Magic; the chat window streams that
//! answer itself and records it here when it is done) or to **connected apps** (MCP clients such as
//! Claude Code). Messages for connected apps wait here until an app reads them with
//! `lens_pet_listen`; each app has its own read cursor, so two apps both hear the person. Apps answer
//! with `lens_pet_say`, which lands in the chat and, as one safe line, in a bubble over the pet.
//!
//! Everything lives in memory (the last [`MAX_LOG`] messages): it survives closing the window, not a
//! restart, and nothing is written to disk.
//!
//! Events: `pet://chat` ([`PetChatMessage`]) for every new message, to every window; `pet://say` (the
//! bubble line, a string) to the pet windows when a connected app speaks.

use crate::app::fastwin::FastWin as _;
use serde::Serialize;
use std::collections::HashMap;
use std::sync::{Condvar, Mutex, OnceLock};
use std::time::Duration;

pub const EVT_CHAT: &str = "pet://chat";
pub const EVT_SAY: &str = "pet://say";
/// Where the pet was when the chat was opened (screen px), so the window can sit beside it.
pub const EVT_CHAT_ANCHOR: &str = "pet://chat-anchor";

/// Messages kept in memory.
pub const MAX_LOG: usize = 100;
/// Longest message, in characters (people and apps alike).
pub const MAX_TEXT: usize = 600;
/// Longest bubble line over the pet, in characters.
pub const MAX_BUBBLE: usize = 64;
/// Longest wait `lens_pet_listen` may ask for.
pub const MAX_WAIT_S: u64 = 20;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum PetChatSender {
    /// The person.
    You,
    /// Lens (the AI picked in Lens Magic).
    Lens,
    /// An app connected over MCP.
    App,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum PetChatTo {
    Lens,
    Apps,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PetChatMessage {
    pub id: u64,
    pub from: PetChatSender,
    /// Who the person was talking to (their messages), so the window can show the thread.
    pub to: Option<PetChatTo>,
    /// The app's name for `PetChatSender::App` ("Claude Code"); empty otherwise.
    pub who: String,
    pub text: String,
    /// Unix ms.
    pub at: u64,
}

#[derive(Debug, Default)]
pub struct ChatLog {
    next: u64,
    log: Vec<PetChatMessage>,
    /// Per app: the id of the last person's message it has read.
    cursors: HashMap<String, u64>,
}

impl ChatLog {
    fn push(&mut self, from: PetChatSender, to: Option<PetChatTo>, who: &str, text: &str, at: u64) -> Option<PetChatMessage> {
        let text = clean(text, MAX_TEXT);
        if text.is_empty() {
            return None;
        }
        self.next += 1;
        let m = PetChatMessage { id: self.next, from, to, who: clean(who, 40), text, at };
        self.log.push(m.clone());
        if self.log.len() > MAX_LOG {
            let extra = self.log.len() - MAX_LOG;
            self.log.drain(..extra);
        }
        Some(m)
    }

    /// The person typed something, for Lens or for connected apps.
    pub fn person(&mut self, to: PetChatTo, text: &str, at: u64) -> Option<PetChatMessage> {
        self.push(PetChatSender::You, Some(to), "", text, at)
    }

    /// Lens's finished answer (the chat window streams it, then records it).
    pub fn lens(&mut self, text: &str, at: u64) -> Option<PetChatMessage> {
        self.push(PetChatSender::Lens, None, "", text, at)
    }

    /// A connected app speaks through the pet.
    pub fn app(&mut self, who: &str, text: &str, at: u64) -> Option<PetChatMessage> {
        self.push(PetChatSender::App, None, if who.trim().is_empty() { "An app" } else { who }, text, at)
    }

    /// The person's messages for connected apps that `app` hasn't read yet; marks them read. An app
    /// listening for the first time hears every such message still in the log.
    pub fn take_for(&mut self, app: &str) -> Vec<PetChatMessage> {
        let seen = self.cursors.get(app).copied().unwrap_or(0);
        let out: Vec<PetChatMessage> = self.log.iter().filter(|m| m.id > seen && m.from == PetChatSender::You && m.to == Some(PetChatTo::Apps)).cloned().collect();
        self.cursors.insert(app.to_string(), self.next);
        if self.cursors.len() > 32 {
            // Forget the app that has read least recently (by cursor) rather than grow forever.
            if let Some(k) = self.cursors.iter().min_by_key(|(_, v)| **v).map(|(k, _)| k.clone()) {
                self.cursors.remove(&k);
            }
        }
        out
    }

    pub fn has_unread_for(&self, app: &str) -> bool {
        let seen = self.cursors.get(app).copied().unwrap_or(0);
        self.log.iter().any(|m| m.id > seen && m.from == PetChatSender::You && m.to == Some(PetChatTo::Apps))
    }

    pub fn history(&self) -> Vec<PetChatMessage> {
        self.log.clone()
    }

    pub fn clear(&mut self) {
        self.log.clear();
    }
}

/// Plain text only: control characters become spaces, runs of blank lines collapse, and it is cut
/// to `max` characters.
pub fn clean(text: &str, max: usize) -> String {
    let t: String = text
        .chars()
        .map(|c| if c == '\n' { '\n' } else if c.is_control() { ' ' } else { c })
        .collect();
    let mut out = String::new();
    let mut blank = 0;
    for line in t.lines() {
        let l = line.trim_end();
        if l.trim().is_empty() {
            blank += 1;
            if blank > 1 || out.is_empty() {
                continue;
            }
        } else {
            blank = 0;
        }
        if !out.is_empty() {
            out.push('\n');
        }
        out.push_str(l);
    }
    out.trim().chars().take(max).collect()
}

/// The one line a connected app's message shows over the pet (the OpenPets rules, pets.md §5): the
/// first sentence, never code, file paths, web addresses or anything that looks like a secret. None
/// when nothing safe is left (the full text is still in the chat).
pub fn bubble_line(text: &str) -> Option<String> {
    let first = text.lines().map(str::trim).find(|l| !l.is_empty())?;
    let words: Vec<&str> = first
        .split_whitespace()
        .filter(|w| {
            let lw = w.to_ascii_lowercase();
            !(lw.contains("://")
                || lw.starts_with("www.")
                || w.contains('\\')
                || (w.contains('/') && w.len() > 3)
                || w.contains('`')
                || w.contains('{')
                || w.contains('}')
                || w.contains('<')
                || w.contains('=')
                || looks_secret(w))
        })
        .collect();
    let line = words.join(" ");
    let line = match line.find(['.', '!', '?']) {
        Some(i) if i + 1 < line.len() => line[..=i].to_string(),
        _ => line,
    };
    let line = line.trim().to_string();
    if line.chars().filter(|c| c.is_alphabetic()).count() < 2 {
        return None;
    }
    if line.chars().count() > MAX_BUBBLE {
        let cut: String = line.chars().take(MAX_BUBBLE - 1).collect();
        let cut = cut.rsplit_once(' ').map(|(a, _)| a.to_string()).unwrap_or(cut);
        return Some(format!("{}…", cut.trim_end_matches([',', ';', ':'])));
    }
    Some(line)
}

/// A long run of letters and digits with both, like a key or a token.
fn looks_secret(w: &str) -> bool {
    let t = w.trim_matches(|c: char| !c.is_alphanumeric());
    t.len() >= 20 && t.chars().any(|c| c.is_ascii_digit()) && t.chars().any(|c| c.is_ascii_alphabetic()) && !t.contains(' ')
}

/// How long `lens_pet_listen` may wait, from the asked seconds.
pub fn wait_for(asked: Option<f64>) -> Duration {
    let s = asked.filter(|v| v.is_finite() && *v > 0.0).unwrap_or(0.0).min(MAX_WAIT_S as f64);
    Duration::from_millis((s * 1000.0) as u64)
}

// ------------------------------------------------------------------------------------------ the one log

struct Shared {
    log: Mutex<ChatLog>,
    /// Woken when the person sends a message for connected apps.
    fresh: Condvar,
}

fn shared() -> &'static Shared {
    static S: OnceLock<Shared> = OnceLock::new();
    S.get_or_init(|| Shared { log: Mutex::new(ChatLog::default()), fresh: Condvar::new() })
}

pub fn with_log<R>(f: impl FnOnce(&mut ChatLog) -> R) -> R {
    let mut g = shared().log.lock().unwrap_or_else(|e| e.into_inner());
    f(&mut g)
}

pub fn now_ms() -> u64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

/// The person's messages for connected apps that `app` hasn't read, waiting up to `wait` for one.
pub fn listen(app: &str, wait: Duration) -> Vec<PetChatMessage> {
    let s = shared();
    let mut g = s.log.lock().unwrap_or_else(|e| e.into_inner());
    if !wait.is_zero() && !g.has_unread_for(app) {
        let (g2, _) = s.fresh.wait_timeout_while(g, wait, |l| !l.has_unread_for(app)).unwrap_or_else(|e| e.into_inner());
        g = g2;
    }
    g.take_for(app)
}

fn wake_listeners() {
    shared().fresh.notify_all();
}

// ------------------------------------------------------------------------------------------ commands

use tauri::{AppHandle, Emitter, Manager};

/// The conversation so far (the chat window loads it when it opens).
#[tauri::command]
pub(crate) fn pet_chat_history() -> Vec<PetChatMessage> {
    with_log(|l| l.history())
}

/// The person sent a message. `to` is "lens" or "apps".
#[tauri::command]
pub(crate) fn pet_chat_send(app: AppHandle, text: String, to: String) -> Result<PetChatMessage, String> {
    let to = if to == "apps" { PetChatTo::Apps } else { PetChatTo::Lens };
    let m = with_log(|l| l.person(to, &text, now_ms())).ok_or("Nothing to send.")?;
    if to == PetChatTo::Apps {
        wake_listeners();
    }
    let _ = app.emit(EVT_CHAT, &m);
    Ok(m)
}

/// Lens's finished answer, recorded by the chat window after it streamed it.
#[tauri::command]
pub(crate) fn pet_chat_lens_reply(app: AppHandle, text: String) -> Option<PetChatMessage> {
    let m = with_log(|l| l.lens(&text, now_ms()))?;
    let _ = app.emit(EVT_CHAT, &m);
    Some(m)
}

/// Start the conversation again (nothing to undo: it was only ever in memory).
#[tauri::command]
pub(crate) fn pet_chat_clear(app: AppHandle) {
    with_log(|l| l.clear());
    let _ = app.emit(EVT_CHAT, serde_json::json!({ "cleared": true }));
}

fn anchor() -> &'static Mutex<Option<(f64, f64)>> {
    static A: OnceLock<Mutex<Option<(f64, f64)>>> = OnceLock::new();
    A.get_or_init(|| Mutex::new(None))
}

/// Open the pet chat beside the pet. (x, y) is the top centre of the pet in screen px (physical).
#[tauri::command]
pub(crate) fn pet_chat_open(app: AppHandle, state: tauri::State<crate::app::AppState>, x: Option<f64>, y: Option<f64>) {
    if !super::available() {
        return;
    }
    if let (Some(x), Some(y)) = (x, y) {
        if x.is_finite() && y.is_finite() {
            *anchor().lock().unwrap_or_else(|e| e.into_inner()) = Some((x, y));
        }
    }
    // Built on first use (and closed again after a long rest): build it, then open it beside the pet.
    if app.get_webview_window("petchat").is_none() {
        let _ = crate::app::setup::ensure_window(&app, "petchat", move |a| {
            let st = a.state::<crate::app::AppState>();
            pet_chat_open(a.clone(), st, x, y);
        });
        return;
    }
    let at = *anchor().lock().unwrap_or_else(|e| e.into_inner());
    crate::commands::surfaces::open_surface(app.clone(), state, "petchat".into());
    if let (Some((x, y)), Some(win)) = (at, app.get_webview_window("petchat")) {
        place_beside(&win, x, y);
        let _ = app.emit_to("petchat", EVT_CHAT_ANCHOR, serde_json::json!({ "x": x, "y": y }));
    }
}

/// Where the chat window was last anchored (screen px), for a window that was still being built.
#[tauri::command]
pub(crate) fn pet_chat_anchor(window: tauri::WebviewWindow) {
    if let Some((x, y)) = *anchor().lock().unwrap_or_else(|e| e.into_inner()) {
        place_beside(&window, x, y);
    }
}

/// Above the pet when there is room, else below it; kept inside the monitor's work area.
fn place_beside(win: &tauri::WebviewWindow, x: f64, y: f64) {
    let Ok(size) = win.fast_outer_size() else { return };
    let mon = win
        .available_monitors()
        .ok()
        .and_then(|ms| {
            ms.into_iter().find(|m| {
                let p = m.position();
                let s = m.size();
                x >= p.x as f64 && x < (p.x + s.width as i32) as f64 && y >= p.y as f64 && y < (p.y + s.height as i32) as f64
            })
        })
        .or_else(|| win.primary_monitor().ok().flatten());
    let Some(mon) = mon else { return };
    let work = mon.work_area();
    let gap = 12.0 * mon.scale_factor();
    let (w, h) = (size.width as f64, size.height as f64);
    let (wx, wy, ww, wh) = (work.position.x as f64, work.position.y as f64, work.size.width as f64, work.size.height as f64);
    let (left, top) = place(x, y, w, h, gap, (wx, wy, ww, wh));
    let _ = win.set_position(tauri::PhysicalPosition::new(left.round() as i32, top.round() as i32));
}

/// Pure placement: centred on the pet, above it when it fits, else below; clamped to the work area.
pub fn place(x: f64, y: f64, w: f64, h: f64, gap: f64, work: (f64, f64, f64, f64)) -> (f64, f64) {
    let (wx, wy, ww, wh) = work;
    let mut left = x - w / 2.0;
    let mut top = if y - gap - h >= wy { y - gap - h } else { y + gap * 6.0 };
    left = left.max(wx + gap).min(wx + ww - w - gap);
    top = top.max(wy + gap).min(wy + wh - h - gap);
    (left, top)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn apps_hear_only_messages_for_apps_and_each_reads_once() {
        let mut l = ChatLog::default();
        l.person(PetChatTo::Lens, "for lens", 1);
        l.person(PetChatTo::Apps, "hello apps", 2);
        l.lens("an answer", 3);
        let a = l.take_for("claude-code");
        assert_eq!(a.len(), 1);
        assert_eq!(a[0].text, "hello apps");
        assert!(l.take_for("claude-code").is_empty());
        // A second app hears it too.
        assert_eq!(l.take_for("codex").len(), 1);
        l.person(PetChatTo::Apps, "again", 4);
        assert!(l.has_unread_for("claude-code"));
        assert_eq!(l.take_for("claude-code")[0].text, "again");
    }

    #[test]
    fn the_log_is_capped_and_empty_text_is_refused() {
        let mut l = ChatLog::default();
        assert!(l.person(PetChatTo::Lens, "   \n ", 1).is_none());
        for i in 0..(MAX_LOG + 20) {
            l.app("Claude Code", &format!("m{i}"), i as u64);
        }
        assert_eq!(l.history().len(), MAX_LOG);
        assert_eq!(l.history()[0].text, "m20");
        assert_eq!(l.app("  ", "x", 0).unwrap().who, "An app");
    }

    #[test]
    fn clean_keeps_plain_text() {
        assert_eq!(clean("a\u{7}b\n\n\n\nc  ", 600), "a b\n\nc");
        assert_eq!(clean(&"x".repeat(900), MAX_TEXT).chars().count(), MAX_TEXT);
    }

    #[test]
    fn bubbles_never_show_code_paths_links_or_secrets() {
        assert_eq!(bubble_line("Tests pass. Want me to open the PR?").as_deref(), Some("Tests pass."));
        assert_eq!(bubble_line("See https://example.com for more").as_deref(), Some("See for more"));
        let b = bubble_line("Saved C:\\Users\\me\\notes.txt and src/main.rs ok").unwrap();
        assert!(!b.contains('\\') && !b.contains("src/"), "{b}");
        assert!(!bubble_line("token sk1234567890abcdefghijk done").unwrap().contains("sk123"));
        assert_eq!(bubble_line("`rm -rf` {}"), None);
        let long = bubble_line(&"word ".repeat(40)).unwrap();
        assert!(long.chars().count() <= MAX_BUBBLE && long.ends_with('…'));
    }

    #[test]
    fn listen_waits_at_most_twenty_seconds() {
        assert_eq!(wait_for(None), Duration::ZERO);
        assert_eq!(wait_for(Some(-3.0)), Duration::ZERO);
        assert_eq!(wait_for(Some(2.5)), Duration::from_millis(2500));
        assert_eq!(wait_for(Some(999.0)), Duration::from_secs(MAX_WAIT_S));
    }

    #[test]
    fn the_chat_sits_above_the_pet_or_below_it_on_screen() {
        let work = (0.0, 0.0, 1920.0, 1040.0);
        let (l, t) = place(960.0, 900.0, 360.0, 480.0, 12.0, work);
        assert_eq!((l, t), (780.0, 408.0));
        // Near the top: below the pet.
        let (_, t) = place(960.0, 100.0, 360.0, 480.0, 12.0, work);
        assert!(t > 100.0);
        // Near the right edge: kept on screen.
        let (l, _) = place(1910.0, 900.0, 360.0, 480.0, 12.0, work);
        assert_eq!(l, 1920.0 - 360.0 - 12.0);
    }
}
