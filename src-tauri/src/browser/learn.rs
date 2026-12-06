//! Settings › Languages in Lens Browser: learning a language while you browse, and translating
//! pages (docs/plans/language-learning.md). The settings sit inside the browser prefs as `learn`;
//! the page side is `learn_logic.js` and `learn_page.js`, handed these settings with the "menu" op
//! (`host::menu_op`), and with them the starter words of the language being learnt.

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
pub const NEVER_CAP: usize = 100;

/// The key the page agent wants with language learning's settings, replies and actions
/// (`page_agent.js` `LEARN_KEY`), so a page calling the agent itself can't turn translation on or
/// answer for Lens. Made new each time Lens starts and only ever written into the tab script.
pub fn page_key() -> &'static str {
    use std::hash::{BuildHasher, Hasher};
    static KEY: std::sync::OnceLock<String> = std::sync::OnceLock::new();
    KEY.get_or_init(|| {
        // Each RandomState is seeded by the system's random source.
        let part = || std::collections::hash_map::RandomState::new().build_hasher().finish();
        format!("{:016x}{:016x}", part(), part())
    })
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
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
    /// Languages never offered for translation: any language a page can be in, not only the ones
    /// Lens teaches.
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

/// A bare language code as pages declare it: "fr", "ru", "fil".
fn valid_lang(s: &str) -> bool {
    (2..=3).contains(&s.len()) && s.chars().all(|c| c.is_ascii_lowercase())
}

/// The starter word list, as written (tools/learn/glossary.json). Pages never get all of it.
const GLOSSARY: &str = include_str!("../../../tools/learn/glossary.json");

/// The words a page needs for one language at one level, in the shape `learn_logic.js` reads
/// (`{ langs: [lang], guard: [..], words: { english: [tier, translation] } }`): about 4 KB
/// instead of every language on every page. Words spelled the same in both languages are left
/// out (they never switch). `Null` for a language the list doesn't have.
pub fn page_words(lang: &str, level: u8) -> Value {
    static ALL: std::sync::OnceLock<Value> = std::sync::OnceLock::new();
    let all = ALL.get_or_init(|| serde_json::from_str(GLOSSARY).unwrap_or(Value::Null));
    let Some(col) = all["langs"].as_array().and_then(|l| l.iter().position(|x| x.as_str() == Some(lang))) else {
        return Value::Null;
    };
    let mut words = serde_json::Map::new();
    for tier in 1..=level.clamp(1, 3) {
        let Some(rows) = all["words"][tier.to_string()].as_object() else { continue };
        for (en, row) in rows {
            match row[col].as_str() {
                Some(tr) if !tr.is_empty() && tr.to_lowercase() != *en => {
                    words.insert(en.clone(), json!([tier, tr]));
                }
                _ => {}
            }
        }
    }
    let guard: Vec<&Value> = all["guard"].as_array().map(|g| g.iter().filter(|w| w.as_str().is_some_and(|w| words.contains_key(w))).collect()).unwrap_or_default();
    json!({ "langs": [lang], "guard": guard, "words": words })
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
            .map(|s| s.trim().to_ascii_lowercase().trim_start_matches("www.").to_string())
            .filter(|s| valid_host(s) && seen.insert(s.clone()))
            .take(SITES_CAP)
            .collect();
        let mut seen = std::collections::HashSet::new();
        self.never_langs.retain(|l| valid_lang(l) && seen.insert(l.clone()));
        self.never_langs.truncate(NEVER_CAP);
        let mut seen = std::collections::HashSet::new();
        self.known.retain(|k| k.len() <= 80 && k.split_once(':').is_some_and(|(l, w)| LEARN_LANGS.contains(&l) && !w.is_empty()) && seen.insert(k.clone()));
        if self.known.len() > KNOWN_CAP {
            let drop = self.known.len() - KNOWN_CAP;
            self.known.drain(..drop);
        }
        let mut seen = std::collections::HashSet::new();
        self.saved.retain(|w| !w.word.is_empty() && w.word.len() <= 80 && !w.tr.is_empty() && w.tr.len() <= 120 && LEARN_LANGS.contains(&w.lang.as_str()) && w.url.len() <= 2048 && seen.insert(format!("{}:{}", w.lang, w.word)));
        if self.saved.len() > SAVED_CAP {
            let drop = self.saved.len() - SAVED_CAP;
            self.saved.drain(..drop);
        }
    }
}

