//! Lens Browser's right-click menu rows that need Lens rather than the page
//! (docs/plans/context-menu.md): Save link as / Save image as (into Downloads, shown in the
//! downloads list, marked for Windows as files from the internet), Copy image (decoded by Windows,
//! put on the clipboard as a picture) and Paste (the clipboard's text handed to the page, which puts
//! it in at the remembered caret), and the clipboard text for Paste in Lens's own windows.

use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::time::Duration;

use serde_json::json;
use tauri::webview::cookie::{Cookie, SameSite};
use tauri::{AppHandle, Url, Webview};

use crate::browser::host;

use crate::blocking::run_blocking_res as blocking;

/// The largest file Save link as will write (a page link can point at anything).
const MAX_SAVE: u64 = 4 * 1024 * 1024 * 1024;
/// The largest picture Copy image will read.
const MAX_IMAGE: u64 = 60 * 1024 * 1024;

/// Only web addresses (and pictures inlined as `data:`), never a file, a script or a login in the address.
pub fn accept(url: &str) -> Result<String, String> {
    let u = url.trim();
    if u.starts_with("data:image/") && u.len() < 80_000_000 {
        return Ok(u.to_string());
    }
    let lower = u.to_ascii_lowercase();
    if !(lower.starts_with("https://") || lower.starts_with("http://")) || u.len() > 8000 {
        return Err("Lens can only save links from the web.".into());
    }
    let host_part = u.split("://").nth(1).unwrap_or("").split(['/', '?', '#']).next().unwrap_or("");
    if host_part.contains('@') || host_part.is_empty() {
        return Err("Lens can only save links from the web.".into());
    }
    Ok(u.to_string())
}

/// `data:image/png;base64,...` → the bytes and the extension.
pub fn data_url(u: &str) -> Result<(Vec<u8>, String), String> {
    use base64::Engine as _;
    let (head, body) = u.split_once(',').ok_or("Couldn't read that image.")?;
    let mime = head.trim_start_matches("data:").split(';').next().unwrap_or("");
    let bytes = if head.ends_with(";base64") {
        base64::engine::general_purpose::STANDARD.decode(body.trim()).map_err(|_| "Couldn't read that image.".to_string())?
    } else {
        percent_decode(body)
    };
    Ok((bytes, ext_for_mime(mime).unwrap_or("png").to_string()))
}

fn percent_decode(s: &str) -> Vec<u8> {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() {
            if let Ok(v) = u8::from_str_radix(&s[i + 1..i + 3], 16) {
                out.push(v);
                i += 3;
                continue;
            }
        }
        out.push(b[i]);
        i += 1;
    }
    out
}

pub fn ext_for_mime(mime: &str) -> Option<&'static str> {
    Some(match mime.split(';').next().unwrap_or("").trim().to_ascii_lowercase().as_str() {
        "image/png" => "png",
        "image/jpeg" | "image/jpg" => "jpg",
        "image/gif" => "gif",
        "image/webp" => "webp",
        "image/avif" => "avif",
        "image/svg+xml" => "svg",
        "image/bmp" => "bmp",
        "image/x-icon" | "image/vnd.microsoft.icon" => "ico",
        "application/pdf" => "pdf",
        "application/zip" => "zip",
        "text/html" => "html",
        "text/plain" => "txt",
        "application/json" => "json",
        "video/mp4" => "mp4",
        "audio/mpeg" => "mp3",
        _ => return None,
    })
}

/// The file name to save under: the server's `Content-Disposition` name, else the address's last
/// part, else "download"; the extension from the name, else from the type, else "bin".
pub fn file_name(url: &str, disposition: Option<&str>, mime: Option<&str>) -> (String, String) {
    let from_header = disposition.and_then(|d| {
        d.split(';').map(str::trim).find_map(|p| {
            let (k, v) = p.split_once('=')?;
            let k = k.trim().to_ascii_lowercase();
            if k == "filename*" {
                let v = v.trim().trim_matches('"');
                let v = v.split_once("''").map(|(_, n)| n).unwrap_or(v);
                Some(String::from_utf8_lossy(&percent_decode(v)).into_owned())
            } else if k == "filename" {
                Some(v.trim().trim_matches('"').to_string())
            } else {
                None
            }
        })
    });
    let from_url = || {
        let path = url.split(['?', '#']).next().unwrap_or("");
        let after = path.split("://").nth(1).unwrap_or(path);
        let last = after.split('/').skip(1).filter(|s| !s.is_empty()).last().unwrap_or("");
        String::from_utf8_lossy(&percent_decode(last)).into_owned()
    };
    let raw = from_header.filter(|n| !n.trim().is_empty()).unwrap_or_else(from_url);
    let raw = raw.rsplit(['/', '\\']).next().unwrap_or("").trim().to_string();
    let (stem, ext) = match raw.rsplit_once('.') {
        Some((s, e)) if !s.is_empty() && !e.is_empty() && e.len() <= 8 && e.chars().all(|c| c.is_ascii_alphanumeric()) => (s.to_string(), e.to_ascii_lowercase()),
        _ => (raw.clone(), mime.and_then(ext_for_mime).unwrap_or("bin").to_string()),
    };
    let stem = if stem.trim().is_empty() { "download".to_string() } else { stem };
    (crate::media::paths::sanitize_stem(&stem), ext)
}

