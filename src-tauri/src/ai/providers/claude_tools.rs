//! Lens's tools, offered to the Claude Code that a talk keeps open (`claude_talk`).
//!
//! A small MCP server on 127.0.0.1, behind a random key that only that one Claude Code is given,
//! for as long as it runs. **It runs nothing.** The steps are read from what Claude Code prints and
//! go through `ai::run_request` like any other AI's: the checks, the safety gate, "Needs your OK",
//! Pause, Stop, Undo. A `tools/call` that arrives here only says that Claude Code has really got to
//! that step, and waits to be told how it went. A call for a step that was never planned is
//! refused, so knowing the address and the key does nothing by itself.
//!
//! docs/plans/claude-plan-chat.md, "A talk that stays open, and that can act".

use crate::ai::tools;
use serde_json::{json, Value};
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{SocketAddr, TcpListener, TcpStream};
use std::path::Path;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Condvar, Mutex, MutexGuard};
use std::time::{Duration, Instant};

/// The name Claude Code knows this server by, and what its tools are called there.
pub const SERVER: &str = "lens";
pub const PREFIX: &str = "mcp__lens__";

/// A sign of life this often while a call waits, so nothing on the way takes it for dead.
const BEAT: Duration = Duration::from_secs(5);
/// How long a call may be here before what Claude Code printed about its step has been read.
const UNPLANNED: Duration = Duration::from_secs(10);
/// A call waits at most this long for its step: longer than a card, which gives up after 2 minutes.
const LONGEST: Duration = Duration::from_secs(14 * 60);
const MAX_HEAD: usize = 32 * 1024;
const MAX_BODY: usize = 2 * 1024 * 1024;
const MAX_CONNECTIONS: usize = 16;

/// What Claude Code answers when its own rules, or a hook of the person's, changed a step.
pub const CHANGED: &str = "Claude Code changed this step on the way, so Lens didn't run it.";

/// A step Claude planned: its id, the tool (Lens's own name for it) and the arguments.
pub type Step = (String, String, Value);

#[derive(Debug, Clone, PartialEq)]
enum At {
    /// Planned. Its call hasn't come yet.
    Planned,
    /// Its call is here and waits.
    Called,
    /// It won't be run, and why.
    Refused(String),
}

struct Planned {
    step: Step,
    at: At,
    /// How it went, and whether that is an error.
    told: Option<(String, bool)>,
}

#[derive(Default)]
struct Board {
    steps: Vec<Planned>,
    over: bool,
}

#[derive(Default)]
struct Shared {
    board: Mutex<Board>,
    moved: Condvar,
    over: AtomicBool,
    connections: AtomicUsize,
}

impl Shared {
    fn board(&self) -> MutexGuard<'_, Board> {
        self.board.lock().unwrap_or_else(|e| e.into_inner())
    }
    fn wait<'a>(&self, g: MutexGuard<'a, Board>, long: Duration) -> MutexGuard<'a, Board> {
        self.moved.wait_timeout(g, long).unwrap_or_else(|e| e.into_inner()).0
    }

    /// The step a call is for: by the id Claude Code gives along, or, where it gives none, the
    /// first one still without a call that is the same. Marks it as called, or as changed.
    fn claim(&self, id: Option<&str>, name: &str, args: &Value) -> Option<usize> {
        let mut b = self.board();
        let until = Instant::now() + UNPLANNED;
        loop {
            let found = b.steps.iter().position(|p| match id {
                Some(id) => p.step.0 == id,
                None => p.at == At::Planned && p.step.1 == name && p.step.2 == *args,
            });
            if let Some(i) = found {
                let p = &mut b.steps[i];
                if p.at == At::Planned {
                    p.at = if p.step.1 == name && p.step.2 == *args { At::Called } else { At::Refused(CHANGED.into()) };
                }
                self.moved.notify_all();
                return Some(i);
            }
            let left = until.saturating_duration_since(Instant::now());
            if left.is_zero() || b.over {
                return None;
            }
            b = self.wait(b, left);
        }
    }

    /// How step `i` went, waiting for it up to `long`. `None`: nothing yet.
    fn told(&self, i: usize, long: Duration) -> Option<(String, bool)> {
        let mut b = self.board();
        let until = Instant::now() + long;
        loop {
            if b.over {
                return Some(("Stopped.".into(), true));
            }
            let p = b.steps.get(i)?;
            if let Some(t) = &p.told {
                return Some(t.clone());
            }
            if let At::Refused(why) = &p.at {
                return Some((why.clone(), true));
            }
            let left = until.saturating_duration_since(Instant::now());
            if left.is_zero() {
                return None;
            }
            b = self.wait(b, left);
        }
    }
}

