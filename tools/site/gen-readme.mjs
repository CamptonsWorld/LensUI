// Writes README.md from tools/site/content/features.mjs and docs/media/clips.json, so the README
// and the website describe the same features with the same clips.
// Usage: node tools/site/gen-readme.mjs
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { FEATURES, TRUST, WORKS_ON, REPO, HERO_CLIP } from "./content/features.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const clips = existsSync(join(root, "docs/media/clips.json")) ? JSON.parse(readFileSync(join(root, "docs/media/clips.json"), "utf8")) : [];
const clip = (id) => clips.find((c) => c.id === id && c.gif);
const SITE = "https://lensdesktop.com/";
const VERSION = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
// Not shown for now, the same as on the website (MOBILE_SECTION in tools/site/pages.mjs).
const HIDDEN = new Set(["mobile"]);

const gif = (id, alt) => (clip(id) ? `<img src="./docs/media/${id}.gif" alt="${alt.replace(/"/g, "&quot;")}" width="860">` : "");
const statusLine = (f) => (f.status === "dev" ? `> **In development** — in [pull request #${f.pr}](${REPO}/pull/${f.pr}), not in a build yet.\n\n` : "");

// readme: false keeps a feature on the website only. readmeClips: how many of its clips the README shows
// (default 1). still: a picture under docs/media/ when the feature has no clip.
const tour = FEATURES.filter((f) => f.readme !== false && !HIDDEN.has(f.id)).map((f) => {
  const gifs = f.clips.map((id) => gif(id, clip(id)?.title ?? f.title)).filter(Boolean).slice(0, f.readmeClips ?? 1);
  const media = gifs.length ? gifs.join("<br>") : f.still ? `<img src="./docs/media/${f.still[0]}" alt="${f.still[1].replace(/"/g, "&quot;")}" width="860">` : "";
  const docs = f.docs.length ? `\nMore: ${f.docs.map((d) => `[${d.split("/").pop()}](./${d})`).join(" · ")}\n` : "";
  const note = f.note ? `\n_${f.note}_\n` : "";
  return `### ${f.title}

${statusLine(f)}${f.lede}

${media ? `<p align="center">${media}</p>\n\n` : ""}${f.bullets.map((b) => `- ${b}`).join("\n")}
${note}${docs}`;
}).join("\n");

