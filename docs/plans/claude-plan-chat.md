# Claude on your Claude plan, answering in Lens chat

**Asked (ORION, 2026-12-09):** "claude chat not working in-line inside of lens chat still, it weirdly pastes it into claude and not actually work. make user setup simple and in-line." On the decision card ORION picked **Your Claude plan, via Claude Code** (over an API key, or both).

## What was wrong

Lens chat followed Lens Magic. When Lens Magic used Claude through the Claude app (your Claude plan), every ask opened the Claude app with the question typed, and the chat only said "Opened in Claude… Press Enter there". The "Claude Code" pick did the same with Claude Code. Nothing came back to the chat.

Why it was built that way: Anthropic doesn't let other apps offer Claude sign-in, hold Claude tokens or route requests through a Claude plan. It does let a person sign in to the unmodified Claude Code program with their own plan ([legal and compliance](https://code.claude.com/docs/en/legal-and-compliance)).

## What it does now

- New Claude route `claude_via = "plan"` (`src-tauri/src/ai/providers/claude_plan.rs`). Lens runs the person's own `claude` program in print mode and shows what it writes, as it writes it. Claude Code signs in, talks to Anthropic and counts the usage on the plan. Lens never sees a sign-in or a token.
- Lens chat never opens another app with the question typed. When Lens Magic is on your Claude plan, or the browser's pick is "Claude plan" (saved id `claude-code`, so older picks move over), the chat asks through this route (`brain.ts chatEngine`).
- Setup is one card in the chat's slides (`ChatPage.tsx PlanSetup`): 1. Get Claude Code (`winget install Anthropic.ClaudeCode`, Copy, Other ways), 2. Sign in (opens Claude Code's own `claude auth login` in its own window). Each step ticks itself off (`claude_plan_status` runs `claude auth status`). Then **Use Claude**.

## The one program Lens runs, and its limits

Lens's rule is that it doesn't run programs or touch files for an AI. This route is the one exception, kept small:

- Only `claude.exe` from PATH or Claude Code's own folder (`%USERPROFILE%\.local\bin`), started directly. Never cmd, PowerShell or a shell. An npm `claude.cmd` is refused (it needs cmd.exe); the setup says to install with WinGet instead.
- Fixed arguments: `-p`, stream-json, every tool off (`--tools ""`, `--disallowedTools "*"`), `--strict-mcp-config` (no MCP servers), `--disable-slash-commands`, `--permission-mode dontAsk`, `--max-turns 1`, `--no-session-persistence`. Not `--bare` (bare mode can't use a plan sign-in).
- Nothing from the chat is on the command line: the question goes in on stdin, Lens's instructions in a file Lens writes (`--system-prompt-file`).
- It runs in an empty folder Lens owns (`%LOCALAPPDATA%\LensUI\claude-chat`), so no project's settings, hooks or MCP servers load. The person's own Claude Code user settings still apply.
- No console window. Stop kills it.
- The same Lens Magic privacy setting as any cloud AI: Local only refuses (the chat's setup offers Ask each time), Ask each time asks before a page goes.

So Claude in Lens Browser's chat can only talk. It can't use Lens's tools, files or commands. Page tasks still run through Lens's own gated page actions, with Claude only planning in words.

## A talk that stays open, and that can act (2026-12-24)

Asked with Lens Buddy (`docs/plans/lens-buddy.md`, suggestion 7, and "build everything you suggest"). Only a talk with Lens Buddy uses it, so it is hidden with the Buddy. Lens Browser's chat works as described above: one Claude Code for each answer, and every tool off.

**What was wrong.** Each answer started Claude Code again and sent the whole talk along. And with this brain the Buddy could only talk, while every other AI could do things on the PC.

**One Claude Code for the length of a talk** (`claude_talk.rs`). The same program, in print mode, with `--input-format stream-json`: each thing said goes in as one more line, and it keeps what was said before. It is ended after two and a half quiet minutes, when the talk is cleared or the persona changes, on Stop, on any error, and with Lens. One is kept at a time. If it is gone, the next ask starts another and sends the whole talk, so nothing depends on it being there.

**It uses Lens's tools, and Lens runs every step.** Claude Code can use tools a program on the same PC offers it (MCP). For a talk that may act, Lens offers its own (`claude_tools.rs`), on 127.0.0.1, behind a random key made for that one run:

- Claude Code's own tools stay off (`--tools ""`), only Lens's are allowed (`--allowedTools mcp__lens`, `--permission-mode dontAsk`), and no other MCP server loads (`--strict-mcp-config`).
- **A call that arrives runs nothing.** The steps are read from what Claude Code prints, go through the loop every other AI goes through (`ai::run_request`: the checks, the safety gate, "Needs your OK" with its one-time key, Pause, Stop, Undo, six rounds at most), and the call is only told how its step went. A call for a step that was never planned is refused.
- **Each step waits for its own call.** The person's Claude Code may have rules or hooks of its own. A step they stop, or change on the way, is not run, and its card goes away.
- A card may wait longer than the minute Claude Code gives a local tool by itself. The answer is an event stream with a sign of life every few seconds, and the limit is raised for this run (`MCP_TOOL_TIMEOUT`).
- The address and the key are in a file in Lens's own folder, not on the command line. The file is removed when the talk ends.

**Which Claude answers.** Quick (Haiku), Balanced (Sonnet, a little thought, the suggested one), Careful (Opus), or as set in Claude Code. The names go on the command line from a fixed list.

**What the person sees.** In the Buddy's Voice panel, once Claude Code is there: which Claude answers. Typing a longer sentence or opening the microphone starts Claude Code early, with nothing said to it, so the first answer needs no start-up either.

**Proven, without an account.** The real Claude Code (2.1.357) against a stand-in for Claude on the same PC (`tools/e2e/claude-api.mjs`), through Lens's own code: `cargo test --lib claude_talk -- --ignored --nocapture`. The first word came 0.27 s after the ask with Claude Code already starting, and 0.02 s after it from then on, Claude's own thinking time aside. It calls a Lens tool, waits, and goes on from how the step went. A call that waited 75 seconds still got its answer. The same check runs on Windows in the try-out ([TESTING.md](../TESTING.md)), with the card. **Not proven:** a real plan.

**What else goes with an ask.** Claude Code adds a note of its own to a talk: its working folder (Lens's own, inside the person's Windows profile), the platform and the version of the system. Lens doesn't add to it.

**For ORION, before a release that shows it.** The [legal page](https://code.claude.com/docs/en/legal-and-compliance), read again on 2026-12-24, says that running Claude Code inside a product needs agreeing to Anthropic's Commercial Terms, on two conditions: the program is unmodified with every way to sign in left in, and each person signs in with their own account and is billed for their own use. Lens keeps both. Agreeing to the terms is ORION's to do. This goes for Lens Browser's chat too, which is already out.

## Not done yet

- Not run with a real plan yet. On a real PC: install with WinGet, sign in, ask in Lens chat and in a talk with the Buddy, press Stop mid-answer.
- Lens Magic's own Connect pop-out (Settings › Lens Magic) still offers Claude app / Claude Code / API key; adding "Your Claude plan, answers in Lens" there would make the orb answer in place too.
- In Lens Browser's chat each answer still starts Claude Code fresh (a second or two). It could use the way a talk with Lens Buddy stays open, once that has run on a real plan.
