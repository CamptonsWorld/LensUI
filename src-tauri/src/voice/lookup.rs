//! Instant answers' lookups (docs/plans/lens-voice.md §4.4, §5.5). One request per question, to
//! one named host, only after the person asked. Every fetch goes through the approved-site path
//! (`magic_waves::widgets::fetch_checked`: https only, redirects stay on the host, no local
//! network, size and time limits, a short cache). Parsing is pure and tested here; in debug builds
//! `LENS_VOICE_ANSWER_STUB=1` answers from canned data so end-to-end tests never touch the web.

use serde::Serialize;
use serde_json::Value;

use super::answers::{spell_out, Route, Want};
use crate::magic_search::{self as ms, strip_tags, urlencode};

#[derive(Debug, Clone, Serialize, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub struct AnswerLink {
    pub title: String,
    pub url: String,
    pub site: String,
    pub snippet: String,
}

#[derive(Debug, Clone, Serialize, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub struct VoiceAnswer {
    /// "define" | "spell" | "synonyms" | "summary" | "search" | "weather"
    pub kind: String,
    /// The word, topic, query or place.
    pub title: String,
    /// Part of speech, a short description, or the place's country.
    pub subtitle: String,
    /// Senses, summary sentences, or forecast lines (at most four).
    pub lines: Vec<String>,
    /// Search results (at most three) with real addresses.
    pub links: Vec<AnswerLink>,
    /// A thumbnail address (Wikipedia); the card shows it only from that host.
    pub image: String,
    /// "Wiktionary", "Wikipedia", "DuckDuckGo", "Open-Meteo", "This PC".
    pub source: String,
    pub source_url: String,
    /// One or two sentences for reading aloud.
    pub spoken: String,
    /// Time from asking to the answer being ready.
    pub ms: u64,
    /// Answered from Lens's short cache.
    pub cached: bool,
}

pub const WIKTIONARY: &str = "en.wiktionary.org";
pub const WIKIPEDIA: &str = "en.wikipedia.org";
pub const DATAMUSE: &str = "api.datamuse.com";
pub const GEOCODE: &str = "geocoding-api.open-meteo.com";
pub const METEO: &str = "api.open-meteo.com";

/// Every host instant answers may ask, for the Voice page's list.
pub const HOSTS: [&str; 6] = [WIKTIONARY, WIKIPEDIA, ms::DDG_HOST, DATAMUSE, GEOCODE, METEO];

fn path_part(s: &str) -> String {
    urlencode(s.trim()).replace('+', "%20")
}

pub fn wiktionary_url(word: &str) -> String {
    format!("https://{WIKTIONARY}/api/rest_v1/page/definition/{}", path_part(&word.to_lowercase()))
}
pub fn summary_url(title: &str) -> String {
    format!("https://{WIKIPEDIA}/api/rest_v1/page/summary/{}?redirect=true", path_part(&title.replace(' ', "_")))
}
pub fn synonyms_url(word: &str) -> String {
    format!("https://{DATAMUSE}/words?rel_syn={}&max=8", urlencode(word))
}
pub fn geocode_url(place: &str) -> String {
    format!("https://{GEOCODE}/v1/search?name={}&count=1&format=json", urlencode(place))
}
pub fn forecast_url(lat: f64, lon: f64, fahrenheit: bool) -> String {
    format!(
        "https://{METEO}/v1/forecast?latitude={lat:.3}&longitude={lon:.3}&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=1&timezone=auto{}",
        if fahrenheit { "&temperature_unit=fahrenheit&wind_speed_unit=mph" } else { "" }
    )
}

