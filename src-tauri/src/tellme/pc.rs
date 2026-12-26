//! The real PC, for "Tell me when" ([`super::Pc`]). It reads names, sizes and numbers, and opens
//! nothing.

use super::*;
use crate::cleaner::steam;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

/// What Lens keeps between two looks: how much of the processor each app had used, where Steam is, and the
/// newest file there was, by since when it was asked for.
#[derive(Default)]
pub struct Real {
    used: std::collections::HashMap<String, work::Meter>,
    steam: Option<Vec<PathBuf>>,
    newest: std::collections::HashMap<i64, Option<Coming>>,
}

fn downloads() -> Option<PathBuf> {
    crate::desktop_shortcut::known_folder("downloads")
}

fn unix_ms(t: std::time::SystemTime) -> i64 {
    t.duration_since(UNIX_EPOCH).map_or(0, |d| d.as_millis() as i64)
}

/// When a file was made, in Unix ms. A change of name keeps it.
fn made(m: &std::fs::Metadata) -> i64 {
    m.created().or_else(|_| m.modified()).map_or(0, unix_ms)
}

/// The files of a folder with a name `wanted` picks: name, size and when each was made.
fn files_in(folder: &Path, wanted: impl Fn(&str) -> bool) -> Vec<Coming> {
    let Ok(all) = std::fs::read_dir(folder) else { return Vec::new() };
    all.flatten()
        .filter_map(|e| {
            let file = e.file_name().to_string_lossy().into_owned();
            // Asked for again by name: a folder's own list is behind for a file that is open.
            let m = wanted(&file).then(|| std::fs::metadata(e.path()).ok()).flatten().filter(|m| m.is_file())?;
            Some(Coming { file, size: m.len(), made: made(&m) })
        })
        .collect()
}

/// A file that could be a finished download, by its name.
fn is_whole(file: &str) -> bool {
    let f = file.to_lowercase();
    !is_half(file) && !is_scrap(file) && !f.ends_with(".tmp") && f != "desktop.ini" && !f.starts_with(['~', '.'])
}

/// The finished file `was` became: the name it said, or one made at the very same moment.
pub(super) fn landed_in(folder: &Path, was: &Coming) -> Option<String> {
    // A download that is cancelled leaves the older file it was going to replace. A minute to spare: Firefox
    // begins with an empty file of the final name, and Windows gives the whole one the age of that.
    let new = |name: &str| {
        let touched = |m: &std::fs::Metadata| m.modified().map_or(0, unix_ms).max(made(m));
        std::fs::metadata(folder.join(name)).is_ok_and(|m| m.is_file() && m.len() > 0 && touched(&m) > was.made - 60_000)
    };
    if let Some(video) = video_of(&was.file) {
        let its = |file: &str| file.rsplit_once('.').is_some_and(|(name, ending)| name == video && MEDIA.contains(&ending));
        return files_in(folder, its).into_iter().map(|f| f.file).find(|f| new(f));
    }
    if let Some(name) = whole_name(&was.file).filter(|n| new(n)) {
        return Some(name);
    }
    files_in(folder, is_whole).into_iter().find(|f| f.size > 0 && f.made == was.made).map(|f| f.file)
}

/// The pieces of a video count as one file, which goes on growing while its sound comes in.
pub(super) fn coming_in(folder: &Path) -> Vec<Coming> {
    let mut out: Vec<Coming> = Vec::new();
    for f in files_in(folder, is_half) {
        let video = video_of(&f.file);
        match out.iter_mut().find(|o| video.is_some() && video_of(&o.file) == video) {
            Some(o) => (o.size, o.made) = (o.size + f.size, o.made.min(f.made)),
            None => out.push(f),
        }
    }
    out
}

