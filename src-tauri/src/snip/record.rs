//! Screen recording through ffmpeg's `gdigrab` input (the same ffmpeg Lens already uses for
//! transcription). Lens builds the arguments; ffmpeg runs as a child process with no console, and
//! stops cleanly when Lens writes `q` to its stdin.
//!
//! The video is written in finished parts (a fragmented MP4), so the file plays up to its last part
//! however ffmpeg or Lens ends. After Stop, an ordinary copy with its index in front takes its place.
//!
//! The recording border is drawn *outside* the captured rect, so it never appears in the video.
//! GIFs are made after recording with a two-pass palette for clean colours.

use super::geom::Rect;
use std::time::Duration;

#[derive(Debug, Clone, PartialEq)]
pub struct RecordOptions {
    pub rect: Rect,
    pub fps: u32,
    /// small | balanced | best
    pub quality: String,
    /// DirectShow audio device name; empty = no audio.
    pub mic: String,
    pub draw_cursor: bool,
}

/// Even sizes are required by H.264 4:2:0; shrink by one pixel when odd.
pub fn even(r: &Rect) -> Rect {
    Rect::new(r.x, r.y, (r.w - (r.w & 1)).max(2), (r.h - (r.h & 1)).max(2))
}

fn crf(quality: &str) -> &'static str {
    match quality {
        "small" => "30",
        "best" => "18",
        _ => "23",
    }
}

/// Frames between two key frames: x264's own 250, or 8 seconds' worth at low frame rates. A part of
/// the file ends at each key frame, so this is also the most a sudden end can cost.
fn key_frames_every(fps: u32) -> u32 {
    (fps * 8).min(250)
}

/// Arguments for recording to an MP4 at `out`.
pub fn record_args(o: &RecordOptions, out: &str) -> Vec<String> {
    let r = even(&o.rect);
    let mut a: Vec<String> = vec!["-hide_banner".into(), "-loglevel".into(), "error".into(), "-y".into()];
    // A deeper input queue keeps the screen and the microphone from dropping frames while the
    // encoder catches up (ffmpeg warns "thread message queue blocking" without it).
    a.extend(["-thread_queue_size", "1024", "-f", "gdigrab", "-framerate"].iter().map(|s| s.to_string()));
    a.push(o.fps.clamp(5, 60).to_string());
    a.extend(["-offset_x".into(), r.x.to_string(), "-offset_y".into(), r.y.to_string()]);
    a.extend(["-video_size".into(), format!("{}x{}", r.w, r.h)]);
    a.extend(["-draw_mouse".into(), if o.draw_cursor { "1" } else { "0" }.into()]);
    a.extend(["-i".into(), "desktop".into()]);
    let has_mic = !o.mic.trim().is_empty();
    if has_mic {
        // A small device buffer gets the voice going sooner (the default 500 ms buffer lost about
        // a second at the start of a take).
        a.extend(["-thread_queue_size", "1024", "-rtbufsize", "256M", "-audio_buffer_size", "50", "-f", "dshow", "-i"].iter().map(|s| s.to_string()));
        a.push(format!("audio={}", o.mic.trim()));
    }
    // "veryfast" measured best on a 1080p screen with a mic (CAMPTOP, Dec 14: ~25 fps, against
    // 17-20 fps with "ultrafast").
    a.extend(["-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-crf"].iter().map(|s| s.to_string()));
    a.push(crf(&o.quality).into());
    a.extend(["-g".into(), key_frames_every(o.fps.clamp(5, 60)).to_string()]);
    if has_mic {
        // aresample stretches the audio to the video clock, so the voice stays in sync on long takes.
        a.extend(["-af", "aresample=async=1000:first_pts=0", "-c:a", "aac", "-b:a", "128k"].iter().map(|s| s.to_string()));
    }
    // The index goes first and each part carries its own, so the file plays without a clean end.
    // Every part is handed to Windows as soon as it is whole: without that, the file ended in the
    // middle of one after a kill (checked with ffmpeg 6.1, 7.1 and 8.1).
    a.extend(["-movflags", "+frag_keyframe+empty_moov+default_base_moof", "-flush_packets", "1"].iter().map(|s| s.to_string()));
    a.push(out.into());
    a
}

