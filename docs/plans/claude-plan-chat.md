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

So Claude here can only talk. It can't use Lens's tools, files or commands. Page tasks still run through Lens's own gated page actions, with Claude only planning in words.

## Not done yet

- Not run on Windows yet. Try on CAMPTOP: install with WinGet, sign in, ask in Lens chat, press Stop mid-answer.
- Lens Magic's own Connect pop-out (Settings › Lens Magic) still offers Claude app / Claude Code / API key; adding "Your Claude plan, answers in Lens" there would make the orb answer in place too.
- Each answer starts Claude Code fresh (a second or two). A long-lived Claude Code with `--input-format stream-json` would answer faster.
