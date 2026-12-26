use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaNowPlaying {
    pub has_session: bool,
    pub is_playing: bool,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub source_app: String,
    pub thumbnail_data_url: Option<String>,
    /// Position in ms when Windows last reported it (`updated_ms`); the UI extrapolates while playing.
    pub position_ms: u64,
    /// Track length in ms (0 when the app doesn't share it).
    pub duration_ms: u64,
    /// Unix ms the position was reported at.
    pub updated_ms: u64,
    /// The app accepts seeking (`TryChangePlaybackPositionAsync`).
    pub can_seek: bool,
}

impl Default for MediaNowPlaying {
    fn default() -> Self {
        Self {
            has_session: false,
            is_playing: false,
            title: String::new(),
            artist: String::new(),
            album: String::new(),
            source_app: String::new(),
            thumbnail_data_url: None,
            position_ms: 0,
            duration_ms: 0,
            updated_ms: 0,
            can_seek: false,
        }
    }
}

static APP: std::sync::OnceLock<tauri::AppHandle> = std::sync::OnceLock::new();

/// Lets the media thread push changes (`lens://media-now`). Set by the first page that asks.
pub fn set_app(app: &tauri::AppHandle) {
    let _ = APP.set(app.clone());
}

/// What a push is about: the track, its art and play state. The position moves on its own, so
/// it never causes a push (pages that show it ask with `get_media_now_playing_cmd`).
#[cfg_attr(not(windows), allow(dead_code))]
pub(crate) fn push_sig(n: &MediaNowPlaying) -> String {
    format!(
        "{}|{}|{}\u{1f}{}\u{1f}{}\u{1f}{}|{}|{}|{}",
        n.has_session as u8,
        n.is_playing as u8,
        n.source_app,
        n.title,
        n.artist,
        n.album,
        n.thumbnail_data_url.as_ref().map_or(0, |u| u.len()),
        n.duration_ms,
        n.can_seek as u8
    )
}

#[cfg_attr(not(windows), allow(dead_code))]
fn push(n: &MediaNowPlaying) {
    use tauri::Emitter;
    if let Some(app) = APP.get() {
        let _ = app.emit("lens://media-now", n);
    }
}

/// Lens talks to Windows' media controls from ONE background thread that keeps a single
/// `GlobalSystemMediaTransportControlsSessionManager` alive (it used to be re-created on every
/// 2-second poll), and only re-reads album art when the track changes.
#[cfg(windows)]
mod worker {
    use super::MediaNowPlaying;
    use crate::music::session::{choose_active, Recency, SessionFacts, Status};
    use std::sync::mpsc::{channel, Receiver, RecvTimeoutError, Sender};
    use std::sync::{Mutex, OnceLock};
    use std::time::Duration;
    use windows::core::RuntimeType;
    use windows::Foundation::TypedEventHandler;
    use windows::Media::Control::{
        GlobalSystemMediaTransportControlsSession, GlobalSystemMediaTransportControlsSessionManager,
    };

    pub enum Req {
        Now(Sender<MediaNowPlaying>),
        Control(String, Option<f64>, Sender<bool>),
        /// What one app is playing; its Windows name has one of these in it.
        AppNow(Vec<String>, Sender<Option<MediaNowPlaying>>),
        AppControl(Vec<String>, String, Sender<bool>),
        /// Windows said something changed (current session, track, play state).
        Dirty,
        /// The session list changed: watch the new sessions too.
        Resubscribe,
    }

    fn sender() -> Sender<Req> {
        static TX: OnceLock<Mutex<Sender<Req>>> = OnceLock::new();
        TX.get_or_init(|| {
            let (tx, rx) = channel::<Req>();
            std::thread::Builder::new()
                .name("lens-media".into())
                .spawn(move || run(rx))
                .ok();
            Mutex::new(tx)
        })
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .clone()
    }

    /// Ask the media thread for the current track. Never blocks longer than 3 s.
    pub fn now_playing() -> MediaNowPlaying {
        let (tx, rx) = channel();
        if sender().send(Req::Now(tx)).is_err() {
            return MediaNowPlaying::default();
        }
        rx.recv_timeout(Duration::from_secs(3)).unwrap_or_default()
    }

