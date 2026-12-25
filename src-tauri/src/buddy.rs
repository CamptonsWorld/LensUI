//! Lens Buddy (docs/plans/lens-buddy.md): the figure that keeps the person company, and its studio.
//!
//! The Buddy is drawn and driven by its page (src/buddy/). Rust keeps the studio's window shut
//! until the feature ships, and holds the Buddy's look for the phone: the page hands it over as
//! one line of text (src/buddy/share.ts `buddyCode`), and Lens Mobile passes that line to a paired
//! phone so the same Buddy shows there. The line is a name and a look, and nothing else.

use std::sync::Mutex;

pub mod called;
pub mod desk;
pub mod edge;
pub mod goal;
pub mod keep;
pub mod sense;
pub mod sticker;
pub mod way;

/// The studio window's label (src-tauri/tauri.conf.json).
pub const LABEL: &str = "buddy";

/// Whether this build of Lens offers Lens Buddy at all. It is built but hidden until it is
/// complete and tested on a real PC (docs/plans/lens-buddy.md, "Release gate"): its studio window
/// is never built, and its page in Settings stays out. Build with `LENS_BUDDY=1` (the same
/// variable Vite reads for `__LENS_BUDDY__`, src/features.ts) to turn it on. To ship the Buddy,
/// make this and src/features.ts default to on.
pub fn available() -> bool {
    matches!(option_env!("LENS_BUDDY"), Some("1"))
}

/// The Buddy's own windows: its studio, and the one it stands in on the desktop.
pub const WINDOWS: [&str; 2] = [LABEL, desk::LABEL];

/// True for the Buddy's windows while it is hidden: they must not be built or shown.
pub fn shut(label: &str) -> bool {
    WINDOWS.contains(&label) && !available()
}

/// What a shared Buddy's line starts with (src/buddy/share.ts `BUDDY_CODE_START`).
const CODE_START: &str = "lensbuddy:";
/// A line longer than this is not a Buddy.
pub const CODE_MAX: usize = 8000;

/// The Buddy as its page last described it, kept only while Lens runs.
static SHARED: Mutex<Option<String>> = Mutex::new(None);

/// A shared Buddy's line, if that is what `code` is: the start, then only the letters, digits,
/// `-` and `_` of base64url. Anything else is refused, so the line can go into a message to the
/// phone exactly as it is.
pub fn clean_code(code: &str) -> Option<String> {
    let rest = code.strip_prefix(CODE_START)?;
    if rest.is_empty() || code.len() > CODE_MAX {
        return None;
    }
    if !rest.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_') {
        return None;
    }
    Some(code.to_string())
}

/// The Buddy's page says how the Buddy looks now. Kept for a paired phone; a line that is not a
/// Buddy clears it.
#[tauri::command]
pub(crate) fn buddy_share(code: String) {
    if !available() {
        return;
    }
    if let Ok(mut shared) = SHARED.lock() {
        *shared = clean_code(&code);
    }
}

/// What the phone is told about the Buddy: nothing while the Buddy is hidden, otherwise the line
/// its page last shared, or an empty line when no page has shared one since Lens started.
pub fn for_phone() -> Option<String> {
    if !available() {
        return None;
    }
    Some(SHARED.lock().ok().and_then(|s| s.clone()).unwrap_or_default())
}

/// A backup put its settings back (win_backup.rs): its pages and the one on the desktop follow them.
pub fn restored(app: &tauri::AppHandle) {
    if available() {
        keep::restored(app);
        desk::restored(app);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_studio_stays_shut_until_the_buddy_ships() {
        assert_eq!(shut(LABEL), !available());
        assert_eq!(shut(desk::LABEL), !available());
        assert!(!shut("settings"));
        assert!(!shut("petmaker"));
    }

    #[test]
    fn only_a_shared_buddys_line_is_kept_for_the_phone() {
        assert_eq!(clean_code("lensbuddy:eyJsZW5zQnVkZHkiOjF9").as_deref(), Some("lensbuddy:eyJsZW5zQnVkZHkiOjF9"));
        assert_eq!(clean_code("lensbuddy:a-b_C9").as_deref(), Some("lensbuddy:a-b_C9"));
        for bad in ["", "lensbuddy:", "buddy:abc", "lensbuddy:a b", "lensbuddy:a\"b", "lensbuddy:a\\", "lensbuddy:a}", "lensbuddy:a\n"] {
            assert!(clean_code(bad).is_none(), "{bad:?} must be refused");
        }
        assert!(clean_code(&format!("lensbuddy:{}", "a".repeat(CODE_MAX))).is_none());
    }

    #[test]
    fn a_hidden_buddy_tells_the_phone_nothing() {
        assert_eq!(for_phone().is_some(), available());
    }

    #[test]
    fn the_studio_is_built_on_first_use_only() {
        assert!(crate::app::setup::LAZY_LABELS.contains(&LABEL));
    }
}
