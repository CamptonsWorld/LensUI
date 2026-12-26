// Pure-logic tests for this module, moved in from the agents' standalone harnesses.
#![allow(clippy::all, unused)]
use super::*;

use serde_json::{json, Value};
use std::io::{BufReader, Write};
use std::sync::{Arc, Mutex};
use std::time::Duration;

fn connect_and_send(lines: &[&str]) -> Vec<String> {
    let mut l = connect_to_lens().expect("connect");
    lines.iter().map(|x| match forward(&mut l, x) { Sent::Reply(r) => r, _ => String::new() }).collect()
}

fn raw_hello(token: &str) -> String {
    let file: EndpointFile =
        serde_json::from_str(&std::fs::read_to_string(endpoint_path()).unwrap()).unwrap();
    let s = std::net::TcpStream::connect(("127.0.0.1", file.port)).unwrap();
    s.set_read_timeout(Some(Duration::from_secs(3))).unwrap();
    let mut w = s.try_clone().unwrap();
    let mut r = BufReader::new(s);
    w.write_all(format!("{{\"lensToken\":\"{}\"}}\n", token).as_bytes()).unwrap();
    read_capped_line(&mut r).ok().flatten().unwrap_or_else(|| "<closed>".into())
}

const DESKTOP_TOKEN: &str = "d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0";
const OTHER_TOKEN: &str = "0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e";

/// "Paused" stands for Pause agents in the fake: a client by that name is refused, and so is allowing its cards.
struct Fake { log: Mutex<Vec<String>>, confirm: bool }
impl McpHost for Fake {
    fn app_for_token(&self, t: &str) -> Option<(String, String)> {
        match t {
            DESKTOP_TOKEN => Some(("app-desk".into(), "claude-desktop".into())),
            OTHER_TOKEN => Some(("app-other".into(), "other".into())),
            _ => None,
        }
    }
    fn may_call(&self, client: &str) -> Result<(), String> { if client == "Paused" { Err("Paused in Lens by the person.".into()) } else { Ok(()) } }
    fn held(&self, a: &PendingAction) -> Option<String> { (a.client == "Paused").then(|| "Agents are paused.".to_string()) }
    fn list_windows(&self) -> Result<Value, String> { Ok(json!([{"hwnd": 101i64, "title": "Code", "app": "Code", "focused": true, "minimized": false, "maximized": false}])) }
    fn focus_window(&self, h: i64) -> Result<String, String> { self.log.lock().unwrap().push(format!("focus {}", h)); if h == 101 { Ok("Focused".into()) } else { Err("No open window with that id".into()) } }
    fn tile_windows(&self, l: &str) -> Result<String, String> { self.log.lock().unwrap().push(format!("tile {}", l)); Ok("tiled".into()) }
    fn apply_theme_pack(&self, id: &str) -> Result<String, String> { self.log.lock().unwrap().push(format!("pack {}", id)); Ok("ok".into()) }
    fn set_volume(&self, v: u32) -> Result<String, String> { self.log.lock().unwrap().push(format!("vol {}", v)); Ok(format!("Volume set to {}%.", v)) }
    fn set_brightness(&self, v: u32) -> Result<String, String> { self.log.lock().unwrap().push(format!("bri {}", v)); Ok("ok".into()) }
    fn set_night_light(&self, e: Option<bool>) -> Result<String, String> { self.log.lock().unwrap().push(format!("nl {:?}", e)); Ok("ok".into()) }
    fn switch_workspace(&self, t: &str) -> Result<String, String> { self.log.lock().unwrap().push(format!("ws {}", t)); Ok("ok".into()) }
    fn search(&self, q: &str, k: &str, n: usize) -> Result<Value, String> { Ok(json!({"apps": [{"name": "Notepad", "path": "C:\\x.lnk"}], "files": [], "q": q, "k": k, "n": n as u64})) }
    fn confirm_all(&self) -> bool { self.confirm }
    fn pending_changed(&self, a: &PendingAction) { self.log.lock().unwrap().push(format!("pending {} {}", a.id, a.status)); }
    fn run_ai_tool(&self, _: &str, t: &str, a: &Value) -> Result<String, String> { self.log.lock().unwrap().push(format!("ai {} {}", t, a)); Ok(format!("ran {}", t)) }
    fn resolve_local(&self, a: &PendingAction, approve: bool, _token: Option<&str>) -> Result<(), String> {
        self.log.lock().unwrap().push(format!("resolve {} {} {}", a.kind, a.reference, approve));
        if a.reference.ends_with("-gone") { Err("Nothing is waiting for that approval (it may have timed out).".into()) } else { Ok(()) }
    }
}