fn first_sentences(text: &str, n: usize) -> Vec<String> {
    let mut out = Vec::new();
    let mut cur = String::new();
    let chars: Vec<char> = text.chars().collect();
    for (i, c) in chars.iter().enumerate() {
        cur.push(*c);
        let next_space = chars.get(i + 1).map(|n| n.is_whitespace()).unwrap_or(true);
        let after = chars.get(i + 2).copied().unwrap_or(' ');
        // A full stop followed by a space and a capital (or the end) ends a sentence; "e.g. x" doesn't.
        if matches!(c, '.' | '!' | '?') && next_space && (after.is_uppercase() || i + 1 >= chars.len()) && cur.trim().len() > 12 {
            out.push(cur.trim().to_string());
            cur.clear();
            if out.len() == n {
                return out;
            }
        }
    }
    if !cur.trim().is_empty() && out.len() < n {
        out.push(cur.trim().to_string());
    }
    out
}

/// Wiktionary's definition JSON → the English senses (part of speech, up to three definitions).
pub fn parse_wiktionary(word: &str, json: &Value) -> Option<VoiceAnswer> {
    let entries = json.get("en")?.as_array()?;
    let mut lines = Vec::new();
    let mut pos = Vec::<String>::new();
    for e in entries {
        let p = e.get("partOfSpeech").and_then(|p| p.as_str()).unwrap_or("").to_lowercase();
        for d in e.get("definitions").and_then(|d| d.as_array()).into_iter().flatten() {
            let text = strip_tags(d.get("definition").and_then(|t| t.as_str()).unwrap_or(""));
            let text = text.trim();
            // Skip empty senses and pure cross-references ("Alternative form of …" keeps).
            if text.is_empty() || text.len() < 3 {
                continue;
            }
            if lines.len() < 3 {
                lines.push(if p.is_empty() { text.to_string() } else { format!("{p} · {text}") });
                if !p.is_empty() && !pos.contains(&p) {
                    pos.push(p.clone());
                }
            }
        }
    }
    if lines.is_empty() {
        return None;
    }
    let first = lines[0].split(" · ").last().unwrap_or("").to_string();
    Some(VoiceAnswer {
        kind: "define".into(),
        title: word.to_string(),
        subtitle: pos.join(", "),
        spoken: format!("{word}: {first}"),
        lines,
        source: "Wiktionary".into(),
        source_url: format!("https://{WIKTIONARY}/wiki/{}", path_part(word)),
        ..Default::default()
    })
}

/// Wikipedia's page summary → three sentences, a description and a thumbnail.
/// Disambiguation pages and empty extracts return None (the caller searches instead).
pub fn parse_summary(json: &Value) -> Option<VoiceAnswer> {
    if json.get("type").and_then(|t| t.as_str()) == Some("disambiguation") {
        return None;
    }
    let extract = json.get("extract").and_then(|e| e.as_str()).unwrap_or("").trim();
    if extract.is_empty() {
        return None;
    }
    let title = json.get("title").and_then(|t| t.as_str()).unwrap_or("").to_string();
    let lines = first_sentences(extract, 3);
    let image = json
        .pointer("/thumbnail/source")
        .and_then(|s| s.as_str())
        .filter(|s| s.starts_with("https://upload.wikimedia.org/"))
        .unwrap_or("")
        .to_string();
    let url = json.pointer("/content_urls/desktop/page").and_then(|u| u.as_str()).unwrap_or("").to_string();
    Some(VoiceAnswer {
        kind: "summary".into(),
        subtitle: json.get("description").and_then(|d| d.as_str()).unwrap_or("").to_string(),
        spoken: lines.first().cloned().unwrap_or_default(),
        title,
        lines,
        image,
        source: "Wikipedia".into(),
        source_url: if url.starts_with("https://") { url } else { String::new() },
        ..Default::default()
    })
}

pub fn parse_synonyms(word: &str, json: &Value) -> Option<VoiceAnswer> {
    let words: Vec<String> = json
        .as_array()?
        .iter()
        .filter_map(|w| w.get("word").and_then(|w| w.as_str()))
        .filter(|w| w.chars().all(|c| c.is_alphabetic() || c == ' ' || c == '-'))
        .take(8)
        .map(str::to_string)
        .collect();
    if words.is_empty() {
        return None;
    }
    Some(VoiceAnswer {
        kind: "synonyms".into(),
        title: word.to_string(),
        subtitle: "Words that mean the same".into(),
        spoken: format!("Other words for {word}: {}.", words.iter().take(4).cloned().collect::<Vec<_>>().join(", ")),
        lines: vec![words.join(", ")],
        source: "Datamuse".into(),
        source_url: format!("https://www.datamuse.com/api/"),
        ..Default::default()
    })
}

