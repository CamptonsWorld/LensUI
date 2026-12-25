// The one rule for files that hold something a person made (keep/file.rs), pinned.
use super::*;

const EARLIER: Rule = Rule { copies: Copies::Earlier, what: None };
const SAME: Rule = Rule { copies: Copies::Same, what: None };
const NO_COPY: Rule = Rule { copies: Copies::None, what: None };

fn scratch(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("lensui-keepfile-{}-{}", std::process::id(), name));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    dir.join("list.json")
}

fn list(path: &Path, rule: Rule) -> Loaded<Vec<u32>> {
    load(path, rule, |b| serde_json::from_slice(b).map(Parsed::Good).map_err(|e| e.to_string()))
}

fn aside(path: &Path) -> Vec<Vec<u8>> {
    let mut found: Vec<PathBuf> = std::fs::read_dir(path.parent().unwrap()).unwrap().flatten().map(|e| e.path()).collect();
    found.retain(|p| p.to_string_lossy().contains(".unreadable-"));
    found.sort();
    found.iter().map(|p| std::fs::read(p).unwrap()).collect()
}

/// Reading `path` fails from here on, and not with "no such file": a folder stands in its place.
fn block(path: &Path) {
    let _ = std::fs::remove_file(path);
    std::fs::create_dir(path).unwrap();
}

fn unblock(path: &Path, bytes: &[u8]) {
    // Renamed into place, so a reader never sees half of it.
    let new = beside(path, ".new");
    std::fs::write(&new, bytes).unwrap();
    std::fs::remove_dir(path).unwrap();
    std::fs::rename(new, path).unwrap();
}

#[test]
fn no_file_means_nothing_saved_yet() {
    let path = scratch("missing");
    assert_eq!(list(&path, EARLIER), Loaded::Missing);
    assert!(aside(&path).is_empty());
    save(&path, EARLIER, b"[1]").unwrap();
    assert_eq!(list(&path, EARLIER), Loaded::Value(vec![1]));
    // Deleted on purpose: the copy doesn't bring it back.
    std::fs::remove_file(&path).unwrap();
    assert_eq!(list(&path, EARLIER), Loaded::Missing);
}

#[test]
fn an_error_that_passes_is_waited_out() {
    let path = scratch("passes");
    block(&path);
    let freed = path.clone();
    let free = std::thread::spawn(move || {
        std::thread::sleep(LOAD_PAUSE);
        unblock(&freed, b"[7]");
    });
    // "No such file" shows for a moment while the folder makes way, and that one isn't waited out.
    let mut got = read_patiently(&path, 500);
    while got.as_ref().is_err_and(|e| e.kind() == ErrorKind::NotFound) {
        got = read_patiently(&path, 500);
    }
    free.join().unwrap();
    assert_eq!(got.unwrap(), b"[7]");
}

#[test]
fn a_file_that_was_never_read_is_never_written() {
    let path = scratch("held");
    block(&path);
    assert_eq!(list(&path, EARLIER), Loaded::Unread);
    assert_eq!(save(&path, EARLIER, b"[]"), Err(NOT_SAVED.to_string()));
    unblock(&path, b"[1,2,3]");
    assert_eq!(save(&path, EARLIER, b"[]"), Err(NOT_SAVED.to_string()), "it can be read again, but no load has");
    assert_eq!(std::fs::read(&path).unwrap(), b"[1,2,3]");
    assert_eq!(list(&path, EARLIER), Loaded::Value(vec![1, 2, 3]));
    save(&path, EARLIER, b"[1,2]").unwrap();
    assert_eq!(std::fs::read(&path).unwrap(), b"[1,2]");
}

#[test]
fn a_held_file_that_is_gone_can_be_written_again() {
    let path = scratch("held-gone");
    block(&path);
    assert_eq!(list(&path, NO_COPY), Loaded::Unread);
    std::fs::remove_dir(&path).unwrap();
    save(&path, NO_COPY, b"[4]").unwrap();
    assert_eq!(std::fs::read(&path).unwrap(), b"[4]");
}

#[test]
fn the_last_good_copy_stands_in_for_a_file_that_cannot_be_read() {
    let path = scratch("held-copy");
    std::fs::write(&path, b"[1]").unwrap();
    assert_eq!(list(&path, EARLIER), Loaded::Value(vec![1]));
    save(&path, EARLIER, b"[1,2]").unwrap();
    block(&path);
    assert_eq!(list(&path, EARLIER), Loaded::Value(vec![1]));
    assert_eq!(save(&path, EARLIER, b"[1,9]"), Err(NOT_SAVED.to_string()));
    // Readable again: the save goes ahead, and what it replaces is kept.
    unblock(&path, b"[1,2]");
    save(&path, EARLIER, b"[1,9]").unwrap();
    assert_eq!(std::fs::read(&path).unwrap(), b"[1,9]");
    assert_eq!(aside(&path), vec![b"[1,2]".to_vec()]);
}

#[test]
fn nothing_is_set_aside_when_the_copy_already_holds_it() {
    let path = scratch("held-same");
    save(&path, SAME, b"[1,2]").unwrap();
    block(&path);
    assert_eq!(list(&path, SAME), Loaded::Value(vec![1, 2]));
    unblock(&path, b"[1,2]");
    save(&path, SAME, b"[1]").unwrap();
    assert!(aside(&path).is_empty());
}