/// Never saves anything Windows would run, install or mount on a double-click, or an Office file
/// that can carry macros, by its extension alone.
fn safe_ext(ext: &str) -> String {
    #[rustfmt::skip]
    const RUNS: &[&str] = &[
        "exe", "bat", "cmd", "com", "scr", "pif", "msi", "msp", "mst", "ps1", "psm1", "vb", "vbs", "vbe", "js", "jse", "ws", "wsf", "wsh", "wsc", "sct",
        "hta", "chm", "msc", "lnk", "scf", "reg", "inf", "cpl", "jar", "url", "rdp", "diagcab",
        "appinstaller", "msix", "msixbundle", "appx", "appxbundle",
        "iso", "img", "vhd", "vhdx",
        "docm", "dotm", "xlsm", "xlsb", "xltm", "xlam", "xll", "xla", "pptm", "potm", "ppsm", "ppam", "sldm",
    ];
    if RUNS.contains(&ext) {
        format!("{ext}.download")
    } else {
        ext.to_string()
    }
}

/// How many addresses a link may be passed along before Lens gives up, as in other browsers.
const MAX_HOPS: usize = 10;

fn client() -> Result<reqwest::blocking::Client, String> {
    reqwest::blocking::Client::builder()
        // `fetch` follows them, so that each address gets its own cookies and no other's.
        .redirect(reqwest::redirect::Policy::none())
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0")
        .connect_timeout(Duration::from_secs(15))
        .timeout(Duration::from_secs(60 * 30))
        .build()
        .map_err(|e| e.to_string())
}

/// Is `url` on the page's own site: the same host, or one inside the other?
fn own_site(url: &Url, page: Option<&str>) -> bool {
    let to = url.host_str().unwrap_or("");
    let from = page.and_then(|p| Url::parse(p).ok()).and_then(|p| p.host_str().map(str::to_string)).unwrap_or_default();
    let inside = |a: &str, b: &str| a.strip_suffix(b).is_some_and(|rest| rest.ends_with('.'));
    !to.is_empty() && !from.is_empty() && (to == from || inside(to, &from) || inside(&from, to))
}

/// The `Cookie` header the tab would send with a link opened from `page`: nothing Secure over plain
/// http, a SameSite=Strict cookie only to the page's own site, and nothing a header can't carry.
fn cookie_header(cookies: &[Cookie<'_>], url: &Url, page: Option<&str>) -> Option<String> {
    let own = own_site(url, page);
    let plain = |t: &str| t.bytes().all(|b| (0x20..0x7f).contains(&b) && b != b';');
    let sent: Vec<String> = cookies
        .iter()
        .filter(|c| url.scheme() == "https" || c.secure() != Some(true))
        .filter(|c| own || c.same_site() != Some(SameSite::Strict))
        .filter(|c| !c.name().is_empty() && plain(c.name()) && plain(c.value()))
        .map(|c| format!("{}={}", c.name(), c.value()))
        .collect();
    (!sent.is_empty()).then(|| sent.join("; "))
}

/// The tab's own cookies for `url`: none when the tab has closed since. Not on the main thread.
fn tab_cookies(view: Option<&Webview>, url: &Url) -> Vec<Cookie<'static>> {
    let Some(view) = view else { return Vec::new() };
    // Asking a tab that closes at that moment panics inside the webview library, so it is caught.
    crate::failsafe::guard::guard("browser.cookies", || view.cookies_for_url(url.clone())).and_then(Result::ok).unwrap_or_default()
}

