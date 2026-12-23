//! Per-client capability grants: the "This task can …" list.
//!
//! Precedence (strictest wins): a Blocked risk or the Destructive capability is never allowed;
//! then a Blocked grant; then a Confirm risk always asks; then any "Ask first" grant asks;
//! otherwise the action runs. Session grants (until Lens restarts) override saved ones.

use super::{Capability, Risk};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::path::Path;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Level {
    Allowed,
    Ask,
    Blocked,
}

impl Level {
    pub fn from_id(s: &str) -> Option<Level> {
        match s {
            "allowed" => Some(Level::Allowed),
            "ask" => Some(Level::Ask),
            "blocked" => Some(Level::Blocked),
            _ => None,
        }
    }
}

pub const CLIENTS: [&str; 5] = ["claude-desktop", "claude-code", "internal", "voice", "other"];

/// An app that connected without a token Lens gave out. It has no row of its own: it gets the
/// defaults, nothing saved, and its name ends with [`UNVERIFIED_MARK`].
pub const UNVERIFIED: &str = "unverified";
pub const UNVERIFIED_MARK: &str = "(unverified)";

/// The kinds a connected app's token can be for.
pub const APP_KINDS: [&str; 3] = ["claude-desktop", "claude-code", "other"];

/// One connected AI app. Lens makes the token when the person connects the app; the app's own
/// config holds it and the bridge shows it on every connection. Grants are saved under `id`,
/// so they belong to whoever holds the token, not to whoever uses the app's name.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppRecord {
    pub id: String,
    pub kind: String,
    pub token: String,
    pub created_ms: u64,
    /// The grants saved under the kind's name (before tokens) were moved to `id` on the app's
    /// first connection.
    #[serde(default)]
    pub carried: bool,
}

/// Maps a client name to a client kind. Names from outside come through
/// `win_mcp::Session::wire_name`, which only gives a Claude name to a connection that showed
/// that app's token.
pub fn client_kind(name: &str) -> &'static str {
    let n = name.to_lowercase();
    if n.trim_end().ends_with(UNVERIFIED_MARK) {
        UNVERIFIED
    } else if n == "internal" || n.starts_with("lens") {
        "internal"
    } else if n.contains("voice") {
        "voice"
    } else if n.contains("claude-code") || n.contains("claude code") || n.contains("claude_code") {
        "claude-code"
    } else if n.contains("claude") {
        "claude-desktop"
    } else {
        "other"
    }
}

pub fn client_label(kind: &str) -> &'static str {
    match kind {
        "claude-desktop" => "Claude Desktop",
        "claude-code" => "Claude Code",
        "internal" => "Lens assistant",
        "voice" => "Voice",
        UNVERIFIED => "An unverified app",
        _ => "Other AI apps",
    }
}

/// Defaults: reading is allowed; everything that changes things asks first; destructive actions
/// are blocked. Lens's own assistant and voice may read (pages, app windows) and add to the Shelf
/// without asking; their steps in an app wait on the assistant's own card.
pub fn default_level(client: &str, cap: Capability) -> Level {
    match cap {
        Capability::Destructive | Capability::Payments => Level::Blocked,
        Capability::ReadSettings => Level::Allowed,
        Capability::QuickSettings => Level::Allowed,
        Capability::UseShelf | Capability::ReadPages | Capability::UseApps if matches!(client, "internal" | "voice") => Level::Allowed,
        _ => Level::Ask,
    }
}

/// "What Claude may do" (docs/plans/desktop-browser.md §3): three presets over the per-capability
/// grants. `Custom` is what a client with hand-picked grants reports.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Preset {
    /// Reads windows, settings and tabs; changes nothing.
    LookOnly,
    /// The default: reading runs, every change goes through the approval card.
    AskBeforeChanges,
    /// Low-risk changes run (logged, undoable); closing apps, typing, sending, deleting and the
    /// cloud still ask; payments and destructive actions stay blocked.
    TrustedWithUndo,
}

