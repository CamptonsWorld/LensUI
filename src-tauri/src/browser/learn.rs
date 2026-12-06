//! Settings › Languages in Lens Browser: learning a language while you browse, and translating
//! pages (docs/plans/language-learning.md). The settings sit inside the browser prefs as `learn`;
//! the page side is `learn_logic.js`, `learn_words.js` and `learn_page.js`, handed these settings
//! with the "menu" op (`host::menu_op`).

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

/// Languages the starter word list and the pickers know (learn_logic.js `LANGS`, minus English).
pub const LEARN_LANGS: [&str; 11] = ["es", "fr", "de", "it", "pt", "nl", "pl", "tr", "ja", "ko", "zh"];
/// Languages a page can be translated into.
pub const TO_LANGS: [&str; 12] = ["en", "es", "fr", "de", "it", "pt", "nl", "pl", "tr", "ja", "ko", "zh"];
pub const DENSITY: [&str; 3] = ["few", "some", "lots"];
pub const LOOKS: [&str; 3] = ["underline", "tint", "plain"];
/// Whole pages in another language: leave them, offer, or always translate.
pub const TRANSLATE: [&str; 3] = ["off", "offer", "always"];
pub const LAYOUTS: [&str; 2] = ["replace", "side"];
/// Who translates: on this PC first then Lens Magic, this PC only, or Lens Magic only.
pub const ENGINES: [&str; 3] = ["auto", "device", "magic"];
pub const SAVED_CAP: usize = 2000;
pub const KNOWN_CAP: usize = 5000;
pub const SITES_CAP: usize = 200;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct SavedWord {
    /// The English word, lower case.
    pub word: String,
    /// How it reads in the language being learnt.
    pub tr: String,
    pub lang: String,
    /// The page it was saved from.
    pub url: String,
    pub at: u64,
}

