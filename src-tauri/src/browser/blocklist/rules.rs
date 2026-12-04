//! A small network-filter matcher for standard filter lists (EasyList, EasyPrivacy), written for
//! Lens. Standard library only, no code from any ad blocker.
//!
//! Supported: `||host^` anchors, `|` start/end anchors, `*` wildcards, the `^` separator,
//! `@@` exceptions, and the options `third-party` / `first-party` (`3p`, `1p`, `~third-party`),
//! resource types (`script`, `image`, `stylesheet`, `xmlhttprequest`, `subdocument`, `media`,
//! `font`, `websocket`, `ping`, `object`, `other`, with `~` negations), `domain=a|~b`,
//! `match-case` and `important`.
//!
//! Element hiding (cosmetic rules): `##selector`, `a.com,~b.a.com##selector` and `#@#`
//! exceptions become a style sheet for each page (`Engine::cosmetic_css`). Generic selectors are
//! capped at `MAX_GENERIC` (the first ones in list order: EasyList keeps its general rules near
//! the top) and site selectors at `MAX_SPECIFIC`, so memory stays bounded.
//!
//! Skipped (counted in `Stats::skipped`): extended cosmetic, HTML and scriptlet filters (`#?#`,
//! `#$#`, `#%#`, `$$`, procedural selectors like `:has-text()`), regular-expression filters, and
//! any rule with an option this matcher doesn't understand (`redirect`, `csp`, `removeparam`,
//! `popup`, `document`, …). Skipping a rule can only mean Lens blocks less than the list
//! intended, never more.

use std::collections::{BTreeSet, HashMap, HashSet};

/// What the page asked for, as far as filter lists care.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    Script,
    Image,
    Stylesheet,
    Xhr,
    Subdocument,
    Media,
    Font,
    Websocket,
    Ping,
    Object,
    Other,
}

impl Kind {
    fn bit(self) -> u16 {
        1 << (self as u16)
    }
    fn from_option(name: &str) -> Option<Kind> {
        Some(match name {
            "script" => Kind::Script,
            "image" => Kind::Image,
            "stylesheet" | "css" => Kind::Stylesheet,
            "xmlhttprequest" | "xhr" => Kind::Xhr,
            "subdocument" | "frame" => Kind::Subdocument,
            "media" => Kind::Media,
            "font" => Kind::Font,
            "websocket" => Kind::Websocket,
            "ping" | "beacon" => Kind::Ping,
            "object" | "object-subrequest" => Kind::Object,
            "other" => Kind::Other,
            _ => return None,
        })
    }
}

const ALL_KINDS: u16 = (1 << 11) - 1;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Party {
    Any,
    Third,
    First,
}

#[derive(Debug, Clone, PartialEq)]
struct Rule {
    /// The pattern, lower-cased unless `match_case`. `*` and `^` keep their meaning.
    pattern: String,
    /// `||` — the pattern starts at a host boundary.
    host_anchor: bool,
    /// `|` at the start — the pattern starts at the start of the URL.
    start_anchor: bool,
    /// `|` at the end — the pattern ends at the end of the URL.
    end_anchor: bool,
    kinds: u16,
    party: Party,
    /// `domain=` includes and excludes (page hosts).
    include: Vec<String>,
    exclude: Vec<String>,
    match_case: bool,
    important: bool,
    /// The list line, for "why was this blocked".
    text: String,
}

/// One request to check.
#[derive(Debug, Clone)]
pub struct Request<'a> {
    pub url: &'a str,
    /// Host of the URL, lower-cased.
    pub host: &'a str,
    /// Host of the page that made the request (the tab's top-level page), lower-cased.
    pub page_host: &'a str,
    pub kind: Kind,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Stats {
    pub rules: usize,
    pub exceptions: usize,
    pub skipped: usize,
    /// Element-hiding rules and their exceptions kept.
    pub cosmetic: usize,
}

/// Generic element-hiding selectors kept (EasyList has a few thousand).
pub const MAX_GENERIC: usize = 6_000;
/// Site-specific (host, selector) pairs kept.
pub const MAX_SPECIFIC: usize = 80_000;
/// Selectors per CSS rule: Chromium drops a whole rule when one selector in it is invalid, so one
/// bad selector costs a group, not the whole sheet.
pub const CSS_GROUP: usize = 500;