impl Preset {
    pub const ALL: [Preset; 3] = [Preset::LookOnly, Preset::AskBeforeChanges, Preset::TrustedWithUndo];

    pub fn from_id(s: &str) -> Option<Preset> {
        match s {
            "look_only" => Some(Preset::LookOnly),
            "ask_before_changes" => Some(Preset::AskBeforeChanges),
            "trusted_with_undo" => Some(Preset::TrustedWithUndo),
            _ => None,
        }
    }

    pub fn id(self) -> &'static str {
        match self {
            Preset::LookOnly => "look_only",
            Preset::AskBeforeChanges => "ask_before_changes",
            Preset::TrustedWithUndo => "trusted_with_undo",
        }
    }

    /// The level this preset gives one capability. Never looser than [`Grants::set`] accepts.
    pub fn level(self, client: &str, cap: Capability) -> Level {
        if matches!(cap, Capability::Destructive | Capability::Payments) {
            return Level::Blocked;
        }
        let l = match self {
            Preset::LookOnly => match cap {
                Capability::ReadSettings | Capability::ReadPages => Level::Allowed,
                _ => Level::Blocked,
            },
            Preset::AskBeforeChanges => default_level(client_kind(client), cap),
            Preset::TrustedWithUndo => match cap {
                Capability::ReadSettings
                | Capability::ReadPages
                | Capability::ChangeLook
                | Capability::ChangeSettings
                | Capability::QuickSettings
                | Capability::ArrangeWindows
                | Capability::LaunchApps
                | Capability::UseShelf
                | Capability::Browse => Level::Allowed,
                _ => Level::Ask,
            },
        };
        if cap.always_asks() && l == Level::Allowed {
            Level::Ask
        } else {
            l
        }
    }
}

/// How long a site trust lasts.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TrustSpan {
    /// This run (this task / until Lens restarts). Not saved.
    Run,
    /// 24 hours.
    Day,
    Always,
}

/// "Approve similar actions": a capability trusted for one site (or everywhere when `site` is
/// empty) for a while. Lowers "Ask first" to "Allowed" only; never touches Confirm-risk items,
/// send, pay or delete.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteTrust {
    pub id: String,
    pub client: String,
    pub capability: Capability,
    pub site: String,
    /// What the user saw, e.g. "fill fields on reserve.example".
    pub label: String,
    pub span: TrustSpan,
    pub created_ms: u64,
    pub expires_ms: Option<u64>,
}

/// What Lens may remember from browsing (history, Shelf captures, AI memory).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct MemoryPolicy {
    /// Sites Lens never remembers anything from.
    pub never_remember: Vec<String>,
    /// Banking and payment sites are never remembered or shared with AI apps.
    pub exclude_banks: bool,
    /// Private Spaces are never remembered or shared with AI apps.
    pub exclude_private_spaces: bool,
    /// Space ids or names the user marked private (any Space named "Private" counts too).
    pub private_spaces: Vec<String>,
}

impl Default for MemoryPolicy {
    fn default() -> Self {
        MemoryPolicy { never_remember: Vec::new(), exclude_banks: true, exclude_private_spaces: true, private_spaces: Vec::new() }
    }
}

/// Host of a URL or a bare site, lower-case, without "www.".
pub fn site_of(url_or_site: &str) -> String {
    let s = url_or_site.trim().to_lowercase();
    let s = s.split("://").nth(1).unwrap_or(&s).to_string();
    let host = s.split(['/', '?', '#']).next().unwrap_or("").split('@').next_back().unwrap_or("");
    let host = host.split(':').next().unwrap_or("");
    host.trim_start_matches("www.").to_string()
}

/// Same site or a subdomain of it.
pub fn site_matches(rule: &str, host: &str) -> bool {
    let r = site_of(rule);
    !r.is_empty() && (host == r || host.ends_with(&format!(".{}", r)))
}

const BANK_WORDS: [&str; 12] = [
    "bank", "banking", "creditunion", "credit-union", "paypal", "stripe.com", "wise.com", "revolut", "venmo", "schwab", "fidelity", "vanguard",
];

