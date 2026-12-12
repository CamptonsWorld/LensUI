//! "Report a problem" (docs/REPORTING.md): builds the text a person can send to the Lens issue
//! tracker. Lens sends it only when the person presses Send (to the report relay, `RELAY_URL`,
//! which files it privately for Campton; no account needed). Otherwise they open a prefilled
//! GitHub issue, copy the report, or save it as a file.
//!
//! Everything shown in the preview is exactly what is shared, and all of it has been through the
//! Tester Hub's redaction (`tester::redact_text`: user-profile paths, other `C:\Users\<name>`
//! paths, e-mail addresses, API keys and tokens, `password=`-style values).

use serde::{Deserialize, Serialize};
use std::path::PathBuf;

/// What the person typed and what they chose to attach.
#[derive(Debug, Clone, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", default)]
pub struct ReportRequest {
    /// "problem" (default), "idea" or "feedback". Picks the issue label, the title and the headings.
    pub kind: String,
    pub what_happened: String,
    pub steps: String,
    /// Lens version, Windows build, WebView2, displays.
    pub include_system: bool,
    /// The last 200 lines of the session log.
    pub include_log: bool,
    /// The newest crash report, if there is one.
    pub include_crash: bool,
    /// The read-only self-test.
    pub include_self_test: bool,
    /// Which features are on (no text, paths, names or keys).
    pub include_settings: bool,
}

#[derive(Debug, Clone, Default, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ReportPreview {
    pub title: String,
    /// The whole report (Markdown), redacted.
    pub text: String,
    /// The GitHub "new issue" link: the whole report when it fits, otherwise a short body that
    /// asks the person to paste the full report (which the app copies to the clipboard first).
    pub issue_url: String,
    /// True when `issue_url` carries only part of `text`.
    pub needs_paste: bool,
}

/// The attachments, already read (and still unredacted; `preview` redacts).
#[derive(Debug, Clone, Default)]
pub struct Gathered {
    pub system: Option<String>,
    pub log: Option<String>,
    pub crash: Option<String>,
    pub self_test: Option<String>,
    pub settings: Option<String>,
}

pub const LOG_LINES: usize = 200;
/// Body length that keeps the issue URL well under browsers' and GitHub's limits once encoded.
pub const MAX_URL_BODY: usize = 5000;
const REPO_ISSUES: &str = "https://github.com/CamptonsWorld/LensUI/issues/new";

/// The three kinds of report: (kind, GitHub label, heading for what the person wrote, title when empty).
const KINDS: [(&str, &str, &str, &str); 3] = [
    ("problem", "bug", "What happened", "Problem report"),
    ("idea", "enhancement", "The idea", "Idea"),
    ("feedback", "feedback", "Feedback", "Feedback"),
];

/// Label, heading and empty title for a kind; anything unknown is a problem report.
pub fn kind_info(kind: &str) -> (&'static str, &'static str, &'static str) {
    let k = KINDS.iter().find(|k| k.0 == kind).unwrap_or(&KINDS[0]);
    (k.1, k.2, k.3)
}

/// Reads what the request asked for. `self_test` comes from the async self-test command.
pub fn gather(req: &ReportRequest, self_test: Option<String>) -> Gathered {
    Gathered {
        system: req.include_system.then(system_text),
        log: req.include_log.then(|| {
            let ring = crate::tester::ring().lock().unwrap_or_else(|e| e.into_inner()).render();
            last_lines(&ring, LOG_LINES)
        }),
        crash: if req.include_crash {
            crate::win_crash::list_crash_reports()
                .first()
                .and_then(|c| crate::win_crash::read_crash_report(&c.name).ok())
                .map(|t| truncate_chars(&t, 6000))
        } else {
            None
        },
        self_test: if req.include_self_test { self_test } else { None },
        settings: if req.include_settings {
            std::fs::read_to_string(crate::config::config_path()).ok().map(|t| settings_summary(&t))
        } else {
            None
        },
    }
}

