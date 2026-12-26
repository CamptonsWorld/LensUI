//! "Connect to Claude": adds (or removes) the Lens MCP server in Claude Desktop's
//! `claude_desktop_config.json`, and builds the `claude mcp add` line for Claude Code.
//!
//! The edit is surgical: Lens rewrites only the `mcpServers["lens-ui"]` member and leaves every
//! other byte of the user's file (order, spacing, other servers) as it was. The result is
//! re-parsed and compared with the original minus that one member; if anything else would
//! change, Lens refuses. The UI shows a diff first, the write needs the hash of the file the
//! user previewed (so a file changed in between isn't clobbered), and a timestamped backup is
//! kept next to the original.

use crate::media::sha256::sha256_hex;
use crate::win_mcp::SERVER_NAME;
#[cfg(test)]
use crate::win_mcp::STDIO_FLAG;
use serde::Serialize;
use serde_json::{json, Value};
use std::path::{Path, PathBuf};

// ---------------------------------------------------------------------------------------------
// A minimal JSON span scanner (strings, escapes, nesting) — enough to locate object members.
// ---------------------------------------------------------------------------------------------

#[derive(Debug, Clone)]
struct Member {
    key: String,
    key_start: usize,
    value_start: usize,
    value_end: usize,
}

fn skip_ws(b: &[u8], mut i: usize) -> usize {
    while i < b.len() && matches!(b[i], b' ' | b'\t' | b'\n' | b'\r') {
        i += 1;
    }
    i
}

fn skip_string(b: &[u8], mut i: usize) -> Result<usize, String> {
    // b[i] == '"'
    i += 1;
    while i < b.len() {
        match b[i] {
            b'\\' => i += 2,
            b'"' => return Ok(i + 1),
            _ => i += 1,
        }
    }
    Err("Unterminated string.".into())
}

fn skip_value(b: &[u8], i: usize) -> Result<usize, String> {
    let i = skip_ws(b, i);
    if i >= b.len() {
        return Err("Unexpected end of JSON.".into());
    }
    match b[i] {
        b'"' => skip_string(b, i),
        b'{' | b'[' => {
            let mut depth = 0i32;
            let mut j = i;
            while j < b.len() {
                match b[j] {
                    b'"' => {
                        j = skip_string(b, j)?;
                        continue;
                    }
                    b'{' | b'[' => depth += 1,
                    b'}' | b']' => {
                        depth -= 1;
                        if depth == 0 {
                            return Ok(j + 1);
                        }
                    }
                    _ => {}
                }
                j += 1;
            }
            Err("Unbalanced brackets.".into())
        }
        _ => {
            let mut j = i;
            while j < b.len() && !matches!(b[j], b',' | b'}' | b']' | b' ' | b'\t' | b'\n' | b'\r') {
                j += 1;
            }
            Ok(j)
        }
    }
}

/// Members of the object whose '{' is at `open`; returns (members, index of the closing '}').
fn members(text: &str, open: usize) -> Result<(Vec<Member>, usize), String> {
    let b = text.as_bytes();
    if b.get(open) != Some(&b'{') {
        return Err("Expected an object.".into());
    }
    let mut out = Vec::new();
    let mut i = skip_ws(b, open + 1);
    if b.get(i) == Some(&b'}') {
        return Ok((out, i));
    }
    loop {
        if b.get(i) != Some(&b'"') {
            return Err("Expected a key.".into());
        }
        let key_end = skip_string(b, i)?;
        let key: String = serde_json::from_str(&text[i..key_end]).map_err(|e| e.to_string())?;
        let colon = skip_ws(b, key_end);
        if b.get(colon) != Some(&b':') {
            return Err("Expected ':'.".into());
        }
        let value_start = skip_ws(b, colon + 1);
        let value_end = skip_value(b, value_start)?;
        out.push(Member { key, key_start: i, value_start, value_end });
        let next = skip_ws(b, value_end);
        match b.get(next) {
            Some(b',') => i = skip_ws(b, next + 1),
            Some(b'}') => return Ok((out, next)),
            _ => return Err("Expected ',' or '}'.".into()),
        }
    }
}

fn line_indent(text: &str, pos: usize) -> String {
    let line_start = text[..pos].rfind('\n').map(|p| p + 1).unwrap_or(0);
    text[line_start..].chars().take_while(|c| *c == ' ' || *c == '\t').collect()
}

fn render(value: &Value, indent: &str) -> String {
    let pretty = serde_json::to_string_pretty(value).unwrap_or_default();
    pretty.lines().enumerate().map(|(n, l)| if n == 0 { l.to_string() } else { format!("{}{}", indent, l) }).collect::<Vec<_>>().join("\n")
}

/// Inserts `"key": value` into the object spanning `open..=close`.
fn insert_member(text: &str, open: usize, close: usize, ms: &[Member], key: &str, value: &Value) -> String {
    let key_json = serde_json::to_string(key).unwrap_or_default();
    if let Some(last) = ms.last() {
        let indent = line_indent(text, ms[0].key_start);
        format!("{},\n{}{}: {}{}", &text[..last.value_end], indent, key_json, render(value, &indent), &text[last.value_end..])
    } else {
        let outer = line_indent(text, open);
        let indent = format!("{}  ", outer);
        format!("{}{{\n{}{}: {}\n{}}}{}", &text[..open], indent, key_json, render(value, &indent), outer, &text[close + 1..])
    }
}

