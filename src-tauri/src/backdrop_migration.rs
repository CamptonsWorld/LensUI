//! 0.6: Backdrop Lab is the one animated desktop (docs/plans/backdrops-0.6.md).
//!
//! On the first start of 0.6 every retired Playground scene, Theme glow and living wallpaper is
//! swapped for the closest Backdrop Lab preset, the cursor-reactive extras go off, and a living
//! theme pack is swapped for the closest regular pack (the frontend applies that one, since packs
//! live there). The old settings are backed up first, one notice says what changed, and
//! **Undo for now** puts them back and keeps the retired scenes until the next update.
//!
//! The step is marked in `wallpaper.json` (`backdropsVersion`), not in the main config's version,
//! so it runs exactly once whatever order other migrations land in.
//!
//! 0.7 (step 2, docs/plans/interactive-wallpapers.md): the interactive wallpapers replace the
//! built-in sets. A built-in Backdrop Lab look, or a scene step 1 would have moved to one, becomes
//! the closest interactive wallpaper (`PRESET_TO_WONDER`). Looks people made in Backdrop Lab stay.
//! Same backup, one notice, and Undo for now.

use crate::win_wallpaper::{self, WallpaperSettings};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::path::PathBuf;
use std::sync::Mutex;

/// Bump when a later release retires more scenes.
pub const BACKDROPS_VERSION: u32 = 2;
pub const BACKDROP_SCENE: &str = "backdrop";

/// The interactive wallpapers (src/playground/wonders/index.ts): id → name.
pub const WONDERS: &[(&str, &str)] = &[
    ("wonder-glass", "Liquid Glass"),
    ("wonder-coral", "Coral"),
    ("wonder-rain", "Night Rain"),
    ("wonder-sea", "Moon Sea"),
    ("wonder-peaks", "Paper Peaks"),
    ("wonder-fireflies", "Fireflies"),
    ("wonder-fluid", "Ink"),
    ("wonder-paper-mesh", "Mesh Gradient"),
    ("wonder-paper-liquid-metal", "Liquid Metal"),
    ("wonder-paper-gem-smoke", "Gem Smoke"),
    ("wonder-paper-smoke-ring", "Smoke Ring"),
    ("wonder-paper-god-rays", "God Rays"),
    ("wonder-paper-warp", "Warp"),
];

