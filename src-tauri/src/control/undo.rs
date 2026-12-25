//! One Undo for Lens Magic, voice and AI apps (docs/plans/conduct-lens.md §4).
//!
//! Instead of a hand-written opposite for every tool, Lens looks at what a tool can touch (settings,
//! windows, the workspace, the tiling layout) before and after it runs, and keeps only what moved.
//! So a step has an Undo exactly when it changed something Lens can put back.
//!
//! Undo puts back a value only while it is still the one the step left behind: a later change, by
//! the person or anyone else, wins. A window is touched only if it is still the same window (same
//! handle, process and process start time).

use super::engine::{Change, Engine, UndoRecord};
use super::tools::{Desktop, WinAction};
use super::{Capability, Risk};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::BTreeMap;
use std::time::Duration;

/// Which process a window handle belonged to. A handle is reused after its window closes.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct Owner {
    pub pid: u32,
    /// When that process started (Windows' own clock units).
    pub started: u64,
}

/// Where a window is. `rect` is only known for a window that is neither minimised nor maximised.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Place {
    pub minimized: bool,
    pub maximized: bool,
    pub rect: Option<[i32; 4]>,
}

impl Place {
    /// The same place, give or take what Windows rounds off when it scales a window.
    pub fn same(&self, other: &Place) -> bool {
        self.minimized == other.minimized
            && self.maximized == other.maximized
            && match (self.rect, other.rect) {
                (Some(a), Some(b)) => a.iter().zip(b).all(|(x, y)| (*x as i64 - y as i64).abs() <= 2),
                (a, b) => a == b,
            }
    }
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct WindowState {
    pub place: Place,
    pub pinned: bool,
    pub workspace: Option<usize>,
}

/// One window a step changed.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct WindowBack {
    pub hwnd: i64,
    pub title: String,
    pub owner: Option<Owner>,
    pub before: WindowState,
    pub after: WindowState,
}

/// What a step moved on the desktop. Never written to disk: a handle means nothing after a restart.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct DeskBack {
    pub windows: Vec<WindowBack>,
    /// The workspace shown before and after.
    pub workspace: Option<(usize, usize)>,
    /// The automatic tiling layout before and after.
    pub layout: Option<(String, String)>,
}

impl DeskBack {
    pub fn is_empty(&self) -> bool {
        self.windows.is_empty() && self.workspace.is_none() && self.layout.is_none()
    }
}

/// An undo another part of Lens keeps for itself (fast PC control keeps typed text in memory only).
/// [`Desktop::undo_foreign`] hands it back by kind and id.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Foreign {
    pub kind: String,
    pub id: String,
}

// ---------------------------------------------------------------------------------------------
// What a tool can touch
// ---------------------------------------------------------------------------------------------

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Windows {
    None,
    /// The window the call names ("focused" when it names none).
    Named,
    All,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Watch {
    /// Catalogue paths; everything under them counts.
    pub settings: &'static [&'static str],
    pub windows: Windows,
    pub workspace: bool,
    pub layout: bool,
    /// How long the change may take to show (a page applies some of them).
    pub wait_ms: u64,
}

const NOTHING: Watch = Watch { settings: &[], windows: Windows::None, workspace: false, layout: false, wait_ms: 0 };
/// Everything a theme pack brings (src/themes/packs.ts applyThemePack).
pub const LOOK: &[&str] = &["theme", "dock", "topBar", "windowControls", "iconStyle", "folderStyle"];
/// A setting Windows takes at once.
const AT_ONCE_MS: u64 = 250;
/// A change a Lens page makes when it hears the event, or a window that glides into place.
pub const SOON_MS: u64 = 1_500;
const POLL_MS: u64 = 60;

