# Your AI in Lens setup: study and build plan

A plan for making "bring your own AI" part of Lens's first run, with the pet designed during setup and one small
chat overlay that can change or fix anything in Lens. Written in waves for agents. Nothing here is built yet.

| | |
|---|---|
| Status | **Plan, for Campton's review.** Written 2026-12-04 on `claude/project-thread-kx7xz3`. |
| Release | **Recommended: 0.7** (wave 0 can ride in 0.6). See [§6](#6-which-release). |
| Builds on | [end-to-end-experience.md](https://github.com/CamptonsWorld/LensUI/pull/42) §4 (PR 42, open: one front door, "Pick your AI", AI accounts overlay), [lens-chat.md](lens-chat.md) §4.1 (sign-in facts), [pets.md](pets.md) §6 and §10 (Pet maker, pet chat), [agent-space.md](agent-space.md) (the run model), PR 265 (Connect AI sheet) |
| Related | [IDENTITY.md](../brain/IDENTITY.md), [VOICE_AND_STYLE.md](../VOICE_AND_STYLE.md) §2, §3, §6, [DESIGN.md](../../DESIGN.md) §3.8 (Magic's three doors), §8, §9.6, [AGENT_SAFETY.md](../AGENT_SAFETY.md), [SETUP.md](../SETUP.md) |

**How to keep this page current.** Campton's rule (CAMPTON_PHILOSOPHY.md §12): every idea for this feature goes in
[§9](#9-study-log) with its date. When a wave starts, link its PR beside it in §7; when it lands, say so there.

## 1. The ask (Campton, 2026-12-04)

> ...during the setup process for lens, potentially in our giant batched update, don't know where we are, either 0.6
> or 0.7 here, where creating the AI is part of the process of sign up, and preferring to sign into Claude so that we
> can do our overlays and functionality throughout everything, and the desktop commands, and then the locally powered
> lens magic AI guide and functionality. So it can do things like design its own pet and whatnot [...] let's just
> have people bring their own AI and let's design this plan. But it should be able to change anything and fix
> anything at the snap of a finger and have a really clean, simple chat overlay like we're building with Lens Chat
> and the pets.

The pet testing environment in the same message belongs to the pets plan ([pets.md](pets.md)), not here.
Monetization research was dropped ("scratch that"): people bring their own AI, Lens stays free and open source.

## 2. What the person gets (one breath)

Setup ends with Lens already able to help: your AI is connected, your pet exists because you described it, and
from then on one small chat, a hotkey away, changes or fixes anything in Lens and shows each change with Undo.

## 3. The honest part: "sign in to Claude"

Settled in PR 265 and lens-chat.md §4.1; repeated so nobody builds the wrong button.

- **Anthropic doesn't allow a third-party app to offer a claude.ai login** or to run requests on someone's Free,
  Pro or Max plan. So there is no "Sign in with Claude" button in Lens, ever.
- **What we can do, and it gets Campton what he wants:** connect **Claude's own app** to Lens. Lens already writes
  its MCP server into Claude Desktop's config, surgically, with a diff and a backup
  (`src-tauri/src/bridge/claude_config.rs`, `src/components/McpCard.tsx`). Then Claude, on the person's own plan,
  drives Lens's overlays and desktop commands through Lens's tools (`lens_set`, `lens_apply_preset`, `lens_ui`,
  `lens_windows`, `lens_window_action`, `lens_browser_*`, `lens_pet_*`, `lens_undo`, snapshots).
- The cleaner long-term door is an **MCP Bundle** (`.mcpb`, formerly Desktop Extensions): one file the person
  double-clicks and Claude Desktop installs Lens's connector, no config file at all.
  Sources: [Anthropic: Desktop Extensions](https://www.anthropic.com/engineering/desktop-extensions),
  [modelcontextprotocol/mcpb](https://github.com/modelcontextprotocol/mcpb),
  [Claude Help: local MCP servers](https://support.claude.com/en/articles/10949351-getting-started-with-local-mcp-servers-on-claude-desktop).
- **Inside Lens's own chat**, Claude answers only with an **API key** pasted once into the vault. On the Claude-app
  route the chat in Lens hands the ask to Claude's window, prefilled and never auto-sent (PR 265), and Lens shows
  Claude's steps live in the overlay as Claude calls the tools.

| Route | Lens's own chat and pet | Claude drives Lens's desktop | Uses their plan |
|---|---|---|---|
| Claude app + Lens connector | Hands off to Claude's window | **Yes** | **Yes** |
| Claude API key | **Yes** | Yes | No, pay per use |
| ChatGPT sign-in (codex app-server, lens-chat.md next wave) | **Yes** | Yes | **Yes** |
| Gemini key (AI Studio, free tier) | **Yes** | Yes | No |
| On this PC (Ollama, LM Studio, llama.cpp) | **Yes** | Yes, smaller asks | Nothing needed |
| Not now | Lens Magic's local guide only (§4.4) | No | |

**Recommendation:** in setup, the Claude tile leads with "Use the Claude app" (connector) and offers
"Paste an API key" as the second line, so Claude fans get their plan and Lens's own chat both work if they want.

## 4. Design

### 4.1 Setup: two pages change, everything else stays

Today the setup's AI page (`page === "ai"` in `src/components/SetupWizard.tsx`) is a tour page: it shows a demo and
says to turn AI on later in Settings. PR 42 §4.1 already plans "Pick your AI" in its place. This plan fills it in and
adds the pet right after it.

1. **Welcome, look, desktop, Top Bar** (as now).
2. **Pick your AI** *(replaces the tour-only page; Not now stays visible)*. Four tiles: Claude, ChatGPT, Gemini,
   On this PC. Picking one opens the **same Connect AI sheet** Lens Magic uses (`ConnectAiSheet.tsx`), inside the
   slide. One line says how each connects (§3 table). The live preview answers a real question once connected
   ("Make my Dock smaller" and the Dock in the preview shrinks). Nothing applies until Finish, as SETUP.md requires;
   the connection itself is the one exception and is undone by Back or Skip (key removed, connector entry removed).
3. **Meet your pet** *(new, optional)*. "Describe your pet" in one line, and the AI the person just picked designs
   it (a `PetSpec`, the same path as the Pet maker, `src/pets/maker`). No AI picked: the page shows **Roll** and three
   starter pets instead, so it always works. The pet appears in the preview, sitting on the preview Dock. Keep,
   Roll again, or Skip.
4. **Your apps, extras, done** (as now). Done lists the AI and the pet among what Finish changes.

Quick setup shows page 2 only (one tile row); the full tour shows both.

### 4.2 The "Ask Lens" overlay: change or fix anything

One small chat, the **same component** in three places so it looks and moves the same everywhere: the overlay, pet
chat (`PetChatSurface.tsx`) and a Lens Chat thread (`src/chat`). Extract it once (`src/ui/chat/`), then the three
surfaces wrap it.

- **Opens** from the orb flyout, the pet's menu (D1 in pets.md) and a hotkey. It is not a fourth door to Magic
  (DESIGN.md §3.8): it is the orb's chat, opened bigger.
- **Looks** matte Obsidian like Lens Chat: one input pill, replies as plain text, each change Lens makes as a row with
  its own **Undo**. No avatars, no typing theatre.
- **Does**: asks go through the existing Lens Magic run (`src-tauri ai::run_request`, harness in
  `src/lensmagic/agent/harness.ts`) with Lens's tools. A snapshot (`lens_snapshot_save`) is taken before any ask that
  changes more than one setting, so "put it back" always works. Bigger steps (deleting, installing, anything outside
  Lens) use the approval card, which is the one place that is said (VOICE_AND_STYLE §3).
- **Fix**: "the Dock vanished", "my wallpaper is black". The overlay reads Lens's state (`lens_get`,
  `lens_list_settings`, the crash and health reports in `src/report`) and proposes the change, shown before it runs.
- **Claude-app route**: the overlay shows "Open in Claude" (handoff, prefilled), then shows the steps Claude takes
  through the connector as they happen, with Undo on each.

### 4.3 Designing the pet with AI, after setup

The overlay can do it too ("give my pet a scarf", "make a new pet that looks like a fox"): it calls the same
`lens_pet_create` path, the result is a preview until kept (pets.md §2, P7).

### 4.4 Lens Magic's local guide, with no AI at all

"Not now" must still feel like Lens helps. Two things already exist and work offline:

- **The Guide** (`src/guide`): answers "how do I..." from Lens's own docs index.
- **The plain-words router** (`src/utils/nlActionRouter.ts`): turns simple asks ("dark mode", "dock on the left")
  into settings changes with no model.

The overlay uses both when no AI is connected, and says in one line what a connected AI would add. A small local
model offered in setup (download on Finish) is decision D3.

### 4.5 Copy (draft, final pass with the `lens-voice` agent)

- Page 2 heading: **"Pick your AI"**. Lead: "Bring the AI you already use, or run one on this PC." The privacy fact, "Nothing
  leaves this PC until you pick a cloud AI.", sits once on the Connect AI sheet where a cloud AI is picked, not under
  the heading.
- Claude tile: "Use the Claude app" / "Paste an API key".
- Page 3 heading: **"Meet your pet"**. Label "Describe your pet", placeholder "A sleepy fox with a green scarf".
- Overlay placeholder: "Ask Lens to change anything".
- Fix while here (found in the audit): the current AI page's lead puts "every step shows first, anything bigger asks
  you" in the lede, and the Browser page says "an agent that helps". Both break VOICE_AND_STYLE §3 and §4.

## 5. What's missing (audit, 2026-12-04, `main` at `83d6363`)

| Have | Missing |
|---|---|
| Connect AI sheet (PR 265), Claude app handoff, Claude Desktop config writer, MCP server with 30 tools | Setup's AI page connects nothing; no `.mcpb` bundle; connector setup isn't reachable from setup |
| Pet maker window, `lens_pet_create`, pet chat (PR 32) | Pet maker as an embeddable panel for a setup slide; a no-AI starter set sized for setup |
| Lens Chat (PR 39), pet chat, voice conversation window | One shared chat component; today each surface has its own |
| Magic run + harness, approval card, `lens_undo`, snapshots | Per-change Undo rows in a chat; a snapshot taken automatically before multi-change asks |
| Guide, plain-words router | Wiring both into a chat for the no-AI case |
| — | ChatGPT sign-in (planned in lens-chat.md, not built); local-model download in setup (D3) |
| `tools/fresh` (PR 42) | A fresh-machine walk through the new setup pages |

## 6. Which release

0.6's gate is "dependable on your PC" and its last wave is the UI/UX QA pass; adding two setup pages and a new overlay
now would reopen that QA. 0.7's gate is "first strangers", and strangers are exactly who this is for: a new person
should leave setup with Lens already able to help.

- **0.6:** wave 0 only (copy fixes on the existing AI and Browser pages, a few lines).
- **0.7:** waves 1 to 5.

## 7. Waves (for agents)

Each wave is one PR, targeted tests only, `ready` label for the Windows run before merge (DESIGN.md §9.6), before and
after screenshots in light and dark to project files `ai-onboarding/`.

| Wave | What | Main files | Done when |
|---|---|---|---|
| **0** (0.6) | Copy fixes on setup's AI and Browser pages (§4.5) | `SetupWizard.tsx` | `lint:voice` and `lens-voice` pass |
| **1** | Shared chat component, then pet chat and Lens Chat move onto it with no visible change | `src/ui/chat/`, `PetChatSurface.tsx`, `src/chat` | Gallery shots match before/after |
| **2** | "Pick your AI" page: four tiles, Connect AI sheet inside the slide, Claude tile with connector + key, Back/Skip undo the connection, live preview answers one real ask | `SetupWizard.tsx`, `src/setup/flow.ts`, `ConnectAiSheet.tsx`, `claude_config.rs` | Pure tests for the page logic; parity scene `setup-ai` |
| **3** | "Meet your pet" page: describe or Roll, preview on the Dock, Keep/Skip | `src/pets/maker` (panel export), `SetupWizard.tsx` | Works with no AI; parity scene `setup-pet` |
| **4** | "Ask Lens" overlay: window, hotkey, orb and pet doors, per-change Undo, auto snapshot, fix mode, Guide + router fallback, Claude handoff with live steps | new `askoverlay` surface, `harness.ts`, `nlActionRouter.ts`, capabilities | Harness and router tests; overlay gallery shots |
| **5** | `.mcpb` bundle for Claude Desktop (built in release CI), setup's Claude tile offers it first; fresh-machine walk of the new pages; LENS_FOR_AGENTS.md and docs/SETUP.md updated | `tools/`, `release.yml`, `tools/fresh` | Bundle installs on CAMPTOP's Claude Desktop; fresh walk passes |

Waves 1 and 2 can run in parallel; 3 needs 2; 4 needs 1.

## 8. Decisions for Campton

| # | Question | Recommended |
|---|---|---|
| D1 | Release | 0.7, with wave 0 in 0.6 (§6) |
| D2 | Claude tile's first option | Claude app + Lens connector (uses their plan); API key second |
| D3 | Offer a small local model download in setup for people who pick "On this PC" without one installed | Yes, as an opt-in line, downloaded on Finish |
| D4 | The overlay's hotkey | Win+Shift+Space, checked against the Magnifier and Ctrl+Alt+D clashes (B-154) |

## 9. Study log

- 2026-12-04: plan written from Campton's ask (§1). Monetization dropped; bring your own AI. Claude sign-in replaced
  by the Claude app connector (§3).
