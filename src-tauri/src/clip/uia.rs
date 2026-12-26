//! Windows: read the selected text of the focused element with UI Automation (TextPattern), the
//! foreground app, fullscreen state, and the opt-in Magic selection bar (a low-level mouse hook
//! that watches for the end of a drag/double/triple click, plus — only while the bar shows — the
//! keys, clicks and pointer moves that close it; no keys, no text and no positions are stored).
//!
//! Never uses the clipboard trick (no simulated Ctrl+C). Every read goes through
//! `selection_rules::may_read` first, and runs on a worker thread with a 150 ms timeout (the
//! selection bar waits once more, up to 250 ms (2.5 s until a first read has answered), for a read that ran out of time:
//! `bar::retry_after_timeout`). Classic Win32 Edit controls, which have no TextPattern, are read
//! with their own EM_GETSEL / WM_GETTEXT.

use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::mpsc;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

use windows::Win32::Foundation::{HWND, RECT};
use windows::Win32::Graphics::Gdi::{GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST};
use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED};
use windows::Win32::UI::Input::KeyboardAndMouse::GetDoubleClickTime;
use windows::Win32::System::Ole::SafeArrayDestroy;
use windows::Win32::UI::Accessibility::{
    CUIAutomation, IUIAutomation, IUIAutomationElement, IUIAutomationTextPattern, IUIAutomationTextRange, IUIAutomationValuePattern, UIA_TextEditPatternId,
    UIA_TextPatternId, UIA_ValuePatternId,
};
use windows::Win32::UI::WindowsAndMessaging::{
    GetDesktopWindow, GetForegroundWindow, GetShellWindow, GetWindowRect, GetWindowTextW, GetWindowThreadProcessId, WM_KEYDOWN,
    WM_LBUTTONDOWN, WM_LBUTTONUP, WM_MBUTTONDOWN, WM_MOUSEHWHEEL, WM_MOUSEMOVE, WM_MOUSEWHEEL, WM_RBUTTONDOWN, WM_SYSKEYDOWN,
};

use super::appctx::categorize;
use super::bar;
use super::selection_rules::{clean_selection, may_read, Candidate, Refusal, SelectionPolicy, Trigger};

pub const READ_TIMEOUT: Duration = Duration::from_millis(150);

#[derive(Debug, Clone, Default, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ForegroundInfo {
    pub hwnd: isize,
    pub pid: u32,
    pub process: String,
    pub title: String,
    pub category: String,
    pub fullscreen: bool,
}

fn process_path(pid: u32) -> Option<String> {
    use windows::core::PWSTR;
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
    };
    if pid == 0 {
        return None;
    }
    unsafe {
        let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
        let mut buf = [0u16; 520];
        let mut len = buf.len() as u32;
        let ok = QueryFullProcessImageNameW(handle, PROCESS_NAME_WIN32, PWSTR(buf.as_mut_ptr()), &mut len).is_ok();
        let _ = CloseHandle(handle);
        ok.then(|| String::from_utf16_lossy(&buf[..len as usize]))
    }
}

/// A full-screen app (a game, video, a slideshow) on its monitor: it covers the whole monitor and
/// is neither maximised nor titled (`selection_rules::covers_monitor_as_fullscreen`); never the
/// desktop or shell. The other full-screen checks (input.rs, win_altdrag.rs) skip maximised
/// windows the same way.
pub fn is_fullscreen(hwnd: HWND) -> bool {
    use windows::Win32::UI::WindowsAndMessaging::{GetWindowLongW, IsZoomed, GWL_STYLE, WS_CAPTION};
    unsafe {
        if hwnd.0.is_null() || hwnd == GetDesktopWindow() || hwnd == GetShellWindow() {
            return false;
        }
        let mut r = RECT::default();
        if GetWindowRect(hwnd, &mut r).is_err() {
            return false;
        }
        let mon = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
        let mut info = MONITORINFO { cbSize: std::mem::size_of::<MONITORINFO>() as u32, ..Default::default() };
        if !GetMonitorInfoW(mon, &mut info).as_bool() {
            return false;
        }
        let m = info.rcMonitor;
        let style = GetWindowLongW(hwnd, GWL_STYLE) as u32;
        let captioned = style & WS_CAPTION.0 == WS_CAPTION.0;
        super::selection_rules::covers_monitor_as_fullscreen((r.left, r.top, r.right, r.bottom), (m.left, m.top, m.right, m.bottom), IsZoomed(hwnd).as_bool(), captioned)
    }
}

fn info_for(hwnd: HWND) -> ForegroundInfo {
    let mut pid = 0u32;
    unsafe { GetWindowThreadProcessId(hwnd, Some(&mut pid)) };
    let mut title = [0u16; 256];
    let n = unsafe { GetWindowTextW(hwnd, &mut title) }.max(0) as usize;
    let process = process_path(pid).unwrap_or_default();
    ForegroundInfo {
        hwnd: hwnd.0 as isize,
        pid,
        category: serde_json::to_value(categorize(&process)).ok().and_then(|v| v.as_str().map(str::to_string)).unwrap_or_default(),
        process,
        title: String::from_utf16_lossy(&title[..n]),
        fullscreen: is_fullscreen(hwnd),
    }
}

static LAST_FOREGROUND: OnceLock<Mutex<Option<ForegroundInfo>>> = OnceLock::new();

/// Remembers the app in front, unless it is Lens. Call when Command/Mini opens (hotkey handler).
pub fn remember_foreground() {
    let hwnd = unsafe { GetForegroundWindow() };
    let info = info_for(hwnd);
    if info.pid != 0 && info.pid != std::process::id() {
        if let Ok(mut l) = LAST_FOREGROUND.get_or_init(Default::default).lock() {
            *l = Some(info);
        }
    }
}

/// The app the user is working in: the foreground window, or the last one before Lens took focus.
pub fn foreground() -> Option<ForegroundInfo> {
    let hwnd = unsafe { GetForegroundWindow() };
    let info = info_for(hwnd);
    if info.pid != 0 && info.pid != std::process::id() {
        return Some(info);
    }
    LAST_FOREGROUND.get_or_init(Default::default).lock().ok().and_then(|l| l.clone())
}

