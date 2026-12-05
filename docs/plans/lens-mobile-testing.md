# Lens Mobile testing: study plan

Status: **planned** (nothing built yet). Owner thread: "Plan Lens Mobile testing" in the Lens Desktop project. Kept current until every wave below is live. Feature plan: [`lens-mobile-control.md`](lens-mobile-control.md). User guide: [`../MOBILE.md`](../MOBILE.md).

## 1. The ask (Campton, 2026-12-05, verbatim)

> We're eventually going to need to create a robust Lens mobile testing plan to make sure everything works out on all local servers so that people can interact with their desktop in a user-friendly way. Study GitHub repos for this, do it in waves with agents, as well as everything else.

## 2. What it's for

Lens Mobile is the whole PC on a phone: Desk (the live screen, tap to click), Chat with Lens, Agents (allow, turn down, stop), Apps and Remote. It only works if a stranger's phone finds a stranger's PC on whatever home network they have, connects first time, and then feels instant. This plan proves that, layer by layer, so a launch tester never meets a failure we could have caught. "All local servers" here means every kind of local network a person might be on: a plain router, mesh Wi-Fi, guest Wi-Fi, a phone hotspot, a PC on Ethernet with a phone on Wi-Fi, a PC with a VPN or Hyper-V adapters.

## 3. What is tested today, and what isn't

| Layer | What exists | Runs where |
|---|---|---|
| Rust units | 26 tests across `src-tauri/src/mobile/` (gate refuses strangers, DNS rebinding and other origins; frame parsing; sealing; commands; shrink, JPEG and tap mapping; one picture in flight; devices; off by default) | `build.yml` `cargo test --lib` |
| Seal parity | `src/__tests__/mobileSeal.test.ts` cross-checks `page/seal.js` against Rust vectors | `bun run test` |
| Phone page end to end | `tools/parity/mobile/e2e.mjs`: real Rust server + Chromium phone, pairs by QR, the key leaves the address bar, pointer/click/text/Enter/Ctrl+C/play-pause arrive, window list comes back sealed, reload reconnects, a used QR is refused | **By hand only**, not in any workflow |
| Screenshots | `tools/parity/mobile/shoot.mjs`, `pc.mjs` | By hand |
| Site exhibit | `tools/site/mobile-demo.js` drives the real phone page with a pretend PC | Site checks |

Gaps, by risk:

1. **Desk, Chat and Agents (wave 1 of PR 48) have no end-to-end test.** The e2e still drives only the old Remote tabs.
2. **No real Windows run.** `SendInput`, DPI mapping, capture speed and the Windows Firewall prompt have never been checked on a real PC.
3. **No real phone.** iOS Safari (the most common phone browser among likely testers) has never opened the page. Playwright's WebKit is close but is not iOS Safari.
4. **Networks are assumed.** The gate accepts only a private IPv4 on the PC's own /24 (`music::remote::same_subnet` compares the first three octets), and the address in the QR comes from the route Windows picks (`lan_address`). Both have known ways to go wrong (section 6).
5. **No numbers.** We don't know tap-to-screen latency, frames per second or data used, so we can't say "feels instant" or catch it getting worse.
6. **Not in CI.** Nothing stops a change to the phone page from breaking pairing.

## 4. Research

Done 2026-12-05 by a research agent (web; GitHub tree pages were blocked, so files were read raw). Links are what we read; a few are marked as not opened.

**Open-source projects closest to Lens Mobile**

