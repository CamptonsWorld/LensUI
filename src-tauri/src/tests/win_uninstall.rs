// Pure tests for the uninstall helpers. remove_all_lens_changes itself is not run here: on a
// real Windows runner it would edit the registry and Explorer settings.
use super::*;

#[test]
fn folders_to_check_dedupes_case_and_trailing_slashes() {
    let r = vec![
        "C:\\Users\\A\\Desktop\\".to_string(),
        "D:\\Proj".to_string(),
        "".to_string(),
    ];
    let c = vec![
        "C:\\Users\\a\\desktop".to_string(),
        "C:\\Users\\A\\Documents".to_string(),
    ];
    assert_eq!(
        folders_to_check(&r, &c),
        vec!["C:\\Users\\A\\Desktop\\", "D:\\Proj", "C:\\Users\\A\\Documents"]
    );
}

#[test]
fn data_is_kept_when_an_undo_step_failed() {
    let step = |name: &str, ok: bool| UninstallStep { step: name.into(), ok, detail: String::new() };
    assert!(data_deletion_blocked(&[step("Cursors", true), step("Accent", true)]).is_none());
    let why = data_deletion_blocked(&[step("Cursors", false), step("Accent", true), step("Folders", false)]).unwrap();
    assert!(why.contains("Cursors, Folders") && why.starts_with("Kept"));
}

#[test]
fn settings_stay_only_for_a_version_that_follows() {
    use SettingsAfter::*;
    // An uninstall: saved as off, so nothing is applied again if Lens comes back later.
    assert_eq!(settings_after(false, false, false), SaveOff);
    assert_eq!(settings_after(false, true, false), SaveOff);
    // A setup is putting another version in.
    assert_eq!(settings_after(false, false, true), Leave);
    assert_eq!(settings_after(false, true, true), Leave);
    // Asked to delete the data: gone, unless a failed undo still needs its backup.
    assert_eq!(settings_after(true, false, false), Delete);
    assert_eq!(settings_after(true, false, true), Delete);
    assert_eq!(settings_after(true, true, false), SaveOff);
    assert_eq!(settings_after(true, true, true), SaveOff);
}

#[test]
fn the_setup_and_lens_agree_on_the_event() {
    let hooks = include_str!("../../windows/hooks.nsh");
    assert!(hooks.contains(&format!("!define LENS_SETUP_EVENT \"{SETUP_EVENT}\"")));
}
