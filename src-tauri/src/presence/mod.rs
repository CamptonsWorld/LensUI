//! "Lens at work": a visible presence for whoever is driving Lens — the Lens assistant, voice, or an
//! outside AI app (Claude Desktop / Claude Code over MCP). Every UI-visible action is announced
//! here first; the overlay (surface `presence`) then shows an orb travelling to the target, a ring,
//! a click ripple, typed text, a window ghost, or a settings chip, plus a caption naming the actor.
//!
//! Rules (docs/PRESENCE.md):
//! - Default is **Subtle** (rings + captions, no travelling orb). Full adds the orb; Off hides it.
//! - When an **outside app** acts, Lens always shows at least Subtle plus the "is controlling Lens ·
//!   Stop" banner. That can't be turned off: the user must be able to see and stop an outside driver.
//! - Nothing is shown over fullscreen apps/games, the lock screen or the secure desktop.
//! - Reduced motion: no travel; rings and captions fade in place.
//! - Visuals lead the real action by at most [`queue::LEAD_MS`]; a backlog makes the overlay catch up
//!   instead of slowing actions down.
//! - Stop (orb click, banner Stop, Esc, a phone, or `presence_stop`) cancels the run, tells the
//!   actor's registered cancel hooks, and makes further steps from that actor fail for a short while.
//!
//! - Pause (`pause`, docs/plans/conduct-lens.md §3) holds every agent until the person resumes, also
//!   after a restart. What the person does themself keeps working.
//!
//! Pure logic lives in `geom`, `mask`, `queue` and the functions below; the Windows window plumbing
//! lives in `win`.

pub mod esc;
pub mod geom;
pub mod mask;
pub mod pause;
pub mod queue;
pub mod ring;
pub mod tool;
pub mod watching;
#[cfg(windows)]
pub mod win;

use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};

use serde::{Deserialize, Serialize};

pub use geom::{LRect, ScreenArea, PRect};

