//! Saved sign-ins for Lens Browser (docs/plans/browser-settings.md §4.1, wave 2).
//!
//! People bring their passwords over from Chrome, Edge, Firefox, Safari, Bitwarden, 1Password,
//! LastPass, Proton Pass, Dashlane or any manager that saves a passwords file (.csv). Lens reads
//! the file in the backend (Windows' own Open box picks it, so the file never passes through the
//! frame's web page), and keeps the sign-ins in one file sealed with the person's Windows account
//! (DPAPI): `%APPDATA%\LensUI\browser\passwords.bin`.
//!
//! Rules (tested in `tests` below):
//! * A password never leaves the backend except into the page it belongs to, after the person
//!   picked that sign-in. The frame UI only ever gets user names and counts.
//! * Nothing here is logged, and errors never quote a value.
//! * Filling is its own script run by `fill`, not a page-agent op, so Lens's AI (which drives the
//!   page through the agent) still can't type a password (page_agent.js: "Lens never types passwords").
//! * A sign-in fills only on its own site: the same host, or a subdomain of it (accounts.example.com
//!   for example.com and back), and only on https unless it was saved for http.

use crate::ai::secrets::{Protector, Secret};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;

/// Bigger than any real passwords file; a guard against picking the wrong file.
pub const MAX_CSV_BYTES: u64 = 5 * 1024 * 1024;
/// More than anyone keeps; a guard against a damaged file.
const MAX_LOGINS: usize = 20_000;

/// One saved sign-in. The password is wiped from memory when it is dropped.
pub struct Login {
    /// `https://example.com` (scheme, host and port when not the default).
    pub origin: String,
    pub username: String,
    pub password: Secret,
}

#[derive(Serialize, Deserialize)]
struct Row {
    o: String,
    u: String,
    p: String,
}

impl Drop for Row {
    fn drop(&mut self) {
        // The serialised form held the password in plain text too: wipe it.
        drop(Secret::new(std::mem::take(&mut self.p)));
    }
}

#[derive(Serialize, Deserialize, Default)]
struct Sealed {
    v: u32,
    logins: Vec<Row>,
}

/// What a passwords file held, for the person to read. Only counts: never a value.
#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ImportResult {
    /// Which app wrote the file, as people know it ("Chrome or Edge", "Bitwarden", ...).
    pub source: String,
    /// New sign-ins added.
    pub added: usize,
    /// Sign-ins already saved that the file replaced (same site and user name).
    pub updated: usize,
    /// Rows without a web address or a password (app sign-ins, notes, cards).
    pub skipped: usize,
    /// Everything now saved.
    pub total: usize,
    pub sites: usize,
}

/// What Settings and setup show about the saved sign-ins.
#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Summary {
    pub total: usize,
    pub sites: usize,
    /// Where the sealed file lives, said plainly in Settings.
    pub file: String,
}

pub struct PasswordStore {
    path: PathBuf,
    protector: Box<dyn Protector>,
}

impl PasswordStore {
    pub fn new(path: PathBuf, protector: Box<dyn Protector>) -> Self {
        PasswordStore { path, protector }
    }

    pub fn system() -> Self {
        PasswordStore::new(super::store::dir().join("passwords.bin"), crate::ai::secrets::default_protector())
    }

    pub fn file(&self) -> String {
        self.path.display().to_string()
    }

    fn load(&self) -> Result<Vec<Login>, String> {
        let Ok(sealed) = std::fs::read(&self.path) else { return Ok(Vec::new()) };
        let plain = self
            .protector
            .unprotect(&sealed)
            .map_err(|_| "Your saved passwords couldn't be unlocked. They may belong to another Windows account.".to_string())?;
        let plain = Secret::new(String::from_utf8(plain).map_err(|_| "Your saved passwords file is damaged.".to_string())?);
        let s: Sealed = serde_json::from_str(plain.expose()).map_err(|_| "Your saved passwords file is damaged.".to_string())?;
        Ok(s.logins
            .into_iter()
            .map(|mut r| Login { origin: std::mem::take(&mut r.o), username: std::mem::take(&mut r.u), password: Secret::new(std::mem::take(&mut r.p)) })
            .collect())
    }