fn remove_member(text: &str, open: usize, close: usize, ms: &[Member], idx: usize) -> String {
    if ms.len() == 1 {
        return format!("{}{{}}{}", &text[..open], &text[close + 1..]);
    }
    if idx + 1 < ms.len() {
        format!("{}{}", &text[..ms[idx].key_start], &text[ms[idx + 1].key_start..])
    } else {
        format!("{}{}", &text[..ms[idx - 1].value_end], &text[ms[idx].value_end..])
    }
}

/// Lens's entry. `app_token` is the connected app's own token (control/grants.rs): the bridge
/// shows it to Lens, so the app's permissions follow the token and not a name.
pub fn lens_server_value(command: &str, app_token: Option<&str>) -> Value {
    json!({ "command": command, "args": crate::win_mcp::stdio_args(app_token) })
}

/// The document with Lens's entry removed and an empty `mcpServers` dropped, so "added the
/// whole mcpServers block" and "removed the last server" both compare as unchanged.
fn without_lens(v: &Value) -> Value {
    let mut c = v.clone();
    if let Some(obj) = c.as_object_mut() {
        let empty = match obj.get_mut("mcpServers").and_then(Value::as_object_mut) {
            Some(s) => {
                s.remove(SERVER_NAME);
                s.is_empty()
            }
            None => false,
        };
        if empty {
            obj.remove("mcpServers");
        }
    }
    c
}

/// Returns the new file text, or None when nothing would change.
pub fn merge_lens_server(original: &str, command: &str, app_token: Option<&str>) -> Result<Option<String>, String> {
    let desired = lens_server_value(command, app_token);
    let trimmed = original.trim_start_matches('\u{feff}');
    if trimmed.trim().is_empty() {
        let fresh = json!({ "mcpServers": { SERVER_NAME: desired } });
        return Ok(Some(format!("{}\n", serde_json::to_string_pretty(&fresh).unwrap_or_default())));
    }
    let parsed: Value = serde_json::from_str(trimmed).map_err(|_| "Claude's config isn't valid JSON, so Lens won't touch it. Fix or remove it first.".to_string())?;
    if !parsed.is_object() {
        return Err("Claude's config isn't a JSON object.".into());
    }
    if let Some(s) = parsed.get("mcpServers") {
        if !s.is_object() {
            return Err("\"mcpServers\" in Claude's config isn't an object.".into());
        }
        if s.get(SERVER_NAME) == Some(&desired) {
            return Ok(None);
        }
    }
    let bom = &original[..original.len() - trimmed.len()];
    let text = trimmed;
    let open = skip_ws(text.as_bytes(), 0);
    let (root, root_close) = members(text, open)?;
    let new_text = match root.iter().find(|m| m.key == "mcpServers") {
        None => insert_member(text, open, root_close, &root, "mcpServers", &json!({ SERVER_NAME: desired })),
        Some(m) => {
            let (srv, srv_close) = members(text, m.value_start)?;
            match srv.iter().find(|x| x.key == SERVER_NAME) {
                Some(x) => {
                    let indent = line_indent(text, x.key_start);
                    format!("{}{}{}", &text[..x.value_start], render(&desired, &indent), &text[x.value_end..])
                }
                None => insert_member(text, m.value_start, srv_close, &srv, SERVER_NAME, &desired),
            }
        }
    };
    // Verify: only lens-ui changed, and it now holds exactly the desired value.
    let after: Value = serde_json::from_str(&new_text).map_err(|_| "Lens's edit didn't produce valid JSON; nothing was written.".to_string())?;
    if without_lens(&after) != without_lens(&parsed) || after["mcpServers"][SERVER_NAME] != desired {
        return Err("Lens's edit would have changed more than its own entry; nothing was written.".into());
    }
    Ok(Some(format!("{}{}", bom, new_text)))
}

/// Returns the new text without Lens's entry, or None if it isn't there.
pub fn remove_lens_server(original: &str) -> Result<Option<String>, String> {
    let trimmed = original.trim_start_matches('\u{feff}');
    if trimmed.trim().is_empty() {
        return Ok(None);
    }
    let parsed: Value = serde_json::from_str(trimmed).map_err(|_| "Claude's config isn't valid JSON, so Lens won't touch it.".to_string())?;
    if parsed.get("mcpServers").and_then(|s| s.get(SERVER_NAME)).is_none() {
        return Ok(None);
    }
    let bom = &original[..original.len() - trimmed.len()];
    let open = skip_ws(trimmed.as_bytes(), 0);
    let (root, _) = members(trimmed, open)?;
    let m = root.iter().find(|m| m.key == "mcpServers").ok_or("mcpServers vanished")?;
    let (srv, srv_close) = members(trimmed, m.value_start)?;
    let idx = srv.iter().position(|x| x.key == SERVER_NAME).ok_or("lens-ui vanished")?;
    let new_text = remove_member(trimmed, m.value_start, srv_close, &srv, idx);
    let after: Value = serde_json::from_str(&new_text).map_err(|_| "Lens's edit didn't produce valid JSON; nothing was written.".to_string())?;
    if without_lens(&after) != without_lens(&parsed) || after.get("mcpServers").and_then(|s| s.get(SERVER_NAME)).is_some() {
        return Err("Removing Lens's entry would have changed more; nothing was written.".into());
    }
    Ok(Some(format!("{}{}", bom, new_text)))
}

