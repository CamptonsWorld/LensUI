// Lens Buddy on its own (apps/buddy/README.md): one window with the Buddy's studio, and the phone's
// Chat under its Phone view. Everything it shows is in its pages; there are no commands to call.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("Lens Buddy could not start");
}