pub struct Place {
    pub name: String,
    pub country: String,
    pub country_code: String,
    pub lat: f64,
    pub lon: f64,
}

pub fn parse_geocode(json: &Value) -> Option<Place> {
    let r = json.get("results")?.as_array()?.first()?;
    Some(Place {
        name: r.get("name")?.as_str()?.to_string(),
        country: r.get("country").and_then(|c| c.as_str()).unwrap_or("").to_string(),
        country_code: r.get("country_code").and_then(|c| c.as_str()).unwrap_or("").to_uppercase(),
        lat: r.get("latitude")?.as_f64()?,
        lon: r.get("longitude")?.as_f64()?,
    })
}

/// WMO weather codes (Open-Meteo) in plain words.
pub fn weather_words(code: i64) -> &'static str {
    match code {
        0 => "Clear",
        1 => "Mostly clear",
        2 => "Partly cloudy",
        3 => "Cloudy",
        45 | 48 => "Fog",
        51 | 53 | 55 | 56 | 57 => "Drizzle",
        61 | 63 | 66 => "Rain",
        65 | 67 => "Heavy rain",
        71 | 73 | 75 | 77 => "Snow",
        80..=82 => "Showers",
        85 | 86 => "Snow showers",
        95 => "Thunderstorms",
        96 | 99 => "Thunderstorms with hail",
        _ => "Mixed",
    }
}

pub fn parse_forecast(place: &Place, json: &Value, fahrenheit: bool) -> Option<VoiceAnswer> {
    let cur = json.get("current")?;
    let t = cur.get("temperature_2m")?.as_f64()?;
    let feels = cur.get("apparent_temperature").and_then(|v| v.as_f64());
    let code = cur.get("weather_code").and_then(|v| v.as_i64()).unwrap_or(-1);
    let wind = cur.get("wind_speed_10m").and_then(|v| v.as_f64());
    let unit = if fahrenheit { "°F" } else { "°C" };
    let first = |k: &str| json.pointer(&format!("/daily/{k}/0")).and_then(|v| v.as_f64());
    let (hi, lo, rain) = (first("temperature_2m_max"), first("temperature_2m_min"), first("precipitation_probability_max"));
    let words = weather_words(code);
    let mut lines = vec![format!("{} {:.0}{unit}{}", words, t, feels.map(|f| format!(", feels like {f:.0}{unit}")).unwrap_or_default())];
    if let (Some(h), Some(l)) = (hi, lo) {
        lines.push(format!("High {h:.0}{unit}, low {l:.0}{unit}"));
    }
    if let Some(r) = rain {
        lines.push(format!("{r:.0}% chance of rain today"));
    }
    if let Some(w) = wind {
        lines.push(format!("Wind {w:.0} {}", if fahrenheit { "mph" } else { "km/h" }));
    }
    let spoken = format!(
        "In {}: {} and {:.0} degrees{}.",
        place.name,
        words.to_lowercase(),
        t,
        rain.filter(|r| *r >= 30.0).map(|r| format!(", with a {r:.0}% chance of rain")).unwrap_or_default()
    );
    Some(VoiceAnswer {
        kind: "weather".into(),
        title: place.name.clone(),
        subtitle: place.country.clone(),
        spoken,
        lines,
        source: "Open-Meteo".into(),
        source_url: "https://open-meteo.com/".into(),
        ..Default::default()
    })
}

