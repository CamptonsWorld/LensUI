# Spoken answers: study plan

Lens says things aloud in three places: the answer in a spoken talk, a line read back after a command
(Read answers aloud), and Lens Buddy, which speaks through Lens Voice. This is how the sound is made.
Started 2026-12-24 as part of Lens Buddy's round six ([lens-buddy.md](lens-buddy.md)); everything in it
but Buddy's own choices is for everyone who uses Lens Voice.

## What was wrong

Lens started a PowerShell for every line and let it speak with Windows' older voices.

- **It began late.** On GitHub's Windows PC, 1.2 to 1.7 seconds passed before the first sound. An answer
  that took 0.2 seconds to find took two to hear.
- **Punctuation outside plain English could come out wrong.** PowerShell reads what it is given in the
  PC's old code page, and Lens sends UTF-8: ’ ° é.
- **With nothing to play sound on, it "spoke" for up to ten minutes.** Nothing said that it never began, so the
  panel said Speaking and the microphone stayed out of the way.
- **Only the older voices.** Windows 10 and 11 have a second set, which starts at once, changes speed and
  pitch, and says exactly when each word is spoken.
- **Every voice reads every language.** An answer in German read by an English voice can't be followed.

## What changes

**Lens speaks by itself** (`src-tauri/src/voice/say.rs`), with Windows' newer voices
(`Windows.Media.SpeechSynthesis`) and no other program:

1. The text is cut into pieces at the ends of sentences. The first is made into sound and starts; the next
   is made while it plays. A long window read aloud starts as soon as a short answer.
2. Lens plays the sound itself, so it knows to the sample how far it is. The word on show is the word being said.
3. Stop is heard within a few hundredths of a second.
4. **How loud each moment is goes to the page along with the words** (25 numbers a second, 0 to 100, no
   sound). Buddy's mouth and the light in a spoken talk move with the voice.
5. No sound device, or no voice: Lens knows at once, says so in its log and shows the words at a reading pace.

**The older way stays** for a voice only it has (one the person installed for Windows' older speech), and for a
Windows without the newer voices. A voice made by someone else runs in its own program there, so a fault in it
can't take Lens down. It now reads its text as UTF-8 and gives up after four seconds in which nothing began.

**Which voice.** The one picked in Settings › Hands-free › Voice, under its older name too ("Microsoft Zira
Desktop" is "Microsoft Zira"). With none picked, Windows' own choice.

**The answer's language.** When a line is clearly in another language than its voice, and the PC has a voice for
that language, that one says it. It is told by the letters (Greek, Japanese) or by a few common words (`der`,
`und`), needs two of those to be sure, and never leaves the PC. A voice the person picked still reads English,
because that is what Lens itself speaks.

**Speed.** Slower, Usual, Faster or Fastest, under the voice in Settings. **Pitch** is Buddy's only: it is a part of
who it is, not a setting for reading.

## For Lens Buddy

- Each kept Buddy has its voice, its speed (Slower · Usual · Quicker) and its pitch (Lower · Usual · Higher). The
  voices Windows has stand beside Lens Voice's own and Voicebox's. Picking one says a short line in it.
- "talk faster", "speak more slowly", "use a deeper voice", "talk normally", with Undo.
- The mouth opens as far as the voice is loud, on the desktop, in the studio and in a spoken talk.

## What it costs

- The newer voices are part of Windows. Nothing is downloaded and nothing is sent anywhere.
- Two more parts of the `windows` crate (`Media_SpeechSynthesis`, `Media_Core`).
- The sound is made in Lens's own process and is in the PC's volume mixer as Lens.

## Checked

- [x] Reading a sound file, cutting text into pieces, loudness, languages and the choice of a voice: Rust tests.
- [x] Which word, loudness and stopping: played against a stand-in for the sound device.
- [x] On GitHub's Windows PC, which has no sound device: the voices are found (David, Zira, Mark), a line is made
      into sound with its words and their times (4.5 s of speech in 1.6 s), and Lens says that there is nothing to
      play it on (`tests/e2e/buddy.mjs`, voice).
- [ ] On a real PC, by ear.

## Not now

- Voices from the Narrator ("Natural") are not open to other programs.
- Speaking over Lens in a talk with Buddy waits until its microphone has been tried on a real PC.