    fn store(&self, logins: &[Login]) -> Result<(), String> {
        if logins.is_empty() {
            return self.clear();
        }
        let s = Sealed {
            v: 1,
            logins: logins.iter().map(|l| Row { o: l.origin.clone(), u: l.username.clone(), p: l.password.expose().to_string() }).collect(),
        };
        let plain = Secret::new(serde_json::to_string(&s).map_err(|_| "Couldn't save your passwords.".to_string())?);
        drop(s);
        let sealed = self.protector.protect(plain.expose().as_bytes())?;
        if let Some(dir) = self.path.parent() {
            std::fs::create_dir_all(dir).map_err(|_| "Couldn't save your passwords.".to_string())?;
        }
        let tmp = self.path.with_extension("tmp");
        std::fs::write(&tmp, &sealed).map_err(|_| "Couldn't save your passwords.".to_string())?;
        std::fs::rename(&tmp, &self.path).map_err(|_| {
            let _ = std::fs::remove_file(&tmp);
            "Couldn't save your passwords.".to_string()
        })
    }

    pub fn summary(&self) -> Result<Summary, String> {
        let all = self.load()?;
        Ok(Summary { total: all.len(), sites: sites(&all), file: self.file() })
    }

    /// Adds a passwords file's sign-ins. The same site and user name replaces the saved one.
    pub fn import_csv(&self, text: &str) -> Result<ImportResult, String> {
        let parsed = parse_csv(text)?;
        let mut all = self.load()?;
        let (mut added, mut updated) = (0, 0);
        for l in parsed.logins {
            match all.iter_mut().find(|x| x.origin == l.origin && x.username == l.username) {
                Some(x) => {
                    x.password = l.password;
                    updated += 1;
                }
                None => {
                    if all.len() >= MAX_LOGINS {
                        break;
                    }
                    all.push(l);
                    added += 1;
                }
            }
        }
        self.store(&all)?;
        Ok(ImportResult { source: parsed.source.into(), added, updated, skipped: parsed.skipped, total: all.len(), sites: sites(&all) })
    }

    /// User names saved for the page at `url` (what the key button lists). Never a password.
    pub fn usernames_for(&self, url: &str) -> Result<Vec<String>, String> {
        let all = self.load()?;
        let mut names: Vec<String> = all.iter().filter(|l| fits(&l.origin, url)).map(|l| l.username.clone()).collect();
        names.dedup();
        Ok(names)
    }

    /// The password for one picked sign-in on the page at `url`.
    pub fn password_for(&self, url: &str, username: &str) -> Result<Option<Secret>, String> {
        let all = self.load()?;
        Ok(all.into_iter().find(|l| l.username == username && fits(&l.origin, url)).map(|l| l.password))
    }

    /// Forgets one site's sign-in.
    pub fn remove(&self, url: &str, username: &str) -> Result<usize, String> {
        let mut all = self.load()?;
        all.retain(|l| !(l.username == username && fits(&l.origin, url)));
        self.store(&all)?;
        Ok(all.len())
    }

    /// Forgets every saved sign-in (Settings › Passwords › Remove all, and Clear browsing data).
    pub fn clear(&self) -> Result<(), String> {
        match std::fs::remove_file(&self.path) {
            Ok(()) => Ok(()),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
            Err(_) => Err("Couldn't remove your saved passwords.".into()),
        }
    }
}

fn sites(all: &[Login]) -> usize {
    let mut hosts: Vec<&str> = all.iter().map(|l| host_of_origin(&l.origin).trim_start_matches("www.")).collect();
    hosts.sort_unstable();
    hosts.dedup();
    hosts.len()
}

