# Third-party notices

Lens credits the projects whose ideas or formats it follows here. This includes projects it borrows only ideas or formats from, without bundling their code.

## Obsidian Web Clipper — template syntax

- Project: https://github.com/obsidianmd/obsidian-clipper
- Licence: MIT, Copyright (c) Obsidian
- Used for: the clipper template syntax, `{{variable|filter:"argument"}}`, and the idea of chained variable filters.
- Lens's parser (`src/context/templates/parser.ts`) is its own implementation of that syntax. No code was copied.

The MIT licence permits use with attribution. The full licence text is in the project repository.

## SingleFile — not used

SingleFile (AGPL-3.0) is the best-known page-archiving extension. Lens does not use or vendor it.

"Save page offline" is Lens's own DOM-snapshot approach (`extensions/browser/src/content/snapshot.js`). Lens Browser uses WebView2's built-in MHTML capture.

## YouTube captions

"Get transcript" reads the caption track the YouTube page has already loaded, the same request the player makes when captions are turned on. Nothing is downloaded from third-party services.

## Dictionaries

Lens does not include an offline dictionary. Double-click "Define" uses the user's local model only.

WordNet 3.0 (Princeton) is a redistributable option for a future offline fallback. Its licence permits redistribution with its notice, but its size (about 30 MB) needs a separate decision.

## Simple Icons — website demo only

- Source: <https://github.com/simple-icons/simple-icons> · licence: CC0 1.0 Universal.
- Used: a handful of brand marks (Spotify, Discord, Chrome, Steam, Obsidian, Figma, VSCodium, Firefox,
  GitHub, Notion…) vendored in `tools/site/vendor/simple-icons/`, drawn as brand-colour tiles in the
  website's live dock to illustrate apps a person might pin. Nothing ships in the Lens app.
- The trademarks belong to their owners. Lens is not affiliated with or endorsed by them.
- Windows built-ins (File Explorer, Notepad, Terminal) are shown with original generic stand-ins, not
  Microsoft's artwork. Open-source apps (Krita, Blender, OBS Studio, Ollama, ArtCraft…) use the icon from
  each project's own repository, under that project's licence.

## Cider — learned from, nothing used

Lens Music's Immersive mode, artwork-tinted pages, lyric translation, Discord presence and its
setup/Tweaks pages were inspired by Cider (cider.sh), a community Apple Music client. Its licence
for reuse is unclear, so nothing of it is in Lens: no code, assets or copy. The Lens versions were
built from Cider's public site and observed behaviour (docs/features/music.md › 10). Credit only.

## Discord RPC — protocol only

`src-tauri/src/music/discord.rs` speaks Discord's documented local RPC framing to the Discord app
on the same PC. It is Lens's own code (standard library only); no Discord SDK or library is
bundled or linked.

## Equalizer APO — bridged, not bundled

Lens Music's Equalizer works with Equalizer APO (https://sourceforge.net/projects/equalizerapo/,
GPL-2.0, by Jonas Thedering). It's a separate program you install; Lens never bundles, links or
runs it. Lens writes one marked `Include:` line in its `config.txt` and one preset file beside it,
both removed by Equalizer › Off and Remove all Lens changes. Credit only (COMBINATOR §5, "Bridge").

## QR code encoder

`src/music/qr.ts` is Lens's own encoder, written from the QR Code specification (ISO/IEC 18004).
Its structure follows the widely described algorithm of Project Nayuki's QR Code generator (MIT
License, Copyright (c) Project Nayuki). No file of that project is included. "QR Code" is a
registered trademark of DENSO WAVE INCORPORATED.
## MediaPipe Tasks Vision — bundled (camera gestures)

- Source: <https://github.com/google-ai-edge/mediapipe> (`@mediapipe/tasks-vision` 1.2.3 and the
  Hand Landmarker model `hand_landmarker.task`). Copyright Google LLC.