/// The newest finished file made after `since`. Some programs give a file its name first and fill it then, so
/// it counts once it is as large as at the look before (`was`).
pub(super) fn arrived_in(folder: &Path, since: i64, was: &mut Option<Coming>) -> Option<String> {
    let new = files_in(folder, is_whole).into_iter().filter(|f| f.size > 0 && f.made > since).max_by_key(|f| f.made)?;
    let grown = was.as_ref() != Some(&new);
    let file = new.file.clone();
    *was = Some(new);
    (!grown).then_some(file)
}

/// What Steam says of a game in its own file: its name, and whether it is whole (4 is "installed,
/// nothing left to do").
fn game_file(steamapps: &Path, id: &str) -> Option<(String, bool)> {
    let text = std::fs::read_to_string(steamapps.join(format!("appmanifest_{id}.acf"))).ok()?;
    let doc = steam::parse(&text);
    let state = doc.get("AppState")?;
    Some((state.str("name").unwrap_or(id).to_string(), state.str("StateFlags") == Some("4")))
}

/// The games Steam has begun to download, by the folder it keeps their pieces in.
pub(super) fn games_in(libraries: &[PathBuf]) -> Vec<Game> {
    let mut out: Vec<Game> = Vec::new();
    for lib in libraries.iter().map(|l| l.join("steamapps")) {
        let Ok(all) = std::fs::read_dir(lib.join("downloading")) else { continue };
        for id in all.flatten().map(|e| e.file_name().to_string_lossy().into_owned()).filter(|n| !n.is_empty() && n.chars().all(|c| c.is_ascii_digit())) {
            if let Some((name, false)) = game_file(&lib, &id) {
                if !out.iter().any(|g| g.id == id) {
                    out.push(Game { id, name, ..Default::default() });
                }
            }
        }
    }
    out
}

pub(super) fn ready_in(libraries: &[PathBuf], id: &str) -> Option<bool> {
    libraries.iter().find_map(|l| game_file(&l.join("steamapps"), id)).map(|(_, whole)| whole)
}

fn steam_folder() -> Option<PathBuf> {
    let said = crate::bridge::reg::read_string("Software\\Valve\\Steam", Some("SteamPath")).map(PathBuf::from);
    said.filter(|p| p.join("steamapps").is_dir()).or_else(|| crate::cleaner::detectors::Ctx::from_env().steam)
}

impl Real {
    fn libraries(&mut self) -> &[PathBuf] {
        self.steam.get_or_insert_with(|| steam_folder().map(|s| steam::libraries(&s)).unwrap_or_default())
    }
}

impl Pc for Real {
    fn windows(&mut self) -> Vec<Open> {
        crate::win_windows::list_running_windows().into_iter().map(|w| Open { hwnd: w.hwnd as i64, exe: w.exe_path, title: w.title }).collect()
    }

    fn program(&mut self, name: &str) -> Option<String> {
        // By its own name first: two programs are called PowerShell.
        win::program(&|file| names_app(name, file.trim_end_matches(".exe"))).or_else(|| win::program(&|file| names_app(name, &app_of(file))))
    }

    fn runs(&mut self, exe: &str) -> bool {
        win::runs(exe)
    }

    fn front(&mut self) -> Option<Open> {
        let front = crate::voice::winops::resolve_window("focused").ok()? as i64;
        self.windows().into_iter().find(|w| w.hwnd == front)
    }

    fn work(&mut self, exe: Option<&str>) -> Option<f32> {
        self.used.entry(exe.unwrap_or_default().to_lowercase()).or_default().since_last(exe)
    }

    fn coming(&mut self) -> Vec<Coming> {
        downloads().map(|d| coming_in(&d)).unwrap_or_default()
    }

    fn landed(&mut self, was: &Coming) -> Option<String> {
        landed_in(&downloads()?, was)
    }

    fn arrived(&mut self, since: i64) -> Option<String> {
        arrived_in(&downloads()?, since, self.newest.entry(since).or_default())
    }

    fn games(&mut self) -> Vec<Game> {
        games_in(self.libraries())
    }

    fn game_ready(&mut self, id: &str) -> Option<bool> {
        ready_in(self.libraries(), id)
    }

