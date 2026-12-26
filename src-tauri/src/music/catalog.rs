//! Artist and album details for Lens Music's library pages, from open music databases.
//!
//! Lens Music sees what any player shares through Windows' media session (title, artist, album,
//! cover, length). That is all Spotify's own app shares with Windows, and all Lens reads from it:
//! Lens never reads Spotify's sign-in, cookies, cache files or memory, and never calls Spotify's
//! private endpoints. The rest of an artist's or album's page comes from open databases, keyed
//! off those names:
//!
//! - MusicBrainz (CC0 data): who the artist is, their albums and EPs with years, and an album's
//!   full track list. 1 request a second, identifying User-Agent, backs off on 503.
//! - Wikidata + Wikimedia Commons: the artist's photo, with its author and licence shown.
//! - Wikipedia: a short "About" (CC BY-SA, linked back to the article).
//! - Cover Art Archive: covers for albums Lens hasn't seen play.
//!
//! Opt-in (`MusicConfig::catalog`). Lens sends only an artist name, an album name and the
//! databases' own ids. Answers are cached on this PC under `music\catalog\` (found: 30 days,
//! not found: 7 days); a failed network call is not cached, so the next visit tries again.
//! Pure parsing lives at the top and is tested against real answers (see the tests).

use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{Duration, Instant};