/// Built-in Backdrop Lab look (id, name) → the interactive wallpaper that replaces it (mirrors
/// src/playground/wonders/retired.ts; a test keeps the two equal).
pub const PRESET_TO_WONDER: &[(&str, &str, &str)] = &[
    ("lens-nebula", "Lens Nebula", "wonder-paper-gem-smoke"),
    ("lens-obsidian-glow", "Obsidian Glow", "wonder-paper-mesh"),
    ("lens-aperture", "Aperture", "wonder-paper-smoke-ring"),
    ("lens-cloud", "Lens Cloud", "wonder-paper-gem-smoke"),
    ("soft-peach-mist", "Peach Mist", "wonder-paper-mesh"),
    ("soft-lagoon", "Lagoon", "wonder-paper-mesh"),
    ("soft-lilac-hour", "Lilac Hour", "wonder-paper-mesh"),
    ("soft-tidal-bands", "Tidal Bands", "wonder-paper-warp"),
    ("soft-ember-bands", "Ember Bands", "wonder-paper-warp"),
    ("soft-lava-lamp", "Lava Lamp", "wonder-glass"),
    ("soft-ink-drift", "Ink Drift", "wonder-fluid"),
    ("soft-rose-smoke", "Rose Smoke", "wonder-fluid"),
    ("light-gallery-beam", "Gallery Beam", "wonder-paper-god-rays"),
    ("light-cold-beam", "Cold Beam", "wonder-paper-god-rays"),
    ("light-cathedral", "Cathedral", "wonder-paper-god-rays"),
    ("light-dawn-line", "Dawn Line", "wonder-peaks"),
    ("light-edge-of-night", "Edge of Night", "wonder-paper-mesh"),
    ("light-mint-edge", "Mint Edge", "wonder-paper-mesh"),
    ("light-corona", "Corona", "wonder-paper-smoke-ring"),
    ("light-hyperspace", "Hyperspace", "wonder-paper-god-rays"),
    ("light-festival", "Festival Lights", "wonder-fireflies"),
    ("light-prism", "Prism", "wonder-paper-liquid-metal"),
    ("nature-polar-curtain", "Polar Curtain", "wonder-paper-warp"),
    ("nature-stage-curtain", "Stage Curtain", "wonder-paper-warp"),
    ("nature-pool-floor", "Pool Floor", "wonder-glass"),
    ("nature-moon-sea", "Moon Sea", "wonder-sea"),
    ("nature-violet-sea", "Violet Sea", "wonder-sea"),
    ("nature-afternoon-wall", "Afternoon Wall", "wonder-rain"),
    ("nature-blue-hour-wall", "Blue Hour Wall", "wonder-rain"),
    ("nature-sky-islands", "Sky Islands", "wonder-peaks"),
    ("nature-orbit-dawn", "Orbit Dawn", "wonder-sea"),
    ("nature-red-giant", "Red Giant", "wonder-sea"),
    ("pattern-carrara", "Carrara", "wonder-paper-warp"),
    ("pattern-malachite", "Malachite", "wonder-paper-warp"),
    ("pattern-leaded-glass", "Leaded Glass", "wonder-coral"),
    ("pattern-dot-sun", "Dot Sun", "wonder-coral"),
    ("pattern-mandala", "Mandala", "wonder-coral"),
    ("pattern-midnight-tiles", "Midnight Tiles", "wonder-rain"),
    ("pattern-copper-tiles", "Copper Tiles", "wonder-rain"),
    ("glass-fluted-dusk", "Fluted Dusk", "wonder-glass"),
    ("glass-ice-flutes", "Ice Flutes", "wonder-glass"),
    ("glass-rose-quartz", "Rose Quartz", "wonder-paper-liquid-metal"),
    ("glass-amethyst", "Amethyst", "wonder-paper-liquid-metal"),
    ("glass-night-drive", "Night Drive", "wonder-rain"),
    ("glass-blue-rush", "Blue Rush", "wonder-rain"),
    ("look-neon-haze", "Neon Haze", "wonder-paper-mesh"),
    ("look-ember-coals", "Ember Coals", "wonder-paper-mesh"),
    ("look-frost-bloom", "Frost Bloom", "wonder-paper-mesh"),
    ("look-quiet-hills", "Quiet Hills", "wonder-peaks"),
    ("look-sky-swoosh", "Sky Swoosh", "wonder-paper-warp"),
    ("look-meadow", "Meadow", "wonder-peaks"),
    ("look-silk-bloom", "Silk Bloom", "wonder-paper-warp"),
    ("look-aqua-swoosh", "Aqua Swoosh", "wonder-paper-warp"),
    ("look-dune-dusk", "Dune Dusk", "wonder-peaks"),
    ("look-crt-green", "Phosphor Glow", "wonder-coral"),
    ("look-teal-desk", "Teal Desk", "wonder-paper-warp"),
    ("look-sunset-grid", "Sunset Grid", "wonder-peaks"),
    ("look-pixel-quest", "Pixel Quest", "wonder-peaks"),
    ("look-print-wave", "Print Wave", "wonder-paper-warp"),
    ("look-riso-bloom", "Riso Bloom", "wonder-coral"),
    ("look-night-skyline", "Night Skyline", "wonder-rain"),
];

/// A look in the theme's colours (the old Theme glow) becomes this one.
pub const THEME_GLOW_WONDER: &str = "wonder-paper-mesh";

pub fn wonder_name(id: &str) -> Option<&'static str> {
    WONDERS.iter().find(|(w, _)| *w == id).map(|(_, n)| *n)
}

