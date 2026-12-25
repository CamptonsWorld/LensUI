use super::*;

/// Whoever says one of these wants to do something once, for Lens to learn, and hasn't said what.
#[test]
fn to_begin() {
    for t in [
        "watch me", "Watch me!", "watch me closely", "watch me do this", "Watch me do something", "watch me now", "watch this", "Watch this.", "watch and learn", "watch closely", "watch what I do",
        "watch how I do this", "watch how i do it", "learn this", "learn from me", "learn by watching me", "learn from what I do", "learn how to do this", "learn how I do it", "let me show you",
        "let me show you something", "Let me show you how it's done", "let me show you how", "let me teach you something", "let me teach you a trick", "I'll show you", "i'll show you how to do it",
        "I want to teach you something new", "can I show you something?", "can I teach you a trick?", "remember what I do", "remember how I do this", "note down what I do", "record what I do",
        "take notes of what I do", "pay attention to what I'm doing", "make a routine from what I do", "make a routine of what I do", "record a macro", "make me a macro", "teach you something",
        "hey, watch me", "ok watch this", "please watch me", "now watch me", "watch me and learn", "and watch this", "I'd like to show you something",
    ] {
        assert_eq!(start(t), Some(None), "{t}");
    }
}

#[test]
fn to_begin_with_a_name() {
    for (t, name) in [
        ("watch me do the weekly report", "Weekly report"),
        ("Watch me do my Weekly Report.", "Weekly Report"),
        ("watch me make a page break", "Make a page break"),
        ("watch me send an invoice", "Send an invoice"),
        ("watch me turn on word wrap", "Turn on word wrap"),
        ("learn how to make a page break", "Make a page break"),
        ("learn how I do the weekly report", "Weekly report"),
        ("learn to do the backup", "Backup"),
        ("let me show you how to make a page break", "Make a page break"),
        ("let me show you how I export the video", "Export the video"),
        ("I'll show you how to turn on Word Wrap", "Turn on Word Wrap"),
        ("let me teach you how to do my invoices", "Invoices"),
        ("watch how I rename the photos", "Rename the photos"),
        ("remember how I do the timesheet", "Timesheet"),
        ("remember how to open the VPN", "Open the VPN"),
        ("hey watch me do the timesheet now", "Timesheet"),
        ("watch me as I do the timesheet", "Timesheet"),
        ("watch me save this as a PDF", "Save this as a PDF"),
        ("please learn how to log in to the router", "Log in to the router"),
    ] {
        assert_eq!(start(t), Some(Some(name.into())), "{t}");
    }
}

/// Nobody who says one of these wants to be watched.
#[test]
fn what_it_is_not() {
    for t in [
        "", "watch", "watch a film", "watch the news", "watch YouTube", "watch my screen", "watch out", "watch the download", "watch me dance", "watch me sleep", "watch me play", "copy me", "follow me",
        "mirror me", "learn French", "learn to code", "teach me something", "teach me voice control", "show me how to print", "show me around", "how do I learn this", "what did you learn", "remember this",
        "remember that I like tea", "remember that as morning", "remind me to stretch", "record my screen", "record a video", "take notes", "take a note", "let me see", "let me know what this is",
        "I'll show up later", "watch me do the weekly report that my manager asked for on Monday before the meeting with everybody", "tell me what you see", "look at this", "look at me", "note",
    ] {
        assert!(start(t).is_none(), "{t}: {:?}", start(t));
    }
}

#[test]
fn while_it_watches() {
    use WatchWord::*;
    for (word_, says) in [
        (
            Done,
            &[
                "done", "Done!", "I'm done", "im done", "all done", "that's it", "That's it.", "thats all", "that's all of it", "finished", "I'm finished", "finish", "end", "and done", "got it?", "did you get that?",
                "you got it", "there you go", "that's how you do it", "that's how it's done", "ok done", "ok that's it", "stop watching", "you can stop watching now", "stop recording", "what did you learn?", "enough",
                "that will do", "that's it thanks", "done, thank you", "I am done now",
            ][..],
        ),
        (
            Back,
            &[
                "forget the last one", "forget that one", "not that one", "Not that!", "no, not that one", "scratch that", "undo that", "leave that out", "leave out the last step", "take that back", "delete the last step",
                "remove the last one", "that one doesn't count", "don't count that", "that was a mistake", "oops", "that was wrong", "skip that one", "oops, wrong one",
            ],
        ),
        (Stop, &["stop", "Stop!", "stop it", "stop now", "quit"]),
        (Drop, &["cancel", "never mind", "nevermind", "forget it", "forget everything", "start over", "don't keep it", "don't save any of it", "drop it"]),
    ] {
        for t in says {
            assert_eq!(word(t), Some(word_), "{t}");
        }
    }
    for t in ["", "what's this", "where's Save?", "hello", "stop the music", "forget the milk", "close Notepad", "I'm done with this job at last and I want to go home", "done is better than perfect", "undo"] {
        assert_eq!(word(t), None, "{t}");
    }
}

