# One feed, one inbox (plan)

_Started 2026-12-08. Builds on [FEEDS.md](../FEEDS.md), [MESSAGES.md](../MESSAGES.md) and
[FEEDS_RESEARCH.md](../FEEDS_RESEARCH.md). Setup follows [SETUP_PATTERN.md](../SETUP_PATTERN.md)._

## The ask

Campton, 2026-12-08: one feed and one inbox across every social channel a person uses, with clever
routes where a service's API doesn't suit, and a setup as clean as Lens's other setups.

## Where it stood

Lens Feeds and Lens Messages were built in November and work for the open networks: RSS, YouTube
channel feeds, Bluesky, Mastodon, GitHub, X with a person's own paid key, Matrix, and unread badges
for twelve messengers that open as web apps. Three things were missing:

1. **No setup.** Sources were added on a card under Settings › Focus & Notifications.
2. **No closed networks in the feed.** Instagram, Facebook, TikTok, LinkedIn and the home feeds of
   X and Threads have no API a personal app may use. Reddit stopped serving RSS on 13 November 2026
   and ends its public API in March 2027.
3. **Counts, not messages.** Only Matrix rows carry text and replies.

## The route ladder

Every channel is reached by one route, and says which on its tile, in setup and in Settings. The
list lives in `src/feeds/channels.ts`.

| Rung | Route | What Lens sees | Risk to the account |
|---|---|---|---|
| 1 | **Open or official.** RSS, the fediverse, an official API with the person's own sign-in | Posts, and posting where the API allows | None |
| 2 | **Side by side.** The service's own site in a Lens Browser tab | The unread count in the tab's title. Nothing inside the page | None |
| 3 | **Beeper link.** Beeper Desktop's local API on the same PC | Chats, messages, unread counts, replies with approval | None added by Lens; Beeper's own connections are unofficial |
| 4 | **Read from my own tab.** Lens reads the posts a signed-in page already drew, in a tab the person opened | Posts from the home feed, as the site shows them | Low for the account, but against most sites' terms |
| 5 | **Unofficial client.** Private endpoints with the person's session | Everything | High. Not built, for any channel |

### Decided

- **2026-12-08, Campton:** rung 4 goes ahead in its passive form only, opt in. Lens reads a tab the
  person opened and signed in to. It never scrolls, reloads, clicks or posts by itself, keeps what
  it read on the PC, is off by default, and is one switch per site in Settings (never a setup
  page), marked Experimental. A reader that refreshes by itself was offered and not chosen.
- X, Instagram, Facebook, Reddit and Threads home get readers. LinkedIn and TikTok stay side by
  side: LinkedIn reacts hardest to outside tools, and a video feed does not read well as a list.

### Open

- Whether Lens says anything about Beeper's own risk beyond one line on the connect card.
- A native Telegram client (TDLib). Allowed by Telegram; waits until someone asks for Telegram
  without Beeper.

## Waves

| Wave | What | State |
|---|---|---|
| 1 | Channel list (`src/feeds/channels.ts`); Feeds & Messages setup (`src/setup/feature/SocialFlow.tsx`, `socialSetup.ts`); side-by-side chips and a setup button in the Feeds column; Threads accounts that arrive through Mastodon wear the Threads mark | Built. Not yet run in a real Lens window |
| 2 | Beeper link: find Beeper, approve inside Beeper, chats and unread in the inbox, replies behind the approval card. Reddit's API source retired with a plain note | Next |
| 3 | Bluesky sign-in without an app password, Bluesky messages and Mastodon mentions in the inbox; Tumblr, Twitch, Hacker News, Lemmy, Nostr | After wave 2 |
| 4 | Tab readers for X, Instagram, Facebook, Reddit, Threads: one small extractor per site with tests against saved pages, switched on per site in Settings | Decided, not built |
| Later | Google and Microsoft sign-ins (YouTube subscriptions, mail); Telegram native client; a signed package so the Windows notification mirror works | Not scheduled |

## The setup (wave 1)

A third flow, `social`, in the feature setup window. Six pages: One feed, one inbox · Pick your
channels · Connect your feed · Connect your inbox · Keep it calm · Done.

- **Nothing starts ticked.** Every channel reaches the network, so none earns Recommended. Quiet
  hours do (inside Lens, one switch to undo) and start on.
- **Drafts.** A sign-in is real the moment it succeeds, so each source the setup adds is switched
  off at once and held. Finish switches the drafts on; Skip setup removes them and their sealed
  sign-ins. Matrix is put back as it was.
- **Show, then ask.** A connect card that succeeds shows the newest post it fetched.
- **Receipt.** The Done page lists what Finish will switch on and nothing else. With nothing
  picked, Finish closes the setup and changes nothing.
- **Ways in.** Lens setup's Choose page (tag: Its own setup), the Feeds column's empty state
  ("Set up your feed"), and `open_feature_setup` with `social`.

Shots: `node tools/parity/build.mjs && node tools/parity/featuresetup/shoot.mjs`.

## To prove on a real PC

- The setup end to end with a real Bluesky app password and a real Mastodon server.
- Unread badges from signed-in messenger tabs (still unproven from November).
- Side-by-side chips opening each site in Lens Browser.
