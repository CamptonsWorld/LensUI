//! Lens Browser state: spaces, folders, tabs, history and bookmarks.
//!
//! Everything here is plain data and pure functions so it can be unit-tested without a
//! webview. `host.rs` owns the live WebView2 child webviews and asks this module what to do
//! (which tab to show, which tabs to put to sleep).

use std::collections::HashSet;

use serde::{Deserialize, Serialize};

pub const STATE_VERSION: u32 = 1;
pub const HISTORY_CAP: usize = 5_000;
/// Idle minutes after which a hidden tab rests while the PC is short of memory.
pub const SHORT_SLEEP_MIN: u32 = 2;
pub const MAX_TITLE: usize = 300;
pub const MAX_URL: usize = 4_096;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Space {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub icon: Option<String>,
    #[serde(default)]
    pub color: Option<String>,
    /// Folder name under %APPDATA%\LensUI\browser\profiles\ — one WebView2 data folder per space,
    /// so cookies and logins never leak between spaces (or into the user's main browser).
    pub profile: String,
    /// Locked spaces hide their tabs until unlocked (Windows Hello when available).
    #[serde(default)]
    pub locked: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Folder {
    pub id: String,
    pub space_id: String,
    pub name: String,
    #[serde(default)]
    pub collapsed: bool,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "snake_case")]
pub enum TabLife {
    /// A WebView2 child exists for this tab.
    #[default]
    Live,
    /// The webview was closed to save memory; URL, title, zoom and scroll are kept.
    Sleeping,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Tab {
    pub id: String,
    pub space_id: String,
    #[serde(default)]
    pub folder_id: Option<String>,
    pub url: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub favicon: Option<String>,
    #[serde(default)]
    pub pinned: bool,
    #[serde(default)]
    pub muted: bool,
    #[serde(default)]
    pub audible: bool,
    #[serde(default)]
    pub life: TabLife,
    #[serde(default)]
    pub last_active_ms: u64,
    #[serde(default)]
    pub order: i64,
    #[serde(default = "one")]
    pub zoom: f64,
    #[serde(default)]
    pub scroll_y: f64,
    /// Small sidebar pill, e.g. "approve" while an agent action waits for the user.
    #[serde(default)]
    pub badge: Option<String>,
    /// Set when the tab was auto-archived or tidied away; archived tabs are hidden but searchable.
    #[serde(default)]
    pub archived_ms: Option<u64>,
    /// The page has unsaved form input or a file chosen for upload: never put it to sleep.
    #[serde(default)]
    pub busy: bool,
    /// A name the person gave the tab (Rename tab). None shows the page's own title.
    #[serde(default)]
    pub custom_title: Option<String>,
    /// The tab's volume in percent, 0–300 (over 100 boosts quiet pages). 100 leaves the page alone.
    #[serde(default = "full_volume")]
    pub volume: u16,
    /// A pinned tab's own page: closing the tab puts it away to this page (asleep, still pinned)
    /// instead of removing it, so it comes back every time, like a bookmark. None for unpinned tabs.
    #[serde(default)]
    pub pin_url: Option<String>,
    /// The title that goes with `pin_url`.
    #[serde(default)]
    pub pin_title: Option<String>,
}

fn one() -> f64 {
    1.0
}

fn full_volume() -> u16 {
    100
}

/// The loudest a tab can be boosted, in percent.
pub const MAX_VOLUME: u16 = 300;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct HistoryEntry {
    pub url: String,
    pub title: String,
    pub last_visit_ms: u64,
    pub visits: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Bookmark {
    pub id: String,
    pub url: String,
    pub title: String,
    pub created_ms: u64,
    /// Folder path from an import, e.g. "Bookmarks bar / Recipes".
    #[serde(default)]
    pub folder: Option<String>,
}

/// How Lens Browser looks ("Make it yours"). Separate from the Lens theme so the browser can be
/// tuned on its own; `accent: None` follows the Lens accent.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Appearance {
    /// "auto" | "light" | "dark"
    pub scheme: String,
    pub accent: Option<String>,
    /// 0–100. 0 turns the dither texture off.
    pub dither: u8,
    /// 0–100.
    pub grain: u8,
    /// "vertical" | "horizontal"
    pub tabs_layout: String,
    /// Horizontal tab style: "curved" | "joined" | "compact" | "dynamic" | "merged"
    /// (src/browser/tabModes.ts). "dynamic" is the toolbar-then-tabs layout Lens always had.
    pub tab_style: String,
    /// "compact" | "comfortable"
    pub density: String,
    /// "lens" | "system" | "mono" | "serif"
    pub typeface: String,
    /// The new-tab backdrop (src/browser/themes.ts BACKDROPS).
    pub backdrop: String,
    /// The stock theme last picked (src/browser/themes.ts STOCK_THEMES), shown as chosen.
    pub theme: Option<String>,
    /// Tint each tab with its site's colour.
    pub tab_tint: bool,
    /// How the vertical tab sidebar looks.
    pub sidebar: SidebarPrefs,
    /// How the reader view sets its text.
    pub reader: ReaderPrefs,
    /// The window frame: "unified" (Lens's traffic lights in the tab/toolbar row, no Windows
    /// title bar; the default) or "windows" (the standard Windows title bar).
    pub frame: String,
    /// The Dashboard's widgets on the new-tab page (the same list as the desktop). On by default.
    #[serde(default = "yes")]
    pub newtab_widgets: bool,
    /// Sites hidden from the new tab's "Most used" row, by host ("www." dropped). Missing in settings
    /// saved before it existed (= none hidden).
    pub newtab_hidden: Vec<String>,
    /// With tabs in the left pane, also a thin row of tabs under the address bar (Campton,
    /// 2026-12-05: "its row AND left pane"). On by default, also for settings saved before it.
    #[serde(default = "yes")]
    pub tab_row: bool,
    /// The tab row sits above the address bar instead of under it (setup and Make it yours).
    #[serde(default)]
    pub tab_row_above: bool,
    /// Layout presets and parts (src/browser/layout.ts). Defaults are today's layout.
    pub layout: LayoutPrefs,
    /// The new tab page's sections and widgets (src/browser/newTabPrefs.ts).
    pub newtab: NewTabPrefs,
    /// Your colours, key style and lines (src/browser/look.ts).
    pub look: LookPrefs,
}

/// Lens Browser colours and styles (Make it yours › Colours and style). Mirrors src/browser/look.ts.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct LookPrefs {
    /// "frame" | "page" | "raised" | "text" | "quiet" | "lines" -> "#rrggbb"
    pub colors: std::collections::BTreeMap<String, String>,
    /// "raised" | "flat"
    pub keys: String,
    /// "hairline" | "none" | "bold"
    pub borders: String,
}

impl Default for LookPrefs {
    fn default() -> Self {
        Self { colors: std::collections::BTreeMap::new(), keys: "raised".into(), borders: "hairline".into() }
    }
}

pub const LOOK_COLORS: [&str; 6] = ["frame", "page", "raised", "text", "quiet", "lines"];

/// Layout parts (Make it yours › Layout). Mirrors src/browser/layout.ts DEFAULT_LAYOUT.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct LayoutPrefs {
    /// "lens" | "top" | "side" | "sidebar" | "compact" | "rail" | "custom"
    pub preset: String,
    pub address_in_sidebar: bool,
    pub page_frame: bool,
    pub frame_gap: u8,
    pub frame_radius: u8,
    /// "start" | "end"
    pub lights: String,
    pub new_menu: bool,
    pub show_back: bool,
    pub show_forward: bool,
    pub show_reload: bool,
    pub show_bookmark: bool,
    pub show_reader: bool,
    pub show_tiles: bool,
    pub show_foot: bool,
    /// The top left of the pane: "you" (your picture, opens the You menu) or "lens" (the Lens mark).
    pub badge: String,
    /// The words beside the picture: "space" (default), "name" or "none".
    pub badge_label: String,
    /// Pinned tabs with side tabs and a tab row: "row" (icons in the row), "pane" (icons at the
    /// top of the pane) or "hidden" (shown only while one is open; still pinned, still in search).
    pub pins: String,
    /// Which end of the tab row pinned tabs sit at: "start" or "end". Mirrors layout.ts `pinSide`
    /// (it was TS-only before 0.7.2, so every save quietly dropped it back to "start").
    pub pin_side: String,
    /// A row of bookmarks under the address bar: "off" (default), "always" or "newtab" (only on the
    /// new tab page), like the bookmarks bar in other browsers.
    pub bookmarks_bar: String,
    pub advanced: bool,
}

impl Default for LayoutPrefs {
    fn default() -> Self {
        Self {
            preset: "lens".into(),
            address_in_sidebar: false,
            page_frame: false,
            frame_gap: 8,
            frame_radius: 10,
            lights: "end".into(),
            new_menu: false,
            show_back: true,
            show_forward: true,
            show_reload: true,
            show_bookmark: true,
            show_reader: true,
            show_tiles: true,
            show_foot: false,
            badge: "you".into(),
            badge_label: "space".into(),
            pins: "row".into(),
            pin_side: "start".into(),
            bookmarks_bar: "off".into(),
            advanced: false,
        }
    }
}

pub const LAYOUT_PRESETS: [&str; 7] = ["lens", "top", "side", "sidebar", "compact", "rail", "custom"];
pub const FRAME_PX_MAX: u8 = 20;

/// The new tab page (Make it yours › New tab). Mirrors src/browser/newTabPrefs.ts DEFAULT_NEWTAB.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct NewTabPrefs {
    /// Sections top to bottom; one not listed is hidden.
    pub order: Vec<String>,
    pub width: String,
    pub align: String,
    pub tiles: u8,
    pub tile_size: String,
    pub mark_size: u16,
    pub clock24: bool,
    pub clock_seconds: bool,
    pub clock_date: bool,
    pub clock_greeting: bool,
    pub clock_size: String,
    /// A small clock face beside the time.
    pub clock_face: bool,
    /// The weather beside the greeting (from the Dashboard's Weather widget, once added there).
    pub clock_weather: bool,
    pub note_tint: String,
    /// A faint field of stars behind the page that leans with the pointer.
    pub space: bool,
    /// The page takes on today's weather (src/browser/newTabPrefs.ts weatherMood).
    pub weather_look: bool,
}

pub const NEWTAB_SECTIONS: [&str; 7] = ["mark", "search", "used", "closed", "clock", "note", "widgets"];

impl Default for NewTabPrefs {
    fn default() -> Self {
        Self {
            order: NEWTAB_SECTIONS.iter().map(|s| s.to_string()).collect(),
            width: "medium".into(),
            align: "top".into(),
            tiles: 8,
            tile_size: "medium".into(),
            mark_size: 160,
            clock24: false,
            clock_seconds: false,
            clock_date: true,
            clock_greeting: true,
            clock_size: "medium".into(),
            clock_face: true,
            clock_weather: true,
            note_tint: "plain".into(),
            space: true,
            weather_look: true,
        }
    }
}

impl Default for Appearance {
    fn default() -> Self {
        Self {
            scheme: "auto".into(),
            accent: None,
            dither: 40,
            grain: 20,
            tabs_layout: "vertical".into(),
            tab_style: "dynamic".into(),
            density: "comfortable".into(),
            typeface: "lens".into(),
            backdrop: "halo".into(),
            theme: Some("lens".into()),
            tab_tint: false,
            sidebar: SidebarPrefs::default(),
            reader: ReaderPrefs::default(),
            frame: "unified".into(),
            newtab_widgets: true,
            newtab_hidden: Vec::new(),
            tab_row: true,
            tab_row_above: false,
            layout: LayoutPrefs::default(),
            newtab: NewTabPrefs::default(),
            look: LookPrefs::default(),
        }
    }
}

