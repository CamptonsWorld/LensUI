//! "Bring your passwords over" without hunting for menus (2026-12-10, ORION: switching should
//! carry logins "solid and effortless and seamless").
//!
//! Chrome, Edge, Brave and the other Chromium browsers lock saved passwords and cookies to
//! themselves (App-Bound Encryption, Chrome/Edge 127+): no other app can read them without
//! malware tricks, and Lens never tries (import/mod.rs `NEVER`). What every browser does allow is
//! saving the passwords as a file. So Lens:
//!
//! 1. opens that browser straight on its own passwords page (`export_page`), so the person only
//!    presses Export / Download file and Save;
//! 2. watches Downloads, Documents and the Desktop for the new file (`newest_passwords_file`),
//!    reading only its first line to check it is a passwords file, never a value;
//! 3. after Lens has sealed the sign-ins (passwords.rs, DPAPI), deletes the file on request,
//!    because anyone who opens it can read every password (`remove_file`). Lens only deletes a
//!    file it previewed or imported in this run, and only while it still looks like a passwords
//!    file.

use std::collections::HashSet;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, SystemTime};

/// The page in the browser itself where its passwords are saved as a file. `None` for a browser
/// Lens can't open on that page (Safari, Arc's packaged app, Dia): the written steps cover those.
pub fn export_page(browser: &str) -> Option<&'static str> {
    match browser {
        "chrome" | "brave" | "vivaldi" => Some("chrome://password-manager/settings"),
        "edge" => Some("edge://settings/passwords"),
        "opera" | "opera_gx" => Some("opera://settings/passwords"),
        "firefox" => Some("about:logins"),
        _ => None,
    }
}

/// Where each browser's program usually is. Folders come from the environment so tests can feed
/// their own; the first one that exists wins.
pub fn exe_candidates(browser: &str, env: &dyn Fn(&str) -> Option<PathBuf>) -> Vec<PathBuf> {
    let pf = env("ProgramFiles");
    let pf86 = env("ProgramFiles(x86)");
    let local = env("LOCALAPPDATA");
    let under = |base: &Option<PathBuf>, rel: &[&str]| base.as_ref().map(|b| rel.iter().fold(b.clone(), |p, r| p.join(r)));
    let list: Vec<Option<PathBuf>> = match browser {
        "chrome" => vec![
            under(&pf, &["Google", "Chrome", "Application", "chrome.exe"]),
            under(&pf86, &["Google", "Chrome", "Application", "chrome.exe"]),
            under(&local, &["Google", "Chrome", "Application", "chrome.exe"]),
        ],
        "edge" => vec![under(&pf86, &["Microsoft", "Edge", "Application", "msedge.exe"]), under(&pf, &["Microsoft", "Edge", "Application", "msedge.exe"])],
        "brave" => vec![
            under(&pf, &["BraveSoftware", "Brave-Browser", "Application", "brave.exe"]),
            under(&pf86, &["BraveSoftware", "Brave-Browser", "Application", "brave.exe"]),
            under(&local, &["BraveSoftware", "Brave-Browser", "Application", "brave.exe"]),
        ],
        "vivaldi" => vec![under(&local, &["Vivaldi", "Application", "vivaldi.exe"]), under(&pf, &["Vivaldi", "Application", "vivaldi.exe"])],
        "opera" => vec![under(&local, &["Programs", "Opera", "opera.exe"]), under(&pf, &["Opera", "opera.exe"])],
        "opera_gx" => vec![under(&local, &["Programs", "Opera GX", "opera.exe"])],
        "firefox" => vec![under(&pf, &["Mozilla Firefox", "firefox.exe"]), under(&pf86, &["Mozilla Firefox", "firefox.exe"])],
        _ => vec![],
    };
    list.into_iter().flatten().collect()
}

fn system_env(name: &str) -> Option<PathBuf> {
    std::env::var_os(name).map(PathBuf::from)
}

/// Opens `browser` on its passwords page. `Ok(false)`: Lens couldn't find that browser's program
/// (the written steps still help). Starts only the browser's own program, with only that address.
pub fn open_export(browser: &str) -> Result<bool, String> {
    let Some(page) = export_page(browser) else { return Ok(false) };
    let Some(exe) = exe_candidates(browser, &system_env).into_iter().find(|p| p.is_file()) else { return Ok(false) };
    std::process::Command::new(exe).arg(page).spawn().map(|_| true).map_err(|_| "Lens couldn't open that browser.".to_string())
}

/// Bigger than the header row of any passwords file Lens knows.
const HEAD_BYTES: usize = 4096;

/// The first line of a file, at most `HEAD_BYTES`. Never more of the file is read here.
fn first_line(path: &Path) -> Option<String> {
    let mut f = std::fs::File::open(path).ok()?;
    let mut buf = vec![0u8; HEAD_BYTES];
    let n = f.read(&mut buf).ok()?;
    buf.truncate(n);
    let text = String::from_utf8_lossy(&buf);
    let line = text.split(['\n', '\r']).next().unwrap_or("").to_string();
    // Wipe the bytes we read past the header (they may hold a first sign-in).
    buf.iter_mut().for_each(|b| *b = 0);
    Some(line)
}