/// "Done" is said about anything, so it means this only while Lens watches: no way to begin is a word for it.
#[test]
fn a_way_to_begin_is_no_word_while_it_watches() {
    for t in ["watch me", "learn this", "watch me do the weekly report", "let me show you something"] {
        assert_eq!(word(t), None, "{t}");
    }
}

#[test]
fn a_name_is_kept_as_a_name() {
    assert_eq!(name_of(" \"weekly report\". "), "Weekly report");
    assert_eq!(name_of("ärger"), "Ärger");
    assert_eq!(name_of(""), "");
}

#[test]
fn about_what_it_learned() {
    for (wish_, says) in [
        (Wish::Keep(None), &["keep it", "Keep it!", "yes, keep it", "save that", "save it for me", "ok keep it", "keep them", "remember it", "make it a routine", "keep it please"][..]),
        (Wish::Replace, &["replace it", "Yes, replace it.", "overwrite the old one", "use the new one"]),
        (Wish::Both, &["keep both", "Keep both.", "both", "keep both of them", "yes, keep both", "no, keep it as well"]),
        (Wish::Try, &["do it now", "do it", "try it", "Try it out", "run it", "now you do it", "your turn", "you do it", "now you", "can you do it?", "do it once", "do that again"]),
        (Wish::List, &["what did you learn?", "what have you noted", "show me the steps", "read me the list", "which steps are there"]),
        (Wish::Forget, &["forget it", "never mind", "no thanks", "no", "throw it away", "don't keep it", "delete it", "I don't need it"]),
        (Wish::Without(None), &["not that one", "forget the last one", "without the last one", "leave out the last step", "remove the last one"]),
        (Wish::Without(Some(3)), &["leave out step 3", "without step three", "remove the third step", "forget the third one", "take out step number 3", "drop the 3rd step"]),
        (Wish::Without(Some(12)), &["skip step 12", "delete step twelve", "without the 12th one"]),
    ] {
        for t in says {
            assert_eq!(wish(t, false, true), Some(wish_.clone()), "{t}");
            assert!(!matches!(wish(t, false, false), Some(w) if w == wish_), "{t}: there is nothing that it could be about");
        }
    }
    for (t, name) in [
        ("keep it as weekly report", "Weekly report"),
        ("Keep it as Weekly Report.", "Weekly Report"),
        ("call it page break", "Page break"),
        ("save that under the name \"Invoices\"", "Invoices"),
        ("yes, call it My morning", "My morning"),
        ("its name is backup", "Backup"),
        ("it's called Word Wrap on", "Word Wrap on"),
        ("keep it and call it done", "Done"),
    ] {
        assert_eq!(wish(t, false, true), Some(Wish::Keep(Some(name.into()))), "{t}");
    }
    for t in ["", "hello", "what's this", "close Notepad", "keep the window open", "save the file", "do the dishes", "call it a day", "call Mum", "forget step", "without step 0", "remove the first line", "stop", "done", "yes", "how do I keep it"] {
        assert_eq!(wish(t, false, true), None, "{t}");
    }
}

/// The same words are about something else at another time, and another "watch me" is always understood.
#[test]
fn what_a_sentence_is_about_depends_on_what_goes_on() {
    assert_eq!(wish("watch me", false, false), Some(Wish::Start(None)));
    assert_eq!(wish("watch me do the weekly report", true, false), Some(Wish::Start(Some("Weekly report".into()))));
    assert_eq!(wish("watch me", false, true), Some(Wish::Start(None)));
    assert_eq!(wish("done", true, true), Some(Wish::Word(WatchWord::Done)));
    assert_eq!(wish("forget it", true, false), Some(Wish::Word(WatchWord::Drop)));
    assert_eq!(wish("what did you learn", true, false), Some(Wish::Word(WatchWord::Done)));
    for t in ["done", "stop", "forget it", "keep it", "do it now"] {
        assert_eq!(wish(t, false, false), None, "{t}");
    }
    assert_eq!(wish("turn on dark mode", true, true), None, "that is something for Lens to do");
}

#[test]
fn what_is_a_part_of_windows() {
    for (exe, class) in [("explorer.exe", "Shell_TrayWnd"), ("explorer.exe", "XamlExplorerHostIslandWindow"), ("explorer.exe", "#32770"), ("searchhost.exe", "Windows.UI.Core.CoreWindow"), ("startmenuexperiencehost.exe", "")] {
        assert!(of_windows(exe, class), "{exe} {class}");
    }
    for (exe, class) in [("explorer.exe", "CabinetWClass"), ("notepad.exe", "#32770"), ("systemsettings.exe", "ApplicationFrameWindow"), ("", "")] {
        assert!(!of_windows(exe, class), "{exe} {class}");
    }
}
