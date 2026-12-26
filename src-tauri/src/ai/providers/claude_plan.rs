//! Claude on the person's own Claude plan, answering right inside Lens (ORION, 2026-12-09:
//! "claude chat not working in-line … make user setup simple and in-line"; picked "Your Claude
//! plan, via Claude Code" on the decision card).
//!
//! Anthropic lets a Claude plan be used only through Anthropic's own apps, and doesn't let other
//! apps offer Claude sign-in, hold Claude tokens or route requests through a plan. It does allow a
//! person to sign in to the unmodified Claude Code program with their own plan
//! (code.claude.com/docs/en/legal-and-compliance). So Lens never sees a sign-in or a token: it
//! runs the person's own `claude` program in print mode, the way a script would, and shows what
//! it prints. Claude Code signs in, talks to Anthropic and counts the usage on the plan.
//!
//! The one exception to "Lens never runs a program" (win_mcp.rs), kept as small as it can be:
//! * Only the `claude` program found on PATH (or Claude Code's own install folder), started
//!   directly. Never `cmd`, PowerShell or any shell; a `claude.cmd` is refused (see `runnable`).
//! * Fixed arguments (`args`): print mode, every tool off (`--tools ""` and `--disallowedTools
//!   "*"`), no MCP servers, no slash commands or skills, nothing saved as a session, one turn.
//!   Nothing from the chat goes on the command line: the question goes in on stdin and Lens's
//!   instructions in a file Lens wrote.
//! * It runs in an empty folder Lens owns (`%LOCALAPPDATA%\LensUI\claude-chat`), so no project's
//!   settings, hooks or MCP servers load. The person's own Claude Code settings still apply.
//! * No console window, and it stops when the person presses Stop.
//!
//! So Claude here can only talk: it answers in the chat and can't touch files, run commands or
//! use Lens's tools. Pages and files the person @-mentions go to Claude in the question, under
//! the same Lens Magic privacy setting as an API key (Local only refuses, Ask each time asks).
//!
//! An ask that belongs to a talk with Lens Buddy (`AiRequest::talk`) goes to `claude_talk`
//! instead: one Claude Code stays open for the talk, and it may be offered Lens's tools.

use super::claude_talk::Talking;
use super::{read_stream_lines, Block, ChatRequest, Output, Pieces, Provider, Role};
use serde_json::Value;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;

/// How long Claude Code may say nothing. It tries again by itself when Claude is busy, and says
/// nothing while it does, so this is longer than the wait for a service.
const QUIET: Duration = Duration::from_secs(300);

/// The route's id in `AiConfig::claude_via`.
pub const VIA: &str = "plan";

/// What the chat says when Claude Code isn't on this PC.
pub const NOT_INSTALLED: &str = "Claude Code isn't on this PC yet. Open Lens chat's setup (Connect an AI › Your Claude plan) to get it, then ask again.";

/// What the chat says when Claude Code is there but not signed in to a Claude plan.
pub const SIGN_IN: &str = "Sign in to Claude Code with your Claude plan first: Lens chat's setup has a Sign in button. Then ask again.";

/// The arguments Lens runs `claude` with. Fixed, apart from the path of the instructions file
/// that Lens itself wrote. Pure.
pub fn args(system_file: &Path) -> Vec<String> {
    let mut v: Vec<String> = [
        "-p",
        "--output-format",
        "stream-json",
        "--verbose",
        "--include-partial-messages",
        "--input-format",
        "text",
        // Claude can only talk here: no built-in tools, no MCP tools, nothing that asks.
        "--tools",
        "",
        "--disallowedTools",
        "*",
        "--strict-mcp-config",
        "--disable-slash-commands",
        "--permission-mode",
        "dontAsk",
        "--max-turns",
        "1",
        "--no-session-persistence",
        "--system-prompt-file",
    ]
    .iter()
    .map(|s| s.to_string())
    .collect();
    v.push(system_file.to_string_lossy().into_owned());
    v
}