// ---------------------------------------------------------------------------------------- config

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum Mode {
    Full,
    #[default]
    Subtle,
    Off,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct PresenceConfig {
    pub mode: Mode,
    /// Always show when an outside app is in control. Locked on (see module docs); kept in the
    /// file so the UI can show it.
    pub external_always: bool,
    /// Global hotkey that pauses every agent, and resumes them when pressed again.
    pub pause_hotkey: String,
    pub captions: bool,
}

impl Default for PresenceConfig {
    fn default() -> Self {
        Self { mode: Mode::Subtle, external_always: true, pause_hotkey: DEFAULT_HOTKEY.into(), captions: true }
    }
}

pub const DEFAULT_HOTKEY: &str = "Ctrl+Alt+Pause";

pub fn sanitize(mut c: PresenceConfig) -> PresenceConfig {
    c.external_always = true;
    let hk: String = c.pause_hotkey.chars().filter(|ch| !ch.is_control()).take(40).collect();
    c.pause_hotkey = if hk.trim().is_empty() { DEFAULT_HOTKEY.into() } else { hk.trim().to_string() };
    c
}

pub fn config_path() -> PathBuf {
    crate::config::config_dir().join("presence.json")
}

pub fn load_config() -> PresenceConfig {
    sanitize(crate::keep::load(&config_path()))
}

pub fn save_config(c: &PresenceConfig) -> Result<(), String> {
    crate::keep::save(&config_path(), &sanitize(c.clone()))
}

static CONFIG: OnceLock<Mutex<PresenceConfig>> = OnceLock::new();

pub fn config() -> PresenceConfig {
    CONFIG.get_or_init(|| Mutex::new(load_config())).lock().unwrap_or_else(|e| e.into_inner()).clone()
}

pub fn set_config(c: PresenceConfig) -> Result<PresenceConfig, String> {
    let c = sanitize(c);
    save_config(&c)?;
    *CONFIG.get_or_init(|| Mutex::new(c.clone())).lock().unwrap_or_else(|e| e.into_inner()) = c.clone();
    Ok(c)
}

// ----------------------------------------------------------------------------------------- actor

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Actor {
    /// internal | voice | claude-desktop | claude-code | other | magic | apps
    pub kind: String,
    pub label: String,
}

impl Actor {
    /// From an MCP/control client name (see `control::grants::client_kind`).
    pub fn from_client(client: &str) -> Self {
        let kind = crate::control::grants::client_kind(client);
        let label = match kind {
            "internal" => "Lens".to_string(),
            "voice" => "Voice".to_string(),
            "other" => {
                let n: String = client.chars().filter(|c| !c.is_control()).take(32).collect();
                if n.trim().is_empty() { "An AI app".into() } else { n.trim().to_string() }
            }
            k => crate::control::grants::client_label(k).to_string(),
        };
        Self { kind: kind.into(), label }
    }

    pub fn lens() -> Self {
        Self { kind: "internal".into(), label: "Lens".into() }
    }

    pub fn of_kind(kind: &str) -> Self {
        let label = match kind {
            "voice" => "Voice",
            "magic" => "Lens",
            "apps" => "Lens Apps",
            "claude-desktop" => "Claude Desktop",
            "claude-code" => "Claude Code",
            _ => "Lens",
        };
        Self { kind: kind.into(), label: label.into() }
    }

    /// Outside apps (anything not Lens itself or the user's own voice) must always be visible.
    pub fn is_external(&self) -> bool {
        is_external_kind(&self.kind)
    }
}

/// See [`Actor::is_external`]. An unverified app is an outside app too.
pub fn is_external_kind(kind: &str) -> bool {
    matches!(kind, "claude-desktop" | "claude-code" | "other" | crate::control::grants::UNVERIFIED)
}

/// The client name for what the person presses in Lens itself (Undo, Lens Studio's Apply). It isn't
/// an agent: Pause and Stop don't hold it, and nothing announces it. No connection gets this name
/// (`win_mcp::Session::wire_name`).
pub const PERSON: &str = "you";

// ------------------------------------------------------------------------------------------ step

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum StepKind {
    Travel,
    Click,
    Type,
    Window,
    Setting,
    Wait,
    Done,
    Error,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Step {
    pub kind: Option<StepKind>,
    /// Target on screen, physical px.
    pub target: Option<PRect>,
    /// Destination (window moves/snaps), physical px.
    pub dest: Option<PRect>,
    /// What is happening, e.g. "Clicking ‘Book’", "Theme → Nord".
    pub label: String,
    /// Typed text (masked before it is shown).
    pub text: Option<String>,
    /// The field is a password/secret field: never show the text.
    pub secret: bool,
    /// Step counter for runs ("3/7"). Filled automatically when absent.
    pub index: Option<u32>,
    pub total: Option<u32>,
    /// Settings changed (for the in-page twin): human labels or setting paths.
    pub settings: Vec<String>,
}

impl Step {
    pub fn new(kind: StepKind, label: impl Into<String>) -> Self {
        Self { kind: Some(kind), label: label.into(), ..Default::default() }
    }
    #[allow(dead_code)] // builder API for callers and tests
    pub fn at(mut self, r: PRect) -> Self {
        self.target = Some(r);
        self
    }
    #[allow(dead_code)] // builder API for callers and tests
    pub fn to(mut self, r: PRect) -> Self {
        self.dest = Some(r);
        self
    }
    pub fn kind(&self) -> StepKind {
        self.kind.unwrap_or(StepKind::Travel)
    }
}

// ---------------------------------------------------------------------------------------- policy

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Visual {
    None,
    Subtle,
    Full,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Env {
    pub reduced_motion: bool,
    /// A fullscreen app or game is in front.
    pub fullscreen: bool,
    /// Lock screen, UAC/secure desktop or a locked session.
    pub locked: bool,
}

/// How much to show for this actor in this environment.
pub fn effective(cfg: &PresenceConfig, actor: &Actor, env: Env) -> Visual {
    if env.locked || env.fullscreen {
        return Visual::None;
    }
    let base = match cfg.mode {
        Mode::Full => Visual::Full,
        Mode::Subtle => Visual::Subtle,
        Mode::Off => Visual::None,
    };
    // Transparency rule: an outside driver is always visible (at least Subtle).
    if actor.is_external() && base == Visual::None {
        return Visual::Subtle;
    }
    base
}

/// The wire event the overlay draws. Rects are logical px relative to `monitor`.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PresenceEvent {
    pub run: u64,
    pub seq: u64,
    pub actor: Actor,
    pub external: bool,
    pub visual: Visual,
    /// Travelling orb (Full and not reduced motion).
    pub travel: bool,
    /// The overlay is behind: skip animation and jump to this step.
    pub catch_up: bool,
    pub kind: StepKind,
    pub target: Option<LRect>,
    pub dest: Option<LRect>,
    pub monitor: Option<ScreenArea>,
    pub caption: String,
    pub text: Option<String>,
    pub index: u32,
    pub total: Option<u32>,
    pub settings: Vec<String>,
    /// How long the overlay should take for this step, ms.
    pub duration_ms: u32,
    pub captions: bool,
}

/// Caption under the orb: "Claude Desktop · Clicking ‘Book’ · 3/7".
pub fn caption(actor: &Actor, label: &str, index: u32, total: Option<u32>) -> String {
    let label: String = label.chars().filter(|c| !c.is_control()).take(80).collect();
    let mut s = format!("{} · {}", actor.label, label.trim());
    if let Some(t) = total {
        s.push_str(&format!(" · {}/{}", index.min(t.max(1)), t.max(1)));
    } else if index > 1 {
        s.push_str(&format!(" · step {index}"));
    }
    s
}

/// Builds the event for a step (no I/O).
#[allow(clippy::too_many_arguments)]
pub fn build_event(
    cfg: &PresenceConfig,
    actor: &Actor,
    step: &Step,
    env: Env,
    monitors: &[ScreenArea],
    run: u64,
    seq: u64,
    index: u32,
    slot: queue::Slot,
) -> Option<PresenceEvent> {
    let visual = effective(cfg, actor, env);
    if visual == Visual::None {
        return None;
    }
    let kind = step.kind();
    let anchor = step.target.or(step.dest);
    let mon = anchor.and_then(|r| geom::monitor_for(monitors, r)).or_else(|| monitors.first().copied());
    let to_local = |r: PRect| mon.map(|m| geom::to_local(r, &m));
    let text = step.text.as_deref().map(|t| mask::mask(t, step.secret));
    let travel = visual == Visual::Full && !env.reduced_motion && !slot.catch_up;
    let duration_ms = match kind {
        StepKind::Wait | StepKind::Done | StepKind::Error => 400,
        _ if slot.catch_up => queue::CATCH_UP_MS,
        _ => queue::STEP_MS,
    };
    Some(PresenceEvent {
        run,
        seq,
        actor: actor.clone(),
        external: actor.is_external(),
        visual,
        travel,
        catch_up: slot.catch_up,
        kind,
        target: step.target.and_then(to_local),
        dest: step.dest.and_then(to_local),
        monitor: mon,
        caption: caption(actor, &step.label, index, step.total),
        text,
        index,
        total: step.total,
        settings: step.settings.iter().take(8).map(|s| s.chars().take(60).collect()).collect(),
        duration_ms,
        captions: cfg.captions || actor.is_external(),
    })
}

// --------------------------------------------------------------------------------------- runtime

/// What the caller does next.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Announce {
    /// Go ahead; wait this long first so the visual leads the action (≤ LEAD_MS; 0 when nothing is
    /// shown).
    Go { wait_ms: u32 },
    /// The user stopped this actor. Don't do the action.
    Stopped,
}

type Canceller = Box<dyn Fn() + Send + Sync>;

static STATE: OnceLock<Mutex<queue::Queue>> = OnceLock::new();
static CANCELLERS: OnceLock<Mutex<Vec<(String, Canceller)>>> = OnceLock::new();

pub(crate) fn state() -> &'static Mutex<queue::Queue> {
    STATE.get_or_init(|| Mutex::new(queue::Queue::default()))
}

