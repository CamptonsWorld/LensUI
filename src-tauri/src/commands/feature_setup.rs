//! Feature setups (docs/SETUP.md, "Feature setups"): the full-screen slides that turn on one
//! feature (camera gestures, voice, or Feeds & Messages) in the same shape as Lens setup. One window,
//! `featuresetup`, built on first use; the page asks which flow to show.

use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager};

pub(crate) const LABEL: &str = "featuresetup";
/// Sent to the window when it opens: the flow's id.
const EVT_OPEN: &str = "lens://featuresetup/open";
/// The flows a feature setup can show ("calibrate": only camera gestures' "where you sit" page;
/// "social": Feeds & Messages, docs/plans/social-feed-inbox.md; "mobile": Lens Mobile, docs/MOBILE.md).
pub(crate) const FLOWS: [&str; 5] = ["gestures", "calibrate", "voice", "social", "mobile"];

static FLOW: Mutex<String> = Mutex::new(String::new());

/// The flow to show: a known id, or gestures.
pub(crate) fn flow_or_default(flow: &str) -> &'static str {
    FLOWS.iter().find(|f| **f == flow).copied().unwrap_or("gestures")
}

/// Opens the setup for one feature ("gestures", "voice" or "social") from Settings, Command or
/// the feature's own window.
#[tauri::command]
pub(crate) fn open_feature_setup(app: AppHandle, flow: String) {
    let flow = flow_or_default(&flow);
    *FLOW.lock().unwrap_or_else(|e| e.into_inner()) = flow.to_string();
    let fresh = app.get_webview_window(LABEL).is_none();
    let st = app.state::<crate::AppState>();
    crate::commands::surfaces::open_surface(app.clone(), st, LABEL.into());
    if !fresh {
        let _ = app.emit_to(LABEL, EVT_OPEN, flow);
    }
}

/// The flow the window should show (asked once when its page first loads).
#[tauri::command]
pub(crate) fn feature_setup_flow() -> String {
    let f = FLOW.lock().unwrap_or_else(|e| e.into_inner()).clone();
    flow_or_default(&f).to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_known_flows_open() {
        assert_eq!(flow_or_default("voice"), "voice");
        assert_eq!(flow_or_default("gestures"), "gestures");
        assert_eq!(flow_or_default("calibrate"), "calibrate");
        assert_eq!(flow_or_default("social"), "social");
        assert_eq!(flow_or_default("mobile"), "mobile");
        assert_eq!(flow_or_default("rm -rf"), "gestures");
        assert_eq!(flow_or_default(""), "gestures");
    }
}
