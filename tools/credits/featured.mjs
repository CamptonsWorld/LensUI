// The hand-picked part of Lens's open source credits: the projects a person would recognise, what
// each one does in Lens in plain words, and the data, fonts and ideas a lock file can't see.
// tools/credits/gen.mjs joins this with every crate and package from Cargo.lock and bun.lock and
// writes src/credits/credits.json, which the site's Credits page and Settings › About both read.
//
// Rules (docs/plans/credits.md):
// - Only what is true on this branch. An entry with `present` is left out until that path exists,
//   so a feature that hasn't landed is never credited as shipping.
// - `crates` / `npm` tie an entry to real packages: gen.mjs takes the version and licence from the
//   lock files and fails if none of them is in the build, so an entry can't outlive its code.
// - `line` says what it does in Lens, in Lens's voice (docs/VOICE_AND_STYLE.md): short, plain.
// - Learned-from projects are credited even though none of their code is in Lens.
// - `buddy`: about Lens Buddy only, so it shows where Lens Buddy does (src/credits/model.ts `shownCredits`).

/** @typedef {"foundation" | "inside" | "data" | "fonts" | "ideas"} Tier */

export const TIERS = [
  ["foundation", "The foundation", "What Lens is built on, under every window."],
  ["inside", "Inside Lens", "Code, models and icons that ship in the app."],
  ["data", "Open data", "Where the music pages, lyrics, weather and maps come from."],
  ["fonts", "Type", "The open fonts sites made in Site studio can use."],
  ["ideas", "Learned from", "Projects whose ideas shaped Lens. None of their code is in it."],
];

/**
 * @type {{ id: string, name: string, by: string, url: string, repo?: string, licence?: string,
 *   tier: Tier, line: string, crates?: string[], npm?: string[], present?: string, buddy?: true }[]}
 */