/// Arguments to copy a recording into an ordinary MP4 with its index in front, without re-encoding.
/// `out` has a name of its own (see [`unfinished_copy`]), so the format is said out loud.
pub fn copy_args(input: &str, out: &str) -> Vec<String> {
    ["-hide_banner", "-loglevel", "error", "-y", "-i", input, "-map", "0", "-c", "copy", "-movflags", "+faststart", "-f", "mp4", out]
        .iter()
        .map(|s| s.to_string())
        .collect()
}

/// Arguments that make ffmpeg describe a file on stderr. It writes nothing.
pub fn describe_args(input: &str) -> Vec<String> {
    vec!["-hide_banner".into(), "-i".into(), input.into()]
}

/// What is really in a recorded file.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Contents {
    /// It opens, and plays for this many ms.
    Plays(u64),
    /// It isn't there, or it is only the start of a file with no picture in it.
    Nothing,
    /// ffmpeg couldn't open it.
    Unreadable,
    /// ffmpeg couldn't be asked.
    Unknown,
}

/// What a file holds, from what ffmpeg says about it. Only a file ffmpeg opened and found empty is
/// `Nothing`: one that is locked for a moment may still hold a recording.
pub fn read_contents(stderr: &str) -> Contents {
    if let Some(ms) = parse_length_ms(stderr) {
        Contents::Plays(ms)
    } else if stderr.contains("Duration: N/A") || stderr.contains("moov atom not found") {
        Contents::Nothing
    } else {
        Contents::Unreadable
    }
}

/// How long a file plays, from ffmpeg's "Duration: 01:02:03.45, start: …" line.
fn parse_length_ms(stderr: &str) -> Option<u64> {
    let line = stderr.lines().find_map(|l| l.trim_start().strip_prefix("Duration: "))?;
    let mut parts = line.split(',').next()?.trim().split(':');
    let hours: u64 = parts.next()?.parse().ok()?;
    let minutes: u64 = parts.next()?.parse().ok()?;
    let seconds: f64 = parts.next()?.parse().ok()?;
    let ms = (hours * 60 + minutes) * 60_000 + (seconds * 1000.0).round() as u64;
    (ms > 0).then_some(ms)
}

/// Whether the copy holds all of the recording. ffmpeg can report success for a copy that stopped
/// at a damaged spot, and such a copy must never take the recording's place.
pub fn copy_is_whole(recording_ms: u64, copy_ms: u64) -> bool {
    copy_ms + 500 >= recording_ms
}

/// Where the ordinary copy is made: beside the recording, under a name no player picks up.
pub fn unfinished_copy(recording: &std::path::Path) -> std::path::PathBuf {
    recording.with_extension("mp4.part")
}

/// Whether a file name is one [`unfinished_copy`] gives a Lens recording.
pub fn is_unfinished_copy(name: &str) -> bool {
    name.starts_with("Lens Recording ") && name.ends_with(".mp4.part")
}

/// How long Lens waits for ffmpeg to close the file. While the file grows it is still being
/// written (a slow or busy disk), so the wait goes on, up to `limit`.
#[derive(Debug, Clone, Copy)]
pub struct StopWait {
    /// How much longer the microphone runs first, so the last words aren't cut off.
    pub voice_tail: Duration,
    /// Give up after this long without the file growing.
    pub quiet: Duration,
    pub limit: Duration,
    /// End ffmpeg after that. Quit leaves it to finish while the rest is put back: it was asked to
    /// close, and it ends with Lens at the latest (`failsafe::job`).
    pub then_end_it: bool,
}

pub const STOP_WAIT: StopWait = StopWait {
    voice_tail: Duration::from_millis(1200),
    quiet: Duration::from_secs(10),
    limit: Duration::from_secs(120),
    then_end_it: true,
};

/// Quit gives every step 2.5 s together (`power::TOGETHER_LIMIT`), and the file is safe already.
pub const QUIT_WAIT: StopWait = StopWait {
    voice_tail: Duration::ZERO,
    quiet: Duration::from_millis(1500),
    limit: Duration::from_millis(1500),
    then_end_it: false,
};

