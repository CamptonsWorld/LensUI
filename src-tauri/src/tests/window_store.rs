// Pure-logic tests for the window-state core (window_store.rs).
#![allow(clippy::all, unused)]
use super::*;

fn win(h: isize, title: &str, rect: Rect) -> WinInfo {
    WinInfo {
        hwnd: h,
        pid: 100 + h as u32,
        own: false,
        rect,
        monitor: 1,
        visible: true,
        cloaked: false,
        minimized: false,
        title: title.into(),
        class: "AppWindow".into(),
        exe: "C:\\app.exe".into(),
        ex_style: 0,
    }
}

fn ev(event: u32, h: isize) -> RawEvent {
    RawEvent { event, hwnd: h, id_object: OBJID_WINDOW, id_child: 0 }
}

#[test]
fn upsert_moves_the_version_only_on_a_change() {
    let mut s = Store::default();
    assert!(s.upsert(win(1, "Notes", (0, 0, 800, 600))));
    let v = s.version();
    assert!(!s.upsert(win(1, "Notes", (0, 0, 800, 600))));
    assert_eq!(s.version(), v);
    assert!(s.upsert(win(1, "Notes", (10, 0, 810, 600))));
    assert!(s.version() > v);
}

#[test]
fn a_destroyed_window_is_forgotten_and_loses_the_foreground() {
    let mut s = Store::default();
    s.upsert(win(1, "Notes", (0, 0, 800, 600)));
    s.set_foreground(1);
    assert!(s.remove(1));
    assert!(!s.remove(1));
    assert_eq!(s.foreground(), 0);
    assert_eq!(s.len(), 0);
}

#[test]
fn snapshots_are_shared_until_something_changes() {
    let mut s = Store::default();
    s.upsert(win(1, "Notes", (0, 0, 800, 600)));
    let a = s.snapshot();
    let b = s.snapshot();
    assert!(Arc::ptr_eq(&a, &b));
    s.upsert(win(2, "Mail", (0, 0, 800, 600)));
    let c = s.snapshot();
    assert!(!Arc::ptr_eq(&a, &c));
    assert_eq!(c.windows.len(), 2);
}

#[test]
fn a_reconcile_that_finds_nothing_new_changes_nothing() {
    let mut s = Store::default();
    s.upsert(win(1, "Notes", (0, 0, 800, 600)));
    s.set_foreground(1);
    let v = s.version();
    assert!(!s.replace_all(vec![win(1, "Notes", (0, 0, 800, 600))], 1));
    assert_eq!(s.version(), v);
    // A missed event (a window that appeared without one) is put right.
    assert!(s.replace_all(vec![win(1, "Notes", (0, 0, 800, 600)), win(2, "Mail", (0, 0, 900, 700))], 1));
    assert!(s.contains(2));
}

#[test]
fn the_overlap_rule_matches_the_old_enumeration() {
    let r = (0, 0, 800, 600);
    assert_eq!(overlap_rect(&win(1, "Notes", r)), Some(r));
    // Not visible, minimised or cloaked.
    assert_eq!(overlap_rect(&WinInfo { visible: false, ..win(1, "Notes", r) }), None);
    assert_eq!(overlap_rect(&WinInfo { minimized: true, ..win(1, "Notes", r) }), None);
    assert_eq!(overlap_rect(&WinInfo { cloaked: true, ..win(1, "Notes", r) }), None);
    // Lens's own windows, tool and no-activate windows.
    assert_eq!(overlap_rect(&WinInfo { own: true, ..win(1, "Notes", r) }), None);
    assert_eq!(overlap_rect(&WinInfo { ex_style: 0x80, ..win(1, "Notes", r) }), None);
    assert_eq!(overlap_rect(&WinInfo { ex_style: 0x0800_0000, ..win(1, "Notes", r) }), None);
    // Untitled and shell windows.
    assert_eq!(overlap_rect(&win(1, "", r)), None);
    assert_eq!(overlap_rect(&win(1, "Program Manager", r)), None);
    assert_eq!(overlap_rect(&win(1, "Windows Input Experience", r)), None);
    // A title of spaces still counts (the old pass only checked for an empty one).
    assert_eq!(overlap_rect(&win(1, "  ", r)), Some(r));
    // Too small to cover a bar.
    assert_eq!(overlap_rect(&win(1, "Tip", (0, 0, 119, 600))), None);
    assert_eq!(overlap_rect(&win(1, "Tip", (0, 0, 800, 79))), None);
    assert_eq!(overlap_rect(&win(1, "Edge", (0, 0, 120, 80))), Some((0, 0, 120, 80)));
}

#[test]
fn overlap_from_a_snapshot_feeds_the_watchers_zone_test() {
    let mut s = Store::default();
    s.upsert(win(1, "Maximised", (0, 0, 2560, 1400)));
    s.upsert(WinInfo { minimized: true, ..win(2, "Minimised", (0, 1300, 2560, 1440)) });
    s.upsert(win(3, "Small", (100, 100, 900, 700)));
    let rects = overlap_rects(&s.snapshot());
    assert_eq!(rects.len(), 2);
    let dock_zone = (900, 1380, 1660, 1440);
    assert!(crate::app::watcher::rects_overlap(&rects, dock_zone));
    // The window over the Dock is minimised: nothing covers it any more.
    s.upsert(WinInfo { minimized: true, ..win(1, "Maximised", (0, 0, 2560, 1400)) });
    assert!(!crate::app::watcher::rects_overlap(&overlap_rects(&s.snapshot()), dock_zone));
}