/// Heuristic: banking, brokerage and payment sites.
pub fn is_bank_site(host: &str) -> bool {
    let h = site_of(host);
    BANK_WORDS.iter().any(|w| h.contains(w)) || h.ends_with(".bank")
}

impl MemoryPolicy {
    pub fn is_private_space(&self, space: Option<&str>) -> bool {
        match space {
            Some(sp) => {
                let l = sp.to_lowercase();
                l == "private" || l.starts_with("private ") || self.private_spaces.iter().any(|p| p.eq_ignore_ascii_case(sp))
            }
            None => false,
        }
    }

    /// May Lens remember (history, Shelf captures, AI memory) from this page?
    pub fn may_remember(&self, url: &str, space: Option<&str>) -> bool {
        let host = site_of(url);
        !(self.never_remember.iter().any(|r| site_matches(r, &host))
            || (self.exclude_banks && is_bank_site(&host))
            || (self.exclude_private_spaces && self.is_private_space(space)))
    }

    /// May an AI app see this page at all? Same exclusions except "never remember" (that one
    /// is about storage, not reading in the moment).
    pub fn may_share(&self, url: &str, space: Option<&str>) -> Result<(), String> {
        let host = site_of(url);
        if self.exclude_banks && is_bank_site(&host) {
            return Err("Lens doesn't share banking or payment pages with AI apps.".into());
        }
        if self.exclude_private_spaces && self.is_private_space(space) {
            return Err("That tab is in a private Space, so Lens keeps it to itself.".into());
        }
        Ok(())
    }
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Grants {
    #[serde(default)]
    pub trusts: Vec<SiteTrust>,
    /// "This run" trusts (not saved).
    #[serde(skip)]
    pub run_trusts: Vec<SiteTrust>,
    #[serde(default)]
    pub memory: MemoryPolicy,
    /// client kind → capability id → level ("Always").
    #[serde(default)]
    pub saved: BTreeMap<String, BTreeMap<String, Level>>,
    /// Same shape, "for this session" (not saved).
    #[serde(skip)]
    pub session: BTreeMap<String, BTreeMap<String, Level>>,
    /// Connected AI apps and their tokens (one per kind). Never part of a view.
    #[serde(default)]
    pub apps: Vec<AppRecord>,
}

const NOT_VERIFIED: &str = "Lens can't verify that app, so it keeps the standard permissions. Connect it from Lens to change them.";

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Decision {
    Run,
    Ask,
    Block(String),
}

impl Grants {
    /// Where a client's grants are kept: the connected app's id once it has connected with its
    /// token, the kind's name before that (and for Lens's own assistant and voice).
    fn key(&self, client: &str) -> String {
        let kind = client_kind(client);
        self.apps.iter().find(|a| a.kind == kind && a.carried).map(|a| a.id.clone()).unwrap_or_else(|| kind.to_string())
    }

    /// The token for a kind of app, made on first use. `fresh` gives 64 random hex digits.
    pub fn token_for(&mut self, kind: &str, now: u64, fresh: &dyn Fn() -> Result<String, String>) -> Result<String, String> {
        if !APP_KINDS.contains(&kind) {
            return Err("Unknown kind of app.".into());
        }
        if let Some(a) = self.apps.iter().find(|a| a.kind == kind) {
            return Ok(a.token.clone());
        }
        let (token, id) = (fresh()?, fresh()?);
        if token.len() < 32 || id.len() < 10 {
            return Err("Couldn't make a token.".into());
        }
        self.apps.push(AppRecord { id: format!("app-{}", &id[..10]), kind: kind.to_string(), token: token.clone(), created_ms: now, carried: false });
        Ok(token)
    }

    pub fn token_of(&self, kind: &str) -> Option<String> {
        self.apps.iter().find(|a| a.kind == kind).map(|a| a.token.clone())
    }