    fn copying(&mut self) -> bool {
        win::copying()
    }

    fn power(&mut self) -> Option<Power> {
        let b = crate::win_system_modules::battery_status();
        b.percent.filter(|_| b.has_battery).map(|percent| Power { percent, charging: b.charging, plugged: b.plugged_in })
    }

    fn online(&mut self) -> Option<bool> {
        win::online()
    }

    fn playing(&mut self) -> Option<Playing> {
        let m = crate::win_media::get_media_now_playing();
        // The place Windows last heard of, and the time since for something that is running.
        let gone = if m.is_playing { (watch::now_ms() - m.updated_ms as i64).max(0) } else { 0 };
        let left_ms = (m.duration_ms > 0).then(|| m.duration_ms as i64 - m.position_ms as i64 - gone);
        m.has_session.then_some(Playing { title: m.title, artist: m.artist, on: m.is_playing, left_ms })
    }

    fn reads(&mut self, hwnd: i64, words: &str) -> Reading {
        if !win::exists(hwnd) {
            return Reading::Closed;
        }
        match crate::pc::shows(hwnd, words) {
            Ok(true) => Reading::There,
            Ok(false) => Reading::Missing,
            Err(_) => Reading::Unseen,
        }
    }

    fn still_ms(&mut self) -> i64 {
        crate::win_desktop_input::idle_ms() as i64
    }

    fn covered(&mut self) -> Option<Cover> {
        if !crate::app::game_guard::game_in_front() {
            return None;
        }
        let exe = crate::pc::front().map(|w| file_name(&w.exe)).unwrap_or_default();
        Some(if crate::pc::risk::is_browser(&exe) || PLAYERS.contains(&exe.as_str()) { Cover::Film } else { Cover::Game })
    }

    fn clock(&mut self) -> (i32, bool) {
        (crate::coreapps::local_offset_min().unwrap_or(0), crate::config::snapshot().top_bar.clock_hours == "24")
    }
}

/// Programs that play films. Windows draws the Store's own ones (Netflix, Films & TV) from one program.
const PLAYERS: &[&str] = &[
    "vlc.exe", "mpv.exe", "mpc-hc.exe", "mpc-hc64.exe", "mpc-be64.exe", "wmplayer.exe", "microsoft.media.player.exe", "video.ui.exe", "applicationframehost.exe", "potplayermini.exe", "potplayermini64.exe", "smplayer.exe",
    "kodi.exe", "plex.exe", "plex htpc.exe",
];

/// How much of the processor something has used.
mod work {
    use std::collections::HashMap;

    /// A program: its id, and when it started (ids are given out again).
    type Who = (u32, u64);

    #[derive(Default)]
    pub struct Meter {
        /// When it was last read, and what each program had used by then. Everything in units of 100 ns.
        last: Option<(u64, HashMap<Who, u64>)>,
    }

    /// The processor time used between two readings. A program that began in between counts from its
    /// start; one that only now turns out to belong here counts from now on.
    pub(in crate::tellme) fn between(before: &HashMap<Who, u64>, now: &HashMap<Who, u64>, since: u64) -> u64 {
        now.iter()
            .map(|(who, used)| match before.get(who) {
                Some(was) => used.saturating_sub(*was),
                None if who.1 >= since => *used,
                None => 0,
            })
            .sum()
    }

    impl Meter {
        /// Cores kept busy since the last look, by an app and what it started; for the whole PC
        /// (`None`), the share of its processor.
        pub fn since_last(&mut self, exe: Option<&str>) -> Option<f32> {
            let (at, used) = match exe {
                Some(exe) => super::win::used_by(exe)?,
                None => {
                    let (all, busy) = super::win::whole()?;
                    (all, HashMap::from([((0, 0), busy)]))
                }
            };
            let (was_at, was) = self.last.replace((at, used))?;
            let (_, used) = self.last.as_ref()?;
            let ms = at.checked_sub(was_at).filter(|t| *t > 0)?;
            Some(between(&was, used, was_at) as f32 / ms as f32)
        }
    }
}
#[cfg(test)]
pub(super) use work::between;

