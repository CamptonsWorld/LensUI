// Upgrade keeps settings: the follow-through rules in docs/plans/follow-through.md, pinned.
// Each test plays one journey a person's settings take: an update, a step back to an older
// Lens, two parts of Lens sharing a file, a damaged file.
use super::*;
use crate::win_wallpaper::{remember_scene, sanitize_settings, WallpaperSettings};
use serde_json::json;
use std::path::PathBuf;

fn scratch(name: &str, file: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("lensui-keep-{}-{}", std::process::id(), name));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    dir.join(file)
}

/// A wallpaper.json as Lens 0.5.0 wrote it: before backdropsVersion, screens, perScreen and
/// recentScenes existed.
fn wallpaper_from_0_5_0() -> serde_json::Value {
    json!({
        "enabled": true,
        "file": "lake.jpg",
        "fit": "contain",
        "blur": 6,
        "dim": 20,
        "saturation": 120,
        "pauseWhenCovered": false,
        "pauseOnBattery": true,
        "accentHex": "#3A4F8F",
        "followAccent": true,
        "scene": "backdrop",
        "sceneOptions": { "backdrop": { "preset": "custom", "code": "LBG1.abc" } },
        "fps": 60,
        "calm": false,
        "interactive": false,
        "ripples": false,
        "workspaceScenes": { "2": "backdrop" },
        "idleEnabled": true,
        "idleMinutes": 15,
        "idleScene": ""
    })
}

#[test]
fn upgrade_keeps_every_wallpaper_choice() {
    let path = scratch("upgrade", "wallpaper.json");
    std::fs::write(&path, serde_json::to_vec(&wallpaper_from_0_5_0()).unwrap()).unwrap();
    let s = sanitize_settings(load::<WallpaperSettings>(&path));
    assert!(s.enabled);
    assert_eq!(s.file, "lake.jpg");
    assert_eq!(s.fit, "contain");
    assert_eq!((s.blur, s.dim, s.saturation, s.fps, s.idle_minutes), (6, 20, 120, 60, 15));
    assert!(!s.pause_when_covered && s.follow_accent && s.idle_enabled);
    assert_eq!(s.accent_hex, "#3A4F8F");
    assert_eq!(s.scene, "backdrop");
    assert_eq!(s.scene_options["backdrop"]["code"], "LBG1.abc");
    assert_eq!(s.workspace_scenes.get("2").map(String::as_str), Some("backdrop"));
    // Fields the old file lacked take their defaults.
    assert_eq!(s.screens, "same");
    assert!(s.recent_scenes.is_empty());
}

#[test]
fn an_older_lens_keeps_what_a_newer_one_saved() {
    // A dev build saved a field this build doesn't have, at the top and inside a known section.
    let path = scratch("downgrade", "wallpaper.json");
    let mut doc = wallpaper_from_0_5_0();
    doc["galaxyDensity"] = json!(0.7);
    doc["perScreen"] = json!({ "1920_0": { "show": "file", "file": "b.jpg", "fit": "cover", "tilt": 3 } });
    std::fs::write(&path, serde_json::to_vec(&doc).unwrap()).unwrap();

    let mut s = sanitize_settings(load::<WallpaperSettings>(&path));
    s.dim = 30; // the person changes something in the older build
    save(&path, &s).unwrap();

    let back: serde_json::Value = serde_json::from_slice(&std::fs::read(&path).unwrap()).unwrap();
    assert_eq!(back["dim"], 30, "the change is saved");
    assert_eq!(back["galaxyDensity"], 0.7, "the newer field survives the older build's save");
    assert_eq!(back["sceneOptions"]["backdrop"]["code"], "LBG1.abc");
}

#[test]
fn an_entry_the_person_removed_stays_removed() {
    // Maps (perScreen, workspaceScenes) and blobs (sceneOptions) belong to the value being saved.
    let path = scratch("removed", "wallpaper.json");
    let mut s = WallpaperSettings::default();
    s.workspace_scenes.insert("1".into(), "backdrop".into());
    s.scene_options = json!({ "backdrop": { "preset": "a" }, "sand": { "brush": 3 } });
    save(&path, &s).unwrap();
    s.workspace_scenes.clear();
    s.scene_options = json!({ "backdrop": { "preset": "a" } });
    save(&path, &s).unwrap();
    let back: serde_json::Value = serde_json::from_slice(&std::fs::read(&path).unwrap()).unwrap();
    assert_eq!(back["workspaceScenes"], json!({}));
    assert!(back["sceneOptions"].get("sand").is_none());
}