/// Gets `url` as the open page would: the page as its referrer, and at every address it is passed
/// along to, the cookies `jar` has for that address, so a file behind a sign-in comes through.
/// `lost` is what to say when the site can't be reached.
fn fetch(url: &str, page: Option<&str>, jar: impl Fn(&Url) -> Vec<Cookie<'static>>, lost: &str) -> Result<reqwest::blocking::Response, String> {
    let client = client()?;
    let mut to = Url::parse(url).map_err(|_| lost.to_string())?;
    // Once another site has passed the request along, it no longer counts as the page's own.
    let mut from = page;
    for _ in 0..=MAX_HOPS {
        let mut req = client.get(to.clone());
        if let Some(p) = page {
            req = req.header("Referer", p);
        }
        if let Some(c) = cookie_header(&jar(&to), &to, from) {
            req = req.header("Cookie", c);
        }
        let resp = req.send().map_err(|_| lost.to_string())?;
        let next = match resp.status().as_u16() {
            301 | 302 | 303 | 307 | 308 => resp.headers().get("location").and_then(|v| std::str::from_utf8(v.as_bytes()).ok()),
            _ => None,
        };
        let Some(next) = next else { return Ok(resp) };
        if !own_site(&to, page) {
            from = None;
        }
        to = to.join(next).map_err(|_| lost.to_string())?;
        if !matches!(to.scheme(), "http" | "https") {
            return Err("Lens can only save links from the web.".into());
        }
        accept(to.as_str())?;
    }
    Err("That site keeps passing the link along. Open it in a tab instead.".into())
}

/// What Windows keeps beside a file from the internet (its `Zone.Identifier` stream), so SmartScreen
/// checks it before it runs and Office opens it in Protected View, as with any browser's download.
fn zone_text(host_url: &str, page: Option<&str>) -> String {
    let line = |s: &str| s.chars().filter(|c| !c.is_control()).take(2048).collect::<String>();
    let referrer = page.map(|p| format!("ReferrerUrl={}\r\n", line(p))).unwrap_or_default();
    format!("[ZoneTransfer]\r\nZoneId=3\r\n{referrer}HostUrl={}\r\n", line(host_url))
}

/// Marks a finished file as from the internet. A drive that can't hold the mark (FAT) goes without,
/// as it does for every browser.
fn mark_from_web(path: &Path, host_url: &str, page: Option<&str>) {
    if cfg!(windows) {
        let mut stream = path.as_os_str().to_owned();
        stream.push(":Zone.Identifier");
        let _ = std::fs::write(stream, zone_text(host_url, page));
    }
}

fn save_into(dir: &Path, stem: &str, ext: &str) -> Result<PathBuf, String> {
    std::fs::create_dir_all(dir).map_err(|_| "Couldn't open your Downloads folder. Check it still exists.".to_string())?;
    let path = crate::media::paths::unique_path(dir, stem, &safe_ext(ext), &|p: &Path| p.exists() || half_of(p).exists());
    if !crate::media::paths::is_within(dir, &path) {
        return Err("Lens only saves into your Downloads folder.".into());
    }
    Ok(path)
}

/// What a file is called until all of it is there, as Chrome and Edge do it (`tellme::is_half`).
fn half_of(path: &Path) -> PathBuf {
    let mut name = path.as_os_str().to_owned();
    name.push(".crdownload");
    name.into()
}

/// Writes what a site sends into `dir`. The file gets its own name once it is whole: whoever waits for the
/// download, "then shut down the PC", takes a file with its last name for a finished one. `came` hears how
/// much there is so far, and `mark` gets the file just before it is named.
fn save_whole(from: &mut dyn Read, dir: &Path, stem: &str, ext: &str, mark: &dyn Fn(&Path), came: &mut dyn FnMut(u64)) -> Result<PathBuf, String> {
    use crate::failsafe::call::{retry, Retry};
    const CUT: &str = "Couldn't finish saving that file. Try again.";
    let path = save_into(dir, stem, ext)?;
    let half = half_of(&path);
    let mut write = || -> Result<PathBuf, String> {
        let mut file = std::fs::File::create(&half).map_err(|e| format!("Couldn't save {} ({e}).", path.display()))?;
        let mut buf = vec![0u8; 64 * 1024];
        let mut done: u64 = 0;
        loop {
            let n = match from.read(&mut buf) {
                Ok(0) => break,
                Ok(n) => n,
                Err(_) => return Err("The download stopped partway. Try again.".into()),
            };
            done += n as u64;
            if done > MAX_SAVE || file.write_all(&buf[..n]).is_err() {
                return Err(CUT.into());
            }
            came(done);
        }
        drop(file);
        mark(&half);
        // Another file may have taken the name meanwhile, and that one stays.
        let path = if path.exists() { save_into(dir, stem, ext)? } else { path.clone() };
        // A virus scanner can hold on to a new file for a moment.
        retry("Naming a download", Retry::QUICK, |_| std::fs::rename(&half, &path).map_err(|e| e.to_string())).map_err(|_| CUT)?;
        Ok(path)
    };
    write().inspect_err(|_| {
        let _ = std::fs::remove_file(&half);
    })
}

