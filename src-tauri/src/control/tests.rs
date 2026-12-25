#![allow(clippy::all)]
use super::audit::{self, AuditEntry};
use super::catalogue::{self, Entry};
use super::engine::{self, Engine, Stores};
use super::grants::{client_kind, Decision, Grants, Level};
use super::lens::{default_stores, place_on_monitor};
use super::tools::{self, Call, Desktop, ShelfAction, WinAction, WinInfo};
use super::{Capability, Risk};
use serde_json::{json, Map, Value};
use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::Mutex;

// ------------------------------------------------------------------ fakes

struct Mem {
    stores: Mutex<BTreeMap<String, Value>>,
    fail: Mutex<Option<String>>,
    writes: Mutex<Vec<String>>,
}

impl Mem {
    fn new() -> Mem {
        let mut m = BTreeMap::new();
        for (k, v) in default_stores() {
            m.insert(k.to_string(), v);
        }
        Mem { stores: Mutex::new(m), fail: Mutex::new(None), writes: Mutex::new(vec![]) }
    }
    fn fail_on(&self, s: &str) {
        *self.fail.lock().unwrap() = Some(s.to_string());
    }
    fn snapshot(&self) -> BTreeMap<String, Value> {
        self.stores.lock().unwrap().clone()
    }
}

impl Stores for Mem {
    fn read(&self, store: &str) -> Result<Value, String> {
        self.stores.lock().unwrap().get(store).cloned().ok_or_else(|| "no store".into())
    }
    fn write(&self, store: &str, value: Value) -> Result<(), String> {
        if self.fail.lock().unwrap().as_deref() == Some(store) {
            return Err(format!("{} refused", store));
        }
        self.writes.lock().unwrap().push(store.to_string());
        self.stores.lock().unwrap().insert(store.to_string(), value);
        Ok(())
    }
}

struct Fake {
    mem: Mem,
    wins: Mutex<Vec<WinInfo>>,
    pinned: Mutex<Vec<i64>>,
    rects: Mutex<BTreeMap<i64, [i32; 4]>>,
    log: Mutex<Vec<String>>,
    dir: PathBuf,
}