// ---------------------------------------------------------------------------------------------
// Diff preview
// ---------------------------------------------------------------------------------------------

/// A unified-style line diff ("+ ", "- ", "  ") with 3 lines of context.
pub fn line_diff(a: &str, b: &str) -> String {
    let x: Vec<&str> = a.lines().collect();
    let y: Vec<&str> = b.lines().collect();
    if x.len() * y.len() > 4_000_000 {
        return format!("(file too large to diff: {} → {} lines)", x.len(), y.len());
    }
    let (n, m) = (x.len(), y.len());
    let mut lcs = vec![vec![0u32; m + 1]; n + 1];
    for i in (0..n).rev() {
        for j in (0..m).rev() {
            lcs[i][j] = if x[i] == y[j] { lcs[i + 1][j + 1] + 1 } else { lcs[i + 1][j].max(lcs[i][j + 1]) };
        }
    }
    let mut ops: Vec<(char, &str)> = Vec::new();
    let (mut i, mut j) = (0, 0);
    while i < n || j < m {
        if i < n && j < m && x[i] == y[j] {
            ops.push((' ', x[i]));
            i += 1;
            j += 1;
        } else if j < m && (i == n || lcs[i][j + 1] >= lcs[i + 1][j]) {
            ops.push(('+', y[j]));
            j += 1;
        } else {
            ops.push(('-', x[i]));
            i += 1;
        }
    }
    let changed: Vec<usize> = ops.iter().enumerate().filter(|(_, o)| o.0 != ' ').map(|(k, _)| k).collect();
    if changed.is_empty() {
        return String::new();
    }
    let keep = |k: usize| changed.iter().any(|c| k + 3 >= *c && k <= c + 3);
    let mut out = Vec::new();
    let mut skipped = false;
    for (k, (op, line)) in ops.iter().enumerate() {
        if keep(k) {
            if skipped {
                out.push("  …".to_string());
                skipped = false;
            }
            out.push(format!("{} {}", op, line));
        } else {
            skipped = true;
        }
    }
    if skipped {
        out.push("  …".into());
    }
    out.join("\n")
}

// ---------------------------------------------------------------------------------------------
// Files
// ---------------------------------------------------------------------------------------------

/// Classic install: %APPDATA%\Claude. Store (MSIX) install: the package's redirected Roaming.
pub fn config_candidates() -> Vec<PathBuf> {
    let mut out = Vec::new();
    if let Ok(local) = std::env::var("LOCALAPPDATA") {
        if let Ok(rd) = std::fs::read_dir(Path::new(&local).join("Packages")) {
            for e in rd.flatten() {
                let name = e.file_name().to_string_lossy().to_string();
                if name.starts_with("Claude_") || name.starts_with("AnthropicClaude") {
                    out.push(e.path().join("LocalCache").join("Roaming").join("Claude").join("claude_desktop_config.json"));
                }
            }
        }
    }
    if let Ok(appdata) = std::env::var("APPDATA") {
        out.push(Path::new(&appdata).join("Claude").join("claude_desktop_config.json"));
    }
    out
}

pub fn pick_config_path(candidates: &[PathBuf], exists: &dyn Fn(&Path) -> bool) -> Option<PathBuf> {
    candidates.iter().find(|p| exists(p)).cloned().or_else(|| candidates.first().cloned())
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClaudeConfigPreview {
    pub path: String,
    pub exists: bool,
    pub changed: bool,
    pub diff: String,
    /// SHA-256 of the file as previewed; pass it back to confirm.
    pub hash: String,
    pub applied: bool,
    pub backup_path: Option<String>,
    pub claude_code_command: String,
    pub message: String,
}

pub fn claude_code_command(exe: &str, app_token: Option<&str>) -> String {
    format!("claude mcp add --scope user {} -- \"{}\" {}", SERVER_NAME, exe.trim_matches('"'), crate::win_mcp::stdio_args(app_token).join(" "))
}

/// `install = true` adds/updates the entry; false removes it. With `confirm_hash = None` this
/// only previews. With the previewed hash it backs up and writes. `tokens` are Claude Desktop's
/// and Claude Code's own tokens (the second only for the copyable command).
pub fn run(install: bool, exe: &str, tokens: (Option<&str>, Option<&str>), confirm_hash: Option<&str>) -> Result<ClaudeConfigPreview, String> {
    let path = pick_config_path(&config_candidates(), &|p: &Path| p.is_file()).ok_or("Couldn't locate Claude Desktop's settings folder.")?;
    let exists = path.is_file();
    let original = if exists { std::fs::read_to_string(&path).map_err(|e| e.to_string())? } else { String::new() };
    let hash = sha256_hex(original.as_bytes());
    let next = if install { merge_lens_server(&original, exe, tokens.0)? } else { remove_lens_server(&original)? };
    let mut p = ClaudeConfigPreview {
        path: path.to_string_lossy().into_owned(),
        exists,
        changed: next.is_some(),
        diff: next.as_deref().map(|n| line_diff(&original, n)).unwrap_or_default(),
        hash: hash.clone(),
        applied: false,
        backup_path: None,
        claude_code_command: claude_code_command(exe, tokens.1),
        message: match (&next, install) {
            (None, true) => "Lens is already connected to Claude Desktop.".into(),
            (None, false) => "Lens isn't in Claude Desktop's config.".into(),
            (Some(_), true) => "Review the change, then confirm. Restart Claude Desktop afterwards.".into(),
            (Some(_), false) => "Review the removal, then confirm. Restart Claude Desktop afterwards.".into(),
        },
    };
    let (Some(want), Some(new_text)) = (confirm_hash, next) else {
        return Ok(p);
    };
    if want != hash {
        return Err("Claude's config changed since you previewed it. Preview again.".into());
    }
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    if exists {
        let backup = path.with_file_name(format!("claude_desktop_config.json.lens-backup-{}", crate::media::now_ms()));
        std::fs::copy(&path, &backup).map_err(|e| format!("Couldn't back up Claude's config: {}", e))?;
        p.backup_path = Some(backup.to_string_lossy().into_owned());
    }
    let tmp = path.with_extension("json.lens-tmp");
    std::fs::write(&tmp, &new_text).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, &path).map_err(|e| e.to_string())?;
    p.applied = true;
    p.message = if install { "Connected. Restart Claude Desktop to load Lens's tools.".into() } else { "Removed. Restart Claude Desktop.".into() };
    Ok(p)
}

