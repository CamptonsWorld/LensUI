# Lens privacy policy

_Last changed: 25 December 2026 (unsafe-site check in Lens Browser). Before that: 23 December 2026 (sites and searches you ask for in words), 4 December 2026 (camera gestures: pinch and slide for volume), 30 November 2026 (Lens 0.6: Lens Magic providers, routines and skills; camera gestures and Lens Mobile)._

Lens is a desktop app that runs on your Windows PC. It has no account, no telemetry, no analytics
and no ads, and the people who make it receive nothing from your copy of Lens. This page says what
stays on your PC, every way Lens can use the internet, and how to turn each one off.

## What stays on your PC

Everything Lens keeps is in `%APPDATA%\LensUI` on your PC: settings, Shelf items, notes, snips,
Lens Browser history and bookmarks, search history used for ranking, logs and crash reports. Lens
does not copy any of it anywhere. **Remove all Lens changes** (Settings › Help & Feedback) puts
Windows back, and the uninstaller can delete that folder.

- **Voice:** off by default. Speech is recognised on your PC by whisper.cpp. Audio is kept in
  memory only while it is recognised and is never written to disk or sent anywhere. Lens has no
  cloud speech option.
- **Camera gestures:** off by default. Your hand is recognised on your PC by a model that ships
  with Lens. Video frames are never saved or sent anywhere; only the name of a gesture, how far a
  held pinch has slid (for the volume) and, in the Lens Arcade and Practice, where your hand is
  leave Lens's camera window. None of it is stored.
- **Lens Mobile:** off by default. When you turn it on, Lens answers phones on your home network
  only, with no relay server and no account. Messages between the phone and the PC are encrypted
  with a key from the pairing QR code. Paired phones are kept in `%APPDATA%\LensUI`, encrypted for
  your Windows account.
- **Crash reports and Report a problem:** written on your PC. Lens sends a report only when you
  press Send in Report a problem, and shows you exactly what goes first (with user names, e-mail
  addresses and keys removed). Send needs no account: it goes through `lens-report-relay.lensdesktop.workers.dev` to a
  private issue only Campton can read, with the reply address you typed, if any.
  The relay keeps no copy. You can open a GitHub issue, copy the report or save it instead.
- **Connections from AI apps** (Claude Desktop, Claude Code and other MCP clients) talk to Lens on
  your PC. What they may do is set in Settings › Lens Magic, and changes ask first unless you
  chose otherwise.

## Lens Magic (AI)

Lens Magic, the AI built into Lens, is **off by default**. It doesn't learn from you or build a
profile: each request carries only what you attached to it. When you turn it on you choose where
it runs:

- **On your PC** (the built-in offline engine, or a local model through Ollama, LM Studio or
  llama.cpp): nothing leaves your PC.
- **A cloud AI you set up with your own key** (Claude, OpenAI, Google Gemini, OpenRouter, Groq or
  Mistral): Lens sends the request and the context the Lens pane shows you, and only when your AI
  privacy mode allows it ("Ask each time" asks first). That provider's own privacy policy then
  applies to what it receives. Keys are encrypted on your PC for your Windows user account.
- **Routines and skills** you make in Settings › Lens Magic › Make it yours are kept in
  `%APPDATA%\LensUI\magic.json`. A skill you turn on is added to your requests as instructions, so
  it goes to whichever AI you chose; routines run on your PC. **Reset** deletes the file.

Text from web pages and files is checked for instructions aimed at the AI before it is used, and
anything that would change your PC asks first.

## Every way Lens uses the internet

Apart from the update check (on by default, and you can turn it off), Lens only contacts the
internet for something you turned on or pressed. The full, generated list
of every host in Lens's code is [docs/network.md](docs/network.md); a test fails the build if code
adds a host that isn't listed there. In short:

| What | Host | When | What is sent |
|---|---|---|---|
| Update check | `github.com` | Once a day on "Releases only" (the default for new installs), every hour on the "Every update to main" channel, every 30 minutes for a copy run from its source folder. Off in Settings › Help & Feedback › Updates | Your Lens version (standard request) |
| Downloads you ask for | `github.com`, `objects.githubusercontent.com`, `huggingface.co` | Only after you press Download or Install; files are checked against pinned SHA-256 fingerprints | Nothing beyond the request |
| Lens Apps | `api.github.com`, `raw.githubusercontent.com`, and winget | When you open Lens Apps or install/update an app | Which app |
| Ad and tracker blocking in Lens Browser | `easylist.to` | Weekly while blocking is on (on by default), once you've opened Lens Browser | Nothing beyond the request |
| Unsafe-site check in Lens Browser | Microsoft's SmartScreen service, contacted by Lens Browser's page engine | When you open a page or download a file, while Warn about unsafe sites and downloads is on (on by default) | The address, and details of the file you download |
| Websites you open in Lens Browser | the site, and its icon from the same site | When you open them | What any browser sends |
| Magic Search | `html.duckduckgo.com`, `en.wikipedia.org` | Only when you run a Magic Search | The search text |
| Search suggestions in Lens Browser | the engine you picked: `duckduckgo.com`, `suggestqueries.google.com`, `api.bing.com`, `search.brave.com`, `ac.ecosia.org` or `www.startpage.com` | Only while Search suggestions as you type is on (off by default). Answers, history and site suggestions stay on this PC | What you type in the address bar |
| Synced lyrics | `lrclib.net` | While synced lyrics are on (off by default) | Song title, artist, album, length |
| Artist and album pages in Lens Music | `musicbrainz.org`, `www.wikidata.org`, `commons.wikimedia.org` and `upload.wikimedia.org`, `en.wikipedia.org`, `coverartarchive.org` and `archive.org` | While Fill in artist and album pages is on (off by default): when you open an artist or album page, and for the song that's playing once it has played 20 seconds. Answers are kept on this PC | The artist and album name, and the databases' own ids |
| Spotify | `accounts.spotify.com`, `api.spotify.com` | Only while you've connected Spotify | What Spotify needs to control playback |
| Last.fm | `ws.audioscrobbler.com` | Only while connected (off by default) | What you listen to |
| Feeds you connect | `accounts.google.com`, `oauth2.googleapis.com`, `www.googleapis.com`, `www.youtube.com`, `www.reddit.com`, `oauth.reddit.com`, `bsky.social`, `api.x.com` | Only for accounts and feeds you add | Sign-in tokens; requests for your feed |
| Dashboard X lane | `platform.twitter.com`, `syndication.twitter.com` | Only after you OK it (Magic Dashboard, off by default) | X's own embed request |
| Widgets you approve | `api.open-meteo.com`, `api.coingecko.com`, `api.github.com` | Only for widgets you added; each shows its sites first | The location, coins or repository you typed |
| Lens Forum and Lens Chat with people (hidden until the Lens server is live) | `community.lensdesktop.com` | Only when you open Lens Forum, or chat with a person | Reading: nothing about you. Posting or chatting: your Lens ID (a public key) and the name on it, what you post, and sealed chat envelopes the server can't read. Never an email or a password |
| Calculator currency | `api.frankfurter.app` | Only when you convert a currency | The currency |
| Speed test | `speed.cloudflare.com`, `fsn1-speed.hetzner.com`, `proof.ovh.net` | Only when you run one, to the server you pick | Nothing beyond the download |
| Your AI provider | `api.anthropic.com` (Claude), `api.openai.com` (OpenAI), `generativelanguage.googleapis.com` (Gemini), `openrouter.ai`, `api.groq.com`, `api.mistral.ai`, or the address you set | Only the one you picked, with Lens Magic on, your own key, and a privacy mode that allows it | The request and its context |

Links you click (search engines, web apps in the Messages hub, help pages) open in your browser or
Lens Browser. So do the sites and searches you ask for in words: "search YouTube for cat videos" opens
YouTube with those words in the address. Those sites' own policies apply.

**Lens Remote** (Tester mode preview, off by default) lets a phone on your home network control
music; it stays on your network and stops after 10 minutes without use. **Discord activity**
(off by default) goes through the Discord app on your PC; Lens itself sends nothing.

## Connected accounts

Spotify, Last.fm, YouTube, Reddit, Bluesky, X, Claude Desktop/Code and AI providers connect only when you set
them up, and can be disconnected from the same Settings card. Lens keeps sign-in tokens and keys on your PC,
encrypted for your Windows user account (Windows data protection), and uses them only for the
feature you connected.

## Children

Lens is general-purpose software and doesn't knowingly collect anything from anyone, including
children; it has no way to, since nothing is sent to its makers.

## Your data and questions

All your Lens data is in `%APPDATA%\LensUI`, so you can read, copy or delete it at any time. For a
question about this policy, open an issue at
[github.com/CamptonsWorld/LensUI/issues](https://github.com/CamptonsWorld/LensUI/issues).

## Changes

Changes to this policy are dated at the top and listed in [CHANGELOG.md](CHANGELOG.md).