/// YouTube's ad slots, hidden on youtube.com whatever the lists say (they change often there).
/// The video player itself is left alone: hiding parts of it breaks playback.
pub const YOUTUBE_ADS: &[&str] = &[
    "ytd-ad-slot-renderer",
    "#player-ads",
    "#masthead-ad",
    "ytd-promoted-sparkles-web-renderer",
    "ytd-promoted-video-renderer",
    "ytd-display-ad-renderer",
    "ytd-in-feed-ad-layout-renderer",
    "ytd-banner-promo-renderer",
    "ytd-statement-banner-renderer",
    "ytd-companion-slot-renderer",
    "ytd-rich-item-renderer:has(> #content > ytd-ad-slot-renderer)",
    "ytd-engagement-panel-section-list-renderer[target-id=\"engagement-panel-ads\"]",
    ".ytp-ad-overlay-container",
    ".ytp-ad-image-overlay",
    "ytm-promoted-sparkles-web-renderer",
];

/// Element-hiding rules, compiled.
#[derive(Debug, Default)]
struct Cosmetic {
    /// `##sel` for every site (sorted, deduplicated).
    generic: BTreeSet<String>,
    /// `#@#sel`: generic selectors no site hides.
    generic_except: HashSet<String>,
    /// `host##sel`, by host.
    by_host: HashMap<String, Vec<String>>,
    /// `host#@#sel` (and `~host` in a hiding rule), by host.
    except_by_host: HashMap<String, HashSet<String>>,
    specific: usize,
}

/// A compiled set of rules. Rules are indexed by a token so a request checks a handful of
/// candidates, not the whole list.
#[derive(Debug, Default)]
pub struct Engine {
    block: Bucket,
    allow: Bucket,
    cosmetic: Cosmetic,
    pub stats: Stats,
}

#[derive(Debug, Default)]
struct Bucket {
    /// `||host^…` rules by host.
    by_host: HashMap<String, Vec<Rule>>,
    /// Other rules by their rarest-looking token.
    by_token: HashMap<String, Vec<Rule>>,
    /// Rules with no usable token (checked for every request; kept small by the lists).
    generic: Vec<Rule>,
}

impl Bucket {
    fn add(&mut self, r: Rule) {
        if r.host_anchor {
            let host: String = r.pattern.chars().take_while(|c| c.is_ascii_alphanumeric() || *c == '.' || *c == '-' || *c == '_').collect();
            let rest = &r.pattern[host.len()..];
            if !host.is_empty() && (rest.is_empty() || rest.starts_with('^') || rest.starts_with('/')) && !host.contains('*') {
                self.by_host.entry(host).or_default().push(r);
                return;
            }
        }
        match best_token(&r.pattern) {
            Some(t) => self.by_token.entry(t).or_default().push(r),
            None => self.generic.push(r),
        }
    }

    fn find(&self, req: &Request, url_l: &str, tokens: &[&str]) -> Option<&Rule> {
        let check = |r: &&Rule| rule_matches(r, req, url_l);
        // Every suffix of the host: ads.example.com, example.com, com.
        let mut h = req.host;
        loop {
            if let Some(v) = self.by_host.get(h) {
                if let Some(r) = v.iter().find(check) {
                    return Some(r);
                }
            }
            match h.find('.') {
                Some(i) => h = &h[i + 1..],
                None => break,
            }
        }
        for t in tokens {
            if let Some(v) = self.by_token.get(*t) {
                if let Some(r) = v.iter().find(check) {
                    return Some(r);
                }
            }
        }
        self.generic.iter().find(check)
    }

    fn important(&self, req: &Request, url_l: &str, tokens: &[&str]) -> Option<&Rule> {
        // `important` rules are rare; a linear pass over the candidates is fine.
        let check = |r: &&Rule| r.important && rule_matches(r, req, url_l);
        let mut h = req.host;
        loop {
            if let Some(r) = self.by_host.get(h).and_then(|v| v.iter().find(check)) {
                return Some(r);
            }
            match h.find('.') {
                Some(i) => h = &h[i + 1..],
                None => break,
            }
        }
        for t in tokens {
            if let Some(r) = self.by_token.get(*t).and_then(|v| v.iter().find(check)) {
                return Some(r);
            }
        }
        self.generic.iter().find(check)
    }
}

/// Alphanumeric runs of 3+ characters, skipping ones every URL has.
fn tokens(s: &str) -> Vec<&str> {
    const COMMON: &[&str] = &["http", "https", "www", "com", "net", "org", "html", "js"];
    s.split(|c: char| !c.is_ascii_alphanumeric() && c != '%')
        .filter(|t| t.len() >= 3 && !COMMON.contains(t))
        .collect()
}