/// What `tool` can change, or None when there is nothing to put back (opening and closing apps,
/// notes, timers, locking, web pages).
pub fn watch(tool: &str) -> Option<Watch> {
    let settings = |settings, wait_ms| Watch { settings, wait_ms, ..NOTHING };
    Some(match tool {
        "set_color_mode" | "set_theme_pack" => settings(LOOK, SOON_MS),
        "set_accent" => settings(&["theme"], SOON_MS),
        "set_dock_style" => settings(&["dock", "topBar"], SOON_MS),
        "next_wallpaper" | "set_wallpaper_scene" | "set_calm_mode" => settings(&["wallpaper"], SOON_MS),
        // Changing the volume can also unmute.
        "set_volume" | "set_mute" => settings(&["live.volume", "live.muted"], AT_ONCE_MS),
        "set_brightness" => settings(&["live.brightness"], AT_ONCE_MS),
        "set_night_light" => settings(&["live.nightLight", "live.nightLightWarmth"], AT_ONCE_MS),
        "set_dnd" => settings(&["live.dnd"], AT_ONCE_MS),
        // Focus mode is Do not disturb, switched by a Lens page.
        "set_focus_mode" => settings(&["live.dnd"], SOON_MS),
        "window_action" | "move_window" | "snap_window" => Watch { windows: Windows::Named, layout: tool == "snap_window", wait_ms: SOON_MS, ..NOTHING },
        "arrange_windows" => Watch { windows: Windows::All, layout: true, wait_ms: SOON_MS, ..NOTHING },
        "switch_workspace" => Watch { workspace: true, wait_ms: SOON_MS, ..NOTHING },
        _ => return None,
    })
}

// ---------------------------------------------------------------------------------------------
// Before and after
// ---------------------------------------------------------------------------------------------

/// What was there at one moment.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Seen {
    pub values: BTreeMap<String, Value>,
    pub windows: BTreeMap<i64, (String, Option<Owner>, WindowState)>,
    pub workspace: Option<usize>,
    pub layout: Option<String>,
}

fn window_state(d: &dyn Desktop, hwnd: i64, w: Option<&super::tools::WinInfo>) -> WindowState {
    // A window Lens put away with its workspace may be missing from the list: it is out of sight.
    let (minimized, maximized) = w.map(|w| (w.minimized, w.maximized)).unwrap_or((true, false));
    WindowState {
        place: Place { minimized, maximized, rect: if minimized || maximized { None } else { d.window_rect(hwnd) } },
        pinned: d.is_pinned(hwnd),
        workspace: d.window_workspace(hwnd),
    }
}

/// Looks at what `w` covers. `only` is the one window to look at for [`Windows::Named`].
pub fn look(engine: &Engine, d: &dyn Desktop, w: &Watch, only: Option<i64>) -> Seen {
    let mut seen = Seen::default();
    if !w.settings.is_empty() {
        let paths: Vec<String> = w.settings.iter().map(|s| s.to_string()).collect();
        if let Ok(v) = engine.get(d.as_stores(), &paths) {
            for (k, v) in v["values"].as_object().into_iter().flatten() {
                if engine.entry(k).is_some_and(|e| e.risk != Risk::Blocked) {
                    seen.values.insert(k.clone(), v.clone());
                }
            }
        }
    }
    if w.layout {
        seen.layout = d.tile_layout();
    }
    if w.workspace {
        seen.workspace = d.active_workspace();
    }
    // With automatic tiling on, the layout decides where windows go; it alone is put back.
    if w.windows != Windows::None && seen.layout.is_none() {
        let list = d.windows();
        let ids: Vec<i64> = match w.windows {
            Windows::All => list.iter().map(|x| x.hwnd).collect(),
            _ => only.into_iter().collect(),
        };
        for id in ids {
            let info = list.iter().find(|x| x.hwnd == id);
            let title = info.map(|i| crate::win_mcp::clean_text(&i.title, 60)).unwrap_or_default();
            seen.windows.insert(id, (title, d.window_owner(id), window_state(d, id, info)));
        }
    }
    seen
}

