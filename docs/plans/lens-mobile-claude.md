# Lens Mobile: Claude mode

Asked by Campton (Dec 15, 2026): make the Claude app easier to open, and when Lens Mobile sees that Claude is open on the PC, turn the phone into a Claude app of its own (chats, threads, commands), well built.

## What Lens can honestly read

Checked on CAMPTOP against Claude for Windows 19.9903.1 (Store install, `WindowsApps\Claude_…\app\Claude.exe`):

- The window: top-level `Chrome_WidgetWin_1` titled "Claude", owned by Claude.exe. The Claude Code command line also runs as `claude.exe` but from `%APPDATA%\Claude\claude-code\`, and has no window of its own.
- UI Automation: Chromium gives the full tree on the first ask (about 550 elements with a chat open). Named landmarks: `Sidebar`, `Mode` (radio buttons Claude and Code), `Navigation`, `Primary pane`, `Chat messages`, `Thread messages`, `Pane tabs` (Threads, Context). Projects are links named "Name, State" with their own "Toggle sessions for Name" button; recents follow a "Recents" button. Each message is a group "Message N" with its text in Text elements; "Show message actions for You said…" marks yours. The message box is an Edit "Write your prompt to Claude" (the side panel's is "Write your reply to Claude"). Stop, Model: …, Usage: … are named buttons. Question cards are groups named with the question.
- Not read: Claude's files (`%APPDATA%\Claude`, `~\.claude`), its network traffic, or anything it isn't showing.

## How it works

- `src-tauri/src/mobile/claude.rs`: a pure reader (plain tree in, the phone's view out, unit-tested with the shape above) and a Windows half that reads the tree in one cache request and presses elements (Invoke, or Select for the switch and tabs). Element ids are a hash of kind, name and position among same-named ones; Lens looks again before pressing, so a changed screen can't make it press something else.
- `proto.rs` `ClaudeAsk`: watch, open, go, new, stop, press, send. Everything needs the Everything level except asking whether Claude is open and opening it.
- `mod.rs`: every phone hears whether Claude is open and in front; phones in Claude mode get the view about every 1.5 s when it changed, and a fresh one right after they press something.
- Sending: Claude comes to the front, its box gets the keyboard, Lens types the message (line breaks as Shift+Enter) and presses Claude's Send button, or Enter when there isn't one.
- Opening: brings the window forward, or opens `claude://` when it isn't running.

## Not yet

- Permission prompts and Send weren't on screen during the first check; their names are matched by word (Allow, Deny, …) and need a live try.
- A project's other sessions only show once the app shows them.
- The Dock could get the same "Claude is open" awareness (one-tap focus), later.