/// Save link as / Save image as: downloads `url` into Downloads in the background and reports in
/// the downloads list. Returns the download's id.
#[tauri::command]
pub async fn browser_save_url(app: AppHandle, url: String, page: Option<String>) -> Result<u64, String> {
    let url = accept(&url)?;
    let dir = crate::browser::media_dl::downloads_dir(&app);
    let page = page.filter(|p| p.starts_with("https://") || p.starts_with("http://"));
    if url.starts_with("data:") {
        return blocking(move || {
            let (bytes, ext) = data_url(&url)?;
            let path = save_into(&dir, "image", &ext)?;
            std::fs::write(&path, bytes).map_err(|e| format!("Couldn't save {} ({e}).", path.display()))?;
            mark_from_web(&path, "about:internet", page.as_deref());
            let shown = path.display().to_string();
            Ok(host::download_add(&app, &shown, Some(shown.clone())))
        })
        .await;
    }
    let id = host::download_add(&app, &url, None);
    let view = host::view_for(None).ok().map(|(_, v)| v);
    crate::failsafe::thread::spawn(move || {
        let result = (|| -> Result<PathBuf, String> {
            let mut resp = fetch(&url, page.as_deref(), |to| tab_cookies(view.as_ref(), to), "Couldn't reach that site. Check your connection and try again.")?;
            if !resp.status().is_success() {
                return Err(format!("That site wouldn't send it (error {}). Try again later.", resp.status().as_u16()));
            }
            let total = resp.content_length();
            if total.is_some_and(|t| t > MAX_SAVE) {
                return Err("That file is too large to save here.".into());
            }
            let header = |k: &str| resp.headers().get(k).and_then(|v| v.to_str().ok()).map(str::to_string);
            let (stem, ext) = file_name(&url, header("content-disposition").as_deref(), header("content-type").as_deref());
            let from = resp.url().to_string();
            let mut shown = 0u32;
            save_whole(&mut resp, &dir, &stem, &ext, &|file| mark_from_web(file, &from, page.as_deref()), &mut |done| {
                if let Some(t) = total.filter(|t| *t > 0) {
                    let pct = ((done * 100) / t) as u32;
                    if pct != shown {
                        shown = pct;
                        host::download_update(&app, id, |d| d.progress = Some(done as f64 / t as f64));
                    }
                }
            })
        })();
        host::download_update(&app, id, |d| {
            d.progress = None;
            match &result {
                Ok(p) => {
                    d.state = "done".into();
                    d.path = Some(p.display().to_string());
                }
                Err(e) => {
                    d.state = "failed".into();
                    d.error = Some(e.clone());
                }
            }
        });
    });
    Ok(id)
}

/// Copy image: reads the picture and puts it on the clipboard as an image (CF_DIB and PNG), so it
/// pastes into any app.
#[tauri::command]
pub async fn browser_copy_image(url: String, page: Option<String>) -> Result<(), String> {
    let url = accept(&url)?;
    blocking(move || {
        let bytes = if url.starts_with("data:") {
            data_url(&url)?.0
        } else {
            let page = page.filter(|p| p.starts_with("https://") || p.starts_with("http://"));
            let view = host::view_for(None).ok().map(|(_, v)| v);
            let resp = fetch(&url, page.as_deref(), |to| tab_cookies(view.as_ref(), to), "Couldn't reach that image. Check your connection.")?;
            if !resp.status().is_success() {
                return Err(format!("That site wouldn't send it (error {}). Try again later.", resp.status().as_u16()));
            }
            let mut out = Vec::new();
            resp.take(MAX_IMAGE + 1).read_to_end(&mut out).map_err(|_| "Couldn't read that image.".to_string())?;
            if out.len() as u64 > MAX_IMAGE {
                return Err("That image is too large to copy.".into());
            }
            out
        };
        copy_picture(&bytes)
    })
    .await
}