#[test]
fn one_bad_value_resets_only_that_value_and_keeps_a_copy() {
    let path = scratch("repair", "wallpaper.json");
    let mut doc = wallpaper_from_0_5_0();
    doc["blur"] = json!("lots");
    std::fs::write(&path, serde_json::to_vec(&doc).unwrap()).unwrap();
    let s = load::<WallpaperSettings>(&path);
    assert_eq!(s.blur, 0, "the damaged value takes its default");
    assert_eq!(s.file, "lake.jpg", "everything else is kept");
    assert_eq!(s.scene, "backdrop");
    let copies = std::fs::read_dir(path.parent().unwrap()).unwrap().flatten().filter(|e| e.file_name().to_string_lossy().contains(".unreadable-")).count();
    assert_eq!(copies, 1, "the file as it was is kept beside it");
}

#[test]
fn a_file_that_is_not_json_is_kept_aside_before_defaults() {
    let path = scratch("garbage", "music.json");
    std::fs::write(&path, b"{ half a file").unwrap();
    let m = load::<crate::music::MusicConfig>(&path);
    assert_eq!(m, crate::music::MusicConfig::default());
    let names: Vec<String> = std::fs::read_dir(path.parent().unwrap()).unwrap().flatten().map(|e| e.file_name().to_string_lossy().to_string()).collect();
    assert!(names.iter().any(|n| n.starts_with("music.json.unreadable-")), "{names:?}");
}

#[test]
fn a_damaged_settings_file_comes_back_from_its_last_good_copy() {
    let path = scratch("copy", "wallpaper.json");
    std::fs::write(&path, serde_json::to_vec(&wallpaper_from_0_5_0()).unwrap()).unwrap();
    load::<WallpaperSettings>(&path);
    std::fs::write(&path, b"").unwrap();
    assert_eq!(load::<WallpaperSettings>(&path).file, "lake.jpg");
    assert_eq!(std::fs::read(&path).unwrap(), serde_json::to_vec(&wallpaper_from_0_5_0()).unwrap(), "the file is whole again");
}

#[test]
fn settings_that_cannot_be_read_are_never_saved_over() {
    let path = scratch("held", "wallpaper.json");
    // A folder in the file's place: it can't be read, and that isn't "no such file".
    std::fs::create_dir(&path).unwrap();
    let mut s = load::<WallpaperSettings>(&path);
    assert!(s.file.is_empty(), "defaults for now");
    s.dim = 30;
    assert!(save(&path, &s).is_err());
    std::fs::remove_dir(&path).unwrap();
    std::fs::write(&path, serde_json::to_vec(&wallpaper_from_0_5_0()).unwrap()).unwrap();
    assert!(save(&path, &s).is_err(), "these settings never held what the file does");
    // Once a load has read it, everything is back and saves go through.
    let mut s = load::<WallpaperSettings>(&path);
    assert_eq!(s.file, "lake.jpg");
    s.dim = 30;
    save(&path, &s).unwrap();
    let back = load::<WallpaperSettings>(&path);
    assert_eq!((back.dim, back.file.as_str()), (30, "lake.jpg"));
}