/// The longest token that is surely whole in the pattern (not touching a `*`).
fn best_token(pattern: &str) -> Option<String> {
    let b = pattern.as_bytes();
    let mut best: Option<&str> = None;
    let mut start = None;
    for i in 0..=b.len() {
        let ok = i < b.len() && (b[i].is_ascii_alphanumeric() || b[i] == b'%');
        match (ok, start) {
            (true, None) => start = Some(i),
            (false, Some(s)) => {
                let tok = &pattern[s..i];
                let before_star = s > 0 && b[s - 1] == b'*';
                let after_star = i < b.len() && b[i] == b'*';
                // A token at the very start or end of an unanchored pattern may be part of a longer word.
                if tok.len() >= 3 && !before_star && !after_star && s > 0 && i < b.len() && !["http", "https", "www", "com", "net", "org", "html", "js"].contains(&tok) && best.is_none_or(|x| tok.len() > x.len()) {
                    best = Some(tok);
                }
                start = None;
            }
            _ => {}
        }
    }
    best.map(str::to_string)
}

impl Engine {
    /// Compiles filter-list text. Can be called with several lists joined.
    #[cfg(test)]
    pub fn parse(text: &str) -> Engine {
        let mut e = Engine::default();
        e.add_list(text);
        e
    }

    pub fn add_list(&mut self, text: &str) {
        for line in text.lines() {
            match parse_line(line) {
                Parsed::Rule(r, true) => {
                    self.stats.exceptions += 1;
                    self.allow.add(r);
                }
                Parsed::Rule(r, false) => {
                    self.stats.rules += 1;
                    self.block.add(r);
                }
                Parsed::Cosmetic(c) => {
                    if self.add_cosmetic(c) {
                        self.stats.cosmetic += 1;
                    } else {
                        self.stats.skipped += 1;
                    }
                }
                Parsed::Skipped => self.stats.skipped += 1,
                Parsed::Comment => {}
            }
        }
    }

    /// Adds `||host^` for each host (Lens's built-in list and the person's own hosts).
    pub fn add_hosts(&mut self, hosts: &[&str]) {
        for h in hosts {
            let h = h.trim().to_ascii_lowercase();
            if !h.is_empty() && h.chars().all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-') {
                if let Parsed::Rule(r, false) = parse_line(&format!("||{h}^")) {
                    self.stats.rules += 1;
                    self.block.add(r);
                }
            }
        }
    }

    /// The rule that blocks this request, if any (exceptions win unless the rule is `important`).
    pub fn check(&self, req: &Request) -> Option<&str> {
        let url_l = req.url.to_ascii_lowercase();
        let toks = tokens(&url_l);
        if let Some(r) = self.block.important(req, &url_l, &toks) {
            return Some(&r.text);
        }
        let hit = self.block.find(req, &url_l, &toks)?;
        if self.allow.find(req, &url_l, &toks).is_some() {
            return None;
        }
        Some(&hit.text)
    }

    /// Files one element-hiding rule. False when it can't be used or a cap is reached.
    fn add_cosmetic(&mut self, c: CosmeticRule) -> bool {
        let m = &mut self.cosmetic;
        let includes: Vec<&String> = c.domains.iter().filter(|(_, not)| !not).map(|(d, _)| d).collect();
        let excludes: Vec<&String> = c.domains.iter().filter(|(_, not)| *not).map(|(d, _)| d).collect();
        if c.exception {
            if c.domains.is_empty() {
                m.generic_except.insert(c.selector);
                return true;
            }
            // Only the named hosts count; `~host` in an exception adds nothing Lens uses.
            if includes.is_empty() || m.specific + includes.len() > MAX_SPECIFIC {
                return false;
            }
            for d in includes {
                m.except_by_host.entry(d.clone()).or_default().insert(c.selector.clone());
                m.specific += 1;
            }
            return true;
        }
        if m.specific + includes.len() + excludes.len() > MAX_SPECIFIC {
            return false;
        }
        if includes.is_empty() {
            // Generic, perhaps with sites where it doesn't apply.
            if !m.generic.contains(&c.selector) {
                if m.generic.len() >= MAX_GENERIC {
                    return false;
                }
                m.generic.insert(c.selector.clone());
            }
        } else {
            for d in &includes {
                let v = m.by_host.entry((*d).clone()).or_default();
                if !v.contains(&c.selector) {
                    v.push(c.selector.clone());
                    m.specific += 1;
                }
            }
        }
        // `~sub.site` turns the selector off there, generic copies included: hiding less, never more.
        for d in excludes {
            m.except_by_host.entry(d.clone()).or_default().insert(c.selector.clone());
            m.specific += 1;
        }
        true
    }

    /// The style sheet that hides ad elements on a page at `host`: the generic selectors minus
    /// exceptions, plus the host's own (and its parent domains'), plus YouTube's ad slots on
    /// youtube.com. `CSS_GROUP` selectors to a rule. Empty when there's nothing to hide.
    pub fn cosmetic_css(&self, host: &str) -> String {
        let host = host.trim().trim_end_matches('.').to_ascii_lowercase();
        let m = &self.cosmetic;
        let suffixes = host_suffixes(&host);
        let mut except: HashSet<&str> = m.generic_except.iter().map(String::as_str).collect();
        for h in &suffixes {
            if let Some(x) = m.except_by_host.get(*h) {
                except.extend(x.iter().map(String::as_str));
            }
        }
        let site: Vec<&str> = suffixes.iter().filter_map(|h| m.by_host.get(*h)).flatten().map(String::as_str).collect();
        let youtube: &[&str] = if host_in(&host, &["youtube.com".to_string()]) { YOUTUBE_ADS } else { &[] };
        let mut seen: HashSet<&str> = HashSet::new();
        let sels: Vec<&str> = m.generic.iter().map(String::as_str).chain(site).chain(youtube.iter().copied()).filter(|s| !except.contains(*s) && seen.insert(*s)).collect();
        sels.chunks(CSS_GROUP).map(|g| format!("{}{{display:none!important}}", g.join(","))).collect::<Vec<_>>().join("\n")
    }
}

