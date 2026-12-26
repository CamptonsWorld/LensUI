//! Lens Magic commands. The contract (names, shapes, events) is in docs/AI.md and
//! src/ai/contract.ts.
//!
//! Network and provider work never runs on the async runtime: the blocking HTTP client lives
//! on plain threads spawned here.

use crate::ai::providers::claude::ClaudeProvider;
use crate::ai::providers::local::{self, Detected, LocalProvider};
use crate::ai::providers::script::ScriptProvider;
use crate::ai::providers::{HttpTransport, Provider, Transport};
use crate::ai::secrets::SecretStore;
use crate::ai::tools::lens::LensToolHost;
use crate::pc::watch::session;
use crate::ai::{
    self, AiConfig, AiRequest, AiSink, AiStatus, DeltaEvent, DoneEvent, Intent, RunDeps, ToolProposalEvent, ToolResultEvent,
};
use std::sync::atomic::AtomicBool;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

const APPROVAL_TIMEOUT: Duration = Duration::from_secs(120);

struct TauriSink {
    app: AppHandle,
}

impl AiSink for TauriSink {
    fn delta(&self, ev: &DeltaEvent) {
        let _ = self.app.emit(ai::EVENT_DELTA, ev);
        crate::mobile::on_ai("delta", &ev.id, serde_json::json!({ "text": ev.text }));
    }
    fn done(&self, ev: &DoneEvent) {
        let _ = self.app.emit(ai::EVENT_DONE, ev);
        crate::mobile::on_ai("done", &ev.id, serde_json::json!({ "error": ev.error }));
    }
    fn tool_proposal(&self, ev: &ToolProposalEvent) {
        // One approval card: a step that waits for the person also joins the shared queue, so
        // the pill, the approval window and the surface that asked all show the same request.
        if ev.risk == crate::ai::tools::Risk::Confirm {
            let preview = proposal_preview(&self.app, ev);
            if crate::win_mcp::enqueue_local_with("ai", &ev.call_id, &ev.tool, &ev.args, &ev.summary, "Lens", preview, ev.approval_token.clone()).is_ok() {
                let _ = self.app.emit("lens://mcp-changed", ());
            }
        }
        let _ = self.app.emit(ai::EVENT_TOOL_PROPOSAL, ev);
        // The phone that asked sees the step in its chat; approving it happens in Agents, through
        // the shared queue above, with the step's own token.
        crate::mobile::on_ai("proposal", &ev.id, serde_json::json!({ "call": ev.call_id, "summary": ev.summary, "waits": ev.risk == crate::ai::tools::Risk::Confirm }));
    }
    fn tool_result(&self, ev: &ToolResultEvent) {
        if crate::win_mcp::finish_local("ai", &ev.call_id, ev.ok, &ev.message).is_some() {
            let _ = self.app.emit("lens://mcp-changed", ());
        }
        let _ = self.app.emit(ai::EVENT_TOOL_RESULT, ev);
        crate::mobile::on_ai("result", &ev.id, serde_json::json!({ "call": ev.call_id, "ok": ev.ok, "message": ev.message }));
    }
    fn safety(&self, ev: &ai::SafetyFlagEvent) {
        let _ = self.app.emit(ai::EVENT_SAFETY_FLAG, ev);
    }
}

/// The card for a step only Lens itself takes, such as restarting the PC (`control::lens` knows what
/// other apps are offered).
fn own_card(tool: &str, args: &serde_json::Value, summary: &str) -> serde_json::Value {
    serde_json::json!({
        "question": format!("{}?", summary.trim_end_matches(['.', '?'])),
        "reason": ai::everyday::beforehand(tool, args),
        "noUndoLine": matches!(tool, "power" | "lock_screen" | "when_ask"),
        "verb": "Allow",
        "kind": "none",
        "details": [],
        "reversible": true,
        "risk": "low",
        "holdToConfirm": false,
        "capabilities": [],
    })
}

/// One request in flight. However it ends, also in a crash or because Windows gave it no thread,
/// it leaves the list of running ones and the page that asked is told.
struct Run {
    id: String,
    app: AppHandle,
    told: bool,
}

impl Run {
    /// A request for a model: only so many run at once.
    fn start(app: &AppHandle) -> Result<(Run, std::sync::Arc<std::sync::atomic::AtomicBool>), String> {
        let (id, cancel) = ai::runtime().start()?;
        Ok((Run { id, app: app.clone(), told: false }, cancel))
    }

