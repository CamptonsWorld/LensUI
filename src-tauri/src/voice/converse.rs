//! One spoken line at a time, and which word of it is being said: a talk's answers, what Lens reads
//! out, and Lens Buddy. Lens says it by itself (`say.rs`); a voice only Windows' older speech has
//! goes through a small PowerShell. A line stops at any moment (speaking over it, Stop, Esc).

use super::say::{self, Manner, Trouble};
use std::io::{BufRead, BufReader, Write};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};

/// How far a line is.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Progress {
    Started,
    /// Character offset (UTF-16 units into the text) of the word being spoken.
    Word(usize),
    /// How loud it is from now on, 0 to 100 for each `say::STEP_MS`.
    Sound(Vec<u8>),
    Done,
}

/// What a line from the older way's process means: "S" | "W <pos> <len>" | "E" (pure, tested).
pub fn parse_line(line: &str) -> Option<Progress> {
    let mut it = line.split_whitespace();
    match it.next()? {
        "S" => Some(Progress::Started),
        "E" => Some(Progress::Done),
        "W" => it.next()?.parse().ok().map(Progress::Word),
        _ => None,
    }
}

/// The index of the word that contains (or starts after) UTF-16 offset `pos` (pure, tested).
/// Words are whitespace-separated, as the frontend splits them.
pub fn word_index(text: &str, pos: usize) -> usize {
    let mut idx = 0usize;
    let mut in_word = false;
    let mut u16_off = 0usize;
    for c in text.chars() {
        let ws = c.is_whitespace();
        if !ws && !in_word {
            if u16_off > pos {
                return idx.saturating_sub(1);
            }
            idx += 1;
        }
        in_word = !ws;
        u16_off += c.len_utf16();
        if u16_off > pos && in_word {
            return idx.saturating_sub(1);
        }
    }
    idx.saturating_sub(1)
}

/// PowerShell that speaks stdin (UTF-8, whatever the PC's code page is) and prints progress lines.
/// The voice's name and speed arrive in environment variables; nothing is interpolated into the
/// script. It gives up when nothing has begun after four seconds.
pub const SCRIPT: &str = "Add-Type -AssemblyName System.Speech; \
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer; \
if ($env:LENS_TTS_VOICE) { try { $s.SelectVoice($env:LENS_TTS_VOICE) } catch {} }; \
if ($env:LENS_TTS_RATE) { try { $s.Rate = [int]$env:LENS_TTS_RATE } catch {} }; \
$t = (New-Object IO.StreamReader([Console]::OpenStandardInput(), [Text.Encoding]::UTF8)).ReadToEnd(); \
Register-ObjectEvent -InputObject $s -EventName SpeakProgress -SourceIdentifier lensp | Out-Null; \
$null = $s.SpeakAsync($t); [Console]::Out.WriteLine('S'); [Console]::Out.Flush(); \
$started = $false; $t0 = Get-Date; \
do { Start-Sleep -Milliseconds 25; \
  if ($s.State -eq 'Speaking') { $started = $true }; \
  foreach ($e in @(Get-Event -SourceIdentifier lensp -ErrorAction SilentlyContinue)) { \
    [Console]::Out.WriteLine('W ' + $e.SourceEventArgs.CharacterPosition + ' ' + $e.SourceEventArgs.CharacterCount); \
    Remove-Event -EventIdentifier $e.EventIdentifier }; \
  [Console]::Out.Flush(); \
  $for = ((Get-Date) - $t0).TotalSeconds \
} while (-not ($started -and $s.State -eq 'Ready') -and ($started -or $for -lt 4) -and $for -lt 600); \
[Console]::Out.WriteLine('E'); [Console]::Out.Flush()";

/// Who is saying the line.
enum By {
    /// Lens itself: set this and it falls silent.
    Lens(Arc<AtomicBool>),
    /// Windows' older speech, in its own program.
    Older(Child),
}

struct Speaking {
    id: u64,
    by: By,
}

impl Speaking {
    fn hush(self) {
        match self.by {
            By::Lens(flag) => flag.store(true, Ordering::Relaxed),
            By::Older(mut child) => {
                let _ = child.kill();
                let _ = child.wait();
            }
        }
    }
}

fn current() -> &'static Mutex<Option<Speaking>> {
    static CUR: OnceLock<Mutex<Option<Speaking>>> = OnceLock::new();
    CUR.get_or_init(|| Mutex::new(None))
}

/// A line begins. Two at once would talk over each other, so the one before it falls silent.
fn begin(id: u64, by: By) {
    let before = current().lock().ok().and_then(|mut c| c.replace(Speaking { id, by }));
    if let Some(s) = before {
        s.hush();
    }
}

fn next_id() -> u64 {
    static N: OnceLock<Mutex<u64>> = OnceLock::new();
    let mut n = N.get_or_init(|| Mutex::new(0)).lock().unwrap_or_else(|e| e.into_inner());
    *n += 1;
    *n
}

pub fn is_speaking() -> bool {
    speaking().is_some()
}

