//! Slow work never runs on the main thread or inline on an async worker
//! (docs/plans/performance.md, "Wave B: config and commands").
//!
//! A sync `#[tauri::command]` runs on the main thread: every Lens window waits while it does. An
//! `async fn` command or a `#[tauri::command(async)]` one runs on one of the few async workers
//! that answer every async command: blocking one there (disk, registry, another process, COM,
//! the network) can hold up the rest. So:
//!
//! * in an `async fn` command: `run_blocking(move || ...).await` (or [`run_blocking_res`] when
//!   the work returns a `Result<_, String>`), on Tauri's blocking pool;
//! * as the body of a `#[tauri::command(async)]` fn: `block_here(|| ...)`, which tells the async
//!   runtime this worker is about to block so the others carry on; it borrows freely and runs in
//!   place, in order;
//! * setters whose order matters (pill and hit-rect reports, menu-open flags) stay sync: never
//!   move them to a pool, where two calls could swap.

/// Runs `f` on the blocking pool and waits for it without holding an async worker.
pub async fn run_blocking<T: Send + 'static>(f: impl FnOnce() -> T + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(f).await.map_err(|e| e.to_string())
}

/// [`run_blocking`] for work that returns `Result<T, String>`.
pub async fn run_blocking_res<T: Send + 'static>(f: impl FnOnce() -> Result<T, String> + Send + 'static) -> Result<T, String> {
    run_blocking(f).await?
}

/// Runs `f` here. On an async worker it first hands the worker's other tasks to another thread
/// (`tokio::task::block_in_place`), so a slow body never stalls other commands. Anywhere else
/// (the main thread, a plain thread, a test) it just runs `f`.
pub fn block_here<T>(f: impl FnOnce() -> T) -> T {
    match tokio::runtime::Handle::try_current() {
        Ok(h) if h.runtime_flavor() == tokio::runtime::RuntimeFlavor::MultiThread => tokio::task::block_in_place(f),
        _ => f(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn block_here_runs_in_place_outside_a_runtime() {
        let mut n = 0;
        assert_eq!(block_here(|| { n += 1; n }), 1);
    }

    #[test]
    fn block_here_and_run_blocking_work_on_the_async_runtime() {
        let got = tauri::async_runtime::block_on(async {
            let here = tauri::async_runtime::spawn(async { block_here(|| 2 + 2) }).await.unwrap();
            let pool = run_blocking(|| 40 + 2).await.unwrap();
            let res = run_blocking_res(|| Err::<(), _>("no".to_string())).await;
            (here, pool, res)
        });
        assert_eq!(got, (4, 42, Err("no".to_string())));
    }
}