/// "a.b.example.com" → ["a.b.example.com", "b.example.com", "example.com", "com"].
fn host_suffixes(host: &str) -> Vec<&str> {
    let mut out = Vec::new();
    let mut h = host;
    while !h.is_empty() {
        out.push(h);
        match h.find('.') {
            Some(i) => h = &h[i + 1..],
            None => break,
        }
    }
    out
}

#[derive(Debug, PartialEq)]
struct CosmeticRule {
    /// (host, negated) from the part before `##`; empty for a generic rule.
    domains: Vec<(String, bool)>,
    selector: String,
    exception: bool,
}

enum Parsed {
    Rule(Rule, bool),
    Cosmetic(CosmeticRule),
    Skipped,
    Comment,
}

/// Procedural and action pseudo-classes from extended syntaxes. They aren't CSS, so a browser
/// would drop the whole group they sit in.
const NOT_CSS: &[&str] = &[
    ":-abp-", ":has-text(", ":contains(", ":xpath(", ":matches-css", ":upward(", ":remove(", ":style(", ":matches-path(", ":min-text-length(", ":watch-attr(", ":others(", ":matches-attr(", ":matches-prop(", ":nth-ancestor(", ":if(", ":if-not(", ":remove-attr(", ":remove-class(",
];

/// A selector Lens can put in a style sheet without it escaping its rule.
fn css_selector_ok(sel: &str) -> bool {
    if sel.is_empty() || sel.len() > 1000 || sel.starts_with('+') || sel.starts_with('^') || sel.ends_with('\\') {
        return false;
    }
    if sel.contains(['{', '}', '\n', '\r']) || sel.contains("/*") || sel.contains("*/") {
        return false;
    }
    let l = sel.to_ascii_lowercase();
    !NOT_CSS.iter().any(|p| l.contains(p))
}

/// `domains##selector` or `domains#@#selector`. None when the rule can't be used.
fn parse_cosmetic(line: &str) -> Option<CosmeticRule> {
    let (at, len, exception) = match (line.find("#@#"), line.find("##")) {
        (Some(e), Some(h)) if h < e => (h, 2, false),
        (Some(e), _) => (e, 3, true),
        (None, Some(h)) => (h, 2, false),
        (None, None) => return None,
    };
    let selector = line[at + len..].trim();
    if !css_selector_ok(selector) {
        return None;
    }
    let mut domains = Vec::new();
    let head = line[..at].trim();
    if !head.is_empty() {
        for d in head.split(',') {
            let d = d.trim().to_ascii_lowercase();
            let (not, name) = match d.strip_prefix('~') {
                Some(n) => (true, n.to_string()),
                None => (false, d),
            };
            let name = name.trim_end_matches('.').to_string();
            // `google.*`, regexes and the like aren't hosts this matcher knows. Dropping one could
            // turn a site rule into a generic one, so the whole rule is skipped instead.
            if name.is_empty() || !name.chars().all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-' || c == '_') {
                return None;
            }
            domains.push((name, not));
        }
    }
    Some(CosmeticRule { domains, selector: selector.to_string(), exception })
}