/// The server, open for one Claude Code. Dropping it closes it.
pub struct ToolServer {
    shared: Arc<Shared>,
    addr: SocketAddr,
    key: String,
}

impl ToolServer {
    pub fn start() -> Result<Self, String> {
        let trouble = |_| "Couldn't offer Lens's tools to Claude Code.".to_string();
        let listener = TcpListener::bind(("127.0.0.1", 0)).map_err(trouble)?;
        let addr = listener.local_addr().map_err(trouble)?;
        let key = crate::win_mcp::random_token()?;
        let shared = Arc::new(Shared::default());
        let server = ToolServer { shared: shared.clone(), addr, key: key.clone() };
        std::thread::Builder::new()
            .name("lens-claude-tools".into())
            .spawn(move || {
                for stream in listener.incoming() {
                    if shared.over.load(Ordering::SeqCst) {
                        return;
                    }
                    let Ok(stream) = stream else { continue };
                    if shared.connections.fetch_add(1, Ordering::SeqCst) >= MAX_CONNECTIONS {
                        shared.connections.fetch_sub(1, Ordering::SeqCst);
                        continue;
                    }
                    let (shared, key) = (shared.clone(), key.clone());
                    crate::failsafe::thread::spawn(move || {
                        // Counted down on the way out even if this panics.
                        struct Slot<'a>(&'a Shared);
                        impl Drop for Slot<'_> {
                            fn drop(&mut self) {
                                self.0.connections.fetch_sub(1, Ordering::SeqCst);
                            }
                        }
                        let _slot = Slot(&shared);
                        // A connection that breaks off is Claude Code's to make again.
                        let _ = serve(stream, addr, &key, &shared);
                    });
                }
            })
            .map_err(|_| "Couldn't offer Lens's tools to Claude Code.".to_string())?;
        Ok(server)
    }

    /// What Claude Code reads to find this server (`--mcp-config`).
    pub fn config(&self) -> String {
        json!({ "mcpServers": { SERVER: {
            "type": "http",
            "url": format!("http://{}/mcp", self.addr),
            "headers": { "Authorization": format!("Bearer {}", self.key) },
            "timeout": LONGEST.as_millis() as u64,
        } } })
        .to_string()
    }

    /// The limit Claude Code puts on one call, for this run (`MCP_TOOL_TIMEOUT`).
    pub fn limit_ms() -> String {
        LONGEST.as_millis().to_string()
    }

    /// Claude has planned these. Their calls are let in from now on.
    pub fn plan(&self, steps: &[Step]) {
        let mut b = self.shared.board();
        b.steps.extend(steps.iter().map(|s| Planned { step: s.clone(), at: At::Planned, told: None }));
        self.shared.moved.notify_all();
    }

    /// Whether the call for a step has come, waiting for it up to `long`. `Err`: it won't be run, and why.
    pub fn called(&self, id: &str, long: Duration) -> Result<bool, String> {
        let mut b = self.shared.board();
        let until = Instant::now() + long;
        loop {
            match b.steps.iter().find(|p| p.step.0 == id).map(|p| &p.at) {
                Some(At::Called) => return Ok(true),
                Some(At::Refused(why)) => return Err(why.clone()),
                Some(At::Planned) => {}
                None => return Err("Lens doesn't know this step.".into()),
            }
            let left = until.saturating_duration_since(Instant::now());
            if left.is_zero() || b.over {
                return Ok(false);
            }
            b = self.shared.wait(b, left);
        }
    }

    /// Claude Code settled a step by itself (a rule or a hook of the person's): its call won't come.
    pub fn refuse(&self, id: &str, why: &str) {
        let mut b = self.shared.board();
        if let Some(p) = b.steps.iter_mut().find(|p| p.step.0 == id && p.at == At::Planned) {
            p.at = At::Refused(why.into());
        }
        self.shared.moved.notify_all();
    }

    /// How a step went. The call that waits for it is answered.
    pub fn tell(&self, id: &str, text: &str, is_error: bool) {
        let mut b = self.shared.board();
        if let Some(p) = b.steps.iter_mut().find(|p| p.step.0 == id && p.told.is_none()) {
            p.told = Some((text.into(), is_error));
        }
        self.shared.moved.notify_all();
    }

    /// The next thing said starts with nothing planned. Whatever still waits is let go.
    pub fn clear(&self) {
        let mut b = self.shared.board();
        for p in b.steps.iter_mut() {
            p.told.get_or_insert_with(|| ("Stopped.".into(), true));
            if p.at == At::Planned {
                p.at = At::Refused("Stopped.".into());
            }
        }
        self.shared.moved.notify_all();
    }

    #[cfg(test)]
    fn at(&self) -> (SocketAddr, &str) {
        (self.addr, &self.key)
    }
}