/// Removes Lens's `lens-ui` entry from one Claude Desktop config file, keeping a backup next to it.
/// Returns the backup path when something was removed, `None` when Lens wasn't in that file.
pub fn remove_lens_from(path: &Path) -> Result<Option<PathBuf>, String> {
    if !path.is_file() {
        return Ok(None);
    }
    let original = std::fs::read_to_string(path).map_err(|e| e.to_string())?;
    let Some(new_text) = remove_lens_server(&original)? else {
        return Ok(None);
    };
    let backup = path.with_file_name(format!("claude_desktop_config.json.lens-backup-{}", crate::media::now_ms()));
    std::fs::copy(path, &backup).map_err(|e| format!("Couldn't back up Claude's config: {}", e))?;
    let tmp = path.with_extension("json.lens-tmp");
    std::fs::write(&tmp, &new_text).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, path).map_err(|e| e.to_string())?;
    Ok(Some(backup))
}

/// "Remove all Lens changes": take Lens out of every Claude Desktop config it may be in (classic
/// and Store installs). Otherwise Claude Desktop keeps launching a Lens that may no longer exist.
pub fn remove_for_uninstall() -> Result<String, String> {
    let mut removed = 0usize;
    let mut errors = Vec::new();
    for path in config_candidates() {
        match remove_lens_from(&path) {
            Ok(Some(_)) => removed += 1,
            Ok(None) => {}
            Err(e) => errors.push(e),
        }
    }
    // Claude Code keeps its own list (`claude mcp add --scope user`); take Lens out of it too.
    let mut code_removed = false;
    if find_claude_code(&std::env::var("PATH").unwrap_or_default(), &|p: &Path| p.is_file()).is_some() {
        match run_claude_code(false, "", None) {
            Ok(t) => code_removed = !not_there(&t),
            // Never let Claude Code's own CLI stop Remove all; say it in the log instead.
            Err(e) => {
                let _ = crate::tester::log("warn", "uninstall", &format!("Claude Code: {e}"));
            }
        }
    }
    // Their tokens stop working with the entries gone.
    crate::control::lens::forget_app("claude-desktop");
    crate::control::lens::forget_app("claude-code");
    if !errors.is_empty() {
        return Err(errors.join("; "));
    }
    if code_removed && removed == 0 {
        return Ok("Removed Lens from Claude Code.".into());
    }
    Ok(if removed == 0 {
        "Lens wasn't connected to Claude Desktop.".into()
    } else {
        "Removed Lens from Claude Desktop's config (a backup sits next to it). Restart Claude Desktop.".into()
    })
}

// ---------------------------------------------------------------------------------------------
// One-click connect (docs/plans/desktop-browser.md §3)
// ---------------------------------------------------------------------------------------------

/// Where Claude Code's `claude` command is, searching `path_var` like Windows does.
/// Pure: the PATH value and the file check are passed in.
pub fn find_claude_code(path_var: &str, exists: &dyn Fn(&Path) -> bool) -> Option<PathBuf> {
    for dir in std::env::split_paths(path_var) {
        if dir.as_os_str().is_empty() {
            continue;
        }
        for name in ["claude.exe", "claude.cmd", "claude"] {
            let p = dir.join(name);
            if exists(&p) {
                return Some(p);
            }
        }
    }
    None
}

/// The arguments for `claude mcp add` / `claude mcp remove` (user scope, so every project sees Lens).
pub fn claude_code_args(install: bool, exe: &str, app_token: Option<&str>) -> Vec<String> {
    let mut v: Vec<String> = ["mcp", if install { "add" } else { "remove" }, "--scope", "user", SERVER_NAME].iter().map(|s| s.to_string()).collect();
    if install {
        v.push("--".into());
        v.push(exe.trim_matches('"').to_string());
        v.extend(crate::win_mcp::stdio_args(app_token));
    }
    v
}

/// Did `claude mcp add` fail only because Lens is already there? Then it counts as connected.
pub fn already_added(output: &str) -> bool {
    let o = output.to_ascii_lowercase();
    o.contains("already exists")
}