/// Actors register how to stop themselves (e.g. `ai::cancel_all`, the browser agent's stop). Called
/// with the actor kind on Stop.
#[allow(dead_code)] // for actors with their own cancel path (docs/PRESENCE.md)
pub fn register_canceller(kind: &str, f: impl Fn() + Send + Sync + 'static) {
    CANCELLERS.get_or_init(|| Mutex::new(Vec::new())).lock().unwrap_or_else(|e| e.into_inner()).push((kind.to_string(), Box::new(f)));
}

pub(crate) fn run_cancellers(kind: &str) {
    if let Some(m) = CANCELLERS.get() {
        for (k, f) in m.lock().unwrap_or_else(|e| e.into_inner()).iter() {
            if k == kind || k == "*" {
                f();
            }
        }
    }
}

pub fn now_ms() -> u64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

/// The one check every agent step passes, before it starts and between the steps of a batch:
/// refused after Stop, and while agents are paused unless the person asked for exactly this step.
/// The error is the text to show or send back. Read `origin` with [`tool::current_origin`] on the
/// thread that was asked, before moving work to another one.
pub fn may_act(kind: &str, origin: pause::Origin) -> Result<(), String> {
    let now = now_ms();
    {
        let mut q = state().lock().unwrap_or_else(|e| e.into_inner());
        q.touch(kind, now);
        if q.is_stopped(kind, now) {
            return Err(STOPPED_MESSAGE.into());
        }
    }
    if pause::holds(pause::paused(), origin, is_external_kind(kind)) {
        return Err(pause::PAUSED_MESSAGE.into());
    }
    Ok(())
}