pub fn parse_search(query: &str, html: &str) -> Option<VoiceAnswer> {
    let results = ms::parse_ddg_html(html);
    if results.is_empty() {
        return None;
    }
    let links: Vec<AnswerLink> = results
        .into_iter()
        .take(3)
        .map(|r| AnswerLink { title: r.title, url: r.url, site: r.site, snippet: r.snippet })
        .collect();
    let spoken = format!("Top result: {}, from {}.", links[0].title, links[0].site);
    Some(VoiceAnswer {
        kind: "search".into(),
        title: query.to_string(),
        subtitle: String::new(),
        spoken,
        links,
        source: "DuckDuckGo".into(),
        source_url: format!("https://duckduckgo.com/?q={}", urlencode(query)),
        ..Default::default()
    })
}

/// Spelling is answered on this PC.
pub fn spelling(word: &str) -> VoiceAnswer {
    let s = spell_out(word);
    VoiceAnswer {
        kind: "spell".into(),
        title: word.to_string(),
        subtitle: format!("{} letters", word.chars().filter(|c| c.is_alphabetic()).count()),
        spoken: format!("{word} is spelled {}.", s.replace('-', ", ")),
        lines: vec![s],
        source: "This PC".into(),
        ..Default::default()
    }
}

/// Fahrenheit for the US and a few others, Celsius everywhere else.
pub fn wants_fahrenheit(country_code: &str, units: &str) -> bool {
    match units {
        "f" => true,
        "c" => false,
        _ => matches!(country_code, "US" | "LR" | "MM" | "BS" | "BZ" | "KY" | "PW"),
    }
}

// ---------------------------------------------------------------------------------------------
// Fetching (one request, sometimes two: a summary that misses searches for the right title)
// ---------------------------------------------------------------------------------------------

fn get(url: &str, host: &str, minutes: u32) -> Result<(String, bool), String> {
    crate::magic_waves::widgets::fetch_checked(url, host, minutes).map(|f| (f.body, f.from_cache))
}

fn json(url: &str, host: &str, minutes: u32) -> Result<(Value, bool), String> {
    let (body, cached) = get(url, host, minutes)?;
    serde_json::from_str(&body).map(|v| (v, cached)).map_err(|_| "Lens couldn't read that answer. Try again.".to_string())
}

const WEEK: u32 = 60 * 24 * 7;

/// Answers `route`. `units` is "auto" | "c" | "f"; `home` is the place used for "the weather".
pub fn answer(route: &Route, units: &str, home: &str) -> Result<VoiceAnswer, String> {
    let started = std::time::Instant::now();
    #[cfg(debug_assertions)]
    if std::env::var("LENS_VOICE_ANSWER_STUB").ok().as_deref() == Some("1") {
        let mut a = stub(route);
        a.ms = started.elapsed().as_millis() as u64;
        return Ok(a);
    }
    let mut a = match route {
        Route::Define { word, want: Want::Spelling } => spelling(word),
        Route::Define { word, want: Want::Synonyms } => {
            let (v, cached) = json(&synonyms_url(word), DATAMUSE, WEEK)?;
            let mut a = parse_synonyms(word, &v).ok_or_else(|| format!("Couldn't find other words for “{word}”."))?;
            a.cached = cached;
            a
        }
        Route::Define { word, want: Want::Meaning } => match json(&wiktionary_url(word), WIKTIONARY, WEEK) {
            Ok((v, cached)) => {
                let mut a = parse_wiktionary(word, &v).ok_or_else(|| format!("Wiktionary has no English entry for \"{word}\"."))?;
                a.cached = cached;
                a
            }
            // Not a dictionary word ("what is kubernetes" read as a word): try the encyclopedia.
            Err(_) => return answer(&Route::Summary { topic: word.clone() }, units, home),
        },
        Route::Summary { topic } => summary(topic)?,
        Route::Search { query } => {
            let (html, cached) = get(&ms::ddg_url(query), ms::DDG_HOST, 30)?;
            let mut a = parse_search(query, &html).ok_or_else(|| format!("No results for “{query}”."))?;
            a.cached = cached;
            a
        }
        Route::Weather { place } => {
            let where_ = if place.is_empty() { home.trim() } else { place.as_str() };
            if where_.is_empty() {
                return Err("Say a city, like “weather in Paris”, or set your city in Settings › Voice.".into());
            }
            let (g, _) = json(&geocode_url(where_), GEOCODE, WEEK)?;
            let p = parse_geocode(&g).ok_or_else(|| format!("Lens couldn't find a place called “{where_}”."))?;
            let f = wants_fahrenheit(&p.country_code, units);
            let (v, cached) = json(&forecast_url(p.lat, p.lon, f), METEO, 10)?;
            let mut a = parse_forecast(&p, &v, f).ok_or_else(|| format!("Couldn't get a forecast for “{}”. Try again.", p.name))?;
            a.cached = cached;
            a
        }
    };
    a.ms = started.elapsed().as_millis() as u64;
    Ok(a)
}

