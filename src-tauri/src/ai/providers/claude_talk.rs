//! Claude on the person's Claude plan, for a whole talk: one Claude Code stays open and is told each
//! thing as it is said, so an answer needs no start-up and it still knows what came before.
//!
//! The same program, run the same way as for a single answer (`claude_plan`): the person's own
//! unmodified Claude Code, in print mode, in Lens's own empty folder, with its own tools off. Two
//! things are different. What is said goes in one line at a time (`--input-format stream-json`), and
//! a talk that may act is offered Lens's tools, which Lens itself runs (`claude_tools`).
//!
//! Nothing depends on it still being there. It is ended after some quiet minutes, on Stop, on any
//! error, when the talk is another one, and with Lens. The next ask then starts another and sends
//! the whole talk again.
//!
//! docs/plans/claude-plan-chat.md, "A talk that stays open, and that can act".

use super::claude_plan::{compose, failure_text, runnable, NOT_INSTALLED};
use super::claude_tools::{write_config, Step, ToolServer, PREFIX};
use super::{Block, ChatRequest, Output};
use crate::ai::{AiContext, TalkPart, Usage};
use serde_json::{json, Value};
use std::collections::VecDeque;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{mpsc, Arc, Mutex, MutexGuard, OnceLock};
use std::time::{Duration, Instant};

/// How long one waits for the next thing said before it is ended. It holds a few hundred MB.
const IDLE: Duration = Duration::from_secs(150);
/// How long Claude Code may say nothing at all while Lens waits for it. It reports its own retries.
const QUIET: Duration = Duration::from_secs(180);
/// How long a step's own call may take to come: a hook of the person's may run first.
const CALL_WAIT: Duration = Duration::from_secs(60);
/// How often a wait looks whether the person pressed Stop.
const TICK: Duration = Duration::from_millis(60);

/// Which Claude answers, by the name the interface uses. The words on the command line come from
/// here and nowhere else. Pure.
fn which_args(which: &str) -> &'static [&'static str] {
    match which {
        "quick" => &["--model", "haiku"],
        "careful" => &["--model", "opus"],
        // Whatever the person has set in Claude Code.
        "own" => &[],
        _ => &["--model", "sonnet", "--effort", "low"],
    }
}

/// The arguments for a talk: the ones for a single answer, but it is told things as they are said,
/// and with `tools` it may use Lens's (and only those). Pure.
pub fn args(which: &str, system_file: &Path, tools: Option<&Path>) -> Vec<String> {
    let mut v: Vec<String> = [
        "-p",
        "--output-format",
        "stream-json",
        "--verbose",
        "--include-partial-messages",
        "--input-format",
        "stream-json",
        // None of Claude Code's own tools, and no MCP server but the one named here.
        "--tools",
        "",
        "--strict-mcp-config",
        "--disable-slash-commands",
        "--permission-mode",
        "dontAsk",
        "--no-session-persistence",
    ]
    .iter()
    .chain(which_args(which))
    .map(|s| s.to_string())
    .collect();
    match tools {
        Some(file) => v.extend(["--allowedTools".into(), PREFIX.trim_end_matches('_').into(), "--mcp-config".into(), file.to_string_lossy().into_owned()]),
        None => v.extend(["--disallowedTools".into(), "*".into()]),
    }
    v.extend(["--system-prompt-file".into(), system_file.to_string_lossy().into_owned()]);
    v
}

/// What is set for this run on top of the person's own environment. Pure.
fn env_for(no_proxy: Option<String>) -> Vec<(String, String)> {
    let near = "127.0.0.1,localhost";
    vec![
        // A step may wait for the person longer than the minute Claude Code gives it by itself.
        ("MCP_TOOL_TIMEOUT".into(), ToolServer::limit_ms()),
        // Lens's tools are all told at the start: there is no tool here to go looking for them with.
        ("ENABLE_TOOL_SEARCH".into(), "false".into()),
        ("NO_PROXY".into(), no_proxy.filter(|v| !v.trim().is_empty()).map_or_else(|| near.to_string(), |v| format!("{v},{near}"))),
    ]
}

/// One thing said, as Claude Code reads it. Pure.
fn said(text: &str) -> String {
    json!({ "type": "user", "message": { "role": "user", "content": [{ "type": "text", "text": text }] } }).to_string()
}

/// What a line it prints means to Lens.
#[derive(Debug, Clone, PartialEq)]
enum Told {
    /// A piece of the answer.
    Text(String),
    /// All of one message's words, for when no pieces came.
    Whole(String),
    /// A step is being planned; [`Told::Step`] follows with all of it.
    Planning,
    Step(Step),
    /// A message is over, and whether steps come next.
    Over { steps: bool },
    /// It settled a step without calling for it: a rule or a hook of the person's.
    Settled { id: String, text: String },
    Done { ok: bool, text: String, usage: Option<Usage> },
}

fn text_of(v: &Value) -> String {
    match v {
        Value::String(s) => s.clone(),
        Value::Array(a) => a.iter().filter_map(|b| b["text"].as_str()).collect::<Vec<_>>().join("\n"),
        _ => String::new(),
    }
}

fn usage_of(v: &Value) -> Option<Usage> {
    let n = |k: &str| v[k].as_u64().unwrap_or(0);
    v.is_object().then(|| Usage { input_tokens: n("input_tokens") + n("cache_creation_input_tokens") + n("cache_read_input_tokens"), output_tokens: n("output_tokens") })
}

