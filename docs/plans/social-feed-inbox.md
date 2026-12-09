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
| 2 | Beeper link (`src-tauri/src/messages/beeper.rs`, `src/messages/BeeperLink.tsx`): find Beeper, link with a token made in Beeper, chats, unread and recent lines in the inbox, replies behind the approval card | Built with the token route. Not yet tried against a real Beeper. Approving inside Beeper with no token to copy (its OAuth route) and retiring Reddit's API source are still to do |
| 3 | Bluesky sign-in without an app password, Bluesky messages and Mastodon mentions in the inbox; Tumblr, Twitch, Hacker News, Lemmy, Nostr | After wave 2 |
| 4 | Tab readers for X, Instagram, Facebook, Reddit, Threads (`src-tauri/src/browser/feed_reader.js`, `src-tauri/src/feeds/reader.rs`), switched on per site in Settings › Feeds › Read from my own tabs | Built. The selectors are proven only on hand-made pages (`tools/feeds/fixtures`), not on the live sites |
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

## The Beeper link (wave 2)

Beeper Desktop runs a documented API on the PC it is installed on
(developers.beeper.com/desktop-api). The link uses it for people who already keep their messengers
in Beeper; Lens does not install, bundle or sign in to Beeper.

- **One address.** `beeper::BASE` is `http://localhost:23373`, fixed in code. `feeds::execute_local`
  is the only non-https call in Lens: it refuses any address not under that base, follows no
  redirect and uses no proxy. The address is not a setting, so the token can go nowhere else.
- **The person's own token.** Made in Beeper › Settings › Integrations › Approved connections,
  pasted once, tried against Beeper, then sealed in the vault (`beeper:local`). The UI never reads
  it back. Unlink deletes it; it can also be removed in Beeper.
- **Two doors.** `messages_beeper_connect` and `messages_beeper_disconnect` are the only commands
  that change `MessagesSettings.beeper`; a settings save keeps it as it was.
- **Reading.** `GET /v1/chats` about once a minute, only while an inbox is on screen
  (`useBeeperSync`). Archived chats are left out; muted chats count as read. A chat's recent lines
  (`GET /v1/chats/{id}/messages`) are fetched when it is opened and not kept. "Show previews" off
  means no message text is fetched or shown.
- **Sending.** `POST /v1/chats/{id}/messages` only after the approval card (exact text, hold Send),
  through the same one-time approvals as Matrix and Feeds posts.
- **In the setup.** Beeper is one more tile on the channels page (tag: Link Beeper). Its card on the
  inbox page is the same component Settings › Messages shows. A link is real the moment Beeper
  accepts the token, so Skip setup unlinks it if this setup made it.

Unknowns until a real PC with Beeper tries it: whether `/v1/info` answers without a token (the
card treats 401 as "Beeper is open"), the order `/messages` returns lines in (Lens sorts by time),
and each network's name as Beeper spells it (`app_for_network` falls back to a plain Beeper mark).

## The tab reader (wave 4)

What was chosen is narrow, and the code holds to it in four places.

- **Only the tab in front.** `reader::read_front` looks at the Lens Browser's active tab every 20
  seconds, and only while a reader is switched on. It goes on only if that tab's address is https
  on one of the site's own hosts. It never wakes a sleeping tab and never touches a background one.
- **Only reading.** `feed_reader.js` is one expression that lists the posts the page has already
  drawn and hands back text. It is evaluated when needed and leaves nothing in the page: no
  listener, no timer, no injected element. `src/__tests__/feedReader.test.ts` fails if its text
  gains a request, a click, a scroll, a write, storage, navigation or anything that stays behind.
- **Nothing trusted.** `reader::parse_read` treats the reply as hostile: links must be https on
  the site's hosts, text is clipped, at most 40 posts a read, images https only.
- **Nothing kept.** Read posts live in memory under the source `reader:<site>`, at most 300 a site,
  and are gone when Lens closes or the switch goes off. Nothing is sent anywhere.
- **One door.** `feeds_reader_set` is the only command that switches a reader on.
  `feeds_set_settings` keeps `readers` as it was, so no setup, import or settings save can do it.
  The switches sit in Settings › Feeds under "Read from my own tabs", marked Experimental, with
  the risk said in plain words. No setup page offers them.

Sponsored posts are skipped where the page marks them. Private messages are never read from a
page: no messenger has a reader. LinkedIn and TikTok have none.

Check the extractors: `node tools/feeds/reader-check.mjs` (reads each fixture page, then checks the
page is unchanged and no request was made).

## To prove on a real PC

- The setup end to end with a real Bluesky app password and a real Mastodon server.
- Unread badges from signed-in messenger tabs (still unproven from November).
- Side-by-side chips opening each site in Lens Browser.
- The Beeper link against a real Beeper: status, link, chats, lines, one approved reply, unlink.
- Each tab reader on its live site, signed in. Sites change their pages often; Instagram, Facebook
  and Threads are the least certain. A reader that finds nothing reads as an empty source, never
  an error.