impl Drop for ToolServer {
    fn drop(&mut self) {
        self.shared.board().over = true;
        self.shared.over.store(true, Ordering::SeqCst);
        self.shared.moved.notify_all();
        crate::wake::nudge_listener(self.addr);
    }
}

/// Lens's tools as MCP lists them. The same ones, with the same words, every AI in Lens gets.
fn listed() -> Vec<Value> {
    tools::anthropic_tools()
        .into_iter()
        .map(|t| json!({ "name": t["name"], "description": t["description"], "inputSchema": t["input_schema"] }))
        .collect()
}

struct Asked {
    method: String,
    path: String,
    host: String,
    key: String,
    origin: bool,
    body: String,
}

/// Reads one HTTP request. `None` when it isn't one, or is larger than anything Claude Code sends.
fn read_request(r: &mut impl BufRead) -> std::io::Result<Option<Asked>> {
    let mut head = Vec::new();
    let mut lines: Vec<String> = Vec::new();
    loop {
        let from = head.len();
        if r.by_ref().take((MAX_HEAD - from) as u64).read_until(b'\n', &mut head)? == 0 {
            return Ok(None);
        }
        let line = String::from_utf8_lossy(&head[from..]).trim_end().to_string();
        if line.is_empty() {
            break;
        }
        lines.push(line);
    }
    let Some(first) = lines.first() else { return Ok(None) };
    let mut words = first.split(' ');
    let (method, path) = (words.next().unwrap_or("").to_string(), words.next().unwrap_or("").to_string());
    let header = |name: &str| lines[1..].iter().filter_map(|l| l.split_once(':')).find(|(k, _)| k.trim().eq_ignore_ascii_case(name)).map(|(_, v)| v.trim().to_string());
    let long = header("content-length").and_then(|v| v.parse::<usize>().ok()).unwrap_or(0);
    if long > MAX_BODY {
        return Ok(None);
    }
    let mut body = vec![0u8; long];
    r.read_exact(&mut body)?;
    let key = header("authorization").and_then(|v| v.strip_prefix("Bearer ").map(str::to_string)).unwrap_or_default();
    Ok(Some(Asked {
        method,
        path,
        host: header("host").unwrap_or_default(),
        key,
        origin: header("origin").is_some(),
        body: String::from_utf8_lossy(&body).into_owned(),
    }))
}

fn send(w: &mut impl Write, status: &str, kind: &str, body: &str) -> std::io::Result<()> {
    write!(w, "HTTP/1.1 {status}\r\nContent-Type: {kind}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}", body.len())?;
    w.flush()
}