    /// The person's own command or routine, which needs no model: always taken, also right after a
    /// Stop.
    fn start_own(app: &AppHandle) -> Result<(Run, std::sync::Arc<std::sync::atomic::AtomicBool>), String> {
        let (id, cancel) = ai::runtime().start_own()?;
        crate::presence::person_starts();
        Ok((Run { id, app: app.clone(), told: false }, cancel))
    }

    fn finished(mut self) {
        self.told = true;
    }
}

impl Drop for Run {
    fn drop(&mut self) {
        ai::runtime().finish(&self.id);
        if !self.told {
            let error = Some("That stopped unexpectedly. Try again.".to_string());
            TauriSink { app: self.app.clone() }.done(&DoneEvent { id: self.id.clone(), provider: String::new(), model: String::new(), usage: None, error });
        }
    }
}

/// The shared approval card's data for a step the assistant proposed.
fn proposal_preview(app: &AppHandle, ev: &ToolProposalEvent) -> serde_json::Value {
    use serde_json::json;
    let mut pv = if ev.tool == "send_to_cloud" {
        json!({
            "question": ev.summary,
            "reason": "Your privacy setting asks before anything leaves this PC.",
            "verb": "Send",
            "denyLabel": "Don't send",
            "kind": "none",
            "details": [
                { "label": "To", "value": ev.args.get("label").and_then(|v| v.as_str()).unwrap_or("a cloud model") },
                { "label": "Model", "value": ev.args.get("model").and_then(|v| v.as_str()).unwrap_or("") },
            ],
            "reversible": true,
            "noUndoLine": true,
            "risk": "low",
            "holdToConfirm": false,
            "capabilities": [],
        })
    } else {
        crate::control::lens::preview(app, "internal", &ev.tool, &ev.args).unwrap_or_else(|_| own_card(&ev.tool, &ev.args, &ev.summary))
    };
    if !ev.safety.is_empty() {
        pv["safetyReasons"] = json!(ev.safety);
    }
    pv["source"] = json!({ "client": "internal", "kind": "internal", "label": "Lens" });
    pv
}

fn ai_config(_app: &AppHandle) -> AiConfig {
    crate::config::snapshot().ai.clone().sanitized()
}

fn transport() -> Arc<dyn Transport> {
    Arc::new(HttpTransport)
}

/// Runs `f` on a fresh OS thread (outside the async runtime) and waits for it.
async fn off_runtime<T: Send + 'static>(f: impl FnOnce() -> T + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(move || crate::failsafe::thread::start(f).and_then(|h| h.join().ok()))
        .await
        .ok()
        .flatten()
        .ok_or_else(|| "Lens Magic hit an internal error.".to_string())
}

/// Loopback probe (or the user's own endpoint). Call only off the async runtime.
fn detect_for(cfg: &AiConfig, t: &dyn Transport) -> Vec<Detected> {
    if cfg.local_endpoint.is_empty() {
        return local::detect(t);
    }
    if let crate::ai::privacy::EndpointCheck::Refused(_) =
        crate::ai::privacy::check_local_endpoint(&cfg.local_endpoint, &cfg.local_allowed_hosts)
    {
        return Vec::new();
    }
    let key = SecretStore::system().get("local").ok().flatten();
    local::probe_endpoint(t, &cfg.local_endpoint, key.as_ref()).into_iter().collect()
}

/// Builds the provider for a request. Call only off the async runtime (it may probe).
fn build_provider(cfg: &AiConfig, id: &str, talk: Option<ai::TalkPart>) -> Result<Box<dyn Provider>, String> {
    use crate::ai::providers::claude_plan;
    let store = SecretStore::system();
    match id {
        "script" => Ok(Box::new(ScriptProvider)),
        "claude" => match crate::ai::providers::claude_app::ClaudeApp::from_via(&cfg.claude_via) {
            Some(app) => Ok(Box::new(crate::ai::providers::claude_app::ClaudeAppProvider::new(app))),
            None if cfg.claude_via == claude_plan::VIA => Ok(Box::new(match talk {
                Some(part) => claude_plan::ClaudePlanProvider::for_talk(part.sanitized()),
                None => claude_plan::ClaudePlanProvider::new(),
            })),
            None => Ok(Box::new(ClaudeProvider::new(&cfg.claude_model, store.get("claude")?, transport()))),
        },
        "local" => {
            let t = transport();
            let found = detect_for(cfg, t.as_ref());
            let (d, model) = ai::pick_local(cfg, &found).ok_or_else(|| {
                if found.is_empty() {
                    "No local model is running. Start Ollama, LM Studio or a llama.cpp server, or set an endpoint in Lens settings › Lens Magic."
                        .to_string()
                } else {
                    format!("{} is running but has no chat models. Download one first.", found[0].label)
                }
            })?;
            let key = store.get("local").ok().flatten();
            Ok(Box::new(LocalProvider::new(&d.label, &d.endpoint, &model, &cfg.local_allowed_hosts, key, t)?))
        }
        "cloud" => {
            let preset = crate::ai::providers::cloud::preset(&cfg.cloud_preset).unwrap_or(&crate::ai::providers::cloud::PRESETS[0]);
            Ok(Box::new(crate::ai::providers::cloud::CloudProvider::new(preset, &cfg.cloud_model, store.get(preset.id)?, transport())?))
        }
        _ => Err("Unknown AI provider.".into()),
    }
}