    /// Ask the media thread to send a transport command. Returns whether a session handled it.
    pub fn control(action: &str, value: Option<f64>) -> bool {
        let (tx, rx) = channel();
        if sender().send(Req::Control(action.to_string(), value, tx)).is_err() {
            return false;
        }
        rx.recv_timeout(Duration::from_secs(3)).unwrap_or(false)
    }

    pub fn app_now(ids: &[&str]) -> Option<MediaNowPlaying> {
        let (tx, rx) = channel();
        sender().send(Req::AppNow(ids.iter().map(|s| s.to_string()).collect(), tx)).ok()?;
        rx.recv_timeout(Duration::from_secs(3)).ok()?
    }

    pub fn app_control(ids: &[&str], action: &str) -> bool {
        let (tx, rx) = channel();
        let req = Req::AppControl(ids.iter().map(|s| s.to_string()).collect(), action.to_string(), tx);
        sender().send(req).is_ok() && rx.recv_timeout(Duration::from_secs(3)).unwrap_or(false)
    }

    struct ThumbCache {
        key: String,
        url: Option<String>,
    }

    /// Windows' change events for the manager and each session; `clear` unsubscribes.
    #[derive(Default)]
    struct Watch {
        undo: Vec<Box<dyn FnOnce()>>,
    }

    fn ping<S: RuntimeType + 'static, A: RuntimeType + 'static>(make: fn() -> Req) -> TypedEventHandler<S, A> {
        let tx = sender();
        TypedEventHandler::new(move |_, _| {
            let _ = tx.send(make());
            Ok(())
        })
    }

    impl Watch {
        fn clear(&mut self) {
            for f in self.undo.drain(..) {
                f();
            }
        }

        fn sessions(&mut self, m: &GlobalSystemMediaTransportControlsSessionManager) {
            self.clear();
            if let Ok(tok) = m.SessionsChanged(&ping(|| Req::Resubscribe)) {
                let m2 = m.clone();
                self.undo.push(Box::new(move || {
                    let _ = m2.RemoveSessionsChanged(tok);
                }));
            }
            if let Ok(tok) = m.CurrentSessionChanged(&ping(|| Req::Dirty)) {
                let m2 = m.clone();
                self.undo.push(Box::new(move || {
                    let _ = m2.RemoveCurrentSessionChanged(tok);
                }));
            }
            let Ok(list) = m.GetSessions() else { return };
            for i in 0..list.Size().unwrap_or(0) {
                let Ok(s) = list.GetAt(i) else { continue };
                if let Ok(tok) = s.MediaPropertiesChanged(&ping(|| Req::Dirty)) {
                    let s2 = s.clone();
                    self.undo.push(Box::new(move || {
                        let _ = s2.RemoveMediaPropertiesChanged(tok);
                    }));
                }
                if let Ok(tok) = s.PlaybackInfoChanged(&ping(|| Req::Dirty)) {
                    let s2 = s.clone();
                    self.undo.push(Box::new(move || {
                        let _ = s2.RemovePlaybackInfoChanged(tok);
                    }));
                }
            }
        }
    }

    /// Album art can arrive a moment after the track: look again a few times.
    const ART_RECHECKS: u8 = 4;
    const ART_RECHECK_EVERY: Duration = Duration::from_millis(1500);

