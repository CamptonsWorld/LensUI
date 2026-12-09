# Build Lens with your AI

Lens is open source (MIT). If you want it to do something it doesn't, you can ask your own AI to make the change and send it to us. If it's accepted, it ships in the next release with your name on it.

Any coding AI works: Claude Code, Codex, Cursor, Copilot, Gemini, a local model. The rules your AI needs are in this repo, so it learns them the same way ours does.

## Two kinds of change

| | **Share** | **Change Lens** |
|---|---|---|
| What | A look or desk (`.lenstheme`), a Dock style, a chat look, a plugin | A feature, a fix, a setting, anything in `src/` or `src-tauri/`, docs |
| How people get it | At once: as a file, from the gallery, from a friend. Plugins arrive switched off | In the next Lens release |
| Checked by | Lens itself when the file is opened (looks), the plugin sandbox, the gallery's check | Automatic checks, a Claude review, then Campton |
| Send it by | Sharing the file; the gallery opens later | A pull request to [CamptonsWorld/LensUI](https://github.com/CamptonsWorld/LensUI) |

Not sure which it is, or it's a big feature? Open an idea first (**Issues › New › Idea**, or Settings › Help & Feedback in Lens) so nobody builds something that can't be merged.

## The starter prompt

Fork the repo, clone your fork, open it with your AI and paste this:

```text
I want to change Lens (this repo). Before writing any code:
1. Read AGENTS.md, CONTRIBUTING.md, DESIGN.md §1 and §8, docs/VOICE_AND_STYLE.md §2-3, and docs/BUILD_WITH_AI.md.
2. If this is a new feature, write docs/plans/<feature>.md first using the template in CAMPTON_PHILOSOPHY.md §12, and show it to me.
3. Keep the change small and to one purpose. Don't add dependencies unless I agree.
4. Follow AGENTS.md: anything that changes Windows is off by default and has an undo in "Remove all Lens changes"; nothing is sent online; nothing signs in or pays on its own.
5. When done, run `bun run contrib:check` and fix what it reports, then write the PR description from its summary.

What I want: <describe the change in your own words>
```

## Before you send

1. **Try it yourself.** `bun install`, then `bun run tauri dev` on Windows 10 or 11.
2. **Run the check.** `bun run contrib:check` runs the checks for what you touched (sign-off, size, new dependencies, binaries, a plan for features) and prints a summary for your PR.
3. **Screenshots.** Anything you can see: before and after, on a dark and a light theme.
4. **Sign off each commit.** `git commit -s` adds `Signed-off-by: Your Name <email>`. It means you wrote the change or have the right to send it under the MIT licence ([Developer Certificate of Origin](https://developercertificate.org/)). It's your sign-off, not the AI's.
5. **Say which AI helped.** Add `Assisted-by: <tool>` to the commit and fill the line in the PR template. It isn't held against the change; it tells the reviewer what to look at.

## After you send

- The light checks run in a few minutes. First-time contributors' checks start when a maintainer lets them.
- Claude reads the change against `AGENTS.md` and leaves one comment. It's advice; Campton decides.
- You answer questions on the PR. A PR with no reply for 14 days is closed, and you can reopen it any time.
- Campton adds the `ready` label for the full Windows build, then merges.

Sensitive areas (Windows hooks, Lens ID, the updater, workflows, `AGENTS.md`, `PRIVACY.md`) always get Campton's own review, so changes there take longer.

## Credit

When your change merges you're added to [`CONTRIBUTORS.md`](../CONTRIBUTORS.md), and when it ships you're thanked by name in the release notes and in About Lens. Pick the name you want shown: your GitHub handle, your real name or your Lens ID name.

Shared looks and plugins carry their maker inside the file:

```json
{
  "lenstheme": 1,
  "name": "Harbour",
  "by": { "name": "Ada", "url": "https://github.com/ada" },
  "licence": "MIT",
  "madeWith": "Claude Code"
}
```

`by.lensId` (a `did:key:` Lens ID) is read too, ready for signed files. `licence` is one of `MIT`, `Apache-2.0`, `BSD-2-Clause`, `BSD-3-Clause`, `CC0-1.0`, `CC-BY-4.0`, `CC-BY-SA-4.0`; without one, a shared file counts as MIT like the rest of Lens.

## Never send

Personal paths, API keys, `.env` files, logs, `.exe` or other binaries, code copied without its licence, or anything that phones home. See [`CONTRIBUTING.md`](../CONTRIBUTING.md#never-commit).
