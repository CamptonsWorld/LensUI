# Lens Forum

The Lens community, inside Lens. Boards on the left, topics in the middle, what's waiting for you on the right. Reading needs no account. Posting signs you in with your Lens ID: no email, no password.

**Status: built, hidden.** The app is in every build but only shows with `LENS_COMMUNITY=1`, because the server it talks to is not live ([LENS_SERVER.md](LENS_SERVER.md)). Not yet run on a real PC. Plan and release gate: [plans/lens-forum.md](plans/lens-forum.md).

## What it does

| | |
|---|---|
| **Boards** | Announcements (makers post, everyone replies), Help and Lens Browser (question boards with an answer), Show your desk, Themes and looks, Plugins and apps, Ideas, Lounge |
| **Views** | Home, Following, Unanswered, Saved; sort by Latest, Top or New; search; tags |
| **Topics** | A title, a post, up to four tags, an optional poll. Pinned and closed by moderators |
| **Replies** | Reply to the topic or to one post (one level of nesting, so threads stay readable). Quote a selection |
| **Answers** | On question boards the asker or a helper marks the reply that answered it; it shows at the top and the topic reads Answered |
| **Reactions** | Words, not a wall of emoji: Helpful, Thanks, Same here. Helpful counts toward trust |
| **Polls** | One per topic, one vote each, change it until it closes |
| **Following** | Per topic: Every reply, Replies to me, Nothing. Replies, mentions, answers and moderator notes arrive under "Waiting for you" |
| **Saved and drafts** | Save a topic for later. Anything half-written is kept on this PC until posted |
| **Writing** | `**bold**`, `*italic*`, `~~struck~~`, `` `code` ``, code blocks, `> quotes`, lists, headings, links, `@mentions`. No HTML, no remote images, links open in Lens Browser |
| **Edits** | Edit your own post; an edited post says so and keeps its history for moderators |
| **Safety** | Report any post (only moderators see who reported). Three reports hide a post until a moderator looks. Mute a person. Moderators can hide, close, pin and move topics, hide posts, and time a person out |
| **Faces** | Everyone's Lens ID picture (a colour or a small photo) beside their topics and posts; press your own name to change yours ([LENS_ID.md](LENS_ID.md)) |
| **Links** | `lens://forum/topic/<n>` from Copy link |

## How it looks

Lens's own rules ([DESIGN.md](../DESIGN.md)): obsidian monochrome, the accent only on what is on or picked, raised keys for actions and recessed fields for typing, labels over icons. One action per screen is heavy (New topic, Reply, Post topic). The composer is Simple first; tags and a poll are behind "More options".

Screenshots of every scene in dark and light: `node tools/parity/forum/build.mjs && node tools/parity/forum/shoot.mjs`. The rig runs the real server code with sample people, so the screens are checked against real answers, not mock data.

## The parts

| File | What |
|---|---|
| `src/coreapps/apps/Forum.tsx` | The window: Lens ID status, the signer, drafts |
| `src/identity/LensIdSetup.tsx` | Lens ID setup: what it is, name, picture, your card |
| `src/forum/LensForum.tsx`, `forum.css` | The screens: home, a topic, poll, composer, report |
| `src/forum/model.ts` | Types, labels, the API, nesting, the timeline, drafts |
| `src/forum/markup.ts`, `PostText.tsx` | The safe text format: parsed to a tree, never to HTML |
| `src/forum/server.ts` | Talking to the server |
| `tools/lens-server/src/forum.mjs` | The server side |

Tests: `forumModel.test.ts` (markup safety, nesting, drafts), `lensServer.test.ts` (rules and moderation).

## On the website

The site's Forum page (`forum.html`) shows this same window. It is off the site for now (2026-12-10): it is built, and listed in the header with Chat, only when the site is built with `LENS_SITE_COMMUNITY=1`. While the forum is closed it is a preview on sample topics that calls no server. Once the server is live and the site is built with its address, it is the real forum: reading needs nothing, posting uses a Lens ID kept in the browser ([LENS_ID.md](LENS_ID.md#on-the-website)). `forum.html#topic/<n>` opens a topic.

## Not built yet

Pictures in posts (profile pictures are in), member profile pages, a moderator screen in the app (the server has the routes; today they are called by hand), full-text search, notifications on the Bar, and opening `lens://forum/...` links from outside the app.