    fn run(rx: Receiver<Req>) {
        let mut manager: Option<GlobalSystemMediaTransportControlsSessionManager> = None;
        let mut thumbs = ThumbCache {
            key: String::new(),
            url: None,
        };
        let mut watch = Watch::default();
        let mut recent = Recency::default();
        let mut last_sent = String::new();
        let mut rechecks: u8 = 0;
        loop {
            let req = if rechecks > 0 {
                match rx.recv_timeout(ART_RECHECK_EVERY) {
                    Ok(r) => r,
                    Err(RecvTimeoutError::Timeout) => {
                        rechecks -= 1;
                        Req::Dirty
                    }
                    Err(RecvTimeoutError::Disconnected) => break,
                }
            } else {
                match rx.recv() {
                    Ok(r) => r,
                    Err(_) => break,
                }
            };
            if manager.is_none() {
                manager = GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
                    .and_then(|op| op.get())
                    .ok();
                if let Some(m) = &manager {
                    watch.sessions(m);
                }
            }
            // A manager whose session list can no longer be read is stale (media service
            // restarted): drop it so the next request creates a fresh one.
            if let Some(m) = &manager {
                if m.GetSessions().is_err() {
                    manager = None;
                    watch.clear();
                }
            }
            match req {
                Req::Dirty | Req::Resubscribe => {
                    if let (Req::Resubscribe, Some(m)) = (&req, &manager) {
                        watch.sessions(m);
                    }
                    let out = manager
                        .as_ref()
                        .and_then(|m| pick_session(m, &mut recent))
                        .map(|s| read_session(&s, &mut thumbs))
                        .unwrap_or_default();
                    let sig = super::push_sig(&out);
                    if sig != last_sent {
                        last_sent = sig;
                        rechecks = if out.has_session && out.thumbnail_data_url.is_none() { ART_RECHECKS } else { 0 };
                        super::push(&out);
                    }
                }
                Req::Now(reply) => {
                    let out = manager
                        .as_ref()
                        .and_then(|m| pick_session(m, &mut recent))
                        .map(|s| read_session(&s, &mut thumbs))
                        .unwrap_or_default();
                    let _ = reply.send(out);
                }
                Req::Control(action, value, reply) => {
                    let handled = manager.as_ref().and_then(|m| pick_session(m, &mut recent)).is_some_and(|s| transport(&s, &action, value));
                    let _ = reply.send(handled);
                }
                Req::AppNow(ids, reply) => {
                    // Its own art cache: the shared one belongs to the song the pages show.
                    let mut art = ThumbCache { key: String::new(), url: None };
                    let out = manager.as_ref().and_then(|m| app_session(m, &ids)).map(|s| read_session(&s, &mut art));
                    let _ = reply.send(out);
                }
                Req::AppControl(ids, action, reply) => {
                    let handled = manager.as_ref().and_then(|m| app_session(m, &ids)).is_some_and(|s| transport(&s, &action, None));
                    let _ = reply.send(handled);
                }
            }
        }
    }

    fn transport(session: &GlobalSystemMediaTransportControlsSession, action: &str, value: Option<f64>) -> bool {
        match action {
            "play_pause" => session.TryTogglePlayPauseAsync().and_then(|o| o.get()).unwrap_or(false),
            "next" => session.TrySkipNextAsync().and_then(|o| o.get()).unwrap_or(false),
            "prev" => session.TrySkipPreviousAsync().and_then(|o| o.get()).unwrap_or(false),
            "seek" => {
                // Positions are relative to the timeline's start, in 100 ns ticks.
                let start = session.GetTimelineProperties().and_then(|t| t.StartTime()).map(|v| v.Duration).unwrap_or(0);
                let ms = value.filter(|v| v.is_finite() && *v >= 0.0).unwrap_or(0.0) as i64;
                session.TryChangePlaybackPositionAsync(start + ms * 10_000).and_then(|o| o.get()).unwrap_or(false)
            }
            _ => false,
        }
    }

    /// The session of an app: the one that is playing, when it has several.
    fn app_session(manager: &GlobalSystemMediaTransportControlsSessionManager, ids: &[String]) -> Option<GlobalSystemMediaTransportControlsSession> {
        use windows::Media::Control::GlobalSystemMediaTransportControlsSessionPlaybackStatus as Status;
        let list = manager.GetSessions().ok()?;
        let of_app: Vec<_> = (0..list.Size().unwrap_or(0))
            .filter_map(|i| list.GetAt(i).ok())
            .filter(|s| {
                let id = s.SourceAppUserModelId().map(|h| h.to_string_lossy().to_lowercase()).unwrap_or_default();
                ids.iter().any(|want| id.contains(want.as_str()))
            })
            .collect();
        let playing = |s: &&GlobalSystemMediaTransportControlsSession| s.GetPlaybackInfo().and_then(|i| i.PlaybackStatus()).is_ok_and(|st| st == Status::Playing);
        of_app.iter().find(playing).or_else(|| of_app.first()).cloned()
    }

