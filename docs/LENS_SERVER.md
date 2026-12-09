# Lens server

One small server for the two things in Lens that need other people: **Lens Forum** and **Lens Chat with people**. It runs as one Cloudflare Worker with one D1 database in Campton's account. Chosen by Campton on 2026-12-09 over Discourse + Matrix and over local-only.

**Status: built and tested, not live.** No Cloudflare resources, domain or keys exist yet. Going live is a list of steps in [`tools/lens-server/README.md`](../tools/lens-server/README.md), each needing Campton's yes.

## What it knows about a person

| It has | It never has |
|---|---|
| Their Lens ID (a public key), and the name and picture on their ID card | An email, a password, a phone number |
| What they post on the forum | Their IP in the database (Cloudflare sees it in transit; the Worker doesn't store it) |
| Sealed chat envelopes waiting to be collected, for up to 30 days | What a chat message says, or who is in a group |
| Who they accepted or blocked as a contact | Their contact list beyond that |

## Signing in

There are no accounts. A Lens ID signs in by proving it holds its key.

1. `POST /auth/challenge` returns a challenge and the server's own address (`audience`). Nothing is stored: the challenge is sealed with the server's secret and carries its own expiry (5 minutes).
2. The PC signs `{ kind: "lens-sign-in", id, by, aud, challenge, at }` with this device's key (`identity_sign_in` in `src-tauri/src/identity/mod.rs`). That command signs **only** for Lens's own server address, so no web page can use it.
3. `POST /auth/sign-in` with the ID card and the proof. The server checks the card (root key signs each device, device signs the profile), the proof (signed by a device on the card, for this audience, this challenge, within 5 minutes) and returns a session good for 30 days.
4. The app checks the `audience` in step 1 is the server it called, so a look-alike server can't collect proofs.

Sessions travel in the `Authorization` header, never a cookie.

## Trust and limits

New IDs are free to make, so the server assumes a new one may be a spammer until it behaves.

| Level | Who | A day: topics · posts · reactions · message requests |
|---|---|---|
| New | First 24 hours, or fewer than 3 posts | 3 · 15 · 50 · 3 |
| Member | After that | 10 · 120 · 300 · 10 |
| Regular | 20+ posts and 10+ Helpful marks, or any helper | 30 · 400 · 1000 · 25 |

A first message to someone who hasn't accepted you is a **message request** and costs proof of work: 18 bits for a new ID, 14 for a member, 10 for a regular (a few seconds, a blink, nothing). Roles are `member`, `helper`, `mod`, `maker`; makers are named in the `MAKERS` setting and can make anyone a helper or mod.

## The parts

| File | What |
|---|---|
| `tools/lens-server/src/lensid.mjs` | Lens ID checking: did:key, canonical JSON, card and proof verification |
| `tools/lens-server/src/core.mjs` | Sign-in, sessions, trust, rate budgets, proof of work, text cleaning |
| `tools/lens-server/src/forum.mjs` | The forum ([FORUM.md](FORUM.md)) |
| `tools/lens-server/src/relay.mjs` | The blind mailbox ([CHAT_PEOPLE.md](CHAT_PEOPLE.md)) |
| `tools/lens-server/src/worker.mjs` | Routes, CORS for Lens's own windows, errors |
| `tools/lens-server/schema.sql` | 17 tables; the same SQL runs on D1 and on SQLite |
| `tools/lens-server/local.mjs` | The whole server on one PC: `bun tools/lens-server/local.mjs` |
| `src/forum/server.ts` | The app's side: sign in, keep the session, read and write |

Settings (`wrangler.example.toml`): `DB`, `SECRET` (a long random string), `AUDIENCE` (proposed `https://community.lensdesktop.com`), `MAKERS`, `ORIGINS`, and optionally `POW_BITS` (`18,14,10`) to tune message-request difficulty without a new build.

## Tests

`bun test src/__tests__/lensServer.test.ts` runs the real Worker code against in-memory SQLite: sign-in and its refusals (a proof for another server, an old challenge, someone else's card, a forged or expired session), forum rules, moderation, rate budgets, proof of work, the mailbox, blocking and leaving.

## Not built yet

- **Files and pictures.** Posts and messages are text. Pictures need R2 storage and a scan step; that is its own wave.
- **Live push.** The app asks for new mail and notifications when it opens and on a timer. A Durable Object with a WebSocket comes with the chat transport.
- **Fast search.** Today search is a plain `LIKE` over titles and posts; full-text when there is enough to search.
- **Deleting an account from the server** removes mail, keys and contacts (`/relay/leave`). Forum posts stay with the name removed; that rule is a legal question on the open list in the plans.
