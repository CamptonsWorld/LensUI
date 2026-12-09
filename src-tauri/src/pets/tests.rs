use super::*;
use crate::config::{LensConfig, PetConfig, PetDisplays, PetLevel};
use serde_json::json;

fn on() -> PetConfig {
    PetConfig { enabled: true, ..PetConfig::default() }
}

fn scratch(name: &str) -> PathBuf {
    let d = std::env::temp_dir().join(format!("lens-pets-test-{}-{name}", std::process::id()));
    let _ = std::fs::remove_dir_all(&d);
    d
}

fn spec(id: &str) -> Value {
    json!({
        "v": 1, "id": id, "name": "Mochi", "body": "cat", "size": 32,
        "colors": { "body": "#e8a15b", "accent": "#5b3a29" },
        "ears": "pointy", "tail": "fluffy", "head": "none", "back": "none", "marking": "belly",
        "eyes": "round", "accessory": "scarf",
        "personality": { "energy": 0.5, "curiosity": 0.7, "shyness": 0.2, "playfulness": 0.6, "sleepiness": 0.4 },
        "seed": 42
    })
}

#[test]
fn off_by_default_and_matches_the_frontend_defaults() {
    let d = PetConfig::default();
    assert!(!wanted(&d), "no pet until one is adopted");
    // Exactly DEFAULT_PET_SETTINGS in src/pets/types.ts.
    assert_eq!(
        serde_json::to_value(&d).unwrap(),
        json!({
            "enabled": false, "level": "passive", "active": null, "magicBody": true, "pauseOnBattery": true,
            "walkOn": { "dock": true, "topbar": true, "windows": true }, "zoom": 0, "sounds": false, "displays": "home",
            "speech": false, "layer": "free", "roamer": "pet", "reach": "dock", "notify": "lens",
            "opacity": 100, "hideOnHover": false, "throwStrength": 100, "gravity": 100, "rideWindows": true,
            "dayNight": true, "touchZones": true, "fpsCap": 0, "off": [], "bubblesPerHour": 12, "bubbleSeconds": 7,
            "apps": { "enabled": false, "music": true, "timer": true, "snip": true, "browser": true, "calendar": true, "voice": true, "quick": true },
            "agentPets": false, "agentShow": "one"
        })
    );
    assert!(wanted(&on()));
    assert!(!wanted(&PetConfig { level: PetLevel::Off, ..on() }), "level Off: no window");
}

#[test]
fn an_old_config_without_pet_still_loads_and_bad_values_fall_back() {
    let mut v = serde_json::to_value(LensConfig::default()).unwrap();
    v.as_object_mut().unwrap().remove("pet");
    let c: LensConfig = serde_json::from_value(v.clone()).unwrap();
    assert_eq!(c.pet, PetConfig::default());

    // A newer or broken pet section never stops config.json from loading.
    v["pet"] = json!({ "enabled": true, "level": "hyper", "zoom": "big", "displays": 7, "walkOn": null, "active": 3 });
    let c: LensConfig = serde_json::from_value(v).unwrap();
    assert!(c.pet.enabled);
    assert_eq!(c.pet.level, PetLevel::Passive);
    assert_eq!(c.pet.zoom, 0);
    assert_eq!(c.pet.displays, PetDisplays::Home);
    assert_eq!(c.pet.walk_on, crate::config::PetWalkOn::default());
    assert_eq!(c.pet.active, None);

    let c: PetConfig = serde_json::from_value(json!({ "level": "showtime", "zoom": 9, "active": "My Cat!" })).unwrap();
    let c = c.sanitized();
    assert_eq!(c.level, PetLevel::Showtime);
    assert_eq!(c.zoom, 4);
    assert_eq!(c.active.as_deref(), Some("my-cat"));
}