/// Reads one line. Pure.
fn read(line: &str) -> Vec<Told> {
    let Ok(v) = serde_json::from_str::<Value>(line.trim()) else { return Vec::new() };
    // Only the talk itself. (No subagents run here, but be strict.)
    if v.get("parent_tool_use_id").is_some_and(|p| !p.is_null()) {
        return Vec::new();
    }
    let blocks = || v["message"]["content"].as_array().map(Vec::as_slice).unwrap_or_default().iter();
    match v["type"].as_str().unwrap_or("") {
        "stream_event" => {
            let ev = &v["event"];
            match ev["type"].as_str().unwrap_or("") {
                "content_block_start" if ev["content_block"]["type"] == "tool_use" => vec![Told::Planning],
                "content_block_delta" if ev["delta"]["type"] == "text_delta" => ev["delta"]["text"].as_str().map(|t| Told::Text(t.into())).into_iter().collect(),
                "message_delta" => match ev["delta"]["stop_reason"].as_str() {
                    Some(why) => vec![Told::Over { steps: why == "tool_use" }],
                    None => Vec::new(),
                },
                _ => Vec::new(),
            }
        }
        "assistant" => blocks()
            .filter_map(|b| match b["type"].as_str() {
                Some("text") => b["text"].as_str().filter(|t| !t.is_empty()).map(|t| Told::Whole(t.into())),
                Some("tool_use") => {
                    let name = b["name"].as_str().unwrap_or("");
                    let input = b.get("input").filter(|i| !i.is_null()).cloned().unwrap_or_else(|| json!({}));
                    Some(Told::Step((b["id"].as_str().unwrap_or("").into(), name.strip_prefix(PREFIX).unwrap_or(name).into(), input)))
                }
                _ => None,
            })
            .collect(),
        "user" => blocks()
            .filter(|b| b["type"] == "tool_result")
            .map(|b| Told::Settled { id: b["tool_use_id"].as_str().unwrap_or("").into(), text: text_of(&b["content"]) })
            .collect(),
        "result" => {
            let ok = v["subtype"] == "success" && !v["is_error"].as_bool().unwrap_or(false);
            vec![Told::Done { ok, text: v["result"].as_str().unwrap_or_default().into(), usage: usage_of(&v["usage"]) }]
        }
        _ => Vec::new(),
    }
}

/// What a wait for the next line came to.
pub enum Heard {
    Line(String),
    Nothing,
    /// It has ended. What it said about that, if anything.
    Gone(String),
}

/// A Claude Code that is running. Dropping it ends it.
pub trait Pipe: Send {
    fn send(&mut self, line: String);
    fn next(&mut self, wait: Duration) -> Heard;
}

/// Starts one. Swappable for tests.
pub trait Starter: Send + Sync {
    fn start(&self, exe: &Path, args: &[String], env: &[(String, String)], dir: &Path) -> Result<Box<dyn Pipe>, String>;
}

/// The program itself: no shell, no console window, and it ends with Lens.
pub struct ProcessStarter;

struct ProcessPipe {
    child: std::process::Child,
    to: mpsc::Sender<String>,
    lines: mpsc::Receiver<String>,
    err: Option<std::thread::JoinHandle<String>>,
}

impl Starter for ProcessStarter {
    fn start(&self, exe: &Path, args: &[String], env: &[(String, String)], dir: &Path) -> Result<Box<dyn Pipe>, String> {
        use std::io::{BufRead, BufReader, Read, Write};
        use std::process::{Command, Stdio};
        if !runnable(exe) {
            return Err(NOT_INSTALLED.into());
        }
        let mut cmd = Command::new(exe);
        cmd.args(args).envs(env.iter().cloned()).current_dir(dir).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped());
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
        }
        let mut child = cmd.spawn().map_err(|_| NOT_INSTALLED.to_string())?;
        crate::failsafe::job::adopt(&child);
        let (Some(mut sin), Some(out), Some(mut serr)) = (child.stdin.take(), child.stdout.take(), child.stderr.take()) else {
            let _ = child.kill();
            return Err("Couldn't start Claude Code.".into());
        };
        // Each end has its own thread, so a full pipe never holds up the talk or Stop.
        let (to, said) = mpsc::channel::<String>();
        crate::failsafe::thread::spawn(move || {
            for line in said {
                if sin.write_all(line.as_bytes()).and_then(|_| sin.write_all(b"\n")).and_then(|_| sin.flush()).is_err() {
                    return;
                }
            }
        });
        let (tx, lines) = mpsc::channel::<String>();
        crate::failsafe::thread::spawn(move || {
            for line in BufReader::new(out).lines() {
                let Ok(line) = line else { return };
                if tx.send(line).is_err() {
                    return;
                }
            }
        });
        let err = crate::failsafe::thread::start(move || {
            let mut s = Vec::new();
            let _ = serr.read_to_end(&mut s);
            String::from_utf8_lossy(&s).lines().take(6).collect::<Vec<_>>().join("\n")
        });
        Ok(Box::new(ProcessPipe { child, to, lines, err }))
    }
}

impl Pipe for ProcessPipe {
    fn send(&mut self, line: String) {
        // If it has ended, the next look for a line says so.
        let _ = self.to.send(line);
    }
    fn next(&mut self, wait: Duration) -> Heard {
        match self.lines.recv_timeout(wait) {
            Ok(l) => Heard::Line(l),
            Err(mpsc::RecvTimeoutError::Timeout) => Heard::Nothing,
            Err(mpsc::RecvTimeoutError::Disconnected) => {
                let _ = self.child.kill();
                let _ = self.child.wait();
                Heard::Gone(self.err.take().and_then(|h| h.join().ok()).unwrap_or_default())
            }
        }
    }
}

impl Drop for ProcessPipe {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

/// An open Claude Code, and what goes with it.
struct Open {
    /// The talk, the kind of answerer and the instructions it was started for.
    key: String,
    /// It has been told something: from then on it only needs what is new.
    told: bool,
    /// It has read text someone else wrote, in this ask or an earlier one, and still remembers it.
    read: bool,
    /// Dropped before `tools` and `_files`: it is ended first.
    pipe: Box<dyn Pipe>,
    tools: Option<ToolServer>,
    /// Lines read while waiting for something else.
    later: VecDeque<String>,
    _files: Files,
}

/// The files it was started with. They go when it does.
struct Files(Vec<PathBuf>);

impl Drop for Files {
    fn drop(&mut self) {
        for f in &self.0 {
            let _ = std::fs::remove_file(f);
        }
    }
}

impl Open {
    fn next(&mut self, wait: Duration) -> Heard {
        self.later.pop_front().map_or_else(|| self.pipe.next(wait), Heard::Line)
    }
}

/// The one that is kept between two things said.
struct Kept {
    slot: Mutex<Slot>,
    idle: Duration,
}

#[derive(Default)]
struct Slot {
    open: Option<(Open, Instant)>,
    /// Someone is waiting to end it.
    watched: bool,
}

impl Kept {
    fn new(idle: Duration) -> Arc<Self> {
        Arc::new(Kept { slot: Mutex::new(Slot::default()), idle })
    }

