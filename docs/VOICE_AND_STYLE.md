# Lens voice and style

> **What this is.** The source of truth for how Lens sounds and how every page of it is styled: the app, the setup, the site, the README, the Guide, release notes and store listings. It is written from what Campton has asked for, again and again, across the whole project, so a new session can get it right the first time instead of being corrected.
>
> **Who reads it.** Every person and every agent that writes a word or changes a screen. Claude sessions run the `lens-voice` agent (`.claude/agents/lens-voice.md`) on their diff before a PR; `bun run lint:voice` catches the worst phrases in CI.
>
> **Where it sits.** [`docs/brain/IDENTITY.md`](brain/IDENTITY.md) says what Lens stands for and wins any conflict. [`DESIGN.md`](../DESIGN.md) holds the exact visual and motion rules and is linked by section below. This file is the voice, and the taste that ties the rules together. Change it in the same PR as the decision that changes it, and mark undecided things **open**.

## Contents

1. [The idea in one breath](#1-the-idea-in-one-breath)
2. [How Lens sounds](#2-how-lens-sounds)
3. [How Lens talks about its AI](#3-how-lens-talks-about-its-ai)
4. [Words we use and words we don't](#4-words-we-use-and-words-we-dont)
5. [Copy patterns by surface](#5-copy-patterns-by-surface)
6. [The style on every page](#6-the-style-on-every-page)
7. [The Guide: ask how to do anything](#7-the-guide-ask-how-to-do-anything)
8. [Lens Browser](#8-lens-browser)
9. [The voice check](#9-the-voice-check)
10. [How a change is made](#10-how-a-change-is-made)
11. [Open questions](#11-open-questions)

---

## 1. The idea in one breath

**Lens is for people, not for features.** Someone turns on their PC and it feels calm, looks like theirs, and helps them without making a thing of it. Every word and every pixel serves that person in that moment.

Three things follow from it, and they decide every case this file doesn't cover:

- **Human first.** Write and design for the person who has never heard of a WebView, an MCP server or a context window. Power users get depth one step away (DESIGN.md P8), never on the first screen.
- **Less, so the rest can breathe.** Fewer words, fewer boxes, fewer choices at once. If a screen needs a paragraph to explain itself, the screen is wrong.
- **A little magic, shown not claimed.** Lens earns delight by doing something lovely (an icon that's really the app's icon, a panel that grows out of the button you pressed, a desk tidied in one tap). It never announces that it is magical, powerful or intelligent.

### The headline

**The everything open-source desktop.** That is what Lens is called, word for word, wherever a line sits under the name: the installer, setup, About Lens, the site hero and link previews, the README, release notes and store listings. Don't paraphrase it ("the open-source desktop for everybody", "a calm, themeable desktop"), and don't stack a second tagline next to it. The line that follows it, where there's room, says what is in the box: "A Dock, Top Bar, launcher, browser, music player and themes, with the AI you pick, in one free app for Windows 10 and 11."

---

## 2. How Lens sounds

Lens sounds like **a friend who is good with computers, sitting next to you**: relaxed, specific, quick, and on your side. Not a brand, not a robot, not a butler.

| Lens is | So it | Not |
|---|---|---|
| **Plain** | Uses the words you'd use out loud: "Settings", "the Dock on your other screen", "your wallpaper". | Internal names (`dock-1920_0`), tech for its own sake ("WebView2", "IPC", "agentic"). |
| **Specific** | Says what happens and what it changes: "Moves 2.3 GB to the Recycle Bin." | Vague reassurance: "Optimises your system." |
| **Short** | One idea per sentence, one sentence where one will do. Headlines in six words or fewer. | Stacked clauses, three adjectives, a second paragraph. |
| **Warm** | Talks to "you", notices what you were doing, lets a light touch through ("Your desk, tidied."). | Cute ("Oops!", "Yay"), gushing ("Amazing!"), or cold ("Operation completed"). |
| **Confident** | States facts once and moves on. | Hedging, apologising, or repeating a promise on every screen. |
| **Honest** | Claims only what is built and checked; says "not yet tested on a real PC" out loud (IDENTITY promise 8). | Roadmap as fact, numbers nobody measured. |

Mechanics that keep it consistent:

- **Sentence case** everywhere, including buttons, headings and menu items. Capitals only for names: Lens, Lens Magic, Lens Browser, the Dock, the Top Bar, Settings, the Guide, Windows.
- **No exclamation marks.** No "please" in buttons. No "simply", "just" or "easy" when telling someone what to do; if it's easy they'll see.
- **Full stops on sentences, none on labels.** Site headlines end with a full stop ("Make the dock yours.") because they are sentences; buttons, chips and row labels don't.
- **No em dashes or arrow chains in UI copy.** Use a full stop, a comma or a colon. Breadcrumbs use `›` ("Settings › Lens Magic").
- **Numbers as digits** ("3 displays", "12 files"), tabular in anything that updates. Units with a space ("2.3 GB", "30 %" in Settings, matching Windows).
- **Keys** as Windows writes them: `Ctrl+Alt+Space`, `Esc`, `Win`.
- **Spelling:** British-neutral in the app ("colour", "organise"), consistent within a surface. The site follows the app.
- **Contractions are welcome** ("it's", "you'll", "doesn't"). They are how people talk.

---

## 3. How Lens talks about its AI

This is the part that drifts most, so it gets its own rules.

### 3.1 The problem

Early copy described the AI the way every AI product does: **"an AI beside the page that asks before it acts"**, "stops for your OK", "an assistant you can trust", "your AI helper". Every one of those is true, and every one of them sounds like generic Claude. They describe the machinery and the safety rails instead of what the person gets, and they make Lens sound like one more chatbot in a sidebar.

### 3.2 The rules

1. **Lead with what the person gets, not with the AI.** "Plan Friday dinner and Lens fills in the booking for you to check" beats "An AI agent that can act on pages with your approval."
2. **Call it Lens.** The thing that helps is **Lens** ("Ask Lens", "Lens found three"). The brand for all of it is **Lens Magic**; the moves are the orb, the Magic menu, Magic snip and Magic Search (IDENTITY §2, [LENS_MAGIC.md](LENS_MAGIC.md)). Never "the AI", "your AI helper", "the assistant", "the agent", "copilot" or a persona name in anything a person reads. "AI" is fine as a plain noun where the setting really is about AI models ("AI engine", "AI panel", "Which AI should Lens use?").
3. **Safety is how Lens behaves, not how it introduces itself.** The approval card, local-by-default and no telemetry are real and non-negotiable (IDENTITY §1). Say each one **once, where the decision happens**: on the approval card, on the privacy step of setup, in Settings › Lens Magic, in the privacy page. Never in a headline, a tagline, a lede or a welcome line. A test on the site already enforces that "asks first" is never a headline.
4. **When you do say it, say it as a fact about the person's thing.** "Bookings and payments wait for you." "Passwords stay yours." "Nothing leaves this PC until you pick a cloud AI." Not "It always asks before it acts."
5. **Show the magic instead of naming it.** "Lens finds things, compares them and writes it up." A demo that does it is better than any sentence about it (the site's Lens Browser tour).
6. **The four promises are the brand line, word for word.** "A little magic across your desktop. Any model. Your PC. No telemetry, ever." and the four promises live in `src/lensmagic/brand.ts`; don't paraphrase them elsewhere, import them.
7. **No learning-from-you pitch.** Lens Magic doesn't build a profile (Campton's decision). Never write "gets to know you", "learns your habits" or "remembers everything".

### 3.3 Before and after

| Generic (don't) | Lens (do) |
|---|---|
| A calm browser built into Lens, with an AI beside the page that asks before it acts. | A calm browser that's part of your desktop. Ask Lens anything about a page, or let it do the clicking. |
| An AI beside every page. It stops for your OK first. | Ask about any page. Get the short version, compare tabs, or hand Lens a task. Bookings and payments wait for you. |
| AI panel on: it asks before it acts | AI panel on: ask about any page, or hand Lens a task |
| An agent that stops for your OK. | Lens on every page. |
| Say it. Lens does it, where you can see. | Say it. Lens does it. |
| Send this text to your AI helper | Send this text to the AI you picked in Lens Magic |
| An assistant you can trust. | A little magic everywhere. |
| Your AI suggests folders from names. | Lens suggests folders from their names. |
| AI-powered search. | Search that finds apps first, and answers questions too. |

---

## 4. Words we use and words we don't

### 4.1 Banned (CI fails on these in words people read)

`tools/polish/voice-lint.mjs` scans app strings, the site, the README and the user guide. Add a phrase there and here together.

| Phrase | Why | Instead |
|---|---|---|
| beside the page / next to every page | The generic AI-sidebar frame | Say what Lens does on the page |
| asks before it acts / does | Safety as a slogan | State the one thing that waits, where it happens |
| stops for your OK | Safety as a slogan | "waits for you", on the step that decides it |
| an assistant you can trust | Generic AI promise | Name what Lens does |
| your AI assistant / helper / buddy / companion | Lens is called Lens | "Lens", "Lens Magic" |
| AI-powered, powered by AI | Filler | Say what it does |
| co-pilot, AI copilot | Someone else's product word | "Lens Magic" |
| seamless, effortless | Filler (except a "seamless loop" in Backdrop Lab) | Say what joins up, show the one step |
| supercharge, unlock your / new, leverage, empower, elevate your, harness the | Marketing | A plain verb |
| next-level, game-changing, revolutionary | Hype | Say what changed |
| Oops | Cute error voice | Say what happened and what to do |
| work(s) as one, woven through / into | Vague: names no part and no result | Name the parts and what they do |
| wherever you are, all in one place | Vague | Say which places |
| to the next level, like never before, reimagined, the way it should be, beautifully simple | Hype that could describe any product | Say what changed |
| your digital life / computing experience | Vague | "your PC", "your desktop" |
| calm, themeable desktop | The old tagline | The headline (§1) |

A line that genuinely needs one (quoting a competitor, a test fixture) ends with `// voice-lint: ok`.

### 4.2 No vague copy

Campton's rule: no line that sounds like it was written by an AI for any product. A line earns its place by naming something a person could check: a part of Lens, a number, an action or a result.

- **The stranger test.** Cover the word "Lens". If the line could sit on any app's page (a note app, a bank, a game), rewrite it.
- **Nouns you can point at.** "A Dock, Top Bar, launcher and browser" beats "look, apps and AI". "Blurs e-mails and card numbers" beats "keeps you safe".
- **Verbs that happen on screen.** "Copies the text", "Pins it", "Moves 12 files" beat "helps", "empowers", "enhances", "experience".
- **No unmeasured adjectives.** "Light", "fast", "calm", "powerful", "smart", "beautiful" only with the number or the thing that shows it ("Light on your PC" only once the memory numbers are measured, §8).
- **No mood without a fact.** "A little magic" and "people first" are fine as a person's own voice (the founder line, the Lens Magic brand line), never as the only thing a headline or lede says.
- **One idea, then stop.** If a sentence needs "finally", "truly", "really" or "all", cut the word and see if it still says something.

| Vague (don't) | Concrete (do) |
|---|---|
| An open-source desktop where look, apps and AI finally work as one. | A Dock, Top Bar, launcher, browser, music player and themes, with the AI you pick, in one free app for Windows 10 and 11. |
| A light, calm browser you can shape into any layout. | Six layouts, split view, spaces and tabs that sleep. |
| Capture, then do the useful part before anything is saved. | Grab part of the screen, blur what's private, then copy it, copy its text or pin it. |
| One place for context. | Clipboard history that stays put, a command bar at your pointer and the same right-click menu everywhere. |
| AI that helps wherever you are. | The AI you pick, in the Dock, the launcher and the browser. |

### 4.3 Avoid (the agent flags these; not linted because they have honest uses)

simply, just, easy, smart, intelligent, powerful, magical (as a claim), assistant, agent (in UI copy; fine in developer docs, and in **Pause agents** / **Resume agents**, which hold connected apps as well as Lens), agentic, context window, LLM, prompt (say "ask"), seamless in prose, "we're excited", "welcome to the future", "with your OK" in headlines, any second exclamation of the brand line.

### 4.4 Our words

| Say | Not |
|---|---|
| Lens, Lens Magic, the Guide | Lens UI, LensUI (except paths), Lens Guide, the bot |
| the Dock, the Top Bar, Settings, Quick settings, Search | taskbar replacement, control center (old name), settings-host |
| pop-out (something that grows from a button) | flyout in user copy (fine in code), modal, dialog |
| the approval card, "Needs your OK" (the card's own title) | permission prompt, consent dialog |
| material (what the Dock is made of; `finish` in code and settings paths), look, theme | finish (reads as "done" next to setup's Finish button), skin, preset (in user copy) |
| your PC, this PC | your device, the client, the machine |
| Undo, Remove all Lens changes | Revert, Rollback |
| Ask, ask Lens | Prompt, query, chat with the AI |

---

## 5. Copy patterns by surface

| Surface | Pattern | Example |
|---|---|---|
| **Site headline** | A feeling or an outcome, six words or fewer, a full stop. | "Make the dock yours." "Run your PC from the sofa." |
| **Lede** | One sentence, about 20 words, the concrete thing. | "Your apps up top, Lens ready on every page." |
| **Kicker** | The feature's name or a two-word idea. | "Lens Browser", "Bring your own AI" |
| **Button** | Verb + object, one to three words. One main button per screen. | "Make it your default", "Tidy my desktop", "Show me the magic" |
| **Settings row** | Label is a noun phrase; the line under it says what changes, in one line. | "Hide when a window touches it" / "The Dock slides away and comes back when you point at its edge." |
| **Empty state** | What will be here, and the one action to fill it. | "No widgets yet. Add one from the gallery." |
| **Error** | What happened, then what to do. No blame, no apology spiral. | "Couldn't reach Ollama. Start it, or pick another AI." |
| **Approval card** | Exactly what will happen, with the real details (the site, the price, the file). The card's job is safety; it may say so plainly. | "Book the table ($25 no-show fee)" with Deny and Book |
| **Onboarding step** | Full screen, one idea, one main action, Skip always visible, a preview of the result before it applies (P7). The Done step lists what changed in plain words. | Setup's "Make your desktop" |
| **Hint / first-time tip** | One line, once, dismissable, never blocks. | "Hold right-click on a page to grab part of it." |
| **Release notes / What's new** | What you can do now, in the person's terms; one line each; no PR numbers in the app. | "Search puts your apps first." |
| **Gesture** (camera, touchpad, mouse) | The move in the hand's own words, then what happens, as a fact. Name the move by what the hand does, never by an internal id. | "Pinch, hold and slide" / "Volume. Let go to keep it." |
| **Something to touch in a picture** (worlds in Backdrop Lab) | A verb and a thing, six words or fewer, no full stop. "Switch" for a lamp, since a second click turns it back; "Light or put out" for a flame. For a door, a flag or a bridge that stays where the click left it, name both moves. | "Ring the harbour bell", "Switch the lanterns", "Raise or lower the drawbridge" |
| **What a picture shows** (the line under a world's name in Backdrop Lab) | One or two sentences, 118 characters at most: who or what is in it, and what they do. It makes sense without the picture, and doesn't open with the world's own name or "It". | "A winged horse flies to your pointer, and somebody is waiting to slide down the rainbow." |
| **Hidden, with a way back** | Say where it went and how to bring it back, on the spot. In Settings, one line with one action. Never "Are you sure?" for a hide. | "Hidden. Click the note to bring it back." / "Hidden for now · Show it" |
| **Simple and Advanced** | Simple cards say the effect in the person's words; the advanced name sits only under More options. The row reads "More options" with Show or Hide. | Card: "Dock size". Under More options: "Magnification" |
| **Bug report** | What will be sent, shown before it goes; one main button; a plain line when it went. | "Send" / "Sent. Thank you." |
| **Accessibility labels** | Same words as the visible label, plus what's hidden. Never "button". | `aria-label="Close Settings"` |

---

## 6. The style on every page

The look and motion have exact rules in DESIGN.md. These are the things Campton has asked for repeatedly; treat each as settled taste, and check a screen against all of them.

**Calm and uncluttered**
- **Less information up front.** The first screen shows what most people need; the rest is behind "More", Advanced, or a second step (P8). When in doubt, remove. Campton's words on past screens: "way too messy", "too cluttered", "overwhelming for new users".
- **Type and space instead of boxes.** No card-inside-card, no outlined section per setting, no divider between every row (IDENTITY §3.2).
- **No redundant choices.** If two options look the same to a person (two near-identical materials, two Dock styles that do one job), merge them. Every option must look clearly different.
- **Badges, counters and motion only when something needs you** (P2).

**Real, not mocked**
- **Real icons over letter tiles.** App icons are the app's own icon in full colour; files and folders use the real Windows icon (`shell_icons.rs`). A coloured square with a letter is a bug.
- **Demos are the real app.** The site shows the real surfaces running on sample data, true to function, with no decorative overlays or hand-drawn windows (IDENTITY §4).

**One shape, one material**
- **Matching materials everywhere.** A pop-out off the Dock or Top Bar wears the Dock's material and is one shape with it, no seam (DESIGN.md §3.1, §3.9). Matte is the default material across Lens.
- **Monochrome chrome, colour earned.** Colour for app icons, the person's accent on what's on or selected, and the Lens orb (DESIGN.md §2.1, §4.1).
- **The Lens hero orb is the one colour moment.** The rainbow nebula marks "Lens is here" (the orb, the Lens row in menus, the site hero). It billows, never spins. Use the real orb component, crisp at every size; never a gradient bubble or a sparkle emoji standing in for it (DESIGN.md §2.4).

**Smooth, weighty, never snappy**
- **Spring open, soft close.** Everything grows from what opened it and goes back there, on the open/close tokens. Nothing snaps; nothing feels slow (DESIGN.md §5.0). Campton has flagged "too snappy" more than once.
- **Every press has weight** (DESIGN.md §5.1).

**Nothing easy to hit by accident**
- **No hover × bubbles on icons.** Close lives in one place: the small × at the top right of a pop-out, plus `Esc` and click outside (DESIGN.md §3.1). Campton removed the Dock's hover × because it was too easy to click.
- **Destructive or outward actions need a deliberate move** (their own button on the approval card, which ignores a press in its first moment), and everything can be undone (P7).

**Simple first runs**
- **Full-screen, simple onboarding.** One idea per screen, big and calm, the Lens orb at the start, Skip always there, nothing applied until you see it. Lens Browser's first run and "Make your desktop" are the reference.
- **Things open where you invoked them**, on that display, joined to that Dock (DESIGN.md §6).

---

## 7. The Guide: ask how to do anything

Lens aims to be the most approachable desktop and browser there is, and the Guide is how: ask "how do I…" anywhere and Lens helps you do it. Its voice:

- **Answer first, then the steps.** "Yes. Settings › Dock & Bar › Look, then pick Paper." Not a preamble.
- **Use the names on screen**, exactly, with `›` between steps, and offer **Show me**, which opens the place and points at the control (the Guide's `show` target), **Do it for me** when the change is safe and undoable (it leaves an Undo, and never pays, sends, deletes or signs in), or **Tell me** for a two-sentence answer with the shortcut. These three are the Guide's button names everywhere, in this order.
- **Short numbered steps** only when there are more than two; never more than five. Longer than that means the feature needs simplifying, so say so in the PR.
- **Never make the person feel slow.** No "simply", no "as mentioned".
- **When Lens can't do it, say so and give the next best thing.** "Lens can't change that one. Windows keeps it in Settings › Personalisation. Open it?"
- **Tours** (a lesson with `tour:`) have 3 to 6 steps; each title six words or fewer, each text one or two short sentences about what the lit area gives you. Buttons are always **Skip tour · Back · Next**, and **Done** on the last step. Tours never start by themselves; offer one once, with a Hint.
- The Guide is part of Lens Magic but works without a model for anything in the docs (the offline index), so its copy never assumes an AI is on.

---

## 8. Lens Browser

Lens Browser follows everything above. The research behind these notes is in [`browser-plan/PLAN.md`](browser-plan/PLAN.md).

- The sidebar is **Lens**, not "the AI panel", in anything except the on/off setting.
- Privacy copy is concrete: what is sent, to whom, when (the setup's `SENDS` table is the model).

### What it is, in one line

**A calm browser that's part of your desktop.** Not "an AI browser", not "agentic", not "your
browsing companion". Lead with calm, speed, tidy tabs and how it fits the desktop. Lens on the page
is one of its moves.

Headlines to reach for: "Your tabs, tidied." · "Ask how to do anything." · "Peek, don't open." ·
"Bring your Arc over." ("Light on your PC" only once the memory numbers are measured) Each one says what the person gets.

### The helper

- In the browser, the helper is **Lens**: "Ask Lens", "Lens grouped your 14 recipe tabs into one",
  "Lens can do this one for you. Undo is right there."
- The Guide is **the Guide**, and its buttons are **Show me**, **Do it for me** and **Tell me** (§7).
- "AI" only on the on/off setting and the model picker ("Which AI should Lens use?").

### Safety, once, where it decides

| Where | Say | Never say |
|---|---|---|
| Approval card | "Book the table at Harbor & Vine? Friday 8:00, 4 people. $25 each if you don't show." [Deny] [Book] | "The agent needs your approval to act." |
| Setup privacy step | "Pages stay on this PC. Nothing is sent until you pick a cloud AI." | "Privacy-first AI that asks before it acts." |
| Ask panel empty state | "Ask about this page, compare your tabs, or hand Lens a task." | "An AI beside the page." |
| Site, headline or lede | Nothing about safety. | "It asks first." |

### Moments

| Moment | Do | Don't |
|---|---|---|
| Page didn't load | "That page didn't load. Try again, or check your Wi-Fi." | "Oops! Something went wrong." |
| Download done | "Saved to Downloads." [Show in folder] | "Your download completed successfully." |
| Tidy plan | "Close 6 tabs you haven't opened since Monday?" [Close them] [Not now] | "AI-powered tab management suggests…" |
| Tidied | "6 tabs tidied." [Bring back] | "Optimised your workspace." |
| Sleeping tab | "Asleep. Wakes where you left it." | "Tab discarded to save memory." |
| Blocking | "Lens blocked 14 trackers on this page." | "Advanced threat protection active." |
| Scam page | "This page is pretending to be Microsoft. Nothing is wrong with your PC." [Close this page] | "Warning: malicious content detected!" |
| Import | "Bring your bookmarks and tabs over from Chrome. Takes a few seconds." | "Seamlessly migrate your data." |
| Guide can't help | "Lens can't change your Wi-Fi. That's in Windows Settings." [Open Windows Settings] | "Sorry, as an AI I can't…" |
| Coming from Arc | "Arc stops on 22 December. Bring your spaces, pinned tabs and folders here." | "The best Arc alternative!" |

### Words

- **Tabs** go to **sleep** and **wake**, they're never "discarded" or "suspended".
- **Peek** (Glance in code) for the link preview. **Side by side** for split view in copy.
- **Spaces** keep separate sign-ins; say "separate sign-ins", not "profiles" or "user-data".
- **Blocked**, not "filtered"; **trackers and ads**, not "requests".
- Never in copy: WebView2, Chromium, renderer, IPC, agent, agentic, copilot, assistant,
  "beside the page", "asks before it acts".

---

## 9. The voice check

Run it on every string you add or change (the `lens-voice` agent runs the same list):

- [ ] Would a non-technical friend understand it out loud, first time?
- [ ] Does it lead with what the person gets, not with how Lens works?
- [ ] Is the helper called **Lens** / **Lens Magic**, never "the AI", "assistant", "agent" or "helper"?
- [ ] Is any safety line on the step where the decision happens, said once, as a fact, and absent from headlines and welcomes?
- [ ] Does it pass the stranger test (§4.2): a part, a number or an action, not a mood?
- [ ] Is it as short as it can be? Headline ≤ 6 words, lede one sentence, button ≤ 3 words.
- [ ] Sentence case, no exclamation marks, no em dashes, no banned or avoid-list words (§4)?
- [ ] Does it claim only what is built and checked?
- [ ] Does the screen pass §6: less up front, real icons, matching material, the real orb, spring open and soft close, no hover ×, one main action?
- [ ] `bun run lint:voice` passes.

---

## 10. How a change is made

The flow every Lens session follows, scaled to the size of the change. It keeps quality up without burning usage.

1. **Read first.** This file, the DESIGN.md sections for the surface, and project memory for the area. For a new surface or a big redesign, also look at how the best products do it (research the real thing: docs, repos, discussions) before drawing anything.
2. **Plan in a sentence or a short doc.** What the person will feel, the one main action, what is hidden behind "More".
3. **Design iterations, not one shot.** Build, screenshot, compare before/after in light and dark, cut what's unnecessary, repeat. Save the comparison images to the project files so Campton can see them.
4. **Copy pass.** Write the words last, against §2 to §5. Run the `lens-voice` agent on the diff and fix what it flags.
5. **Light, targeted testing.** The tests for the logic you touched and `lint:voice`; heavy Windows runs only with the `ready` label (DESIGN.md §9.6). Don't re-run passing suites.
6. **PR** with before/after images and a "Voice check" line saying it passed or what was left and why.

---

## 11. Open questions

- **open:** Does Lens say "I" in chat answers? Proposed: chrome speaks of Lens in the third person ("Lens moved 12 files"); in a chat reply Lens may say "I" ("I found three"). Decide before the Guide's chat ships.
- **open:** "AI panel" in Lens Browser's settings could become "Lens in the sidebar". Needs a settings migration check before renaming.
- **open:** Spelling on the site: the app is British-neutral; the site mostly follows. Confirm Campton is happy with "colour" everywhere.