fn host_of_origin(origin: &str) -> &str {
    let rest = origin.split_once("://").map_or(origin, |(_, r)| r);
    rest.split([':', '/']).next().unwrap_or("")
}

/// `https://example.com` from any address a passwords file holds ("example.com/login",
/// "https://Example.com:443/a?b"). None for app sign-ins ("android://...") and junk.
pub fn origin_of(raw: &str) -> Option<String> {
    let raw = raw.trim();
    if raw.is_empty() {
        return None;
    }
    let with_scheme = if raw.contains("://") { raw.to_string() } else { format!("https://{raw}") };
    let u = tauri::Url::parse(&with_scheme).ok()?;
    if !matches!(u.scheme(), "http" | "https") {
        return None;
    }
    let host = u.host_str()?.to_ascii_lowercase();
    if host.is_empty() || !host.contains('.') && host != "localhost" {
        return None;
    }
    Some(match u.port() {
        Some(p) => format!("{}://{}:{}", u.scheme(), host, p),
        None => format!("{}://{}", u.scheme(), host),
    })
}

/// Whether a sign-in saved for `origin` may fill on the page at `url`.
pub fn fits(origin: &str, url: &str) -> bool {
    let Ok(page) = tauri::Url::parse(url) else { return false };
    let Some(page_host) = page.host_str().map(|h| h.to_ascii_lowercase()) else { return false };
    let saved_scheme = origin.split_once("://").map_or("https", |(s, _)| s);
    match page.scheme() {
        "https" => {}
        // An http page gets only what was saved for http (or a local test server).
        "http" if saved_scheme == "http" || page_host == "localhost" => {}
        _ => return false,
    }
    let saved = host_of_origin(origin).trim_start_matches("www.");
    let here = page_host.trim_start_matches("www.");
    if saved.is_empty() {
        return false;
    }
    let related = |a: &str, b: &str| a.ends_with(&format!(".{b}")) && b.contains('.');
    here == saved || related(here, saved) || related(saved, here)
}

pub struct Parsed {
    pub logins: Vec<Login>,
    pub skipped: usize,
    pub source: &'static str,
}

/// RFC 4180 rows: commas, quotes doubled inside quoted fields, CRLF or LF line ends.
fn csv_rows(text: &str) -> Vec<Vec<String>> {
    let t = text.strip_prefix('\u{feff}').unwrap_or(text);
    let mut rows = Vec::new();
    let mut row: Vec<String> = Vec::new();
    let mut field = String::new();
    let mut quoted = false;
    let mut chars = t.chars().peekable();
    while let Some(c) = chars.next() {
        if quoted {
            if c == '"' {
                if chars.peek() == Some(&'"') {
                    field.push('"');
                    chars.next();
                } else {
                    quoted = false;
                }
            } else {
                field.push(c);
            }
        } else if c == '"' {
            quoted = true;
        } else if c == ',' {
            row.push(std::mem::take(&mut field));
        } else if c == '\n' || c == '\r' {
            if c == '\r' && chars.peek() == Some(&'\n') {
                chars.next();
            }
            row.push(std::mem::take(&mut field));
            rows.push(std::mem::take(&mut row));
        } else {
            field.push(c);
        }
    }
    if !field.is_empty() || !row.is_empty() {
        row.push(field);
        rows.push(row);
    }
    rows.retain(|r| r.iter().any(|f| !f.trim().is_empty()));
    rows
}

/// Which app wrote the file, from its header row.
fn source_of(h: &[String]) -> &'static str {
    let has = |n: &str| h.iter().any(|x| x == n);
    if has("login_uri") || has("login_password") {
        "Bitwarden"
    } else if has("httprealm") || has("formactionorigin") {
        "Firefox"
    } else if has("otpauth") {
        "Safari"
    } else if has("grouping") && has("extra") {
        "LastPass"
    } else if has("vault") && has("totp") {
        "Proton Pass"
    } else if h.first().map(String::as_str) == Some("title") && has("website") {
        "1Password"
    } else if has("category") && (has("otpsecret") || has("username2")) {
        "Dashlane"
    } else if h.first().map(String::as_str) == Some("title") && has("url") {
        "1Password"
    } else if h.first().map(String::as_str) == Some("name") && has("url") && has("password") {
        "Chrome or Edge"
    } else {
        "another password manager"
    }
}

