# Lens on X: the playbook and 50 posts

For Campton. Written 2026-12-16 in the thread "Plan Lens marketing on Twitter". Nothing here is posted until you say so, post by post or batch by batch.

**The plan in three lines**

1. Lead with video of the real thing. Lens is something you watch move, so most posts are a 6 to 20 second clip with captions burned in and no link in the post.
2. Talk more than you broadcast. On X a reply counts far more than a like, so the daily job is 2 posts and 20 minutes of replies in the places Windows customisers already gather.
3. Lens Buddy is the launch moment. The full-screen Buddy film is the pinned post the day 0.7.5 ships, and the Buddy becomes a small recurring series after that.

---

## 1. Who we're talking to

| Who | Where they are on X | What makes them stop |
|---|---|---|
| Windows customisers ("ricers") | replies under Windhawk, Rainmeter, Start11, TranslucentTB, Files app and r/desktops-style showcase accounts | a desk that doesn't look like Windows, one click to get it |
| Open-source and privacy people | Linux and FOSS accounts, self-hosting, "de-Google" posts | MIT, no telemetry, no account, local AI |
| Local-AI tinkerers | Ollama, LM Studio, llama.cpp threads | any model, on your PC, wired into the desktop |
| Indie builders and build-in-public | solo founder threads, Tauri, Rust and React dev accounts | one person shipping a whole desktop, with numbers and real screens |
| People who like cute desk things | desktop pets, VTuber-adjacent, cosy setup posts | Lens Buddy |

The stranger test from VOICE_AND_STYLE §4.2 applies to every post: cover the word "Lens"; if the post could be about any app, rewrite it.

## 2. The account

- **Handle.** Decision for you: `@lensdesktop` matches the domain and is the one to try first. Your own account can stay the founder voice and quote the brand account.
- **Name:** Lens. **Bio:** "The everything open-source desktop for Windows 10 and 11. Dock, Top Bar, launcher, browser, themes, and the AI you pick. Free, MIT, no telemetry." (161 characters, the headline word for word as §1 of the voice guide asks.)
- **Link:** lensdesktop.com. **Banner:** the README hero still (`docs/media/showcase/`), Obsidian, no slogan on top.
- **Pinned post:** today the Dock styles clip (post 1). From 0.7.5 day, the full-screen Buddy film (post 21).
- **Premium.** It costs money, and without it a new account's reach is close to nothing; it also allows longer videos and long posts. My recommendation is Premium on the brand account for the launch month, then judge it on the numbers.

## 3. Rules for every post

