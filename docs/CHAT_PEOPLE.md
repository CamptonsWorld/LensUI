# Lens Chat with people

Talking to another person from Lens Chat, by Lens ID. The server only ever holds sealed envelopes it can't read.

**Status: the model, the mailbox and the look of it are built. The sealing and the sending are not.** Two Lens PCs cannot message each other yet. What is missing is one Rust piece (MLS, via OpenMLS) that must be built and checked on a real PC. Plan: [plans/lens-chat-people.md](plans/lens-chat-people.md).

## 1. How a message travels

1. Each PC keeps a stock of **key packages** on the server (`PUT /relay/keys`). They are public and single-use.
2. To start a chat, your PC takes one of the other person's key packages and builds a sealed group with them (MLS). Groups of two and groups of two hundred work the same way.
3. Every message, reaction, receipt and edit is an **event** (§4), sealed, and posted to each recipient's mailbox (`POST /relay/send`). The server sees who it is for, how big it is and when. Nothing else.
4. The other PC collects its mail (`GET /relay/mail`), opens it, applies the events and tells the server to forget them (`POST /relay/ack`). Uncollected mail is dropped after 30 days.

## 2. Adding people

Only by something they gave you: their Lens ID card (a file), a link, or a QR code. There is no directory and no search by name, so nobody can be found who didn't hand their ID over.

A first message from someone you haven't accepted is a **message request**. It costs the sender proof of work, it shows without pictures or links, and you choose Accept, Ignore or Block. Blocking is enforced on your PC and at the server, so a blocked ID's envelopes are refused before they are stored.

## 3. Knowing it's really them

Each pair of people has eight **safety words** made from both Lens IDs (`src/chat/people/safety.ts`). Read them to each other once; if they match, nobody is in the middle. The chat shows Verified from then on, and says so plainly if a person's ID ever changes.

## 4. What a chat can do

Every one of these is an event in `src/chat/people/protocol.ts`. The list was built by going through what Messenger and Telegram offer in a chat and giving each a home, or a reason it has none.

| | In the model (tested) |
|---|---|
| **Messages** | Text to 8,000 characters, replies, mentions, pictures, video, files, voice messages, round video notes, GIFs, stickers, a place (and a live place for a set time), a contact's ID card, a wave, dice |
| **After sending** | Edit, delete for everyone, react with any emoji, pin, forward to another chat (says who wrote it) |
| **Sending options** | Send without a sound, send later, a message effect (confetti, hearts, fire, balloons, gift, loud, gentle), mark a picture as a spoiler, view once |
| **Knowing** | Delivered and read ticks, typing |
| **Disappearing** | Off, 1 hour, 1 day, 1 week, 30 days, per chat |
| **The chat itself** | A shared look everyone in the chat sees, a shared one-press reaction, nicknames |
| **Groups** | Up to 200 people, name, what it is about, admins, add and remove, leave; rules for who may post, add people, pin and change things; slow mode; topics inside a big group |
| **Polls** | One choice or many, anonymous, a quiz with one right answer, close a poll |
| **Saved messages** | A chat with yourself for notes and things to keep |

On each PC only (not events, nothing leaves the PC), planned with the contacts screens: pin, archive, mute and mark a chat unread; folders; drafts; search in a chat and jump to a date; chat export; a lock on the app.

**Left out on purpose**

| Messenger or Telegram has | Why Lens Chat doesn't |
|---|---|
| Finding people by phone number, username or "people nearby" | Nobody can be found who didn't hand over their ID. That is the safety model |
| Public channels and broadcast lists | Lens Forum is the public place. Chat stays between people who know each other |
| Bots, mini apps, payments, shops, games platform | Lens's own characters and plugins cover helpers. Money needs its own legal work |
| Stories, notes above the inbox, "active now" for everyone | Presence is shown only to people you chat with |
| Cloud chats the server can read (Telegram's default) | Every chat is sealed; the server holds envelopes it can't open |
| Voice and video calls | Not in the first version. They need media servers |

Events can arrive late, twice or out of order. Applying them is idempotent, and for messages, edits, reactions, receipts and votes it is order-free: the same events in any order give the same conversation. Edits and deletes only count from the person who wrote the message. **Group rules are the exception**: who is an admin, who may post and slow mode depend on the order changes are seen in, and that order comes from the sealing layer (MLS orders group changes), which is not built. Until it is, the tests cover rules applied in order.

`toMessages()` turns a conversation into the same message list Lens Chat already draws for AI characters, so people chats get the existing bubbles, reactions, receipts, voice and threads with no second UI. Not drawn yet: places, contacts, dice, effects, quizzes, topics, view-once covers.

## 5. The parts

| File | What |
|---|---|
| `src/chat/people/protocol.ts` | Events, the reducer, receipts, unread, the outgoing queue |
| `src/chat/people/safety.ts` | Safety words |
| `tools/lens-server/src/relay.mjs` | Key packages, contacts, the mailbox |
| `src/chat/themes/` | Chat looks ([CHAT_THEMES.md](CHAT_THEMES.md)) |

Tests: `chatPeople.test.ts`, the relay part of `lensServer.test.ts`.

## 6. Not built yet

- **Sealing** (MLS in Rust), key storage beside the Lens ID keys, and the send and collect loop.
- **Contacts screens**: add by card, link or QR; message requests; block list; safety words.
- **Files**: sealed uploads need storage on the server.
- **Calls.** Not planned for the first version.