fn wonder_for_preset(preset: &str) -> Option<&'static str> {
    // Looks drawn from a theme pack's colours ("pack-…") go the way of the old Theme glow.
    if preset.starts_with("pack-") {
        return Some(THEME_GLOW_WONDER);
    }
    PRESET_TO_WONDER.iter().find(|(p, ..)| *p == preset).map(|(_, _, w)| *w)
}

/// The built-in look a Backdrop Lab code carries, by its name ("LBG1.<base64url JSON>"). A look
/// someone made and renamed has no match and stays theirs.
fn preset_in_code(code: &str) -> Option<&'static str> {
    use base64::Engine;
    let body = code.trim().strip_prefix("LBG1.")?;
    let bytes = base64::engine::general_purpose::URL_SAFE_NO_PAD.decode(body.trim_end_matches('=')).ok()?;
    let v: Value = serde_json::from_slice(&bytes).ok()?;
    let name = v.get("name")?.as_str()?;
    PRESET_TO_WONDER.iter().find(|(_, n, _)| *n == name).map(|(p, ..)| *p)
}

/// Step 2: the interactive wallpaper that replaces `scene` in `s`, if it's a retired one.
fn wonder_for(s: &WallpaperSettings, scene: &str) -> Option<&'static str> {
    if scene == BACKDROP_SCENE {
        let o = s.scene_options.get(BACKDROP_SCENE);
        let get = |k: &str| o.and_then(|o| o.get(k));
        if get("followTheme").and_then(Value::as_bool).unwrap_or(false) {
            return Some(THEME_GLOW_WONDER);
        }
        let preset = get("preset").and_then(Value::as_str).unwrap_or("lens-nebula");
        if preset == "custom" {
            let code = get("code").and_then(Value::as_str).unwrap_or("");
            return preset_in_code(code).and_then(wonder_for_preset);
        }
        return wonder_for_preset(preset);
    }
    let (_, preset, _, follow) = retired(scene)?;
    if *follow {
        return Some(THEME_GLOW_WONDER);
    }
    wonder_for_preset(preset)
}

/// Retired scene id → (Backdrop Lab preset id, its name, follow the theme's colours).
pub const SCENE_MAP: &[(&str, &str, &str, bool)] = &[
    ("aurora", "nature-polar-curtain", "Polar Curtain", false),
    ("living-aurora", "nature-polar-curtain", "Polar Curtain", false),
    ("starfield", "lens-nebula", "Lens Nebula", false),
    ("constellation", "lens-nebula", "Lens Nebula", false),
    ("living-moonlight", "lens-nebula", "Lens Nebula", false),
    ("living-tides", "nature-moon-sea", "Moon Sea", false),
    ("rain", "nature-moon-sea", "Moon Sea", false),
    ("living-golden-hour", "nature-afternoon-wall", "Afternoon Wall", false),
    ("living-desert", "nature-afternoon-wall", "Afternoon Wall", false),
    ("living-seasons", "nature-afternoon-wall", "Afternoon Wall", false),
    ("living-city-night", "pattern-midnight-tiles", "Midnight Tiles", false),
    ("flow", "soft-lagoon", "Lagoon", false),
    ("ink", "soft-lagoon", "Lagoon", false),
    ("sand", "glass-night-drive", "Night Drive", false),
    ("living-sky", "lens-nebula", "Lens Nebula", false),
    ("sky-clock", "lens-nebula", "Lens Nebula", false),
    ("living-weather", "lens-nebula", "Lens Nebula", false),
    // Theme glow: Backdrop Lab in the theme's own colours.
    ("ambient", "lens-nebula", "your theme's colours", true),
];

/// Living theme pack → the regular pack with the closest palette (picked by hand from base and
/// accent colours).
pub const PACK_MAP: &[(&str, &str)] = &[
    ("living-sky", "tokyo-night"),
    ("living-moonlight", "midnight"),
    ("living-seasons", "everforest-dark"),
    ("living-golden-hour", "gruvbox-warm"),
    ("living-weather", "nord-frost"),
    ("living-tides", "solarized-matte"),
    ("living-city-night", "cyberpunk-amber"),
    ("living-aurora", "everforest-dark"),
    ("living-desert", "gruvbox-warm"),
];

