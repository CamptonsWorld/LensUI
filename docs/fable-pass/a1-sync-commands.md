# Fable pass A1: commands that run on Lens's main thread

Taken 2026-12-03 on the prep branch (main 5d2ff947 + PR 2). A Tauri command without `async` runs on the main thread, which also carries every window's messages, so slow work there freezes the Dock and Top Bar.

How the list was made: a script (kept below) reads every `#[tauri::command]` that is not async, follows the functions it calls inside the crate, and flags anything that reaches a program launch, a sleep, a registry call, a cross-process COM call, a `SendMessage` or the network. Work inside `thread::spawn` is not counted. Names shared by more than two functions are not followed, so this is a triage list, not a proof.

Result: 576 commands were on the main thread. 516 reach none of those (state reads, emits, window calls): **fine**. The 60 flagged ones:

## Made async in this chunk (13)

| Command | Why it could stall |
|---|---|
| `selection_read`, `selection_to_shelf`, `selection_micro_save` | wait up to 150 ms (twice on a cold PC) for a UI Automation read in another app |
| `selection_bar_paste_preview` | opens the clipboard, retrying while another app holds it |
| `cleaner_overview` | runs `reg query` and waits for it; reads free space on every drive |
| `apps_release_run` | hashes the whole installer file again before running it |
| `apply_folder_theme_cmd`, `revert_folder_theme_cmd`, `apply_all_user_folders_cmd`, `revert_all_user_folders_cmd`, `apply_global_folder_theme_cmd`, `revert_global_folder_theme_cmd` | run `attrib` up to three times per folder and wait each time |
| `set_windows_titlebar_accent_cmd` | broadcasts a settings change to every open window (up to 200 ms each) |

## Fine as they are (looked at)

| Command | Verdict |
|---|---|
| `apps_reveal`, `desktop_reveal_cmd`, `bug_report_save`, `tester_reveal_report`, `browser_download_reveal`, `smooth_open_folder_cmd`, `studio_open_exports_folder`, `cleaner_open`, `music_open_search`, `music_eq_open_editor`, `install_windhawk_cmd`, `run_shell_command_cmd`, `apps_run`, `snip_record_start` | start a program and do not wait for it |
| `mobile_pair`, `mobile_set_on` | false alarm (the sleep is in the music remote's function of the same name, whose command is already async) |
| `snip_set_settings`, `save_config_cmd` (sleep) | the sleeps are on threads of their own |
| `power_action_cmd` | Lens is exiting |
| `get_config`, `get_windows_theme`, `get_window_styling_cmd`, `tester_environment`, `get_workspaces_status_cmd`, `get_window_workspaces_cmd`, `get_shell_mode_status_cmd` | a few local registry reads |
| `music_level`, `music_glow_level` | in-process audio meter read |
| `selection_bar_state`, `selection_bar_fit` | read state the bar already holds |

## Left for the chunk that owns them

| Command | Note | Chunk |
|---|---|---|
| `save_config_cmd`, `save_config_patch_cmd` | turning "Also use this accent in Windows" off restores the accent and broadcasts a settings change on the main thread (rare, up to 200 ms per slow window); workspaces registry writes | B1 |
| `selection_policy_set` | applies the policy (registry + a message) inline | C2 |
| `set_wallpaper_settings_cmd`, `backdrop_migration_undo` | `sync_wallpaper` finds the desktop layer, which can wait on Explorer (the watcher already runs it on a thread) | B3 |
| `tiling_action_cmd`, `switch_virtual_desktop_cmd`, `send_window_to_workspace_cmd`, `move_window_to_workspace_cmd` | virtual desktop COM calls into Explorer | A2 |
| `test_corner_action_cmd` | runs the corner action inline | A2 |
| `voice_answer`, `voice_run_text`, `music_spotify_overlay_answer` | not read yet | C1/D |
| `enable_shell_mode_cmd`, `disable_shell_mode_cmd`, `start_explorer_shell_cmd` | Checked: Shell Mode is retired in code (`SHELL_MODE_AVAILABLE` is false, so enabling always refuses and never reaches the registry write); turning it off and starting Explorer stay so a leftover can be undone. Fine | done |

Script: `/mnt/project-files/fable-pass/sync-commands.py` (run from the repo root).
