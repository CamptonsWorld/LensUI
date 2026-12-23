//! Saving things from a page into the person's Downloads folder, listed in Lens Browser's
//! downloads: a YouTube transcript (.txt and .srt, written by Lens) and a page's or post's video
//! (through yt-dlp, which the person sets up themselves).
//!
//! yt-dlp is the one Settings › Transcription points at (media::setup), or yt-dlp on PATH, or one
//! dropped into Lens's tools folder. Lens never downloads it. Video saves stay off until the
//! person has read the note about sites' terms there (`url_terms_acknowledged`), never touch
//! DRM streaming sites, take only the http(s) address of the page that's open (or a post on it),
//! and run yt-dlp directly with the address as one argument, never through a shell.

use std::path::{Path, PathBuf};

use crate::media::setup::TranscribeSettings;

/// The error the UI recognises to offer "Set up video downloads".
pub const NO_YTDLP: &str = "Video downloads need yt-dlp, which isn't on this PC yet.";
pub const NOT_ALLOWED: &str = "Video downloads are off. Turn them on in Settings › Transcription after reading the note about sites' terms.";

/// Sites that stream with DRM or forbid saving: Lens never runs yt-dlp on them.
const NO_SAVE: [&str; 7] = ["netflix.com", "primevideo.com", "disneyplus.com", "twitch.tv", "hulu.com", "max.com", "spotify.com"];

/// Video saves are on once the person read the terms note in Settings › Transcription.
pub fn saves_allowed(s: &TranscribeSettings) -> bool {
    s.url_terms_acknowledged
}

fn host_of(url: &str) -> Option<(String, String)> {
    let u: tauri::Url = url.parse().ok()?;
    let scheme = u.scheme().to_string();
    let host = u.host_str()?.to_ascii_lowercase();
    Some((scheme, host))
}

fn host_in(host: &str, list: &[&str]) -> bool {
    list.iter().any(|d| host == *d || host.ends_with(&format!(".{d}")))
}

/// The site part of a host: the last two labels, with twitter.com counted as x.com.
fn site_key(host: &str) -> String {
    let labels: Vec<&str> = host.trim_end_matches('.').split('.').filter(|l| !l.is_empty()).collect();
    let key = if labels.len() >= 2 { labels[labels.len() - 2..].join(".") } else { host.to_string() };
    if key == "twitter.com" { "x.com".into() } else { key }
}

/// Checks the address a video save asks for: http(s), no user name or password, not a DRM site,
/// and on the same site as the page that's open (`page`). Returns the address to hand yt-dlp.
pub fn accept_url(url: &str, page: &str) -> Result<String, String> {
    let url = url.trim();
    if url.len() > 2000 {
        return Err("That address is too long.".into());
    }
    let u: tauri::Url = url.parse().map_err(|_| "That isn't a web address Lens can save from.".to_string())?;
    if !(u.scheme() == "https" || u.scheme() == "http") || !u.username().is_empty() || u.password().is_some() {
        return Err("Lens saves videos only from web pages.".into());
    }
    let (_, host) = host_of(url).ok_or("That isn't a web address Lens can save from.")?;
    if host_in(&host, &NO_SAVE) {
        return Err("This site doesn't allow saving its videos.".into());
    }
    let (pscheme, phost) = host_of(page).ok_or("Open the page with the video first.")?;
    if !(pscheme == "https" || pscheme == "http") || site_key(&phost) != site_key(&host) {
        return Err("Lens saves only the video on the page you have open.".into());
    }
    Ok(u.to_string())
}

/// yt-dlp's arguments: one video, the person's Downloads folder, a readable name, progress as
/// plain lines Lens can read, the saved path printed at the end, and the address after `--`.
pub fn ytdlp_args(url: &str, out_dir: &Path, ffmpeg: Option<&Path>) -> Vec<String> {
    let mut a: Vec<String> = vec![
        "--ignore-config".into(),
        "--no-playlist".into(),
        "--no-simulate".into(),
        "--no-mtime".into(),
        "--windows-filenames".into(),
        "--newline".into(),
        "--progress".into(),
        "--progress-template".into(),
        "download:lens-progress %(progress.downloaded_bytes)s %(progress.total_bytes)s %(progress.total_bytes_estimate)s".into(),
        "--print".into(),
        "after_move:filepath".into(),
        "-o".into(),
        out_dir.join("%(title).120B [%(id)s].%(ext)s").to_string_lossy().into_owned(),
    ];
    if let Some(f) = ffmpeg {
        a.push("--ffmpeg-location".into());
        a.push(f.to_string_lossy().into_owned());
    }
    a.push("--".into());
    a.push(url.into());
    a
}

