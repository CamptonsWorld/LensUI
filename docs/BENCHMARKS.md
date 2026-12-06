# Lens Browser benchmarks

What Lens Browser costs in time and memory, measured the same way on every pull request
(MASTERPLAN PERF-1, browser). Learned from Ardia's habit of publishing numbers with their method
and caveats (ideas only; docs/THIRD_PARTY_NOTICES.md).

**Only Lens's own numbers are published here.** We can't install and drive other browsers on
CI's runner with the same script, so there is no comparison table. If you see one elsewhere, it
didn't come from us.

## How it's measured

* **Where:** GitHub Actions `windows-latest` (Windows Server 2025, 4 vCPU, 16 GB RAM, no GPU),
  inside the real-Windows E2E job (`tests/e2e/run.mjs`, scenario `browser-bench`), against the
  running app. Script: `tools/perf/browser-bench.mjs`.
* **Build:** the E2E build is a **debug** build of Lens (`tauri build --debug`). The pages run in
  the system WebView2 runtime, which is the same in debug and release, so memory and page timings
  are representative; Lens's own Rust code is slower in debug, so frame and switch times are
  upper bounds.
* **Pages:** a fixed 6 KB page (`benchPage` in the script) served from 127.0.0.1 by the test, so
  the network never enters the numbers.
* **Memory:** working set of the `msedgewebview2.exe` processes whose command line is under
  `LensUI\browser\profiles` (Lens Browser's own profiles; Lens's other windows are excluded),
  sampled 5 times, median. Working set counts shared pages in each process, so the sum overstates
  what the processes cost together.
* **Repeat:** memory 5 samples, tab switch 20, cold open 1 (only the first open of a session is
  cold). Medians and p95 are reported; the raw values are in the CI log lines `BENCH|…` and in the
  `e2e-windows` artifact (`browser-bench.json`).

| Scenario | What starts and stops the clock |
|---|---|
| Cold open (frame) | `browser_open` sent → the browser frame has rendered (`.lb-root` in the DOM) |
| Cold open (first page) | `browser_open` sent → the first tab reports `document.readyState === "complete"` |
| RAM, 1 tab | one live tab on the bench page |
| RAM, 10 tabs, 9 asleep | after opening 10 tabs and putting 9 to sleep |
| Tab switch | `browser_tab_activate` between two live tabs: round trip until the core has moved the pages |

## Results

Run of 2026-11-27 on PR #132 (commit `17c68ba`), GitHub `windows-latest`
(image `windows-2025-vs2026` 20261116.315.1), debug E2E build, system WebView2 runtime:

| Scenario | Median | p95 | Samples |
|---|---:|---:|---:|
| Cold open, frame painted | 1,689 ms | — | 1 |
| Cold open, first page complete | 2,278 ms | — | 1 |
| RAM, 1 live tab | 274.6 MB | 276.9 MB | 5 |
| RAM, 10 tabs (9 asleep) | 324.2 MB | 324.4 MB | 5 |
| Tab switch (2 live tabs) | 53.3 ms | 65.5 ms | 20 |

Read honestly:

* **Memory is above the targets** in docs/LENS_BROWSER.md (≤ 180 MB with one tab, ≤ 220 MB with
  ten, nine asleep). Part of it is the runner (software rendering with no GPU makes WebView2's GPU
  process larger) and part is the working-set sum counting shared pages in each process; the
  targets stay open until measured on a real PC with a private-bytes count.
* **Sleeping tabs work as intended:** nine more tabs added about 50 MB in total (the tenth tab
  live, the nine asleep hold no renderer).
* **Tab switch** times are the round trip through Lens's IPC and the core moving native webviews,
  in a debug build; the alternating pattern in the raw values (≈ 60 ms / ≈ 40 ms) is the two
  directions of the switch.
* **Cold open** includes creating the browser window and its WebView2 environment for the first
  time in the session (a later open reuses it).

## Caveats

* CI runners are shared virtual machines; timings swing between runs (we've seen ±30 % on other
  Lens timings). Treat single numbers as "about", and compare medians over several runs.
* No GPU on the runner: WebView2 renders in software there, which makes paint slower and memory a
  little different from a typical PC.
* The bench page is small and static. Real sites with heavy scripts cost far more memory per live
  tab; sleeping tabs cost nothing because their webview is closed.
* "Ads and trackers" filtering runs a check on every request on WebView2's UI thread; on this
  page there is almost nothing to block, so its cost is not visible here. A page-load benchmark on
  ad-heavy pages needs the network and is not in the CI set.
* Not yet measured on a real PC; the targets in docs/LENS_BROWSER.md (≤ 180 MB with one tab,
  ≤ 220 MB with 10 tabs and 9 asleep) remain targets until it is.

## Against Chrome (on a real PC)

CI can't drive Chrome and Lens side by side, so this comparison runs on a person's PC with
`tools/perf/vs-chrome.mjs`. Both browsers are read the same way, over the Chrome DevTools
protocol: Lens opens a DevTools port on Lens Browser's pages only when started with
`LENS_BENCH_CDP=<port>`.

* **Speed:** per site, TTFB (`responseStart`), FCP, LCP, DOMContentLoaded, load, CLS and the wall
  time from "go" to the load event. Cold runs turn the page's HTTP cache off
  (`Network.setCacheDisabled`, nothing is cleared, sign-ins stay); warm runs are the second visit.
  Runs alternate Chrome, Lens, Lens, Chrome so network drift hits both. Medians per site; the
  headline is the geometric mean of the Lens ÷ Chrome ratios (below 1.00 means Lens is faster).
  Sites: a fixed local page (no network) plus eight public pages that need no sign-in.
* **Visual fidelity:** the local page, a Wikipedia article and an MDN page at 1280x800, scale 1,
  screenshotted in both; the share of pixels that differ (pixelmatch, threshold 0.1).
* **Features:** codecs, DRM, WebGPU, WebAuthn and 30 other platform checks, side by side.
* **Not visible to pages:** the time Lens takes to create a new tab's webview before the engine
  starts. Lens logs it as `browser: tab … webview ready in N ms` in `lens.log`.

Run it once per change that could move the numbers, and keep the report (`tools/perf/out/`); don't
rerun when the data is current.