    /// Lens keeps one.
    fn of_lens() -> Arc<Self> {
        static KEPT: OnceLock<Arc<Kept>> = OnceLock::new();
        KEPT.get_or_init(|| Kept::new(IDLE)).clone()
    }

    fn slot(&self) -> MutexGuard<'_, Slot> {
        self.slot.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// The kept one, if it is this talk's. Another talk's is ended.
    fn take(&self, key: &str) -> Option<Open> {
        let was = self.slot().open.take()?.0;
        (was.key == key).then_some(was)
    }

    /// Whether the kept one is this talk's. It is wanted, so its quiet minutes start again.
    fn holds(&self, key: &str) -> bool {
        match self.slot().open.as_mut() {
            Some((o, since)) if o.key == key => {
                *since = Instant::now();
                true
            }
            _ => false,
        }
    }

    /// Ends the kept one when it is this talk's.
    fn end(&self, talk: &str) {
        let mut slot = self.slot();
        let mine = slot.open.as_ref().is_some_and(|(o, _)| o.key.split('|').next() == Some(talk));
        let over = if mine { slot.open.take() } else { None };
        drop(slot);
        drop(over);
    }

    /// Keeps it for the next thing said, or until it has been quiet for long enough.
    fn put(self: &Arc<Self>, open: Open) {
        let mut slot = self.slot();
        let before = slot.open.replace((open, Instant::now()));
        let watch = !std::mem::replace(&mut slot.watched, true);
        drop(slot);
        drop(before);
        if watch {
            let kept = self.clone();
            crate::failsafe::thread::spawn(move || kept.watch());
        }
    }

    fn watch(&self) {
        loop {
            let mut slot = self.slot();
            let left = slot.open.as_ref().map(|(_, since)| self.idle.saturating_sub(since.elapsed()));
            match left {
                Some(left) if !left.is_zero() => {
                    drop(slot);
                    std::thread::sleep(left);
                }
                _ => {
                    slot.watched = false;
                    let over = slot.open.take();
                    drop(slot);
                    drop(over);
                    return;
                }
            }
        }
    }
}

/// One ask of a talk, or a talk that is about to begin.
pub struct Talking {
    part: TalkPart,
    exe: PathBuf,
    dir: PathBuf,
    starter: Arc<dyn Starter>,
    kept: Arc<Kept>,
    open: Mutex<Option<Open>>,
}

/// The person has cleared a talk, or its window is gone: what Claude Code still knows of it goes too.
pub fn over(talk: &str) {
    Kept::of_lens().end(talk);
}

/// Files of a talk that a Lens that was ended by force left behind.
fn sweep(dir: &Path) {
    static DONE: AtomicBool = AtomicBool::new(false);
    if DONE.swap(true, Ordering::Relaxed) {
        return;
    }
    for f in std::fs::read_dir(dir).into_iter().flatten().flatten() {
        if f.file_name().to_string_lossy().starts_with("talk-") {
            let _ = std::fs::remove_file(f.path());
        }
    }
}

impl Talking {
    pub fn new(part: TalkPart, exe: PathBuf, dir: PathBuf) -> Self {
        sweep(&dir);
        Talking { part, exe, dir, starter: Arc::new(ProcessStarter), kept: Kept::of_lens(), open: Mutex::new(None) }
    }

    fn key(&self, system: &str, tools: bool) -> String {
        use std::hash::{Hash, Hasher};
        let mut h = std::collections::hash_map::DefaultHasher::new();
        system.hash(&mut h);
        format!("{}|{}|{}|{:x}", self.part.id, self.part.which, tools, h.finish())
    }

    fn start(&self, system: &str, tools: bool, effort: bool) -> Result<Open, String> {
        static NEXT: AtomicU64 = AtomicU64::new(1);
        let n = NEXT.fetch_add(1, Ordering::Relaxed);
        std::fs::create_dir_all(&self.dir).map_err(|_| "Couldn't make Lens's Claude folder.".to_string())?;
        let system_file = self.dir.join(format!("talk-{n}-instructions.md"));
        let tools_file = self.dir.join(format!("talk-{n}-tools.json"));
        let files = Files(vec![system_file.clone(), tools_file.clone()]);
        std::fs::write(&system_file, system).map_err(|_| "Couldn't write Lens's instructions for Claude.".to_string())?;
        let server = if tools { Some(ToolServer::start()?) } else { None };
        if let Some(s) = &server {
            write_config(s, &tools_file)?;
        }
        let mut args = args(&self.part.which, &system_file, tools.then_some(tools_file.as_path()));
        if !effort {
            if let Some(i) = args.iter().position(|a| a == "--effort") {
                args.drain(i..i + 2);
            }
        }
        let pipe = self.starter.start(&self.exe, &args, &env_for(std::env::var("NO_PROXY").ok()), &self.dir)?;
        Ok(Open { key: self.key(system, tools), told: false, read: false, pipe, tools: server, later: VecDeque::new(), _files: files })
    }

    /// Has one ready for the next thing said, so that the answer needs no start-up. Nothing is sent
    /// to Claude yet.
    pub fn ready(&self, system: &str, tools: bool) -> Result<(), String> {
        if !self.kept.holds(&self.key(system, tools)) {
            self.kept.put(self.start(system, tools, true)?);
        }
        Ok(())
    }

