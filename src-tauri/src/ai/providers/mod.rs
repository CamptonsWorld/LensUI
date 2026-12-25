//! Model providers behind one streaming interface.
//!
//! * `script` — the built-in offline assistant (also the deterministic mock for tests and CI).
//! * `local`  — any OpenAI-compatible server on this PC (Ollama, LM Studio, llama.cpp).
//! * `claude` — the Anthropic Messages API, with the user's own key, or (`claude_via` app/code)
//!   a hand-off to the person's own Claude app on their Claude plan (`claude_app`), or
//!   (`claude_via` plan) answers in Lens through the person's own signed-in Claude Code (`claude_plan`,
//!   and `claude_talk` for a talk that stays open).
//!
//! HTTP goes through [`Transport`] so tests can script responses. The real transport uses a
//! blocking client and must only be called from a plain `std::thread` (never from inside the
//! async runtime); `ai::service` and the commands take care of that.

pub mod claude;
pub mod claude_app;
pub mod claude_plan;
pub mod claude_talk;
pub mod claude_tools;
pub mod cloud;
pub mod local;
pub mod script;

use super::Usage;
use serde_json::Value;
use std::sync::atomic::AtomicBool;
use std::time::Duration;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Role {
    User,
    Assistant,
}

#[derive(Debug, Clone, PartialEq)]
pub enum Block {
    Text(String),
    ToolUse { id: String, name: String, input: Value },
    ToolResult { id: String, content: String, is_error: bool },
}

#[derive(Debug, Clone, PartialEq)]
pub struct ChatMessage {
    pub role: Role,
    pub content: Vec<Block>,
}

impl ChatMessage {
    pub fn user_text(t: impl Into<String>) -> Self {
        ChatMessage { role: Role::User, content: vec![Block::Text(t.into())] }
    }
    /// All text blocks joined.
    pub fn text(&self) -> String {
        self.content
            .iter()
            .filter_map(|b| if let Block::Text(t) = b { Some(t.as_str()) } else { None })
            .collect::<Vec<_>>()
            .join("\n")
    }
}

#[derive(Debug, Clone)]
pub struct ChatRequest {
    pub system: String,
    pub messages: Vec<ChatMessage>,
    /// Offer the Lens tool registry to the model.
    pub tools: bool,
    pub max_tokens: u32,
}

#[derive(Debug, Clone, Default, PartialEq)]
pub struct Output {
    pub text: String,
    /// (id, name, arguments)
    pub tool_calls: Vec<(String, String, Value)>,
    pub usage: Option<Usage>,
    pub stop: String,
}

pub trait Provider: Send + Sync {
    fn id(&self) -> &'static str;
    fn label(&self) -> String;
    fn model(&self) -> String;
    /// True if nothing leaves this PC.
    fn is_local(&self) -> bool;
    /// Streams one assistant turn. `on_text` gets text as it arrives; `cancel` is checked
    /// between chunks.
    fn complete(&self, req: &ChatRequest, on_text: &mut dyn FnMut(&str), cancel: &AtomicBool) -> Result<Output, String>;
    /// Asked right before a step of the last turn runs. `Err` says why it must not: a provider that
    /// goes on by itself (`claude_talk`) may have rules of its own that stopped or changed it.
    fn may_run(&self, _id: &str, _cancel: &AtomicBool) -> Result<(), String> {
        Ok(())
    }
    /// Told how each step went as soon as it is over. The next `complete` gets all of them too.
    fn step_ended(&self, _id: &str, _text: &str, _is_error: bool) {}
    /// Whether it knows text someone else wrote: read in this ask (`now`), or in an earlier one it
    /// still remembers. Steps planned with such text in mind wait for the person.
    fn has_read(&self, now: bool) -> bool {
        now
    }
}

// ---------------------------------------------------------------------------------------------
// HTTP
// ---------------------------------------------------------------------------------------------

pub trait Transport: Send + Sync {
    /// GET; returns (status, body).
    fn get(&self, url: &str, headers: &[(String, String)], timeout: Duration) -> Result<(u16, String), String>;
    /// POST and stream the response line by line. Non-2xx statuses become `Err` with a
    /// readable message. `on_line` returns false to stop early.
    fn post_stream(
        &self,
        url: &str,
        headers: &[(String, String)],
        body: &str,
        timeout: Duration,
        on_line: &mut dyn FnMut(&str) -> bool,
    ) -> Result<(), String>;
}