impl Default for SavedWord {
    fn default() -> Self {
        Self { word: String::new(), tr: String::new(), lang: String::new(), url: String::new(), at: 0 }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct LearnPrefs {
    /// Learn words while you browse.
    pub on: bool,
    /// The language being learnt.
    pub lang: String,
    /// 1 first words, 2 everyday, 3 stretch.
    pub level: u8,
    pub density: String,
    /// How a swapped word is marked: dotted underline, a tint, or nothing.
    pub look: String,
    /// Show "Hear it" in the card when Windows has a voice for the language.
    pub speak: bool,
    /// Sites where nothing swaps or translates.
    pub skip_sites: Vec<String>,
    /// "lang:word" pairs marked "I know it": they stop swapping.
    pub known: Vec<String>,
    pub saved: Vec<SavedWord>,
    pub translate: String,
    /// The language pages are translated into ("" = the Windows language).
    pub to: String,
    pub layout: String,
    /// Languages never offered for translation.
    pub never_langs: Vec<String>,
    pub engine: String,
}

impl Default for LearnPrefs {
    fn default() -> Self {
        Self {
            on: false,
            lang: "es".into(),
            level: 1,
            density: "some".into(),
            look: "underline".into(),
            speak: true,
            skip_sites: vec![],
            known: vec![],
            saved: vec![],
            translate: "offer".into(),
            to: String::new(),
            layout: "replace".into(),
            never_langs: vec![],
            engine: "auto".into(),
        }
    }
}

fn valid_host(s: &str) -> bool {
    !s.is_empty() && s.len() <= 253 && s.chars().all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-') && s.contains('.')
}

impl LearnPrefs {
    /// Puts anything an older or hand-edited file got wrong back in range.
    pub fn repair(&mut self) {
        let d = LearnPrefs::default();
        if !LEARN_LANGS.contains(&self.lang.as_str()) {
            self.lang = d.lang;
        }
        self.level = self.level.clamp(1, 3);
        if !DENSITY.contains(&self.density.as_str()) {
            self.density = d.density;
        }
        if !LOOKS.contains(&self.look.as_str()) {
            self.look = d.look;
        }
        if !TRANSLATE.contains(&self.translate.as_str()) {
            self.translate = d.translate;
        }
        if !self.to.is_empty() && !TO_LANGS.contains(&self.to.as_str()) {
            self.to = String::new();
        }
        if !LAYOUTS.contains(&self.layout.as_str()) {
            self.layout = d.layout;
        }
        if !ENGINES.contains(&self.engine.as_str()) {
            self.engine = d.engine;
        }
        let mut seen = std::collections::HashSet::new();
        self.skip_sites = std::mem::take(&mut self.skip_sites)
            .into_iter()
            .map(|s| s.trim().trim_start_matches("www.").to_ascii_lowercase())
            .filter(|s| valid_host(s) && seen.insert(s.clone()))
            .take(SITES_CAP)
            .collect();
        self.never_langs.retain(|l| TO_LANGS.contains(&l.as_str()));
        self.never_langs.dedup();
        let mut seen = std::collections::HashSet::new();
        self.known.retain(|k| k.len() <= 80 && k.contains(':') && seen.insert(k.clone()));
        if self.known.len() > KNOWN_CAP {
            let drop = self.known.len() - KNOWN_CAP;
            self.known.drain(..drop);
        }
        let mut seen = std::collections::HashSet::new();
        self.saved.retain(|w| !w.word.is_empty() && w.word.len() <= 80 && w.tr.len() <= 120 && w.url.len() <= 2048 && seen.insert(format!("{}:{}", w.lang, w.word)));
        if self.saved.len() > SAVED_CAP {
            let drop = self.saved.len() - SAVED_CAP;
            self.saved.drain(..drop);
        }
    }
}

/// What the page script gets: the settings minus the saved list's pages (it only needs the words),
/// whether Lens Magic can translate, and the accent for the underline.
pub fn page_settings(p: &LearnPrefs, magic: bool, accent: Option<&str>) -> Value {
    let saved: Vec<Value> = p.saved.iter().map(|w| json!({ "word": w.word, "lang": w.lang })).collect();
    json!({
        "on": p.on,
        "lang": p.lang,
        "level": p.level,
        "density": p.density,
        "look": p.look,
        "speak": p.speak,
        "skipSites": p.skip_sites,
        "known": p.known,
        "saved": saved,
        "translate": p.translate,
        "to": p.to,
        "layout": p.layout,
        "neverLangs": p.never_langs,
        "engine": p.engine,
        "magic": magic,
        "accent": accent.unwrap_or(""),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn defaults_are_off_and_offer_translation() {
        let d = LearnPrefs::default();
        assert!(!d.on);
        assert_eq!(d.translate, "offer");
        assert_eq!(d.engine, "auto");
    }

    #[test]
    fn repair_puts_values_back_in_range() {
        let mut p = LearnPrefs {
            lang: "xx".into(),
            level: 9,
            density: "huge".into(),
            look: "neon".into(),
            translate: "maybe".into(),
            to: "qq".into(),
            layout: "grid".into(),
            engine: "cloud".into(),
            skip_sites: vec!["WWW.Example.com".into(), "example.com".into(), "not a host".into()],
            known: vec!["es:water".into(), "es:water".into(), "nocolon".into()],
            saved: vec![
                SavedWord { word: "book".into(), tr: "libro".into(), lang: "es".into(), ..Default::default() },
                SavedWord { word: "book".into(), tr: "libro".into(), lang: "es".into(), ..Default::default() },
                SavedWord::default(),
            ],
            never_langs: vec!["fr".into(), "zz".into()],
            ..Default::default()
        };
        p.repair();
        assert_eq!(p.lang, "es");
        assert_eq!(p.level, 3);
        assert_eq!(p.density, "some");
        assert_eq!(p.look, "underline");
        assert_eq!(p.translate, "offer");
        assert_eq!(p.to, "");
        assert_eq!(p.layout, "replace");
        assert_eq!(p.engine, "auto");
        assert_eq!(p.skip_sites, vec!["example.com".to_string()]);
        assert_eq!(p.known, vec!["es:water".to_string()]);
        assert_eq!(p.saved.len(), 1);
        assert_eq!(p.never_langs, vec!["fr".to_string()]);
    }

    #[test]
    fn page_settings_leave_out_saved_pages() {
        let p = LearnPrefs {
            on: true,
            saved: vec![SavedWord { word: "book".into(), tr: "libro".into(), lang: "es".into(), url: "https://secret.example/x".into(), at: 1 }],
            ..Default::default()
        };
        let v = page_settings(&p, true, Some("#8b7cf6"));
        assert_eq!(v["on"], true);
        assert_eq!(v["magic"], true);
        assert_eq!(v["accent"], "#8b7cf6");
        assert!(!v.to_string().contains("secret.example"));
    }

    #[test]
    fn old_files_load_with_defaults() {
        let p: LearnPrefs = serde_json::from_str("{\"on\":true}").unwrap();
        assert!(p.on);
        assert_eq!(p.lang, "es");
    }
}