- **Sunshine** (the PC side of Moonlight game streaming) is the best model for input tests: `tests/unit/test_mouse.cpp` injects real moves and reads the cursor back, and skips when the position can't be seen on headless CI. Lens's L3 input test copies this. [test_mouse.cpp](https://raw.githubusercontent.com/LizardByte/Sunshine/master/tests/unit/test_mouse.cpp)
- **scrcpy** round-trips every input message (keys, text, touch, scroll) through its serialiser on one side and its reader on the other. Lens already does the Rust half (`cargo test mobile::proto`); L1 adds the page half. [test_control_msg_serialize.c](https://raw.githubusercontent.com/Genymobile/scrcpy/master/app/tests/test_control_msg_serialize.c)
- **KDE Connect** has LAN tests for rate limits, IPv6 and mDNS (`tests/lanratelimittest.cpp`, `mdnstest.cpp`). [tests/CMakeLists.txt](https://raw.githubusercontent.com/KDE/kdeconnect-kde/master/tests/CMakeLists.txt)
- **Syncthing** unit-tests LAN discovery, including dropping addresses the other side can't dial. That is the same class of bug as N7/N8 below. [local_test.go](https://raw.githubusercontent.com/syncthing/syncthing/main/lib/discover/local_test.go)
- **RustDesk** CI is build-only (its test steps are commented out), and **Moonlight** has no automated tests; it relies on a live stats overlay. [RustDesk ci.yml](https://raw.githubusercontent.com/rustdesk/rustdesk/master/.github/workflows/ci.yml)
- None of them test latency, bad networks or real phones automatically. Once L1 and L2 run in CI, Lens will be ahead of the field, not a copy of it.

**How to measure**

- Moonlight's overlay reports incoming, decode and render fps, host latency, frames dropped to network or jitter, network latency and queue delay. [ffmpeg.cpp](https://raw.githubusercontent.com/moonlight-stream/moonlight-qt/master/app/streaming/video/ffmpeg.cpp) Parsec reports encode, decode and network latency. [Parsec stats](https://support.parsec.app/hc/en-us/articles/32381603663636-Stream-Overlay-Stats-and-Logging) Lens's hidden debug overlay (wave 1) shows the same kind of thing for Desk: round trip, tap to next frame, frame time p50/p95, fps, KB per frame.
- 0.1 s feels instant and 1 s keeps the flow. [Nielsen Norman Group](https://www.nngroup.com/articles/response-times-3-important-limits/)

**Tools**

- Playwright phone descriptors set the viewport, user agent, touch and `isMobile`; `offline` also drops WebSockets. [Emulation](https://playwright.dev/docs/emulation) `page.routeWebSocket()` (Playwright 1.48+) can sit between the page and the server to replay, drop or tamper with frames, which is how L1 and L5 test replay without touching crypto code. [WebSocketRoute](https://playwright.dev/docs/api/class-websocketroute) Network throttling through CDP is Chromium only, so L2 uses a proxy instead.
- **Toxiproxy** works on TCP, so it covers WebSockets: latency, jitter, bandwidth, cuts. [Toxiproxy](https://github.com/Shopify/toxiproxy) **clumsy** does the same on Windows, system wide, and is what L3 uses if a bad-network check is needed on the PC. [clumsy](https://github.com/jagt/clumsy)
- Playwright's WebKit is not iOS Safari: the moving toolbar, being put to sleep in the background and home-screen mode only show on a real iPhone. Cloud device farms (BrowserStack Local and others) reach a LAN server only through a tunnel, so they can't show Wi-Fi isolation or a phone actually sharing the PC's network. [BrowserStack Local](https://www.browserstack.com/docs/local-testing/overview) That is why L4 is a real phone on a real home network, not a farm.
- For seeing what a real phone's page is doing: Safari Web Inspector over USB from a Mac [docs](https://developer.apple.com/documentation/safari-developer-tools/inspecting-ios); Chrome's `chrome://inspect` for Android [docs](https://developer.chrome.com/docs/devtools/remote-debugging/local-server).

**Two findings that change what we test**

1. **Plain `http://192.168.x.x` is not a secure context.** No service worker (so no offline shell), no Screen Wake Lock, no `crypto.subtle` (fine: ChaCha20 is already pure JS in `seal.js`). On iOS, Add to Home Screen still works, as a web clip. [MDN](https://developer.mozilla.org/docs/Web/Security/Secure_Contexts/features_restricted_to_secure_contexts), [Wake Lock support](https://caniuse.com/wake-lock) So the phone screen **will dim and lock during Desk** after the phone's auto-lock time. L4 checks how bad that is; the fix (a muted looping video trick, or HTTPS) is a feature decision, listed in section 11.
2. **iOS drops the WebSocket when Safari goes to the background.** [WebKit bug 228296](https://bugs.webkit.org/show_bug.cgi?id=228296) Reconnect after lock, app switch and tab switch is a core case (N14), and only a real iPhone shows it.

**Security references**

- Chrome's Local Network Access prompt (Chrome 142) guards public sites reaching LAN servers; its first version covers fetch and frames, not WebSockets, so Lens's own Origin and Host checks stay the real guard. [Chrome blog](https://developer.chrome.com/blog/local-network-access)
- DNS rebinding: check Host and Origin on both HTTP and the WebSocket upgrade (Lens does; `gate_refuses_strangers_rebinding_and_other_sites`). NCC's Singularity is the tool for a one-off live check. [Singularity wiki](https://github.com/nccgroup/singularity/wiki/Preventing-DNS-Rebinding-Attacks)
- OWASP MASVS-NETWORK is written for native apps but is a fair checklist for the launch read-through. [MASVS-NETWORK](https://mas.owasp.org/checklists/MASVS-NETWORK)

**Phone design references** (not opened, from the guidelines): Apple's 44 pt and Material's 48 dp tap targets; WCAG 2.5.8's 24 px minimum. `ScreenOrientation.lock()` doesn't exist in Safari, so Desk must work whichever way the phone is held. [caniuse](https://caniuse.com/mdn-api_screenorientation_lock)

## 5. Rules for these tests

- **Legitimate.** Each test checks something a person would notice: it connects, the tap lands where they tapped, it feels quick, it stays private. Numbers use the measures the remote-desktop field uses (section 7), not made-up ones.
- **Never redundant.** Each risk is tested once, at the cheapest layer that can prove it. Sealing is proved in Rust and the seal parity test, so the browser tests don't re-prove crypto; they prove the page uses it. Real phones check only what emulation can't (section 8). Results are kept in `tools/parity/mobile/results/` with the date, build and device, and a run is not repeated while its build and device haven't changed.
- **Frugal CI** (DESIGN.md §9.6). The emulated suite runs on Linux, only when `src-tauri/src/mobile/**`, `src/mobile/**` or `tools/parity/mobile/**` change, inside the existing `ready`-label robustness job. The network-conditions pass runs nightly, only when those paths changed. Nothing new runs on Windows in CI; the Windows and phone checks are the PC sessions in section 8.
- **Safe on Campton's PC.** No test touches the Windows shell, profile or registry. Input tests type into a Lens-owned test window only, and every test releases held buttons and keys when it ends.

## 6. The network matrix ("all local servers")

Each row is a setup people really have. "Expected" is what Lens must do: connect, or say clearly why it can't and what to change. A silent spinner is always a fail.

| # | Setup | Known risk in today's code | Expected | How it's tested |
|---|---|---|---|---|
| N1 | PC on Wi-Fi, phone on the same Wi-Fi (plain router, 192.168.x.0/24) | None known | Connects | Emulated suite; real phone session |
| N2 | PC on Ethernet, phone on the router's Wi-Fi | Same subnet usually; some routers bridge differently | Connects | Real session (CAMPTOP is on Ethernet or Wi-Fi: note which) |
| N3 | Mesh Wi-Fi (Eero, Deco, Orbi), phone on another node | Usually one subnet; some give a wider one | Connects | Real session if Campton has mesh; else a tester |
| N4 | Network wider than /24 (a 10.0.0.0/16 or 192.168.0.0/23) | `same_subnet` refuses a phone at 10.0.5.20 when the PC is 10.0.3.7, even though they're on one network | Connects, or says "Your phone is on a different part of your network. Join the same Wi-Fi as your PC." | Rust unit test now (pins the behaviour); fix by reading the adapter's real prefix (`GetAdaptersAddresses`) |
| N5 | Guest Wi-Fi or "AP isolation" on | Router blocks phone-to-PC traffic; the page never loads | The PC can't see this, so Settings › Lens Mobile says "Page won't open? Put your phone and PC on the same Wi-Fi. Guest Wi-Fi often blocks this." | Real session with the router's guest network, if it has one |
| N6 | Phone hotspot, PC joined to it | Phone is the gateway (172.20.10.1 on iPhone, 192.168.43.x / random on Android); page served to the gateway itself | Connects | Real session: easy, needs only the phone and PC |
| N7 | PC has a VPN on (full tunnel) | `lan_address` follows the default route, so the QR may carry the VPN address (not private, or a 10.x the phone can't reach) | QR shows the real Wi-Fi/Ethernet address, or Lens says "Your VPN is hiding your PC from your phone. Turn it off, or let it reach your home network." | Rust unit test with a fake adapter list; real session if Campton uses a VPN |
| N8 | Hyper-V, WSL, VirtualBox or Docker adapters on the PC (vEthernet 172.x) | Route pick can land on a virtual adapter on some setups | QR uses the adapter that has the default gateway on a physical NIC | Real check on CAMPTOP (`ipconfig` listing in the session log) |
| N9 | Windows network set to **Public** | Windows Firewall blocks inbound 43121; first run shows the allow prompt, and "Cancel" blocks it for good | Lens notices no phone ever reached it and shows how to allow it | Real session on CAMPTOP: check the firewall prompt appears once and the rule is Private-only |
| N10 | Two PCs with Lens on one network | Two servers on 43121 on different hosts: fine; phone pairs with the one whose QR it scanned | Each phone talks only to its own PC | Emulated: two servers, keys don't cross |
| N11 | Port 43121 already used | Server can't bind | Settings says "Something else on your PC is using Lens Mobile's connection number (43121). Use another?" and offers one | Rust unit test |
| N12 | Phone switches Wi-Fi to mobile data mid-session (walks out of range) | Socket dies; page retries with back-off up to 8 s | Shows "Reconnecting", then a plain "Can't reach your PC. Join the same Wi-Fi and Lens reconnects by itself." after ~30 s, recovers by itself when back | Emulated (offline toggle); real session (turn Wi-Fi off and on) |
| N13 | PC sleeps or Lens restarts | Phone sees silence | Reconnects with its saved key after Lens is back, no new QR | Emulated (kill and restart server); real session |
| N14 | Phone locked or browser in background, then back | iOS suspends the socket | Reconnects on `visibilitychange` within 2 s, Desk resumes | Real session (emulation can't suspend like iOS) |
| N15 | IPv6-only or CGNAT / Tailscale 100.64.x | Not private IPv4: refused | Out of scope for v1; Settings says: "Lens Mobile works when your phone and PC are on the same home Wi-Fi." | Documented, not tested |

## 7. What we measure, and the budgets

| Measure | How | Budget (pass) | Why this number |
|---|---|---|---|
| Pair time | QR shown → page says Connected | ≤ 5 s on N1 | First impression; pairing is a one-time moment |
| Reconnect time | page visible again → Connected | ≤ 2 s | Phones lock constantly |
| Tap-to-screen latency (Desk) | phone tap → pointer has moved and the next frame showing it is drawn on the phone (page stamps both; the server echoes the tap's id in the frame) | p50 ≤ 150 ms, p95 ≤ 300 ms on N1 | Under ~100 ms feels instant; Desk is a picture remote, not a game stream, so 150 ms is the target |
| Remote input latency (Trackpad/Keys) | phone send → `SendInput` returns on the PC (server log) | p95 ≤ 50 ms on N1 | No picture in the loop; should feel like a mouse |
| Desk frames per second | frames drawn in 10 s, still screen and while dragging a window | ≥ 8 fps at 1280 wide on N1; ≥ 3 fps on the "slow Wi-Fi" profile | It must stay usable when Wi-Fi is bad, never queue up |
| Frame size and data | bytes per frame, MB per minute | ≤ 120 KB a frame at 1280 wide; ≤ 40 MB a minute | Phones on metered plans; battery |
| Capture time on the PC | `screen::frame` timing per resolution | ≤ 40 ms at 1080p, ≤ 80 ms at 4K | Measured in the CAMPTOP session |
| CPU on the PC while Desk is open | Task Manager / `sysinfo` sample | ≤ 10 % of one core above idle | Lens must not slow the PC it's showing |
| Chat first words | send → first streamed text on the phone | within 1 s of the same ask on the PC | The phone path adds only the hop |
| Agents round trip | Allow on phone → PC card closes | ≤ 1 s | Both views must agree at once |
| Battery | phone % used in 15 minutes of Desk | note only, no budget yet | Baseline for wave 3's smarter frames |

The emulated suite records the same numbers (on loopback) so a change that doubles frame size or halves fps fails in CI before anyone's phone sees it.

## 8. The layers

### L0 Rust units (cloud, already in `build.yml`)

Add, each pinning a real risk from section 6: wider-than-/24 networks (N4), VPN and virtual adapters in the address pick (N7, N8, with a fake adapter list), port in use (N11), a replayed frame and a counter that goes backwards are refused, a tap at every corner on 100/125/150/200 % scaling maps to the right physical pixel, `Decide` with a wrong or reused token is refused, a Remote-level phone gets nothing from `Frame`/`Ask`/`Decide`/`Agents`.

### L1 Emulated phones against the real server (cloud, `ready` label, paths-filtered)

Extend `tools/parity/mobile/e2e.mjs` into a suite. The real Rust server runs in its test build, with two fakes behind feature flags so Linux CI can run it: a capture source that draws a numbered test card (so the test can read which frame it got and where the pointer is) and an AI provider that streams a fixed answer and asks for one approval.

Phones: **Android first** (Campton's phone is Android, 2026-12-05). Playwright's Pixel 7 descriptor on Chromium is the main phone and runs every check, in portrait and landscape; Android Chrome is the same engine, so this is close to the real thing. A Galaxy S-class descriptor (smaller width, 360 CSS px) runs the layout and tap-target checks only, to catch a cramped rail. iPhone 15 on WebKit runs pairing, Desk taps and the layout checks only, so iPhone testers aren't forgotten. Five runs, not more.

Checks, each once:
- Pairs, key leaves the address bar, used QR refused (already there).
- **Desk**: frames arrive and are drawn; tap at four corners and the centre lands at the right screen spot (read back from the fake's log); hold right-clicks; one-finger drag drags; pinch zooms the picture without sending input; frames stop when the tab or page is hidden and restart when shown; landscape hides the header and shows the rail; nothing overlaps the safe areas.
- **Chat**: an ask streams back in order; an approval step says "Answer in Agents"; Lens Magic off shows the PC's message.
- **Agents**: a waiting request shows with a badge; Allow sends that request's token and the PC side sees it once; Stop and Stop everything reach the fake run.
- **Levels**: a Remote-level phone sees the lock notes on Desk, Chat and Agents, and the server log shows none of those commands ran.
- **Recovery**: offline for 10 s then online reconnects (N12); server restart reconnects with the saved key (N13); a fifth phone is told the PC is full.
- **Two PCs** (N10): two servers, two phones, no crossed keys.
- **Accessibility**: axe-core on each tab, portrait and landscape; every tap target ≥ 44 × 44 CSS px; text never below 12 px.
- **Budgets**: frame size and fps on loopback against the section 7 numbers.

### L2 Network conditions (cloud, nightly when mobile paths changed)

Same suite, Pixel 7 on Chromium only, through Toxiproxy (a TCP proxy that adds latency, jitter, bandwidth caps and cuts, and works with WebSockets) on three profiles: **good home Wi-Fi** (5 ms, 50 Mbit/s), **busy 2.4 GHz** (40 ms ± 20 ms, 8 Mbit/s, 1 % loss), **far room** (120 ms ± 60 ms, 2 Mbit/s, 3 % loss, a 3 s cut every minute). Checks: Desk never backs up (frames in flight stays at one; latency doesn't grow over a 5-minute run), typing arrives complete and in order, the page reconnects after each cut, and fps stays within budget for the profile. Results append to `results/network.csv`.

### L3 Windows, real PC (CAMPTOP, a Remote Control session, no phone needed)

What only Windows can prove, run by a session on the PC with the main-channel build:
- `SendInput` reaches a Lens-owned test window, and the pointer position is read back with `GetCursorPos` the way Sunshine's `test_mouse.cpp` does: pointer, clicks, scroll, Unicode text (emoji, accents), shortcuts. Elevated windows (Task Manager) refuse input, and the phone is told why.
- Capture timing and size at each monitor's resolution and scaling (CAMPTOP has several displays: record each), with the pointer drawn in.
- Tap mapping on mixed DPI: tap targets drawn at known spots, tapped through the phone protocol from a local headless phone, pointer position read back with `GetCursorPos`.
- Firewall: first start on a Private network shows the prompt once; the rule is Private-only; on Public the Settings hint appears (N9).
- Address pick with Hyper-V/WSL adapters present (N8): log `ipconfig` and the QR address.
- CPU while Desk streams to a local headless phone for 5 minutes.

### L4 Real phones (Campton's phone and PC, by hand, about 40 minutes)

Only what emulation and L3 can't show. A one-page script in `tools/parity/mobile/REAL_PHONE.md`, results written into `results/real/<date>-<phone>.md`:

1. Scan the QR with the phone camera; time to Connected (N1). Note phone model, OS and browser.
2. Add to Home Screen; open from there. Note whether it opens without the browser bar (on plain HTTP iOS makes a web clip, so it may not).
3. Desk portrait, then sideways: tap a desktop icon, drag a window, right-click with a hold, scroll with the edge strip, pinch to zoom. Rate "feels instant / OK / laggy". Read the on-screen latency counter (a hidden debug overlay, three-finger tap in the settings sheet).
4. Type in Notepad from Desk's Type button and from Keys, with autocorrect and swipe typing on.
5. Chat: ask Lens to open Notes. Agents: allow one request; the PC card closes.
6. Lock the phone for 30 s, unlock: Desk is back within 2 s (N14).
7. Walk out of Wi-Fi range (or turn Wi-Fi off), back again (N12).
8. Restart Lens on the PC; the phone reconnects without a new QR (N13).
9. Turn on the phone's hotspot, join the PC to it, pair again (N6). Then rejoin home Wi-Fi.
10. If the router has a guest network: phone on guest, PC on main; the hint must explain it (N5).
11. Battery: note % before and after 15 minutes of Desk. Note when the phone screen dims or locks by itself (no Wake Lock on plain HTTP).
12. Remote-level: switch the phone to Media, apps and games; Desk, Chat and Agents show the lock note.

Campton's phone is Android, so L4 runs on it, in Chrome (and once in Samsung Internet if it's a Galaxy, since that's the default browser there). With the phone on USB, `chrome://inspect` on the PC shows the page's console and timings live, so the latency numbers are read straight off, not guessed. Android-specific checks to add to the script: battery saver on (does Desk still stream?), Chrome's "Add to Home screen" shortcut opens the page, the back gesture doesn't leave the page by accident, and Gboard swipe typing and autocorrect come through right in Keys. Then the script once on an iPhone (a friend's or family's), steps 1, 3, 6 and 12 only, because iOS drops the socket in the background. Before launch, the first 10 to 20 testers get a short version (steps 1, 3, 6) and the feedback zone collects their phone model and result.

### L5 Security (cloud, inside L0 and L1; one review)

Already proved: fragment-only key, rekey on first use, sealed frames with a counter, Host and Origin checks, private /24 only, rate limit, DPAPI storage. Add: replay and out-of-order frames refused (L0); a page on another site can't open the socket (our Origin check, since Chrome's Local Network Access doesn't cover WebSockets yet; L1 with a second origin); `routeWebSocket` replays and reorders real sealed frames and the server drops them; a stolen old QR is refused (already in e2e); an Agents token can't be used twice or by another phone (L0); nothing from Desk is written to disk or phone storage (L1 checks `localStorage`/IndexedDB after a Desk session). One read-through against the OWASP MASVS network and auth sections before launch, written up in this file.

## 9. What needs Campton's phone and PC

| Step | Needs | Can a cloud thread do it? |
|---|---|---|
| L0, L1, L2 | Nothing from Campton | Yes, all in the cloud |
| L3 Windows checks | CAMPTOP on, Lens main-channel build, a Remote Control session approved in its thread | Runs on the PC; Campton only approves the session |
| L4 real phone script | Campton's Android phone (with a USB cable for `chrome://inspect`) **and** CAMPTOP, about 40 minutes, Campton doing the taps | No, Campton does it; a thread watches the PC side and writes up results |
| L4 iPhone check | A borrowed iPhone (friend or family), 10 minutes | No |
| N5 guest Wi-Fi, N3 mesh, N7 VPN | Only if Campton's home has them; otherwise the first testers | No |

## 10. Waves

| Wave | Scope | Done when |
|---|---|---|
| **1. Suite in the cloud** | L0 additions; capture and AI fakes; `e2e.mjs` becomes the L1 suite (Desk, Chat, Agents, levels, recovery, a11y, budgets); wired into the robustness job with paths filters; latency stamps in the protocol and the hidden debug overlay | Green in CI on a PR touching `src-tauri/src/mobile/` |
| **2. Networks** | Toxiproxy profiles (L2) nightly; N4 subnet fix and N7/N8 address pick; the "can't reach your PC" and guest-Wi-Fi hints | Three profiles green; N4/N7/N8 unit tests pass |
| **3. Real PC** | L3 on CAMPTOP via Remote Control; numbers into `results/` | Capture, input, DPI and firewall rows filled with real numbers |
| **4. Real phone** | L4 with Campton (one sitting), then the second platform | Every L4 step has a result; any fail has a fix or an issue |
| **5. Launch testers** | Short script in the feedback zone; collect phone, network type, pass/fail | 10 testers' results, no unexplained fails |

Waves 1 and 2 can run as parallel cloud agents (one on the suite, one on network fixes). Waves 3 and 4 wait for Campton's time and are best done in one evening together.

## 11. Decisions

- 2026-12-05 (this plan): Desk is held to "picture remote" budgets (150 ms p50), not game-streaming ones. Revisit if wave 3 of the feature (Windows Graphics Capture, changed tiles) lands.
- 2026-12-05: IPv6-only, CGNAT and Tailscale networks are out of scope for v1 (N15).
- 2026-12-05 Campton: **Android first.** Pixel 7 on Chromium is the main L1 phone; L4 runs on Campton's Android phone; iPhone gets a short check on a borrowed phone.
- **Open**: fix N4 (wider subnets) by reading the adapter's real prefix, or keep /24 and explain. Recommended: read the real prefix, still private-only.
- **Open**: the phone screen sleeps during Desk because Wake Lock needs HTTPS. Keep it (simple, saves battery), add the muted-video keep-awake trick, or plan HTTPS. Recommended: decide after the L4 battery and dimming notes.
- **Open**: should Lens offer a manual address entry on the phone page for networks where the QR address is wrong? Recommended: yes, small "Type the address" link on the pair screen.

## 12. Proof

Nothing run yet. Each wave adds its results here with dates, builds and devices.