fn parse_line(raw: &str) -> Parsed {
    let line = raw.trim();
    if line.is_empty() || line.starts_with('!') || line.starts_with('[') {
        return Parsed::Comment;
    }
    // Extended cosmetic, HTML and scriptlet filters: not supported.
    if ["#?#", "#$#", "#%#", "#@?#", "#@$#", "#@%#", "$$", "$@$"].iter().any(|m| line.contains(m)) {
        return Parsed::Skipped;
    }
    // Element hiding.
    if line.contains("##") || line.contains("#@#") {
        return match parse_cosmetic(line) {
            Some(c) => Parsed::Cosmetic(c),
            None => Parsed::Skipped,
        };
    }
    let (exception, body) = match line.strip_prefix("@@") {
        Some(b) => (true, b),
        None => (false, line),
    };
    // Regular expressions: not supported.
    if body.starts_with('/') && body.len() > 2 && body[1..].contains('/') && (body.ends_with('/') || body.contains("/$")) {
        return Parsed::Skipped;
    }
    let (pat, opts) = match body.rfind('$') {
        // A `$` inside the path part of a pattern is rare; options follow the last one.
        Some(i) if !body[i + 1..].contains('/') => (&body[..i], Some(&body[i + 1..])),
        _ => (body, None),
    };
    let mut r = Rule { pattern: String::new(), host_anchor: false, start_anchor: false, end_anchor: false, kinds: ALL_KINDS, party: Party::Any, include: vec![], exclude: vec![], match_case: false, important: false, text: clip(line, 200) };
    if let Some(opts) = opts {
        let mut pos: u16 = 0;
        let mut neg: u16 = 0;
        for o in opts.split(',') {
            let o = o.trim().to_ascii_lowercase();
            let (not, name) = match o.strip_prefix('~') {
                Some(n) => (true, n.to_string()),
                None => (false, o.clone()),
            };
            if let Some(k) = Kind::from_option(&name) {
                if not {
                    neg |= k.bit();
                } else {
                    pos |= k.bit();
                }
                continue;
            }
            match (not, name.as_str()) {
                (false, "third-party" | "3p") | (true, "first-party" | "1p") => r.party = Party::Third,
                (true, "third-party" | "3p") | (false, "first-party" | "1p") => r.party = Party::First,
                (false, "match-case") => r.match_case = true,
                (false, "important") => r.important = true,
                (false, n) if n.starts_with("domain=") || n.starts_with("from=") => {
                    let list = n.split_once('=').map(|(_, v)| v).unwrap_or("");
                    for d in list.split('|').filter(|d| !d.is_empty()) {
                        match d.strip_prefix('~') {
                            Some(x) => r.exclude.push(x.to_string()),
                            None => r.include.push(d.to_string()),
                        }
                    }
                }
                _ => return Parsed::Skipped,
            }
        }
        r.kinds = if pos != 0 { pos } else { ALL_KINDS & !neg };
        if r.kinds == 0 {
            return Parsed::Skipped;
        }
    }
    let mut p = pat;
    if let Some(x) = p.strip_prefix("||") {
        r.host_anchor = true;
        p = x;
    } else if let Some(x) = p.strip_prefix('|') {
        r.start_anchor = true;
        p = x;
    }
    if let Some(x) = p.strip_suffix('|') {
        r.end_anchor = true;
        p = x;
    }
    let p = p.trim_start_matches('*');
    if p.is_empty() || p == "^" {
        // A rule that matches everything (with only options) is too broad to trust.
        return Parsed::Skipped;
    }
    r.pattern = if r.match_case { p.to_string() } else { p.to_ascii_lowercase() };
    Parsed::Rule(r, exception)
}

fn clip(s: &str, n: usize) -> String {
    s.chars().take(n).collect()
}

/// The registrable part of a host ("ads.example.co.uk" → "example.co.uk"), approximated with a
/// short list of two-part suffixes instead of the full public suffix list.
pub fn site_of(host: &str) -> &str {
    const TWO_PART: &[&str] = &[
        "co.uk", "org.uk", "ac.uk", "gov.uk", "com.au", "net.au", "org.au", "co.nz", "co.jp", "ne.jp", "or.jp", "co.kr", "com.br", "com.cn", "com.mx", "com.tr", "co.in", "co.za", "com.sg", "com.hk", "com.tw", "github.io", "blogspot.com", "herokuapp.com", "cloudfront.net", "azurewebsites.net", "pages.dev", "vercel.app", "netlify.app",
    ];
    let parts: Vec<&str> = host.rsplitn(4, '.').collect();
    if parts.len() < 2 {
        return host;
    }
    let last2 = &host[host.len() - parts[0].len() - parts[1].len() - 1..];
    let n = if TWO_PART.contains(&last2) { 3 } else { 2 };
    if parts.len() < n {
        return host;
    }
    let keep: usize = parts[..n].iter().map(|p| p.len()).sum::<usize>() + n - 1;
    &host[host.len() - keep..]
}

fn host_in(host: &str, list: &[String]) -> bool {
    list.iter().any(|d| host == d || (host.len() > d.len() && host.ends_with(d.as_str()) && host.as_bytes()[host.len() - d.len() - 1] == b'.'))
}