/// The app window the person is working in, for Lens Magic: the foreground window when it isn't
/// Lens, otherwise the topmost visible, uncloaked, titled top-level window that isn't Lens's own or
/// a tool window (clicking the Top Bar can make Lens the foreground before the flyout asks).
pub fn front_app_window() -> Option<ForegroundInfo> {
    use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED};
    use windows::Win32::UI::WindowsAndMessaging::{
        GetTopWindow, GetWindow, GetWindowLongW, IsIconic, IsWindowVisible, GWL_EXSTYLE, GW_HWNDNEXT, WS_EX_TOOLWINDOW,
    };
    let own = std::process::id();
    let fg = info_for(unsafe { GetForegroundWindow() });
    if fg.pid != 0 && fg.pid != own && !fg.title.is_empty() {
        return Some(fg);
    }
    unsafe {
        let mut h = GetTopWindow(None).unwrap_or_default();
        let mut steps = 0;
        while !h.0.is_null() && steps < 400 {
            steps += 1;
            let visible = IsWindowVisible(h).as_bool() && !IsIconic(h).as_bool();
            let tool = (GetWindowLongW(h, GWL_EXSTYLE) as u32) & WS_EX_TOOLWINDOW.0 != 0;
            let mut cloaked = 0u32;
            let _ = DwmGetWindowAttribute(h, DWMWA_CLOAKED, &mut cloaked as *mut u32 as *mut _, 4);
            if visible && !tool && cloaked == 0 && h != GetShellWindow() && h != GetDesktopWindow() {
                let info = info_for(h);
                if info.pid != 0 && info.pid != own && !info.title.is_empty() {
                    return Some(info);
                }
            }
            h = GetWindow(h, GW_HWNDNEXT).unwrap_or_default();
        }
    }
    foreground()
}

/// What one read found: the text, the app, and what the bar needs to know about the element
/// (editable or not, where the selection's lines are). No clipboard is involved.
#[derive(Debug, Clone, Default)]
pub struct SelectionFacts {
    pub text: String,
    pub fg: ForegroundInfo,
    /// The selection's first and last line rectangles (physical px), when UIA reports them.
    pub lines: Option<(bar::Rect, bar::Rect)>,
    /// All of them, as reported (`bar::made_by` decides whether this gesture made the selection).
    pub rects: Vec<bar::Rect>,
    pub value_writable: bool,
    pub text_edit: bool,
    /// The window that was in front when the selection was read (it owns the selection).
    pub owner: isize,
}

/// Reads the focused element's selection. Policy is checked against the element *before* any
/// text is requested; the whole read is bounded by [`READ_TIMEOUT`].
pub fn read_selection(policy: &SelectionPolicy, excluded: &[String], trigger: Trigger) -> Result<(String, ForegroundInfo), Refusal> {
    read_facts(policy, excluded, trigger, (0, 0)).map(|f| (f.text, f.fg))
}

/// [`read_selection`] plus the element facts the selection bar uses. `release` is where the mouse
/// was let go (used to reject implausible selection rectangles).
pub fn read_facts(policy: &SelectionPolicy, excluded: &[String], trigger: Trigger, release: (i32, i32)) -> Result<SelectionFacts, Refusal> {
    let fg = foreground().unwrap_or_default();
    let (tx, rx) = mpsc::channel();
    let job = ReadJob { policy: policy.clone(), excluded: excluded.to_vec(), trigger, fg: fg.clone(), release, reply: tx };
    // The warm reader keeps one UI Automation client (creating it costs more than the whole
    // budget on a cold PC). If it is busy with a read that hangs, a fresh thread does this one.
    let job = match reader().try_lock().ok().and_then(|r| r.clone()) {
        Some(r) if !READER_BUSY.load(Ordering::SeqCst) => match r.send(job) {
            Ok(()) => None,
            Err(mpsc::SendError(j)) => Some(j),
        },
        _ => Some(job),
    };
    if let Some(j) = job {
        crate::failsafe::thread::spawn(move || {
            let _ = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
            let created: windows::core::Result<IUIAutomation> = unsafe { CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER) };
            let r = created
                .map_err(|_| Refusal::NoTextPattern)
                .and_then(|auto| unsafe { read_on_this_thread(&auto, &j.policy, &j.excluded, j.trigger, &j.fg, j.release) });
            let _ = j.reply.send(r);
        });
    }
    let bubble = trigger == Trigger::Bubble;
    let mut answer = rx.recv_timeout(READ_TIMEOUT);
    // A cold UI Automation read is slow, not lost: the bar waits once more, briefly, for the same
    // read (`bar::retry_after_timeout`). No second read, no new thread; success costs nothing.
    if let Err(e) = &answer {
        let disconnected = matches!(e, mpsc::RecvTimeoutError::Disconnected);
        if let Some(ms) = bar::retry_after_timeout(bubble, 1, disconnected, READ_WARM.load(Ordering::SeqCst)) {
            eprintln!(
                "[Lens UI] selection bar: the selection read took longer than {} ms (cold UI Automation?); retrying once for up to {ms} ms",
                READ_TIMEOUT.as_millis()
            );
            let started = Instant::now();
            answer = rx.recv_timeout(Duration::from_millis(ms));
            if answer.is_ok() {
                eprintln!("[Lens UI] selection bar: the retry got an answer after {} ms more", started.elapsed().as_millis());
            }
        }
    }
    if answer.is_ok() {
        READ_WARM.store(true, Ordering::SeqCst);
    }
    match answer {
        Ok(Ok(mut f)) => {
            f.fg = fg;
            Ok(f)
        }
        Ok(Err(e)) => Err(e),
        Err(e) => {
            if bubble {
                let why = match e {
                    mpsc::RecvTimeoutError::Timeout => "ran out of time after its one retry",
                    mpsc::RecvTimeoutError::Disconnected => "ended without an answer",
                };
                eprintln!("[Lens UI] selection bar: the selection read {why}; giving up");
            }
            Err(Refusal::NoTextPattern)
        }
    }
}

struct ReadJob {
    policy: SelectionPolicy,
    excluded: Vec<String>,
    trigger: Trigger,
    fg: ForegroundInfo,
    release: (i32, i32),
    reply: mpsc::Sender<Result<SelectionFacts, Refusal>>,
}