fn system_text() -> String {
    format!(
        "Lens {}\nWindows {}\nWebView2 {}",
        env!("CARGO_PKG_VERSION"),
        crate::commands::misc::windows_build_string(),
        tauri::webview_version().unwrap_or_else(|_| "unknown".into())
    )
}

/// Builds the preview from what was gathered. Pure apart from the user-profile lookup.
pub fn preview(req: &ReportRequest, g: &Gathered) -> ReportPreview {
    build(req, g, crate::tester::user_profile().as_deref())
}

/// Pure: the report text, title and issue link (unit-tested).
pub fn build(req: &ReportRequest, g: &Gathered, profile: Option<&str>) -> ReportPreview {
    let red = |s: &str| crate::tester::redact_text(s, profile);
    let what = req.what_happened.trim();
    let (label, heading, empty_title) = kind_info(&req.kind);
    let title = red(&title_or(what, empty_title));
    let mut out = String::new();
    out.push_str(&format!("### {heading}\n\n"));
    out.push_str(if what.is_empty() { "_(not filled in)_" } else { what });
    out.push_str("\n\n");
    if !req.steps.trim().is_empty() {
        out.push_str("### Steps to reproduce\n\n");
        out.push_str(req.steps.trim());
        out.push_str("\n\n");
    }
    let mut section = |name: &str, body: &Option<String>| {
        if let Some(b) = body.as_deref().map(str::trim).filter(|b| !b.is_empty()) {
            out.push_str(&format!("### {name}\n\n```\n{}\n```\n\n", b.replace("```", "'''")));
        }
    };
    section("System", &g.system);
    section("Self-test", &g.self_test);
    section("Settings (which features are on)", &g.settings);
    section("Latest crash report", &g.crash);
    section(&format!("Session log (last {LOG_LINES} lines)"), &g.log);
    out.push_str("_Sent from Lens › Help & Feedback. Lens removed user names, e-mail addresses and keys before showing this._\n");
    let text = red(&out);
    let (issue_url, needs_paste) = issue_link_labelled(label, &title, &text);
    ReportPreview { title, text, issue_url, needs_paste }
}

/// A short title from the first line of "what happened".
pub fn title_or(what: &str, empty: &str) -> String {
    let first = what.lines().map(str::trim).find(|l| !l.is_empty()).unwrap_or("");
    if first.is_empty() {
        return empty.into();
    }
    let t = truncate_chars(first, 80);
    if t.len() < first.len() {
        format!("{}…", t.trim_end())
    } else {
        t
    }
}

/// Pure: the "new issue" link. The whole report goes in the URL when it fits; otherwise the
/// body keeps "what happened" and asks for the rest to be pasted.
/// The label is the report's kind: "bug", "enhancement" or "feedback".
pub fn issue_link_labelled(label: &str, title: &str, text: &str) -> (String, bool) {
    let fits = text.len() <= MAX_URL_BODY;
    let body = if fits {
        text.to_string()
    } else {
        let head = text.split("\n### System").next().unwrap_or(text);
        format!(
            "{}\n\n**The full report is on your clipboard — paste it below this line.**\n\n",
            truncate_chars(head, MAX_URL_BODY - 200)
        )
    };
    (format!("{REPO_ISSUES}?labels={}&title={}&body={}", pct(label), pct(title), pct(&body)), !fits)
}

/// Where Send posts the report: a small relay (tools/report-relay) that files it as an issue in a
/// private repository only Campton can read. It needs no account and keeps no copy.
pub const RELAY_URL: &str = "https://lens-report-relay.lensdesktop.workers.dev/v1/report";
/// The relay refuses anything bigger; the session log is the biggest part and stays well under.
pub const MAX_SEND: usize = 60_000;

/// Pure: an optional reply address. Empty is fine; anything else must look like one address.
pub fn valid_contact(contact: &str) -> bool {
    let c = contact.trim();
    if c.is_empty() {
        return true;
    }
    let Some((user, host)) = c.split_once('@') else { return false };
    c.len() <= 254
        && !user.is_empty()
        && !host.contains('@')
        && host.contains('.')
        && !host.starts_with('.')
        && !host.ends_with('.')
        && !c.contains(char::is_whitespace)
}

