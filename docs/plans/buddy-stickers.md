# Stickers and moving emoji of your Buddy

> Part of the thirteenth ask in [lens-buddy.md](lens-buddy.md) ("build everything you suggest and plenty more").
> Hidden with the rest of Lens Buddy (`LENS_BUDDY=1`). Study plan, started 2026-12-24.

Your Buddy waves in a chat, with nothing behind it. Copy, paste, and it moves. "Make a sticker of you clapping that says
thanks" does the same.

## What the chats take (read on 2026-12-24)

| Where | Kind of file | Size | At most |
| --- | --- | --- | --- |
| Pasted in a chat (Discord, Slack, Teams, mail) | GIF. The one moving picture that moves in all of them | any | 10 MB and up |
| [Discord sticker](https://support.discord.com/hc/articles/4402687377815) | APNG when it moves ([its blog](https://discord.com/blog/how-to-create-upload-your-own-stickers-on-discord) says a GIF does as well), PNG when it doesn't | exactly 320 × 320 | 512 KB, 60 pictures a second |
| [Discord emoji](https://discord.com/blog/beginners-guide-to-custom-emojis) | GIF, WebP, PNG and others | 128 × 128 is best | 256 KB |
| [Slack emoji](https://slack.com/intl/en-gb/help/articles/206870177-Add-custom-emoji) | GIF, PNG, JPG | square | 128 KB, 50 pictures |
| [Teams emoji](https://support.microsoft.com/en-us/teams/chat/use-custom-emoji-in-microsoft-teams) | GIF, PNG, JPEG | square | 256 KB |

So there are three files to make, and an emoji that keeps to Slack's limits is one that all three take. Left out for
now: Telegram's moving stickers, which are [WebM videos](https://core.telegram.org/stickers) (Chromium's encoder doesn't
keep what is clear in one), and WhatsApp's, which are WebP files. A clip with nothing behind it, for a video editor, waits
for the same thing.

## What you see

1. The panel that makes a clip or a picture has a third kind: **Sticker**. Your Buddies and sharing has a key that opens
   it, and "make a sticker", "make an emoji of you waving" and "make a gif of you dancing" do too.
2. **What it does**, as in a clip. From the waist up where that is what the move is about, so a face can be read at the
   size of a thumbnail.
3. **Where it goes**: A chat, Discord sticker, Emoji. The line under the picture says what comes out, and its size once
   it is made. An emoji shows at 128 and at 32 pixels, the size it has in a line of text.
4. **Edge**: White, Black or None. A sticker is cut out with an edge round it, as the ones on a laptop are.
5. **Words**: On it, cut out with it, in the look's own colour, or On a sign that it holds up
   ([buddy-sign.md](buddy-sign.md)). "that says thanks" fills them in, and picks a move that goes with them where none was
   said: a bow for thanks, a cheer for a birthday.
6. It plays over a dark half and a light half, because a chat can be either.
7. **Copy** puts the file on the clipboard. Paste it in a chat and it moves. **Save** keeps it, for the page where a
   sticker or an emoji is added. Copy comes first for a chat, Save for the other two.
8. Everyone who is kept can be on it, as in a clip.

A clip and a picture get **Copy** as well, and a picture can have **Nothing** behind it.

## How

- **The same take as a clip** (`src/buddy/clip.ts`): worked out picture by picture, ends where it began.
- **How close it is seen** (`measured`): it looks at all the move does first, a dozen small pictures and where the arms
  are in every one, so nothing is ever cut off and nothing is smaller than it has to be.
- **Cutting it out** (`src/buddy/sticker.ts`): how far each pixel is from the figure, an edge up to there, and what the
  edge goes all the way round is filled. Not needing half-clear pixels is also what makes a GIF of it look right. A look
  that can be seen through gets the edge's colour behind it.
- **The files** are written here, without a library: `gif.ts`, `apng.ts`, and the colours for both in `palette.ts`.
  One set of up to 255 colours for all pictures, so nothing flickers.
- **Fitting a limit.** Fifteen pictures from three moments of the move say how large a file comes out with so many
  colours. The best of fourteen ways that fits, from 25 pictures a second in 255 colours down to four in 15, is then drawn
  once. If that one is too large after all, the next one is.
- **Copy** is `buddy_copy_file` (`src-tauri/src/buddy/sticker.rs`): a file of the page's own making goes in Lens's
  temporary folder for a day, and on the clipboard the way Copy in a folder does it.

## Checked

- [x] The files read back by other programs (Pillow, FFmpeg): every picture, its length, what is clear in it. The tests
  read them back pixel for pixel with a reader of their own (`src/__tests__/buddySticker.test.tsx`)
- [x] Each one inside its limit, for every move, a plain look and a busy one: 0.6 to 1.5 MB for a chat at 25 pictures a
  second, 400 to 482 KB for Discord, 71 to 121 KB for an emoji
- [x] The edge: no holes, no crumbs, flat where the figure is cut at the waist
- [x] Nothing cut off: every move with wings, tall hats, balloons and surfboards stays inside the picture
- [x] Pictures of it on a dark and a light chat, in a narrow window and with a contrast theme
- [x] On GitHub's Windows PC (2026-12-24): "make a sticker that says yes" opens the panel with the word on it, and Copy
  leaves a GIF on the clipboard that moves
- [ ] On a real PC: pasted in Discord, Slack and Teams, and added as a sticker and an emoji