static READER_BUSY: AtomicBool = AtomicBool::new(false);
/// A read has answered in time (or within its retry) since Lens started: UI Automation is warm.
static READ_WARM: AtomicBool = AtomicBool::new(false);

/// The warm reader thread (started on first use, and by the bar when it turns on).
fn reader() -> &'static Mutex<Option<mpsc::Sender<ReadJob>>> {
    static R: OnceLock<Mutex<Option<mpsc::Sender<ReadJob>>>> = OnceLock::new();
    R.get_or_init(|| {
        let (tx, rx) = mpsc::channel::<ReadJob>();
        let ok = std::thread::Builder::new()
            .name("lens-uia-reader".into())
            .spawn(move || {
                let _ = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
                let auto: Option<IUIAutomation> = unsafe { CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER) }.ok();
                while let Ok(j) = rx.recv() {
                    READER_BUSY.store(true, Ordering::SeqCst);
                    let r = match &auto {
                        Some(a) => unsafe { read_on_this_thread(a, &j.policy, &j.excluded, j.trigger, &j.fg, j.release) },
                        None => Err(Refusal::NoTextPattern),
                    };
                    READER_BUSY.store(false, Ordering::SeqCst);
                    let _ = j.reply.send(r);
                }
            })
            .is_ok();
        Mutex::new(ok.then_some(tx))
    })
}

/// Starts the warm reader ahead of the first selection.
pub fn warm_reader() {
    let _ = reader();
}

/// The selection's line rectangles: a SAFEARRAY of doubles, four per line (x, y, w, h).
unsafe fn line_rects(range: &IUIAutomationTextRange) -> Vec<bar::Rect> {
    let Ok(psa) = range.GetBoundingRectangles() else { return Vec::new() };
    if psa.is_null() {
        return Vec::new();
    }
    let mut out = Vec::new();
    let sa = &*psa;
    if sa.cDims == 1 && sa.cbElements as usize == std::mem::size_of::<f64>() && !sa.pvData.is_null() {
        let n = (sa.rgsabound[0].cElements as usize).min(4 * 64);
        let data = std::slice::from_raw_parts(sa.pvData as *const f64, n);
        for c in data.chunks_exact(4) {
            if c.iter().all(|v| v.is_finite()) {
                out.push(bar::Rect::new(c[0].round() as i32, c[1].round() as i32, c[2].round() as i32, c[3].round() as i32));
            }
        }
    }
    let _ = SafeArrayDestroy(psa);
    out
}

unsafe fn read_on_this_thread(auto: &IUIAutomation, policy: &SelectionPolicy, excluded: &[String], trigger: Trigger, fg: &ForegroundInfo, release: (i32, i32)) -> Result<SelectionFacts, Refusal> {
    let bubble = trigger == Trigger::Bubble;
    let el = auto.GetFocusedElement().map_err(|_| {
        if bubble {
            eprintln!("[Lens UI] selection bar: no focused element");
        }
        Refusal::NoTextPattern
    })?;
    let pid = el.CurrentProcessId().unwrap_or(0) as u32;
    let process = if pid == fg.pid { fg.process.clone() } else { process_path(pid).unwrap_or_default() };
    let pattern: Option<IUIAutomationTextPattern> = el.GetCurrentPatternAs::<IUIAutomationTextPattern>(UIA_TextPatternId).ok();
    // A classic Win32 Edit control (Notepad before Windows 11, many dialogs) has no TextPattern;
    // its selection is read with the control's own messages instead (still never the clipboard).
    let edit = if pattern.is_none() { win32_edit(&el) } else { None };
    // Web pages (Chrome, Edge, Lens Browser tabs, Electron apps) keep focus on whatever was
    // clicked last, often a group with no TextPattern, while the pattern that knows the selection
    // is on the document above it. So the same program's elements above the focused one, and the
    // one under the pointer, are asked too. Finding them reads no text. They are looked for
    // here only when the focused element has no pattern of its own (the policy below needs to
    // know whether anything can be read); otherwise only if its selection turns out empty.
    let lone = pattern.is_none() && edit.is_none();
    let mut above = if lone { patterns_above(auto, &el, pid) } else { Vec::new() };
    let mut looked_at_point = false;
    if lone && above.is_empty() && bubble {
        above = patterns_at(auto, release, pid);
        looked_at_point = true;
    }
    let candidate = Candidate {
        inaccessible: pid != 0 && process.is_empty(),
        game: crate::win_rules::is_anti_cheat_process(&process) || crate::input::paused(),
        process,
        is_password: el.CurrentIsPassword().map(|b| b.as_bool()).unwrap_or(true),
        fullscreen: fg.fullscreen,
        has_text_pattern: pattern.is_some() || edit.is_some() || !above.is_empty(),
        own_process: pid == std::process::id(),
    };
    if bubble && !candidate.has_text_pattern {
        let ct = el.CurrentControlType().map(|c| c.0).unwrap_or(0);
        let class = el.CurrentClassName().map(|c| c.to_string()).unwrap_or_default();
        eprintln!("[Lens UI] selection bar: the focused element has no TextPattern (control type {ct}, class {class:?})");
    }
    may_read(&candidate, policy, excluded, trigger)?;
    if let (None, Some(h)) = (&pattern, edit) {
        let (text, rects, read_only) = read_win32_edit(h, policy.max_chars).ok_or_else(|| {
            if bubble {
                eprintln!("[Lens UI] selection bar: the Edit control had no selection");
            }
            Refusal::NoTextPattern
        })?;
        return Ok(SelectionFacts {
            text,
            fg: ForegroundInfo::default(),
            lines: bar::usable_lines(&rects, release),
            rects,
            value_writable: !read_only,
            text_edit: false,
            owner: fg.hwnd,
        });
    }
    // The focused element first; then, only if it has no selection to give, the ones above it.
    let mut tried = 0usize;
    let mut found: Option<(String, Vec<bar::Rect>)> = None;
    for step in 0..3 {
        // 0: the focused element (and anything already found above it); 1: the elements above
        // it, if they weren't looked for yet; 2: the element under the pointer and those above it.
        let batch: Vec<IUIAutomationTextPattern> = match step {
            0 => pattern.iter().cloned().chain(above.drain(..)).collect(),
            1 if !lone => patterns_above(auto, &el, pid),
            2 if bubble && !looked_at_point => patterns_at(auto, release, pid),
            _ => Vec::new(),
        };
        for p in &batch {
            tried += 1;
            if let Some(hit) = selection_of(p, policy.max_chars, bubble) {
                found = Some(hit);
                break;
            }
        }
        if found.is_some() {
            break;
        }
    }
    let (text, rects) = found.ok_or_else(|| {
        if bubble {
            eprintln!("[Lens UI] selection bar: the selection was empty ({tried} element(s) asked)");
        }
        Refusal::NoTextPattern
    })?;
    if bubble && tried > 1 {
        eprintln!("[Lens UI] selection bar: the selection came from the {tried}. element asked (above the focused one, or under the pointer)");
    }
    let value_writable = el
        .GetCurrentPatternAs::<IUIAutomationValuePattern>(UIA_ValuePatternId)
        .ok()
        .and_then(|v| v.CurrentIsReadOnly().ok())
        .map(|ro| !ro.as_bool())
        .unwrap_or(false);
    let text_edit = el.GetCurrentPattern(UIA_TextEditPatternId).is_ok();
    Ok(SelectionFacts {
        text,
        fg: ForegroundInfo::default(),
        lines: bar::usable_lines(&rects, release),
        rects,
        value_writable,
        text_edit,
        owner: fg.hwnd,
    })
}