/// Pure: what Send posts. The text is the preview, exactly; the reply address travels beside it
/// (never inside the report, whose redaction would remove it).
pub fn send_body(kind: &str, p: &ReportPreview, contact: &str, version: &str) -> Result<serde_json::Value, String> {
    if p.text.len() > MAX_SEND {
        return Err("The report is too long to send. Turn off the self-test or settings, or use Save instead.".into());
    }
    if !valid_contact(contact) {
        return Err("That reply address doesn't look right. Leave it empty if you don't want a reply.".into());
    }
    let (label, _, _) = kind_info(kind);
    Ok(serde_json::json!({ "label": label, "title": p.title, "text": p.text, "contact": contact.trim(), "version": version }))
}

/// Only links to this repository's "new issue" page may be opened by the report window.
pub fn is_issue_url(url: &str) -> bool {
    url.starts_with(&format!("{REPO_ISSUES}?")) && !url.contains(['\n', '\r', ' '])
}

/// Which features are on, from config.json: switches and choices only. Free text, paths, names,
/// lists and anything secret-looking are left out.
pub fn settings_summary(config_json: &str) -> String {
    let Ok(v) = serde_json::from_str::<serde_json::Value>(config_json) else {
        return "config.json could not be read".into();
    };
    let mut lines = Vec::new();
    walk(&v, "", 0, &mut lines);
    lines.sort();
    lines.truncate(120);
    lines.join("\n")
}

fn walk(v: &serde_json::Value, path: &str, depth: usize, out: &mut Vec<String>) {
    let Some(obj) = v.as_object() else { return };
    for (k, val) in obj {
        if crate::tester::is_secret_key(k) || crate::tester::is_content_key(k) {
            continue;
        }
        let p = if path.is_empty() { k.clone() } else { format!("{path}.{k}") };
        match val {
            serde_json::Value::Bool(b) => out.push(format!("{p}: {b}")),
            serde_json::Value::Number(n) => out.push(format!("{p}: {n}")),
            // Short identifier-like values only ("bottom", "obsidian"), never free text.
            serde_json::Value::String(s)
                if s.len() <= 24 && !s.is_empty() && s.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.' | '#')) =>
            {
                out.push(format!("{p}: {s}"))
            }
            serde_json::Value::Object(_) if depth < 2 => walk(val, &p, depth + 1, out),
            _ => {}
        }
    }
}

pub fn last_lines(text: &str, n: usize) -> String {
    let lines: Vec<&str> = text.lines().collect();
    lines[lines.len().saturating_sub(n)..].join("\n")
}

fn truncate_chars(s: &str, max_bytes: usize) -> String {
    if s.len() <= max_bytes {
        return s.to_string();
    }
    let mut cut = max_bytes;
    while !s.is_char_boundary(cut) {
        cut -= 1;
    }
    s[..cut].to_string()
}

fn pct(s: &str) -> String {
    let mut o = String::with_capacity(s.len() * 3);
    for b in s.bytes() {
        if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b'~') {
            o.push(b as char);
        } else {
            o.push_str(&format!("%{:02X}", b));
        }
    }
    o
}

/// Saves the report as `Lens problem report <date>.md` in Downloads (or Lens's own folder when
/// there is no Downloads folder).
pub fn save(text: &str) -> Result<PathBuf, String> {
    let dir = crate::tester::user_profile()
        .map(|p| PathBuf::from(p).join("Downloads"))
        .filter(|p| p.is_dir())
        .unwrap_or_else(|| crate::config::config_dir().join("reports"));
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let stem = format!("Lens problem report {}", crate::tester::fmt_utc_date(crate::tester::now_ms()));
    let path = crate::tester::unique_path(&dir, &stem, "md");
    std::fs::write(&path, text).map_err(|e| e.to_string())?;
    Ok(path)
}

// ------------------------------------------------------------------------- Troubleshoot › Export logs

