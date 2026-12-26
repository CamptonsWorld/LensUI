//! Lens Mobile: your phone as a trackpad, keyboard, media remote, app launcher and game
//! controller for this PC, from a web page Lens serves on your home network. No app store, no
//! account, nothing through the internet. Off by default (docs/MOBILE.md).
//!
//! Security, honestly:
//! * **Off until you turn it on** in Settings › Lens Mobile. While it's on, a phone icon shows in
//!   the Top Bar with the number of connected phones, and one click turns it off.
//! * **Pairing by QR code.** The code holds `http://<this PC>:<port>/#p=<id>.<key>`: a random id
//!   and a random 32-byte key from the OS. The key is in the URL *fragment*, which browsers never
//!   send, so it never crosses the network. A code works for one phone and for 5 minutes.
//! * **Every message is sealed** (ChaCha20-Poly1305, `seal.rs`) with a key made for that one
//!   connection from the phone's key, a fresh challenge from the PC and a fresh value from the
//!   phone (`seal::session_key`), bound to the challenge and a counter that only goes up. Someone else on your Wi-Fi
//!   can see that a phone is talking to Lens, but can't read what you type or send commands, and
//!   can't replay a recorded message. Remote Mouse's 2021 flaws (unauthenticated commands,
//!   replayed packets) are exactly what this rules out.
//! * What it does not protect against: someone who controls your network *and* can change the
//!   page while your phone loads it (an active attack). The page is served over plain HTTP,
//!   because a home network has no certificate Lens could use. HTTPS is planned.
//! * Only private IPv4 addresses on this PC's /24 are answered; the Host header must be this PC's
//!   address (no DNS rebinding) and the WebSocket's Origin must be this page; requests are
//!   rate-limited and wrong keys block a device for 5 minutes (shared `music::remote` helpers).
//! * A phone can only do what `proto.rs` lists. No files, no settings, no shell commands. At the
//!   Everything level it also sees the main screen (Desk), talks to Lens (Chat, through the same
//!   Lens Magic runner and safety gate as the PC) and answers the shared approval queue (Agents)
//!   with each request's own one-time token, exactly as the card on the PC would. Windows
//!   keeps `SendInput` out of administrator windows, the sign-in screen and UAC prompts.
//! * "What phones can do": **Everything** (trackpad and keyboard too) or **Media, apps and games**.
//! * Remembered phones are sealed with DPAPI in `%APPDATA%\LensUI\mobile_devices.bin`; remove one
//!   in Settings and it's refused from then on. Held buttons are released when a phone drops.
//! * Lens never adds a firewall rule. Windows may ask once whether Lens may use the network:
//!   allow Private networks only.

pub mod claude;
pub mod devices;
pub mod input;
pub mod proto;
pub mod screen;
pub mod seal;
pub mod ws;

use crate::music::remote::{lan_address, random_token, token_eq, RateLimiter};

/// Private address on this PC's /24, and not this PC itself (the end-to-end test, which runs the
/// browser on the same machine, is the one exception).
fn peer_allowed(local: Ipv4Addr, peer: IpAddr) -> bool {
    crate::music::remote::peer_allowed(local, peer) || (cfg!(test) && peer == IpAddr::V4(local))
}
use proto::{Cmd, Level};
use serde::{Deserialize, Serialize};
use std::io::{Read, Write};
use std::net::{IpAddr, Ipv4Addr, TcpStream};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::mpsc;
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use tauri::AppHandle;
#[cfg(not(test))]
use tauri::Emitter;

pub const DEFAULT_PORT: u16 = 43121;
pub const EVENT: &str = "lens://mobile";
pub const EVENT_PAD: &str = "lens://mobile/pad";
pub const MAX_CONNECTIONS: usize = 4;
/// A QR code is good for this long.
pub const PAIR_TTL_MS: u64 = 5 * 60_000;
/// Messages per phone per second before extra ones are dropped (a trackpad sends ~120).
pub const MSG_PER_SEC: u32 = 400;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct MobileConfig {
    /// Lens Mobile is serving. Off by default.
    pub enabled: bool,
    /// "full" (trackpad and keyboard too) or "remote" (media, apps, slides and games).
    pub level: String,
}

impl Default for MobileConfig {
    fn default() -> Self {
        MobileConfig { enabled: false, level: "full".into() }
    }
}

/// What Settings and the Top Bar show.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MobileInfo {
    pub on: bool,
    /// The QR code's address while a code is waiting.
    pub pair_url: Option<String>,
    /// When the code stops working (Unix ms).
    pub pair_expires_ms: Option<u64>,
    pub address: String,
    pub level: String,
    pub devices: Vec<devices::DeviceInfo>,
    pub connected: usize,
    pub note: Option<String>,
}

struct Pending {
    id: String,
    key: [u8; 32],
    expires_ms: u64,
}

struct Conn {
    serial: u64,
    device: String,
    name: String,
    /// Plaintext JSON to seal and send to this phone.
    tx: mpsc::Sender<String>,
}

struct Hub {
    local: Ipv4Addr,
    port: u16,
    pending: Option<Pending>,
    store: devices::Store,
    conns: Vec<Conn>,
    level: Level,
    limiter: RateLimiter,
}

static RUNNING: AtomicBool = AtomicBool::new(false);
static STOP: AtomicBool = AtomicBool::new(false);
static SERIAL: AtomicU64 = AtomicU64::new(1);
/// Which start this is. A listener, a phone's session or the pusher from an earlier start sees
/// that the number moved on and ends, so it can never serve into a later start's hub.
static GEN: AtomicU64 = AtomicU64::new(0);
/// A listener was left waiting on an address this PC no longer has (see `stop`).
static ORPHAN: AtomicBool = AtomicBool::new(false);
static HUB: Mutex<Option<Hub>> = Mutex::new(None);
static APP: OnceLock<AppHandle> = OnceLock::new();
static NOTE: Mutex<Option<String>> = Mutex::new(None);

fn now_ms() -> u64 {
    crate::music::now_unix_ms()
}

fn hub<R>(f: impl FnOnce(&mut Hub) -> R) -> Option<R> {
    HUB.lock().ok().and_then(|mut g| g.as_mut().map(f))
}

pub fn is_running() -> bool {
    RUNNING.load(Ordering::SeqCst)
}

pub fn info() -> MobileInfo {
    let note = NOTE.lock().ok().and_then(|g| g.clone());
    let level = crate::config::snapshot().mobile.level.clone();
    hub(|h| {
        let now = now_ms();
        let pend = h.pending.as_ref().filter(|p| p.expires_ms > now);
        MobileInfo {
            on: true,
            pair_url: pend.map(|p| format!("http://{}:{}/#p={}.{}", h.local, h.port, p.id, seal::b64url(&p.key))),
            pair_expires_ms: pend.map(|p| p.expires_ms),
            address: format!("{}:{}", h.local, h.port),
            level: h.level.as_str().into(),
            devices: h
                .store
                .devices
                .iter()
                .map(|d| devices::DeviceInfo { id: d.id.clone(), name: d.name.clone(), added_ms: d.added_ms, last_seen_ms: d.last_seen_ms, connected: h.conns.iter().any(|c| c.device == d.id) })
                .collect(),
            connected: h.conns.len(),
            note: None,
        }
    })
    .unwrap_or_else(|| MobileInfo {
        on: false,
        pair_url: None,
        pair_expires_ms: None,
        address: String::new(),
        level: level.clone(),
        devices: devices::load()
            .devices
            .into_iter()
            .map(|d| devices::DeviceInfo { id: d.id, name: d.name, added_ms: d.added_ms, last_seen_ms: d.last_seen_ms, connected: false })
            .collect(),
        connected: 0,
        note,
    })
}

fn emit_info() {
    emit(EVENT, serde_json::to_value(info()).unwrap_or_default());
}

/// Tells Lens's windows. Not in unit tests: reaching Tauri's emit from a test pulls the webview
/// code into the test binary, which then needs the app manifest to start
/// (STATUS_ENTRYPOINT_NOT_FOUND, see app::renderer).
fn emit(event: &str, payload: serde_json::Value) {
    #[cfg(not(test))]
    if let Some(app) = APP.get() {
        let _ = app.emit(event, payload);
    }
    #[cfg(test)]
    let _ = (event, payload);
}

fn random_bytes32() -> Result<[u8; 32], String> {
    let hex = random_token()?;
    let mut k = [0u8; 32];
    for (i, b) in k.iter_mut().enumerate() {
        *b = u8::from_str_radix(&hex[i * 2..i * 2 + 2], 16).map_err(|e| e.to_string())?;
    }
    Ok(k)
}

/// Starts serving. Returns what Settings shows.
pub fn start(app: &AppHandle, level: &str) -> Result<MobileInfo, String> {
    let _ = APP.set(app.clone());
    start_core(level)
}

/// Whether this start is still the one serving.
fn current(gen: u64) -> bool {
    GEN.load(Ordering::SeqCst) == gen
}

/// Marks start `gen` as over: no hub, not running, and the windows are told. Nothing changes when a
/// later start has taken over. True when it was this start that ended.
fn finish(gen: u64) -> bool {
    if !current(gen) {
        return false;
    }
    if let Ok(mut g) = HUB.lock() {
        *g = None;
    }
    RUNNING.store(false, Ordering::SeqCst);
    emit_info();
    true
}

fn start_core(level: &str) -> Result<MobileInfo, String> {
    if is_running() {
        if !STOP.load(Ordering::SeqCst) {
            return Ok(info());
        }
        // Turned off a moment ago and the listener is still closing. Answering with the old state
        // here used to leave Lens Mobile off while Settings showed it on, so give the listener a
        // moment, then start again from a clean state either way.
        for _ in 0..50 {
            if !is_running() {
                break;
            }
            std::thread::sleep(Duration::from_millis(10));
        }
        if is_running() {
            ORPHAN.store(true, Ordering::SeqCst);
            finish(GEN.load(Ordering::SeqCst));
        }
    }
    // The end-to-end test runs where there's no home network: it names an address to use.
    #[cfg(test)]
    let lan_address = || std::env::var("LENS_MOBILE_TEST_ADDR").ok().and_then(|a| a.parse().ok()).or_else(lan_address);
    let local = lan_address().ok_or("This PC isn't on a home network (no private IPv4 address), so Lens Mobile can't start. Connect to Wi-Fi or Ethernet at home and try again.")?;
    let listener = std::net::TcpListener::bind((local, DEFAULT_PORT))
        .or_else(|e| {
            // A listener left behind on this address by an earlier start still holds the port:
            // wake it so it lets go, then try once more (phones remember the port).
            if !ORPHAN.swap(false, Ordering::SeqCst) {
                return Err(e);
            }
            crate::wake::nudge_listener(std::net::SocketAddr::from((local, DEFAULT_PORT)));
            std::thread::sleep(Duration::from_millis(100));
            std::net::TcpListener::bind((local, DEFAULT_PORT))
        })
        .or_else(|_| std::net::TcpListener::bind((local, 0)))
        .map_err(|_| "Couldn't open a port for Lens Mobile.".to_string())?;
    let port = listener.local_addr().map(|a| a.port()).unwrap_or(DEFAULT_PORT);
    // Blocking accept: the thread sleeps until a phone connects; stop() wakes it.
    if let Ok(mut g) = HUB.lock() {
        *g = Some(Hub { local, port, pending: None, store: devices::load(), conns: Vec::new(), level: Level::parse(level), limiter: RateLimiter::default() });
    }
    if let Ok(mut n) = NOTE.lock() {
        *n = None;
    }
    let gen = GEN.fetch_add(1, Ordering::SeqCst) + 1;
    STOP.store(false, Ordering::SeqCst);
    RUNNING.store(true, Ordering::SeqCst);
    let spawned = std::thread::Builder::new().name("lens-mobile".into()).spawn(move || {
        while !STOP.load(Ordering::SeqCst) && current(gen) {
            match listener.accept() {
                Ok(_) if STOP.load(Ordering::SeqCst) || !current(gen) => break,
                Ok((stream, peer)) => {
                    let ip = peer.ip();
                    let _ = std::thread::Builder::new().name("lens-mobile-conn".into()).spawn(move || serve(stream, ip, gen));
                }
                Err(_) => std::thread::sleep(Duration::from_millis(500)),
            }
        }
        // The port is free before anyone is told it stopped, so turning it on again gets it back.
        drop(listener);
        finish(gen);
    });
    if let Err(e) = spawned {
        finish(gen);
        return Err(e.to_string());
    }
    std::thread::Builder::new().name("lens-mobile-push".into()).spawn(move || pusher(gen)).ok();
    emit_info();
    Ok(info())
}