/// The system prompt's extra part: the person's own instructions, then the Lens Magic skills
/// they turned on, then their living notes when "Keep my notes in mind" is on. The flag says
/// whether living notes were included, so the cloud consent and the usage log can name them
/// (by name only; their text is never logged).
fn system_extra(cfg: &AiConfig) -> (String, bool) {
    let skills = crate::ai::magic::load().prompt_block();
    let living = if cfg.living_context { crate::ai::living::prompt_block(&crate::ai::living::load()) } else { String::new() };
    let parts: Vec<&str> = [cfg.system_prompt.trim(), skills.as_str(), living.as_str()].into_iter().filter(|p| !p.is_empty()).collect();
    (parts.join("\n\n"), !living.is_empty())
}

#[tauri::command]
pub(crate) async fn ai_status(app: AppHandle) -> Result<AiStatus, String> {
    let cfg = ai_config(&app);
    let detected = if cfg.enabled {
        let c = cfg.clone();
        Some(off_runtime(move || detect_for(&c, &HttpTransport)).await?)
    } else {
        None
    };
    let store = SecretStore::system();
    Ok(ai::build_status(&cfg, &|p| store.has(p), detected.as_deref()))
}

#[tauri::command]
pub(crate) fn ai_set_config(app: AppHandle, cfg: AiConfig) -> Result<(), String> {
    let updated = crate::config::update_snapshot(|c| c.ai = cfg.sanitized());
    crate::config::queue_config_save(updated.clone());
    let _ = app.emit("lens://config-updated", &*updated);
    Ok(())
}

/// "Try it" in the Connect Claude pop-out: opens the person's Claude app with a first question
/// typed (nothing is sent until they press Enter there). Async: ShellExecute can wait on the
/// app's protocol handler.
#[tauri::command]
pub(crate) async fn claude_app_try(via: String) -> Result<(), String> {
    use crate::ai::providers::claude_app::{ask_link, missing_text, ClaudeApp, LinkOpener, ShellOpener};
    let app = ClaudeApp::from_via(&via).ok_or("Pick the Claude app or Claude Code first.")?;
    tauri::async_runtime::spawn_blocking(move || {
        ShellOpener.open(&ask_link(app, "Which windows do I have open right now? Use Lens to check, then suggest one way to tidy them.")).map_err(|e| if e == "not-installed" { missing_text(app) } else { e })
    })
    .await
    .map_err(|_| "Couldn't open Claude.".to_string())?
}

/// Lens chat's setup for "Your Claude plan": is Claude Code here and signed in to a plan?
/// Runs `claude auth status` with no window; never reads a token (providers::claude_plan).
#[tauri::command]
pub(crate) async fn claude_plan_status() -> Result<crate::ai::providers::claude_plan::PlanStatus, String> {
    tauri::async_runtime::spawn_blocking(crate::ai::providers::claude_plan::status)
        .await
        .map_err(|_| "Couldn't check Claude Code.".to_string())
}

/// Opens Claude Code's own sign-in (`claude auth login`) in its own window. The person signs in
/// there with their Claude plan; Lens never sees it.
#[tauri::command]
pub(crate) async fn claude_plan_sign_in() -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(crate::ai::providers::claude_plan::open_sign_in)
        .await
        .map_err(|_| "Couldn't open Claude Code's sign-in.".to_string())?
}

#[tauri::command]
pub(crate) async fn ai_set_secret(provider: String, secret: String) -> Result<(), String> {
    // DPAPI is quick, but keep file and crypto work off the main thread.
    tauri::async_runtime::spawn_blocking(move || SecretStore::system().set(&provider, &secret))
        .await
        .map_err(|_| "Couldn't save the key.".to_string())?
}

#[tauri::command]
pub(crate) async fn ai_clear_secret(provider: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || SecretStore::system().clear(&provider))
        .await
        .map_err(|_| "Couldn't remove the key.".to_string())?
}