#[cfg(windows)]
fn copy_picture(bytes: &[u8]) -> Result<(), String> {
    let img = decode_picture(bytes)?;
    let png = crate::snip::image::encode_png(&img, true)?;
    crate::snip::win::set_clipboard_image(&img, &png)
}

#[cfg(not(windows))]
fn copy_picture(bytes: &[u8]) -> Result<(), String> {
    let _ = bytes;
    Err("The clipboard is only available on Windows.".into())
}

/// Decodes PNG, JPEG, GIF, BMP, TIFF, ICO, WebP (and HEIF/AVIF where Windows has the codec) with
/// Windows' own decoders, into RGBA.
#[cfg(windows)]
fn decode_picture(bytes: &[u8]) -> Result<crate::snip::stitch::Img, String> {
    use windows::Graphics::Imaging::{BitmapAlphaMode, BitmapDecoder, BitmapPixelFormat};
    use windows::Storage::Streams::{Buffer, DataReader, DataWriter, InMemoryRandomAccessStream};
    use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};

    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
    }
    let unreadable = |_: windows::core::Error| "Windows couldn't read that image.".to_string();
    let stream = InMemoryRandomAccessStream::new().map_err(unreadable)?;
    let writer = DataWriter::new().map_err(unreadable)?;
    writer.WriteBytes(bytes).map_err(unreadable)?;
    let input = writer.DetachBuffer().map_err(unreadable)?;
    stream.WriteAsync(&input).map_err(unreadable)?.get().map_err(unreadable)?;
    stream.Seek(0).map_err(unreadable)?;
    let decoder = BitmapDecoder::CreateAsync(&stream).map_err(unreadable)?.get().map_err(unreadable)?;
    let bitmap = decoder
        .GetSoftwareBitmapConvertedAsync(BitmapPixelFormat::Bgra8, BitmapAlphaMode::Straight)
        .map_err(unreadable)?
        .get()
        .map_err(unreadable)?;
    let w = bitmap.PixelWidth().map_err(unreadable)? as u32;
    let h = bitmap.PixelHeight().map_err(unreadable)? as u32;
    if w == 0 || h == 0 || (w as u64) * (h as u64) > 120_000_000 {
        return Err("That image is too large to copy.".into());
    }
    let len = w * h * 4;
    let buffer = Buffer::Create(len).map_err(unreadable)?;
    bitmap.CopyToBuffer(&buffer).map_err(unreadable)?;
    let reader = DataReader::FromBuffer(&buffer).map_err(unreadable)?;
    let mut px = vec![0u8; len as usize];
    reader.ReadBytes(&mut px).map_err(unreadable)?;
    for p in px.chunks_exact_mut(4) {
        p.swap(0, 2); // BGRA → RGBA
    }
    Ok(crate::snip::stitch::Img { w, h, px })
}

/// How fresh the person's last key, press or pointer move must be for Paste. Picking the row is one,
/// and Lens hears of it within a second.
const RECENT_INPUT_MS: u64 = 5_000;

/// Paste works while Lens Browser is the window in front and in use: the keyboard, mouse or touch
/// was used a moment ago.
fn paste_allowed(idle_ms: u64, in_front: bool) -> bool {
    in_front && idle_ms <= RECENT_INPUT_MS
}

/// Is Lens Browser the window in front? (Its pages are child windows inside it.)
#[cfg(windows)]
fn browser_in_front() -> bool {
    let window = host::rt().window.clone();
    let Some(Ok(own)) = window.map(|w| w.hwnd()) else { return false };
    let front = unsafe { windows::Win32::UI::WindowsAndMessaging::GetForegroundWindow() };
    !front.0.is_null() && front.0 as isize == own.0 as isize
}

#[cfg(not(windows))]
fn browser_in_front() -> bool {
    host::rt().window.is_some()
}

/// Paste: hands the clipboard's text to the page, which puts it in where the caret was when the
/// menu opened (the page's own paste handling gets it first).
#[tauri::command]
pub async fn browser_paste() -> Result<bool, String> {
    blocking(move || {
        if !paste_allowed(crate::win_desktop_input::idle_ms(), browser_in_front()) {
            return Err("Nothing was pasted. Press Ctrl+V to paste.".into());
        }
        let text = clipboard_text().ok_or("There's no text on the clipboard to paste.")?;
        let (_, view) = host::view_for(None)?;
        let r = host::eval_op(&view, json!({ "op": "paste", "text": text }), Duration::from_secs(3))?;
        Ok(r.get("ok").and_then(serde_json::Value::as_bool).unwrap_or(false))
    })
    .await
}