    /// The connected app a token belongs to: (id, kind). Every record is compared in full.
    pub fn app_for_token(&self, token: &str) -> Option<(String, String)> {
        let mut found = None;
        for a in &self.apps {
            if crate::win_mcp::token_eq(&a.token, token) {
                found = Some((a.id.clone(), a.kind.clone()));
            }
        }
        found
    }

    /// An app connected with its token. The first time, the grants and trusts saved under the
    /// kind's name move to the app's id. Returns true when something changed (save then).
    pub fn connected(&mut self, id: &str) -> bool {
        let Some(a) = self.apps.iter_mut().find(|a| a.id == id && !a.carried) else { return false };
        a.carried = true;
        let kind = a.kind.clone();
        if let Some(m) = self.saved.remove(&kind) {
            self.saved.insert(id.to_string(), m);
        }
        if let Some(m) = self.session.remove(&kind) {
            self.session.insert(id.to_string(), m);
        }
        for t in self.trusts.iter_mut().chain(self.run_trusts.iter_mut()).filter(|t| t.client == kind) {
            t.client = id.to_string();
        }
        true
    }

    /// The person disconnected a kind of app: its token stops working. Their choices go back
    /// under the kind's name, where only a token Lens gives out next can reach them.
    pub fn forget_app(&mut self, kind: &str) -> bool {
        let Some(i) = self.apps.iter().position(|a| a.kind == kind) else { return false };
        let a = self.apps.remove(i);
        if let Some(m) = self.saved.remove(&a.id) {
            self.saved.insert(a.kind.clone(), m);
        }
        self.session.remove(&a.id);
        self.run_trusts.retain(|t| t.client != a.id);
        for t in self.trusts.iter_mut().filter(|t| t.client == a.id) {
            t.client = a.kind.clone();
        }
        true
    }

    pub fn level(&self, client: &str, cap: Capability) -> Level {
        if cap == Capability::Destructive {
            return Level::Blocked;
        }
        let kind = client_kind(client);
        if kind == UNVERIFIED {
            // Nothing saved applies to an app Lens can't tell apart from any other.
            return default_level("other", cap);
        }
        let key = self.key(client);
        let l = self
            .session
            .get(&key)
            .and_then(|m| m.get(cap.id()))
            .or_else(|| self.saved.get(&key).and_then(|m| m.get(cap.id())))
            .copied()
            .unwrap_or_else(|| default_level(kind, cap));
        if cap.always_asks() && l == Level::Allowed {
            Level::Ask
        } else {
            l
        }
    }

    /// Sets a grant. `session` = until Lens restarts; otherwise saved ("Always").
    pub fn set(&mut self, client: &str, cap: Capability, level: Level, session: bool) -> Result<(), String> {
        if cap == Capability::Destructive && level != Level::Blocked {
            return Err("Permanent deletes, passwords and card numbers are never allowed.".into());
        }
        if cap.always_asks() && level == Level::Allowed {
            return Err(format!("\"{}\" always asks first.", cap.label()));
        }
        if client_kind(client) == UNVERIFIED {
            return Err(NOT_VERIFIED.into());
        }
        let key = self.key(client);
        let map = if session { &mut self.session } else { &mut self.saved };
        map.entry(key).or_default().insert(cap.id().to_string(), level);
        Ok(())
    }

    /// Saves every capability of `client` at the preset's level (replacing hand-picked grants,
    /// including session ones, so the preset is what actually applies).
    pub fn apply_preset(&mut self, client: &str, preset: Preset) {
        let kind = client_kind(client);
        if kind == UNVERIFIED {
            return;
        }
        let key = self.key(client);
        self.session.remove(&key);
        let map: BTreeMap<String, Level> = Capability::ALL.iter().map(|c| (c.id().to_string(), preset.level(kind, *c))).collect();
        self.saved.insert(key, map);
    }

    /// The preset whose levels match this client's effective grants, or `None` (Custom).
    pub fn preset_of(&self, client: &str) -> Option<Preset> {
        let kind = client_kind(client);
        Preset::ALL.into_iter().find(|p| Capability::ALL.iter().all(|c| self.level(kind, *c) == p.level(kind, *c)))
    }

