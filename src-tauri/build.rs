fn main() {
    // win_update::default_channel reads this at compile time (main-channel.yml sets it).
    println!("cargo:rerun-if-env-changed=LENS_DEFAULT_CHANNEL");
    let windows_msvc = std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") && std::env::var("CARGO_CFG_TARGET_ENV").as_deref() == Ok("msvc");
    // Windows gives the main thread a 1 MB stack. Tauri runs synchronous commands there, and in
    // debug builds `save_config_cmd` (a large LensConfig, copied a few times, plus everything it
    // re-applies) came close enough that small additions overflowed it in the failsafe E2E
    // ("thread 'main' has overflowed its stack", exit 0xC00000FD). 8 MB, like Linux.
    if windows_msvc {
        println!("cargo:rustc-link-arg-bins=/STACK:8388608");
    }
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") {
        // The app manifest (Common Controls v6, the same one Tauri embeds by default) goes into
        // every linked target, the unit-test program too. Tauri only puts it in the app, and
        // without it Windows loads the old comctl32, which has no SetWindowSubclass or
        // DefSubclassProc by name: a test program that links tao's window code then fails to start
        // (0xC0000139, STATUS_ENTRYPOINT_NOT_FOUND).
        let out = std::path::PathBuf::from(std::env::var("OUT_DIR").unwrap());
        let manifest = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("windows").join("app.manifest");
        println!("cargo:rerun-if-changed={}", manifest.display());
        let rc = out.join("lens-manifest.rc");
        let path = manifest.display().to_string().replace('\\', "\\\\");
        std::fs::write(&rc, format!("1 24 \"{path}\"\n")).expect("write lens-manifest.rc");
        embed_resource::compile_for_everything(&rc, embed_resource::NONE).manifest_required().expect("compile the app manifest");
        let windows = tauri_build::WindowsAttributes::new_without_app_manifest();
        tauri_build::try_build(tauri_build::Attributes::new().windows_attributes(windows)).expect("failed to run tauri-build");
    } else {
        tauri_build::build()
    }
}
