//! Lens Music commands (docs/MUSIC.md). Everything is off until Settings → Music is enabled;
//! lyrics, Spotify and Last.fm are separate opt-ins.

use crate::music::{self, lyrics, spicetify, spotify, MusicConfig, NowPlaying};
use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use tauri::AppHandle;

/// Starts the media-session watcher and, the first time, brings the desktop lyrics window in line
/// with the saved settings (it is only ever opened when its switch is on).
fn started(app: &AppHandle) {
    static ONCE: std::sync::Once = std::sync::Once::new();
    music::ensure_started(app);
    ONCE.call_once(|| {
        music::desktop_lyrics::sync(app);
        music::discord::sync();
    });
}

#[tauri::command]
pub(crate) fn music_config_get(app: AppHandle) -> MusicConfig {
    started(&app);
    music::config()
}

#[tauri::command]
pub(crate) fn music_config_set(app: AppHandle, config: MusicConfig) -> Result<MusicConfig, String> {
    let saved = music::set_config(config)?;
    music::ensure_started(&app);
    music::refresh();
    // Lyrics on the desktop: opens or closes its window to match the switch.
    music::desktop_lyrics::sync(&app);
    // Discord Rich Presence: starts or winds down its thread to match the switch.
    music::discord::sync();
    Ok(saved)
}

#[tauri::command(async)]
pub(crate) fn music_now(app: AppHandle) -> NowPlaying {
    crate::blocking::block_here(|| {
        started(&app);
        music::now()
    })
}

#[tauri::command(async)]
pub(crate) fn music_control(action: String, value: Option<f64>) -> Result<bool, String> {
    crate::blocking::block_here(|| {
        music::control(&action, value)
    })
}

#[tauri::command]
pub(crate) fn music_select_session(id: String) {
    music::select_session(&id);
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct SleepState {
    at_ms: Option<u64>,
    end_of_track: bool,
}

/// `minutes`: 0/None cancels; `end_of_track` pauses when the current track ends.
#[tauri::command]
pub(crate) fn music_sleep(minutes: Option<u32>, end_of_track: bool) -> SleepState {
    let s = music::set_sleep(minutes, end_of_track);
    music::refresh();
    SleepState { at_ms: s.at_ms, end_of_track: s.end_of_track }
}

#[tauri::command(async)]
pub(crate) fn music_lyrics() -> lyrics::LyricsResult {
    crate::blocking::block_here(|| {
        let cfg = music::config();
        if !cfg.enabled || !cfg.lyrics {
            return lyrics::LyricsResult { source: "none".into(), note: Some("Lyrics are off.".into()), ..Default::default() };
        }
        let n = music::now();
        let q = lyrics::Query { title: n.title, artist: n.artist, album: n.album, duration_ms: n.duration_ms };
        let dir = cfg.lyrics_folder.as_ref().map(std::path::PathBuf::from);
        lyrics::lookup(&q, dir.as_deref(), cfg.lyrics_lrclib)
    })
}

#[tauri::command]
pub(crate) fn music_lyrics_clear_cache() -> Result<(), String> {
    lyrics::clear_cache()?;
    music::translate::clear()
}

// ------------------------------------------------------------------------------- lyric timing

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct LyricOffset {
    /// This song's own nudge (ms, positive = lyrics earlier); added to the global Timing offset.
    song_ms: i64,
    /// The key it is saved under (follows the song across apps).
    key: String,
}

fn song_key_now() -> String {
    let n = music::now();
    music::offsets::song_key(&n.title, &n.artist)
}

/// The current song's saved lyric nudge.
#[tauri::command]
pub(crate) fn music_lyrics_offset() -> LyricOffset {
    let key = song_key_now();
    LyricOffset { song_ms: music::offsets::get(&key), key }
}

/// Moves the current song's lyrics by `steps` × 0.5 s (positive = earlier) and saves it.
#[tauri::command]
pub(crate) fn music_lyrics_nudge(steps: i64) -> Result<LyricOffset, String> {
    let key = song_key_now();
    let song_ms = music::offsets::nudge(&key, steps)?;
    Ok(LyricOffset { song_ms, key })
}

#[tauri::command]
pub(crate) fn music_lyrics_offset_reset() -> Result<LyricOffset, String> {
    let key = song_key_now();
    music::offsets::reset(&key)?;
    Ok(LyricOffset { song_ms: 0, key })
}

// ------------------------------------------------------------------------------- translations

/// A saved translation for this key (made by the UI from the lines and the language), if any.
#[tauri::command]
pub(crate) fn music_translation_get(key: String) -> Option<music::translate::Translation> {
    music::translate::get(&key)
}

/// Saves a translation the UI got from Lens's AI, so the song isn't sent again.
#[tauri::command]
pub(crate) fn music_translation_put(key: String, translation: music::translate::Translation) -> Result<(), String> {
    music::translate::put(&key, translation)
}

// ------------------------------------------------------------------------------- Discord

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct DiscordStatus {
    /// "Off", "Waiting for the Discord app", "Connected to Discord", or what went wrong.
    status: String,
    /// The pipe names Lens looks for (local only).
    pipes: Vec<String>,
}

#[tauri::command]
pub(crate) fn music_discord_status() -> DiscordStatus {
    music::discord::sync();
    DiscordStatus { status: music::discord::status(), pipes: music::discord::pipe_paths().into_iter().take(1).collect() }
}

// ------------------------------------------------------------------------------- Immersive

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ImmersiveEvent {
    on: bool,
    /// What opened it ("nowplaying" | "dock" | "command"), so the artwork can grow from there.
    from: String,
}

#[cfg(windows)]
fn front_window_state() -> (bool, bool) {
    use windows::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowThreadProcessId};
    let fg = unsafe { GetForegroundWindow() };
    let fullscreen = crate::win_focus_dim::is_window_fullscreen(fg);
    let mut pid = 0u32;
    unsafe {
        GetWindowThreadProcessId(fg, Some(&mut pid));
    }
    (fullscreen, pid == std::process::id())
}