/// How far above the focused element (and the one under the pointer) a TextPattern is looked for.
const ABOVE_LEVELS: usize = 10;

/// One TextPattern's selection: its text (cleaned, capped) and line rectangles. `None` when it
/// has nothing selected.
unsafe fn selection_of(pattern: &IUIAutomationTextPattern, max_chars: usize, want_rects: bool) -> Option<(String, Vec<bar::Rect>)> {
    let ranges = pattern.GetSelection().ok()?;
    let n = ranges.Length().unwrap_or(0).min(16);
    let mut out = String::new();
    let mut rects = Vec::new();
    for i in 0..n {
        if let Ok(range) = ranges.GetElement(i) {
            if let Ok(text) = range.GetText(max_chars as i32) {
                if !out.is_empty() {
                    out.push('\n');
                }
                out.push_str(&text.to_string());
            }
            if want_rects {
                rects.extend(line_rects(&range));
            }
        }
    }
    clean_selection(&out, max_chars).map(|t| (t, rects))
}

/// The TextPatterns of the elements above `el`, nearest first, staying inside the program `pid`
/// (so a page inside a host window never reaches the host, and a Lens Browser tab never reaches
/// Lens's own window). Reads no text.
unsafe fn patterns_above(auto: &IUIAutomation, el: &IUIAutomationElement, pid: u32) -> Vec<IUIAutomationTextPattern> {
    let mut out = Vec::new();
    let Ok(walker) = auto.ControlViewWalker() else { return out };
    let mut node = el.clone();
    for _ in 0..ABOVE_LEVELS {
        let Ok(parent) = walker.GetParentElement(&node) else { break };
        if pid == 0 || parent.CurrentProcessId().unwrap_or(0) as u32 != pid {
            break;
        }
        if let Ok(p) = parent.GetCurrentPatternAs::<IUIAutomationTextPattern>(UIA_TextPatternId) {
            out.push(p);
        }
        node = parent;
    }
    out
}

/// The same for the element under the point where the mouse was let go, when it belongs to the
/// program that has the focus. Covers pages whose focus sits somewhere unrelated to the selection.
unsafe fn patterns_at(auto: &IUIAutomation, at: (i32, i32), pid: u32) -> Vec<IUIAutomationTextPattern> {
    let Ok(el) = auto.ElementFromPoint(windows::Win32::Foundation::POINT { x: at.0, y: at.1 }) else { return Vec::new() };
    if pid == 0 || el.CurrentProcessId().unwrap_or(0) as u32 != pid || el.CurrentIsPassword().map(|b| b.as_bool()).unwrap_or(true) {
        return Vec::new();
    }
    let mut out: Vec<IUIAutomationTextPattern> = el.GetCurrentPatternAs::<IUIAutomationTextPattern>(UIA_TextPatternId).ok().into_iter().collect();
    out.extend(patterns_above(auto, &el, pid));
    out
}

/// The focused element's window when it is a classic Win32 "Edit" control (not a password box).
unsafe fn win32_edit(el: &windows::Win32::UI::Accessibility::IUIAutomationElement) -> Option<HWND> {
    use windows::Win32::UI::WindowsAndMessaging::{GetClassNameW, GetWindowLongW, GWL_STYLE};
    let h = el.CurrentNativeWindowHandle().ok()?;
    if h.0.is_null() {
        return None;
    }
    let mut buf = [0u16; 32];
    let n = GetClassNameW(h, &mut buf).max(0) as usize;
    let class = String::from_utf16_lossy(&buf[..n]);
    const ES_PASSWORD: i32 = 0x20;
    (class.eq_ignore_ascii_case("Edit") && GetWindowLongW(h, GWL_STYLE) & ES_PASSWORD == 0).then_some(h)
}

