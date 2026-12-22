//! Undo: there and back for everything a step can change, and later changes win.
use super::catalogue;
use super::engine::{Engine, Stores, UndoRecord};
use super::lens::default_stores;
use super::tools::{Desktop, ShelfAction, WinAction, WinInfo};
use super::undo::*;
use proptest::prelude::*;
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::Mutex;

/// A small desktop that really moves: settings, two windows, workspaces and a tiling layout.
struct Desk {
    stores: Mutex<BTreeMap<String, Value>>,
    wins: Mutex<BTreeMap<i64, (Owner, WindowState)>>,
    workspace: Mutex<Option<usize>>,
    layout: Mutex<Option<String>>,
}

impl Desk {
    fn new() -> Desk {
        let win = |pid, x| (Owner { pid, started: 7 }, WindowState { place: Place { rect: Some([x, 100, 800, 600]), ..Default::default() }, pinned: false, workspace: Some(0) });
        Desk {
            stores: Mutex::new(default_stores().into_iter().map(|(k, v)| (k.to_string(), v)).collect()),
            wins: Mutex::new(BTreeMap::from([(1, win(11, 0)), (2, win(22, 900))])),
            workspace: Mutex::new(Some(0)),
            layout: Mutex::new(None),
        }
    }
    fn set(&self, store: &str, key: &str, v: Value) {
        self.stores.lock().unwrap().get_mut(store).unwrap()[key] = v;
    }
    fn win(&self, h: i64) -> WindowState {
        self.wins.lock().unwrap()[&h].1.clone()
    }
    /// Everything there is, to compare before and after.
    fn all(&self) -> (BTreeMap<String, Value>, BTreeMap<i64, (Owner, WindowState)>, Option<usize>, Option<String>) {
        (self.stores.lock().unwrap().clone(), self.wins.lock().unwrap().clone(), *self.workspace.lock().unwrap(), self.layout.lock().unwrap().clone())
    }
}

impl Stores for Desk {
    fn read(&self, s: &str) -> Result<Value, String> {
        self.stores.lock().unwrap().get(s).cloned().ok_or("no store".into())
    }
    fn write(&self, s: &str, v: Value) -> Result<(), String> {
        self.stores.lock().unwrap().insert(s.into(), v);
        Ok(())
    }
}

impl Desktop for Desk {
    fn as_stores(&self) -> &dyn Stores {
        self
    }
    fn windows(&self) -> Vec<WinInfo> {
        let w = self.wins.lock().unwrap();
        w.iter().map(|(h, (_, s))| WinInfo { hwnd: *h, title: format!("Window {h}"), app: "app".into(), focused: *h == 1, minimized: s.place.minimized, maximized: s.place.maximized }).collect()
    }
    fn monitors(&self) -> Value {
        Value::Null
    }
    fn window_rect(&self, h: i64) -> Option<[i32; 4]> {
        self.wins.lock().unwrap().get(&h)?.1.place.rect
    }
    fn window_workspace(&self, h: i64) -> Option<usize> {
        self.wins.lock().unwrap().get(&h)?.1.workspace
    }
    fn is_pinned(&self, h: i64) -> bool {
        self.wins.lock().unwrap().get(&h).is_some_and(|w| w.1.pinned)
    }
    fn window_owner(&self, h: i64) -> Option<Owner> {
        self.wins.lock().unwrap().get(&h).map(|w| w.0)
    }
    fn active_workspace(&self) -> Option<usize> {
        *self.workspace.lock().unwrap()
    }
    fn show_workspace(&self, i: usize) -> Result<(), String> {
        *self.workspace.lock().unwrap() = Some(i);
        Ok(())
    }
    fn tile_layout(&self) -> Option<String> {
        self.layout.lock().unwrap().clone()
    }
    fn set_tile_layout(&self, l: &str) -> Result<(), String> {
        *self.layout.lock().unwrap() = Some(l.into());
        Ok(())
    }
    fn window_do(&self, h: i64, a: &WinAction) -> Result<String, String> {
        let mut wins = self.wins.lock().unwrap();
        let w = &mut wins.get_mut(&h).ok_or("gone")?.1;
        match a {
            WinAction::Minimize => w.place.minimized = true,
            WinAction::Maximize => (w.place.minimized, w.place.maximized) = (false, true),
            WinAction::Restore => (w.place.minimized, w.place.maximized) = (false, false),
            WinAction::Move { x, y, w: ww, h: hh } => w.place.rect = Some([*x, *y, *ww, *hh]),
            WinAction::Pin(p) => w.pinned = *p,
            WinAction::Workspace(n) => w.workspace = Some(n.parse::<usize>().unwrap() - 1),
            _ => {}
        }
        Ok("done".into())
    }
    fn shelf(&self, _: &ShelfAction) -> Result<Value, String> {
        Ok(Value::Null)
    }
    fn app(&self, _: bool, _: &str) -> Result<String, String> {
        Ok(String::new())
    }
    fn snapshots_dir(&self) -> PathBuf {
        PathBuf::new()
    }
    fn now_ms(&self) -> u64 {
        1
    }
    fn undo_foreign(&self, f: &Foreign) -> Result<String, String> {
        if f.kind == "pc" { Ok(format!("Undid {}.", f.id)) } else { Err("Lens can't undo that.".into()) }
    }
}