/// What is different in `after`. A window that opened or closed meanwhile is not a change to undo.
pub fn moved(engine: &Engine, before: &Seen, after: &Seen) -> (Vec<Change>, DeskBack) {
    let changes = before
        .values
        .iter()
        .filter_map(|(path, b)| {
            let a = after.values.get(path)?;
            (a != b).then(|| Change {
                path: path.clone(),
                label: engine.entry(path).map(|e| e.label.clone()).unwrap_or_else(|| path.clone()),
                before: b.clone(),
                after: a.clone(),
            })
        })
        .collect();
    let windows = before
        .windows
        .iter()
        .filter_map(|(hwnd, (title, owner, b))| {
            let (_, now_owner, a) = after.windows.get(hwnd)?;
            let same = b.place.same(&a.place) && b.pinned == a.pinned && b.workspace == a.workspace;
            (owner == now_owner && !same).then(|| WindowBack { hwnd: *hwnd, title: title.clone(), owner: *owner, before: b.clone(), after: a.clone() })
        })
        .collect();
    let pair = |b: Option<usize>, a: Option<usize>| b.zip(a).filter(|(b, a)| b != a);
    let desk = DeskBack {
        windows,
        workspace: pair(before.workspace, after.workspace),
        layout: before.layout.clone().zip(after.layout.clone()).filter(|(b, a)| b != a),
    };
    (changes, desk)
}

/// Runs `act` and finds out what it changed. Waits until the change has shown and settled, or
/// until `w.wait_ms` when nothing moves.
pub fn observe<T>(engine: &Engine, d: &dyn Desktop, w: &Watch, only: Option<i64>, act: impl FnOnce() -> Result<T, String>) -> Result<(T, Vec<Change>, DeskBack), String> {
    let before = look(engine, d, w, only);
    let out = act()?;
    let start = std::time::Instant::now();
    let mut last = look(engine, d, w, only);
    loop {
        std::thread::sleep(Duration::from_millis(POLL_MS));
        let now = look(engine, d, w, only);
        let (c, desk) = moved(engine, &before, &now);
        let settled = now == last && !(c.is_empty() && desk.is_empty());
        if settled || start.elapsed() >= Duration::from_millis(w.wait_ms) {
            return Ok((out, c, desk));
        }
        last = now;
    }
}

// ---------------------------------------------------------------------------------------------
// Putting it back
// ---------------------------------------------------------------------------------------------

/// How a step's Undo went: what stays as it is, and why, in the person's words.
#[derive(Debug, Default, PartialEq)]
pub struct Undone {
    pub restored: usize,
    pub kept: Vec<String>,
}

/// What to do with one value now that `current` is there.
#[derive(Debug, PartialEq, Eq, Clone, Copy)]
pub enum Verdict {
    Restore,
    /// Already as it was before the step.
    Already,
    /// Changed again since: that change wins.
    Keep,
}

pub fn verdict(path: &str, before: &Value, after: &Value, current: &Value) -> Verdict {
    if same_value(path, current, before) {
        Verdict::Already
    } else if same_value(path, current, after) {
        Verdict::Restore
    } else {
        Verdict::Keep
    }
}

/// Equal, give or take one step where the hardware rounds (sound and brightness).
fn same_value(path: &str, a: &Value, b: &Value) -> bool {
    if a == b {
        return true;
    }
    path.starts_with("live.") && matches!((a.as_f64(), b.as_f64()), (Some(x), Some(y)) if (x - y).abs() <= 1.0)
}

/// The actions that bring a window from `now` back to `before`, for what the step changed.
pub fn window_steps(w: &WindowBack, now: &WindowState) -> Result<Vec<WinAction>, ()> {
    // The workspace hides and shows windows itself, so it is put back on its own.
    if w.before.workspace != w.after.workspace {
        return match (w.before.workspace, now.workspace) {
            (Some(b), n) if n == Some(b) => Ok(vec![]),
            (Some(b), n) if n == w.after.workspace => Ok(vec![WinAction::Workspace((b + 1).to_string())]),
            _ => Err(()),
        };
    }
    let mut steps = Vec::new();
    if w.before.pinned != w.after.pinned && now.pinned != w.before.pinned {
        steps.push(WinAction::Pin(w.before.pinned));
    }
    let (before, after) = (&w.before.place, &w.after.place);
    if !before.same(after) && !now.place.same(before) {
        if !now.place.same(after) {
            return Err(());
        }
        if before.minimized {
            steps.push(WinAction::Minimize);
        } else if before.maximized {
            steps.push(WinAction::Maximize);
        } else {
            if now.place.minimized || now.place.maximized {
                steps.push(WinAction::Restore);
            }
            if let Some([x, y, w, h]) = before.rect {
                steps.push(WinAction::Move { x, y, w, h });
            }
        }
    }
    Ok(steps)
}