    /// One turn: what was said, or how the steps went, and then what it answers or wants done next.
    pub fn complete(&self, req: &ChatRequest, on_text: &mut dyn FnMut(&str), cancel: &AtomicBool) -> Result<Output, String> {
        let mut at = self.open.lock().unwrap_or_else(|e| e.into_inner());
        let steps_done = req.messages.last().is_some_and(|m| m.content.iter().any(|b| matches!(b, Block::ToolResult { .. })));
        if !steps_done {
            *at = Some(match self.kept.take(&self.key(&req.system, req.tools)) {
                Some(o) => o,
                None => self.start(&req.system, req.tools, true)?,
            });
        }
        let mut effort = true;
        loop {
            let Some(open) = at.as_mut() else { return Err(failure_text("")) };
            let knew = std::mem::replace(&mut open.told, true);
            if !steps_done {
                if let Some(t) = &open.tools {
                    t.clear();
                }
                let all = compose(req);
                // What was attached to this ask is news as well.
                open.pipe.send(said(&if knew { format!("{}{}", self.part.more, AiContext::behind(&all)) } else { all }));
            }
            match listen(open, on_text, cancel) {
                Ok((out, answered)) => {
                    // Answered: it stays for the next thing said.
                    if let (true, Some(open)) = (answered, at.take_if(|_| answered)) {
                        self.kept.put(open);
                    }
                    return Ok(out);
                }
                // It ended by itself before it said a word: while nobody was looking, or because it
                // doesn't know an option yet. Another one is started and told everything.
                Err(Stop::Gone { why, silent: true }) if !steps_done && (knew || (effort && why.contains("unknown option"))) => {
                    effort = knew;
                    *at = None;
                    *at = Some(self.start(&req.system, req.tools, effort)?);
                }
                // Stopped, or something went wrong. What it still knows isn't what the person saw.
                Err(stop) => {
                    *at = None;
                    return match stop {
                        Stop::Cancelled(out) => Ok(out),
                        Stop::Gone { why, .. } => Err(failure_text(&why)),
                        Stop::Failed(why) => Err(why),
                    };
                }
            }
        }
    }

    /// Waits until Claude Code itself has got to a step. `Err`: its own rules stopped or changed it.
    pub fn may_run(&self, id: &str, cancel: &AtomicBool) -> Result<(), String> {
        let mut at = self.open.lock().unwrap_or_else(|e| e.into_inner());
        let Some(open) = at.as_mut() else { return Err("Claude Code has stopped.".into()) };
        let Some(tools) = &open.tools else { return Err("Claude Code has none of Lens's tools.".into()) };
        let until = Instant::now() + CALL_WAIT;
        while !tools.called(id, TICK)? {
            if cancel.load(Ordering::Relaxed) {
                return Err("Cancelled.".into());
            }
            if Instant::now() > until {
                return Err("Claude Code never got to this step, so Lens didn't run it.".into());
            }
            match open.pipe.next(Duration::from_millis(1)) {
                Heard::Line(line) => {
                    let mut kept = true;
                    for t in read(&line) {
                        if let Told::Settled { id, text } = t {
                            tools.refuse(&id, &format!("Claude Code's own rules stopped this step: {}", crate::ai::privacy::cap(text.trim(), 200)));
                            kept = false;
                        }
                    }
                    if kept {
                        open.later.push_back(line);
                    }
                }
                Heard::Nothing => {}
                Heard::Gone(why) => return Err(failure_text(&why)),
            }
        }
        Ok(())
    }

    /// Notes that it has read text someone else wrote, and says whether it ever did.
    pub fn has_read(&self, now: bool) -> bool {
        match self.open.lock().unwrap_or_else(|e| e.into_inner()).as_mut() {
            Some(open) => {
                open.read |= now;
                open.read
            }
            None => now,
        }
    }