/// Is a `claude mcp remove` failure only "Lens wasn't there"?
pub fn not_there(output: &str) -> bool {
    let o = output.to_ascii_lowercase();
    o.contains("no mcp server") || o.contains("not found") || o.contains("does not exist")
}

/// Runs `claude mcp add|remove …` with no console window; returns what it printed. Adding takes
/// out any older entry first, so pressing Connect again puts the app's token in.
pub fn run_claude_code(install: bool, exe: &str, app_token: Option<&str>) -> Result<String, String> {
    let path = find_claude_code(&std::env::var("PATH").unwrap_or_default(), &|p: &Path| p.is_file())
        .ok_or("Claude Code isn't installed here (there's no `claude` command on PATH).")?;
    if install {
        let _ = claude_code_step(&path, false, exe, None);
    }
    claude_code_step(&path, install, exe, app_token)
}

/// How long `claude mcp add|remove` may take before Lens gives up on it.
const CLAUDE_CODE_TIMEOUT: std::time::Duration = std::time::Duration::from_secs(20);

/// What a command printed, without the app's token: Claude Code echoes the command line it
/// saved, and that line carries the token. The card shows this text, so the token stays out.
pub fn without_token(printed: &str, app_token: Option<&str>) -> String {
    match app_token.filter(|t| !t.is_empty()) {
        Some(t) => printed.replace(t, "(token)"),
        None => printed.to_string(),
    }
}

/// Reads a pipe to its end on its own thread, keeping the first 64 KB.
fn drain<R: std::io::Read + Send + 'static>(pipe: Option<R>) -> Option<std::thread::JoinHandle<Vec<u8>>> {
    crate::failsafe::thread::start(move || {
        let mut kept = Vec::new();
        let Some(mut pipe) = pipe else { return kept };
        let mut buf = [0u8; 4096];
        while let Ok(n) = pipe.read(&mut buf) {
            if n == 0 {
                break;
            }
            let room = (64 * 1024usize).saturating_sub(kept.len()).min(n);
            kept.extend_from_slice(&buf[..room]);
        }
        kept
    })
}

/// Runs a command with nothing to read from (so it can't sit waiting for an answer) and waits
/// at most `limit`; one still running then is ended. Returns (it succeeded, what it printed).
pub fn run_capped(mut cmd: std::process::Command, limit: std::time::Duration) -> Result<(bool, String), String> {
    use std::process::Stdio;
    cmd.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
    let mut child = cmd.spawn().map_err(|e| format!("Couldn't run Claude Code: {e}"))?;
    let (out, err) = (drain(child.stdout.take()), drain(child.stderr.take()));
    let start = std::time::Instant::now();
    let status = loop {
        match child.try_wait() {
            Ok(Some(status)) => break status,
            Ok(None) if start.elapsed() < limit => std::thread::sleep(std::time::Duration::from_millis(50)),
            // Out of time (or the wait itself failed): end it. The readers are left to finish on
            // their own, because something the command started may still hold the pipes open.
            _ => {
                let _ = child.kill();
                let _ = child.wait();
                return Err("Claude Code didn't answer in time. Try again, or run the command yourself.".into());
            }
        }
    };
    let said = |pipe: Option<std::thread::JoinHandle<Vec<u8>>>| pipe.and_then(|h| h.join().ok()).unwrap_or_default();
    let text = format!("{}{}", String::from_utf8_lossy(&said(out)), String::from_utf8_lossy(&said(err)));
    Ok((status.success(), text))
}

fn claude_code_step(path: &Path, install: bool, exe: &str, app_token: Option<&str>) -> Result<String, String> {
    let mut cmd = std::process::Command::new(path);
    cmd.args(claude_code_args(install, exe, app_token));
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    let (success, printed) = run_capped(cmd, CLAUDE_CODE_TIMEOUT)?;
    let text: String = without_token(&printed, app_token).trim().chars().take(2000).collect();
    if success || (install && already_added(&text)) || (!install && not_there(&text)) {
        Ok(text)
    } else {
        Err(if text.is_empty() { "Claude Code didn't accept the change.".into() } else { format!("Claude Code said: {text}") })
    }
}

/// Lens's entry in a Claude Desktop config: (present, points at this exe with the app's token).
/// An entry from before tokens, or with another token, is not current: the card offers Fix.
pub fn desktop_entry_state(config_text: &str, exe: &str, app_token: Option<&str>) -> (bool, bool) {
    let present = serde_json::from_str::<Value>(config_text).ok().and_then(|v| v.get("mcpServers").and_then(|m| m.get(SERVER_NAME)).cloned()).is_some();
    let current = present && app_token.is_some() && matches!(merge_lens_server(config_text, exe, app_token), Ok(None));
    (present, current)
}

/// What the Connect Claude card shows.
#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ClaudeConnectState {
    /// Claude Desktop's settings folder exists (it has run on this PC).
    pub desktop_installed: bool,
    /// Lens is in Claude Desktop's config.
    pub desktop_connected: bool,
    /// …and it points at this copy of Lens with Claude Desktop's token (false after Lens moved,
    /// or for an entry made before tokens: offer Fix).
    pub desktop_current: bool,
    /// `claude` (Claude Code) found on PATH.
    pub code_installed: bool,
    pub code_path: Option<String>,
    /// Lens is in Claude Code's own list (`~/.claude.json`, user scope).
    pub code_connected: bool,
    /// …and that entry points at this copy of Lens with Claude Code's token.
    pub code_current: bool,
}