impl StopWait {
    /// Whether to go on waiting, `waited` after Stop, when the file last grew at `grew` (after Stop).
    pub fn goes_on(&self, waited: Duration, grew: Duration) -> bool {
        waited < self.limit && waited.saturating_sub(grew) < self.quiet
    }
}

/// How a recording came to its end.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum End {
    /// Stop was pressed and ffmpeg closed the file.
    Stopped,
    /// Stop was pressed, but ffmpeg didn't close the file in time.
    Stuck,
    /// ffmpeg ended before Stop.
    ByItself,
}

/// Why ffmpeg ended by itself, in plain words, when its last lines say.
fn early_reason(stderr: &str) -> Option<&'static str> {
    let said = stderr.to_ascii_lowercase();
    if said.contains("no space left on device") {
        Some("the disk is full")
    } else if said.contains("failed to capture image") {
        Some("Windows stopped showing the screen")
    } else {
        None
    }
}

/// What the bar says about a recording that is on the disk and plays. "Saved" alone only when it
/// holds everything up to Stop.
pub fn saved_message(end: End, stderr: &str) -> String {
    match (end, early_reason(stderr)) {
        (End::Stopped, None) => "Saved".into(),
        (End::Stopped, Some(why)) => format!("The end may be missing: {why}."),
        (End::Stuck, _) => "The end may be missing.".into(),
        (End::ByItself, why) => format!("Stopped early: {}.", why.unwrap_or("the recorder closed")),
    }
}

/// What the bar says about a file that is on the disk and can't be read back.
pub const MAY_NOT_OPEN: &str = "This recording may not open. Try recording again.";

/// What the bar says when there is no recording to open. The recorder's own words go to the log.
pub fn nothing_saved_message(stderr: &str) -> String {
    match early_reason(stderr) {
        Some("the disk is full") => "Nothing was saved: the disk is full. Free some space and record again.".into(),
        Some(why) => format!("Nothing was saved: {why}. Try recording again."),
        None => "Nothing was saved. Try recording again.".into(),
    }
}

/// Arguments to cut `[start, end)` seconds out of a recording without re-encoding.
pub fn trim_args(input: &str, start: f64, end: f64, out: &str) -> Vec<String> {
    let s = start.max(0.0);
    let e = end.max(s + 0.1);
    vec![
        "-hide_banner".into(),
        "-loglevel".into(),
        "error".into(),
        "-y".into(),
        "-ss".into(),
        format!("{s:.3}"),
        "-to".into(),
        format!("{e:.3}"),
        "-i".into(),
        input.into(),
        "-c".into(),
        "copy".into(),
        out.into(),
    ]
}

/// Arguments to turn an MP4 into a GIF (palette in one filter graph).
pub fn gif_args(input: &str, fps: u32, max_width: u32, out: &str) -> Vec<String> {
    let fps = fps.clamp(5, 30);
    let filter = format!(
        "fps={fps},scale='min({max_width},iw)':-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=sierra2_4a"
    );
    vec![
        "-hide_banner".into(),
        "-loglevel".into(),
        "error".into(),
        "-y".into(),
        "-i".into(),
        input.into(),
        "-filter_complex".into(),
        filter,
        "-loop".into(),
        "0".into(),
        out.into(),
    ]
}

/// The microphone a recording uses: none when sound is off, the one chosen in settings when it is
/// still plugged in, otherwise the first one Windows lists (its default is usually first).
pub fn pick_mic(audio: bool, chosen: &str, available: &[String]) -> Option<String> {
    if !audio {
        return None;
    }
    let chosen = chosen.trim();
    if !chosen.is_empty() && available.iter().any(|m| m == chosen) {
        return Some(chosen.to_string());
    }
    available.first().cloned()
}

