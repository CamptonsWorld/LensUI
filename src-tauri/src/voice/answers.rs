//! Instant answers (docs/plans/lens-voice.md §5.5): sorts a spoken or typed question into the
//! quickest source that can answer it. Pure and fast; the lookups themselves live in `lookup.rs`.
//!
//! Sums and units never reach this: the shared intent grammar answers them first (`calculate`).
//! File search keeps "search for …" and "find …"; web search needs "google", "look up" or
//! "search the web/online".

use serde::Serialize;

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Route {
    /// A word's meaning, spelling or synonyms (Wiktionary).
    Define { word: String, want: Want },
    /// "What is / who was …" (Wikipedia's page summary).
    Summary { topic: String },
    /// "Google …", "look up …" (DuckDuckGo's results page).
    Search { query: String },
    /// "What's the weather (in …)" (Open-Meteo). An empty place means "here" (the PC's time zone).
    Weather { place: String },
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Want {
    Meaning,
    Spelling,
    Synonyms,
}

impl Route {
    /// The host this route sends the question to, named on the card and in the "ask first" line.
    pub fn host(&self) -> &'static str {
        match self {
            Route::Define { .. } => "en.wiktionary.org",
            Route::Summary { .. } => "en.wikipedia.org",
            Route::Search { .. } => "html.duckduckgo.com",
            Route::Weather { .. } => "api.open-meteo.com",
        }
    }

    /// The site's name as a person knows it, for the "ask first" card.
    pub fn site(&self) -> &'static str {
        match self {
            Route::Define { want: Want::Synonyms, .. } => "Datamuse",
            Route::Define { .. } => "Wiktionary",
            Route::Summary { .. } => "Wikipedia",
            Route::Search { .. } => "DuckDuckGo",
            Route::Weather { .. } => "Open-Meteo",
        }
    }

    /// Spelling needs no lookup at all.
    pub fn needs_web(&self) -> bool {
        !matches!(self, Route::Define { want: Want::Spelling, .. })
    }

    /// What the result chip says while the answer is fetched, and what an "ask first" card asks.
    pub fn label(&self) -> String {
        match self {
            Route::Define { word, want: Want::Meaning } => format!("Define · {word}"),
            Route::Define { word, want: Want::Spelling } => format!("Spell · {word}"),
            Route::Define { word, want: Want::Synonyms } => format!("Synonyms · {word}"),
            Route::Summary { topic } => format!("About · {topic}"),
            Route::Search { query } => format!("Search · {query}"),
            Route::Weather { place } if place.is_empty() => "Weather".to_string(),
            Route::Weather { place } => format!("Weather · {place}"),
        }
    }
}

const MAX_TERM: usize = 120;

fn strip<'a>(t: &'a str, prefixes: &[&str]) -> Option<&'a str> {
    prefixes.iter().find_map(|p| t.strip_prefix(p)).map(str::trim).filter(|r| !r.is_empty())
}

fn strip_suffix<'a>(t: &'a str, suffixes: &[&str]) -> Option<&'a str> {
    suffixes.iter().find_map(|s| t.strip_suffix(s)).map(str::trim).filter(|r| !r.is_empty())
}

/// Tidies a term: no quotes, articles or trailing filler, at most a sensible length.
fn term(s: &str) -> Option<String> {
    let mut t = s.trim().trim_matches(|c: char| c == '"' || c == '\'' || c == '“' || c == '”' || c == '?' || c == '.' || c == '!').trim().to_string();
    for tail in [" for me", " please", " on the web", " online", " on google", " on wikipedia", " mean", " means"] {
        if let Some(r) = t.strip_suffix(tail) {
            t = r.trim().to_string();
        }
    }
    for article in ["the word ", "a ", "an ", "the "] {
        if let Some(r) = t.strip_prefix(article) {
            if !r.is_empty() {
                t = r.trim().to_string();
            }
        }
    }
    let t: String = t.chars().filter(|c| !c.is_control()).take(MAX_TERM).collect();
    let t = t.trim().to_string();
    (!t.is_empty()).then_some(t)
}

/// One word or a short hyphenated phrase: what a dictionary can answer.
fn wordish(t: &str) -> bool {
    let words = t.split_whitespace().count();
    (1..=3).contains(&words) && t.chars().all(|c| c.is_alphabetic() || c == ' ' || c == '-' || c == '\'')
}