/// Only a real program runs. A `.cmd`/`.bat` (an old npm install) would need cmd.exe to start,
/// and Lens never starts a shell; the setup asks for Claude Code's own installer instead. Pure.
pub fn runnable(path: &Path) -> bool {
    let ext = path.extension().map(|e| e.to_string_lossy().to_ascii_lowercase()).unwrap_or_default();
    if cfg!(windows) {
        ext == "exe"
    } else {
        ext.is_empty() || ext == "exe"
    }
}

/// Where `claude` is: on PATH, else Claude Code's own install folder (`%USERPROFILE%\.local\bin`,
/// which a Lens started before the install may not have on its PATH yet). Only runnable programs
/// count. Pure: the PATH, the home folder and the file check are passed in.
pub fn find(path_var: &str, home: Option<&Path>, exists: &dyn Fn(&Path) -> bool) -> Option<PathBuf> {
    let names: &[&str] = if cfg!(windows) { &["claude.exe"] } else { &["claude"] };
    for dir in std::env::split_paths(path_var).filter(|d| !d.as_os_str().is_empty()) {
        for n in names {
            let p = dir.join(n);
            if exists(&p) && runnable(&p) {
                return Some(p);
            }
        }
    }
    let home = home?;
    names.iter().map(|n| home.join(".local").join("bin").join(n)).find(|p| exists(p) && runnable(p))
}

/// Finds `claude` on this PC.
pub fn locate() -> Option<PathBuf> {
    let home = std::env::var_os("USERPROFILE").or_else(|| std::env::var_os("HOME")).map(PathBuf::from);
    find(&std::env::var("PATH").unwrap_or_default(), home.as_deref(), &|p: &Path| p.is_file())
}

/// Is there an older `claude.cmd` (npm) that Lens won't run? For the setup's words. Pure.
pub fn only_npm(path_var: &str, exists: &dyn Fn(&Path) -> bool) -> bool {
    std::env::split_paths(path_var).filter(|d| !d.as_os_str().is_empty()).any(|d| exists(&d.join("claude.cmd")))
}

/// The empty folder Claude Code runs in, owned by Lens.
pub fn work_dir() -> PathBuf {
    let base = std::env::var_os("LOCALAPPDATA").map(PathBuf::from).unwrap_or_else(std::env::temp_dir);
    base.join("LensUI").join("claude-chat")
}

/// The question as one message: earlier turns of the chat as a short transcript, then the new
/// ask. Tool turns don't happen on this route (no tools), so only text is kept. Pure.
pub fn compose(req: &ChatRequest) -> String {
    let turns: Vec<(Role, String)> = req
        .messages
        .iter()
        .map(|m| {
            let t = m
                .content
                .iter()
                .filter_map(|b| match b {
                    Block::Text(t) => Some(t.as_str()),
                    Block::ToolResult { content, .. } => Some(content.as_str()),
                    Block::ToolUse { .. } => None,
                })
                .collect::<Vec<_>>()
                .join("\n");
            (m.role, t)
        })
        .filter(|(_, t)| !t.trim().is_empty())
        .collect();
    let Some(((_, last), before)) = turns.split_last() else { return String::new() };
    if before.is_empty() {
        return last.clone();
    }
    let mut s = String::from("<earlier_in_this_chat>\n");
    for (role, t) in before {
        s.push_str(if *role == Role::User { "Person: " } else { "You: " });
        s.push_str(t.trim());
        s.push_str("\n\n");
    }
    s.push_str("</earlier_in_this_chat>\n\n");
    s.push_str(last);
    s
}

/// One line of Claude Code's stream-json output, as far as Lens cares.
#[derive(Debug, Clone, PartialEq)]
pub enum Line {
    /// A piece of the answer as it's written.
    Text(String),
    /// The whole answer of a turn (used when no pieces came, e.g. older versions).
    Whole(String),
    /// The run ended: ok, the final text, and the error kind when it failed.
    Done { ok: bool, text: String },
    /// Anything else (start-up, retries, usage).
    Other,
}

