// The settings snapshot and the save queue (config_store).
use super::*;
use std::sync::mpsc;

fn log() -> Arc<Mutex<Vec<String>>> {
    Arc::new(Mutex::new(Vec::new()))
}

fn push_logged(q: &SaveQueue, log: &Arc<Mutex<Vec<String>>>, key: &str, label: &str) {
    let log = log.clone();
    let label = label.to_string();
    q.push(key, move || log.lock().unwrap().push(label));
}

/// Holds the worker inside a job until the returned sender is dropped or sent to.
fn hold_worker(q: &SaveQueue, log: &Arc<Mutex<Vec<String>>>) -> mpsc::Sender<()> {
    let (tx, rx) = mpsc::channel::<()>();
    let (started_tx, started_rx) = mpsc::channel::<()>();
    let log = log.clone();
    q.push("hold", move || {
        let _ = started_tx.send(());
        let _ = rx.recv();
        log.lock().unwrap().push("hold".into());
    });
    started_rx.recv_timeout(Duration::from_secs(5)).expect("the worker started the job");
    tx
}

#[test]
fn saves_run_in_the_order_they_were_asked_for() {
    let q = SaveQueue::new("test-save-order");
    let seen = log();
    for (k, l) in [("a", "1"), ("b", "2"), ("c", "3"), ("a", "4")] {
        push_logged(&q, &seen, k, l);
    }
    assert!(q.flush(Duration::from_secs(5)));
    assert_eq!(*seen.lock().unwrap(), vec!["1", "2", "3", "4"]);
    assert!(q.idle());
}

#[test]
fn back_to_back_saves_of_one_file_are_one_write_of_the_last() {
    let q = SaveQueue::new("test-save-coalesce");
    let seen = log();
    let release = hold_worker(&q, &seen);
    // While the worker is busy: three patches of config.json, another file, then config.json again.
    push_logged(&q, &seen, "config.json", "patch 1");
    push_logged(&q, &seen, "config.json", "patch 2");
    push_logged(&q, &seen, "config.json", "patch 3");
    push_logged(&q, &seen, "magic.json", "magic");
    push_logged(&q, &seen, "config.json", "patch 4");
    release.send(()).unwrap();
    assert!(q.flush(Duration::from_secs(5)));
    assert_eq!(*seen.lock().unwrap(), vec!["hold", "patch 3", "magic", "patch 4"]);
}

#[test]
fn flush_waits_for_the_write_and_gives_up_at_the_timeout() {
    let q = SaveQueue::new("test-save-flush");
    assert!(q.flush(Duration::from_millis(1)), "nothing asked: nothing to wait for");
    let seen = log();
    let release = hold_worker(&q, &seen);
    push_logged(&q, &seen, "config.json", "late");
    assert!(!q.flush(Duration::from_millis(30)), "still held: the flush times out");
    assert!(seen.lock().unwrap().is_empty());
    drop(release);
    assert!(q.flush(Duration::from_secs(5)));
    assert_eq!(*seen.lock().unwrap(), vec!["hold", "late"]);
}

#[test]
fn a_panicking_save_does_not_stop_the_queue() {
    let q = SaveQueue::new("test-save-panic");
    let seen = log();
    q.push("bad", || panic!("disk on fire"));
    push_logged(&q, &seen, "good", "after");
    assert!(q.flush(Duration::from_secs(5)));
    assert_eq!(*seen.lock().unwrap(), vec!["after"]);
}

#[test]
fn every_change_moves_the_version_and_the_snapshot_follows() {
    let before = config_version();
    let a = snapshot();
    assert!(Arc::ptr_eq(&a, &snapshot()) || config_version() != before, "no change, same snapshot");
    let flipped = !a.tester.enabled;
    update_snapshot(|c| c.tester.enabled = flipped);
    let v1 = config_version();
    assert!(v1 > before);
    assert_eq!(snapshot().tester.enabled, flipped);
    let mut next = (*snapshot()).clone();
    next.tester.enabled = !flipped;
    let s = replace(next);
    assert!(config_version() > v1);
    assert_eq!(s.tester.enabled, !flipped);
    assert!(Arc::ptr_eq(&s, &snapshot()) || config_version() > v1 + 1);
    // The store behind the snapshot holds the same value.
    assert_eq!(store().lock().unwrap().tester.enabled, !flipped);
}

#[test]
fn settings_change_only_through_the_store() {
    // A change made straight on `AppState.config` would leave the snapshot behind. Reads go
    // through `config::snapshot()`; the watcher still reads its own handle (read only).
    fn walk(dir: &std::path::Path, out: &mut Vec<(String, String)>) {
        for e in std::fs::read_dir(dir).unwrap().flatten() {
            let p = e.path();
            if p.is_dir() {
                if p.file_name().is_some_and(|n| n != "tests") {
                    walk(&p, out);
                }
            } else if p.extension().is_some_and(|x| x == "rs") {
                out.push((p.display().to_string().replace('\\', "/"), std::fs::read_to_string(&p).unwrap_or_default()));
            }
        }
    }
    let mut files = Vec::new();
    walk(&std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("src"), &mut files);
    assert!(files.len() > 100, "the scan found the sources ({})", files.len());
    let mut offenders = Vec::new();
    for (path, text) in &files {
        if path.ends_with("/config_store.rs") {
            continue;
        }
        let watcher = path.ends_with("/app/watcher.rs");
        for (n, line) in text.lines().enumerate() {
            let code = line.split("//").next().unwrap_or("");
            // Other modules' own settings (`config_slot()`, `config_cell()`, ...) are not these.
            if !code.contains(".config.lock()") && !code.contains("bg_config.lock()") {
                continue;
            }
            let writes = code.contains("let mut ") || code.trim_start().starts_with('*');
            if writes || !watcher {
                offenders.push(format!("{path}:{}: {}", n + 1, line.trim()));
            }
        }
    }
    assert!(offenders.is_empty(), "change settings with config::update_snapshot / update_if / replace, read them with config::snapshot():\n{}", offenders.join("\n"));
}
