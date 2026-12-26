//! Lens Browser — a light browser built into Lens (docs/LENS_BROWSER.md).
//!
//! * `model`  — spaces, folders, tabs, sleeping, history, bookmarks, the address bar (pure).
//! * `gating` — the agent's approval rules (pure).
//! * `filter` — a small top-level navigation block list (pure), always part of `blocklist`.
//! * `blocklist` — "Lens blocks ads and trackers": filter lists on every request a page makes.
//! * `icons`  — real favicons, fetched by the core and handed to the frame as data URLs.
//! * `net`    — the only way Lens Browser's own code reaches the network (lists, icons).
//! * `store`  — files under %APPDATA%\LensUI\browser\.
//! * `profiles` — the folders of removed spaces: marked, then deleted once the engine lets go.
//! * `host`   — the frame window, WebView2 child webviews and the page agent bridge.
//! * `page_events` — what a tab's page tells Lens: new windows, moves inside a page, sound.
//! * `prefs`  — privacy, site defaults, passwords, downloads, start-up and accessibility settings.
//! * `settings_patch` — settings saved as changes, and what each change needs done (pure).
//! * `permissions` — site permissions (camera, microphone, location…) and their prompt.
//! * `auto_pip` — the mini player: a playing video pops out when you switch tabs.
//! * `media_dl` — transcripts and videos saved into Downloads (yt-dlp, set up by the person).
//! * `import` — bookmarks, history, tabs and Arc spaces from other browsers (never passwords).

pub mod agent_control;
pub mod auto_pip;
pub mod blocklist;
pub mod boot_paint;
pub mod bring;
pub mod default_browser;
pub mod filter;
pub mod freeze;
pub mod gating;
pub mod host;
pub mod icons;
pub mod import;
pub mod keys;
pub mod learn;
pub mod media_dl;
pub mod model;
pub mod net;
pub mod orb_motion;
pub mod page_events;
pub mod page_fullscreen;
pub mod passwords;
pub mod permissions;
pub mod popup;
pub mod prefs;
pub mod profiles;
pub mod save_ask;
pub mod secure;
pub mod settings_patch;
pub mod store;
pub mod titles;

#[cfg(test)]
mod tests;
