//! Lens Browser settings saved as changes (docs/plans/settings-overhaul.md).
//!
//! Every window that shows the browser's settings keeps its own copy: the browser itself, the
//! Lens Browser card in Lens Settings, Saved themes. Each used to save its whole copy, so a
//! window with an older one quietly put back whatever had changed since: a tabs layout picked
//! in the browser, a site's zoom, a word saved from a page. A window now sends only the fields
//! it changed and they are merged into the current settings, the way `config::apply_patch` does
//! for Lens's own settings.
//!
//! [`effects`] says what a change needs done, so a colour slider no longer re-filters every open
//! tab and waits on every page (docs/plans/performance.md).
//!
//! Pure; tested below.

use serde_json::Value;

use super::model::BrowserSettings;
use super::prefs::EnginePrefs;

/// Maps whose keys come and go (a site's zoom, a permission's default, a colour of your own). A
/// change replaces the whole map, so a key that was taken out stays out. Mirrors `WHOLE` in
/// src/browser/settingsSave.ts (src/__tests__/browserSettingsSave.test.ts keeps the two equal).
pub const WHOLE: [&[&str]; 3] = [&["siteZoom"], &["permissionDefaults"], &["appearance", "look", "colors"]];

fn whole(path: &[&str]) -> bool {
    WHOLE.iter().any(|w| *w == path)
}

/// Lays `patch` over `doc`: objects merge key by key, anything else (values, arrays, and the
/// maps in [`WHOLE`]) replaces.
fn merge<'a>(doc: &mut Value, patch: &'a Value, path: &mut Vec<&'a str>) {
    match (doc, patch) {
        (Value::Object(d), Value::Object(p)) if !whole(path) => {
            for (k, v) in p {
                path.push(k.as_str());
                match d.get_mut(k) {
                    Some(slot) if slot.is_object() && v.is_object() => merge(slot, v, path),
                    _ => {
                        d.insert(k.clone(), v.clone());
                    }
                }
                path.pop();
            }
        }
        (d, p) => *d = p.clone(),
    }
}

/// The current settings with one window's changes merged in (`browser_settings_patch`). A patch
/// that does not fit (a wrong type) is refused and the settings stay as they were. The result
/// still needs `BrowserState::repair_settings`.
pub fn apply_patch(current: &BrowserSettings, patch: &Value) -> Result<BrowserSettings, String> {
    if !patch.is_object() {
        return Err("A settings change must be an object.".into());
    }
    let mut doc = serde_json::to_value(current).map_err(|e| e.to_string())?;
    merge(&mut doc, patch, &mut Vec::new());
    serde_json::from_value(doc).map_err(|e| format!("That settings change doesn't fit: {e}"))
}

/// What a settings change needs done beyond saving it. Each of these touches every open tab, so
/// none of them runs for a change that doesn't need it.
#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub struct Effects {
    /// Blocking, its allowed sites or "Ask sites not to track you" changed: every open tab's
    /// request filter follows.
    pub blocking: bool,
    /// An engine switch or the Accessibility page style changed: every open tab gets them.
    pub engine: bool,
    /// The Windows title bar came or went.
    pub frame: bool,
    /// Something the page helper shows changed (the Lens menu, Magic hold, site buttons, AI,
    /// language learning): every open page is told.
    pub menu: bool,
}

pub fn effects(old: &BrowserSettings, new: &BrowserSettings) -> Effects {
    Effects {
        blocking: old.block_trackers != new.block_trackers || old.blocking_allow != new.blocking_allow || old.prefs.do_not_track != new.prefs.do_not_track,
        engine: EnginePrefs::of(&old.prefs) != EnginePrefs::of(&new.prefs) || old.prefs.page_access != new.prefs.page_access,
        frame: old.appearance.frame != new.appearance.frame,
        menu: old.lens_context_menu != new.lens_context_menu
            || old.magic_hold != new.magic_hold
            || old.site_buttons != new.site_buttons
            || old.ai.enabled != new.ai.enabled
            || old.ai.transcripts != new.ai.transcripts
            || old.prefs.learn != new.prefs.learn
            || old.appearance.accent != new.appearance.accent,
    }
}