/// The check for an outside app's call, made once when the call arrives. It also remembers that
/// the app was here, so Stop still reaches it while it thinks.
pub fn outside_call(client: &str) -> Result<(), String> {
    let actor = Actor::from_client(client);
    if pause::paused() {
        return Err(pause::PAUSED_MESSAGE.into());
    }
    if state().lock().unwrap_or_else(|e| e.into_inner()).call_from(&actor.kind, now_ms()) {
        return Err(STOPPED_MESSAGE.into());
    }
    Ok(())
}

/// Pauses or resumes every agent, on the person's word, and tells every Lens window.
pub fn set_paused(app: &tauri::AppHandle, on: bool) -> Result<(), String> {
    use tauri::Emitter;
    let (changed, saved) = pause::set(on);
    if on {
        // Watching is no agent's, but whoever presses this wants nothing to go on. What was noted stays.
        crate::pc::watch::session::say(crate::pc::watch::WatchWord::Stop);
    }
    if changed {
        let _ = app.emit(EVT_PAUSED, serde_json::json!({ "paused": on, "since": pause::since() }));
        // The waiting cards change their button with it.
        let _ = app.emit("lens://mcp-changed", ());
        #[cfg(windows)]
        if on {
            win::stopped(app);
        }
    }
    saved
}

/// The hotkey has no button that changes, so a small message says what it did.
#[cfg(windows)]
pub fn say_paused(app: &tauri::AppHandle, on: bool) {
    let hotkey = config().pause_hotkey;
    let (title, body) = if on {
        ("Agents are paused", format!("They can't use Lens until you resume. Press {hotkey} again to resume."))
    } else {
        ("Agents resumed", "They can use Lens again.".to_string())
    };
    crate::push_notification_cmd(app.clone(), title.into(), body, Some("Lens".into()), Some("agent".into()));
}