/// The unambiguous lookup forms: safe to claim before the command grammar sees the words.
/// `t` is normalised (lower case, no polite words, no end punctuation).
pub fn explicit(t: &str) -> Option<Route> {
    // Spelling and synonyms
    if let Some(w) = strip(t, &["how do you spell ", "how do i spell ", "how to spell ", "spell "]).and_then(term) {
        if wordish(&w) && w.split_whitespace().count() == 1 && !t.starts_with("spell check") {
            return Some(Route::Define { word: w, want: Want::Spelling });
        }
    }
    if let Some(w) = strip(t, &["synonyms for ", "synonym for ", "synonyms of ", "another word for ", "other words for ", "a word for "]).and_then(term) {
        if wordish(&w) {
            return Some(Route::Define { word: w, want: Want::Synonyms });
        }
    }
    // Meaning
    if let Some(w) = strip(t, &["define ", "definition of ", "meaning of ", "dictionary ", "what's the meaning of ", "what is the meaning of ", "what's the definition of ", "what is the definition of "]).and_then(term) {
        if wordish(&w) {
            return Some(Route::Define { word: w, want: Want::Meaning });
        }
    }
    if let Some(rest) = strip(t, &["what does ", "what do "]) {
        if let Some(w) = strip_suffix(rest, &[" mean", " means", " stand for"]).and_then(term) {
            if wordish(&w) {
                return Some(Route::Define { word: w, want: Want::Meaning });
            }
        }
    }
    // Web search
    if let Some(q) = strip(t, &["google ", "search google for ", "search the web for ", "search online for ", "search the internet for ", "web search ", "look up ", "lookup "]).and_then(term) {
        return Some(Route::Search { query: q });
    }
    // Weather
    if let Some(w) = weather(t) {
        return Some(w);
    }
    None
}

fn weather(t: &str) -> Option<Route> {
    let t = t.replace("what's", "what is").replace("how's", "how is");
    let bare = ["weather", "the weather", "what is the weather", "how is the weather", "what is the weather like", "how is the weather today", "what is the weather today", "weather today", "is it going to rain", "will it rain today", "forecast", "the forecast", "what is the forecast"];
    if bare.contains(&t.as_str()) {
        return Some(Route::Weather { place: String::new() });
    }
    for p in ["what is the weather like in ", "what is the weather in ", "how is the weather in ", "weather in ", "weather for ", "forecast for ", "forecast in ", "the weather in "] {
        if let Some(place) = t.strip_prefix(p) {
            let place = place.trim_end_matches(" today").trim_end_matches(" right now").trim();
            if !place.is_empty() && place.split_whitespace().count() <= 4 {
                return Some(Route::Weather { place: title_case(place) });
            }
        }
    }
    None
}

fn title_case(s: &str) -> String {
    s.split_whitespace()
        .map(|w| {
            let mut c = w.chars();
            c.next().map(|f| f.to_uppercase().collect::<String>() + c.as_str()).unwrap_or_default()
        })
        .collect::<Vec<_>>()
        .join(" ")
}

/// Every lookup form, including "what is / who was …". Used when a question reached the ask
/// fallback (the command grammar found nothing): if the question is a plain "what is X", a
/// one-call summary beats a model. Anything else returns None and goes to the person's model.
pub fn route(question: &str) -> Option<Route> {
    let r = route_lower(question)?;
    // Matching runs on lower case; names keep the casing the person (or the recogniser) used.
    let cased = |s: &str| recase(question, s);
    Some(match r {
        Route::Summary { topic } => {
            let topic = cased(&topic);
            if topic.split_whitespace().count() == 1 && topic.chars().all(|c| !c.is_uppercase()) && question.to_lowercase().contains(&format!("what is {topic}")) {
                Route::Define { word: topic, want: Want::Meaning }
            } else {
                Route::Summary { topic }
            }
        }
        other => other,
    })
}

/// The same words as they appear in `original` (case-insensitive find), else `lower` unchanged.
fn recase(original: &str, lower: &str) -> String {
    let o: Vec<char> = original.chars().collect();
    let l: Vec<char> = lower.chars().collect();
    if l.is_empty() || l.len() > o.len() {
        return lower.to_string();
    }
    for start in 0..=o.len() - l.len() {
        if o[start..start + l.len()].iter().zip(&l).all(|(a, b)| a.to_lowercase().eq(b.to_lowercase())) {
            return o[start..start + l.len()].iter().collect();
        }
    }
    lower.to_string()
}

fn route_lower(question: &str) -> Option<Route> {
    let t = crate::ai::intent::normalize(question);
    if let Some(r) = explicit(&t) {
        return Some(r);
    }
    let t = t.replace("what's", "what is").replace("who's", "who is").replace("whats ", "what is ");
    // "What is X" / "who was X" / "tell me about X": short, factual, one topic.
    let topic = strip(
        &t,
        &[
            "what is a ", "what is an ", "what is the ", "what is ", "what are ", "who is ", "who was ", "who were ", "who are ", "what was ",
            "tell me about ", "give me a summary of ", "summary of ", "summarise ", "summarize ", "explain what ", "what's ",
        ],
    )?;
    let topic = topic.strip_suffix(" is").or_else(|| topic.strip_suffix(" was")).unwrap_or(topic);
    let topic = term(topic)?;
    // Too long, or really a request ("what is the best way to…", "who is calling") → the model.
    let words = topic.split_whitespace().count();
    let opinion = ["best ", "worst ", "difference between", "better ", "my ", "your ", "this ", "that ", "it ", "going on", "happening", "time", "date", "today", "the weather"];
    if words > 6 || opinion.iter().any(|o| topic.starts_with(o) || topic.contains(o)) {
        return None;
    }
    Some(Route::Summary { topic })
}