/// Header column names parse_csv accepts for the site and the password.
const URL_COLS: &[&str] = &["url", "login_uri", "website", "origin", "web site", "login url"];
const PASS_COLS: &[&str] = &["password", "login_password"];

/// True when `line` (a file's first line) is a passwords file's header row: it has a web address
/// column and a password column. Reads no values (bring.rs watches Downloads with it).
pub fn header_fits(line: &str) -> bool {
    let Some(first) = csv_rows(line).into_iter().next() else { return false };
    let h: Vec<String> = first.iter().map(|x| x.trim().to_ascii_lowercase()).collect();
    h.iter().any(|x| URL_COLS.contains(&x.as_str())) && h.iter().any(|x| PASS_COLS.contains(&x.as_str()))
}

/// Reads a passwords file. Rows without a web address or a password are skipped.
pub fn parse_csv(text: &str) -> Result<Parsed, String> {
    let rows = csv_rows(text);
    let Some(first) = rows.first() else { return Err("That file is empty.".into()) };
    let header: Vec<String> = first.iter().map(|x| x.trim().to_ascii_lowercase()).collect();
    let col = |names: &[&str]| header.iter().position(|h| names.contains(&h.as_str()));
    let url = col(URL_COLS);
    let user = col(&["username", "login_username", "user name", "login", "email", "user"]);
    let pass = col(PASS_COLS);
    let (Some(url), Some(pass)) = (url, pass) else {
        return Err("That doesn't look like a passwords file. It needs a web address column and a password column.".into());
    };
    let source = source_of(&header);
    let mut logins: Vec<Login> = Vec::new();
    let mut skipped = 0;
    for mut r in rows.into_iter().skip(1) {
        let password = r.get_mut(pass).map(std::mem::take).unwrap_or_default();
        let password = Secret::new(password);
        // Bitwarden and others put several addresses in one cell; the first is the site.
        let first_url = r.get(url).map(|s| s.split([',', '\n']).next().unwrap_or("").to_string()).unwrap_or_default();
        let origin = origin_of(&first_url);
        let (Some(origin), false) = (origin, password.expose().is_empty()) else {
            skipped += 1;
            continue;
        };
        let username = user.and_then(|i| r.get(i)).map(|s| s.trim().to_string()).unwrap_or_default();
        match logins.iter_mut().find(|x| x.origin == origin && x.username == username) {
            Some(x) => x.password = password,
            None => logins.push(Login { origin, username, password }),
        }
        // Wipe what is left of the row (notes, one-time-code secrets).
        for f in r.iter_mut() {
            drop(Secret::new(std::mem::take(f)));
        }
    }
    Ok(Parsed { logins, skipped, source })
}