/// Lens's entry in Claude Code's `~/.claude.json`: (present, points at this exe with the app's token).
pub fn code_entry_state(config_text: &str, exe: &str, app_token: Option<&str>) -> (bool, bool) {
    let Some(entry) = serde_json::from_str::<Value>(config_text).ok().and_then(|v| v.get("mcpServers").and_then(|m| m.get(SERVER_NAME)).cloned()) else {
        return (false, false);
    };
    let same_exe = entry.get("command").and_then(Value::as_str).is_some_and(|c| c.trim_matches('"').eq_ignore_ascii_case(exe.trim_matches('"')));
    let args: Vec<String> = entry.get("args").and_then(Value::as_array).map(|a| a.iter().filter_map(|x| x.as_str().map(str::to_string)).collect()).unwrap_or_default();
    (true, same_exe && app_token.is_some() && args == crate::win_mcp::stdio_args(app_token))
}

fn claude_code_config() -> Option<PathBuf> {
    std::env::var_os("USERPROFILE").or_else(|| std::env::var_os("HOME")).map(|h| Path::new(&h).join(".claude.json"))
}

pub fn connect_state(exe: &str, app_token: Option<&str>, code_token: Option<&str>) -> ClaudeConnectState {
    let candidates = config_candidates();
    let desktop_installed = candidates.iter().any(|p| p.parent().is_some_and(|d| d.is_dir()));
    let (desktop_connected, desktop_current) = candidates
        .iter()
        .filter(|p| p.is_file())
        .filter_map(|p| std::fs::read_to_string(p).ok())
        .map(|t| desktop_entry_state(&t, exe, app_token))
        .find(|(present, _)| *present)
        .unwrap_or((false, false));
    let code = find_claude_code(&std::env::var("PATH").unwrap_or_default(), &|p: &Path| p.is_file());
    let (code_connected, code_current) =
        claude_code_config().and_then(|p| std::fs::read_to_string(p).ok()).map(|t| code_entry_state(&t, exe, code_token)).unwrap_or((false, false));
    ClaudeConnectState { desktop_installed, desktop_connected, desktop_current, code_installed: code.is_some(), code_path: code.map(|p| p.to_string_lossy().into_owned()), code_connected, code_current }
}

#[cfg(test)]
mod connect_tests {
    use super::*;

    const TOKEN: &str = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

    #[test]
    fn claude_code_entry_from_before_tokens_needs_fix() {
        let entry = |args: &str| format!("{{\"numStartups\":3,\"mcpServers\":{{\"lens-ui\":{{\"type\":\"stdio\",\"command\":{},\"args\":{args},\"env\":{{}}}}}}}}", serde_json::to_string(EXE).unwrap());
        assert_eq!(code_entry_state("{}", EXE, Some(TOKEN)), (false, false));
        assert_eq!(code_entry_state("nope", EXE, Some(TOKEN)), (false, false));
        assert_eq!(code_entry_state(&entry("[\"--mcp-stdio\"]"), EXE, Some(TOKEN)), (true, false));
        assert_eq!(code_entry_state(&entry("[\"--mcp-stdio\"]"), EXE, None), (true, false));
        let with = entry(&format!("[\"--mcp-stdio\",\"--app\",\"{TOKEN}\"]"));
        assert_eq!(code_entry_state(&with, EXE, Some(TOKEN)), (true, true));
        assert_eq!(code_entry_state(&with, EXE, Some("another")), (true, false));
        assert_eq!(code_entry_state(&with, "D:\\Elsewhere\\lens-ui.exe", Some(TOKEN)), (true, false));
    }

    #[test]
    fn the_apps_token_rides_in_its_own_config_entry() {
        let v = lens_server_value(EXE, Some(TOKEN));
        assert_eq!(v["args"], json!(["--mcp-stdio", "--app", TOKEN]));
        let text = merge_lens_server("{\"mcpServers\":{\"git\":{\"command\":\"uvx\"}}}", EXE, Some(TOKEN)).unwrap().unwrap();
        let parsed: Value = serde_json::from_str(&text).unwrap();
        assert_eq!(parsed["mcpServers"][SERVER_NAME]["args"][2], TOKEN);
        assert_eq!(parsed["mcpServers"]["git"]["command"], "uvx");
        assert!(merge_lens_server(&text, EXE, Some(TOKEN)).unwrap().is_none(), "connected and current");
        // The bridge reads it back from its own arguments.
        let args: Vec<String> = v["args"].as_array().unwrap().iter().map(|a| a.as_str().unwrap().to_string()).collect();
        assert_eq!(crate::win_mcp::app_token_from(&args, None).as_deref(), Some(TOKEN));
        // Claude Code gets the same shape.
        let add = claude_code_args(true, EXE, Some(TOKEN));
        assert_eq!(&add[add.len() - 3..], ["--mcp-stdio", "--app", TOKEN]);
        assert!(claude_code_command(EXE, Some(TOKEN)).ends_with(&format!("--mcp-stdio --app {TOKEN}")));
    }

    const EXE: &str = "C:\\Program Files\\Lens UI\\lens-ui.exe";