/// Spelling needs nothing but the word: "N-E-C-E-S-S-A-R-Y".
pub fn spell_out(word: &str) -> String {
    word.chars()
        .filter(|c| c.is_alphabetic())
        .map(|c| c.to_uppercase().collect::<String>())
        .collect::<Vec<_>>()
        .join("-")
}

#[cfg(test)]
mod tests {
    use super::*;

    fn r(q: &str) -> Option<Route> {
        route(q)
    }
    fn define(w: &str) -> Option<Route> {
        Some(Route::Define { word: w.into(), want: Want::Meaning })
    }
    fn summary(t: &str) -> Option<Route> {
        Some(Route::Summary { topic: t.into() })
    }

    #[test]
    fn the_phrase_table() {
        let table: Vec<(&str, Option<Route>)> = vec![
            ("define ephemeral", define("ephemeral")),
            ("Define ephemeral.", define("ephemeral")),
            ("what does ubiquitous mean", define("ubiquitous")),
            ("what's the meaning of serendipity?", define("serendipity")),
            ("meaning of the word sonder", define("sonder")),
            ("what is ephemeral", define("ephemeral")),
            ("how do you spell necessary", Some(Route::Define { word: "necessary".into(), want: Want::Spelling })),
            ("synonym for quick", Some(Route::Define { word: "quick".into(), want: Want::Synonyms })),
            ("another word for happy", Some(Route::Define { word: "happy".into(), want: Want::Synonyms })),
            ("what's a monad", summary("monad")),
            ("what is a monad?", summary("monad")),
            ("who was Ada Lovelace", summary("Ada Lovelace")),
            ("who is Ada Lovelace", summary("Ada Lovelace")),
            ("tell me about the Roman Empire", summary("Roman Empire")),
            ("what is quantum entanglement", summary("quantum entanglement")),
            ("what is Rust", summary("Rust")),
            ("google flights to Lisbon", Some(Route::Search { query: "flights to lisbon".into() })),
            ("look up tauri window transparency", Some(Route::Search { query: "tauri window transparency".into() })),
            ("search the web for best pizza near me", Some(Route::Search { query: "best pizza near me".into() })),
            ("what's the weather", Some(Route::Weather { place: String::new() })),
            ("weather in new york", Some(Route::Weather { place: "New York".into() })),
            ("what's the weather like in Paris today", Some(Route::Weather { place: "Paris".into() })),
            // To the model, not a lookup
            ("what is the best way to learn piano", None),
            ("what is the difference between TCP and UDP", None),
            ("what is going on with my computer", None),
            ("what time is it", None),
            ("why is the sky blue", None),
            ("how do I make pancakes", None),
            ("write me a poem about autumn", None),
        ];
        let mut bad = Vec::new();
        for (q, want) in &table {
            let got = r(q);
            if &got != want {
                bad.push(format!("{q:?}: got {got:?}, want {want:?}"));
            }
        }
        assert!(bad.is_empty(), "{} of {} wrong:\n{}", bad.len(), table.len(), bad.join("\n"));
    }

    #[test]
    fn explicit_forms_never_steal_commands() {
        // These belong to the command grammar (file search, apps, settings).
        for t in ["search for tax return", "find budget", "open google chrome", "dark mode", "what's 12 times 7", "spell check on", "look", "google"] {
            assert_eq!(explicit(&crate::ai::intent::normalize(t)), None, "{t}");
        }
    }

    #[test]
    fn hosts_and_spelling() {
        assert_eq!(spell_out("necessary"), "N-E-C-E-S-S-A-R-Y");
        assert!(!Route::Define { word: "x".into(), want: Want::Spelling }.needs_web());
        assert_eq!(Route::Summary { topic: "x".into() }.host(), "en.wikipedia.org");
        assert_eq!(Route::Weather { place: String::new() }.label(), "Weather");
        assert_eq!(Route::Summary { topic: "x".into() }.site(), "Wikipedia");
        assert_eq!(Route::Define { word: "x".into(), want: Want::Synonyms }.site(), "Datamuse");
    }

    #[test]
    fn terms_are_capped_and_clean() {
        let long = format!("define {}", "a".repeat(500));
        // Not a word a dictionary can answer, so not claimed.
        assert_eq!(explicit(&long), Some(Route::Define { word: "a".repeat(MAX_TERM), want: Want::Meaning }));
        assert_eq!(term("\"ephemeral\"?"), Some("ephemeral".into()));
        assert_eq!(term("   "), None);
    }
}