/// The line ffmpeg wrote that says what went wrong, for a short message: the last one, unless that
/// is only ffmpeg's general "Error opening input…" summary, when the line naming the cause wins.
pub fn last_error_line(stderr: &str) -> Option<String> {
    // "[dshow @ 000001] Could not run graph" -> "Could not run graph"
    let strip = |l: &str| -> String {
        let l = l.trim();
        match (l.starts_with('['), l.find("] ")) {
            (true, Some(i)) => l[i + 2..].trim().to_string(),
            _ => l.to_string(),
        }
    };
    let lines: Vec<String> = stderr.lines().map(strip).filter(|l| !l.is_empty()).collect();
    let general = |l: &&String| l.starts_with("Error opening input") || l.starts_with("Error opening output");
    // dshow names a missing device twice ("…of type audio", then "…of type video"): the first
    // "Could not" line is the one about what was asked for.
    let pick = lines
        .iter()
        .find(|l| l.starts_with("Could not"))
        .or_else(|| lines.iter().rev().find(|l| !general(l)))
        .or_else(|| lines.last())?;
    Some(pick.chars().take(160).collect())
}

/// Parses `ffmpeg -list_devices true -f dshow -i dummy` output into audio device names.
pub fn parse_dshow_audio(stderr: &str) -> Vec<String> {
    let mut out = Vec::new();
    let mut in_audio_section = false;
    for line in stderr.lines() {
        if line.contains("DirectShow audio devices") {
            in_audio_section = true;
            continue;
        }
        if line.contains("DirectShow video devices") {
            in_audio_section = false;
            continue;
        }
        if line.contains("Alternative name") {
            continue;
        }
        // Newer ffmpeg: `"Microphone (Realtek)" (audio)`; older: a quoted name inside the audio section.
        let Some(start) = line.find('"') else { continue };
        let Some(len) = line[start + 1..].find('"') else { continue };
        let name = &line[start + 1..start + 1 + len];
        let is_audio = line.trim_end().ends_with("(audio)") || (in_audio_section && !line.trim_end().ends_with("(video)"));
        if is_audio && !name.is_empty() && !out.iter().any(|n| n == name) {
            out.push(name.to_string());
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn record_args_use_even_rect_and_no_audio_by_default() {
        let o = RecordOptions { rect: Rect::new(-1919, 100, 801, 601), fps: 30, quality: "balanced".into(), mic: String::new(), draw_cursor: true };
        let a = record_args(&o, "out.mp4");
        let s = a.join(" ");
        assert!(s.contains("-offset_x -1919 -offset_y 100"));
        assert!(s.contains("-video_size 800x600"));
        assert!(s.contains("-crf 23"));
        assert!(!s.contains("dshow"));
        assert!(s.ends_with("out.mp4"));
    }

    #[test]
    fn the_file_plays_without_a_clean_end() {
        let mut o = RecordOptions { rect: Rect::new(0, 0, 100, 100), fps: 30, quality: "balanced".into(), mic: String::new(), draw_cursor: true };
        let s = record_args(&o, "x.mp4").join(" ");
        assert!(s.ends_with("-movflags +frag_keyframe+empty_moov+default_base_moof -flush_packets 1 x.mp4"), "{s}");
        assert!(!s.contains("faststart"), "the index is never left for the end");
        // A key frame (and with it a finished part) at least every 8 seconds or so, at any rate.
        assert!(s.contains("-g 240 "));
        o.fps = 60;
        assert!(record_args(&o, "x.mp4").join(" ").contains("-g 250 "));
        o.fps = 1;
        assert!(record_args(&o, "x.mp4").join(" ").contains("-g 40 "));
    }

    #[test]
    fn the_copy_has_its_index_in_front_and_a_name_of_its_own() {
        let path = std::path::Path::new("Lens Recording 2026-12-23 at 10.20.11.mp4");
        let part = unfinished_copy(path);
        assert_eq!(part.to_str(), Some("Lens Recording 2026-12-23 at 10.20.11.mp4.part"));
        assert_eq!(part.with_extension("").to_str(), path.to_str(), "and it leads back to the recording");
        let s = copy_args("a.mp4", "a.mp4.part").join(" ");
        assert!(s.contains("-i a.mp4 -map 0 -c copy -movflags +faststart -f mp4 a.mp4.part"), "{s}");
        assert!(is_unfinished_copy("Lens Recording 2026-12-23 at 10.20.11.mp4.part"));
        for other in ["Lens Recording 2026-12-23 at 10.20.11.mp4", "Holiday.mp4.part", "Lens Recording 1.part"] {
            assert!(!is_unfinished_copy(other), "{other}");
        }
    }

    #[test]
    fn only_a_whole_copy_takes_the_place_of_the_recording() {
        assert!(copy_is_whole(10_070, 10_070));
        assert!(copy_is_whole(10_070, 9_700), "sound and picture end a little apart");
        assert!(copy_is_whole(10_070, 10_120));
        assert!(!copy_is_whole(10_070, 6_100), "a copy that stopped at a damaged spot");
    }

    #[test]
    fn reads_what_a_file_holds_from_ffmpeg() {
        let said = "Input #0, mov,mp4,m4a,3gp,3g2,mj2, from 'x.mp4':\n  Metadata:\n    encoder         : Lavf61.7.100\n  Duration: 01:02:03.45, start: 0.000000, bitrate: 2784 kb/s\n  Stream #0:0\nAt least one output file must be specified\n";
        assert_eq!(read_contents(said), Contents::Plays(3_723_450));
        assert_eq!(read_contents("  Duration: 00:00:00.03, start: 0.0"), Contents::Plays(30));
        assert_eq!(read_contents("  Duration: N/A, bitrate: N/A\n"), Contents::Nothing, "the start of a file and nothing in it");
        assert_eq!(read_contents("[in#0 @ 0x1] moov atom not found\nError opening input files: Invalid data found when processing input\n"), Contents::Nothing);
        // Not empty as far as anyone knows, so the file is kept.
        assert_eq!(read_contents("[in#0 @ 0x1] Error opening input: Permission denied\n"), Contents::Unreadable);
        assert_eq!(read_contents("  Duration: 00:00:00.00, start: 0.0"), Contents::Unreadable);
    }

    #[test]
    fn stop_waits_while_the_file_grows_and_quit_does_not() {
        let s = Duration::from_secs;
        assert!(STOP_WAIT.goes_on(s(9), s(0)), "more than the closing of an ordinary file needs");
        assert!(!STOP_WAIT.goes_on(s(10), s(0)), "nothing written for 10 s: ffmpeg is stuck");
        assert!(STOP_WAIT.goes_on(s(60), s(58)), "a slow disk that is still being written to");
        assert!(!STOP_WAIT.goes_on(s(120), s(119)), "but never for ever");
        assert!(QUIT_WAIT.goes_on(Duration::from_millis(900), s(0)));
        assert!(!QUIT_WAIT.goes_on(s(2), s(2)), "Quit goes on even while the file grows");
        assert!(QUIT_WAIT.voice_tail + QUIT_WAIT.limit <= Duration::from_millis(1500));
        assert!(!QUIT_WAIT.then_end_it, "and lets ffmpeg finish closing the file meanwhile");
    }

    #[test]
    fn an_early_end_is_said_in_plain_words() {
        let full = "[vost#0:0/libx264 @ 0x1] Error submitting a packet to the muxer: No space left on device\n[out#0/mp4 @ 0x2] Error closing file: No space left on device\n";
        let hidden = "[gdigrab @ 0x1] Failed to capture image (error 5)\n[in#0/gdigrab @ 0x2] Error during demuxing: I/O error\n";
        assert_eq!(saved_message(End::Stopped, ""), "Saved");
        assert_eq!(saved_message(End::ByItself, full), "Stopped early: the disk is full.");
        assert_eq!(saved_message(End::ByItself, hidden), "Stopped early: Windows stopped showing the screen.");
        assert_eq!(saved_message(End::ByItself, ""), "Stopped early: the recorder closed.");
        assert_eq!(saved_message(End::Stuck, ""), "The end may be missing.");
        assert_eq!(saved_message(End::Stopped, full), "The end may be missing: the disk is full.", "it filled up while closing the file");
        assert_eq!(nothing_saved_message(full), "Nothing was saved: the disk is full. Free some space and record again.");
        assert_eq!(nothing_saved_message(hidden), "Nothing was saved: Windows stopped showing the screen. Try recording again.");
        assert_eq!(nothing_saved_message("[x @ 0x1] Something odd\n"), "Nothing was saved. Try recording again.");
        assert_eq!(nothing_saved_message(""), "Nothing was saved. Try recording again.");
    }

    #[test]
    fn mic_adds_audio() {
        let o = RecordOptions { rect: Rect::new(0, 0, 100, 100), fps: 99, quality: "best".into(), mic: "Microphone (USB)".into(), draw_cursor: false };
        let a = record_args(&o, "x.mp4");
        assert!(a.contains(&"audio=Microphone (USB)".to_string()));
        assert!(a.contains(&"aac".to_string()));
        assert!(a.contains(&"60".to_string()));
        assert!(a.contains(&"18".to_string()));
    }

    #[test]
    fn mic_inputs_get_a_deep_queue_and_resample() {
        let o = RecordOptions { rect: Rect::new(0, 0, 100, 100), fps: 30, quality: "balanced".into(), mic: "Mic".into(), draw_cursor: true };
        let s = record_args(&o, "x.mp4").join(" ");
        assert!(s.contains("-thread_queue_size 1024 -f gdigrab"));
        assert!(s.contains("-thread_queue_size 1024 -rtbufsize 256M -audio_buffer_size 50 -f dshow -i audio=Mic"));
        assert!(s.contains("-af aresample=async=1000:first_pts=0 -c:a aac"));
        assert!(s.contains("-draw_mouse 1"));
        assert!(s.contains("-preset veryfast"));
    }

    #[test]
    fn picks_a_mic() {
        let list = vec!["Headset (Jabra)".to_string(), "Microphone (USB)".to_string()];
        assert_eq!(pick_mic(false, "Microphone (USB)", &list), None, "sound off");
        assert_eq!(pick_mic(true, "Microphone (USB)", &list).as_deref(), Some("Microphone (USB)"));
        assert_eq!(pick_mic(true, "", &list).as_deref(), Some("Headset (Jabra)"), "default = first listed");
        assert_eq!(pick_mic(true, "Unplugged", &list).as_deref(), Some("Headset (Jabra)"), "a missing mic falls back");
        assert_eq!(pick_mic(true, "", &[]), None);
    }

    #[test]
    fn error_lines_are_short() {
        let e = "Input #0, gdigrab\n[dshow @ 0000020] Could not run graph (sometimes caused by a device already in use)\n\n";
        assert_eq!(last_error_line(e).as_deref(), Some("Could not run graph (sometimes caused by a device already in use)"));
        assert_eq!(last_error_line("  \n"), None);
        let bad_mic = "[dshow @ 01] Could not find audio only device with name [No Such Mic] among source devices of type audio.\n[dshow @ 01] Could not find audio only device with name [No Such Mic] among source devices of type video.\n[in#1 @ 02] Error opening input: I/O error\nError opening input file audio=No Such Mic.\nError opening input files: I/O error\n";
        assert_eq!(last_error_line(bad_mic).as_deref(), Some("Could not find audio only device with name [No Such Mic] among source devices of type audio."));
    }

    #[test]
    fn trim_and_gif() {
        let t = trim_args("in.mp4", -1.0, 0.0, "o.mp4");
        assert_eq!(&t[4..8], &["-ss".to_string(), "0.000".into(), "-to".into(), "0.100".into()]);
        assert!(gif_args("in.mp4", 99, 960, "o.gif").iter().any(|s| s.contains("fps=30") && s.contains("palettegen")));
    }

    #[test]
    fn parses_device_lists_old_and_new() {
        let new = r#"[dshow @ 0x1] "Integrated Camera" (video)
[dshow @ 0x1]   Alternative name "@device_pnp_\\?\usb"
[dshow @ 0x1] "Microphone Array (Realtek(R) Audio)" (audio)
[dshow @ 0x1]   Alternative name "@device_cm_{33D9}"
[dshow @ 0x1] "Headset (Jabra)" (audio)"#;
        assert_eq!(parse_dshow_audio(new), vec!["Microphone Array (Realtek(R) Audio)", "Headset (Jabra)"]);
        let old = r#"[dshow @ 0x2] DirectShow video devices
[dshow @ 0x2]  "Integrated Camera"
[dshow @ 0x2] DirectShow audio devices
[dshow @ 0x2]  "Microphone (USB)"
[dshow @ 0x2]     Alternative name "@device_cm_{1}""#;
        assert_eq!(parse_dshow_audio(old), vec!["Microphone (USB)"]);
    }
}