export const FEATURED = [
  // ---- the foundation ------------------------------------------------------------------------
  { id: "rust", name: "Rust", by: "The Rust Project", url: "https://www.rust-lang.org", repo: "rust-lang/rust", licence: "MIT OR Apache-2.0", tier: "foundation", line: "The language of everything Lens does on Windows: the Dock, the window rules, the safety net." },
  { id: "tauri", name: "Tauri", by: "The Tauri Programme", url: "https://tauri.app", repo: "tauri-apps/tauri", tier: "foundation", line: "Turns Lens's web front into a small, fast Windows app.", crates: ["tauri", "tauri-plugin-global-shortcut", "tauri-plugin-updater"], npm: ["@tauri-apps/api"] },
  { id: "react", name: "React", by: "Meta and the React community", url: "https://react.dev", repo: "facebook/react", tier: "foundation", line: "Draws every panel, card and button you see.", npm: ["react", "react-dom"] },
  { id: "windows-rs", name: "Rust for Windows", by: "Microsoft", url: "https://github.com/microsoft/windows-rs", repo: "microsoft/windows-rs", tier: "foundation", line: "How Lens talks to Windows itself: windows, sound, notifications, the clipboard.", crates: ["windows", "windows-core", "webview2-com"] },
  { id: "tokio", name: "Tokio", by: "The Tokio project", url: "https://tokio.rs", repo: "tokio-rs/tokio", tier: "foundation", line: "Keeps slow work off the screen, so Lens never freezes while it waits.", crates: ["tokio"] },
  { id: "serde", name: "Serde", by: "David Tolnay and contributors", url: "https://serde.rs", repo: "serde-rs/serde", tier: "foundation", line: "Reads and writes every setting, theme and look you save.", crates: ["serde", "serde_json"] },
  { id: "rustls", name: "rustls and ring", by: "The rustls project, Brian Smith", url: "https://github.com/rustls/rustls", repo: "rustls/rustls", tier: "foundation", line: "The encryption behind every secure connection and the sealed link to your phone.", crates: ["rustls", "ring"] },
  { id: "reqwest", name: "reqwest", by: "Sean McArthur and contributors", url: "https://github.com/seanmonstar/reqwest", repo: "seanmonstar/reqwest", tier: "foundation", line: "Fetches music pages, lyrics and filter lists when you ask for them.", crates: ["reqwest"] },
  { id: "vite", name: "Vite", by: "Evan You and the Vite team", url: "https://vite.dev", repo: "vitejs/vite", tier: "foundation", line: "Builds Lens's front end. A tool: none of it ships in the app.", npm: ["vite", "@vitejs/plugin-react"] },
  { id: "typescript", name: "TypeScript", by: "Microsoft", url: "https://www.typescriptlang.org", repo: "microsoft/TypeScript", tier: "foundation", line: "Checks every line of the front end before it runs. A tool: none of it ships.", npm: ["typescript"] },
  { id: "bun", name: "Bun", by: "Oven and contributors", url: "https://bun.sh", repo: "oven-sh/bun", licence: "MIT", tier: "foundation", line: "Installs, builds and runs Lens's thousands of tests. A tool: none of it ships." },

  // ---- inside Lens ---------------------------------------------------------------------------
  { id: "mediapipe", name: "MediaPipe", by: "Google", url: "https://github.com/google-ai-edge/mediapipe", repo: "google-ai-edge/mediapipe", tier: "inside", line: "Sees your hand for camera gestures. Runs only on your PC, only while gestures are on.", npm: ["@mediapipe/tasks-vision"] },
  { id: "lucide", name: "Lucide", by: "Lucide Icons and contributors", url: "https://lucide.dev", repo: "lucide-icons/lucide", tier: "inside", line: "Many of the icons across Lens, and the icons sites in Site studio can use.", npm: ["lucide-react"] },
  { id: "tribecode", name: "TribeCode", by: "CamptonsWorld and TribeCode contributors", url: "https://github.com/CamptonsWorld/TribeCode", repo: "CamptonsWorld/TribeCode", licence: "MIT", tier: "inside", line: "Its website designer is Lens Browser's Site studio.", present: "public/site-studio/NOTICE-TribeCode.txt" },
  { id: "threejs", name: "three.js", by: "The three.js authors", url: "https://threejs.org", repo: "mrdoob/three.js", licence: "MIT", tier: "inside", line: "The 3D moving backgrounds in Site studio.", present: "public/site-studio/sitefx/LICENSE-three.txt" },
  { id: "threeui", name: "ThreeUI Community", by: "Meng To", url: "https://github.com/MengTo/threeui", repo: "MengTo/threeui", licence: "MIT", tier: "inside", line: "Ten of Site studio's moving backgrounds are ports of its components.", present: "public/site-studio/sitefx/LICENSE-threeui.txt" },
  { id: "opencolor", name: "Open Color", by: "heeyeun", url: "https://github.com/yeun/open-color", repo: "yeun/open-color", licence: "MIT", tier: "inside", line: "The colour swatches in Site studio's Style panel.", present: "public/site-studio/NOTICE-TribeCode.txt" },
  { id: "qrcodegen", name: "QR Code generator", by: "Project Nayuki", url: "https://www.nayuki.io/page/qr-code-generator-library", repo: "nayuki/QR-Code-generator", licence: "MIT", tier: "inside", line: "Draws the QR code that sends a page to your phone.", present: "src/browser/vendor/qrcodegen.ts" },
  { id: "voicebox", name: "Voicebox", by: "Jamie Pine", url: "https://github.com/jamiepine/voicebox", repo: "jamiepine/voicebox", licence: "MIT", tier: "inside", line: "Gives Lens Buddy a voice when you run Voicebox on your PC. A separate app; Lens only talks to it.", present: "src/buddy/talk/voicebox.ts", buddy: true },
  { id: "eqapo", name: "Equalizer APO", by: "Jonas Thedering", url: "https://sourceforge.net/projects/equalizerapo/", licence: "GPL-2.0", tier: "inside", line: "Lens Music's equalizer works through it when you install it. A separate app; Lens never bundles it.", present: "src-tauri/src/music/eq.rs" },
  { id: "ytdlp", name: "yt-dlp", by: "The yt-dlp contributors", url: "https://github.com/yt-dlp/yt-dlp", repo: "yt-dlp/yt-dlp", licence: "Unlicense", tier: "inside", line: "Saves videos and reads YouTube captions when you ask. A separate app that Lens runs; Lens's transcript fix follows its public docs.", present: "src-tauri/src/browser/media_dl.rs" },
  { id: "simpleicons", name: "Simple Icons", by: "Simple Icons contributors", url: "https://simpleicons.org", repo: "simple-icons/simple-icons", licence: "CC0-1.0", tier: "inside", line: "The brand marks in the website's demo Dock. Website only.", present: "tools/site/vendor/simple-icons" },

  // ---- open data -----------------------------------------------------------------------------
  { id: "musicbrainz", name: "MusicBrainz", by: "MetaBrainz Foundation and its editors", url: "https://musicbrainz.org", repo: "metabrainz/musicbrainz-server", licence: "CC0-1.0 (core data)", tier: "data", line: "Artists, albums and tracks on Lens Music's pages.", present: "src-tauri/src/music/catalog.rs" },
  { id: "coverart", name: "Cover Art Archive", by: "MetaBrainz Foundation and the Internet Archive", url: "https://coverartarchive.org", licence: "Each image keeps its owner's rights", tier: "data", line: "Album covers when your player doesn't have one.", present: "src-tauri/src/music/catalog.rs" },
  { id: "wikipedia", name: "Wikipedia, Wikidata and Wikimedia Commons", by: "Wikimedia volunteers", url: "https://www.wikimedia.org", licence: "CC BY-SA 4.0 · CC0 (Wikidata)", tier: "data", line: "Artist stories and photos, each photo credited where it shows.", present: "src-tauri/src/music/catalog.rs" },
  { id: "lrclib", name: "LRCLIB", by: "Tran Xuan Thang and contributors", url: "https://lrclib.net", repo: "tranxuanthang/lrclib", tier: "data", line: "Time-synced lyrics in Lens Music.", present: "src-tauri/src/music/lyrics.rs" },
  { id: "openmeteo", name: "Open-Meteo", by: "Patrick Zippenfenig and Open-Meteo contributors", url: "https://open-meteo.com", repo: "open-meteo/open-meteo", licence: "CC BY 4.0 (data)", tier: "data", line: "The weather in widgets and living themes.", present: "src/playground/living/weather.ts" },
  { id: "osm", name: "OpenStreetMap", by: "OpenStreetMap contributors", url: "https://www.openstreetmap.org/copyright", licence: "ODbL 1.0", tier: "data", line: "Map links in Lens Browser's quick answers.", present: "src/browser/omni/answers.ts" },
  { id: "easylist", name: "EasyList and EasyPrivacy", by: "The EasyList authors", url: "https://easylist.to", repo: "easylist/easylist", licence: "GPL-3.0 or CC BY-SA 3.0", tier: "data", line: "The lists Lens Browser blocks ads and trackers with, downloaded weekly, never changed.", present: "src-tauri/src/browser/blocklist" },

  // ---- type ----------------------------------------------------------------------------------
  { id: "fontsource", name: "Inter, JetBrains Mono, Fraunces and 7 more", by: "Their type designers, packaged by Fontsource", url: "https://fontsource.org", repo: "fontsource/font-files", licence: "OFL-1.1", tier: "fonts", line: "Anton, Bricolage Grotesque, DM Serif Display, Fraunces, Instrument Serif, Inter, JetBrains Mono, Outfit, Silkscreen and Space Grotesk.", present: "public/site-studio/assets/site-fonts" },

  // ---- learned from --------------------------------------------------------------------------
  // Its licence is open (docs/THIRD_PARTY_NOTICES.md, "broski"). Lens Buddy waits until it is settled.
  { id: "broski", name: "broski", by: "Joe Blau", url: "https://github.com/joeblau/broski", repo: "joeblau/broski", licence: "To be confirmed", tier: "ideas", line: "Lens Buddy follows its design. None of its code is in Lens.", present: "src/buddy", buddy: true },
  { id: "openpage", name: "OpenPage", by: "buildingopen", url: "https://github.com/buildingopen/openpage", repo: "buildingopen/openpage", licence: "MIT", tier: "ideas", line: "Site studio follows its model: one site file, blocks with variants, theme presets." },
  { id: "obsidian-clipper", name: "Obsidian Web Clipper", by: "Obsidian", url: "https://github.com/obsidianmd/obsidian-clipper", repo: "obsidianmd/obsidian-clipper", licence: "MIT", tier: "ideas", line: "The template syntax for clipping pages." },
  { id: "cider", name: "Cider", by: "Cider Collective", url: "https://cider.sh", tier: "ideas", line: "Lens Music's Immersive mode, artwork-tinted pages and Discord presence." },
  { id: "ardia", name: "Ardia", by: "Ardia", url: "https://ardia.dev", licence: "GPL-3.0", tier: "ideas", line: "Lens Browser's split view, link rules and the plain list of what it sends." },
];