- Licence: Apache License 2.0 (<https://www.apache.org/licenses/LICENSE-2.0>).
- Use: the JavaScript and WebAssembly runtime and the model are copied into the app at build time by
  `tools/gestures/fetch-model.mjs` (model pinned by SHA-256) and run only on your PC, only while
  camera gestures are on. Unmodified.

## EasyList and EasyPrivacy — filter lists, downloaded at runtime

- Source: <https://easylist.to/> (EasyList, EasyPrivacy). Authors: The EasyList authors.
- Licence: dual-licensed, GNU GPL v3 or Creative Commons Attribution-ShareAlike 3.0 (CC BY-SA 3.0).
- Used for: "Lens blocks ads and trackers" in Lens Browser. Lens downloads the two lists at runtime
  from easylist.to (weekly, through `src-tauri/src/browser/net.rs`), keeps them in
  `%APPDATA%\LensUI\browser\filters\`, and reads them as data. **Lens does not ship, bundle or
  modify the lists**; they stay the EasyList authors' work under their licence.
- The matcher that reads them (`src-tauri/src/browser/blocklist/rules.rs`) is Lens's own MIT code,
  written from the public filter syntax documentation. No code from uBlock Origin, Adblock Plus,
  Brave's `adblock` crate or any other blocker was used.

## Ardia — ideas only (learned from, nothing used)

- Project: Ardia (ardia.dev), a Chromium browser for macOS. Licence: GPL-3.0.
- Lens Browser's split view, Arc/Zen import of colours and splits, link rules, the agent command
  line for the person's own Claude Code / Codex, published benchmarks with their method, and a
  plain list of what the browser sends were **learned from Ardia's public description**. No code,
  assets, text or designs were copied; Lens's versions are its own and MIT-licensed.

## WebGL Fluid Simulation — bundled (Ink wallpaper)

- Project: https://github.com/PavelDoGreat/WebGL-Fluid-Simulation (via https://github.com/cloydlau/webgl-fluid)
- Licence: MIT, Copyright (c) 2017 Pavel Dobryakov, Copyright (c) 2020-present Cloyd Lau
- Used for: the Ink interactive wallpaper, ported in `src/playground/wonders/community/fluid.ts` (full notice in its header). Details in [licenses/wallpapers.md](licenses/wallpapers.md).

## Paper Shaders — bundled (six interactive wallpapers)

- Project: https://github.com/paper-design/shaders
- Licence: Apache License 2.0, Copyright 2026 Paper
- Used for: Mesh Gradient, Liquid Metal, Gem Smoke, Smoke Ring, God Rays and Warp. Shader files vendored unchanged in `src/playground/wonders/community/paper/vendor/` with their LICENSE and NOTICE. Details in [licenses/wallpapers.md](licenses/wallpapers.md).

## TribeCode's website designer — vendored (Site studio)

- Project: https://github.com/CamptonsWorld/TribeCode
- Licence: MIT, Copyright (c) 2026 CamptonsWorld and TribeCode contributors (same owner as Lens).
- Used for: Lens Browser's Site studio (`docs/plans/site-studio.md`). TribeCode's designer, its model,
  templates, fonts and moving backgrounds are copied unchanged into `public/site-studio/` by
  `tools/site-studio/vendor.mjs`; each copied script and style sheet starts with a header naming its
  source, and `LICENSE-TribeCode.txt` and `NOTICE-TribeCode.txt` sit beside them. Lens's own files
  there are `index.html`, `lens-shim.js`, `lens-boot.js` and `lens-studio.css`.

TribeCode's NOTICE credits, which travel with it:

- **OpenPage** (https://github.com/buildingopen/openpage), MIT, by buildingopen: the designer follows
  OpenPage's model (one JSON site config, blocks with variants, theme presets, inline editing, export).
  Reimplemented in plain JavaScript; no OpenPage code is included.
- **ThreeUI Community** (https://github.com/MengTo/threeui), MIT, Copyright (c) 2026 Meng To: ten of the
  moving backgrounds in `sitefx/fx.js` and `sitefx/fx3d.js` are ports of its components. Licence text:
  `public/site-studio/sitefx/LICENSE-threeui.txt`, copied into every site that uses one.
- **Three.js** r149 (https://threejs.org), MIT, Copyright (c) 2010-2023 three.js authors:
  `sitefx/three.min.js`, unmodified, loaded only by a site with a 3D background. Licence text:
  `public/site-studio/sitefx/LICENSE-three.txt`.
- **Lucide** (https://lucide.dev), ISC, Copyright (c) Lucide Icons and Contributors (portions MIT,
  Cole Bemis, from Feather): the icons sites can use, inside `sitecfg.js`.
- **Open Color** (https://github.com/yeun/open-color), MIT, Copyright (c) 2016 heeyeun: the main-colour
  swatches in the Style panel.
- **Templates**: the 25 templates offered are original to TribeCode (MIT). The converted Start Bootstrap
  (MIT), Tailwind Toolbox (MIT) and HTML5 UP (CC BY 3.0) templates TribeCode keeps for its older designs
  are not copied into Lens.
- **Fonts** in `public/site-studio/assets/site-fonts/`: SIL Open Font License 1.1, each with its licence
  file alongside (Anton, Bricolage Grotesque, DM Serif Display, Fraunces, Instrument Serif, Inter,
  JetBrains Mono, Outfit, Silkscreen, Space Grotesk), from Fontsource.