#[test]
fn hidden_in_full_screen_games_presentations_and_the_lock_screen() {
    let e = PetEnv::default();
    assert!(should_show(&on(), &e));
    assert!(!should_show(&on(), &PetEnv { fullscreen: true, ..e.clone() }));
    assert!(!should_show(&on(), &PetEnv { game: true, ..e.clone() }));
    assert!(!should_show(&on(), &PetEnv { locked: true, ..e.clone() }));
    assert!(!should_show(&on(), &PetEnv { presenting: true, ..e.clone() }));
    // Gentler things are the page's calm-down, not a hide.
    assert!(should_show(&on(), &PetEnv { dnd: true, meeting: true, on_battery: true, battery_saver: true, reduced_motion: true, idle_ms: 9_999_999, ..e.clone() }));
    assert!(!should_show(&PetConfig::default(), &e));
}

#[test]
fn env_serializes_in_the_frontend_shape_and_ignores_the_idle_clock_for_changes() {
    let e = PetEnv { on_battery: true, idle_ms: 5, ..PetEnv::default() };
    let v = serde_json::to_value(&e).unwrap();
    for k in ["fullscreen", "game", "locked", "presenting", "dnd", "meeting", "focus", "onBattery", "batterySaver", "reducedMotion", "idleMs"] {
        assert!(v.get(k).is_some(), "{k}");
    }
    assert!(e.same_facts(&PetEnv { idle_ms: 90_000, ..e.clone() }));
    assert!(!e.same_facts(&PetEnv { dnd: true, ..e.clone() }));
}

#[test]
fn one_window_on_the_home_display_others_only_at_showtime_with_every_display() {
    assert_eq!(planned_windows(&on(), 3, 1), vec![("pet-main".to_string(), 1)]);
    assert!(planned_windows(&PetConfig::default(), 3, 0).is_empty());
    assert!(planned_windows(&on(), 0, 0).is_empty());
    let all = PetConfig { displays: PetDisplays::All, ..on() };
    assert_eq!(planned_windows(&all, 3, 1).len(), 1, "every display is a Showtime thing");
    let show = PetConfig { level: PetLevel::Showtime, ..all };
    assert_eq!(planned_windows(&show, 3, 1), vec![("pet-main".to_string(), 1), ("pet-1".to_string(), 0), ("pet-3".to_string(), 2)]);
    assert_eq!(planned_windows(&on(), 2, 9), vec![("pet-main".to_string(), 1)], "a stale index is clamped");
    assert!(planned_windows(&show, 3, 1).iter().all(|(l, _)| is_pet_label(l)));
    assert_eq!(world_every_ms(PetLevel::Passive), 5_000);
    assert_eq!(world_every_ms(PetLevel::Lively), 500);
}

#[test]
fn ids_are_cleaned_to_lowercase_letters_digits_and_dashes() {
    assert_eq!(sanitize_id("Mochi").as_deref(), Some("mochi"));
    assert_eq!(sanitize_id("  My Cat_2!  ").as_deref(), Some("my-cat-2"));
    assert_eq!(sanitize_id("../../evil").as_deref(), Some("evil"));
    assert_eq!(sanitize_id("..\\..\\Windows\\x").as_deref(), Some("windowsx"));
    assert_eq!(sanitize_id("C:/x/y").as_deref(), Some("cxy"));
    assert_eq!(sanitize_id("--a--b--").as_deref(), Some("a-b"));
    assert_eq!(sanitize_id("ünï"), Some("n".to_string()));
    assert_eq!(sanitize_id("!!!"), None);
    assert_eq!(sanitize_id(""), None);
    let long = "a".repeat(200);
    assert_eq!(sanitize_id(&long).unwrap().len(), MAX_ID_LEN);
}

#[test]
fn size_limits() {
    assert!(size_ok(1));
    assert!(size_ok(MAX_PET_BYTES));
    assert!(!size_ok(MAX_PET_BYTES + 1));
    assert!(!size_ok(0));
    let mut big = spec("big");
    big["about"] = Value::String("x".repeat(MAX_PET_BYTES));
    assert!(prepare(&big).is_err());
    assert!(prepare(&json!([1, 2])).is_err());
    assert!(prepare(&json!({ "name": "no id" })).is_err());
}