/// Announces a step. Shows it (if allowed) and returns how long to wait before doing it.
pub fn announce(app: &tauri::AppHandle, actor: &Actor, step: Step) -> Announce {
    let now = now_ms();
    let cfg = config();
    let (slot, run, seq, index) = {
        let mut q = state().lock().unwrap_or_else(|e| e.into_inner());
        if q.is_stopped(&actor.kind, now) {
            return Announce::Stopped;
        }
        let (run, index) = q.begin_step(&actor.kind, now, step.index);
        let slot = q.schedule(now, step.kind());
        let seq = q.next_seq();
        (slot, run, seq, index)
    };
    // A run is active from here: Esc anywhere stops it (the check ends with the run).
    let running = !crate::ai::runtime().live().is_empty() || BATCHES.load(std::sync::atomic::Ordering::SeqCst) > 0;
    if esc_watch(tool::current_origin(), actor.is_external(), running) {
        esc::arm(app);
    }
    #[cfg(windows)]
    {
        let env = win::env();
        let monitors = win::monitors();
        if let Some(ev) = build_event(&cfg, actor, &step, env, &monitors, run, seq, index, slot) {
            win::show(app, ev);
            return Announce::Go { wait_ms: slot.wait_ms };
        }
        Announce::Go { wait_ms: 0 }
    }
    #[cfg(not(windows))]
    {
        use tauri::Emitter;
        let ev = build_event(&cfg, actor, &step, Env::default(), &[], run, seq, index, slot);
        if let Some(ev) = ev {
            let _ = app.emit(EVT_STEP, &ev);
        }
        Announce::Go { wait_ms: 0 }
    }
}

/// Whether a step makes Esc a stop key. One step the person asked for is over before they could
/// stop it, and the next Esc is theirs (to close a menu, say); a run of steps can be stopped.
fn esc_watch(origin: pause::Origin, external: bool, running: bool) -> bool {
    external || running || origin == pause::Origin::Agent
}

/// Several steps in another app from one spoken command, while they run: Esc stops those too.
pub struct Batch(());

static BATCHES: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(0);

pub fn a_batch() -> Batch {
    BATCHES.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
    Batch(())
}

impl Drop for Batch {
    fn drop(&mut self) {
        BATCHES.fetch_sub(1, std::sync::atomic::Ordering::SeqCst);
    }
}

/// The person asked for something new: a Stop they pressed just before doesn't hold it back. Only
/// for what they just said, typed or pressed, never for a later step of something under way.
pub fn person_starts() {
    state().lock().unwrap_or_else(|e| e.into_inner()).clear_own_stops();
}

/// Announces and sleeps the lead. Returns Err when the user stopped this actor.
pub fn announce_and_wait(app: &tauri::AppHandle, actor: &Actor, step: Step) -> Result<(), String> {
    may_act(&actor.kind, tool::current_origin())?;
    match announce(app, actor, step) {
        Announce::Stopped => Err(STOPPED_MESSAGE.into()),
        Announce::Go { wait_ms } => {
            if wait_ms > 0 {
                std::thread::sleep(std::time::Duration::from_millis(wait_ms.min(queue::LEAD_MS) as u64));
                // Stop or Pause may have been pressed while the ring led the way.
                may_act(&actor.kind, tool::current_origin())?;
            }
            Ok(())
        }
    }
}

pub const STOPPED_MESSAGE: &str = "Stopped by you from Lens.";
pub const EVT_STEP: &str = "lens://presence/step";
pub const EVT_STOP: &str = "lens://presence/stop";
pub const EVT_UI: &str = "lens://presence/ui";
/// Agents were paused or resumed: `{ paused, since }`.
pub const EVT_PAUSED: &str = "lens://presence/paused";
pub const EVT_BANNER: &str = "lens://presence/banner";

/// Whether Lens's own assistant is at work: a step in the last moments, or a request still
/// thinking after it took one. Esc is watched for as long as this holds.
pub fn run_active() -> bool {
    let now = now_ms();
    let (stepping, stepped) = {
        let q = state().lock().unwrap_or_else(|e| e.into_inner());
        (!q.active_kinds(now).is_empty(), q.stepped_within("internal", now, queue::HEARD_MS))
    };
    stepping || (stepped && !crate::ai::runtime().live().is_empty())
}