#[cfg(not(windows))]
fn front_window_state() -> (bool, bool) {
    (false, true)
}

/// Opens Immersive: the Now Playing window, full screen on the monitor under the pointer. Refuses
/// when a fullscreen app or game that isn't Lens is in front.
#[tauri::command]
pub(crate) fn music_immersive_open(app: AppHandle, from: Option<String>) -> Result<(), String> {
    use tauri::Emitter;
    let (fullscreen, lens) = front_window_state();
    music::immersive::may_open(fullscreen, lens).map_err(str::to_string)?;
    let from = match from.as_deref() {
        Some("dock") => "dock",
        Some("command") => "command",
        _ => "nowplaying",
    }
    .to_string();
    let from2 = from.clone();
    let Some(win) = crate::app::setup::ensure_window(&app, music::immersive::LABEL, move |a| {
        let _ = music_immersive_open(a, Some(from2));
    }) else {
        return Ok(()); // being built; this runs again when the page is ready
    };
    let monitor = music::immersive::pick_monitor(
        app.cursor_position().ok().and_then(|p| app.monitor_from_point(p.x, p.y).ok().flatten()),
        None,
    )
    .or_else(|| app.primary_monitor().ok().flatten());
    if let Some(m) = monitor {
        // Out of full screen first, so the move lands on the right monitor.
        let _ = win.set_fullscreen(false);
        let _ = win.set_position(tauri::PhysicalPosition::new(m.position().x, m.position().y));
    }
    let _ = win.set_fullscreen(true);
    let _ = win.show();
    let _ = win.set_focus();
    // Remembered too, for a page that mounts after the event (first build, reload).
    *IMMERSIVE_PENDING.lock().unwrap_or_else(|e| e.into_inner()) = Some(from.clone());
    let _ = app.emit_to(music::immersive::LABEL, music::immersive::EVENT, ImmersiveEvent { on: true, from });
    Ok(())
}

static IMMERSIVE_PENDING: Mutex<Option<String>> = Mutex::new(None);

/// What opened Immersive, if the page hasn't picked it up yet (and forgets it).
#[tauri::command]
pub(crate) fn music_immersive_pending() -> Option<String> {
    IMMERSIVE_PENDING.lock().unwrap_or_else(|e| e.into_inner()).take()
}