#[tauri::command]
pub(crate) fn ai_ask(app: AppHandle, req: AiRequest) -> Result<String, String> {
    let mut cfg = ai_config(&app);
    if !cfg.enabled {
        return Err("Lens Magic is off. Turn it on in Lens settings › Lens Magic.".into());
    }
    let provider_id = req.provider.clone().filter(|p| !p.is_empty()).unwrap_or_else(|| cfg.provider.clone());
    req.apply_overrides(&mut cfg, &provider_id);
    if provider_id == "off" || !ai::PROVIDER_IDS.contains(&provider_id.as_str()) {
        return Err("Unknown AI provider.".into());
    }
    // Refuse early (no thread, no request id) when the answer is already known.
    // Through the Claude app nothing leaves Lens: the person reviews and sends it in Claude. Only
    // asks the person typed may open Claude; features that need an answer back here can't.
    let via_app = provider_id == "claude" && crate::ai::providers::claude_app::ClaudeApp::from_via(&cfg.claude_via).is_some();
    if via_app && !req.handoff {
        return Err(crate::ai::providers::claude_app::INLINE_REFUSAL.into());
    }
    if provider_id == "claude" && !via_app {
        if let crate::ai::privacy::Gate::Deny(why) = crate::ai::privacy::gate(cfg.privacy, false, "Claude") {
            return Err(why);
        }
        if cfg.claude_via != crate::ai::providers::claude_plan::VIA && !SecretStore::system().has("claude") {
            return Err("Add your Claude API key in Lens settings › Lens Magic to use Claude.".into());
        }
    }
    if provider_id == "cloud" {
        let preset = crate::ai::providers::cloud::preset(&cfg.cloud_preset).unwrap_or(&crate::ai::providers::cloud::PRESETS[0]);
        if let crate::ai::privacy::Gate::Deny(why) = crate::ai::privacy::gate(cfg.privacy, false, preset.label) {
            return Err(why);
        }
        if !SecretStore::system().has(preset.id) {
            return Err(format!("Add your {} API key in Lens settings › Lens Magic to use it.", preset.label));
        }
    }

    if req.allow_tools || req.new_task {
        crate::presence::person_starts();
    }
    let (run, cancel) = Run::start(&app)?;
    let id = run.id.clone();
    let request_id = id.clone();
    let allow_tools = req.allow_tools && cfg.allow_tools;
    crate::failsafe::thread::spawn(move || {
        let started = Instant::now();
        let sink = TauriSink { app: app.clone() };
        let req = AiRequest { allow_tools, ..req };
        let (extra, living_notes) = system_extra(&cfg);
        let mut fields = req.context.fields();
        if living_notes {
            fields.push("living_notes");
        }
        let (done, tools_run) = match build_provider(&cfg, &provider_id, req.talk.clone()) {
            Ok(provider) => {
                let host = LensToolHost { app: app.clone() };
                let deps = RunDeps {
                    provider: provider.as_ref(),
                    host: &host,
                    sink: &sink,
                    approvals: &ai::runtime().approvals,
                    cancel: &cancel,
                    privacy: cfg.privacy,
                    max_tokens: cfg.max_tokens,
                    system_extra: extra,
                    living_notes,
                    approval_timeout: APPROVAL_TIMEOUT,
                    paused: &crate::presence::pause::paused,
                };
                ai::run_request(&request_id, &req, &deps)
            }
            Err(e) => {
                let ev = DoneEvent { id: request_id.clone(), provider: provider_id.clone(), model: String::new(), usage: None, error: Some(e) };
                sink.done(&ev);
                (ev, Vec::new())
            }
        };
        if cfg.usage_log {
            ai::append_usage(&ai::usage_line(&done, &fields, &tools_run, started.elapsed().as_millis() as u64));
        }
        run.finished();
    });
    Ok(id)
}

/// A talk with Claude on a Claude plan is about to begin (the person has started to type or holds
/// the key to talk): Claude Code is started now, so the first answer comes as fast as the ones after
/// it. Nothing is sent to Claude, and nothing starts when Lens Magic is off or keeps to this PC.
#[tauri::command]
pub(crate) async fn ai_talk_ready(app: AppHandle, talk: ai::TalkPart, allow_tools: bool) -> Result<(), String> {
    let cfg = ai_config(&app);
    if !cfg.enabled || matches!(crate::ai::privacy::gate(cfg.privacy, false, "Claude"), crate::ai::privacy::Gate::Deny(_)) {
        return Ok(());
    }
    let tools = allow_tools && cfg.allow_tools;
    tauri::async_runtime::spawn_blocking(move || {
        let system = ai::system_prompt(tools, &system_extra(&cfg).0);
        crate::ai::providers::claude_plan::ClaudePlanProvider::for_talk(talk.sanitized()).ready(&system, tools)
    })
    .await
    .map_err(|_| "Couldn't start Claude Code.".to_string())?
}