/// Reads one of our progress lines (`lens-progress 1024 4096 NA`) as 0.0–1.0.
pub fn parse_progress(line: &str) -> Option<f64> {
    let rest = line.trim().strip_prefix("lens-progress ")?;
    let mut it = rest.split_whitespace().map(|v| v.parse::<f64>().ok().filter(|n| n.is_finite() && *n >= 0.0));
    let done = it.next()??;
    let total = it.next().flatten().or_else(|| it.next().flatten()).filter(|t| *t > 0.0)?;
    Some((done / total).clamp(0.0, 1.0))
}

/// The yt-dlp Lens would run: Settings › Transcription's choice or PATH (media::setup), then
/// %LOCALAPPDATA%\Lens UI\tools and Lens's own tools folder.
pub fn find_ytdlp(s: &TranscribeSettings) -> Option<PathBuf> {
    if let Some(p) = crate::media::setup::resolve_tools(s).ytdlp_path {
        return Some(PathBuf::from(p));
    }
    let exe = if cfg!(windows) { "yt-dlp.exe" } else { "yt-dlp" };
    let mut dirs = Vec::new();
    if let Some(local) = std::env::var_os("LOCALAPPDATA").map(PathBuf::from) {
        dirs.push(local.join("Lens UI").join("tools"));
        dirs.push(local.join("LensUI").join("tools"));
    }
    dirs.push(crate::media::lens_dir().join("tools"));
    dirs.into_iter().map(|d| d.join(exe)).find(|p| p.is_file())
}