/// Settings › Reset: every setting back to how it came. What the person made stays: link rules,
/// download rules, and the words they saved or marked as known (Languages › Your words).
pub fn reset(old: &BrowserSettings) -> BrowserSettings {
    let mut fresh = BrowserSettings { setup_seen: true, link_rules: old.link_rules.clone(), download_rules: old.download_rules.clone(), ..BrowserSettings::default() };
    fresh.prefs.learn.saved = old.prefs.learn.saved.clone();
    fresh.prefs.learn.known = old.prefs.learn.known.clone();
    fresh
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn a_patch_changes_only_its_own_fields() {
        // The browser switched to tabs on top and a page was zoomed; Lens Settings, holding an
        // older copy, then turned blocking off. Only blocking may change.
        let mut current = BrowserSettings::default();
        current.appearance.tabs_layout = "horizontal".into();
        current.site_zoom.insert("example.com".into(), 1.25);
        let next = apply_patch(&current, &json!({ "blockTrackers": false })).unwrap();
        assert!(!next.block_trackers);
        assert_eq!(next.appearance.tabs_layout, "horizontal");
        assert_eq!(next.site_zoom.get("example.com"), Some(&1.25));
    }

    #[test]
    fn nested_settings_merge_field_by_field() {
        let mut current = BrowserSettings::default();
        current.appearance.sidebar.mode = "stack".into();
        current.appearance.layout.page_frame = true;
        let next = apply_patch(&current, &json!({ "appearance": { "sidebar": { "width": 300 }, "layout": { "frameGap": 12 } }, "pageAccess": { "underlineLinks": true } })).unwrap();
        assert_eq!(next.appearance.sidebar.width, 300);
        assert_eq!(next.appearance.sidebar.mode, "stack");
        assert_eq!(next.appearance.layout.frame_gap, 12);
        assert!(next.appearance.layout.page_frame);
        assert!(next.prefs.page_access.underline_links);
        assert!(!next.prefs.page_access.focus_rings);
    }

    #[test]
    fn maps_and_lists_are_replaced_whole_so_a_removed_entry_stays_removed() {
        let mut current = BrowserSettings::default();
        current.site_zoom.insert("a.test".into(), 1.5);
        current.site_zoom.insert("b.test".into(), 0.9);
        current.prefs.permission_defaults.insert("camera".into(), "block".into());
        current.appearance.look.colors.insert("frame".into(), "#101010".into());
        current.appearance.look.colors.insert("text".into(), "#fafafa".into());
        current.blocking_allow = vec!["a.test".into(), "b.test".into()];
        let patch = json!({
            "siteZoom": { "b.test": 0.9 },
            "permissionDefaults": {},
            "appearance": { "look": { "colors": { "text": "#fafafa" } } },
            "blockingAllow": ["b.test"],
        });
        let next = apply_patch(&current, &patch).unwrap();
        assert_eq!(next.site_zoom.keys().collect::<Vec<_>>(), vec!["b.test"]);
        assert!(next.prefs.permission_defaults.is_empty());
        assert_eq!(next.appearance.look.colors.keys().collect::<Vec<_>>(), vec!["text"]);
        // The rest of Colours and style is untouched.
        assert_eq!(next.appearance.look.keys, current.appearance.look.keys);
        assert_eq!(next.blocking_allow, vec!["b.test".to_string()]);
    }

    #[test]
    fn no_accent_is_a_value_not_a_missing_field() {
        let mut current = BrowserSettings::default();
        current.appearance.accent = Some("#7c8cf8".into());
        let next = apply_patch(&current, &json!({ "appearance": { "accent": null } })).unwrap();
        assert_eq!(next.appearance.accent, None);
    }

    #[test]
    fn a_patch_that_does_not_fit_is_refused() {
        let current = BrowserSettings::default();
        assert!(apply_patch(&current, &json!({ "appearance": { "dither": "lots" } })).is_err());
        assert!(apply_patch(&current, &json!({ "maxLiveTabs": -1 })).is_err());
        assert!(apply_patch(&current, &json!(["blockTrackers"])).is_err());
        // A field Lens doesn't know is left out, not an error (an older build beside a newer one).
        assert_eq!(apply_patch(&current, &json!({ "notASetting": true })).unwrap(), current);
    }

    #[test]
    fn a_look_change_touches_no_open_tab() {
        let old = BrowserSettings::default();
        let mut new = old.clone();
        new.appearance.dither = 0;
        new.appearance.tabs_layout = "horizontal".into();
        new.appearance.sidebar.mode = "stack".into();
        new.appearance.layout.address_in_sidebar = true;
        new.sleep_after_min = 30;
        new.search_url = "https://www.google.com/search?q={q}".into();
        assert_eq!(effects(&old, &new), Effects::default());
    }

    #[test]
    fn each_change_asks_for_just_its_own_work() {
        let old = BrowserSettings::default();
        let with = |f: &dyn Fn(&mut BrowserSettings)| {
            let mut new = old.clone();
            f(&mut new);
            effects(&old, &new)
        };
        assert_eq!(with(&|s| s.block_trackers = false), Effects { blocking: true, ..Default::default() });
        assert_eq!(with(&|s| s.blocking_allow.push("a.test".into())), Effects { blocking: true, ..Default::default() });
        assert_eq!(with(&|s| s.prefs.do_not_track = false), Effects { blocking: true, ..Default::default() });
        assert_eq!(with(&|s| s.prefs.javascript = false), Effects { engine: true, ..Default::default() });
        assert_eq!(with(&|s| s.prefs.tracking_level = "strict".into()), Effects { engine: true, ..Default::default() });
        assert_eq!(with(&|s| s.prefs.page_access.calm_motion = true), Effects { engine: true, ..Default::default() });
        assert_eq!(with(&|s| s.appearance.frame = "windows".into()), Effects { frame: true, ..Default::default() });
        assert_eq!(with(&|s| s.lens_context_menu = false), Effects { menu: true, ..Default::default() });
        assert_eq!(with(&|s| s.ai.enabled = false), Effects { menu: true, ..Default::default() });
        assert_eq!(with(&|s| s.prefs.learn.on = true), Effects { menu: true, ..Default::default() });
        assert_eq!(with(&|s| s.appearance.accent = Some("#ff0000".into())), Effects { menu: true, ..Default::default() });
    }

    #[test]
    fn reset_keeps_what_the_person_made() {
        let mut old = BrowserSettings::default();
        old.appearance.tabs_layout = "horizontal".into();
        old.prefs.javascript = false;
        old.site_zoom.insert("a.test".into(), 1.5);
        old.prefs.learn.on = true;
        old.prefs.learn.known.push("es:casa".into());
        old.link_rules.push(super::super::model::LinkRule { id: "r1".into(), when: "domain".into(), value: "a.test".into(), space_id: "s1".into() });
        old.download_rules.push(super::super::model::DownloadRule { ext: "pdf".into(), folder: "C:\\Docs".into() });
        let fresh = reset(&old);
        assert_eq!(fresh.appearance, super::super::model::Appearance::default());
        assert!(fresh.prefs.javascript);
        assert!(fresh.site_zoom.is_empty());
        assert!(!fresh.prefs.learn.on);
        assert!(fresh.setup_seen);
        assert_eq!(fresh.prefs.learn.known, old.prefs.learn.known);
        assert_eq!(fresh.link_rules, old.link_rules);
        assert_eq!(fresh.download_rules, old.download_rules);
    }
}
