# Lens Chat: study plan

Status: **wave 1 built, wave 2 started** (branch `claude/project-thread-51ncsb`, PR open; not yet seen on a real PC). Kept current until every wave is live. Hand-off: [docs/handoff/lens-chat.md](../handoff/lens-chat.md).

## 1. The ask (Campton, 2026-12-03, verbatim)

> create these additions to our chat or Lens messages, Lens chat. I think Lens chat. And the ability to connect ChatGPT, Claude, and Gemini and the local model, etc., with an easy built-in login, repertory, Electron type deal, CSS overlay, and a theme setter with our full screen setup process within the app, and creating a profile and setting images for different types of chats, you know, so ChatGPT or Claude, for example, can be named something like Christopher or Lumina, and they can change their own profile picture and code things, and it makes it easy just to talk to the agent and connect it to other things in a user-friendly way. It's a wrapper, and so that also connects to the unified Lens messages program and works with Tribe Code as well. Everything should sprawl out with its tendrils into Tribe Code and Lens and everything else that I create desktop-wide, coding-wise. But this is essentially what the look of our app should look like, but with our flat matte look and obsidian color scheme as the initial default. Use parity matching, such as a transparent overlay of these images on your guests in order to create the polished product of what you see here, but in our own original style. Match the layout.

> have that link in some way with the desktop pets effortlessly. And them able to create their own pets and then make sure they can also read the MD of the entire concept as well, built in after they log in. So they're already primed with what they want, and they can give it a personality, a voice, and everything like that.

> this work will probably begin to exhaust our weekly limits, so I'm just reminding you to keep our handoff MD accurate and our files on the computer instead of a lot of cloud work.