/// The most sites the new tab's "Most used" row keeps hidden.
pub const NEWTAB_HIDDEN_CAP: usize = 64;

/// Window frames for Lens Browser (src/browser/windowFrame.ts FRAMES).
pub const FRAMES: [&str; 2] = ["unified", "windows"];

/// New-tab backdrops (src/browser/themes.ts BACKDROPS; a test keeps the two lists equal).
pub const BACKDROPS: [&str; 13] = ["none", "halo", "aurora", "dusk", "ocean", "forest", "ember", "spectrum", "grid", "drift", "tide", "picture", "glow"];

pub const READER_SIZE_MIN: u8 = 14;
pub const READER_SIZE_MAX: u8 = 26;

/// The reader view (a page's text set by Lens, with nothing loaded from the network).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct ReaderPrefs {
    /// Text size in px, 14–26.
    pub size: u8,
    /// Column width: "narrow" | "medium" | "wide"
    pub width: String,
    /// "serif" | "sans"
    pub face: String,
}

impl Default for ReaderPrefs {
    fn default() -> Self {
        Self { size: 18, width: "medium".into(), face: "serif".into() }
    }
}

/// The vertical tab sidebar: width, full or icon "stack", which side, how tabs are grouped, and
/// which of the lighter sections show.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct SidebarPrefs {
    /// 200–440 px (full mode), the range the pane's edge drags through (src/browser/api.ts
    /// SIDEBAR_WIDTH; src/__tests__/browserSettingsSave.test.ts keeps the two equal).
    pub width: u16,
    /// "full" | "stack" (favicons only)
    pub mode: String,
    /// "left" | "right"
    pub side: String,
    /// "time" (Today / Earlier) | "site" | "none"
    pub group: String,
    pub show_chats: bool,
    pub show_media: bool,
    pub show_spaces: bool,
    /// Lens home: pinned apps as big tiles and Lens chat in the sidebar.
    pub home: bool,
}

pub const SIDEBAR_WIDTH_MIN: u16 = 200;
pub const SIDEBAR_WIDTH_MAX: u16 = 440;

impl Default for SidebarPrefs {
    fn default() -> Self {
        Self { width: 272, mode: "full".into(), side: "left".into(), group: "time".into(), show_chats: true, show_media: true, show_spaces: true, home: false }
    }
}

/// "AI only if you want it": one master switch plus per-feature switches. With `enabled` off
/// every AI affordance in Lens Browser is hidden.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct BrowserAi {
    pub enabled: bool,
    pub agent_in_new_tabs: bool,
    pub page_summaries: bool,
    pub ask_in_address_bar: bool,
    pub transcripts: bool,
    /// Which AI answers in Lens Browser: "" follows Lens Magic's choice; "local", "claude",
    /// "chatgpt" or "gemini" picks one for the browser (src/browser/hookups.ts).
    pub engine: String,
    /// What a task on a page may do (Settings › AI › Tasks on pages). Every task starts with
    /// these; Lens Core checks each step against them (gating.rs). Missing in older settings:
    /// the safe defaults (submit asks first, payments blocked).
    pub task_caps: super::gating::Capabilities,
}

impl Default for BrowserAi {
    fn default() -> Self {
        Self { enabled: true, agent_in_new_tabs: false, page_summaries: true, ask_in_address_bar: true, transcripts: true, engine: String::new(), task_caps: super::gating::Capabilities::default() }
    }
}

/// Save downloads with this extension into `folder` (an existing folder) instead of Downloads.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DownloadRule {
    pub ext: String,
    pub folder: String,
}

/// Picks the rule for a file name (case-insensitive extension match).
pub fn rule_for<'a>(rules: &'a [DownloadRule], file: &str) -> Option<&'a DownloadRule> {
    let ext = file.rsplit_once('.').map(|(_, e)| e.to_ascii_lowercase())?;
    rules.iter().find(|r| r.ext.trim_start_matches('.').eq_ignore_ascii_case(&ext))
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ClosedTab {
    pub tab: Tab,
    pub closed_ms: u64,
}

#[derive(Debug, Clone, Default, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TidyReport {
    pub duplicates_closed: usize,
    pub archived: usize,
}

pub const CLOSED_CAP: usize = 25;

pub fn valid_hex(s: &str) -> bool {
    s.len() == 7 && s.starts_with('#') && s[1..].chars().all(|c| c.is_ascii_hexdigit())
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct BrowserSettings {
    /// Put inactive tabs to sleep after this many minutes (0 = never).
    pub sleep_after_min: u32,
    /// Keep at most this many live webviews; older tabs sleep first.
    pub max_live_tabs: usize,
    pub search_url: String,
    /// Block top-level navigation to hosts on the small built-in tracker/ad list.
    pub block_trackers: bool,
    /// Right-click shows Lens's menu; Shift+right-click always shows the page's own.
    pub lens_context_menu: bool,
    pub default_zoom: f64,
    #[serde(default)]
    pub appearance: Appearance,
    #[serde(default)]
    pub ai: BrowserAi,
    /// Archive unpinned tabs not opened for this many days (0 = never).
    #[serde(default = "fourteen")]
    pub archive_after_days: u32,
    #[serde(default)]
    pub download_rules: Vec<DownloadRule>,
    /// Tiny Lens buttons beside tweets, YouTube's player, videos, images, 3D models, code and
    /// downloads (docs/IN_PAGE_LENS.md). Off until the person turns it on.
    #[serde(default)]
    pub page_marks: bool,
    /// Zoom remembered per site (host → factor). A site opens at the size it was last set to.
    #[serde(default)]
    pub site_zoom: std::collections::BTreeMap<String, f64>,
    /// Sites (registrable domains) where "Lens blocks ads and trackers" is turned off.
    #[serde(default)]
    pub blocking_allow: Vec<String>,
    /// Fetch real site icons (once per site, from the site itself). On by default.
    #[serde(default = "yes")]
    pub favicons: bool,
    /// The Lens Browser setup (first open) was finished or skipped. People who already have
    /// tabs never see it on upgrade (`repair`).
    #[serde(default)]
    pub setup_seen: bool,
    /// "Send links from <app or site> to <space>" (applied when a link arrives from outside).
    #[serde(default)]
    pub link_rules: Vec<LinkRule>,
    /// Magic snip: hold the right mouse button on a page, then drag over anything, for the
    /// actions that fit what's there. A quick right-click is unchanged. On by default.
    #[serde(default = "yes")]
    pub magic_hold: bool,
    /// Mini player: a video that's playing keeps going in a small floating window when you
    /// switch to another tab, and goes back into the page when you return. On by default.
    #[serde(default = "yes")]
    pub auto_pip: bool,
    /// Site buttons: a small bar on YouTube's player and on X and Reddit posts (transcript,
    /// video save, copy, summarise). Its own switch, apart from the Lens right-click menu. On by default.
    #[serde(default = "yes")]
    pub site_buttons: bool,
    /// Privacy, site defaults, passwords and forms, downloads, start-up and accessibility
    /// (browser/prefs.rs), flat in the saved file.
    #[serde(flatten, default)]
    pub prefs: super::prefs::BrowserPrefs,
    /// Search suggestions from the search engine as you type in the address bar. Off by
    /// default: until it is on, nothing typed leaves this PC before Enter (`suggest_endpoint`).
    #[serde(default)]
    pub search_suggest: bool,
    /// Where you land after closing the open tab: "beside" (the next tab down or along, else the
    /// one before; the default, like Chrome, Edge and Firefox) or "recent" (the tab you used last).
    /// Either way a tab you just opened goes back to the tab you opened it from, and a pinned tab
    /// is never woken up unless you were on it.
    #[serde(default = "beside")]
    pub after_close: String,
    /// Closing a pinned tab puts it back on its own page (true, default) or keeps the page it was on.
    #[serde(default = "yes")]
    pub pin_close_resets: bool,
}

fn beside() -> String {
    "beside".into()
}

/// One link rule. `when`: "domain" (the link's host or a subdomain), "contains" (text in the
/// address) or "app" (the app the link came from, by its program name).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LinkRule {
    pub id: String,
    pub when: String,
    pub value: String,
    pub space_id: String,
}

pub const LINK_RULES_CAP: usize = 200;

/// Cleans a rule's value for its kind; None when it can't be used.
pub fn clean_rule_value(when: &str, value: &str) -> Option<String> {
    let v = value.trim();
    let out = match when {
        "domain" => {
            let l = v.to_ascii_lowercase();
            let l = l.split("://").last().unwrap_or("");
            let host = l.split(['/', '?', '#', ':']).next().unwrap_or("").trim_start_matches("*.").trim_start_matches("www.").trim_end_matches('.');
            if host.contains('.') && host.chars().all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-') { host.to_string() } else { return None }
        }
        "contains" => v.to_lowercase(),
        "app" => {
            let name = v.rsplit(['\\', '/']).next().unwrap_or(v).to_lowercase();
            name.trim_end_matches(".exe").to_string()
        }
        _ => return None,
    };
    (!out.is_empty() && out.chars().count() <= 200).then_some(out)
}

/// The space a link goes to: the first rule that matches. `source_app` is the program the link
/// came from ("slack", "Teams.exe"…), when known.
pub fn route_link<'a>(rules: &'a [LinkRule], url: &str, source_app: Option<&str>) -> Option<&'a str> {
    let host = super::filter::host_of(url).unwrap_or_default();
    let lower = url.to_lowercase();
    let app = source_app.map(|a| a.rsplit(['\\', '/']).next().unwrap_or(a).to_lowercase().trim_end_matches(".exe").to_string());
    rules
        .iter()
        .find(|r| match r.when.as_str() {
            "domain" => !host.is_empty() && (host == r.value || host.ends_with(&format!(".{}", r.value))),
            "contains" => lower.contains(&r.value),
            "app" => app.as_deref() == Some(r.value.as_str()),
            _ => false,
        })
        .map(|r| r.space_id.as_str())
}

fn yes() -> bool {
    true
}

/// Horizontal tab styles (mirrors `TAB_STYLES` in src/browser/tabModes.ts).
pub const TAB_STYLES: &[&str] = &["curved", "joined", "compact", "dynamic", "merged"];

/// Most sites on the blocking allow list.
pub const BLOCKING_ALLOW_CAP: usize = 500;

/// Most sites whose zoom is remembered; the map is cleared of defaults as it goes.
pub const SITE_ZOOM_CAP: usize = 500;

fn fourteen() -> u32 {
    14
}