fn engine() -> Engine {
    Engine::new(catalogue::build(&default_stores()))
}

/// Runs `act` as `tool` and records its undo, the way `lens::run_undoable` does.
fn step(e: &Engine, d: &Desk, tool: &str, only: Option<i64>, act: impl FnOnce(&Desk)) -> Option<UndoRecord> {
    let mut w = watch(tool).unwrap();
    w.wait_ms = 150;
    let ((), changes, desk) = observe(e, d, &w, only, || Ok(act(d))).unwrap();
    (!changes.is_empty() || !desk.is_empty()).then(|| {
        e.record(UndoRecord { changes, whole: true, desk: (!desk.is_empty()).then_some(desk), ..Engine::entry_for("internal", tool, 1) })
    })
}

#[test]
fn every_undoable_step_goes_there_and_back() {
    type Act = fn(&Desk);
    let steps: Vec<(&str, Act)> = vec![
        ("set_volume", |d| { d.set("live", "volume", json!(20)); d.set("live", "muted", json!(true)) }),
        ("set_mute", |d| d.set("live", "muted", json!(true))),
        ("set_brightness", |d| d.set("live", "brightness", json!(30))),
        ("set_night_light", |d| d.set("live", "nightLight", json!(true))),
        ("set_dnd", |d| d.set("live", "dnd", json!(true))),
        ("set_focus_mode", |d| d.set("live", "dnd", json!(true))),
        ("set_calm_mode", |d| d.set("wallpaper", "calm", json!(true))),
        ("next_wallpaper", |d| d.set("wallpaper", "file", json!("dunes.jpg"))),
        ("set_wallpaper_scene", |d| d.set("wallpaper", "scene", json!("aurora"))),
        ("set_accent", |d| { let mut c = d.read("config").unwrap(); c["theme"]["customAccent"] = json!("#ff0000"); d.write("config", c).unwrap() }),
        // A theme pack brings its accent and Dock along: one undo for all of it.
        ("set_theme_pack", |d| { let mut c = d.read("config").unwrap(); c["theme"]["preset"] = json!("nord-frost"); c["theme"]["customAccent"] = json!("#88c0d0"); c["dock"]["style"] = json!("slim"); d.write("config", c).unwrap() }),
        ("set_color_mode", |d| { let mut c = d.read("config").unwrap(); c["theme"]["preset"] = json!("alabaster-daylight"); d.write("config", c).unwrap() }),
        ("set_dock_style", |d| { let mut c = d.read("config").unwrap(); c["dock"]["style"] = json!("slim"); c["dock"]["iconSize"] = json!(30); d.write("config", c).unwrap() }),
        ("window_action", |d| { d.window_do(1, &WinAction::Minimize).unwrap(); }),
        ("window_action", |d| { d.window_do(1, &WinAction::Maximize).unwrap(); }),
        ("window_action", |d| { d.window_do(1, &WinAction::Pin(true)).unwrap(); }),
        ("snap_window", |d| { d.window_do(1, &WinAction::Move { x: 0, y: 0, w: 960, h: 1040 }).unwrap(); }),
        ("move_window", |d| { d.window_do(1, &WinAction::Workspace("3".into())).unwrap(); }),
        ("switch_workspace", |d| d.show_workspace(2).unwrap()),
        ("arrange_windows", |d| { for h in [1, 2] { d.window_do(h, &WinAction::Move { x: h as i32 * 500, y: 0, w: 500, h: 900 }).unwrap(); } }),
    ];
    for (tool, act) in steps {
        let (e, d) = (engine(), Desk::new());
        let before = d.all();
        let rec = step(&e, &d, tool, Some(1), act).unwrap_or_else(|| panic!("{tool} has an undo"));
        assert_ne!(d.all(), before, "{tool} did something");
        undo(&e, &d, &rec).unwrap_or_else(|m| panic!("{tool}: {m}"));
        assert_eq!(d.all(), before, "{tool} is put back exactly");
        assert!(undo(&e, &d, &e.undo_target(Some(&rec.id)).unwrap()).is_err(), "{tool}: only once");
    }
}