/// A talk is over: cleared by the person, or its window is gone.
#[tauri::command]
pub(crate) async fn ai_talk_over(id: String) -> Result<(), String> {
    // Off the main thread: it waits for the program to end.
    tauri::async_runtime::spawn_blocking(move || crate::ai::providers::claude_talk::over(&id)).await.map_err(|_| "Couldn't end Claude Code.".to_string())
}

/// Runs a parsed intent (from `ai_intent`) through the tool registry with the usual risk gating —
/// no model, no network. Works while Lens Magic is off, like `ai_intent`, because it is
/// purely local; `allow_tools: false` in settings still disables it.
#[tauri::command]
pub(crate) fn ai_run_intent(app: AppHandle, intent: Intent) -> Result<String, String> {
    let cfg = ai_config(&app);
    if !cfg.allow_tools {
        return Err("AI actions are turned off in Lens settings › Lens Magic.".into());
    }
    let (run, cancel) = Run::start_own(&app)?;
    let id = run.id.clone();
    let request_id = id.clone();
    crate::failsafe::thread::spawn(move || {
        let sink = TauriSink { app: app.clone() };
        // While Lens watches what they do, what they tell it is part of that (pc/watch.rs).
        let steps = intent.args[SAID].as_str().map(|said| (session::told(None), ai::steps_told(said)).1).unwrap_or_default();
        let done = without_model(&app, &cfg, &cancel, &sink, |deps| ai::run_intent(&request_id, &intent, deps));
        for step in steps.iter().filter(|_| done.error.is_none()) {
            session::told(Some(step));
        }
        run.finished();
    });
    Ok(id)
}

/// Beside an intent's own arguments: the sentence it was read from, only while Lens watches what they do.
const SAID: &str = "_said";

/// Runs something that needs no model, on this thread: the same tools, cards, Pause and Undo.
fn without_model(app: &AppHandle, cfg: &AiConfig, cancel: &AtomicBool, sink: &dyn AiSink, run: impl FnOnce(&RunDeps) -> (DoneEvent, Vec<String>)) -> DoneEvent {
    let started = Instant::now();
    let host = LensToolHost { app: app.clone() };
    let deps = RunDeps {
        provider: &ScriptProvider,
        host: &host,
        sink,
        approvals: &ai::runtime().approvals,
        cancel,
        privacy: cfg.privacy,
        max_tokens: cfg.max_tokens,
        system_extra: String::new(),
        living_notes: false,
        approval_timeout: APPROVAL_TIMEOUT,
        paused: &crate::presence::pause::paused,
    };
    let (done, tools_run) = run(&deps);
    if cfg.usage_log {
        ai::append_usage(&ai::usage_line(&done, &[], &tools_run, started.elapsed().as_millis() as u64));
    }
    done
}

/// How something said out loud went ([`run_here`]).
pub(crate) struct Said {
    pub text: String,
    /// What takes back each change, in the order they were made.
    pub undo: Vec<String>,
    pub error: Option<String>,
}

/// `ai_run_intent` for Lens Voice: runs on the thread it is called on and gives back how it went.
/// `waits` is called when a step puts its card in front of the person.
pub(crate) fn run_here(app: &AppHandle, intent: &Intent, waits: &(dyn Fn() + Sync)) -> Result<Said, String> {
    struct Listening<'a> {
        ui: TauriSink,
        waits: &'a (dyn Fn() + Sync),
        said: Mutex<Said>,
    }
    impl Listening<'_> {
        fn said(&self) -> std::sync::MutexGuard<'_, Said> {
            self.said.lock().unwrap_or_else(|e| e.into_inner())
        }
    }
    impl AiSink for Listening<'_> {
        fn delta(&self, ev: &DeltaEvent) {
            self.said().text.push_str(&ev.text);
            self.ui.delta(ev);
        }
        fn done(&self, ev: &DoneEvent) {
            self.ui.done(ev);
        }
        fn tool_proposal(&self, ev: &ToolProposalEvent) {
            self.ui.tool_proposal(ev);
            if ev.risk == crate::ai::tools::Risk::Confirm {
                (self.waits)();
            }
        }
        fn tool_result(&self, ev: &ToolResultEvent) {
            self.said().undo.extend(ev.undo_id.clone());
            self.ui.tool_result(ev);
        }
        fn safety(&self, ev: &ai::SafetyFlagEvent) {
            self.ui.safety(ev);
        }
    }
    let cfg = ai_config(app);
    if !cfg.allow_tools {
        return Err("AI actions are turned off in Lens settings › Lens Magic.".into());
    }
    let sink = Listening { ui: TauriSink { app: app.clone() }, waits, said: Mutex::new(Said { text: String::new(), undo: Vec::new(), error: None }) };
    let (run, cancel) = Run::start_own(app)?;
    let id = run.id.clone();
    let done = without_model(app, &cfg, &cancel, &sink, |deps| ai::run_intent(&id, intent, deps));
    run.finished();
    let said = sink.said.into_inner().unwrap_or_else(|e| e.into_inner());
    Ok(Said { error: done.error, ..said })
}

