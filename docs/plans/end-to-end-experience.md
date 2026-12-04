# One seamless Lens and TribeCode: study plan

Status: **wave 1 built** (2026-12-04, PR 42): "Update when I'm away", batch merges, the fresh machine (`tools/fresh/`). Not yet run on Windows. Kept current until every wave is live.
Hand-off: [docs/handoff/end-to-end-experience.md](../handoff/end-to-end-experience.md). Copy on Campton's PC:
`Desktop\LensUI-handoff\end-to-end\`.

## 1. The ask (Campton, 2026-12-04, verbatim)

> Make sure we are also up to date on the getting started process, loading people into that full screen
> experience, full customizability, and ensuring that they can easily add their own artificial intelligence,
> Claude, whatever, built in with our overlays for easy user management and the sort of side-by-side app
> creation, HTML awareness in tribe code, where everyone can view it at the same time, and ensure that we are
> good with sort of peer-to-peer network calling voice and sharing a screen, so we can use tribe code for that,
> as well as a full feature suite for our Lens chat app, ensuring that it is completely yoked out to a maximal
> standard and can handle things peer-to-peer as well, and the free cloud service that we might need to set up.
> So tell me how we can do this effortlessly so that end-to-end consumer experience is seamless, and we can do
> robust testing, and you can create a virtual machine for me that installs it fresh every time we do a version
> iteration to the 100th decimal, and yeah, whatever else you suggest, any holes, but really ensuring that there
> are no visual glitches and the setup process is smooth.

The first half of the same message (the galaxy wallpaper as a living 3D scene) belongs to the
"Fix Backdrop Lab and build 3D scenes" work (`docs/plans/zen-creator.md`), not this plan.

## 2. The short answer: three "ones"

Most of what was asked already exists in pieces. The effortless version is joining them up so a person
meets each thing exactly once:

1. **One front door.** One full-screen setup pattern, used by Lens, Lens Chat, Lens Browser and TribeCode,
   that ends with *your* AI connected and your look applied. One **AI accounts** overlay that every app opens,
   so you sign in once and every app uses it.
2. **One relay.** One small free cloud service ("Lens Relay": a Cloudflare Worker) that only introduces
   devices to each other and hands out short-lived relay passes. Voice, video, screens and chat messages go
   straight from device to device. Lens Chat and TribeCode both use it. It costs nothing at our size.
3. **One proof machine.** Every build installs into a brand-new, throwaway Windows (Windows Sandbox on
   Campton's PC, a fresh GitHub Windows runner in CI), walks the setup the way a stranger would, climbs the
   ladder of every earlier version, and fails on any visual glitch before anyone sees it.

## 3. What already exists (audit, 2026-12-04)

| Piece | State | Where |
|---|---|---|
| Lens setup | Full-screen slides, nothing applies until Finish, Skip/Esc safe, tour vs quick, What's new after updates. The AI page is a **tour page only**: it shows plans, it doesn't connect an AI. | `src/setup/`, `docs/SETUP.md` |
| Lens Browser setup | Full screen, one choice per step, live theme (PR 15) | `src/browser/` |
| Connect AI | Pop-out for Lens Magic: Claude via key / Claude app / Claude Code, cloud presets (OpenAI, Gemini, OpenRouter, Groq, Mistral), local (Ollama, LM Studio, llama.cpp). Keys in the DPAPI vault. | `src/lensmagic/ConnectAiSheet.tsx`, PR 265 |
| Lens Chat | Wave 1 UI on sample data, characters with their own AI (PR 39). **No storage on disk, no person-to-person messages, no calls.** Header shows call and video buttons that do nothing yet. | `src/chat/`, `docs/plans/lens-chat.md` |
| TribeCode calls | **Built**: mesh calls up to 6, perfect negotiation, ICE restarts, video, screen share with sound, laser and pen, recording, captions, knock to join, ring, history. TURN is **set by hand** (run coturn, paste config). | `server/calls.js`, `app/ui/huddle.js`, `app/ui/call.js`, TribeCode `docs/VOICE-VIDEO.md` |
| TribeCode reach | A tribe lives on the host's PC; beyond Wi-Fi through Tailscale Funnel or a Cloudflare quick tunnel | TribeCode `docs/HOSTING.md` |
| TribeCode preview | The project home is the live app, with whose-version chips (Everyone, Mine, each person) (PR 2, waves 3) | TribeCode `app/ui/projecthome.js`, `server/preview.js` |
| TribeCode setup | Several partial flows (create a tribe, connect AI picker of 12 pastes, accounts off by default). Wave 4 of `TRIBE-AGENTS-SEAMLESS.md` is "one setup, Codex inside". | TribeCode |
| Fresh-install test | `installer.yml`: real NSIS and MSI on a clean Windows runner (install, first launch, install over a running Lens, uninstall, MSI), Windows state diffed. Runs on tags, monthly and by hand. **Doesn't walk setup or climb older versions.** | `.github/workflows/installer.yml`, `tools/installer/smoke.ps1` |
| Glitch rigs | Start-up smoke, `switch.mjs` (screen sampled every 100 ms through a cold start and an update switch), visual goldens at 100/125/150/200 %, parity overlays, overflow checks. Human checklist in `docs/BEAUTY_STANDARDS.md` (PR 34). | `tests/e2e/`, `tools/visual/`, `tools/parity/`, DESIGN.md §8–9 |

So the honest picture: **calls and screen sharing are done in TribeCode; Lens Chat has the look but not the
plumbing; setup is good but split four ways and doesn't connect an AI; fresh-install testing exists but stops
at "it launches".**

## 4. Getting started: one front door

### 4.1 The flow (same pattern in every app)

Full screen, one idea per page, a live preview on every page, nothing applied until Done, Esc always safe
(the rules `docs/SETUP.md` already keeps). Lens's first run becomes:

1. **Welcome**: "Lens is installed." Full tour or Quick setup (as now).
2. **Your look**: colours, accent, the living backdrop (the 3D scenes land here once they pass QA).
3. **Make your desktop**: Dock, finish, edge, Top Bar (as now).
4. **Pick your AI** *(new, replaces the tour-only AI page; Skip stays visible)*: four tiles, Claude, ChatGPT, Gemini, On this PC,
   plus "Not now". Picking one opens the **same Connect AI sheet** Lens Magic uses, inside the slide. The
   honest route for each is shown in one line (4.2). The preview answers a real question once connected.
5. **Your apps**: pins, Lens Apps, Lens Browser, Lens Chat.
6. **Done**: what Finish changes, and where everything lives.

Lens Chat's theme setter, Lens Browser's first run and TribeCode's "one setup" (its wave 4) use the same
shell: a shared full-screen setup kit (page frame, tabs, Back/Next, Skip, live-preview slot) so they look and
move the same. In Lens that is a component; in TribeCode (plain JS, no dependencies) a matching
`app/ui/setupkit.js` built from the same tokens. Neither repo imports the other.

When Lens is installed, Lens Chat and Lens Browser **skip their own setup pages for things Lens setup already
asked** (look, AI) and only ask what is theirs.

### 4.2 Adding your own AI, honestly

Settled in PR 265 and `docs/plans/lens-chat.md` §4.1; repeated so nobody re-litigates it:

| AI | What "easy sign-in" really is | Uses their plan? |
|---|---|---|
| **ChatGPT** | **Sign in with ChatGPT** for open-source local apps: OAuth in the system browser, then `codex app-server` runs with that token. Lens is open source and local, so it qualifies. Read OpenAI's UI guidelines for it before shipping. | **Yes.** The only one where a subscription sign-in is sanctioned. |
| **Claude** | No third-party claude.ai login is allowed. Two routes: an **API key** pasted once into the vault, or **Claude's own app** (Claude Desktop / Claude Code) using Lens through its MCP connector, with the ask prefilled and never auto-sent. | Only through Claude's own app. |
| **Gemini** | A **free API key from Google AI Studio**, opened in one tap and pasted back. Using a Google AI Pro plan from a third-party app is not sanctioned and has cost people their accounts. | No. |
| **On this PC** | Ollama, LM Studio, llama.cpp found automatically. Nothing to sign in to. | Nothing needed. |

Never a fake "Sign in with Google" or "Sign in with Claude" button.

### 4.3 The AI accounts overlay ("easy user management")

One overlay, opened from Lens Magic, Lens Chat, Settings and TribeCode: each connected AI as a row (logo,
how it connects, which characters and apps use it, Test, Sign out / Remove key, Make default). Adding one
opens the Connect AI sheet. It is the existing `ConnectAiHost`, grown a list.

**Sign in once, use everywhere.** Lens holds the keys (DPAPI vault) and the ChatGPT session. Instead of
copying keys into other apps, Lens becomes the **local AI gateway**: TribeCode's desktop app asks Lens to run
an ask over the existing local bridge, Lens shows a one-time "Let TribeCode use Lens Magic?" card ("Your keys stay in Lens."), and keys never
leave Lens. Without Lens installed, TribeCode keeps its own setup (wave 4 of its plan). This also means one
Codex App Server integration, written once in Rust, not twice.

## 5. TribeCode: building side by side, everyone watching live

What exists: the home is the live app, with Everyone / Mine / each-person chips, and "Present TribeCode"
moves followers to the presenter's screen. What's missing to make it feel like one shared canvas:

- **Live for everyone on every save.** Today a person's version refreshes on the living/versions broadcast.
  Broadcast each saved file; the preview swaps CSS in place and reloads HTML/JS softly (keeping scroll).
- **"Point at it" (HTML awareness).** When the preview serves an HTML file it tags elements with their source
  position (`data-tc-src="index.html:42"`, only inside the sandboxed preview, never in the saved file).
  Clicking an element in Point mode makes a chip in chat: the element, its text, a selector, and the file and
  line. Agents read the same thing through a new MCP tool `preview_selection`, so "make this bigger" means
  *this*. A person can drag a chip into a task.
- **Presence in the preview.** Everyone's pointer and selection outlines show over the live app (small faces,
  their colour), over the tribe WebSocket. "Follow" jumps to what someone is looking at.
- **Side by side.** A split: chat and code (or the agent's work) on the left, the live app on the right,
  draggable divider, swapped on phones for the face row above the preview sheet (already designed).
- **In a call, the app is the screen share.** Starting a call from a project shows the live preview to
  everyone as a shared stage with presence, instead of a pixel screen share. Cheaper, sharper, clickable.

## 6. Calls, screens and chat, peer to peer

### 6.1 What peer to peer still needs from the cloud

Media and messages can go device to device (WebRTC), but two things always need a meeting point:

1. **Signalling**: devices swap a few small messages to find each other. TribeCode uses the host's own
   WebSocket. Lens Chat has nothing yet.
2. **A relay (TURN)** for the 10–20 % of connections where both sides sit behind strict networks (phones on
   cellular, office Wi-Fi). Without it those calls fail. TribeCode makes the host run coturn by hand today.

### 6.2 The cheapest setup: "Lens Relay" on Cloudflare's free tier

One Cloudflare Worker with one Durable Object per room, owned by a Cloudflare account Campton controls.

| Job | Service | Free allowance (checked 2026-12-04) | After that |
|---|---|---|---|
| Signalling rooms (WebSocket, hibernating when quiet) | Durable Objects on Workers Free | 100,000 requests a day; incoming WebSocket messages count 20:1 (so about 2 million signalling messages a day); 13,000 GB-s a day; 5 GB SQLite | Free plan stops with an error at the limit, resets 00:00 UTC; Workers Paid is $5/month |
| Relay passes | Cloudflare Realtime TURN | **1,000 GB a month free**, shared with the SFU | $0.05 per GB |
| Finding your address | `stun.cloudflare.com` | Free, unlimited | |
| Group calls over 6 (later) | Cloudflare Realtime SFU | Same 1,000 GB | $0.05 per GB |

What 1,000 GB buys: a relayed 1:1 video call is roughly 1.3 GB an hour, a voice call under 0.05 GB an hour,
and most calls never touch the relay. That is hundreds of relayed video hours a month for nothing.

How it works: the Worker mints a TURN pass (up to 48 hours, we use 2) only for someone already in a room, so
the relay can't be used by strangers. The Cloudflare API token lives in the Worker's secrets, never in an app.

Alternatives, if Campton would rather not use Cloudflare: Metered's Open Relay (20 GB a month free, needs a
sign-up), coturn on a free-tier VM (free, but a server to babysit), or Tailscale (works between people who
all install it). Sources: [Cloudflare Realtime pricing](https://developers.cloudflare.com/realtime/sfu/platform/pricing/),
[TURN FAQ](https://developers.cloudflare.com/realtime/turn/faq/),
[Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing),
[Open Relay](https://www.metered.ca/tools/openrelay/).

**What the relay sees:** which device is in which room, and when. Never what is said: calls are encrypted
end to end by WebRTC (DTLS-SRTP), and Lens Chat messages get their own end-to-end encryption (6.4). It keeps
no logs beyond the room's lifetime. This goes into `docs/network.md` and PRIVACY.md before it ships.

### 6.3 TribeCode calls: what changes

- "Use Lens Relay" becomes the default relay option (one switch for the host, no coturn), so calls on
  cellular just work. coturn stays for people who want their own.
- A tribe with no host online (phone-only, or the host's PC asleep) can still huddle through Lens Relay rooms.
- Over 6 people: Cloudflare's SFU as an opt-in later, instead of "this call is full".

### 6.4 Lens Chat, peer to peer

- **Who you are:** each device makes a key pair on first run (WebCrypto, no library). Your contact card is a
  name, a face and that public key. No account, no phone number, no email.
- **Adding someone:** an invite link or QR code (like TribeCode's invites). Accepting makes a private room.
  No public directory, so nobody can be found unless they shared a link.
- **Messages:** end-to-end encrypted per chat (ECDH P-256 + AES-GCM through WebCrypto), sent device to device
  over a data channel when both are online.
- **When the other person is offline:** either wait until both are online (nothing stored anywhere), or keep
  an encrypted mailbox in the room for 7 days (the relay stores sealed blobs it can't read). **Decision 4.**
- **Calls and screen share:** the TribeCode call core, shared (6.5), inside the Lens Chat conversation.
- **Groups:** mesh up to 6 for calls, any size for text (messages fan out per member).

### 6.5 One call core, two apps

TribeCode's `huddle.js` already solves the hard parts (perfect negotiation, ICE restarts, stats, rejoin).
Pull its framework-free core into `p2p-call.js`, tested once, copied into both repos with a check that the
copies match (no shared npm package, keeping TribeCode dependency-free). Lens Chat wraps it in React.

Needs a real-PC check: WebView2 inside Lens must allow the microphone, camera and `getDisplayMedia`
(Tauri may need a permission handler and the screen picker may look different from Edge's).

## 7. Lens Chat, complete

Ranked by what a person notices first. ✓ = in PR 39 (UI), ◐ = looks done but isn't real yet, ○ = missing.

| # | Feature | State | Wave |
|---|---|---|---|
| 1 | Chats saved on disk (`%APPDATA%\LensUI\chat\`), survive restart | ○ | A |
| 2 | Characters with their own AI, faces, personalities, primer | ✓ | done |
| 3 | Key entry and ChatGPT sign-in inside the character sheet (the overlay, 4.3) | ○ | A |
| 4 | Toasts, unread count on the Dock icon, mute per chat | ○ | A |
| 5 | Search across chats | ○ | A |
| 6 | Reply, react, edit, delete, copy, pin, forward working for real | ◐ | A |
| 7 | Voice notes recorded and played (recorder card exists) | ◐ | A |
| 8 | Photos and files (drag in, paste, a media grid) | ◐ | B |
| 9 | Person-to-person chats over Lens Relay, invites, E2E encryption | ○ | C |
| 10 | Typing, presence, delivered and read ticks for real | ◐ | C |
| 11 | Voice and video calls, screen share | ○ | C |
| 12 | Groups (people and characters together) | ○ | C |
| 13 | Block, report to yourself, leave, message requests from unknown links | ○ | C |
| 14 | Link previews made by the sender (the receiver never fetches) | ○ | D |
| 15 | Pets as characters' bodies, "Give Lumina a pet" | ○ | lens-chat wave 3 |
| 16 | Theme setter on the shared setup kit | ○ | lens-chat wave 4 |
| 17 | TribeCode tribe as a group chat | ○ | lens-chat wave 5 |
| 18 | Lens Mobile: chats on the phone page | ○ | D |
| 19 | Export a chat, clear a chat, archive | ◐ | D |
| 20 | Narrator labels, keyboard only, translations | ◐ | every wave |

Lens Chat should still be labelled **Preview** at launch (launch assessment finding 1) until rows 1–13 pass a
real-PC session. The in-app label is "Preview", with the tooltip "Not yet tested on a real PC."

## 8. A fresh Windows for every build, and no visual glitches

### 8.1 Three places, one script

One PowerShell script, `tools/fresh/run.ps1`, does the walk wherever it runs: install the build, start Lens,
wait for the switch, walk setup page by page with screenshots, open the core apps, quit, uninstall, diff
Windows. Results land in one folder: screenshots, a frame sample video, `lens.log`, a pass/fail summary.

| Where | When | What it proves |
|---|---|---|
| **Windows Sandbox on Campton's PC** (`tools/fresh/Lens-Fresh.wsb`) | Double-click, or automatically when a new build appears | A brand-new Windows 11 every time; closing it throws everything away. Real GPU (vGPU), your monitor's scaling. |
| **GitHub Windows runner** (`installer.yml`, extended) | Every version tag, and nightly with main-channel (only when main moved) | Same walk with no human, gating the release |
| **Hyper-V VM with a checkpoint** (optional) | Before strangers | Windows 10 22H2: Sandbox always copies *your* Windows version, so it can't test Windows 10 |

**The Sandbox file.** A `.wsb` maps `tools\fresh` read-only and a results folder writable, turns on
networking and vGPU, gives it 8 GB, and its `LogonCommand` runs `run.ps1`, which downloads the newest build
(main channel `latest.json`, or a release) or uses an installer dropped in the folder. Windows Sandbox needs
**Windows 11 Pro, Enterprise or Education** with virtualization on (not Home); Campton's edition needs a check.
Sources: [.wsb configuration](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/windows-sandbox/windows-sandbox-configure-using-wsb-file),
[wsb CLI](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/windows-sandbox/windows-sandbox-cli).

**"Every version iteration."** Each main-channel build already gets its own version (`<next patch>-main.<run>`).
A small scheduled task on Campton's PC checks `latest.json` hourly; when the version changes it starts the
Sandbox (`wsb start --config`, Windows 11 24H2 and later) so a fresh install of that exact build is waiting,
with its results, when Campton sits down. Nothing touches his real Windows profile (the 28 November lesson).

**The version ladder.** Besides a fresh install, CI installs every published release in order (0.5.0, 0.5.1,
…) and updates each to the candidate, so a person who skipped versions still lands cleanly. Settings files
from each old version must load (DESIGN.md §9.1).

### 8.2 Visual-glitch gates (fail the build, not a person)

| Gate | How | Builds on |
|---|---|---|
| No flash, no pop-in | Sample the screen every 100 ms through start-up, every setup page change and every app open; fail on a blank or white frame, a window appearing on its own, or anything moving that shouldn't | `tests/e2e/switch.mjs` |
| Pages match their goldens | Each setup page and core app at 100/125/150/200 %, dark and light, compared with goldens (small threshold) | `tools/visual/` |
| Nothing spills | Overflow, clipped text and overlapping controls checked in every page and the 11 languages | parity harness, `tools/qa` crawl |
| Smooth | Long tasks over 50 ms during a page change, dropped frames during open/close motion, layout properties animated | `tools/perf/`, DESIGN.md §5 |
| Fonts and icons ready before reveal | No fallback font or empty icon in the first frame | new, small |
| Reduced motion and high contrast | The same walk with both on | DESIGN.md §5.4 |
| A person's eye | `docs/BEAUTY_STANDARDS.md` checklist on the Sandbox screenshots, once per release | PR 34 |

## 9. Holes

1. **SmartScreen is the real first page of setup.** Unsigned installers lose people before Welcome. Buy the
   certificate (launch assessment decision 4); nothing in this plan fixes it.
2. **Strangers on nightly main.** New installs should default to the stable channel.
3. **Four setups, four looks.** Fixed by the shared setup kit (4.1), only if every app adopts it.
4. **Two identities.** Lens Chat keys and TribeCode members are separate. Plan: one contact card that can
   carry both, linked by the person, never automatically.
5. **Keys copied between apps.** Fixed by Lens as the local AI gateway (4.3).
6. **Abuse on peer-to-peer chat.** Invite-only rooms, block, rate limits in the Worker, no directory. No
   moderation is possible on encrypted messages, so we say so plainly.
7. **The relay is a running cost and a dependency.** Free today; the Worker caps rooms and passes per device
   per day so a bad actor can't run up the bill. If Lens Relay is down, LAN and Tailscale calls still work.
8. **WebView2 permissions** for microphone, camera and screen share inside Lens are unproven.
9. **Windows Home users** can't use Sandbox: only matters for testers; CI covers everyone.
10. **No telemetry means bugs come by hand.** Settings › Help & Feedback › Export logs (PR 17) must cover
    Lens Chat, calls and the relay, so a failure report is one button.
11. **Breadth.** Calls and P2P chat are a big new surface. Ship them as Preview, behind the launch core.
12. **Accessibility and translation** for every new page from day one, not after.

## 10. Waves, ranked

Ranked by value for the least usage. Each wave is one thread; cut from the bottom.

| Rank | Wave | What | Repo | Size |
|---|---|---|---|---|
| 1 | **Fresh machine** | `tools/fresh/` (run.ps1, Lens-Fresh.wsb, hourly watcher), installer.yml extended to walk setup and climb the version ladder, the glitch gates in 8.2 | LensUI | 1 thread |
| 2 | **Bring your AI in setup** | Setup's AI page becomes the Connect AI sheet; the AI accounts overlay (list, test, remove, default) | LensUI | 1 thread |
| 3 | **Lens Chat wave A** | Rows 1–7: on disk, keys in the sheet, toasts and Dock badge, search, real actions, voice notes | LensUI | 1 thread |
| 4 | **Lens Relay** | Cloudflare Worker + Durable Object rooms + TURN passes, rate limits, `docs/network.md`; TribeCode "Use Lens Relay" switch | new folder in LensUI (`relay/`) + TribeCode | 1 thread, needs Campton's Cloudflare account |
| 5 | **TribeCode live canvas** | Live on every save, Point at it + `preview_selection`, presence in the preview, side-by-side split | TribeCode | 1 thread |
| 6 | **One call core + Lens Chat P2P** | `p2p-call.js`, identity keys, invites, E2E messages, calls and screen share in Lens Chat (rows 8–13) | both | 2 threads |
| 7 | **Sign in with ChatGPT** | `codex app-server` in Rust, served to TribeCode through the local gateway | LensUI, then TribeCode | 1 thread |
| 8 | **Shared setup kit** | Lens Chat theme setter, Lens Browser and TribeCode setup on the same frame | both | 1 thread |
| 9 | Later | SFU for big calls, Lens Mobile chats, link previews, Windows 10 VM | | |

Rank 1 first because it makes every later wave cheaper to check: each one gets its fresh-install walk for
free, and Campton sees results without spending his own test hours.

## 11. Decisions for Campton

1. **Wave order**: start with the fresh machine (recommended), or with Lens Chat / calls first.
2. **The free cloud**: Cloudflare (recommended: 1,000 GB TURN free, rooms free, one account), Metered Open
   Relay, or no cloud at all (LAN and Tailscale only).
3. **Windows edition**: is CAMPTOP on Windows 11 Pro (Sandbox works) or Home (then a Hyper-V or a second
   account plan instead)?
4. **Offline messages in Lens Chat**: wait until both are online (nothing stored), or a 7-day encrypted
   mailbox in the relay (recommended).
5. **Lens as the AI gateway for TribeCode**: yes (recommended) or keep TribeCode's own sign-ins separate.

## 12. Decisions made

- 2026-12-04 (Campton, decision card): wave order "Dev mode, then fresh machine".

## 13. Proof

Wave 1 (fresh machine), as built:
- `tools/fresh/run.ps1` (installer smoke + first look), `New-LensFresh.ps1` + `Lens-Fresh.bat` (Sandbox),
  `Watch-LensBuilds.ps1` (hourly), `ladder.ps1` (every published release, then the candidate; the
  person's accent colour must survive). `installer.yml` now runs `run.ps1` and `ladder.ps1`.
- `tools/installer/smoke.ps1` runs its probe in the same PowerShell, so it works in the Sandbox's
  Windows PowerShell 5.1.
- **Not run yet:** no PowerShell in the cloud container; the `ready` run of `installer.yml` on PR 42 is
  the first real run. The Sandbox needs a try on CAMPTOP (Windows edition unknown).
- Still to build from §8.2: the setup walk with goldens per page, the 100 ms frame sampler through
  setup pages, fonts-ready check.
