/// Keys Windows reads as "extended" on a real keyboard: the Win keys and the arrows. Sent without
/// the flag and without a scan code (as before 2026-12-04), the arrows can be read as the number
/// pad's arrows, which Num Lock turns into digits, and the Top Bar's < and > were reported doing
/// nothing on Campton's PC. Lens Mobile's key sender already sends them this way. Pure; unit-tested.
#[cfg_attr(not(windows), allow(dead_code))]
pub fn extended_key(vk: u16) -> bool {
    matches!(vk, 0x5B | 0x5C | 0x25 | 0x26 | 0x27 | 0x28)
}

/// One key press or release with its real scan code and the extended flag where it belongs.
#[cfg(windows)]
fn key_input(vk: u16, up: bool) -> windows::Win32::UI::Input::KeyboardAndMouse::INPUT {
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        MapVirtualKeyW, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYBD_EVENT_FLAGS,
        KEYEVENTF_EXTENDEDKEY, KEYEVENTF_KEYUP, MAPVK_VK_TO_VSC, VIRTUAL_KEY,
    };
    let mut flags = KEYBD_EVENT_FLAGS::default();
    if up {
        flags |= KEYEVENTF_KEYUP;
    }
    if extended_key(vk) {
        flags |= KEYEVENTF_EXTENDEDKEY;
    }
    let scan = unsafe { MapVirtualKeyW(vk as u32, MAPVK_VK_TO_VSC) } as u16;
    INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 {
            ki: KEYBDINPUT { wVk: VIRTUAL_KEY(vk), wScan: scan, dwFlags: flags, time: 0, dwExtraInfo: 0 },
        },
    }
}

/// Presses the keys in order, then lets them go in reverse order.
#[cfg(windows)]
fn send_chord(keys: &[u16]) {
    use windows::Win32::UI::Input::KeyboardAndMouse::{SendInput, INPUT};
    let mut inputs: Vec<INPUT> = keys.iter().map(|&k| key_input(k, false)).collect();
    inputs.extend(keys.iter().rev().map(|&k| key_input(k, true)));
    let sent = unsafe { SendInput(&inputs, std::mem::size_of::<INPUT>() as i32) } as usize;
    if sent != inputs.len() {
        crate::tester::log("warn", "desktops", &format!("Windows took {sent} of {} keys for a desktop switch", inputs.len()));
    }
}

pub fn switch_virtual_desktop(direction: &str) {
    #[cfg(windows)]
    {
        const LWIN: u16 = 0x5B;
        const LCONTROL: u16 = 0xA2;
        match direction {
            "left" | "prev" => send_chord(&[LWIN, LCONTROL, 0x25]),
            "right" | "next" => send_chord(&[LWIN, LCONTROL, 0x27]),
            "new" => send_chord(&[LWIN, LCONTROL, 0x44]),   // D
            "close" => send_chord(&[LWIN, LCONTROL, 0x73]), // F4
            "overview" => send_chord(&[LWIN, 0x09]),        // Tab
            _ => {}
        }
    }
    #[cfg(not(windows))]
    {
        let _ = direction;
    }
}

#[cfg(test)]
mod tests {
    use super::extended_key;

    #[test]
    fn win_and_arrow_keys_are_sent_as_extended_keys() {
        for vk in [0x5B, 0x25, 0x27] {
            assert!(extended_key(vk), "{vk:#x} must carry the extended flag or Num Lock turns it into a number pad key");
        }
        for vk in [0xA2, 0x44, 0x73, 0x09] {
            assert!(!extended_key(vk), "{vk:#x} is an ordinary key");
        }
    }
}