#[test]
fn a_step_that_changed_nothing_has_no_undo() {
    let (e, d) = (engine(), Desk::new());
    assert!(step(&e, &d, "set_volume", None, |_| {}).is_none());
    for t in ["launch_app", "close_app", "create_note", "start_timer", "lock_screen", "show_desktop", "search_files"] {
        assert!(watch(t).is_none(), "{t}");
    }
}

#[test]
fn a_later_change_wins() {
    let (e, d) = (engine(), Desk::new());
    let rec = step(&e, &d, "set_volume", None, |d| d.set("live", "volume", json!(20))).unwrap();
    d.set("live", "volume", json!(75));
    let why = undo(&e, &d, &rec).unwrap_err();
    assert!(why.contains("changed again after that"), "{why}");
    assert_eq!(d.read("live").unwrap()["volume"], 75);
    // Part of a step: the accent the person picked since stays, the rest goes back.
    let rec = step(&e, &d, "set_theme_pack", None, |d| {
        let mut c = d.read("config").unwrap();
        c["theme"]["preset"] = json!("nord-frost");
        c["theme"]["customAccent"] = json!("#88c0d0");
        d.write("config", c).unwrap()
    })
    .unwrap();
    let was = default_stores()[0].1["theme"]["preset"].clone();
    let mut c = d.read("config").unwrap();
    c["theme"]["customAccent"] = json!("#123456");
    d.write("config", c).unwrap();
    assert!(undo(&e, &d, &rec).unwrap().starts_with("Undid part of"));
    let c = d.read("config").unwrap();
    assert_eq!((&c["theme"]["preset"], &c["theme"]["customAccent"]), (&was, &json!("#123456")));
    // A window moved again by hand stays where it is.
    let rec = step(&e, &d, "snap_window", Some(1), |d| { d.window_do(1, &WinAction::Move { x: 0, y: 0, w: 960, h: 1040 }).unwrap(); }).unwrap();
    d.window_do(1, &WinAction::Move { x: 300, y: 300, w: 640, h: 480 }).unwrap();
    assert!(undo(&e, &d, &rec).unwrap_err().contains("moved again"));
    assert_eq!(d.win(1).place.rect, Some([300, 300, 640, 480]));
}

#[test]
fn a_reused_window_handle_is_left_alone() {
    let (e, d) = (engine(), Desk::new());
    let rec = step(&e, &d, "arrange_windows", None, |d| for h in [1, 2] { d.window_do(h, &WinAction::Move { x: 5, y: 5, w: 500, h: 500 }).unwrap(); }).unwrap();
    // Window 1 closed, and another app's window got its number.
    d.wins.lock().unwrap().get_mut(&1).unwrap().0 = Owner { pid: 99, started: 8 };
    let text = undo(&e, &d, &rec).unwrap();
    assert!(text.starts_with("Undid part of") && text.contains("\"Window 1\" is closed."), "{text}");
    assert_eq!(d.win(1).place.rect, Some([5, 5, 500, 500]));
    assert_eq!(d.win(2).place.rect, Some([900, 100, 800, 600]));
}

#[test]
fn with_automatic_tiling_the_layout_is_what_goes_back() {
    let (e, d) = (engine(), Desk::new());
    *d.layout.lock().unwrap() = Some("grid".into());
    let rec = step(&e, &d, "arrange_windows", None, |d| { d.set_tile_layout("rows").unwrap(); d.window_do(1, &WinAction::Move { x: 5, y: 5, w: 5, h: 5 }).unwrap(); }).unwrap();
    assert!(rec.desk.as_ref().unwrap().windows.is_empty());
    undo(&e, &d, &rec).unwrap();
    assert_eq!(d.tile_layout().as_deref(), Some("grid"));
}

