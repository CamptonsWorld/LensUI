//! Where a file dropped on the Shelf or Lens Command is on this PC.
//!
//! These pages take things dragged from anywhere: text, links, their own rows and files. Tauri's
//! own file-drop handler is off for them (`dragDropEnabled: false` in tauri.conf.json), because on
//! Windows it takes every drag before the page sees it. The page then gets the files themselves,
//! which never say where they are, so it hands them to WebView2 with a small message and this
//! answers with their paths (`src/shell/droppedFiles.ts`). Only a file the person dropped on the
//! page can be asked about.

/// The pages that ask.
const PAGES: [&str; 2] = ["command", "edgeshelf"];

pub(crate) fn asks(label: &str) -> bool {
    PAGES.contains(&label)
}

/// Pure: the number of the page's question, if this message is one.
pub(crate) fn question(json: &str) -> Option<u64> {
    if json.len() > 64 {
        return None;
    }
    serde_json::from_str::<serde_json::Value>(json).ok()?.get("lensFiles")?.as_u64()
}

/// Pure: the answer, in the order the files came. None for one that isn't a file on this PC (a
/// picture dragged out of a web page, an attachment that was never saved).
pub(crate) fn answer(id: u64, paths: &[Option<String>]) -> String {
    serde_json::json!({ "lensFiles": id, "paths": paths }).to_string()
}

/// Answers `label`'s page. Called once for each page's WebView2 (app::renderer).
#[cfg(windows)]
pub(crate) fn attach(core: &webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2, label: &str) {
    use webview2_com::Microsoft::Web::WebView2::Win32::{ICoreWebView2File, ICoreWebView2WebMessageReceivedEventArgs2};
    use webview2_com::{take_pwstr, WebMessageReceivedEventHandler};
    use windows_core::{Interface, HSTRING, PWSTR};
    if !asks(label) {
        return;
    }
    let handler = WebMessageReceivedEventHandler::create(Box::new(move |sender, args| {
        crate::failsafe::guard::ffi_guard("dropped-files", (), || {
            let (Some(view), Some(args)) = (sender.as_ref(), args.as_ref()) else { return };
            // SAFETY: plain calls on objects WebView2 handed to this callback; each string is freed.
            unsafe {
                let mut json = PWSTR::null();
                if args.WebMessageAsJson(&mut json).is_err() {
                    return;
                }
                let Some(id) = question(&take_pwstr(json)) else { return };
                let mut paths = Vec::new();
                if let Ok(files) = args.cast::<ICoreWebView2WebMessageReceivedEventArgs2>().and_then(|a| a.AdditionalObjects()) {
                    let mut count = 0u32;
                    let _ = files.Count(&mut count);
                    for i in 0..count.min(64) {
                        let path = files.GetValueAtIndex(i).and_then(|f| f.cast::<ICoreWebView2File>()).and_then(|f| {
                            let mut p = PWSTR::null();
                            f.Path(&mut p).map(|()| take_pwstr(p))
                        });
                        paths.push(path.ok().filter(|p| !p.is_empty()));
                    }
                }
                let _ = view.PostWebMessageAsJson(&HSTRING::from(answer(id, &paths)));
            }
        });
        Ok(())
    }));
    let mut token = 0i64;
    // SAFETY: `core` is a live WebView2 on its own thread; it keeps the handler.
    if unsafe { core.add_WebMessageReceived(&handler, &mut token) }.is_err() {
        eprintln!("[Lens UI] Files dropped on the {label} page won't have their paths.");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_question_about_files_is_answered() {
        assert_eq!(question(r#"{"lensFiles":7}"#), Some(7));
        assert_eq!(question(r#""a message for Tauri""#), None);
        assert_eq!(question(r#"{"lensFiles":"7"}"#), None);
        assert_eq!(question(&format!(r#"{{"lensFiles":7,"x":"{}"}}"#, "y".repeat(80))), None);
        assert!(asks("edgeshelf") && asks("command") && !asks("settings"));
    }

    #[test]
    fn every_file_gets_its_own_answer() {
        assert_eq!(answer(7, &[Some("C:\\a.txt".into()), None]), r#"{"lensFiles":7,"paths":["C:\\a.txt",null]}"#);
    }

    /// Tauri's handler on Windows takes every drag, so pages with drops of their own turn it off.
    #[test]
    fn pages_with_their_own_drops_get_them() {
        let conf: serde_json::Value = serde_json::from_str(include_str!("../../tauri.conf.json")).unwrap();
        let windows = conf["app"]["windows"].as_array().unwrap();
        for label in ["command", "edgeshelf", "overview", "settings", "cleaner", "nowplaying"] {
            let w = windows.iter().find(|w| w["label"] == label).unwrap();
            assert_eq!(w["dragDropEnabled"], serde_json::Value::Bool(false), "{label}");
        }
        // The Dock takes files through Tauri (src/dock/hooks/useFileDrop.ts).
        assert!(windows.iter().find(|w| w["label"] == "dock").unwrap().get("dragDropEnabled").is_none());
    }
}