#[cfg(windows)]
mod win {
    use std::collections::HashMap;
    use windows::core::w;
    use windows::Win32::Foundation::{CloseHandle, FILETIME, HWND};
    use windows::Win32::System::Diagnostics::ToolHelp::{CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS};
    use windows::Win32::System::SystemInformation::GetSystemTimeAsFileTime;
    use windows::Win32::System::Threading::{GetProcessTimes, GetSystemTimes, OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION};
    use windows::Win32::UI::WindowsAndMessaging::{FindWindowExW, IsWindow, IsWindowVisible};

    fn ticks(t: FILETIME) -> u64 {
        ((t.dwHighDateTime as u64) << 32) | t.dwLowDateTime as u64
    }

    pub fn exists(hwnd: i64) -> bool {
        unsafe { IsWindow(HWND(hwnd as isize as *mut _)) }.as_bool()
    }

    /// Explorer's window for copying, moving and deleting. It only shows for work that takes a while.
    pub fn copying() -> bool {
        let mut after = HWND::default();
        for _ in 0..16 {
            match unsafe { FindWindowExW(HWND::default(), after, w!("OperationStatusWindow"), None) } {
                Ok(h) if unsafe { IsWindowVisible(h) }.as_bool() => return true,
                Ok(h) => after = h,
                Err(_) => break,
            }
        }
        false
    }