/// True for a `.csv` whose first line is a passwords header (same columns parse_csv needs).
pub fn is_passwords_file(path: &Path) -> bool {
    let csv = path.extension().and_then(|e| e.to_str()).is_some_and(|e| e.eq_ignore_ascii_case("csv"));
    if !csv {
        return false;
    }
    let Ok(meta) = std::fs::metadata(path) else { return false };
    if !meta.is_file() || meta.len() > super::passwords::MAX_CSV_BYTES {
        return false;
    }
    first_line(path).is_some_and(|l| super::passwords::header_fits(&l))
}

/// The newest passwords file saved in `dirs` (top level only) at or after `since`, if any.
pub fn newest_passwords_file(dirs: &[PathBuf], since: SystemTime) -> Option<PathBuf> {
    // A little slack for clocks and for a file saved the moment the button was pressed.
    let since = since.checked_sub(Duration::from_secs(10)).unwrap_or(since);
    let mut best: Option<(SystemTime, PathBuf)> = None;
    for d in dirs {
        let Ok(rd) = std::fs::read_dir(d) else { continue };
        for e in rd.flatten() {
            let p = e.path();
            let Some(m) = e.metadata().ok().and_then(|m| m.modified().ok()) else { continue };
            if m < since || best.as_ref().is_some_and(|(t, _)| *t >= m) {
                continue;
            }
            if is_passwords_file(&p) {
                best = Some((m, p));
            }
        }
    }
    best.map(|(_, p)| p)
}

fn seen() -> &'static Mutex<HashSet<PathBuf>> {
    static S: OnceLock<Mutex<HashSet<PathBuf>>> = OnceLock::new();
    S.get_or_init(|| Mutex::new(HashSet::new()))
}

/// A file the person picked (or Lens found and they took): it may be deleted later in this run.
pub fn remember(path: &Path) {
    if let Ok(mut s) = seen().lock() {
        s.insert(path.to_path_buf());
    }
}

/// Deletes a passwords file Lens previewed or imported in this run. Gone for good, not to the
/// Recycle Bin: a copy there could be read just the same (Microsoft's own advice for Edge's
/// exported file is Shift+Delete).
pub fn remove_file(path: &Path) -> Result<(), String> {
    let known = seen().lock().map(|s| s.contains(path)).unwrap_or(false);
    if !known {
        return Err("Lens only deletes a passwords file you gave it.".into());
    }
    if !is_passwords_file(path) {
        return Err("That file has changed since; Lens left it alone.".into());
    }
    std::fs::remove_file(path).map_err(|_| "Lens couldn't delete the file. Delete it yourself with Shift+Delete.".to_string())?;
    if let Ok(mut s) = seen().lock() {
        s.remove(path);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tmp(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("lens-bring-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn export_pages_are_the_browsers_own() {
        assert_eq!(export_page("chrome"), Some("chrome://password-manager/settings"));
        assert_eq!(export_page("edge"), Some("edge://settings/passwords"));
        assert_eq!(export_page("firefox"), Some("about:logins"));
        assert_eq!(export_page("arc"), None);
        assert_eq!(export_page("safari"), None);
        // Never a web address: nothing here leaves the PC.
        for b in ["chrome", "edge", "brave", "vivaldi", "opera", "opera_gx", "firefox"] {
            let p = export_page(b).unwrap();
            assert!(!p.starts_with("http"), "{b}");
        }
    }

    #[test]
    fn exe_candidates_use_the_given_folders() {
        let env = |n: &str| match n {
            "ProgramFiles" => Some(PathBuf::from("PF")),
            "LOCALAPPDATA" => Some(PathBuf::from("LA")),
            _ => None,
        };
        let c = exe_candidates("chrome", &env);
        assert_eq!(c[0], PathBuf::from("PF").join("Google").join("Chrome").join("Application").join("chrome.exe"));
        assert_eq!(c.len(), 2, "no ProgramFiles(x86) given");
        assert!(exe_candidates("arc", &env).is_empty());
    }

    #[test]
    fn finds_only_new_passwords_files() {
        let d = tmp("find");
        let before = SystemTime::now() - Duration::from_secs(3600);
        std::fs::write(d.join("notes.csv"), "a,b,c\n1,2,3\n").unwrap();
        std::fs::write(d.join("Chrome Passwords.csv"), "name,url,username,password,note\nx,https://x.com,me,secret,\n").unwrap();
        std::fs::write(d.join("passwords.txt"), "name,url,username,password\n").unwrap();
        let found = newest_passwords_file(&[d.clone()], before).unwrap();
        assert_eq!(found.file_name().unwrap(), "Chrome Passwords.csv");
        // Nothing newer than "now + a minute".
        assert!(newest_passwords_file(&[d.clone()], SystemTime::now() + Duration::from_secs(60)).is_none());
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn deletes_only_a_remembered_passwords_file() {
        let d = tmp("rm");
        let pw = d.join("logins.csv");
        std::fs::write(&pw, "url,username,password,httpRealm,formActionOrigin\nhttps://x.com,me,secret,,\n").unwrap();
        assert!(remove_file(&pw).is_err(), "not given to Lens yet");
        assert!(pw.exists());
        remember(&pw);
        remove_file(&pw).unwrap();
        assert!(!pw.exists());
        // A remembered file that no longer looks like passwords stays.
        let other = d.join("other.csv");
        std::fs::write(&other, "name,url,username,password\n").unwrap();
        remember(&other);
        std::fs::write(&other, "totally,different\n").unwrap();
        assert!(remove_file(&other).is_err());
        assert!(other.exists());
        let _ = std::fs::remove_dir_all(&d);
    }
}