/// Leaves Immersive: out of full screen; the window stays as the normal Now Playing window when
/// Immersive was opened from there, otherwise it hides.
#[tauri::command]
pub(crate) fn music_immersive_close(app: AppHandle, keep_window: bool) {
    use tauri::Manager;
    IMMERSIVE_PENDING.lock().unwrap_or_else(|e| e.into_inner()).take();
    if let Some(win) = app.get_webview_window(music::immersive::LABEL) {
        let _ = win.set_fullscreen(false);
        if !keep_window {
            let _ = win.hide();
        }
    }
}

// Async: it reads files (and Spotify's tokens) from disk; on the main thread it held every
// Lens window for up to 10 s on a busy PC (CAMPTOP, 2026-12-16).
#[tauri::command(async)]
pub(crate) fn music_history() -> Vec<music::history::Played> {
    if music::config().history {
        music::history::with_art(music::history::load())
    } else {
        Vec::new()
    }
}

#[tauri::command]
pub(crate) fn music_history_clear() -> Result<(), String> {
    music::history::clear()
}

// ------------------------------------------------------------------------------- catalogue

/// An artist page's details from open music databases (`music/catalog.rs`); `off` when the
/// setting is off. The photo comes as a data URL.
#[tauri::command(async)]
pub(crate) fn music_catalog_artist(name: String) -> music::catalog::ArtistInfo {
    crate::blocking::block_here(|| {
        if !music::config().catalog {
            return music::catalog::ArtistInfo { off: true, ..Default::default() };
        }
        let mut a = music::catalog::artist(&name);
        if let Some(p) = a.photo.as_mut() {
            match music::catalog::image_data_url(&p.image) {
                Some(url) => p.image = url,
                None => a.photo = None,
            }
        }
        a
    })
}

/// An album page's details: year, kind and the full track list.
#[tauri::command(async)]
pub(crate) fn music_catalog_album(album: String, artist: String) -> music::catalog::AlbumInfo {
    crate::blocking::block_here(|| {
        if !music::config().catalog {
            return music::catalog::AlbumInfo { off: true, ..Default::default() };
        }
        music::catalog::album(&album, &artist)
    })
}

/// A release group's front cover (Cover Art Archive, 250 px) as a data URL, or null.
#[tauri::command(async)]
pub(crate) fn music_catalog_cover(mbid: String) -> Option<String> {
    crate::blocking::block_here(|| if music::config().catalog { music::catalog::cover(&mbid) } else { None })
}

/// Forgets every saved artist and album detail and picture.
#[tauri::command]
pub(crate) fn music_catalog_clear() -> Result<(), String> {
    music::catalog::clear()
}

/// Speaker peak level 0..1 for the audio-reactive scene (only when that option is on).
#[tauri::command]
pub(crate) fn music_level() -> f32 {
    let c = music::config();
    if c.enabled && c.scene_reactive {
        music::levels::peak()
    } else {
        0.0
    }
}

/// Speaker peak level 0..1 for the Dock music pop-out's sound glow and level meter, Immersive's
/// glow and the Now playing window's live cover. It works with Music off (the pop-out uses
/// Windows' media session directly) and answers 0 when all of them are turned off. Each asks only
/// while it is on screen and something is playing.
#[tauri::command]
pub(crate) fn music_glow_level() -> f32 {
    let c = music::config();
    if c.sound_glow || c.level_meter || c.immersive_glow || c.live_visual {
        music::levels::peak()
    } else {
        0.0
    }
}

/// The answer to "Cover Spotify with Lens Music?" from the Notification Overlay (or Settings).
#[tauri::command]
pub(crate) fn music_spotify_overlay_answer(app: AppHandle, yes: bool) -> Result<(), String> {
    music::spotify_overlay::answer(&app, yes)
}

/// The pop-out's search button: opens Spotify's own search (a fixed link, nothing user-typed).
#[tauri::command]
pub(crate) fn music_open_search() -> Result<(), String> {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        std::process::Command::new("explorer.exe")
            .arg(MUSIC_SEARCH_URI)
            .creation_flags(0x0800_0000)
            .spawn()
            .map(|_| ())
            .map_err(|_| "Couldn't open Spotify search.".to_string())
    }
    #[cfg(not(windows))]
    {
        Err("Only available on Windows.".into())
    }
}

/// Spotify's search page (opens the desktop app when it is installed).
pub(crate) const MUSIC_SEARCH_URI: &str = "spotify:search";

