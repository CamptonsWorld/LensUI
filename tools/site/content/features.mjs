// One source for the feature tour on the website (features.html, the home page) and in README.md.
// Edit here, then run `node tools/site/gen-readme.mjs` and `node tools/site/build.mjs`.
//
// status: "built"   merged into the integration branch (integration/waves-4-6 → main)
//         "dev"     still in an open pull request (pr: number)
// clip:   an id from docs/media/clips.json (tools/media/record.mjs)

export const REPO = "https://github.com/CamptonsWorld/LensUI";

export const FEATURES = [
  {
    id: "ai",
    title: "Lens Magic",
    lede: "A little magic across your desktop. Any model. Your PC. No telemetry, ever.",
    status: "built",
    readme: false, // 2026-12-07 Campton: off the README, kept on the website
    clips: ["ai-dock", "approvals"],
    bullets: [
      "Helpful everywhere: the Magic orb on the Top Bar, Lens Command, the Magic menu on right-click, Magic snip in Lens Browser and asking from the dock.",
      "Any model you choose: Claude, OpenAI, Gemini, OpenRouter, Groq or Mistral with your own key, a local model through Ollama or LM Studio, or the built-in offline engine.",
      "Off until you turn it on and local by default. Every cloud request shows exactly what it would send, and the usage log never stores your text.",
      "Make it yours with routines (a few plain steps, one press) and skills you can share as SKILL.md files. Risky steps still wait for your OK.",
    ],
    docs: ["docs/LENS_MAGIC.md", "docs/AI.md", "docs/MCP.md"],
    lesson: "ai-privacy",
  },
  {
    id: "dock",
    title: "Dock",
    lede: "Eight Dock styles, 24 finishes and five rims, all with the same physics, plus search inside the Dock.",
    status: "built",
    clips: ["dock-tour", "dock-magnify", "dock-styles", "dock-search"],
    bullets: [
      "Floating, Slim, Taskbar (a Windows 11-style bar), Studio, Minimal, Split, Islands and Unified, on any screen edge.",
      "24 finishes in four families (everyday, glass, bold and materials), from flat Matte, the default, to frosted glass, brushed metal and oak. Any finish works with any style, and a rim (Chamfer, Pillow, Trench, Groove or Razor) goes over any finish.",
      "Four quick looks to start from (Lens, Glass, Taskbar and Minimal), then app names, icon size, spacing and how running apps are marked.",
      "Optional macOS-style magnification, bounce or jelly launch animations, app labels and a minimise pulse.",
      "Search spreads out of the magnifier inside the Dock, and your icons stay visible.",
    ],
    docs: ["docs/DOCK_STYLES.md"],
    lesson: "make-it-yours",
  },
  {
    id: "themes",
    title: "Themes & look",
    lede: "Theme packs and looks that restyle the Dock, Top Bar, panels and app window frames together.",
    status: "built",
    clips: ["themes"],
    bullets: [
      "Catppuccin, Tokyo Night, Nord, Dracula, Gruvbox, Solarized, Rosé Pine and more, using their real palettes.",
      "Five looks redraw a whole desktop era: Bevel 95, Meadow Blue, Sky Glass, Gel Candy and Quiet Hills change the taskbar or Dock, the Start button, the Top Bar and the Launcher too.",
      "Every pack passes a 4.5:1 contrast check for body text. Day and night schedules switch packs for you.",
      "Export your look as a .lenstheme file and share it. Importing checks every value first.",
    ],
    docs: ["docs/THEMES_ROADMAP.md"],
    lesson: "make-it-yours",
  },
  {
    id: "windows",
    title: "Windows",
    readme: false, // 2026-12-07 Campton: off the README, kept on the website
    lede: "Window frames, focus dimming, hot corners and Alt+drag, all off until you turn them on.",
    status: "built",
    clips: ["focus-borders"],
    bullets: [
      "Dim inactive windows and put a solid or gradient border on the active one. Pin any window on top.",
      "Hot corners, Alt+drag to move and Alt+right-drag to resize any window, and summon-an-app hotkeys.",
      "Workspaces with an Overview you can drag windows between. Full-screen apps and games are left alone.",
    ],
    docs: ["docs/WINDOW_STYLING.md", "docs/PRODUCTIVITY.md"],
    lesson: "windows-like-a-pro",
  },
  {
    id: "living-desktop",
    title: "Moving desktop",
    lede: "Backdrop Lab looks play as your wallpaper: animated gradients, light and glass.",
    status: "built",
    clips: [],
    bullets: [
      "Lens Nebula, Lagoon, Gallery Beam, Polar Curtain, Moon Sea, Afternoon Wall, Midnight Tiles, Night Drive and more, or one in your theme's colours.",
      "Make your own in Backdrop Lab: press Inspire, tweak it, then set it live or turn it into a theme.",
      "Moving wallpapers pause when a window fills the screen or you're on battery, and always rest while battery saver is on.",
    ],
    docs: ["docs/BACKDROP_LAB.md"],
    lesson: "living-desktop",
  },
  {
    id: "backdrop-lab",
    title: "Backdrop Lab",
    readme: false, // the website's features page and home page; the README covers it under Moving desktop
    lede: "Lens Studio's background maker: animated gradients, light, glass and pattern looks you make yourself.",
    status: "built",
    clips: [],
    still: ["shot-backdrop-lab.webp", "Backdrop Lab with a gradient preview, its looks on the left and its controls on the right"],
    bullets: [
      "Looks in six families (soft, light, nature, pattern, glass and photo) and ready-made presets, each with its own controls and handles you drag on the canvas.",
      "Inspire makes a new look from a mood, or from words like “a calm blue aurora”. Adjust it the same way: “slower and more purple”.",
      "Set it as your live wallpaper, save a still, export a picture or a looping video, or turn it into a readable theme.",
      "Exported loops repeat exactly, and every colour is checked so text stays readable on the theme it makes.",
    ],
    docs: ["docs/BACKDROP_LAB.md"],
    lesson: "living-desktop",
  },
  {
    id: "pointers",
    title: "Pointer suite",
    lede: "Six pointer families drawn in your accent colour, every Windows mouse setting, and pointer effects.",
    status: "built",
    clips: ["pointer-tour", "cursor-effects"],
    bullets: [
      "Obsidian, Accent, Glass, Minimal dot, Outline and Retro pixel, sharp from 32 to 128 px.",
      "Click ripples, glow and comet trails, a spotlight, shake to find and an on-screen shortcut display.",
      "Your original pointers and mouse settings are saved first, and one button puts them back.",
    ],
    docs: ["docs/CURSORS.md"],
    lesson: "make-it-yours",
  },
  {
    id: "command",
    title: "Lens Command, Shelf & right-click",
    lede: "Clipboard history that stays put, a command bar at your pointer and the same right-click menu everywhere.",
    status: "built",
    clips: ["command-mini", "right-click", "shelf-packs"],
    bullets: [
      "Lens Mini opens at your pointer and expands into Lens Command: one thread for answers, actions and approvals.",
      "The Shelf keeps selections, pages, files and transcripts. Clipboard history is encrypted and skips password managers.",
      "Right-click in the browser and File Explorer: summarise, translate, add to Shelf or pack it as context for Claude.",
    ],
    docs: ["docs/COMMAND.md", "docs/SHELF.md", "docs/BROWSER_BRIDGE.md"],
    lesson: "command-and-shelf",
  },
  {
    id: "voice",
    title: "Voice",
    lede: "\"Lens, minimise this.\" Push-to-talk by default, recognised on your PC.",
    status: "built",
    clips: ["voice"],
    bullets: [
      "Windows, apps, workspaces, themes, volume, timers, the Shelf and questions, with confirm and undo.",
      "Speech is recognised locally with whisper.cpp. Audio is never saved or sent anywhere. Setup can download whisper.cpp and a speech model, checked against pinned SHA-256 fingerprints.",
      "\"Hey Lens\" is opt-in and pauses in calls, games, full-screen apps and on the lock screen.",
    ],
    docs: [],
    lesson: "voice-control",
  },
  {
    id: "mobile",
    title: "Lens Mobile & gestures",
    lede: "Your whole PC on your phone: the desktop live, a chat with Lens, and your agents. Scan a QR code, no app to install.",
    status: "built",
    clips: [],
    still: ["showcase/mobile.webp", "Lens Mobile on a phone: your desktop live with your open windows, Lens and Claude waiting for your OK, your Dock's apps, and the trackpad remote"],
    bullets: [
      "Your desktop, live. Turn the phone sideways and it fills the screen: tap to click, drag windows, pinch to zoom, type into anything.",
      "Message Lens from the sofa, and allow, turn down or stop what Lens, Claude or TribeCode wants to do.",
      "A remote too: trackpad with multi-finger gestures, keys, music and slides, and your apps and windows.",
      "With your phone set to Everything, it shows the Claude chat while the Claude app is in front on your PC. Read it, reply, stop it and answer its questions.",
      "Paired once by QR code, home Wi-Fi only, and every message is encrypted with a key that never crosses the network.",
      "Camera gestures (preview): wake with an open palm, then swipe or pinch. Recognised on your PC; video frames are never saved or sent anywhere.",
    ],
    docs: ["docs/MOBILE.md", "docs/GESTURES.md"],
    lesson: "phone-and-gestures",
  },
  {
    id: "browser",
    title: "Lens Browser",
    lede: "Six layouts, split view, spaces and tabs that sleep, with Lens on every page.",
    status: "built",
    clips: ["browser-tour", "browser-looks", "browser-agent", "youtube-transcript"],
    readmeClips: 2,
    bullets: [
      "Six layouts in one click (Lens, Tabs on top, Side tabs, Sidebar, Compact and Icon rail), then every key, pane and frame under your control in Make it yours.",
      "Twelve themes, colours you pick, and new-tab backdrops, three of them slowly moving. The new tab holds a clock, a note and your sites, in the order you like. Share a look as a .lenstheme file.",
      "Built in: command palette, split view, reader, find, QR codes, read aloud and a blocker. Its core is Rust and it runs inside Lens, on the web engine Windows already has, so there's no second browser to download.",
      "Spaces with their own profiles, vertical tabs that sleep when idle, and picture-in-picture.",
      "YouTube transcripts with timestamps you can click, summarise or add to the Shelf.",
      "Submit, book, send and delete always ask first. Passwords, card numbers and CAPTCHAs are never touched, and paying is blocked unless you allow it for one task.",
    ],
    docs: [],
    lesson: "browser-and-approvals",
  },
  {
    id: "snip",
    title: "Lens Snip",
    lede: "Grab part of the screen, blur what's private, then copy it, copy its text or pin it.",
    status: "built",
    clips: ["snip"],
    bullets: [
      "Region, window or screen, with a loupe. Annotate, blur and number steps before you save.",
      "Auto-redaction suggests blurring e-mails, API keys and card-like numbers it finds in the image.",
      "One key to copy, copy text, pin to screen, add to the Shelf or paste to Claude with what is sent shown first.",
    ],
    docs: [],
  },
  {
    id: "guide",
    title: "Ask Lens",
    lede: "\"How do I…?\" answered from Lens's own settings, with Show me.",
    status: "built",
    clips: ["guide"],
    bullets: [
      "An offline index of every setting, theme, dock style, command and shortcut. It only knows things that exist.",
      "Show me opens the right Settings tab and highlights the setting.",
      "Eleven short lessons that notice when you have done each step.",
    ],
    docs: [],
  },
  {
    id: "small-apps",
    title: "Small apps, already there",
    readme: false,
    lede: "Themed tools for the jobs Windows makes awkward, built into Lens and opened from the Dock.",
    status: "built",
    clips: ["music"],
    bullets: [
      "Lens Music: Now Playing for Spotify, browsers and any app that reports media, with controls on the Dock and the Top Bar.",
      "Lens Cleaner finds caches, temp files and leftovers, shows what each one is, and undoes a clean-up in one click.",
      "Monitor names what is slowing your PC right now. Power shows battery health, Network shows which apps use it, and Startup shows what runs when you sign in.",
      "Timer, Calculator, Color picker, Notes with stickies, and a Clipboard history kept encrypted on your PC.",
    ],
    docs: [],
  },
  {
    id: "apps",
    title: "Lens Apps",
    readme: false,
    lede: "Free and open-source apps, one click away. Official releases, checked before they install.",
    status: "built",
    clips: [],
    bullets: [
      "A store of open-source apps such as Krita, Blender, OBS Studio, Ollama and AFFiNE, each with screenshots from its own repository.",
      "Each app installs from its official release, and Lens checks the download before it runs.",
      "Names, screenshots and trademarks belong to each project; Lens isn't affiliated with any of them.",
    ],
    docs: ["docs/LENS_APPS.md"],
  },
  {
    id: "tester",
    title: "Tester Hub",
    lede: "For people testing Lens builds: what changed, what to try and a report you can send.",
    status: "built",
    clips: ["tester-hub"],
    bullets: [
      "What's new in this build, what doesn't work yet, and a checklist with Pass, Fail and Skip.",
      "A session log with personal details hidden, and Mark moment (Ctrl+Alt+M) while you test.",
      "Export one zip with results and PC details. API keys, paths and clipboard contents are stripped.",
    ],
    docs: ["docs/TESTER_HUB.md"],
  },
];