fn summary(topic: &str) -> Result<VoiceAnswer, String> {
    if let Ok((v, cached)) = json(&summary_url(topic), WIKIPEDIA, WEEK) {
        if let Some(mut a) = parse_summary(&v) {
            a.cached = cached;
            return Ok(a);
        }
    }
    // The exact title missed (or was a disambiguation page): take the top search hit's title.
    let (v, _) = json(&ms::wiki_url(topic), WIKIPEDIA, WEEK)?;
    let key = v.pointer("/pages/0/key").and_then(|k| k.as_str()).ok_or_else(|| format!("Wikipedia has nothing on \"{topic}\"."))?.to_string();
    let (v, cached) = json(&summary_url(&key), WIKIPEDIA, WEEK)?;
    let mut a = parse_summary(&v).ok_or_else(|| format!("Wikipedia has no short summary of \"{topic}\"."))?;
    a.cached = cached;
    Ok(a)
}

#[cfg(debug_assertions)]
fn stub(route: &Route) -> VoiceAnswer {
    match route {
        Route::Define { word, want: Want::Spelling } => spelling(word),
        Route::Define { word, .. } => VoiceAnswer {
            kind: "define".into(),
            title: word.clone(),
            subtitle: "adjective".into(),
            lines: vec!["adjective · Lasting for a short time.".into(), "adjective · For tests.".into()],
            source: "Wiktionary".into(),
            spoken: format!("{word}: lasting for a short time."),
            ..Default::default()
        },
        Route::Summary { topic } => VoiceAnswer {
            kind: "summary".into(),
            title: topic.clone(),
            subtitle: "A test topic".into(),
            lines: vec![format!("{topic} is a topic used in tests."), "It has a second sentence.".into()],
            source: "Wikipedia".into(),
            spoken: format!("{topic} is a topic used in tests."),
            ..Default::default()
        },
        Route::Search { query } => VoiceAnswer {
            kind: "search".into(),
            title: query.clone(),
            links: vec![AnswerLink { title: format!("{query} overview"), url: "https://example.com/".into(), site: "example.com".into(), snippet: "For tests.".into() }],
            source: "DuckDuckGo".into(),
            spoken: format!("Top result: {query} overview."),
            ..Default::default()
        },
        Route::Weather { place } => VoiceAnswer {
            kind: "weather".into(),
            title: if place.is_empty() { "Home".into() } else { place.clone() },
            lines: vec!["Clear 21°C".into(), "High 24°C, low 15°C".into()],
            source: "Open-Meteo".into(),
            spoken: "Clear and 21 degrees.".into(),
            ..Default::default()
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn wiktionary_senses() {
        let v = json!({ "en": [
            { "partOfSpeech": "Adjective", "language": "English", "definitions": [
                { "definition": "Lasting for a <a href=\"/wiki/short\">short</a> period of time." },
                { "definition": "" },
                { "definition": "(<i>entomology</i>) Existing for only one day." } ] },
            { "partOfSpeech": "Noun", "definitions": [ { "definition": "Something which lasts a short time." }, { "definition": "A fourth sense." } ] }
        ]});
        let a = parse_wiktionary("ephemeral", &v).unwrap();
        assert_eq!(a.lines.len(), 3);
        assert_eq!(a.lines[0], "adjective · Lasting for a short period of time.");
        assert_eq!(a.subtitle, "adjective, noun");
        assert_eq!(a.spoken, "ephemeral: Lasting for a short period of time.");
        assert!(parse_wiktionary("x", &json!({ "fr": [] })).is_none());
    }

    #[test]
    fn summary_sentences_and_disambiguation() {
        let v = json!({ "type": "standard", "title": "Monad (functional programming)", "description": "Design pattern",
            "extract": "In functional programming, a monad is a structure that combines program fragments. It wraps values, e.g. a list. Monads came from category theory. A fourth sentence.",
            "thumbnail": { "source": "https://upload.wikimedia.org/x.png" },
            "content_urls": { "desktop": { "page": "https://en.wikipedia.org/wiki/Monad_(functional_programming)" } } });
        let a = parse_summary(&v).unwrap();
        assert_eq!(a.lines.len(), 3);
        assert_eq!(a.lines[1], "It wraps values, e.g. a list.");
        assert_eq!(a.image, "https://upload.wikimedia.org/x.png");
        assert!(a.source_url.starts_with("https://en.wikipedia.org/"));
        assert!(parse_summary(&json!({ "type": "disambiguation", "extract": "Monad may refer to:" })).is_none());
        // Images from anywhere else are dropped.
        let v = json!({ "extract": "A thing that is long enough.", "thumbnail": { "source": "https://evil.example/x.png" } });
        assert_eq!(parse_summary(&v).unwrap().image, "");
    }

    #[test]
    fn synonyms_weather_and_spelling() {
        let a = parse_synonyms("quick", &json!([{ "word": "fast" }, { "word": "speedy" }, { "word": "<b>" }])).unwrap();
        assert_eq!(a.lines, vec!["fast, speedy"]);
        let g = parse_geocode(&json!({ "results": [{ "name": "Paris", "country": "France", "country_code": "fr", "latitude": 48.85, "longitude": 2.35 }] })).unwrap();
        assert_eq!(g.country_code, "FR");
        assert!(!wants_fahrenheit(&g.country_code, "auto"));
        assert!(wants_fahrenheit("US", "auto"));
        assert!(wants_fahrenheit("FR", "f"));
        let f = json!({ "current": { "temperature_2m": 21.4, "apparent_temperature": 20.0, "weather_code": 61, "wind_speed_10m": 12.0 },
            "daily": { "temperature_2m_max": [24.0], "temperature_2m_min": [15.2], "precipitation_probability_max": [70] } });
        let a = parse_forecast(&g, &f, false).unwrap();
        assert_eq!(a.lines[0], "Rain 21°C, feels like 20°C");
        assert_eq!(a.lines[2], "70% chance of rain today");
        assert_eq!(a.spoken, "In Paris: rain and 21 degrees, with a 70% chance of rain.");
        assert_eq!(spelling("cat").lines, vec!["C-A-T"]);
    }

    #[test]
    fn urls_stay_on_their_hosts() {
        assert_eq!(wiktionary_url("Ephemeral"), "https://en.wiktionary.org/api/rest_v1/page/definition/ephemeral");
        assert_eq!(summary_url("Ada Lovelace"), "https://en.wikipedia.org/api/rest_v1/page/summary/Ada_Lovelace?redirect=true");
        assert!(summary_url("a/../b").starts_with("https://en.wikipedia.org/api/rest_v1/page/summary/a%2F"));
        assert!(forecast_url(1.0, 2.0, true).contains("temperature_unit=fahrenheit"));
        for u in [wiktionary_url("x"), summary_url("x"), synonyms_url("x"), geocode_url("x"), forecast_url(0.0, 0.0, false)] {
            let host = u.trim_start_matches("https://").split('/').next().unwrap().to_string();
            assert!(HOSTS.contains(&host.as_str()), "{u}");
        }
    }
}