/// Whether Lens is pressing something right now, or is about to: steps in an app, or one announced a moment ago. A
/// request that thinks or waits for the person isn't, however long its run is kept: what they press then is for whoever
/// shows them something.
pub fn pressing() -> bool {
    stepping_within(PRESSES_MS)
}

/// Whether Lens is at work on the screen: it presses, or is between two steps.
pub fn at_work() -> bool {
    stepping_within(queue::RUN_IDLE_MS)
}

/// From the word that a step comes until it is under way.
const PRESSES_MS: u64 = 1_000;

fn stepping_within(ms: u64) -> bool {
    crate::pc::acting() || state().lock().unwrap_or_else(|e| e.into_inner()).announced(now_ms(), ms)
}

/// Stops whatever is running (orb click, banner Stop, Esc, a phone), also what is thinking and
/// has no step on screen. Returns the actor kinds stopped.
pub fn stop(app: &tauri::AppHandle) -> Vec<String> {
    use tauri::Emitter;
    // Lens's own assistant (Command, the AI dock, voice): cancel the requests themselves, so a
    // model round in flight ends now instead of at its next step.
    let thinking = crate::ai::runtime().cancel_all() > 0;
    let mut kinds = state().lock().unwrap_or_else(|e| e.into_inner()).stop_all(now_ms());
    if thinking && !kinds.iter().any(|k| k == "internal") {
        kinds.push("internal".into());
    }
    for k in &kinds {
        run_cancellers(k);
    }
    let _ = app.emit(EVT_STOP, &kinds);
    #[cfg(windows)]
    win::stopped(app);
    kinds
}

/// Marks an actor's run finished (the overlay fades out and the banner goes away).
pub fn done(app: &tauri::AppHandle, actor: &Actor, label: &str) {
    let _ = announce(app, actor, Step::new(StepKind::Done, label));
    state().lock().unwrap_or_else(|e| e.into_inner()).end_run(&actor.kind);
}

// ------------------------------------------------------------------------------ control helpers

/// Builds the step for a control-gate call (`control::lens::run`). Reads, lists and browser calls
/// (the browser agent announces its own element rects) return None.
pub fn step_for_control(call: &crate::control::tools::Call, summary: &str, window_rect: impl Fn(i64) -> Option<[i32; 4]>, monitors: &[ScreenArea]) -> Option<Step> {
    use crate::control::tools::{Call, WinAction};
    match call {
        Call::List { .. } | Call::Get { .. } | Call::Windows | Call::Browser(_) | Call::PetList | Call::PetSay(_) | Call::PetListen(_) | Call::PetDo(_) | Call::StudioOpen(_) | Call::StudioDraft => None,
        Call::Pc(c) => match crate::pc::place(c) {
            // Reading is nothing to show, and a step for the person has a ring of its own (`ring`).
            None if !matches!(c, crate::pc::PcCall::Do { .. }) => None,
            r => {
                let mut s = Step::new(StepKind::Click, summary);
                s.target = r.map(|r| PRect { x: r[0], y: r[1], w: r[2], h: r[3] });
                Some(s)
            }
        },
        Call::PetStatus { .. } | Call::PetRelease | Call::PetCapabilities | Call::PetGet(_) | Call::PetValidate(_) => None,
        Call::Window { hwnd, action } => {
            let cur = window_rect(*hwnd).map(|r| PRect { x: r[0], y: r[1], w: r[2], h: r[3] });
            let mon = cur.and_then(|r| geom::monitor_for(monitors, r));
            let dest = match (action, mon) {
                (WinAction::Move { x, y, w, h }, _) => Some(PRect { x: *x, y: *y, w: *w, h: *h }),
                (WinAction::Maximize, Some(m)) => Some(m.work),
                (WinAction::Snap(side), Some(m)) => geom::snap_rect(&m, side),
                _ => None,
            };
            let mut s = Step::new(StepKind::Window, summary);
            s.target = cur;
            s.dest = dest;
            Some(s)
        }
        Call::Set { changes } => {
            let mut s = Step::new(StepKind::Setting, summary);
            s.settings = changes.keys().take(8).cloned().collect();
            Some(s)
        }
        Call::App { .. } => Some(Step::new(StepKind::Click, summary)),
        Call::Shelf(_) => Some(Step::new(StepKind::Setting, summary)),
        Call::PetCreate(_) | Call::StudioPropose { .. } => Some(Step::new(StepKind::Setting, summary)),
        Call::Preset(_) | Call::Undo(_) | Call::SnapshotSave(_) | Call::SnapshotRestore(_) => Some(Step::new(StepKind::Setting, summary)),
    }
}