    /// Forgets every grant for a client (back to defaults).
    pub fn revoke(&mut self, client: &str) {
        let key = self.key(client);
        self.saved.remove(&key);
        self.session.remove(&key);
    }

    /// Adds a site/task trust. Refused for send, pay, delete and destructive.
    pub fn trust(&mut self, client: &str, cap: Capability, site: &str, label: &str, span: TrustSpan, now: u64) -> Result<SiteTrust, String> {
        if !cap.trustable() {
            return Err(format!("\"{}\" always asks each time.", cap.label()));
        }
        if client_kind(client) == UNVERIFIED {
            return Err(NOT_VERIFIED.into());
        }
        let t = SiteTrust {
            id: format!("trust-{}-{}", now % 1_000_000_000, self.trusts.len() + self.run_trusts.len() + 1),
            client: self.key(client),
            capability: cap,
            site: site_of(site),
            label: crate::win_mcp::clean_text(label, 120),
            span,
            created_ms: now,
            expires_ms: match span {
                TrustSpan::Day => Some(now + 24 * 3600 * 1000),
                _ => None,
            },
        };
        if span == TrustSpan::Run {
            self.run_trusts.push(t.clone());
        } else {
            self.trusts.push(t.clone());
        }
        Ok(t)
    }

    pub fn revoke_trust(&mut self, id: &str) -> bool {
        let n = self.trusts.len() + self.run_trusts.len();
        self.trusts.retain(|t| t.id != id);
        self.run_trusts.retain(|t| t.id != id);
        n != self.trusts.len() + self.run_trusts.len()
    }

    /// Live trusts (expired ones dropped from the view).
    pub fn active_trusts(&self, now: u64) -> Vec<SiteTrust> {
        self.trusts.iter().chain(self.run_trusts.iter()).filter(|t| t.expires_ms.map(|e| e > now).unwrap_or(true)).cloned().collect()
    }

    fn trusted(&self, client: &str, cap: Capability, site: Option<&str>, now: u64) -> bool {
        if !cap.trustable() {
            return false;
        }
        if client_kind(client) == UNVERIFIED {
            return false;
        }
        let key = self.key(client);
        let host = site.map(site_of).unwrap_or_default();
        self.active_trusts(now)
            .iter()
            .any(|t| t.client == key && t.capability == cap && (t.site.is_empty() || (!host.is_empty() && site_matches(&t.site, &host))))
    }

    /// Like [`Grants::decide`], with site trusts: an Ask-first capability trusted for this site
    /// runs without a card. Confirm-risk items still ask.
    pub fn decide_at(&self, client: &str, caps: &[Capability], risk: Risk, site: Option<&str>, now: u64) -> Decision {
        match self.decide(client, caps, risk) {
            Decision::Ask if risk != Risk::Confirm
                && caps.iter().all(|c| self.level(client, *c) != Level::Ask || self.trusted(client, *c, site, now)) =>
            {
                Decision::Run
            }
            d => d,
        }
    }

    pub fn decide(&self, client: &str, caps: &[Capability], risk: Risk) -> Decision {
        if risk == Risk::Blocked {
            return Decision::Block("Lens never lets an AI do that.".into());
        }
        for c in caps {
            if self.level(client, *c) == Level::Blocked {
                let who = match client_kind(client) {
                    UNVERIFIED => "apps Lens can't verify",
                    k => client_label(k),
                };
                return Decision::Block(format!("\"{}\" is blocked for {}.", c.label(), who));
            }
        }
        if risk == Risk::Confirm || caps.iter().any(|c| self.level(client, *c) == Level::Ask) {
            return Decision::Ask;
        }
        Decision::Run
    }

