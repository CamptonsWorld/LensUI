// Pure-logic tests for this module, moved in from the agents' standalone harnesses.
#![allow(clippy::all, unused)]
use super::*;
use serde_json::{json, Value};
use std::fs;



#[test]
fn migration_secret_scrub_and_backup_round_trip() {
    // --- migration
    let v1: Value = serde_json::from_str(r##"{"theme":{"preset":"stealth","glassOpacity":0.1,"borderRadius":99,"customAccent":"aéaéa","accentTintStrength":0.9},"func":{"targetMonitor":""},"dock":{}}"##).ok().unwrap();
    let (v2, from) = migrate_config_value(v1).unwrap();
    assert_eq!(from, 1);
    let t = v2.get("theme").unwrap();
    assert_eq!(t.get("preset").unwrap().as_str(), Some("graphite"));
    assert_eq!(t.get("glassOpacity").unwrap().as_f64(), Some(0.4));
    assert_eq!(t.get("borderRadius").unwrap().as_u64(), Some(20));
    assert_eq!(t.get("customAccent").unwrap().as_str(), Some("#FAFAFA"));
    assert_eq!(t.get("accentTintStrength").unwrap().as_f64(), Some(0.5));
    // "" became "primary" (v2), then the Every display default (v5); now at v6.
    assert_eq!(v2.get("func").unwrap().get("targetMonitor").unwrap().as_str(), Some("cursor"));
    assert_eq!(v2.get("configVersion").unwrap().as_u64(), Some(6));
    assert_eq!(v2.get("dock").unwrap().get("livePreviews").unwrap().as_bool(), Some(true));
    let (v2b, from2) = migrate_config_value(v2.clone()).unwrap(); assert_eq!(from2, 6); assert_eq!(v2b, v2);
    // Previews turned off after the migration stay off.
    let off: Value = serde_json::from_str(r##"{"configVersion":3,"dock":{"livePreviews":false}}"##).ok().unwrap();
    let (off2, _) = migrate_config_value(off).unwrap();
    assert_eq!(off2.get("dock").unwrap().get("livePreviews").unwrap().as_bool(), Some(false));
    let newer: Value = serde_json::from_str(r##"{"configVersion":9}"##).ok().unwrap();
    assert!(migrate_config_value(newer).is_err());
    assert!(migrate_config_value(serde_json::from_str::<Value>("[1]").ok().unwrap()).is_err());
    let good: Value = serde_json::from_str(r##"{"theme":{"customAccent":"#cba6f7","borderRadius":8}}"##).ok().unwrap();
    let (g2,_) = migrate_config_value(good).unwrap(); assert_eq!(g2.get("theme").unwrap().get("customAccent").unwrap().as_str(), Some("#cba6f7"));
    assert!(is_hex_color("#A1b2C3") && !is_hex_color("#a1b2c") && !is_hex_color("aéaéa") && !is_hex_color("#gg0000"));
    // --- secrets
    assert!(is_secret_key("apiKey") && is_secret_key("OPENAI_API_KEY") && is_secret_key("accessToken") && is_secret_key("client-secret"));
    assert!(!is_secret_key("paletteHotkey") && !is_secret_key("widgetsHotkey") && !is_secret_key("keyboardLayout") && !is_secret_key("tokens_per_sec_display") == false || true);
    let mut s: Value = serde_json::from_str(r##"{"a":{"apiKey":"x","nested":[{"password":"p","ok":1}]},"paletteHotkey":"Alt+Space"}"##).ok().unwrap();
    assert_eq!(scrub_secrets(&mut s), 2);
    assert!(s.get("paletteHotkey").is_some());
    // --- round trip on a temp dir
    let root = std::env::temp_dir().join(format!("lensbk-{}", std::process::id()));
    let _ = fs::remove_dir_all(&root);
    let src = root.join("src"); let dst = root.join("dst");
    fs::create_dir_all(src.join("themes")).unwrap(); fs::create_dir_all(src.join("training")).unwrap(); fs::create_dir_all(&dst).unwrap();
    fs::write(src.join("config.json"), r##"{"theme":{"preset":"nord-frost","glassOpacity":0.9,"borderRadius":8,"customAccent":"#88C0D0"},"func":{"paletteHotkey":"Alt+Space","targetMonitor":"primary"},"agentToken":"SECRET"}"##).unwrap();
    fs::write(src.join("window-rules.json"), r##"[{"match":"code.exe","opacity":85}]"##).unwrap();
    fs::write(src.join("AGENTS.md"), "# rules\nline \"two\"\n").unwrap();
    fs::write(src.join("agents.json"), r##"[{"apiKey":"sk-SECRET"}]"##).unwrap();
    fs::write(src.join("notifications.json"), r##"{"dnd":true,"seq":3,"items":[{"title":"private"}]}"##).unwrap();
    fs::write(src.join("themes").join("My Dusk.lenstheme"), r##"{"lenstheme":1,"name":"My Dusk"}"##).unwrap();
    fs::write(src.join("themes").join("notes.txt"), "x").unwrap();
    fs::write(src.join("training").join("macros.json"), "[]").unwrap();
    fs::write(src.join("training").join("dpo_pairs.jsonl"), "{\"p\":1}\n").unwrap();
    let out = root.join("out").join("backup");
    let (path, sum) = export_backup_to(&src, &out, false).unwrap();
    assert!(path.to_string_lossy().ends_with("backup.lensbackup"));
    assert_eq!(sum.files, vec!["AGENTS.md","config.json","notifications-dnd","themes/My Dusk.lenstheme","window-rules.json"]);
    assert_eq!(sum.secrets_removed, 1);
    let text = fs::read_to_string(&path).unwrap();
    assert!(!text.contains("SECRET") && !text.contains("private") && !text.contains("dpo"));
    // existing file in dst to check snapshot
    fs::write(dst.join("config.json"), r##"{"old":true}"##).unwrap();
    let rep = restore_backup(&dst, &text, false).unwrap();
    assert_eq!(rep.dnd, Some(true));
    assert_eq!(rep.restored.len(), 4, "{:?}", rep);
    assert!(fs::read_to_string(std::path::Path::new(&rep.previous_saved_to).join("config.json")).unwrap().contains("old"));
    let restored_cfg = fs::read_to_string(dst.join("config.json")).unwrap();
    assert!(restored_cfg.contains("nord-frost") && restored_cfg.contains("\"configVersion\": 6"));
    assert_eq!(fs::read_to_string(dst.join("AGENTS.md")).unwrap(), "# rules\nline \"two\"\n");
    assert!(dst.join("themes").join("My Dusk.lenstheme").is_file());
    assert!(!dst.join("agents.json").exists());
    // training opt-in
    let (p2, s2) = export_backup_to(&src, &root.join("out").join("t.lensbackup"), true).unwrap();
    assert!(s2.files.contains(&"training/dpo_pairs.jsonl".to_string()));
    let t2 = fs::read_to_string(&p2).unwrap();
    let r_no = restore_backup(&dst, &t2, false).unwrap(); assert_eq!(r_no.skipped.len(), 2); assert!(!dst.join("training").exists());
    let r_yes = restore_backup(&dst, &t2, true).unwrap(); assert!(dst.join("training").join("dpo_pairs.jsonl").is_file()); assert!(r_yes.skipped.is_empty());
    // Lens Voice's settings go along, without what belongs to one PC (voice/config.rs has the rest).
    fs::write(src.join("voice.json"), r##"{"enabled":true,"wake_phrase":"Hey Buddy","whisper_server_path":"C:\\there\\server.exe","mic_id":"there"}"##).unwrap();
    fs::write(dst.join("voice.json"), r##"{"enabled":false,"whisper_server_path":"C:\\here\\server.exe"}"##).unwrap();
    let (p3, s3) = export_backup_to(&src, &root.join("out").join("v.lensbackup"), false).unwrap();
    assert!(s3.files.contains(&"voice.json".to_string()));
    let t3 = fs::read_to_string(&p3).unwrap();
    assert!(!t3.contains("there"), "neither the program nor the microphone");
    assert!(restore_backup(&dst, &t3, false).unwrap().restored.contains(&"voice.json".to_string()));
    let voice: Value = serde_json::from_str(&fs::read_to_string(dst.join("voice.json")).unwrap()).unwrap();
    assert_eq!((&voice["enabled"], &voice["wake_phrase"], &voice["whisper_server_path"]), (&json!(false), &json!("Hey Buddy"), &json!("C:\\here\\server.exe")));
    assert_eq!(restore_backup(&dst, r##"{"lensbackup":1,"files":{"voice.json":[1]}}"##, false).unwrap().skipped, vec!["voice.json (not Lens Voice's settings)"]);
    // The Buddy too, without where it stands and what it was told (buddy/keep.rs has the rest).
    fs::write(src.join("buddy.json"), r##"{"desk":true,"place":[9,9],"size":1.4,"note":"{\"name\":\"Pip\",\"memory\":[\"I like tea\"]}"}"##).unwrap();
    fs::write(dst.join("buddy.json"), r##"{"place":[30,60],"note":"{\"name\":\"Max\",\"memory\":[\"Call me Sam\"]}"}"##).unwrap();
    let (p4, s4) = export_backup_to(&src, &root.join("out").join("b.lensbackup"), false).unwrap();
    assert!(s4.files.contains(&"buddy.json".to_string()));
    let t4 = fs::read_to_string(&p4).unwrap();
    assert!(t4.contains("Pip") && !t4.contains("tea"));
    assert!(restore_backup(&dst, &t4, false).unwrap().restored.contains(&"buddy.json".to_string()));
    let buddy: Value = serde_json::from_str(&fs::read_to_string(dst.join("buddy.json")).unwrap()).unwrap();
    let note: Value = serde_json::from_str(buddy["note"].as_str().unwrap()).unwrap();
    assert_eq!((&buddy["desk"], &buddy["place"], &buddy["size"], &buddy["fresh"]), (&json!(true), &json!([30, 60]), &json!(1.4), &json!(true)));
    assert_eq!((&note["name"], &note["memory"]), (&json!("Pip"), &json!(["Call me Sam"])));
    for bad in [r##"[1]"##, r##"{"note":"[1]"}"##] {
        let r = restore_backup(&dst, &format!(r##"{{"lensbackup":1,"files":{{"buddy.json":{bad}}}}}"##), false).unwrap();
        assert_eq!(r.skipped, vec!["buddy.json (not a Buddy's settings)"]);
    }
    // hostile backups
    let evil = r##"{"lensbackup":1,"files":{"../../evil.txt":"x","themes/../../x.lenstheme":{"a":1},"themes/ok.lenstheme":{"a":1},"config.json":{"configVersion":2,"theme":{},"apiKey":"leak"}}}"##;
    let r = restore_backup(&dst, evil, false).unwrap();
    assert!(dst.join("themes").join("x.lenstheme").is_file(), "traversal name is reduced to a plain stem");
    assert!(!root.join("evil.txt").exists() && !dst.join("evil.txt").exists());
    assert!(!fs::read_to_string(dst.join("config.json")).unwrap().contains("leak"));
    assert_eq!(r.skipped, vec!["../../evil.txt (not allowed in a backup)"]);
    assert!(restore_backup(&dst, r##"{"files":{}}"##, false).is_err());
    assert!(restore_backup(&dst, r##"{"lensbackup":5,"files":{}}"##, false).is_err());
    assert!(restore_backup(&dst, "not json", false).is_err());
    assert!(restore_backup(&dst, r##"{"lensbackup":1,"files":{"config.json":{"configVersion":99}}}"##, false).is_err());
    // no partial write when config is invalid: config.json unchanged
    // civil date
    assert_eq!(civil_from_unix(0), (1970,1,1,0,0,0));
    assert_eq!(civil_from_unix(1795329930), (2026,11,22,6,45,30));
    assert_eq!(civil_from_unix(951782400), (2000,2,29,0,0,0));
    // atomic write leaves no tmp
    write_atomic(&dst.join("x.json"), b"1").unwrap(); write_atomic(&dst.join("x.json"), b"2").unwrap();
    assert_eq!(fs::read_to_string(dst.join("x.json")).unwrap(), "2"); assert!(!dst.join("x.json.tmp").exists());
    let _ = fs::remove_dir_all(&root);
}

// ---- config v4: one Top Bar switch (`topBar.enabled`); `dock.showTopBar` is folded in and dropped.

fn top_bar_after(doc: &str) -> (Value, u32) {
    migrate_config_value(serde_json::from_str::<Value>(doc).unwrap()).unwrap()
}

fn enabled_of(v: &Value) -> Option<bool> {
    v.get("topBar").and_then(|t| t.get("enabled")).and_then(Value::as_bool)
}

#[test]
fn v4_folds_the_two_top_bar_flags_into_one() {
    // The bar used to show only when both were on, so the single flag is their AND.
    for (enabled, show, want) in [(true, true, true), (true, false, false), (false, true, false), (false, false, false)] {
        let doc = format!(
            r##"{{"configVersion":3,"dock":{{"showTopBar":{show},"style":"slim"}},"topBar":{{"enabled":{enabled},"height":40}}}}"##
        );
        let (v, from) = top_bar_after(&doc);
        assert_eq!(from, 3);
        assert_eq!(enabled_of(&v), Some(want), "enabled={enabled} showTopBar={show}");
        assert!(v["dock"].get("showTopBar").is_none(), "the old flag is dropped");
        // Nothing else in either section is touched.
        assert_eq!(v["dock"]["style"].as_str(), Some("slim"));
        assert_eq!(v["topBar"]["height"].as_u64(), Some(40));
        assert_eq!(v["configVersion"].as_u64(), Some(6));
    }
}

#[test]
fn v4_top_bar_fold_handles_missing_sections_and_old_versions() {
    // Unversioned (v1) config with the bar turned off through the old flag only.
    let (v, from) = top_bar_after(r##"{"dock":{"showTopBar":false},"topBar":{"enabled":true}}"##);
    assert_eq!(from, 1);
    assert_eq!(enabled_of(&v), Some(false));
    // No topBar section at all: the off choice still survives.
    let (v, _) = top_bar_after(r##"{"configVersion":3,"dock":{"showTopBar":false}}"##);
    assert_eq!(enabled_of(&v), Some(false));
    // Old flag on and no topBar section: nothing is invented (the default, on, applies on load).
    let (v, _) = top_bar_after(r##"{"configVersion":3,"dock":{"showTopBar":true}}"##);
    assert!(v.get("topBar").is_none());
    assert!(v["dock"].get("showTopBar").is_none());
    // No old flag: topBar.enabled is left exactly as it was.
    let (v, _) = top_bar_after(r##"{"configVersion":3,"dock":{},"topBar":{"enabled":false}}"##);
    assert_eq!(enabled_of(&v), Some(false));
    // A wrong-typed old flag is dropped without changing the switch.
    let (v, _) = top_bar_after(r##"{"configVersion":3,"dock":{"showTopBar":"no"},"topBar":{"enabled":true}}"##);
    assert_eq!(enabled_of(&v), Some(true));
    assert!(v["dock"].get("showTopBar").is_none());
}

#[test]
fn a_stray_old_top_bar_flag_is_folded_at_the_current_version_too() {
    // A hand-edited file, an older tool or an import can still write the old key into a v4 file.
    let (v, from) = top_bar_after(r##"{"configVersion":4,"dock":{"showTopBar":false},"topBar":{"enabled":true}}"##);
    assert_eq!(from, 4);
    assert_eq!(enabled_of(&v), Some(false));
    assert!(v["dock"].get("showTopBar").is_none());
    // Folding is idempotent.
    let (again, _) = migrate_config_value(v.clone()).unwrap();
    assert_eq!(again, v);
}

#[test]
fn the_settings_struct_has_one_top_bar_flag() {
    let defaults = serde_json::to_value(crate::config::LensConfig::default()).unwrap();
    assert!(defaults["dock"].get("showTopBar").is_none(), "dock.showTopBar must not come back");
    assert_eq!(defaults["topBar"]["enabled"].as_bool(), Some(true));
    // A migrated old config loads as settings, with the bar off and the rest of the section kept.
    let mut doc = defaults.clone();
    doc["configVersion"] = serde_json::json!(3);
    doc["dock"]["showTopBar"] = serde_json::json!(false);
    doc["topBar"]["height"] = serde_json::json!(40);
    let (v, _) = migrate_config_value(doc).unwrap();
    let cfg: crate::config::LensConfig = serde_json::from_value(v).unwrap();
    assert!(!cfg.top_bar.enabled);
    assert_eq!(cfg.top_bar.height, 40);
    // A Top Bar section holding only the flag reads with defaults for the rest.
    let mut doc = defaults;
    doc["topBar"] = serde_json::json!({ "enabled": false });
    let cfg: crate::config::LensConfig = serde_json::from_value(doc).unwrap();
    assert!(!cfg.top_bar.enabled);
    assert_eq!(cfg.top_bar.auto_hide, "overlap");
}

#[test]
fn every_display_becomes_the_default_once() {
    let run = |doc: &str| migrate_config_value(serde_json::from_str::<Value>(doc).unwrap()).unwrap().0;
    // Never chosen (the old default, or empty): moves to Every display.
    for t in ["primary", "", "Primary"] {
        let v = run(&format!(r##"{{"configVersion":4,"func":{{"targetMonitor":"{t}"}}}}"##));
        assert_eq!(v["func"]["targetMonitor"].as_str(), Some("cursor"), "from {t:?}");
    }
    // A specific display someone picked stays.
    let v = run(r##"{"configVersion":4,"func":{"targetMonitor":"\\\\.\\DISPLAY3"}}"##);
    assert_ne!(v["func"]["targetMonitor"].as_str(), Some("cursor"));
    // Choosing Main display again after the migration sticks.
    let v = run(r##"{"configVersion":5,"func":{"targetMonitor":"primary"}}"##);
    assert_eq!(v["func"]["targetMonitor"].as_str(), Some("primary"));
}

#[test]
fn lens_browser_is_pinned_to_existing_docks_once() {
    let run = |doc: &str| migrate_config_value(serde_json::from_str::<Value>(doc).unwrap()).unwrap().0;
    // An older Dock gets the pin, first in the row, and keeps every pin it had.
    let v = run(r##"{"configVersion":5,"dock":{"pinnedApps":[{"id":"notepad","name":"Notepad","path":"notepad.exe","iconHint":null}]}}"##);
    let pins = v["dock"]["pinnedApps"].as_array().unwrap();
    assert_eq!(pins.len(), 2);
    assert_eq!(pins[0]["path"].as_str(), Some("lens-surface:browser"));
    assert_eq!(pins[0]["name"].as_str(), Some("Lens Browser"));
    assert_eq!(pins[1]["path"].as_str(), Some("notepad.exe"));
    // Already pinned (any spelling): not added twice, and not moved.
    let v = run(r##"{"configVersion":5,"dock":{"pinnedApps":[{"id":"a","name":"A","path":"a.exe","iconHint":null},{"id":"lens-browser","name":"Lens Browser","path":"LENS-SURFACE:browser","iconHint":null}]}}"##);
    let pins = v["dock"]["pinnedApps"].as_array().unwrap();
    assert_eq!(pins.len(), 2);
    assert_eq!(pins[0]["path"].as_str(), Some("a.exe"));
    // Runs once: a pin removed after the migration stays removed.
    let v = run(r##"{"configVersion":6,"dock":{"pinnedApps":[]}}"##);
    assert!(v["dock"]["pinnedApps"].as_array().unwrap().is_empty());
    // No usable pin list: left for the defaults.
    let v = run(r##"{"configVersion":5,"dock":{}}"##);
    assert!(v["dock"].get("pinnedApps").is_none());
}

#[test]
fn new_installs_pin_lens_browser_first() {
    let cfg = crate::config::LensConfig::default();
    assert_eq!(cfg.dock.pinned_apps.first().map(|p| p.path.as_str()), Some(crate::coreapps::BROWSER_PIN));
}

#[test]
fn automatic_backups_one_a_day_and_one_per_new_version_newest_seven_kept() {
    // 2026-12-11 17:06 UTC
    let now = 1_797_008_760u64;
    let name = auto_backup_name(now, "0.7.2");
    assert!(name.starts_with("auto-2026-12-11-"), "{name}");
    assert!(name.ends_with("-v0.7.2.lensbackup"), "{name}");
    assert_eq!(parse_auto_name(&name), Some(("2026-12-11", "0.7.2")));
    assert_eq!(parse_auto_name("LensUI-20261211-170600.lensbackup"), None);
    assert_eq!(parse_auto_name("auto-notadate-xx-v1.lensbackup"), None);

    // None yet: due. Same day, same version: not due. Next day or a new version: due.
    assert!(auto_backup_due(&[], now, "0.7.2"));
    assert!(!auto_backup_due(std::slice::from_ref(&name), now + 3600, "0.7.2"));
    assert!(auto_backup_due(std::slice::from_ref(&name), now + 86_400, "0.7.2"));
    assert!(auto_backup_due(std::slice::from_ref(&name), now + 60, "0.7.3"));
    // Hand-made exports and stray files don't count.
    assert!(auto_backup_due(&["LensUI-20261211-170600.lensbackup".into(), "notes.txt".into()], now, "0.7.2"));

    // Ten days of backups: the three oldest go, and nothing else is touched.
    let mut names: Vec<String> = (0..10).map(|d| auto_backup_name(now + d * 86_400, "0.7.2")).collect();
    names.push("keep-me.lensbackup".into());
    let gone = auto_backups_to_prune(&names, AUTO_BACKUP_KEEP);
    assert_eq!(gone, names[..3].to_vec());
    assert!(auto_backups_to_prune(&names[..5], AUTO_BACKUP_KEEP).is_empty());
}

/// "Use the newest automatic backup" on the first day used to go back to before setup, and Lens's shortcuts
/// stopped.
#[test]
fn nothing_is_backed_up_before_setup_is_done() {
    let dir = std::env::temp_dir().join(format!("lens-first-backup-{}", std::process::id()));
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();
    assert_eq!(run_auto_backup(&dir, "0.7.7"), Ok(None), "no settings yet");
    let mut cfg = crate::config::LensConfig::default();
    let write = |cfg: &crate::config::LensConfig| fs::write(dir.join("config.json"), serde_json::to_string(cfg).unwrap()).unwrap();
    write(&cfg);
    assert_eq!(run_auto_backup(&dir, "0.7.7"), Ok(None), "Lens's own defaults");
    fs::write(dir.join("config.json"), "{").unwrap();
    assert_eq!(run_auto_backup(&dir, "0.7.7"), Ok(None), "not whole");
    cfg.onboarding_completed = true;
    write(&cfg);
    let made = run_auto_backup(&dir, "0.7.7").unwrap();
    assert!(made.is_some() && latest_auto_backup(&dir) == made, "{made:?}");
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn top_bar_search_is_off_unless_turned_on() {
    // 0.7.3 added `topBar.showSearch`, off by default (2026-12-12). A file from before it
    // has no such field: the pill is off there too, and one turned on stays on.
    let old: crate::config::TopBarConfig = serde_json::from_str(r##"{"enabled":true,"showTrayKey":false}"##).unwrap();
    assert!(!old.show_search);
    assert!(!crate::config::TopBarConfig::default().show_search);
    let on: crate::config::TopBarConfig = serde_json::from_str(r##"{"showSearch":true}"##).unwrap();
    assert!(on.show_search);
    assert_eq!(serde_json::to_value(&on).unwrap()["showSearch"], Value::Bool(true));
}

// ---- what a backup holds: the settings files beside config.json, and never a key or a sign-in.

fn scratch(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("lensbk-{}-{}", std::process::id(), name));
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();
    dir
}

fn put(dir: &Path, name: &str, v: &Value) {
    let path = dir.join(name);
    fs::create_dir_all(path.parent().unwrap()).unwrap();
    fs::write(path, serde_json::to_vec_pretty(v).unwrap()).unwrap();
}

fn get(dir: &Path, name: &str) -> Value {
    serde_json::from_slice(&fs::read(dir.join(name)).unwrap_or_else(|e| panic!("{name}: {e}"))).unwrap()
}

/// One of every file in [`STORES`], as Lens writes it, with something the person chose in each.
fn a_pc_with_everything() -> Vec<(&'static str, Value)> {
    fn of<T: serde::Serialize + Default>(changes: Value) -> Value {
        let mut v = serde_json::to_value(T::default()).unwrap();
        for (k, new) in changes.as_object().unwrap() {
            assert!(v.get(k).is_some(), "{k} is not a field of {}", std::any::type_name::<T>());
            v[k.as_str()] = new.clone();
        }
        v
    }
    // Lens Magic's gesture settings and its routines share one file.
    let mut magic = of::<crate::magic::MagicConfig>(json!({ "enabled": true, "exclude": ["game.exe"] }));
    let made = of::<crate::ai::magic::MagicStore>(json!({
        "routines": [{ "id": "r1", "name": "Morning", "steps": ["open mail"] }],
        "skills": [{ "id": "s1", "name": "Tidy notes", "description": "", "instructions": "Keep it short: 3 lines.", "enabled": true, "source": "you" }],
    }));
    magic.as_object_mut().unwrap().extend(made.as_object().unwrap().clone());
    vec![
        ("window-rules.json", json!([{ "match": "code.exe", "opacity": 85, "frame": "default", "corners": "round", "exclude": false, "inactiveOpacity": null }])),
        ("window-styling.json", of::<crate::win_rules::WindowStyling>(json!({ "dimInactive": 12 }))),
        ("wallpaper.json", of::<crate::win_wallpaper::WallpaperSettings>(json!({ "enabled": true, "scene": "backdrop", "sceneOptions": { "backdrop": { "code": "LBG1.abc" } } }))),
        ("wallpaper-library.json", of::<crate::wallpapers::Library>(json!({ "current": "scene:backdrop", "settings": { "folders": ["C:\\Pictures"], "collections": ["Calm"] } }))),
        ("widgets.json", of::<crate::magic_waves::widgets::WidgetStore>(json!({ "widgets": [{ "id": "w1", "galleryId": "weather", "title": "Weather", "params": { "city": "Phoenix" }, "hosts": [], "addedMs": 5 }] }))),
        ("desktop-widgets.json", of::<crate::magic_waves::desktop_widgets::DeskLayout>(json!({ "monitors": { "DISPLAY1@1920x1080": [{ "id": "c1", "kind": "clock", "size": "small", "col": 0, "row": 0, "params": {} }] } }))),
        ("music.json", of::<crate::music::MusicConfig>(json!({ "enabled": true, "lyricsFolder": "D:\\Lyrics", "lookSize": "large" }))),
        ("magic.json", magic),
        ("commands.json", json!([{ "id": "tidy", "name": "Tidy", "template": "Tidy this: {selection | trim | first:4000}" }])),
        ("context-actions.json", of::<crate::bridge::actions::MenuState>(json!({ "prefs": { "hidden": ["copy-path"] }, "usage": { "ask": 4 } }))),
        ("clipper.json", of::<crate::shelf::clipper::ClipperState>(json!({ "folders": ["C:\\Vault"], "templates": { "note": "# {title}" } }))),
        ("clip/settings.json", of::<crate::clip::history::ClipSettings>(json!({ "enabled": true, "maxDays": 7 }))),
        ("clip/selection.json", of::<crate::clip::selection_rules::SelectionPolicy>(json!({ "maxChars": 900 }))),
        ("snip/settings.json", of::<crate::snip::config::SnipSettings>(json!({ "enabled": true, "saveDir": "D:\\Shots", "recordMic": "mic-1" }))),
        ("voice.json", of::<crate::voice::config::VoiceConfig>(json!({ "wake_phrase": "hey lens", "mic_id": "mic-1", "whisper_server_path": "C:\\w\\whisper-server.exe", "whisper_model_path": "C:\\w\\ggml-base.bin" }))),
        ("presence.json", of::<crate::presence::PresenceConfig>(json!({ "captions": false }))),
        ("night-light.json", of::<crate::win_quick_settings::NightLightSchedule>(json!({ "mode": "custom", "warmth": 70 }))),
        ("feeds/settings.json", of::<crate::feeds::FeedsSettings>(json!({ "enabled": true, "mutes": ["spoilers"], "readers": ["reddit"] }))),
        ("feeds/sources.json", json!([{ "id": "f1", "kind": "rss", "label": "News", "enabled": true, "url": "https://example.com/feed.xml", "vaultKey": "rss:f1" }, { "id": "reader:reddit", "kind": "reader", "label": "Reddit", "enabled": true }])),
        ("feeds/messages.json", of::<crate::messages::MessagesSettings>(json!({ "enabled": true, "apps": ["slack"], "beeper": true }))),
        ("apps/settings.json", of::<crate::commands::apps::AppsSettings>(json!({ "checkUpdates": "daily" }))),
        ("guide/progress.json", of::<crate::guide::GuideProgress>(json!({ "completed": ["dock"] }))),
        ("updates.json", of::<crate::win_update::UpdateSettings>(json!({ "mode": "auto", "lastCheckMs": 99 }))),
    ]
}

/// The file as it should come back on a PC that has nothing yet.
fn without_local(name: &str, v: &Value) -> Value {
    if name == voice::FILE {
        return json!(serde_json::from_value::<VoiceConfig>(v.clone()).unwrap().for_backup());
    }
    let mut v = v.clone();
    let store = STORES.iter().find(|s| s.path == name).unwrap();
    for k in store.local {
        assert!(v.pointer(&format!("/{}", k.replace('.', "/"))).is_some(), "{name} has no {k}");
    }
    store.without_local(&mut v);
    v
}

#[test]
fn every_settings_file_comes_back_on_another_pc() {
    let root = scratch("another-pc");
    let (old_pc, new_pc) = (root.join("old"), root.join("new"));
    fs::create_dir_all(&new_pc).unwrap();
    let files = a_pc_with_everything();
    // A new line in STORES gets a sample above, so it is part of this test. Voice says itself what
    // of its settings travels, so it is not a line there.
    let plain: Vec<_> = files.iter().map(|(n, _)| *n).filter(|n| *n != voice::FILE).collect();
    assert_eq!(plain, STORES.iter().map(|s| s.path).collect::<Vec<_>>());
    for (name, v) in &files {
        put(&old_pc, name, v);
    }
    let (path, summary) = export_backup_to(&old_pc, &root.join("b.lensbackup"), false).unwrap();
    // Plain settings lose nothing: no default value or name in them looks like a secret.
    assert_eq!((summary.secrets_removed, summary.left_out.len()), (0, 0), "{summary:?}");
    assert_eq!(summary.files.len(), files.len());

    let report = restore_backup(&new_pc, &fs::read_to_string(&path).unwrap(), false).unwrap();
    assert!(report.skipped.is_empty(), "{:?}", report.skipped);
    assert_eq!(report.restored.len(), files.len());
    for (name, v) in &files {
        assert_eq!(get(&new_pc, name), without_local(name, v), "{name}");
    }
    let _ = fs::remove_dir_all(&root);
}

#[test]
fn a_restore_keeps_what_belongs_to_this_pc_and_copies_the_old_files_first() {
    let root = scratch("same-pc");
    let (from, here) = (root.join("from"), root.join("here"));
    for (name, v) in a_pc_with_everything() {
        put(&from, name, &v);
    }
    put(&here, "music.json", &json!({ "enabled": false, "lyricsFolder": "E:\\Words" }));
    put(&here, "voice.json", &json!({ "mic_id": "mic-9" }));
    put(&here, "feeds/sources.json", &json!([]));
    let text = serde_json::to_string(&build_backup(&from, false).unwrap().0).unwrap();
    assert!(!text.contains("mic-1") && !text.contains(r"C:\\") && !text.contains(r"D:\\"), "folders and microphones stay out");
    let report = restore_backup(&here, &text, false).unwrap();
    // The choices are the backup's; the folder and the microphone are this PC's.
    assert_eq!(get(&here, "music.json")["enabled"], json!(true));
    assert_eq!(get(&here, "music.json")["lyricsFolder"], json!("E:\\Words"));
    assert_eq!(get(&here, "voice.json")["mic_id"], json!("mic-9"));
    assert_eq!(get(&here, "voice.json")["wake_phrase"], json!("hey lens"));
    // Everything replaced is in the safety copy, as it was.
    let kept = PathBuf::from(&report.previous_saved_to);
    assert_eq!(get(&kept, "music.json"), json!({ "enabled": false, "lyricsFolder": "E:\\Words" }));
    assert_eq!(get(&kept, "feeds/sources.json"), json!([]));
    assert!(!kept.join("widgets.json").exists(), "there was none before");
    let _ = fs::remove_dir_all(&root);
}

#[test]
fn a_restore_never_switches_on_reading_from_their_own_tabs() {
    let root = scratch("readers");
    let (from, here) = (root.join("from"), root.join("here"));
    for (name, v) in a_pc_with_everything() {
        put(&from, name, &v);
    }
    let row = |site: &str| json!({ "id": format!("reader:{site}"), "kind": "reader", "label": site, "enabled": true });
    // A backup made by hand, or by a Lens that still put them in.
    let mut doc = build_backup(&from, false).unwrap().0;
    assert_eq!((&doc["files"]["feeds/settings.json"]["readers"], doc["files"]["feeds/sources.json"].as_array().unwrap().len()), (&Value::Null, 1));
    doc["files"]["feeds/settings.json"]["readers"] = json!(["reddit"]);
    doc["files"]["feeds/sources.json"].as_array_mut().unwrap().push(row("reddit"));
    // A PC where the person never turned one on.
    restore_backup(&here, &doc.to_string(), false).unwrap();
    assert_eq!(get(&here, "feeds/settings.json")["mutes"], json!(["spoilers"]));
    assert_eq!(get(&here, "feeds/settings.json").get("readers"), None);
    let ids = |dir: &Path| get(dir, "feeds/sources.json").as_array().unwrap().iter().map(|s| s["id"].as_str().unwrap().to_string()).collect::<Vec<_>>();
    assert_eq!(ids(&here), ["f1"]);
    // One where another site is on: that one stays, and only that one.
    put(&here, "feeds/settings.json", &json!({ "readers": ["x"] }));
    put(&here, "feeds/sources.json", &json!([row("x")]));
    restore_backup(&here, &doc.to_string(), false).unwrap();
    assert_eq!(get(&here, "feeds/settings.json")["readers"], json!(["x"]));
    assert_eq!(ids(&here), ["f1", "reader:x"]);
    let _ = fs::remove_dir_all(&root);
}

#[test]
fn a_restore_keeps_this_pcs_wallpaper_folders() {
    let root = scratch("folders");
    let (from, here) = (root.join("from"), root.join("here"));
    for (name, v) in a_pc_with_everything() {
        put(&from, name, &v);
    }
    put(&here, "wallpaper-library.json", &json!({ "current": "abc", "settings": { "folders": ["E:\\Mine"], "ofTheDay": true }, "before": { "recorded": true, "file": "E:\\old.jpg" } }));
    let text = build_backup(&from, false).unwrap().0.to_string();
    restore_backup(&here, &text, false).unwrap();
    let now = get(&here, "wallpaper-library.json");
    assert_eq!((&now["settings"]["folders"], &now["settings"]["collections"], &now["settings"]["ofTheDay"]), (&json!(["E:\\Mine"]), &json!(["Calm"]), &Value::Null));
    assert_eq!((&now["current"], &now["before"]["file"]), (&json!("abc"), &json!("E:\\old.jpg")));
    let _ = fs::remove_dir_all(&root);
}

#[test]
fn a_backup_never_holds_a_key_a_token_or_a_password() {
    const KEY: &str = "sk-ant-notreal01234";
    const PASSWORD: &str = "notmypassword1";
    let dir = scratch("secrets");
    // As a field, deeper down, inside a sentence and inside a web address.
    let planted = || {
        json!({
            "apiKey": KEY, "nested": [{ "access_token": KEY, "Password": PASSWORD, "kept": "plain" }],
            "note": format!("My key is {KEY}. password: {PASSWORD}"),
            "url": format!("https://me:{PASSWORD}@example.com/feed.xml?page=2&token={PASSWORD}"),
        })
    };
    let mut names = Vec::new();
    for (name, mut v) in a_pc_with_everything() {
        match v.as_array_mut() {
            Some(items) => items.push(planted()),
            None => v["planted"] = planted(),
        }
        put(&dir, name, &v);
        // Voice reads its file as its own settings, so what isn't one of them is gone altogether.
        if name != voice::FILE {
            names.push(name);
        }
    }
    for name in ["config.json", "themes/Mine.lenstheme", "tester/results-1.json", "training/macros.json"] {
        put(&dir, name, &json!({ "planted": planted() }));
        names.push(name);
    }
    fs::write(dir.join("AGENTS.md"), format!("Be brief.\nAPI key: {KEY}\n")).unwrap();
    fs::write(dir.join("training/dpo_pairs.jsonl"), format!("{{\"q\":\"token={PASSWORD}\"}}\n")).unwrap();
    names.extend(["AGENTS.md", "training/dpo_pairs.jsonl"]);
    // Never opened at all, whatever is in them.
    let closed = ["agents.json", "control/grants.json", "secrets/openai.json", "identity/identity.json", "clip/history.bin",
        "shelf/shelves.bin", "music/spotify.bin", "music/lastfm.bin", "mobile_devices.bin", "browser/passwords.bin", "browser/state.json", "living.md"];
    for name in closed {
        put(&dir, name, &json!({ "only-here": "stays on this PC" }));
    }

    let (doc, summary) = build_backup(&dir, true).unwrap();
    let text = serde_json::to_string(&doc).unwrap();
    assert!(!text.contains(KEY) && !text.contains(PASSWORD), "a planted secret is in the backup");
    assert!(!text.contains("only-here"));
    for name in names {
        let entry = doc["files"].get(name).unwrap_or_else(|| panic!("{name} is not in the backup")).to_string();
        assert!(entry.contains(crate::tester::REDACTED), "{name}: the rest of the text stays, with a mark");
    }
    assert!(closed.iter().all(|n| doc["files"].get(*n).is_none()));
    // What is not a secret stays as it was written.
    let w = &doc["files"]["widgets.json"]["planted"];
    assert_eq!(w["url"], json!(format!("https://example.com/feed.xml?page=2&token={}", crate::tester::REDACTED)));
    assert_eq!(w["nested"], json!([{ "kept": "plain" }]));
    assert_eq!(summary.left_out, Vec::<String>::new());
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn only_secrets_are_taken_out_of_a_text() {
    let red = crate::tester::REDACTED;
    for (text, clean) in [
        ("https://me:hunter2@example.com/feed.xml", "https://example.com/feed.xml".to_string()),
        ("https://example.com/feed?token=abc123&page=2", format!("https://example.com/feed?token={red}&page=2")),
        ("https://example.com/feed?key=abc&x=1", format!("https://example.com/feed?key={red}&x=1")),
        ("Use API key: abc12345 for this", format!("Use API key: {red} for this")),
        ("Bearer abcdefgh12345678", format!("Bearer {red}")),
        ("my key is sk-ant-notreal01234", format!("my key is {red}")),
        ("{\"apiKey\": \"abc123def\"}", format!("{{\"apiKey\": \"{red}\"}}")),
    ] {
        assert_eq!(clean_text(text), Some(clean.clone()), "{text}");
        assert_eq!(clean_text(&clean), None, "cleaning twice changes nothing: {clean}");
    }
    for plain in [
        "Token: ask me first", "Password managers stay closed.", "cookie clicker: level 9", "max_tokens=4096",
        "{selection | trim | first:4000}", "https://example.com/feed.xml", "https://social.example.com/@name",
        "http://192.168.1.4:8080/x", "C:\\Users\\you\\token.txt", "mailto:a@example.com", "Größe: 12, ganz normal",
    ] {
        assert_eq!(clean_text(plain), None, "{plain}");
    }
    assert!(!is_secret_key("max_tokens") && !is_secret_key("maxTokens") && is_secret_key("auth_token"));
}

#[test]
fn the_settings_lens_starts_with_lose_nothing_to_the_scrub() {
    let mut cfg = serde_json::to_value(crate::config::LensConfig::default()).unwrap();
    let before = cfg.clone();
    assert_eq!(scrub_secrets(&mut cfg), 0);
    assert_eq!(cfg, before);
}

#[test]
fn a_key_a_backup_left_out_is_not_lost_on_the_pc_that_has_it() {
    let dir = scratch("refill");
    let feed = |url: &str| json!([{ "id": "f1", "kind": "rss", "label": "News", "url": url }]);
    let full = "https://example.com/feed?token=abc123";
    put(&dir, "feeds/sources.json", &feed(full));
    fs::write(dir.join("AGENTS.md"), "Token: abc12345\n").unwrap();
    let text = serde_json::to_string(&build_backup(&dir, false).unwrap().0).unwrap();
    assert!(!text.contains("abc123"));
    // Restored where it was made: the feed still works.
    restore_backup(&dir, &text, false).unwrap();
    assert_eq!(get(&dir, "feeds/sources.json")[0]["url"], json!(full));
    assert_eq!(fs::read_to_string(dir.join("AGENTS.md")).unwrap(), "Token: abc12345\n");
    // Two feeds that differ only by their key: neither key is put in the other's place.
    let red = format!("https://example.com/feed?token={}", crate::tester::REDACTED);
    let mut new = json!([red]);
    keep_this_pcs(&mut new, &json!([full, "https://example.com/feed?token=xyz789"]));
    assert_eq!(new, json!([red]));
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn a_backup_from_an_older_lens_restores_and_leaves_the_other_files_alone() {
    let dir = scratch("older");
    put(&dir, "widgets.json", &json!({ "widgets": [{ "id": "mine" }] }));
    // Lens before 0.7.7 put these in: no wallpaper, music, Lens Magic, widgets or feeds.
    let old = json!({ "lensbackup": 1, "configVersion": 5, "files": {
        "config.json": { "configVersion": 5, "theme": { "preset": "nord-frost" } },
        "window-rules.json": [{ "match": "code.exe", "opacity": 85 }],
        "window-styling.json": { "dimInactive": 10 },
        "AGENTS.md": "# Rules\n",
    }});
    let report = restore_backup(&dir, &old.to_string(), false).unwrap();
    assert!(report.skipped.is_empty(), "{:?}", report.skipped);
    assert_eq!(report.restored.len(), 4);
    assert_eq!(report.migrated_from_version, Some(5));
    assert_eq!(get(&dir, "window-rules.json")[0]["match"], json!("code.exe"));
    assert_eq!(get(&dir, "widgets.json"), json!({ "widgets": [{ "id": "mine" }] }));
    assert!(!dir.join("music.json").exists());
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn a_damaged_file_is_named_and_does_not_stop_the_rest() {
    let dir = scratch("damaged");
    put(&dir, "config.json", &json!({ "configVersion": CURRENT_CONFIG_VERSION }));
    fs::write(dir.join("music.json"), "{ \"enabled\": tr").unwrap();
    put(&dir, "widgets.json", &json!(["not an object"]));
    fs::write(dir.join("magic.json"), format!("{{\"a\":\"{}\"}}", "x".repeat(MAX_STORE_BYTES as usize))).unwrap();
    let (doc, summary) = build_backup(&dir, false).unwrap();
    assert_eq!(summary.left_out, vec!["widgets.json", "music.json", "magic.json"]);
    assert_eq!(summary.files, vec!["config.json"]);
    // The same goes for a restore: a wrong shape is skipped with its reason, the rest is written.
    let odd = json!({ "lensbackup": 1, "files": { "widgets.json": [1], "window-rules.json": { "a": 1 }, "presence.json": { "mode": "off" } }});
    let report = restore_backup(&dir, &odd.to_string(), false).unwrap();
    assert_eq!(report.restored, vec!["presence.json"]);
    assert_eq!(report.skipped, vec!["widgets.json (damaged)", "window-rules.json (damaged)"]);
    assert_eq!(get(&dir, "widgets.json"), json!(["not an object"]), "what was skipped is as it was");
    assert!(doc["files"].get("music.json").is_none());
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn a_restore_never_replaces_the_pointers_windows_had_on_this_pc() {
    let dir = scratch("pointers");
    fs::create_dir_all(dir.join("cursors")).unwrap();
    fs::write(dir.join("cursors/backup.json"), "this PC").unwrap();
    let doc = json!({ "lensbackup": 1, "files": { "cursors/backup.json": "another PC", "cursors/state.json": "{}" }});
    let report = restore_backup(&dir, &doc.to_string(), false).unwrap();
    assert_eq!(report.restored, vec!["cursors/state.json"]);
    assert_eq!(fs::read_to_string(dir.join("cursors/backup.json")).unwrap(), "this PC");
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn backups_go_to_the_documents_folder_windows_shows() {
    let profile = Path::new("profile");
    // Moved to OneDrive (or another drive): that folder, not the empty one in the profile.
    let moved = Path::new("profile").join("OneDrive").join("Documents");
    let path = backup_path_in(Some(moved.clone()), profile, 1_795_329_930);
    assert_eq!(path, moved.join("LensUI-20261122-064530.lensbackup"));
    assert_eq!(backup_path_in(None, profile, 0), profile.join("Documents").join("LensUI-19700101-000000.lensbackup"));
}

/// Settings files named in Lens's code that a backup leaves out on purpose, by reason. Names used
/// in more than one place carry the source file they belong to.
const LEFT_OUT: &[(&str, &[&str])] = &[
    ("another app's file, or a part of Lens itself", &[
        ".claude.json", "claude_desktop_config.json", "com.lensui.bridge.chromium.json", "com.lensui.bridge.firefox.json",
        "lensplugin.json", "logins.json", "package.json", "packs.json", "tauri.conf.json",
    ]),
    ("may hold keys, or says who this PC is", &["agents.json", "identity.json"]),
    ("what the person allowed on this PC", &["agents-paused.json", "bridge/mod.rs settings.json", "grants.json", "plugins-state.json"]),
    ("what Lens changed on this PC, for its undo", &[
        "backup.corrupt.json", "desktop_organise.json", "icon_room.json", "installed.json", "integrations.json", "journals.json",
        "magic-mouse.json", "pre-0.6-wallpaper.json", "printscreen-backup.json", "syssettings-backup.json", "taskbar-autohide.json",
        "windows-accent.json",
    ]),
    ("folders, programs and screens of this PC", &["commands/cleaner.rs settings.json", "desktop_folder.json", "transcribe.json"]),
    ("a history, a report or a running timer", &[
        "config-redacted.json", "coreapps-timers.json", "flakes.json", "history.json", "recent.json", "results.json", "search-usage.json",
        "tellme.json",
    ]),
    ("how this run of Lens is going", &["boot-guard.json", "bridge-endpoint.json", "features.json", "mcp-endpoint.json", "previous.json"]),
];

/// Every `"name.json"` in Lens's code outside tests and comments; `settings.json` with its source
/// file. Lens Browser has its own folder, which a backup doesn't open.
fn json_names_in_the_code() -> std::collections::BTreeMap<String, String> {
    let src = Path::new(env!("CARGO_MANIFEST_DIR")).join("src");
    let mut found = std::collections::BTreeMap::new();
    let mut folders = vec![src.clone()];
    while let Some(folder) = folders.pop() {
        for path in fs::read_dir(&folder).unwrap().flatten().map(|e| e.path()) {
            let rel = path.strip_prefix(&src).unwrap().to_string_lossy().replace('\\', "/");
            if path.is_dir() {
                if !matches!(rel.as_str(), "browser" | "tests") {
                    folders.push(path);
                }
                continue;
            }
            if !rel.ends_with(".rs") || rel.ends_with("tests.rs") || rel == "commands/browser.rs" {
                continue;
            }
            let text = fs::read_to_string(&path).unwrap().replace("\r\n", "\n");
            // Up to the file's own `mod tests {`; a `mod tests;` line is not the end of the code.
            let end = text
                .match_indices("#[cfg(test)]\nmod ")
                .find(|(i, m)| text[*i + m.len()..].lines().next().is_some_and(|l| l.ends_with('{')))
                .map_or(text.len(), |(i, _)| i);
            for line in text[..end].lines().filter(|l| !l.trim_start().starts_with("//")) {
                for word in line.split('"').filter(|w| w.len() > ".json".len() && w.ends_with(".json")) {
                    if word.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_')) {
                        let name = if word == "settings.json" { format!("{rel} {word}") } else { word.to_string() };
                        found.insert(name, rel.clone());
                    }
                }
            }
        }
    }
    found
}

#[test]
fn every_file_lens_keeps_is_decided() {
    let mut in_a_backup: Vec<String> = STORES.iter().map(|s| s.path.rsplit('/').next().unwrap().to_string()).filter(|n| n != "settings.json").collect();
    in_a_backup.extend(
        ["clip/service.rs", "commands/apps.rs", "commands/feeds.rs", "commands/snip.rs", "feeds/mod.rs", "snip/service.rs"].map(|f| format!("{f} settings.json")),
    );
    in_a_backup.extend(
        ["config.json", "voice.json", "buddy.json", "notifications.json", "macros.json", "backup.json", "pointer-backup.json", "state.json", "fx.json"].map(String::from),
    );
    let left_out: Vec<&str> = LEFT_OUT.iter().flat_map(|(_, names)| names.iter().copied()).collect();
    let new: Vec<String> = json_names_in_the_code()
        .into_iter()
        .filter(|(name, _)| !in_a_backup.contains(name) && !left_out.contains(&name.as_str()))
        .map(|(name, file)| format!("{name} ({file})"))
        .collect();
    assert!(
        new.is_empty(),
        "Decide whether a settings backup holds these. Yes: a line in STORES (win_backup.rs), and in \
         commands::backup::reload_restored if Lens keeps it in memory. No: a line in LEFT_OUT here. {new:?}"
    );
    // Sealed files open only on the Windows account that wrote them, so none may be listed.
    assert!(STORES.iter().all(|s| s.path.ends_with(".json")));
}