/// One-line hook for `control::lens::run`: announce, wait the lead, or refuse when stopped.
pub fn before_control(app: &tauri::AppHandle, client: &str, call: &crate::control::tools::Call, summary: &str, window_rect: impl Fn(i64) -> Option<[i32; 4]>) -> Result<(), String> {
    if client == PERSON {
        return Ok(());
    }
    #[cfg(windows)]
    let monitors = win::monitors();
    #[cfg(not(windows))]
    let monitors: Vec<ScreenArea> = Vec::new();
    let actor = Actor::from_client(client);
    let Some(mut step) = step_for_control(call, summary, window_rect, &monitors) else {
        // Nothing to show, but a read still respects Stop and Pause.
        return may_act(&actor.kind, tool::current_origin());
    };
    if step.target.is_none() && matches!(step.kind(), StepKind::Setting | StepKind::Click) {
        #[cfg(windows)]
        {
            step.target = win::anchor_rect(app);
        }
    }
    if step.kind() == StepKind::Setting && !step.settings.is_empty() {
        use tauri::Emitter;
        let _ = app.emit(EVT_UI, serde_json::json!({ "actor": actor, "settings": step.settings, "label": step.label }));
    }
    // A batch in an app is announced once, with a short lead: the ring and the banner stay while
    // its steps run, and [`may_act`] is asked before each of them (`pc::win`).
    if matches!(call, crate::control::tools::Call::Pc(_)) {
        may_act(&actor.kind, tool::current_origin())?;
        return match announce(app, &actor, step) {
            Announce::Stopped => Err(STOPPED_MESSAGE.into()),
            Announce::Go { wait_ms } => {
                std::thread::sleep(std::time::Duration::from_millis(wait_ms.min(PC_LEAD_MS) as u64));
                Ok(())
            }
        };
    }
    announce_and_wait(app, &actor, step)
}

/// How far the ring leads the first step of a batch in an app.
const PC_LEAD_MS: u32 = 50;

/// One-line hook for `ai::tools::lens::LensToolHost::run` (Lens assistant, voice, magic, MCP's
/// legacy tools): announce the tool as the current thread's actor, wait the lead, or refuse when
/// the user pressed Stop. Control-gate tools are announced by `before_control` instead.
pub fn before_tool(app: &tauri::AppHandle, tool: &str, args: &serde_json::Value, summary: &str) -> Result<(), String> {
    let actor = tool::current_actor();
    let mut step = tool::step_for_tool(tool, args, summary);
    #[cfg(windows)]
    {
        match step.kind() {
            StepKind::Window => {
                step.target = win::foreground_rect();
                if let (Some(slot), Some(t)) = (tool::snap_slot(tool, args), step.target) {
                    let monitors = win::monitors();
                    step.dest = geom::monitor_for(&monitors, t).and_then(|m| geom::snap_rect(&m, &slot));
                }
            }
            StepKind::Setting | StepKind::Click => step.target = win::anchor_rect(app),
            _ => {}
        }
    }
    if step.kind() == StepKind::Setting && !step.settings.is_empty() {
        use tauri::Emitter;
        let _ = app.emit(EVT_UI, serde_json::json!({ "actor": actor, "settings": step.settings, "label": step.label, "tool": tool }));
    }
    announce_and_wait(app, &actor, step)
}

#[cfg(test)]
mod tests;