#[test]
fn magic_settings_and_magic_routines_share_their_file_without_erasing_each_other() {
    let path = scratch("magic", "magic.json");
    let store = crate::ai::magic::MagicStore { version: 1, ..Default::default() };
    let gesture = crate::magic::MagicConfig { enabled: true, ..Default::default() };
    // Routines saved first, then gesture settings, then routines again.
    std::fs::write(&path, br#"{"version":1,"routines":[],"skills":[],"enabled":false}"#).unwrap();
    save(&path, &gesture).unwrap();
    let mut doc: serde_json::Value = serde_json::from_slice(&std::fs::read(&path).unwrap()).unwrap();
    assert_eq!(doc["enabled"], true);
    assert!(doc.get("routines").is_some(), "the gesture save kept the routines");
    save(&path, &store).unwrap();
    doc = serde_json::from_slice(&std::fs::read(&path).unwrap()).unwrap();
    assert_eq!(doc["enabled"], true, "the routines save kept the gesture settings");
}

#[test]
fn the_wallpaper_remembers_the_scenes_before_this_one() {
    let mut prev = WallpaperSettings { scene: "backdrop".into(), ..Default::default() };
    let mut next = WallpaperSettings { scene: "space".into(), ..Default::default() };
    assert_eq!(remember_scene(&prev, &next), vec!["backdrop".to_string()]);
    // A window holding an old copy (empty list) can't roll the list back: it comes from disk.
    prev.recent_scenes = vec!["sand".into(), "flow".into()];
    prev.scene = "space".into();
    next.scene = "backdrop".into();
    assert_eq!(remember_scene(&prev, &next), vec!["space", "sand", "flow"]);
    // Saving the same scene changes nothing; the list stays short.
    prev.recent_scenes = vec!["a".into(), "b".into(), "c".into(), "d".into()];
    prev.scene = "e".into();
    next.scene = "f".into();
    assert_eq!(remember_scene(&prev, &next).len(), crate::win_wallpaper::RECENT_SCENES);
}

#[test]
fn config_from_a_newer_lens_keeps_the_persons_settings() {
    let path = scratch("newer-config", "config.json");
    let mut doc = serde_json::to_value(crate::config::LensConfig::default()).unwrap();
    doc["theme"]["preset"] = json!("obsidian");
    doc["dock"]["iconSize"] = json!(41);
    doc["configVersion"] = json!(crate::win_backup::CURRENT_CONFIG_VERSION + 1);
    doc["holoDock"] = json!({ "on": true });
    doc["dock"]["wobble"] = json!(2);
    std::fs::write(&path, serde_json::to_vec(&doc).unwrap()).unwrap();

    let cfg = crate::config::read_newer_config(doc.clone(), &path).expect("read, not reset");
    let mut out = serde_json::to_value(&cfg).unwrap();
    assert_eq!(out["theme"]["preset"], "obsidian");
    assert_eq!(out["dock"]["iconSize"], 41);
    assert!(path.with_file_name(format!("config.json.from-config-v{}", crate::win_backup::CURRENT_CONFIG_VERSION + 1)).exists());

    // Saving from this build keeps the newer fields and the newer version.
    crate::config::keep_newer_fields(&mut out, &doc);
    assert_eq!(out["holoDock"]["on"], true);
    assert_eq!(out["dock"]["wobble"], 2);
    assert_eq!(out["configVersion"], crate::win_backup::CURRENT_CONFIG_VERSION + 1);
    // A config from this build or an older one isn't treated as newer.
    let mut same = doc.clone();
    same["configVersion"] = json!(crate::win_backup::CURRENT_CONFIG_VERSION);
    assert!(crate::config::read_newer_config(same, &path).is_none());
}

#[test]
fn upgrade_keeps_config_choices_through_the_migrations() {
    // A config from one version back, missing a section added since: migrated and loaded,
    // every choice is still there.
    let mut doc = serde_json::to_value(crate::config::LensConfig::default()).unwrap();
    doc["theme"]["preset"] = json!("nord-frost");
    doc["theme"]["customAccent"] = json!("#FAFAFA");
    doc["dock"]["iconSize"] = json!(38);
    doc["configVersion"] = json!(crate::win_backup::CURRENT_CONFIG_VERSION - 1);
    doc.as_object_mut().unwrap().remove("typing");
    let (migrated, from) = crate::win_backup::migrate_config_value(doc).unwrap();
    assert_eq!(from, crate::win_backup::CURRENT_CONFIG_VERSION - 1);
    let cfg: crate::config::LensConfig = serde_json::from_value(migrated).unwrap();
    let out = serde_json::to_value(&cfg).unwrap();
    assert_eq!(out["theme"]["preset"], "nord-frost");
    assert_eq!(out["theme"]["customAccent"], "#FAFAFA");
    assert_eq!(out["dock"]["iconSize"], 38);
}

#[test]
fn keep_unknown_only_adds_keys_the_schema_lacks() {
    let schema = json!({ "a": 1, "sec": { "x": 1 }, "map": {} });
    let old = json!({ "a": 5, "new": true, "sec": { "x": 9, "y": 2 }, "map": { "k": 1 } });
    let mut new = json!({ "a": 6, "sec": { "x": 7 }, "map": {} });
    keep_unknown(&mut new, &old, &schema);
    assert_eq!(new, json!({ "a": 6, "new": true, "sec": { "x": 7, "y": 2 }, "map": {} }));
}

/// Ratchet: settings files that still load "read it, or silently start over" (any parse error
/// resets the whole file and the next save writes the loss). The list may only shrink: move a
/// store to `keep::load` / `keep::save` (or `keep::file`, for a list) and delete its line. A new
/// file with the pattern fails.
const NOT_YET_KEPT: &[&str] = &[
    "app/desktop_folder.rs",
    "backdrop_migration.rs",
    "browser/icons.rs",
    "commands/apps.rs",
    "commands/browser.rs",
    "failsafe/boot.rs",
    "icon_room/mod.rs",
    "mission/commands.rs",
    "mobile/devices.rs",
    "music/history.rs",
    "syssettings/mod.rs",
    "win_plugins.rs",
];

fn read_or_start_over(src: &str) -> bool {
    let body = src.split("#[cfg(test)]").next().unwrap_or(src);
    let lines: Vec<&str> = body.lines().collect();
    (0..lines.len()).any(|i| {
        let l = lines[i];
        (l.contains("serde_json::from_str") || l.contains("serde_json::from_slice"))
            && lines[i..(i + 4).min(lines.len())].iter().any(|n| n.contains("unwrap_or_default()"))
            && lines[i.saturating_sub(3)..=i].iter().any(|p| p.contains("fs::read"))
    })
}

#[test]
fn new_settings_files_load_through_keep() {
    let root = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("src");
    let mut found = Vec::new();
    let mut stack = vec![root.clone()];
    while let Some(dir) = stack.pop() {
        for e in std::fs::read_dir(&dir).unwrap().flatten() {
            let p = e.path();
            if p.is_dir() {
                if p.file_name().is_some_and(|n| n != "tests") {
                    stack.push(p);
                }
            } else if p.extension().is_some_and(|x| x == "rs") {
                let rel = p.strip_prefix(&root).unwrap().to_string_lossy().replace('\\', "/");
                if read_or_start_over(&std::fs::read_to_string(&p).unwrap()) {
                    found.push(rel);
                }
            }
        }
    }
    let new: Vec<&String> = found.iter().filter(|f| !NOT_YET_KEPT.contains(&f.as_str())).collect();
    assert!(new.is_empty(), "load these settings with crate::keep::load (docs/plans/follow-through.md): {new:?}");
    let done: Vec<&&str> = NOT_YET_KEPT.iter().filter(|f| !found.iter().any(|x| x == *f)).collect();
    assert!(done.is_empty(), "these now load through keep: delete them from NOT_YET_KEPT: {done:?}");
}

#[test]
fn a_backup_after_a_dev_build_still_exports() {
    let dir = scratch("backup-newer", "x").parent().unwrap().to_path_buf();
    let mut doc = serde_json::to_value(crate::config::LensConfig::default()).unwrap();
    doc["configVersion"] = json!(crate::win_backup::CURRENT_CONFIG_VERSION + 1);
    doc["theme"]["preset"] = json!("obsidian");
    std::fs::write(dir.join("config.json"), serde_json::to_vec(&doc).unwrap()).unwrap();
    let (backup, summary) = crate::win_backup::build_backup(&dir, false).expect("export works");
    assert_eq!(summary.config_version, crate::win_backup::CURRENT_CONFIG_VERSION + 1);
    assert_eq!(backup["files"]["config.json"]["theme"]["preset"], "obsidian");
}