impl Default for BrowserSettings {
    fn default() -> Self {
        Self {
            sleep_after_min: 15,
            max_live_tabs: 6,
            search_url: "https://duckduckgo.com/?q={q}".into(),
            block_trackers: true,
            lens_context_menu: true,
            default_zoom: 1.0,
            appearance: Appearance::default(),
            ai: BrowserAi::default(),
            archive_after_days: 14,
            download_rules: vec![],
            page_marks: false,
            site_zoom: Default::default(),
            blocking_allow: vec![],
            favicons: true,
            setup_seen: false,
            link_rules: vec![],
            magic_hold: true,
            auto_pip: true,
            site_buttons: true,
            prefs: Default::default(),
            search_suggest: false,
            after_close: beside(),
            pin_close_resets: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct BrowserState {
    pub version: u32,
    pub spaces: Vec<Space>,
    pub folders: Vec<Folder>,
    pub tabs: Vec<Tab>,
    pub active_space: String,
    #[serde(default)]
    pub active_tab: Option<String>,
    #[serde(default)]
    pub bookmarks: Vec<Bookmark>,
    #[serde(default)]
    pub settings: BrowserSettings,
    #[serde(default)]
    pub next_id: u64,
    /// Recently closed tabs, newest last (Ctrl+Shift+T).
    #[serde(default)]
    pub closed: Vec<ClosedTab>,
    /// Site permissions answered "on this site" or "Block": origin → kind → allowed.
    #[serde(default)]
    pub site_permissions: std::collections::BTreeMap<String, std::collections::BTreeMap<String, bool>>,
    /// Split views: two tabs shown side by side while either is active.
    #[serde(default)]
    pub splits: Vec<Split>,
    /// (new tab, the tab it was opened from): a tab opened in front remembers where you were, so
    /// closing it straight away takes you back there (like Chrome's opener). Forgotten as soon as
    /// you pick another tab. Not saved.
    #[serde(skip)]
    pub came_from: Option<(String, String)>,
}

/// Tabs side by side: two, or up to four on one page (2026-12-06, Campton). `left` takes `ratio`
/// of the width; `more` holds the third and fourth tabs (see `split_tiles`).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Split {
    pub left: String,
    pub right: String,
    #[serde(default = "half")]
    pub ratio: f64,
    #[serde(default)]
    pub more: Vec<String>,
}

/// The most tabs one split shows.
pub const SPLIT_MAX_TABS: usize = 4;

impl Split {
    /// Every tab in the split, in reading order: left, right, then the extras.
    pub fn members(&self) -> Vec<&String> {
        let mut v = vec![&self.left, &self.right];
        v.extend(self.more.iter());
        v
    }
    pub fn has(&self, tab: &str) -> bool {
        self.left == tab || self.right == tab || self.more.iter().any(|m| m == tab)
    }
}

fn half() -> f64 {
    0.5
}

pub const SPLIT_MIN: f64 = 0.2;
pub const SPLIT_MAX: f64 = 0.8;
/// Logical pixels between the two pages (the frame draws the divider there).
pub const SPLIT_GAP: f64 = 6.0;

/// Where the two pages of a split go inside the content rectangle `(x, y, w, h)`.
/// Edges are rounded to whole logical pixels so the two pages never overlap or leave a seam
/// wider than the gap at any DPI.
/// Where `n` tabs (2–4) of a split go: two side by side; three with the first on the left and two
/// stacked on the right; four in a grid (left column: first and third, right column: second and
/// fourth). The column edge follows `ratio`, rows split evenly, with the same gap everywhere.
pub fn split_tiles(x: f64, y: f64, w: f64, h: f64, ratio: f64, n: usize) -> Vec<(f64, f64, f64, f64)> {
    let (l, r) = split_rects(x, y, w, h, ratio);
    let stack = |(cx, cy, cw, ch): (f64, f64, f64, f64)| {
        let th = ((ch - SPLIT_GAP).max(2.0) / 2.0).round().max(1.0);
        let by = (cy + th + SPLIT_GAP).round();
        ((cx, cy, cw, th), (cx, by, cw, (cy + ch - by).max(1.0)))
    };
    match n {
        0 | 1 => vec![(x, y, w.max(1.0), h.max(1.0))],
        2 => vec![l, r],
        3 => {
            let (rt, rb) = stack(r);
            vec![l, rt, rb]
        }
        _ => {
            let (lt, lb) = stack(l);
            let (rt, rb) = stack(r);
            vec![lt, rt, lb, rb]
        }
    }
}

pub fn split_rects(x: f64, y: f64, w: f64, h: f64, ratio: f64) -> ((f64, f64, f64, f64), (f64, f64, f64, f64)) {
    let ratio = if ratio.is_finite() { ratio.clamp(SPLIT_MIN, SPLIT_MAX) } else { 0.5 };
    let usable = (w - SPLIT_GAP).max(2.0);
    let lw = (usable * ratio).round().max(1.0);
    let rx = (x + lw + SPLIT_GAP).round();
    let rw = (x + w - rx).max(1.0);
    ((x, y, lw, h.max(1.0)), (rx, y, rw, h.max(1.0)))
}

impl Default for BrowserState {
    fn default() -> Self {
        let mut s = Self {
            version: STATE_VERSION,
            spaces: vec![],
            folders: vec![],
            tabs: vec![],
            active_space: String::new(),
            active_tab: None,
            bookmarks: vec![],
            settings: BrowserSettings::default(),
            next_id: 1,
            closed: vec![],
            site_permissions: Default::default(),
            splits: vec![],
            came_from: None,
        };
        let id = s.add_space("Personal");
        s.active_space = id;
        s
    }
}

/// What the address bar was given.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(tag = "kind", content = "value", rename_all = "snake_case")]
pub enum Address {
    Url(String),
    Search(String),
    Ask(String),
}

/// Classifies address-bar input: a URL, a web search, or an "ask" for the AI.
/// `ask …`, `? …` and `/ask …` go to the AI; anything that looks like a host or has a scheme is a
/// URL; everything else is a search.
pub fn classify_address(input: &str, search_url: &str) -> Option<Address> {
    let t = input.trim();
    if t.is_empty() {
        return None;
    }
    let lower = t.to_ascii_lowercase();
    if matches!(lower.as_str(), "ask" | "/ask" | "?") {
        return None;
    }
    for p in ["ask ", "/ask ", "? "] {
        if lower.starts_with(p) {
            let q = t[p.len()..].trim();
            return if q.is_empty() { None } else { Some(Address::Ask(q.to_string())) };
        }
    }
    if lower.starts_with("https://") || lower.starts_with("http://") {
        return Some(Address::Url(t.to_string()));
    }
    // Only web schemes are opened; anything else (file:, javascript:, data:, ms-settings: …)
    // becomes a search so the address bar can never launch a local handler.
    if let Some(i) = lower.find(':') {
        let scheme = &lower[..i];
        if !scheme.is_empty() && scheme.chars().all(|c| c.is_ascii_alphanumeric() || "+-.".contains(c)) && !lower[i..].starts_with(":/") && !looks_like_host_port(&lower) {
            return Some(Address::Search(search(search_url, t)));
        }
    }
    if !t.contains(' ') && (looks_like_host(&lower) || is_localhost_prefix(&lower)) {
        let host = host_of_input(&lower);
        let scheme = if is_local_host(host) { "http" } else { "https" };
        return Some(Address::Url(format!("{scheme}://{t}")));
    }
    Some(Address::Search(search(search_url, t)))
}

fn is_localhost_prefix(s: &str) -> bool {
    s == "localhost" || ["localhost:", "localhost/", "localhost?", "localhost#"].iter().any(|p| s.starts_with(p))
}

/// The host part of typed input: before any path, query, fragment or port.
fn host_of_input(s: &str) -> &str {
    let host = s.split(['/', '?', '#']).next().unwrap_or("");
    host.rsplit_once(':').filter(|(_, p)| p.chars().all(|c| c.is_ascii_digit())).map(|(h, _)| h).unwrap_or(host)
}

/// Four numbers, each 0-255 (3.14 and v1.2.3 are not addresses). Mirrors `isIPv4` in model.ts.
pub fn is_ipv4(host: &str) -> bool {
    let p: Vec<&str> = host.split('.').collect();
    p.len() == 4 && p.iter().all(|x| !x.is_empty() && x.len() <= 3 && x.chars().all(|c| c.is_ascii_digit()) && x.parse::<u16>().map(|n| n <= 255).unwrap_or(false))
}

/// Home network and this PC get http: routers, NAS boxes and dev servers rarely have https.
pub fn is_local_host(host: &str) -> bool {
    if host == "localhost" || [".local", ".lan", ".internal", ".home.arpa"].iter().any(|s| host.ends_with(s)) {
        return true;
    }
    if !is_ipv4(host) {
        return false;
    }
    let n: Vec<u16> = host.split('.').filter_map(|x| x.parse().ok()).collect();
    n[0] == 127 || n[0] == 10 || (n[0] == 192 && n[1] == 168) || (n[0] == 172 && (16..=31).contains(&n[1])) || (n[0] == 169 && n[1] == 254)
}

/// Bare file names (readme.md, node.js) are searched, not opened. Mirrors `isFileName` in model.ts.
const FILE_ENDINGS: &[&str] = &["md", "js", "mjs", "ts", "tsx", "jsx", "txt", "json", "py", "css", "html", "htm", "pdf", "png", "jpg", "jpeg", "gif", "svg", "webp", "zip", "exe", "dll", "csv", "log", "yml", "yaml", "toml", "mp3", "mp4", "mov", "docx", "xlsx", "pptx", "bat", "ps1", "ini", "cfg", "lock", "java", "cpp", "go", "rb", "php", "sql"];
fn is_file_name(host: &str) -> bool {
    let parts: Vec<&str> = host.split('.').collect();
    parts.len() == 2 && FILE_ENDINGS.contains(&parts[1])
}

fn looks_like_host_port(s: &str) -> bool {
    let host = s.split('/').next().unwrap_or("");
    match host.rsplit_once(':') {
        Some((h, p)) => !p.is_empty() && p.chars().all(|c| c.is_ascii_digit()) && (looks_like_host(h) || h == "localhost"),
        None => false,
    }
}

fn looks_like_host(s: &str) -> bool {
    let host = s.split(['/', '?', '#']).next().unwrap_or("");
    let host = host.rsplit_once(':').filter(|(_, p)| p.chars().all(|c| c.is_ascii_digit())).map(|(h, _)| h).unwrap_or(host);
    let parts: Vec<&str> = host.split('.').collect();
    if parts.len() < 2 || parts.iter().any(|p| p.is_empty()) {
        return false;
    }
    let tld = parts[parts.len() - 1];
    let ok_chars = host.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '.');
    // A bare file name with nothing after it is a search; "notes.md/" or "x.md:8080" stays an address.
    let bare = !s.contains(['/', '?', '#']) && !s.contains(':');
    ok_chars && ((tld.chars().all(|c| c.is_ascii_alphabetic()) && tld.len() >= 2 && !(bare && is_file_name(host))) || is_ipv4(host))
}

fn search(search_url: &str, q: &str) -> String {
    search_url.replace("{q}", &urlencode(q))
}

/// The suggest address of the person's search engine (`{q}` is what they typed), from the
/// host of their search address. None for an engine Lens has no suggest address for: then
/// nothing is sent even with suggestions on.
pub fn suggest_endpoint(search_url: &str) -> Option<&'static str> {
    let rest = search_url.split("://").nth(1)?;
    let host = rest.split(['/', '?', '#']).next()?.to_ascii_lowercase();
    let host = host.strip_prefix("www.").unwrap_or(&host);
    Some(match host {
        "duckduckgo.com" => "https://duckduckgo.com/ac/?q={q}&type=list",
        "google.com" => "https://suggestqueries.google.com/complete/search?client=firefox&q={q}",
        "bing.com" => "https://api.bing.com/osjson.aspx?query={q}",
        "search.brave.com" => "https://search.brave.com/api/suggest?q={q}",
        "ecosia.org" => "https://ac.ecosia.org/autocomplete?q={q}&type=list",
        "startpage.com" => "https://www.startpage.com/osuggestions?q={q}",
        _ => return None,
    })
}

/// Only the suggest addresses above may be fetched (and followed on a redirect).
pub fn suggest_allowed(url: &str) -> bool {
    const HOSTS: [&str; 6] = ["duckduckgo.com", "suggestqueries.google.com", "api.bing.com", "search.brave.com", "ac.ecosia.org", "www.startpage.com"];
    url.strip_prefix("https://")
        .and_then(|r| r.split(['/', '?', '#']).next())
        .is_some_and(|h| HOSTS.contains(&h.to_ascii_lowercase().as_str()))
}