    /// The "This task can" list for a client, marking the capabilities a request uses.
    pub fn task_list(&self, client: &str, used: &[Capability]) -> Value {
        Value::Array(
            Capability::ALL
                .iter()
                .filter(|c| **c != Capability::UseApps || crate::pc::available())
                .map(|c| {
                    json!({
                        "id": c.id(),
                        "label": c.label(),
                        "level": self.level(client, *c),
                        "used": used.contains(c),
                        "principle": c.principle(),
                    })
                })
                .collect(),
        )
    }

    pub fn to_view(&self) -> Value {
        Value::Array(
            CLIENTS
                .iter()
                .map(|k| json!({ "client": k, "label": client_label(k), "capabilities": self.task_list(k, &[]) }))
                .collect(),
        )
    }

    /// Grants, trusts and memory policy for the Permissions card.
    pub fn to_full_view(&self, now: u64) -> Value {
        // A trust kept under a connected app's id is shown under the app's kind, as before.
        let trusts: Vec<SiteTrust> = self
            .active_trusts(now)
            .into_iter()
            .map(|mut t| {
                if let Some(a) = self.apps.iter().find(|a| a.id == t.client) {
                    t.client = a.kind.clone();
                }
                t
            })
            .collect();
        json!({ "clients": self.to_view(), "trusts": trusts, "memory": self.memory })
    }

    pub fn load(path: &Path) -> Grants {
        std::fs::read_to_string(path)
            .ok()
            .and_then(|t| serde_json::from_str::<Grants>(&t).ok())
            .map(|mut g| {
                // A hand-edited file can't unblock destructive actions.
                for m in g.saved.values_mut() {
                    m.remove(Capability::Destructive.id());
                }
                g.trusts.retain(|t| t.capability.trustable());
                // One well-formed record per kind; anything else in a hand-edited file is dropped.
                let mut kinds = Vec::new();
                g.apps.retain(|a| {
                    let ok = APP_KINDS.contains(&a.kind.as_str()) && a.token.len() >= 32 && a.id.starts_with("app-") && !kinds.contains(&a.kind);
                    if ok {
                        kinds.push(a.kind.clone());
                    }
                    ok
                });
                g
            })
            .unwrap_or_default()
    }

    pub fn save(&self, path: &Path) -> Result<(), String> {
        if let Some(dir) = path.parent() {
            std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
        }
        let tmp = path.with_extension("json.tmp");
        std::fs::write(&tmp, serde_json::to_string_pretty(self).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
        std::fs::rename(&tmp, path).map_err(|e| e.to_string())
    }
}

#[cfg(test)]
mod preset_tests {
    use super::*;

    #[test]
    fn fresh_clients_are_ask_before_changes() {
        let g = Grants::default();
        assert_eq!(g.preset_of("claude-desktop"), Some(Preset::AskBeforeChanges));
        assert_eq!(g.preset_of("Claude Code"), Some(Preset::AskBeforeChanges));
    }

    #[test]
    fn presets_apply_and_are_recognised() {
        for p in Preset::ALL {
            let mut g = Grants::default();
            g.apply_preset("claude-desktop", p);
            assert_eq!(g.preset_of("claude-desktop"), Some(p), "{:?}", p);
            // Every level the preset sets is one Grants::set would accept.
            for c in Capability::ALL {
                let mut h = Grants::default();
                assert!(h.set("claude-desktop", c, p.level("claude-desktop", c), false).is_ok(), "{:?} {:?}", p, c);
            }
            assert_eq!(Preset::from_id(p.id()), Some(p));
        }
    }