pub fn retired(scene: &str) -> Option<&'static (&'static str, &'static str, &'static str, bool)> {
    SCENE_MAP.iter().find(|(id, ..)| *id == scene)
}

pub fn pack_for(pack: &str) -> Option<&'static str> {
    PACK_MAP.iter().find(|(from, _)| *from == pack).map(|(_, to)| *to)
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackdropNotice {
    /// The scene that was showing ("" when only a pack or an idle/workspace scene changed).
    pub from_scene: String,
    /// The preset's name ("Polar Curtain").
    pub preset_name: String,
    /// Living pack to swap and its replacement (the frontend applies it).
    pub pack_from: Option<String>,
    pub pack_to: Option<String>,
    /// 0.7: `preset_name` names the interactive wallpaper that replaced the old one.
    #[serde(default)]
    pub interactive: bool,
}

impl BackdropNotice {
    pub fn is_empty(&self) -> bool {
        self.from_scene.is_empty() && self.preset_name.is_empty() && self.pack_from.is_none()
    }

    /// The one line the person sees.
    pub fn text(&self) -> String {
        if self.interactive {
            let lead = format!("Your wallpaper is now {}, the closest of Lens's new interactive wallpapers", self.preset_name);
            return match &self.pack_to {
                Some(p) => format!("{lead}, and your theme is now {p}."),
                None => format!("{lead}."),
            };
        }
        match (self.preset_name.is_empty(), &self.pack_to) {
            (false, Some(p)) => format!("Live wallpapers now come from Backdrop Lab. Yours is now {}, and your theme is now {}.", self.preset_name, p),
            (false, None) => format!("Live wallpapers now come from Backdrop Lab. Yours is now {}.", self.preset_name),
            (true, Some(p)) => format!("Living themes have retired. Your theme is now {p}, the closest match."),
            (true, None) => "Live wallpapers now come from Backdrop Lab.".to_string(),
        }
    }
}

#[cfg(test)]
fn set_preset(s: &mut WallpaperSettings, preset: &str, follow_theme: bool) {
    use serde_json::json;
    if !s.scene_options.is_object() {
        s.scene_options = Value::Object(Default::default());
    }
    let opts = s.scene_options.as_object_mut().expect("object");
    let mut b = opts.get(BACKDROP_SCENE).and_then(Value::as_object).cloned().unwrap_or_default();
    b.insert("preset".into(), json!(preset));
    b.insert("followTheme".into(), json!(follow_theme));
    opts.insert(BACKDROP_SCENE.into(), Value::Object(b));
}