export const TRUST = [
  ["Off until you turn it on", "New features ship disabled. Your desktop only changes when you ask it to."],
  ["Every change can be undone", "Lens records what it changes and puts it back. Remove all Lens changes is one button."],
  ["Games are left alone", "By default Lens loads nothing into other apps, and its overlays pause for full-screen apps and anti-cheat games. Two optional window-styling extras (the experimental styling hook and the Windhawk mod) do load into other apps; both stay off until you turn them on and skip known anti-cheat games. Leave them off if you play online games with anti-cheat."],
  ["Local first", "The command engine and Guide work offline. Cloud AI is opt-in and shows what it would send."],
  ["Open source", "MIT licensed, and you can build every part yourself. The installers are code-signed. Updates are signed too, and Lens checks each one before it installs it."],
];

export const WORKS_ON = [
  ["Dock, Top Bar, themes, Backdrop Lab, Command, Shelf", "Yes (1809+)", "Yes"],
  ["Dark title bars on other apps", "Yes (1809+)", "Yes"],
  ["Window frame colours and rounded corners", "No", "Yes"],
  ["Glass backdrops (Mica / acrylic)", "No", "22H2 and later"],
  ["Pointer size (CursorBaseSize)", "1903+", "Yes"],
];

/** Clip ids in feature order, for the README hero and page sections. */
export const HERO_CLIP = "dock-magnify";