    #[test]
    fn look_only_changes_nothing_and_trusted_still_guards_the_risky_ones() {
        let mut g = Grants::default();
        g.apply_preset("claude-desktop", Preset::LookOnly);
        assert_eq!(g.level("claude-desktop", Capability::ReadSettings), Level::Allowed);
        assert_eq!(g.level("claude-desktop", Capability::ChangeLook), Level::Blocked);
        g.apply_preset("claude-desktop", Preset::TrustedWithUndo);
        assert_eq!(g.level("claude-desktop", Capability::ChangeLook), Level::Allowed);
        for c in [Capability::CloseApps, Capability::TypeText, Capability::SendToCloud, Capability::DeleteToBin, Capability::SendMessages] {
            assert_eq!(g.level("claude-desktop", c), Level::Ask, "{:?}", c);
        }
        for c in [Capability::Payments, Capability::Destructive] {
            assert_eq!(g.level("claude-desktop", c), Level::Blocked);
        }
        // Hand-picking one grant makes it Custom.
        g.set("claude-desktop", Capability::CloseApps, Level::Blocked, false).unwrap();
        assert_eq!(g.preset_of("claude-desktop"), None);
        // Other clients are untouched.
        assert_eq!(g.preset_of("claude-code"), Some(Preset::AskBeforeChanges));
    }
}

#[cfg(test)]
mod app_tests {
    use super::*;
    use std::cell::Cell;

    fn fresh() -> impl Fn() -> Result<String, String> {
        let n = Cell::new(0u8);
        move || {
            n.set(n.get() + 1);
            Ok(format!("{:02x}", n.get()).repeat(32))
        }
    }

    #[test]
    fn a_token_is_made_once_per_kind_and_only_for_app_kinds() {
        let mut g = Grants::default();
        let f = fresh();
        let t = g.token_for("claude-desktop", 1, &f).unwrap();
        assert_eq!(t.len(), 64);
        assert_eq!(g.token_for("claude-desktop", 2, &f).unwrap(), t, "the same token until the app is disconnected");
        let code = g.token_for("claude-code", 3, &f).unwrap();
        assert_ne!(code, t);
        assert_eq!(g.apps.len(), 2);
        assert!(g.apps.iter().all(|a| a.id.starts_with("app-") && !a.carried));
        for kind in ["internal", "voice", "unverified", "", "Claude Desktop"] {
            assert!(g.token_for(kind, 4, &f).is_err(), "{kind}");
        }
        assert_eq!(g.app_for_token(&t).unwrap().1, "claude-desktop");
        assert_eq!(g.app_for_token(&code).unwrap().1, "claude-code");
        for bad in ["", "nope", &t[..63], &format!("{t}0")] {
            assert!(g.app_for_token(bad).is_none(), "{bad}");
        }
    }

    #[test]
    fn grants_saved_by_name_move_to_the_token_once() {
        let mut g = Grants::default();
        g.apply_preset("claude-desktop", Preset::TrustedWithUndo);
        g.set("claude-desktop", Capability::LaunchApps, Level::Allowed, true).unwrap();
        g.trust("claude-desktop", Capability::TypeText, "reserve.example", "fill fields", TrustSpan::Always, 10).unwrap();
        let t = g.token_for("claude-desktop", 20, &fresh()).unwrap();
        // Issued, not yet connected: still under the name, so Settings shows the same thing.
        assert!(g.saved.contains_key("claude-desktop"));
        let (id, kind) = g.app_for_token(&t).unwrap();
        assert_eq!(kind, "claude-desktop");
        assert!(g.connected(&id), "first connection carries the grants over");
        assert!(!g.connected(&id), "only once");
        assert!(!g.saved.contains_key("claude-desktop") && g.saved.contains_key(&id));
        assert!(g.session.contains_key(&id));
        assert_eq!(g.trusts[0].client, id);
        // Same answers as before for the verified app, and Settings edits land on the id.
        assert_eq!(g.preset_of("Claude Desktop"), Some(Preset::TrustedWithUndo));
        assert_eq!(g.decide_at("Claude Desktop", &[Capability::TypeText], Risk::Low, Some("https://reserve.example/x"), 30), Decision::Run);
        g.set("claude-desktop", Capability::ChangeLook, Level::Blocked, false).unwrap();
        assert_eq!(g.saved[&id]["change_look"], Level::Blocked);
        assert!(!g.saved.contains_key("claude-desktop"));
        // The view names the kind, never the id or the token.
        let view = g.to_full_view(30).to_string();
        assert!(view.contains("\"client\":\"claude-desktop\"") && !view.contains(&id) && !view.contains(&t));
        // Other kinds are untouched.
        assert_eq!(g.preset_of("claude-code"), Some(Preset::AskBeforeChanges));
    }

