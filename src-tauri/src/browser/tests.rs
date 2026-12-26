//! Tab, space, sleeping-tab, history and address-bar tests.

use super::model::*;

fn state() -> BrowserState {
    BrowserState::default()
}

#[test]
fn opens_tabs_after_the_current_one() {
    let mut s = state();
    let a = s.open_tab("https://a.test", None, None, 1).unwrap();
    let b = s.open_tab("https://b.test", None, None, 2).unwrap();
    let c = s.open_tab("https://c.test", None, Some(&a), 3).unwrap();
    let space = s.active_space.clone();
    let order: Vec<&str> = s.tabs_in(&space).iter().map(|t| t.id.as_str()).collect();
    assert_eq!(order, vec![a.as_str(), c.as_str(), b.as_str()]);
    assert_eq!(s.active_tab.as_deref(), Some(c.as_str()));
}

#[test]
fn refuses_non_web_urls() {
    let mut s = state();
    assert!(s.open_tab("file:///C:/Windows/win.ini", None, None, 1).is_err());
    assert!(s.open_tab("javascript:alert(1)", None, None, 1).is_err());
    assert!(s.open_tab("ms-settings:display", None, None, 1).is_err());
}

#[test]
fn closing_the_active_tab_picks_the_most_recent() {
    let mut s = state();
    s.settings.after_close = "recent".into();
    let a = s.open_tab("https://a.test", None, None, 10).unwrap();
    let b = s.open_tab("https://b.test", None, None, 20).unwrap();
    let c = s.open_tab("https://c.test", None, None, 30).unwrap();
    s.activate(&a, 40).unwrap();
    s.activate(&c, 50).unwrap();
    assert_eq!(s.close_tab(&c).as_deref(), Some(a.as_str()));
    assert_eq!(s.close_tab(&b).as_deref(), Some(a.as_str()));
}

#[test]
fn spaces_keep_their_own_tabs_and_profiles() {
    let mut s = state();
    let work = s.add_space("Work");
    let p = s.open_tab("https://p.test", None, None, 1).unwrap();
    let w = s.open_tab("https://w.test", Some(&work), None, 2).unwrap();
    assert_ne!(s.spaces[0].profile, s.spaces[1].profile);
    let personal = s.spaces[0].id.clone();
    assert_eq!(s.switch_space(&personal, 60).unwrap().as_deref(), Some(p.as_str()));
    assert_eq!(s.switch_space(&work, 70).unwrap().as_deref(), Some(w.as_str()));
    let closed = s.remove_space(&work).unwrap();
    assert_eq!(closed, vec![w]);
    assert!(s.remove_space(&personal).is_err(), "the last space stays");
}

#[test]
fn folders_and_reordering() {
    let mut s = state();
    let space = s.active_space.clone();
    let errands = s.add_folder(&space, "Errands").unwrap();
    let a = s.open_tab("https://a.test", None, None, 1).unwrap();
    let b = s.open_tab("https://b.test", None, None, 2).unwrap();
    s.move_tab(&b, 0, Some(&errands)).unwrap();
    assert_eq!(s.tabs_in(&space)[0].id, b);
    assert_eq!(s.tab(&b).unwrap().folder_id.as_deref(), Some(errands.as_str()));
    s.remove_folder(&errands);
    assert_eq!(s.tab(&b).unwrap().folder_id, None);
    let other = s.add_space("Other");
    let f2 = s.add_folder(&other, "X").unwrap();
    assert!(s.move_tab(&a, 0, Some(&f2)).is_err());
}

#[test]
fn pinned_tabs_sort_first() {
    let mut s = state();
    let space = s.active_space.clone();
    let _a = s.open_tab("https://a.test", None, None, 1).unwrap();
    let b = s.open_tab("https://b.test", None, None, 2).unwrap();
    s.tab_mut(&b).unwrap().pinned = true;
    assert_eq!(s.tabs_in(&space)[0].id, b);
}

#[test]
fn sleeping_respects_active_audio_and_budget() {
    let mut s = state();
    s.settings.sleep_after_min = 10;
    s.settings.max_live_tabs = 3;
    let ids: Vec<String> = (0..6).map(|i| s.open_tab(&format!("https://t{i}.test"), None, None, i * 1000).unwrap()).collect();
    let now = 5 * 60_000; // five minutes in: nothing idle long enough yet
    s.tab_mut(&ids[1]).unwrap().audible = true;
    let sleepy = s.sleep_candidates(now, false);
    // Active is ids[5]; budget 3 includes it, so 2 more stay live (most recent: 4, 3); audible 1 stays.
    assert!(!sleepy.contains(&ids[5]));
    assert!(!sleepy.contains(&ids[1]));
    assert!(!sleepy.contains(&ids[4]) && !sleepy.contains(&ids[3]));
    assert!(sleepy.contains(&ids[0]) && sleepy.contains(&ids[2]));
    // After 20 minutes everything idle sleeps, still never the active or audible tab.
    let later = s.sleep_candidates(25 * 60_000, false);
    assert_eq!(later.len(), 4);
    // Short of memory: two idle minutes are enough, the same tabs stay safe, and off stays off.
    s.settings.max_live_tabs = 20;
    assert!(s.sleep_candidates(130_000, false).is_empty());
    let short = s.sleep_candidates(130_000, true);
    assert!(short.contains(&ids[0]) && !short.contains(&ids[1]) && !short.contains(&ids[5]));
    s.settings.sleep_after_min = 0;
    assert!(s.sleep_candidates(25 * 60_000, true).is_empty());
    s.settings.sleep_after_min = 10;
    // Muted audio may sleep.
    s.tab_mut(&ids[1]).unwrap().muted = true;
    assert!(s.sleep_candidates(25 * 60_000, false).contains(&ids[1]));
}

#[test]
fn waking_a_sleeping_tab() {
    let mut s = state();
    let a = s.open_tab("https://a.test", None, None, 1).unwrap();
    s.open_tab("https://b.test", None, None, 2).unwrap();
    s.mark_sleeping(&a, Some(840.0));
    assert_eq!(s.tab(&a).unwrap().life, TabLife::Sleeping);
    assert!(s.activate(&a, 3).unwrap(), "activating reports that the tab must be woken");
    assert_eq!(s.tab(&a).unwrap().scroll_y, 840.0);
    assert!(!s.activate(&a, 4).unwrap());
}

#[test]
fn repair_fixes_bad_state() {
    let mut s = state();
    let a = s.open_tab("https://a.test", None, None, 1).unwrap();
    s.tabs.push(Tab { id: "t99".into(), space_id: "nope".into(), ..s.tab(&a).unwrap().clone() });
    s.tab_mut(&a).unwrap().zoom = 40.0;
    s.tab_mut(&a).unwrap().folder_id = Some("gone".into());
    s.settings.search_url = "javascript:{q}".into();
    s.active_tab = Some("missing".into());
    s.repair();
    assert_eq!(s.tabs.len(), 1);
    assert_eq!(s.tab(&a).unwrap().zoom, 1.0);
    assert_eq!(s.tab(&a).unwrap().folder_id, None);
    assert!(s.settings.search_url.starts_with("https://"));
    assert_eq!(s.active_tab, None);
    let next = s.open_tab("https://n.test", None, None, 2).unwrap();
    assert_ne!(next, a, "ids never collide after a reload");
}

#[test]
fn history_dedupes_caps_and_ranks() {
    let mut h = History::default();
    h.visit("https://a.test/#top", "A", 1);
    h.visit("https://a.test/", "A2", 2);
    h.visit("file:///x", "no", 3);
    assert_eq!(h.entries.len(), 1);
    assert_eq!(h.entries[0].visits, 2);
    assert_eq!(h.entries[0].title, "A2");
    for i in 0..(HISTORY_CAP + 10) {
        h.visit(&format!("https://x{i}.test"), "", 10 + i as u64);
    }
    assert_eq!(h.entries.len(), HISTORY_CAP);
    let day = 86_400_000;
    let mut r = History::default();
    r.visit("https://old.test", "Old favourite", 0);
    for _ in 0..5 {
        r.visit("https://old.test", "Old favourite", 0);
    }
    r.visit("https://new.test", "New", 30 * day);
    let hits = r.search("", 30 * day, 5);
    assert_eq!(hits[0].url, "https://new.test");
    assert_eq!(r.search("favourite", 30 * day, 5).len(), 1);
    r.clear_since(day);
    assert_eq!(r.entries.len(), 1);
}