fn send_json(w: &mut impl Write, body: Value) -> std::io::Result<()> {
    send(w, "200 OK", "application/json", &body.to_string())
}

/// Answers one request, then closes the connection.
fn serve(stream: TcpStream, addr: SocketAddr, key: &str, shared: &Shared) -> std::io::Result<()> {
    stream.set_read_timeout(Some(Duration::from_secs(10)))?;
    stream.set_write_timeout(Some(Duration::from_secs(10)))?;
    let mut w = stream.try_clone()?;
    let Some(asked) = read_request(&mut BufReader::new(stream))? else { return send(&mut w, "400 Bad Request", "text/plain", "") };
    // A web page can reach this address too: it can't know the key, and it always says where it is from.
    if asked.origin || asked.host != addr.to_string() || asked.path != "/mcp" || !crate::win_mcp::token_eq(&asked.key, key) {
        return send(&mut w, "403 Forbidden", "text/plain", "");
    }
    if asked.method != "POST" {
        return send(&mut w, "405 Method Not Allowed", "text/plain", "");
    }
    let Ok(ask) = serde_json::from_str::<Value>(&asked.body) else { return send(&mut w, "400 Bad Request", "text/plain", "") };
    let Some(id) = ask.get("id").filter(|v| !v.is_null()).cloned() else { return send(&mut w, "202 Accepted", "text/plain", "") };
    let result = |v: Value| json!({ "jsonrpc": "2.0", "id": id, "result": v });
    match ask["method"].as_str().unwrap_or("") {
        "initialize" => {
            let theirs = ask["params"]["protocolVersion"].as_str().unwrap_or("");
            let version = crate::win_mcp::LEGACY_VERSIONS.iter().find(|v| **v == theirs).unwrap_or(&crate::win_mcp::LEGACY_VERSIONS[0]);
            let info = json!({ "name": SERVER, "title": "Lens", "version": env!("CARGO_PKG_VERSION") });
            send_json(&mut w, result(json!({ "protocolVersion": version, "capabilities": { "tools": {} }, "serverInfo": info })))
        }
        "ping" => send_json(&mut w, result(json!({}))),
        "tools/list" => send_json(&mut w, result(json!({ "tools": listed() }))),
        "tools/call" => {
            let p = &ask["params"];
            let args = p.get("arguments").filter(|a| !a.is_null()).cloned().unwrap_or_else(|| json!({}));
            let planned = shared.claim(p["_meta"]["claudecode/toolUseId"].as_str(), p["name"].as_str().unwrap_or(""), &args);
            // A stream, so that a step that waits for the person can wait as long as it needs.
            write!(w, "HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nCache-Control: no-cache\r\nConnection: close\r\n\r\n: here\n\n")?;
            w.flush()?;
            let until = Instant::now() + LONGEST;
            let (text, is_error) = match planned {
                None => ("Lens doesn't know this step.".to_string(), true),
                Some(i) => loop {
                    if let Some(told) = shared.told(i, BEAT) {
                        break told;
                    }
                    if Instant::now() > until {
                        break ("Lens took too long over this step.".to_string(), true);
                    }
                    w.write_all(b": waiting\n\n")?;
                    w.flush()?;
                },
            };
            let answer = result(json!({ "content": [{ "type": "text", "text": text }], "isError": is_error }));
            write!(w, "event: message\ndata: {answer}\n\n")?;
            w.flush()
        }
        _ => send_json(&mut w, json!({ "jsonrpc": "2.0", "id": id, "error": { "code": -32601, "message": "Method not found" } })),
    }
}

