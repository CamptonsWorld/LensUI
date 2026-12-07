// Renders Lens's six pointer families (src-tauri/src/win_cursors.rs, the same code Windows gets) to
// PNGs for the README pointer GIF. Built with plain rustc, no Cargo: tools/media/showcase.mjs runs
//   rustc --edition 2021 --cfg lens_standalone -O tools/media/cursors/render.rs -o <tmp>/render
//   <tmp>/render <outdir>
#[path = "../../../src-tauri/src/win_cursors.rs"]
#[allow(dead_code)]
mod win_cursors;
use win_cursors::*;

fn main() {
    let out = std::env::args().nth(1).expect("out dir");
    std::fs::create_dir_all(&out).unwrap();
    let families = [("obsidian", CursorFamily::Obsidian), ("accent", CursorFamily::Accent), ("glass", CursorFamily::Glass), ("dot", CursorFamily::Dot), ("outline", CursorFamily::Outline), ("retro", CursorFamily::Retro)];
    let roles = [("arrow", CursorRole::Arrow), ("hand", CursorRole::Hand), ("ibeam", CursorRole::IBeam), ("wait", CursorRole::Wait), ("move", CursorRole::SizeAll), ("no", CursorRole::No)];
    for (fname, fam) in families {
        for (dark, tone) in [(true, "dark"), (false, "light")] {
            let style = CursorStyle { family: fam, dark, accent: "#8b7cf0".into(), high_visibility: false };
            for (rname, role) in roles {
                let img = render_cursor(role, &style, 128, 0.0);
                let png = encode_png(img.size, img.size, &img.rgba);
                std::fs::write(format!("{out}/{fname}-{tone}-{rname}.png"), png).unwrap();
            }
            // The busy pointer spins: twelve phases for the GIF.
            for k in 0..12 {
                let img = render_cursor(CursorRole::Wait, &style, 128, k as f32 / 12.0);
                std::fs::write(format!("{out}/{fname}-{tone}-wait-{k:02}.png"), encode_png(img.size, img.size, &img.rgba)).unwrap();
            }
        }
    }
}