/// What the page script gets: the settings, whether Lens Magic can translate, and the accent for
/// the underline. Every tab gets this on every settings change, so the word lists are cut to what
/// a page can use: only the language being learnt, only while learning is on, and never the pages
/// words were saved from. The starter words for that language and level come along the same way
/// (`words`), so no page carries the whole list.
pub fn page_settings(p: &LearnPrefs, magic: bool, accent: Option<&str>) -> Value {
    let saved: Vec<Value> = p.saved.iter().filter(|w| p.on && w.lang == p.lang).map(|w| json!({ "word": w.word, "lang": w.lang })).collect();
    let known: Vec<&String> = p.known.iter().filter(|k| p.on && k.split_once(':').is_some_and(|(l, _)| l == p.lang)).collect();
    json!({
        "on": p.on,
        "lang": p.lang,
        "level": p.level,
        "density": p.density,
        "look": p.look,
        "speak": p.speak,
        "skipSites": p.skip_sites,
        "known": known,
        "words": if p.on { page_words(&p.lang, p.level) } else { Value::Null },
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
            known: vec!["es:water".into(), "es:water".into(), "nocolon".into(), "xx:water".into(), "es:".into()],
            saved: vec![
                SavedWord { word: "book".into(), tr: "libro".into(), lang: "es".into(), ..Default::default() },
                SavedWord { word: "book".into(), tr: "libro".into(), lang: "es".into(), ..Default::default() },
                SavedWord { word: "book".into(), tr: "livre".into(), lang: "klingon".into(), ..Default::default() },
                SavedWord::default(),
            ],
            never_langs: vec!["fr".into(), "ru".into(), "fr".into(), "English".into(), "x1".into()],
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
        // A page can be in any language, so "never" keeps codes outside the ones Lens teaches.
        assert_eq!(p.never_langs, vec!["fr".to_string(), "ru".to_string()]);
    }

    #[test]
    fn pages_get_only_the_words_of_the_language_being_learnt() {
        let p = LearnPrefs {
            on: true,
            lang: "es".into(),
            known: vec!["es:water".into(), "fr:water".into()],
            saved: vec![
                SavedWord { word: "book".into(), tr: "libro".into(), lang: "es".into(), ..Default::default() },
                SavedWord { word: "book".into(), tr: "livre".into(), lang: "fr".into(), ..Default::default() },
            ],
            ..Default::default()
        };
        let v = page_settings(&p, false, None);
        assert_eq!(v["known"], json!(["es:water"]));
        assert_eq!(v["saved"], json!([{ "word": "book", "lang": "es" }]));
        let off = page_settings(&LearnPrefs { on: false, ..p }, false, None);
        assert_eq!(off["known"], json!([]));
        assert_eq!(off["saved"], json!([]));
    }

    #[test]
    fn pages_get_the_starter_words_of_one_language_and_level() {
        let one = page_words("es", 1);
        assert_eq!(one["langs"], json!(["es"]));
        assert_eq!(one["words"]["water"], json!([1, "agua"]));
        assert!(one["words"].get("garden").is_none(), "an everyday word waits for its level");
        assert_eq!(page_words("es", 2)["words"]["garden"], json!([2, "jard\u{ed}n"]));
        // Spelled the same in Dutch: never switches, so never sent.
        assert!(page_words("nl", 3)["words"].get("water").is_none());
        // Verbs-too words come along only when the word itself does.
        assert!(one["guard"].as_array().unwrap().contains(&json!("book")));
        assert!(!one["guard"].as_array().unwrap().contains(&json!("train")));
        assert_eq!(page_words("xx", 1), Value::Null);
        let all = page_words("ja", 3);
        assert!(all["words"].as_object().unwrap().len() >= 120);
        assert!(all.to_string().len() < 8_000, "one language stays small: {}", all.to_string().len());
        // Off: no words at all.
        assert_eq!(page_settings(&LearnPrefs::default(), false, None)["words"], Value::Null);
        assert_eq!(page_settings(&LearnPrefs { on: true, ..Default::default() }, false, None)["words"]["words"]["water"], json!([1, "agua"]));
    }

    #[test]
    fn the_page_key_is_long_and_stays_the_same_while_lens_runs() {
        let k = page_key();
        assert_eq!(k.len(), 32);
        assert!(k.chars().all(|c| c.is_ascii_hexdigit()));
        assert_eq!(k, page_key());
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