#[test]
fn the_shelf_saves_lists_and_never_loses_a_pet() {
    let dir = scratch("shelf");
    assert!(list_in(&dir).is_empty(), "no folder yet");
    assert_eq!(save_in(&dir, &spec("Mochi Cat")).unwrap(), "mochi-cat");
    let pets = list_in(&dir);
    assert_eq!(pets.len(), 1);
    assert_eq!(pets[0]["id"], "mochi-cat", "the id inside matches the file");

    // Saving a different pet under the same id keeps the old one in removed\.
    let mut v2 = spec("mochi-cat");
    v2["name"] = json!("Mochi II");
    save_in(&dir, &v2).unwrap();
    assert_eq!(list_in(&dir)[0]["name"], "Mochi II");
    assert_eq!(std::fs::read_dir(dir.join("removed")).unwrap().count(), 1);
    // The same pet again doesn't pile up copies.
    save_in(&dir, &v2).unwrap();
    assert_eq!(std::fs::read_dir(dir.join("removed")).unwrap().count(), 1);

    // Remove moves, never deletes.
    remove_in(&dir, "mochi-cat").unwrap();
    assert!(list_in(&dir).is_empty());
    assert_eq!(std::fs::read_dir(dir.join("removed")).unwrap().count(), 2);
    assert!(remove_in(&dir, "mochi-cat").is_err());
    assert!(remove_in(&dir, "../config").is_err(), "a path is only ever an id");

    // Junk in the folder is skipped: bad JSON, odd names, big files, sub-folders.
    std::fs::write(dir.join("broken.json"), b"{nope").unwrap();
    std::fs::write(dir.join("Odd Name.json"), b"{}").unwrap();
    std::fs::write(dir.join("huge.json"), vec![b' '; MAX_PET_BYTES + 1]).unwrap();
    std::fs::create_dir_all(dir.join("folder.json")).unwrap();
    assert!(list_in(&dir).is_empty());
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn ai_made_pets_are_checked_and_land_as_previews() {
    assert!(check_ai_spec(&spec("ok")).is_ok());
    let bad = |f: &dyn Fn(&mut Value)| {
        let mut v = spec("x");
        f(&mut v);
        check_ai_spec(&v).is_err()
    };
    assert!(bad(&|v| v["v"] = json!(2)));
    assert!(bad(&|v| v["body"] = json!("human")));
    assert!(bad(&|v| v["size"] = json!(64)));
    assert!(bad(&|v| v["colors"]["body"] = json!("red")));
    assert!(bad(&|v| v["colors"]["eye"] = json!("#12345")));
    assert!(bad(&|v| v["name"] = json!("  ")));
    assert!(bad(&|v| v["about"] = json!("see https://example.com")));
    assert!(bad(&|v| v["about"] = json!("C:\\Users\\me\\x.png")));
    assert!(bad(&|v| v["sheet"] = json!({ "png": "https://example.com/a.png", "frame": 32, "rows": {}, "frames": {} })));
    assert!(!bad(&|v| v["sheet"] = json!({ "png": "data:image/png;base64,iVBORw0KGgo=", "frame": 32, "rows": {}, "frames": {} })));
    assert!(check_ai_spec(&json!("a cat")).is_err());

    // No id: one is made from the name.
    let mut v = spec("x");
    v.as_object_mut().unwrap().remove("id");
    assert_eq!(check_ai_spec(&v).unwrap()["id"], "mochi");

    let dir = scratch("preview");
    let (id, _) = save_preview_in(&dir, &spec("Sleepy Moth")).unwrap();
    assert_eq!(id, "sleepy-moth");
    assert!(dir.join("previews").join("sleepy-moth.json").is_file());
    assert!(list_in(&dir).is_empty(), "a preview is not on the shelf until kept");
    assert_eq!(list_in(&dir.join("previews")).len(), 1);
    let s = summary(&list_in(&dir.join("previews"))[0]);
    assert_eq!(s["body"], "cat");
    assert!(s.get("sheet").is_none());
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn world_rects_are_in_the_pet_windows_logical_px() {
    let d = Display { x: 1920, y: 0, w: 3840, h: 2160, work: (1920, 0, 3840, 2080), scale: 2.0 };
    let f = world_facts(
        "pet-2",
        &d,
        Some((2920, 1980, 3920, 2140)),
        Some((1920, 0, 5760, 64)),
        &[(2000, 200, 3000, 1200), (0, 0, 1000, 1000), (5000, 2000, 6000, 3000)],
    );
    assert_eq!((f.width, f.height, f.scale), (1920.0, 1080.0, 2.0));
    assert_eq!(f.work, PetRect { x: 0.0, y: 0.0, w: 1920.0, h: 1040.0 });
    assert_eq!(f.dock, Some(PetRect { x: 500.0, y: 990.0, w: 500.0, h: 80.0 }));
    assert_eq!(f.top_bar, Some(PetRect { x: 0.0, y: 0.0, w: 1920.0, h: 32.0 }));
    assert_eq!(f.windows.len(), 2, "the window on the other display is left out");
    assert_eq!(f.windows[0], PetRect { x: 40.0, y: 100.0, w: 500.0, h: 500.0 });
    let v = serde_json::to_value(&f).unwrap();
    assert!(v.get("topBar").is_some());
    // The Dock on another display, or not reported yet.
    let f = world_facts("pet-main", &d, Some((0, 1000, 500, 1080)), None, &[]);
    assert_eq!(f.dock, None);
    assert_eq!(pill_on_screen((100, 900), (0, 0, 0, 0), 1.0), None);
    assert_eq!(pill_on_screen((100, 900), (20, 10, 400, 60), 1.5), Some((130, 915, 730, 1005)));
    let many: Vec<ScreenRect> = (0..50).map(|i| (1920 + i, 0, 2500 + i, 500)).collect();
    assert_eq!(world_facts("pet-main", &d, None, None, &many).windows.len(), 32);
}

#[test]
fn only_the_pet_takes_the_pointer() {
    let r = clean_rect(100.0, 200.0, 64.0, 64.0);
    assert!(r.is_some());
    // Window at (1920, 0) with 150 % scaling: the pet's logical (100..164, 200..264).
    assert!(over_pet(r, (1920, 0), 1.5, (1920 + 150, 300)));
    assert!(!over_pet(r, (1920, 0), 1.5, (1920 + 600, 300)));
    assert!(!over_pet(None, (0, 0), 1.0, (120, 220)), "no pet reported: everything passes through");
    // Nothing silly: empty, huge or broken rects mean "no pet here".
    assert_eq!(clean_rect(0.0, 0.0, 0.0, 10.0), None);
    assert_eq!(clean_rect(0.0, 0.0, 3840.0, 2160.0), None, "a page can never make a display catch clicks");
    assert_eq!(clean_rect(f64::NAN, 0.0, 10.0, 10.0), None);
    assert!(takes_pointer(true, false, false));
    assert!(takes_pointer(false, true, true), "dragging keeps the pointer");
    assert!(!takes_pointer(false, true, false), "a lost let-go never leaves the display catching clicks");
}

#[test]
fn hit_rects_are_per_window() {
    set_hit("pet-test-a", clean_rect(1.0, 1.0, 10.0, 10.0), Some(true));
    set_hit("pet-test-b", None, None);
    assert!(hit_of("pet-test-a").rect.is_some());
    assert!(hit_of("pet-test-a").held);
    assert!(hit_of("pet-test-b").rect.is_none());
    set_hit("pet-test-a", clean_rect(2.0, 2.0, 10.0, 10.0), None);
    assert!(hit_of("pet-test-a").held, "held only changes when reported");
    set_hit("pet-test-a", None, None);
    assert!(hit_of("pet-test-a").rect.is_none());
    assert!(!hit_of("pet-test-a").held, "no pet, nothing to hold");
}

#[test]
fn the_spec_resource_teaches_the_format() {
    for word in ["PetSpec", "body", "#rrggbb", "16", "personality", "seed", "lens_pet_create", "preview"] {
        assert!(SPEC_RESOURCE.contains(word), "{word}");
    }
}

#[test]
fn a_page_that_stops_reporting_lets_go_of_the_pointer() {
    use std::time::{Duration, Instant};
    let r = super::clean_rect(10.0, 10.0, 64.0, 64.0);
    let now = Instant::now();
    assert!(super::fresh_rect(r, Some(now), now).is_some());
    assert!(super::fresh_rect(r, Some(now), now + Duration::from_secs(2)).is_some());
    assert!(super::fresh_rect(r, Some(now), now + super::HIT_STALE + Duration::from_millis(1)).is_none());
    assert!(super::fresh_rect(r, None, now).is_none());
}

#[test]
fn the_pointer_is_only_reported_next_to_the_pet() {
    let r = super::clean_rect(100.0, 100.0, 64.0, 64.0);
    assert!(super::near_pointer(r, (0, 0), 1.0, (120, 120)).is_some());
    assert!(super::near_pointer(r, (0, 0), 1.0, (300, 120)).is_some());
    assert!(super::near_pointer(r, (0, 0), 1.0, (1000, 1000)).is_none());
    assert!(super::near_pointer(None, (0, 0), 1.0, (120, 120)).is_none());
    // Scaled displays: physical px are divided by the scale.
    assert_eq!(super::near_pointer(r, (0, 0), 2.0, (240, 240)), Some((120.0, 120.0)));
}

#[test]
fn only_a_new_press_off_the_pet_counts_as_outside() {
    let r = super::clean_rect(0.0, 0.0, 10.0, 10.0);
    assert!(super::press_outside(r, false, true, false));
    assert!(!super::press_outside(r, true, true, false), "on the pet");
    assert!(!super::press_outside(r, false, true, true), "still held from before");
    assert!(!super::press_outside(None, false, true, false), "no pet");
}

#[test]
fn the_advanced_controls_are_clamped_and_unknown_behaviours_are_dropped() {
    let v = json!({
        "opacity": 3, "throwStrength": 250, "gravity": 1, "fpsCap": 2, "bubblesPerHour": 200, "bubbleSeconds": 90,
        "off": ["walk", "idle", "rm -rf", "walk", "climb"], "apps": "nope", "agentShow": "everyone", "rideWindows": false
    });
    let c: PetConfig = serde_json::from_value(v).unwrap();
    let c = c.sanitized();
    assert_eq!((c.opacity, c.throw_strength, c.gravity, c.fps_cap), (30, 200, 40, 5));
    assert_eq!((c.bubbles_per_hour, c.bubble_seconds), (60, 20));
    assert_eq!(c.off, vec!["walk".to_string(), "climb".to_string()], "known names only, once each, in Lens's order");
    assert_eq!(c.apps, crate::config::PetApps::default(), "a wrong shape falls back to the defaults");
    assert!(!c.apps.enabled, "Lens apps reactions are off until switched on");
    assert_eq!(c.agent_show, crate::config::PetAgentShow::One);
    assert!(!c.ride_windows);
    // A file written before these settings existed keeps the pet exactly as it was.
    let old: PetConfig = serde_json::from_value(json!({ "enabled": true, "level": "lively" })).unwrap();
    assert_eq!((old.opacity, old.throw_strength, old.gravity, old.ride_windows, old.day_night, old.touch_zones), (100, 100, 100, true, true, true));
    assert!(!old.agent_pets);
}