#[tauri::command]
pub(crate) fn ai_cancel(id: String) -> bool {
    ai::runtime().cancel(&id)
}

#[tauri::command]
pub(crate) fn ai_confirm_tool(call_id: String, approve: bool, token: Option<String>) -> Result<(), String> {
    // The card stays: it can be allowed once the person resumes agents. Declining always works.
    if approve && crate::presence::pause::paused() && ai::runtime().approvals.is_agents(&call_id) {
        return Err(crate::presence::pause::PAUSED_FOR_YOU.into());
    }
    // An approval carries the one-time token from the proposal; the runner refuses the step if
    // it isn't that step's own (agentsafe::step_token). Declining needs none.
    ai::runtime().approvals.resolve(&call_id, approve, token.as_deref())
}

#[tauri::command(async)]
pub(crate) fn ai_intent(text: String) -> Option<Intent> {
    ai::watch_intent(&text).or_else(|| with_words(ai::routine_intent(&text, false).or_else(|| ai::intent_for(&text)), &text))
}

fn with_words(intent: Option<Intent>, text: &str) -> Option<Intent> {
    let mut intent = intent?;
    if let Some(args) = intent.args.as_object_mut().filter(|_| session::watching().is_some()) {
        args.insert(SAID.into(), text.into());
    }
    Some(intent)
}

/// "click Save", "type hello in Notepad", "open Notepad and type hello": what the person asks for in
/// another app, read with no model. Nothing runs here; `ai_run_intent` runs it. `None` while using
/// other apps is hidden.
#[tauri::command(async)]
pub(crate) fn ai_pc_intent(text: String) -> Option<Intent> {
    let read = || with_words(ai::several_now(&text).or_else(|| ai::pc_intent_for(&text, &crate::pc::is_open)), &text);
    ai::watch_intent(&text).or_else(|| crate::pc::available().then(read).flatten())
}

/// Extra (not in the fixed contract): the transparency log behind Lens settings › Lens Magic › Usage.
#[tauri::command]
pub(crate) fn ai_usage_log(limit: Option<u32>) -> Vec<serde_json::Value> {
    ai::recent_usage(limit.unwrap_or(50) as usize)
}

// ---------------------------------------------------------------------------------------------
// Lens Magic: other cloud AI presets, routines and skills (docs/LENS_MAGIC.md)
// ---------------------------------------------------------------------------------------------

#[derive(serde::Serialize)]
pub(crate) struct CloudPresetInfo {
    id: &'static str,
    label: &'static str,
    default_model: &'static str,
    key_url: &'static str,
    has_key: bool,
}

/// The other cloud AIs Lens Magic can use with the person's own key, and which keys are saved.
#[tauri::command]
pub(crate) fn ai_cloud_presets() -> Vec<CloudPresetInfo> {
    let store = SecretStore::system();
    crate::ai::providers::cloud::PRESETS
        .iter()
        .map(|p| CloudPresetInfo { id: p.id, label: p.label, default_model: p.default_model, key_url: p.key_url, has_key: store.has(p.id) })
        .collect()
}

#[tauri::command]
pub(crate) async fn magic_get() -> Result<crate::ai::magic::MagicStore, String> {
    tauri::async_runtime::spawn_blocking(crate::ai::magic::load).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub(crate) async fn magic_save(app: AppHandle, store: crate::ai::magic::MagicStore) -> Result<crate::ai::magic::MagicStore, String> {
    let saved = tauri::async_runtime::spawn_blocking(move || crate::ai::magic::save(store)).await.map_err(|e| e.to_string())??;
    let _ = app.emit("lens://magic-updated", &saved);
    Ok(saved)
}

/// Deletes magic.json (every routine and skill).
#[tauri::command]
pub(crate) async fn magic_reset(app: AppHandle) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(crate::ai::magic::forget_all).await.map_err(|e| e.to_string())??;
    let _ = app.emit("lens://magic-updated", &crate::ai::magic::MagicStore::default());
    Ok(())
}

/// The person's living notes (`living.md`), or "" when there are none.
#[tauri::command]
pub(crate) async fn ai_living_get() -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(crate::ai::living::load).await.map_err(|e| e.to_string())
}

