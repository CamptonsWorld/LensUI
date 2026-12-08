# Window frame guard

**Asked by Campton, 2026-12-08:** "the old Windows glitch where there's a window entirely around
my dock or one of the windows. We need an ultimate clever fix for this."

## What people saw

An empty Windows 7-style frame with Lens's icon and caption buttons around a Dock, a light-blue
"Lens Dock" title bar strip across a screen, or a thin outline around a Lens window. It came back
after each fix, on a different window or a different screen.

## Why it kept coming back

Lens windows are frameless and see-through. The window library (tao) keeps `WS_CAPTION` on them
and makes them frameless only by answering Windows' `WM_NCCALCSIZE` with "no frame". Windows still
draws a frame by itself when:

1. `WM_NCCALCSIZE` is answered by `DefWindowProc` (while a window is built, or during a rescale
   between displays with different scaling). The window gets a classic caption and border, and
   since DWM does not draw frames on see-through windows, Windows paints the Windows 7-style one.
2. `WM_NCACTIVATE`, `WM_SETTEXT` or `WM_SETICON` reach `DefWindowProc`, which paints the caption
   straight onto the window, even with no frame (the light-blue strip).
3. The theme engine sends the undocumented `WM_NCUAHDRAWCAPTION` / `WM_NCUAHDRAWFRAME`, which paint
   the classic caption and frame.
4. Windows 11 draws its 1 px window border, in the accent colour when that Windows setting is on.

Five earlier fixes (Dec 5 to 7: #80, #95, #122, #133 and the re-measure in 61e44b2) each covered
one window and raced the window library: measure again after moves, measure again on a timer, take
the caption bits off the extra Docks every tick, and a caption subclass on four windows. Settings,
the launcher, flyouts, Lens Browser, snips and every other window had none of them.

## The fix

`src-tauri/src/app/frame_guard.rs`, registered once in `lib.rs` as a plugin, so every Lens window
gets it the moment it is created, whoever builds it. It puts a subclass in front of tao:

- `WM_NCCALCSIZE`: tao answers first. Its answer stays only when it is no frame or tao's thin
  shadow border; a caption or classic border becomes no frame. Windows asks on every resize, so
  there is no race and nothing to re-measure. Maximised and minimised windows are left to tao.
- `WM_NCPAINT`, `WM_NCUAHDRAWCAPTION`, `WM_NCUAHDRAWFRAME`: nothing is drawn.
- `WM_NCACTIVATE`: activation goes on, without the caption repaint.
- `WM_SETTEXT`, `WM_SETICON`: stored without painting a caption.
- Windows 11's border colour is set to none.
- Desktop surfaces (no resize, no shadow: Dock, Top Bar, flyouts, widgets) also lose the caption
  bits for good: every style change passes through the guard, which takes them out again.
  Windows that resize or have a shadow keep them, since Aero Snap, the taskbar's minimise and the
  drop shadow need them.

Lens Browser with "Windows title bar" on has a real frame; it switches through
`frame_guard::set_framed`, and the guard leaves framed windows alone.

## The guard against coming back

Tests in `frame_guard.rs`:

- the plugin stays registered in `lib.rs`;
- no code changes a window's decorations except `frame_guard::set_framed`;
- every window in `tauri.conf.json` says `"decorations": false`;
- the old one-window patches (`drop_frame`, `guard_caption`, `keep_frameless`, timed re-measures)
  don't return;
- which frame sizes are kept, and which style bits surfaces lose.

## Other apps' windows (second commit)

On 2026-12-08 the frame showed over the Claude app. The window facts read on CAMPTOP: the Lens Dock
and Top Bar on the main screen still had the caption bits (style 0x14CB0000, the same caption,
window menu and min/max boxes the frame shows), and the frame carries Lens's orb icon, so it is a
full-screen Lens window, covered by the guard above. The same read found the Claude window itself
layered (EXSTYLE 0x00280100: WS_EX_LAYERED on a DirectComposition window, alpha 255, `LWA_ALPHA`,
no key, exactly what Lens's opacity layer leaves). A layer on a DirectComposition window (Chrome,
Edge, Electron apps, WinUI and Store apps) stops Windows drawing its frame, which is a second way
to get the Windows 7 one. `win_dwm_engine` now:

- never layers a DirectComposition window, or a window its app layered itself (`may_layer`);
- takes off a layer an older Lens left (`is_left_over_layer`, Lens's exact settings only);
- takes every layer off through `unlayer`, which also asks the app to measure its frame again
  (posted, so a busy app can't hold Lens); the guardian does the same after a crash.

Tests keep one place that adds a layer and one that removes it.

## Checks on a real PC

- `cargo check` and `cargo test --lib frame_guard` on CAMPTOP.
- Docks on all three displays (100 %, 150 %, 175 %), after a restart and after moving a Dock between
  displays: no frame.
- Click a Dock menu, the Top Bar, Settings, the launcher: no title bar strip, no outline.
- Windows setting "Show accent colour on title bars and window borders" on: no coloured outline.
- Lens Browser: Windows title bar on and off; snap, resize and minimise still work.
- Lens Home panel keeps its shadow and rounded corners.