fn rule_matches(r: &Rule, req: &Request, url_l: &str) -> bool {
    if r.kinds & req.kind.bit() == 0 {
        return false;
    }
    match r.party {
        Party::Any => {}
        Party::Third if site_of(req.host) == site_of(req.page_host) => return false,
        Party::First if site_of(req.host) != site_of(req.page_host) => return false,
        _ => {}
    }
    if !r.include.is_empty() && !host_in(req.page_host, &r.include) {
        return false;
    }
    if host_in(req.page_host, &r.exclude) {
        return false;
    }
    let url = if r.match_case { req.url } else { url_l };
    if r.host_anchor {
        // Try the pattern at each host-label boundary.
        let scheme_end = url.find("://").map(|i| i + 3).unwrap_or(0);
        let host_end = scheme_end + req.host.len().min(url.len() - scheme_end);
        let mut starts = vec![scheme_end];
        for (i, c) in url[scheme_end..host_end].char_indices() {
            if c == '.' {
                starts.push(scheme_end + i + 1);
            }
        }
        return starts.into_iter().any(|s| glob(r.pattern.as_bytes(), &url.as_bytes()[s..], r.end_anchor));
    }
    if r.start_anchor {
        return glob(r.pattern.as_bytes(), url.as_bytes(), r.end_anchor);
    }
    (0..url.len()).any(|s| glob(r.pattern.as_bytes(), &url.as_bytes()[s..], r.end_anchor))
}

fn is_sep(c: u8) -> bool {
    !(c.is_ascii_alphanumeric() || matches!(c, b'_' | b'-' | b'.' | b'%'))
}