1. **Real screens only.** Every clip is the real app or the real site recorded, never a drawing of it (the claims register, `docs/claims.md`, applies to posts too). A feature not in a build people can download says "coming in 0.7.5" or waits.
2. **Link in the first reply, not the post.** X shows posts with links to far fewer people. Each post below has its reply written.
3. **0 or 1 hashtag.** Only where people really search one (#Windows11, #opensource). Never three.
4. **Captions burned in, sound optional.** Most people watch muted. Our films already have flat caption text.
5. **Voice.** Plain, specific, short, warm, no exclamation marks, sentence case. Lens is "Lens", the AI is what you picked. Never "AI-powered", "your AI buddy", "copilot", "seamless", "game-changing". The Buddy is a figure with a name you give it, never "an AI friend".
6. **Safety lines once, where they matter.** "No telemetry" is a fact about the person's PC: say it in the privacy posts, not in every post.
7. **Numbers you can check.** 8 Dock styles, 24 finishes, 5 rims, 22 Buddy moves, 16 Buddy looks: all from the code. No speed or memory claims until they're measured.
8. **No bait.** No "RT if", no follow-for-follow, no reply pods, no buying anything. Polls are fine when the answer changes what you build.
9. **Corrections fast.** If a post is wrong, reply with the fix and delete it. A Community Note costs reach for weeks.

## 4. Rhythm

- **2 posts a day**, at about 7:30 AM and 12:30 PM Arizona time (Europe's evening and US morning, then US lunch). Spaced at least 3 hours.
- **The first hour decides reach.** Stay for 20 to 30 minutes after each post and answer every reply. A thread of your own answers under a post is the strongest signal X has.
- **Replies, 20 minutes a day.** About 60% into bigger accounts in the niche (customisation, FOSS, local AI), 30% into accounts your size, 10% to people who replied to you. Add something real: a clip, a tip, a number. Never a link in a reply to someone else's post.
- **Weekly shape.** Mon: show a feature. Tue: make it yours (themes, polls). Wed: build in public (what changed, a real number). Thu: Buddy. Fri: a short "this week in Lens" with a release link. Weekend: one cosy desk post, no ask.
- **Measure in X's own analytics**, once a week: replies, bookmarks, profile visits, link clicks. Outside X: site visits to lensdesktop.com, GitHub stars, release downloads (`gh api repos/CamptonsWorld/LensUI/releases`). Keep a short note per week in this file's folder.

## 5. The 0.7.5 launch arc (Lens Buddy)

Held until 0.7.5 is out with the Buddy switched on and the site's Buddy page live. Dates are relative to release day (R).

| Day | Post | Media |
|---|---|---|
| R-3 | Post 19: a 6 s clip of the Buddy rising in and waving, "Something new for your desk." with the day | `buddy-enter-wave` |
| R-2 | Post 20: the looks clip, ask which look people would pick | `buddy-looks` |
| R | Post 21, pinned: the full film, first reply links to the release, second reply to the Buddy page | `lens-buddy-film-16x9` |
| R (afternoon) | Post 22: how it's made, short build-in-public | a still of the studio |
| R+1 | Post 23: dress-up clip | `buddy-dress-up` |
| R+2 | Post 24: talk clip | `buddy-talk` |
| R+3 to R+10 | Buddy series, one a day, posts 25 to 30 | short clips cut from the film |

Vertical version (`lens-buddy-film-9x16`) goes to the same post as a reply for phone viewers, and to Shorts, Reels and TikTok if you want them later.

## 6. The 50 posts

Each has: the post (under 280 characters), the media, and the first reply. Links: **site** = https://lensdesktop.com, **release** = https://github.com/CamptonsWorld/LensUI/releases/latest, **repo** = https://github.com/CamptonsWorld/LensUI, **Buddy page** = https://lensdesktop.com/buddy.html (once live).

### A. Show it (the desktop)

**1.** Eight Dock styles. Same icons, same physics, one click to switch. This is Lens on Windows 11.
Media: `docs/media/dock-styles.mp4` · Reply: Free and open source, for Windows 10 and 11: site

**2.** Your Dock, 24 finishes. Matte, glass, metal, and a few you wouldn't expect. Pick one in Settings and the Top Bar and menus follow.
Media: `docs/media/dock-tour.mp4` · Reply: site

**3.** Hover a Dock icon and it grows. Search lives in the Dock too: type, and apps come first.
Media: `docs/media/dock-magnify.mp4` then `dock-search.mp4` (two-clip post) · Reply: release

**4.** One right-click menu, the same everywhere in Lens. Standard rows on top, Lens below.
Media: `docs/media/right-click.mp4` · Reply: site

**5.** Clipboard history that stays put, and a command bar right where your pointer is.
Media: `docs/media/command-mini.mp4` and `shelf-packs.mp4` · Reply: release

**6.** Grab part of the screen, blur what's private, copy its text or pin it on top. Lens Snip, one key.
Media: `docs/media/snip.mp4` · Reply: site

**7.** Six pointer families, drawn in your accent colour. Every Windows mouse setting in one page.
Media: `docs/media/pointer-tour.mp4` · Reply: site

**8.** Your wallpaper can move. Backdrop Lab looks play as your desktop and rest on battery saver.
Media: `docs/media/backdrop-lab.webp` + a 10 s recording (to record, list B) · Reply: site

**9.** A music player that matches the rest of your desk. Lens Music.
Media: `docs/media/music.mp4` · Reply: release

**10.** Window frames, focus dimming, hot corners and Alt+drag. All off until you turn them on.
Media: `docs/media/focus-borders.mp4` · Reply: site

### B. Make it yours

**11.** One theme pack restyles the Dock, Top Bar, panels and window frames together. Here's the same desk in four.
Media: `docs/media/themes.mp4` · Reply: site

**12.** Retro week: Bevel 95, Gel Candy, Sky Glass, Phosphor. Which one are you putting on?
Media: `lens-cut-dock-themes-v6.mp4` (project files, commercials) · Poll: Bevel 95 / Gel Candy / Sky Glass / Phosphor · Reply: site

**13.** Your accent colour reaches the Dock, the pointer and the Buddy. Change it once.
Media: a 6 s accent sweep (to record, list B) · Reply: release

**14.** Show us your desk. Lens or not, reply with a screenshot and we'll repost the ones we love, with credit.
Media: your own desk still · Reply: none (this one is for replies). Repost with a quote that names what you like.

**15.** Glass Dock over a moving galaxy. Built from the same parts as everything else in Lens.
Media: `lens-cut-blocks-v6.mp4` first 8 s · Reply: site

**16.** What should the next Dock style be? We're picking from the replies.
Media: `docs/media/dock-styles.gif` · Reply: none

**17.** Lens Apps: free and open-source apps, one click away. Official releases, checked before they install.
Media: still of Lens Apps (to record, list B) · Reply: site. Second reply: credit storytold for ArtCraft and WordCraft.

**18.** Small tools Windows makes awkward, already in Lens: calculator, colour picker, timer, power plans, network, startup apps.
Media: 4-image post from `docs/media/core-*.webp` · Reply: release

### C. Lens Buddy (from 0.7.5)

**19.** Something new for your desk. [Release day].
Media: `buddy-enter-wave.mp4` (6 s) · Reply: none

**20.** Looks to start from: the Lens cloud in glass, chrome, gold, a hologram, one glowing line. Which one is yours?
Media: `buddy-looks.mp4` · Reply: none on R-2; add the Buddy page link on release day

**21. (pin)** This is Lens Buddy. Give it a body, a look and a name. Dress it up, spin it round, talk to it. It shows what Lens is doing while you work. New in Lens 0.7.5, free.
Media: `lens-buddy-film-16x9.mp4` · Reply 1: release · Reply 2: try it in your browser: Buddy page · Reply 3: the 9:16 version

**22.** How the Buddy is made: no 3D files. The head is built from maths when it starts, the body is drawn per pixel, and it all runs in the same window as the rest of Lens.
Media: studio still or the turn clip · Reply: repo

**23.** Cap, crown, headphones, a cape, a wand. Twenty-six things to wear, in five places, and they take their colours from the look.
Media: `buddy-dress-up.mp4` · Reply: Buddy page

**24.** Type to it, or speak. It answers with the AI you pick: Lens's own, Claude, ChatGPT, Gemini, or a model on your PC.
Media: `buddy-talk.mp4` (the sample line, captioned) · Reply: release. Note: once you've recorded a real answer on CAMPTOP, swap that clip in.

**25.** Lens thinking, the Buddy thinking. It looks up while Lens works something out, looks right at you when Lens needs your OK, and smiles when it's done.
Media: `buddy-lens-states.mp4` · Reply: site

**26.** Twenty-two moves, each on a key. D is dance.
Media: `buddy-moves.mp4` · Reply: Buddy page

**27.** It turns all the way round. Drag it.
Media: `buddy-turn.mp4` · Reply: Buddy page

**28.** Name yours. Ours is called Buddy until someone has a better idea.
Media: still of the name field · Reply: none (the replies are the point)

**29.** Save your Buddy as one line of text and send it to a friend. Paste it in and theirs looks like yours.
Media: Share popover still (to record) · Reply: Buddy page

**30.** Motion reduced in Windows? The Buddy holds still and only blinks. Small thing, but it matters to some people.
Media: side by side still · Reply: site

### D. Lens Magic and privacy

**31.** Any model. Your PC. No telemetry, ever.
Media: `lens-cut-blocks-v6.mp4` Lens Magic section · Reply: what that means in plain words: lensdesktop.com privacy page

**32.** Ask about any page in Lens Browser. Get the short version, compare tabs, or hand Lens a task. Bookings and payments wait for you.
Media: `docs/media/browser-agent.mp4` · Reply: site

**33.** "How do I make the Dock smaller?" Lens answers from its own settings, then shows you. Ask Lens.
Media: `docs/media/guide.mp4` · Reply: release

**34.** "Lens, minimise this." Push-to-talk, recognised on your PC. Audio is never saved or sent anywhere.
Media: `docs/media/voice.mp4` · Reply: site

**35.** Run a model on your own PC and Lens uses it: Ollama, LM Studio, any local server. Nothing leaves the PC.
Media: Connect AI still (`brand-kit/.../14-connect-ai.jpg`) · Reply: site

**36.** Your whole PC on your phone: the desktop live, a chat with Lens. Scan a QR code. No app to install.
Media: `lens-cut-vertical-v6.mp4` phone part, or record (list B) · Reply: site

### E. Lens Browser

**37.** A browser that's part of your desktop. Six layouts, split view, spaces, and tabs that sleep.
Media: `docs/media/browser-tour.mp4` · Reply: site

**38.** Drop a tab on a tab and they open side by side.
Media: tab pairs clip (to record) · Reply: release

**39.** YouTube transcript in one click, and the picture keeps playing in a corner when you switch tabs.
Media: `docs/media/youtube-transcript.mp4` · Reply: site

**40.** Your browser, your colours. Pick a layout and a look, then share it as a file.
Media: `docs/media/browser-looks.mp4` · Reply: site

### F. Build in public

**41.** Lens is one person, Campton, and a lot of Claude. Every feature starts as a written plan in the repo before any code. They're all public.
Media: screenshot of `docs/plans/` on GitHub · Reply: repo. (Your call on whether to name Claude, see Decisions.)

**42.** This week in Lens: [3 real changes from the CHANGELOG]. Release notes in the reply.
Media: one clip of the biggest change · Reply: release. Use every Friday.

**43.** A friend ran a from-source build and their PC shut down. Here's what we found and the safety checks every build now passes before it reaches you.
Media: still of `docs/SAFETY_STANDARDS.md` · Reply: link to the doc on GitHub. (Only if you're happy telling this story; it builds trust.)

**44.** No telemetry means we only know Lens is broken if you tell us. There's a Send report key in Settings › Help & Feedback, and it shows you everything before it goes.
Media: `docs/media/tester-hub.mp4` · Reply: site feedback page

**45.** Lens is MIT. Take it apart, fork it, make your own Dock style and send it back.
Media: repo screenshot · Reply: repo

**46.** What's the one thing about Windows you'd change if you could? Building the next Lens from the replies.
Media: none · Reply: none

### G. Short and human

**47.** Windows 10 is out of support. Your PC isn't out of style.
Media: a Windows 10 desk with Lens, before/after still (to record) · Reply: site. (Windows 10 support ended October 2025; still true.)

**48.** Monday desk.
Media: one cosy desk still with a Buddy in the corner · Reply: none

**49.** Free. Open source. No account. That's the whole pricing page.
Media: none, or the site footer still · Reply: site

**50.** Thanks to everyone testing the betas. Every report changes something. Here's what you fixed this month.
Media: a list image of fixed bugs, flat matte · Reply: release

---

## 7. Media

### Made today (cloud, frame by frame, from the real Buddy show)

The Buddy thread built a scripted 66 s show of the real Buddy (`tools/parity/buddy/show.tsx`, branch `claude/project-thread-y6ajlk`). `tools/media/buddy-film.mjs` records it on a fake clock so it plays at a smooth 30 fps even without a graphics card. Files in `/mnt/project-files/marketing-x/`:

| File | What | For |
|---|---|---|
| `lens-buddy-film-16x9.mp4` | the whole 66 s show, 1920×1080, captions on | post 21 (pin), YouTube |
| `lens-buddy-film-9x16.mp4` | the same, 1080×1920 | phones, reply under post 21 |
| `buddy-enter-wave.mp4` | 0 to 5.4 s | post 19 |
| `buddy-looks.mp4` | 5.4 to 13.6 s | post 20 |
| `buddy-dress-up.mp4` | 13.6 to 22.6 s | post 23 |
| `buddy-turn.mp4` | 22.6 to 30 s | post 27 |
| `buddy-talk.mp4` | 30 to 41.4 s | post 24 |
| `buddy-lens-states.mp4` | 41.4 to 52 s | post 25 |
| `buddy-moves.mp4` | 52 to 61.4 s | post 26 |
| `*.gif` | GIF versions of the short clips, 720 px | GitHub README, Discord, anywhere video won't play |

### Already recorded (real product, in the repo)

`docs/media/*.mp4` and `.gif`, all drawn from the real surfaces by `tools/media/showcase.mjs` and `record.mjs` under the GIF standard: dock-styles, dock-tour, dock-magnify, dock-search, right-click, command-mini, shelf-packs, snip, pointer-tour, cursor-effects, music, focus-borders, themes, browser-tour, browser-looks, browser-agent, youtube-transcript, guide, voice, tester-hub, approvals, ai-dock, playground-ink, playground-sand. The commercials in `/mnt/project-files/commercials/` (v6 cuts: blocks, dock-themes, browser, vertical, tour) are ready too.

### To record on CAMPTOP (list B)

Real hardware gives what the cloud can't: a real GPU, real Windows, real sound.

1. **The Buddy talking with a real brain** (Claude plan or local model), 15 s, bust shot. Replaces the sample line in post 24.
2. **Backdrop Lab wallpaper playing behind the Dock**, 10 s.
3. **Accent sweep**: change the accent once, watch Dock, pointer and Buddy follow, 6 s.
4. **Tab pairs** in Lens Browser, 6 s.
5. **Lens Mobile** controlling the PC, phone and screen side by side, 12 s.
6. **Windows 10 before/after**, two stills.
7. **Fresh install to finished desk**, sped up to 20 s. The best single "what is this" clip once the setup is final.

Use the Windows Game Bar (Win+Alt+R) or OBS at 1080p60, then trim with ffmpeg; I can cut and caption anything you drop in `Desktop\LensUI-handoff\marketing-x`.

### Specs for X

MP4, H.264, yuv420p, AAC if there's sound, under 2 minutes 20 seconds without Premium, 1920×1080 or 1080×1920 or 1080×1080. First frame matters: X uses it as the thumbnail, so every clip opens on the Buddy or the desk, never on black.

## 8. Replies we'll need (drafts)

- "Is this a Windows replacement?" → It runs on top of Windows 10 and 11, Explorer stays. Quit Lens and your desktop is as it was.
- "Is it safe? Unsigned?" → It's in beta and not code-signed yet, so Windows SmartScreen asks once. The source is public and every build is checked in CI before it's released (repo link).
- "Does it send my data anywhere?" → No telemetry and no account. The AI only runs if you pick one, and a local model keeps everything on your PC.
- "Mac/Linux?" → Windows first. Mac is planned after 1.0.
- "Is the Buddy an AI?" → It's a figure you dress and name. When you talk to it, the answer comes from whichever AI you picked in Lens, or none.

## 9. Decisions for Campton

1. **Handle**: `@lensdesktop` brand account (recommended), or your own account only.
2. **Premium** on the brand account for the launch month (recommended), or free.
3. **Saying how it's built**: name Claude in build-in-public posts (post 41), or keep it to "one person".
4. **When the Buddy posts start**: hold until 0.7.5 is out (recommended), or tease from today with "coming in 0.7.5".
5. **Who posts**: you post from your phone using this list, or a scheduler. Nothing goes out without your yes either way.