/// Reads an Edit control's selection with its own messages (`EM_GETSEL`, `WM_GETTEXT`,
/// `EM_POSFROMCHAR`), each bounded by a short timeout. Returns the text, the first and last
/// line rectangles, and whether the control is read-only.
unsafe fn read_win32_edit(h: HWND, max_chars: usize) -> Option<(String, Vec<bar::Rect>, bool)> {
    use windows::Win32::Foundation::{LPARAM, POINT, WPARAM};
    use windows::Win32::Graphics::Gdi::ClientToScreen;
    use windows::Win32::UI::HiDpi::GetDpiForWindow;
    use windows::Win32::UI::WindowsAndMessaging::{GetWindowLongW, SendMessageTimeoutW, GWL_STYLE, SMTO_ABORTIFHUNG, SMTO_BLOCK};
    const EM_GETSEL: u32 = 0x00B0;
    const EM_POSFROMCHAR: u32 = 0x00D6;
    const WM_GETTEXT: u32 = 0x000D;
    const ES_READONLY: i32 = 0x0800;
    let send = |msg: u32, w: usize, l: isize| -> Option<usize> {
        let mut out = 0usize;
        let ok = SendMessageTimeoutW(h, msg, WPARAM(w), LPARAM(l), SMTO_ABORTIFHUNG | SMTO_BLOCK, 80, Some(&mut out as *mut usize));
        (ok.0 != 0).then_some(out)
    };
    let sel = send(EM_GETSEL, 0, 0)?;
    let (start, end) = (sel & 0xFFFF, (sel >> 16) & 0xFFFF);
    if end <= start {
        return None;
    }
    let mut buf = vec![0u16; end + 1];
    let got = send(WM_GETTEXT, buf.len(), buf.as_mut_ptr() as isize)?;
    let got = got.min(end);
    if got <= start {
        return None;
    }
    let text = clean_selection(&String::from_utf16_lossy(&buf[start..got]), max_chars)?;
    let line_h = (18 * GetDpiForWindow(h).max(96) / 96) as i32;
    let at = |i: usize| -> Option<bar::Rect> {
        let p = send(EM_POSFROMCHAR, i, 0)?;
        let mut pt = POINT { x: (p & 0xFFFF) as u16 as i16 as i32, y: ((p >> 16) & 0xFFFF) as u16 as i16 as i32 };
        let _ = ClientToScreen(h, &mut pt);
        Some(bar::Rect::new(pt.x, pt.y, 2, line_h))
    };
    let mut rects = Vec::new();
    if let (Some(a), Some(b)) = (at(start), at(end.saturating_sub(1))) {
        let last = bar::Rect::new(b.x, b.y, 12, line_h);
        rects.push(bar::Rect::new(a.x, a.y, 2, line_h));
        rects.push(last);
    }
    let read_only = GetWindowLongW(h, GWL_STYLE) & ES_READONLY != 0;
    Some((text, rects, read_only))
}

// ── the Magic selection bar (formerly the selection bubble) ─────────────────────────────────────
//
// The mouse hook (input service) notices "a selection just ended" and hands it to a worker that
// waits the configured delay, reads the selection through the rules above and reports it. While
// the bar shows, the same hook (and a keyboard claim) watch for what closes it (`bar::hide_for`):
// handlers only copy numbers and post to a channel; all window work happens on Lens's threads.

/// What the worker found, for the commands layer to show the bar.
#[derive(Debug, Clone)]
pub struct BarFound {
    pub down: (i32, i32),
    pub release: (i32, i32),
    /// [`moved_on`] when the mouse was let go.
    pub token: u64,
    pub facts: SelectionFacts,
    pub at: Instant,
}

/// Options the hook and worker read (set from `selectionBar` in the settings).
#[derive(Debug, Clone, Copy)]
pub struct BarOptions {
    pub triggers: bar::Triggers,
    pub magic_mouse: bar::MagicMouse,
    pub delay_ms: u32,
    pub min_chars: u32,
}

impl Default for BarOptions {
    fn default() -> Self {
        Self { triggers: bar::Triggers::default(), magic_mouse: bar::MagicMouse::default(), delay_ms: 120, min_chars: 2 }
    }
}

type FoundFn = Box<dyn Fn(BarFound) + Send + Sync>;
type HideFn = Box<dyn Fn(bar::Hide, u64) + Send + Sync>;
type PointerFn = Box<dyn Fn(bool, bool) + Send + Sync>;

/// What the hook tells the bar's own thread (all window work happens there).
#[derive(Debug, Clone, Copy)]
enum Msg {
    /// Close offer `.1`.
    Hide(bar::Hide, u64),
    /// The pointer crossed the pill's edge or the "near" line.
    Pointer { over: bool, near: bool },
}

static RUNNING: AtomicBool = AtomicBool::new(false);
/// The bar is on screen (the hook checks this before touching anything else).
static VISIBLE: AtomicBool = AtomicBool::new(false);
static ON_FOUND: OnceLock<FoundFn> = OnceLock::new();
static ON_HIDE: OnceLock<HideFn> = OnceLock::new();
static OPTIONS: OnceLock<Mutex<BarOptions>> = OnceLock::new();
static GESTURE: OnceLock<Mutex<GestureTrack>> = OnceLock::new();
static ON_POINTER: OnceLock<PointerFn> = OnceLock::new();
static WORK: OnceLock<Mutex<Option<mpsc::Sender<(bar::Gesture, u64)>>>> = OnceLock::new();
static MSGS: OnceLock<Mutex<Option<mpsc::Sender<Msg>>>> = OnceLock::new();
/// Counts what a person does after a selection (a press, a scroll, a key, anywhere but on the bar).
/// A selection carries the count it was made at; once it differs, that bar is out of date and must
/// not appear, however late its read or its page answers.
static MOVED_ON: AtomicU64 = AtomicU64::new(0);
/// A found selection's bar is on its way (`now_ms`, 0 = none): keys count as moving on too.
static PENDING_SINCE: AtomicU64 = AtomicU64::new(0);
static LIVE: OnceLock<Mutex<Option<bar::Live>>> = OnceLock::new();
/// The last selection's text, kept in the backend until an action takes it (expires after 60 s).
static PENDING_TEXT: OnceLock<Mutex<Option<(String, ForegroundInfo, Instant)>>> = OnceLock::new();
static CLOCK: OnceLock<Instant> = OnceLock::new();

/// Milliseconds on one monotonic clock (the hide rules compare these).
pub fn now_ms() -> u64 {
    CLOCK.get_or_init(Instant::now).elapsed().as_millis() as u64
}

#[derive(Default)]
struct GestureTrack {
    down: (i32, i32),
    down_at: Option<Instant>,
    first_move: Option<Instant>,
    clicks: u32,
    last_up: Option<(Instant, (i32, i32))>,
}

pub fn set_on_found(f: impl Fn(BarFound) + Send + Sync + 'static) {
    let _ = ON_FOUND.set(Box::new(f));
}

pub fn set_on_hide(f: impl Fn(bar::Hide, u64) + Send + Sync + 'static) {
    let _ = ON_HIDE.set(Box::new(f));
}

/// `f(over, near)`: the pointer moved onto or off the pill, or in or out of reach.
pub fn set_on_pointer(f: impl Fn(bool, bool) + Send + Sync + 'static) {
    let _ = ON_POINTER.set(Box::new(f));
}

