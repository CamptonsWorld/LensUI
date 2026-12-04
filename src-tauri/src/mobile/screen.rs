//! The phone's Desk view: small JPEG pictures of the PC's main screen, and taps mapped back to
//! screen points. The phone pulls one picture at a time (`frame`), so a slow phone or a busy
//! Wi-Fi gets fewer pictures rather than a growing queue. Full level only (proto::Cmd::needs_full).

// Unit tests record commands instead of running them (mod.rs `handle`), so grab/point go unused there.
#![cfg_attr(test, allow(dead_code))]

use std::collections::HashSet;
use std::sync::Mutex;

/// Phones with a picture being made right now (one at a time each).
static BUSY: Mutex<Option<HashSet<u64>>> = Mutex::new(None);

/// Claims the one picture a phone may have in flight. False while its last one is still being made.
pub fn claim(serial: u64) -> bool {
    let mut b = BUSY.lock().unwrap_or_else(|e| e.into_inner());
    b.get_or_insert_with(HashSet::new).insert(serial)
}

pub fn release(serial: u64) {
    if let Some(s) = BUSY.lock().unwrap_or_else(|e| e.into_inner()).as_mut() {
        s.remove(&serial);
    }
}

/// Averages RGBA `src` (w x h) down to at most `max_w` wide, keeping the shape. Returns RGB.
pub fn shrink(src: &[u8], w: u32, h: u32, max_w: u32) -> (Vec<u8>, u32, u32) {
    let (w, h) = (w.max(1), h.max(1));
    let dw = w.min(max_w.max(1));
    let dh = ((h as u64 * dw as u64) / w as u64).max(1) as u32;
    let mut out = Vec::with_capacity((dw * dh * 3) as usize);
    for y in 0..dh {
        let y0 = (y as u64 * h as u64 / dh as u64) as u32;
        let y1 = (((y + 1) as u64 * h as u64 / dh as u64) as u32).max(y0 + 1).min(h);
        for x in 0..dw {
            let x0 = (x as u64 * w as u64 / dw as u64) as u32;
            let x1 = (((x + 1) as u64 * w as u64 / dw as u64) as u32).max(x0 + 1).min(w);
            let (mut r, mut g, mut b, mut n) = (0u32, 0u32, 0u32, 0u32);
            for sy in y0..y1 {
                let row = (sy * w * 4) as usize;
                for sx in x0..x1 {
                    let i = row + (sx * 4) as usize;
                    if i + 2 < src.len() {
                        r += src[i] as u32;
                        g += src[i + 1] as u32;
                        b += src[i + 2] as u32;
                        n += 1;
                    }
                }
            }
            let n = n.max(1);
            out.extend_from_slice(&[(r / n) as u8, (g / n) as u8, (b / n) as u8]);
        }
    }
    (out, dw, dh)
}

/// RGB to JPEG. Quality 1-100.
pub fn jpeg(rgb: &[u8], w: u32, h: u32, quality: u8) -> Result<Vec<u8>, String> {
    if w == 0 || h == 0 || w > u16::MAX as u32 || h > u16::MAX as u32 || rgb.len() < (w * h * 3) as usize {
        return Err("bad picture size".into());
    }
    let mut out = Vec::with_capacity((w * h / 4) as usize);
    jpeg_encoder::Encoder::new(&mut out, quality.clamp(1, 100))
        .encode(rgb, w as u16, h as u16, jpeg_encoder::ColorType::Rgb)
        .map_err(|e| e.to_string())?;
    Ok(out)
}

/// A spot on the phone's picture (0..1 across and down) as a point on a screen rect.
pub fn to_screen(x: f32, y: f32, rx: i32, ry: i32, rw: i32, rh: i32) -> (i32, i32) {
    let px = rx + ((x.clamp(0.0, 1.0) as f64) * (rw.max(1) - 1) as f64).round() as i32;
    let py = ry + ((y.clamp(0.0, 1.0) as f64) * (rh.max(1) - 1) as f64).round() as i32;
    (px, py)
}