Six reference images came with it (a dark chat UI kit: chat list + conversation, composer, reactions, threaded replies, read receipts, presence, avatars, unread counts, audio recorder, media grid, emoji picker, message info, AI actions, translated text). They are kept out of the repo (someone else's design) in project files `lens-chat/refs/`; the parity harness reads them from there.

## 2. What it's for

One place on the desktop to talk to anyone and anything: people (through the messengers you already use), your AI models as named characters with faces, your desktop pet, and your TribeCode tribe. Talking to Claude or ChatGPT should feel like texting a friend called Lumina, not like opening a developer console.

## 3. What Lens already has (audit, 2026-12-03)

| Piece | State | Where | Lens Chat does |
|---|---|---|---|
| Lens Messages | Core app: inbox over web-app messengers (unread from page titles only), Matrix rooms (read + reply via approval), focus notch, widgets | `src/messages/`, `src-tauri/src/messages/`, `docs/MESSAGES.md` | **Becomes Lens Chat.** Same core app id (`messages`), retitled. Its conversations are rows in the chat list; Matrix replies keep the approval card. No second inbox. |
| Lens Magic AI | One provider at a time (script, local, Claude key / Claude app / Claude Code, cloud presets: OpenAI, Gemini, OpenRouter, Groq, Mistral). Keys in DPAPI vault. Streaming events. | `src/ai/`, `src-tauri/src/ai/`, `src/lensmagic/ConnectAiSheet.tsx` | Agents ride on it. Wave 2 adds a per-request persona (name, system text, provider, model) so several agents can live side by side. |
| Agent Space | One contained panel for agent runs, approval cards, presence event `lens-magic:presence` | `src/lensmagic/agent/` | An agent's tool run inside a chat shows as an Agent Space card in the thread, never loose. |
| Pets | Desktop pets, Pet Studio; PR 32 (open) adds Pet maker, pet chat and `docs/pet.md` (served as `lens://pet/spec`, MCP `lens_pet_create`) | `src/pets/`, PR 32 | Each agent can own a pet (its body on the desktop). The pet's chat is that agent's conversation. |
| Lens Mobile | Phone remote | `src/mobile/` | Later: Lens Chat on the phone page (not in these waves). |
| TribeCode | Tribe chat, `#agents`, MCP tools, agent names/photos (`agent_profile_set`, `my_profile_photo_set`), `next_step`, plan `TRIBE-AGENTS-SEAMLESS.md` | CamptonsWorld/TribeCode | Wave 5: a tribe shows as a group chat; agents keep one profile across both. |
| Full-screen setup | "Make your desktop", Lens Browser first run | `src/setup/`, `src/browser/` | The theme setter and first-run use the same full-screen pattern. |

## 4. Research

### 4.1 Signing in to each AI (honest version)

| AI | Easiest real sign-in | Status |
|---|---|---|
| **ChatGPT** | **Sign in with ChatGPT** for open-source, locally run apps: OpenAI lets such apps use the person's ChatGPT plan for eligible requests through dynamic client registration (OAuth + PKCE in the system browser, loopback callback), and Codex runs through `codex app-server --listen stdio://` with the access token in its environment (JSON-RPC: `initialize`, `thread/start`, `turn/start`, streamed `item/agentMessage/delta`). Lens is open source and local, so it qualifies; a stable opaque `ext_agent_host_id` must be made once and kept. Sources: [token sharing for open source](https://developers.openai.com/siwc/token-sharing-open-source), [Codex app server](https://developers.openai.com/siwc/token-sharing-open-source/codex-app-server), [Codex auth](https://developers.openai.com/codex/auth). | Wave 2 (Rust). Read the UI/UX guidelines page before shipping. API key stays the fallback. |
| **Claude** | No third-party claude.ai login (Anthropic's terms forbid apps offering it or routing Pro/Max credentials; settled in PR 265, don't revisit). Two real routes: an **API key** (answers in Lens Chat), or **Claude's own app** using Lens through its MCP connector (Claude Desktop / Claude Code), where the agent's profile and pet still live in Lens. | Key route works today through Lens Magic. Wave 2 wires it per agent. |
| **Gemini** | No sanctioned way for a third-party app to use a Google AI Pro/Ultra plan; Google has suspended accounts for it (see the [Gemini CLI terms](https://geminicli.com/docs/tos-privacy) and forum threads on 403 bans). Route: a **free API key from Google AI Studio**, opened for the person in one tap. | Key route works today (cloud preset `gemini`). |
| **Local** | Ollama, LM Studio, llama.cpp auto-detected on this PC. No sign-in at all. | Works today. |

"Easy built-in login" therefore means: one sheet per AI that opens the right page in the browser, catches the result (ChatGPT) or takes a pasted key (Claude, Gemini, others) straight into the vault, and shows plainly which route it is. Never a fake "Sign in with Google/Claude" button.

### 4.2 The references

Two-pane layout (chat list 180 px, conversation fills), 44 px header with back, avatar, name, "Online", video, call, info. Bubbles: received on the left in a grey luminance step, sent on the right in the accent, time + receipt ticks inside the bubble's bottom right, 8 px radius, a centred "Today" chip. Composer: input row, then a tool row (+, mic, emoji, sticker, sparkle) with a round send on the right. Extras: reaction pills under bubbles, quoted reply inside the bubble with an accent bar, "↳ 4 Replies" thread link, "Text translated" line, media grid (one wide over two), audio bubble with waveform, recorder card (big mic, time, delete/pause/stop), emoji picker with search and category row, message info sheet (Read, Delivered with times), presence dot on avatars (circle and squircle, initials/icon/photo), unread badge and @-mention badge, AI menu (Suggest a reply, Conversation summary, Ask AI Bot).

### 4.3 Lens's style applied

Obsidian is the default: matte near-black base, luminance steps for depth, 1 px hairlines, no glows, no gradients, no blur. The references' purple becomes `--lens-accent-fill` (white chrome on Obsidian, so sent bubbles are near-white with dark text; every other look brings its own accent). The AI menu's sparkle is the real Lens orb, not a sparkle glyph. Motion: spring open, soft close (`--lens-dur-open`, `--lens-ease-open`, `--lens-dur-close`, `--lens-ease-close`); new bubbles rise 6 px and fade in; reduced motion turns it off.

## 5. Gaps filled

- **Voice rule vs named agents.** VOICE_AND_STYLE §3.2 says the helper is called Lens and never a persona name. Agents in Lens Chat are *contacts the person named themselves* (Lumina, Christopher); Lens's own chrome still says Lens (the AI menu is "Ask Lens"). A brand-new agent's default name is the AI's own name (Claude, ChatGPT, Gemini, Llama).
- **An agent changing its own face.** Goes live straight away, shows a small "Lumina changed their picture · Undo" line in the chat, like TribeCode's agent names. Pictures are a photo the person picked, an icon + colour, initials, or the agent's pet sprite. No uploads from a model; a model can only choose among those.
- **Agents that code and use tools.** A code ask runs as an Agent Space card inside the thread (same approval card, same Undo). Connections to "other things" are MCP servers the person already has in Lens (Settings › Lens Magic › Connections), offered per agent as switches.
- **Primed after sign-in.** When an agent is created, its first background note is the agent primer (`docs/LENS_CHAT_AGENTS.md`: what Lens Chat is, what the agent can change about itself, how to make a pet per `docs/pet.md`, the voice rules). It never goes to a cloud AI until the person has picked that AI.
- **Pets.** "Give Lumina a pet" asks the agent to design one with the pet.md rules; the result arrives as a preview in the Pet maker, never replacing the current pet. Personality comes from the agent's profile; voice is one of the Lens Voice voices (PR 30) when that lands, else none.
- **Privacy.** Message text from web-app messengers is still never read. Agent chats are stored locally (`%APPDATA%\LensUI\chat\`), nothing synced, no telemetry.
- **No AI.** Lens Chat works with Magic off: people chats, Matrix, your pet (scripted lines). Agents show a "Pick an AI for Lumina" empty state.
- **Theme setter.** Full screen, one idea per step: Look (Obsidian default, other packs), Bubbles (accent or calm grey), Density (cosy/compact), Backdrop behind the chat (plain, or your wallpaper dimmed; never blurred). Preview of the chat on every step; nothing applies until Done.
- **Accessibility.** Bubbles are a list with `role="log"`; each message has an aria label with sender, time and receipt; the composer buttons have labels matching tooltips.

## 6. Design

- **Window:** the Lens core-app window. Left: "Chats" header with a ⋮ menu (New chat, New agent, Look), search, then rows (avatar + presence, name, time, last line with icon for media, unread/mention badge). Right: header, day chips, bubbles, composer.
- **New agent:** a short full-screen flow: Pick the AI (four tiles: ChatGPT, Claude, Gemini, On this PC) → Connect (the honest route for that AI) → Name and face (name field, picture picker, personality sliders) → Done (the agent says hello, already primed).
- **Agent profile sheet** (info button): face, name, AI and model, personality, connections, pet, "Clear chat".

## 7. Waves

**Wave 1: the chat itself (UI on sample data, no backend change).**
- `src/chat/`: model (pure, tested), Avatar, ChatList, Conversation, Bubble (reactions, quoted reply, thread link, translation, media grid, audio), Composer (+, mic → recorder, emoji picker, sticker, Lens orb menu), MessageInfo.
- Lens Messages core app retitled Lens Chat and showing the new UI; Messages inbox rows mapped into the list.
- Parity gallery `tools/parity/chat` with transparent overlays against the references; screenshots in project files `lens-chat/`.

**Wave 2: agents for real.** Done: per-ask AI and model (`AiRequest.cloud_preset`, `model`), character sheet (name, face, AI, personality) from + and the info button, self-profile changes with Undo, the primer. To do: chats on disk (`%APPDATA%\LensUI\chat\`, now window storage), key entry inside the sheet (now Settings › Lens Magic), Sign in with ChatGPT (SIWC + `codex app-server`), Matrix rows' approval flow tested in the new pane.

**Wave 3: pets.** Agent ↔ pet link on top of PR 32 (pet chat = agent chat), "Give <name> a pet", personality and voice.

**Wave 4: theme setter** in the full-screen setup style; Look menu in the chat.

**Wave 5: TribeCode.** A tribe as a group chat (TribeCode's local server API), one agent profile across both, `#agents` visible as a group.

## 8. Decisions

- 2026-12-03: Lens Chat replaces Lens Messages (same app, one inbox), keeps the `messages` id so settings and the Dock pin carry over.
- 2026-12-03: Sign-in routes as in §4.1. ChatGPT gets real plan sign-in; Claude and Gemini use keys (or Claude's own app); local needs nothing.
- **Open:** whether agents may talk to each other in a group chat (TribeCode-style `#agents`) in Lens too.

## 9. Proof

- Wave 1: `bun test src/__tests__/chatModel.test.ts` (9 tests: list order, previews, times, Lens Messages rows, runs and day chips, reactions, receipts, an agent's own face change refused for web pictures, primer and agent page in step). `node tools/parity/chat/build.mjs && node tools/parity/chat/shoot.mjs` (15 scenes × Obsidian and Alabaster Daylight, page errors, overflow; overlays of the split, conversation and group layouts at 50 % over the references). Copies: project files `lens-chat/shots/`.
- Overlay findings fixed: pet faces drawn at full size, bubble kinds colliding with layout classes, see-through pop-outs, text scale and spacing brought to the reference proportions (list column 41 %, 64 px header, 15 px text).
- Wave 2 so far: `AiRequest.cloud_preset` and `model` (Rust `apply_overrides`, test `lens_chat_agent_keeps_its_own_ai`) so a Gemini character and a ChatGPT character can sit side by side. **Not compiled here** (the cloud container lacks the Linux GTK libraries); CI's Windows build is the check.
- Not checked: Lens Chat in the real Lens window on a PC; microphone recording on WebView2.