#[test]
fn bookmarks_toggle() {
    let mut s = state();
    assert!(s.toggle_bookmark("https://a.test", "A", 1));
    assert!(s.is_bookmarked("https://a.test"));
    assert!(!s.toggle_bookmark("https://a.test", "A", 2));
    assert!(!s.is_bookmarked("https://a.test"));
}

#[test]
fn address_bar() {
    let q = "https://duckduckgo.com/?q={q}";
    assert_eq!(classify_address("example.com", q), Some(Address::Url("https://example.com".into())));
    assert_eq!(classify_address("http://x.test/a b", q), Some(Address::Url("http://x.test/a b".into())));
    assert_eq!(classify_address("localhost:5173", q), Some(Address::Url("http://localhost:5173".into())));
    assert_eq!(classify_address("192.168.1.1", q), Some(Address::Url("http://192.168.1.1".into())));
    assert_eq!(classify_address("rust borrow checker", q), Some(Address::Search("https://duckduckgo.com/?q=rust+borrow+checker".into())));
    assert_eq!(classify_address("ask what's on this page?", q), Some(Address::Ask("what's on this page?".into())));
    assert_eq!(classify_address("? summarise", q), Some(Address::Ask("summarise".into())));
    assert_eq!(classify_address("file:///c:/secret.txt", q).map(|a| matches!(a, Address::Search(_))), Some(true));
    assert_eq!(classify_address("javascript:alert(1)", q).map(|a| matches!(a, Address::Search(_))), Some(true));
    assert_eq!(classify_address("version1.0", q).map(|a| matches!(a, Address::Search(_))), Some(true));
    assert_eq!(classify_address("   ", q), None);
    assert_eq!(classify_address("ask ", q), None);
}

#[test]
fn appearance_and_ai_settings_are_repaired() {
    let mut s = state();
    s.settings.appearance.scheme = "neon".into();
    s.settings.appearance.accent = Some("red".into());
    s.settings.appearance.dither = 250;
    s.settings.appearance.tabs_layout = "diagonal".into();
    s.settings.ai.enabled = false;
    s.repair_settings();
    let a = &s.settings.appearance;
    assert_eq!((a.scheme.as_str(), a.accent.clone(), a.dither, a.tabs_layout.as_str()), ("auto", None, 100, "vertical"));
    assert!(!s.settings.ai.enabled, "the AI switch is the user's choice");
    s.settings.ai.engine = "skynet".into();
    s.repair_settings();
    assert_eq!(s.settings.ai.engine, "", "an unknown browser AI follows Lens Magic");
    s.settings.ai.engine = "gemini".into();
    s.repair_settings();
    assert_eq!(s.settings.ai.engine, "gemini");
}