    /// The session to show and control, by the same rule as Lens Music (music/session.rs): what
    /// is playing, then what played last. A paused Spotify never takes the place of a video.
    fn pick_session(
        manager: &GlobalSystemMediaTransportControlsSessionManager,
        recent: &mut Recency,
    ) -> Option<GlobalSystemMediaTransportControlsSession> {
        use windows::Media::Control::GlobalSystemMediaTransportControlsSessionPlaybackStatus as Playback;
        let id_of = |s: &GlobalSystemMediaTransportControlsSession| s.SourceAppUserModelId().map(|h| h.to_string_lossy()).unwrap_or_default();
        let current = manager.GetCurrentSession().ok();
        let current_id = current.as_ref().map(id_of);
        let Ok(list) = manager.GetSessions() else { return current };
        let sessions: Vec<_> = (0..list.Size().unwrap_or(0)).filter_map(|i| list.GetAt(i).ok()).collect();
        let now = crate::music::now_unix_ms();
        let facts: Vec<SessionFacts> = sessions
            .iter()
            .map(|s| {
                let app_id = id_of(s);
                let status = match s.GetPlaybackInfo().and_then(|i| i.PlaybackStatus()) {
                    Ok(Playback::Playing) => Status::Playing,
                    Ok(Playback::Paused) => Status::Paused,
                    Ok(Playback::Stopped | Playback::Closed) => Status::Stopped,
                    _ => Status::Other,
                };
                SessionFacts {
                    status,
                    last_playing_ms: recent.note(&app_id, status, now),
                    is_system_current: current_id.as_deref() == Some(app_id.as_str()),
                    app_id,
                }
            })
            .collect();
        choose_active(&facts, &crate::music::config().prefs()).and_then(|i| sessions.into_iter().nth(i))
    }