/// The current count of [`MOVED_ON`]; equal to a selection's token while it is still wanted.
pub fn moved_on() -> u64 {
    MOVED_ON.load(Ordering::SeqCst)
}

fn note_moved_on() {
    MOVED_ON.fetch_add(1, Ordering::SeqCst);
}

pub fn pointer() -> Option<(i32, i32)> {
    let mut p = windows::Win32::Foundation::POINT::default();
    // SAFETY: `p` is a valid out pointer for the length of the call.
    unsafe { windows::Win32::UI::WindowsAndMessaging::GetCursorPos(&mut p) }.ok().map(|_| (p.x, p.y))
}

pub fn set_options(o: BarOptions) {
    if let Ok(mut g) = OPTIONS.get_or_init(Default::default).lock() {
        *g = o;
    }
}

fn options() -> BarOptions {
    OPTIONS.get_or_init(Default::default).try_lock().map(|g| *g).unwrap_or_default()
}

/// Keeps the text of a selection for the actions (replaces any older one).
pub fn set_pending(text: String, fg: ForegroundInfo) {
    if let Ok(mut p) = PENDING_TEXT.get_or_init(Default::default).lock() {
        *p = Some((text, fg, Instant::now()));
    }
}

/// Takes the selection the bar found (once).
pub fn take_pending() -> Option<(String, ForegroundInfo)> {
    let mut p = PENDING_TEXT.get_or_init(Default::default).lock().ok()?;
    match p.take() {
        Some((t, fg, at)) if at.elapsed() < Duration::from_secs(60) => Some((t, fg)),
        _ => None,
    }
}

/// Looks at the selection the bar found without taking it (Copy's fallback, Replace).
pub fn peek_pending() -> Option<(String, ForegroundInfo)> {
    let p = PENDING_TEXT.get_or_init(Default::default).lock().ok()?;
    match p.as_ref() {
        Some((t, fg, at)) if at.elapsed() < Duration::from_secs(60) => Some((t.clone(), fg.clone())),
        _ => None,
    }
}

/// A selection was found and its page is laying out: listen for keys from now, not from when the
/// bar is on screen.
fn bar_pending() {
    PENDING_SINCE.store(now_ms().max(1), Ordering::SeqCst);
    crate::input::claim_keyboard(crate::input::Feature::ClipBubble);
}

/// The bar that was on its way won't be shown.
pub fn bar_dropped() {
    if PENDING_SINCE.swap(0, Ordering::SeqCst) != 0 && !bar_visible() {
        crate::input::release_keyboard(crate::input::Feature::ClipBubble);
    }
}

/// The bar is now on screen at `live.rect`: the hook starts watching what closes it.
pub fn bar_shown(live: bar::Live) {
    let (seq, token) = (live.seq, live.token);
    if let Ok(mut l) = LIVE.get_or_init(Default::default).lock() {
        *l = Some(live);
    }
    VISIBLE.store(true, Ordering::SeqCst);
    PENDING_SINCE.store(0, Ordering::SeqCst);
    crate::input::claim_keyboard(crate::input::Feature::ClipBubble);
    // Something happened between the last check and the line above, when the hook had no bar to
    // judge yet.
    if moved_on() != token {
        post(Msg::Hide(bar::Hide::ClickElsewhere, seq));
    }
}

/// More opened or closed: same bar, new size.
pub fn bar_resized(rect: bar::Rect) {
    if let Ok(mut l) = LIVE.get_or_init(Default::default).lock() {
        if let Some(l) = l.as_mut() {
            l.rect = rect;
        }
    }
    if let Some((x, y)) = pointer() {
        track_pointer((x, y));
    }
}

/// The bar went away (for any reason).
pub fn bar_hidden() {
    VISIBLE.store(false, Ordering::SeqCst);
    PENDING_SINCE.store(0, Ordering::SeqCst);
    if let Ok(mut l) = LIVE.get_or_init(Default::default).lock() {
        *l = None;
    }
    crate::input::release_keyboard(crate::input::Feature::ClipBubble);
}

pub fn bar_visible() -> bool {
    VISIBLE.load(Ordering::SeqCst)
}

/// Marks keys and clicks Lens sends itself (SendInput `dwExtraInfo`), as in `win_keyhook`.
pub const LENS_EXTRA_INFO: usize = 0x4C45_4E53;

/// Hands a message to the bar's thread. Never blocks (hook handlers call it).
fn post(m: Msg) {
    if let Some(tx) = MSGS.get_or_init(Default::default).try_lock().ok().and_then(|t| t.clone()) {
        let _ = tx.send(m);
    }
}

/// Called from a hook handler: decide and, when the bar should go, post it to the bar's thread.
/// Never blocks.
fn judge(input: bar::Input) -> Option<bar::Hide> {
    let (hide, seq) = decide(input)?;
    post(Msg::Hide(hide, seq));
    Some(hide)
}

/// The decision itself: when the bar should go, it stops being live at once (so one gesture
/// can't close it twice).
fn decide(input: bar::Input) -> Option<(bar::Hide, u64)> {
    if !VISIBLE.load(Ordering::Relaxed) {
        return None;
    }
    if let bar::Input::Move { x, y } = input {
        track_pointer((x, y));
    }
    let mut guard = LIVE.get_or_init(Default::default).try_lock().ok()?;
    let live = guard.as_mut()?;
    let hide = bar::hide_for(live, input)?;
    let seq = live.seq;
    *guard = None;
    VISIBLE.store(false, Ordering::Relaxed);
    Some((hide, seq))
}

/// Keeps the live bar's idea of the pointer current, and says so when it crosses an edge.
fn track_pointer(p: (i32, i32)) {
    let Ok(mut guard) = LIVE.get_or_init(Default::default).try_lock() else { return };
    let Some(live) = guard.as_mut() else { return };
    if bar::keeps_alive(live, p) {
        live.hover_ms = now_ms();
    } else if !live.wandered {
        // Moving on starts the auto-hide count from now, not from when the bar showed.
        live.hover_ms = now_ms();
        live.wandered = true;
    }
    let (over, near) = (live.rect.contains(p), bar::is_near(live, p));
    if (over, near) != (live.over, live.near) {
        live.over = over;
        live.near = near;
        post(Msg::Pointer { over, near });
    }
}