/// Reads one stream-json line. Pure.
pub fn parse_line(line: &str) -> Line {
    let Ok(v) = serde_json::from_str::<Value>(line.trim()) else { return Line::Other };
    match v.get("type").and_then(Value::as_str) {
        Some("stream_event") => {
            // Only the main conversation's text (no subagents run here, but be strict).
            if v.get("parent_tool_use_id").map(|p| !p.is_null()).unwrap_or(false) {
                return Line::Other;
            }
            let ev = &v["event"];
            if ev["type"] == "content_block_delta" && ev["delta"]["type"] == "text_delta" {
                if let Some(t) = ev["delta"]["text"].as_str() {
                    return Line::Text(t.to_string());
                }
            }
            Line::Other
        }
        Some("assistant") => {
            let text: String = v["message"]["content"]
                .as_array()
                .map(|bs| bs.iter().filter(|b| b["type"] == "text").filter_map(|b| b["text"].as_str()).collect::<Vec<_>>().join(""))
                .unwrap_or_default();
            if text.is_empty() {
                Line::Other
            } else {
                Line::Whole(text)
            }
        }
        Some("result") => {
            let ok = v["subtype"] == "success" && !v["is_error"].as_bool().unwrap_or(false);
            Line::Done { ok, text: v["result"].as_str().unwrap_or_default().to_string() }
        }
        _ => Line::Other,
    }
}

/// The chat's words for a failed run. Claude Code prints the failure itself (e.g. "Not logged
/// in · Please run /login"); sign-in problems get Lens's own line with the way to fix it. Pure.
pub fn failure_text(printed: &str) -> String {
    let p = printed.to_ascii_lowercase();
    if p.contains("not logged in") || p.contains("/login") || p.contains("authentication") || p.contains("invalid api key") || p.contains("oauth") {
        return SIGN_IN.into();
    }
    if p.contains("usage limit") || p.contains("rate limit") || p.contains("limit reached") {
        return format!("Claude Code says your plan's limit is reached for now: {}", first_line(printed));
    }
    let line = first_line(printed);
    if line.is_empty() {
        "Claude Code stopped without an answer. Try again, or open Claude Code once to check it's signed in.".into()
    } else {
        format!("Claude Code couldn't answer: {line}")
    }
}

fn first_line(s: &str) -> String {
    s.lines().map(str::trim).find(|l| !l.is_empty()).unwrap_or("").chars().take(300).collect()
}

/// Runs the program and feeds its output lines. Swappable for tests.
pub trait Runner: Send + Sync {
    /// Starts `exe args…` in `dir`, writes `stdin`, closes it, and calls `on_line` for each line
    /// of output until it returns false or `cancel` is set (then the program is stopped). Returns
    /// what it printed on stderr (trimmed to a few lines).
    fn run(&self, exe: &Path, args: &[String], dir: &Path, stdin: &str, cancel: &AtomicBool, on_line: &mut dyn FnMut(&str) -> bool) -> Result<String, String>;
}

/// The real runner: the program itself, no shell, no console window.
pub struct ProcessRunner;

impl Runner for ProcessRunner {
    fn run(&self, exe: &Path, args: &[String], dir: &Path, stdin: &str, cancel: &AtomicBool, on_line: &mut dyn FnMut(&str) -> bool) -> Result<String, String> {
        use std::io::{BufReader, Read, Write};
        use std::process::{Command, Stdio};
        if !runnable(exe) {
            return Err(NOT_INSTALLED.into());
        }
        let mut cmd = Command::new(exe);
        cmd.args(args).current_dir(dir).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped());
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
        }
        let mut child = cmd.spawn().map_err(|_| NOT_INSTALLED.to_string())?;
        crate::failsafe::job::adopt(&child); // the run ends with Lens
        // The question goes in on stdin, then stdin closes so Claude Code starts.
        let input = stdin.to_string();
        let (sin, serr, out) = (child.stdin.take(), child.stderr.take(), child.stdout.take());
        let (said_tx, said) = std::sync::mpsc::channel();
        let (tx, pieces) = std::sync::mpsc::channel();
        let reading = crate::failsafe::thread::spawn(move || {
            if let Some(mut p) = sin {
                let _ = p.write_all(input.as_bytes());
            }
        }) && crate::failsafe::thread::spawn(move || {
            let mut s = String::new();
            if let Some(mut p) = serr {
                let _ = p.read_to_string(&mut s);
            }
            let _ = said_tx.send(s);
        }) && crate::failsafe::thread::spawn(move || {
            let mut buf = [0u8; 16 * 1024];
            if let Some(mut p) = out {
                while let Ok(n @ 1..) = p.read(&mut buf) {
                    if tx.send(Ok(buf[..n].to_vec())).is_err() {
                        break;
                    }
                }
            }
        });
        if !reading {
            let _ = child.kill();
            let _ = child.wait();
            return Err("Couldn't start Claude Code.".into());
        }
        let mut stopped = false;
        let read = read_stream_lines(BufReader::new(Pieces::new(pieces, QUIET, cancel)), &mut |line| {
            let go = on_line(line);
            stopped |= !go;
            go
        });
        if stopped || read.is_err() || cancel.load(Ordering::Relaxed) || !ended_within(&mut child, Duration::from_secs(5)) {
            let _ = child.kill();
            let _ = child.wait();
        }
        read?;
        // Something Claude Code started may still hold this open: not waited for long.
        let err = said.recv_timeout(Duration::from_secs(2)).unwrap_or_default();
        Ok(err.lines().take(6).collect::<Vec<_>>().join("\n"))
    }
}