/// Search suggestions from a suggest reply. Takes the OpenSearch shape (`["q", ["a", "b"]]`),
/// a list of `{"phrase": …}` and `{"suggestions": [...]}`; anything else gives nothing.
pub fn parse_suggestions(body: &str, max: usize) -> Vec<String> {
    let Ok(v) = serde_json::from_str::<serde_json::Value>(body) else { return vec![] };
    let text = |x: &serde_json::Value| -> Option<String> {
        x.as_str().map(str::to_string).or_else(|| ["phrase", "text", "value"].iter().find_map(|k| x.get(*k).and_then(|s| s.as_str()).map(str::to_string)))
    };
    let list: Vec<serde_json::Value> = match &v {
        serde_json::Value::Array(a) if a.len() >= 2 && a[0].is_string() && a[1].is_array() => a[1].as_array().cloned().unwrap_or_default(),
        serde_json::Value::Array(a) => a.clone(),
        serde_json::Value::Object(o) => o.get("suggestions").and_then(|s| s.as_array()).cloned().unwrap_or_default(),
        _ => vec![],
    };
    list.iter()
        .filter_map(text)
        .map(|s| s.trim().chars().take(200).collect::<String>())
        .filter(|s| !s.is_empty())
        .take(max)
        .collect()
}

pub fn urlencode(s: &str) -> String {
    let mut out = String::with_capacity(s.len() * 3);
    for b in s.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => out.push(b as char),
            b' ' => out.push('+'),
            _ => out.push_str(&format!("%{b:02X}")),
        }
    }
    out
}

/// Only http(s) pages are ever loaded in a tab, and never Lens's own app, files or IPC.
pub fn is_web_url(url: &str) -> bool {
    let l = url.trim().to_ascii_lowercase();
    (l.starts_with("https://") || l.starts_with("http://")) && url.len() <= MAX_URL && !super::filter::is_lens_internal(url)
}

/// While a page loads, the engine reports its address as the title. That is not a title.
pub fn real_title<'a>(url: &str, title: &'a str) -> Option<&'a str> {
    let t = title.trim();
    let bare = url.split_once("://").map_or(url, |(_, rest)| rest);
    let same = |a: &str| a.trim_end_matches('/') == t.trim_end_matches('/');
    (!t.is_empty() && !same(url) && !same(bare)).then_some(t)
}

/// Whether a page's new window opens behind the current tab: Ctrl-click (Shift brings it to the
/// front, as in other browsers), a window the page opened by itself, or a tab that isn't on screen.
pub fn opens_behind(ctrl: bool, shift: bool, user_initiated: bool, opener_on_screen: bool) -> bool {
    !user_initiated || !opener_on_screen || (ctrl && !shift)
}

/// Links Lens hands to Windows (the mail or phone app the person chose there): mailto and tel
/// only, of a sane length, and one plain address with no spaces, quotes or control characters.
pub fn hands_to_windows(url: &str) -> bool {
    let l = url.to_ascii_lowercase();
    let rest = l.strip_prefix("mailto:").or_else(|| l.strip_prefix("tel:"));
    rest.is_some_and(|r| !r.is_empty()) && url.len() <= MAX_URL && !url.chars().any(|c| c.is_control() || c.is_whitespace() || c == '"')
}

/// At most one event per `gap_ms`: true when `now` is far enough from the last one let through.
pub fn spaced(last_ms: &std::sync::atomic::AtomicU64, now: u64, gap_ms: u64) -> bool {
    use std::sync::atomic::Ordering;
    let last = last_ms.load(Ordering::Relaxed);
    if last != 0 && now.saturating_sub(last) < gap_ms {
        return false;
    }
    last_ms.store(now.max(1), Ordering::Relaxed);
    true
}

pub fn clip(s: &str, max: usize) -> String {
    if s.chars().count() <= max {
        s.to_string()
    } else {
        s.chars().take(max).collect()
    }
}

impl BrowserState {
    fn fresh_id(&mut self, prefix: &str) -> String {
        let id = format!("{prefix}{}", self.next_id.max(1));
        self.next_id = self.next_id.max(1) + 1;
        id
    }

    pub fn add_space(&mut self, name: &str) -> String {
        let id = self.fresh_id("s");
        let profile = format!("space-{id}");
        self.spaces.push(Space { id: id.clone(), name: clip(name.trim(), 40), icon: None, color: None, profile, locked: false });
        id
    }

    /// Renames a space and sets its colour (`#rrggbb`, or None for no colour). The profile page
    /// (Settings › Profile) uses it. A blank name keeps the old one; a colour that isn't `#rrggbb`
    /// is refused.
    pub fn set_space(&mut self, id: &str, name: &str, color: Option<&str>) -> Result<(), String> {
        let color = match color.map(str::trim).filter(|c| !c.is_empty()) {
            None => None,
            Some(c) if c.len() == 7 && c.starts_with('#') && c[1..].chars().all(|x| x.is_ascii_hexdigit()) => Some(c.to_ascii_lowercase()),
            Some(_) => return Err("A space colour is #rrggbb.".into()),
        };
        let sp = self.spaces.iter_mut().find(|s| s.id == id).ok_or("Unknown space.")?;
        if !name.trim().is_empty() {
            sp.name = clip(name.trim(), 40);
        }
        sp.color = color;
        Ok(())
    }

    /// Removes a space and its tabs. The last space can't be removed.
    pub fn remove_space(&mut self, id: &str) -> Result<Vec<String>, String> {
        if self.spaces.len() <= 1 {
            return Err("Lens Browser needs at least one space.".into());
        }
        if !self.spaces.iter().any(|s| s.id == id) {
            return Err("Unknown space.".into());
        }
        self.spaces.retain(|s| s.id != id);
        self.folders.retain(|f| f.space_id != id);
        let closed: Vec<String> = self.tabs.iter().filter(|t| t.space_id == id).map(|t| t.id.clone()).collect();
        self.tabs.retain(|t| t.space_id != id);
        self.repair_splits();
        self.repair_link_rules();
        if self.active_space == id {
            self.active_space = self.spaces[0].id.clone();
            self.active_tab = self.most_recent_in(&self.active_space.clone());
        }
        Ok(closed)
    }

    pub fn add_folder(&mut self, space_id: &str, name: &str) -> Result<String, String> {
        if !self.spaces.iter().any(|s| s.id == space_id) {
            return Err("Unknown space.".into());
        }
        let id = self.fresh_id("f");
        self.folders.push(Folder { id: id.clone(), space_id: space_id.into(), name: clip(name.trim(), 40), collapsed: false });
        Ok(id)
    }

    /// Removing a folder keeps its tabs (they move to the space's loose list).
    pub fn remove_folder(&mut self, id: &str) {
        self.folders.retain(|f| f.id != id);
        for t in self.tabs.iter_mut().filter(|t| t.folder_id.as_deref() == Some(id)) {
            t.folder_id = None;
        }
    }

    /// Rename tab: a name of the person's own, or None (an empty name) to show the page's title.
    pub fn rename_tab(&mut self, id: &str, name: Option<&str>) -> Result<(), String> {
        let t = self.tab_mut(id).ok_or("Unknown tab.")?;
        t.custom_title = name.map(str::trim).filter(|n| !n.is_empty()).map(|n| clip(n, MAX_TITLE));
        Ok(())
    }

    /// Sets a tab's volume (kept to 0–300 %) and returns what was kept.
    pub fn set_volume(&mut self, id: &str, volume: u16) -> Result<u16, String> {
        let t = self.tab_mut(id).ok_or("Unknown tab.")?;
        t.volume = volume.min(MAX_VOLUME);
        Ok(t.volume)
    }

    /// Moves tabs to another space, at its end and out of any folder. A space has its own
    /// sign-ins, so each moved tab sleeps and wakes in its new space. Returns the moved ids.
    pub fn move_to_space(&mut self, ids: &[String], space: &str) -> Result<Vec<String>, String> {
        if !self.spaces.iter().any(|s| s.id == space) {
            return Err("Unknown space.".into());
        }
        let mut moved = vec![];
        for id in ids {
            let Some(t) = self.tab(id) else { continue };
            if t.space_id == space {
                continue;
            }
            let next = (self.active_tab.as_deref() == Some(id.as_str())).then(|| self.next_after(t)).flatten();
            self.leave_split(id);
            let order = self.tabs.iter().filter(|t| t.space_id == space).map(|t| t.order).max().unwrap_or(-1) + 1;
            if let Some(t) = self.tab_mut(id) {
                t.space_id = space.to_string();
                t.folder_id = None;
                t.order = order;
                t.life = TabLife::Sleeping;
                t.audible = false;
            }
            if self.active_tab.as_deref() == Some(id.as_str()) {
                self.active_tab = next;
                self.came_from = None;
            }
            moved.push(id.clone());
        }
        Ok(moved)
    }

    /// "Save as a folder and close": a new, collapsed folder in `space` holds `ids`, archived.
    /// Pinned tabs are unpinned so they go in too. Returns the folder's id and how many were saved.
    pub fn save_as_folder(&mut self, space: &str, name: &str, ids: &[String], now: u64) -> Result<(String, usize), String> {
        let take: Vec<String> = ids.iter().filter(|id| self.tab(id).is_some_and(|t| t.space_id == space && t.archived_ms.is_none())).cloned().collect();
        if take.is_empty() {
            return Err("No tabs to save.".into());
        }
        let name = if name.trim().is_empty() { "Saved tabs" } else { name };
        let folder = self.add_folder(space, name)?;
        if let Some(f) = self.folders.iter_mut().find(|f| f.id == folder) {
            f.collapsed = true;
        }
        for t in self.tabs.iter_mut().filter(|t| take.contains(&t.id)) {
            t.folder_id = Some(folder.clone());
            t.pinned = false;
            // Never-opened tabs (imports) count as opened, so `repair` keeps them saved.
            t.last_active_ms = t.last_active_ms.max(1);
        }
        let n = self.archive(&take, now);
        if let Some(gone) = self.active_tab.clone().filter(|a| take.contains(a)).and_then(|a| self.tab(&a).cloned()) {
            self.active_tab = self.next_after(&gone);
            self.came_from = None;
        }
        Ok((folder, n))
    }

    /// Brings a saved folder's tabs back into the pane, asleep (nothing loads until opened).
    pub fn reopen_folder(&mut self, id: &str) -> usize {
        let mut n = 0;
        for t in self.tabs.iter_mut().filter(|t| t.folder_id.as_deref() == Some(id) && t.archived_ms.is_some()) {
            t.archived_ms = None;
            t.life = TabLife::Sleeping;
            n += 1;
        }
        if n > 0 {
            if let Some(f) = self.folders.iter_mut().find(|f| f.id == id) {
                f.collapsed = false;
            }
        }
        n
    }

    /// Bookmarks each tab's page (skipping ones already bookmarked). Returns how many were added.
    pub fn bookmark_tabs(&mut self, ids: &[String], now: u64) -> usize {
        let pages: Vec<(String, String)> = ids.iter().filter_map(|id| self.tab(id)).map(|t| (t.url.clone(), t.custom_title.clone().unwrap_or_else(|| t.title.clone()))).collect();
        pages.iter().filter(|(url, title)| self.add_bookmark(url, title, None, now)).count()
    }

    pub fn tab(&self, id: &str) -> Option<&Tab> {
        self.tabs.iter().find(|t| t.id == id)
    }