/// Is this point on the bar? (False when it isn't showing.)
fn on_bar(p: (i32, i32)) -> bool {
    VISIBLE.load(Ordering::Relaxed)
        && LIVE.get_or_init(Default::default).try_lock().ok().is_some_and(|l| l.as_ref().is_some_and(|l| l.rect.contains(p)))
}

fn modifier_held() -> bool {
    use windows::Win32::UI::Input::KeyboardAndMouse::GetAsyncKeyState;
    let held = |k: i32| unsafe { (GetAsyncKeyState(k) as u16 & 0x8000) != 0 };
    held(0x10) || held(0x11) || held(0x12) || held(0x5B) || held(0x5C)
}

fn held_mods() -> u8 {
    use windows::Win32::UI::Input::KeyboardAndMouse::GetAsyncKeyState;
    let held = |k: i32| unsafe { (GetAsyncKeyState(k) as u16 & 0x8000) != 0 };
    bar::mods(held(0x11), held(0x12), held(0x10), held(0x5B) || held(0x5C))
}

/// The mouse handler the input service dispatches to (`input.rs`, `MOUSE_TABLE`). It notices "a
/// selection just ended" and, while the bar shows, a click elsewhere, a scroll or the pointer
/// wandering off. It never swallows and never blocks.
pub fn input_mouse(e: &crate::input::MouseEvent) -> bool {
    let pt = (e.x, e.y);
    match e.msg {
        WM_MOUSEMOVE => {
            if let Ok(mut g) = GESTURE.get_or_init(Default::default).try_lock() {
                if g.down_at.is_some() && g.first_move.is_none() && ((pt.0 - g.down.0).abs() > 3 || (pt.1 - g.down.1).abs() > 3) {
                    g.first_move = Some(Instant::now());
                }
            }
            judge(bar::Input::Move { x: pt.0, y: pt.1 });
        }
        WM_MOUSEWHEEL | WM_MOUSEHWHEEL => {
            if !on_bar(pt) {
                note_moved_on();
            }
            judge(bar::Input::Wheel { x: pt.0, y: pt.1 });
        }
        WM_RBUTTONDOWN | WM_MBUTTONDOWN => {
            if !on_bar(pt) {
                note_moved_on();
            }
            judge(bar::Input::Press { x: pt.0, y: pt.1 });
        }
        WM_LBUTTONDOWN => {
            if on_bar(pt) {
                // Pressing the bar's own buttons (twice, quickly, on More) is not a selection.
                if let Ok(mut g) = GESTURE.get_or_init(Default::default).try_lock() {
                    *g = GestureTrack::default();
                }
                return false;
            }
            note_moved_on();
            judge(bar::Input::Press { x: pt.0, y: pt.1 });
            if let Ok(mut g) = GESTURE.get_or_init(Default::default).try_lock() {
                let dbl = unsafe { GetDoubleClickTime() };
                let (since, moved) = g
                    .last_up
                    .map(|(t, p)| (t.elapsed().as_millis().min(u32::MAX as u128) as u32, (p.0 - pt.0, p.1 - pt.1)))
                    .unwrap_or((u32::MAX, (0, 0)));
                g.clicks = bar::next_click_count(g.clicks, since, dbl, moved);
                g.down = pt;
                g.down_at = Some(Instant::now());
                g.first_move = None;
            }
        }
        WM_LBUTTONUP => {
            if let Ok(mut g) = GESTURE.get_or_init(Default::default).try_lock() {
                let Some(down_at) = g.down_at.take() else { return false };
                let gesture = bar::Gesture {
                    down: g.down,
                    up: pt,
                    held_ms: down_at.elapsed().as_millis().min(u32::MAX as u128) as u32,
                    clicks: g.clicks.max(1),
                    modifier_held: modifier_held(),
                    still_before_move_ms: g.first_move.map(|m| m.duration_since(down_at).as_millis() as u32).unwrap_or(0),
                };
                g.last_up = Some((Instant::now(), pt));
                let o = options();
                if bar::gesture_opens(&gesture, o.triggers, o.magic_mouse).is_ok() {
                    if let Some(tx) = WORK.get_or_init(Default::default).try_lock().ok().and_then(|w| w.clone()) {
                        let _ = tx.send((gesture, moved_on()));
                    }
                }
            }
        }
        _ => {}
    }
    false
}

/// The keyboard handler (claimed only while the bar shows). Esc is swallowed (it hides the bar);
/// any other key hides it and still reaches the app; modifiers and the bar's hotkeys don't.
pub fn input_key(e: &crate::input::KeyEvent) -> bool {
    if !e.down() || !(e.msg == WM_KEYDOWN || e.msg == WM_SYSKEYDOWN) {
        return false;
    }
    if !VISIBLE.load(Ordering::Relaxed) {
        // On its way: any real key means the person went on without it.
        if PENDING_SINCE.load(Ordering::Relaxed) != 0 && e.extra != LENS_EXTRA_INFO && !bar::is_modifier_key(e.vk) {
            note_moved_on();
        }
        return false;
    }
    let mods = if bar::is_modifier_key(e.vk) { 0 } else { held_mods() };
    matches!(judge(bar::Input::Key { vk: e.vk, mods, injected: e.extra == LENS_EXTRA_INFO }), Some(h) if h.consumes())
}

/// A page that hasn't answered by now never will: stop listening for keys on its behalf.
const PENDING_MAX_MS: u64 = 5000;

/// One selection read, reduced to what tells it from the next (the text only as a hash).
struct LastRead {
    text: u64,
    owner: isize,
    down: (i32, i32),
}

impl LastRead {
    fn of(f: &SelectionFacts, down: (i32, i32)) -> Self {
        use std::hash::{Hash, Hasher};
        let mut h = std::collections::hash_map::DefaultHasher::new();
        f.text.hash(&mut h);
        Self { text: h.finish(), owner: f.owner, down }
    }
}