#[test]
fn newtab_hidden_sites_are_cleaned_and_capped() {
    let mut s = state();
    s.settings.appearance.newtab_hidden = vec!["WWW.Example.com".into(), "example.com".into(), "".into(), "bad host!".into(), "localhost:3000".into()];
    s.repair_settings();
    assert_eq!(s.settings.appearance.newtab_hidden, vec!["example.com".to_string(), "localhost:3000".to_string()]);
    s.settings.appearance.newtab_hidden = (0..100).map(|i| format!("site{i}.com")).collect();
    s.repair_settings();
    assert_eq!(s.settings.appearance.newtab_hidden.len(), super::model::NEWTAB_HIDDEN_CAP);
    let old: super::model::Appearance = serde_json::from_str(r#"{"scheme":"dark"}"#).unwrap();
    assert!(old.newtab_hidden.is_empty(), "settings saved before the field load with nothing hidden");
}

#[test]
fn reader_prefs_are_repaired_and_old_settings_get_defaults() {
    let mut s = state();
    s.settings.appearance.reader.size = 200;
    s.settings.appearance.reader.width = "huge".into();
    s.settings.appearance.reader.face = "comic".into();
    s.repair_settings();
    let r = &s.settings.appearance.reader;
    assert_eq!(r.size, super::model::READER_SIZE_MAX);
    assert_eq!((r.width.as_str(), r.face.as_str()), ("medium", "serif"));
    s.settings.appearance.reader.size = 2;
    s.repair_settings();
    assert_eq!(s.settings.appearance.reader.size, super::model::READER_SIZE_MIN);
    let old: super::model::Appearance = serde_json::from_str(r#"{"scheme":"dark"}"#).unwrap();
    assert_eq!(old.reader, super::model::ReaderPrefs::default());
}

#[test]
fn sidebar_prefs_are_repaired_and_old_settings_get_defaults() {
    let mut s = state();
    s.settings.appearance.sidebar.width = 9000;
    s.settings.appearance.sidebar.mode = "tiles".into();
    s.settings.appearance.sidebar.side = "middle".into();
    s.settings.appearance.sidebar.group = "colour".into();
    s.repair_settings();
    let sb = &s.settings.appearance.sidebar;
    assert_eq!(sb.width, super::model::SIDEBAR_WIDTH_MAX);
    assert_eq!(sb.mode, "full");
    assert_eq!(sb.side, "left");
    assert_eq!(sb.group, "time");
    // Settings saved before the sidebar preferences existed load with the defaults.
    let old: super::model::Appearance = serde_json::from_str(r#"{"scheme":"dark","tabsLayout":"vertical"}"#).unwrap();
    assert_eq!(old.sidebar, super::model::SidebarPrefs::default());
}

#[test]
fn split_view_pairs_two_tabs_of_one_space() {
    let mut s = state();
    let a = s.open_tab("https://a.test", None, None, 10).unwrap();
    let b = s.open_tab("https://b.test", None, None, 20).unwrap();
    let c = s.open_tab("https://c.test", None, None, 30).unwrap();
    assert!(s.split_with(&a, &a).is_err());
    s.split_with(&a, &b).unwrap();
    assert_eq!(s.split_partner(&a).as_deref(), Some(b.as_str()));
    assert_eq!(s.split_partner(&b).as_deref(), Some(a.as_str()));
    // A tab is in one split at most: splitting b with c replaces the a|b split.
    s.split_with(&c, &b).unwrap();
    assert_eq!(s.splits.len(), 1);
    assert!(s.split_of(&a).is_none());
    assert!(s.swap_split(&b));
    assert_eq!((s.splits[0].left.as_str(), s.splits[0].right.as_str()), (b.as_str(), c.as_str()));
    assert_eq!(s.set_split_ratio(&b, 0.05), Some(SPLIT_MIN));
    assert_eq!(s.set_split_ratio(&b, f64::NAN), Some(0.5));
    let other = s.add_space("Other");
    let d = s.open_tab("https://d.test", Some(&other), None, 40).unwrap();
    assert!(s.split_with(&b, &d).is_err(), "different spaces");
    assert!(s.unsplit(&c));
    assert!(s.splits.is_empty());
}

#[test]
fn closing_one_side_of_a_split_keeps_the_other_and_never_sleeps_it() {
    let mut s = state();
    let a = s.open_tab("https://a.test", None, None, 10).unwrap();
    let b = s.open_tab("https://b.test", None, None, 20).unwrap();
    let _c = s.open_tab("https://c.test", None, None, 30).unwrap();
    s.split_with(&a, &b).unwrap();
    s.activate(&a, 1_000).unwrap();
    s.settings.sleep_after_min = 1;
    for t in s.tabs.iter_mut() {
        t.life = TabLife::Live;
    }
    let sleepy = s.sleep_candidates(10_000_000, false);
    assert!(!sleepy.contains(&b), "the page beside the active one is on screen");
    assert_eq!(s.close_tab(&a).as_deref(), Some(b.as_str()), "the other side takes over");
    assert!(s.splits.is_empty());
}

#[test]
fn split_repair_drops_dangling_pairs_and_rects_fill_the_area() {
    let mut s = state();
    let a = s.open_tab("https://a.test", None, None, 10).unwrap();
    let b = s.open_tab("https://b.test", None, None, 20).unwrap();
    s.splits.push(Split { left: a.clone(), right: "gone".into(), ratio: 0.5, more: vec![] });
    s.splits.push(Split { left: a.clone(), right: b.clone(), ratio: 9.0, more: vec![] });
    s.splits.push(Split { left: b.clone(), right: a.clone(), ratio: 0.5, more: vec![] });
    s.repair_splits();
    assert_eq!(s.splits.len(), 1);
    assert_eq!(s.splits[0].ratio, SPLIT_MAX);
    for (w, ratio) in [(900.0, 0.5), (1001.0, 0.33), (733.5, 0.8), (300.0, 0.2)] {
        let ((lx, _, lw, _), (rx, _, rw, _)) = split_rects(264.0, 52.0, w, 700.0, ratio);
        assert_eq!(lx, 264.0);
        assert!(rx >= lx + lw + SPLIT_GAP - 0.5, "no overlap at {w}");
        assert!((rx + rw - (264.0 + w)).abs() < 1.0, "right edge reaches the end at {w}");
        assert_eq!(lw.fract(), 0.0);
    }
    let old: BrowserState = serde_json::from_str(&serde_json::to_string(&BrowserState::default()).unwrap().replace(",\"splits\":[]", "")).unwrap();
    assert!(old.splits.is_empty(), "states saved before split view load");
}

#[test]
fn blocking_allow_list_is_cleaned_and_favicons_default_on() {
    let mut s = state();
    s.settings.blocking_allow = vec!["WWW.News.Example".into(), "news.example".into(), "".into(), "bad host".into()];
    s.repair_settings();
    assert_eq!(s.settings.blocking_allow, vec!["news.example".to_string()]);
    assert!(s.settings.favicons);
    assert!(s.settings.block_trackers, "on by default: only Lens Browser's own tabs are affected");
    let old: BrowserSettings = serde_json::from_str(r#"{"sleepAfterMin":15,"maxLiveTabs":6,"searchUrl":"https://duckduckgo.com/?q={q}","blockTrackers":true,"lensContextMenu":true,"defaultZoom":1.0}"#).unwrap();
    assert!(old.favicons && old.blocking_allow.is_empty());
}

#[test]
fn tab_styles_are_repaired_and_old_appearance_is_dynamic() {
    let mut s = state();
    s.settings.appearance.tab_style = "wavy".into();
    s.repair_settings();
    assert_eq!(s.settings.appearance.tab_style, "dynamic");
    for st in TAB_STYLES {
        s.settings.appearance.tab_style = st.to_string();
        s.repair_settings();
        assert_eq!(s.settings.appearance.tab_style, *st);
    }
    let old: Appearance = serde_json::from_str(r#"{"scheme":"dark","tabsLayout":"horizontal"}"#).unwrap();
    assert_eq!(old.tab_style, "dynamic", "horizontal tabs before styles existed keep their look");
}

#[test]
fn setup_shows_on_a_fresh_install_only() {
    let mut fresh = state();
    fresh.repair();
    assert!(!fresh.settings.setup_seen);
    let mut used = state();
    used.open_tab("https://a.test", None, None, 1).unwrap();
    used.settings.setup_seen = false;
    used.repair();
    assert!(used.settings.setup_seen, "an upgrade with tabs open is already set up");
}

#[test]
fn link_rules_route_by_site_words_or_app_and_are_cleaned() {
    let mut s = state();
    let work = s.add_space("Work");
    let code = s.add_space("Code");
    assert!(s.add_link_rule("domain", "https://www.GitHub.com/CamptonsWorld", &code).is_ok());
    assert!(s.add_link_rule("app", "C:\\Program Files\\Slack\\slack.exe", &work).is_ok());
    assert!(s.add_link_rule("contains", "Invoice", &work).is_ok());
    assert!(s.add_link_rule("domain", "not a host", &work).is_err());
    assert!(s.add_link_rule("colour", "red", &work).is_err());
    assert!(s.add_link_rule("domain", "github.com", "nope").is_err());
    let again = s.add_link_rule("domain", "github.com", &code).unwrap();
    assert_eq!(s.settings.link_rules.len(), 3, "the same rule twice is one rule ({again})");
    let r = &s.settings.link_rules;
    assert_eq!(r[0].value, "github.com");
    assert_eq!(r[1].value, "slack");
    assert_eq!(route_link(r, "https://gist.github.com/x", None), Some(code.as_str()));
    assert_eq!(route_link(r, "https://notgithub.com/x", None), None);
    assert_eq!(route_link(r, "https://docs.example/a", Some("Slack.exe")), Some(work.as_str()));
    assert_eq!(route_link(r, "https://shop.example/INVOICE/7", None), Some(work.as_str()));
    assert_eq!(route_link(r, "https://news.example/", Some("teams")), None);
    // First match wins: github.com from Slack goes to Code (its rule is first).
    assert_eq!(route_link(r, "https://github.com/", Some("slack")), Some(code.as_str()));
    // Removing a space removes its rules.
    s.remove_space(&code).unwrap();
    assert_eq!(s.settings.link_rules.len(), 2);
    assert!(s.settings.link_rules.iter().all(|r| r.space_id == work));
    let old: BrowserSettings = serde_json::from_str(r#"{"sleepAfterMin":15,"maxLiveTabs":6,"searchUrl":"https://duckduckgo.com/?q={q}","blockTrackers":true,"lensContextMenu":true,"defaultZoom":1.0}"#).unwrap();
    assert!(old.link_rules.is_empty());
}

// ---- Magic snip (hold right-click on a page, drag over anything) ----------------------------

#[test]
fn magic_snip_area_turns_into_screen_pixels() {
    use crate::commands::browser::{magic_screen_rect, PageRect};
    use crate::snip::geom::Rect;
    // Page at (400, 120) on screen, 1600×900 physical, 150 % display scale.
    let r = magic_screen_rect((400, 120), (1600, 900), PageRect { x: 10.0, y: 20.0, w: 300.0, h: 100.0 }, 1.5).unwrap();
    assert_eq!(r, Rect::new(415, 150, 450, 150));
    // Page zoom is part of devicePixelRatio: 125 % zoom on a 100 % screen.
    let z = magic_screen_rect((0, 0), (1000, 800), PageRect { x: 100.0, y: 100.0, w: 80.0, h: 40.0 }, 1.25).unwrap();
    assert_eq!(z, Rect::new(125, 125, 100, 50));
}

#[test]
fn magic_snip_area_never_leaves_the_page() {
    use crate::commands::browser::{magic_screen_rect, PageRect};
    use crate::snip::geom::Rect;
    // A page can report any rectangle; Lens only ever captures inside the page's own box.
    let r = magic_screen_rect((400, 120), (1600, 900), PageRect { x: -5000.0, y: -5000.0, w: 99999.0, h: 99999.0 }, 1.0).unwrap();
    assert_eq!(r, Rect::new(400, 120, 1600, 900));
    assert!(magic_screen_rect((0, 0), (800, 600), PageRect { x: 900.0, y: 10.0, w: 50.0, h: 50.0 }, 1.0).is_none());
    assert!(magic_screen_rect((0, 0), (800, 600), PageRect { x: f64::NAN, y: 0.0, w: 50.0, h: 50.0 }, 1.0).is_none());
    assert!(magic_screen_rect((0, 0), (800, 600), PageRect { x: 10.0, y: 10.0, w: 0.5, h: 50.0 }, 1.0).is_none());
    // A silly devicePixelRatio falls back to 1.
    let d = magic_screen_rect((0, 0), (800, 600), PageRect { x: 10.0, y: 10.0, w: 50.0, h: 50.0 }, f64::INFINITY).unwrap();
    assert_eq!(d, Rect::new(10, 10, 50, 50));
}

#[test]
fn magic_snip_tab_script_carries_the_logic_and_the_magic_pointer() {
    use super::host::{magic_cursor_css, page_agent_script, MAGIC_SNIP_LOGIC, PAGE_AGENT};
    let s = page_agent_script();
    // The logic runs first (the agent reads it at start-up), then the agent with the slot filled.
    // (Compared on LF: the composed script drops the CRs a Windows checkout may add.)
    assert!(s.starts_with(&MAGIC_SNIP_LOGIC.replace('\r', "")));
    assert!(PAGE_AGENT.contains("[] /*__LENS_MAGIC_CURSORS__*/"));
    assert!(!s.contains("/*__LENS_MAGIC_CURSORS__*/"));
    let frames = magic_cursor_css(4);
    assert_eq!(frames.len(), 4);
    for f in &frames {
        // Same pixels as the Windows Magic pointer, crisp at 1x and 2x, hotspot on the tip.
        assert!(f.starts_with("-webkit-image-set(url(\"data:image/png;base64,"), "{}", &f[..60]);
        assert!(f.contains(" 2x) ") && f.ends_with(", crosshair"));
    }
    assert_ne!(frames[0], frames[1], "the pointer breathes like the desktop one");
    // 2026-12-06: 200 KB to 220 KB for find in page and Copy link to highlight (docs/plans/find-and-share.md).
    // 2026-12-06: 220 KB to 290 KB for Settings › Languages (learn_logic.js + learn_page.js, 64 KB; the word list
    // itself rides the settings, one language at a time). Next: compact the scripts when composing, or inject
    // learn_page.js only once Languages turns something on (docs/plans/language-learning.md, next waves).
    // 2026-12-08: 290 KB to 292 KB for lens_browser_console (the console ring and a preview of logged values
    // that never runs a getter or walks a big object; docs/plans/browser-build-loop-tools.md).
    // 2026-12-07: line endings are normalised when composing, so a Windows checkout measures the same.
    assert!(!s.contains('\r'), "no CRLF in the composed script");
    // 2026-12-09: 292 KB to 307 KB for the Lens orb in YouTube's player controls and its list
    // (site_actions.js, built from DOM nodes because YouTube enforces Trusted Types; docs/plans/youtube-orb.md),
    // then to 310 KB for the right-click menu built without innerHTML (page_agent.js setMarkup; context-menu.md §7).
    // 2026-12-11: 310 KB to 320 KB when release/0.7.2 took in main's Fable sweep wave 1 (Lens's own
    // markup built node by node, lensDom in page_agent.js, so the menu, Magic and site buttons work on
    // Trusted Types pages): both sides grew page_agent.js and together they measure 316 KB.
    // 2026-12-25: 320 KB to 330 KB for the menu, Magic and the site buttons keeping their own parts
    // to themselves (the "What only a person can do" block in page_agent.js): 324 KB.
    assert!(s.len() < 330_000, "tab script stays small: {}", s.len());
}

#[test]
fn magic_snip_is_on_by_default_and_old_settings_keep_it_on() {
    assert!(BrowserSettings::default().magic_hold);
    let old: BrowserSettings = serde_json::from_str(r#"{"sleepAfterMin":15,"maxLiveTabs":6,"searchUrl":"https://duckduckgo.com/?q={q}","blockTrackers":true,"lensContextMenu":true,"defaultZoom":1.0}"#).unwrap();
    assert!(old.magic_hold);
}

#[test]
fn window_frame_defaults_to_unified_and_is_repaired() {
    let mut s = state();
    assert_eq!(s.settings.appearance.frame, "unified", "Lens's own buttons and one top row by default");
    s.settings.appearance.frame = "aqua".into();
    s.repair_settings();
    assert_eq!(s.settings.appearance.frame, "unified");
    s.settings.appearance.frame = "windows".into();
    s.repair_settings();
    assert_eq!(s.settings.appearance.frame, "windows", "the Windows title bar stays when picked");
    let old: super::model::Appearance = serde_json::from_str(r#"{"scheme":"dark"}"#).unwrap();
    assert_eq!(old.frame, "unified", "settings saved before the frame existed get the new default");
}

#[test]
fn spaces_take_a_new_name_and_colour() {
    let mut s = state();
    let work = s.add_space("Work");
    s.set_space(&work, "  Client work  ", Some("#3A7BFF")).unwrap();
    let sp = s.spaces.iter().find(|x| x.id == work).unwrap();
    assert_eq!(sp.name, "Client work");
    assert_eq!(sp.color.as_deref(), Some("#3a7bff"));
    // A blank name keeps the old one; no colour clears it.
    s.set_space(&work, "   ", None).unwrap();
    let sp = s.spaces.iter().find(|x| x.id == work).unwrap();
    assert_eq!(sp.name, "Client work");
    assert_eq!(sp.color, None);
    assert!(s.set_space(&work, "x", Some("red")).is_err());
    assert!(s.set_space(&work, "x", Some("#12345g")).is_err());
    assert!(s.set_space("nope", "x", None).is_err());
}

#[test]
fn search_suggestions_are_off_by_default_and_only_for_known_engines() {
    assert!(!BrowserSettings::default().search_suggest);
    let old: BrowserSettings = serde_json::from_value(serde_json::json!({
        "sleepAfterMin": 15, "maxLiveTabs": 6, "searchUrl": "https://duckduckgo.com/?q={q}",
        "blockTrackers": true, "lensContextMenu": true, "defaultZoom": 1.0
    }))
    .unwrap();
    assert!(!old.search_suggest, "settings saved before the switch existed keep suggestions off");
    assert_eq!(suggest_endpoint("https://duckduckgo.com/?q={q}"), Some("https://duckduckgo.com/ac/?q={q}&type=list"));
    assert!(suggest_endpoint("https://www.google.com/search?q={q}").unwrap().starts_with("https://suggestqueries.google.com/"));
    assert!(suggest_endpoint("https://search.brave.com/search?q={q}").is_some());
    assert_eq!(suggest_endpoint("https://intranet.example/search?q={q}"), None);
    assert_eq!(suggest_endpoint("not a url"), None);
    assert!(suggest_allowed("https://duckduckgo.com/ac/?q=cats&type=list"));
    assert!(!suggest_allowed("http://duckduckgo.com/ac/?q=cats"));
    assert!(!suggest_allowed("https://evil.example/?q=duckduckgo.com"));
}

#[test]
fn parses_the_common_suggest_reply_shapes() {
    assert_eq!(parse_suggestions(r#"["cat", ["cats", "cat videos"]]"#, 6), vec!["cats", "cat videos"]);
    assert_eq!(parse_suggestions(r#"[{"phrase":"cats"},{"phrase":"cat food"}]"#, 6), vec!["cats", "cat food"]);
    assert_eq!(parse_suggestions(r#"{"query":"cat","suggestions":["cats"]}"#, 6), vec!["cats"]);
    assert_eq!(parse_suggestions(r#"["cat", ["a","b","c"]]"#, 2), vec!["a", "b"]);
    assert!(parse_suggestions("<html>", 6).is_empty());
    assert!(parse_suggestions(r#"{"error":1}"#, 6).is_empty());
}

#[test]
fn tab_row_is_on_by_default_and_for_old_settings() {
    assert!(super::model::Appearance::default().tab_row);
    let old: super::model::Appearance = serde_json::from_str(r#"{"scheme":"dark","tabsLayout":"vertical"}"#).unwrap();
    assert!(old.tab_row);
    let off: super::model::Appearance = serde_json::from_str(r#"{"tabRow":false}"#).unwrap();
    assert!(!off.tab_row);
}

#[test]
fn typed_file_names_search_and_home_network_uses_http() {
    let q = "https://s.example/?q={q}";
    for t in ["readme.md", "node.js", "notes.txt", "3.14", "v1.2.3"] {
        assert!(matches!(classify_address(t, q), Some(Address::Search(_))), "{t}");
    }
    assert_eq!(classify_address("docs.rs", q), Some(Address::Url("https://docs.rs".into())));
    assert_eq!(classify_address("192.168.1.1", q), Some(Address::Url("http://192.168.1.1".into())));
    assert_eq!(classify_address("10.0.0.5:8080/admin", q), Some(Address::Url("http://10.0.0.5:8080/admin".into())));
    assert_eq!(classify_address("nas.local", q), Some(Address::Url("http://nas.local".into())));
    assert_eq!(classify_address("8.8.8.8", q), Some(Address::Url("https://8.8.8.8".into())));
    assert_eq!(classify_address("localhost:3000", q), Some(Address::Url("http://localhost:3000".into())));
}

#[test]
fn a_new_window_from_a_page_opens_next_to_the_tab_that_asked() {
    let mut s = state();
    let a = s.open_tab("https://a.test", None, None, 1).unwrap();
    let b = s.open_tab("https://b.test", None, None, 2).unwrap();
    // In front: the new tab is active and sits right after its opener.
    let c = s.open_from_page("https://c.test", &a, false, 3).unwrap();
    let space = s.active_space.clone();
    let order: Vec<String> = s.tabs_in(&space).iter().map(|t| t.id.clone()).collect();
    assert_eq!(order, vec![a.clone(), c.clone(), b.clone()]);
    assert_eq!(s.active_tab.as_deref(), Some(c.as_str()));
    assert_eq!(s.tab(&c).unwrap().life, TabLife::Live);
    // Behind: the person stays where they are and the new tab waits asleep.
    let d = s.open_from_page("https://d.test", &a, true, 4).unwrap();
    assert_eq!(s.active_tab.as_deref(), Some(c.as_str()));
    assert_eq!(s.tab(&d).unwrap().life, TabLife::Sleeping);
    assert_eq!(s.tabs_in(&space)[1].id, d);
    // Web pages only, and a closed opener still gets a tab.
    assert!(s.open_from_page("file:///C:/Windows/win.ini", &a, false, 5).is_err());
    assert!(s.open_from_page("https://e.test", "gone", true, 6).is_ok());
}

#[test]
fn new_windows_open_behind_for_ctrl_and_for_what_the_person_did_not_ask() {
    assert!(!opens_behind(false, false, true, true), "a plain click on a link comes to the front");
    assert!(opens_behind(true, false, true, true), "Ctrl-click stays behind");
    assert!(!opens_behind(true, true, true, true), "Ctrl-Shift-click comes to the front");
    assert!(opens_behind(false, false, false, true), "a window the page opened by itself");
    assert!(opens_behind(false, false, true, false), "a tab that isn't on screen can't take over");
}

#[test]
fn a_move_inside_a_page_updates_the_tab() {
    let mut s = state();
    let a = s.open_tab("https://video.test/watch?v=1", None, None, 1).unwrap();
    assert_eq!(s.page_seen(&a, "https://video.test/watch?v=1", "First"), (false, true));
    assert_eq!(s.page_seen(&a, "https://video.test/watch?v=2", "First"), (true, false));
    assert_eq!(s.page_seen(&a, "https://video.test/watch?v=2", "Second"), (false, true));
    let t = s.tab(&a).unwrap();
    assert_eq!((t.url.as_str(), t.title.as_str()), ("https://video.test/watch?v=2", "Second"));
    // The address shown as a title while loading, blank pages and sleeping tabs change nothing.
    assert_eq!(s.page_seen(&a, "https://video.test/watch?v=2", "video.test/watch?v=2"), (false, false));
    assert_eq!(s.page_seen(&a, "about:blank", "about:blank"), (false, false));
    assert_eq!(s.page_seen("gone", "https://x.test", "X"), (false, false));
    s.tab_mut(&a).unwrap().audible = true;
    s.mark_sleeping(&a, None);
    assert!(!s.tab(&a).unwrap().audible, "a sleeping tab plays nothing");
    assert_eq!(s.page_seen(&a, "https://other.test", "Other"), (false, false));
}

#[test]
fn the_address_is_not_a_title() {
    assert_eq!(real_title("https://a.test/x", " Hello "), Some("Hello"));
    assert_eq!(real_title("https://a.test/x", ""), None);
    assert_eq!(real_title("https://a.test/x", "https://a.test/x"), None);
    assert_eq!(real_title("https://a.test/", "a.test"), None);
    assert_eq!(real_title("https://a.test/x", "a.test/x"), None);
}

#[test]
fn history_takes_a_late_title_without_counting_a_visit() {
    let mut h = History::default();
    h.visit("https://a.test/page", "", 1);
    assert!(h.retitle("https://a.test/page#part", "A page"));
    assert!(!h.retitle("https://a.test/page", "A page"), "same title: nothing to save");
    assert!(!h.retitle("https://a.test/page", ""));
    assert!(!h.retitle("https://unknown.test", "X"));
    assert_eq!((h.entries[0].title.as_str(), h.entries[0].visits), ("A page", 1));
}

#[test]
fn only_mail_and_phone_links_go_to_windows() {
    assert!(hands_to_windows("mailto:someone@example.com?subject=Hi%20there"));
    assert!(hands_to_windows("MAILTO:someone@example.com"));
    assert!(hands_to_windows("tel:+15551234567"));
    for no in ["mailto:", "tel:", "ms-settings:display", "file:///C:/x.exe", "javascript:alert(1)", "https://a.test", "mailto:a@b.c d", "mailto:a@b.c\" x", "tel:1\n2", "C:\\Windows\\notepad.exe", " mailto:a@b.c"] {
        assert!(!hands_to_windows(no), "{no}");
    }
    assert!(!hands_to_windows(&format!("mailto:{}@b.c", "a".repeat(MAX_URL))));
}

#[test]
fn spaced_lets_one_through_per_gap() {
    let last = std::sync::atomic::AtomicU64::new(0);
    assert!(spaced(&last, 10_000, 2_000));
    assert!(!spaced(&last, 11_000, 2_000));
    assert!(spaced(&last, 12_000, 2_000));
    assert!(spaced(&std::sync::atomic::AtomicU64::new(0), 0, 2_000), "a clock at zero still lets the first through");
}

#[test]
fn the_page_on_screen_always_has_a_listed_tab() {
    // Restore with the active tab in another space: the pane follows the page.
    let mut s = state();
    let work = s.add_space("Work");
    let w = s.open_tab("https://w.test", Some(&work), None, 1).unwrap();
    s.active_space = s.spaces[0].id.clone();
    s.repair();
    assert_eq!((s.active_tab.as_deref(), s.active_space.as_str()), (Some(w.as_str()), work.as_str()));

    // An import's new space never strands the page that is open.
    let mut s = state();
    let p = s.open_tab("https://azure.example", None, None, 1).unwrap();
    let from = s.add_space("From Google Chrome");
    s.add_sleeping_tab(&from, None, "https://mail.example", "Mail", true);
    s.active_space = from.clone();
    s.settle();
    assert_eq!(s.active_space, s.tab(&p).unwrap().space_id);

    // The active tab is never archived out of sight.
    s.archive(std::slice::from_ref(&p), 5);
    s.settle();
    assert!(s.tab(&p).unwrap().archived_ms.is_none());

    // A stale id clears instead of showing nothing listed.
    s.active_tab = Some("gone".into());
    s.settle();
    assert!(s.active_tab.is_none());
}

#[test]
fn imported_tabs_are_not_archived_on_arrival() {
    let mut s = state();
    let from = s.add_space("Imported");
    let id = s.add_sleeping_tab(&from, None, "https://never.example", "Never opened", false).unwrap();
    s.settings.archive_after_days = 14;
    assert!(s.archive_candidates(30 * 86_400_000).is_empty(), "never opened has no age to archive by");
    // An old build archived them at once; repair brings them back, and opening one un-archives it.
    s.archive(std::slice::from_ref(&id), 5);
    s.repair();
    assert!(s.tab(&id).unwrap().archived_ms.is_none());
    s.archive(std::slice::from_ref(&id), 5);
    s.tab_mut(&id).unwrap().last_active_ms = 9;
    s.activate(&id, 10).unwrap();
    assert!(s.tab(&id).unwrap().archived_ms.is_none());
}

#[test]
fn layout_and_new_tab_default_to_todays_look_and_clean_odd_values() {
    let d = super::model::Appearance::default();
    assert_eq!(d.layout.preset, "lens");
    assert!(!d.layout.address_in_sidebar && !d.layout.page_frame);
    assert_eq!(d.newtab.order.len(), 7);
    let old: super::model::Appearance = serde_json::from_str(r#"{"scheme":"dark"}"#).unwrap();
    assert_eq!(old.layout, super::model::LayoutPrefs::default());
    let mut s = super::model::BrowserState::default();
    s.settings.appearance.layout.preset = "bogus".into();
    s.settings.appearance.layout.frame_gap = 99;
    s.settings.appearance.layout.lights = "middle".into();
    s.settings.appearance.layout.badge = "hat".into();
    s.settings.appearance.layout.badge_label = "shoe".into();
    s.settings.appearance.layout.pins = "attic".into();
    s.settings.appearance.newtab.order = vec!["clock".into(), "clock".into(), "nope".into(), "used".into()];
    s.settings.appearance.newtab.tiles = 99;
    s.settings.appearance.newtab.note_tint = "neon".into();
    s.repair();
    let a = &s.settings.appearance;
    assert_eq!(a.layout.preset, "lens");
    assert_eq!(a.layout.frame_gap, super::model::FRAME_PX_MAX);
    assert_eq!(a.layout.lights, "end");
    assert_eq!(a.layout.badge, "you");
    assert_eq!(a.layout.badge_label, "space");
    assert_eq!(a.layout.pins, "row");
    assert!(!a.layout.show_foot, "the foot keys live in the You menu by default");
    assert_eq!(a.newtab.order, vec!["clock".to_string(), "used".to_string()]);
    assert_eq!(a.newtab.tiles, 16);
    assert_eq!(a.newtab.note_tint, "plain");
}

#[test]
fn look_keeps_only_real_colours_and_known_styles() {
    let mut s = super::model::BrowserState::default();
    let lk = &mut s.settings.appearance.look;
    lk.colors.insert("frame".into(), "#112233".into());
    lk.colors.insert("page".into(), "red".into());
    lk.colors.insert("bogus".into(), "#000000".into());
    lk.keys = "wobbly".into();
    lk.borders = "bold".into();
    s.repair();
    let lk = &s.settings.appearance.look;
    assert_eq!(lk.colors.len(), 1);
    assert_eq!(lk.colors.get("frame").map(String::as_str), Some("#112233"));
    assert_eq!(lk.keys, "raised");
    assert_eq!(lk.borders, "bold");
}

// ---- Tab tools (docs/plans/tab-tools.md) ----

#[test]
fn tabs_saved_before_rename_and_volume_load_with_defaults() {
    let json = r#"{"id":"t1","spaceId":"s1","url":"https://a.test","title":"A"}"#;
    let t: Tab = serde_json::from_str(json).unwrap();
    assert_eq!(t.custom_title, None);
    assert_eq!(t.volume, 100);
    let back = serde_json::to_value(&t).unwrap();
    assert_eq!(back["volume"], 100);
    assert!(back.get("customTitle").is_some());
}

#[test]
fn rename_keeps_a_name_and_an_empty_one_restores_the_page_title() {
    let mut s = state();
    let a = s.open_tab("https://a.test", None, None, 1).unwrap();
    s.rename_tab(&a, Some("  Taxes 2026  ")).unwrap();
    assert_eq!(s.tab(&a).unwrap().custom_title.as_deref(), Some("Taxes 2026"));
    s.rename_tab(&a, Some("   ")).unwrap();
    assert_eq!(s.tab(&a).unwrap().custom_title, None);
    s.rename_tab(&a, Some("x")).unwrap();
    s.rename_tab(&a, None).unwrap();
    assert_eq!(s.tab(&a).unwrap().custom_title, None);
    assert!(s.rename_tab("gone", Some("x")).is_err());
}

#[test]
fn volume_is_kept_to_300_percent() {
    let mut s = state();
    let a = s.open_tab("https://a.test", None, None, 1).unwrap();
    assert_eq!(s.set_volume(&a, 250).unwrap(), 250);
    assert_eq!(s.set_volume(&a, 900).unwrap(), MAX_VOLUME);
    assert_eq!(s.set_volume(&a, 0).unwrap(), 0);
    s.tab_mut(&a).unwrap().volume = 5000;
    s.repair();
    assert_eq!(s.tab(&a).unwrap().volume, MAX_VOLUME);
}

#[test]
fn moving_tabs_to_another_space_puts_them_at_its_end_asleep() {
    let mut s = state();
    let home = s.active_space.clone();
    let work = s.add_space("Work");
    let w = s.open_tab("https://w.test", Some(&work), None, 1).unwrap();
    let a = s.open_tab("https://a.test", Some(&home), None, 2).unwrap();
    let b = s.open_tab("https://b.test", Some(&home), None, 3).unwrap();
    let f = s.add_folder(&home, "Errands").unwrap();
    s.move_tab(&b, 1, Some(&f)).unwrap();
    let moved = s.move_to_space(&[a.clone(), b.clone(), w.clone()], &work).unwrap();
    assert_eq!(moved, vec![a.clone(), b.clone()], "a tab already there stays put");
    let tb = s.tab(&b).unwrap();
    assert_eq!(tb.space_id, work);
    assert_eq!(tb.folder_id, None);
    assert_eq!(tb.life, TabLife::Sleeping);
    let order: Vec<&str> = s.tabs_in(&work).iter().map(|t| t.id.as_str()).collect();
    assert_eq!(order, vec![w.as_str(), a.as_str(), b.as_str()]);
    // b was the open tab and nothing is left in its old space.
    assert_eq!(s.active_tab, None);
    assert!(s.move_to_space(&[a], "nope").is_err());
}

#[test]
fn save_as_folder_archives_the_tabs_into_a_new_folder_and_can_bring_them_back() {
    let mut s = state();
    let space = s.active_space.clone();
    let a = s.open_tab("https://a.test", None, None, 1).unwrap();
    let b = s.open_tab("https://b.test", None, None, 2).unwrap();
    let c = s.open_tab("https://c.test", None, None, 3).unwrap();
    s.tab_mut(&b).unwrap().pinned = true;
    let (folder, n) = s.save_as_folder(&space, "Research", &[b.clone(), c.clone()], 10).unwrap();
    assert_eq!(n, 2);
    let f = s.folders.iter().find(|x| x.id == folder).unwrap();
    assert_eq!(f.name, "Research");
    assert!(f.collapsed);
    for id in [&b, &c] {
        let t = s.tab(id).unwrap();
        assert_eq!(t.folder_id.as_deref(), Some(folder.as_str()));
        assert!(t.archived_ms.is_some() && !t.pinned);
    }
    // c was open: the open tab moves to a, and settling never un-archives a saved tab.
    assert_eq!(s.active_tab.as_deref(), Some(a.as_str()));
    s.settle();
    s.repair();
    assert!(s.tab(&c).unwrap().archived_ms.is_some());
    assert_eq!(s.reopen_folder(&folder), 2);
    assert!(s.tab(&b).unwrap().archived_ms.is_none());
    assert_eq!(s.tab(&b).unwrap().life, TabLife::Sleeping);
    assert!(s.save_as_folder(&space, "Empty", &["gone".into()], 11).is_err());
}

#[test]
fn bookmark_tabs_skips_pages_already_bookmarked() {
    let mut s = state();
    let a = s.open_tab("https://a.test/", None, None, 1).unwrap();
    let b = s.open_tab("https://b.test/", None, None, 2).unwrap();
    s.rename_tab(&b, Some("My B")).unwrap();
    s.add_bookmark("https://a.test/", "A", None, 1);
    assert_eq!(s.bookmark_tabs(&[a, b], 3), 1);
    assert_eq!(s.bookmarks.last().unwrap().title, "My B");
}

// ---- Pinned tabs come back every time (2026-12-06, Campton) ----

#[test]
fn closing_a_pinned_tab_puts_it_away_on_its_own_page() {
    let mut s = state();
    let a = s.open_tab("https://mail.test/inbox", None, None, 1).unwrap();
    let b = s.open_tab("https://b.test", None, None, 2).unwrap();
    s.tab_mut(&a).unwrap().title = "Inbox".into();
    s.set_pinned(&a, true).unwrap();
    assert_eq!(s.tab(&a).unwrap().pin_url.as_deref(), Some("https://mail.test/inbox"));
    // Browse away inside the pinned tab, then close it.
    s.tab_mut(&a).unwrap().url = "https://mail.test/thread/9".into();
    s.tab_mut(&a).unwrap().title = "A thread".into();
    s.active_tab = Some(a.clone());
    s.tab_mut(&b).unwrap().last_active_ms = 5;
    let now = s.close_tab(&a);
    let t = s.tab(&a).expect("a pinned tab stays");
    assert!(t.pinned);
    assert_eq!(t.life, TabLife::Sleeping);
    assert_eq!(t.url, "https://mail.test/inbox");
    assert_eq!(t.title, "Inbox");
    assert_eq!(now.as_deref(), Some(b.as_str()), "the open tab moves on");
    assert!(s.closed.is_empty(), "a put-away pin is not a closed tab");
    // Unpinned, it closes like any tab.
    s.set_pinned(&a, false).unwrap();
    assert_eq!(s.tab(&a).unwrap().pin_url, None);
    s.close_tab(&a);
    assert!(s.tab(&a).is_none());
}

#[test]
fn pins_saved_before_pin_pages_get_the_page_they_are_on() {
    let mut s = state();
    let a = s.open_tab("https://a.test/", None, None, 1).unwrap();
    s.tab_mut(&a).unwrap().pinned = true;
    let b = s.open_tab("https://b.test/", None, None, 2).unwrap();
    s.tab_mut(&b).unwrap().pin_url = Some("https://stale.test/".into());
    s.repair();
    assert_eq!(s.tab(&a).unwrap().pin_url.as_deref(), Some("https://a.test/"));
    assert_eq!(s.tab(&b).unwrap().pin_url, None, "an unpinned tab keeps no pin page");
    let json = r#"{"id":"t1","spaceId":"s1","url":"https://a.test","title":"A","pinned":true}"#;
    let t: Tab = serde_json::from_str(json).unwrap();
    assert_eq!(t.pin_url, None);
}

// ---- Up to four tabs on one page (2026-12-06, Campton) ----

#[test]
fn a_split_takes_up_to_four_tabs_and_lays_them_out_without_overlap() {
    let mut s = state();
    let ids: Vec<String> = (0..5).map(|i| s.open_tab(&format!("https://{i}.test"), None, None, i as u64 + 1).unwrap()).collect();
    s.split_with(&ids[0], &ids[1]).unwrap();
    s.split_add(&ids[0], &ids[2]).unwrap();
    s.split_add(&ids[1], &ids[3]).unwrap();
    assert_eq!(s.split_of(&ids[3]).unwrap().members().len(), 4);
    assert!(s.split_add(&ids[0], &ids[4]).is_err(), "four is the most");
    assert_eq!(s.split_mates(&ids[0]).len(), 3);
    // Three tiles: one on the left, two stacked on the right; four: a grid. None overlap.
    for n in [2usize, 3, 4] {
        let t = super::model::split_tiles(0.0, 0.0, 1000.0, 600.0, 0.5, n);
        assert_eq!(t.len(), n);
        for (i, a) in t.iter().enumerate() {
            for b in t.iter().skip(i + 1) {
                let apart = a.0 + a.2 <= b.0 || b.0 + b.2 <= a.0 || a.1 + a.3 <= b.1 || b.1 + b.3 <= a.1;
                assert!(apart, "{n} tiles overlap: {a:?} {b:?}");
            }
        }
    }
    // Closing one tab keeps the rest together; down to one, the split goes.
    s.close_tab(&ids[2]);
    assert_eq!(s.split_of(&ids[0]).unwrap().members().len(), 3);
    s.leave_split(&ids[3]);
    s.leave_split(&ids[1]);
    assert!(s.split_of(&ids[0]).is_none());
}

#[test]
fn repair_drops_split_extras_that_are_gone_repeated_or_too_many() {
    let mut s = state();
    let a = s.open_tab("https://a.test", None, None, 1).unwrap();
    let b = s.open_tab("https://b.test", None, None, 2).unwrap();
    let c = s.open_tab("https://c.test", None, None, 3).unwrap();
    let d = s.open_tab("https://d.test", None, None, 4).unwrap();
    s.splits.push(Split { left: a.clone(), right: b.clone(), ratio: 0.5, more: vec![a.clone(), "gone".into(), c.clone(), c.clone(), d.clone(), d.clone()] });
    s.repair_splits();
    assert_eq!(s.splits[0].more, vec![c, d]);
    let old: Split = serde_json::from_str(r#"{"left":"x","right":"y"}"#).unwrap();
    assert!(old.more.is_empty());
}

// ---- Claude Code hand-off: which page address may leave Lens ---------------------------------

#[test]
fn hand_off_shares_a_tab_address_only_when_ai_apps_may_see_it() {
    use crate::commands::browser::shareable_url;
    use crate::control::grants::MemoryPolicy;
    let p = MemoryPolicy::default();
    let tab = |url: &str, space: Option<&str>, locked: bool| Some((url.to_string(), space.map(str::to_string), locked));
    assert_eq!(shareable_url(tab("http://localhost:5173/", Some("Code"), false), &p).as_deref(), Some("http://localhost:5173/"));
    assert_eq!(shareable_url(tab("https://www.mybank.example/accounts", Some("Work"), false), &p), None, "banking pages");
    assert_eq!(shareable_url(tab("https://diary.example/", Some("Private"), false), &p), None, "private Spaces");
    assert_eq!(shareable_url(tab("https://news.example/", Some("Work"), true), &p), None, "locked Spaces");
    assert_eq!(shareable_url(tab("lens://newtab", None, false), &p), None, "only web pages");
    assert_eq!(shareable_url(None, &p), None, "no such tab");
    let mut gifts = MemoryPolicy::default();
    gifts.private_spaces.push("Gifts".into());
    assert_eq!(shareable_url(tab("https://shop.example/", Some("Gifts"), false), &gifts), None, "Spaces marked private in settings");
}

// ---- Which tab shows after a close (2026-12-11, ORION: "closing a browser tab opens a pinned tab
// accidently") ----

#[test]
fn closing_a_tab_never_jumps_to_a_pinned_tab() {
    let mut s = state();
    let mail = s.open_tab("https://mail.test", None, None, 1).unwrap();
    s.set_pinned(&mail, true).unwrap();
    let a = s.open_tab("https://a.test", None, None, 2).unwrap();
    let b = s.open_tab("https://b.test", None, None, 3).unwrap();
    // You read your mail last (most recent), then went to b and closed it.
    s.activate(&mail, 50).unwrap();
    s.tab_mut(&mail).unwrap().life = TabLife::Sleeping;
    s.activate(&b, 40).unwrap();
    s.tab_mut(&mail).unwrap().last_active_ms = 99;
    assert_eq!(s.close_tab(&b).as_deref(), Some(a.as_str()), "the tab beside, not the pinned mail");
    // The last loose tab closing leaves the new tab page, not a pinned tab woken up.
    assert_eq!(s.close_tab(&a), None);
    assert_eq!(s.tab(&mail).unwrap().life, TabLife::Sleeping, "the pinned tab stays asleep");
}

#[test]
fn closing_a_tab_goes_to_the_next_one_then_the_one_before() {
    let mut s = state();
    let a = s.open_tab("https://a.test", None, None, 1).unwrap();
    let b = s.open_tab("https://b.test", None, None, 2).unwrap();
    let c = s.open_tab("https://c.test", None, None, 3).unwrap();
    s.activate(&b, 10).unwrap();
    assert_eq!(s.close_tab(&b).as_deref(), Some(c.as_str()), "the next tab");
    assert_eq!(s.close_tab(&c).as_deref(), Some(a.as_str()), "the last one goes back one");
}

#[test]
fn a_tab_you_just_opened_closes_back_to_where_you_were() {
    let mut s = state();
    let a = s.open_tab("https://a.test", None, None, 1).unwrap();
    let b = s.open_tab("https://b.test", None, None, 2).unwrap();
    let _c = s.open_tab("https://c.test", None, None, 3).unwrap();
    s.activate(&a, 10).unwrap();
    // A link from a opens in front, right after a (before b).
    let link = s.open_from_page("https://a.test/more", &a, false, 11).unwrap();
    assert_eq!(s.close_tab(&link).as_deref(), Some(a.as_str()), "back to the page it came from");
    // Ctrl+T from b, then straight back out.
    s.activate(&b, 20).unwrap();
    let fresh = s.open_tab("https://new.test", None, None, 21).unwrap();
    assert_eq!(s.close_tab(&fresh).as_deref(), Some(b.as_str()));
    // Pick another tab in between and the link forgets where it came from: plain "beside" then.
    let link2 = s.open_from_page("https://a.test/again", &a, false, 30).unwrap();
    s.activate(&b, 31).unwrap();
    s.activate(&link2, 32).unwrap();
    assert_eq!(s.close_tab(&link2).as_deref(), Some(b.as_str()), "the next tab, not the opener");
}

#[test]
fn a_tab_opened_from_a_pinned_tab_goes_back_to_it() {
    let mut s = state();
    let mail = s.open_tab("https://mail.test", None, None, 1).unwrap();
    s.set_pinned(&mail, true).unwrap();
    let _a = s.open_tab("https://a.test", None, None, 2).unwrap();
    s.activate(&mail, 10).unwrap();
    let link = s.open_from_page("https://mail.test/attachment", &mail, false, 11).unwrap();
    assert_eq!(s.close_tab(&link).as_deref(), Some(mail.as_str()), "you were just on it");
}

#[test]
fn a_tab_opened_behind_keeps_the_opener_rule_of_the_open_tab() {
    let mut s = state();
    let a = s.open_tab("https://a.test", None, None, 1).unwrap();
    let b = s.open_tab("https://b.test", None, None, 2).unwrap();
    // b was opened from a; a Ctrl+click from b opens behind and must not change that.
    let _bg = s.open_from_page("https://b.test/x", &b, true, 3).unwrap();
    assert_eq!(s.active_tab.as_deref(), Some(b.as_str()));
    assert_eq!(s.close_tab(&b).as_deref(), Some(a.as_str()));
}

#[test]
fn closing_a_pinned_tab_moves_on_beside_it_not_to_another_pin() {
    let mut s = state();
    let p1 = s.open_tab("https://one.test", None, None, 1).unwrap();
    let p2 = s.open_tab("https://two.test", None, None, 2).unwrap();
    s.set_pinned(&p1, true).unwrap();
    s.set_pinned(&p2, true).unwrap();
    let a = s.open_tab("https://a.test", None, None, 3).unwrap();
    s.activate(&p2, 5).unwrap();
    s.activate(&p1, 6).unwrap();
    s.activate(&a, 7).unwrap();
    s.activate(&p1, 8).unwrap();
    assert_eq!(s.close_tab(&p1).as_deref(), Some(a.as_str()));
    assert_eq!(s.tab(&p2).unwrap().life, TabLife::Live, "untouched");
    assert!(s.tab(&p1).unwrap().pinned);
}

#[test]
fn closing_a_pinned_tab_can_keep_its_page() {
    let mut s = state();
    let p = s.open_tab("https://mail.test/inbox", None, None, 1).unwrap();
    s.set_pinned(&p, true).unwrap();
    s.tab_mut(&p).unwrap().url = "https://mail.test/thread/9".into();
    s.settings.pin_close_resets = false;
    s.close_tab(&p);
    assert_eq!(s.tab(&p).unwrap().url, "https://mail.test/thread/9");
    assert_eq!(s.tab(&p).unwrap().life, TabLife::Sleeping);
}

#[test]
fn closing_skips_tabs_inside_a_closed_folder() {
    let mut s = state();
    let space = s.active_space.clone();
    let f = s.add_folder(&space, "Later").unwrap();
    let a = s.open_tab("https://a.test", None, None, 1).unwrap();
    let b = s.open_tab("https://b.test", None, None, 2).unwrap();
    let c = s.open_tab("https://c.test", None, None, 3).unwrap();
    s.move_tab(&c, 2, Some(&f)).unwrap();
    s.folders.iter_mut().for_each(|x| x.collapsed = true);
    s.activate(&b, 10).unwrap();
    assert_eq!(s.close_tab(&b).as_deref(), Some(a.as_str()), "not c, tucked in a closed folder");
}

#[test]
fn closing_inside_a_folder_stays_in_that_folder() {
    let mut s = state();
    let space = s.active_space.clone();
    let f = s.add_folder(&space, "Work").unwrap();
    let a = s.open_tab("https://a.test", None, None, 1).unwrap();
    let w1 = s.open_tab("https://w1.test", None, None, 2).unwrap();
    let w2 = s.open_tab("https://w2.test", None, None, 3).unwrap();
    let _z = s.open_tab("https://z.test", None, None, 4).unwrap();
    s.move_tab(&w1, 1, Some(&f)).unwrap();
    s.move_tab(&w2, 0, Some(&f)).unwrap();
    s.activate(&w1, 10).unwrap();
    assert_eq!(s.close_tab(&w1).as_deref(), Some(w2.as_str()));
    let _ = a;
}

#[test]
fn moving_the_open_tab_to_another_space_moves_on_beside_it() {
    let mut s = state();
    let mail = s.open_tab("https://mail.test", None, None, 1).unwrap();
    s.set_pinned(&mail, true).unwrap();
    let a = s.open_tab("https://a.test", None, None, 2).unwrap();
    let b = s.open_tab("https://b.test", None, None, 3).unwrap();
    s.activate(&mail, 50).unwrap();
    s.activate(&b, 60).unwrap();
    s.tab_mut(&mail).unwrap().last_active_ms = 99;
    let work = s.add_space("Work");
    s.move_to_space(std::slice::from_ref(&b), &work).unwrap();
    assert_eq!(s.active_tab.as_deref(), Some(a.as_str()));
}

#[test]
fn pin_side_and_bookmarks_bar_survive_a_save() {
    let mut s = state();
    let patch = serde_json::json!({ "appearance": { "layout": { "pinSide": "end", "pins": "hidden", "bookmarksBar": "always" } } });
    let doc = {
        let mut v = serde_json::to_value(&s.settings).unwrap();
        v["appearance"]["layout"]["pinSide"] = patch["appearance"]["layout"]["pinSide"].clone();
        v["appearance"]["layout"]["pins"] = patch["appearance"]["layout"]["pins"].clone();
        v["appearance"]["layout"]["bookmarksBar"] = patch["appearance"]["layout"]["bookmarksBar"].clone();
        v
    };
    s.settings = serde_json::from_value(doc).unwrap();
    s.repair_settings();
    let ly = &s.settings.appearance.layout;
    assert_eq!((ly.pin_side.as_str(), ly.pins.as_str(), ly.bookmarks_bar.as_str()), ("end", "hidden", "always"));
    let back = serde_json::to_value(&s.settings).unwrap();
    assert_eq!(back["appearance"]["layout"]["pinSide"], "end");
    // Odd values fall back.
    s.settings.appearance.layout.pin_side = "middle".into();
    s.settings.appearance.layout.bookmarks_bar = "sometimes".into();
    s.repair_settings();
    assert_eq!(s.settings.appearance.layout.pin_side, "start");
    assert_eq!(s.settings.appearance.layout.bookmarks_bar, "off");
    assert_eq!(s.settings.after_close, "beside");
}

#[test]
fn a_tab_closed_in_a_locked_space_waits_until_it_is_unlocked() {
    let mut s = state();
    let work = s.active_space.clone();
    let a = s.open_tab("https://a.test", None, None, 1).unwrap();
    let bank = s.add_space("Private");
    s.switch_space(&bank, 1).unwrap();
    let b = s.open_tab("https://bank.test", None, None, 3).unwrap();
    s.switch_space(&work, 2).unwrap();
    s.close_tab(&a);
    s.close_tab(&b);
    s.spaces.iter_mut().find(|x| x.id == bank).unwrap().locked = true;
    let shut = std::collections::HashSet::new();
    let url = |s: &BrowserState, id: &str| s.tab(id).unwrap().url.clone();
    let back = s.reopen_closed(5, &shut).unwrap();
    assert!(url(&s, &back).contains("a.test"), "the newest one that may be shown");
    assert_eq!(s.reopen_closed(6, &shut), None);
    let back = s.reopen_closed(7, &std::collections::HashSet::from([bank])).unwrap();
    assert!(url(&s, &back).contains("bank.test"));
}
