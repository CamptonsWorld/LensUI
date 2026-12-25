# Lens ID: setup, name and picture

A Lens ID is the account for everything in Lens that involves other people: Lens Forum today, Lens Chat with people next. This page covers the parts a person sees. The key handling is in `src-tauri/src/identity/` and its plan is [plans/lens-accounts.md](plans/lens-accounts.md).

**Status: the setup sheet and pictures are built and shown in Lens Forum. Not yet run on a real PC** (the identity core has never been run outside its tests).

## Setup

One sheet (`src/identity/LensIdSetup.tsx`), opened by any window that needs an ID. Lens Forum opens it when you press "Make a Lens ID" or try to post.

1. **What it is**, in three lines: no email and no password; people see your name and picture and nothing else; making it sends nothing online.
2. **Your name and picture.** A colour behind your initials, or a picture from a file.
3. **Make my Lens ID.** Nothing exists until this press. "Not now" leaves no trace.
4. **This is you.** Your card with your face, name and short ID, what to know (it lives on this PC; the ID card is safe to share; moving to a new PC comes later), and **Save my ID card**.

Press your own name at the bottom left of the forum to open the same sheet later and change your name or picture, or save the card again. If the keys can't be opened from this Windows account the sheet says so plainly, and reading still works.

## Pictures

| | |
|---|---|
| **What it can be** | One of ten colours behind your initials, or a photo |
| **How a photo is made** | The centre square of the file you pick, redrawn at 96 px as a JPEG of at most about 24 KB. Redrawing also drops any location or camera details in the file |
| **Where it lives** | In your signed profile (`picture`), so it travels with your ID card to the forum, to chats and to a new PC. No upload step and no picture server |
| **Who checks it** | The app (`src/identity/picture.ts` `cleanPicture`) and the server (`cardPicture`) with the same rules, and a test that they agree. Bitmaps only: never an SVG, never a link |
| **No picture** | Initials on a colour picked from the name, the same every time |
| **Moderation** | Reporting a post covers its author's picture. A moderator can hide a member's picture; their initials show instead |

## On the website

The site's Forum page is the same forum as the app. A browser has no Lens to ask, so posting there uses a Lens ID made in the browser (`tools/site/live/webid.ts`):

- The same card and the same sign-in proof as a PC makes, checked by the same server code.
- The keys are made non-extractable: the page can ask the browser to sign with them, and can never read them. They are kept in the browser's own storage for the Lens site.
- Clearing the site's data removes the ID for good. There is no recovery, and the setup sheet says so.
- It is a separate ID from the one Lens keeps on a PC. Adding a browser to a PC's ID as one more device is not built.

**Status: built, checked in a browser against a Lens server on one machine. Not live.**

## The parts

| File | What |
|---|---|
| `src/identity/LensIdSetup.tsx`, `lensId.css` | The sheet, and `IdFace` |
| `src/identity/picture.ts` | The picture format, the colours, making a photo small |
| `src/forum/LensForum.tsx` `Face` | Faces on topics and posts |
| `tools/lens-server/src/lensid.mjs` `cardPicture` | The server's check; stored in `members.picture` |

Tests: `lensIdPicture.test.ts`, and the picture case in `lensServer.test.ts`. Screenshots: forum rig scenes `id-new` and `id-edit`.

## Not built yet

- **Moving your ID to another PC**, and a recovery sheet. Until then the ID lives and dies with this Windows account.
- **An Account page in Settings**: the same sheet should open from Settings, with your devices listed.
- **Pictures in Lens Chat** for people (the chat already draws photos and initials; it needs the contacts work first).
- **A pet as your face**, once Pets are out of hiding.