fn scale_at(p: (i32, i32)) -> f64 {
    let ms = crate::win_monitors::list_monitors();
    let inside = |m: &&crate::win_monitors::MonitorInfo| p.0 >= m.x && p.0 < m.x + m.width as i32 && p.1 >= m.y && p.1 < m.y + m.height as i32;
    ms.iter().find(inside).or_else(|| ms.first()).map(|m| m.scale).unwrap_or(1.0)
}

/// The window in front, 0 while it is one of Lens's own (a click on the bar is not a change).
pub fn front_window() -> isize {
    let fg = unsafe { GetForegroundWindow() }.0 as isize;
    let mut pid = 0u32;
    if fg != 0 {
        unsafe { GetWindowThreadProcessId(HWND(fg as *mut _), Some(&mut pid)) };
    }
    if pid == std::process::id() { 0 } else { fg }
}

fn tick() -> Option<(bar::Hide, u64)> {
    if !VISIBLE.load(Ordering::Relaxed) {
        return None;
    }
    // A press or scroll the hook couldn't judge at the time (its lock was taken).
    let missed = LIVE.get_or_init(Default::default).lock().ok().and_then(|l| l.as_ref().filter(|l| l.token != moved_on()).map(|l| l.seq));
    if let Some(seq) = missed {
        return Some((bar::Hide::ClickElsewhere, seq));
    }
    decide(bar::Input::Foreground(front_window()))
        .or_else(|| pointer().and_then(|(x, y)| decide(bar::Input::Move { x, y })))
        .or_else(|| decide(bar::Input::Tick(now_ms())))
}

/// Starts the bar (idempotent): a worker, a hide thread and a mouse claim on the input service.
/// `policy` and `excluded` are read on each selection.
pub fn start_bubble(get_policy: impl Fn() -> (SelectionPolicy, Vec<String>) + Send + 'static) {
    if RUNNING.swap(true, Ordering::SeqCst) {
        return;
    }
    let (tx, rx) = mpsc::channel::<(bar::Gesture, u64)>();
    if let Ok(mut w) = WORK.get_or_init(Default::default).lock() {
        *w = Some(tx);
    }
    crate::failsafe::thread::spawn_marked(&RUNNING, move || {
        // The last selection read, to tell a new one from an old one that is still there.
        let mut last: Option<LastRead> = None;
        while let Ok((g, token)) = rx.recv() {
            // Let the app finish updating its selection. Anything the person does meanwhile (a
            // third click, typing, a scroll) ends this one; a newer gesture is next in the queue.
            let wait = bar::settle_ms(g.clicks, options().delay_ms, unsafe { GetDoubleClickTime() }, options().triggers.triple_click);
            let until = Instant::now() + Duration::from_millis(wait as u64);
            while Instant::now() < until && moved_on() == token {
                std::thread::sleep(until.saturating_duration_since(Instant::now()).min(Duration::from_millis(15)));
            }
            if !RUNNING.load(Ordering::SeqCst) {
                break;
            }
            if moved_on() != token {
                continue;
            }
            let (policy, excluded) = get_policy();
            // Diagnostics name the gesture and the refusal only; never the text.
            let facts = match read_facts(&policy, &excluded, Trigger::Bubble, g.up) {
                Ok(f) => f,
                Err(r) => {
                    eprintln!("[Lens UI] selection bar: not shown after a {}-click gesture ({r:?})", g.clicks);
                    continue;
                }
            };
            if !bar::long_enough(facts.text.chars().count(), options().min_chars) {
                eprintln!("[Lens UI] selection bar: not shown (selection shorter than the minimum)");
                continue;
            }
            let read = LastRead::of(&facts, g.down);
            let same = last.as_ref().is_some_and(|l| l.text == read.text && l.owner == read.owner);
            let again = last.as_ref().is_some_and(|l| (l.down.0 - g.down.0).abs() <= 24 && (l.down.1 - g.down.1).abs() <= 24);
            last = Some(read);
            if !bar::made_by(&facts.rects, &g, same, again, scale_at(g.up)) {
                eprintln!("[Lens UI] selection bar: not shown (this {}-click gesture didn't make the selection)", g.clicks);
                continue;
            }
            if moved_on() != token {
                eprintln!("[Lens UI] selection bar: not shown (the person went on before it was ready)");
                continue;
            }
            set_pending(facts.text.clone(), facts.fg.clone());
            if let Some(f) = ON_FOUND.get() {
                bar_pending();
                f(BarFound { down: g.down, release: g.up, token, facts, at: Instant::now() });
            }
        }
    });
    // The bar's thread: hook decisions arrive here; every 200 ms it also checks what no event
    // tells (focus, the clock, a pointer the hook missed).
    let (mtx, mrx) = mpsc::channel::<Msg>();
    if let Ok(mut h) = MSGS.get_or_init(Default::default).lock() {
        *h = Some(mtx);
    }
    crate::failsafe::thread::spawn(move || loop {
        let hide = match mrx.recv_timeout(Duration::from_millis(200)) {
            Ok(Msg::Hide(h, seq)) => Some((h, seq)),
            Ok(Msg::Pointer { over, near }) => {
                if let Some(f) = ON_POINTER.get() {
                    f(over, near);
                }
                None
            }
            Err(mpsc::RecvTimeoutError::Timeout) => {
                if !RUNNING.load(Ordering::SeqCst) {
                    break;
                }
                let since = PENDING_SINCE.load(Ordering::SeqCst);
                if since != 0 && now_ms().saturating_sub(since) > PENDING_MAX_MS {
                    bar_dropped();
                }
                tick()
            }
            Err(mpsc::RecvTimeoutError::Disconnected) => break,
        };
        if let Some((h, seq)) = hide {
            if let Some(f) = ON_HIDE.get() {
                f(h, seq);
            }
        }
    });
    warm_reader();
    crate::input::claim_mouse(crate::input::Feature::ClipBubble);
}

pub fn stop_bubble() {
    if !RUNNING.swap(false, Ordering::SeqCst) {
        return;
    }
    if let Ok(mut w) = WORK.get_or_init(Default::default).lock() {
        *w = None; // ends the worker loop
    }
    if let Ok(mut h) = MSGS.get_or_init(Default::default).lock() {
        *h = None; // ends the bar's thread
    }
    bar_hidden();
    crate::input::release_mouse(crate::input::Feature::ClipBubble);
}