/// What goes into the "Export logs" zip, already read (and still unredacted; `log_bundle` redacts).
#[derive(Debug, Clone, Default)]
pub struct LogInputs {
    pub system: String,
    pub session_log: String,
    pub lens_log: String,
    /// (file name, text), newest first.
    pub crashes: Vec<(String, String)>,
    pub settings: String,
}

/// What "Export logs" tells the page: where the zip went (user name replaced) and what's in it.
#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LogExport {
    pub path: String,
    pub files: Vec<String>,
}

/// Lines of lens.log kept in the export (the file can grow large between restarts).
pub const LENS_LOG_LINES: usize = 5000;
/// Crash reports kept in the export, newest first.
pub const CRASHES_KEPT: usize = 5;

/// Pure: the files of the "Export logs" zip, every one redacted (user names, paths, e-mail
/// addresses, keys and tokens). Nothing is sent anywhere: the zip is saved in Downloads.
pub fn log_bundle(inp: &LogInputs, profile: Option<&str>) -> Vec<(String, Vec<u8>)> {
    let red = |s: &str| crate::tester::redact_text(s, profile).into_bytes();
    let mut files = vec![(
        "README.txt".to_string(),
        "Lens logs, exported from Settings › Help & Feedback › Troubleshoot.\r\n\r\n\
         Lens removed user names, folder paths with your name in them, e-mail addresses, keys and tokens from every file here.\r\n\
         Nothing was sent anywhere. If someone helping you asks for logs, attach this zip to a GitHub issue or send it to them yourself.\r\n\r\n\
         system.txt        Lens, Windows and WebView2 versions\r\n\
         session-log.txt   this session's log\r\n\
         lens.log          the log file Lens keeps on disk (last 5,000 lines)\r\n\
         settings.txt      which features are on: switches and short choices only, no text, paths, names or keys\r\n\
         crashes\\         the latest crash reports, if Lens has crashed\r\n"
            .as_bytes()
            .to_vec(),
    )];
    files.push(("system.txt".into(), red(&inp.system)));
    files.push(("session-log.txt".into(), red(if inp.session_log.trim().is_empty() { "(empty)" } else { inp.session_log.as_str() })));
    let lens_log = last_lines(&inp.lens_log, LENS_LOG_LINES);
    files.push(("lens.log".into(), red(if lens_log.trim().is_empty() { "(empty)" } else { lens_log.as_str() })));
    files.push(("settings.txt".into(), red(&inp.settings)));
    for (name, text) in inp.crashes.iter().take(CRASHES_KEPT) {
        let safe: String = name.chars().filter(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.')).collect();
        if !safe.is_empty() && !safe.contains("..") {
            files.push((format!("crashes/{safe}"), red(text)));
        }
    }
    files
}

/// Reads everything the export needs from this PC.
pub fn gather_logs() -> LogInputs {
    LogInputs {
        system: system_text(),
        session_log: crate::tester::ring().lock().unwrap_or_else(|e| e.into_inner()).render(),
        lens_log: std::fs::read_to_string(crate::win_crash::log_path()).unwrap_or_default(),
        crashes: crate::win_crash::list_crash_reports()
            .into_iter()
            .take(CRASHES_KEPT)
            .filter_map(|c| crate::win_crash::read_crash_report(&c.name).ok().map(|t| (c.name, t)))
            .collect(),
        settings: std::fs::read_to_string(crate::config::config_path())
            .map(|t| settings_summary(&t))
            .unwrap_or_else(|_| "config.json could not be read".into()),
    }
}

/// Writes `Lens logs <date>.zip` to Downloads (or Lens's own folder) and returns its path and
/// the files inside it.
pub fn export_logs() -> Result<(PathBuf, Vec<String>), String> {
    let dir = crate::tester::user_profile()
        .map(|p| PathBuf::from(p).join("Downloads"))
        .filter(|p| p.is_dir())
        .unwrap_or_else(|| crate::config::config_dir().join("reports"));
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let files = log_bundle(&gather_logs(), crate::tester::user_profile().as_deref());
    let stem = format!("Lens logs {}", crate::tester::fmt_utc_date(crate::tester::now_ms()));
    let path = crate::tester::unique_path(&dir, &stem, "zip");
    let mut f = std::fs::File::create(&path).map_err(|e| e.to_string())?;
    crate::tester::write_zip(&mut f, &files).map_err(|e| e.to_string())?;
    Ok((path, files.into_iter().map(|(n, _)| n).collect()))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn req(what: &str) -> ReportRequest {
        ReportRequest { what_happened: what.into(), ..Default::default() }
    }

    #[test]
    fn a_reply_address_is_optional_but_must_look_like_one() {
        assert!(valid_contact(""));
        assert!(valid_contact("  sam@example.com "));
        for bad in ["sam", "sam@", "@example.com", "sam@example", "sam@@example.com", "sam @example.com", "a@b.c@d.e"] {
            assert!(!valid_contact(bad), "{bad}");
        }
    }

    #[test]
    fn send_posts_the_preview_text_and_the_address_beside_it() {
        let p = ReportPreview { title: "Dock froze".into(), text: "### What happened\n\nDock froze".into(), ..Default::default() };
        let b = send_body("idea", &p, " sam@example.com ", "0.7.0").unwrap();
        assert_eq!(b["label"], "enhancement");
        assert_eq!(b["text"], p.text);
        assert_eq!(b["contact"], "sam@example.com");
        assert!(send_body("problem", &p, "nope", "0.7.0").is_err());
        let big = ReportPreview { text: "x".repeat(MAX_SEND + 1), ..Default::default() };
        assert!(send_body("problem", &big, "", "0.7.0").is_err());
    }

    #[test]
    fn the_preview_is_redacted() {
        let g = Gathered {
            log: Some("opened C:\\Users\\alex\\Documents\\plan.txt; mail alex@example.com; key sk-ant-abc123def456ghi789".into()),
            system: Some("Lens 0.3.0".into()),
            ..Default::default()
        };
        let p = build(&req("Dock froze for C:\\Users\\alex"), &g, Some("C:\\Users\\alex"));
        assert!(!p.text.contains("alex@example.com"), "{}", p.text);
        assert!(!p.text.contains("C:\\Users\\alex"), "{}", p.text);
        assert!(!p.text.contains("sk-ant-abc123"), "{}", p.text);
        assert!(!p.title.contains("C:\\Users\\alex"));
        assert!(p.text.contains("### System"));
    }

    #[test]
    fn only_chosen_parts_are_included() {
        let p = build(&req("x"), &Gathered::default(), None);
        assert!(!p.text.contains("### System"));
        assert!(!p.text.contains("### Session log"));
        assert!(!p.text.contains("### Steps"));
    }

    #[test]
    fn a_short_report_goes_whole_into_the_link() {
        let p = build(&req("Search bar overlaps the clock"), &Gathered::default(), None);
        assert!(!p.needs_paste);
        assert!(p.issue_url.starts_with("https://github.com/CamptonsWorld/LensUI/issues/new?labels=bug&title=Search%20bar"));
        assert!(is_issue_url(&p.issue_url));
    }

    #[test]
    fn a_long_report_is_trimmed_and_asks_for_a_paste() {
        let g = Gathered { log: Some("line\n".repeat(3000)), ..Default::default() };
        let p = build(&req("Crash when switching themes"), &g, None);
        assert!(p.needs_paste);
        assert!(p.text.len() > MAX_URL_BODY);
        assert!(p.issue_url.len() < 16_000, "url is {} bytes", p.issue_url.len());
        assert!(p.issue_url.contains("Crash%20when%20switching%20themes"));
        assert!(p.issue_url.contains("clipboard"));
    }

    #[test]
    fn titles() {
        assert_eq!(title_or("", "Problem report"), "Problem report");
        assert_eq!(title_or("\n  Dock flickers\nmore", "Problem report"), "Dock flickers");
        let long = "a".repeat(200);
        assert!(title_or(&long, "Problem report").chars().count() <= 81);
    }

    #[test]
    fn only_this_repos_issue_page_can_be_opened() {
        assert!(!is_issue_url("https://evil.example/issues/new?x"));
        assert!(!is_issue_url("https://github.com/CamptonsWorld/LensUI/issues/new"));
        assert!(!is_issue_url("https://github.com/CamptonsWorld/LensUI/issues/new?title=a b"));
    }

    #[test]
    fn the_settings_summary_keeps_switches_and_drops_text() {
        let cfg = r#"{"dock":{"edge":"bottom","autohide":true,"iconSize":44,"pinned":[{"path":"C:\\Users\\a\\x.exe"}]},
            "ai":{"apiKey":"sk-123","provider":"ollama"},"notes":"my secret plan","theme":{"preset":"obsidian","customName":"Mum's laptop look"}}"#;
        let s = settings_summary(cfg);
        assert!(s.contains("dock.edge: bottom"));
        assert!(s.contains("dock.autohide: true"));
        assert!(s.contains("dock.iconSize: 44"));
        assert!(s.contains("theme.preset: obsidian"));
        assert!(!s.contains("sk-123"));
        assert!(!s.contains("secret plan"));
        assert!(!s.contains("Mum"));
        assert!(!s.contains("x.exe"));
    }

    #[test]
    fn ideas_and_feedback_get_their_own_label_and_heading() {
        let idea = ReportRequest { kind: "idea".into(), what_happened: "A dark mode for the Shelf".into(), ..Default::default() };
        let p = build(&idea, &Gathered::default(), None);
        assert!(p.issue_url.contains("labels=enhancement&"), "{}", p.issue_url);
        assert!(p.text.starts_with("### The idea"));
        let fb = ReportRequest { kind: "feedback".into(), ..Default::default() };
        let p = build(&fb, &Gathered::default(), None);
        assert!(p.issue_url.contains("labels=feedback&"));
        assert_eq!(p.title, "Feedback");
        let odd = ReportRequest { kind: "<script>".into(), what_happened: "x".into(), ..Default::default() };
        assert!(build(&odd, &Gathered::default(), None).issue_url.contains("labels=bug&"));
    }

    #[test]
    fn the_log_export_is_redacted_and_names_are_safe() {
        let inp = LogInputs {
            system: "Lens 0.6.0".into(),
            session_log: "opened C:\\Users\\alex\\Desktop\\x.txt; key sk-ant-abc123def456ghi789".into(),
            lens_log: format!("{}mail alex@example.com", "old\n".repeat(LENS_LOG_LINES + 10)),
            crashes: (0..8).map(|i| (format!("crash-{i}.txt"), "panic at C:\\Users\\alex".to_string())).chain([("..\\..\\evil".to_string(), "x".to_string())]).collect(),
            settings: "dock.edge: bottom".into(),
        };
        let files = log_bundle(&inp, Some("C:\\Users\\alex"));
        let names: Vec<&str> = files.iter().map(|(n, _)| n.as_str()).collect();
        assert!(names.contains(&"README.txt") && names.contains(&"system.txt") && names.contains(&"lens.log"));
        assert_eq!(names.iter().filter(|n| n.starts_with("crashes/")).count(), CRASHES_KEPT);
        assert!(names.iter().all(|n| !n.contains("..") && !n.contains('\\')));
        for (n, b) in &files {
            let t = String::from_utf8_lossy(b);
            assert!(!t.contains("alex@example.com") && !t.contains("Users\\alex") && !t.contains("sk-ant-abc123"), "{n}: {t}");
        }
        let log = files.iter().find(|(n, _)| n == "lens.log").unwrap();
        assert!(String::from_utf8_lossy(&log.1).lines().count() <= LENS_LOG_LINES);
    }

    #[test]
    fn last_lines_keeps_the_tail() {
        assert_eq!(last_lines("a\nb\nc", 2), "b\nc");
        assert_eq!(last_lines("a", 5), "a");
    }
}