    pub fn tab_mut(&mut self, id: &str) -> Option<&mut Tab> {
        self.tabs.iter_mut().find(|t| t.id == id)
    }

    /// Opens a tab in `space_id` (or the active space). New tabs go right after `after`
    /// (or at the end) and become active.
    pub fn open_tab(&mut self, url: &str, space_id: Option<&str>, after: Option<&str>, now: u64) -> Result<String, String> {
        if !is_web_url(url) {
            return Err("Only http and https pages open in Lens Browser.".into());
        }
        let space = space_id.map(str::to_string).unwrap_or_else(|| self.active_space.clone());
        if !self.spaces.iter().any(|s| s.id == space) {
            return Err("Unknown space.".into());
        }
        let id = self.fresh_id("t");
        let (order, folder) = match after.and_then(|a| self.tab(a)).filter(|t| t.space_id == space) {
            Some(a) => (a.order + 1, a.folder_id.clone()),
            None => (self.tabs.iter().filter(|t| t.space_id == space).map(|t| t.order).max().unwrap_or(-1) + 1, None),
        };
        for t in self.tabs.iter_mut().filter(|t| t.space_id == space && t.order >= order) {
            t.order += 1;
        }
        self.tabs.push(Tab {
            id: id.clone(),
            space_id: space.clone(),
            folder_id: folder,
            url: url.to_string(),
            title: String::new(),
            favicon: None,
            pinned: false,
            muted: false,
            audible: false,
            life: TabLife::Live,
            last_active_ms: now,
            order,
            zoom: self.settings.default_zoom,
            scroll_y: 0.0,
            badge: None,
            archived_ms: None,
            busy: false,
            custom_title: None,
            pin_url: None,
            pin_title: None,
            volume: 100,
        });
        self.leave_front(now);
        // Where you were, if it's in the same space: closing this tab straight away goes back there.
        self.came_from = self.active_tab.clone().filter(|was| self.tab(was).is_some_and(|w| w.space_id == space)).map(|was| (id.clone(), was));
        self.active_space = space;
        self.active_tab = Some(id.clone());
        Ok(id)
    }

    /// A page asked for a new window (a link with target=_blank, window.open, Ctrl or middle
    /// click): the page opens as a tab right after the tab that asked, in that tab's space.
    /// `behind` keeps the person where they are: the new tab waits asleep until they pick it.
    pub fn open_from_page(&mut self, url: &str, opener: &str, behind: bool, now: u64) -> Result<String, String> {
        let space = self.tab(opener).map(|t| t.space_id.clone());
        let (was_tab, was_space, was_from) = (self.active_tab.clone(), self.active_space.clone(), self.came_from.clone());
        let id = self.open_tab(url, space.as_deref(), Some(opener), now)?;
        if behind {
            self.active_tab = was_tab;
            self.active_space = was_space;
            self.came_from = was_from;
            if let Some(t) = self.tab_mut(&id) {
                t.life = TabLife::Sleeping;
            }
        }
        Ok(id)
    }

    /// The engine says a live tab now shows `url` with `title` (also after a move inside the
    /// page, which loads no new document). Returns what changed: (address, title).
    pub fn page_seen(&mut self, tab_id: &str, url: &str, title: &str) -> (bool, bool) {
        if !is_web_url(url) {
            return (false, false);
        }
        let Some(tab) = self.tab_mut(tab_id).filter(|t| t.life == TabLife::Live) else { return (false, false) };
        let moved = tab.url != url;
        if moved {
            tab.url = url.to_string();
        }
        let named = match real_title(url, title).map(|t| clip(t, MAX_TITLE)) {
            Some(t) if t != tab.title => {
                tab.title = t;
                true
            }
            _ => false,
        };
        (moved, named)
    }

    /// Opens a copy of a tab right after it (same space and folder) and makes it active.
    pub fn duplicate_tab(&mut self, id: &str, now: u64) -> Result<String, String> {
        let (url, space, title, zoom) = self.tab(id).map(|t| (t.url.clone(), t.space_id.clone(), t.title.clone(), t.zoom)).ok_or("Unknown tab.")?;
        let new_id = self.open_tab(&url, Some(&space), Some(id), now)?;
        if let Some(t) = self.tab_mut(&new_id) {
            t.title = title;
            t.zoom = zoom;
        }
        Ok(new_id)
    }

    /// Remembers `zoom` for the site of `url` (100% forgets it). Returns the host it was filed under.
    pub fn remember_zoom(&mut self, url: &str, zoom: f64) -> Option<String> {
        let host = super::filter::host_of(url)?;
        if (zoom - 1.0).abs() < 0.001 {
            self.settings.site_zoom.remove(&host);
        } else if self.settings.site_zoom.len() < SITE_ZOOM_CAP || self.settings.site_zoom.contains_key(&host) {
            self.settings.site_zoom.insert(host.clone(), zoom.clamp(0.25, 5.0));
        }
        Some(host)
    }

    /// The zoom remembered for the site of `url`, if any.
    pub fn zoom_for(&self, url: &str) -> Option<f64> {
        super::filter::host_of(url).and_then(|h| self.settings.site_zoom.get(&h).copied())
    }

    /// Closes a tab; returns the tab that should become active (`next_after`).
    pub fn close_tab(&mut self, id: &str) -> Option<String> {
        let Some(tab) = self.tab(id).cloned() else { return self.active_tab.clone() };
        // A pinned tab is put away, not removed: it stays in its place, asleep, back on its own page.
        if tab.pinned {
            return self.put_away(id);
        }
        let next = (self.active_tab.as_deref() == Some(id)).then(|| self.next_after(&tab)).flatten();
        self.leave_split(id);
        self.tabs.retain(|t| t.id != id);
        self.remember_closed(tab.clone(), 0);
        if self.active_tab.as_deref() == Some(id) {
            self.active_tab = next;
            self.came_from = None;
        }
        self.active_tab.clone()
    }

    /// The tab to show when the open tab `gone` closes or leaves (2026-12-11, ORION: "closing a
    /// browser tab opens a pinned tab accidently"). In order:
    /// 1. the other side of its split view, which is already on screen;
    /// 2. the tab it was opened from, if you went straight there and back (Chrome's opener rule);
    /// 3. "beside" (default): the next tab after it, else the one before it, in the same folder
    ///    first, then the loose tabs, never a tab inside a closed folder; "recent": the tab used last;
    /// 4. nothing, so the new tab page shows.
    ///
    /// A pinned tab is never picked in 3: pinned tabs sit apart (often asleep, often a mail or
    /// music site), and jumping to one wakes and loads it. Only 1 and 2 can land on one, since
    /// you were just on it. Chrome and Edge do the same with "the tab to the right".
    pub fn next_after(&self, gone: &Tab) -> Option<String> {
        if let Some(p) = self.split_partner(&gone.id).filter(|p| self.tab(p).is_some()) {
            return Some(p);
        }
        let usable = |t: &Tab| t.id != gone.id && t.space_id == gone.space_id && t.archived_ms.is_none();
        if let Some((_, from)) = self.came_from.as_ref().filter(|(new, from)| new == &gone.id && self.tab(from).is_some_and(usable)) {
            return Some(from.clone());
        }
        let closed_folder = |t: &Tab| t.folder_id.as_ref().is_some_and(|f| f.as_str() != gone.folder_id.as_deref().unwrap_or("") && self.folders.iter().any(|x| &x.id == f && x.collapsed));
        let mut pool: Vec<&Tab> = self.tabs.iter().filter(|t| usable(t) && !t.pinned && !closed_folder(t)).collect();
        if pool.is_empty() {
            return None;
        }
        if self.settings.after_close == "recent" {
            return pool.iter().max_by_key(|t| t.last_active_ms).map(|t| t.id.clone());
        }
        pool.sort_by_key(|t| t.order);
        let near = |group: Vec<&&Tab>| -> Option<String> {
            group.iter().find(|t| t.order > gone.order).or_else(|| group.iter().rev().find(|t| t.order < gone.order)).or_else(|| group.first()).map(|t| t.id.clone())
        };
        let same: Vec<&&Tab> = pool.iter().filter(|t| t.folder_id == gone.folder_id).collect();
        near(same).or_else(|| near(pool.iter().filter(|t| t.folder_id.is_none()).collect())).or_else(|| near(pool.iter().collect()))
    }

    /// Pins or unpins a tab. Pinning remembers the page it is on as the tab's own page.
    pub fn set_pinned(&mut self, id: &str, on: bool) -> Result<(), String> {
        let t = self.tab_mut(id).ok_or("Unknown tab.")?;
        t.pinned = on;
        if on {
            if t.pin_url.is_none() {
                t.pin_url = Some(t.url.clone());
                t.pin_title = Some(t.title.clone());
            }
        } else {
            t.pin_url = None;
            t.pin_title = None;
        }
        Ok(())
    }

    /// A pinned tab closed: asleep, back on its own page, still pinned. The open tab moves on to
    /// the most recent other tab in its space. Returns the open tab.
    pub fn put_away(&mut self, id: &str) -> Option<String> {
        let Some(gone) = self.tab(id).cloned() else { return self.active_tab.clone() };
        let next = (self.active_tab.as_deref() == Some(id)).then(|| self.next_after(&gone)).flatten();
        let resets = self.settings.pin_close_resets;
        self.leave_split(id);
        let Some(t) = self.tab_mut(id) else { return self.active_tab.clone() };
        t.life = TabLife::Sleeping;
        t.badge = None;
        t.busy = false;
        t.audible = false;
        if let Some(u) = t.pin_url.clone().filter(|u| resets && *u != t.url) {
            t.url = u;
            t.title = t.pin_title.clone().unwrap_or_default();
            t.scroll_y = 0.0;
        }
        if self.active_tab.as_deref() == Some(id) {
            self.active_tab = next;
            self.came_from = None;
        }
        self.active_tab.clone()
    }

    fn most_recent_in(&self, space: &str) -> Option<String> {
        self.tabs.iter().filter(|t| t.space_id == space && t.archived_ms.is_none()).max_by_key(|t| t.last_active_ms).map(|t| t.id.clone())
    }

    fn remember_closed(&mut self, mut tab: Tab, now: u64) {
        tab.life = TabLife::Sleeping;
        tab.badge = None;
        self.closed.push(ClosedTab { tab, closed_ms: now });
        if self.closed.len() > CLOSED_CAP {
            let extra = self.closed.len() - CLOSED_CAP;
            self.closed.drain(..extra);
        }
    }

    /// Reopens the most recently closed tab (into its space if it still exists, else the
    /// active one) and makes it active. A tab of a locked space waits there. Returns its id.
    pub fn reopen_closed(&mut self, now: u64, unlocked: &HashSet<String>) -> Option<String> {
        let at = self.closed.iter().rposition(|c| !self.space_locked(&c.tab.space_id, unlocked))?;
        let c = self.closed.remove(at);
        let mut t = c.tab;
        if !self.spaces.iter().any(|s| s.id == t.space_id) {
            t.space_id = self.active_space.clone();
        }
        if t.folder_id.as_ref().is_some_and(|f| !self.folders.iter().any(|x| &x.id == f)) {
            t.folder_id = None;
        }
        if self.tab(&t.id).is_some() {
            t.id = self.fresh_id("t");
        }
        t.last_active_ms = now;
        t.life = TabLife::Live;
        t.archived_ms = None;
        self.leave_front(now);
        let id = t.id.clone();
        self.active_space = t.space_id.clone();
        self.tabs.push(t);
        self.active_tab = Some(id.clone());
        Some(id)
    }