    #[test]
    fn finds_claude_code_on_path() {
        let sep = if cfg!(windows) { ";" } else { ":" };
        let path = format!("/a{sep}{sep}/b{sep}/c");
        let found = find_claude_code(&path, &|p: &Path| p == Path::new("/b").join("claude.cmd"));
        assert_eq!(found, Some(Path::new("/b").join("claude.cmd")));
        assert_eq!(find_claude_code(&path, &|_| false), None);
    }

    #[test]
    fn mcp_add_and_remove_arguments() {
        let add = claude_code_args(true, "\"C:\\Lens\\lens-ui.exe\"", None);
        assert_eq!(add, vec!["mcp", "add", "--scope", "user", SERVER_NAME, "--", "C:\\Lens\\lens-ui.exe", STDIO_FLAG]);
        assert_eq!(claude_code_args(false, EXE, None), vec!["mcp", "remove", "--scope", "user", SERVER_NAME]);
        assert!(already_added("MCP server lens-ui already exists in user config"));
        assert!(not_there("No MCP server found with name: lens-ui"));
        assert!(!already_added("error: unknown option"));
    }

    #[test]
    fn desktop_entry_present_and_current() {
        assert_eq!(desktop_entry_state("{}", EXE, Some(TOKEN)), (false, false));
        assert_eq!(desktop_entry_state("not json", EXE, Some(TOKEN)), (false, false));
        let with = merge_lens_server("{}", EXE, None).unwrap().unwrap();
        // An entry from before tokens is there, but needs Fix: it would connect unverified.
        assert_eq!(desktop_entry_state(&with, EXE, Some(TOKEN)), (true, false));
        assert_eq!(desktop_entry_state(&with, EXE, None), (true, false));
        let with = merge_lens_server(&with, EXE, Some(TOKEN)).unwrap().unwrap();
        assert_eq!(desktop_entry_state(&with, EXE, Some(TOKEN)), (true, true));
        assert_eq!(desktop_entry_state(&with, EXE, Some("another-token")), (true, false), "a new token needs Fix");
        assert_eq!(desktop_entry_state(&with, "D:\\Elsewhere\\lens-ui.exe", Some(TOKEN)), (true, false), "a moved Lens needs Fix");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const EXE: &str = "C:\\Program Files\\Lens UI\\lens-ui.exe";

    #[test]
    fn what_claude_code_prints_is_shown_without_the_token() {
        let printed = "Added stdio MCP server lens-ui with command: lens-ui.exe --mcp-stdio --app tok-4f9a2c to user config";
        let shown = without_token(printed, Some("tok-4f9a2c"));
        assert!(!shown.contains("tok-4f9a2c"));
        assert!(shown.contains("--app (token) to user config"));
        assert_eq!(without_token(printed, None), printed);
        assert_eq!(without_token(printed, Some("")), printed, "an empty token replaces nothing");
    }

    #[test]
    fn a_command_that_never_ends_is_given_up_on() {
        use std::process::Command;
        use std::time::{Duration, Instant};
        let shell = |script: &str| {
            let mut c = Command::new(if cfg!(windows) { "cmd" } else { "sh" });
            c.args([if cfg!(windows) { "/C" } else { "-c" }, script]);
            c
        };
        let (ok, text) = run_capped(shell("echo added"), Duration::from_secs(20)).unwrap();
        assert!(ok);
        assert!(text.contains("added"));
        let started = Instant::now();
        let stuck = run_capped(shell(if cfg!(windows) { "ping -n 60 127.0.0.1 >NUL" } else { "sleep 60" }), Duration::from_millis(300));
        assert!(stuck.unwrap_err().contains("in time"));
        assert!(started.elapsed() < Duration::from_secs(20), "Lens stops waiting at the limit");
    }

    #[test]
    fn creates_a_fresh_config() {
        let out = merge_lens_server("", EXE, None).unwrap().unwrap();
        let v: Value = serde_json::from_str(&out).unwrap();
        assert_eq!(v["mcpServers"]["lens-ui"]["command"], EXE);
        assert_eq!(v["mcpServers"]["lens-ui"]["args"][0], "--mcp-stdio");
    }

    #[test]
    fn preserves_other_servers_order_and_formatting() {
        let original = "{\n    \"zeta\": 1,\n    \"mcpServers\": {\n        \"filesystem\": { \"command\": \"npx\", \"args\": [\"-y\", \"@x/fs\"] },\n        \"git\": {\"command\":\"uvx\"}\n    },\n    \"alpha\": true\n}\n";
        let out = merge_lens_server(original, EXE, None).unwrap().unwrap();
        // Untouched bytes before the insertion point are identical.
        let cut = original.find("\"git\": {\"command\":\"uvx\"}").unwrap() + "\"git\": {\"command\":\"uvx\"}".len();
        assert_eq!(&out[..cut], &original[..cut]);
        assert!(out.ends_with("    },\n    \"alpha\": true\n}\n"));
        assert!(out.contains("\n        \"lens-ui\": {\n          \"args\": [\n            \"--mcp-stdio\"\n          ],\n          \"command\""));
        let v: Value = serde_json::from_str(&out).unwrap();
        assert_eq!(v["mcpServers"]["filesystem"]["args"][1], "@x/fs");
        assert_eq!(v["zeta"], 1);
    }

    #[test]
    fn idempotent_and_updates_in_place() {
        let once = merge_lens_server("{\"mcpServers\":{}}", EXE, None).unwrap().unwrap();
        assert!(merge_lens_server(&once, EXE, None).unwrap().is_none(), "second run changes nothing");
        let moved = merge_lens_server(&once, "D:\\Lens\\lens-ui.exe", None).unwrap().unwrap();
        let v: Value = serde_json::from_str(&moved).unwrap();
        assert_eq!(v["mcpServers"]["lens-ui"]["command"], "D:\\Lens\\lens-ui.exe");
        assert_eq!(v["mcpServers"].as_object().unwrap().len(), 1);
    }

    #[test]
    fn adds_mcp_servers_when_missing_and_handles_bom() {
        let out = merge_lens_server("\u{feff}{\"globalShortcut\": \"Ctrl+Space\"}", EXE, None).unwrap().unwrap();
        assert!(out.starts_with('\u{feff}'));
        let v: Value = serde_json::from_str(out.trim_start_matches('\u{feff}')).unwrap();
        assert_eq!(v["globalShortcut"], "Ctrl+Space");
        assert!(v["mcpServers"]["lens-ui"].is_object());
        let empty = merge_lens_server("{}", EXE, None).unwrap().unwrap();
        assert!(serde_json::from_str::<Value>(&empty).is_ok());
    }

    #[test]
    fn refuses_broken_or_odd_files() {
        assert!(merge_lens_server("{not json", EXE, None).is_err());
        assert!(merge_lens_server("[1,2]", EXE, None).is_err());
        assert!(merge_lens_server("{\"mcpServers\": []}", EXE, None).is_err());
        assert!(remove_lens_server("{oops").is_err());
    }

    #[test]
    fn strings_with_braces_and_escapes_dont_confuse_the_scanner() {
        let original = r#"{"note":"a } tricky \" { value","mcpServers":{"x":{"command":"c:\\a}b","args":["{"]}}}"#;
        let out = merge_lens_server(original, EXE, None).unwrap().unwrap();
        let v: Value = serde_json::from_str(&out).unwrap();
        assert_eq!(v["note"], "a } tricky \" { value");
        assert_eq!(v["mcpServers"]["x"]["args"][0], "{");
    }

    #[test]
    fn removal_round_trips() {
        let base = "{\n  \"mcpServers\": {\n    \"git\": {\"command\": \"uvx\"}\n  }\n}\n";
        let with = merge_lens_server(base, EXE, None).unwrap().unwrap();
        let back = remove_lens_server(&with).unwrap().unwrap();
        assert_eq!(back, base);
        assert!(remove_lens_server(base).unwrap().is_none());
        // Only member / first member cases.
        let only = merge_lens_server("{\"mcpServers\":{}}", EXE, None).unwrap().unwrap();
        let v: Value = serde_json::from_str(&remove_lens_server(&only).unwrap().unwrap()).unwrap();
        assert_eq!(v["mcpServers"], json!({}));
        let first = format!("{{\"mcpServers\":{{\"lens-ui\":{},\"b\":2}}}}", lens_server_value(EXE, None));
        let v: Value = serde_json::from_str(&remove_lens_server(&first).unwrap().unwrap()).unwrap();
        assert_eq!(v["mcpServers"], json!({"b": 2}));
    }

    #[test]
    fn diff_shows_only_the_change() {
        let a = "{\n  \"a\": 1,\n  \"b\": 2\n}";
        let b = "{\n  \"a\": 1,\n  \"b\": 2,\n  \"c\": 3\n}";
        let d = line_diff(a, b);
        assert!(d.contains("-   \"b\": 2"));
        assert!(d.contains("+   \"b\": 2,"));
        assert!(d.contains("+   \"c\": 3"));
        assert_eq!(line_diff(a, a), "");
    }

    #[test]
    fn claude_code_line_and_path_choice() {
        assert_eq!(claude_code_command(EXE, None), format!("claude mcp add --scope user lens-ui -- \"{}\" --mcp-stdio", EXE));
        let c = vec![PathBuf::from("/msix/c.json"), PathBuf::from("/roaming/c.json")];
        assert_eq!(pick_config_path(&c, &|p: &Path| p.ends_with("roaming/c.json")), Some(PathBuf::from("/roaming/c.json")));
        assert_eq!(pick_config_path(&c, &|_| false), Some(PathBuf::from("/msix/c.json")));
    }

    #[test]
    fn remove_lens_from_file_keeps_other_servers_and_backs_up() {
        let dir = std::env::temp_dir().join(format!("lens-claude-cfg-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("claude_desktop_config.json");
        let installed = merge_lens_server("{\n  \"mcpServers\": {\n    \"git\": {\"command\": \"uvx\"}\n  }\n}\n", EXE, None).unwrap().unwrap();
        std::fs::write(&path, &installed).unwrap();

        let backup = remove_lens_from(&path).unwrap().expect("Lens was in the file");
        let after: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        assert!(after["mcpServers"].get(SERVER_NAME).is_none());
        assert_eq!(after["mcpServers"]["git"]["command"], "uvx");
        assert_eq!(std::fs::read_to_string(&backup).unwrap(), installed);
        // Second run: nothing to do, nothing written.
        assert_eq!(remove_lens_from(&path).unwrap(), None);
        // Missing file: nothing to do.
        assert_eq!(remove_lens_from(&dir.join("nope.json")).unwrap(), None);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