/// Turns an error response into a sentence. Never includes request headers (keys).
pub fn http_error_message(status: u16, body: &str) -> String {
    let detail = serde_json::from_str::<Value>(body)
        .ok()
        .and_then(|v| {
            v["error"]["message"]
                .as_str()
                .or_else(|| v["error"].as_str())
                .or_else(|| v["message"].as_str())
                .map(str::to_string)
        })
        .map(|m| m.chars().take(200).collect::<String>());
    let base = match status {
        401 | 403 => "The service rejected the API key. Check it in Lens settings › Lens Magic.".to_string(),
        404 => "The model or address wasn't found.".to_string(),
        429 => "The service is rate-limiting requests. Wait a moment and try again.".to_string(),
        500..=599 => "The AI service had a problem. Try again shortly.".to_string(),
        _ => format!("The AI service returned an error ({}).", status),
    };
    match detail {
        Some(d) if !d.is_empty() => format!("{} ({})", base, d),
        _ => base,
    }
}

/// The real transport (blocking reqwest + rustls). Redirects are not followed, so a loopback
/// address can't bounce a request somewhere else.
pub struct HttpTransport;

const MAX_LINE: usize = 1024 * 1024;

impl HttpTransport {
    fn client(timeout: Duration) -> Result<reqwest::blocking::Client, String> {
        reqwest::blocking::Client::builder()
            .timeout(timeout)
            .connect_timeout(timeout.min(Duration::from_secs(8)))
            .redirect(reqwest::redirect::Policy::none())
            .user_agent(concat!("LensUI/", env!("CARGO_PKG_VERSION")))
            .build()
            .map_err(|_| "Couldn't start the network client.".to_string())
    }
}

fn net_error(e: reqwest::Error) -> String {
    if e.is_timeout() {
        "The AI service didn't answer in time.".into()
    } else if e.is_connect() {
        "Couldn't connect to the AI service.".into()
    } else {
        "A network error interrupted the AI request.".into()
    }
}

impl Transport for HttpTransport {
    fn get(&self, url: &str, headers: &[(String, String)], timeout: Duration) -> Result<(u16, String), String> {
        let mut rb = Self::client(timeout)?.get(url);
        for (k, v) in headers {
            rb = rb.header(k.as_str(), v.as_str());
        }
        let resp = rb.send().map_err(net_error)?;
        let status = resp.status().as_u16();
        let body = resp.text().map_err(net_error)?;
        Ok((status, body))
    }

    fn post_stream(
        &self,
        url: &str,
        headers: &[(String, String)],
        body: &str,
        timeout: Duration,
        on_line: &mut dyn FnMut(&str) -> bool,
    ) -> Result<(), String> {
        let mut rb = Self::client(timeout)?.post(url).body(body.to_string());
        for (k, v) in headers {
            rb = rb.header(k.as_str(), v.as_str());
        }
        let resp = rb.send().map_err(net_error)?;
        let status = resp.status().as_u16();
        if !(200..300).contains(&status) {
            let text = resp.text().unwrap_or_default();
            return Err(http_error_message(status, &text));
        }
        read_stream_lines(std::io::BufReader::new(resp), on_line)
    }
}

/// Feeds a streamed body to `on_line`, one line at a time, until it ends or `on_line` returns
/// false. A line is never held past `MAX_LINE` bytes (a server that sends no line breaks can't
/// fill memory), and bytes that aren't UTF-8 are replaced, not treated as a dropped connection.
fn read_stream_lines<R: std::io::BufRead>(mut reader: R, on_line: &mut dyn FnMut(&str) -> bool) -> Result<(), String> {
    let mut line: Vec<u8> = Vec::new();
    loop {
        let buf = reader.fill_buf().map_err(|_| "The AI stream was interrupted.".to_string())?;
        if buf.is_empty() {
            // The last line may come without a line break.
            if !line.is_empty() {
                on_line(String::from_utf8_lossy(&line).trim_end_matches('\r'));
            }
            return Ok(());
        }
        let (take, ended) = match buf.iter().position(|b| *b == b'\n') {
            Some(pos) => (pos + 1, true),
            None => (buf.len(), false),
        };
        line.extend_from_slice(&buf[..take]);
        reader.consume(take);
        if line.len() > MAX_LINE {
            return Err("The AI service sent an unexpectedly large response.".into());
        }
        if ended {
            let go = on_line(String::from_utf8_lossy(&line).trim_end_matches(['\n', '\r']));
            line.clear();
            if !go {
                return Ok(());
            }
        }
    }
}