/// The message for one picture of the main screen.
pub fn frame_json(jpg: &[u8], w: u32, h: u32) -> String {
    use base64::Engine;
    serde_json::json!({ "t": "frame", "w": w, "h": h, "jpg": format!("data:image/jpeg;base64,{}", base64::engine::general_purpose::STANDARD.encode(jpg)) }).to_string()
}

/// The main screen's rect (physical pixels).
#[cfg(windows)]
pub fn main_rect() -> Option<crate::snip::geom::Rect> {
    let mons = crate::snip::win::monitors();
    mons.iter().find(|m| m.primary).or(mons.first()).map(|m| m.rect)
}

/// Takes one picture of the main screen, pointer included, at most `max_w` wide.
#[cfg(windows)]
pub fn grab(max_w: u32) -> Result<String, String> {
    let r = main_rect().ok_or("No screen found.")?;
    let img = crate::snip::win::capture_rect(&r, true)?;
    let (rgb, w, h) = shrink(&img.px, img.w, img.h, max_w);
    // Quality 62 keeps a 960-wide desktop around 60-120 KB: readable text, quick over Wi-Fi.
    let jpg = jpeg(&rgb, w, h, 62)?;
    Ok(frame_json(&jpg, w, h))
}

#[cfg(not(windows))]
pub fn grab(_max_w: u32) -> Result<String, String> {
    Err("The Desk view needs Windows.".into())
}

/// Moves the pointer to a spot on the main screen.
#[cfg(windows)]
pub fn point(x: f32, y: f32) -> bool {
    let Some(r) = main_rect() else { return false };
    let (px, py) = to_screen(x, y, r.x, r.y, r.w, r.h);
    unsafe { windows::Win32::UI::WindowsAndMessaging::SetCursorPos(px, py).is_ok() }
}

#[cfg(not(windows))]
pub fn point(_x: f32, _y: f32) -> bool {
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn shrink_averages_and_keeps_the_shape() {
        // 4x2 RGBA: left half black, right half white.
        let mut px = Vec::new();
        for _ in 0..2 {
            for x in 0..4 {
                let v = if x < 2 { 0 } else { 255 };
                px.extend_from_slice(&[v, v, v, 255]);
            }
        }
        let (rgb, w, h) = shrink(&px, 4, 2, 2);
        assert_eq!((w, h), (2, 1));
        assert_eq!(rgb, vec![0, 0, 0, 255, 255, 255]);
        // Never grows.
        let (_, w, h) = shrink(&px, 4, 2, 1600);
        assert_eq!((w, h), (4, 2));
    }

    #[test]
    fn jpeg_is_a_jpeg() {
        let (rgb, w, h) = shrink(&vec![128u8; 64 * 36 * 4], 64, 36, 32);
        let j = jpeg(&rgb, w, h, 62).unwrap();
        assert_eq!(&j[..2], &[0xFF, 0xD8]);
        assert!(jpeg(&rgb, w, h + 5, 62).is_err());
        let f: serde_json::Value = serde_json::from_str(&frame_json(&j, w, h)).unwrap();
        assert_eq!((f["t"].as_str(), f["w"].as_u64(), f["h"].as_u64()), (Some("frame"), Some(32), Some(18)));
        assert!(f["jpg"].as_str().unwrap().starts_with("data:image/jpeg;base64,/9j/"));
    }

    #[test]
    fn taps_land_inside_the_screen() {
        assert_eq!(to_screen(0.0, 0.0, -1920, 0, 1920, 1080), (-1920, 0));
        assert_eq!(to_screen(1.0, 1.0, 0, 0, 1920, 1080), (1919, 1079));
        assert_eq!(to_screen(0.5, 0.5, 0, 0, 1921, 1081), (960, 540));
        assert_eq!(to_screen(9.0, -3.0, 0, 0, 100, 100), (99, 0));
    }

    #[test]
    fn one_picture_in_flight_per_phone() {
        assert!(claim(77));
        assert!(!claim(77));
        assert!(claim(78));
        release(77);
        assert!(claim(77));
        release(77);
        release(78);
    }
}