/// The script that fills one picked sign-in into the page. It runs only in the page's top frame,
/// only while the page is still on `host`, and puts the values in through the inputs' own setters
/// so sites built on React, Vue or Angular see them. Returns "filled", "user" (only a user name
/// box: a two-step sign-in) or "none".
pub fn fill_script(host: &str, username: &str, password: &str) -> String {
    let h = serde_json::to_string(host).unwrap_or_default();
    let u = serde_json::to_string(username).unwrap_or_default();
    let p = serde_json::to_string(password).unwrap_or_default();
    format!(
        r#"(function(){{try{{
if(window.top!==window||location.hostname.replace(/^www\./,"")!=={h}.replace(/^www\./,""))return "none";
var D=document,shown=function(e){{var r=e.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(e).visibility!=="hidden"&&!e.disabled&&!e.readOnly;}};
var set=function(e,v){{var d=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value");e.focus();d.set.call(e,v);e.dispatchEvent(new Event("input",{{bubbles:true}}));e.dispatchEvent(new Event("change",{{bubbles:true}}));}};
var pw=[].slice.call(D.querySelectorAll('input[type="password"]')).filter(shown)[0]||null;
var scope=pw&&pw.form?pw.form:D;
var users=[].slice.call(scope.querySelectorAll('input[autocomplete~="username"],input[type="email"],input[type="text"],input[type="tel"],input:not([type])')).filter(shown);
var user=null;
if(pw){{for(var i=0;i<users.length;i++){{if(users[i].compareDocumentPosition(pw)&Node.DOCUMENT_POSITION_FOLLOWING)user=users[i];}}}}else{{user=users.filter(function(e){{return /user|email|login|account|identifier/i.test((e.autocomplete||"")+" "+(e.name||"")+" "+(e.id||"")+" "+(e.type||""));}})[0]||null;}}
if(user&&{u})set(user,{u});
if(pw){{set(pw,{p});return "filled";}}
return user?"user":"none";
}}catch(e){{return "none";}}}})()"#
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Xor;
    impl Protector for Xor {
        fn protect(&self, p: &[u8]) -> Result<Vec<u8>, String> {
            Ok(p.iter().map(|b| b ^ 0x5a).collect())
        }
        fn unprotect(&self, s: &[u8]) -> Result<Vec<u8>, String> {
            Ok(s.iter().map(|b| b ^ 0x5a).collect())
        }
    }

    #[test]
    fn header_fits_known_exports_only() {
        assert!(header_fits("name,url,username,password,note"));
        assert!(header_fits("\u{feff}\"url\",\"username\",\"password\",\"httpRealm\""));
        assert!(header_fits("folder,favorite,type,name,notes,fields,reprompt,login_uri,login_username,login_password,login_totp"));
        assert!(!header_fits("date,amount,description"));
        assert!(!header_fits("url,title"));
        assert!(!header_fits(""));
    }

    fn store(tag: &str) -> PasswordStore {
        let dir = std::env::temp_dir().join(format!("lens-pw-{}-{}", std::process::id(), tag));
        let _ = std::fs::remove_dir_all(&dir);
        PasswordStore::new(dir.join("passwords.bin"), Box::new(Xor))
    }

    const CHROME: &str = "name,url,username,password,note\r\nexample.com,https://example.com/login,alice,S3cret-ONE,\r\nshop,https://www.shop.test/,bob@x.io,\"pa,ss\"\"word\",note\r\napp,android://abc@com.app/,carol,xyz,\r\nempty,https://empty.test/,dave,,\r\n";

    #[test]
    fn reads_every_common_passwords_file() {
        let p = parse_csv(CHROME).unwrap();
        assert_eq!(p.source, "Chrome or Edge");
        assert_eq!(p.logins.len(), 2);
        assert_eq!(p.skipped, 2);
        assert_eq!(p.logins[1].origin, "https://www.shop.test");
        assert_eq!(p.logins[1].password.expose(), "pa,ss\"word");

        let fx = "\"url\",\"username\",\"password\",\"httpRealm\",\"formActionOrigin\",\"guid\",\"timeCreated\",\"timeLastUsed\",\"timePasswordChanged\"\n\"https://a.test\",\"u\",\"p\",,\"https://a.test\",\"{1}\",\"1\",\"1\",\"1\"\n";
        assert_eq!(parse_csv(fx).unwrap().source, "Firefox");
        let bw = "folder,favorite,type,name,notes,fields,reprompt,login_uri,login_username,login_password,login_totp\n,,login,A,,,0,https://a.test,u,p,\n,,note,N,secret note,,0,,,,\n";
        let b = parse_csv(bw).unwrap();
        assert_eq!((b.source, b.logins.len(), b.skipped), ("Bitwarden", 1, 1));
        let op = "Title,Website,Username,Password,One-time password,Favorite status,Archived status,Tags,Notes\nA,https://a.test,u,p,,,,,\n";
        assert_eq!(parse_csv(op).unwrap().source, "1Password");
        let safari = "Title,URL,Username,Password,Notes,OTPAuth\na.test (u),https://a.test/,u,p,,\n";
        assert_eq!(parse_csv(safari).unwrap().source, "Safari");
        let lp = "url,username,password,totp,extra,name,grouping,fav\nhttps://a.test,u,p,,,A,,0\n";
        assert_eq!(parse_csv(lp).unwrap().source, "LastPass");
        assert!(parse_csv("a,b\n1,2\n").is_err());
        assert!(parse_csv("").is_err());
    }

    #[test]
    fn sealed_on_disk_and_counts_only() {
        let s = store("seal");
        let r = s.import_csv(CHROME).unwrap();
        assert_eq!((r.added, r.updated, r.skipped, r.total, r.sites), (2, 0, 2, 2, 2));
        let raw = std::fs::read(s.path.clone()).unwrap();
        let text = String::from_utf8_lossy(&raw);
        assert!(!text.contains("S3cret-ONE") && !text.contains("alice"), "nothing may sit in plain text");
        // The same file again replaces rather than duplicates.
        let again = s.import_csv(CHROME).unwrap();
        assert_eq!((again.added, again.updated, again.total), (0, 2, 2));
        // What reaches the UI holds no value.
        let shown = serde_json::to_string(&again).unwrap() + &serde_json::to_string(&s.summary().unwrap()).unwrap();
        assert!(!shown.contains("S3cret") && !shown.contains("alice"));
        s.clear().unwrap();
        assert_eq!(s.summary().unwrap().total, 0);
    }

    #[test]
    fn fills_only_on_its_own_site() {
        let s = store("fit");
        s.import_csv(CHROME).unwrap();
        assert_eq!(s.usernames_for("https://example.com/signin").unwrap(), vec!["alice"]);
        assert_eq!(s.usernames_for("https://accounts.example.com/").unwrap(), vec!["alice"]);
        assert_eq!(s.usernames_for("https://shop.test/cart").unwrap(), vec!["bob@x.io"]);
        assert!(s.usernames_for("https://example.com.evil.test/").unwrap().is_empty());
        assert!(s.usernames_for("https://notexample.com/").unwrap().is_empty());
        assert!(s.usernames_for("http://example.com/").unwrap().is_empty(), "no https sign-in on an http page");
        assert!(s.usernames_for("file:///C:/x.html").unwrap().is_empty());
        assert_eq!(s.password_for("https://example.com/", "alice").unwrap().unwrap().expose(), "S3cret-ONE");
        assert!(s.password_for("https://shop.test/", "alice").unwrap().is_none());
        assert_eq!(s.remove("https://example.com/", "alice").unwrap(), 1);
        assert!(s.usernames_for("https://example.com/").unwrap().is_empty());
    }

    #[test]
    fn origins_are_tidy() {
        assert_eq!(origin_of("Example.com/login").as_deref(), Some("https://example.com"));
        assert_eq!(origin_of("https://a.test:8443/x?y").as_deref(), Some("https://a.test:8443"));
        assert_eq!(origin_of("http://localhost:3000/").as_deref(), Some("http://localhost:3000"));
        assert_eq!(origin_of("android://x@com.app/"), None);
        assert_eq!(origin_of("not a url"), None);
    }

    #[test]
    fn fill_script_is_quoted_and_checks_the_site() {
        let js = fill_script("example.com", "a\"</script>", "p'\"\\");
        assert!(js.contains(r#""a\"</script>""#));
        assert!(js.contains(r#""p'\"\\""#));
        assert!(js.contains("window.top!==window"));
    }
}