/// The answer being spoken now.
pub fn speaking() -> Option<u64> {
    current().lock().ok().and_then(|c| c.as_ref().map(|s| s.id))
}

/// The answer `id`, if it is still the current one: from here on nothing is being spoken.
fn over(id: u64) -> Option<Speaking> {
    let mut c = current().lock().ok()?;
    if c.as_ref().is_some_and(|s| s.id == id) {
        c.take()
    } else {
        None
    }
}

/// Stops the current answer, if any. Returns true when something was speaking.
pub fn stop() -> bool {
    let taken = current().lock().ok().and_then(|mut c| c.take());
    let spoke = taken.is_some();
    if let Some(s) = taken {
        s.hush();
    }
    spoke
}

/// Longer than this nobody listens to.
const LONGEST: usize = 4000;
type Tell = Arc<dyn Fn(u64, Progress) + Send + Sync>;

/// Speaks `text`, calling `tell(id, progress)` from a thread of its own. Replaces any answer already
/// being spoken. Returns the line's number, or why it can't be heard: then the words are all there is.
pub fn speak(text: &str, how: &Manner, tell: Tell) -> Result<u64, String> {
    stop();
    let text: String = text.chars().filter(|c| !c.is_control() || *c == '\n').take(LONGEST).collect();
    if text.trim().is_empty() {
        return Err("Nothing to say.".into());
    }
    if !say::can_be_heard() {
        return Err(say::NOTHING_TO_PLAY_ON.into());
    }
    let id = next_id();
    let hush = Arc::new(AtomicBool::new(false));
    begin(id, By::Lens(hush.clone()));
    let (heard, ended) = (tell.clone(), tell.clone());
    let said = say::say(
        text.clone(),
        how.clone(),
        hush,
        move |p| heard(id, p),
        move |_| {
            // Before anyone hears of it: the state sent with "done" must not say that Lens is
            // still speaking.
            over(id);
            ended(id, Progress::Done);
        },
    );
    match said {
        Ok(()) => Ok(id),
        Err(trouble) => {
            let still = over(id).is_some();
            match trouble {
                Trouble::NoSound(why) => Err(why),
                // Stopped while the voice was looked for.
                Trouble::NoVoice(_) if !still => {
                    tell(id, Progress::Done);
                    Ok(id)
                }
                Trouble::NoVoice(_) => older(id, &text, how, tell).map(|()| id),
            }
        }
    }
}

/// Speaks with Windows' older voices, in a program of their own.
fn older(id: u64, text: &str, how: &Manner, tell: Tell) -> Result<(), String> {
    let mut cmd = Command::new("powershell.exe");
    cmd.args(["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", SCRIPT])
        .env("LENS_TTS_VOICE", &how.voice)
        .env("LENS_TTS_RATE", how.older_rate().to_string())
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
    }
    let mut child = cmd.spawn().map_err(|e| format!("Couldn't start Windows speech: {}", e))?;
    crate::failsafe::job::adopt(&child);
    if let Some(mut pipe) = child.stdin.take() {
        let _ = pipe.write_all(text.as_bytes());
    }
    let out = child.stdout.take().ok_or("Couldn't read Windows speech.")?;
    begin(id, By::Older(child));
    crate::failsafe::thread::spawn(move || {
        let mut done = false;
        let mut ended = None;
        for line in BufReader::new(out).lines().map_while(Result::ok) {
            if let Some(p) = parse_line(&line) {
                if p == Progress::Done {
                    // As above. Its process takes a moment longer to go.
                    done = true;
                    ended = over(id);
                }
                tell(id, p);
            }
        }
        // The process ended (finished, killed or failed): clear it if it's still ours.
        if let Some(Speaking { by: By::Older(mut child), .. }) = ended.or_else(|| over(id)) {
            let _ = child.wait();
        }
        if !done {
            tell(id, Progress::Done);
        }
    });
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn progress_lines() {
        assert_eq!(parse_line("S"), Some(Progress::Started));
        assert_eq!(parse_line("W 12 5"), Some(Progress::Word(12)));
        assert_eq!(parse_line("E"), Some(Progress::Done));
        assert_eq!(parse_line("W x"), None);
        assert_eq!(parse_line("garbage"), None);
        assert_eq!(parse_line(""), None);
    }

    #[test]
    fn word_indices() {
        let t = "The XM6. RTINGS measured it";
        assert_eq!(word_index(t, 0), 0);
        assert_eq!(word_index(t, 4), 1); // "XM6."
        assert_eq!(word_index(t, 9), 2); // "RTINGS"
        assert_eq!(word_index(t, 16), 3); // "measured"
        assert_eq!(word_index(t, 999), 4);
        // UTF-16 offsets: "Café" then "naïve" (é and ï are one unit each); an emoji is two.
        assert_eq!(word_index("Café naïve 😀 ok", 5), 1);
        assert_eq!(word_index("Café naïve 😀 ok", 14), 3);
        assert_eq!(word_index("", 3), 0);
    }
}