#[test]
fn each_damaged_file_is_set_aside_under_its_own_name() {
    let path = scratch("damaged");
    for bad in [&b"{one"[..], b"{two", b"{three"] {
        std::fs::write(&path, bad).unwrap();
        assert_eq!(list(&path, NO_COPY), Loaded::Damaged(bad.to_vec()));
        assert!(!path.exists());
    }
    let mut kept = aside(&path);
    kept.sort();
    assert_eq!(kept, vec![b"{one".to_vec(), b"{three".to_vec(), b"{two".to_vec()]);
}

#[test]
fn a_damaged_file_is_replaced_by_its_last_good_copy() {
    let path = scratch("restored");
    std::fs::write(&path, b"[5,6]").unwrap();
    assert_eq!(list(&path, EARLIER), Loaded::Value(vec![5, 6]));
    std::fs::write(&path, vec![0u8; 64]).unwrap();
    assert_eq!(list(&path, EARLIER), Loaded::Value(vec![5, 6]));
    assert_eq!(std::fs::read(&path).unwrap(), b"[5,6]");
    assert_eq!(aside(&path), vec![vec![0u8; 64]]);
}

#[test]
fn a_repaired_file_stays_and_is_kept_aside_once() {
    let path = scratch("repaired");
    std::fs::write(&path, b"[1]").unwrap();
    let repair = |_: &[u8]| Ok(Parsed::Repaired(vec![0u32], vec!["it".into()]));
    for _ in 0..3 {
        assert_eq!(load(&path, EARLIER, repair), Loaded::Value(vec![0]));
    }
    assert_eq!(std::fs::read(&path).unwrap(), b"[1]");
    assert_eq!(aside(&path), vec![b"[1]".to_vec()]);
    assert!(!copy_path(&path).exists(), "a file that needed a repair is not a good copy");
}

#[test]
fn an_earlier_copy_is_renewed_by_a_load_and_now_and_then_by_a_save() {
    let path = scratch("earlier");
    std::fs::write(&path, b"[1]").unwrap();
    list(&path, EARLIER);
    let copy = || std::fs::read(copy_path(&path)).unwrap();
    assert_eq!(copy(), b"[1]");
    save(&path, EARLIER, b"[2]").unwrap();
    save(&path, EARLIER, b"[3]").unwrap();
    assert_eq!(copy(), b"[1]", "not with every save");
    // Its time is up: the next save copies the good file it is about to replace.
    state(&path).renewed = None;
    save(&path, EARLIER, b"[4]").unwrap();
    assert_eq!(copy(), b"[3]");
    // A file that isn't whole never becomes the copy.
    state(&path).renewed = None;
    std::fs::write(&path, b"[4").unwrap();
    save(&path, EARLIER, b"[5]").unwrap();
    assert_eq!(copy(), b"[3]");
}

#[test]
fn what_a_person_removes_leaves_every_copy() {
    let path = scratch("same");
    save(&path, SAME, b"[1,2]").unwrap();
    save(&path, SAME, b"[1]").unwrap();
    assert_eq!(std::fs::read(copy_path(&path)).unwrap(), b"[1]");
    save(&path, NO_COPY, b"[]").unwrap();
    std::fs::write(&path, b"{bad").unwrap();
    assert_eq!(list(&path, NO_COPY), Loaded::Damaged(b"{bad".to_vec()), "no copy is looked for");
    std::fs::write(path.with_extension("unreadable"), b"from an older Lens").unwrap();
    std::fs::write(&path, b"[1]").unwrap();
    forget(&path).unwrap();
    assert_eq!(std::fs::read_dir(path.parent().unwrap()).unwrap().count(), 0);
    forget(&path).unwrap();
}

#[test]
fn saves_of_one_file_take_turns_and_leave_nothing_behind() {
    let path = scratch("turns");
    std::thread::scope(|s| {
        for n in 0..8u32 {
            let path = &path;
            s.spawn(move || {
                for i in 0..20u32 {
                    // On Windows a scanner can refuse one rename; the file must still be whole.
                    let _ = save(path, SAME, &serde_json::to_vec(&vec![n; (i * 50) as usize]).unwrap());
                }
            });
        }
    });
    let whole: Vec<u32> = serde_json::from_slice(&std::fs::read(&path).unwrap()).unwrap();
    assert!(whole.windows(2).all(|w| w[0] == w[1]), "one save's content, not a mix");
    let mut names: Vec<String> = std::fs::read_dir(path.parent().unwrap()).unwrap().flatten().map(|e| e.file_name().to_string_lossy().into_owned()).collect();
    names.sort();
    assert_eq!(names, vec!["list.json", "list.json.bak"]);
}

#[test]
fn the_person_gets_one_plain_line() {
    for event in [Event::Copy, Event::Unread, Event::Damaged] {
        let line = notice(event, "your window rules");
        assert!(line.starts_with("Lens couldn't ") && line.contains("your window rules") && line.ends_with('.'), "{line}");
        assert!(!line.contains('\u{2014}') && line.chars().count() < 140, "{line}");
    }
}