    fn read_session(
        session: &GlobalSystemMediaTransportControlsSession,
        thumbs: &mut ThumbCache,
    ) -> MediaNowPlaying {
        use base64::Engine;
        use windows::Media::Control::GlobalSystemMediaTransportControlsSessionPlaybackStatus;
        use windows::Storage::Streams::{Buffer, DataReader, InputStreamOptions};

        let source_app = session
            .SourceAppUserModelId()
            .map(|h| h.to_string_lossy())
            .unwrap_or_default();

        let info = session.GetPlaybackInfo().ok();
        let is_playing = info
            .as_ref()
            .and_then(|i| i.PlaybackStatus().ok())
            .map(|st| st == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing)
            .unwrap_or(false);
        let can_seek = info
            .as_ref()
            .and_then(|i| i.Controls().ok())
            .and_then(|c| c.IsPlaybackPositionEnabled().ok())
            .unwrap_or(false);
        let (mut position_ms, mut duration_ms, mut updated_ms) = (0u64, 0u64, 0u64);
        if let Ok(t) = session.GetTimelineProperties() {
            use crate::music::timeline::{filetime_to_unix_ms, timespan_to_ms};
            let start = t.StartTime().map(|v| timespan_to_ms(v.Duration)).unwrap_or(0);
            let end = t.EndTime().map(|v| timespan_to_ms(v.Duration)).unwrap_or(0);
            position_ms = t.Position().map(|v| timespan_to_ms(v.Duration)).unwrap_or(0).saturating_sub(start);
            duration_ms = end.saturating_sub(start);
            updated_ms = t.LastUpdatedTime().map(|v| filetime_to_unix_ms(v.UniversalTime)).unwrap_or(0);
        }

        let mut title = String::new();
        let mut artist = String::new();
        let mut album = String::new();
        let mut thumbnail_data_url: Option<String> = None;

        if let Ok(prop_op) = session.TryGetMediaPropertiesAsync() {
            if let Ok(props) = prop_op.get() {
                title = props.Title().map(|h| h.to_string_lossy()).unwrap_or_default();
                artist = props.Artist().map(|h| h.to_string_lossy()).unwrap_or_default();
                album = props
                    .AlbumTitle()
                    .map(|h| h.to_string_lossy())
                    .unwrap_or_default();

                // Album art is the expensive part (stream read + base64 over IPC every poll):
                // only read it when the track changes, or while it hasn't arrived yet.
                let key = format!("{}\u{1f}{}\u{1f}{}\u{1f}{}", source_app, title, artist, album);
                if key != thumbs.key || thumbs.url.is_none() {
                    if let Ok(thumb_ref) = props.Thumbnail() {
                        if let Ok(open_op) = thumb_ref.OpenReadAsync() {
                            if let Ok(stream) = open_op.get() {
                                let size = stream.Size().unwrap_or(0) as u32;
                                if size > 0 && size <= 1_500_000 {
                                    if let Ok(buf) = Buffer::Create(size) {
                                        if let Ok(read_op) =
                                            stream.ReadAsync(&buf, size, InputStreamOptions::None)
                                        {
                                            if let Ok(read_buf) = read_op.get() {
                                                let len = read_buf.Length().unwrap_or(0) as usize;
                                                if len > 0 {
                                                    if let Ok(reader) = DataReader::FromBuffer(&read_buf) {
                                                        let mut bytes = vec![0u8; len];
                                                        if reader.ReadBytes(&mut bytes).is_ok() {
                                                            let mime = if bytes.starts_with(&[0x89, 0x50, 0x4E, 0x47]) {
                                                                "image/png"
                                                            } else {
                                                                "image/jpeg"
                                                            };
                                                            let b64 = base64::engine::general_purpose::STANDARD
                                                                .encode(&bytes);
                                                            thumbnail_data_url =
                                                                Some(format!("data:{};base64,{}", mime, b64));
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                    thumbs.key = key;
                    thumbs.url = thumbnail_data_url.clone();
                } else {
                    thumbnail_data_url = thumbs.url.clone();
                }
            }
        }

        MediaNowPlaying {
            has_session: !title.is_empty() || !artist.is_empty() || !source_app.is_empty(),
            is_playing,
            title,
            artist,
            album,
            source_app,
            thumbnail_data_url,
            position_ms,
            duration_ms,
            updated_ms,
            can_seek,
        }
    }
}

#[cfg(windows)]
pub fn get_media_now_playing() -> MediaNowPlaying {
    worker::now_playing()
}

#[cfg(not(windows))]
pub fn get_media_now_playing() -> MediaNowPlaying {
    MediaNowPlaying::default()
}

/// What one app is playing, or `None` when it isn't playing anything. `ids`: parts of the name
/// Windows gives it.
#[cfg(windows)]
pub fn app_now_playing(ids: &[&str]) -> Option<MediaNowPlaying> {
    worker::app_now(ids)
}

#[cfg(not(windows))]
pub fn app_now_playing(_ids: &[&str]) -> Option<MediaNowPlaying> {
    None
}

/// Plays, pauses or skips in one app. False when it didn't take it.
#[cfg(windows)]
pub fn app_media_control(ids: &[&str], action: &str) -> bool {
    worker::app_control(ids, action)
}

#[cfg(not(windows))]
pub fn app_media_control(_ids: &[&str], _action: &str) -> bool {
    false
}

#[cfg(windows)]
pub fn media_control_action(action: &str, value: Option<f64>) {
    let handled = worker::control(action, value);

    // Fallback to hardware virtual media keys if SMTC did not handle the command
    if !handled {
        use windows::Win32::UI::Input::KeyboardAndMouse::{
            SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_KEYUP,
            VIRTUAL_KEY, VK_MEDIA_NEXT_TRACK, VK_MEDIA_PLAY_PAUSE, VK_MEDIA_PREV_TRACK,
        };
        let vk: VIRTUAL_KEY = match action {
            "play_pause" => VK_MEDIA_PLAY_PAUSE,
            "next" => VK_MEDIA_NEXT_TRACK,
            "prev" => VK_MEDIA_PREV_TRACK,
            _ => return,
        };
        unsafe {
            let inputs = [
                INPUT {
                    r#type: INPUT_KEYBOARD,
                    Anonymous: INPUT_0 {
                        ki: KEYBDINPUT {
                            wVk: vk,
                            ..Default::default()
                        },
                    },
                },
                INPUT {
                    r#type: INPUT_KEYBOARD,
                    Anonymous: INPUT_0 {
                        ki: KEYBDINPUT {
                            wVk: vk,
                            dwFlags: KEYEVENTF_KEYUP,
                            ..Default::default()
                        },
                    },
                },
            ];
            let _ = SendInput(&inputs, std::mem::size_of::<INPUT>() as i32);
        }
    }
}

#[cfg(not(windows))]
pub fn media_control_action(_action: &str, _value: Option<f64>) {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn push_sig_ignores_the_moving_position() {
        let a = MediaNowPlaying { has_session: true, title: "Song".into(), position_ms: 10, updated_ms: 1, ..Default::default() };
        let b = MediaNowPlaying { position_ms: 9000, updated_ms: 2, ..a.clone() };
        assert_eq!(push_sig(&a), push_sig(&b));
        let paused = MediaNowPlaying { is_playing: true, ..a.clone() };
        assert_ne!(push_sig(&a), push_sig(&paused));
        let art = MediaNowPlaying { thumbnail_data_url: Some("data:x".into()), ..a.clone() };
        assert_ne!(push_sig(&a), push_sig(&art));
    }
}