/// Paste in Lens's own windows (src/menu/appMenu.ts): the clipboard's text, or `None` when it
/// holds none. Read only when the person picks Paste.
#[tauri::command]
pub fn menu_clipboard_text() -> Option<String> {
    clipboard_text()
}

#[cfg(windows)]
fn clipboard_text() -> Option<String> {
    crate::clip::win::clipboard_text(1_000_000)
}

#[cfg(not(windows))]
fn clipboard_text() -> Option<String> {
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_web_addresses_and_inline_pictures() {
        assert!(accept("https://example.com/a.png").is_ok());
        assert!(accept("http://example.com/").is_ok());
        assert!(accept("data:image/png;base64,iVBORw0KGgo=").is_ok());
        assert!(accept("file:///C:/Windows/win.ini").is_err());
        assert!(accept("javascript:alert(1)").is_err());
        assert!(accept("data:text/html,<script>").is_err());
        assert!(accept("https://user:pw@example.com/a").is_err());
        assert!(accept("--output=x").is_err());
    }

    #[test]
    fn file_names_come_from_the_server_then_the_address() {
        assert_eq!(file_name("https://a.com/pics/cat.JPG?w=200", None, None), ("cat".into(), "jpg".into()));
        assert_eq!(file_name("https://a.com/dl?id=4", Some("attachment; filename=\"report 2026.pdf\""), None), ("report 2026".into(), "pdf".into()));
        assert_eq!(file_name("https://a.com/x", Some("attachment; filename*=UTF-8''caf%C3%A9.txt"), None), ("café".into(), "txt".into()));
        assert_eq!(file_name("https://a.com/", None, Some("image/webp")), ("download".into(), "webp".into()));
        assert_eq!(file_name("https://a.com/image", None, Some("image/png; charset=binary")), ("image".into(), "png".into()));
        let (stem, _) = file_name("https://a.com/..%2F..%2Fevil.png", None, None);
        assert!(!stem.contains('/') && !stem.contains('\\') && !stem.contains(".."));
    }

    #[test]
    fn nothing_saved_runs_by_its_extension() {
        assert_eq!(safe_ext("exe"), "exe.download");
        assert_eq!(safe_ext("lnk"), "lnk.download");
        for ext in ["iso", "img", "vhdx", "docm", "xlsm", "xll", "pptm", "appinstaller", "msix", "chm"] {
            assert_eq!(safe_ext(ext), format!("{ext}.download"));
        }
        for ext in ["png", "pdf", "docx", "xlsx", "zip", "txt"] {
            assert_eq!(safe_ext(ext), ext);
        }
    }

    #[test]
    fn saved_files_say_where_they_came_from() {
        assert_eq!(
            zone_text("https://a.com/report.docx", Some("https://a.com/list")),
            "[ZoneTransfer]\r\nZoneId=3\r\nReferrerUrl=https://a.com/list\r\nHostUrl=https://a.com/report.docx\r\n"
        );
        assert_eq!(zone_text("about:internet", None), "[ZoneTransfer]\r\nZoneId=3\r\nHostUrl=about:internet\r\n");
        // One line each, whatever an address holds.
        assert_eq!(zone_text("https://a.com/x\r\nZoneId=0", None).lines().filter(|l| l.starts_with("ZoneId=")).count(), 1);
    }

    /// The PC was shut down with half of it there, because the file had its last name from the first byte.
    #[test]
    fn a_saved_link_has_its_name_once_it_is_whole() {
        use crate::tellme::{is_half, whole_name};
        let dir = std::env::temp_dir().join(format!("lens-save-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let names = |dir: &Path| {
            let mut all: Vec<String> = std::fs::read_dir(dir).unwrap().flatten().map(|e| e.file_name().to_string_lossy().into_owned()).collect();
            all.sort();
            all
        };
        /// Sends a few bytes at a time, looks into the folder before each, and breaks off where it is told to.
        struct Site<'a> {
            dir: &'a Path,
            left: u32,
            breaks: bool,
            seen: Vec<String>,
        }
        impl Read for Site<'_> {
            fn read(&mut self, buf: &mut [u8]) -> std::io::Result<usize> {
                self.seen.extend(std::fs::read_dir(self.dir)?.flatten().map(|e| e.file_name().to_string_lossy().into_owned()));
                if self.left == 0 {
                    return if self.breaks { Err(std::io::ErrorKind::ConnectionReset.into()) } else { Ok(0) };
                }
                self.left -= 1;
                buf[..3].copy_from_slice(b"abc");
                Ok(3)
            }
        }
        let marked = std::cell::RefCell::new(Vec::new());
        let save = |site: &mut Site, stem: &str, ext: &str, came: &mut dyn FnMut(u64)| save_whole(site, &dir, stem, ext, &|f| marked.borrow_mut().push(f.to_path_buf()), came);
        let mut site = Site { dir: &dir, left: 3, breaks: false, seen: Vec::new() };
        let mut sizes = Vec::new();
        let path = save(&mut site, "big", "zip", &mut |n| sizes.push(n)).unwrap();
        assert_eq!((path.as_path(), std::fs::read(&path).unwrap().as_slice()), (dir.join("big.zip").as_path(), b"abcabcabc".as_slice()));
        assert_eq!(sizes, [3, 6, 9]);
        assert_eq!(names(&dir), ["big.zip"]);
        assert_eq!(site.seen.len(), 4);
        for name in &site.seen {
            assert!(is_half(name), "{name}");
            assert_eq!(whole_name(name).as_deref(), Some("big.zip"));
        }
        assert_eq!(marked.borrow().as_slice(), [half_of(&path)], "Windows' mark is on it before anybody can open it");
        // The next one of that name goes beside it, a program can't be started, and one that breaks off leaves nothing.
        let again = |breaks| Site { dir: &dir, left: 1, breaks, seen: Vec::new() };
        assert_eq!(save(&mut again(false), "big", "zip", &mut |_| {}).unwrap(), dir.join("big (2).zip"));
        assert_eq!(save(&mut again(false), "setup", "exe", &mut |_| {}).unwrap(), dir.join("setup.exe.download"));
        assert_eq!(save(&mut again(true), "cut", "iso", &mut |_| {}).unwrap_err(), "The download stopped partway. Try again.");
        assert_eq!(names(&dir), ["big (2).zip", "big.zip", "setup.exe.download"]);
        // Two at once from the same link.
        std::fs::write(half_of(&dir.join("twin.pdf")), "").unwrap();
        assert_eq!(save(&mut again(false), "twin", "pdf", &mut |_| {}).unwrap(), dir.join("twin (2).pdf"));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[cfg(windows)]
    #[test]
    fn the_mark_is_readable_beside_the_file() {
        let dir = std::env::temp_dir().join(format!("lens-zone-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let file = dir.join("report.docx");
        std::fs::write(&file, b"x").unwrap();
        mark_from_web(&file, "https://a.com/report.docx", None);
        // A drive that can't hold the mark goes without; the file is untouched either way.
        if let Ok(mark) = std::fs::read_to_string(format!("{}:Zone.Identifier", file.display())) {
            assert!(mark.contains("ZoneId=3"));
        }
        assert_eq!(std::fs::read(&file).unwrap(), b"x");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn saving_sends_the_cookies_the_tab_would() {
        let jar = [
            Cookie::build(("sid", "abc")).secure(true).same_site(SameSite::Lax).build(),
            Cookie::build(("strict", "1")).secure(true).same_site(SameSite::Strict).build(),
            Cookie::build(("theme", "dark")).build(),
            Cookie::build(("odd", "caf\u{e9}")).build(),
            Cookie::build(("line", "a\r\nb")).build(),
        ];
        let to = |u: &str| Url::parse(u).unwrap();
        let sent = |url: &str, page: Option<&str>| cookie_header(&jar, &to(url), page).unwrap_or_default();
        assert_eq!(sent("https://files.a.com/x", Some("https://a.com/list")), "sid=abc; strict=1; theme=dark");
        assert_eq!(sent("https://a.com/x", Some("https://other.org/")), "sid=abc; theme=dark");
        assert_eq!(sent("https://a.com/x", Some("https://nota.com/")), "sid=abc; theme=dark");
        assert_eq!(sent("https://a.com/x", None), "sid=abc; theme=dark");
        assert_eq!(sent("http://a.com/x", Some("http://a.com/")), "theme=dark");
        assert_eq!(cookie_header(&[], &to("https://a.com/x"), None), None);
    }

    /// A small site: answers each request with the next of `answers`, and says what it was asked.
    fn site(answers: Vec<String>) -> (u16, std::thread::JoinHandle<Vec<String>>) {
        let door = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let port = door.local_addr().unwrap().port();
        let asked = std::thread::spawn(move || {
            answers
                .into_iter()
                .map(|answer| {
                    let (mut to, _) = door.accept().unwrap();
                    let (mut said, mut buf) = (Vec::new(), [0u8; 1024]);
                    while !said.windows(4).any(|w| w == b"\r\n\r\n") {
                        let n = to.read(&mut buf).unwrap();
                        said.extend_from_slice(&buf[..n]);
                    }
                    to.write_all(answer.as_bytes()).unwrap();
                    String::from_utf8(said).unwrap().to_ascii_lowercase()
                })
                .collect()
        });
        (port, asked)
    }

    #[test]
    fn every_address_gets_its_own_cookies() {
        let on = |to: &str| format!("HTTP/1.1 302 Found\r\nLocation: {to}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
        let done = "HTTP/1.1 200 OK\r\nContent-Length: 4\r\nConnection: close\r\n\r\nfile".to_string();
        let (other, there) = site(vec![on("/two"), done.clone()]);
        let (own, here) = site(vec![on("/moved"), on(&format!("http://localhost:{other}/one"))]);
        let jar = |to: &Url| {
            let sid = if to.host_str() == Some("localhost") { "there" } else { "here" };
            vec![Cookie::new("sid", sid), Cookie::build(("strict", sid)).same_site(SameSite::Strict).build()]
        };
        let page = format!("http://127.0.0.1:{own}/list");
        let resp = fetch(&format!("http://127.0.0.1:{own}/file"), Some(&page), jar, "lost").unwrap();
        assert_eq!(resp.url().as_str(), format!("http://localhost:{other}/two"));
        assert_eq!(resp.text().unwrap(), "file");
        for asked in here.join().unwrap() {
            assert!(asked.contains("cookie: sid=here; strict=here\r\n"), "{asked}");
        }
        for asked in there.join().unwrap() {
            assert!(asked.contains("cookie: sid=there\r\n") && !asked.contains("here;") && !asked.contains("strict"), "{asked}");
        }
        // Coming back from another site, a cookie kept for the page's own site stays home.
        let (own, here) = site(vec![done]);
        let (other, there) = site(vec![on(&format!("http://127.0.0.1:{own}/file"))]);
        fetch(&format!("http://localhost:{other}/go"), Some(&format!("http://127.0.0.1:{own}/list")), jar, "lost").unwrap();
        there.join().unwrap();
        let asked = here.join().unwrap().remove(0);
        assert!(asked.contains("cookie: sid=here\r\n") && !asked.contains("strict"), "{asked}");
    }

    #[test]
    fn a_link_that_leaves_the_web_or_never_ends_is_not_followed() {
        let on = |to: &str| format!("HTTP/1.1 302 Found\r\nLocation: {to}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
        for to in ["file:///C:/Windows/win.ini", "data:image/png;base64,iVBORw0KGgo=", "https://user:pw@example.com/a"] {
            let (port, asked) = site(vec![on(to)]);
            assert!(fetch(&format!("http://127.0.0.1:{port}/"), None, |_| Vec::new(), "lost").is_err(), "{to}");
            asked.join().unwrap();
        }
        let (port, asked) = site(vec![on("/again"); MAX_HOPS + 1]);
        assert!(fetch(&format!("http://127.0.0.1:{port}/"), None, |_| Vec::new(), "lost").is_err());
        asked.join().unwrap();
    }

    #[test]
    fn paste_works_while_lens_browser_is_in_front() {
        assert!(paste_allowed(0, true));
        assert!(paste_allowed(RECENT_INPUT_MS, true));
        assert!(!paste_allowed(RECENT_INPUT_MS + 1, true));
        assert!(!paste_allowed(0, false));
        assert!(!paste_allowed(u64::MAX, true));
    }

    #[test]
    fn inline_pictures_decode() {
        let (b, ext) = data_url("data:image/png;base64,iVBORw0KGgo=").unwrap();
        assert_eq!(ext, "png");
        assert_eq!(&b[..4], b"\x89PNG");
        let (b, ext) = data_url("data:image/svg+xml,%3Csvg%3E").unwrap();
        assert_eq!(ext, "svg");
        assert_eq!(b, b"<svg>");
    }
}