/// Pure: swaps every retired scene and built-in look in `s` (and a living `theme_pack`) for its
/// replacement. Running it on already-migrated settings changes nothing and returns an empty notice.
pub fn migrate(s: &mut WallpaperSettings, theme_pack: &str) -> BackdropNotice {
    if s.backdrops_version >= BACKDROPS_VERSION {
        return BackdropNotice::default();
    }
    // Step 2 reads the scene as the person last saw it, so step 1's pack swap comes along but its
    // scene swap is decided again here (straight to the interactive wallpaper).
    let mut n = BackdropNotice::default();
    if s.backdrops_version < 1 {
        if let Some(to) = pack_for(theme_pack) {
            n.pack_from = Some(theme_pack.to_string());
            n.pack_to = Some(to.to_string());
        }
    }
    let main = wonder_for(s, &s.scene);
    let idle = wonder_for(s, &s.idle_scene);
    let spaces: Vec<(String, &'static str)> = s.workspace_scenes.iter().filter_map(|(k, v)| wonder_for(s, v).map(|w| (k.clone(), w))).collect();
    if let Some(w) = main {
        n.from_scene = s.scene.clone();
        n.preset_name = wonder_name(w).unwrap_or(w).to_string();
        n.interactive = true;
        s.scene = w.into();
    } else if let Some(w) = idle.or(spaces.first().map(|(_, w)| *w)) {
        n.preset_name = wonder_name(w).unwrap_or(w).to_string();
        n.interactive = true;
    }
    if let Some(w) = idle {
        s.idle_scene = w.into();
    }
    for (k, w) in spaces {
        s.workspace_scenes.insert(k, w.into());
    }
    // The interactive wallpapers answer the cursor, so the input hook comes on with them.
    s.interactive = s.scene.starts_with("wonder-") || s.workspace_scenes.values().any(|v| v.starts_with("wonder-"));
    s.ripples = false;
    // Undo in 0.6 kept the retired scenes "until the next update": this is that update.
    s.keep_retired = false;
    s.backdrops_version = BACKDROPS_VERSION;
    n
}

/// Step 1 (0.6), kept for its tests and as the record of what moved where.
#[cfg(test)]
pub fn migrate_v1(s: &mut WallpaperSettings, theme_pack: &str) -> BackdropNotice {
    let mut n = BackdropNotice::default();
    if s.backdrops_version >= 1 {
        return n;
    }
    // The wallpaper scene picks the preset; idle and workspace scenes follow it (Backdrop Lab's
    // options are per scene, so every place that showed a retired scene shows the same backdrop).
    let main = retired(&s.scene).copied();
    let first_other = std::iter::once(s.idle_scene.as_str())
        .chain(s.workspace_scenes.values().map(String::as_str))
        .find_map(retired)
        .copied();
    if let Some((from, preset, name, follow)) = main.or(first_other) {
        let already = s.scene_options.get(BACKDROP_SCENE).is_some();
        if main.is_some() || !already {
            set_preset(s, preset, follow);
        }
        if main.is_some() {
            n.from_scene = from.to_string();
            s.scene = BACKDROP_SCENE.into();
        }
        n.preset_name = name.to_string();
    }
    if retired(&s.idle_scene).is_some() {
        s.idle_scene = BACKDROP_SCENE.into();
    }
    for v in s.workspace_scenes.values_mut() {
        if retired(v).is_some() {
            *v = BACKDROP_SCENE.into();
        }
    }
    // The cursor-reactive extras retire with the scenes that used them.
    s.interactive = false;
    s.ripples = false;
    if let Some(to) = pack_for(theme_pack) {
        n.pack_from = Some(theme_pack.to_string());
        n.pack_to = Some(to.to_string());
    }
    s.backdrops_version = 1;
    n
}

/// After migration, a retired scene chosen by any path (voice "aurora wallpaper", AI, an old
/// `.lenstheme`) becomes its interactive wallpaper, unless the person chose Undo for now. A
/// Backdrop Lab look played on purpose is left alone.
pub fn map_on_save(s: &mut WallpaperSettings) {
    if s.keep_retired || s.backdrops_version < BACKDROPS_VERSION {
        return;
    }
    let mut any = false;
    if retired(&s.scene).is_some() {
        if let Some(w) = wonder_for(s, &s.scene) {
            s.scene = w.into();
            any = true;
        }
    }
    if retired(&s.idle_scene).is_some() {
        if let Some(w) = wonder_for(s, &s.idle_scene) {
            s.idle_scene = w.into();
        }
    }
    let swaps: Vec<(String, &'static str)> = s.workspace_scenes.iter().filter(|(_, v)| retired(v).is_some()).filter_map(|(k, v)| wonder_for(s, v).map(|w| (k.clone(), w))).collect();
    for (k, w) in swaps {
        s.workspace_scenes.insert(k, w.into());
        any = true;
    }
    if any {
        s.interactive = true;
    }
}

// ---------------------------------------------------------------------------------------------
// Runtime: once at start, the backup, the pending notice and Undo.
// ---------------------------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Backup {
    wallpaper: Value,
    theme_pack: String,
}

static PENDING: Mutex<Option<BackdropNotice>> = Mutex::new(None);

pub fn backup_path() -> PathBuf {
    crate::config::config_dir().join("backups").join("pre-0.7-wallpaper.json")
}

/// Runs the migration once, at start-up, before any wallpaper window reads its settings.
pub fn run_once(theme_pack: &str) {
    let raw = std::fs::read_to_string(crate::config::config_dir().join("wallpaper.json")).ok();
    let mut s = win_wallpaper::load_settings();
    if s.backdrops_version >= BACKDROPS_VERSION {
        return;
    }
    let before = raw.as_deref().and_then(|t| serde_json::from_str::<Value>(t).ok()).unwrap_or(Value::Null);
    let notice = migrate(&mut s, theme_pack);
    if !notice.is_empty() {
        let b = Backup { wallpaper: before, theme_pack: theme_pack.to_string() };
        let p = backup_path();
        if let Some(d) = p.parent() {
            let _ = std::fs::create_dir_all(d);
        }
        if let Err(e) = serde_json::to_vec_pretty(&b).map_err(|e| e.to_string()).and_then(|v| std::fs::write(&p, v).map_err(|e| e.to_string())) {
            // Without a backup there is no Undo: leave everything as it was and try next start.
            crate::tester::log("warn", "backdrops", &format!("Couldn't write the backup, not migrating yet: {e}"));
            return;
        }
    }
    match win_wallpaper::save_settings(s) {
        Ok(_) => {
            if !notice.is_empty() {
                crate::tester::log("info", "backdrops", &format!("Migrated: {}", notice.text()));
                *PENDING.lock().unwrap_or_else(|e| e.into_inner()) = Some(notice);
            }
        }
        Err(e) => {
            crate::tester::log("warn", "backdrops", &format!("Couldn't save the migrated wallpaper settings: {e}"));
        }
    }
}

/// The notice, once (the Dock shows it).
pub fn take_notice() -> Option<BackdropNotice> {
    PENDING.lock().unwrap_or_else(|e| e.into_inner()).take()
}

/// The last notice's backup exists (Settings shows Undo while it does).
pub fn can_undo() -> bool {
    backup_path().is_file() && !win_wallpaper::load_settings().keep_retired
}

/// Undo for now: the old wallpaper settings come back and stay until the next update. Returns
/// the theme pack to put back ("" when it wasn't changed).
pub fn undo() -> Result<String, String> {
    let text = std::fs::read_to_string(backup_path()).map_err(|_| "There's nothing to undo.".to_string())?;
    let b: Backup = serde_json::from_str(&text).map_err(|_| "The wallpaper backup couldn't be read.".to_string())?;
    let mut s: WallpaperSettings = if b.wallpaper.is_null() { WallpaperSettings::default() } else { serde_json::from_value(b.wallpaper).unwrap_or_default() };
    s.backdrops_version = BACKDROPS_VERSION;
    s.keep_retired = true;
    win_wallpaper::save_settings(s)?;
    Ok(if pack_for(&b.theme_pack).is_some() { b.theme_pack } else { String::new() })
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn with(scene: &str) -> WallpaperSettings {
        WallpaperSettings { scene: scene.into(), interactive: true, ripples: true, ..Default::default() }
    }

    #[test]
    fn every_retired_scene_maps_to_a_card_preset() {
        let card = ["lens-nebula", "soft-lagoon", "nature-polar-curtain", "nature-moon-sea", "nature-afternoon-wall", "pattern-midnight-tiles", "glass-night-drive"];
        for (id, preset, name, _) in SCENE_MAP {
            assert!(card.contains(preset), "{id} → {preset}");
            assert!(!name.is_empty());
            let mut s = with(id);
            let n = migrate_v1(&mut s, "");
            assert_eq!(s.scene, BACKDROP_SCENE);
            assert_eq!(n.from_scene, *id);
            assert_eq!(s.scene_options[BACKDROP_SCENE]["preset"], *preset);
            assert!(!s.interactive && !s.ripples);
        }
    }

    #[test]
    fn theme_glow_follows_the_theme() {
        let mut s = with("ambient");
        migrate_v1(&mut s, "");
        assert_eq!(s.scene_options[BACKDROP_SCENE]["followTheme"], true);
    }

    #[test]
    fn idle_and_workspace_scenes_follow() {
        let mut s = WallpaperSettings { scene: "".into(), idle_scene: "rain".into(), ..Default::default() };
        s.workspace_scenes.insert("ws-1".into(), "sand".into());
        s.workspace_scenes.insert("ws-2".into(), "backdrop".into());
        let n = migrate_v1(&mut s, "");
        assert_eq!(s.idle_scene, BACKDROP_SCENE);
        assert!(s.workspace_scenes.values().all(|v| v == BACKDROP_SCENE));
        assert_eq!(s.scene, "", "a picture wallpaper stays a picture");
        assert_eq!(n.from_scene, "");
        assert_eq!(n.preset_name, "Moon Sea");
    }

    #[test]
    fn existing_backdrop_choice_is_kept() {
        let mut s = WallpaperSettings { scene: "backdrop".into(), idle_scene: "aurora".into(), ..Default::default() };
        set_preset(&mut s, "glass-amethyst", false);
        migrate_v1(&mut s, "");
        assert_eq!(s.scene_options[BACKDROP_SCENE]["preset"], "glass-amethyst");
    }

    #[test]
    fn living_packs_map_to_real_packs() {
        for (from, to) in PACK_MAP {
            let n = migrate_v1(&mut WallpaperSettings::default(), from);
            assert_eq!(n.pack_to.as_deref(), Some(*to));
            assert!(!to.starts_with("living-"));
        }
        assert!(migrate_v1(&mut WallpaperSettings::default(), "nord-frost").pack_to.is_none());
    }

    #[test]
    fn runs_once_and_plain_settings_say_nothing() {
        let mut s = with("aurora");
        assert!(!migrate(&mut s, "living-sky").is_empty());
        let again = s.clone();
        assert!(migrate(&mut s, "living-sky").is_empty());
        assert_eq!(s, again);
        let mut fresh = WallpaperSettings::default();
        assert!(migrate(&mut fresh, "graphite").is_empty());
        assert_eq!(fresh.backdrops_version, BACKDROPS_VERSION);
    }

    fn backdrop(preset: &str) -> WallpaperSettings {
        let mut s = WallpaperSettings { scene: BACKDROP_SCENE.into(), backdrops_version: 1, ..Default::default() };
        set_preset(&mut s, preset, false);
        s
    }

    #[test]
    fn every_built_in_look_has_an_interactive_wallpaper() {
        for (preset, name, wonder) in PRESET_TO_WONDER {
            assert!(wonder_name(wonder).is_some(), "{preset} → {wonder}");
            assert!(!name.is_empty());
            let mut s = backdrop(preset);
            let n = migrate(&mut s, "");
            assert_eq!(s.scene, *wonder);
            assert!(n.interactive && s.interactive && !s.ripples);
            assert_eq!(n.from_scene, BACKDROP_SCENE);
            assert_eq!(n.preset_name, wonder_name(wonder).unwrap());
            // The old look stays in the file, so Undo and an older Lens still find it.
            assert_eq!(s.scene_options[BACKDROP_SCENE]["preset"], *preset);
        }
    }

    #[test]
    fn pre_0_6_scenes_go_straight_to_an_interactive_wallpaper() {
        for (id, ..) in SCENE_MAP {
            let mut s = with(id);
            let n = migrate(&mut s, "living-tides");
            assert!(s.scene.starts_with("wonder-"), "{id} → {}", s.scene);
            assert_eq!(n.from_scene, *id);
            assert_eq!(n.pack_to.as_deref(), Some("solarized-matte"));
        }
        let mut glow = with("ambient");
        migrate(&mut glow, "");
        assert_eq!(glow.scene, THEME_GLOW_WONDER);
    }

    fn code_named(name: &str) -> String {
        use base64::Engine;
        let json = serde_json::json!({ "name": name, "mode": "sea", "stops": [] }).to_string();
        format!("LBG1.{}", base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(json))
    }

    #[test]
    fn a_built_in_look_played_from_the_lab_moves_and_a_made_one_stays() {
        let mut s = backdrop("custom");
        s.scene_options[BACKDROP_SCENE]["code"] = json!(code_named("Moon Sea"));
        migrate(&mut s, "");
        assert_eq!(s.scene, "wonder-sea");
        let mut mine = backdrop("custom");
        mine.scene_options[BACKDROP_SCENE]["code"] = json!(code_named("My evening"));
        let n = migrate(&mut mine, "");
        assert_eq!(mine.scene, BACKDROP_SCENE);
        assert!(n.is_empty());
        assert_eq!(mine.backdrops_version, BACKDROPS_VERSION);
    }

    #[test]
    fn looks_drawn_from_a_theme_pack_follow_the_theme_glow() {
        let mut s = backdrop("pack-nord-frost");
        migrate(&mut s, "");
        assert_eq!(s.scene, THEME_GLOW_WONDER);
    }

    #[test]
    fn theme_coloured_looks_and_other_places_follow() {
        let mut s = backdrop("lens-nebula");
        s.scene_options[BACKDROP_SCENE]["followTheme"] = json!(true);
        s.idle_scene = BACKDROP_SCENE.into();
        s.workspace_scenes.insert("ws-1".into(), BACKDROP_SCENE.into());
        s.workspace_scenes.insert("ws-2".into(), "wonder-rain".into());
        migrate(&mut s, "");
        assert_eq!(s.scene, THEME_GLOW_WONDER);
        assert_eq!(s.idle_scene, THEME_GLOW_WONDER);
        assert_eq!(s.workspace_scenes["ws-1"], THEME_GLOW_WONDER);
        assert_eq!(s.workspace_scenes["ws-2"], "wonder-rain");
    }

    #[test]
    fn a_picture_stays_a_picture_and_0_6_undo_ends_now() {
        let mut s = WallpaperSettings { scene: "".into(), backdrops_version: 1, keep_retired: true, ..Default::default() };
        assert!(migrate(&mut s, "").is_empty());
        assert_eq!(s.scene, "");
        assert!(!s.keep_retired);
    }

    #[test]
    fn later_choices_of_retired_scenes_map_unless_kept() {
        let mut s = with("starfield");
        s.backdrops_version = BACKDROPS_VERSION;
        map_on_save(&mut s);
        assert!(s.scene.starts_with("wonder-"));
        let mut kept = with("starfield");
        kept.backdrops_version = BACKDROPS_VERSION;
        kept.keep_retired = true;
        map_on_save(&mut kept);
        assert_eq!(kept.scene, "starfield");
        let mut old = with("starfield");
        map_on_save(&mut old);
        assert_eq!(old.scene, "starfield", "not before the migration ran");
        // A Backdrop Lab look played on purpose after the update stays a Backdrop Lab look.
        let mut lab = backdrop("soft-lagoon");
        lab.backdrops_version = BACKDROPS_VERSION;
        map_on_save(&mut lab);
        assert_eq!(lab.scene, BACKDROP_SCENE);
    }

    #[test]
    fn notice_text() {
        let n = BackdropNotice { from_scene: "aurora".into(), preset_name: "Polar Curtain".into(), ..Default::default() };
        assert_eq!(n.text(), "Live wallpapers now come from Backdrop Lab. Yours is now Polar Curtain.");
        let p = BackdropNotice { pack_from: Some("living-sky".into()), pack_to: Some("tokyo-night".into()), ..Default::default() };
        assert!(p.text().contains("tokyo-night"));
        let w = BackdropNotice { from_scene: "backdrop".into(), preset_name: "Moon Sea".into(), interactive: true, ..Default::default() };
        assert_eq!(w.text(), "Your wallpaper is now Moon Sea, the closest of Lens's new interactive wallpapers.");
    }
}