    #[test]
    fn an_app_without_the_token_gets_nothing_of_the_named_app() {
        let mut g = Grants::default();
        let t = g.token_for("claude-code", 1, &fresh()).unwrap();
        let id = g.app_for_token(&t).unwrap().0;
        g.connected(&id);
        g.apply_preset("claude-code", Preset::TrustedWithUndo);
        g.apply_preset("other", Preset::TrustedWithUndo);
        g.trust("claude-code", Capability::Browse, "", "open pages", TrustSpan::Always, 5).unwrap();
        assert_eq!(g.level("Claude Code", Capability::ChangeLook), Level::Allowed);
        // What win_mcp names a connection that showed no token, whatever it called itself.
        for spoof in ["Other app (unverified)", "Cursor (unverified)", "claude-code (unverified)", "Claude Code (Unverified) "] {
            assert_eq!(client_kind(spoof), UNVERIFIED, "{spoof}");
            for c in Capability::ALL {
                assert_eq!(g.level(spoof, c), Grants::default().level("other", c), "{spoof} {c:?}");
            }
            assert_eq!(g.decide_at(spoof, &[Capability::Browse], Risk::Low, Some("https://a.example"), 6), Decision::Ask);
            assert!(g.set(spoof, Capability::ChangeLook, Level::Allowed, true).is_err());
            assert!(g.trust(spoof, Capability::Browse, "", "x", TrustSpan::Run, 7).is_err());
            let before = g.clone();
            g.apply_preset(spoof, Preset::TrustedWithUndo);
            g.revoke(spoof);
            assert_eq!(g, before, "{spoof}");
        }
    }

    #[test]
    fn disconnecting_ends_the_token_and_keeps_the_choices_for_the_next_one() {
        let mut g = Grants::default();
        let f = fresh();
        let t = g.token_for("claude-desktop", 1, &f).unwrap();
        let id = g.app_for_token(&t).unwrap().0;
        g.connected(&id);
        g.apply_preset("claude-desktop", Preset::LookOnly);
        assert!(g.forget_app("claude-desktop"));
        assert!(g.app_for_token(&t).is_none(), "the old token no longer opens anything");
        assert!(g.saved.contains_key("claude-desktop") && !g.saved.contains_key(&id));
        let t2 = g.token_for("claude-desktop", 2, &f).unwrap();
        assert_ne!(t2, t);
        let id2 = g.app_for_token(&t2).unwrap().0;
        assert!(g.connected(&id2));
        assert_eq!(g.preset_of("Claude Desktop"), Some(Preset::LookOnly));
    }

    #[test]
    fn the_file_keeps_tokens_and_drops_malformed_records() {
        let dir = std::env::temp_dir().join(format!("lens-grants-apps-{}", std::process::id()));
        let path = dir.join("grants.json");
        let mut g = Grants::default();
        let t = g.token_for("other", 1, &fresh()).unwrap();
        g.apps.push(AppRecord { id: "app-dup".into(), kind: "other".into(), token: "f".repeat(64), created_ms: 2, carried: true });
        g.apps.push(AppRecord { id: "app-x".into(), kind: "internal".into(), token: "e".repeat(64), created_ms: 2, carried: true });
        g.apps.push(AppRecord { id: "app-y".into(), kind: "claude-code".into(), token: "short".into(), created_ms: 2, carried: true });
        g.save(&path).unwrap();
        let back = Grants::load(&path);
        assert_eq!(back.apps.len(), 1);
        assert_eq!(back.token_of("other").as_deref(), Some(t.as_str()));
        // A grants file from before tokens loads as it did.
        std::fs::write(&path, r#"{"saved":{"claude-desktop":{"change_look":"allowed"}}}"#).unwrap();
        let old = Grants::load(&path);
        assert!(old.apps.is_empty());
        assert_eq!(old.level("claude-desktop", Capability::ChangeLook), Level::Allowed);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
