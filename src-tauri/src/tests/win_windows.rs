use super::*;

fn win(exe: &str, icon: Option<&str>) -> RunningWindow {
    RunningWindow {
        hwnd: 1,
        title: "t".into(),
        process_name: "app.exe".into(),
        exe_path: exe.into(),
        is_focused: false,
        is_minimized: false,
        is_maximized: false,
        icon_data_url: icon.map(String::from),
        icon_key: None,
    }
}

#[test]
fn icon_key_is_stable_and_ignores_case() {
    let a = icon_key_for(r"C:\Apps\Code.exe");
    assert_eq!(a, icon_key_for(r"c:\apps\code.exe"));
    assert_ne!(a, icon_key_for(r"C:\Apps\Other.exe"));
    assert!(a.starts_with('i') && a.ends_with("-0"));
}

#[test]
fn keyed_list_moves_icons_out_by_key() {
    let list = strip_icons(vec![
        win(r"C:\Apps\WinKeyTest.exe", Some("data:image/png;base64,AA")),
        win(r"C:\Apps\None.exe", None),
    ]);
    assert!(list.iter().all(|w| w.icon_data_url.is_none()));
    let key = list[0].icon_key.clone().expect("a window with an icon gets a key");
    assert_eq!(key, icon_key_for(r"C:\Apps\WinKeyTest.exe"));
    assert!(list[1].icon_key.is_none(), "no icon, no key");
    assert_eq!(
        icon_keys().lock().unwrap().get(&key).map(String::as_str),
        Some(r"C:\Apps\WinKeyTest.exe")
    );
    assert_eq!(icon_for_key("i-unknown-0"), None);
}

#[test]
fn failed_icons_are_cached_then_retried() {
    let t0 = Instant::now();
    let hit = IconEntry { url: Some("x".into()), at: t0, fails: 0 };
    assert_eq!(cached_icon(Some(&hit), t0 + Duration::from_secs(9999)), Some(Some("x".into())));
    assert_eq!(cached_icon(None, t0), None);
    // A passing failure heals within a couple of seconds, as it did before failures were cached.
    let soon = IconEntry { url: None, at: t0, fails: 1 };
    assert_eq!(cached_icon(Some(&soon), t0 + Duration::from_secs(1)), Some(None));
    assert_eq!(cached_icon(Some(&soon), t0 + ICON_RETRY_SOON), None);
    let first = IconEntry { url: None, at: t0, fails: 3 };
    assert_eq!(cached_icon(Some(&first), t0 + Duration::from_secs(5)), Some(None));
    assert_eq!(cached_icon(Some(&first), t0 + ICON_RETRY_FIRST), None);
    let later = IconEntry { url: None, at: t0, fails: 5 };
    assert_eq!(cached_icon(Some(&later), t0 + Duration::from_secs(60)), Some(None));
    assert_eq!(cached_icon(Some(&later), t0 + ICON_RETRY_LATER), None);
}

#[test]
fn window_list_serializes_icon_key() {
    let mut w = win("a", None);
    w.icon_key = Some("k".into());
    let v = serde_json::to_value(&w).unwrap();
    assert_eq!(v["iconKey"], "k");
    assert!(v["iconDataUrl"].is_null());
}
