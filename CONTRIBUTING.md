# Contributing to Lens

Thank you for helping build **Lens**, the everything desktop for Windows 10 and 11: one calm, themeable desktop (Dock, Top Bar, launcher, Settings, Lens Browser, Lens Magic and more) that runs on top of Explorer, reversible to the last change. Lens is MIT licensed and made by Campton.

## Before you start

Read these, in this order. They are short where it matters and they decide every review:

1. [`docs/brain/IDENTITY.md`](docs/brain/IDENTITY.md): what Lens stands for and the promises it keeps.
2. [`DESIGN.md`](DESIGN.md) §1: the principles. §8 is the check before you open a PR.
3. [`docs/VOICE_AND_STYLE.md`](docs/VOICE_AND_STYLE.md) §2, §3 and §6: how Lens sounds.
4. [`AGENTS.md`](AGENTS.md): the safety contract (also binding on code that automates Windows).
5. [`docs/brain/DOCS.md`](docs/brain/DOCS.md): the map of every other doc.

## Development setup

### Prerequisites

- **Windows 10 (1809 or newer) or Windows 11**, x64. Window frame colours, rounded corners and some materials need Windows 11.
- **Rust** stable with the MSVC toolchain (`rustup`).
- **Bun** ([bun.sh](https://bun.sh)), or Node.js 20+ for the tools.
- **WebView2 Runtime** (included in Windows 11 and current Windows 10).

### Run it

```bash
bun install
bun run tauri dev
```

### Check your change

Run what your change touches, not everything (DESIGN §9.6):

```bash
bun run build                                       # TypeScript + Vite
bun test src/__tests__/<area>                       # the tests for your area
cargo check --manifest-path src-tauri/Cargo.toml    # Rust
bun run lint:voice                                  # words people read
bun run lint:motion                                 # motion tokens
```

After touching IPC commands or settings, regenerate the generated files: `bun run gen:types` and `node tools/guide/build-index.mjs`. They conflict on merge; take either side and regenerate.

## How a change is made

1. **New feature?** Write its study plan first: `docs/plans/<feature>.md` ([template](CAMPTON_PHILOSOPHY.md#12-the-study-plan-rule)).
2. **Settings:** the essentials go in Simple as visual cards; everything else sits under **More options** on the same page ([DESIGN §4.3](DESIGN.md#43-simple-and-advanced)).
3. **Anything that changes Windows** is off by default and adds its undo to **Remove all Lens changes** in the same PR.
4. **Anything a person can hide** stays hidden and keeps a way back ([DESIGN P12](DESIGN.md#1-principles)).
5. **Screens:** attach before and after screenshots, on a dark and a light theme.
6. **Words:** run the `lens-voice` agent (`.claude/agents/lens-voice.md`) and say "Voice check: pass" in the PR body.
7. **Docs:** update the living doc that owns the rule, the feature's doc, and `LENS_FOR_AGENTS.md` if what Lens can do changed.
8. Heavy Windows CI runs once, when the PR gets the `ready` label.

## Themes, Dock styles and packs

- Follow [`DESIGN.md`](DESIGN.md) §2 and §3: tokens not raw values, full-colour app icons, flush flow-outs, readable type on every material.
- A theme changes colour and material, never layout. Layouts are their own choice ([`docs/DESKTOP_LAYOUTS.md`](docs/DESKTOP_LAYOUTS.md)); materials such as Liquid Glass are specified in [`docs/LIQUID_GLASS.md`](docs/LIQUID_GLASS.md).
- The pack format and the parity checklist are in [`docs/THEMES_ROADMAP.md`](docs/THEMES_ROADMAP.md).

## Never commit

Personal paths, API keys, `.env` files, logs, third-party `.exe` installers, or code copied without its licence (credit it in [`docs/THIRD_PARTY_NOTICES.md`](docs/THIRD_PARTY_NOTICES.md)).

## Reporting bugs and security issues

Bugs: **Settings › Help & Feedback › Report a problem** in Lens, or a GitHub issue. Security issues: see [`SECURITY.md`](SECURITY.md); please don't post exploit details in public.