/// Saves the person's living notes and returns what was saved. Only the person's own Save in
/// Settings calls this; Lens never writes the notes on its own.
#[tauri::command]
pub(crate) async fn ai_living_set(text: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || crate::ai::living::save(&text)).await.map_err(|e| e.to_string())?
}

/// "Clear notes": deletes living.md.
#[tauri::command]
pub(crate) async fn ai_living_reset() -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(crate::ai::living::reset).await.map_err(|e| e.to_string())?
}

/// Reads a SKILL.md-style skill from text the person pasted or picked. Doesn't save it.
#[tauri::command]
pub(crate) fn magic_skill_parse(text: String) -> Result<crate::ai::magic::Skill, String> {
    if text.len() > 64 * 1024 {
        return Err("That file is too big to be a skill.".into());
    }
    crate::ai::magic::parse_skill_md(&text)
}

#[tauri::command]
pub(crate) fn magic_skill_markdown(skill: crate::ai::magic::Skill) -> String {
    crate::ai::magic::skill_to_md(&skill)
}

/// What each routine step will do, checked by the offline intent engine. Runs nothing.
#[tauri::command]
pub(crate) fn magic_preview_steps(steps: Vec<String>) -> Vec<ai::StepPreview> {
    let steps: Vec<String> = steps.into_iter().take(crate::ai::magic::MAX_ROUTINE_STEPS).collect();
    ai::preview_steps(&steps)
}

/// What each step of a finished run would keep as a routine, or why it can't. Runs nothing.
#[tauri::command]
pub(crate) fn magic_preview_run(steps: Vec<crate::ai::magic::SavedStep>) -> Vec<ai::saved_run::SavedStepPreview> {
    ai::saved_run::preview(&steps[..steps.len().min(100)])
}

/// Save as routine: keeps the steps the person ticked. Only Lens's own pages can call this; no
/// agent tool does (docs/plans/conduct-lens.md §2).
#[tauri::command]
pub(crate) async fn magic_save_run(app: AppHandle, name: String, steps: Vec<crate::ai::magic::SavedStep>) -> Result<crate::ai::magic::SavedRun, String> {
    let (run, store) = tauri::async_runtime::spawn_blocking(move || crate::ai::magic::add_run(&name, &steps)).await.map_err(|e| e.to_string())??;
    let _ = app.emit("lens://magic-updated", &store);
    Ok(run)
}

/// Runs a routine, typed or saved from a run, through the tool registry with the usual gating. Like `ai_run_intent`
/// it needs no model and works while AI answers are off, but not when AI actions are off.
#[tauri::command]
pub(crate) fn magic_run_routine(app: AppHandle, id: String) -> Result<String, String> {
    let cfg = ai_config(&app);
    if !cfg.allow_tools {
        return Err("AI actions are turned off in Lens settings › Lens Magic.".into());
    }
    let store = crate::ai::magic::load();
    let saved = store.saved_runs.iter().find(|r| r.id == id).cloned();
    let routine = match &saved {
        Some(_) => crate::ai::magic::Routine::default(),
        None => store.routines.iter().find(|r| r.id == id).cloned().ok_or_else(|| "That routine doesn't exist any more.".to_string())?,
    };
    if saved.is_none() && routine.steps.is_empty() {
        return Err(format!("{} has no steps yet.", routine.name));
    }
    let (run, cancel) = Run::start_own(&app)?;
    let rid = run.id.clone();
    let request_id = rid.clone();
    // An app that comes up now is nothing that they opened.
    let watched = session::told(None);
    crate::failsafe::thread::spawn(move || {
        let sink = TauriSink { app: app.clone() };
        let done = without_model(&app, &cfg, &cancel, &sink, |deps| match &saved {
            Some(run) => ai::run_saved(&request_id, &run.name, &run.steps, deps),
            None => ai::run_routine(&request_id, &routine.name, &routine.steps, deps),
        });
        for step in routine.steps.iter().filter(|_| watched && done.error.is_none()) {
            session::told(Some(step));
        }
        run.finished();
    });
    Ok(rid)
}

/// The model Lens suggests getting through Ollama: small enough for most PCs, and good at the
/// step-by-step answers Lens chat and its actions need.
pub const SUGGESTED_LOCAL_MODEL: &str = "qwen3:4b";

/// A model name Ollama understands ("qwen3:4b", "library/llama3.2"): nothing else is sent.
fn pullable(model: &str) -> bool {
    !model.is_empty()
        && model.len() <= 80
        && !model.contains("://")
        && !model.contains("..")
        && !model.starts_with(['/', '.', ':', '-'])
        && model.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-' | ':' | '/'))
}