impl Fake {
    fn new(tag: &str) -> Fake {
        let dir = std::env::temp_dir().join(format!("lens-control-{}-{}", tag, std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let mut rects = BTreeMap::new();
        rects.insert(101, [100, 100, 800, 600]);
        Fake {
            mem: Mem::new(),
            wins: Mutex::new(vec![
                WinInfo { hwnd: 101, title: "Report.docx — Word".into(), app: "WINWORD".into(), focused: true, minimized: false, maximized: false },
                WinInfo { hwnd: 202, title: "Inbox".into(), app: "olk".into(), focused: false, minimized: false, maximized: true },
            ]),
            pinned: Mutex::new(vec![]),
            rects: Mutex::new(rects),
            log: Mutex::new(vec![]),
            dir,
        }
    }
}

impl Stores for Fake {
    fn read(&self, s: &str) -> Result<Value, String> {
        self.mem.read(s)
    }
    fn write(&self, s: &str, v: Value) -> Result<(), String> {
        self.mem.write(s, v)
    }
}

impl Desktop for Fake {
    fn as_stores(&self) -> &dyn Stores {
        self
    }
    fn pc(&self, _client: &str, call: &crate::pc::PcCall) -> Result<crate::pc::Reply, String> {
        // Text in a field can go back, a press can't.
        let crate::pc::PcCall::Do { steps, .. } = call else { return Ok(Default::default()) };
        let steps = steps.iter().map(|s| if matches!(s, crate::pc::Step::Type { .. }) { ("Text in a field", true) } else { ("Click", false) }).collect();
        Ok(crate::pc::Reply { undo: Some(crate::pc::Undo { id: "pc7".into(), steps }), ..Default::default() })
    }
    fn windows(&self) -> Vec<WinInfo> {
        self.wins.lock().unwrap().clone()
    }
    fn monitors(&self) -> Value {
        json!([{ "id": "\\\\.\\DISPLAY1" }])
    }
    fn window_rect(&self, h: i64) -> Option<[i32; 4]> {
        self.rects.lock().unwrap().get(&h).copied()
    }
    fn window_workspace(&self, _h: i64) -> Option<usize> {
        Some(0)
    }
    fn is_pinned(&self, h: i64) -> bool {
        self.pinned.lock().unwrap().contains(&h)
    }
    fn window_do(&self, h: i64, a: &WinAction) -> Result<String, String> {
        self.log.lock().unwrap().push(format!("{} {:?}", h, a));
        let mut ws = self.wins.lock().unwrap();
        let w = ws.iter_mut().find(|w| w.hwnd == h).ok_or("gone")?;
        match a {
            WinAction::Minimize => w.minimized = true,
            WinAction::Restore => {
                w.minimized = false;
                w.maximized = false
            }
            WinAction::Maximize => w.maximized = true,
            WinAction::Pin(p) => {
                let mut pins = self.pinned.lock().unwrap();
                if *p {
                    pins.push(h)
                } else {
                    pins.retain(|x| *x != h)
                }
            }
            WinAction::Move { x, y, w: ww, h: hh } => {
                self.rects.lock().unwrap().insert(h, [*x, *y, *ww, *hh]);
            }
            _ => {}
        }
        Ok("done".into())
    }
    fn shelf(&self, a: &ShelfAction) -> Result<Value, String> {
        Ok(match a {
            ShelfAction::List { .. } => json!([{ "id": "s1", "title": "Notes" }]),
            ShelfAction::Add { .. } => json!("s2"),
            ShelfAction::Context { .. } => json!({ "text": "ctx" }),
        })
    }
    fn app(&self, launch: bool, name: &str) -> Result<String, String> {
        Ok(format!("{} {}", if launch { "Opened" } else { "Switched to" }, name))
    }
    fn snapshots_dir(&self) -> PathBuf {
        self.dir.join("snapshots")
    }
    fn now_ms(&self) -> u64 {
        1_700_000_000_000
    }
}

fn engine() -> Engine {
    Engine::new(catalogue::build(&default_stores()))
}

fn changes(v: Value) -> Map<String, Value> {
    v.as_object().unwrap().clone()
}

// ------------------------------------------------------------------ catalogue

#[test]
fn every_config_leaf_is_registered() {
    let missing = catalogue::unregistered(&default_stores());
    assert!(missing.is_empty(), "add a RULES entry (category, capability, risk) for: {:?}", missing);
}

#[test]
fn catalogue_covers_every_store_and_area() {
    let e = engine();
    assert!(e.entries.len() > 150, "only {} entries", e.entries.len());
    for prefix in [
        "theme.preset", "theme.customAccent", "theme.glassOpacity", "theme.borderRadius", "dock.style", "dock.magnification",
        "dock.launchAnimation", "topBar.height", "windowControls.frameStyle", "windowStyling.dimInactive", "windowStyling.activeBorder",
        "cursorFx.ripples", "wallpaper.scene", "wallpaper.calm", "hotCorners", "altDrag", "appSummon", "dndSchedule", "workspaces",
        "tiling", "clipboard.enabled", "live.volume", "live.brightness", "live.nightLight", "live.dnd", "func.hideNativeTaskbar",
    ] {
        assert!(!e.entries_under(prefix).is_empty(), "nothing under {}", prefix);
    }
    let stores: std::collections::BTreeSet<&str> = e.entries.iter().map(|x| x.store.as_str()).collect();
    for s in ["config", "wallpaper", "windowStyling", "cursorFx", "clipboard", "live"] {
        assert!(stores.contains(s), "store {} missing", s);
    }
}

#[test]
fn every_entry_is_described_with_a_valid_example() {
    for e in engine().entries {
        assert!(!e.label.is_empty() && !e.description.is_empty(), "{}", e.path);
        assert!(e.description.ends_with('.'), "{} description should be a sentence", e.path);
        assert!(e.schema.is_object(), "{}", e.path);
        let ex: Value = serde_json::from_str(&e.example).unwrap();
        assert_eq!(ex["tool"], "lens_set");
        let v = &ex["args"]["changes"][&e.path];
        if !v.is_null() {
            catalogue::validate_value(&e, v).unwrap_or_else(|m| panic!("{} example {}: {}", e.path, v, m));
        }
        // The default itself is valid, except where the default is an "unset" sentinel.
        if !(e.default.is_null() || e.default.as_str() == Some("")) {
            catalogue::validate_value(&e, &e.default).unwrap_or_else(|m| panic!("{} default {}: {}", e.path, e.default, m));
        }
    }
}

#[test]
fn sensitive_paths_are_blocked_or_ask() {
    let e = engine();
    for p in ["mcp.enabled", "ai", "configVersion", "func.injectedHook", "wallpaper.accentHex"] {
        for x in e.entries_under(p) {
            assert_eq!(x.risk, Risk::Blocked, "{}", x.path);
        }
    }
    assert!(!e.entries_under("ai").is_empty());
    for p in ["func.hideNativeTaskbar", "func.runOnStartup", "theme.customCss", "clipboard.enabled", "cursorFx.keystrokesAll"] {
        assert_eq!(e.entry(p).unwrap_or_else(|| panic!("{}", p)).risk, Risk::Confirm, "{}", p);
    }
    assert_eq!(e.entry("dock.style").unwrap().risk, Risk::Low);
}

#[test]
fn search_finds_by_words() {
    let e = engine();
    let r = catalogue::search(&e.entries, "dock magnification", 10);
    assert!(r.iter().any(|x| x.path == "dock.magnification"));
    assert_eq!(catalogue::search(&e.entries, "dock.style", 3)[0].path, "dock.style");
    assert!(catalogue::search(&e.entries, "zzzz nothing", 10).is_empty());
}

#[test]
fn schema_validation() {
    let e = engine();
    let ent = |p: &str| e.entry(p).unwrap().clone();
    let style = ent("dock.style");
    assert!(catalogue::validate_value(&style, &json!("slim")).is_ok());
    assert!(catalogue::validate_value(&style, &json!("sideways")).is_err());
    assert!(catalogue::validate_value(&style, &json!(3)).is_err());
    let op = ent("theme.glassOpacity");
    assert!(catalogue::validate_value(&op, &json!(0.8)).is_ok());
    assert!(catalogue::validate_value(&op, &json!(0.1)).is_err(), "opacity floor 40 % (AGENTS.md)");
    let rad = ent("theme.borderRadius");
    assert!(catalogue::validate_value(&rad, &json!(21)).is_err(), "roundness 0-20 (AGENTS.md)");
    let acc = ent("theme.customAccent");
    assert!(catalogue::validate_value(&acc, &json!("#3b82f6")).is_ok());
    assert!(catalogue::validate_value(&acc, &json!("blue")).is_err());
    let pack = ent("theme.preset");
    assert!(catalogue::validate_value(&pack, &json!("nord-frost")).is_ok());
    assert!(catalogue::validate_value(&pack, &json!("../../etc")).is_err());
    let dim = ent("windowStyling.dimInactive");
    assert!(catalogue::validate_value(&dim, &json!(41)).is_err());
    let vol = ent("live.volume");
    assert!(catalogue::validate_value(&vol, &json!(101)).is_err());
    assert!(catalogue::validate_value(&ent("dock.showLabels"), &json!("yes")).is_err());
}

// ------------------------------------------------------------------ engine

#[test]
fn batch_applies_atomically_with_one_undo() {
    let e = engine();
    let m = Mem::new();
    let before = m.snapshot();
    let plan = e
        .plan(&m, &changes(json!({ "theme.preset": "nord-frost", "dock.style": "slim", "windowStyling.dimInactive": 20 })))
        .unwrap();
    assert_eq!(plan.changes.len(), 3);
    assert!(plan.capabilities.contains(&Capability::ChangeLook));
    let rec = e.apply(&m, &plan, "Claude Desktop", "Nord", 1).unwrap();
    assert_eq!(m.read("config").unwrap()["dock"]["style"], "slim");
    assert_eq!(m.read("windowStyling").unwrap()["dimInactive"], 20);
    assert_eq!(e.undo_settings(&m, &rec).unwrap().restored, 3);
    assert_eq!(m.snapshot(), before, "undo restores exactly");
}

fn journal_engine(path: &std::path::Path) -> Engine {
    Engine::with_journal(catalogue::build(&default_stores()), path.to_path_buf())
}

fn journal_dir(tag: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("lens-undo-{}-{}", tag, std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    dir
}

#[test]
fn undo_survives_a_restart() {
    let path = journal_dir("restart").join("control").join("undo.jsonl");
    let m = Mem::new();
    let before = m.snapshot();
    let first_id;
    {
        let e = journal_engine(&path);
        let plan = e.plan(&m, &changes(json!({ "theme.preset": "nord-frost", "dock.style": "slim" }))).unwrap();
        first_id = e.apply(&m, &plan, "Claude Desktop", "Nord", 1_000).unwrap().id;
        let plan = e.plan(&m, &changes(json!({ "windowStyling.dimInactive": 20 }))).unwrap();
        e.apply(&m, &plan, "Claude Desktop", "Dim", 2_000).unwrap();
    }
    // "Restart": a new engine on the same journal; the stores kept their changed values.
    let e = journal_engine(&path);
    assert_eq!(e.history().len(), 2);
    let newest = e.undo_target(None).unwrap();
    assert_eq!(newest.summary, "Dim");
    e.undo_settings(&m, &newest).unwrap();
    e.mark_undone(&newest.id);
    let older = e.undo_target(None).unwrap();
    assert_eq!(older.id, first_id);
    e.undo_settings(&m, &older).unwrap();
    e.mark_undone(&older.id);
    assert_eq!(m.snapshot(), before, "undo after a restart restores exactly");
    // "Undone" is remembered too: a third engine has nothing left to undo.
    let e = journal_engine(&path);
    assert!(e.undo_target(None).is_none());
    assert!(e.undo_target(Some(&first_id)).unwrap().undone, "can't undo twice, even across restarts");
    // New ids never repeat one from the journal.
    let plan = e.plan(&m, &changes(json!({ "dock.style": "slim" }))).unwrap();
    let rec = e.apply(&m, &plan, "x", "again", 1_000).unwrap();
    assert!(e.history().iter().filter(|r| r.id == rec.id).count() == 1);
    assert_ne!(rec.id, first_id);
    let _ = std::fs::remove_dir_all(path.parent().unwrap().parent().unwrap());
}

#[test]
fn the_undo_journal_is_bounded() {
    let path = journal_dir("bound").join("undo.jsonl");
    let e = journal_engine(&path);
    let m = Mem::new();
    for i in 0..(engine::UNDO_DEPTH + 15) {
        let style = if i % 2 == 0 { "slim" } else { "floating" };
        let plan = e.plan(&m, &changes(json!({ "dock.style": style }))).unwrap();
        e.apply(&m, &plan, "x", &format!("step {}", i), i as u64).unwrap();
    }
    let text = std::fs::read_to_string(&path).unwrap();
    assert_eq!(text.lines().count(), engine::UNDO_DEPTH);
    assert!(text.len() <= engine::UNDO_JOURNAL_MAX_BYTES);
    let back = engine::load_undo_journal(&path);
    assert_eq!(back.len(), engine::UNDO_DEPTH);
    assert_eq!(back.back().unwrap().summary, format!("step {}", engine::UNDO_DEPTH + 14), "the newest steps are the ones kept");
    assert!(!path.with_extension("jsonl.tmp").exists(), "no half-written file is left behind");

    // The byte limit drops the oldest steps first, and one huge step is not written at all.
    let big = |id: &str, n: usize| engine::UndoRecord {
        id: id.into(),
        changes: vec![engine::Change { path: "p".into(), label: "l".into(), before: json!("a".repeat(n)), after: json!(1) }],
        ..Engine::entry_for("x", "s", 1)
    };
    let mut q = std::collections::VecDeque::new();
    for i in 0..8 {
        q.push_back(big(&format!("undo-1-{}", i), 100 * 1024));
    }
    q.push_back(big("undo-1-huge", engine::UNDO_RECORD_MAX_BYTES + 10));
    let text = engine::undo_journal_text(&q);
    assert!(text.len() <= engine::UNDO_JOURNAL_MAX_BYTES);
    assert!(!text.contains("undo-1-huge"));
    assert!(text.contains("undo-1-7") && !text.contains("undo-1-0\""), "newest kept, oldest dropped");
    let _ = std::fs::remove_dir_all(path.parent().unwrap());
}

#[test]
fn a_damaged_undo_journal_costs_only_the_damaged_lines() {
    let dir = journal_dir("damaged");
    std::fs::create_dir_all(&dir).unwrap();
    let path = dir.join("undo.jsonl");
    let good = |id: &str| json!({ "id": id, "client": "c", "summary": "s", "ts": 1, "changes": [{ "path": "dock.style", "label": "Dock style", "before": "floating", "after": "slim" }], "capabilities": [], "undone": false }).to_string();
    let window = json!({ "id": "undo-1-9", "client": "c", "summary": "Moved Word", "ts": 1, "changes": [], "window": { "hwnd": 101, "action": { "action": "restore" } }, "capabilities": [], "undone": false }).to_string();
    std::fs::write(&path, format!("{}\nnot json at all\n{{\"id\": 5}}\n\n{}\n{}\n{{\"id\":\"undo-1-3\",\"cli", good("undo-1-1"), window, good("undo-1-2"))).unwrap();
    let q = engine::load_undo_journal(&path);
    assert_eq!(q.iter().map(|r| r.id.as_str()).collect::<Vec<_>>(), ["undo-1-1", "undo-1-2"]);
    // A window step from before a restart is never replayed: the handle may be another window now.
    assert!(q.iter().all(|r| r.window.is_none()));
    // No journal at all is an empty stack, not an error.
    assert!(engine::load_undo_journal(&dir.join("missing.jsonl")).is_empty());
    assert!(journal_engine(&dir.join("missing.jsonl")).undo_target(None).is_none());
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn window_steps_stay_in_memory_only() {
    let path = journal_dir("window").join("undo.jsonl");
    let e = journal_engine(&path);
    e.record_window("x", "Moved Word", engine::WindowUndo { hwnd: 101, action: json!({ "action": "restore" }) }, vec![Capability::ArrangeWindows], 5);
    assert!(e.undo_target(None).unwrap().window.is_some(), "undoable now");
    assert_eq!(std::fs::read_to_string(&path).unwrap_or_default(), "", "but not written down");
    let _ = std::fs::remove_dir_all(path.parent().unwrap());
}

#[test]
fn failed_store_rolls_back_everything() {
    let e = engine();
    let m = Mem::new();
    let before = m.snapshot();
    m.fail_on("windowStyling");
    let plan = e.plan(&m, &changes(json!({ "dock.style": "slim", "windowStyling.dimInactive": 20 }))).unwrap();
    assert!(e.apply(&m, &plan, "x", "x", 1).is_err());
    assert_eq!(m.snapshot(), before, "config write was rolled back");
    assert!(e.undo_target(None).is_none(), "no undo record for a failed batch");
}

#[test]
fn what_rides_along_with_an_ask_always_asks_first() {
    let e = engine();
    let m = Mem::new();
    // Look and layout of Lens Command stay a low-risk change.
    let p = e.plan(&m, &changes(json!({ "command": { "density": "compact" } }))).unwrap();
    assert_eq!(p.risk, Risk::Low);
    // Attaching the clipboard or the page on its own, or sending a command to another AI, is
    // the person's call even though `command` is set as one map.
    let p = e.plan(&m, &changes(json!({ "command": { "density": "compact", "autoAttach": ["clipboard", "page"] } }))).unwrap();
    assert_eq!(p.risk, Risk::Confirm);
    let p = e.plan(&m, &changes(json!({ "command": { "providers": { "fix": "claude" } } }))).unwrap();
    assert_eq!(p.risk, Risk::Confirm);
}

#[test]
fn plan_rejects_unknown_blocked_invalid_and_noop() {
    let e = engine();
    let m = Mem::new();
    assert!(e.plan(&m, &changes(json!({ "dock.nope": 1 }))).unwrap_err().contains("Unknown setting"));
    assert!(e.plan(&m, &changes(json!({ "mcp.enabled": true }))).unwrap_err().contains("Lens Magic can't change"));
    assert!(e.plan(&m, &changes(json!({ "ai.privacy": "allow_cloud" }))).is_err());
    assert!(e.plan(&m, &changes(json!({ "dock.style": "bogus" }))).is_err());
    let cur = m.read("config").unwrap()["dock"]["style"].clone();
    assert!(e.plan(&m, &changes(json!({ "dock.style": cur }))).unwrap_err().contains("already"));
    assert!(e.plan(&m, &Map::new()).is_err());
    let hidden = m.read("config").unwrap()["func"]["hideNativeTaskbar"].as_bool().unwrap_or(false);
    let p = e.plan(&m, &changes(json!({ "func.hideNativeTaskbar": !hidden }))).unwrap();
    assert_eq!(p.risk, Risk::Confirm);
}

#[test]
fn presets_are_valid_plans() {
    let e = engine();
    let m = Mem::new();
    for p in engine::PRESETS {
        let c = engine::preset_changes(p.id).unwrap();
        e.plan(&m, &c).unwrap_or_else(|x| panic!("preset {}: {}", p.id, x));
    }
    assert_eq!(engine::preset_changes("pack:tokyo-night").unwrap()["theme.preset"], "tokyo-night");
    assert!(engine::preset_changes("nope").is_err());
}

#[test]
fn snapshots_round_trip_as_one_batch() {
    let e = engine();
    let d = Fake::new("snap");
    let out = tools::execute(&e, &d, "you", &Call::SnapshotSave("My look".into())).unwrap();
    assert!(out.text.contains("My look"));
    let before = d.mem.snapshot();
    tools::execute(&e, &d, "you", &Call::Set { changes: changes(json!({ "dock.style": "taskbar", "theme.borderRadius": 4 })) }).unwrap();
    assert_ne!(d.mem.snapshot(), before);
    let r = tools::execute(&e, &d, "you", &Call::SnapshotRestore("My look".into())).unwrap();
    assert!(r.undo_id.is_some());
    assert_eq!(d.mem.read("config").unwrap()["dock"], before["config"]["dock"]);
    assert_eq!(engine::list_snapshots(&d.snapshots_dir()).len(), 1);
    assert!(engine::load_snapshot(&d.snapshots_dir(), "../x").is_err());
    let _ = std::fs::remove_dir_all(&d.dir);
}

// ------------------------------------------------------------------ windows

#[test]
fn window_actions_record_their_inverse() {
    let e = engine();
    let d = Fake::new("win");
    let out = tools::execute(&e, &d, "Claude Desktop", &Call::Window { hwnd: 101, action: WinAction::Minimize }).unwrap();
    let id = out.undo_id.expect("minimise is undoable");
    assert!(d.windows()[0].minimized);
    tools::execute(&e, &d, "Claude Desktop", &Call::Undo(Some(id.clone()))).unwrap();
    assert!(!d.windows()[0].minimized, "undo restored the window");
    assert!(tools::execute(&e, &d, "x", &Call::Undo(Some(id))).is_err());

    tools::execute(&e, &d, "x", &Call::Window { hwnd: 101, action: WinAction::Move { x: 0, y: 0, w: 640, h: 480 } }).unwrap();
    assert_eq!(d.window_rect(101), Some([0, 0, 640, 480]));
    tools::execute(&e, &d, "x", &Call::Undo(None)).unwrap();
    assert_eq!(d.window_rect(101), Some([100, 100, 800, 600]), "move undone");

    tools::execute(&e, &d, "x", &Call::Window { hwnd: 101, action: WinAction::Pin(true) }).unwrap();
    assert!(d.is_pinned(101));
    tools::execute(&e, &d, "x", &Call::Undo(None)).unwrap();
    assert!(!d.is_pinned(101));

    let close = tools::execute(&e, &d, "x", &Call::Window { hwnd: 202, action: WinAction::Close }).unwrap();
    assert!(close.undo_id.is_none(), "closing can't be undone");
    assert!(tools::execute(&e, &d, "x", &Call::Window { hwnd: 999, action: WinAction::Focus }).is_err());
}

#[test]
fn assessments_carry_capabilities_risk_and_preview() {
    let e = engine();
    let d = Fake::new("assess");
    let a = tools::assess(&e, &d, "Claude Desktop", &Call::Window { hwnd: 202, action: WinAction::Close }).unwrap();
    assert_eq!(a.capabilities, vec![Capability::CloseApps]);
    assert_eq!(a.risk, Risk::Confirm);
    assert_eq!(a.preview["holdToConfirm"], true);
    assert_eq!(a.preview["reversible"], false);
    assert_eq!(a.preview["kind"], "window");
    assert_eq!(a.preview["window"]["app"], "olk");

    let look = tools::assess(&e, &d, "Claude Desktop", &Call::Set { changes: changes(json!({ "dock.style": "slim", "theme.customAccent": "#ff8800" })) }).unwrap();
    assert_eq!(look.preview["kind"], "look");
    assert_eq!(look.preview["look"]["after"]["dockStyle"], "slim");
    assert_eq!(look.preview["look"]["after"]["accent"], "#ff8800");
    assert_ne!(look.preview["look"]["before"]["dockStyle"], "slim");
    assert!(look.preview["question"].as_str().unwrap().ends_with('?'));
    assert!(look.preview["reason"].as_str().unwrap().starts_with("Claude Desktop wants to"));

    let s = tools::assess(&e, &d, "claude-code", &Call::Set { changes: changes(json!({ "hotCorners.enabled": true })) });
    if let Ok(s) = s {
        assert_eq!(s.preview["kind"], "settings");
    }
}

#[test]
fn monitor_placement_keeps_relative_position() {
    let from = [0, 0, 1920, 1040];
    let to = [1920, 0, 2560, 1400];
    assert_eq!(place_on_monitor([0, 0, 800, 600], from, to), [1920, 0, 800, 600]);
    let [x, y, w, h] = place_on_monitor([1120, 440, 800, 600], from, to);
    assert_eq!((w, h), (800, 600));
    assert_eq!(x + w, 1920 + 2560, "right-aligned stays right-aligned");
    assert_eq!(y + h, 1400);
    let big = place_on_monitor([0, 0, 3000, 2000], from, [0, 0, 1280, 720]);
    assert_eq!(big, [0, 0, 1280, 720], "clamped to the smaller monitor");
}

// ------------------------------------------------------------------ grants

#[test]
fn grant_defaults_and_precedence() {
    let mut g = Grants::default();
    let c = "Claude Desktop";
    assert_eq!(client_kind(c), "claude-desktop");
    assert_eq!(client_kind("claude-code"), "claude-code");
    assert_eq!(client_kind("internal"), "internal");
    assert_eq!(client_kind("some-agent"), "other");
    assert_eq!(g.level(c, Capability::ReadSettings), Level::Allowed);
    for cap in [Capability::ChangeLook, Capability::ArrangeWindows, Capability::TypeText, Capability::CloseApps, Capability::SendToCloud] {
        assert_eq!(g.level(c, cap), Level::Ask, "{:?}", cap);
    }
    assert_eq!(g.level(c, Capability::Destructive), Level::Blocked);
    assert_eq!(g.level(c, Capability::Payments), Level::Blocked, "payments are blocked until the user allows asking");
    assert_eq!(g.level(c, Capability::SendMessages), Level::Ask);
    assert_eq!(g.level(c, Capability::DeleteToBin), Level::Ask);
    assert!(g.set(c, Capability::Payments, Level::Allowed, false).is_err(), "payments never run without a card");
    assert!(g.set(c, Capability::SendMessages, Level::Allowed, true).is_err());
    g.set(c, Capability::Payments, Level::Ask, true).unwrap();
    assert_eq!(g.decide(c, &[Capability::Payments], Risk::Confirm), Decision::Ask);
    assert_eq!(g.level("internal", Capability::UseShelf), Level::Allowed);
    assert_eq!(g.level(c, Capability::UseShelf), Level::Ask);

    assert_eq!(g.decide(c, &[Capability::ReadSettings], Risk::Low), Decision::Run);
    assert_eq!(g.decide(c, &[Capability::ChangeLook], Risk::Low), Decision::Ask);
    g.set(c, Capability::ChangeLook, Level::Allowed, true).unwrap();
    assert_eq!(g.decide(c, &[Capability::ChangeLook], Risk::Low), Decision::Run, "session grant");
    assert_eq!(g.decide(c, &[Capability::ChangeLook], Risk::Confirm), Decision::Ask, "confirm risk always asks");
    assert!(matches!(g.decide(c, &[Capability::ChangeLook], Risk::Blocked), Decision::Block(_)));
    g.set(c, Capability::ArrangeWindows, Level::Blocked, false).unwrap();
    assert!(matches!(g.decide(c, &[Capability::ChangeLook, Capability::ArrangeWindows], Risk::Low), Decision::Block(_)), "blocked beats allowed");
    assert!(g.set(c, Capability::Destructive, Level::Allowed, false).is_err());
    assert_eq!(g.level("claude-code", Capability::ChangeLook), Level::Ask, "grants are per client");
    g.revoke(c);
    assert_eq!(g.level(c, Capability::ChangeLook), Level::Ask);
    assert_eq!(g.level(c, Capability::ArrangeWindows), Level::Ask);
}

#[test]
fn grants_persist_without_session_or_destructive() {
    let dir = std::env::temp_dir().join(format!("lens-grants-{}", std::process::id()));
    let p = dir.join("grants.json");
    let mut g = Grants::default();
    g.set("Claude Desktop", Capability::ChangeLook, Level::Allowed, false).unwrap();
    g.set("Claude Desktop", Capability::LaunchApps, Level::Allowed, true).unwrap();
    g.save(&p).unwrap();
    let back = Grants::load(&p);
    assert_eq!(back.level("Claude Desktop", Capability::ChangeLook), Level::Allowed);
    assert_eq!(back.level("Claude Desktop", Capability::LaunchApps), Level::Ask, "session grants aren't saved");
    std::fs::write(&p, r#"{"saved":{"claude-desktop":{"destructive":"allowed"}}}"#).unwrap();
    assert_eq!(Grants::load(&p).level("Claude Desktop", Capability::Destructive), Level::Blocked);
    std::fs::write(&p, "{nope").unwrap();
    assert_eq!(Grants::load(&p), Grants::default());
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn task_list_marks_used_capabilities() {
    let g = Grants::default();
    let l = g.task_list("Claude Desktop", &[Capability::ChangeLook]);
    let a = l.as_array().unwrap();
    assert_eq!(a.len(), Capability::ALL.len() - usize::from(!crate::pc::available()));
    assert_eq!(a.iter().any(|x| x["id"] == "use_apps"), crate::pc::available(), "hidden with its tools");
    let look = a.iter().find(|x| x["id"] == "change_look").unwrap();
    assert_eq!(look["used"], true);
    assert_eq!(look["level"], "ask");
    assert_eq!(a.iter().find(|x| x["id"] == "destructive").unwrap()["level"], "blocked");
    assert_eq!(a.iter().find(|x| x["id"] == "payments").unwrap()["principle"], "Every payment waits");
    assert_eq!(a.iter().find(|x| x["id"] == "delete_to_bin").unwrap()["principle"], "Deletions go to the Bin");
}

// ------------------------------------------------------------------ audit

#[test]
fn audit_appends_reads_newest_first_and_rotates() {
    let dir = std::env::temp_dir().join(format!("lens-audit-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    let p = dir.join("audit.jsonl");
    for i in 0..5 {
        audit::append(&p, &AuditEntry::new(i, "Claude Desktop", "lens_set", &format!("change {}", i), "ran", Some(format!("undo-{}", i))));
    }
    std::fs::OpenOptions::new().append(true).open(&p).map(|mut f| std::io::Write::write_all(&mut f, b"garbage\n")).unwrap().unwrap();
    let r = audit::read(&p, 3);
    assert_eq!(r.len(), 3);
    assert_eq!(r[0].summary, "change 4");
    assert_eq!(r[0].undo_id.as_deref(), Some("undo-4"));
    std::fs::write(&p, vec![b'x'; (audit::MAX_BYTES + 10) as usize]).unwrap();
    audit::append(&p, &AuditEntry::new(9, "a\u{7}b", "t", "s", "ran", None));
    assert!(dir.join("audit.1.jsonl").exists());
    let r = audit::read(&p, 10);
    assert_eq!(r.len(), 1);
    assert_eq!(r[0].client, "ab", "control characters stripped");
    let _ = std::fs::remove_dir_all(&dir);
}

// ------------------------------------------------------------------ tools / MCP

#[test]
fn mcp_tool_list_snapshot() {
    let names: Vec<String> = tools::mcp_tool_defs().iter().map(|d| d["name"].as_str().unwrap().to_string()).collect();
    let mut want = vec![
        "lens_list_settings", "lens_get", "lens_set", "lens_windows", "lens_window_action", "lens_app", "lens_shelf",
        "lens_apply_preset", "lens_undo", "lens_snapshot_save", "lens_snapshot_restore", "lens_browser_tabs",
        "lens_browser_read", "lens_browser_screenshot", "lens_browser_transcript", "lens_browser_navigate", "lens_browser_act",
        "lens_browser_reload", "lens_browser_console", "lens_browser_split",
    ];
    if crate::pc::available() {
        want.extend(["lens_pc_look", "lens_pc_do", "lens_pc_show"]);
    }
    // The pet tools only while Pets are offered (pets::available, docs/plans/pets.md "Release gate").
    if crate::pets::available() {
        want.extend(["lens_pet_list", "lens_pet_create", "lens_pet_set_level", "lens_pet_say", "lens_pet_listen", "lens_pet_status", "lens_pet_release", "lens_pet_capabilities", "lens_pet_get", "lens_pet_validate", "lens_pet_do"]);
    }
    want.extend(["lens_studio_open", "lens_studio_draft", "lens_studio_propose"]);
    assert_eq!(names, want);
    for d in tools::mcp_tool_defs() {
        assert_eq!(d["inputSchema"]["type"], "object");
        assert_eq!(d["annotations"]["destructiveHint"], false);
        assert!(d["description"].as_str().unwrap().len() > 30);
    }
    let r: Vec<String> = super::lens::resources().iter().map(|x| x["uri"].as_str().unwrap().to_string()).collect();
    let mut want = vec!["lens://settings/catalogue", "lens://theme/current", "lens://shelf/items"];
    if crate::pets::available() {
        want.push("lens://pet/spec");
    }
    assert_eq!(r, want);
}

/// Pets are hidden until they ship: AI apps and Lens Magic can't see or call the pet tools, and the
/// pet settings stay out of Lens Control (docs/plans/pets.md, "Release gate").
#[test]
fn pets_stay_hidden_until_they_ship() {
    if crate::pets::available() {
        return; // a LENS_PETS=1 build
    }
    assert!(tools::shown().all(|t| !tools::is_pet_tool(t.name)));
    assert!(tools::TOOLS.iter().any(|t| tools::is_pet_tool(t.name)), "the pet tools are still built");
    for name in ["lens_pet_list", "lens_pet_create", "lens_pet_set_level", "lens_pet_say", "lens_pet_listen", "lens_pet_do", "lens_pet_status", "lens_pet_release", "lens_pet_capabilities", "lens_pet_get", "lens_pet_validate"] {
        assert_eq!(tools::parse(name, &json!({})).err().as_deref(), Some(crate::pets::HIDDEN), "{name}");
    }
    assert!(super::lens::shown_entries(catalogue::build(&super::lens::default_stores())).iter().all(|e| !e.path.starts_with("pet.")));
    assert!(!crate::ai::feature_map_text().contains("Desktop pet"));
}

#[test]
fn parse_accepts_good_calls() {
    assert!(matches!(tools::parse("lens_get", &json!({ "paths": ["dock"] })), Ok(Call::Get { .. })));
    assert!(matches!(tools::parse("lens_set", &json!({ "path": "dock.style", "value": "slim" })), Ok(Call::Set { .. })));
    assert!(matches!(tools::parse("lens_window_action", &json!({ "hwnd": 5, "action": "snap", "slot": "left" })), Ok(Call::Window { .. })));
    assert!(matches!(tools::parse("lens_window_action", &json!({ "hwnd": 5, "action": "minimise" })), Ok(Call::Window { action: WinAction::Minimize, .. })));
    assert!(matches!(tools::parse("lens_shelf", &json!({ "action": "add", "text": "hi", "url": "javascript:alert(1)" })), Ok(Call::Shelf(ShelfAction::Add { url: None, .. }))));
    assert!(matches!(tools::parse("lens_undo", &Value::Null), Ok(Call::Undo(None))));
    assert!(tools::parse("lens_app", &json!({ "name": "C:\\Windows\\cmd.exe" })).is_err());
    assert!(tools::parse("lens_window_action", &json!({ "hwnd": 5, "action": "move", "x": 0, "y": 0, "width": 10, "height": 10 })).is_err());
    assert!(tools::parse("lens_snapshot_save", &json!({ "name": "../../evil" })).is_err());
    assert!(tools::parse("lens_rm_rf", &json!({})).is_err());
    assert!(!tools::describe("lens_set", &json!({ "changes": { "dock.style": "slim" } })).is_empty());
}

/// Malformed arguments never panic: every input is either parsed or rejected with a message.
#[test]
fn fuzz_malformed_arguments_never_panic() {
    let mut seed: u64 = 0x5eed_1e75;
    let mut next = || {
        seed = seed.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
        seed >> 33
    };
    let atoms = [
        json!(null), json!(true), json!(-1), json!(0), json!(1e300), json!(i64::MAX), json!(""), json!("dock.style"),
        json!("x".repeat(5000)), json!("\u{0}\u{7}"), json!([]), json!([1, "a", null]), json!({}), json!({ "a": { "b": [] } }),
        json!("../.."), json!("slim"), json!(1.5), json!("#zzzzzz"),
    ];
    let keys = ["paths", "path", "value", "changes", "hwnd", "action", "slot", "x", "y", "width", "height", "target", "name", "id", "text", "ids", "query", "limit"];
    let e = engine();
    let d = Fake::new("fuzz");
    for _ in 0..4000 {
        let tool = tools::TOOLS[(next() as usize) % tools::TOOLS.len()].name;
        let mut m = Map::new();
        for _ in 0..(next() % 5) {
            let k = keys[(next() as usize) % keys.len()];
            let v = atoms[(next() as usize) % atoms.len()].clone();
            m.insert(k.to_string(), v);
        }
        let args = if next() % 9 == 0 { atoms[(next() as usize) % atoms.len()].clone() } else { Value::Object(m) };
        if let Ok(call) = tools::parse(tool, &args) {
            let _ = tools::assess(&e, &d, "fuzzer", &call);
            let _ = tools::describe(tool, &args);
        }
        let _ = crate::ai::tools::validate(tool, &args);
    }
    let _ = std::fs::remove_dir_all(&d.dir);
}

/// src/control/catalogue.json is generated from the catalogue. Regenerate with
/// `LENS_WRITE_CATALOGUE=1 cargo test --lib export_catalogue` (or `bun run gen:catalogue`).
#[test]
fn export_catalogue() {
    let e = engine();
    let doc = catalogue::export_json(&e.entries);
    let text = serde_json::to_string_pretty(&doc).unwrap() + "\n";
    let path = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../src/control/catalogue.json");
    if std::env::var("LENS_WRITE_CATALOGUE").is_ok() {
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(&path, &text).unwrap();
        return;
    }
    let committed = std::fs::read_to_string(&path).unwrap_or_default().replace("\r\n", "\n");
    if committed != text {
        // Printed so a CI log alone is enough to refresh the file.
        println!("CATALOGUE-BEGIN\n{}CATALOGUE-END", text);
        panic!("src/control/catalogue.json is stale: run `bun run gen:catalogue`");
    }
}

#[test]
fn entries_are_serializable_for_the_ui() {
    let e = engine();
    let one: &Entry = e.entry("dock.style").unwrap();
    let v = serde_json::to_value(one).unwrap();
    assert_eq!(v["capability"], "change_look");
    assert_eq!(v["risk"], "low");
    assert_eq!(v["schema"]["enum"][0], "floating");
}

// ------------------------------------------------------------------ Lens Browser, trusts, memory

use super::browser::{self as br, BrowserCall, PageAct};
use super::grants::{is_bank_site, site_of, MemoryPolicy, TrustSpan};

/// A desktop with a browser: one tab whose address and Space the test chooses.
struct WithBrowser {
    inner: Fake,
    url: String,
    space: Option<String>,
    available: bool,
}

impl Stores for WithBrowser {
    fn read(&self, s: &str) -> Result<Value, String> {
        self.inner.read(s)
    }
    fn write(&self, s: &str, v: Value) -> Result<(), String> {
        self.inner.write(s, v)
    }
}

impl Desktop for WithBrowser {
    fn as_stores(&self) -> &dyn Stores {
        self
    }
    fn windows(&self) -> Vec<WinInfo> {
        self.inner.windows()
    }
    fn monitors(&self) -> Value {
        self.inner.monitors()
    }
    fn window_rect(&self, h: i64) -> Option<[i32; 4]> {
        self.inner.window_rect(h)
    }
    fn window_workspace(&self, h: i64) -> Option<usize> {
        self.inner.window_workspace(h)
    }
    fn is_pinned(&self, h: i64) -> bool {
        self.inner.is_pinned(h)
    }
    fn window_do(&self, h: i64, a: &WinAction) -> Result<String, String> {
        self.inner.window_do(h, a)
    }
    fn shelf(&self, a: &ShelfAction) -> Result<Value, String> {
        self.inner.shelf(a)
    }
    fn app(&self, l: bool, n: &str) -> Result<String, String> {
        self.inner.app(l, n)
    }
    fn snapshots_dir(&self) -> PathBuf {
        self.inner.snapshots_dir()
    }
    fn now_ms(&self) -> u64 {
        self.inner.now_ms()
    }
    fn browser(&self, call: &BrowserCall) -> Result<Value, String> {
        if !self.available {
            return Err(br::NO_BROWSER.into());
        }
        Ok(match call {
            BrowserCall::Tabs => json!({ "tabs": [
                { "id": "t1", "url": "https://news.example/story", "space": "Work" },
                { "id": "t2", "url": "https://mybank.example/accounts", "space": "Work" },
                { "id": "t3", "url": "https://diary.example", "space": "Private" }
            ] }),
            BrowserCall::Read { .. } => json!("# Story\nBody text."),
            BrowserCall::Transcript { .. } => json!("[00:01] hello"),
            BrowserCall::Console { .. } => json!("Console of https://news.example/story: 0 line(s) shown"),
            BrowserCall::Reload { .. } => json!({ "reloaded": "t1", "url": self.url, "hard": false, "loaded": true }),
            BrowserCall::Split { .. } => json!({ "opened": "http://localhost:5173/", "tab": "t9", "beside": "t1" }),
            _ => json!("done"),
        })
    }
    fn browser_tab(&self, _tab: Option<&str>) -> Option<(String, Option<String>)> {
        Some((self.url.clone(), self.space.clone()))
    }
}

fn wb(url: &str, space: Option<&str>, available: bool) -> WithBrowser {
    WithBrowser { inner: Fake::new("br"), url: url.into(), space: space.map(str::to_string), available }
}

fn bcall(tool: &str, args: Value) -> Call {
    tools::parse(tool, &args).unwrap_or_else(|e| panic!("{}: {}", tool, e))
}

#[test]
fn browser_parsing_and_needs() {
    assert!(matches!(bcall("lens_browser_read", json!({})), Call::Browser(BrowserCall::Read { .. })));
    assert!(tools::parse("lens_browser_read", &json!({ "mode": "raw" })).is_err());
    assert!(matches!(bcall("lens_browser_read", json!({ "mode": "compact" })), Call::Browser(BrowserCall::Read { ref mode, .. }) if mode == "compact"));
    assert!(matches!(bcall("lens_browser_screenshot", json!({})), Call::Browser(BrowserCall::Screenshot { tab: None })));
    assert_eq!(br::needs(&BrowserCall::Screenshot { tab: None }, Some("https://news.example/a")).risk, Risk::Low);
    assert!(tools::parse("lens_browser_navigate", &json!({ "input": "javascript:alert(1)" })).is_err());
    assert!(tools::parse("lens_browser_navigate", &json!({ "input": "file:///c:/x" })).is_err());
    assert!(tools::parse("lens_browser_act", &json!({ "element": 0, "action": "click" })).is_err());
    let card = br::needs(&BrowserCall::Act { tab: None, element: 3, act: PageAct::Type("4111 1111 1111 1111".into()) }, Some("https://shop.example/form"));
    assert_eq!(card.risk, Risk::Blocked, "card numbers are never typed");
    let login = br::needs(&BrowserCall::Act { tab: None, element: 3, act: PageAct::Click }, Some("https://accounts.example/signin"));
    assert_eq!(login.risk, Risk::Blocked);
    let pay = br::needs(&BrowserCall::Act { tab: None, element: 3, act: PageAct::Click }, Some("https://shop.example/checkout/pay"));
    assert_eq!(pay.risk, Risk::Blocked);
    let submit = br::needs(&BrowserCall::Act { tab: None, element: 3, act: PageAct::Submit }, Some("https://reserve.example/book"));
    assert_eq!(submit.risk, Risk::Confirm, "committing always asks");
    assert!(submit.similar.is_none(), "no 'approve similar' for submits");
    let fill = br::needs(&BrowserCall::Act { tab: None, element: 3, act: PageAct::Type("Sam".into()) }, Some("https://www.reserve.example/book"));
    assert_eq!(fill.similar.unwrap()["label"], "fill fields on reserve.example");
    assert!(br::looks_like_card("5500-0000-0000-0004"));
    assert!(!br::looks_like_card("Table for 4 at 8"));
}

#[test]
fn build_loop_tools_parse_gate_and_describe() {
    // Reload: the active tab unless one is named; hard skips the cache.
    assert!(matches!(bcall("lens_browser_reload", json!({})), Call::Browser(BrowserCall::Reload { tab: None, hard: false })));
    assert!(matches!(bcall("lens_browser_reload", json!({ "tab": "t2", "hard": true })), Call::Browser(BrowserCall::Reload { tab: Some(ref t), hard: true }) if t == "t2"));
    let reload = br::needs(&BrowserCall::Reload { tab: None, hard: true }, Some("http://localhost:5173/"));
    assert_eq!((reload.capability, reload.risk, reload.reversible), (Capability::Browse, Risk::Low, true));
    assert!(reload.summary.contains("without the cache"), "{}", reload.summary);
    // Console: a read, 50 lines by default, 1-200, all or errors.
    assert!(matches!(bcall("lens_browser_console", json!({})), Call::Browser(BrowserCall::Console { limit: 50, errors_only: false, .. })));
    assert!(matches!(bcall("lens_browser_console", json!({ "limit": 200, "level": "errors" })), Call::Browser(BrowserCall::Console { limit: 200, errors_only: true, .. })));
    for bad in [json!({ "limit": 0 }), json!({ "limit": 201 }), json!({ "limit": "ten" }), json!({ "level": "warn" })] {
        assert!(tools::parse("lens_browser_console", &bad).is_err(), "{bad}");
    }
    let console = br::needs(&BrowserCall::Console { tab: None, limit: 50, errors_only: false }, Some("https://news.example/a"));
    assert_eq!((console.capability, console.risk), (Capability::ReadPages, Risk::Low));
    // Split: the same address rules as lens_browser_navigate.
    assert!(matches!(bcall("lens_browser_split", json!({ "input": "http://localhost:3000" })), Call::Browser(BrowserCall::Split { tab: None, ref input }) if input == "http://localhost:3000"));
    for bad in ["file:///c:/site/index.html", "javascript:alert(1)", "data:text/html,hi", "about:blank", "edge://settings"] {
        assert!(tools::parse("lens_browser_split", &json!({ "input": bad })).is_err(), "{bad}");
    }
    assert!(tools::parse("lens_browser_split", &json!({})).is_err());
    let split = br::needs(&BrowserCall::Split { tab: None, input: "news.example".into() }, None);
    assert_eq!((split.capability, split.risk, split.reversible), (Capability::Browse, Risk::Low, true));
    // Reads are read-only for MCP; the two that change the browser are not (and never destructive).
    for (name, read_only) in [("lens_browser_console", true), ("lens_browser_reload", false), ("lens_browser_split", false)] {
        let d = tools::mcp_tool_defs().into_iter().find(|d| d["name"] == name).unwrap();
        assert_eq!(d["annotations"]["readOnlyHint"], read_only, "{name}");
        assert_eq!(d["annotations"]["destructiveHint"], false, "{name}");
        assert_eq!(tools::internal_risk(name), Some(if read_only { Risk::Low } else { Risk::Confirm }));
    }
    assert_eq!(tools::describe("lens_browser_split", &json!({ "input": "localhost:5173" })), "Open localhost:5173 beside the page");
}

#[test]
fn console_text_is_bounded_and_keeps_the_newest_lines() {
    let data = json!({ "url": "http://localhost:5173/", "dropped": 3, "lines": [
        { "level": "log", "text": "ready", "at": 0.12, "source": "" },
        { "level": "warn", "text": "slow image", "at": 0.5, "source": "" },
        { "level": "error", "text": "Uncaught TypeError: x is not a function\n    at app.js:12:5", "at": 1.25, "source": "http://localhost:5173/app.js:12:5" },
        { "level": "<script>", "text": "odd\u{7}level", "at": -4.0 }
    ] });
    let t = br::console_text(&data);
    assert!(t.starts_with("Console of http://localhost:5173/: 4 line(s) shown, 1 error(s), 1 warning(s)"), "{t}");
    assert!(t.contains("3 older line(s) were let go"));
    assert!(t.contains("[error +1.25s] Uncaught TypeError: x is not a function\n    at app.js:12:5 (http://localhost:5173/app.js:12:5)"), "{t}");
    assert!(t.contains("[log +0.00s] oddlevel"), "unknown levels read as log, control characters go: {t}");
    assert!(br::console_text(&json!({ "url": "https://a.example/", "lines": [] })).ends_with("Nothing logged since the page loaded."));
    assert!(br::console_text(&json!(null)).contains("0 line(s)"));
    // 200 lines of 1,000 characters each: cut to the cap, newest kept.
    let many: Vec<Value> = (0..200).map(|i| json!({ "level": "log", "text": format!("{:04}{}", i, "x".repeat(996)), "at": i })).collect();
    let big = br::console_text(&json!({ "url": "https://a.example/", "lines": many }));
    assert!(big.chars().count() < br::CONSOLE_TEXT_MAX + 400, "{}", big.chars().count());
    assert!(big.contains("(older lines cut)") && big.contains("0199x") && !big.contains("] 0000x"));
}

#[test]
fn build_loop_console_is_private_on_banks_like_a_read() {
    let e = engine();
    let console = bcall("lens_browser_console", json!({}));
    let bank = wb("https://www.mybank.example/accounts", None, true);
    assert_eq!(tools::execute(&e, &bank, "claude-code", &console).unwrap().structured.unwrap()["access"], "none");
    let ok = wb("https://news.example/story", Some("Work"), true);
    let r = tools::execute(&e, &ok, "claude-code", &console).unwrap();
    assert_eq!(r.structured.unwrap()["source"], "https://news.example/story");
    let reload = tools::execute(&e, &ok, "claude-code", &bcall("lens_browser_reload", json!({}))).unwrap();
    let r = reload.structured.unwrap();
    assert_eq!(r["result"]["url"], "https://news.example/story");
    assert_eq!(r["source"], "https://news.example/story");
}

#[test]
fn build_loop_reload_and_split_keep_hidden_tabs_hidden() {
    let e = engine();
    let reload = bcall("lens_browser_reload", json!({}));
    let split = bcall("lens_browser_split", json!({ "input": "http://localhost:5173" }));
    for tab in [wb("https://www.mybank.example/accounts", None, true), wb("https://diary.example", Some("Private"), true)] {
        // Reload still runs, but its answer doesn't say where the tab is.
        let o = tools::execute(&e, &tab, "claude-code", &reload).unwrap();
        let s = o.structured.unwrap();
        assert_eq!(s["result"]["reloaded"], "t1");
        assert!(s["result"].get("url").is_none(), "{s}");
        assert!(s["source"].is_null(), "{s}");
        assert!(!o.text.contains("mybank") && !o.text.contains("diary"), "{}", o.text);
        // Split refuses: an agent's page never opens beside a bank or a private Space's tab.
        let o = tools::execute(&e, &tab, "claude-code", &split).unwrap();
        assert_eq!(o.structured.as_ref().unwrap()["access"], "none");
        assert!(o.text.starts_with("I can't access that."), "{}", o.text);
    }
    // Lens's own assistant isn't an outside AI app: it keeps the address.
    let private = wb("https://diary.example", Some("Private"), true);
    let own = tools::execute(&e, &private, "internal", &reload).unwrap().structured.unwrap();
    assert_eq!(own["result"]["url"], "https://diary.example");
    let ok = wb("https://news.example/story", Some("Work"), true);
    let s = tools::execute(&e, &ok, "claude-code", &split).unwrap().structured.unwrap();
    assert_eq!(s["result"]["tab"], "t9");
}

#[test]
fn honest_no_access_for_banks_private_spaces_and_missing_browser() {
    let e = engine();
    let read = bcall("lens_browser_read", json!({}));
    let bank = wb("https://www.mybank.example/accounts", None, true);
    let o = tools::execute(&e, &bank, "Claude Desktop", &read).unwrap();
    assert!(o.text.starts_with("I can't access that."), "{}", o.text);
    assert_eq!(o.structured.as_ref().unwrap()["access"], "none");
    assert!(o.structured.as_ref().unwrap()["source"].is_null(), "no source badge");
    let private = wb("https://diary.example", Some("Private"), true);
    assert_eq!(tools::execute(&e, &private, "claude-code", &read).unwrap().structured.unwrap()["access"], "none");
    let internal = tools::execute(&e, &private, "internal", &read).unwrap();
    assert_eq!(internal.structured.unwrap()["source"], "https://diary.example", "Lens's own assistant may read with a source");
    let missing = wb("https://news.example", None, false);
    let m = tools::execute(&e, &missing, "Claude Desktop", &read).unwrap();
    assert!(m.text.contains("Lens Browser isn't running"));
    let ok = wb("https://news.example/story", Some("Work"), true);
    let r = tools::execute(&e, &ok, "Claude Desktop", &read).unwrap();
    assert_eq!(r.structured.unwrap()["source"], "https://news.example/story");
    let tabs = tools::execute(&e, &ok, "Claude Desktop", &bcall("lens_browser_tabs", json!({}))).unwrap();
    let list = tabs.structured.unwrap()["result"]["tabs"].as_array().unwrap().clone();
    assert_eq!(list.len(), 1, "bank and private tabs are left out for AI apps");
    let blocked = bcall("lens_browser_act", json!({ "element": 2, "action": "type", "text": "4111111111111111" }));
    assert!(tools::execute(&e, &ok, "internal", &blocked).is_err());
    // A picture of a banking page is as private as its text.
    let shot = bcall("lens_browser_screenshot", json!({}));
    assert_eq!(tools::execute(&e, &bank, "cli: Claude Code · wt-1", &shot).unwrap().structured.unwrap()["access"], "none");
}

#[test]
fn site_trusts_batch_approvals_and_expiry() {
    let mut g = Grants::default();
    let c = "Claude Desktop";
    let now = 1_000_000;
    assert_eq!(g.decide_at(c, &[Capability::TypeText], Risk::Low, Some("reserve.example"), now), Decision::Ask);
    let t = g.trust(c, Capability::TypeText, "https://www.reserve.example/book", "fill fields on reserve.example", TrustSpan::Run, now).unwrap();
    assert_eq!(t.site, "reserve.example");
    assert_eq!(g.decide_at(c, &[Capability::TypeText], Risk::Low, Some("reserve.example"), now), Decision::Run);
    assert_eq!(g.decide_at(c, &[Capability::TypeText], Risk::Low, Some("book.reserve.example"), now), Decision::Run, "subdomains match");
    assert_eq!(g.decide_at(c, &[Capability::TypeText], Risk::Low, Some("other.example"), now), Decision::Ask, "only that site");
    assert_eq!(g.decide_at(c, &[Capability::TypeText], Risk::Confirm, Some("reserve.example"), now), Decision::Ask, "submits still ask");
    assert_eq!(g.decide_at("claude-code", &[Capability::TypeText], Risk::Low, Some("reserve.example"), now), Decision::Ask, "per client");
    assert!(g.trust(c, Capability::SendMessages, "chat.example", "x", TrustSpan::Always, now).is_err());
    assert!(g.trust(c, Capability::Payments, "shop.example", "x", TrustSpan::Run, now).is_err());
    assert!(g.trust(c, Capability::DeleteToBin, "mail.example", "x", TrustSpan::Day, now).is_err());
    let day = g.trust(c, Capability::Browse, "", "open pages", TrustSpan::Day, now).unwrap();
    assert_eq!(g.decide_at(c, &[Capability::Browse], Risk::Low, None, now + 1000), Decision::Run);
    assert_eq!(g.decide_at(c, &[Capability::Browse], Risk::Low, None, now + 25 * 3600 * 1000), Decision::Ask, "1-day trust expires");
    assert!(g.revoke_trust(&t.id));
    assert_eq!(g.decide_at(c, &[Capability::TypeText], Risk::Low, Some("reserve.example"), now), Decision::Ask);
    assert!(!g.revoke_trust("nope"));
    let dir = std::env::temp_dir().join(format!("lens-trust-{}", std::process::id()));
    let p = dir.join("grants.json");
    g.save(&p).unwrap();
    let back = Grants::load(&p);
    assert_eq!(back.trusts.len(), 1, "day trust saved, run trust not");
    assert_eq!(back.trusts[0].id, day.id);
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn memory_policy_never_remember_banks_private_spaces() {
    let mut m = MemoryPolicy::default();
    assert!(m.exclude_banks && m.exclude_private_spaces);
    assert!(is_bank_site("online.examplebank.com"));
    assert!(is_bank_site("https://www.paypal.com/x"));
    assert!(!is_bank_site("news.example"));
    assert!(!m.may_remember("https://mybank.example", None));
    assert!(!m.may_remember("https://notes.example", Some("Private")));
    assert!(m.may_remember("https://notes.example", Some("Work")));
    m.never_remember.push("health.example".into());
    assert!(!m.may_remember("https://portal.health.example/results", None));
    assert!(m.may_share("https://portal.health.example/results", None).is_ok(), "never-remember is about storage");
    m.private_spaces.push("Gifts".into());
    assert!(m.may_share("https://x.example", Some("gifts")).is_err());
    m.exclude_banks = false;
    assert!(m.may_remember("https://mybank.example", None));
    assert_eq!(site_of("HTTPS://user@WWW.Reserve.Example:8443/a?b#c"), "reserve.example");
}

/// `lens::run_internal` treats an "ask" gate as approved, because the in-app assistant's tool
/// proposal was the approval. That is only true while every tool that changes something is
/// "confirm" for the assistant. The two exceptions are deliberate: adding a note to the Shelf and
/// saving a named look change nothing on the desktop.
#[test]
fn every_mutating_lens_tool_needs_confirmation_in_app() {
    const LOW_ON_PURPOSE: &[&str] = &["lens_shelf", "lens_snapshot_save"];
    for t in tools::TOOLS {
        let risk = tools::internal_risk(t.name).expect("every tool has a risk");
        if t.read_only {
            assert_eq!(risk, Risk::Low, "{} is read-only", t.name);
        } else if LOW_ON_PURPOSE.contains(&t.name) {
            assert_eq!(risk, Risk::Low, "{} is a documented exception", t.name);
        } else {
            assert_eq!(risk, Risk::Confirm, "{} changes something, so the assistant must ask", t.name);
        }
    }
    for name in LOW_ON_PURPOSE {
        assert!(tools::spec(name).is_some(), "{name} no longer exists: drop it from the exceptions");
    }
}

/// Lens Studio (docs/plans/lens-studio.md): an app opens it, reads the draft and suggests changes;
/// a suggestion only carries look settings with allowed values (never custom CSS), and nothing
/// reaches the desktop through these tools.
#[test]
fn studio_tools_suggest_and_never_apply() {
    assert!(matches!(tools::parse("lens_studio_open", &Value::Null), Ok(Call::StudioOpen(None))));
    assert!(matches!(tools::parse("lens_studio_open", &json!({ "part": "Dock" })), Ok(Call::StudioOpen(Some("dock")))));
    assert!(tools::parse("lens_studio_open", &json!({ "part": "kernel" })).is_err());
    assert!(matches!(tools::parse("lens_studio_draft", &json!({})), Ok(Call::StudioDraft)));
    assert!(tools::parse("lens_studio_propose", &json!({})).is_err());
    assert!(tools::parse("lens_studio_propose", &json!({ "changes": {} })).is_err());
    assert!(tools::parse("lens_studio_propose", &json!({ "changes": { "chat.bubbles": { "x": 1 } } })).is_err());
    assert!(tools::parse("lens_studio_propose", &json!({ "changes": { "chat.no-dash": "x" } })).is_err());
    assert!(tools::parse("lens_studio_propose", &json!({ "changes": { "../etc": 1 } })).is_err());
    let many: Map<String, Value> = (0..101).map(|i| (format!("chat.k{i}"), json!(true))).collect();
    assert!(tools::parse("lens_studio_propose", &json!({ "changes": many })).is_err());

    let e = engine();
    let d = Fake::new("studio");
    let call = tools::parse("lens_studio_propose", &json!({ "changes": { "dock.position": "left", "theme.customAccent": "#F97316", "chat.bubbles": "soft" }, "note": "Warm" })).unwrap();
    let a = tools::assess(&e, &d, "Claude Desktop", &call).unwrap();
    assert_eq!(a.capabilities, vec![Capability::ChangeLook]);
    assert_eq!(a.risk, Risk::Low);
    assert_eq!(a.preview["details"][0]["value"], "Warm");
    for bad in [json!({ "theme.customCss": "body{}" }), json!({ "dock.position": "sideways" }), json!({ "hotCorners.enabled": true }), json!({ "nope.nothing": 1 })] {
        let c = tools::parse("lens_studio_propose", &json!({ "changes": bad })).unwrap();
        assert!(tools::assess(&e, &d, "Claude Desktop", &c).is_err(), "{bad}");
        assert!(tools::execute(&e, &d, "Claude Desktop", &c).is_err(), "{bad}");
    }
    // Without the Lens app there is no Studio; the settings are untouched either way.
    let before = e.get(&d, &["dock.position".to_string()]).unwrap();
    assert!(tools::execute(&e, &d, "Claude Desktop", &call).is_err());
    assert_eq!(e.get(&d, &["dock.position".to_string()]).unwrap(), before);
    assert_eq!(tools::describe("lens_studio_open", &json!({ "part": "chat" })), "Open Lens Studio on chat");
    assert_eq!(super::safety::facts(&call, None).action, "settings_write");
    assert!(tools::internal_risk("lens_studio_propose") == Some(Risk::Confirm));
}

#[test]
fn pet_tools_parse_and_never_replace_the_adopted_pet() {
    let spec = json!({ "v": 1, "name": "Dusk", "body": "moth", "size": 32, "colors": { "body": "#c9b8e8", "accent": "#2f8f8a" }, "seed": 1 });
    assert!(matches!(tools::parse_any("lens_pet_list", &Value::Null), Ok(Call::PetList)));
    assert!(matches!(tools::parse_any("lens_pet_create", &json!({ "spec": spec })), Ok(Call::PetCreate(_))));
    assert!(tools::parse_any("lens_pet_create", &json!({ "spec": "a moth" })).is_err());
    assert!(tools::parse_any("lens_pet_create", &json!({})).is_err());
    match tools::parse_any("lens_pet_set_level", &json!({ "level": "Lively" })) {
        Ok(Call::Set { changes }) => assert_eq!(changes["pet.level"], "lively"),
        other => panic!("{other:?}"),
    }
    assert!(tools::parse_any("lens_pet_set_level", &json!({ "level": "extreme" })).is_err());
    // Setting the level goes through the catalogue (one approval, one undo); the adopted pet can't
    // be changed by an AI app at all.
    let e = engine();
    assert_eq!(e.entry("pet.level").unwrap().risk, Risk::Low);
    assert_eq!(e.entry("pet.active").unwrap().risk, Risk::Blocked);
    assert_eq!(tools::spec("lens_pet_list").map(|t| t.read_only), Some(true));
}

#[test]
fn pet_chat_tools_parse_clean_and_cap() {
    match tools::parse_any("lens_pet_say", &json!({ "text": "  Tests pass.\u{7} Open the PR?  " })) {
        Ok(Call::PetSay(t)) => assert_eq!(t, "Tests pass.  Open the PR?"),
        other => panic!("{other:?}"),
    }
    assert!(tools::parse_any("lens_pet_say", &json!({ "text": "   " })).is_err());
    assert!(tools::parse_any("lens_pet_say", &json!({})).is_err());
    match tools::parse_any("lens_pet_listen", &json!({ "wait": 90 })) {
        Ok(Call::PetListen(d)) => assert_eq!(d, std::time::Duration::from_secs(crate::pets::chat::MAX_WAIT_S)),
        other => panic!("{other:?}"),
    }
    assert!(matches!(tools::parse_any("lens_pet_listen", &Value::Null), Ok(Call::PetListen(d)) if d.is_zero()));
    // Talking through the pet changes nothing on the PC: both are reads for the grants.
    assert_eq!(tools::spec("lens_pet_say").map(|t| t.read_only), Some(true));
    assert_eq!(tools::spec("lens_pet_listen").map(|t| t.read_only), Some(true));
}

#[test]
fn pet_status_takes_a_known_state_and_a_few_safe_words() {
    match tools::parse_any("lens_pet_status", &json!({ "state": " Editing ", "detail": "Fixing C:\\Users\\you\\secret.txt in the tests", "progress": 0.4 })) {
        Ok(Call::PetStatus { state, detail, progress }) => {
            assert_eq!(state, "editing");
            assert!(!detail.contains('\\') && !detail.contains("secret.txt"), "paths never reach the pet: {detail}");
            assert!(detail.chars().count() <= crate::pets::agents::MAX_DETAIL);
            assert_eq!(progress, Some(0.4));
        }
        _ => panic!("expected PetStatus"),
    }
    assert!(tools::parse_any("lens_pet_status", &json!({ "state": "dancing" })).is_err());
    assert!(tools::parse_any("lens_pet_status", &json!({})).is_err());
    assert!(matches!(tools::parse_any("lens_pet_release", &Value::Null), Ok(Call::PetRelease)));
    assert!(matches!(tools::parse_any("lens_pet_capabilities", &Value::Null), Ok(Call::PetCapabilities)));
    assert!(matches!(tools::parse_any("lens_pet_get", &json!({ "id": "sleepy-moth" })), Ok(Call::PetGet(id)) if id == "sleepy-moth"));
    assert!(tools::parse_any("lens_pet_get", &json!({ "id": "../../evil" })).map(|c| matches!(c, Call::PetGet(id) if !id.contains('.') && !id.contains('/'))).unwrap_or(true));
    assert!(tools::parse_any("lens_pet_validate", &json!({})).is_err());
    for name in ["lens_pet_status", "lens_pet_release", "lens_pet_capabilities", "lens_pet_get", "lens_pet_validate"] {
        assert_eq!(tools::spec(name).map(|t| t.read_only), Some(true), "{name}");
    }
    // Whether AI apps may show on the pet is the person's switch: no AI app can set it.
    let e = catalogue::build(&super::lens::default_stores()).into_iter().find(|e| e.path == "pet.agentPets").expect("pet.agentPets is in the catalogue");
    assert_eq!(e.risk, Risk::Blocked);
    assert_eq!(tools::spec_changes(&json!({ "name": "Dusk", "ears": "wings", "extra": 1 }), &json!({ "name": "Dusk", "ears": "none" })), vec!["ears: changed to \"none\"".to_string(), "extra: left out (Lens doesn't keep it)".to_string()]);
}

#[test]
fn pet_do_takes_only_known_moves() {
    match tools::parse_any("lens_pet_do", &json!({ "move": " Tuck " })) {
        Ok(Call::PetDo(m)) => assert_eq!(m, "tuck"),
        other => panic!("unexpected {other:?}"),
    }
    assert!(tools::parse_any("lens_pet_do", &json!({ "move": "rm -rf" })).is_err());
    assert!(tools::parse_any("lens_pet_do", &json!({})).is_err());
    assert_eq!(tools::spec("lens_pet_do").map(|t| t.read_only), Some(true));
}

/// Fast PC control (docs/plans/fast-pc-control.md) through Lens Control: one permission, trusted per
/// app, and never for a step that sends.
#[test]
fn using_an_app_asks_once_per_app_and_always_to_send() {
    use super::grants::{Decision, TrustSpan};
    let cap = Capability::UseApps;
    let mut g = Grants::default();
    let at = |g: &Grants, client: &str, risk, exe: &str| g.decide_at(client, &[cap], risk, Some(exe), 1_000);
    assert_eq!(at(&g, "Claude Desktop", Risk::Low, "notepad.exe"), Decision::Ask);
    g.trust("Claude Desktop", cap, "notepad.exe", "see and use Notepad", TrustSpan::Run, 900).unwrap();
    assert_eq!(at(&g, "Claude Desktop", Risk::Low, "notepad.exe"), Decision::Run);
    assert_eq!(at(&g, "Claude Desktop", Risk::Low, "winword.exe"), Decision::Ask);
    assert_eq!(at(&g, "Claude Desktop", Risk::Confirm, "notepad.exe"), Decision::Ask);
    assert!(matches!(at(&g, "Claude Desktop", Risk::Blocked, "notepad.exe"), Decision::Block(_)));
    assert!(g.trust("x (unverified)", cap, "notepad.exe", "", TrustSpan::Run, 900).is_err());

    let look = tools::parse_any("lens_pc_look", &json!({ "window": "notepad" })).unwrap();
    let act = tools::parse_any("lens_pc_do", &json!({ "window": "notepad", "steps": [{ "do": "click", "on": "Save" }] })).unwrap();
    assert!(super::safety::facts(&look, None).reads_untrusted.is_some());
    assert_eq!(super::safety::facts(&act, Some("notepad.exe")).url, None, "an exe is not an address");
    if !crate::pc::available() {
        // Hidden until it ships (docs/plans/fast-pc-control.md, "Release gate").
        assert!(tools::shown().all(|t| !crate::pc::is_tool(t.name)));
        for name in ["lens_pc_look", "lens_pc_do", "lens_pc_show"] {
            assert_eq!(tools::parse(name, &json!({})).err().as_deref(), Some(crate::pc::HIDDEN), "{name}");
        }
        assert!(!crate::ai::feature_map_text().contains("lens_pc_") && !crate::ai::feature_map_text().contains("uses your apps"));
        assert!(!crate::ai::system_prompt(true, "").contains("lens_pc_"));
        assert!(!crate::agent_cli::help().contains("lens computer look"));
    }
    // One undo entry for the batch, and none when nothing in it can go back.
    let (e, d) = (engine(), Fake::new("pc"));
    let fill = tools::parse_any("lens_pc_do", &json!({ "window": "notepad", "steps": [{ "do": "type", "on": "Note", "text": "hunter2" }, { "do": "click", "on": "Save" }] })).unwrap();
    let id = tools::execute(&e, &d, "Claude Desktop", &fill).unwrap().undo_id.unwrap();
    let rec = e.undo_target(Some(&id)).unwrap();
    assert_eq!((rec.foreign.as_ref().map(|f| f.id.as_str()), &rec.capabilities[..]), (Some("pc7"), &[cap][..]));
    assert!(!serde_json::to_string(&rec).unwrap().contains("hunter2"), "what was typed never reaches the undo list");
    assert!(tools::execute(&e, &d, "Claude Desktop", &act).unwrap().undo_id.is_none());

    assert_eq!(tools::internal_risk("lens_pc_look"), Some(Risk::Low));
    assert_eq!(tools::internal_risk("lens_pc_do"), Some(Risk::Confirm));

    // Showing a step presses nothing: it needs what reading the app needs, and it hands out what the window has.
    let show = tools::parse_any("lens_pc_show", &json!({ "window": "notepad", "on": "Save", "say": "Press Save." })).unwrap();
    let facts = super::safety::facts(&show, Some("notepad.exe"));
    assert_eq!((facts.action, facts.reads_untrusted.is_some(), tools::internal_risk("lens_pc_show")), ("read", true, Some(Risk::Low)));
}