    /// Tells Claude Code how a step went. It goes on from there by itself.
    pub fn ended(&self, id: &str, text: &str, is_error: bool) {
        if let Some(tools) = self.open.lock().unwrap_or_else(|e| e.into_inner()).as_ref().and_then(|o| o.tools.as_ref()) {
            tools.tell(id, text, is_error);
        }
    }
}

enum Stop {
    Cancelled(Output),
    /// It has ended by itself, and whether it had said nothing at all.
    Gone { why: String, silent: bool },
    Failed(String),
}

/// Listens until it has answered (`true`) or wants steps done (`false`).
fn listen(open: &mut Open, on_text: &mut dyn FnMut(&str), cancel: &AtomicBool) -> Result<(Output, bool), Stop> {
    let mut out = Output::default();
    let mut steps: Vec<Step> = Vec::new();
    // Pieces of this message have come, so the whole of it isn't added again.
    let mut pieces = false;
    let (mut planned, mut over) = (0usize, false);
    let (mut heard, mut silent) = (Instant::now(), true);
    loop {
        if cancel.load(Ordering::Relaxed) {
            out.stop = "cancelled".into();
            return Err(Stop::Cancelled(out));
        }
        let line = match open.next(TICK) {
            Heard::Line(l) => l,
            Heard::Nothing if heard.elapsed() > QUIET => return Err(Stop::Failed("Claude Code went quiet. Try again.".into())),
            Heard::Nothing => continue,
            Heard::Gone(why) => return Err(Stop::Gone { why, silent }),
        };
        heard = Instant::now();
        for told in read(&line) {
            silent = false;
            match told {
                Told::Text(t) => {
                    pieces = true;
                    on_text(&t);
                    out.text.push_str(&t);
                }
                Told::Whole(t) if !pieces => {
                    on_text(&t);
                    out.text.push_str(&t);
                }
                Told::Whole(_) => {}
                Told::Planning => planned += 1,
                Told::Step(s) => steps.push(s),
                Told::Over { steps } => {
                    over = steps;
                    pieces = false;
                }
                // How the steps before this went: Lens told it that itself.
                Told::Settled { .. } => {}
                Told::Done { ok: true, text, usage } => {
                    if out.text.is_empty() && !text.is_empty() {
                        on_text(&text);
                        out.text = text;
                    }
                    out.usage = usage;
                    out.stop = "end_turn".into();
                    return Ok((out, true));
                }
                Told::Done { ok: false, text, .. } => return Err(Stop::Failed(failure_text(&text))),
            }
        }
        if over && !steps.is_empty() && steps.len() >= planned {
            if let Some(t) = &open.tools {
                t.plan(&steps);
            }
            out.tool_calls = steps;
            out.stop = "tool_use".into();
            return Ok((out, false));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai::providers::{ChatMessage, Role};

    /// What the stand-in for Claude Code does with one thing said.
    #[derive(Clone)]
    enum Turn {
        Says(&'static str),
        /// Wants these done (id, tool, arguments), then says how they went.
        Does(Vec<(&'static str, &'static str, Value)>),
        /// Wants one done, and a rule of the person's stops it.
        Stopped(&'static str, &'static str),
        /// Says this much, then no more.
        Hangs(&'static str),
        /// Ends without an answer, with this on the way out.
        Dies(&'static str),
        Fails(&'static str),
    }

    #[derive(Default, Clone)]
    struct Seen {
        args: Vec<Vec<String>>,
        env: Vec<(String, String)>,
        said: Vec<String>,
        ended: usize,
    }

    struct Stand {
        turns: Arc<Mutex<VecDeque<Turn>>>,
        seen: Arc<Mutex<Seen>>,
    }

    struct StandPipe {
        turns: Arc<Mutex<VecDeque<Turn>>>,
        seen: Arc<Mutex<Seen>>,
        config: Option<Value>,
        print: Option<mpsc::Sender<String>>,
        lines: mpsc::Receiver<String>,
        why: String,
    }

    impl Starter for Stand {
        fn start(&self, _exe: &Path, args: &[String], env: &[(String, String)], _dir: &Path) -> Result<Box<dyn Pipe>, String> {
            let file = |name: &str| args.iter().position(|a| a == name).map(|i| std::fs::read_to_string(&args[i + 1]).unwrap());
            assert_eq!(file("--system-prompt-file").as_deref(), Some("Be Buddy."));
            let mut seen = self.seen.lock().unwrap();
            seen.args.push(args.to_vec());
            seen.env = env.to_vec();
            let (print, lines) = mpsc::channel();
            let config = file("--mcp-config").map(|c| serde_json::from_str(&c).unwrap());
            Ok(Box::new(StandPipe { turns: self.turns.clone(), seen: self.seen.clone(), config, print: Some(print), lines, why: String::new() }))
        }
    }

    /// A step's call, as Claude Code makes it. Gives back how the step went.
    fn call(config: &Value, id: &str, name: &str, args: &Value) -> String {
        use std::io::{Read, Write};
        let lens = &config["mcpServers"]["lens"];
        let host = lens["url"].as_str().unwrap().trim_start_matches("http://").trim_end_matches("/mcp").to_string();
        let body = json!({ "jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": { "name": name, "arguments": args, "_meta": { "claudecode/toolUseId": id } } }).to_string();
        let mut s = std::net::TcpStream::connect(&host).unwrap();
        write!(s, "POST /mcp HTTP/1.1\r\nHost: {host}\r\nAuthorization: {}\r\nContent-Length: {}\r\n\r\n{body}", lens["headers"]["Authorization"].as_str().unwrap(), body.len()).unwrap();
        let mut all = String::new();
        s.read_to_string(&mut all).unwrap();
        let v: Value = serde_json::from_str(all.lines().find_map(|l| l.strip_prefix("data: ")).unwrap()).unwrap();
        v["result"]["content"][0]["text"].as_str().unwrap().to_string()
    }

    fn planning(steps: &[(&'static str, &'static str, Value)]) -> Vec<String> {
        let mut v: Vec<String> = steps.iter().map(|_| json!({ "type": "stream_event", "event": { "type": "content_block_start", "content_block": { "type": "tool_use" } } }).to_string()).collect();
        // One line for each block of a message, as it prints them.
        v.extend(steps.iter().map(|(id, name, args)| json!({ "type": "assistant", "message": { "content": [{ "type": "tool_use", "id": id, "name": format!("{PREFIX}{name}"), "input": args }] } }).to_string()));
        v.push(json!({ "type": "stream_event", "event": { "type": "message_delta", "delta": { "stop_reason": "tool_use" } } }).to_string());
        v
    }
    fn saying(text: &str) -> Vec<String> {
        vec![
            json!({ "type": "stream_event", "event": { "type": "content_block_delta", "delta": { "type": "text_delta", "text": text } } }).to_string(),
            json!({ "type": "assistant", "message": { "content": [{ "type": "text", "text": text }] } }).to_string(),
            json!({ "type": "stream_event", "event": { "type": "message_delta", "delta": { "stop_reason": "end_turn" } } }).to_string(),
        ]
    }
    fn done() -> String {
        json!({ "type": "result", "subtype": "success", "is_error": false, "result": "", "usage": { "input_tokens": 3, "cache_read_input_tokens": 4, "output_tokens": 2 } }).to_string()
    }

    impl Pipe for StandPipe {
        fn send(&mut self, line: String) {
            let v: Value = serde_json::from_str(&line).unwrap();
            self.seen.lock().unwrap().said.push(v["message"]["content"][0]["text"].as_str().unwrap().into());
            let turn = self.turns.lock().unwrap().pop_front().expect("nothing left to say");
            let Some(print) = self.print.clone() else { return };
            let all = |lines: Vec<String>| lines.into_iter().for_each(|l| print.send(l).unwrap());
            match turn {
                Turn::Says(text) => {
                    all(saying(text));
                    all(vec![done()]);
                }
                Turn::Does(steps) => {
                    all(planning(&steps));
                    let config = self.config.clone().expect("it has no tools");
                    std::thread::spawn(move || {
                        let went: Vec<String> = steps.iter().map(|(id, name, args)| call(&config, id, name, args)).collect();
                        let mut lines = vec![json!({ "type": "user", "message": { "content": [{ "type": "tool_result", "tool_use_id": steps[0].0, "content": went[0] }] } }).to_string()];
                        lines.extend(saying(&went.join(" ")));
                        lines.push(done());
                        lines.into_iter().for_each(|l| drop(print.send(l)));
                    });
                }
                Turn::Stopped(id, why) => {
                    all(planning(&[(id, "show_desktop", json!({}))]));
                    all(vec![json!({ "type": "user", "message": { "content": [{ "type": "tool_result", "tool_use_id": id, "is_error": true, "content": [{ "type": "text", "text": why }] }] } }).to_string()]);
                    all(saying("I couldn't."));
                    all(vec![done()]);
                }
                Turn::Hangs(text) => all(saying(text)[..1].to_vec()),
                Turn::Dies(why) => {
                    self.why = why.into();
                    self.print = None;
                }
                Turn::Fails(why) => all(vec![json!({ "type": "result", "subtype": "error_during_execution", "is_error": true, "result": why }).to_string()]),
            }
        }
        fn next(&mut self, wait: Duration) -> Heard {
            match self.lines.recv_timeout(wait) {
                Ok(l) => Heard::Line(l),
                Err(mpsc::RecvTimeoutError::Timeout) => Heard::Nothing,
                Err(mpsc::RecvTimeoutError::Disconnected) => Heard::Gone(self.why.clone()),
            }
        }
    }
    impl Drop for StandPipe {
        fn drop(&mut self) {
            self.seen.lock().unwrap().ended += 1;
        }
    }

    /// A person talking with Claude through one stand-in.
    struct Talk {
        starter: Arc<Stand>,
        kept: Arc<Kept>,
        dir: PathBuf,
        go: AtomicBool,
    }

    impl Talk {
        fn new(turns: Vec<Turn>) -> Self {
            static N: AtomicU64 = AtomicU64::new(0);
            let dir = std::env::temp_dir().join(format!("lens-claude-talk-{}-{}", std::process::id(), N.fetch_add(1, Ordering::Relaxed)));
            // A run that was stopped halfway may have left one, and the PC gives its number out again.
            let _ = std::fs::remove_dir_all(&dir);
            Talk { starter: Arc::new(Stand { turns: Arc::new(Mutex::new(turns.into())), seen: Arc::default() }), kept: Kept::new(Duration::from_secs(30)), dir, go: AtomicBool::new(false) }
        }
        fn part(&self, id: &str, more: &str) -> Talking {
            let part = TalkPart { id: id.into(), more: more.into(), which: String::new() };
            Talking { part, exe: "/x/claude".into(), dir: self.dir.clone(), starter: self.starter.clone(), kept: self.kept.clone(), open: Mutex::new(None) }
        }
        fn req(all: &str, tools: bool) -> ChatRequest {
            ChatRequest { system: "Be Buddy.".into(), messages: vec![ChatMessage::user_text(all)], tools, max_tokens: 800 }
        }
        /// Asks one thing with no steps in it.
        fn ask(&self, id: &str, all: &str, more: &str) -> Result<Output, String> {
            self.part(id, more).complete(&Self::req(all, false), &mut |_| {}, &self.go)
        }
        fn seen(&self) -> Seen {
            self.starter.seen.lock().unwrap().clone()
        }
        fn files(&self) -> usize {
            std::fs::read_dir(&self.dir).map(|d| d.count()).unwrap_or(0)
        }
    }
    impl Drop for Talk {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.dir);
        }
    }

    #[test]
    fn the_command_line_holds_nothing_the_person_said_and_no_tools_but_lens_own() {
        let sys = Path::new("/x/talk-1-instructions.md");
        let talk = args("", sys, None);
        let has = |v: &[String], pair: [&str; 2]| v.windows(2).any(|w| w[0] == pair[0] && w[1] == pair[1]);
        assert!(has(&talk, ["--tools", ""]) && has(&talk, ["--disallowedTools", "*"]) && talk.contains(&"--strict-mcp-config".to_string()));
        assert!(has(&talk, ["--model", "sonnet"]) && has(&talk, ["--effort", "low"]));
        let act = args("careful", sys, Some(Path::new("/x/talk-1-tools.json")));
        assert!(has(&act, ["--tools", ""]) && has(&act, ["--allowedTools", "mcp__lens"]) && has(&act, ["--mcp-config", "/x/talk-1-tools.json"]));
        assert!(has(&act, ["--permission-mode", "dontAsk"]) && has(&act, ["--model", "opus"]) && !act.contains(&"--disallowedTools".to_string()));
        assert!(has(&args("quick", sys, None), ["--model", "haiku"]));
        assert!(!args("own", sys, None).contains(&"--model".to_string()));
        assert_eq!(args("; rm -rf", sys, None), talk, "a name that isn't known is the usual one");
        for v in [&talk, &act] {
            // The person's own sign-in, settings and hooks stay theirs.
            assert!(!v.iter().any(|a| a.contains("api-key") || a.contains("bare") || a.contains("setting-sources") || a.contains("skip-permissions")), "{v:?}");
        }
        let env = env_for(Some("corp.example".into()));
        assert!(env.iter().any(|(k, v)| k == "NO_PROXY" && v == "corp.example,127.0.0.1,localhost"));
        assert!(env.iter().any(|(k, v)| k == "MCP_TOOL_TIMEOUT" && v.parse::<u64>().unwrap() > 600_000));
        assert!(!env.iter().any(|(k, _)| k.contains("KEY") || k.contains("TOKEN")));
    }

    #[test]
    fn a_talk_keeps_one_open_and_tells_it_only_what_is_new() {
        let t = Talk::new(vec![Turn::Says("Hello."), Turn::Says("Blue."), Turn::Says("Hi again.")]);
        let mut pieces = String::new();
        let out = t.part("a", "hi").complete(&Talk::req("All about Buddy. hi", false), &mut |p| pieces.push_str(p), &t.go).unwrap();
        assert_eq!((out.text.as_str(), pieces.as_str(), out.stop.as_str()), ("Hello.", "Hello.", "end_turn"));
        assert_eq!(out.usage, Some(Usage { input_tokens: 7, output_tokens: 2 }));
        assert_eq!(t.ask("a", "All about Buddy. hi. Hello. what colour?", "what colour?").unwrap().text, "Blue.");
        assert_eq!(t.seen().said, ["All about Buddy. hi", "what colour?"]);
        assert_eq!((t.seen().args.len(), t.seen().ended), (1, 0), "one Claude Code for both");
        // Another talk: the one before is ended, and the new one is told everything.
        assert_eq!(t.ask("b", "All about Buddy. hi", "hi").unwrap().text, "Hi again.");
        assert_eq!(t.seen().said[2], "All about Buddy. hi");
        assert_eq!((t.seen().args.len(), t.seen().ended), (2, 1));
        assert_eq!(t.files(), 1, "only the instructions of the one that is open");
        t.kept.end("a");
        assert_eq!(t.seen().ended, 1, "that one is over already");
        t.kept.end("b");
        assert_eq!((t.seen().ended, t.files()), (2, 0));
    }

    #[test]
    fn what_was_attached_to_an_ask_is_told_to_one_that_knows_the_talk() {
        let t = Talk::new(vec![Turn::Says("Hello."), Turn::Says("It makes text bold."), Turn::Says("Any time.")]);
        t.ask("a", "All about Buddy. hi", "hi").unwrap();
        let attached = AiContext { selection: Some("That's \"Bold\", a button in Word.".into()), ..Default::default() }.render();
        t.ask("a", &format!("All about Buddy. hi. Hello. Tell me more about this button.{attached}"), "Tell me more about this button.").unwrap();
        t.ask("a", "All about Buddy. thanks", "thanks").unwrap();
        assert_eq!(t.seen().said[1..], [format!("Tell me more about this button.{attached}"), "thanks".to_string()]);
        assert!(attached.contains("<selection>That's \"Bold\", a button in Word.</selection>"));
    }

    #[test]
    fn one_can_be_ready_before_the_first_thing_is_said() {
        let t = Talk::new(vec![Turn::Says("Hello.")]);
        t.part("a", "").ready("Be Buddy.", true).unwrap();
        t.part("a", "").ready("Be Buddy.", true).unwrap();
        assert_eq!((t.seen().args.len(), t.seen().said.len()), (1, 0), "started once, and told nothing");
        t.part("a", "hi").complete(&Talk::req("All about Buddy. hi", true), &mut |_| {}, &t.go).unwrap();
        assert_eq!(t.seen().said, ["All about Buddy. hi"]);
        assert_eq!(t.seen().args.len(), 1);
    }

    #[test]
    fn a_step_runs_when_it_gets_to_it_and_it_hears_how_it_went() {
        let open = |id, name| (id, "launch_app", json!({ "name": name }));
        let t = Talk::new(vec![Turn::Does(vec![open("t1", "Notepad"), open("t2", "Paint")]), Turn::Says("You're welcome.")]);
        let part = t.part("a", "open both");
        let req = Talk::req("All about Buddy. open both", true);
        let out = part.complete(&req, &mut |_| {}, &t.go).unwrap();
        assert_eq!(out.stop, "tool_use");
        let planned: Vec<Step> = [open("t1", "Notepad"), open("t2", "Paint")].into_iter().map(|(id, name, args)| (id.into(), name.into(), args)).collect();
        assert_eq!(out.tool_calls, planned);
        assert!(t.seen().args[0].contains(&"--mcp-config".to_string()));
        for (id, went, bad) in [("t1", "Opened Notepad.", false), ("t2", "The person said no.", true)] {
            part.may_run(id, &t.go).unwrap();
            part.ended(id, went, bad);
        }
        assert!(part.has_read(true) && part.has_read(false), "what it read stays with it");
        let mut again = req.clone();
        again.messages.push(ChatMessage { role: Role::User, content: vec![Block::ToolResult { id: "t1".into(), content: "Opened Notepad.".into(), is_error: false }] });
        let out = part.complete(&again, &mut |_| {}, &t.go).unwrap();
        assert_eq!(out.text, "Opened Notepad. The person said no.");
        assert_eq!(t.seen().said.len(), 1, "it went on by itself");
        // The next ask goes to the same one, which still knows what it read.
        let next = t.part("a", "thanks");
        next.complete(&Talk::req("everything", true), &mut |_| {}, &t.go).unwrap();
        assert_eq!(t.seen().said[1], "thanks");
        assert!(t.kept.slot().open.as_ref().is_some_and(|(o, _)| o.read));
    }

    #[test]
    fn a_step_a_rule_of_the_persons_stopped_is_not_run() {
        let t = Talk::new(vec![Turn::Stopped("t1", "No windows today.")]);
        let part = t.part("a", "hide them");
        let req = Talk::req("hide them", true);
        assert_eq!(part.complete(&req, &mut |_| {}, &t.go).unwrap().tool_calls.len(), 1);
        let why = part.may_run("t1", &t.go).unwrap_err();
        assert_eq!(why, "Claude Code's own rules stopped this step: No windows today.");
        assert!(part.may_run("t9", &t.go).is_err(), "nor is one nobody planned");
        // Nothing it printed meanwhile is lost.
        let mut again = req.clone();
        again.messages.push(ChatMessage { role: Role::User, content: vec![Block::ToolResult { id: "t1".into(), content: why, is_error: true }] });
        assert_eq!(part.complete(&again, &mut |_| {}, &t.go).unwrap().text, "I couldn't.");
    }

    #[test]
    fn stop_ends_it_and_the_next_ask_tells_everything_again() {
        let t = Talk::new(vec![Turn::Hangs("Let me th"), Turn::Says("Sure.")]);
        let stop = AtomicBool::new(false);
        let out = t.part("a", "hi").complete(&Talk::req("everything", false), &mut |_| stop.store(true, Ordering::Relaxed), &stop).unwrap();
        assert_eq!((out.text.as_str(), out.stop.as_str()), ("Let me th", "cancelled"));
        assert_eq!((t.seen().ended, t.files()), (1, 0));
        assert_eq!(t.ask("a", "everything, and more", "more").unwrap().text, "Sure.");
        assert_eq!(t.seen().said[1], "everything, and more");
        assert_eq!(t.seen().args.len(), 2);
    }

    #[test]
    fn one_that_ended_while_nobody_looked_is_started_again_once() {
        let t = Talk::new(vec![Turn::Says("Hello."), Turn::Dies("it was updated"), Turn::Says("Here again."), Turn::Dies(""), Turn::Dies("Not logged in · Please run /login")]);
        t.ask("a", "everything", "hi").unwrap();
        assert_eq!(t.ask("a", "all of it", "and?").unwrap().text, "Here again.");
        assert_eq!(t.seen().said, ["everything", "and?", "all of it"]);
        let why = t.ask("a", "all of it", "and then?").unwrap_err();
        assert_eq!(why, crate::ai::providers::claude_plan::SIGN_IN);
        assert_eq!((t.seen().args.len(), t.seen().ended, t.files()), (3, 3, 0));
    }

    #[test]
    fn an_older_claude_code_runs_without_the_option_it_does_not_know() {
        let t = Talk::new(vec![Turn::Dies("error: unknown option '--effort'"), Turn::Says("Hello."), Turn::Says("Yes.")]);
        assert_eq!(t.ask("a", "everything", "hi").unwrap().text, "Hello.");
        assert_eq!(t.ask("a", "everything", "still?").unwrap().text, "Yes.");
        let seen = t.seen();
        assert_eq!(seen.args.len(), 2);
        assert!(seen.args[0].contains(&"--effort".to_string()) && !seen.args[1].contains(&"--effort".to_string()) && !seen.args[1].contains(&"low".to_string()));
        assert_eq!(seen.said, ["everything", "everything", "still?"]);
    }

    #[test]
    fn a_failure_is_told_in_lens_words_and_ends_it() {
        let t = Talk::new(vec![Turn::Fails("You've hit your usage limit")]);
        assert!(t.ask("a", "everything", "hi").unwrap_err().contains("limit"));
        assert_eq!((t.seen().ended, t.files()), (1, 0));
    }

    #[test]
    fn a_quiet_one_is_ended_and_a_used_one_is_not() {
        let mut t = Talk::new(vec![Turn::Says("One."), Turn::Says("Two.")]);
        t.kept = Kept::new(Duration::from_millis(300));
        t.ask("a", "everything", "hi").unwrap();
        std::thread::sleep(Duration::from_millis(200));
        t.ask("a", "everything", "and?").unwrap();
        std::thread::sleep(Duration::from_millis(200));
        assert_eq!((t.seen().args.len(), t.seen().ended), (1, 0), "spoken to in the meantime");
        let until = Instant::now() + Duration::from_secs(5);
        while t.seen().ended == 0 && Instant::now() < until {
            std::thread::sleep(Duration::from_millis(20));
        }
        assert_eq!((t.seen().ended, t.files()), (1, 0));
        assert!(!t.kept.slot().watched);
    }

    /// The Claude Code on this PC's PATH, with a stand-in for Claude itself (tools/e2e/claude-api.mjs)
    /// and a home folder of its own, so no sign-in is used and nothing is asked of Claude. Needs Node:
    /// `cargo test --lib claude_talk -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn live_the_real_claude_code_keeps_a_talk_and_takes_steps() {
        use std::io::{BufRead, BufReader};
        use std::process::{Child, Command, Stdio};
        struct Api(Child);
        impl Drop for Api {
            fn drop(&mut self) {
                let _ = self.0.kill();
                let _ = self.0.wait();
            }
        }
        struct AtTheStandIn(Vec<(String, String)>, Arc<Mutex<usize>>);
        impl Starter for AtTheStandIn {
            fn start(&self, exe: &Path, args: &[String], env: &[(String, String)], dir: &Path) -> Result<Box<dyn Pipe>, String> {
                *self.1.lock().unwrap() += 1;
                ProcessStarter.start(exe, args, &[env, &self.0].concat(), dir)
            }
        }
        let script = Path::new(env!("CARGO_MANIFEST_DIR")).join("../tools/e2e/claude-api.mjs");
        let mut api = Api(Command::new("node").arg(script).stdout(Stdio::piped()).spawn().expect("node"));
        let mut said = BufReader::new(api.0.stdout.take().unwrap()).lines().map_while(Result::ok);
        let port = said.next().and_then(|l| l.strip_prefix("port ").map(String::from)).expect("the stand-in's port");
        std::thread::spawn(move || said.for_each(|l| println!("      {l}")));

        let t = Talk::new(Vec::new());
        let home = t.dir.join("home");
        std::fs::create_dir_all(&home).unwrap();
        let at = |s: &str| (s.to_string(), home.to_string_lossy().into_owned());
        let env = vec![at("HOME"), at("USERPROFILE"), at("CLAUDE_CONFIG_DIR"), ("ANTHROPIC_BASE_URL".into(), format!("http://127.0.0.1:{port}")), ("ANTHROPIC_API_KEY".into(), "made-up".into())];
        let starts = Arc::new(Mutex::new(0));
        let starter = Arc::new(AtTheStandIn(env, starts.clone()));
        let exe = super::super::claude_plan::locate().expect("Claude Code on PATH");
        let part = |more: &str| {
            let part = TalkPart { id: "live".into(), more: more.into(), which: String::new() };
            Talking { part, exe: exe.clone(), dir: t.dir.clone(), starter: starter.clone(), kept: t.kept.clone(), open: Mutex::new(None) }
        };
        let ask = |talking: &Talking, req: &ChatRequest| {
            let (from, mut first) = (Instant::now(), None);
            let out = talking.complete(req, &mut |_| _ = first.get_or_insert(from.elapsed()), &t.go).unwrap();
            println!("{:>5} ms, first word after {:?} ms: {:?} {:?}", from.elapsed().as_millis(), first.map(|d| d.as_millis()), out.text, out.tool_calls);
            out
        };

        part("").ready("Be Buddy.", true).unwrap();
        assert_eq!(ask(&part("hi"), &Talk::req("All about Buddy.\n\nPerson: hi", true)).text, "Heard 1: hi");
        assert_eq!(ask(&part("Person: and?"), &Talk::req("everything", true)).text, "Heard 2: and?");

        let step = part(r#"Person: would you use launch_app {"name":"Notepad"} for me"#);
        let req = Talk::req("everything", true);
        let out = ask(&step, &req);
        let [(id, name, args)] = out.tool_calls.as_slice() else { panic!("one step: {out:?}") };
        assert_eq!((name.as_str(), args), ("launch_app", &json!({ "name": "Notepad" })));
        step.may_run(id, &t.go).unwrap();
        step.ended(id, "Opened Notepad.", false);
        let mut on = req.clone();
        on.messages.push(ChatMessage { role: Role::User, content: vec![Block::ToolResult { id: id.clone(), content: "Opened Notepad.".into(), is_error: false }] });
        assert_eq!(ask(&step, &on).text, "It said: Opened Notepad.");
        assert_eq!(ask(&part("Person: thanks"), &req).text, "Heard 4: thanks");
        assert_eq!(*starts.lock().unwrap(), 1, "one Claude Code for all of it");
        t.kept.end("live");
        assert!(t.kept.slot().open.is_none());
    }

    #[test]
    fn lines_that_are_no_part_of_the_talk_are_left_out() {
        for l in [
            "",
            "not json",
            r#"{"type":"system","subtype":"init","tools":[]}"#,
            r#"{"type":"tool_progress","tool_use_id":"t1","elapsed_time_seconds":30}"#,
            r#"{"type":"stream_event","parent_tool_use_id":"t1","event":{"type":"content_block_delta","delta":{"type":"text_delta","text":"x"}}}"#,
            r#"{"type":"stream_event","event":{"type":"content_block_delta","delta":{"type":"thinking_delta","thinking":"hm"}}}"#,
        ] {
            assert!(read(l).is_empty(), "{l}");
        }
        let step = read(r#"{"type":"assistant","message":{"content":[{"type":"tool_use","id":"t1","name":"mcp__lens__set_volume"}]}}"#);
        assert_eq!(step, [Told::Step(("t1".into(), "set_volume".into(), json!({})))]);
    }
}