/// The person's Downloads folder.
pub fn downloads_dir(app: &tauri::AppHandle) -> PathBuf {
    use tauri::Manager;
    // Settings › Downloads' folder first, like the engine's own downloads (host.rs on_download).
    let chosen = { super::prefs::download_dir(&super::host::rt().state.settings.prefs) };
    if let Some(d) = chosen {
        return d;
    }
    app.path()
        .download_dir()
        .ok()
        .or_else(|| std::env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" }).map(|h| PathBuf::from(h).join("Downloads")))
        .unwrap_or_else(std::env::temp_dir)
}

/// Writes text files (`(ext, text)`, .txt/.srt/.md/.svg only; .svg for a page's QR code) into `dir` as `stem.ext`, never over an
/// existing file. Returns the paths written.
pub fn write_texts(dir: &Path, stem: &str, files: &[(String, String)]) -> Result<Vec<PathBuf>, String> {
    std::fs::create_dir_all(dir).map_err(|e| {
        eprintln!("[Lens UI] browser: downloads folder: {e}");
        "Couldn't open your Downloads folder. Check it still exists.".to_string()
    })?;
    let stem = crate::media::paths::sanitize_stem(stem);
    let mut out = Vec::new();
    for (ext, text) in files.iter().take(4) {
        let ext = ext.trim_start_matches('.').to_ascii_lowercase();
        // Text, captions, and code from Lens chat's code blocks. Never a kind Windows runs on a
        // double-click (.js, .bat, .cmd, .ps1, .vbs, .sh, .exe…).
        if !matches!(
            ext.as_str(),
            "txt" | "srt" | "md" | "csv" | "svg" | "json" | "html" | "css" | "scss" | "xml" | "yaml" | "yml" | "toml" | "sql" | "py" | "ts" | "tsx" | "jsx" | "rs" | "go" | "java" | "kt" | "swift" | "c" | "h" | "cpp" | "hpp" | "cs" | "rb" | "php" | "lua" | "dart"
        ) {
            return Err(format!("Lens doesn't save .{ext} files here."));
        }
        if text.len() > 20_000_000 {
            return Err("That file is too large to save here.".into());
        }
        let path = crate::media::paths::unique_path(dir, &stem, &ext, &|p: &Path| p.exists());
        if !crate::media::paths::is_within(dir, &path) {
            return Err("Lens only saves into your Downloads folder.".into());
        }
        std::fs::write(&path, text).map_err(|e| format!("Couldn't save {} ({e}).", path.display()))?;
        out.push(path);
    }
    Ok(out)
}

/// The largest site zip Site studio may save (a site's pictures are already shrunk to 1400 px).
pub const MAX_SITE_ZIP: usize = 64 * 1024 * 1024;

/// Saves a website that Site studio made into Downloads as `<stem>.zip`, only when the person pressed
/// its download button (docs/plans/site-studio.md). It must really be a zip: a .zip is never run on a
/// double-click, and nothing else is written. Returns the path.
pub fn write_site_zip(dir: &Path, stem: &str, bytes: &[u8]) -> Result<PathBuf, String> {
    // A zip starts with a file entry and ends with the end of its directory (no comment: Site studio's writer adds none).
    if bytes.len() < 22 || !bytes.starts_with(b"PK\x03\x04") || !bytes[bytes.len() - 22..].starts_with(b"PK\x05\x06") {
        return Err("That isn't a zip Lens can save.".into());
    }
    if bytes.len() > MAX_SITE_ZIP {
        return Err("That site is too large to save as a zip. Download it as one HTML file instead.".into());
    }
    std::fs::create_dir_all(dir).map_err(|e| {
        eprintln!("[Lens UI] browser: downloads folder: {e}");
        "Couldn't open your Downloads folder. Check it still exists.".to_string()
    })?;
    let stem = crate::media::paths::sanitize_stem(stem);
    let path = crate::media::paths::unique_path(dir, &stem, "zip", &|p: &Path| p.exists());
    if !crate::media::paths::is_within(dir, &path) {
        return Err("Lens only saves into your Downloads folder.".into());
    }
    std::fs::write(&path, bytes).map_err(|e| format!("Couldn't save {} ({e}).", path.display()))?;
    Ok(path)
}

/// Runs yt-dlp for `url` in the background and reports into the downloads list. Returns the
/// download's id once it has started.
pub fn start(app: &tauri::AppHandle, url: &str, page: &str) -> Result<u64, String> {
    use std::io::{BufRead, BufReader};
    use std::process::Stdio;

    let url = accept_url(url, page)?;
    let settings = crate::media::setup::load_settings();
    if !saves_allowed(&settings) {
        return Err(NOT_ALLOWED.into());
    }
    let ytdlp = find_ytdlp(&settings).ok_or(NO_YTDLP)?;
    let ffmpeg = crate::media::setup::resolve_tools(&settings).ffmpeg_path.map(PathBuf::from);
    let dir = downloads_dir(app);
    std::fs::create_dir_all(&dir).map_err(|e| {
        eprintln!("[Lens UI] browser: downloads folder: {e}");
        "Couldn't open your Downloads folder. Check it still exists.".to_string()
    })?;

    let mut cmd = crate::media::quiet_command(&ytdlp);
    cmd.args(crate::media::ytdlp_js_args(&ytdlp)).args(ytdlp_args(&url, &dir, ffmpeg.as_deref())).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
    let mut child = cmd.spawn().map_err(|e| {
        eprintln!("[Lens UI] browser: yt-dlp didn't start: {e}");
        "Couldn't start yt-dlp. Check it's set up in Settings › Transcription.".to_string()
    })?;
    crate::failsafe::job::adopt(&child); // a download ends with Lens
    let id = super::host::download_add(app, &url, None);
    super::host::download_update(app, id, |d| d.by = "video".into());
    let stdout = child.stdout.take();
    let stderr = child.stderr.take();
    let child = std::sync::Arc::new(std::sync::Mutex::new(child));
    let running = child.clone();
    super::downloads::own(id, move || {
        let _ = running.lock().unwrap_or_else(|e| e.into_inner()).kill();
    });
    let app = app.clone();
    std::thread::spawn(move || {
        let shown = std::sync::Arc::new(std::sync::atomic::AtomicU32::new(0));
        let report = {
            let app = app.clone();
            let shown = shown.clone();
            move |p: f64| {
                // One update per whole percent is plenty for the list.
                let pct = (p * 100.0).floor() as u32;
                if shown.swap(pct, std::sync::atomic::Ordering::Relaxed) != pct {
                    super::host::download_update(&app, id, |d| d.progress = Some(p));
                }
            }
        };
        let err_report = report.clone();
        let err_thread = std::thread::spawn(move || {
            let mut last = String::new();
            if let Some(e) = stderr {
                for line in BufReader::new(e).lines().map_while(Result::ok) {
                    match parse_progress(&line) {
                        Some(p) => err_report(p),
                        None if line.starts_with("ERROR:") => last = line.trim_start_matches("ERROR:").trim().chars().take(200).collect(),
                        None => {}
                    }
                }
            }
            last
        });
        let mut saved: Option<PathBuf> = None;
        if let Some(o) = stdout {
            for line in BufReader::new(o).lines().map_while(Result::ok) {
                match parse_progress(&line) {
                    Some(p) => report(p),
                    None => {
                        let p = PathBuf::from(line.trim());
                        if !line.trim().is_empty() && crate::media::paths::is_within(&dir, &p) {
                            saved = Some(p);
                        }
                    }
                }
            }
        }
        let ok = child.lock().unwrap_or_else(|e| e.into_inner()).wait().map(|s| s.success()).unwrap_or(false);
        let err = err_thread.join().unwrap_or_default();
        let ok = ok && saved.as_ref().is_some_and(|p| p.is_file());
        super::downloads::disown(id);
        super::host::download_update(&app, id, |d| {
            // Cancelled: the list already says so.
            if d.canceled {
                return;
            }
            d.state = if ok { "done".into() } else { "failed".into() };
            d.progress = None;
            if let Some(p) = &saved {
                d.path = Some(p.display().to_string());
            }
            if !ok && !err.is_empty() {
                d.error = Some(err.clone());
            }
        });
    });
    Ok(id)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn site_studio_saves_only_real_zips_into_downloads() {
        let dir = std::env::temp_dir().join(format!("lens-site-zip-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let mut zip = b"PK\x03\x04".to_vec();
        zip.extend(std::iter::repeat(0u8).take(40));
        let mut end = b"PK\x05\x06".to_vec();
        end.extend(std::iter::repeat(0u8).take(18));
        zip.extend(&end);
        // Starts like a zip but has no end of directory: not a whole zip.
        let mut cut = b"PK\x03\x04".to_vec();
        cut.extend(std::iter::repeat(0u8).take(40));
        assert!(write_site_zip(&dir, "x", &cut).is_err(), "a zip cut short isn't saved");
        let a = write_site_zip(&dir, "My café site", &zip).unwrap();
        assert!(a.starts_with(&dir));
        assert_eq!(a.extension().and_then(|e| e.to_str()), Some("zip"));
        let b = write_site_zip(&dir, "My café site", &zip).unwrap();
        assert_ne!(a, b, "a second save never writes over the first");
        assert!(write_site_zip(&dir, "x", b"MZ\x90\x00 not a zip at all, an exe").is_err());
        assert!(write_site_zip(&dir, "x", b"PK\x03\x04").is_err(), "too short to be a zip");
        let c = write_site_zip(&dir, "../../escape", &zip).unwrap();
        assert!(c.starts_with(&dir), "the name can't leave Downloads");
        let _ = std::fs::remove_dir_all(&dir);
    }

    const PAGE_X: &str = "https://x.com/home";

    #[test]
    fn only_the_open_sites_web_addresses_are_accepted() {
        assert_eq!(accept_url("https://x.com/lens/status/123", PAGE_X).unwrap(), "https://x.com/lens/status/123");
        assert!(accept_url("https://twitter.com/lens/status/123", PAGE_X).is_ok(), "twitter.com is x.com");
        assert!(accept_url("https://www.youtube.com/watch?v=abc", "https://www.youtube.com/watch?v=abc").is_ok());
        assert!(accept_url("https://old.reddit.com/r/a/comments/1/x/", "https://www.reddit.com/r/a/").is_ok());
        assert!(accept_url("https://evil.example/v.mp4", PAGE_X).is_err(), "another site");
        assert!(accept_url("file:///C:/Windows/win.ini", PAGE_X).is_err());
        assert!(accept_url("javascript:alert(1)", PAGE_X).is_err());
        assert!(accept_url("https://user:pw@x.com/a/status/1", PAGE_X).is_err());
        assert!(accept_url("--exec=calc", PAGE_X).is_err(), "never an option");
        assert!(accept_url("https://www.netflix.com/watch/1", "https://www.netflix.com/browse").is_err(), "DRM sites");
        assert!(accept_url("https://x.com/a/status/1", "about:blank").is_err());
        assert!(accept_url(&format!("https://x.com/{}", "a".repeat(2100)), PAGE_X).is_err());
    }

    #[test]
    fn ytdlp_gets_one_video_into_downloads_with_the_address_last() {
        let a = ytdlp_args("https://x.com/a/status/1", Path::new("/home/me/Downloads"), None);
        assert!(a.contains(&"--no-playlist".to_string()));
        assert!(a.contains(&"--ignore-config".to_string()), "a config file can't add --exec");
        let o = a.iter().position(|x| x == "-o").unwrap();
        assert!(a[o + 1].ends_with("%(title).120B [%(id)s].%(ext)s"));
        assert!(a[o + 1].starts_with("/home/me/Downloads"));
        assert_eq!(&a[a.len() - 2..], &["--".to_string(), "https://x.com/a/status/1".to_string()]);
        assert!(!a.iter().any(|x| x == "--exec" || x.starts_with("--exec")));
        let f = ytdlp_args("https://x.com/a/status/1", Path::new("/d"), Some(Path::new("/bin/ffmpeg")));
        let i = f.iter().position(|x| x == "--ffmpeg-location").unwrap();
        assert_eq!(f[i + 1], "/bin/ffmpeg");
        assert_eq!(f.last().unwrap(), "https://x.com/a/status/1");
    }

    #[test]
    fn progress_lines_read_as_a_fraction() {
        assert_eq!(parse_progress("lens-progress 512 1024 NA"), Some(0.5));
        assert_eq!(parse_progress("lens-progress 300 NA 1200.0"), Some(0.25));
        assert_eq!(parse_progress("lens-progress 5000 1000 NA"), Some(1.0));
        assert_eq!(parse_progress("lens-progress 10 NA NA"), None);
        assert_eq!(parse_progress("lens-progress 10 0 0"), None);
        assert_eq!(parse_progress("[download] 50% of 10MiB"), None);
        assert_eq!(parse_progress("/home/me/Downloads/a [1].mp4"), None);
    }

    #[test]
    fn saves_wait_for_the_terms_note() {
        let mut s = TranscribeSettings::default();
        assert!(!saves_allowed(&s), "off by default");
        s.url_terms_acknowledged = true;
        assert!(saves_allowed(&s));
    }

    #[test]
    fn transcripts_land_in_the_folder_without_overwriting() {
        let dir = std::env::temp_dir().join(format!("lens-media-dl-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let files = vec![("txt".to_string(), "hello".to_string()), ("srt".to_string(), "1\n00:00:00,000 --> 00:00:01,000\nhello\n".to_string())];
        let a = write_texts(&dir, "Fish: chips? [x]", &files).unwrap();
        assert_eq!(a.len(), 2);
        assert!(a[0].file_name().unwrap().to_string_lossy().ends_with(".txt"));
        assert!(!a[0].to_string_lossy().contains('?'));
        let b = write_texts(&dir, "Fish: chips? [x]", &files).unwrap();
        assert_ne!(a[0], b[0], "a second save gets its own name");
        assert!(write_texts(&dir, "..\\..\\evil", &files).unwrap().iter().all(|p| crate::media::paths::is_within(&dir, p)));
        assert!(write_texts(&dir, "x", &[("exe".into(), "MZ".into())]).is_err());
        assert!(write_texts(&dir, "QR code example.com", &[("svg".into(), "<svg/>".into())]).is_ok());
        // Code from Lens chat saves; kinds Windows runs on a double-click never do.
        assert!(write_texts(&dir, "main", &[("py".into(), "print(1)".into())]).is_ok());
        for bad in ["js", "bat", "cmd", "ps1", "vbs", "sh"] {
            assert!(write_texts(&dir, "x", &[(bad.into(), "x".into())]).is_err(), "{bad}");
        }
        let _ = std::fs::remove_dir_all(&dir);
    }
}
