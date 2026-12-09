# Lens Chat looks

Lens Chat can wear its own theme, apart from the desktop. Open a chat and press the palette key at the top right.

**Status: built.** Works today for every chat Lens Chat already has. Checked in screenshots; not yet on a real PC.

## What you can do

- **Pick a theme.** 25 built in, in six families:
  - **Lens**: Obsidian, Graphite
  - **Light**: Alabaster, Paper, Linen, Rose, Sky, Mint
  - **Night**: Midnight, Dusk, Forest, Ocean, Ember, Plum
  - **Colour**: Sunset, Citrus, Lagoon, Grape
  - **Material**: Saddle, Slate, Oak
  - **True looks**: Bevel 95, Terminal, Buddy list, Pager
- **Match my desktop.** One switch: the chat wears whatever theme Lens is wearing.
- **Make it yours.** Simple first: your bubble colour, bubble shape (Round, Soft, Square, No bubbles), spacing, text size, backdrop.
- **More options**, in six groups, 27 in all:
  - **Bubbles**: one colour or a fade into a second, their bubble colour, corner size, solidness, shadow, tail corner, bubble width, yours on the right or everything on the left
  - **Text**: lettering, boldness, line spacing, large emoji on their own, link colour
  - **Backdrop**: Plain, Dots, Lines, Grid, Stripes, Checks, Waves, a fade between two colours, My wallpaper (and how much it is dimmed)
  - **People and times**: faces, names in groups, a colour per person, where times show, sent and read marks, how a new day is marked
  - **Window**: the message box as a card, a pill or a line; the top bar full or bare
  - **Feel**: messages ease in, your one-press reaction, sounds
  - and your own four colours (background, their bubbles, your bubbles, text)
- **Every chat, or just this one.** A chat can wear its own look; one press goes back.
- **Keep and share.** Save a look under Yours. Copy it as text, send it to someone, and they wear it with "Wear a look someone sent".

## Rules the code keeps

- **Always readable.** Whatever colours a theme, a person or a file asks for, text is nudged until it reaches 4.5:1 on what it sits on (`chatTokens` → `readable`). That holds for faded bubbles (the ink is fitted to the faded colour) and gradients (the far end is pulled back until the same ink reads on both ends). Tests check every built-in theme with every bubble shape, three levels of solidness and four gradient ends.
- **Every option is described once.** `LOOK_CONTROLS` lists each option with its title, group, values and labels. The look page, Lens Studio's Lens Chat part and the AI's settings list are all built from it, and a test fails if an option is missing a label or a home.
- **A chat can share its look.** In a chat between people, either person can set a look for the chat that both see (the `look` event in [CHAT_PEOPLE.md](CHAT_PEOPLE.md)), the way Messenger's chat themes work. It is checked on arrival like any look from a file.
- **A look is only a look.** The saved and shared form holds colours and options. No chats, no names, no code. A look from a file is checked field by field (`chatFromPart`); anything wrong falls back.
- **Part of `.lenstheme`.** A theme file may carry an optional `chat` part next to its desktop parts (`src/themes/lenstheme.ts`), so one file can dress the desktop and the chat together. Lens Studio lists it as a part to keep or leave out.
- **The page keeps the window's theme.** Only the conversation wears the look, so the controls never become unreadable while you experiment.

## The parts

| File | What |
|---|---|
| `src/chat/themes/chatThemes.ts` | Themes, options, the look, tokens (`--chat-*`), saving, the `.lenstheme` part |
| `src/chat/themes/ChatLookPanel.tsx` | The page |
| `src/chat/themes/chatLook.css` | How a conversation wears the tokens; the page's own styles |
| `src/chat/LensChat.tsx` | The palette key; `looks` / `onLooks` props |
| `src/coreapps/apps/Messages.tsx` | Keeps looks in `lens.chat.looks.v1` |

Tests: `chatThemes.test.ts`. Screenshots: `node tools/parity/chat/build.mjs && node tools/parity/chat/shoot.mjs` (scenes `look`, `look-paper`, `look-terminal`, `look-colour`).

To add a theme, append one line to `CHAT_THEMES`; the tests check it reads well.

## Not built yet

- **Sounds** are a saved choice with nothing playing yet.
- **My wallpaper** tints the chat so the window shows through; a true wallpaper still behind the chat needs the same pre-blurred still Liquid uses.
- **Times at the side** is a first pass.
- **A picture of your own as the backdrop**, sound playback, a 12 or 24 hour clock choice, and read marks as words.
- **Shared chat looks** are in the model; the control to set one comes with the contacts screens.
- Dropping a `.lenstheme` file on the chat (today: copy and paste the text).