/// True once the program has ended by itself.
fn ended_within(child: &mut std::process::Child, limit: Duration) -> bool {
    let since = std::time::Instant::now();
    loop {
        match child.try_wait() {
            Ok(Some(_)) => return true,
            Ok(None) if since.elapsed() < limit => std::thread::sleep(Duration::from_millis(30)),
            _ => return false,
        }
    }
}

pub struct ClaudePlanProvider {
    pub exe: Option<PathBuf>,
    pub dir: PathBuf,
    pub runner: Arc<dyn Runner>,
    /// The talk this ask belongs to.
    pub talk: Option<Talking>,
}

impl ClaudePlanProvider {
    pub fn new() -> Self {
        ClaudePlanProvider { exe: locate(), dir: work_dir(), runner: Arc::new(ProcessRunner), talk: None }
    }

    /// For an ask that belongs to a talk.
    pub fn for_talk(part: crate::ai::TalkPart) -> Self {
        let p = Self::new();
        let talk = p.exe.clone().map(|exe| Talking::new(part, exe, p.dir.clone()));
        ClaudePlanProvider { talk, ..p }
    }

    /// Starts Claude Code for a talk that is about to begin. Does nothing when it is already there.
    pub fn ready(&self, system: &str, tools: bool) -> Result<(), String> {
        self.talk.as_ref().map_or(Ok(()), |t| t.ready(system, tools))
    }
}

impl Default for ClaudePlanProvider {
    fn default() -> Self {
        Self::new()
    }
}

impl Provider for ClaudePlanProvider {
    fn id(&self) -> &'static str {
        "claude"
    }
    fn label(&self) -> String {
        "Claude (your Claude plan)".into()
    }
    fn model(&self) -> String {
        "claude-plan".into()
    }
    fn is_local(&self) -> bool {
        false
    }
    fn complete(&self, req: &ChatRequest, on_text: &mut dyn FnMut(&str), cancel: &AtomicBool) -> Result<Output, String> {
        let exe = self.exe.as_ref().ok_or(NOT_INSTALLED)?;
        if let Some(talk) = &self.talk {
            return talk.complete(req, on_text, cancel);
        }
        std::fs::create_dir_all(&self.dir).map_err(|_| "Couldn't make Lens's Claude folder.".to_string())?;
        // Lens's instructions go in a file Lens writes, never on the command line.
        let system_file = self.dir.join("lens-instructions.md");
        std::fs::write(&system_file, &req.system).map_err(|_| "Couldn't write Lens's instructions for Claude.".to_string())?;
        let mut out = Output::default();
        let mut streamed = false;
        let mut done: Option<(bool, String)> = None;
        let printed_err = self.runner.run(exe, &args(&system_file), &self.dir, &compose(req), cancel, &mut |line| {
            if cancel.load(Ordering::Relaxed) {
                return false;
            }
            match parse_line(line) {
                Line::Text(t) => {
                    streamed = true;
                    out.text.push_str(&t);
                    on_text(&t);
                }
                Line::Whole(t) if !streamed => {
                    out.text.push_str(&t);
                    on_text(&t);
                }
                Line::Done { ok, text } => {
                    done = Some((ok, text));
                    return false;
                }
                _ => {}
            }
            true
        })?;
        if cancel.load(Ordering::Relaxed) {
            out.stop = "cancelled".into();
            return Ok(out);
        }
        match done {
            Some((true, text)) => {
                if out.text.is_empty() && !text.is_empty() {
                    on_text(&text);
                    out.text = text;
                }
                out.stop = "end_turn".into();
                Ok(out)
            }
            Some((false, text)) => Err(failure_text(if text.is_empty() { &printed_err } else { &text })),
            None => Err(failure_text(&printed_err)),
        }
    }
    fn may_run(&self, id: &str, cancel: &AtomicBool) -> Result<(), String> {
        self.talk.as_ref().map_or(Ok(()), |t| t.may_run(id, cancel))
    }
    fn step_ended(&self, id: &str, text: &str, is_error: bool) {
        if let Some(t) = &self.talk {
            t.ended(id, text, is_error);
        }
    }
    fn has_read(&self, now: bool) -> bool {
        self.talk.as_ref().map_or(now, |t| t.has_read(now))
    }
}