    /// Unpinned, non-active tabs not opened for `archive_after_days`.
    pub fn archive_candidates(&self, now: u64) -> Vec<String> {
        let days = u64::from(self.settings.archive_after_days);
        if days == 0 {
            return vec![];
        }
        self.tabs
            .iter()
            .filter(|t| !t.pinned && t.archived_ms.is_none() && !t.busy && t.last_active_ms > 0 && Some(&t.id) != self.active_tab.as_ref() && now.saturating_sub(t.last_active_ms) >= days * 86_400_000)
            .map(|t| t.id.clone())
            .collect()
    }

    pub fn archive(&mut self, ids: &[String], now: u64) -> usize {
        let mut n = 0;
        for t in self.tabs.iter_mut().filter(|t| ids.contains(&t.id) && t.archived_ms.is_none()) {
            t.archived_ms = Some(now);
            t.life = TabLife::Sleeping;
            n += 1;
        }
        self.repair_splits();
        n
    }

    /// Brings an archived tab back and opens it.
    pub fn unarchive(&mut self, id: &str, now: u64) -> Result<(), String> {
        let t = self.tab_mut(id).ok_or("Unknown tab.")?;
        t.archived_ms = None;
        let _ = self.activate(id, now)?;
        Ok(())
    }

    /// One-click Tidy for a space: closes duplicate pages (keeps the most recently used) and
    /// archives unpinned tabs not opened in the last day. Never the active, pinned or busy tab.
    pub fn tidy(&mut self, space: &str, now: u64) -> TidyReport {
        let mut report = TidyReport::default();
        let active = self.active_tab.clone();
        let mut seen: Vec<String> = vec![];
        let mut tabs: Vec<Tab> = self.tabs.iter().filter(|t| t.space_id == space && t.archived_ms.is_none()).cloned().collect();
        tabs.sort_by_key(|t| std::cmp::Reverse(t.last_active_ms));
        let mut dupes = vec![];
        for t in &tabs {
            let key = t.url.split('#').next().unwrap_or(&t.url).trim_end_matches('/').to_string();
            if seen.contains(&key) {
                if !t.pinned && !t.busy && Some(&t.id) != active.as_ref() {
                    dupes.push(t.id.clone());
                }
            } else {
                seen.push(key);
            }
        }
        for id in &dupes {
            if let Some(t) = self.tab(id).cloned() {
                self.tabs.retain(|x| &x.id != id);
                self.remember_closed(t, now);
                report.duplicates_closed += 1;
            }
        }
        let old: Vec<String> = self
            .tabs
            .iter()
            .filter(|t| t.space_id == space && !t.pinned && !t.busy && t.archived_ms.is_none() && Some(&t.id) != active.as_ref() && now.saturating_sub(t.last_active_ms) >= 86_400_000)
            .map(|t| t.id.clone())
            .collect();
        report.archived = self.archive(&old, now);
        report
    }

    /// Opens a page in the background (Ctrl/middle-click on a bookmark): asleep, not active.
    pub fn open_background(&mut self, url: &str, now: u64) -> Option<String> {
        let space = self.active_space.clone();
        let id = self.add_sleeping_tab(&space, None, url, "", false)?;
        if let Some(t) = self.tab_mut(&id) {
            t.last_active_ms = now;
        }
        Some(id)
    }

    pub fn bookmark_update(&mut self, id: &str, title: Option<&str>, folder: Option<&str>) -> Result<(), String> {
        let b = self.bookmarks.iter_mut().find(|b| b.id == id).ok_or("Unknown bookmark.")?;
        if let Some(t) = title {
            b.title = clip(t.trim(), MAX_TITLE);
        }
        if let Some(f) = folder {
            // Folder paths nest with " / ", e.g. "Recipes / Pasta".
            let clean: Vec<String> = f.split('/').map(|p| p.trim().to_string()).filter(|p| !p.is_empty()).collect();
            b.folder = if clean.is_empty() { None } else { Some(clip(&clean.join(" / "), 200)) };
        }
        Ok(())
    }

    pub fn bookmark_remove(&mut self, id: &str) {
        self.bookmarks.retain(|b| b.id != id);
    }

    /// The tabs on screen (the active one and the other side of its split) were in use until now.
    /// Time in front counts as use: without this, a tab read for 20 minutes counted as idle for 20
    /// the moment you left it, and went to sleep.
    pub fn touch_shown(&mut self, now: u64) {
        let Some(active) = self.active_tab.clone() else { return };
        let beside = self.split_mates(&active);
        for t in self.tabs.iter_mut().filter(|t| t.id == active || beside.contains(&t.id)) {
            t.last_active_ms = t.last_active_ms.max(now);
        }
    }

    /// Another tab is about to take the front. A moment before `now`, so that one stays the newest.
    fn leave_front(&mut self, now: u64) {
        self.touch_shown(now.saturating_sub(1));
    }

    /// Makes a tab active. Returns true if it was sleeping (the host must wake it).
    pub fn activate(&mut self, id: &str, now: u64) -> Result<bool, String> {
        self.leave_front(now);
        let t = self.tab_mut(id).ok_or("Unknown tab.")?;
        t.last_active_ms = now;
        t.archived_ms = None;
        let woke = t.life == TabLife::Sleeping;
        t.life = TabLife::Live;
        let space = t.space_id.clone();
        self.active_space = space;
        // Picking another tab forgets where the new one was opened from (Chrome does the same).
        if self.came_from.as_ref().is_some_and(|(new, _)| new != id) {
            self.came_from = None;
        }
        self.active_tab = Some(id.to_string());
        Ok(woke)
    }

    /// True while a space is locked and wasn't unlocked this session (`unlocked`). None of its
    /// pages is made and none of its tabs reaches an agent until the person unlocks it.
    pub fn space_locked(&self, space: &str, unlocked: &HashSet<String>) -> bool {
        self.spaces.iter().any(|s| s.id == space && s.locked && !unlocked.contains(&s.id))
    }

    /// `space_locked` for the space a tab is in.
    pub fn tab_locked(&self, tab: &str, unlocked: &HashSet<String>) -> bool {
        self.tab(tab).is_some_and(|t| self.space_locked(&t.space_id, unlocked))
    }

    /// `space_locked` for the space in front: the active tab's, or the chosen one with no tab open.
    pub fn front_locked(&self, unlocked: &HashSet<String>) -> bool {
        let front = self.active_tab.as_deref().and_then(|t| self.tab(t)).map_or(self.active_space.as_str(), |t| t.space_id.as_str());
        self.space_locked(front, unlocked)
    }

    pub fn switch_space(&mut self, space: &str, now: u64) -> Result<Option<String>, String> {
        if !self.spaces.iter().any(|s| s.id == space) {
            return Err("Unknown space.".into());
        }
        self.leave_front(now);
        self.active_space = space.to_string();
        self.active_tab = self.most_recent_in(space);
        Ok(self.active_tab.clone())
    }

    /// Moves `id` to sit at `index` among the tabs of its space (and into `folder`).
    pub fn move_tab(&mut self, id: &str, index: usize, folder: Option<&str>) -> Result<(), String> {
        let tab = self.tab(id).cloned().ok_or("Unknown tab.")?;
        if let Some(f) = folder {
            if !self.folders.iter().any(|x| x.id == f && x.space_id == tab.space_id) {
                return Err("That folder is in another space.".into());
            }
        }
        let mut ids: Vec<String> = {
            let mut v: Vec<&Tab> = self.tabs.iter().filter(|t| t.space_id == tab.space_id && t.id != id).collect();
            v.sort_by_key(|t| t.order);
            v.into_iter().map(|t| t.id.clone()).collect()
        };
        ids.insert(index.min(ids.len()), id.to_string());
        for (i, tid) in ids.iter().enumerate() {
            if let Some(t) = self.tab_mut(tid) {
                t.order = i as i64;
            }
        }
        if let Some(t) = self.tab_mut(id) {
            t.folder_id = folder.map(str::to_string);
        }
        Ok(())
    }

    /// Tabs (in space order), pinned first — the order the sidebar draws.
    #[cfg(test)]
    pub fn tabs_in(&self, space: &str) -> Vec<&Tab> {
        let mut v: Vec<&Tab> = self.tabs.iter().filter(|t| t.space_id == space && t.archived_ms.is_none()).collect();
        v.sort_by(|a, b| b.pinned.cmp(&a.pinned).then(a.order.cmp(&b.order)));
        v
    }

    /// Which live tabs should go to sleep now. Never the active tab, a tab playing audio, or a
    /// pinned tab used in the last `sleep_after` window. Tabs idle longer than `sleep_after_min`
    /// sleep; and if more than `max_live_tabs` are live, the least recently used extras sleep too.
    /// `short`: the PC is short of memory, so [`SHORT_SLEEP_MIN`] idle minutes are enough (never
    /// when the person turned resting off).
    pub fn sleep_candidates(&self, now: u64, short: bool) -> Vec<String> {
        let s = &self.settings;
        let active = self.active_tab.as_deref();
        // The other side of the active split is on screen too.
        let beside: Vec<String> = active.map(|a| self.split_mates(a)).unwrap_or_default();
        let idle_min = if short { s.sleep_after_min.min(SHORT_SLEEP_MIN) } else { s.sleep_after_min };
        let idle_ms = u64::from(idle_min) * 60_000;
        let mut live: Vec<&Tab> = self
            .tabs
            .iter()
            .filter(|t| t.life == TabLife::Live && Some(t.id.as_str()) != active && !beside.contains(&t.id) && !(t.audible && !t.muted) && !t.busy)
            .collect();
        live.sort_by_key(|t| std::cmp::Reverse(t.last_active_ms));
        let mut out: Vec<String> = vec![];
        if idle_ms > 0 {
            for t in &live {
                if now.saturating_sub(t.last_active_ms) >= idle_ms {
                    out.push(t.id.clone());
                }
            }
        }
        // `max_live_tabs` counts the active tab too.
        let budget = s.max_live_tabs.max(1).saturating_sub(usize::from(active.is_some()));
        for t in live.iter().skip(budget) {
            if !out.contains(&t.id) {
                out.push(t.id.clone());
            }
        }
        out
    }

    pub fn mark_sleeping(&mut self, id: &str, scroll_y: Option<f64>) {
        if let Some(t) = self.tab_mut(id) {
            t.life = TabLife::Sleeping;
            // A page that is closed plays nothing.
            t.audible = false;
            if let Some(y) = scroll_y {
                t.scroll_y = y;
            }
        }
    }

    /// Adds a tab without opening it (imports): asleep, at the end of the space or folder.
    pub fn add_sleeping_tab(&mut self, space: &str, folder: Option<&str>, url: &str, title: &str, pinned: bool) -> Option<String> {
        if !is_web_url(url) || !self.spaces.iter().any(|s| s.id == space) {
            return None;
        }
        let id = self.fresh_id("t");
        let order = self.tabs.iter().filter(|t| t.space_id == space).map(|t| t.order).max().unwrap_or(-1) + 1;
        self.tabs.push(Tab {
            id: id.clone(),
            space_id: space.into(),
            folder_id: folder.map(str::to_string),
            url: url.into(),
            title: clip(title, MAX_TITLE),
            favicon: None,
            pinned,
            muted: false,
            audible: false,
            life: TabLife::Sleeping,
            last_active_ms: 0,
            order,
            zoom: 1.0,
            scroll_y: 0.0,
            badge: None,
            archived_ms: None,
            busy: false,
            custom_title: None,
            pin_url: pinned.then(|| url.to_string()),
            pin_title: pinned.then(|| clip(title, MAX_TITLE)),
            volume: 100,
        });
        Some(id)
    }