/// Matches `pat` at the start of `s`. `*` = any run, `^` = a separator or the end.
fn glob(pat: &[u8], s: &[u8], end_anchor: bool) -> bool {
    // Iterative with backtracking to the last `*` (no recursion, linear-ish).
    let (mut p, mut i) = (0usize, 0usize);
    let mut star: Option<(usize, usize)> = None;
    loop {
        if p == pat.len() {
            if !end_anchor || i == s.len() {
                return true;
            }
        } else {
            match pat[p] {
                b'*' => {
                    star = Some((p, i));
                    p += 1;
                    continue;
                }
                b'^' => {
                    if i == s.len() {
                        // `^` matches the end of the address.
                        p += 1;
                        continue;
                    }
                    if is_sep(s[i]) {
                        p += 1;
                        i += 1;
                        continue;
                    }
                }
                c => {
                    if i < s.len() && s[i] == c {
                        p += 1;
                        i += 1;
                        continue;
                    }
                }
            }
        }
        match star {
            Some((sp, si)) if si < s.len() => {
                star = Some((sp, si + 1));
                p = sp + 1;
                i = si + 1;
            }
            _ => return false,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn req<'a>(url: &'a str, host: &'a str, page: &'a str, kind: Kind) -> Request<'a> {
        Request { url, host, page_host: page, kind }
    }

    const LIST: &str = "! Title: Test list\n\
[Adblock Plus 2.0]\n\
||ads.example^\n\
||tracker.test^$third-party\n\
/banner/*/img^\n\
|https://exact.test/pixel.gif|\n\
||cdn.test/ads/$script,domain=news.test|~sports.news.test\n\
@@||ads.example/allowed/\n\
||important.test^$important\n\
@@||important.test^\n\
example.com##.ad-banner\n\
/^https?:\\/\\/regex/$script\n\
||redirected.test^$redirect=noopjs\n\
-ad-unit-\n\
||fonts.test^$~font\n";

    #[test]
    fn parses_and_skips_what_it_does_not_understand() {
        let e = Engine::parse(LIST);
        assert_eq!(e.stats.exceptions, 2);
        assert_eq!(e.stats.skipped, 2, "regex and redirect rules are skipped");
        assert_eq!(e.stats.rules, 8);
        assert_eq!(e.stats.cosmetic, 1, "the element-hiding rule is kept");
    }

    const HIDING: &str = "##.ad-box\n\
##div[id^=\"google_ads_\"]\n\
##.ad-box\n\
news.test##.promo\n\
news.test,shop.test##.sponsored\n\
~safe.test##.generic-but-not-there\n\
news.test,~sports.news.test##.wide\n\
#@#.never-hidden\n\
##.never-hidden\n\
news.test#@#.ad-box\n\
example.test#?#.ad:-abp-has(.x)\n\
example.test#$#.ad { color: red }\n\
example.test#%#//scriptlet('abort')\n\
example.test$$script[tag-content=\"ad\"]\n\
##.x:has-text(Sponsored)\n\
##.evil{background:url(x)}\n\
google.*##.wildcard-site\n\
||ads.example^\n";

    #[test]
    fn parses_element_hiding_and_skips_extended_syntax() {
        let e = Engine::parse(HIDING);
        assert_eq!(e.stats.rules, 1);
        assert_eq!(e.stats.cosmetic, 10);
        assert_eq!(e.stats.skipped, 7, "#?#, #$#, #%#, $$, procedural, CSS escape and wildcard sites");
        assert_eq!(parse_cosmetic("a.test,~b.a.test##.x"), Some(CosmeticRule { domains: vec![("a.test".into(), false), ("b.a.test".into(), true)], selector: ".x".into(), exception: false }));
        assert_eq!(parse_cosmetic("a.test#@#.x").map(|c| c.exception), Some(true));
        assert_eq!(parse_cosmetic("##"), None, "an empty selector");
    }

    #[test]
    fn cosmetic_css_joins_generic_site_and_exceptions() {
        let e = Engine::parse(HIDING);
        let other = e.cosmetic_css("www.other.test");
        assert!(other.ends_with("{display:none!important}"));
        assert!(other.contains(".ad-box") && other.contains("div[id^=\"google_ads_\"]") && other.contains(".generic-but-not-there"));
        assert!(!other.contains(".promo") && !other.contains(".sponsored"), "site rules stay on their site");
        assert!(!other.contains(".never-hidden"), "#@# turns a generic selector off everywhere");
        assert_eq!(other.matches(".ad-box").count(), 1, "deduplicated");

        let news = e.cosmetic_css("www.news.test");
        assert!(news.contains(".promo") && news.contains(".sponsored") && news.contains(".wide"), "subdomains get the site's rules");
        assert!(!news.contains(".ad-box"), "news.test#@# turns it off there");
        assert!(!e.cosmetic_css("sports.news.test").contains(".wide"), "~sub.site is left out");
        assert!(e.cosmetic_css("shop.test").contains(".sponsored"));
        assert!(!e.cosmetic_css("safe.test").contains(".generic-but-not-there"));
        assert!(!other.contains("evil") && !other.contains("wildcard-site") && !other.contains("has-text"));
        assert_eq!(Engine::default().cosmetic_css("site.test"), "", "nothing to hide");
    }

    #[test]
    fn youtube_ad_slots_only_on_youtube() {
        let e = Engine::default();
        let yt = e.cosmetic_css("www.youtube.com");
        for s in ["ytd-ad-slot-renderer", "#player-ads", "ytd-promoted-sparkles-web-renderer", ".ytp-ad-overlay-container"] {
            assert!(yt.contains(s), "{s}");
        }
        assert!(e.cosmetic_css("m.youtube.com").contains("ytd-ad-slot-renderer"));
        assert_eq!(e.cosmetic_css("notyoutube.com"), "");
        let allowed = Engine::parse("youtube.com#@##player-ads");
        assert!(!allowed.cosmetic_css("www.youtube.com").contains("#player-ads"), "list exceptions still apply");
    }

    #[test]
    fn cosmetic_css_groups_selectors_and_stays_bounded() {
        let mut text = String::new();
        for i in 0..(MAX_GENERIC + 500) {
            text.push_str(&format!("##.ad-{i}\n"));
        }
        for i in 0..1_200 {
            text.push_str(&format!("site{i}.test##.s\n"));
        }
        let e = Engine::parse(&text);
        assert_eq!(e.stats.skipped, 500, "past the generic cap");
        let css = e.cosmetic_css("site7.test");
        let groups: Vec<&str> = css.lines().collect();
        assert_eq!(groups.len(), (MAX_GENERIC + 1).div_ceil(CSS_GROUP));
        assert!(groups.iter().all(|g| g.matches(',').count() < CSS_GROUP && g.ends_with("{display:none!important}")));
        assert!(css.contains(".ad-0,") && !css.contains(".ad-6000") && css.ends_with("\n.s{display:none!important}"));
    }

    #[test]
    fn host_anchors_cover_subdomains_only_at_label_boundaries() {
        let e = Engine::parse(LIST);
        assert!(e.check(&req("https://ads.example/x.js", "ads.example", "site.test", Kind::Script)).is_some());
        assert!(e.check(&req("https://a.ads.example/x.js", "a.ads.example", "site.test", Kind::Script)).is_some());
        assert!(e.check(&req("https://badads.example/x.js", "badads.example", "site.test", Kind::Script)).is_none());
        assert!(e.check(&req("https://ads.examples/x.js", "ads.examples", "site.test", Kind::Script)).is_none());
    }

    #[test]
    fn exceptions_win_unless_important() {
        let e = Engine::parse(LIST);
        assert!(e.check(&req("https://ads.example/allowed/a.png", "ads.example", "site.test", Kind::Image)).is_none());
        assert!(e.check(&req("https://important.test/a", "important.test", "site.test", Kind::Image)).is_some());
    }

    #[test]
    fn third_party_and_domain_options() {
        let e = Engine::parse(LIST);
        assert!(e.check(&req("https://tracker.test/p", "tracker.test", "news.test", Kind::Image)).is_some());
        assert!(e.check(&req("https://www.tracker.test/p", "www.tracker.test", "tracker.test", Kind::Image)).is_none(), "first party");
        assert!(e.check(&req("https://cdn.test/ads/a.js", "cdn.test", "news.test", Kind::Script)).is_some());
        assert!(e.check(&req("https://cdn.test/ads/a.js", "cdn.test", "www.news.test", Kind::Script)).is_some());
        assert!(e.check(&req("https://cdn.test/ads/a.js", "cdn.test", "sports.news.test", Kind::Script)).is_none());
        assert!(e.check(&req("https://cdn.test/ads/a.js", "cdn.test", "other.test", Kind::Script)).is_none());
        assert!(e.check(&req("https://cdn.test/ads/a.png", "cdn.test", "news.test", Kind::Image)).is_none(), "script only");
    }

    #[test]
    fn wildcards_separators_and_anchors() {
        let e = Engine::parse(LIST);
        assert!(e.check(&req("https://x.test/banner/top/img?a=1", "x.test", "x.test", Kind::Image)).is_some());
        assert!(e.check(&req("https://x.test/banner/top/imgs", "x.test", "x.test", Kind::Image)).is_none(), "^ needs a separator");
        assert!(e.check(&req("https://x.test/banner/top/img", "x.test", "x.test", Kind::Image)).is_some(), "^ matches the end");
        assert!(e.check(&req("https://exact.test/pixel.gif", "exact.test", "a.test", Kind::Image)).is_some());
        assert!(e.check(&req("https://exact.test/pixel.gif?x", "exact.test", "a.test", Kind::Image)).is_none());
        assert!(e.check(&req("https://y.test/p-ad-unit-3.js", "y.test", "y.test", Kind::Script)).is_some());
    }

    #[test]
    fn negated_types() {
        let e = Engine::parse(LIST);
        assert!(e.check(&req("https://fonts.test/a.css", "fonts.test", "a.test", Kind::Stylesheet)).is_some());
        assert!(e.check(&req("https://fonts.test/a.woff2", "fonts.test", "a.test", Kind::Font)).is_none());
    }

    #[test]
    fn built_in_hosts_join_the_engine() {
        let mut e = Engine::default();
        e.add_hosts(&["doubleclick.net", "bad host!", ""]);
        assert_eq!(e.stats.rules, 1);
        assert!(e.check(&req("https://ad.doubleclick.net/x", "ad.doubleclick.net", "a.test", Kind::Script)).is_some());
        assert!(e.check(&req("https://notdoubleclick.net/x", "notdoubleclick.net", "a.test", Kind::Script)).is_none());
    }

    #[test]
    fn sites_are_registrable_domains() {
        assert_eq!(site_of("a.b.example.com"), "example.com");
        assert_eq!(site_of("www.bbc.co.uk"), "bbc.co.uk");
        assert_eq!(site_of("localhost"), "localhost");
        assert_eq!(site_of("example.com"), "example.com");
        assert_eq!(site_of("user.github.io"), "user.github.io");
    }

    #[test]
    fn glob_is_safe_on_hostile_patterns() {
        // Many stars must not blow up.
        let e = Engine::parse("*a*a*a*a*a*a*a*a*a*a*b$script");
        let long = format!("https://x.test/{}", "a".repeat(5000));
        assert!(e.check(&req(&long, "x.test", "x.test", Kind::Script)).is_none());
    }

    #[test]
    fn a_large_list_checks_fast() {
        let mut text = String::new();
        for i in 0..60_000 {
            text.push_str(&format!("||host{i}.test^\n/path{i}/ad^\n"));
        }
        let e = Engine::parse(&text);
        let t = std::time::Instant::now();
        for i in 0..2_000 {
            let u = format!("https://clean{i}.example/page/{i}/index.js");
            let h = format!("clean{i}.example");
            assert!(e.check(&req(&u, &h, "site.test", Kind::Script)).is_none());
        }
        assert!(t.elapsed().as_millis() < 2_000, "2000 checks took {:?}", t.elapsed());
        assert!(e.check(&req("https://host59999.test/x", "host59999.test", "a.test", Kind::Script)).is_some());
        assert!(e.check(&req("https://a.test/path777/ad?x=1", "a.test", "a.test", Kind::Script)).is_some());
    }
}