/// `claude auth status` as the setup needs it.
#[derive(Debug, Clone, PartialEq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlanStatus {
    /// `claude` found and runnable.
    pub installed: bool,
    /// Only an old npm `claude.cmd` is there (Lens won't run it).
    pub npm_only: bool,
    /// Signed in with a Claude plan (`authMethod` "claude.ai" or "oauth_token").
    pub signed_in: bool,
    /// Signed in some other way (an API key, a cloud provider): answers work, billed there.
    pub other_sign_in: bool,
}

/// Reads `claude auth status` JSON. Pure.
pub fn read_auth(json: &str) -> (bool, bool) {
    let v: Value = serde_json::from_str(json.trim()).unwrap_or(Value::Null);
    let logged = v.get("loggedIn").and_then(Value::as_bool);
    match v.get("authMethod").and_then(Value::as_str).unwrap_or("none") {
        "claude.ai" | "oauth_token" => (logged.unwrap_or(true), false),
        "none" | "" => (false, false),
        _ => (false, logged.unwrap_or(true)),
    }
}

/// Asks Claude Code whether it's signed in (`claude auth status`, no window). Blocking.
pub fn status() -> PlanStatus {
    let path_var = std::env::var("PATH").unwrap_or_default();
    let Some(exe) = locate() else {
        return PlanStatus { installed: false, npm_only: only_npm(&path_var, &|p: &Path| p.is_file()), signed_in: false, other_sign_in: false };
    };
    let mut cmd = std::process::Command::new(&exe);
    cmd.args(["auth", "status"]).stdin(std::process::Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    let asked = crate::failsafe::call::with_timeout("claude auth status", Duration::from_secs(15), move || cmd.output());
    let (signed_in, other_sign_in) = match asked {
        Ok(Ok(o)) => read_auth(&String::from_utf8_lossy(&o.stdout)),
        _ => (false, false),
    };
    PlanStatus { installed: true, npm_only: false, signed_in, other_sign_in }
}

/// Opens Claude Code's own sign-in in its own window (`claude auth login`), where the person
/// sees and does every step. Lens only starts it; it never reads what's typed there.
pub fn open_sign_in() -> Result<(), String> {
    let exe = locate().ok_or(NOT_INSTALLED)?;
    let mut cmd = std::process::Command::new(&exe);
    cmd.args(["auth", "login"]).current_dir(work_dir_or_temp());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0000_0010); // CREATE_NEW_CONSOLE: its own window, visible
    }
    cmd.spawn().map(|_| ()).map_err(|_| NOT_INSTALLED.to_string())
}