#[test]
fn candidates_follow_title_owner_and_style_not_position() {
    let mut s = Store::default();
    s.upsert(win(1, "Notes", (0, 0, 800, 600)));
    s.upsert(win(2, "", (0, 0, 800, 600)));
    s.upsert(WinInfo { class: "Windows.UI.Core.CoreWindow".into(), ..win(3, "New notification", (0, 0, 400, 100)) });
    let a = s.candidates();
    assert_eq!(a.overlap, vec![1, 3]);
    assert_eq!(a.toast, vec![3]);
    // Moving a window keeps the same list (no rebuild).
    s.upsert(win(1, "Notes", (50, 50, 850, 650)));
    assert!(Arc::ptr_eq(&a, &s.candidates()));
    // A title appearing makes a candidate.
    s.upsert(win(2, "Mail", (0, 0, 800, 600)));
    assert_eq!(s.candidates().overlap, vec![1, 2, 3]);
    s.remove(1);
    assert_eq!(s.candidates().overlap, vec![2, 3]);
}

#[test]
fn the_toast_is_the_new_notification_core_window() {
    let t = WinInfo { class: "Windows.UI.Core.CoreWindow".into(), ..win(1, "New notification", (0, 0, 400, 100)) };
    assert!(is_toast(&t));
    assert!(!is_toast(&WinInfo { title: "Start".into(), ..t.clone() }));
    assert!(!is_toast(&WinInfo { class: "Chrome_WidgetWin_1".into(), ..t }));
}

#[test]
fn events_update_the_store() {
    let mut s = Store::default();
    let read = |r: Rect| move |h: isize, _p: Option<&WinInfo>, _k: Kind| Some(win(h, "Notes", r));
    // Shown: added.
    let (changed, kind) = apply_event(&mut s, ev(EVENT_OBJECT_SHOW, 5), |_| true, read((0, 0, 800, 600))).unwrap();
    assert!(changed);
    assert_eq!(kind, Kind::Show);
    // A location change for a known window refreshes it; for an unknown one it is ignored.
    assert!(apply_event(&mut s, ev(EVENT_OBJECT_LOCATIONCHANGE, 5), |_| true, read((10, 0, 810, 600))).unwrap().0);
    assert_eq!(s.get(5).unwrap().rect, (10, 0, 810, 600));
    assert!(!apply_event(&mut s, ev(EVENT_OBJECT_LOCATIONCHANGE, 6), |_| true, read((0, 0, 1, 1))).unwrap().0);
    assert!(!s.contains(6));
    // Foreground is recorded.
    apply_event(&mut s, ev(EVENT_SYSTEM_FOREGROUND, 5), |_| true, read((10, 0, 810, 600)));
    assert_eq!(s.foreground(), 5);
    // Child windows (not their own root) are not stored.
    assert!(!apply_event(&mut s, ev(EVENT_OBJECT_SHOW, 7), |_| false, read((0, 0, 800, 600))).unwrap().0);
    assert!(!s.contains(7));
    // Destroyed: removed.
    assert!(apply_event(&mut s, ev(EVENT_OBJECT_DESTROY, 5), |_| true, |_, _, _| None).unwrap().0);
    assert!(!s.contains(5));
    // A window gone before it could be read is dropped.
    s.upsert(win(8, "Gone", (0, 0, 800, 600)));
    assert!(apply_event(&mut s, ev(EVENT_OBJECT_HIDE, 8), |_| true, |_, _, _| None).unwrap().0);
    assert!(!s.contains(8));
}

#[test]
fn caret_cursor_and_unknown_events_are_ignored() {
    let mut s = Store::default();
    let read = |h: isize, _p: Option<&WinInfo>, _k: Kind| Some(win(h, "Notes", (0, 0, 800, 600)));
    // OBJID_CURSOR (-9) and OBJID_CARET (-8): not about a window.
    assert!(apply_event(&mut s, RawEvent { id_object: -9, ..ev(EVENT_OBJECT_LOCATIONCHANGE, 0) }, |_| true, read).is_none());
    assert!(apply_event(&mut s, RawEvent { id_object: -8, ..ev(EVENT_OBJECT_SHOW, 3) }, |_| true, read).is_none());
    assert!(apply_event(&mut s, ev(0x7777, 3), |_| true, read).is_none());
    assert_eq!(s.len(), 0);
}

#[test]
fn masks_and_watcher_wakes() {
    let m = mask(&[Kind::Show, Kind::Destroy]);
    assert_ne!(m & Kind::Show.bit(), 0);
    assert_eq!(m & Kind::Location.bit(), 0);
    for k in [Kind::Foreground, Kind::MoveSizeEnd, Kind::MinimizeStart, Kind::MinimizeEnd, Kind::Show, Kind::Hide, Kind::Cloaked, Kind::Uncloaked, Kind::Destroy] {
        assert!(wakes_watcher(k), "{:?}", k);
    }
    for k in [Kind::Name, Kind::Location, Kind::MoveSizeStart] {
        assert!(!wakes_watcher(k), "{:?}", k);
    }
    assert_eq!(Kind::from_event(EVENT_OBJECT_CLOAKED), Some(Kind::Cloaked));
    assert_eq!(Kind::from_event(0x8000), None);
}

#[test]
fn subscribers_get_only_their_events() {
    let rx = subscribe_channel(mask(&[Kind::MoveSizeEnd]));
    dispatch(Kind::Show, ev(EVENT_OBJECT_SHOW, 1));
    dispatch(Kind::MoveSizeEnd, ev(EVENT_SYSTEM_MOVESIZEEND, 2));
    let got: Vec<RawEvent> = rx.try_iter().collect();
    assert_eq!(got.iter().filter(|e| e.event == EVENT_SYSTEM_MOVESIZEEND && e.hwnd == 2).count(), 1);
    assert!(got.iter().all(|e| e.event == EVENT_SYSTEM_MOVESIZEEND));
}