/// Stops serving; every phone is disconnected (their held buttons are released).
pub fn stop() {
    STOP.store(true, Ordering::SeqCst);
    let gen = GEN.load(Ordering::SeqCst);
    let addr = hub(|h| {
        for c in &h.conns {
            let _ = c.tx.send(r#"{"t":"bye","text":"Lens Mobile was turned off on your PC"}"#.into());
        }
        std::net::SocketAddr::from((h.local, h.port))
    });
    let Some(addr) = addr else { return };
    // Wakes the listener out of its blocking accept; it then ends by itself. Off this thread: when
    // the address is gone the attempt takes its whole second, and Settings calls this directly.
    crate::failsafe::thread::spawn(move || {
        if TcpStream::connect_timeout(&addr, Duration::from_millis(1_000)).is_err() {
            // The PC no longer has that address (the Wi-Fi changed, it slept), so nothing can
            // reach the listener to wake it. Lens Mobile used to stay "on" and refuse to start
            // again until Lens restarted; mark it stopped here instead.
            ORPHAN.store(true, Ordering::SeqCst);
            finish(gen);
        }
    });
}

/// A new QR code (replaces any waiting one).
pub fn new_pairing() -> Result<MobileInfo, String> {
    if !is_running() {
        return Err("Turn on Lens Mobile first.".into());
    }
    let key = random_bytes32()?;
    let id = random_token()?[..16].to_string();
    hub(|h| h.pending = Some(Pending { id, key, expires_ms: now_ms() + PAIR_TTL_MS }));
    emit_info();
    Ok(info())
}

pub fn cancel_pairing() {
    hub(|h| h.pending = None);
    emit_info();
}

/// Forgets a phone: its key is deleted and, if it's connected, it's disconnected.
pub fn remove_device(id: &str) -> Result<MobileInfo, String> {
    let mut store = if is_running() { hub(|h| h.store.clone()).unwrap_or_default() } else { devices::load() };
    store.remove(id);
    devices::save(&store)?;
    hub(|h| {
        h.store = store.clone();
        for c in h.conns.iter().filter(|c| c.device == id) {
            let _ = c.tx.send(r#"{"t":"bye","text":"Your PC removed this phone","forget":true}"#.into());
        }
    });
    emit_info();
    Ok(info())
}

pub fn set_level(level: &str) {
    let l = Level::parse(level);
    hub(|h| {
        h.level = l;
        for c in &h.conns {
            let _ = c.tx.send(format!(r#"{{"t":"level","level":"{}"}}"#, l.as_str()));
        }
    });
    emit_info();
}

/// Sends a message to every connected phone (the Arcade's scores, for example).
pub fn broadcast(json: &str) {
    hub(|h| {
        for c in &h.conns {
            let _ = c.tx.send(json.to_string());
        }
    });
}

/// Sends to one phone by its connection number (the Arcade's player number).
pub fn send_to(serial: u64, json: &str) {
    hub(|h| {
        if let Some(c) = h.conns.iter().find(|c| c.serial == serial) {
            let _ = c.tx.send(json.to_string());
        }
    });
}

// ------------------------------------------------------------------------------- HTTP

#[derive(Debug, Default, Clone, PartialEq)]
pub struct Head {
    pub method: String,
    pub path: String,
    pub query: String,
    pub host: String,
    pub origin: String,
    pub upgrade: bool,
    pub ws_key: String,
}

pub fn parse_head(head: &str) -> Option<Head> {
    if head.len() > 8 * 1024 {
        return None;
    }
    let mut lines = head.split("\r\n");
    let mut first = lines.next()?.split(' ');
    let method = first.next()?.to_string();
    let target = first.next()?;
    if !first.next()?.starts_with("HTTP/1.") || !target.starts_with('/') {
        return None;
    }
    let (path, query) = target.split_once('?').unwrap_or((target, ""));
    let mut h = Head { method, path: path.into(), query: query.into(), ..Default::default() };
    for line in lines {
        let Some((k, v)) = line.split_once(':') else { continue };
        let v = v.trim();
        match k.trim().to_ascii_lowercase().as_str() {
            "host" => h.host = v.into(),
            "origin" => h.origin = v.into(),
            "upgrade" => h.upgrade = v.eq_ignore_ascii_case("websocket"),
            "sec-websocket-key" => h.ws_key = v.into(),
            _ => {}
        }
    }
    Some(h)
}

pub const PAGE_HTML: &str = include_str!("page/index.html");
pub const PAGE_CSS: &str = include_str!("page/mobile.css");
pub const PAGE_JS: &str = include_str!("page/mobile.js");
pub const SEAL_JS: &str = include_str!("page/seal.js");
/// The Buddy's drawing code for the phone page, built from src/buddy by tools/buddy/build.mjs.
pub const BUDDY_JS: &str = include_str!("page/lensbuddy.js");
pub const ICON_SVG: &str = include_str!("page/icon.svg");
pub const MANIFEST: &str = include_str!("page/manifest.json");

/// The static files (anyone on the home network may load the page; it holds no secrets and
/// does nothing without a key).
pub fn static_file(path: &str) -> Option<(&'static str, &'static str)> {
    Some(match path {
        "/" | "/index.html" => ("text/html; charset=utf-8", PAGE_HTML),
        "/mobile.css" => ("text/css; charset=utf-8", PAGE_CSS),
        "/mobile.js" => ("text/javascript; charset=utf-8", PAGE_JS),
        "/seal.js" => ("text/javascript; charset=utf-8", SEAL_JS),
        "/lensbuddy.js" => ("text/javascript; charset=utf-8", BUDDY_JS),
        "/icon.svg" => ("image/svg+xml", ICON_SVG),
        "/manifest.json" => ("application/manifest+json", MANIFEST),
        _ => return None,
    })
}

pub fn http_response(status: u16, ctype: &str, body: &[u8], host: &str) -> Vec<u8> {
    let reason = match status {
        200 => "OK",
        400 => "Bad Request",
        403 => "Forbidden",
        404 => "Not Found",
        429 => "Too Many Requests",
        _ => "Error",
    };
    let mut out = format!(
        "HTTP/1.1 {status} {reason}\r\nContent-Type: {ctype}\r\nContent-Length: {}\r\nCache-Control: no-store\r\nX-Frame-Options: DENY\r\nX-Content-Type-Options: nosniff\r\nReferrer-Policy: no-referrer\r\nContent-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src ws://{host}; manifest-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'\r\nConnection: close\r\n\r\n",
        body.len()
    )
    .into_bytes();
    out.extend_from_slice(body);
    out
}

/// The request checks that come before anything else: who's asking, and for which address.
pub fn gate(local: Ipv4Addr, port: u16, peer: IpAddr, h: &Head) -> Result<(), (u16, &'static str)> {
    if !peer_allowed(local, peer) {
        return Err((403, "Lens Mobile only answers phones on the same home network as this PC."));
    }
    if h.host != format!("{}:{}", local, port) {
        return Err((400, "Open the address Lens shows."));
    }
    if h.upgrade {
        if h.path != "/ws" || h.ws_key.is_empty() {
            return Err((400, "Not a Lens Mobile connection."));
        }
        if h.origin != format!("http://{}:{}", local, port) {
            return Err((403, "Lens Mobile only talks to its own page."));
        }
    } else if h.method != "GET" {
        return Err((400, "Not allowed."));
    }
    Ok(())
}

fn serve(mut stream: TcpStream, peer: IpAddr, gen: u64) {
    let _ = stream.set_nonblocking(false);
    let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
    let _ = stream.set_write_timeout(Some(Duration::from_secs(5)));
    let Some((local, port, blocked)) = hub(|h| (h.local, h.port, h.limiter.blocked(peer, now_ms()) || !h.limiter.allow(peer, now_ms()))) else { return };
    if !peer_allowed(local, peer) || blocked {
        return;
    }
    let mut buf = Vec::with_capacity(1024);
    let mut chunk = [0u8; 2048];
    let end = loop {
        match stream.read(&mut chunk) {
            Ok(0) | Err(_) => return,
            Ok(n) => buf.extend_from_slice(&chunk[..n]),
        }
        if let Some(i) = buf.windows(4).position(|w| w == b"\r\n\r\n") {
            break i;
        }
        if buf.len() > 8 * 1024 {
            return;
        }
    };
    let Ok(text) = std::str::from_utf8(&buf[..end]) else { return };
    let Some(head) = parse_head(text) else { return };
    let host = format!("{}:{}", local, port);
    if let Err((code, msg)) = gate(local, port, peer, &head) {
        let _ = stream.write_all(&http_response(code, "text/plain; charset=utf-8", msg.as_bytes(), &host));
        return;
    }
    if !head.upgrade {
        let resp = match static_file(&head.path) {
            Some((ct, body)) => http_response(200, ct, body.as_bytes(), &host),
            None => http_response(404, "text/plain; charset=utf-8", b"Not found.", &host),
        };
        let _ = stream.write_all(&resp);
        return;
    }
    let device = crate::music::remote::form_value(&head.query, "d").unwrap_or_default();
    // The phone's random half of this connection's key. A page from before this was needed
    // (left open across a Lens update) is asked to load again; its pairing is kept.
    let Some(phone_nonce) = crate::music::remote::form_value(&head.query, "n").and_then(|n| seal::parse_phone_nonce(&n)) else {
        let _ = stream.write_all(&http_response(400, "text/plain; charset=utf-8", b"Reload this page.", &host));
        return;
    };
    let answer = format!("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: {}\r\n\r\n", ws::accept_key(&head.ws_key));
    if stream.write_all(answer.as_bytes()).is_err() {
        return;
    }
    let leftover = buf[end + 4..].to_vec();
    session(stream, peer, device, phone_nonce, leftover, gen);
}

// ------------------------------------------------------------------------------- a phone's session

struct Link {
    stream: TcpStream,
    key: [u8; 32],
    aad: [u8; 16],
    send_ctr: u64,
}

impl Link {
    fn send(&mut self, json: &str) -> bool {
        let f = seal::frame(&self.key, seal::PC_TO_PHONE, self.send_ctr, json.as_bytes(), &self.aad);
        self.send_ctr += 1;
        self.stream.write_all(&ws::encode(ws::Op::Binary, &f)).is_ok()
    }
}

fn pc_name() -> String {
    std::env::var("COMPUTERNAME").unwrap_or_else(|_| "Your PC".into())
}

fn session(mut stream: TcpStream, peer: IpAddr, device: String, phone_nonce: [u8; 16], mut buf: Vec<u8>, gen: u64) {
    let challenge = match random_bytes32() {
        Ok(b) => {
            let mut c = [0u8; 16];
            c.copy_from_slice(&b[..16]);
            c
        }
        Err(_) => return,
    };
    let hexc: String = challenge.iter().map(|b| format!("{:02x}", b)).collect();
    let hello = format!(r#"{{"t":"challenge","c":"{}","pc":{}}}"#, hexc, serde_json::to_string(&pc_name()).unwrap_or_default());
    if stream.write_all(&ws::encode(ws::Op::Text, hello.as_bytes())).is_err() {
        return;
    }
    // Which key: a remembered phone, or the waiting QR code.
    let found = hub(|h| {
        if let Some(d) = h.store.find(&device) {
            return d.key_bytes().map(|k| (k, false));
        }
        match &h.pending {
            Some(p) if token_eq(&p.id, &device) && p.expires_ms > now_ms() => Some((p.key, true)),
            _ => None,
        }
    })
    .flatten();
    let Some((key, pairing)) = found else {
        hub(|h| h.limiter.fail(peer, now_ms()));
        let _ = stream.write_all(&ws::encode(ws::Op::Text, br#"{"t":"refused","why":"unknown"}"#));
        let _ = stream.write_all(&ws::close(4001));
        return;
    };
    // Frames are sealed with a key made for this connection only (see `seal::session_key`).
    let key = seal::session_key(&key, &challenge, &phone_nonce);
    let _ = stream.set_read_timeout(Some(Duration::from_millis(40)));
    let mut link = Link { stream, key, aad: challenge, send_ctr: 0 };
    let (tx, rx) = mpsc::channel::<String>();
    let serial = SERIAL.fetch_add(1, Ordering::SeqCst);
    let mut authed = false;
    let mut last_ctr: i64 = -1;
    let mut held = input::Held::default();
    let mut win = (now_ms(), 0u32);
    let mut last_rx = now_ms();
    let mut chunk = [0u8; 8192];
    let hello_deadline = now_ms() + 10_000;
    'outer: loop {
        if STOP.load(Ordering::SeqCst) || !current(gen) {
            let _ = link.send(r#"{"t":"bye","text":"Lens Mobile was turned off on your PC"}"#);
            let _ = link.stream.write_all(&ws::close(4002));
            break;
        }
        if !authed && now_ms() > hello_deadline {
            break;
        }
        // Silence for 45 s (the page pings every 15 s): the phone is gone.
        if now_ms().saturating_sub(last_rx) > 45_000 {
            break;
        }
        while let Ok(msg) = rx.try_recv() {
            let bye = msg.contains(r#""t":"bye""#);
            if !link.send(&msg) {
                break 'outer;
            }
            if bye {
                let _ = link.stream.write_all(&ws::close(if msg.contains("forget") { 4001 } else { 4002 }));
                break 'outer;
            }
        }
        match link.stream.read(&mut chunk) {
            Ok(0) => break,
            Ok(n) => buf.extend_from_slice(&chunk[..n]),
            Err(e) if matches!(e.kind(), std::io::ErrorKind::WouldBlock | std::io::ErrorKind::TimedOut) => {}
            Err(_) => break,
        }
        loop {
            match ws::parse(&buf) {
                ws::Parse::More => break,
                ws::Parse::Bad(_) => break 'outer,
                ws::Parse::Frame(f, used) => {
                    buf.drain(..used);
                    last_rx = now_ms();
                    match f.op {
                        ws::Op::Close => break 'outer,
                        ws::Op::Ping => {
                            let _ = link.stream.write_all(&ws::encode(ws::Op::Pong, &f.payload));
                        }
                        ws::Op::Pong | ws::Op::Text => {}
                        ws::Op::Binary => {
                            let Some((ctr, plain)) = seal::unframe(&key, seal::PHONE_TO_PC, &f.payload, &challenge) else {
                                hub(|h| h.limiter.fail(peer, now_ms()));
                                if !authed {
                                    // An old or copied key (a photo of a used QR code, say).
                                    let _ = link.stream.write_all(&ws::encode(ws::Op::Text, br#"{"t":"refused","why":"unknown"}"#));
                                    let _ = link.stream.write_all(&ws::close(4001));
                                }
                                break 'outer;
                            };
                            if (ctr as i64) <= last_ctr {
                                break 'outer;
                            }
                            last_ctr = ctr as i64;
                            let now = now_ms();
                            if now.saturating_sub(win.0) >= 1000 {
                                win = (now, 0);
                            }
                            win.1 += 1;
                            if win.1 > MSG_PER_SEC {
                                continue;
                            }
                            let Some(cmd) = proto::parse(&plain) else { continue };
                            if !authed {
                                let Cmd::Hello { name } = cmd else { break 'outer };
                                match admit(serial, &device, &name, pairing, tx.clone()) {
                                    Ok(welcome) => {
                                        authed = true;
                                        if !link.send(&welcome) {
                                            break 'outer;
                                        }
                                        push_now(&tx, true);
                                        push_extras(&tx);
                                    }
                                    Err(why) => {
                                        let _ = link.stream.write_all(&ws::encode(ws::Op::Text, format!(r#"{{"t":"refused","why":"{}"}}"#, why).as_bytes()));
                                        break 'outer;
                                    }
                                }
                                continue;
                            }
                            if let Cmd::Forget = cmd {
                                let _ = remove_device(&device);
                                break 'outer;
                            }
                            handle(serial, &cmd, &mut held, &tx);
                        }
                    }
                }
            }
        }
    }
    input::release_all(&mut held);
    hub(|h| h.conns.retain(|c| c.serial != serial));
    if authed {
        emit(EVENT_PAD, serde_json::json!({ "player": serial, "left": true }));
        emit_info();
    }
}

/// Lets a phone in after its sealed hello: a remembered phone, or the QR code being used now.
fn admit(serial: u64, device: &str, name: &str, pairing: bool, tx: mpsc::Sender<String>) -> Result<String, &'static str> {
    let out = hub(|h| {
        let r = admit_in(h, serial, device, name, pairing, tx, now_ms(), random_bytes32);
        if r.is_ok() {
            let _ = devices::save(&h.store);
        }
        r
    })
    .unwrap_or(Err("off"))?;
    emit_info();
    let apps = apps_json();
    let rekey = out.1.map(|k| format!(r#","rekey":"{}""#, k)).unwrap_or_default();
    // `arcade`: whether the phone shows Remote › Play (the Arcade can be hidden in a build).
    // Lens Buddy, in a build that has it: the look its page last shared, so the phone shows the
    // same Buddy. The line is base64url text (buddy::clean_code), so it goes in as it is.
    let buddy = crate::buddy::for_phone().map(|code| format!(r#","buddy":"{}""#, code)).unwrap_or_default();
    Ok(format!(
        r#"{{"t":"welcome","pc":{},"level":"{}","player":{},"arcade":{},"apps":{}{}{}}}"#,
        serde_json::to_string(&pc_name()).unwrap_or_default(),
        out.0.as_str(),
        serial,
        crate::commands::mobile::arcade_available(),
        apps,
        rekey,
        buddy
    ))
}

/// `admit`'s decision, on the hub alone: the caller saves the phones and tells the windows.
/// `fresh_key` makes the new phone's own key when a QR code is being used.
#[allow(clippy::too_many_arguments)]
fn admit_in(
    h: &mut Hub,
    serial: u64,
    device: &str,
    name: &str,
    pairing: bool,
    tx: mpsc::Sender<String>,
    now: u64,
    fresh_key: impl FnOnce() -> Result<[u8; 32], String>,
) -> Result<(Level, Option<String>), &'static str> {
    if h.conns.len() >= MAX_CONNECTIONS {
        return Err("full");
    }
    let mut rekey = None;
    if pairing {
        // One code, one phone: a second connection that picked up the same code before the
        // first one finished is refused.
        if !h.pending.as_ref().is_some_and(|p| token_eq(&p.id, device) && p.expires_ms > now) {
            return Err("unknown");
        }
        // The code is used up the moment a phone proves it has the key, and the phone gets a
        // new key of its own (inside this sealed welcome), so a photo of the QR code is
        // worthless from now on.
        h.pending = None;
        let fresh = fresh_key().map_err(|_| "error")?;
        let hexk: String = fresh.iter().map(|b| format!("{:02x}", b)).collect();
        rekey = Some(seal::b64url(&fresh));
        h.store.add(devices::Device { id: device.into(), name: name.into(), key: hexk, added_ms: now, last_seen_ms: now });
    } else if h.store.find(device).is_none() {
        // Removed in Settings after this connection read its key and before its hello arrived:
        // a removed phone is refused from then on, with no window where it still gets in.
        return Err("unknown");
    } else {
        h.store.seen(device, name, now);
    }
    h.conns.push(Conn { serial, device: device.into(), name: name.into(), tx });
    Ok((h.level, rekey))
}

fn level() -> Level {
    hub(|h| h.level).unwrap_or(Level::Remote)
}

#[cfg(test)]
static SEEN: Mutex<Vec<String>> = Mutex::new(Vec::new());

fn handle(serial: u64, cmd: &Cmd, held: &mut input::Held, tx: &mpsc::Sender<String>) {
    if cmd.needs_full() && level() != Level::Full {
        return;
    }
    #[cfg(test)]
    {
        // Unit tests record the command instead of running it: reaching the Windows input and
        // window code from a test pulls it into the test binary, which then needs the app manifest
        // to start (STATUS_ENTRYPOINT_NOT_FOUND).
        let _ = (serial, &held);
        SEEN.lock().unwrap().push(format!("{:?}", cmd));
        if matches!(cmd, Cmd::List) {
            let _ = tx.send(r#"{"t":"windows","list":[{"id":"w1","title":"Test window","app":"test","front":true}]}"#.into());
        }
    }
    #[cfg(not(test))]
    run(serial, cmd, held, tx);
}

#[cfg(not(test))]
fn run(serial: u64, cmd: &Cmd, held: &mut input::Held, tx: &mpsc::Sender<String>) {
    let app = APP.get();
    match cmd {
        Cmd::Hello { .. } | Cmd::Ping | Cmd::Forget => {}
        Cmd::Move { dx, dy } => {
            input::move_by(*dx, *dy);
        }
        Cmd::Button { b, down } => {
            input::button(held, *b, *down);
        }
        Cmd::Click { b } => {
            input::click(*b);
        }
        Cmd::Scroll { dx, dy } => {
            input::scroll(*dx, *dy);
        }
        Cmd::Text(s) => {
            if !input::text(s) {
                let _ = tx.send(r#"{"t":"note","text":"Windows blocked the typing (the app may be running as administrator)."}"#.into());
            }
        }
        Cmd::Key { key, mods } => {
            input::key(*key, *mods);
        }
        Cmd::Media { action, value } => match *action {
            "mute" | "vol_up" | "vol_down" => {
                input::media_key(action);
            }
            a => crate::win_media::media_control_action(a, *value),
        },
        Cmd::Volume(v) => {
            let _ = crate::win_quick_settings::set_system_volume(*v);
        }
        Cmd::Launch(id) => {
            if let Some(app) = app {
                launch(app, id);
            }
        }
        Cmd::Focus(id) => {
            if let Some(h) = id.strip_prefix('w').and_then(|n| n.parse::<isize>().ok()) {
                // Lens's own windows (Lens Browser, Notes and the other Lens apps) are Lens's to show.
                if let Some(win) = app.and_then(|a| lens_window(a, h)) {
                    let _ = win.unminimize();
                    let _ = win.show();
                    let _ = win.set_focus();
                // Otherwise only windows that are actually open now.
                } else if crate::win_windows::list_running_windows().iter().any(|w| w.hwnd == h) {
                    crate::win_windows::focus_window(h);
                }
            }
        }
        Cmd::Window { id, action } => {
            if let Some(h) = id.strip_prefix('w').and_then(|n| n.parse::<isize>().ok()) {
                if let Some(win) = app.and_then(|a| lens_window(a, h)) {
                    let _ = match *action {
                        "close" => win.close(),
                        "minimize" => win.minimize(),
                        _ => {
                            if win.is_maximized().unwrap_or(false) {
                                win.unmaximize()
                            } else {
                                win.maximize()
                            }
                        }
                    };
                } else if crate::win_windows::list_running_windows().iter().any(|w| w.hwnd == h) {
                    // A polite close (the app can still ask to save), the same as its title bar's X.
                    crate::win_windows::window_action(h, action);
                }
            }
            let tx = tx.clone();
            crate::failsafe::thread::spawn(move || {
                // Give the window a moment to go, then refresh the phone's lists.
                std::thread::sleep(Duration::from_millis(400));
                let _ = tx.send(windows_json());
            });
        }
        Cmd::Lens(a) => {
            if let Some(app) = app {
                lens_action(app, a);
            }
        }
        Cmd::Look { k, v } => {
            if let Some(app) = app {
                let (app, k, v, tx) = (app.clone(), *k, v.clone(), tx.clone());
                // Applying a theme writes settings, so not on the phone's connection thread.
                crate::failsafe::thread::spawn(move || {
                    let note = match look_apply(&app, k, &v) {
                        Ok(Some(undo)) => serde_json::json!({ "t": "note", "text": look_done(k), "undo": undo }),
                        Ok(None) => serde_json::json!({ "t": "note", "text": if k == "undo" { "Put back" } else { "Already that way" } }),
                        Err(e) => serde_json::json!({ "t": "note", "text": e }),
                    };
                    let _ = tx.send(note.to_string());
                    let _ = tx.send(look_now(false));
                });
            }
        }
        Cmd::Claude(ask) => claude_cmd(serial, ask, tx),
        Cmd::Music(ask) => {
            use proto::MusicAsk;
            match ask {
                MusicAsk::Source(id) => {
                    // Only an app Lens Music lists right now.
                    if crate::music::now().sessions.iter().any(|s| s.id == *id) {
                        crate::music::select_session(id);
                        crate::music::refresh();
                    }
                }
                MusicAsk::Sleep { min, end } => {
                    crate::music::set_sleep(Some(*min).filter(|m| *m > 0), *end);
                }
                MusicAsk::Shuffle(on) => {
                    let _ = crate::music::control("shuffle", Some(if *on { 1.0 } else { 0.0 }));
                }
                MusicAsk::Repeat(v) => {
                    let _ = crate::music::control("repeat", Some(*v as f64));
                }
                MusicAsk::Lyrics => {
                    let tx = tx.clone();
                    // A lookup can reach LRCLIB, so it gets its own thread.
                    crate::failsafe::thread::spawn(move || {
                        let _ = tx.send(lyrics_now());
                    });
                }
                MusicAsk::Played => {
                    let list = if crate::music::config().history { crate::music::history::load() } else { Vec::new() };
                    let _ = tx.send(played_json(&list));
                }
                MusicAsk::Open => {
                    if let Some(app) = app {
                        let (h, tx) = (app.clone(), tx.clone());
                        let _ = crate::app::mainwatch::on_main(app, "opening Lens Music from the phone", move || {
                            if let Err(e) = crate::commands::music::music_immersive_open(h, Some("command".into())) {
                                let _ = tx.send(serde_json::json!({ "t": "note", "text": e }).to_string());
                            }
                        });
                    }
                }
            }
            let _ = tx.send(music_now());
        }
        Cmd::Voice { down } => {
            if let Some(app) = app {
                crate::commands::voice::voice_ptt(app.clone(), *down);
            }
        }
        Cmd::List => {
            let _ = tx.send(windows_json());
            let _ = tx.send(format!(r#"{{"t":"apps","apps":{}}}"#, apps_json()));
        }
        Cmd::Pad { x, y, a, b } => {
            if let Some(app) = app {
                let _ = app.emit(EVENT_PAD, serde_json::json!({ "player": serial, "x": x, "y": y, "a": a, "b": b }));
            }
        }
        Cmd::Arcade { open } => {
            if let Some(app) = app {
                match open {
                    Some(game) => crate::commands::mobile::open_arcade(app, game, Some(serial)),
                    None => {
                        let _ = app.emit(EVENT_PAD, serde_json::json!({ "player": serial, "left": true }));
                    }
                }
            }
        }
        Cmd::Frame { w } => {
            if screen::claim(serial) {
                let (tx, w) = (tx.clone(), *w);
                crate::failsafe::thread::spawn(move || {
                    let msg = screen::grab(w).unwrap_or_else(|e| serde_json::json!({ "t": "frame", "error": e }).to_string());
                    let _ = tx.send(msg);
                    screen::release(serial);
                });
            }
        }
        Cmd::Point { x, y } => {
            screen::point(*x, *y);
        }
        Cmd::Ask { a, s, ctx } => {
            if let Some(app) = app {
                ask(app, serial, a, s, ctx, tx);
            }
        }
        Cmd::Stop(id) => {
            match id {
                Some(id) => {
                    crate::ai::runtime().cancel(id);
                }
                // The same Stop as on the PC: outside apps too, and whatever is thinking.
                None => {
                    if let Some(app) = app {
                        let _ = crate::presence::stop(app);
                    }
                }
            }
            let _ = tx.send(agents_json(true));
        }
        Cmd::Pause(on) => {
            if let Some(app) = app {
                if let Err(e) = crate::presence::set_paused(app, *on) {
                    eprintln!("[Lens Mobile] saving Pause agents: {e}");
                }
            }
            let _ = tx.send(agents_json(true));
        }
        Cmd::Decide { id, ok, token } => {
            if let Some(app) = app {
                let (app, id, ok, token, tx) = (app.clone(), id.clone(), *ok, token.clone(), tx.clone());
                // Approving can run the step, so not on the phone's connection thread.
                crate::failsafe::thread::spawn(move || {
                    let host = crate::commands::mcp::mcp_host(&app);
                    let r = if ok { crate::win_mcp::approve_action(&id, token.as_deref(), &host) } else { crate::win_mcp::decline_action(&id, &host) };
                    if let Err(e) = r {
                        let _ = tx.send(serde_json::json!({ "t": "note", "text": e }).to_string());
                    }
                    let _ = tx.send(agents_json(true));
                });
            }
        }
        Cmd::Agents => {
            let _ = tx.send(agents_json(true));
        }
    }
}

// ------------------------------------------------------------------------------- chat and agents

/// A message a phone sent to Lens, while Lens answers it.
#[cfg_attr(test, allow(dead_code))]
struct PhoneAsk {
    serial: u64,
    /// The phone's own id for the message.
    a: String,
    /// What was asked, for the Agents tab.
    goal: String,
}

static ASKS: Mutex<Vec<(String, PhoneAsk)>> = Mutex::new(Vec::new());

/// What Lens is told along with a message from the phone.
pub fn ask_prompt(s: &str, ctx: &str) -> String {
    let mut p = String::from("The person is writing from their phone (Lens Mobile), away from the keyboard. Keep replies short and plain. Use Lens's tools when they ask you to do something on the PC.\n\n");
    if !ctx.trim().is_empty() {
        p.push_str("The chat so far:\n");
        p.push_str(ctx.trim());
        p.push_str("\n\n");
    }
    p.push_str(s.trim());
    p
}

#[cfg(not(test))]
fn ask(app: &AppHandle, serial: u64, a: &str, s: &str, ctx: &str, tx: &mpsc::Sender<String>) {
    let req = crate::ai::AiRequest { prompt: ask_prompt(s, ctx), context: Default::default(), provider: None, allow_tools: true, handoff: false, cloud_preset: None, model: None, claude_via: None, max_tokens: None, talk: None, new_task: false };
    // Held while asking, so the first words of the answer can't arrive before Lens knows whose it is.
    let mut asks = ASKS.lock().unwrap_or_else(|e| e.into_inner());
    match crate::commands::ai::ai_ask(app.clone(), req) {
        Ok(id) => {
            asks.push((id.clone(), PhoneAsk { serial, a: a.to_string(), goal: s.chars().take(140).collect() }));
            let _ = tx.send(serde_json::json!({ "t": "reply", "a": a, "id": id }).to_string());
        }
        Err(e) => {
            let _ = tx.send(serde_json::json!({ "t": "reply", "a": a, "error": e, "done": true }).to_string());
        }
    }
}

/// Lens Magic's events (`commands::ai::TauriSink`): the answer to a phone's message goes back to
/// that phone. `kind` is delta, done, proposal or result.
pub fn on_ai(kind: &str, id: &str, ev: serde_json::Value) {
    let found = {
        let mut asks = ASKS.lock().unwrap_or_else(|e| e.into_inner());
        let f = asks.iter().find(|(k, _)| k == id).map(|(_, p)| (p.serial, p.a.clone()));
        if kind == "done" {
            asks.retain(|(k, _)| k != id);
        }
        f
    };
    if let Some((serial, a)) = found {
        send_to(serial, &serde_json::json!({ "t": "ai", "a": a, "k": kind, "ev": ev }).to_string());
    }
}

/// Waiting requests and live runs, the part of the Agents tab that changes.
fn agents_now() -> (Vec<serde_json::Value>, Vec<serde_json::Value>) {
    #[cfg(not(test))]
    let list = APP.get().map(|a| crate::win_mcp::list_for_person(&crate::commands::mcp::mcp_host(a))).unwrap_or_default();
    #[cfg(test)]
    let list = crate::win_mcp::list_actions();
    let waiting = list
        .into_iter()
        .filter(|x| x.status == "pending")
        .take(12)
        .map(|x| serde_json::json!({ "id": x.id, "text": x.text, "client": x.client, "tool": x.tool, "token": x.token, "at": x.created_ms, "held": x.held }))
        .collect();
    let asks = ASKS.lock().unwrap_or_else(|e| e.into_inner());
    let running = crate::ai::runtime()
        .live()
        .into_iter()
        .take(8)
        .map(|id| {
            let goal = asks.iter().find(|(k, _)| *k == id).map(|(_, p)| p.goal.clone());
            serde_json::json!({ "id": id, "goal": goal })
        })
        .collect();
    (waiting, running)
}

/// The outside apps at work through Lens, by name.
fn apps_now() -> Vec<String> {
    let kinds = crate::presence::state().lock().unwrap_or_else(|e| e.into_inner()).heard_kinds(crate::presence::now_ms());
    kinds.iter().map(|k| if k == "other" { "Another app".to_string() } else { crate::control::grants::client_label(k).to_string() }).collect()
}

/// The Agents tab: what waits for the person, what runs now, and (with `recent`) the last things
/// agents did through Lens (the audit log the PC shows in Settings).
fn agents_json(recent: bool) -> String {
    let (waiting, running) = agents_now();
    let recent: Vec<serde_json::Value> = if recent {
        crate::win_mcp::recent_audit(8)
            .into_iter()
            .map(|v| serde_json::json!({ "ts": v["ts"], "client": v["client"], "tool": v["tool"], "outcome": v["outcome"], "ok": v["ok"] }))
            .collect()
    } else {
        Vec::new()
    };
    serde_json::json!({ "t": "agents", "waiting": waiting, "running": running, "apps": apps_now(), "paused": crate::presence::pause::paused(), "recent": recent }).to_string()
}

static LAST_AGENTS: Mutex<String> = Mutex::new(String::new());

/// Pushes the Agents tab to every phone when something waits, starts or ends.
fn push_agents(txs: &[mpsc::Sender<String>]) {
    let (w, r) = agents_now();
    let key = serde_json::json!([w, r, apps_now(), crate::presence::pause::paused()]).to_string();
    let mut last = LAST_AGENTS.lock().unwrap_or_else(|e| e.into_inner());
    if *last != key {
        *last = key;
        let msg = agents_json(true);
        txs.iter().for_each(|t| drop(t.send(msg.clone())));
    }
}

/// Lens actions a phone (or a hand gesture) may run. All low risk.
pub fn lens_action(app: &AppHandle, a: &str) {
    match a {
        // The same paths as the hot corners, so they work whether or not the Dock is on screen.
        "overview" => crate::commands::shell::run_corner_action(app, "overview"),
        "show_desktop" => crate::commands::shell::run_corner_action(app, "show-desktop"),
        "desktop_next" | "desktop_prev" => {
            let dir = if a == "desktop_next" { "next" } else { "prev" };
            crate::failsafe::thread::spawn(move || {
                if crate::win_workspaces::switch_workspace(dir).is_err() {
                    crate::win_sessions::switch_virtual_desktop(dir);
                }
            });
        }
        // Lens Command has its own open (its page confirms each open), like its hotkey held.
        "command" => {
            let h = app.clone();
            let _ = crate::app::mainwatch::on_main(app, "opening Command from the phone", move || crate::app::integration::show_command(&h, serde_json::json!({ "layout": "full" })));
        }
        "launcher" | "search" => {
            let label = if a == "launcher" { "launcher" } else { "palette" };
            let h = app.clone();
            let _ = crate::app::mainwatch::on_main(app, "opening a window from the phone", move || crate::commands::surfaces::toggle_surface(h, label.into()));
        }
        "snip" => {
            let _ = crate::commands::snip::snip_start(app.clone(), None, None);
        }
        "lock" => {
            let _ = crate::voice::winops::lock_workstation();
        }
        _ => {}
    }
}

#[cfg(not(test))]
fn pinned() -> Vec<crate::config::PinnedApp> {
    crate::config::snapshot().dock.pinned_apps.clone()
}

#[cfg(test)]
fn apps_json() -> String {
    "[]".into()
}

#[cfg(not(test))]
fn apps_json() -> String {
    let running: Vec<String> = crate::win_windows::list_running_windows().into_iter().map(|w| w.exe_path.to_lowercase()).collect();
    let list: Vec<serde_json::Value> = pinned()
        .iter()
        .take(24)
        .enumerate()
        .map(|(i, p)| {
            let icon = if crate::coreapps::is_browser_pin(&p.path) {
                Some(browser_icon())
            } else {
                crate::commands::coreapps::pin_icon(&p.path).or_else(|| crate::win_windows::extract_icon_for_path(&p.path))
            };
            // Lens's own pins run in Lens's process: open when their window is.
            let lens_label = if crate::coreapps::is_browser_pin(&p.path) {
                Some(crate::browser::host::FRAME_LABEL.to_string())
            } else {
                crate::coreapps::pin_target(&p.path).map(crate::coreapps::window_label)
            };
            let is_running = match lens_label {
                Some(l) => APP.get().and_then(|a| tauri::Manager::get_window(a, &l)).is_some_and(|w| w.is_visible().unwrap_or(false)),
                None => running.contains(&p.path.to_lowercase()),
            };
            serde_json::json!({ "id": format!("a{}", i), "name": p.name, "icon": icon, "running": is_running })
        })
        .collect();
    serde_json::to_string(&list).unwrap_or_else(|_| "[]".into())
}

#[cfg(not(test))]
fn windows_json() -> String {
    let mut list: Vec<serde_json::Value> = crate::win_windows::list_running_windows()
        .into_iter()
        .filter(|w| w.process_name.to_lowercase() != "lens-ui.exe" && !w.title.is_empty())
        .take(20)
        .map(|w| {
            let app = std::path::Path::new(&w.process_name).file_stem().and_then(|s| s.to_str()).unwrap_or("").to_string();
            serde_json::json!({ "id": format!("w{}", w.hwnd), "title": w.title, "app": app, "icon": w.icon_data_url, "front": w.is_focused })
        })
        .collect();
    if let Some(app) = APP.get() {
        for (win, name, icon) in lens_windows(app) {
            let Some(h) = hwnd_of(&win) else { continue };
            let title = win.title().unwrap_or_default();
            let title = if title.trim().is_empty() { name.clone() } else { title };
            list.push(serde_json::json!({ "id": format!("w{}", h), "title": title, "app": name, "icon": icon, "front": win.is_focused().unwrap_or(false) }));
        }
    }
    format!(r#"{{"t":"windows","list":{}}}"#, serde_json::to_string(&list).unwrap_or_else(|_| "[]".into()))
}

#[cfg(not(test))]
fn launch(app: &AppHandle, id: &str) {
    let Some(i) = id.strip_prefix('a').and_then(|n| n.parse::<usize>().ok()) else { return };
    let Some(p) = pinned().into_iter().nth(i) else { return };
    // Exactly what a click on the Dock does, so Lens Browser ("lens-surface:browser"), Lens Apps
    // and the Lens apps ("lens-app:notes") open too, not only programs.
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let _ = crate::commands::dock::launch_app_cmd(app, p.path).await;
    });
}

/// Lens Browser's icon on the phone: the same glass lens as its Dock icon (src/icons/lensApps.ts
/// `lensBrowserIconSvg`, kept equal by src/__tests__/mobilePage.test.ts).
#[cfg_attr(test, allow(dead_code))]
const BROWSER_ICON_SVG: &str = include_str!("page/lens-browser.svg");

#[cfg(not(test))]
fn browser_icon() -> String {
    use base64::Engine;
    format!("data:image/svg+xml;base64,{}", base64::engine::general_purpose::STANDARD.encode(BROWSER_ICON_SVG))
}

/// Lens's own app windows the phone lists and can switch to: Lens Browser and the Lens apps.
/// (They belong to Lens's process, which the Windows list leaves out.)
#[cfg(not(test))]
fn lens_windows(app: &AppHandle) -> Vec<(tauri::Window, String, Option<String>)> {
    use tauri::Manager;
    let mut out = Vec::new();
    // Windows, not webview windows: Lens Browser's frame is a plain window holding its webviews.
    for (label, win) in app.windows() {
        let (name, icon) = if label == crate::browser::host::FRAME_LABEL {
            (crate::coreapps::BROWSER_PIN_NAME.to_string(), Some(browser_icon()))
        } else if let Some(a) = label.strip_prefix("coreapp-").and_then(crate::coreapps::by_id) {
            (a.title.to_string(), crate::coreapps::icon_data_url(a.id))
        } else {
            continue;
        };
        if win.is_visible().unwrap_or(false) {
            out.push((win, name, icon));
        }
    }
    out
}

#[cfg(not(test))]
fn hwnd_of(win: &tauri::Window) -> Option<isize> {
    #[cfg(windows)]
    {
        win.hwnd().ok().map(|h| h.0 as isize)
    }
    #[cfg(not(windows))]
    {
        let _ = win;
        None
    }
}

/// One of Lens's own app windows, by the id the phone was given for it.
#[cfg(not(test))]
fn lens_window(app: &AppHandle, h: isize) -> Option<tauri::Window> {
    lens_windows(app).into_iter().map(|(w, _, _)| w).find(|w| hwnd_of(w) == Some(h))
}

// ------------------------------------------------------------------------------- the PC's look

/// Who Lens Control records for a change made from a phone's settings (the undo list shows it).
#[cfg_attr(test, allow(dead_code))]
pub const LOOK_CLIENT: &str = "Lens Mobile";

/// The built-in theme packs the phone can pick: id, name, surface, accent, light or dark
/// (from src/themes/packs.ts; src/__tests__/mobilePage.test.ts keeps the two equal).
const PACKS_JSON: &str = include_str!("packs.json");

fn packs() -> Vec<serde_json::Value> {
    serde_json::from_str::<Vec<serde_json::Value>>(PACKS_JSON).unwrap_or_default()
}

/// The PC's look for the phone's settings: the theme pack in use, light or dark, the surface and
/// accent colours ("Match my PC" paints the phone with them), and with `list` every pack to pick.
pub fn look_json(preset: &str, accent_mode: &str, custom_accent: &str, list: bool) -> String {
    let all = packs();
    let pack = all.iter().find(|p| p["id"] == preset);
    let get = |k: &str, or: &str| pack.and_then(|p| p[k].as_str()).unwrap_or(or).to_string();
    let accent = if accent_mode == "custom" && proto::is_hex(custom_accent) { custom_accent.to_string() } else { get("accent", "#FAFAFA") };
    let mut j = serde_json::json!({
        "t": "look", "pack": preset, "label": get("label", "Your own theme"), "base": get("base", "#09090B"),
        "accent": accent, "light": pack.is_some_and(|p| p["light"] == true),
    });
    if list {
        j["packs"] = serde_json::Value::Array(all);
    }
    j.to_string()
}

#[cfg(not(test))]
fn look_now(list: bool) -> String {
    let t = crate::config::snapshot().theme.clone();
    look_json(&t.preset, &t.accent_mode, &t.custom_accent, list)
}

#[cfg(not(test))]
fn look_done(k: &str) -> &'static str {
    match k {
        "pack" => "Theme changed on your PC",
        "mode" => "Your PC changed",
        "accent" => "Accent changed on your PC",
        _ => "Put back",
    }
}

/// Changes the PC's look through Lens Control (the same checked, undoable path connected apps
/// use), and gives back the undo id. `Ok(None)`: nothing to change, or an undo that is done.
#[cfg(not(test))]
fn look_apply(app: &AppHandle, k: &str, v: &str) -> Result<Option<String>, String> {
    use crate::control::tools::{self, Call};
    let engine = crate::control::lens::engine();
    let desk = crate::control::lens::LensDesktop::new(app, LOOK_CLIENT);
    let all = packs();
    let call = match k {
        "pack" => {
            if !all.iter().any(|p| p["id"] == v) {
                return Err("Lens doesn't have that theme.".into());
            }
            Call::Preset(format!("pack:{v}"))
        }
        "mode" => {
            let preset = crate::config::snapshot().theme.preset.clone();
            let light = all.iter().any(|p| p["id"] == preset.as_str() && p["light"] == true);
            if light == (v == "light") {
                return Ok(None);
            }
            // The same pair "Lens, light mode" switches between (AiApplyBridge set_color_mode).
            Call::Preset(format!("pack:{}", if v == "light" { "alabaster-daylight" } else { "obsidian" }))
        }
        "accent" => {
            let mut m = serde_json::Map::new();
            m.insert("theme.accentMode".into(), "custom".into());
            m.insert("theme.customAccent".into(), v.into());
            Call::Set { changes: m }
        }
        "undo" => {
            // A phone puts back only what a phone changed, never an agent's or the person's own step.
            if !engine.history().iter().any(|r| r.id == v && r.client == LOOK_CLIENT && !r.undone) {
                return Err("That change can't be put back from here.".into());
            }
            Call::Undo(Some(v.to_string()))
        }
        _ => return Err("Lens Mobile can't change that.".into()),
    };
    let out = tools::execute(engine, &desk, LOOK_CLIENT, &call)?;
    Ok(if k == "undo" { None } else { out.undo_id })
}

// ------------------------------------------------------------------------------- Lens Music

/// Lens Music for the phone's Media tab: the apps that are playing (to pick one), shuffle, repeat
/// and the sleep timer. The song itself travels in `now`.
pub fn music_json(n: &crate::music::NowPlaying, on: bool, lyrics: bool, history: bool) -> String {
    let sources: Vec<serde_json::Value> = n.sessions.iter().take(8).map(|s| serde_json::json!({ "id": s.id, "label": s.label, "playing": s.playing, "active": s.active })).collect();
    serde_json::json!({
        "t": "music", "on": on, "lyrics": lyrics, "history": history, "sources": sources,
        "canShuffle": n.controls.shuffle, "canRepeat": n.controls.repeat, "shuffle": n.shuffle, "repeat": n.repeat,
        "sleepAt": n.sleep_at_ms, "sleepEnd": n.sleep_end_of_track,
    })
    .to_string()
}

#[cfg(not(test))]
fn music_now() -> String {
    let cfg = crate::music::config();
    music_json(&crate::music::now(), cfg.enabled, cfg.enabled && cfg.lyrics, cfg.enabled && cfg.history)
}

/// The words of the song that is playing, as [start ms, line] pairs (the phone follows along).
pub fn lyrics_json(key: &str, r: &crate::music::lyrics::LyricsResult) -> String {
    let lines: Vec<serde_json::Value> = r.lines.iter().take(400).map(|l| serde_json::json!([l.start_ms, l.text.chars().take(200).collect::<String>()])).collect();
    serde_json::json!({ "t": "lyrics", "key": key, "found": r.found, "synced": r.synced, "instrumental": r.instrumental, "lines": lines, "note": r.note, "from": r.source }).to_string()
}

#[cfg(not(test))]
fn lyrics_now() -> String {
    let cfg = crate::music::config();
    let n = crate::music::now();
    if !cfg.enabled || !cfg.lyrics {
        let off = crate::music::lyrics::LyricsResult { source: "none".into(), note: Some("Lyrics are off. Turn them on in Settings › Music on your PC.".into()), ..Default::default() };
        return lyrics_json(&n.track_key, &off);
    }
    let q = crate::music::lyrics::Query { title: n.title.clone(), artist: n.artist.clone(), album: n.album.clone(), duration_ms: n.duration_ms };
    let dir = cfg.lyrics_folder.as_ref().map(std::path::PathBuf::from);
    lyrics_json(&n.track_key, &crate::music::lyrics::lookup(&q, dir.as_deref(), cfg.lyrics_lrclib))
}

/// Played before: the newest 30 songs from Lens Music's history, newest first.
pub fn played_json(list: &[crate::music::history::Played]) -> String {
    let mut l: Vec<&crate::music::history::Played> = list.iter().collect();
    l.sort_by(|a, b| b.at_ms.cmp(&a.at_ms));
    let out: Vec<serde_json::Value> = l.into_iter().take(30).map(|p| serde_json::json!({ "title": p.title, "artist": p.artist, "app": p.source_label, "at": p.at_ms })).collect();
    serde_json::json!({ "t": "played", "list": out }).to_string()
}

#[cfg(not(test))]
static LAST_EXTRAS: Mutex<(String, String)> = Mutex::new((String::new(), String::new()));

/// What a phone gets right after it connects, beyond the song: the PC's look and Lens Music.
#[cfg(not(test))]
fn push_extras(tx: &mpsc::Sender<String>) {
    let _ = tx.send(look_now(true));
    let _ = tx.send(music_now());
}

#[cfg(test)]
fn push_extras(_tx: &mpsc::Sender<String>) {}

/// Tells every phone when the PC's look or Lens Music's state changed (the pusher's tick).
#[cfg(not(test))]
fn push_extras_changed(txs: &[mpsc::Sender<String>]) {
    let (look, music) = (look_now(false), music_now());
    let mut last = LAST_EXTRAS.lock().unwrap_or_else(|e| e.into_inner());
    if last.0 != look {
        txs.iter().for_each(|t| drop(t.send(look.clone())));
    }
    if last.1 != music {
        txs.iter().for_each(|t| drop(t.send(music.clone())));
    }
    *last = (look, music);
}

#[cfg(test)]
fn push_extras_changed(_txs: &[mpsc::Sender<String>]) {}

// ------------------------------------------------------------------------------- Claude mode

/// Phones showing Claude mode (they get what the Claude app shows, about every 1.5 s).
static CLAUDE_WATCH: Mutex<Vec<u64>> = Mutex::new(Vec::new());
/// What was last sent: whether Claude is open/in front, and the last Claude view.
static LAST_CLAUDE: Mutex<(String, String)> = Mutex::new((String::new(), String::new()));

#[cfg(all(windows, not(test)))]
fn claude_presence() -> String {
    let (open, front) = claude::win::presence();
    claude::presence_json(open, front)
}

#[cfg(not(all(windows, not(test))))]
fn claude_presence() -> String {
    claude::presence_json(false, false)
}

/// One look at the Claude app, as the phone's view. None when it's closed or doesn't answer.
#[cfg(all(windows, not(test)))]
fn claude_view() -> Option<String> {
    claude::win::look().map(|n| claude::view(&n).to_string())
}

#[cfg(not(all(windows, not(test))))]
fn claude_view() -> Option<String> {
    None
}

fn claude_conns() -> Vec<(u64, mpsc::Sender<String>)> {
    hub(|h| h.conns.iter().map(|c| (c.serial, c.tx.clone())).collect()).unwrap_or_default()
}

/// Every phone hears whether Claude is open and in front (so it can offer Claude mode); phones
/// in Claude mode at the Everything level also get what it shows, when that changed.
fn push_claude() {
    let conns = claude_conns();
    let pres = claude_presence();
    {
        let mut last = LAST_CLAUDE.lock().unwrap_or_else(|e| e.into_inner());
        if last.0 != pres {
            conns.iter().for_each(|(_, t)| drop(t.send(pres.clone())));
            last.0 = pres;
        }
    }
    let watchers: Vec<mpsc::Sender<String>> = {
        let mut w = CLAUDE_WATCH.lock().unwrap_or_else(|e| e.into_inner());
        w.retain(|s| conns.iter().any(|(c, _)| c == s));
        conns.iter().filter(|(c, _)| w.contains(c)).map(|(_, t)| t.clone()).collect()
    };
    if watchers.is_empty() || level() != Level::Full {
        return;
    }
    if let Some(v) = claude_view() {
        let mut last = LAST_CLAUDE.lock().unwrap_or_else(|e| e.into_inner());
        if last.1 != v {
            watchers.iter().for_each(|t| drop(t.send(v.clone())));
            last.1 = v;
        }
    }
}

/// Sends this phone a fresh look a moment after it pressed something (the app needs a beat to
/// change), so the phone doesn't wait for the next round.
#[cfg_attr(test, allow(dead_code))]
fn claude_refresh(tx: &mpsc::Sender<String>, after_ms: u64) {
    let tx = tx.clone();
    crate::failsafe::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(after_ms));
        if let Some(v) = claude_view() {
            let _ = tx.send(v.clone());
            LAST_CLAUDE.lock().unwrap_or_else(|e| e.into_inner()).1 = v;
        }
    });
}

#[cfg(not(test))]
fn claude_note(tx: &mpsc::Sender<String>, text: &str) {
    let _ = tx.send(serde_json::json!({ "t": "note", "text": text }).to_string());
}

#[cfg(all(windows, not(test)))]
fn claude_cmd(serial: u64, ask: &proto::ClaudeAsk, tx: &mpsc::Sender<String>) {
    use proto::ClaudeAsk;
    let gone = "That isn't on Claude's screen any more.";
    match ask {
        ClaudeAsk::Watch(on) => {
            {
                let mut w = CLAUDE_WATCH.lock().unwrap_or_else(|e| e.into_inner());
                w.retain(|s| *s != serial);
                if *on {
                    w.push(serial);
                }
            }
            let _ = tx.send(claude_presence());
            if *on && level() == Level::Full {
                claude_refresh(tx, 0);
            }
        }
        ClaudeAsk::Open => match claude::win::window() {
            Some(h) => {
                if !claude::win::presence().1 {
                    crate::win_windows::focus_window(h.0 as isize);
                }
            }
            // Claude's own link opens the app (Claude for Windows registers claude://).
            None => {
                if crate::win_windows::launch_path("claude://").is_err() {
                    claude_note(tx, "Claude isn't installed on this PC.");
                }
            }
        },
        ClaudeAsk::Go(id) | ClaudeAsk::Press(id) => {
            if !claude::win::press(id.clone()) {
                claude_note(tx, gone);
            }
            claude_refresh(tx, 450);
        }
        ClaudeAsk::New | ClaudeAsk::Stop => {
            let key = if matches!(ask, ClaudeAsk::New) { "newId" } else { "stop" };
            let id = claude::win::look().and_then(|n| claude::view(&n)[key].as_str().map(str::to_string));
            match id {
                Some(id) if claude::win::press(id.clone()) => {}
                _ => claude_note(tx, if key == "stop" { "Claude isn't working on anything." } else { gone }),
            }
            claude_refresh(tx, 450);
        }
        ClaudeAsk::Send { s, reply } => {
            if !claude::win::focus_box(*reply) {
                claude_note(tx, "Claude's message box isn't on screen. Open a chat first.");
                return;
            }
            std::thread::sleep(Duration::from_millis(150));
            // Line breaks go in as Shift+Enter, the way Claude takes a new line without sending.
            for (i, line) in s.split('\n').enumerate() {
                if i > 0 {
                    input::key(proto::Key::Named(proto::VK_RETURN), proto::Mods { shift: true, ..Default::default() });
                }
                if !line.is_empty() && !input::text(line) {
                    claude_note(tx, "Windows blocked the typing.");
                    return;
                }
            }
            std::thread::sleep(Duration::from_millis(200));
            match claude::win::send_button() {
                Some(id) if claude::win::press(id.clone()) => {}
                _ => {
                    input::key(proto::Key::Named(proto::VK_RETURN), proto::Mods::default());
                }
            }
            claude_refresh(tx, 600);
        }
    }
}

#[cfg(all(not(windows), not(test)))]
fn claude_cmd(_serial: u64, _ask: &proto::ClaudeAsk, tx: &mpsc::Sender<String>) {
    claude_note(tx, "Claude mode works with Claude for Windows.");
}

// ------------------------------------------------------------------------------- now playing

static LAST_NOW: Mutex<(String, String)> = Mutex::new((String::new(), String::new()));

#[cfg(test)]
fn now_json() -> (String, String, Option<String>) {
    (r#"{"t":"now","title":"","playing":false}"#.into(), String::new(), None)
}

#[cfg(not(test))]
fn now_json() -> (String, String, Option<String>) {
    let n = crate::win_media::get_media_now_playing();
    let volume = crate::win_quick_settings::get_quick_settings_state().volume;
    let pos = if n.is_playing { n.position_ms + now_ms().saturating_sub(n.updated_ms) } else { n.position_ms };
    let j = serde_json::json!({
        "t": "now", "title": n.title, "artist": n.artist, "app": n.source_app, "playing": n.is_playing,
        "positionMs": pos.min(n.duration_ms.max(pos)), "durationMs": n.duration_ms, "volume": volume
    });
    let track = format!("{}\u{1f}{}\u{1f}{}", n.source_app, n.title, n.artist);
    (j.to_string(), track, n.thumbnail_data_url)
}

fn push_now(tx: &mpsc::Sender<String>, force: bool) {
    let (j, track, art) = now_json();
    let mut last = LAST_NOW.lock().unwrap_or_else(|e| e.into_inner());
    let changed_track = force || last.1 != track;
    // Art up to ~300 KB; bigger thumbnails are skipped rather than slowing the phone.
    if changed_track {
        let url = art.filter(|a| a.len() < 300_000);
        let _ = tx.send(serde_json::json!({ "t": "art", "url": url }).to_string());
    }
    if force || last.0 != j {
        let _ = tx.send(j.clone());
    }
    if !force {
        *last = (j, track);
    }
}

/// Every 1.5 s while phones are connected: what's playing, when it changed.
fn pusher(gen: u64) {
    while is_running() && !STOP.load(Ordering::SeqCst) && current(gen) {
        std::thread::sleep(Duration::from_millis(1500));
        let txs: Vec<mpsc::Sender<String>> = hub(|h| h.conns.iter().map(|c| c.tx.clone()).collect()).unwrap_or_default();
        if txs.is_empty() {
            continue;
        }
        // Waiting requests carry their approval tokens: only for phones that may answer them.
        if level() == Level::Full {
            push_agents(&txs);
        }
        push_claude();
        push_extras_changed(&txs);
        let (j, track, art) = now_json();
        let mut last = LAST_NOW.lock().unwrap_or_else(|e| e.into_inner());
        if last.1 != track {
            let url = art.filter(|a| a.len() < 300_000);
            let msg = serde_json::json!({ "t": "art", "url": url }).to_string();
            txs.iter().for_each(|t| drop(t.send(msg.clone())));
        }
        if last.0 != j {
            txs.iter().for_each(|t| drop(t.send(j.clone())));
        }
        *last = (j, track);
    }
}

/// Connected phones' player numbers and names (for the Arcade lobby).
pub fn players() -> Vec<(u64, String)> {
    hub(|h| h.conns.iter().map(|c| (c.serial, c.name.clone())).collect()).unwrap_or_default()
}

/// Called once at start-up: serves if the person left Lens Mobile on, and keeps it reachable.
pub fn start_if_enabled(app: &AppHandle) {
    let _ = APP.set(app.clone());
    if crate::config::snapshot().mobile.enabled {
        keep_reachable(app);
    }
}

/// What the keeper does next.
#[derive(Debug, PartialEq, Eq, Clone, Copy)]
enum Keep {
    /// Reachable, or nothing to do until the network changes.
    Fine,
    /// Not serving yet, and there is no network to serve on: try again soon.
    TryAgain,
    Start,
    /// Serving at an address this PC no longer has.
    Move,
}

/// Pure. `serving`: the address it serves at, if it does. `still_ours`: this PC still has that
/// address. `now`: the address a phone could use now. `away`: the network went away since.
fn keep_step(serving: Option<Ipv4Addr>, still_ours: bool, now: Option<Ipv4Addr>, away: bool) -> Keep {
    match (serving, now) {
        (None, Some(_)) => Keep::Start,
        (None, None) => Keep::TryAgain,
        (Some(_), None) => Keep::Fine, // the next change says when there is one again
        (Some(_), Some(_)) if still_ours && !away => Keep::Fine,
        (Some(_), Some(_)) => Keep::Move,
    }
}

/// How long the keeper waits after `fails` tries that didn't work.
fn keep_wait(fails: u32) -> Duration {
    Duration::from_secs((10u64 << fails.min(4)).min(120))
}

/// Starts Lens Mobile and keeps it where phones can reach it for as long as the setting is on: tries
/// again when Wi-Fi comes up late, and moves when the PC's address changes (another network, a wake
/// from sleep). Between network changes it sleeps. Once per run; any later call does nothing.
pub fn keep_reachable(app: &AppHandle) {
    static KEEPING: AtomicBool = AtomicBool::new(false);
    if KEEPING.swap(true, Ordering::SeqCst) {
        return;
    }
    let app = app.clone();
    let started = crate::failsafe::thread::spawn(move || {
        let (mut fails, mut away) = (0u32, false);
        loop {
            let cfg = crate::config::snapshot().mobile.clone();
            if cfg.enabled && !crate::commands::power::quitting() {
                let now = lan_address();
                let serving = is_running().then(|| hub(|h| h.local)).flatten();
                let still_ours = serving.is_some_and(|a| std::net::TcpListener::bind((a, 0)).is_ok());
                match keep_step(serving, still_ours, now, away) {
                    Keep::Fine => fails = 0,
                    Keep::TryAgain => fails += 1,
                    step => {
                        if step == Keep::Move {
                            eprintln!("[Lens Mobile] the PC's address changed; starting again at the new one.");
                            stop();
                        }
                        match start(&app, &cfg.level) {
                            Ok(_) => (fails, away) = (0, false),
                            Err(_) => fails += 1,
                        }
                        emit_info();
                    }
                }
                away |= now.is_none() && serving.is_some();
                if fails == 1 && now.is_none() {
                    if let Ok(mut n) = NOTE.lock() {
                        *n = Some("Lens Mobile starts by itself once this PC is on your home network.".into());
                    }
                    emit_info();
                }
            } else {
                (fails, away) = (0, false);
            }
            if fails > 0 {
                std::thread::sleep(keep_wait(fails - 1));
            } else {
                wait_for_address_change();
                std::thread::sleep(Duration::from_secs(3)); // a new network settles in steps
            }
        }
    });
    if !started {
        KEEPING.store(false, Ordering::SeqCst);
    }
}

/// Sleeps until one of this PC's network addresses changes.
fn wait_for_address_change() {
    #[cfg(windows)]
    {
        #[link(name = "iphlpapi")]
        extern "system" {
            // With no handle and no OVERLAPPED it returns when an address changes.
            #[link_name = "NotifyAddrChange"]
            fn lens_mobile_NotifyAddrChange(handle: *mut isize, overlapped: *mut std::ffi::c_void) -> u32;
        }
        if unsafe { lens_mobile_NotifyAddrChange(std::ptr::null_mut(), std::ptr::null_mut()) } == 0 {
            return;
        }
    }
    std::thread::sleep(Duration::from_secs(60)); // it can't be watched here: look once a minute
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn it_starts_when_the_network_is_late_and_moves_with_the_address() {
        let (a, b) = (Ipv4Addr::new(192, 168, 1, 20), Ipv4Addr::new(192, 168, 7, 4));
        assert_eq!(keep_step(None, false, None, false), Keep::TryAgain, "no Wi-Fi yet");
        assert_eq!(keep_step(None, false, Some(a), false), Keep::Start);
        assert_eq!(keep_step(Some(a), true, Some(a), false), Keep::Fine);
        assert_eq!(keep_step(Some(a), true, Some(b), false), Keep::Fine, "a VPN came up: phones still reach the old address");
        assert_eq!(keep_step(Some(a), false, Some(b), false), Keep::Move, "another network");
        assert_eq!(keep_step(Some(a), false, None, false), Keep::Fine, "asleep or offline: nothing to serve on");
        assert_eq!(keep_step(Some(a), true, Some(a), true), Keep::Move, "back on the same address: the old listener may be deaf");
        assert_eq!(keep_wait(0), Duration::from_secs(10));
        assert_eq!(keep_wait(30), Duration::from_secs(120));
    }

    #[test]
    fn the_look_message_names_the_pack_and_its_colours() {
        let v: serde_json::Value = serde_json::from_str(&look_json("nord-frost", "custom", "#88C0D0", true)).unwrap();
        assert_eq!(v["label"], "Nord Frost");
        assert_eq!(v["light"], false);
        assert_eq!(v["base"], "#2E3440");
        assert!(v["packs"].as_array().unwrap().len() >= 20);
        // The person's own accent wins over the pack's; a bad one doesn't.
        assert_eq!(serde_json::from_str::<serde_json::Value>(&look_json("nord-frost", "custom", "#112233", false)).unwrap()["accent"], "#112233");
        assert_eq!(serde_json::from_str::<serde_json::Value>(&look_json("nord-frost", "custom", "red", false)).unwrap()["accent"], "#88C0D0");
        let light: serde_json::Value = serde_json::from_str(&look_json("alabaster-daylight", "windows", "", false)).unwrap();
        assert_eq!(light["light"], true);
        assert!(light.get("packs").is_none());
        // A pack Lens doesn't ship (someone's own): still an answer the phone can draw.
        let own: serde_json::Value = serde_json::from_str(&look_json("my-own", "windows", "", false)).unwrap();
        assert_eq!(own["label"], "Your own theme");
        assert_eq!(own["base"], "#09090B");
    }

    #[test]
    fn the_light_and_dark_packs_exist() {
        let all = packs();
        assert!(all.iter().any(|p| p["id"] == "obsidian" && p["light"] == false));
        assert!(all.iter().any(|p| p["id"] == "alabaster-daylight" && p["light"] == true));
    }

    #[test]
    fn music_lyrics_and_played_before_for_the_phone() {
        use crate::music::{history::Played, lyrics::{LyricLine, LyricsResult}, NowPlaying, SessionSummary};
        let n = NowPlaying {
            sessions: vec![SessionSummary { id: "Spotify.exe".into(), label: "Spotify".into(), title: "Song".into(), playing: true, active: true }],
            shuffle: Some(true),
            sleep_at_ms: Some(5),
            ..Default::default()
        };
        let m: serde_json::Value = serde_json::from_str(&music_json(&n, true, true, false)).unwrap();
        assert_eq!(m["sources"][0]["label"], "Spotify");
        assert_eq!(m["shuffle"], true);
        assert_eq!(m["sleepAt"], 5);
        assert_eq!(m["history"], false);
        let r = LyricsResult { found: true, synced: true, lines: vec![LyricLine { start_ms: 1200, text: "x".repeat(500) }], source: "lrclib".into(), ..Default::default() };
        let l: serde_json::Value = serde_json::from_str(&lyrics_json("k1", &r)).unwrap();
        assert_eq!(l["key"], "k1");
        assert_eq!(l["lines"][0][0], 1200);
        assert_eq!(l["lines"][0][1].as_str().unwrap().len(), 200);
        let song = |t: &str, at: u64| Played { title: t.into(), artist: "A".into(), album: String::new(), source_label: "Spotify".into(), duration_ms: 1, at_ms: at, art: Some("big".into()) };
        let p: serde_json::Value = serde_json::from_str(&played_json(&[song("old", 1), song("new", 9)])).unwrap();
        assert_eq!(p["list"][0]["title"], "new");
        assert!(p["list"][0].get("art").is_none());
    }

    const LOCAL: Ipv4Addr = Ipv4Addr::new(192, 168, 1, 20);
    const PHONE: IpAddr = IpAddr::V4(Ipv4Addr::new(192, 168, 1, 77));

    fn head(raw: &str) -> Head {
        parse_head(raw).unwrap()
    }

    #[test]
    fn phone_messages_tell_lens_where_they_come_from() {
        let p = ask_prompt("  Tidy my windows ", "You: hi\nLens: Hello");
        assert!(p.contains("from their phone"));
        assert!(p.contains("The chat so far:\nYou: hi\nLens: Hello\n\nTidy my windows"));
        assert!(!ask_prompt("Hi", " ").contains("The chat so far"));
        // An answer for nobody's phone goes nowhere (and doesn't panic).
        on_ai("delta", "ai-nobody-1", serde_json::json!({ "text": "x" }));
        assert!(agents_json(false).starts_with('{'));
    }

    #[test]
    fn page_and_socket_requests_parse() {
        let h = head("GET /ws?d=0123456789abcdef HTTP/1.1\r\nHost: 192.168.1.20:43121\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nOrigin: http://192.168.1.20:43121\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==");
        assert!(h.upgrade);
        assert_eq!(h.path, "/ws");
        assert_eq!(h.query, "d=0123456789abcdef");
        assert_eq!(gate(LOCAL, 43121, PHONE, &h), Ok(()));
        assert_eq!(crate::music::remote::form_value(&h.query, "d").as_deref(), Some("0123456789abcdef"));
    }

    #[test]
    fn gate_refuses_strangers_rebinding_and_other_sites() {
        let ok = "GET / HTTP/1.1\r\nHost: 192.168.1.20:43121";
        assert_eq!(gate(LOCAL, 43121, PHONE, &head(ok)), Ok(()));
        // Another subnet, or the internet.
        assert!(gate(LOCAL, 43121, IpAddr::V4(Ipv4Addr::new(192, 168, 2, 9)), &head(ok)).is_err());
        assert!(gate(LOCAL, 43121, IpAddr::V4(Ipv4Addr::new(8, 8, 8, 8)), &head(ok)).is_err());
        // DNS rebinding: a hostname instead of this PC's address.
        assert!(gate(LOCAL, 43121, PHONE, &head("GET / HTTP/1.1\r\nHost: evil.example:43121")).is_err());
        // A socket opened by some other web page.
        let other = "GET /ws?d=x HTTP/1.1\r\nHost: 192.168.1.20:43121\r\nUpgrade: websocket\r\nOrigin: http://evil.example\r\nSec-WebSocket-Key: abc";
        assert_eq!(gate(LOCAL, 43121, PHONE, &head(other)), Err((403, "Lens Mobile only talks to its own page.")));
        // Posting anything.
        assert!(gate(LOCAL, 43121, PHONE, &head("POST / HTTP/1.1\r\nHost: 192.168.1.20:43121")).is_err());
    }

    #[test]
    fn static_files_and_headers() {
        assert!(static_file("/").unwrap().1.contains("Lens Mobile"));
        assert!(static_file("/seal.js").is_some());
        assert!(static_file("/lensbuddy.js").is_some());
        assert!(static_file("/../config.json").is_none());
        let r = String::from_utf8(http_response(200, "text/html", b"x", "192.168.1.20:43121")).unwrap();
        assert!(r.contains("connect-src ws://192.168.1.20:43121"));
        assert!(r.contains("script-src 'self'"));
        assert!(r.contains("frame-ancestors 'none'"));
    }

    #[test]
    fn the_page_is_ascii_and_loads_nothing_from_the_internet() {
        for (name, body) in [("index.html", PAGE_HTML), ("mobile.css", PAGE_CSS), ("mobile.js", PAGE_JS), ("seal.js", SEAL_JS), ("lensbuddy.js", BUDDY_JS)] {
            assert!(body.is_ascii(), "{name} must be ASCII");
            assert!(!body.contains("https://"), "{name} must not load anything from the internet");
            assert!(!body.contains("style=\""), "{name}: inline styles are blocked by the page's CSP");
        }
    }

    /// End-to-end with a real browser: `LENS_MOBILE_E2E=<dir> cargo test --lib mobile::tests::serve_for_e2e -- --ignored`
    /// serves on this machine's LAN address, writes the QR address to <dir>/pair.txt, and after
    /// <dir>/done appears writes what the phone sent to <dir>/seen.txt (tools/parity/mobile/e2e.mjs).
    #[test]
    #[ignore]
    fn serve_for_e2e() {
        let dir = std::path::PathBuf::from(std::env::var("LENS_MOBILE_E2E").expect("LENS_MOBILE_E2E"));
        start_core("full").expect("start");
        let info = new_pairing().unwrap();
        std::fs::write(dir.join("pair.txt"), info.pair_url.unwrap()).unwrap();
        for _ in 0..600 {
            if dir.join("done").exists() {
                break;
            }
            std::thread::sleep(Duration::from_millis(100));
        }
        let seen = SEEN.lock().unwrap().join("\n");
        let devices = info_devices_names();
        std::fs::write(dir.join("seen.txt"), format!("{}\nDEVICES:{}", seen, devices)).unwrap();
        stop();
    }

    fn info_devices_names() -> String {
        info().devices.iter().map(|d| d.name.clone()).collect::<Vec<_>>().join(",")
    }

    fn test_hub() -> Hub {
        Hub { local: LOCAL, port: DEFAULT_PORT, pending: None, store: devices::Store::default(), conns: Vec::new(), level: Level::Full, limiter: RateLimiter::default() }
    }

    fn phone(id: &str) -> devices::Device {
        devices::Device { id: id.into(), name: "Pixel".into(), key: "ab".repeat(32), added_ms: 1, last_seen_ms: 1 }
    }

    #[test]
    fn a_removed_phone_is_refused_even_mid_handshake() {
        let mut h = test_hub();
        h.store.add(phone("0123456789abcdef"));
        let key = || Ok([7u8; 32]);
        // A remembered phone gets in and its "last seen" moves.
        let (tx, _rx) = mpsc::channel();
        assert_eq!(admit_in(&mut h, 1, "0123456789abcdef", "Pixel 9", false, tx, 50, key), Ok((Level::Full, None)));
        assert_eq!(h.store.find("0123456789abcdef").map(|d| (d.name.as_str(), d.last_seen_ms)), Some(("Pixel 9", 50)));
        assert_eq!(h.conns.len(), 1);
        // The person removes it while a second connection of the same phone is between the
        // challenge and its hello: that connection already holds the key, and is still refused.
        h.store.remove("0123456789abcdef");
        h.conns.clear();
        let (tx, _rx) = mpsc::channel();
        assert_eq!(admit_in(&mut h, 2, "0123456789abcdef", "Pixel 9", false, tx, 60, key), Err("unknown"));
        assert!(h.conns.is_empty());
    }

    #[test]
    fn a_code_pairs_one_phone_and_the_hub_takes_four() {
        let mut h = test_hub();
        h.pending = Some(Pending { id: "feedfacefeedface".into(), key: [1u8; 32], expires_ms: 1_000 });
        let key = || Ok([7u8; 32]);
        let (tx, _rx) = mpsc::channel();
        let (level, rekey) = admit_in(&mut h, 1, "feedfacefeedface", "Phone", true, tx, 10, key).unwrap();
        assert_eq!(level, Level::Full);
        assert_eq!(rekey, Some(seal::b64url(&[7u8; 32])), "the phone gets a key of its own");
        assert!(h.pending.is_none(), "the code is used up");
        assert_eq!(h.store.find("feedfacefeedface").map(|d| d.key.clone()), Some("07".repeat(32)));
        // The same code again (a photo of it): refused.
        let (tx, _rx) = mpsc::channel();
        assert_eq!(admit_in(&mut h, 2, "feedfacefeedface", "Other", true, tx, 11, key), Err("unknown"));
        // An expired code: refused.
        h.pending = Some(Pending { id: "0000000000000001".into(), key: [1u8; 32], expires_ms: 5 });
        let (tx, _rx) = mpsc::channel();
        assert_eq!(admit_in(&mut h, 3, "0000000000000001", "Late", true, tx, 11, key), Err("unknown"));
        // Four phones at most.
        for i in 0..MAX_CONNECTIONS as u64 {
            let (tx, _rx) = mpsc::channel();
            let _ = admit_in(&mut h, 10 + i, "feedfacefeedface", "Phone", false, tx, 12, key);
        }
        assert_eq!(h.conns.len(), MAX_CONNECTIONS);
        let (tx, _rx) = mpsc::channel();
        assert_eq!(admit_in(&mut h, 99, "feedfacefeedface", "Phone", false, tx, 13, key), Err("full"));
    }

    #[test]
    fn an_earlier_start_cannot_end_a_later_one() {
        // `finish` is what a listener calls when it ends, and what `stop` calls when the address
        // is gone. Only the start that is serving may mark Lens Mobile as stopped.
        let now = GEN.load(Ordering::SeqCst);
        assert!(current(now));
        assert!(!current(now + 1));
        assert!(!finish(now + 1), "a start that isn't the current one changes nothing");
    }

    #[test]
    fn off_by_default() {
        let c = MobileConfig::default();
        assert!(!c.enabled);
        assert_eq!(c.level, "full");
    }
}