#[test]
fn undo_all_goes_newest_first_and_counts_honestly() {
    let (e, d) = (engine(), Desk::new());
    let before = d.all();
    let ids: Vec<String> = [30, 40, 60].into_iter().map(|v| step(&e, &d, "set_volume", None, move |d| d.set("live", "volume", json!(v))).unwrap().id).collect();
    let one = |id: &str| undo(&e, &d, &e.undo_target(Some(id)).unwrap());
    let all = undo_all(&ids, one);
    assert_eq!(all.text, "Undid all 3 changes.");
    assert_eq!(all.undone, vec![ids[2].clone(), ids[1].clone(), ids[0].clone()]);
    assert_eq!(d.all(), before);

    let a = step(&e, &d, "set_volume", None, |d| d.set("live", "volume", json!(10))).unwrap().id;
    let b = step(&e, &d, "set_dnd", None, |d| d.set("live", "dnd", json!(true))).unwrap().id;
    d.set("live", "volume", json!(90));
    let some = undo_all(&[a, b], one);
    assert!(some.text.starts_with("1 of 2 undone. "), "{}", some.text);
    assert_eq!(undo_all(&[], one).text, "There's nothing to undo.");
}

#[test]
fn an_undo_kept_elsewhere_is_handed_back_and_never_written_down() {
    let (e, d) = (engine(), Desk::new());
    let mk = |kind: &str| e.record(UndoRecord { foreign: Some(Foreign { kind: kind.into(), id: "run-4".into() }), ..Engine::entry_for("internal", "Fill the form", 1) });
    assert_eq!(undo(&e, &d, &mk("pc")).unwrap(), "Undid run-4.");
    let lost = mk("other");
    assert!(undo(&e, &d, &lost).is_err());
    assert!(!e.undo_target(Some(&lost.id)).unwrap().undone);
    let desk = step(&e, &d, "switch_workspace", None, |d| d.show_workspace(1).unwrap()).unwrap();
    let q = std::collections::VecDeque::from([lost, desk]);
    assert_eq!(super::engine::undo_journal_text(&q), "");
}

#[test]
fn an_outside_apps_undo_means_its_own_last_step() {
    let e = engine();
    let own = e.record(Engine::entry_for("Claude Desktop", "Dim", 1));
    e.record(Engine::entry_for("voice", "Set volume to 20%", 2));
    assert_eq!(e.undo_target_of("Claude Desktop").unwrap().id, own.id);
    assert!(e.undo_target_of("Another app").is_none());
}

fn place() -> impl Strategy<Value = Place> {
    prop_oneof![
        Just(Place { minimized: true, ..Default::default() }),
        Just(Place { maximized: true, ..Default::default() }),
        (0..4i32, 0..4i32).prop_map(|(x, y)| Place { rect: Some([x * 100, y * 100, 800, 600]), ..Default::default() }),
    ]
}

proptest! {
    /// Undo never writes over a value that isn't the step's own, and always lands on `before`.
    #[test]
    fn a_value_goes_back_only_from_where_the_step_left_it(before in 0..6i64, after in 0..6i64, now in 0..6i64) {
        match verdict("dock.iconSize", &json!(before), &json!(after), &json!(now)) {
            Verdict::Already => prop_assert_eq!(now, before),
            Verdict::Restore => prop_assert!(now == after && now != before),
            Verdict::Keep => prop_assert!(now != after && now != before),
        }
    }

    #[test]
    fn a_window_ends_where_it_was_or_is_not_touched(before in place(), after in place(), now in place(), pins in any::<(bool, bool, bool)>()) {
        let d = Desk::new();
        let st = |place: Place, pinned| WindowState { place, pinned, workspace: Some(0) };
        let back = WindowBack { hwnd: 1, title: "w".into(), owner: None, before: st(before.clone(), pins.0), after: st(after.clone(), pins.1) };
        let current = st(now.clone(), pins.2);
        d.wins.lock().unwrap().get_mut(&1).unwrap().1 = current.clone();
        match window_steps(&back, &current) {
            Err(()) => prop_assert!(!now.same(&after) && !now.same(&before)),
            Ok(steps) => {
                for s in &steps { d.window_do(1, s).unwrap(); }
                let end = d.win(1);
                if !before.same(&after) {
                    prop_assert_eq!((end.place.minimized, end.place.maximized && !end.place.minimized), (before.minimized, before.maximized));
                    if before.rect.is_some() { prop_assert_eq!(end.place.rect, before.rect); }
                } else {
                    prop_assert_eq!(end.place, now);
                }
                prop_assert_eq!(end.pinned, if pins.0 != pins.1 { pins.0 } else { pins.2 });
            }
        }
    }
}
