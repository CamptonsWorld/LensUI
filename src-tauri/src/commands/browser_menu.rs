//! Lens Browser's right-click menu rows that need Lens rather than the page
//! (docs/plans/context-menu.md): Save link as / Save image as (into Downloads, shown in the
//! downloads list), Copy image (decoded by Windows, put on the clipboard as a picture) and Paste
//! (the clipboard's text handed to the page, which puts it in at the remembered caret), and the
//! clipboard text for Paste in Lens's own windows.

use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::time::Duration;

use serde_json::json;
use tauri::AppHandle;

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

/// Never saves anything Windows would run on a double-click by its extension alone.
fn safe_ext(ext: &str) -> String {
    const RUNS: &[&str] = &["exe", "bat", "cmd", "com", "scr", "pif", "msi", "msp", "ps1", "vbs", "vbe", "js", "jse", "wsf", "wsh", "hta", "lnk", "reg", "cpl", "jar", "url"];
    if RUNS.contains(&ext) {
        format!("{ext}.download")
    } else {
        ext.to_string()
    }
}

fn client() -> Result<reqwest::blocking::Client, String> {
    reqwest::blocking::Client::builder()
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0")
        .connect_timeout(Duration::from_secs(15))
        .timeout(Duration::from_secs(60 * 30))
        .build()
        .map_err(|e| e.to_string())
}

fn save_into(dir: &Path, stem: &str, ext: &str) -> Result<PathBuf, String> {
    std::fs::create_dir_all(dir).map_err(|_| "Couldn't open your Downloads folder. Check it still exists.".to_string())?;
    let path = crate::media::paths::unique_path(dir, stem, &safe_ext(ext), &|p: &Path| p.exists());
    if !crate::media::paths::is_within(dir, &path) {
        return Err("Lens only saves into your Downloads folder.".into());
    }
    Ok(path)
}

/// Save link as / Save image as: downloads `url` into Downloads in the background and reports in
/// the downloads list. Returns the download's id.
#[tauri::command]
pub async fn browser_save_url(app: AppHandle, url: String, page: Option<String>) -> Result<u64, String> {
    let url = accept(&url)?;
    let dir = crate::browser::media_dl::downloads_dir(&app);
    if url.starts_with("data:") {
        return blocking(move || {
            let (bytes, ext) = data_url(&url)?;
            let path = save_into(&dir, "image", &ext)?;
            std::fs::write(&path, bytes).map_err(|e| format!("Couldn't save {} ({e}).", path.display()))?;
            let shown = path.display().to_string();
            Ok(host::download_add(&app, &shown, Some(shown.clone())))
        })
        .await;
    }
    let id = host::download_add(&app, &url, None);
    host::download_update(&app, id, |d| d.by = "link".into());
    let halt = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(false));
    let stop = halt.clone();
    crate::browser::downloads::own(id, move || stop.store(true, std::sync::atomic::Ordering::Relaxed));
    let referer = page.filter(|p| p.starts_with("https://") || p.starts_with("http://"));
    std::thread::spawn(move || {
        let result = (|| -> Result<PathBuf, String> {
            let mut req = client()?.get(&url);
            if let Some(r) = &referer {
                req = req.header("Referer", r.as_str());
            }
            let mut resp = req.send().map_err(|_| "Couldn't reach that site. Check your connection and try again.".to_string())?;
            if !resp.status().is_success() {
                return Err(format!("That site wouldn't send it (error {}). Try again later.", resp.status().as_u16()));
            }
            let total = resp.content_length();
            if total.is_some_and(|t| t > MAX_SAVE) {
                return Err("That file is too large to save here.".into());
            }
            let header = |k: &str| resp.headers().get(k).and_then(|v| v.to_str().ok()).map(str::to_string);
            let (stem, ext) = file_name(&url, header("content-disposition").as_deref(), header("content-type").as_deref());
            let path = save_into(&dir, &stem, &ext)?;
            let mut file = std::fs::File::create(&path).map_err(|e| format!("Couldn't save {} ({e}).", path.display()))?;
            let mut buf = vec![0u8; 64 * 1024];
            let mut done: u64 = 0;
            let mut shown = 0u32;
            loop {
                let n = match resp.read(&mut buf) {
                    Ok(0) => break,
                    Ok(n) => n,
                    Err(_) => {
                        drop(file);
                        let _ = std::fs::remove_file(&path);
                        return Err("The download stopped partway. Try again.".into());
                    }
                };
                if halt.load(std::sync::atomic::Ordering::Relaxed) {
                    drop(file);
                    let _ = std::fs::remove_file(&path);
                    return Err(String::new()); // cancelled: the list already says so
                }
                done += n as u64;
                if done > MAX_SAVE || file.write_all(&buf[..n]).is_err() {
                    drop(file);
                    let _ = std::fs::remove_file(&path);
                    return Err("Couldn't finish saving that file. Try again.".into());
                }
                if let Some(t) = total.filter(|t| *t > 0) {
                    let pct = ((done * 100) / t) as u32;
                    if pct != shown {
                        shown = pct;
                        host::download_update(&app, id, |d| {
                            d.progress = Some(done as f64 / t as f64);
                            d.received = done;
                            d.total = Some(t);
                        });
                    }
                }
            }
            Ok(path)
        })();
        crate::browser::downloads::disown(id);
        host::download_update(&app, id, |d| {
            d.progress = None;
            match &result {
                Err(_) if d.canceled => {}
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
            let mut req = client()?.get(&url);
            if let Some(r) = page.filter(|p| p.starts_with("https://") || p.starts_with("http://")) {
                req = req.header("Referer", r);
            }
            let resp = req.send().map_err(|_| "Couldn't reach that image. Check your connection.".to_string())?;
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

/// Paste: hands the clipboard's text to the page, which puts it in where the caret was when the
/// menu opened (the page's own paste handling gets it first).
#[tauri::command]
pub async fn browser_paste() -> Result<bool, String> {
    blocking(move || {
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
        assert_eq!(safe_ext("png"), "png");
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