#[cfg(test)]
pub mod mock {
    //! A scripted transport for tests: canned GET bodies by URL and canned stream bodies.
    use super::*;
    use std::sync::Mutex;

    #[derive(Default)]
    pub struct MockTransport {
        pub gets: Vec<(String, u16, String)>,
        pub streams: Mutex<Vec<Result<String, String>>>,
        pub posted: Mutex<Vec<(String, Vec<(String, String)>, String)>>,
        pub requested: Mutex<Vec<String>>,
    }

    impl Transport for MockTransport {
        fn get(&self, url: &str, _: &[(String, String)], _: Duration) -> Result<(u16, String), String> {
            self.requested.lock().unwrap().push(url.to_string());
            self.gets
                .iter()
                .find(|(u, ..)| u == url)
                .map(|(_, s, b)| (*s, b.clone()))
                .ok_or_else(|| "Couldn't connect to the AI service.".to_string())
        }
        fn post_stream(
            &self,
            url: &str,
            headers: &[(String, String)],
            body: &str,
            _: Duration,
            on_line: &mut dyn FnMut(&str) -> bool,
        ) -> Result<(), String> {
            self.posted.lock().unwrap().push((url.to_string(), headers.to_vec(), body.to_string()));
            let next = {
                let mut s = self.streams.lock().unwrap();
                if s.is_empty() {
                    Err("no scripted stream".to_string())
                } else {
                    s.remove(0)
                }
            };
            let text = next?;
            for l in text.split('\n') {
                if !on_line(l) {
                    break;
                }
            }
            Ok(())
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stream_lines_are_capped_and_tolerant() {
        let lines = |body: &[u8]| {
            let mut got = Vec::new();
            let r = read_stream_lines(std::io::BufReader::with_capacity(7, body), &mut |l| {
                got.push(l.to_string());
                l != "stop"
            });
            (r, got)
        };
        // Line breaks of both kinds, a last line with none, and stopping early.
        assert_eq!(lines(b"data: a\r\n\ndata: b").1, vec!["data: a", "", "data: b"]);
        assert_eq!(lines(b"one\nstop\nnever").1, vec!["one", "stop"]);
        // Bytes that aren't UTF-8 don't end the stream.
        let (r, got) = lines(b"ok\n\xff\xfe\nafter\n");
        assert!(r.is_ok());
        assert_eq!(got.len(), 3);
        assert_eq!(got[2], "after");
        // No line break at all: refused once it passes the cap, without reading the rest.
        struct Endless(usize);
        impl std::io::Read for Endless {
            fn read(&mut self, buf: &mut [u8]) -> std::io::Result<usize> {
                self.0 += buf.len();
                buf.fill(b'x');
                Ok(buf.len())
            }
        }
        let mut src = Endless(0);
        let r = read_stream_lines(std::io::BufReader::new(&mut src), &mut |_| true);
        assert!(r.unwrap_err().contains("unexpectedly large"));
        assert!(src.0 <= MAX_LINE + 64 * 1024, "read {} bytes", src.0);
    }

    #[test]
    fn error_messages_are_plain_and_keyless() {
        let m = http_error_message(401, r#"{"type":"error","error":{"type":"authentication_error","message":"invalid x-api-key"}}"#);
        assert!(m.starts_with("The service rejected the API key"));
        assert!(m.contains("invalid x-api-key"));
        assert_eq!(http_error_message(429, "not json"), "The service is rate-limiting requests. Wait a moment and try again.");
        assert!(http_error_message(418, "").contains("418"));
        let long = format!(r#"{{"error":{{"message":"{}"}}}}"#, "a".repeat(5000));
        assert!(http_error_message(500, &long).len() < 400);
    }
}