    /// Adds a bookmark unless the URL is already bookmarked. Returns true if added.
    pub fn add_bookmark(&mut self, url: &str, title: &str, folder: Option<&str>, now: u64) -> bool {
        if !is_web_url(url) || self.is_bookmarked(url) {
            return false;
        }
        let id = self.fresh_id("b");
        self.bookmarks.push(Bookmark { id, url: clip(url, MAX_URL), title: clip(title, MAX_TITLE), created_ms: now, folder: folder.filter(|f| !f.is_empty()).map(|f| clip(f, 200)) });
        true
    }

    pub fn toggle_bookmark(&mut self, url: &str, title: &str, now: u64) -> bool {
        if let Some(i) = self.bookmarks.iter().position(|b| b.url == url) {
            self.bookmarks.remove(i);
            return false;
        }
        let id = self.fresh_id("b");
        self.bookmarks.push(Bookmark { id, url: clip(url, MAX_URL), title: clip(title, MAX_TITLE), created_ms: now, folder: None });
        true
    }

    /// Drops link rules for spaces that are gone, cleans values, removes duplicates, caps the list.
    pub fn repair_link_rules(&mut self) {
        let spaces: Vec<String> = self.spaces.iter().map(|s| s.id.clone()).collect();
        let mut seen = std::collections::HashSet::new();
        let mut next = self.next_id;
        let rules = std::mem::take(&mut self.settings.link_rules);
        for mut r in rules {
            let Some(v) = clean_rule_value(&r.when, &r.value) else { continue };
            if !spaces.contains(&r.space_id) || !seen.insert((r.when.clone(), v.clone())) {
                continue;
            }
            r.value = v;
            if r.id.is_empty() || r.id.len() > 40 {
                r.id = format!("r{next}");
                next += 1;
            }
            self.settings.link_rules.push(r);
            if self.settings.link_rules.len() >= LINK_RULES_CAP {
                break;
            }
        }
        self.next_id = next;
    }

    /// Adds a rule (cleaned). Returns its id.
    pub fn add_link_rule(&mut self, when: &str, value: &str, space_id: &str) -> Result<String, String> {
        let v = clean_rule_value(when, value).ok_or("That rule can't be used: give a site like github.com, some words, or an app name.")?;
        if !self.spaces.iter().any(|s| s.id == space_id) {
            return Err("That space doesn't exist.".into());
        }
        if let Some(r) = self.settings.link_rules.iter().find(|r| r.when == when && r.value == v) {
            return Ok(r.id.clone());
        }
        if self.settings.link_rules.len() >= LINK_RULES_CAP {
            return Err("That's a lot of rules; remove one first.".into());
        }
        let id = self.fresh_id("r");
        self.settings.link_rules.push(LinkRule { id: id.clone(), when: when.into(), value: v, space_id: space_id.into() });
        Ok(id)
    }

    /// The split a tab is part of.
    pub fn split_of(&self, tab: &str) -> Option<&Split> {
        self.splits.iter().find(|s| s.has(tab))
    }

    /// Another tab of a split (the first one that isn't `tab`).
    pub fn split_partner(&self, tab: &str) -> Option<String> {
        self.split_mates(tab).into_iter().next()
    }

    /// Every other tab on screen with `tab` in its split.
    pub fn split_mates(&self, tab: &str) -> Vec<String> {
        self.split_of(tab).map(|s| s.members().into_iter().filter(|m| *m != tab).cloned().collect()).unwrap_or_default()
    }

    /// Adds `other` to the split `tab` is in (or makes a two-tab split), up to four tabs on one page.
    pub fn split_add(&mut self, tab: &str, other: &str) -> Result<(), String> {
        let Some(i) = self.splits.iter().position(|s| s.has(tab)) else { return self.split_with(tab, other) };
        if self.splits[i].has(other) {
            return Ok(());
        }
        if self.splits[i].members().len() >= SPLIT_MAX_TABS {
            return Err(format!("A split shows up to {SPLIT_MAX_TABS} tabs."));
        }
        let (Some(a), Some(b)) = (self.tab(tab), self.tab(other)) else { return Err("That tab is closed.".into()) };
        if a.space_id != b.space_id {
            return Err("Both tabs need to be in the same space.".into());
        }
        if b.archived_ms.is_some() {
            return Err("That tab is archived.".into());
        }
        self.leave_split(other);
        let i = self.splits.iter().position(|s| s.has(tab)).ok_or("That split closed.")?;
        self.splits[i].more.push(other.to_string());
        Ok(())
    }

    /// Takes one tab out of its split; the rest stay together while two or more are left.
    pub fn leave_split(&mut self, tab: &str) -> bool {
        let Some(i) = self.splits.iter().position(|s| s.has(tab)) else { return false };
        let sp = &mut self.splits[i];
        let rest: Vec<String> = sp.members().into_iter().filter(|m| *m != tab).cloned().collect();
        if rest.len() < 2 {
            self.splits.remove(i);
        } else {
            sp.left = rest[0].clone();
            sp.right = rest[1].clone();
            sp.more = rest[2..].to_vec();
        }
        true
    }

    /// Puts `right` beside `left`. Both must be open tabs in the same space; either one leaves
    /// any split it was in.
    pub fn split_with(&mut self, left: &str, right: &str) -> Result<(), String> {
        if left == right {
            return Err("Pick two different tabs to split.".into());
        }
        let (Some(a), Some(b)) = (self.tab(left), self.tab(right)) else { return Err("That tab is closed.".into()) };
        if a.space_id != b.space_id {
            return Err("Both tabs need to be in the same space.".into());
        }
        if a.archived_ms.is_some() || b.archived_ms.is_some() {
            return Err("That tab is archived.".into());
        }
        self.leave_split(left);
        self.leave_split(right);
        self.splits.push(Split { left: left.into(), right: right.into(), ratio: 0.5, more: vec![] });
        Ok(())
    }

    /// Closes the whole split `tab` is in.
    pub fn unsplit(&mut self, tab: &str) -> bool {
        let n = self.splits.len();
        self.splits.retain(|s| !s.has(tab));
        n != self.splits.len()
    }

    pub fn swap_split(&mut self, tab: &str) -> bool {
        match self.splits.iter_mut().find(|s| s.has(tab)) {
            Some(s) => {
                std::mem::swap(&mut s.left, &mut s.right);
                s.ratio = 1.0 - s.ratio;
                true
            }
            None => false,
        }
    }

    pub fn set_split_ratio(&mut self, tab: &str, ratio: f64) -> Option<f64> {
        let s = self.splits.iter_mut().find(|s| s.has(tab))?;
        s.ratio = if ratio.is_finite() { ratio.clamp(SPLIT_MIN, SPLIT_MAX) } else { 0.5 };
        Some(s.ratio)
    }

    /// Drops splits whose tabs are gone, archived, in different spaces, or already used.
    pub fn repair_splits(&mut self) {
        let mut seen: std::collections::HashSet<String> = Default::default();
        let tabs = &self.tabs;
        let ok = |id: &str| tabs.iter().find(|t| t.id == id && t.archived_ms.is_none()).map(|t| t.space_id.clone());
        for s in self.splits.iter_mut() {
            // Extras must be real, in the split's space, not repeated, and at most two.
            let space = ok(&s.left);
            let (l, r) = (s.left.clone(), s.right.clone());
            let mut keep: Vec<String> = vec![];
            for m in s.more.drain(..) {
                if m != l && m != r && !keep.contains(&m) && space.is_some() && ok(&m) == space {
                    keep.push(m);
                }
            }
            keep.truncate(SPLIT_MAX_TABS - 2);
            s.more = keep;
        }
        self.splits.retain(|s| {
            let fine = s.left != s.right && matches!((ok(&s.left), ok(&s.right)), (Some(a), Some(b)) if a == b) && s.members().iter().all(|m| !seen.contains(*m));
            if fine {
                for m in s.members() {
                    seen.insert(m.clone());
                }
            }
            fine
        });
        for s in self.splits.iter_mut() {
            if !s.ratio.is_finite() {
                s.ratio = 0.5;
            }
            s.ratio = s.ratio.clamp(SPLIT_MIN, SPLIT_MAX);
        }
    }

    pub fn is_bookmarked(&self, url: &str) -> bool {
        self.bookmarks.iter().any(|b| b.url == url)
    }

    /// The page on screen always has a tab you can see (2026-12-05, Campton: a page was open with
    /// TABS at 0). The active tab is never archived, and the left pane always shows its space, so
    /// whatever opened it (a tile, a link, restore, an import, a space switch) it is listed.
    pub fn settle(&mut self) {
        let Some(id) = self.active_tab.clone() else { return };
        let Some(t) = self.tab_mut(&id) else {
            self.active_tab = None;
            return;
        };
        t.archived_ms = None;
        let space = t.space_id.clone();
        if self.spaces.iter().any(|s| s.id == space) {
            self.active_space = space;
        }
    }

    /// Fixes up a state loaded from disk: unknown references, missing spaces, sleeping flags.
    /// On start every tab except the active one sleeps (nothing loads until it is opened).
    pub fn repair(&mut self) {
        if self.spaces.is_empty() {
            let id = self.add_space("Personal");
            self.active_space = id;
        }
        let spaces: Vec<String> = self.spaces.iter().map(|s| s.id.clone()).collect();
        self.folders.retain(|f| spaces.contains(&f.space_id));
        let folders: Vec<String> = self.folders.iter().map(|f| f.id.clone()).collect();
        self.tabs.retain(|t| spaces.contains(&t.space_id) && is_web_url(&t.url));
        for t in self.tabs.iter_mut() {
            if t.folder_id.as_ref().is_some_and(|f| !folders.contains(f)) {
                t.folder_id = None;
            }
            // Imported tabs that were never opened were archived at once by an old bug: bring
            // them back (they never had a real "last opened" to age from).
            if t.last_active_ms == 0 && t.archived_ms.is_some() {
                t.archived_ms = None;
            }
            t.audible = false;
            t.badge = None;
            if !(0.25..=5.0).contains(&t.zoom) {
                t.zoom = 1.0;
            }
            t.volume = t.volume.min(MAX_VOLUME);
            // Pinned tabs saved before pins had a page of their own get the one they're on.
            if t.pinned && t.pin_url.as_deref().is_none_or(|u| !is_web_url(u)) {
                t.pin_url = Some(t.url.clone());
                t.pin_title = Some(t.title.clone());
            } else if !t.pinned {
                t.pin_url = None;
                t.pin_title = None;
            }
        }
        if !spaces.contains(&self.active_space) {
            self.active_space = spaces[0].clone();
        }
        if self.active_tab.as_ref().is_some_and(|a| !self.tabs.iter().any(|t| &t.id == a)) {
            self.active_tab = None;
        }
        self.settle();
        let active = self.active_tab.clone();
        for t in self.tabs.iter_mut() {
            t.life = if Some(&t.id) == active.as_ref() { TabLife::Live } else { TabLife::Sleeping };
        }
        let max = self.tabs.iter().filter_map(|t| t.id.trim_start_matches(|c: char| c.is_ascii_alphabetic()).parse::<u64>().ok()).max().unwrap_or(0);
        let num = |id: &str| id.get(1..).and_then(|n| n.parse::<u64>().ok());
        let max_s = self.spaces.iter().filter_map(|s| num(&s.id)).max().unwrap_or(0);
        let max_f = self.folders.iter().filter_map(|f| num(&f.id)).max().unwrap_or(0);
        let max_b = self.bookmarks.iter().filter_map(|b| num(&b.id)).max().unwrap_or(0);
        self.next_id = self.next_id.max(max.max(max_s).max(max_f).max(max_b) + 1);
        self.closed.retain(|c| is_web_url(&c.tab.url));
        let cap = self.closed.len().saturating_sub(CLOSED_CAP);
        self.closed.drain(..cap);
        super::permissions::repair(&mut self.site_permissions);
        self.repair_splits();
        self.repair_link_rules();
        // Upgrading with tabs already open: the browser is set up; don't greet again.
        if !self.tabs.is_empty() || self.spaces.len() > 1 {
            self.settings.setup_seen = true;
        }
        self.repair_settings();
    }