const readme = `<!-- The feature tour below is generated from tools/site/content/features.mjs by
     tools/site/gen-readme.mjs. Edit that file, then re-run the script. -->
<div align="center">
  <picture><source srcset="./docs/brand/lens-logo-anim.webp" media="(prefers-reduced-motion: no-preference)"><img src="./docs/brand/lens-logo.svg" alt="Lens logo: a silver lens holding a rainbow nebula" width="112" /></picture>
  <h1>Lens</h1>
  <p><strong>The everything desktop.</strong> An open-source desktop where look, apps and AI finally work as one.</p>
  <p>
    <a href="${REPO}/actions/workflows/build.yml"><img src="${REPO}/actions/workflows/build.yml/badge.svg" alt="build status" /></a>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-09090b?style=flat-square" alt="MIT license" /></a>
  </p>
  <p><a href="${SITE}">Website</a> · <a href="${SITE}#stage">Try it in your browser</a> · <a href="./docs/guide-for-users/README.md">User guide</a> · <a href="./docs/MASTERPLAN.md">Plan</a></p>
</div>

<p align="center"><img src="./docs/media/showcase/desk-default.webp" alt="Lens out of the box: the Top Bar with the Lens orb, Lens Browser's new tab and the Matte Dock over a dusk wallpaper" width="860"></p>

> **Status: beta ${VERSION}, not yet tested on many real machines.** Everything compiles and runs its tests on Windows in CI, and every surface renders in automated screenshot tests, but most features have only been tried on a few PCs. The installers are code-signed through Microsoft's Artifact Signing. Lens is new, so Windows may still show "Windows protected your PC": choose **More info › Run anyway**. Updates are signed too, so Lens checks each one before it installs it. New features are off by default, and apart from the update check (which you can turn off) Lens sends nothing anywhere unless you turn something on: see [PRIVACY.md](./PRIVACY.md). Keep [\`Restore-Windows-Taskbar.bat\`](./Restore-Windows-Taskbar.bat) handy while you try it.
>
> The clips in this README are rendered from the real Lens interface in a headless browser; the Windows side (other apps, the real desktop) is simulated in them. Recordings from real Windows machines will replace them.

## What Lens is

Lens is the everything desktop for Windows 10 and 11: macOS's docks, Linux's theming, a launcher like Raycast and AI that helps wherever you are, rebuilt as one open-source app. That means a dock with real magnification, theme packs that restyle every surface (including other apps' window frames), a launcher that understands plain requests, and **Lens Magic**: helpful AI woven through the whole desktop, with the model you choose (Claude, OpenAI, Gemini, a local model and more), local by default, and free of telemetry. It sits on top of Windows Explorer instead of patching it: features stay off until you turn them on, and every change undoes.

<p align="center"><img src="./docs/media/showcase/settings-dock.webp" alt="Settings, Dock and Bar: four quick looks, then every Dock style as a raised key" width="49%"> <img src="./docs/media/showcase/browser-layout-sidebar.webp" alt="Lens Browser in the Sidebar layout: address, keys and tabs in the pane, the page in a frame" width="49%"></p>

Built with [Tauri 2](https://tauri.app) (Rust and Win32) and React. Try the dock and themes on the [website](${SITE}).

## Feature tour

${tour}
## Trust model

${TRUST.map(([t, d]) => `- **${t}.** ${d}`).join("\n")}

Restore scripts work even when Lens isn't running: [\`Restore-Windows-Taskbar.bat\`](./Restore-Windows-Taskbar.bat), [\`Restore-Windows-Shell.bat\`](./Restore-Windows-Shell.bat) and [\`Uninstall-Lens-UI.bat\`](./Uninstall-Lens-UI.bat). No telemetry and no account.

**Seeing "Hmmm… can't reach this page / localhost refused to connect" windows over your desktop?** A development build of Lens was started without its dev server. Run [\`Fix-My-Desktop.bat\`](./Fix-My-Desktop.bat): it closes Lens, stops it starting at sign-in and brings Explorer back. Then build the standalone version with \`Build-Lens-UI.bat\` and turn on Start with Windows from that copy.

## Works on

| Feature | Windows 10 | Windows 11 |
| :--- | :--- | :--- |
${WORKS_ON.map(([f, w10, w11]) => `| ${f} | ${w10} | ${w11} |`).join("\n")}

Expected support, based on the Windows features each part uses; real-machine testing is ongoing. Linux and macOS: the interface runs and CI compile-checks the Rust on both, but real support needs a platform layer (see the [plan](./docs/MASTERPLAN.md)).

## Install

1. Press **Download for Windows** on the [download page](${SITE}download.html), or take **\`Lens.UI_<version>_x64-setup.exe\`** from the latest [GitHub Release](${REPO}/releases/latest). That one file is all you need on Windows 10 (1809 or newer) or 11: Rust, Bun and Git are only for building Lens from source.
2. Run it. The installer is code-signed, but Lens is new, so Windows SmartScreen may still say "Windows protected your PC": choose **More info › Run anyway**.
3. It installs for your account only (no administrator prompt) and adds Lens to the Start menu. If the Microsoft Edge WebView2 Runtime is missing (rare on Windows 10, built into Windows 11), the installer fetches it.
4. Lens opens a short setup on first launch. Nothing changes until you press **Finish**.

To remove Lens, uninstall it from **Settings › Apps** like any app. The uninstaller first puts back everything Lens changed in Windows (taskbar, desktop icons, start-with-Windows, shell mode, folder icons and the rest of the list in Settings › Remove all Lens changes) and writes what it did to \`%TEMP%\\LensUI-uninstall.log\`. Tick **Delete the application data** to also remove your Lens settings.

The \`.msi\` on the same page is for IT deployment (per-machine, needs admin). It doesn't run the clean-up step, so use **Remove all Lens changes** in Settings before uninstalling it. winget and a portable \`.zip\` come later.

Known issues in the current beta are listed on the [download page](${SITE}download.html#known).

### Build from source

You only need this to change Lens. Requirements:

- Windows 10 (1809 or newer) or Windows 11, 16 GB of RAM recommended (8 GB works with \`-LowMemory\`), about 10 GB free disk space
- [Rust](https://rustup.rs) (stable, MSVC toolchain, 1.80 or newer) and [Bun](https://bun.sh)
- Visual Studio C++ Build Tools with the Windows SDK:
  \`winget install Microsoft.VisualStudio.2022.BuildTools --override "--quiet --wait --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"\`

\`\`\`bat
git clone https://github.com/CamptonsWorld/LensUI
cd LensUI
Build-Lens-UI.bat
\`\`\`

\`Build-Lens-UI.bat\` checks every requirement first and says what to install, builds the installer into \`src-tauri\\target\\release\\bundle\\nsis\`, and keeps the full log in \`build-logs\\\`. If the build fails it names the problem and the fix (missing linker or SDK, out of memory, a running Lens locking the exe, disk space, network). Options: \`-CheckOnly\` (just the check), \`-LowMemory\`, \`-Msi\` (also the .msi), \`-Full\` (exactly the shipping profile; slowest).

The first build compiles about 530 packages and takes 10 to 30 minutes. The last one, \`lens-ui\` itself (\`530/532\`), is one large compile that can be silent for several minutes. That is normal; the build script prints a line every minute while it works.

For development, \`bun install\` then \`bun run tauri dev\`, or double-click \`Launch-Lens-UI.bat\`.

After the first launch, open Settings and press **Run self-test**. If anything looks wrong, send it from Settings › Help & Feedback, or use the [feedback page](${SITE}feedback.html), which also shows what's being fixed. Testers: Settings › Help & Feedback has today's checklist and a one-click report.

## Documentation

- [User guide](./docs/guide-for-users/README.md): short how-tos for every area, generated from Lens's own settings.
- [Website](${SITE}): the real Dock, Lens Browser, Backdrop Lab and every theme, live in your browser. [Features](${SITE}features.html) lists everything on one page, and [Download](${SITE}download.html) has the installer and known issues.
- [Credits](${SITE}credits.html): every open-source project Lens is built on, with its people and licence.
- Reference: [Dock styles](./docs/DOCK_STYLES.md) · [Window styling](./docs/WINDOW_STYLING.md) · [Productivity](./docs/PRODUCTIVITY.md) · [Backdrop Lab](./docs/BACKDROP_LAB.md) · [Pointers](./docs/CURSORS.md) · [AI](./docs/AI.md) · [Command](./docs/COMMAND.md) · [Shelf](./docs/SHELF.md) · [Browser bridge](./docs/BROWSER_BRIDGE.md) · [Transcription](./docs/TRANSCRIPTION.md) · [MCP](./docs/MCP.md) · [Plugins](./docs/PLUGINS.md)
- Project: [Master plan](./docs/MASTERPLAN.md) · [Roadmap](./docs/ROADMAP.md) · [Design system](./DESIGN.md) · [Releasing](./docs/RELEASING.md) · [Tester Hub](./docs/TESTER_HUB.md) · [Media](./docs/media/README.md)

## Build Lens with your AI

Lens is open source, and you can change it with any AI that writes code: Claude Code, Codex, Cursor, Copilot or a local model. Ask it for the feature you want, send the change in, and if it's accepted it ships in the next release with your name on it.

- **Share** a look, a desk, a Dock style or a plugin: it's a file, so people can use it as soon as you share it.
- **Change Lens** itself (a feature, a fix, a setting): send a pull request. It's checked automatically, reviewed, and credited in [CONTRIBUTORS.md](./CONTRIBUTORS.md) and the release notes.

Start with [docs/BUILD_WITH_AI.md](./docs/BUILD_WITH_AI.md): a prompt to paste into your AI, the rules it follows, and how credit works.

## Contributing

Issues and pull requests are welcome. Before opening a pull request:

- Read [AGENTS.md](./AGENTS.md): never touch user files outside \`%APPDATA%\\LensUI\\\` without confirmation, and keep every OS change reversible.
- Run \`bun run build\` and \`bun run test\`, and on Windows \`cargo clippy\` and \`cargo test\` in \`src-tauri\`.
- CI renders every surface in a headless browser and fails on crashes or console errors; look at its screenshots for visual changes.
- Sign off each commit (\`git commit -s\`), say which AI helped, and run \`bun run contrib:check\`.

See [CONTRIBUTING.md](./CONTRIBUTING.md) and [SECURITY.md](./SECURITY.md).

## License

[MIT](./LICENSE). Lens is not affiliated with Microsoft or Anthropic.
`;

writeFileSync(join(root, "README.md"), readme);
console.log(`README.md written (${FEATURES.filter((f) => f.readme !== false && !HIDDEN.has(f.id)).length} feature sections, ${clips.filter((c) => c.gif).length} clips available)`);
