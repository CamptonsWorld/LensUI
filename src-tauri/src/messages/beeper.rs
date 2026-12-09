//! Beeper link (docs/plans/social-feed-inbox.md, rung 3). Beeper Desktop runs a documented API on
//! this PC (developers.beeper.com/desktop-api) for the chats the person already has in Beeper:
//! WhatsApp, Telegram, Signal, Instagram, Messenger and the rest. Lens talks to that one local
//! address and nowhere else, with a token the person made in Beeper and can remove there.
//! Reading shows chats, unread counts and recent lines; sending goes through the approval card.
//!
//! Everything here is pure (request builders and parsers); `commands::messages` runs them.

use super::{catalogue, Conversation};
use crate::feeds::api::{urlenc, Auth, Req};
use crate::feeds::model::{clip, parse_date};
use serde::Serialize;
use serde_json::Value;

/// The only address the link ever calls. It is not a setting, so the token can go nowhere else.
pub const BASE: &str = "http://localhost:23373";
/// Vault entry for the token.
pub const KEY: &str = "beeper:local";
pub const MAX_CHATS: usize = 100;
pub const MAX_LINES: usize = 40;

fn get(path: &str, auth: Auth) -> Req {
    Req { method: "GET", url: format!("{BASE}{path}"), body: None, form: None, auth, accept: "application/json" }
}

/// Is Beeper open, and which version. Asked before there is a token, so it carries none.
pub fn info() -> Req {
    get("/v1/info", Auth::None)
}

/// Chats by last activity, newest first.
pub fn chats() -> Req {
    get(&format!("/v1/chats?limit={MAX_CHATS}"), Auth::Bearer(KEY.into()))
}

pub fn messages(chat_id: &str) -> Req {
    get(&format!("/v1/chats/{}/messages", urlenc(chat_id)), Auth::Bearer(KEY.into()))
}

pub fn send_text(chat_id: &str, text: &str) -> Req {
    Req {
        method: "POST",
        url: format!("{BASE}/v1/chats/{}/messages", urlenc(chat_id)),
        body: Some(serde_json::json!({ "text": text })),
        form: None,
        auth: Auth::Bearer(KEY.into()),
        accept: "application/json",
    }
}

/// A token as Beeper hands it out: one line, no spaces, sane length. Checked before it is sealed.
pub fn clean_token(raw: &str) -> Result<String, String> {
    let t = raw.trim();
    if t.len() < 8 || t.len() > 4096 || !t.chars().all(|c| c.is_ascii_graphic()) {
        return Err("That doesn't look like a Beeper token. Copy it again from Beeper \u{203a} Settings \u{203a} Integrations.".into());
    }
    Ok(t.to_string())
}

pub fn chat_id(conversation: &str) -> Option<&str> {
    conversation.strip_prefix("beeper:").filter(|id| !id.is_empty())
}

/// Beeper's network name to the Lens messenger id, so a chat wears its own mark.
pub fn app_for_network(network: &str) -> &'static str {
    let n: String = network.chars().filter(|c| c.is_ascii_alphanumeric()).collect::<String>().to_ascii_lowercase();
    match n.as_str() {
        "whatsapp" => "whatsapp",
        "telegram" => "telegram",
        "signal" => "signal",
        "discord" => "discord",
        "slack" => "slack",
        "instagram" => "instagram",
        "messenger" | "facebookmessenger" | "facebook" => "messenger",
        "linkedin" => "linkedin",
        "googlechat" => "googlechat",
        "matrix" | "beeper" => "matrix",
        _ => "beeper",
    }
}

fn s<'a>(v: &'a Value, k: &str) -> &'a str {
    v.get(k).and_then(|x| x.as_str()).unwrap_or("")
}
fn n(v: &Value, k: &str) -> u32 {
    v.get(k).and_then(|x| x.as_u64()).unwrap_or(0).min(9_999) as u32
}
fn yes(v: &Value, k: &str) -> bool {
    v.get(k).and_then(|x| x.as_bool()).unwrap_or(false)
}

/// The app version from `/v1/info`, when the answer is Beeper's.
pub fn parse_version(v: &Value) -> Option<String> {
    v.pointer("/app/version").and_then(|x| x.as_str()).filter(|x| !x.is_empty()).map(|x| clip(x, 40))
}