    /// Keeps settings in range (also used when the UI saves them).
    pub fn repair_settings(&mut self) {
        let s = &mut self.settings;
        s.max_live_tabs = s.max_live_tabs.clamp(1, 40);
        s.sleep_after_min = s.sleep_after_min.min(24 * 60);
        if !s.search_url.contains("{q}") || !is_web_url(&s.search_url) {
            s.search_url = BrowserSettings::default().search_url;
        }
        if !(0.25..=5.0).contains(&s.default_zoom) {
            s.default_zoom = 1.0;
        }
        s.archive_after_days = s.archive_after_days.min(365);
        s.prefs.repair();
        let mut seen = std::collections::HashSet::new();
        s.blocking_allow = s
            .blocking_allow
            .iter()
            .map(|h| h.trim().to_ascii_lowercase().trim_start_matches("www.").to_string())
            .filter(|h| !h.is_empty() && h.len() <= 253 && h.chars().all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-') && seen.insert(h.clone()))
            .collect();
        s.blocking_allow.truncate(BLOCKING_ALLOW_CAP);
        s.download_rules.retain(|r| !r.ext.trim().is_empty() && !r.folder.trim().is_empty() && r.ext.len() <= 16);
        s.download_rules.truncate(40);
        s.site_zoom.retain(|host, z| !host.is_empty() && host.len() <= 255 && (0.25..=5.0).contains(z) && (*z - 1.0).abs() > 0.001);
        while s.site_zoom.len() > SITE_ZOOM_CAP {
            let Some(first) = s.site_zoom.keys().next().cloned() else { break };
            s.site_zoom.remove(&first);
        }
        if !["", "local", "claude", "chatgpt", "gemini"].contains(&s.ai.engine.as_str()) {
            s.ai.engine = String::new();
        }
        let a = &mut s.appearance;
        let d = Appearance::default();
        if !["auto", "light", "dark"].contains(&a.scheme.as_str()) {
            a.scheme = d.scheme;
        }
        if a.accent.as_deref().is_some_and(|x| !valid_hex(x)) {
            a.accent = None;
        }
        a.dither = a.dither.min(100);
        a.grain = a.grain.min(100);
        if !["vertical", "horizontal"].contains(&a.tabs_layout.as_str()) {
            a.tabs_layout = d.tabs_layout;
        }
        if !TAB_STYLES.contains(&a.tab_style.as_str()) {
            a.tab_style = d.tab_style;
        }
        if !["compact", "comfortable"].contains(&a.density.as_str()) {
            a.density = d.density;
        }
        if !["lens", "system", "mono", "serif"].contains(&a.typeface.as_str()) {
            a.typeface = d.typeface;
        }
        if !BACKDROPS.contains(&a.backdrop.as_str()) {
            a.backdrop = d.backdrop;
        }
        if !FRAMES.contains(&a.frame.as_str()) {
            a.frame = d.frame.clone();
        }
        let mut seen_hidden = std::collections::HashSet::new();
        a.newtab_hidden = a
            .newtab_hidden
            .iter()
            .map(|h| h.trim().to_ascii_lowercase().trim_start_matches("www.").to_string())
            .filter(|h| !h.is_empty() && h.len() <= 253 && h.chars().all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-' || c == ':') && seen_hidden.insert(h.clone()))
            .collect();
        a.newtab_hidden.truncate(NEWTAB_HIDDEN_CAP);
        if a.theme.as_deref().is_some_and(|t| t.len() > 32 || !t.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')) {
            a.theme = None;
        }
        let sb = &mut a.sidebar;
        let sd = SidebarPrefs::default();
        sb.width = sb.width.clamp(SIDEBAR_WIDTH_MIN, SIDEBAR_WIDTH_MAX);
        if !["full", "stack"].contains(&sb.mode.as_str()) {
            sb.mode = sd.mode;
        }
        if !["left", "right"].contains(&sb.side.as_str()) {
            sb.side = sd.side;
        }
        if !["time", "site", "none"].contains(&sb.group.as_str()) {
            sb.group = sd.group;
        }
        let ly = &mut a.layout;
        let lyd = LayoutPrefs::default();
        if !LAYOUT_PRESETS.contains(&ly.preset.as_str()) {
            ly.preset = lyd.preset;
        }
        if !["start", "end"].contains(&ly.lights.as_str()) {
            ly.lights = lyd.lights;
        }
        if !["you", "lens"].contains(&ly.badge.as_str()) {
            ly.badge = lyd.badge;
        }
        if !["space", "name", "none"].contains(&ly.badge_label.as_str()) {
            ly.badge_label = lyd.badge_label;
        }
        if !["row", "pane", "hidden"].contains(&ly.pins.as_str()) {
            ly.pins = lyd.pins;
        }
        if !["start", "end"].contains(&ly.pin_side.as_str()) {
            ly.pin_side = lyd.pin_side;
        }
        if !["off", "always", "newtab"].contains(&ly.bookmarks_bar.as_str()) {
            ly.bookmarks_bar = lyd.bookmarks_bar;
        }
        ly.frame_gap = ly.frame_gap.min(FRAME_PX_MAX);
        ly.frame_radius = ly.frame_radius.min(FRAME_PX_MAX);
        let nt = &mut a.newtab;
        let ntd = NewTabPrefs::default();
        let mut seen_sec = std::collections::HashSet::new();
        nt.order.retain(|x| NEWTAB_SECTIONS.contains(&x.as_str()) && seen_sec.insert(x.clone()));
        if !["narrow", "medium", "wide"].contains(&nt.width.as_str()) {
            nt.width = ntd.width;
        }
        if !["center", "top"].contains(&nt.align.as_str()) {
            nt.align = ntd.align;
        }
        nt.tiles = nt.tiles.clamp(4, 16);
        nt.mark_size = nt.mark_size.clamp(48, 220);
        if !["small", "medium", "large"].contains(&nt.tile_size.as_str()) {
            nt.tile_size = ntd.tile_size;
        }
        if !["small", "medium", "large"].contains(&nt.clock_size.as_str()) {
            nt.clock_size = ntd.clock_size.clone();
        }
        if !["plain", "yellow", "green", "blue", "pink", "violet"].contains(&nt.note_tint.as_str()) {
            nt.note_tint = ntd.note_tint;
        }
        let lk = &mut a.look;
        lk.colors.retain(|k, v| LOOK_COLORS.contains(&k.as_str()) && valid_hex(v));
        if !["raised", "flat"].contains(&lk.keys.as_str()) {
            lk.keys = "raised".into();
        }
        if !["hairline", "none", "bold"].contains(&lk.borders.as_str()) {
            lk.borders = "hairline".into();
        }
        let rd = &mut a.reader;
        let rdd = ReaderPrefs::default();
        rd.size = rd.size.clamp(READER_SIZE_MIN, READER_SIZE_MAX);
        if !["narrow", "medium", "wide"].contains(&rd.width.as_str()) {
            rd.width = rdd.width;
        }
        if !["serif", "sans"].contains(&rd.face.as_str()) {
            rd.face = rdd.face;
        }
    }
}

/// Browsing history, kept apart from the tab state so it can be cleared on its own.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
pub struct History {
    pub entries: Vec<HistoryEntry>,
}

impl History {
    /// Records a visit. Only http(s); one entry per URL (fragment ignored); capped at
    /// `HISTORY_CAP` with the oldest dropped.
    pub fn visit(&mut self, url: &str, title: &str, now: u64) {
        if !is_web_url(url) {
            return;
        }
        let key = url.split('#').next().unwrap_or(url).to_string();
        if let Some(e) = self.entries.iter_mut().find(|e| e.url == key) {
            e.visits = e.visits.saturating_add(1);
            e.last_visit_ms = now;
            if !title.is_empty() {
                e.title = clip(title, MAX_TITLE);
            }
            return;
        }
        self.entries.push(HistoryEntry { url: key, title: clip(title, MAX_TITLE), last_visit_ms: now, visits: 1 });
        if self.entries.len() > HISTORY_CAP {
            self.entries.sort_by_key(|e| std::cmp::Reverse(e.last_visit_ms));
            self.entries.truncate(HISTORY_CAP);
        }
    }

    /// A page already in history got its title (pages that change inside set it late).
    /// Returns true if the entry changed. Counts no visit.
    pub fn retitle(&mut self, url: &str, title: &str) -> bool {
        let key = url.split('#').next().unwrap_or(url);
        let title = clip(title, MAX_TITLE);
        match self.entries.iter_mut().find(|e| e.url == key) {
            Some(e) if !title.is_empty() && e.title != title => {
                e.title = title;
                true
            }
            _ => false,
        }
    }

    /// Search by title or URL; frecency order (visits weighted by recency).
    pub fn search(&self, query: &str, now: u64, limit: usize) -> Vec<HistoryEntry> {
        let q = query.trim().to_lowercase();
        let mut hits: Vec<(f64, &HistoryEntry)> = self
            .entries
            .iter()
            .filter(|e| q.is_empty() || e.url.to_lowercase().contains(&q) || e.title.to_lowercase().contains(&q))
            .map(|e| {
                let days = now.saturating_sub(e.last_visit_ms) as f64 / 86_400_000.0;
                (f64::from(e.visits) / (1.0 + days), e)
            })
            .collect();
        hits.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(std::cmp::Ordering::Equal));
        hits.into_iter().take(limit).map(|(_, e)| e.clone()).collect()
    }

    /// Merges an imported visit: keeps the higher visit count and the later time.
    pub fn merge(&mut self, url: &str, title: &str, visits: u32, last_ms: u64) {
        if !is_web_url(url) {
            return;
        }
        let key = url.split('#').next().unwrap_or(url).to_string();
        if let Some(e) = self.entries.iter_mut().find(|e| e.url == key) {
            e.visits = e.visits.max(visits);
            if last_ms > e.last_visit_ms {
                e.last_visit_ms = last_ms;
                if !title.is_empty() {
                    e.title = clip(title, MAX_TITLE);
                }
            }
            return;
        }
        self.entries.push(HistoryEntry { url: key, title: clip(title, MAX_TITLE), last_visit_ms: last_ms, visits: visits.max(1) });
    }

    /// Keeps the newest `HISTORY_CAP` entries.
    pub fn trim(&mut self) {
        if self.entries.len() > HISTORY_CAP {
            self.entries.sort_by_key(|e| std::cmp::Reverse(e.last_visit_ms));
            self.entries.truncate(HISTORY_CAP);
        }
    }

    pub fn clear_since(&mut self, since_ms: u64) {
        self.entries.retain(|e| e.last_visit_ms < since_ms);
    }

    /// Forgets one page. Returns true if it was there.
    pub fn remove(&mut self, url: &str) -> bool {
        let key = url.split('#').next().unwrap_or(url);
        let before = self.entries.len();
        self.entries.retain(|e| e.url != key);
        self.entries.len() != before
    }
}