/// Progress of getting a model, from one line of Ollama's pull stream: (status, done bytes, total bytes).
fn pull_progress(line: &str) -> Option<(String, u64, u64, Option<String>)> {
    let v: serde_json::Value = serde_json::from_str(line.trim()).ok()?;
    let error = v.get("error").and_then(|e| e.as_str()).map(str::to_string);
    let status = v.get("status").and_then(|s| s.as_str()).unwrap_or("").to_string();
    let n = |k: &str| v.get(k).and_then(|x| x.as_u64()).unwrap_or(0);
    Some((status, n("completed"), n("total"), error))
}

/// Gets a model into Ollama on this PC (one click in Lens chat's set-up). Talks only to Ollama on
/// this PC (127.0.0.1:11434); Ollama downloads the model itself. Progress arrives as
/// `lens://ai/local-pull` events: { status, completed, total, done, error }.
#[tauri::command]
pub(crate) fn ai_local_pull(app: AppHandle, model: Option<String>) -> Result<String, String> {
    let model = model.filter(|m| !m.trim().is_empty()).unwrap_or_else(|| SUGGESTED_LOCAL_MODEL.to_string());
    if !pullable(&model) {
        return Err("That isn't a model name Ollama knows.".into());
    }
    let name = model.clone();
    crate::failsafe::thread::spawn(move || {
        let emit = |status: &str, completed: u64, total: u64, done: bool, error: Option<String>| {
            let _ = app.emit("lens://ai/local-pull", serde_json::json!({ "model": name, "status": status, "completed": completed, "total": total, "done": done, "error": error }));
        };
        let client = match reqwest::blocking::Client::builder().timeout(None).build() {
            Ok(c) => c,
            Err(e) => return emit("", 0, 0, true, Some(e.to_string())),
        };
        let res = client
            .post("http://127.0.0.1:11434/api/pull")
            .header("content-type", "application/json")
            .body(serde_json::json!({ "model": name, "stream": true }).to_string())
            .send();
        let res = match res {
            Ok(r) if r.status().is_success() => r,
            Ok(r) => return emit("", 0, 0, true, Some(format!("Ollama answered {}.", r.status()))),
            Err(_) => return emit("", 0, 0, true, Some("Lens can't reach Ollama. Open Ollama, then try again.".into())),
        };
        use std::io::BufRead;
        let mut last_error = None;
        for line in std::io::BufReader::new(res).lines().map_while(Result::ok) {
            if let Some((status, completed, total, error)) = pull_progress(&line) {
                if error.is_some() {
                    last_error = error;
                    break;
                }
                emit(&status, completed, total, false, None);
            }
        }
        emit(if last_error.is_none() { "success" } else { "" }, 0, 0, true, last_error);
    });
    Ok(model)
}

#[cfg(test)]
mod card_tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn a_step_of_lenss_own_says_what_happens_and_can_be_allowed() {
        let shutdown = json!({ "do": "shutdown" });
        let card = own_card("power", &shutdown, "Shut down the PC.");
        assert_eq!((card["question"].as_str(), card["verb"].as_str(), card["risk"].as_str()), (Some("Shut down the PC?"), Some("Allow"), Some("low")));
        assert_eq!(card["reason"], "An app with unsaved work asks you first.");
        let later = json!({ "when": { "what": "download" }, "do": [{ "tool": "power", "args": shutdown }] });
        assert!(own_card("when_ask", &later, "Shut down the PC when the download is done")["reason"].as_str().unwrap().contains("a minute's notice"));
    }
}

#[cfg(test)]
mod local_pull_tests {
    use super::*;

    #[test]
    fn only_model_names_go_to_ollama() {
        assert!(pullable("qwen3:4b"));
        assert!(pullable("library/llama3.2"));
        assert!(!pullable(""));
        assert!(!pullable("x; rm -rf"));
        assert!(!pullable("http://evil/model"));
        assert!(!pullable(&"a".repeat(81)));
    }

    #[test]
    fn pull_lines_read_as_progress() {
        assert_eq!(pull_progress(r#"{"status":"pulling abc","digest":"sha","total":100,"completed":40}"#), Some(("pulling abc".into(), 40, 100, None)));
        assert_eq!(pull_progress(r#"{"status":"success"}"#), Some(("success".into(), 0, 0, None)));
        assert_eq!(pull_progress(r#"{"error":"pull model manifest: file does not exist"}"#).and_then(|p| p.3), Some("pull model manifest: file does not exist".into()));
        assert_eq!(pull_progress("not json"), None);
    }
}
