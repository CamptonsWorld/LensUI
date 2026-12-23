//! What a step on another app may do: run, wait for a card, or never. Pure and unit-tested.
//! The rules are AGENTS.md §3.4, §3.6 and §5 for controls that are only known by their names.

use super::keys::{self, Chord};
use super::model::{editable, is_content, Elem};

#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord)]
pub enum Risk {
    Free,
    /// Always a card, with what it is about ("Press \"Send\"").
    Ask(String),
    Never(String),
}

impl Risk {
    pub fn rank(&self) -> u8 {
        match self {
            Risk::Free => 0,
            Risk::Ask(_) => 1,
            Risk::Never(_) => 2,
        }
    }
}

/// AI apps whose own window could be used to approve a request.
const AI_APPS: &[&str] = &["claude.exe", "chatgpt.exe", "codex.exe", "cursor.exe", "windsurf.exe", "copilot.exe", "antigravity.exe"];
/// Sign-in and security prompts.
const SECURE_APPS: &[&str] = &["consent.exe", "logonui.exe", "lockapp.exe", "credentialuibroker.exe", "securityhealthui.exe", "sechealthui.exe", "passkeyhost.exe"];
/// Windows' own tools: nothing done there has an undo in Lens.
const SYSTEM_APPS: &[&str] = &["systemsettings.exe", "control.exe", "mmc.exe", "regedit.exe", "taskmgr.exe", "msiexec.exe", "msconfig.exe", "rundll32.exe", "diskpart.exe", "optionalfeatures.exe"];
/// Editors where Enter is a new line.
const EDITORS: &[&str] = &["notepad.exe", "notepad++.exe", "wordpad.exe", "write.exe", "winword.exe", "excel.exe", "powerpnt.exe", "onenote.exe", "soffice.bin", "obsidian.exe", "sublime_text.exe"];
pub const BROWSERS: &[&str] = &["chrome.exe", "msedge.exe", "firefox.exe", "brave.exe", "opera.exe", "vivaldi.exe", "arc.exe", "zen.exe", "librewolf.exe", "chromium.exe"];

pub fn is_browser(exe: &str) -> bool {
    BROWSERS.contains(&exe)
}

/// Apps Lens stays out of altogether, looking included. `excluded` is the person's own list.
pub fn refused(exe: &str, title: &str, excluded: &[String]) -> Option<&'static str> {
    if exe.is_empty() {
        return Some("Lens can't tell which app that window belongs to, so it stays out.");
    }
    if exe.starts_with("lens") {
        return Some("Lens never uses its own windows for an AI. Use the other lens_ tools for Lens, and lens_browser_ tools for Lens Browser.");
    }
    if AI_APPS.contains(&exe) {
        return Some("Lens stays out of AI apps' own windows, so an AI can't approve its own requests.");
    }
    if SECURE_APPS.contains(&exe) {
        return Some("That's a security or sign-in prompt. Only the person answers those.");
    }
    if crate::clip::privacy::app_excluded(exe, excluded) || crate::clip::privacy::app_excluded(exe, &crate::clip::privacy::default_excluded()) {
        return Some("That app is on the private list (password managers and apps the person added), so Lens stays out.");
    }
    if crate::win_rules::is_anti_cheat_process(exe) {
        return Some("Lens stays out of games with anti-cheat.");
    }
    if is_browser(exe) && ["InPrivate", "Incognito", "Private Browsing", "Private browsing", "Private window"].iter().any(|w| title.contains(w)) {
        return Some("That's a private browser window, so Lens stays out.");
    }
    None
}

/// Apps where every batch shows a card: terminals, remote desktops and Windows' own tools.
pub fn careful(exe: &str) -> bool {
    SYSTEM_APPS.contains(&exe) || crate::clip::selection_rules::STARTING_EXCLUSIONS.contains(&exe)
}

const NEVER_WORDS: &[&str] = &[
    "pay", "buy", "purchase", "checkout", "check out", "place order", "order now", "sign in", "sign-in", "signin", "log in", "login", "log on",
    // de, fr, es, pt, it
    "bezahlen", "kaufen", "anmelden", "payer", "acheter", "se connecter", "pagar", "comprar", "iniciar sesión", "iniciar sessão", "paga", "acquista", "accedi",
];
const ASK_WORDS: &[&str] = &[
    "send", "post", "publish", "tweet", "reply", "submit", "share", "delete", "remove", "erase", "discard", "uninstall", "install", "empty",
    "reset", "download", "upload", "confirm", "book", "reserve", "transfer", "overwrite", "replace", "don't save", "dont save", "merge", "push", "deploy",
    "approve", "allow", "accept", "agree", "grant", "run", "unsubscribe", "subscribe", "block", "report", "leave", "sign out", "log out", "logout",
    "shut down", "restart", "permanently", "call", "invite", "yes",
    // Closing always waits for the person (AGENTS §5): the app may lose work.
    "close", "quit", "exit",
    // de, fr, es, pt, it
    "senden", "löschen", "entfernen", "veröffentlichen", "envoyer", "supprimer", "publier", "enviar", "eliminar", "borrar", "excluir", "apagar",
    "publicar", "invia", "elimina", "pubblica",
];