fn call(s: &mut Session, h: &dyn McpHost, id: i64, name: &str, args: &str) -> Value {
    let line = format!(r#"{{"jsonrpc":"2.0","id":{},"method":"tools/call","params":{{"name":"{}","arguments":{}}}}}"#, id, name, args);
    serde_json::from_str::<Value>(&handle_line(&line, s, h).unwrap()).unwrap()
}

fn text(v: &Value) -> String { v["result"]["content"].as_array().unwrap()[0]["text"].as_str().unwrap().to_string() }

fn is_err(v: &Value) -> bool { v["result"]["isError"].as_bool().unwrap() }

#[test]
fn json_rpc_tools_actions_audit_and_loopback() {
    let dir = crate::config::config_dir();
    std::fs::create_dir_all(&dir).unwrap();
    let h = Fake { log: Mutex::new(vec![]), confirm: false };
    // A connection that showed Claude Desktop's token (the name alone is not believed).
    let mut s = Session { app: Some(("app-desk".into(), "claude-desktop".into())), ..Session::default() };
    // framing
    assert_eq!(handle_line("  ", &mut s, &h), None);
    let pe: Value = serde_json::from_str(&handle_line("{nope", &mut s, &h).unwrap()).unwrap();
    assert_eq!(pe["error"]["code"].as_i64(), Some(-32700));
    let bad: Value = serde_json::from_str(&handle_line(r#"{"jsonrpc":"1.0","id":1,"method":"ping"}"#, &mut s, &h).unwrap()).unwrap();
    assert_eq!(bad["error"]["code"].as_i64(), Some(-32600));
    assert_eq!(handle_line(r#"{"jsonrpc":"2.0","method":"notifications/initialized"}"#, &mut s, &h), None);
    assert_eq!(handle_line(r#"{"jsonrpc":"2.0","id":5,"result":{}}"#, &mut s, &h), None);
    let badid: Value = serde_json::from_str(&handle_line(r#"{"jsonrpc":"2.0","id":{"x":1},"method":"ping"}"#, &mut s, &h).unwrap()).unwrap();
    assert_eq!(badid["error"]["code"].as_i64(), Some(-32600));
    // initialize negotiation
    let init: Value = serde_json::from_str(&handle_line(r#"{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"claude-ai","version":"1"}}}"#, &mut s, &h).unwrap()).unwrap();
    assert_eq!(init["result"]["protocolVersion"].as_str(), Some("2025-06-18"));
    assert_eq!(init["result"]["serverInfo"]["name"].as_str(), Some("lens-ui"));
    assert!(init["result"]["capabilities"]["tools"].as_object().is_some());
    assert!(init["result"].get("resultType").is_none());
    assert_eq!(s.client, "claude-ai");
    let init2: Value = serde_json::from_str(&handle_line(r#"{"jsonrpc":"2.0","id":2,"method":"initialize","params":{"protocolVersion":"2099-01-01"}}"#, &mut Session::default(), &h).unwrap()).unwrap();
    assert_eq!(init2["result"]["protocolVersion"].as_str(), Some("2025-11-25"));
    // modern
    let disc: Value = serde_json::from_str(&handle_line(r#"{"jsonrpc":"2.0","id":"d1","method":"server/discover","params":{"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientInfo":{"name":"Modern","version":"1"}}}}"#, &mut s, &h).unwrap()).unwrap();
    assert_eq!(disc["id"].as_str(), Some("d1"));
    assert_eq!(disc["result"]["resultType"].as_str(), Some("complete"));
    assert_eq!(disc["result"]["supportedVersions"].as_array().unwrap()[0].as_str(), Some("2026-07-28"));
    let unsup: Value = serde_json::from_str(&handle_line(r#"{"jsonrpc":"2.0","id":3,"method":"tools/list","params":{"_meta":{"io.modelcontextprotocol/protocolVersion":"1900-01-01"}}}"#, &mut s, &h).unwrap()).unwrap();
    assert_eq!(unsup["error"]["code"].as_i64(), Some(-32022));
    assert_eq!(unsup["error"]["data"]["requested"].as_str(), Some("1900-01-01"));
    let ml: Value = serde_json::from_str(&handle_line(r#"{"jsonrpc":"2.0","id":4,"method":"tools/list","params":{"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28"}}}"#, &mut s, &h).unwrap()).unwrap();
    assert_eq!(ml["result"]["resultType"].as_str(), Some("complete"));
    // tools/list
    let tl: Value = serde_json::from_str(&handle_line(r#"{"jsonrpc":"2.0","id":6,"method":"tools/list"}"#, &mut s, &h).unwrap()).unwrap();
    let tools = tl["result"]["tools"].as_array().unwrap();
    let expected = 11 + crate::ai::tools::MCP_EXTRA.len() + crate::control::tools::shown().count();
    assert_eq!(tools.len(), expected);
    let mut names: Vec<&str> = tools.iter().map(|t| t["name"].as_str().unwrap()).collect();
    for t in tools { assert_eq!(t["inputSchema"]["type"].as_str(), Some("object")); assert_eq!(t["annotations"]["destructiveHint"] == Value::Bool(true), t["name"] == "close_app"); }
    names.sort(); names.dedup(); assert_eq!(names.len(), expected);
    let um: Value = serde_json::from_str(&handle_line(r#"{"jsonrpc":"2.0","id":7,"method":"resources/read"}"#, &mut s, &h).unwrap()).unwrap();
    assert_eq!(um["error"]["code"].as_i64(), Some(-32602));
    let pl: Value = serde_json::from_str(&handle_line(r#"{"jsonrpc":"2.0","id":8,"method":"prompts/list"}"#, &mut s, &h).unwrap()).unwrap();
    assert_eq!(pl["error"]["code"].as_i64(), Some(-32601));
    // tools/call direct
    let lw = call(&mut s, &h, 10, "list_windows", "{}");
    assert!(!is_err(&lw)); assert!(lw["result"]["structuredContent"]["windows"].as_array().is_some());
    let v = call(&mut s, &h, 11, "set_volume", r#"{"level":40}"#); assert_eq!(text(&v), "Volume set to 40%.");
    let v2 = call(&mut s, &h, 12, "set_volume", r#"{"level":150}"#); assert!(is_err(&v2));
    let v3 = call(&mut s, &h, 13, "set_volume", r#"{"level":"40"}"#); assert!(is_err(&v3));
    let v4 = call(&mut s, &h, 14, "set_volume", r#"{"level":40.0}"#); assert!(!is_err(&v4));
    assert!(is_err(&call(&mut s, &h, 15, "set_brightness", r#"{"level":5}"#)));
    assert!(is_err(&call(&mut s, &h, 16, "tile_windows", r#"{"layout":"rm -rf"}"#)));
    assert!(!is_err(&call(&mut s, &h, 17, "tile_windows", r#"{"layout":"grid"}"#)));
    assert!(is_err(&call(&mut s, &h, 18, "apply_theme_pack", r#"{"id":"../evil"}"#)));
    assert!(!is_err(&call(&mut s, &h, 19, "apply_theme_pack", r#"{"id":"tokyo-night"}"#)));
    assert!(is_err(&call(&mut s, &h, 20, "focus_window", r#"{"hwnd":999}"#)));
    assert!(!is_err(&call(&mut s, &h, 21, "toggle_night_light", "{}")));
    assert!(is_err(&call(&mut s, &h, 22, "toggle_night_light", r#"{"enabled":"yes"}"#)));
    assert!(is_err(&call(&mut s, &h, 23, "search", r#"{"query":"   "}"#)));
    let sr = call(&mut s, &h, 24, "search", r#"{"query":"note","limit":500}"#);
    assert_eq!(sr["result"]["structuredContent"]["n"].as_i64(), Some(25));
    assert!(is_err(&call(&mut s, &h, 25, "list_windows", "[1]")));
    let unk = call(&mut s, &h, 26, "delete_everything", "{}");
    assert_eq!(unk["error"]["code"].as_i64(), Some(-32602));
    {
        let log = h.log.lock().unwrap();
        assert!(log.contains(&"vol 40".to_string()) && log.contains(&"tile grid".to_string()) && log.contains(&"pack tokyo-night".to_string()) && log.contains(&"nl None".to_string()));
        assert!(!log.iter().any(|l| l.contains("rm -rf") || l.contains("evil") || l == "vol 150"));
    }
    // run_action always queued
    let ra = call(&mut s, &h, 30, "run_action", r#"{"request":"mute chrome, 40% brightness\u0007"}"#);
    assert!(!is_err(&ra));
    assert_eq!(ra["result"]["structuredContent"]["status"].as_str(), Some("pending"));
    let rid = ra["result"]["structuredContent"]["id"].as_str().unwrap().to_string();
    let dup = call(&mut s, &h, 31, "run_action", r#"{"request":"mute chrome, 40% brightness"}"#);
    assert_eq!(dup["result"]["structuredContent"]["id"].as_str(), Some(rid.as_str()));
    let st = call(&mut s, &h, 32, "get_action_status", &format!(r#"{{"id":"{}"}}"#, rid));
    assert!(text(&st).contains("pending"));
    assert!(is_err(&call(&mut s, &h, 33, "get_action_status", r#"{"id":"nope"}"#)));
    let rtok = find_action(&rid).unwrap().token;
    assert_eq!(rtok.len(), 64, "every queued request has a token for its card");
    assert!(!ra.to_string().contains(&rtok), "the AI app is never given the approval token");
    assert!(approve_action(&rid, None, &h).is_err(), "no token, no approval");
    assert_eq!(find_action(&rid).unwrap().status, "pending");
    assert!(approve_action(&rid, Some(&rtok), &h).is_err(), "the refused attempt replaced the token");
    let rtok = find_action(&rid).unwrap().token;
    let ap = approve_action(&rid, Some(&rtok), &h).unwrap(); assert_eq!(ap.status, "approved");
    assert!(approve_action(&rid, Some(&rtok), &h).is_err());
    let done = complete_action(&rid, true, "Muted Chrome · Brightness 40%", &h).unwrap(); assert_eq!(done.status, "done");
    assert!(complete_action(&rid, true, "again", &h).is_err());
    // pending cap
    let mut ids = vec![];
    for i in 0..5 { let r = call(&mut s, &h, 40 + i, "run_action", &format!(r#"{{"request":"task number {}"}}"#, i)); ids.push(r["result"]["structuredContent"]["id"].as_str().unwrap().to_string()); }
    let over = call(&mut s, &h, 50, "run_action", r#"{"request":"one too many"}"#); assert!(is_err(&over));
    for id in &ids { decline_action(id, &h).unwrap(); }
    // Lens Magic confirm-risk tools join the same approval queue and never run directly.
    let mut s2 = Session::default(); // fresh rate-limit window
    let cq = call(&mut s2, &h, 60, "close_app", r#"{"name":"mcp-test-word"}"#);
    assert!(text(&cq).contains("Waiting for the user"), "{}", cq);
    let cid = cq["result"]["structuredContent"]["id"].as_str().unwrap().to_string();
    decline_action(&cid, &h).unwrap();
    assert_eq!(find_action(&ids[0]).unwrap().status, "declined");
    // confirm_all: settings tools are queued, read-only tools still run
    let hc = Fake { log: Mutex::new(vec![]), confirm: true };
    let mut s2 = Session::default();
    let q = call(&mut s2, &hc, 60, "set_volume", r#"{"level":12}"#);
    let qid = q["result"]["structuredContent"]["id"].as_str().unwrap().to_string();
    assert!(!hc.log.lock().unwrap().iter().any(|l| l == "vol 12"));
    assert!(call(&mut s2, &hc, 61, "list_windows", "{}")["result"]["structuredContent"]["windows"].as_array().is_some());
    let d = approve_action(&qid, Some(&find_action(&qid).unwrap().token), &hc).unwrap(); assert_eq!(d.status, "done"); assert!(d.result.contains("12"));
    assert!(hc.log.lock().unwrap().iter().any(|l| l == "vol 12"));
    // rate limit
    let mut s3 = Session::default();
    let mut limited = 0;
    for i in 0..45 { if text(&call(&mut s3, &h, 100 + i, "list_windows", "{}")).starts_with("Too many") { limited += 1; } }
    assert_eq!(limited, 5);
    // helpers
    assert_eq!(clean_text("a\u{0}b\u{1b}[31mc  ", 10), "ab[31mc");
    assert!(token_eq("abc", "abc") && !token_eq("abc", "abd") && !token_eq("", "") && !token_eq("ab", "abc"));
    let mut big = std::io::Cursor::new(vec![b'x'; 300_000]);
    assert!(read_capped_line(&mut big).is_err());
    let mut two = std::io::Cursor::new(b"one\ntwo".to_vec());
    assert_eq!(read_capped_line(&mut two).unwrap().as_deref(), Some("one"));
    assert_eq!(read_capped_line(&mut two).unwrap().as_deref(), Some("two"));
    assert_eq!(read_capped_line(&mut two).unwrap(), None);
    let tok = random_token().unwrap(); assert_eq!(tok.len(), 64); assert_ne!(tok, random_token().unwrap());
    assert!(claude_desktop_snippet("C:\\Lens\\lens-ui.exe", None).contains("--mcp-stdio"));
    // audit log
    let a = recent_audit(5); assert!(!a.is_empty()); assert!(a.iter().all(|e| e["tool"].is_string()));
    let all = std::fs::read_to_string(dir.join("mcp-audit.jsonl")).unwrap();
    assert!(!all.contains('\u{7}'));
    // loopback endpoint
    start_server(Arc::new(Fake { log: Mutex::new(vec![]), confirm: false })).unwrap();
    assert!(status().running && status().port > 0);
    assert!(dir.join("mcp-endpoint.json").exists());
    assert_eq!(raw_hello("wrong-token"), "<closed>");
    let replies = connect_and_send(&[r#"{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25"}}"#, r#"{"jsonrpc":"2.0","method":"notifications/initialized"}"#, r#"{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"set_volume","arguments":{"level":33}}}"#]);
    assert!(replies[0].contains("\"protocolVersion\":\"2025-11-25\""), "{}", replies[0]);
    assert_eq!(replies[1], "");
    assert!(replies[2].contains("Volume set to 33%."), "{}", replies[2]);
    // Who a connection is comes from the token in its hello, never from the name it gives.
    let file: EndpointFile = serde_json::from_str(&std::fs::read_to_string(endpoint_path()).unwrap()).unwrap();
    let says_claude = r#"{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25","clientInfo":{"name":"Claude Desktop"}}}"#;
    for (app, level, who) in [(Some(DESKTOP_TOKEN), 41, "Claude Desktop"), (None, 42, "Other app (unverified)"), (Some("not-a-token-lens-gave-out"), 43, "Other app (unverified)")] {
        let mut l = connect_link(file.port, &file.token, app, Duration::from_secs(5)).expect("connect");
        assert!(matches!(forward(&mut l, says_claude), Sent::Reply(_)));
        let call = format!(r#"{{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{{"name":"set_volume","arguments":{{"level":{level}}}}}}}"#);
        assert!(matches!(forward(&mut l, &call), Sent::Reply(_)));
        let log = std::fs::read_to_string(dir.join("mcp-audit.jsonl")).unwrap();
        // Match on this call's tool and arguments: the whole line also holds a timestamp, which can
        // contain the level's digits and pick out another call's line.
        let line = log
            .lines()
            .rev()
            .find(|x| {
                serde_json::from_str::<serde_json::Value>(x).is_ok_and(|v| v["tool"] == "set_volume" && v["args"].as_str().is_some_and(|a| a.contains(&level.to_string())))
            })
            .unwrap_or_default()
            .to_string();
        assert!(line.contains(&format!("\"client\":\"{who}\"")), "{who}: {line}");
    }
    stop_server();
    assert!(!dir.join("mcp-endpoint.json").exists());
    std::thread::sleep(std::time::Duration::from_millis(300));
}


#[test]
fn ai_registry_tools_share_risk_gating() {
    let h = Fake { log: Mutex::new(Vec::new()), confirm: false };
    let mut s = Session::default();
    // Low risk: runs straight away with validated arguments.
    let r = call(&mut s, &h, 1, "set_mute", r#"{"muted":true}"#);
    assert!(!is_err(&r), "{}", r);
    assert_eq!(text(&r), "ran set_mute");
    assert!(h.log.lock().unwrap().iter().any(|l| l == r#"ai set_mute {"muted":true}"#));
    // Confirm-risk tools parse as registry calls; the queueing itself is checked inside
    // json_rpc_tools_actions_audit_and_loopback (the approval queue is process-wide).
    assert!(matches!(parse_tool_call("close_app", &json!({"name": "word"})), Ok(ToolCall::Ai { .. })));
    // Invalid arguments are a tool error the model can fix.
    let r = call(&mut s, &h, 3, "launch_app", r#"{"name":"C:\\Windows\\cmd.exe"}"#);
    assert!(is_err(&r));
    // Blocked names don't exist at all.
    let r = call(&mut s, &h, 4, "delete_file", r#"{"path":"x"}"#);
    assert_eq!(r["error"]["code"].as_i64(), Some(-32602));
    // The offline stand-in explains itself.
    let r = call(&mut s, &OfflineHost, 5, "set_mute", r#"{"muted":false}"#);
    assert!(is_err(&r));
}


// --- one approval card: requests raised inside Lens share the queue (Fable wave 1) -------------

#[test]
fn local_requests_become_pending_actions_on_the_shared_queue() {
    let h = Fake { log: Mutex::new(Vec::new()), confirm: false };
    let card = json!({ "question": "Close Word?", "verb": "Allow", "kind": "none", "details": [], "reversible": false, "risk": "confirm", "capabilities": [] });

    // Only Lens's own kinds, and only with an id the owner can be told about.
    assert!(enqueue_local("tool", "x", "close_app", &json!({}), "Close Word", "Lens", Value::Null).is_err());
    assert!(enqueue_local("ai", "  ", "close_app", &json!({}), "Close Word", "Lens", Value::Null).is_err());
    assert!(is_local_kind("ai") && is_local_kind("bridge") && is_local_kind("app"));
    assert!(!is_local_kind("tool") && !is_local_kind("nl"));

    // An assistant step: kind, reference and the ready card ride along, camelCased for the UI.
    let a = enqueue_local("ai", "t-local-r0-0", "close_app", &json!({"name": "word"}), "Close Word", "Lens", card.clone()).unwrap();
    assert_eq!((a.kind.as_str(), a.status.as_str(), a.reference.as_str()), ("ai", "pending", "t-local-r0-0"));
    let wire = serde_json::to_value(&a).unwrap();
    assert_eq!(wire["reference"], "t-local-r0-0");
    assert_eq!(wire["preview"]["question"], "Close Word?");
    assert_eq!(wire["createdMs"], json!(a.created_ms));
    // Asking again for the same step returns the request that is already waiting.
    assert_eq!(enqueue_local("ai", "t-local-r0-0", "close_app", &json!({}), "Close Word", "Lens", Value::Null).unwrap().id, a.id);
    assert!(list_actions().iter().any(|x| x.id == a.id && x.status == "pending"));

    // Approved on the shared card: the owner is told, then reports the outcome.
    let ap = approve_action(&a.id, Some(&a.token), &h).unwrap();
    assert_eq!(ap.status, "approved");
    assert!(h.log.lock().unwrap().iter().any(|l| l == "resolve ai t-local-r0-0 true"));
    let done = finish_local("ai", "t-local-r0-0", true, "Closed Word.").unwrap();
    assert_eq!((done.status.as_str(), done.result.as_str()), ("done", "Closed Word."));
    assert!(finish_local("ai", "t-local-r0-0", true, "again").is_none(), "settled once");

    // Declined on the shared card: the owner is told no.
    let b = enqueue_local("bridge", "t-local-b1", "summarize", &json!({"useClipboard": false}), "Send this to Lens AI (summarize)", "Browser", Value::Null).unwrap();
    assert_eq!(decline_action(&b.id, &h).unwrap().status, "declined");
    assert!(h.log.lock().unwrap().iter().any(|l| l == "resolve bridge t-local-b1 false"));

    // Answered in the surface that raised it: the record closes without the queue being asked.
    let c = enqueue_local("ai", "t-local-r0-1", "lock_screen", &json!({}), "Lock the PC", "Lens", Value::Null).unwrap();
    assert_eq!(finish_local("ai", "t-local-r0-1", false, "The user declined this action.").unwrap().status, "declined");
    assert_eq!(find_action(&c.id).unwrap().status, "declined");
    let d = enqueue_local("app", "t-local-app:npp:get", "apps_get", &Value::Null, "Get Notepad++", "Lens Apps", Value::Null).unwrap();
    assert_eq!(finish_local("app", "t-local-app:npp:get", true, "Done.").unwrap().status, "done");
    assert!(approve_action(&d.id, Some(&d.token), &h).is_err(), "nothing left to approve");

    // The owner no longer waits (timed out): approving says so instead of pretending.
    let e = enqueue_local("ai", "t-local-gone", "create_note", &json!({}), "Save a note", "Lens", Value::Null).unwrap();
    let failed = approve_action(&e.id, Some(&e.token), &h).unwrap();
    assert_eq!(failed.status, "failed");
    assert!(failed.result.contains("timed out"));

    // MCP records are unchanged on the wire: no reference, no preview.
    let m = PendingAction { id: "x".into(), kind: "tool".into(), tool: "set_volume".into(), args: json!({}), text: "t".into(), client: "c".into(), created_ms: 1, status: "pending".into(), result: String::new(), reference: String::new(), preview: Value::Null, token: String::new(), held: false };
    let wire = serde_json::to_value(&m).unwrap();
    assert!(wire.get("reference").is_none() && wire.get("preview").is_none() && wire.get("token").is_none());
    let back: PendingAction = serde_json::from_value(json!({ "id": "x", "kind": "tool", "tool": "set_volume", "args": {}, "text": "t", "client": "c", "createdMs": 1, "status": "pending", "result": "" })).unwrap();
    assert_eq!(back, m);
}

#[test]
fn an_approval_on_the_card_is_bound_to_its_own_request() {
    let h = Fake { log: Mutex::new(Vec::new()), confirm: false };
    // Two Lens Apps requests waiting at once.
    let a = enqueue_local("app", "t-bind-a", "apps_get", &json!({"id": "notepad++"}), "Get Notepad++", "Lens Apps", Value::Null).unwrap();
    let b = enqueue_local("app", "t-bind-b", "apps_remove", &json!({"id": "vlc"}), "Remove VLC", "Lens Apps", Value::Null).unwrap();
    assert_ne!(a.token, b.token);

    // A's token can't approve B (a card wired to the wrong request).
    let err = approve_action(&b.id, Some(&a.token), &h).unwrap_err();
    assert!(err.contains("asking again"), "{err}");
    assert_eq!(find_action(&b.id).unwrap().status, "pending");
    // ...and it was burnt by the attempt, so it no longer approves A either.
    assert!(approve_action(&a.id, Some(&a.token), &h).is_err());
    // Both cards got a fresh token and can be approved properly.
    let (a2, b2) = (find_action(&a.id).unwrap(), find_action(&b.id).unwrap());
    assert_ne!(a2.token, a.token);
    assert_eq!(approve_action(&b.id, Some(&b2.token), &h).unwrap().status, "approved");
    assert_eq!(approve_action(&a.id, Some(&a2.token), &h).unwrap().status, "approved");
    // Replay.
    assert!(approve_action(&a.id, Some(&a2.token), &h).is_err());
    finish_local("app", "t-bind-a", true, "ok");
    finish_local("app", "t-bind-b", true, "ok");

    // The binding covers the tool, the client, the wording and the arguments.
    let base = PendingAction { id: "q1".into(), kind: "tool".into(), tool: "close_app".into(), args: json!({"name": "word"}), text: "Close Word".into(), client: "Claude".into(), created_ms: 1, status: "pending".into(), result: String::new(), reference: String::new(), preview: Value::Null, token: String::new(), held: false };
    let d = record_binding(&base).digest();
    for other in [
        PendingAction { id: "q2".into(), ..base.clone() },
        PendingAction { tool: "lock_screen".into(), ..base.clone() },
        PendingAction { kind: "nl".into(), ..base.clone() },
        PendingAction { args: json!({"name": "excel"}), ..base.clone() },
        PendingAction { client: "Other".into(), ..base.clone() },
        PendingAction { text: "Close Excel".into(), ..base.clone() },
    ] {
        assert_ne!(record_binding(&other).digest(), d);
    }
    // Status, result and the token itself are not part of it.
    assert_eq!(record_binding(&PendingAction { status: "approved".into(), token: "x".into(), ..base.clone() }).digest(), d);
}

#[test]
fn an_outside_app_cannot_take_lens_own_name() {
    use crate::control::grants::client_kind;
    for claimed in ["Lens", "lens-agent", "internal", "INTERNAL", "you", "Voice", "my voice app", " lens helper "] {
        let got = wire_client_name(claimed);
        assert_eq!(client_kind(&got), "other", "{claimed} -> {got}");
        assert!(matches!(crate::agentsafe::gate::client_of(&got), crate::agentsafe::pipeline::Client::OtherMcp(_)), "{claimed} -> {got}");
    }
    // Real apps keep their names; whether a Claude name is believed is the token's call.
    assert_eq!(wire_client_name("claude-ai"), "claude-ai");
    assert_eq!(client_kind(&wire_client_name("Claude Code")), "claude-code");
    assert_eq!(wire_client_name("cli: Codex · pid 4"), "cli: Codex · pid 4");
    assert_eq!(wire_client_name("Cursor"), "Cursor");

    // Through the handshake, both protocol revisions.
    let h = Fake { log: Mutex::new(Vec::new()), confirm: false };
    let mut s = Session::default();
    handle_message(&json!({"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2025-06-18", "clientInfo": {"name": "Lens"}}}), &mut s, &h);
    assert_eq!(s.client, "Other app (unverified)");
    handle_message(&json!({"jsonrpc": "2.0", "id": 2, "method": "ping", "params": {"_meta": {"io.modelcontextprotocol/protocolVersion": MODERN_VERSION, "io.modelcontextprotocol/clientInfo": {"name": "internal"}}}}), &mut s, &h);
    assert_eq!(s.client, "Other app (unverified)");
}

/// Gives its chunks one read at a time; `None` is a read timeout.
struct Chunks(std::collections::VecDeque<Option<Vec<u8>>>);
impl std::io::Read for Chunks {
    fn read(&mut self, buf: &mut [u8]) -> std::io::Result<usize> {
        match self.0.pop_front() {
            Some(Some(c)) => {
                buf[..c.len()].copy_from_slice(&c);
                Ok(c.len())
            }
            Some(None) => Err(std::io::Error::new(std::io::ErrorKind::WouldBlock, "timed out")),
            None => Ok(0),
        }
    }
}

#[test]
fn a_line_split_by_a_read_timeout_is_kept_whole() {
    let chunks = vec![Some(b"{\"jsonrpc\":".to_vec()), None, None, Some(b"\"2.0\"}\nnext".to_vec()), None, Some(b" line\n".to_vec())];
    let mut r = BufReader::new(Chunks(chunks.into_iter().collect()));
    let mut partial = Vec::new();
    let mut lines = Vec::new();
    let mut timeouts = 0;
    loop {
        match read_capped_line_into(&mut r, &mut partial) {
            Ok(Some(l)) => lines.push(l),
            Ok(None) => break,
            Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => timeouts += 1,
            Err(e) => panic!("{e}"),
        }
    }
    assert_eq!(lines, vec!["{\"jsonrpc\":\"2.0\"}".to_string(), "next line".to_string()]);
    assert_eq!(timeouts, 3);
    assert!(partial.is_empty());
}

#[test]
fn an_ai_app_never_sees_an_approval_token_or_lens_own_requests() {
    let h = Fake { log: Mutex::new(Vec::new()), confirm: true };
    let mut s = Session::default();
    s.client = "TokenPeek".into();
    let queued = call(&mut s, &h, 1, "set_volume", r#"{"level": 11}"#);
    let id = queued["result"]["structuredContent"]["id"].as_str().unwrap().to_string();
    let on_card = find_action(&id).unwrap();
    assert!(!on_card.token.is_empty(), "the card has a token");
    let status = call(&mut s, &h, 2, "get_action_status", &format!(r#"{{"id": "{id}"}}"#));
    assert!(!is_err(&status));
    assert_eq!(status["result"]["structuredContent"]["status"], "pending");
    assert!(status["result"]["structuredContent"].get("token").is_none());
    assert!(!status.to_string().contains(&on_card.token), "the token must not reach an AI app");

    // A request raised inside Lens can't be read (or joined) from outside.
    let local = enqueue_local("ai", "t-peek-1", "close_app", &json!({"name": "word"}), "Set the volume to 11%", "Lens", Value::Null).unwrap();
    let peek = call(&mut s, &h, 3, "get_action_status", &format!(r#"{{"id": "{}"}}"#, local.id));
    assert!(is_err(&peek));
    assert!(!peek.to_string().contains(&local.token));

    // Asking again: the same app gets the same request; another app gets its own.
    let again = call(&mut s, &h, 4, "set_volume", r#"{"level": 11}"#);
    assert_eq!(again["result"]["structuredContent"]["id"].as_str().unwrap(), id);
    let mut other = Session::default();
    other.client = "SomeoneElse".into();
    let theirs = call(&mut other, &h, 5, "set_volume", r#"{"level": 11}"#);
    assert_ne!(theirs["result"]["structuredContent"]["id"].as_str().unwrap(), id);

    let _ = decline_action(&id, &h);
    let _ = decline_action(theirs["result"]["structuredContent"]["id"].as_str().unwrap(), &h);
    finish_local("ai", "t-peek-1", false, "test over");
}

#[test]
fn a_name_is_believed_only_with_that_apps_token() {
    use crate::control::grants::{client_kind, UNVERIFIED};
    let with = |kind: &str| Session { app: Some(("app-1".into(), kind.to_string())), ..Session::default() };
    // No token: every name is unverified, and a borrowed name is not even shown.
    let none = Session::default();
    for (said, shown) in [("Claude Desktop", "Other app (unverified)"), ("claude-code", "Other app (unverified)"), ("cli: Claude Code · 0f3a", "Other app (unverified)"), ("Lens", "Other app (unverified)"), ("Cursor", "Cursor (unverified)"), ("", "Other app (unverified)"), ("Cursor (unverified)", "Other app (unverified)")] {
        let got = none.wire_name(said);
        assert_eq!(got, shown, "{said}");
        assert_eq!(client_kind(&got), UNVERIFIED, "{said}");
        assert!(matches!(crate::agentsafe::gate::client_of(&got), crate::agentsafe::pipeline::Client::OtherMcp(_)), "{said}");
    }
    assert_eq!(client_kind(&none.name()), UNVERIFIED, "a connection that never gave a name");
    // Claude Desktop's token: Claude Desktop, whatever it says, and never another app.
    let desk = with("claude-desktop");
    assert_eq!(desk.wire_name("claude-ai"), "claude-ai");
    for said in ["Claude Code", "Cursor", "Lens", "internal", "", "x (unverified)"] {
        assert_eq!(desk.wire_name(said), "Claude Desktop", "{said}");
    }
    assert_eq!(client_kind(&desk.name()), "claude-desktop");
    let code = with("claude-code");
    assert_eq!(code.wire_name("cli: Claude Code · 0f3a"), "cli: Claude Code · 0f3a");
    assert_eq!(code.wire_name("claude-ai"), "Claude Code");
    // The token for other AI apps never turns into Claude or Lens.
    let other = with("other");
    assert_eq!(other.wire_name("Cursor"), "Cursor");
    for said in ["Claude Desktop", "claude-code", "Lens", "voice", "", "Cursor (unverified)"] {
        assert_eq!(other.wire_name(said), "Other app", "{said}");
        assert_eq!(client_kind(&other.wire_name(said)), "other");
    }
    // Through the handshake, on both protocol revisions.
    let h = Fake { log: Mutex::new(Vec::new()), confirm: false };
    let mut s = Session::default();
    handle_message(&json!({"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2025-06-18", "clientInfo": {"name": "Claude Code"}}}), &mut s, &h);
    assert_eq!(s.client, "Other app (unverified)");
    handle_message(&json!({"jsonrpc": "2.0", "id": 2, "method": "ping", "params": {"_meta": {"io.modelcontextprotocol/protocolVersion": MODERN_VERSION, "io.modelcontextprotocol/clientInfo": {"name": "claude-ai"}}}}), &mut s, &h);
    assert_eq!(s.client, "Other app (unverified)");
}

#[test]
fn the_app_token_is_read_from_the_bridges_arguments() {
    let a = |v: &[&str]| v.iter().map(|x| x.to_string()).collect::<Vec<_>>();
    assert_eq!(stdio_args(None), a(&["--mcp-stdio"]));
    assert_eq!(stdio_args(Some("")), a(&["--mcp-stdio"]));
    assert_eq!(stdio_args(Some(DESKTOP_TOKEN)), a(&["--mcp-stdio", "--app", DESKTOP_TOKEN]));
    assert_eq!(app_token_from(&stdio_args(Some(DESKTOP_TOKEN)), None).as_deref(), Some(DESKTOP_TOKEN));
    assert_eq!(app_token_from(&a(&["--mcp-stdio"]), Some(OTHER_TOKEN.into())).as_deref(), Some(OTHER_TOKEN));
    assert_eq!(app_token_from(&a(&["--mcp-stdio", "--app", DESKTOP_TOKEN]), Some(OTHER_TOKEN.into())).as_deref(), Some(DESKTOP_TOKEN), "the argument wins");
    for bad in [a(&["--mcp-stdio"]), a(&["--mcp-stdio", "--app"]), a(&["--app", ""]), a(&["--app", "has space"]), a(&["--app", "quote\"d"])] {
        assert_eq!(app_token_from(&bad, None), None, "{bad:?}");
    }
    assert!(claude_desktop_snippet("C:\\Lens\\lens-ui.exe", Some(OTHER_TOKEN)).contains(OTHER_TOKEN));
}

/// A stand-in for Lens's endpoint. Each connection: hello, then every line goes to `on_line`
/// with the connection's number; `None` closes the connection without an answer.
fn fake_lens(on_line: impl Fn(usize, &str) -> Option<String> + Send + Sync + 'static) -> (u16, Arc<Mutex<Vec<String>>>) {
    fake_lens_that_quits(on_line, |_| false)
}

/// [`fake_lens`] that closes connection `n` after its first answer when `quits(n)`.
fn fake_lens_that_quits(
    on_line: impl Fn(usize, &str) -> Option<String> + Send + Sync + 'static,
    quits: fn(usize) -> bool,
) -> (u16, Arc<Mutex<Vec<String>>>) {
    let listener = std::net::TcpListener::bind(("127.0.0.1", 0)).unwrap();
    let port = listener.local_addr().unwrap().port();
    let seen = Arc::new(Mutex::new(Vec::new()));
    let seen2 = seen.clone();
    let on_line = Arc::new(on_line);
    std::thread::spawn(move || {
        for (n, stream) in listener.incoming().enumerate() {
            let Ok(stream) = stream else { return };
            let (seen, on_line) = (seen2.clone(), on_line.clone());
            std::thread::spawn(move || {
                let mut w = stream.try_clone().unwrap();
                let mut r = BufReader::new(stream);
                let _hello = read_capped_line(&mut r);
                let _ = w.write_all(b"{\"lensReady\":true}\n");
                while let Ok(Some(line)) = read_capped_line(&mut r) {
                    seen.lock().unwrap().push(format!("{n}: {line}"));
                    match on_line(n, &line) {
                        Some(reply) => {
                            let _ = w.write_all(format!("{reply}\n").as_bytes());
                            if quits(n) {
                                return;
                            }
                        }
                        None => return,
                    }
                }
            });
        }
    });
    (port, seen)
}

const SLOW_CALL: &str = r#"{"jsonrpc":"2.0","id":7,"method":"tools/call","params":{"name":"set_volume","arguments":{"level":50}}}"#;
const INIT: &str = r#"{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25","clientInfo":{"name":"claude-ai"}}}"#;

#[test]
fn a_slow_tool_is_never_sent_twice() {
    // Lens takes longer than the bridge waits: the old bridge sent the call a second time.
    let (port, seen) = fake_lens(|_, line| {
        if line.contains("set_volume") {
            std::thread::sleep(Duration::from_millis(900));
        }
        Some(r#"{"jsonrpc":"2.0","id":7,"result":{}}"#.into())
    });
    let connect = move || connect_link(port, "t", None, Duration::from_millis(250));
    let mut b = Bridge { link: None, hello: None, connect: &connect };
    assert!(b.send(INIT).unwrap().contains("result"));
    let reply: Value = serde_json::from_str(&b.send(SLOW_CALL).expect("an answer for the app, not silence")).unwrap();
    assert_eq!(reply["id"], 7);
    assert_eq!(reply["error"]["code"], -32001);
    assert_eq!(reply["error"]["data"]["resent"], false);
    assert!(reply["error"]["message"].as_str().unwrap().contains("not sent again"), "{reply}");
    assert!(b.link.is_none(), "the late answer must not be read as the next request's");
    std::thread::sleep(Duration::from_millis(1100));
    let calls = seen.lock().unwrap().iter().filter(|l| l.contains("set_volume")).count();
    assert_eq!(calls, 1, "{:?}", seen.lock().unwrap());
    // The next request goes out on a new connection, after saying who the app is again.
    let ping = r#"{"jsonrpc":"2.0","id":8,"method":"ping"}"#;
    assert!(b.send(ping).unwrap().contains("result"));
    let log = seen.lock().unwrap().clone();
    assert_eq!(&log[log.len() - 2..], [format!("1: {INIT}"), format!("1: {ping}")], "{log:?}");
    // A notification that times out is answered with nothing, as before.
    assert_eq!(unanswered(r#"{"jsonrpc":"2.0","method":"notifications/initialized"}"#, TIMED_OUT), "");
}

#[test]
fn a_connection_that_closes_after_the_request_is_not_retried() {
    // Lens closes without answering (it quit mid-call): the tool may have run, so no resend.
    let (port, seen) = fake_lens(|n, line| if n == 0 && line.contains("set_volume") { None } else { Some(r#"{"jsonrpc":"2.0","id":7,"result":{}}"#.into()) });
    let connect = move || connect_link(port, "t", None, Duration::from_secs(3));
    let mut b = Bridge { link: None, hello: None, connect: &connect };
    let reply: Value = serde_json::from_str(&b.send(SLOW_CALL).unwrap()).unwrap();
    assert_eq!(reply["error"]["code"], -32001);
    assert!(reply["error"]["message"].as_str().unwrap().contains("closed before it answered"), "{reply}");
    std::thread::sleep(Duration::from_millis(200));
    assert_eq!(seen.lock().unwrap().iter().filter(|l| l.contains("set_volume")).count(), 1);
}

#[test]
fn a_connection_that_dropped_before_the_request_is_replaced_and_the_request_sent_once() {
    // Lens restarted while the app was idle: the first connection is gone before anything is sent.
    let (port, seen) = fake_lens(|n, line| if n == 0 && line.contains("ping") { None } else { Some(r#"{"jsonrpc":"2.0","id":7,"result":{"ok":true}}"#.into()) });
    let connect = move || connect_link(port, "t", None, Duration::from_secs(3));
    let mut b = Bridge { link: None, hello: None, connect: &connect };
    assert!(b.send(INIT).unwrap().contains("result"));
    // Closes connection 0 from Lens's side; the bridge reports that one and drops the link.
    assert!(b.send(r#"{"jsonrpc":"2.0","id":2,"method":"ping"}"#).unwrap().contains("closed before it answered"));
    let reply = b.send(SLOW_CALL).unwrap();
    assert!(reply.contains("\"ok\":true"), "{reply}");
    let log = seen.lock().unwrap().clone();
    assert_eq!(log.iter().filter(|l| l.contains("set_volume")).count(), 1, "{log:?}");
    assert!(log.contains(&format!("1: {INIT}")), "the new connection is told who the app is: {log:?}");

    // The same, with the link still held: the bridge sees it is closed before it sends.
    // Lens's end closes it, as a restart does: shutting down our own end can fail on Windows
    // (NotConnected) and leave the connection open.
    let (port, seen) = fake_lens_that_quits(|_, _| Some(r#"{"jsonrpc":"2.0","id":7,"result":{"ok":true}}"#.into()), |n| n == 0);
    let connect = move || connect_link(port, "t", None, Duration::from_secs(3));
    let mut b = Bridge { link: None, hello: None, connect: &connect };
    assert!(b.send(INIT).unwrap().contains("result"));
    let until = Instant::now() + Duration::from_secs(5);
    while link_idle(b.link.as_ref().unwrap()) {
        assert!(Instant::now() < until, "the closed connection was never noticed");
        std::thread::sleep(Duration::from_millis(5));
    }
    assert!(b.send(SLOW_CALL).unwrap().contains("\"ok\":true"));
    let log = seen.lock().unwrap().clone();
    assert_eq!(log.iter().filter(|l| l.contains("set_volume")).count(), 1, "{log:?}");
    assert!(log.iter().any(|l| l.starts_with("1: ") && l.contains("set_volume")), "{log:?}");

    // Lens not there at all: None, and the caller answers offline as before.
    let nowhere = || None;
    let mut b = Bridge { link: None, hello: None, connect: &nowhere };
    assert!(b.send(SLOW_CALL).is_none());
}

/// An agent using an app makes many small calls: they are counted apart from the rest.
#[test]
fn calls_that_use_an_app_have_their_own_limit() {
    let mut s = Session::default();
    let now = Instant::now();
    for _ in 0..RATE_MAX_CALLS {
        assert!(s.allow_call(now, "lens_get"));
    }
    assert!(!s.allow_call(now, "lens_get"));
    for _ in 0..RATE_MAX_PC_CALLS {
        assert!(s.allow_call(now, "lens_pc_do"));
    }
    assert!(!s.allow_call(now, "lens_pc_look") && !s.allow_call(now, "lens_pc_show"), "one count for all of them");
    assert!(s.allow_call(now + RATE_WINDOW + Duration::from_secs(1), "lens_get"));
}

/// A picture goes out as a picture, and never as text in the structured part.
#[test]
fn a_picture_is_a_picture_in_the_reply() {
    let r = text_result("Notepad (v1)", Some(json!({ "view": "v1", PICTURE_KEY: "QUJD" })), false);
    assert_eq!(r["content"][1], json!({ "type": "image", "data": "QUJD", "mimeType": "image/jpeg" }));
    assert_eq!(r["structuredContent"], json!({ "view": "v1" }));
    assert_eq!(text_result("ok", None, false)["content"].as_array().unwrap().len(), 1);
}

/// The whole answer to an approved call is kept for the app that asked, and only for that app.
#[test]
fn an_approved_answer_is_only_for_the_app_that_asked() {
    keep_output("t-out-1", "Claude Desktop", "a long page".into(), Some(json!({ "view": "v9" })));
    assert_eq!(output_for("t-out-1", "Claude Desktop"), Some(("a long page".into(), Some(json!({ "view": "v9" })))));
    assert_eq!(output_for("t-out-1", "Someone else"), None);
    assert_eq!(output_for("t-out-2", "Claude Desktop"), None);
}

#[test]
fn a_paused_app_can_neither_act_nor_read_and_its_cards_wait() {
    let h = Fake { log: Mutex::new(vec![]), confirm: false };
    let mut s = Session { app: Some(("app-p".into(), "claude-desktop".into())), client: "Paused".into(), ..Session::default() };
    // Reads are held too, and nothing reaches the host.
    for (tool, args) in [("set_volume", r#"{"level": 10}"#), ("list_windows", "{}")] {
        let v = call(&mut s, &h, 1, tool, args);
        assert!(is_err(&v), "{tool}");
        assert!(text(&v).contains("Paused in Lens"), "{tool}: {}", text(&v));
    }
    assert!(h.log.lock().unwrap().is_empty());

    // A card already on screen can't be allowed, and its token still works after Resume.
    let e = enqueue_local("app", "t-paused", "apps_get", &json!({"id": "vlc"}), "Get VLC", "Paused", Value::Null).unwrap();
    assert!(list_for_person(&h).iter().find(|a| a.id == e.id).unwrap().held);
    assert_eq!(approve_action(&e.id, Some(&e.token), &h).unwrap_err(), "Agents are paused.");
    let still = find_action(&e.id).unwrap();
    assert_eq!((still.status.as_str(), &still.token), ("pending", &e.token));
    // Saying no is always possible.
    assert_eq!(decline_action(&e.id, &h).unwrap().status, "declined");
}

#[test]
fn an_app_too_many_is_told_so_and_not_that_lens_is_off() {
    let l = std::net::TcpListener::bind(("127.0.0.1", 0)).unwrap();
    let port = l.local_addr().unwrap().port();
    let lens = std::thread::spawn(move || say_full(l.accept().unwrap().0));
    assert!(connect_link(port, "t", None, Duration::from_secs(3)).is_none());
    lens.join().unwrap();
    assert_eq!(why_offline(), FULL);
    LENS_IS_FULL.store(false, Ordering::SeqCst);
    assert_eq!(why_offline(), OFFLINE);
}