// ------------------------------------------------------------------------------- results

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct ArtistInfo {
    pub found: bool,
    /// The setting is off: the page offers to turn it on.
    pub off: bool,
    pub name: String,
    pub mbid: String,
    /// "Person" | "Group" | "Orchestra" | ... as MusicBrainz says.
    pub kind: String,
    /// "United States", or the city they started in when known.
    pub area: String,
    pub begin_year: Option<u32>,
    pub end_year: Option<u32>,
    /// Up to 4 genre tags that more than one MusicBrainz editor agreed on.
    pub tags: Vec<String>,
    pub about: Option<ArtistAbout>,
    pub photo: Option<ArtistPhoto>,
    /// Albums, EPs and singles (no live, demo or compilation releases), newest first.
    pub releases: Vec<CatalogRelease>,
    /// The artist's MusicBrainz page.
    pub source_url: String,
    /// Plain words when nothing could be shown.
    pub note: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct ArtistAbout {
    pub text: String,
    /// The Wikipedia article (CC BY-SA): shown as "From Wikipedia".
    pub url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct ArtistPhoto {
    /// On disk: the file name in `music\catalog\`. Sent to the page: a data URL.
    pub image: String,
    pub author: String,
    pub license: String,
    pub license_url: String,
    /// The file's Commons page.
    pub page_url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct CatalogRelease {
    /// MusicBrainz release-group id (also the Cover Art Archive key).
    pub mbid: String,
    pub title: String,
    /// "Album" | "EP" | "Single"
    pub kind: String,
    pub year: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct CatalogTrack {
    /// 1-based disc; 1 for single-disc albums.
    pub disc: u32,
    pub n: u32,
    pub title: String,
    pub length_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct AlbumInfo {
    pub found: bool,
    pub off: bool,
    pub title: String,
    pub artist: String,
    /// CatalogRelease group (Cover Art Archive key).
    pub mbid: String,
    pub kind: String,
    /// "2020-06-18", "2020" or "".
    pub date: String,
    pub year: Option<u32>,
    pub discs: u32,
    pub tracks: Vec<CatalogTrack>,
    pub tags: Vec<String>,
    pub source_url: String,
    pub note: Option<String>,
}

// ------------------------------------------------------------------------------- matching

/// Lower-case letters and digits only, "&" read as "and", a leading "the" dropped, so
/// "The Beatles" = "Beatles" and "Simon & Garfunkel" = "Simon and Garfunkel".
pub fn norm(s: &str) -> String {
    let lower = s.to_lowercase().replace('&', " and ");
    let words: Vec<String> = lower
        .split(|c: char| !c.is_alphanumeric())
        .filter(|w| !w.is_empty())
        .map(|w| w.to_string())
        .collect();
    let skip = usize::from(words.len() > 1 && words[0] == "the");
    words[skip..].concat()
}

/// Players decorate album names ("Rumours (Super Deluxe)", "Hits - Single", "Abbey Road
/// [Remastered 2019]") that databases don't. Removes a trailing decoration that names an edition.
pub fn clean_album(album: &str) -> String {
    const WORDS: [&str; 9] = ["deluxe", "remaster", "edition", "expanded", "anniversary", "bonus", "special", "complete", "reissue"];
    const EXACT: [&str; 2] = ["single", "ep"];
    let mut t = album.trim().to_string();
    loop {
        let before = t.clone();
        for sep in [" - Single", " - EP"] {
            if let Some(s) = t.strip_suffix(sep) {
                t = s.trim_end().to_string();
            }
        }
        if let Some(close) = t.chars().last().filter(|c| *c == ')' || *c == ']') {
            let open = if close == ')' { '(' } else { '[' };
            if let Some(i) = t.rfind(open) {
                let inner = t[i + 1..t.len() - 1].to_lowercase();
                let hit = inner.split(|c: char| !c.is_alphanumeric()).any(|x| WORDS.iter().any(|w| x.starts_with(w)) || EXACT.contains(&x));
                if i > 0 && hit {
                    t = t[..i].trim_end().to_string();
                }
            }
        }
        if t == before {
            return t;
        }
    }
}

/// The names to try for an artist credit, best first: "A, B" → ["A, B", "A"]; YouTube's
/// "A - Topic" → ["A"]. Spotify credits several artists as "A, B".
pub fn artist_candidates(artist: &str) -> Vec<String> {
    let a = artist.trim().trim_end_matches(" - Topic").trim().to_string();
    let mut out = vec![a.clone()];
    for sep in [", ", " & ", " feat. ", " ft. ", " x ", " × "] {
        if let Some(i) = a.find(sep) {
            let first = a[..i].trim().to_string();
            if !first.is_empty() && !out.contains(&first) {
                out.push(first);
            }
        }
    }
    out.retain(|s| !s.is_empty());
    out
}

/// Lucene phrase for a MusicBrainz search: quoted, with `\` and `"` escaped.
pub fn phrase(s: &str) -> String {
    format!("\"{}\"", s.replace('\\', "\\\\").replace('"', "\\\""))
}

/// Percent-encodes a query value.
pub fn encode(s: &str) -> String {
    super::lyrics::encode(s)
}

fn year_of(date: &str) -> Option<u32> {
    date.get(..4).and_then(|y| y.parse().ok()).filter(|y| *y > 1000)
}

fn s<'a>(v: &'a Value, k: &str) -> &'a str {
    v.get(k).and_then(|x| x.as_str()).unwrap_or("")
}

/// Tags that more than one editor agreed on, most votes first, at most 4. Drops opinion tags.
pub fn good_tags(v: &Value) -> Vec<String> {
    const JUNK: [&str; 6] = ["bad", "garbage", "seen live", "favorites", "awesome", "shit"];
    let mut t: Vec<(i64, String)> = v
        .get("tags")
        .and_then(|t| t.as_array())
        .map(|a| {
            a.iter()
                .filter_map(|t| Some((t.get("count")?.as_i64()?, t.get("name")?.as_str()?.to_string())))
                .filter(|(c, n)| *c >= 2 && !n.starts_with('_') && !JUNK.contains(&n.as_str()))
                .collect()
        })
        .unwrap_or_default();
    t.sort_by(|a, b| b.0.cmp(&a.0).then(a.1.cmp(&b.1)));
    t.into_iter().take(4).map(|(_, n)| n).collect()
}

// ------------------------------------------------------------------------------- parsing

/// From `/ws/2/artist?query=...`: the artist whose name matches (punctuation and case aside),
/// highest score first; otherwise a single 100-score answer.
pub fn pick_artist(body: &str, wanted: &str) -> Option<ArtistInfo> {
    let v: Value = serde_json::from_str(body).ok()?;
    let list = v.get("artists")?.as_array()?;
    let w = norm(wanted);
    let score = |a: &Value| a.get("score").and_then(|x| x.as_i64()).unwrap_or(0);
    let hit = list
        .iter()
        .filter(|a| score(a) >= 80)
        .find(|a| norm(s(a, "name")) == w || norm(s(a, "sort-name")) == w || a.get("aliases").and_then(|x| x.as_array()).is_some_and(|al| al.iter().any(|x| norm(s(x, "name")) == w)))
        .or_else(|| list.first().filter(|a| score(a) == 100 && list.get(1).map(score).unwrap_or(0) < 90))?;
    let span = hit.get("life-span").cloned().unwrap_or(Value::Null);
    let area = [s(hit, "area").to_string(), hit.get("area").map(|a| s(a, "name").to_string()).unwrap_or_default()]
        .into_iter()
        .find(|x| !x.is_empty())
        .unwrap_or_default();
    let mbid = s(hit, "id").to_string();
    Some(ArtistInfo {
        found: true,
        name: s(hit, "name").to_string(),
        source_url: format!("https://musicbrainz.org/artist/{}", mbid),
        mbid,
        kind: s(hit, "type").to_string(),
        area,
        begin_year: year_of(s(&span, "begin")),
        end_year: if span.get("ended").and_then(|e| e.as_bool()) == Some(true) { year_of(s(&span, "end")) } else { None },
        tags: good_tags(hit),
        ..Default::default()
    })
}

/// From `/ws/2/artist/<id>?inc=url-rels`: the Wikidata item id ("Q24883319").
pub fn wikidata_id(body: &str) -> Option<String> {
    let v: Value = serde_json::from_str(body).ok()?;
    v.get("relations")?.as_array()?.iter().find(|r| s(r, "type") == "wikidata").and_then(|r| {
        let url = r.get("url").map(|u| s(u, "resource")).unwrap_or("");
        url.rsplit('/').next().filter(|q| q.starts_with('Q') && q[1..].chars().all(|c| c.is_ascii_digit())).map(String::from)
    })
}

/// From `/ws/2/release-group?artist=<id>`: albums, EPs and singles without a secondary type
/// (live, demo, compilation, remix...), newest first, one per title.
pub fn parse_releases(body: &str) -> Vec<CatalogRelease> {
    let Ok(v) = serde_json::from_str::<Value>(body) else { return Vec::new() };
    let mut out: Vec<CatalogRelease> = v
        .get("release-groups")
        .and_then(|x| x.as_array())
        .map(|a| {
            a.iter()
                .filter(|g| g.get("secondary-types").and_then(|x| x.as_array()).is_none_or(|t| t.is_empty()))
                .filter(|g| matches!(s(g, "primary-type"), "Album" | "EP" | "Single"))
                .map(|g| CatalogRelease { mbid: s(g, "id").into(), title: s(g, "title").into(), kind: s(g, "primary-type").into(), year: year_of(s(g, "first-release-date")) })
                .collect()
        })
        .unwrap_or_default();
    let rank = |k: &str| match k {
        "Album" => 0,
        "EP" => 1,
        _ => 2,
    };
    out.sort_by(|a, b| b.year.cmp(&a.year).then(rank(&a.kind).cmp(&rank(&b.kind))));
    let mut seen = std::collections::HashSet::new();
    out.retain(|r| seen.insert((norm(&r.title), r.kind.clone())));
    out
}

/// From `/ws/2/release-group?query=...`: the release group whose title matches the (cleaned)
/// album name; albums before EPs before singles. Falls back to a lone high-score answer.
pub fn pick_release_group(body: &str, album: &str) -> Option<AlbumInfo> {
    let v: Value = serde_json::from_str(body).ok()?;
    let list = v.get("release-groups")?.as_array()?;
    let w = norm(&clean_album(album));
    let score = |g: &Value| g.get("score").and_then(|x| x.as_i64()).unwrap_or(0);
    let rank = |g: &Value| match s(g, "primary-type") {
        "Album" => 0,
        "EP" => 1,
        "Single" => 2,
        _ => 3,
    };
    let mut exact: Vec<&Value> = list.iter().filter(|g| norm(s(g, "title")) == w).collect();
    exact.sort_by_key(|g| (rank(g), -score(g)));
    let hit = exact.first().copied().or_else(|| list.first().filter(|g| score(g) >= 95))?;
    let mbid = s(hit, "id").to_string();
    let artist = hit
        .get("artist-credit")
        .and_then(|c| c.as_array())
        .map(|c| c.iter().map(|p| format!("{}{}", s(p, "name"), s(p, "joinphrase"))).collect::<String>())
        .unwrap_or_default();
    let date = s(hit, "first-release-date").to_string();
    Some(AlbumInfo {
        found: true,
        title: s(hit, "title").into(),
        artist,
        source_url: format!("https://musicbrainz.org/release-group/{}", mbid),
        mbid,
        kind: s(hit, "primary-type").into(),
        year: year_of(&date),
        date,
        tags: good_tags(hit),
        ..Default::default()
    })
}

/// From `/ws/2/release?release-group=<id>&inc=media+recordings`: the track list of the edition
/// a streaming app most likely plays: a digital release first, then the earliest; ties go to
/// the shorter list (the standard edition rather than a deluxe one).
pub fn pick_tracks(body: &str) -> Vec<CatalogTrack> {
    let Ok(v) = serde_json::from_str::<Value>(body) else { return Vec::new() };
    let Some(list) = v.get("releases").and_then(|x| x.as_array()) else { return Vec::new() };
    let media = |r: &Value| r.get("media").and_then(|m| m.as_array()).cloned().unwrap_or_default();
    let count = |r: &Value| media(r).iter().map(|m| m.get("track-count").and_then(|x| x.as_u64()).unwrap_or(0)).sum::<u64>();
    let digital = |r: &Value| media(r).iter().all(|m| s(m, "format") == "Digital Media");
    let date = |r: &Value| {
        let d = s(r, "date");
        if d.is_empty() { "9999".to_string() } else { d.to_string() }
    };
    let best = list
        .iter()
        .filter(|r| count(r) > 0 && media(r).iter().all(|m| m.get("tracks").is_some()))
        .min_by(|a, b| (!digital(a), date(a), count(a)).cmp(&(!digital(b), date(b), count(b))));
    let Some(best) = best else { return Vec::new() };
    let mut out = Vec::new();
    for (i, m) in media(best).iter().enumerate() {
        for t in m.get("tracks").and_then(|x| x.as_array()).cloned().unwrap_or_default() {
            let rec = t.get("recording").cloned().unwrap_or(Value::Null);
            let title = Some(s(&t, "title")).filter(|x| !x.is_empty()).unwrap_or(s(&rec, "title")).to_string();
            let length_ms = t.get("length").and_then(|x| x.as_u64()).or_else(|| rec.get("length").and_then(|x| x.as_u64())).unwrap_or(0);
            let n = t.get("position").and_then(|x| x.as_u64()).unwrap_or(out.len() as u64 + 1) as u32;
            out.push(CatalogTrack { disc: i as u32 + 1, n, title, length_ms });
        }
    }
    out
}

/// From Wikidata `wbgetclaims&property=P18`: the Commons file name of the main image.
pub fn image_file(body: &str) -> Option<String> {
    let v: Value = serde_json::from_str(body).ok()?;
    let claims = v.get("claims")?.get("P18")?.as_array()?;
    let preferred = claims.iter().find(|c| s(c, "rank") == "preferred").or_else(|| claims.iter().find(|c| s(c, "rank") != "deprecated"))?;
    preferred.get("mainsnak")?.get("datavalue")?.get("value")?.as_str().map(String::from)
}

/// From Wikidata `wbgetentities&props=sitelinks`: the English Wikipedia article title.
pub fn wiki_title(body: &str, qid: &str) -> Option<String> {
    let v: Value = serde_json::from_str(body).ok()?;
    v.get("entities")?.get(qid)?.get("sitelinks")?.get("enwiki")?.get("title")?.as_str().map(String::from)
}

/// Removes HTML tags and decodes the few entities Commons uses in author names.
pub fn strip_html(s: &str) -> String {
    let mut out = String::new();
    let mut in_tag = false;
    for c in s.chars() {
        match c {
            '<' => in_tag = true,
            '>' => in_tag = false,
            _ if !in_tag => out.push(c),
            _ => {}
        }
    }
    out.replace("&amp;", "&").replace("&quot;", "\"").replace("&#039;", "'").replace("&lt;", "<").replace("&gt;", ">").split_whitespace().collect::<Vec<_>>().join(" ")
}

/// From Commons `prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=...`: the thumbnail address
/// and the credit. None for a file whose licence isn't a free one Commons states.
pub fn parse_commons(body: &str) -> Option<(String, ArtistPhoto)> {
    let v: Value = serde_json::from_str(body).ok()?;
    let page = v.get("query")?.get("pages")?.as_object()?.values().next()?;
    let info = page.get("imageinfo")?.as_array()?.first()?;
    let meta = info.get("extmetadata").cloned().unwrap_or(Value::Null);
    let m = |k: &str| meta.get(k).map(|x| s(x, "value").to_string()).unwrap_or_default();
    let license = m("LicenseShortName");
    if license.is_empty() {
        return None;
    }
    let thumb = Some(s(info, "thumburl")).filter(|x| x.starts_with("https://")).unwrap_or(s(info, "url"));
    if !thumb.starts_with("https://") {
        return None;
    }
    let author = strip_html(&m("Artist"));
    Some((
        thumb.to_string(),
        ArtistPhoto {
            image: String::new(),
            author: if author.chars().count() > 80 { author.chars().take(80).collect::<String>() + "…" } else { author },
            license,
            license_url: m("LicenseUrl"),
            page_url: s(info, "descriptionurl").to_string(),
        },
    ))
}

/// From Wikipedia's `/page/summary/<title>`: the opening paragraph (at most ~700 characters,
/// cut at a sentence) and the article link. Disambiguation pages don't count.
pub fn parse_summary(body: &str) -> Option<ArtistAbout> {
    let v: Value = serde_json::from_str(body).ok()?;
    if s(&v, "type") == "disambiguation" {
        return None;
    }
    let text = s(&v, "extract").trim();
    if text.is_empty() {
        return None;
    }
    let mut cut = text.to_string();
    if cut.chars().count() > 700 {
        let head: String = cut.chars().take(700).collect();
        cut = match head.rfind(". ") {
            Some(i) if i > 200 => head[..=i].to_string(),
            _ => head + "…",
        };
    }
    let url = v.get("content_urls").and_then(|c| c.get("desktop")).map(|d| s(d, "page").to_string()).unwrap_or_default();
    Some(ArtistAbout { text: cut, url })
}

// ------------------------------------------------------------------------------- network

const MB: &str = "https://musicbrainz.org/ws/2";
/// MusicBrainz allows one request a second per client; a little more keeps Lens well inside it.
const MB_GAP: Duration = Duration::from_millis(1100);
const FOUND_TTL_MS: u64 = 30 * 24 * 3600 * 1000;
const MISS_TTL_MS: u64 = 7 * 24 * 3600 * 1000;
/// Pictures larger than this are skipped.
const MAX_IMAGE: usize = 1_500_000;

fn user_agent() -> String {
    // MusicBrainz and Wikimedia both ask for an app name, version and a way to reach its maker.
    format!("LensUI/{} ( https://lensdesktop.com ; https://github.com/CamptonsWorld/LensUI )", env!("CARGO_PKG_VERSION"))
}

fn client() -> Result<&'static reqwest::blocking::Client, String> {
    static C: std::sync::OnceLock<Option<reqwest::blocking::Client>> = std::sync::OnceLock::new();
    C.get_or_init(|| reqwest::blocking::Client::builder().https_only(true).user_agent(user_agent()).timeout(Duration::from_secs(10)).build().ok())
        .as_ref()
        .ok_or_else(|| "network unavailable".to_string())
}

#[derive(Debug)]
enum NetErr {
    /// Not there (404): cache the miss.
    Missing,
    /// Busy, offline or refused: try again on a later visit.
    Later,
}

static MB_LAST: Mutex<Option<Instant>> = Mutex::new(None);
static BUSY_UNTIL: Mutex<Option<Instant>> = Mutex::new(None);

fn get_bytes(url: &str) -> Result<Vec<u8>, NetErr> {
    let resp = client().map_err(|_| NetErr::Later)?.get(url).send().map_err(|_| NetErr::Later)?;
    match resp.status().as_u16() {
        200 => resp.bytes().map(|b| b.to_vec()).map_err(|_| NetErr::Later),
        404 | 400 => Err(NetErr::Missing),
        _ => Err(NetErr::Later),
    }
}

/// One MusicBrainz call, spaced at least [`MB_GAP`] after the last; a 503 waits 2 s and 4 s
/// before giving up, and then all lookups pause for a minute.
fn mb(path: &str) -> Result<String, NetErr> {
    if BUSY_UNTIL.lock().ok().and_then(|g| *g).is_some_and(|t| Instant::now() < t) {
        return Err(NetErr::Later);
    }
    for wait in [0u64, 2000, 4000] {
        std::thread::sleep(Duration::from_millis(wait));
        if let Ok(mut last) = MB_LAST.lock() {
            if let Some(t) = *last {
                let since = t.elapsed();
                if since < MB_GAP {
                    std::thread::sleep(MB_GAP - since);
                }
            }
            *last = Some(Instant::now());
        }
        let url = format!("{}{}{}fmt=json", MB, path, if path.contains('?') { "&" } else { "?" });
        let Ok(c) = client() else { return Err(NetErr::Later) };
        let Ok(resp) = c.get(&url).header("Accept", "application/json").send() else { return Err(NetErr::Later) };
        match resp.status().as_u16() {
            200 => return resp.text().map_err(|_| NetErr::Later),
            404 | 400 => return Err(NetErr::Missing),
            503 | 429 => continue,
            _ => return Err(NetErr::Later),
        }
    }
    if let Ok(mut g) = BUSY_UNTIL.lock() {
        *g = Some(Instant::now() + Duration::from_secs(60));
    }
    Err(NetErr::Later)
}

fn get_text(url: &str) -> Result<String, NetErr> {
    get_bytes(url).map(|b| String::from_utf8_lossy(&b).into_owned())
}

// ------------------------------------------------------------------------------- cache

fn dir() -> PathBuf {
    crate::config::config_dir().join("music").join("catalog")
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Cached<T> {
    at_ms: u64,
    value: T,
}

fn key(parts: &[&str]) -> String {
    super::hash::md5_hex(parts.iter().map(|p| norm(p)).collect::<Vec<_>>().join("\u{1f}").as_bytes())
}

fn cache_read<T: serde::de::DeserializeOwned>(name: &str, found: impl Fn(&T) -> bool) -> Option<T> {
    let s = std::fs::read_to_string(dir().join(name)).ok()?;
    let c: Cached<T> = serde_json::from_str(&s).ok()?;
    let ttl = if found(&c.value) { FOUND_TTL_MS } else { MISS_TTL_MS };
    (super::now_unix_ms().saturating_sub(c.at_ms) < ttl).then_some(c.value)
}

fn cache_write<T: Serialize>(name: &str, value: &T) {
    let d = dir();
    if std::fs::create_dir_all(&d).is_ok() {
        if let Ok(s) = serde_json::to_string(&Cached { at_ms: super::now_unix_ms(), value }) {
            let _ = std::fs::write(d.join(name), s);
        }
    }
}

fn save_image(bytes: &[u8]) -> Option<String> {
    if bytes.is_empty() || bytes.len() > MAX_IMAGE {
        return None;
    }
    let ext = if bytes.starts_with(&[0x89, 0x50, 0x4E, 0x47]) {
        "png"
    } else if bytes.starts_with(&[0xFF, 0xD8]) {
        "jpg"
    } else if bytes.starts_with(b"RIFF") {
        "webp"
    } else {
        return None;
    };
    let name = format!("img-{}.{}", super::hash::md5_hex(bytes), ext);
    let p = dir().join(&name);
    if !p.exists() {
        std::fs::create_dir_all(dir()).ok()?;
        std::fs::write(&p, bytes).ok()?;
    }
    Some(name)
}

/// A cached picture as a data URL for the page (the windows' CSP allows `data:` images only).
pub fn image_data_url(name: &str) -> Option<String> {
    use base64::Engine;
    if name.contains(['/', '\\']) || name.contains("..") {
        return None;
    }
    let bytes = std::fs::read(dir().join(name)).ok()?;
    let mime = match name.rsplit('.').next() {
        Some("png") => "image/png",
        Some("webp") => "image/webp",
        _ => "image/jpeg",
    };
    Some(format!("data:{};base64,{}", mime, base64::engine::general_purpose::STANDARD.encode(bytes)))
}

/// Lookups run one at a time, so a page and the background fill never ask twice for the same
/// thing: the second one finds the first one's answer in the cache.
static ONE_AT_A_TIME: Mutex<()> = Mutex::new(());

pub fn clear() -> Result<(), String> {
    match std::fs::remove_dir_all(dir()) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(_) => Err("Couldn't clear the saved artist and album details.".into()),
    }
}

// ------------------------------------------------------------------------------- lookups

const LATER: &str = "Couldn't reach MusicBrainz. Lens will try again next time you open this page.";

/// An artist's page details. Cached answers come straight from disk.
pub fn artist(name: &str) -> ArtistInfo {
    let name = name.trim();
    if norm(name).is_empty() {
        return ArtistInfo { note: Some("No artist name to look up.".into()), ..Default::default() };
    }
    let file = format!("a-{}.json", key(&[name]));
    if let Some(a) = cache_read::<ArtistInfo>(&file, |a| a.found) {
        return a;
    }
    let _one = ONE_AT_A_TIME.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(a) = cache_read::<ArtistInfo>(&file, |a| a.found) {
        return a;
    }
    match fetch_artist(name) {
        Ok(a) => {
            cache_write(&file, &a);
            a
        }
        Err(_) => ArtistInfo { note: Some(LATER.into()), ..Default::default() },
    }
}

fn fetch_artist(name: &str) -> Result<ArtistInfo, NetErr> {
    let mut hit = None;
    for cand in artist_candidates(name) {
        let body = mb(&format!("/artist?query={}&limit=5", encode(&format!("artist:{}", phrase(&cand)))))?;
        if let Some(a) = pick_artist(&body, &cand) {
            hit = Some(a);
            break;
        }
    }
    let Some(mut a) = hit else {
        return Ok(ArtistInfo { note: Some(format!("MusicBrainz doesn't know \"{}\" yet.", name)), ..Default::default() });
    };
    // Albums, EPs and singles (one call; 100 covers nearly everyone).
    if let Ok(body) = mb(&format!("/release-group?artist={}&type=album|ep|single&limit=100", a.mbid)) {
        a.releases = parse_releases(&body);
    }
    // Photo and About, through the Wikidata item MusicBrainz links to. Each part is optional.
    if let Ok(Some(qid)) = mb(&format!("/artist/{}?inc=url-rels", a.mbid)).map(|b| wikidata_id(&b)) {
        a.photo = photo(&qid);
        a.about = about(&qid);
    }
    Ok(a)
}

fn photo(qid: &str) -> Option<ArtistPhoto> {
    let claims = get_text(&format!("https://www.wikidata.org/w/api.php?action=wbgetclaims&entity={}&property=P18&format=json", qid)).ok()?;
    let file = image_file(&claims)?;
    let info = get_text(&format!(
        "https://commons.wikimedia.org/w/api.php?action=query&titles={}&prop=imageinfo&iiprop=url%7Cextmetadata&iiextmetadatafilter=LicenseShortName%7CArtist%7CLicenseUrl&iiurlwidth=640&format=json",
        encode(&format!("File:{}", file))
    ))
    .ok()?;
    let (thumb, mut p) = parse_commons(&info)?;
    p.image = save_image(&get_bytes(&thumb).ok()?)?;
    Some(p)
}

fn about(qid: &str) -> Option<ArtistAbout> {
    let links = get_text(&format!("https://www.wikidata.org/w/api.php?action=wbgetentities&ids={}&props=sitelinks&sitefilter=enwiki&format=json", qid)).ok()?;
    let title = wiki_title(&links, qid)?;
    let body = get_text(&format!("https://en.wikipedia.org/api/rest_v1/page/summary/{}", encode(&title.replace(' ', "_")))).ok()?;
    parse_summary(&body)
}

/// An album's page details: the release group and its full track list.
pub fn album(album: &str, artist: &str) -> AlbumInfo {
    let (album, artist) = (album.trim(), artist.trim());
    if norm(album).is_empty() {
        return AlbumInfo { note: Some("No album name to look up.".into()), ..Default::default() };
    }
    let file = format!("l-{}.json", key(&[&clean_album(album), artist]));
    if let Some(a) = cache_read::<AlbumInfo>(&file, |a| a.found) {
        return a;
    }
    let _one = ONE_AT_A_TIME.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(a) = cache_read::<AlbumInfo>(&file, |a| a.found) {
        return a;
    }
    match fetch_album(album, artist) {
        Ok(a) => {
            cache_write(&file, &a);
            a
        }
        Err(_) => AlbumInfo { note: Some(LATER.into()), ..Default::default() },
    }
}

fn fetch_album(album: &str, artist: &str) -> Result<AlbumInfo, NetErr> {
    let title = clean_album(album);
    let mut hit = None;
    for cand in artist_candidates(artist) {
        let q = format!("releasegroup:{} AND artist:{}", phrase(&title), phrase(&cand));
        let body = mb(&format!("/release-group?query={}&limit=10", encode(&q)))?;
        if let Some(a) = pick_release_group(&body, &title) {
            hit = Some(a);
            break;
        }
    }
    let Some(mut a) = hit else {
        return Ok(AlbumInfo { note: Some("MusicBrainz doesn't list this album yet.".into()), ..Default::default() });
    };
    if let Ok(body) = mb(&format!("/release?release-group={}&status=official&inc=media+recordings&limit=25", a.mbid)) {
        a.tracks = pick_tracks(&body);
        a.discs = a.tracks.iter().map(|t| t.disc).max().unwrap_or(0);
    }
    Ok(a)
}

/// The front cover of a release group from the Cover Art Archive (250 px), cached. For albums
/// Lens never saw play; played ones keep the cover the player showed.
pub fn cover(mbid: &str) -> Option<String> {
    if mbid.len() != 36 || !mbid.chars().all(|c| c.is_ascii_hexdigit() || c == '-') {
        return None;
    }
    let file = format!("c-{}.json", mbid);
    if let Some(name) = cache_read::<Option<String>>(&file, |n| n.is_some()) {
        return name.and_then(|n| image_data_url(&n));
    }
    let got = match get_bytes(&format!("https://coverartarchive.org/release-group/{}/front-250", mbid)) {
        Ok(b) => save_image(&b),
        Err(NetErr::Missing) => None,
        Err(NetErr::Later) => return None,
    };
    cache_write(&file, &got);
    got.and_then(|n| image_data_url(&n))
}

/// Fills the cache for the song that's playing, in the background, once it has played for a
/// while: so its artist and album pages open instantly. Skipped songs cost nothing.
pub fn prefetch_later(track_key: String, artist: String, album: String) {
    crate::failsafe::thread::spawn(move || {
        std::thread::sleep(Duration::from_secs(20));
        let cfg = super::config();
        if !cfg.enabled || !cfg.catalog || super::now().track_key != track_key {
            return;
        }
        let _ = self::artist(&artist);
        if !album.trim().is_empty() {
            let al = self::album(&album, &artist);
            if !al.mbid.is_empty() {
                let _ = cover(&al.mbid);
            }
        }
    });
}

// ------------------------------------------------------------------------------- tests

#[cfg(test)]
mod tests {
    use super::*;

    // Trimmed from real MusicBrainz / Wikimedia answers (2026-12-08).
    const ARTIST_SEARCH: &str = r#"{"artists":[{"id":"96855c21-b832-4366-ba12-0d2330c36a86","type":"Person","score":100,"name":"Phoebe Bridgers","sort-name":"Bridgers, Phoebe","country":"US","area":{"name":"United States"},"begin-area":{"name":"Pasadena"},"life-span":{"begin":"1994-08-17","ended":null},"tags":[{"count":4,"name":"folk"},{"count":11,"name":"singer-songwriter"},{"count":9,"name":"indie rock"},{"count":9,"name":"indie folk"},{"count":3,"name":"chamber pop"},{"count":0,"name":"bad"},{"count":2,"name":"bad"},{"count":1,"name":"lgbtq"},{"count":0,"name":"_private tag 1"}]}]}"#;
    const RG_SEARCH: &str = r#"{"release-groups":[{"id":"cf75fd5a-ca84-4371-94d7-27410360f06b","score":100,"count":9,"title":"Punisher","first-release-date":"2020-06-18","primary-type":"Album","artist-credit":[{"name":"Phoebe Bridgers","artist":{"id":"96855c21-b832-4366-ba12-0d2330c36a86","name":"Phoebe Bridgers"}}],"tags":[{"count":4,"name":"indie rock"},{"count":2,"name":"indie folk"},{"count":-1,"name":"shit"}]}]}"#;
    const RELS: &str = r#"{"relations":[{"type":"free streaming","url":{"resource":"https://open.spotify.com/artist/1r1uxoy19fzMxunt3ONAkG"}},{"type":"wikidata","url":{"resource":"https://www.wikidata.org/wiki/Q24883319"}}]}"#;
    const RGS: &str = r#"{"release-group-count":5,"release-groups":[
        {"id":"0a93168d-3bdb-447e-8c9e-665765d15788","title":"Daytrotter Session","primary-type":"EP","secondary-types":["Live"],"first-release-date":"2015-11-05"},
        {"id":"0dac7ff9-b4d1-423e-bf6b-7d194abb0e14","title":"Stranger in the Alps","primary-type":"Album","secondary-types":[],"first-release-date":"2017-09-22"},
        {"id":"cf75fd5a-ca84-4371-94d7-27410360f06b","title":"Punisher","primary-type":"Album","secondary-types":[],"first-release-date":"2020-06-18"},
        {"id":"bbf4aa43-f531-4789-878b-5e40a8dd254b","title":"Killer","primary-type":"EP","secondary-types":[],"first-release-date":"2014-03-31"},
        {"id":"f01b3a45-b7a2-4b80-a327-c9f3666963ea","title":"Killer","primary-type":"EP","secondary-types":[],"first-release-date":"2015-04-28"},
        {"id":"e66a302d-4df9-4ae4-8575-a89f0e5402c5","title":"inner demos","primary-type":"EP","secondary-types":["Demo"],"first-release-date":"2020-06-05"}]}"#;
    const RELEASES: &str = r#"{"releases":[
        {"id":"02eb","date":"2020-06-18","country":"US","media":[{"format":"12\" Vinyl","track-count":2,"tracks":[{"position":1,"title":"DVD Menu","length":69000,"recording":{"title":"DVD Menu","length":69931}},{"position":2,"title":"Garden Song","length":219000,"recording":{"title":"Garden Song"}}]}]},
        {"id":"053d","date":"2020-06-18","country":"XW","media":[{"format":"Digital Media","track-count":3,"tracks":[{"position":1,"title":"DVD Menu","length":69931,"recording":{"title":"DVD Menu"}},{"position":2,"title":"Garden Song","recording":{"title":"Garden Song","length":219813}},{"position":3,"title":"Kyoto","length":184524,"recording":{"title":"Kyoto"}}]}]},
        {"id":"fafd","date":"2023","country":"JP","media":[{"format":"CD","track-count":17}]}]}"#;
    const P18: &str = r#"{"claims":{"P18":[{"mainsnak":{"datavalue":{"value":"BoygeniusKingstonEarly240823 (29 of 45) (53138924957) Cropped.jpg","type":"string"},"datatype":"commonsMedia"},"rank":"normal"}]}}"#;
    const SITELINKS: &str = r#"{"entities":{"Q24883319":{"type":"item","id":"Q24883319","sitelinks":{"enwiki":{"site":"enwiki","title":"Phoebe Bridgers","badges":[]}}}},"success":1}"#;
    const COMMONS: &str = r#"{"query":{"pages":{"150998755":{"title":"File:Boygenius.jpg","imageinfo":[{"thumburl":"https://upload.wikimedia.org/wikipedia/commons/thumb/3/3c/B.jpg/640px-B.jpg","url":"https://upload.wikimedia.org/wikipedia/commons/3/3c/B.jpg","descriptionurl":"https://commons.wikimedia.org/wiki/File:B.jpg","extmetadata":{"Artist":{"value":"<a rel=\"nofollow\" class=\"external text\" href=\"https://www.flickr.com/people/69880995@N04\">Raph_PH</a>"},"LicenseShortName":{"value":"CC BY 2.0"},"LicenseUrl":{"value":"https://creativecommons.org/licenses/by/2.0"}}}]}}}}"#;
    const SUMMARY: &str = r#"{"type":"standard","title":"Phoebe Bridgers","extract":"Phoebe Lucille Bridgers is an American singer-songwriter, record producer, and actress. Her indie folk music typically centers on acoustic guitar and electronic production, with melancholic lyrical themes.","content_urls":{"desktop":{"page":"https://en.wikipedia.org/wiki/Phoebe_Bridgers"}}}"#;

    #[test]
    fn norm_ignores_case_punctuation_and_the() {
        assert_eq!(norm("The Beatles"), norm("beatles"));
        assert_eq!(norm("Simon & Garfunkel"), norm("Simon and Garfunkel"));
        assert_eq!(norm("AC/DC"), "acdc");
        assert_eq!(norm("The The"), "the");
        assert_eq!(norm("Sigur Rós"), "sigurrós");
    }

    #[test]
    fn clean_album_drops_edition_decorations_only() {
        assert_eq!(clean_album("Rumours (Super Deluxe)"), "Rumours");
        assert_eq!(clean_album("Abbey Road [Remastered 2019]"), "Abbey Road");
        assert_eq!(clean_album("Motion Sickness - Single"), "Motion Sickness");
        assert_eq!(clean_album("1989 (Taylor's Version) [Deluxe]"), "1989 (Taylor's Version)");
        assert_eq!(clean_album("Ghosts (Epilogue)"), "Ghosts (Epilogue)");
        assert_eq!(clean_album("Folklore (Bonus CatalogTrack Version)"), "Folklore");
        assert_eq!(clean_album("(What's the Story) Morning Glory?"), "(What's the Story) Morning Glory?");
        assert_eq!(clean_album("Songs (For Sam)"), "Songs (For Sam)");
    }

    #[test]
    fn artist_candidates_try_the_whole_credit_then_the_first_name() {
        assert_eq!(artist_candidates("Phoebe Bridgers, Lucy Dacus"), vec!["Phoebe Bridgers, Lucy Dacus", "Phoebe Bridgers"]);
        assert_eq!(artist_candidates("Big Thief - Topic"), vec!["Big Thief"]);
        assert_eq!(artist_candidates("Simon & Garfunkel"), vec!["Simon & Garfunkel", "Simon"]);
    }

    #[test]
    fn phrase_escapes_quotes() {
        assert_eq!(phrase(r#"Say "Hi""#), r#""Say \"Hi\"""#);
    }

    #[test]
    fn picks_the_matching_artist_with_agreed_tags() {
        let a = pick_artist(ARTIST_SEARCH, "phoebe bridgers").unwrap();
        assert_eq!(a.mbid, "96855c21-b832-4366-ba12-0d2330c36a86");
        assert_eq!(a.kind, "Person");
        assert_eq!(a.area, "United States");
        assert_eq!(a.begin_year, Some(1994));
        assert_eq!(a.end_year, None);
        assert_eq!(a.tags, vec!["singer-songwriter", "indie folk", "indie rock", "folk"]);
        assert!(!a.tags.contains(&"bad".to_string()));
        assert_eq!(a.source_url, "https://musicbrainz.org/artist/96855c21-b832-4366-ba12-0d2330c36a86");
    }

    #[test]
    fn a_different_artist_is_not_a_match() {
        let other = r#"{"artists":[{"id":"x","score":95,"name":"Phoebe Snow"},{"id":"y","score":90,"name":"Phoebe"}]}"#;
        assert!(pick_artist(other, "Phoebe Bridgers").is_none());
        assert!(pick_artist("not json", "x").is_none());
    }

    #[test]
    fn finds_the_wikidata_item() {
        assert_eq!(wikidata_id(RELS).as_deref(), Some("Q24883319"));
        assert_eq!(wikidata_id(r#"{"relations":[]}"#), None);
    }

    #[test]
    fn releases_skip_live_and_demos_and_repeat_titles() {
        let r = parse_releases(RGS);
        let titles: Vec<_> = r.iter().map(|x| (x.title.as_str(), x.year)).collect();
        assert_eq!(titles, vec![("Punisher", Some(2020)), ("Stranger in the Alps", Some(2017)), ("Killer", Some(2015))]);
    }

    #[test]
    fn picks_the_release_group_and_its_digital_track_list() {
        let a = pick_release_group(RG_SEARCH, "Punisher (Deluxe Edition)").unwrap();
        assert_eq!(a.mbid, "cf75fd5a-ca84-4371-94d7-27410360f06b");
        assert_eq!(a.year, Some(2020));
        assert_eq!(a.artist, "Phoebe Bridgers");
        assert_eq!(a.kind, "Album");
        let t = pick_tracks(RELEASES);
        assert_eq!(t.len(), 3, "the digital release, not the vinyl or the list without tracks");
        assert_eq!(t[2], CatalogTrack { disc: 1, n: 3, title: "Kyoto".into(), length_ms: 184524 });
        assert_eq!(t[1].length_ms, 219813, "falls back to the recording's length");
    }

    #[test]
    fn photo_and_about_from_wikimedia() {
        assert_eq!(image_file(P18).as_deref(), Some("BoygeniusKingstonEarly240823 (29 of 45) (53138924957) Cropped.jpg"));
        assert_eq!(wiki_title(SITELINKS, "Q24883319").as_deref(), Some("Phoebe Bridgers"));
        let (thumb, p) = parse_commons(COMMONS).unwrap();
        assert!(thumb.ends_with("640px-B.jpg"));
        assert_eq!(p.author, "Raph_PH");
        assert_eq!(p.license, "CC BY 2.0");
        let a = parse_summary(SUMMARY).unwrap();
        assert!(a.text.starts_with("Phoebe Lucille Bridgers"));
        assert_eq!(a.url, "https://en.wikipedia.org/wiki/Phoebe_Bridgers");
        assert!(parse_summary(r#"{"type":"disambiguation","extract":"x"}"#).is_none());
    }

    #[test]
    fn a_file_without_a_stated_licence_is_not_shown() {
        let no_licence = COMMONS.replace("LicenseShortName", "Nothing");
        assert!(parse_commons(&no_licence).is_none());
    }

    #[test]
    fn long_about_is_cut_at_a_sentence() {
        let long = format!(r#"{{"extract":"{}","content_urls":{{"desktop":{{"page":"u"}}}}}}"#, "A sentence here. ".repeat(80));
        let a = parse_summary(&long).unwrap();
        assert!(a.text.chars().count() <= 701 && a.text.ends_with('.'));
    }

    #[test]
    fn image_names_cannot_leave_the_folder() {
        assert!(image_data_url("../config.json").is_none());
        assert!(image_data_url("a\\b.jpg").is_none());
    }
}