/// Chats into inbox rows. Archived chats are left out; a muted chat keeps its row and counts as
/// read, the way Beeper itself treats it.
pub fn parse_chats(v: &Value, show_previews: bool) -> Vec<Conversation> {
    let mut out = Vec::new();
    for c in v.get("items").and_then(|x| x.as_array()).into_iter().flatten().take(MAX_CHATS) {
        let id = s(c, "id");
        if id.is_empty() || id.len() > 400 || yes(c, "isArchived") {
            continue;
        }
        let network = s(c, "network");
        let app = app_for_network(network);
        let muted = yes(c, "isMuted");
        let unread = if muted { 0 } else { n(c, "unreadCount").max(yes(c, "isMarkedUnread") as u32) };
        let mentions = if muted { 0 } else { n(c, "unreadMentionsCount") };
        let p = c.get("preview");
        let preview = p.filter(|p| !yes(p, "isDeleted") && !yes(p, "isHidden")).and_then(|p| {
            let text = s(p, "text").trim();
            if text.is_empty() {
                return None;
            }
            let who = if yes(p, "isSender") { "You" } else { s(p, "senderName") };
            Some(if who.is_empty() { clip(text, 120) } else { format!("{}: {}", clip(who, 40), clip(text, 120)) })
        });
        let ts = parse_date(s(c, "lastActivity")).or_else(|| p.and_then(|p| parse_date(s(p, "timestamp")))).unwrap_or(0);
        let title = s(c, "title").trim();
        out.push(Conversation {
            id: format!("beeper:{id}"),
            source: "beeper".into(),
            app: app.into(),
            title: clip(if title.is_empty() { if network.is_empty() { "Chat" } else { network } } else { title }, 80),
            unread,
            mentions,
            last_preview: if show_previews { preview } else { None },
            last_ts: ts,
            // "Open" goes to the messenger's own page where Lens has one; Beeper is the real home.
            url: catalogue::get(app).filter(|a| a.route == catalogue::Route::WebSpace).map(|a| a.open_url.to_string()).unwrap_or_default(),
            vip: false,
            can_reply: !yes(c, "isReadOnly"),
        });
    }
    out
}

#[derive(Clone, Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Line {
    pub who: String,
    pub text: String,
    pub ts: i64,
    pub me: bool,
}

/// A chat's recent text lines, oldest first. Pictures, files and the rest read as a short note.
pub fn parse_lines(v: &Value) -> Vec<Line> {
    let mut out: Vec<Line> = v
        .get("items")
        .and_then(|x| x.as_array())
        .into_iter()
        .flatten()
        .filter(|m| !yes(m, "isDeleted") && !yes(m, "isHidden"))
        .filter_map(|m| {
            let kind = s(m, "type");
            if kind == "REACTION" || kind == "NOTICE" {
                return None;
            }
            let text = s(m, "text").trim();
            let text = if !text.is_empty() {
                clip(text, 2000)
            } else {
                match kind {
                    "IMAGE" => "Picture".to_string(),
                    "VIDEO" => "Video".to_string(),
                    "VOICE" | "AUDIO" => "Voice message".to_string(),
                    "FILE" => "File".to_string(),
                    "STICKER" => "Sticker".to_string(),
                    "LOCATION" => "Location".to_string(),
                    _ => return None,
                }
            };
            Some(Line { who: clip(s(m, "senderName"), 60), text, ts: parse_date(s(m, "timestamp")).unwrap_or(0), me: yes(m, "isSender") })
        })
        .collect();
    out.sort_by_key(|l| l.ts);
    let skip = out.len().saturating_sub(MAX_LINES);
    out.split_off(skip)
}

/// What a failed call means, in plain words. `status` 0 is "no answer at all".
pub fn problem(status: u16) -> String {
    match status {
        0 => "Beeper isn't open on this PC. Open Beeper, then try again.".into(),
        401 | 403 => "Beeper didn't accept the token. Make a new one in Beeper \u{203a} Settings \u{203a} Integrations.".into(),
        404 => "Beeper answered, but not with its Desktop API. Update Beeper, then try again.".into(),
        s => format!("Beeper answered {s}."),
    }
}