/// "SendMessageButton" and "Send (Alt+S)" as plain words.
fn words(s: &str) -> Vec<String> {
    let mut spaced = String::with_capacity(s.len() + 8);
    let mut low = false;
    for c in s.chars() {
        if c.is_uppercase() && low {
            spaced.push(' ');
        }
        low = c.is_lowercase();
        spaced.push(if c == '’' { '\'' } else { c });
    }
    spaced.to_lowercase().split(|c: char| !(c.is_alphanumeric() || c == '\'')).filter(|w| !w.is_empty()).map(str::to_string).collect()
}

fn has(words: &[String], phrases: &[&str]) -> bool {
    phrases.iter().any(|p| {
        let p: Vec<&str> = p.split([' ', '-']).collect();
        words.windows(p.len()).any(|w| w.iter().zip(&p).all(|(a, b)| a == b))
    })
}

/// What a control's name says it does.
pub fn named(name: &str) -> Risk {
    let w = words(name);
    let shown = crate::win_mcp::clean_text(name, 60);
    if has(&w, NEVER_WORDS) {
        return Risk::Never(format!("\"{shown}\" pays or signs in, so Lens leaves it alone."));
    }
    if has(&w, ASK_WORDS) {
        return Risk::Ask(format!("Press \"{shown}\""));
    }
    Risk::Free
}

/// Pressing this control.
pub fn click(e: &Elem, exe: &str, opens: bool) -> Risk {
    if e.password {
        return Risk::Never("Lens never uses password fields.".into());
    }
    if editable(e) {
        return Risk::Free;
    }
    // Opening a file or an app from File Explorer can start a program.
    if opens && exe == "explorer.exe" {
        return Risk::Ask(format!("Open \"{}\"", crate::win_mcp::clean_text(&e.name, 60)));
    }
    // A mail or a file is named by its content: only a short name reads as a verb.
    if is_content(e.kind) && e.name.split_whitespace().count() > 4 {
        return Risk::Free;
    }
    if e.name.trim().is_empty() && !is_content(e.kind) {
        return match named(&e.auto_id) {
            Risk::Free => Risk::Ask("Press a button that has no name".into()),
            r => r,
        };
    }
    named(&e.name).max_by_rank(named(&e.auto_id))
}

impl Risk {
    pub fn max_by_rank(self, o: Risk) -> Risk {
        if o.rank() > self.rank() {
            o
        } else {
            self
        }
    }
}

/// A box where Enter searches or goes somewhere, and sends nothing.
fn searches(field: &str) -> bool {
    has(&words(field), &["search", "address", "find", "filter", "url"])
}

/// Enter, given where typing goes: a new line in an editor, a search in a search box, otherwise it
/// may send or submit.
pub fn enter(exe: &str, field: Option<&str>) -> Risk {
    if EDITORS.contains(&exe) || field.is_some_and(searches) {
        return Risk::Free;
    }
    Risk::Ask("Send or submit with Enter".into())
}

pub fn key(c: &Chord, exe: &str, field: Option<&str>) -> Risk {
    let ask = || Risk::Ask(format!("Press {}", c.words()));
    let letter = (0x41..=0x5A).contains(&c.vk);
    match c.vk {
        keys::ENTER if c.ctrl || c.alt => ask(),
        keys::ENTER => enter(exe, field),
        keys::DELETE => ask(),
        // Menu letters run whatever the menu says (Alt+S sends in Outlook).
        _ if c.alt && letter => ask(),
        // Close, quit; bin a file in File Explorer.
        _ if c.ctrl && matches!(c.vk, 0x57 | 0x51 | 0x73) => ask(),
        _ if c.ctrl && c.vk == 0x44 && exe == "explorer.exe" => ask(),
        _ => Risk::Free,
    }
}

/// Typing this text. `field` is where it goes, when known.
pub fn text(t: &str, exe: &str, field: Option<&str>) -> Risk {
    if crate::control::browser::looks_like_card(t.trim()) {
        return Risk::Never("Lens never types card numbers.".into());
    }
    if field.is_some_and(secret) {
        return Risk::Never("Lens never types passwords, codes or keys.".into());
    }
    // The terminal inside an editor.
    if field.is_some_and(|f| has(&words(f), &["terminal", "console"])) {
        return Risk::Ask("Type into a terminal".into());
    }
    if t.contains(['\n', '\r']) {
        return enter(exe, None);
    }
    Risk::Free
}

/// A field that asks for something secret, by its name.
pub fn secret(field: &str) -> bool {
    has(
        &words(field),
        &[
            "password", "passcode", "passphrase", "pin", "cvv", "cvc", "security code", "card number", "verification code", "one time code", "one time password", "otp",
            "2fa code", "authentication code", "iban", "recovery phrase", "seed phrase", "secret key", "private key", "api key", "access token", "passwort", "contraseña", "senha",
            "mot de passe",
        ],
    )
}