/// Writes the server's address and key where Claude Code reads them. Lens's own folder, and gone
/// again when the talk ends.
pub fn write_config(server: &ToolServer, file: &Path) -> Result<(), String> {
    std::fs::write(file, server.config()).map_err(|_| "Couldn't offer Lens's tools to Claude Code.".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// One request, whole: the status line and the body.
    fn ask_with(server: &ToolServer, head: &str, body: &Value) -> (String, String) {
        let (addr, _) = server.at();
        let mut s = TcpStream::connect(addr).unwrap();
        let body = body.to_string();
        write!(s, "{head}Content-Length: {}\r\n\r\n{body}", body.len()).unwrap();
        let mut all = String::new();
        s.read_to_string(&mut all).unwrap();
        let (head, body) = all.split_once("\r\n\r\n").unwrap_or((&all, ""));
        (head.lines().next().unwrap_or("").to_string(), body.to_string())
    }
    fn ask(server: &ToolServer, method: &str, params: Value) -> Value {
        let (addr, key) = server.at();
        let head = format!("POST /mcp HTTP/1.1\r\nHost: {addr}\r\nAuthorization: Bearer {key}\r\nAccept: application/json, text/event-stream\r\n");
        let (status, body) = ask_with(server, &head, &json!({ "jsonrpc": "2.0", "id": 7, "method": method, "params": params }));
        assert_eq!(status, "HTTP/1.1 200 OK");
        let text = body.lines().find_map(|l| l.strip_prefix("data: ")).unwrap_or(&body);
        let v: Value = serde_json::from_str(text).unwrap();
        assert_eq!(v["id"], 7);
        v["result"].clone()
    }
    fn call(id: Option<&str>, name: &str, args: Value) -> Value {
        json!({ "name": name, "arguments": args, "_meta": id.map(|i| json!({ "claudecode/toolUseId": i })).unwrap_or(json!({})) })
    }
    fn step(id: &str, name: &str, args: Value) -> Step {
        (id.into(), name.into(), args)
    }

    #[test]
    fn says_hello_and_lists_lens_tools() {
        let s = ToolServer::start().unwrap();
        let hello = ask(&s, "initialize", json!({ "protocolVersion": "2025-06-18" }));
        assert_eq!(hello["protocolVersion"], "2025-06-18");
        assert_eq!(hello["serverInfo"]["name"], SERVER);
        let tools = ask(&s, "tools/list", json!({}))["tools"].as_array().unwrap().clone();
        assert_eq!(tools.len(), tools::anthropic_tools().len());
        assert!(tools.iter().all(|t| t["inputSchema"]["type"] == "object" && t["description"].as_str().is_some_and(|d| !d.is_empty())));
        assert!(tools.iter().any(|t| t["name"] == "launch_app"));
        let config: Value = serde_json::from_str(&s.config()).unwrap();
        let lens = &config["mcpServers"][SERVER];
        assert!(lens["url"].as_str().unwrap().starts_with("http://127.0.0.1:"));
        assert!(lens["headers"]["Authorization"].as_str().unwrap().len() > 40);
    }

    #[test]
    fn only_the_one_with_the_key_gets_in() {
        let s = ToolServer::start().unwrap();
        let (addr, key) = s.at();
        let hello = json!({ "jsonrpc": "2.0", "id": 1, "method": "tools/list" });
        for head in [
            format!("POST /mcp HTTP/1.1\r\nHost: {addr}\r\n"),
            format!("POST /mcp HTTP/1.1\r\nHost: {addr}\r\nAuthorization: Bearer {}\r\n", "0".repeat(64)),
            // A web page that has found the address, and a name that points here.
            format!("POST /mcp HTTP/1.1\r\nHost: {addr}\r\nOrigin: https://example.com\r\nAuthorization: Bearer {key}\r\n"),
            format!("POST /mcp HTTP/1.1\r\nHost: example.com\r\nAuthorization: Bearer {key}\r\n"),
            format!("POST /other HTTP/1.1\r\nHost: {addr}\r\nAuthorization: Bearer {key}\r\n"),
        ] {
            assert_eq!(ask_with(&s, &head, &hello).0, "HTTP/1.1 403 Forbidden", "{head}");
        }
        let get = format!("GET /mcp HTTP/1.1\r\nHost: {addr}\r\nAuthorization: Bearer {key}\r\n");
        assert_eq!(ask_with(&s, &get, &hello).0, "HTTP/1.1 405 Method Not Allowed");
        let note = format!("POST /mcp HTTP/1.1\r\nHost: {addr}\r\nAuthorization: Bearer {key}\r\n");
        assert_eq!(ask_with(&s, &note, &json!({ "jsonrpc": "2.0", "method": "notifications/initialized" })).0, "HTTP/1.1 202 Accepted");
    }

    #[test]
    fn a_call_waits_for_its_step_and_runs_nothing() {
        let s = ToolServer::start().unwrap();
        s.plan(&[step("t1", "launch_app", json!({ "name": "Notepad" })), step("t2", "show_desktop", json!({}))]);
        assert_eq!(s.called("t1", Duration::ZERO), Ok(false), "planned, and its call isn't here yet");
        std::thread::scope(|on| {
            let answer = on.spawn(|| ask(&s, "tools/call", call(Some("t1"), "launch_app", json!({ "name": "Notepad" }))));
            assert_eq!(s.called("t1", Duration::from_secs(5)), Ok(true));
            assert_eq!(s.called("t2", Duration::ZERO), Ok(false), "one at a time");
            s.tell("t1", "Opened Notepad.", false);
            let v = answer.join().unwrap();
            assert_eq!(v["content"][0]["text"], "Opened Notepad.");
            assert_eq!(v["isError"], false);
        });
    }

    #[test]
    fn a_step_that_was_changed_on_the_way_is_not_run() {
        let s = ToolServer::start().unwrap();
        s.plan(&[step("t1", "launch_app", json!({ "name": "Notepad" }))]);
        let v = ask(&s, "tools/call", call(Some("t1"), "launch_app", json!({ "name": "Something else" })));
        assert_eq!((v["isError"].as_bool(), v["content"][0]["text"].as_str()), (Some(true), Some(CHANGED)));
        assert_eq!(s.called("t1", Duration::ZERO), Err(CHANGED.to_string()));
        // One its own rules stopped never calls at all.
        s.plan(&[step("t2", "show_desktop", json!({}))]);
        s.refuse("t2", "Blocked by a hook.");
        assert_eq!(s.called("t2", Duration::ZERO), Err("Blocked by a hook.".to_string()));
        assert!(s.called("nothing", Duration::ZERO).is_err());
    }

    #[test]
    fn an_older_claude_code_that_gives_no_id_is_matched_by_what_it_asks() {
        let s = ToolServer::start().unwrap();
        s.plan(&[step("t1", "show_desktop", json!({})), step("t2", "launch_app", json!({ "name": "Paint" }))]);
        s.tell("t2", "Opened Paint.", false);
        let v = ask(&s, "tools/call", call(None, "launch_app", json!({ "name": "Paint" })));
        assert_eq!(v["content"][0]["text"], "Opened Paint.");
        assert_eq!(s.called("t2", Duration::ZERO), Ok(true));
        assert_eq!(s.called("t1", Duration::ZERO), Ok(false));
    }

    #[test]
    fn closing_it_lets_go_of_what_waits() {
        let s = ToolServer::start().unwrap();
        s.plan(&[step("t1", "show_desktop", json!({}))]);
        let (addr, key) = (s.at().0, s.at().1.to_string());
        let waits = std::thread::spawn(move || {
            let mut c = TcpStream::connect(addr).unwrap();
            let body = json!({ "jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": call(Some("t1"), "show_desktop", json!({})) }).to_string();
            write!(c, "POST /mcp HTTP/1.1\r\nHost: {addr}\r\nAuthorization: Bearer {key}\r\nContent-Length: {}\r\n\r\n{body}", body.len()).unwrap();
            let mut all = String::new();
            c.read_to_string(&mut all).unwrap();
            all
        });
        assert_eq!(s.called("t1", Duration::from_secs(5)), Ok(true));
        drop(s);
        assert!(waits.join().unwrap().contains("Stopped."));
        // Nobody answers there any more, once the last connection has been let go.
        std::thread::sleep(Duration::from_millis(50));
        assert!(TcpStream::connect_timeout(&addr, Duration::from_millis(300)).is_err());
    }
}