fn work_dir_or_temp() -> PathBuf {
    let d = work_dir();
    if std::fs::create_dir_all(&d).is_ok() {
        d
    } else {
        std::env::temp_dir()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai::providers::ChatMessage;
    use std::sync::Mutex;

    struct Spy {
        lines: Vec<String>,
        err: String,
        seen: Mutex<Option<(Vec<String>, String)>>,
    }
    impl Runner for Spy {
        fn run(&self, _exe: &Path, args: &[String], _dir: &Path, stdin: &str, _: &AtomicBool, on_line: &mut dyn FnMut(&str) -> bool) -> Result<String, String> {
            *self.seen.lock().unwrap() = Some((args.to_vec(), stdin.to_string()));
            for l in &self.lines {
                if !on_line(l) {
                    break;
                }
            }
            Ok(self.err.clone())
        }
    }
    fn provider(lines: &[&str], err: &str) -> (ClaudePlanProvider, Arc<Spy>) {
        let spy = Arc::new(Spy { lines: lines.iter().map(|s| s.to_string()).collect(), err: err.into(), seen: Mutex::new(None) });
        let dir = std::env::temp_dir().join(format!("lens-claude-plan-test-{}", std::process::id()));
        (ClaudePlanProvider { exe: Some(PathBuf::from(if cfg!(windows) { "C:/x/claude.exe" } else { "/x/claude" })), dir, runner: spy.clone(), talk: None }, spy)
    }
    fn req(msgs: Vec<ChatMessage>) -> ChatRequest {
        ChatRequest { system: "Be Lens.".into(), messages: msgs, tools: true, max_tokens: 1000 }
    }
    const DELTA_A: &str = r#"{"type":"stream_event","event":{"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Hel"}},"parent_tool_use_id":null}"#;
    const DELTA_B: &str = r#"{"type":"stream_event","event":{"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"lo"}},"parent_tool_use_id":null}"#;
    const WHOLE: &str = r#"{"type":"assistant","message":{"content":[{"type":"text","text":"Hello"}]},"parent_tool_use_id":null}"#;
    const OK: &str = r#"{"type":"result","subtype":"success","is_error":false,"result":"Hello"}"#;

    #[test]
    fn streams_the_answer_into_the_chat() {
        let (p, spy) = provider(&[r#"{"type":"system","subtype":"init"}"#, DELTA_A, DELTA_B, WHOLE, OK], "");
        let mut got = String::new();
        let out = p.complete(&req(vec![ChatMessage::user_text("Hi")]), &mut |t| got.push_str(t), &AtomicBool::new(false)).unwrap();
        assert_eq!(got, "Hello", "the pieces once, not again from the whole message");
        assert_eq!(out.text, "Hello");
        assert!(out.tool_calls.is_empty());
        let (a, stdin) = spy.seen.lock().unwrap().clone().unwrap();
        assert_eq!(stdin, "Hi", "the question goes in on stdin");
        assert!(!a.iter().any(|x| x.contains("Hi")), "nothing from the chat on the command line");
    }

    #[test]
    fn whole_message_when_no_pieces_come() {
        let (p, _) = provider(&[WHOLE, OK], "");
        let mut got = String::new();
        p.complete(&req(vec![ChatMessage::user_text("Hi")]), &mut |t| got.push_str(t), &AtomicBool::new(false)).unwrap();
        assert_eq!(got, "Hello");
    }

    #[test]
    fn failures_read_plainly() {
        let (p, _) = provider(&[r#"{"type":"result","subtype":"success","is_error":true,"result":"Not logged in · Please run /login"}"#], "");
        let e = p.complete(&req(vec![ChatMessage::user_text("Hi")]), &mut |_| {}, &AtomicBool::new(false)).unwrap_err();
        assert_eq!(e, SIGN_IN);
        let (p, _) = provider(&[], "boom: something broke\nmore");
        let e = p.complete(&req(vec![ChatMessage::user_text("Hi")]), &mut |_| {}, &AtomicBool::new(false)).unwrap_err();
        assert_eq!(e, "Claude Code couldn't answer: boom: something broke");
        let none = ClaudePlanProvider { exe: None, ..provider(&[], "").0 };
        assert_eq!(none.complete(&req(vec![ChatMessage::user_text("Hi")]), &mut |_| {}, &AtomicBool::new(false)).unwrap_err(), NOT_INSTALLED);
    }

    #[test]
    fn stop_stops_it() {
        let (p, _) = provider(&[DELTA_A, DELTA_B, OK], "");
        let cancel = AtomicBool::new(true);
        let out = p.complete(&req(vec![ChatMessage::user_text("Hi")]), &mut |_| {}, &cancel).unwrap();
        assert_eq!(out.stop, "cancelled");
        assert!(out.text.is_empty());
    }

    #[test]
    fn every_tool_is_off_and_nothing_loads() {
        let a = args(Path::new("/lens/i.md"));
        let pair = |k: &str| a.iter().position(|x| x == k).map(|i| a[i + 1].clone());
        assert_eq!(pair("--tools").as_deref(), Some(""));
        assert_eq!(pair("--disallowedTools").as_deref(), Some("*"));
        assert_eq!(pair("--max-turns").as_deref(), Some("1"));
        assert_eq!(pair("--permission-mode").as_deref(), Some("dontAsk"));
        assert_eq!(pair("--system-prompt-file").as_deref(), Some("/lens/i.md"));
        for f in ["-p", "--strict-mcp-config", "--disable-slash-commands", "--no-session-persistence", "--include-partial-messages"] {
            assert!(a.iter().any(|x| x == f), "{f}");
        }
        assert!(!a.iter().any(|x| x == "--bare"), "bare mode can't use a Claude plan sign-in");
        assert!(!a.iter().any(|x| x.contains("dangerously") || x == "bypassPermissions"));
    }

    #[test]
    fn earlier_turns_ride_along_as_a_transcript() {
        let r = req(vec![
            ChatMessage::user_text("What's 2+2?"),
            ChatMessage { role: Role::Assistant, content: vec![Block::Text("4".into())] },
            ChatMessage::user_text("Double it"),
        ]);
        let c = compose(&r);
        assert!(c.starts_with("<earlier_in_this_chat>\nPerson: What's 2+2?\n\nYou: 4\n\n</earlier_in_this_chat>"), "{c}");
        assert!(c.ends_with("Double it"));
        assert_eq!(compose(&req(vec![])), "");
    }

    #[test]
    fn only_a_real_program_runs() {
        let on = |p: &Path| p.ends_with("claude.cmd") || p.ends_with(if cfg!(windows) { "claude.exe" } else { "claude" });
        let pv = std::env::join_paths(["/npm", "/bin"]).unwrap().into_string().unwrap();
        // The npm .cmd on PATH is skipped; the real program is found.
        let found = find(&pv, None, &|p: &Path| on(p) && (p.starts_with("/bin") || p.ends_with("claude.cmd")));
        assert_eq!(found, Some(Path::new("/bin").join(if cfg!(windows) { "claude.exe" } else { "claude" })));
        assert!(find(&pv, None, &|p: &Path| p.ends_with("claude.cmd")).is_none());
        assert!(only_npm(&pv, &|p: &Path| p == Path::new("/npm").join("claude.cmd")));
        // Claude Code's own install folder counts when PATH doesn't have it yet.
        let home = Path::new("/home/me");
        let want = home.join(".local").join("bin").join(if cfg!(windows) { "claude.exe" } else { "claude" });
        assert_eq!(find("", Some(home), &|p: &Path| p == want), Some(want.clone()));
        assert!(!runnable(Path::new("C:/npm/claude.cmd")));
        assert!(!runnable(Path::new("C:/npm/claude.bat")));
    }

    #[test]
    fn reads_sign_in() {
        assert_eq!(read_auth(r#"{"loggedIn":true,"authMethod":"claude.ai"}"#), (true, false));
        assert_eq!(read_auth(r#"{"loggedIn":false,"authMethod":"none"}"#), (false, false));
        assert_eq!(read_auth(r#"{"loggedIn":true,"authMethod":"api_key"}"#), (false, true));
        assert_eq!(read_auth("not json"), (false, false));
    }

    #[test]
    fn lines_are_read_strictly() {
        assert_eq!(parse_line(DELTA_A), Line::Text("Hel".into()));
        assert_eq!(parse_line("garbage"), Line::Other);
        let sub = r#"{"type":"stream_event","event":{"type":"content_block_delta","delta":{"type":"text_delta","text":"x"}},"parent_tool_use_id":"t1"}"#;
        assert_eq!(parse_line(sub), Line::Other, "only the main conversation's words");
        assert_eq!(parse_line(OK), Line::Done { ok: true, text: "Hello".into() });
    }
}