fn put_windows_back(d: &dyn Desktop, windows: &[WindowBack], out: &mut Undone) {
    let list = d.windows();
    for w in windows {
        let name = if w.title.is_empty() { "A window".to_string() } else { format!("\"{}\"", w.title) };
        let info = list.iter().find(|x| x.hwnd == w.hwnd);
        let gone = match w.owner {
            Some(o) => d.window_owner(w.hwnd) != Some(o),
            None => info.is_none(),
        };
        if gone {
            out.kept.push(format!("{name} is closed."));
            continue;
        }
        match window_steps(w, &window_state(d, w.hwnd, info)) {
            Err(()) => out.kept.push(format!("{name} was moved again after that, so Lens left it where it is.")),
            Ok(steps) => match steps.iter().try_for_each(|a| d.window_do(w.hwnd, a).map(|_| ())) {
                Ok(()) => out.restored += 1,
                Err(e) => out.kept.push(e),
            },
        }
    }
}

/// Undoes one record and marks it undone. An error means nothing was put back.
pub fn undo(engine: &Engine, d: &dyn Desktop, rec: &UndoRecord) -> Result<String, String> {
    if rec.undone {
        return Err("That change was already undone.".into());
    }
    if let Some(f) = &rec.foreign {
        let text = d.undo_foreign(f)?;
        engine.mark_undone(&rec.id);
        return Ok(text);
    }
    let mut out = Undone::default();
    if !rec.changes.is_empty() {
        out = engine.undo_settings(d.as_stores(), rec)?;
    }
    if let Some(desk) = &rec.desk {
        if let Some((before, after)) = &desk.layout {
            match d.tile_layout() {
                Some(l) if l == *before => out.restored += 1,
                Some(l) if l == *after => d.set_tile_layout(before).map(|_| out.restored += 1)?,
                _ => out.kept.push("The window layout changed again after that, so Lens left it.".into()),
            }
        }
        if let Some((before, after)) = desk.workspace {
            match d.active_workspace() {
                Some(w) if w == before => out.restored += 1,
                Some(w) if w == after => d.show_workspace(before).map(|_| out.restored += 1)?,
                _ => out.kept.push("You changed workspace after that, so Lens left it.".into()),
            }
        }
        put_windows_back(d, &desk.windows, &mut out);
    }
    if out.restored == 0 && !out.kept.is_empty() {
        return Err(out.kept.join(" "));
    }
    engine.mark_undone(&rec.id);
    Ok(if out.kept.is_empty() { format!("Undid \"{}\".", rec.summary) } else { format!("Undid part of \"{}\". {}", rec.summary, out.kept.join(" ")) })
}

/// The permissions an outside app needs to undo this.
pub fn capabilities(engine: &Engine, changes: &[Change], desk: &DeskBack) -> Vec<Capability> {
    let mut caps: std::collections::BTreeSet<Capability> = changes.iter().filter_map(|c| engine.entry(&c.path)).map(|e| e.capability).collect();
    if !desk.is_empty() {
        caps.insert(Capability::ArrangeWindows);
    }
    caps.into_iter().collect()
}

/// How "Undo all" went.
#[derive(Debug, Default, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UndoneAll {
    pub undone: Vec<String>,
    pub text: String,
}

/// Undoes `ids` (oldest first, as they ran) newest first with `one`, and says honestly how many
/// went back.
pub fn undo_all(ids: &[String], mut one: impl FnMut(&str) -> Result<String, String>) -> UndoneAll {
    let mut out = UndoneAll::default();
    let mut why: Vec<String> = Vec::new();
    for id in ids.iter().rev() {
        match one(id) {
            Ok(text) => {
                if text.starts_with("Undid part") || ids.len() == 1 {
                    why.push(text);
                }
                out.undone.push(id.clone());
            }
            Err(e) => why.push(e),
        }
    }
    let (n, of) = (out.undone.len(), ids.len());
    let head = match (n, of) {
        (_, 0) => "There's nothing to undo.".to_string(),
        (_, 1) => String::new(),
        (n, of) if n == of => format!("Undid all {of} changes."),
        (n, of) => format!("{n} of {of} undone."),
    };
    out.text = std::iter::once(head).chain(why).filter(|s| !s.is_empty()).collect::<Vec<_>>().join(" ");
    out
}