// ------------------------------------------------------------------------------- Spicetify

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct TokensIn {
    base: String,
    accent: String,
    light: bool,
    radius: u32,
}

impl From<TokensIn> for spicetify::LensTokens {
    fn from(t: TokensIn) -> Self {
        spicetify::LensTokens { base: t.base, accent: t.accent, light: t.light, radius: t.radius }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct SpicetifyPreview {
    color_ini: String,
    user_css: String,
    installed: bool,
    themes_dir: Option<String>,
    instructions: Vec<String>,
}

#[tauri::command]
pub(crate) fn music_spicetify_preview(tokens: TokensIn) -> SpicetifyPreview {
    let t: spicetify::LensTokens = tokens.into();
    let (installed, dir) = spicetify::detect();
    SpicetifyPreview {
        color_ini: spicetify::color_ini(&t),
        user_css: spicetify::user_css(&t),
        installed,
        themes_dir: dir.map(|d| d.join("Lens").display().to_string()),
        instructions: spicetify::instructions(installed),
    }
}

/// Writes the theme to %APPDATA%\LensUI\music\spicetify\Lens. When `install` is true (the
/// user confirmed in the card) it also copies the two files into
/// %APPDATA%\spicetify\Themes\Lens — that one folder only. It never runs Spicetify.
#[tauri::command]
pub(crate) fn music_spicetify_export(tokens: TokensIn, install: bool) -> Result<Vec<String>, String> {
    let t: spicetify::LensTokens = tokens.into();
    let ini = spicetify::color_ini(&t);
    let css = spicetify::user_css(&t);
    spicetify::validate_css(&css)?;
    let mut written = Vec::new();
    let own = crate::config::config_dir().join("music").join("spicetify").join("Lens");
    let mut targets = vec![own];
    if install {
        let (_, dir) = spicetify::detect();
        let dir = dir.ok_or("Couldn't find your AppData folder.")?;
        targets.push(dir.join("Lens"));
    }
    for d in targets {
        std::fs::create_dir_all(&d).map_err(|_| format!("Couldn't create {}", d.display()))?;
        std::fs::write(d.join("color.ini"), &ini).map_err(|_| "Couldn't write color.ini".to_string())?;
        std::fs::write(d.join("user.css"), &css).map_err(|_| "Couldn't write user.css".to_string())?;
        written.push(d.display().to_string());
    }
    Ok(written)
}

// ------------------------------------------------------------------------------- Spotify

/// One sign-in in progress. The loopback listener is held from "Connect" until the reply arrives.
struct PendingSpotify {
    client_id: String,
    verifier: String,
    state: String,
    loopback: spotify::Loopback,
}

static PENDING: Mutex<Option<PendingSpotify>> = Mutex::new(None);

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct SpotifyStatus {
    connected: bool,
    client_id: Option<String>,
    redirect_uri: &'static str,
    /// The usual redirect address first, then the fallbacks used when its port is busy.
    redirect_uris: Vec<String>,
    scopes: Vec<(String, String)>,
}

// Async: it reads files (and Spotify's tokens) from disk; on the main thread it held every
// Lens window for up to 10 s on a busy PC (CAMPTOP, 2026-12-16).
#[tauri::command(async)]
pub(crate) fn music_spotify_status() -> SpotifyStatus {
    let t = spotify::load_tokens();
    SpotifyStatus {
        connected: t.is_some(),
        client_id: t.map(|t| t.client_id),
        redirect_uri: spotify::REDIRECT_URI,
        redirect_uris: spotify::redirect_uris(),
        scopes: spotify::SCOPES.iter().map(|(a, b)| (a.to_string(), b.to_string())).collect(),
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct SpotifyBegin {
    /// Spotify's consent page, for the UI to open in the browser.
    url: String,
    /// The address Spotify will send the sign-in back to (this PC only).
    redirect_uri: String,
    /// Set when the usual port was busy and a fallback is in use: what to do if Spotify refuses.
    notice: Option<String>,
}

/// Starts a sign-in: binds the loopback port first (the usual one, or a fallback when it is busy)
/// and returns Spotify's consent page for that address. Fails with a plain message when every port
/// is in use, before any browser opens.
#[tauri::command]
pub(crate) fn music_spotify_begin(client_id: String) -> Result<SpotifyBegin, String> {
    let id = client_id.trim().to_string();
    if !spotify::valid_client_id(&id) {
        return Err("A Spotify client ID is 32 letters and numbers (from developer.spotify.com/dashboard).".into());
    }
    let mut pending = PENDING.lock().unwrap_or_else(|e| e.into_inner());
    // An earlier attempt that never finished still holds its port: let it go first.
    *pending = None;
    let loopback = spotify::bind_loopback()?;
    let verifier = spotify::new_verifier();
    let state = spotify::new_verifier().chars().take(16).collect::<String>();
    let redirect_uri = loopback.redirect_uri();
    let url = spotify::authorize_url(&id, &verifier, &state, &redirect_uri);
    let notice = loopback.is_fallback().then(|| spotify::fallback_notice(loopback.port));
    *pending = Some(PendingSpotify { client_id: id, verifier, state, loopback });
    Ok(SpotifyBegin { url, redirect_uri, notice })
}

/// Waits up to 3 minutes for the browser redirect, then stores the tokens (DPAPI).
#[tauri::command(async)]
pub(crate) fn music_spotify_finish() -> Result<(), String> {
    crate::blocking::block_here(|| {
        let p = PENDING.lock().unwrap_or_else(|e| e.into_inner()).take().ok_or("Start connecting Spotify first.")?;
        let redirect = p.loopback.redirect_uri();
        let code = spotify::wait_for_code(p.loopback, &p.state, std::time::Duration::from_secs(180))?;
        let tokens = spotify::exchange_code(&p.client_id, &code, &p.verifier, &redirect)?;
        spotify::save_tokens(&tokens)
    })
}

#[tauri::command]
pub(crate) fn music_spotify_disconnect() -> Result<(), String> {
    spotify::disconnect()
}

#[tauri::command(async)]
pub(crate) fn music_spotify_queue() -> Result<spotify::Queue, String> {
    crate::blocking::block_here(|| {
        let q = spotify::get_queue()?;
        // Discord can show the album art when it has a web address for it: remember Spotify's.
        if let Some(img) = q.current.as_ref().and_then(|c| c.image.clone()) {
            music::discord::remember_art(&music::now().track_key, &img);
        }
        Ok(q)
    })
}

#[tauri::command(async)]
pub(crate) fn music_spotify_add(uri: String) -> Result<(), String> {
    crate::blocking::block_here(|| {
        spotify::add_to_queue(&uri)
    })
}

/// Plays a Lens playlist on Spotify, in order (optional Spotify connection, Premium).
#[tauri::command(async)]
pub(crate) fn music_spotify_play_list(songs: Vec<spotify::ListSong>) -> Result<spotify::ListPlayed, String> {
    crate::blocking::block_here(|| {
        spotify::play_list(&songs)
    })
}

#[tauri::command(async)]
pub(crate) fn music_spotify_playlists() -> Result<Vec<spotify::PlaylistItem>, String> {
    crate::blocking::block_here(|| {
        spotify::playlists()
    })
}

#[tauri::command(async)]
pub(crate) fn music_spotify_save(uri: String, saved: bool) -> Result<(), String> {
    crate::blocking::block_here(|| {
        spotify::set_saved(&uri, saved)
    })
}

/// Whether one Spotify item is in Liked Songs.
#[tauri::command(async)]
pub(crate) fn music_spotify_is_saved(uri: String) -> Result<bool, String> {
    crate::blocking::block_here(|| {
        spotify::is_saved(&uri)
    })
}

/// The track Spotify is playing and whether it's liked (null when nothing is playing).
#[tauri::command(async)]
pub(crate) fn music_spotify_current_like() -> Result<Option<spotify::CurrentLike>, String> {
    crate::blocking::block_here(|| {
        spotify::current_like()
    })
}

#[tauri::command(async)]
pub(crate) fn music_spotify_more(artist_id: String) -> Result<Vec<spotify::TrackItem>, String> {
    crate::blocking::block_here(|| {
        spotify::artist_albums(&artist_id)
    })
}

// ------------------------------------------------------------------------------- Last.fm

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct LastfmStatus {
    connected: bool,
    pending: bool,
    username: Option<String>,
}

#[tauri::command]
pub(crate) fn music_lastfm_status() -> LastfmStatus {
    let c = music::lastfm::load();
    LastfmStatus {
        connected: c.as_ref().is_some_and(|c| c.session_key.is_some()),
        pending: c.as_ref().is_some_and(|c| c.pending_token.is_some()),
        username: c.and_then(|c| c.username),
    }
}

#[tauri::command(async)]
pub(crate) fn music_lastfm_begin(api_key: String, secret: String) -> Result<String, String> {
    crate::blocking::block_here(|| {
        music::lastfm::begin(api_key.trim(), secret.trim())
    })
}

#[tauri::command(async)]
pub(crate) fn music_lastfm_finish() -> Result<String, String> {
    crate::blocking::block_here(|| {
        music::lastfm::finish()
    })
}

#[tauri::command]
pub(crate) fn music_lastfm_disconnect() -> Result<(), String> {
    music::lastfm::disconnect()
}

// ------------------------------------------------------------------------------- Lens Remote

fn tester_on(_app: &AppHandle) -> bool {
    crate::config::snapshot().tester.enabled
}

/// Starts Lens Remote on this PC's LAN address (Tester mode only; docs/MUSIC.md › Lens Remote).
#[tauri::command]
pub(crate) fn music_remote_start(app: AppHandle) -> Result<music::remote::RemoteInfo, String> {
    if !tester_on(&app) {
        return Err("Lens Remote is a Tester mode preview for now. Turn on Tester mode in Settings › Help & Feedback first.".into());
    }
    if !music::config().enabled {
        return Err("Turn on Lens Music first.".into());
    }
    music::ensure_started(&app);
    music::remote::start(music::config().remote_idle_min)
}

#[tauri::command]
pub(crate) fn music_remote_stop() -> music::remote::RemoteInfo {
    music::remote::stop();
    music::remote::info()
}

#[tauri::command]
pub(crate) fn music_remote_status() -> music::remote::RemoteInfo {
    music::remote::info()
}

/// A fresh one-time pairing code for another phone.
#[tauri::command(async)]
pub(crate) fn music_remote_pair() -> Result<music::remote::RemoteInfo, String> {
    crate::blocking::block_here(|| {
        music::remote::new_pairing()
    })
}

// ------------------------------------------------------------------------------- Equalizer APO

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct EqStatus {
    /// Equalizer APO's config folder was found.
    installed: bool,
    config_dir: Option<String>,
    /// The Lens preset in use ("" = Off).
    active: String,
    /// (id, name) of each preset.
    presets: Vec<(String, String)>,
    bands: Vec<u32>,
}

#[tauri::command]
pub(crate) fn music_eq_status() -> EqStatus {
    let dir = music::eq::config_dir();
    EqStatus {
        installed: dir.is_some(),
        active: dir.as_deref().map(music::eq::active_in).unwrap_or_default(),
        config_dir: dir.map(|d| d.display().to_string()),
        presets: music::eq::PRESETS.iter().map(|p| (p.id.to_string(), p.name.to_string())).collect(),
        bands: music::eq::BANDS.to_vec(),
    }
}

/// Switches Equalizer APO to a Lens preset, or "off" to take Lens's lines out again.
#[tauri::command]
pub(crate) fn music_eq_set(preset: String) -> Result<EqStatus, String> {
    let dir = music::eq::config_dir().ok_or("Equalizer APO isn't installed.")?;
    if preset == "off" {
        music::eq::off_in(&dir)?;
    } else {
        let p = music::eq::preset(&preset).ok_or("Unknown preset.")?;
        music::eq::apply_in(&dir, &music::eq::backup_path(), p)?;
    }
    Ok(music_eq_status())
}

/// Opens Equalizer APO's Configuration Editor (its own program), or its folder.
#[tauri::command]
pub(crate) fn music_eq_open_editor() -> Result<(), String> {
    let dir = music::eq::config_dir().ok_or("Equalizer APO isn't installed.")?;
    let editor = dir.parent().map(|p| p.join("Editor.exe")).filter(|p| p.is_file());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let target = editor.unwrap_or(dir);
        std::process::Command::new("explorer.exe").arg(target).creation_flags(0x0800_0000).spawn().map(|_| ()).map_err(|_| "Couldn't open Equalizer APO.".to_string())
    }
    #[cfg(not(windows))]
    {
        let _ = editor;
        Err("Only available on Windows.".into())
    }
}