    /// What Windows itself believes about the connection. No server is asked.
    pub fn online() -> Option<bool> {
        use windows::Win32::Networking::NetworkListManager::{INetworkListManager, NetworkListManager};
        use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED};
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            let all: INetworkListManager = CoCreateInstance(&NetworkListManager, None, CLSCTX_ALL).ok()?;
            all.IsConnectedToInternet().ok().map(|b| b.as_bool())
        }
    }

    /// When a program started and the processor time it has used.
    fn times(pid: u32) -> Option<(u64, u64)> {
        let (mut made, mut ended, mut kernel, mut user) = (FILETIME::default(), FILETIME::default(), FILETIME::default(), FILETIME::default());
        unsafe {
            let h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
            let ok = GetProcessTimes(h, &mut made, &mut ended, &mut kernel, &mut user).is_ok();
            let _ = CloseHandle(h);
            ok.then(|| (ticks(made), ticks(kernel) + ticks(user)))
        }
    }

    /// Every program: its id, what started it, and its file's name.
    fn programs() -> Vec<(u32, u32, String)> {
        let mut out = Vec::new();
        unsafe {
            let Ok(all) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else { return out };
            let mut e = PROCESSENTRY32W { dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32, ..Default::default() };
            let mut more = Process32FirstW(all, &mut e).is_ok();
            while more {
                let end = e.szExeFile.iter().position(|c| *c == 0).unwrap_or(e.szExeFile.len());
                out.push((e.th32ProcessID, e.th32ParentProcessID, String::from_utf16_lossy(&e.szExeFile[..end])));
                more = Process32NextW(all, &mut e).is_ok();
            }
            let _ = CloseHandle(all);
        }
        out
    }

    /// Where the first running program is whose file's name (in lower case) is wanted. One that isn't
    /// the person's own doesn't say.
    pub fn program(wanted: &dyn Fn(&str) -> bool) -> Option<String> {
        let all = programs();
        all.iter().filter(|(.., name)| wanted(&name.to_lowercase())).map(|(pid, ..)| crate::snip::win::process_exe(*pid)).find(|exe| !exe.is_empty())
    }

    pub fn runs(exe: &str) -> bool {
        let file = exe.rsplit(['\\', '/']).next().unwrap_or(exe);
        programs().iter().any(|(pid, _, name)| name.eq_ignore_ascii_case(file) && crate::snip::win::process_exe(*pid).eq_ignore_ascii_case(exe))
    }

    /// The time now, and what the app and everything it started had used by then.
    pub fn used_by(exe: &str) -> Option<(u64, HashMap<(u32, u64), u64>)> {
        let file = exe.rsplit(['\\', '/']).next()?.to_lowercase();
        let all = programs();
        let mut used = HashMap::new();
        let mut next: Vec<(u32, u64)> = Vec::new();
        for (pid, _, name) in all.iter().filter(|(_, _, name)| name.to_lowercase() == file) {
            // Two programs can share a file name ("setup.exe").
            if !crate::snip::win::process_exe(*pid).eq_ignore_ascii_case(exe) {
                continue;
            }
            if let Some((made, time)) = times(*pid) {
                used.insert((*pid, made), time);
                next.push((*pid, made));
            }
            let _ = name;
        }
        while let Some((parent, born)) = next.pop() {
            for (pid, _, _) in all.iter().filter(|(pid, by, _)| *by == parent && *pid != parent) {
                // An id is given out again: a child is younger than what started it.
                if let Some((made, time)) = times(*pid).filter(|(made, _)| *made >= born) {
                    if used.insert((*pid, made), time).is_none() {
                        next.push((*pid, made));
                    }
                }
            }
        }
        (!used.is_empty()).then(|| (ticks(unsafe { GetSystemTimeAsFileTime() }), used))
    }

    /// All the time the processors have had, and how much of it was work.
    pub fn whole() -> Option<(u64, u64)> {
        let (mut idle, mut kernel, mut user) = (FILETIME::default(), FILETIME::default(), FILETIME::default());
        unsafe { GetSystemTimes(Some(&mut idle), Some(&mut kernel), Some(&mut user)) }.ok()?;
        // Kernel time holds the idle time.
        let all = ticks(kernel) + ticks(user);
        Some((all, all.saturating_sub(ticks(idle))))
    }

    /// When the person signed in to Windows: another time means the PC was started again.
    pub fn session() -> Option<String> {
        use windows::Win32::Security::Authentication::Identity::{LsaFreeReturnBuffer, LsaGetLogonSessionData, SECURITY_LOGON_SESSION_DATA};
        use windows::Win32::Security::{GetTokenInformation, TokenStatistics, TOKEN_QUERY, TOKEN_STATISTICS};
        use windows::Win32::System::Threading::{GetCurrentProcess, OpenProcessToken};
        unsafe {
            let mut token = Default::default();
            OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token).ok()?;
            let (mut stats, mut size) = (TOKEN_STATISTICS::default(), 0u32);
            let known = GetTokenInformation(token, TokenStatistics, Some(&mut stats as *mut _ as *mut _), std::mem::size_of::<TOKEN_STATISTICS>() as u32, &mut size).is_ok();
            let _ = CloseHandle(token);
            let mut data: *mut SECURITY_LOGON_SESSION_DATA = std::ptr::null_mut();
            if !known || LsaGetLogonSessionData(&stats.AuthenticationId, &mut data).is_err() || data.is_null() {
                return None;
            }
            let at = (*data).LogonTime;
            let _ = LsaFreeReturnBuffer(data as *const _);
            Some(at.to_string())
        }
    }
}

#[cfg(not(windows))]
mod win {
    use std::collections::HashMap;

    pub fn exists(_hwnd: i64) -> bool {
        false
    }
    pub fn copying() -> bool {
        false
    }
    pub fn online() -> Option<bool> {
        None
    }
    pub fn program(_wanted: &dyn Fn(&str) -> bool) -> Option<String> {
        None
    }
    pub fn runs(_exe: &str) -> bool {
        false
    }
    pub fn used_by(_exe: &str) -> Option<(u64, HashMap<(u32, u64), u64>)> {
        None
    }
    pub fn whole() -> Option<(u64, u64)> {
        None
    }
    pub fn session() -> Option<String> {
        None
    }
}

/// The sign-in to Windows this is, or an empty text where Windows doesn't say.
pub fn session() -> String {
    win::session().unwrap_or_default()
}
