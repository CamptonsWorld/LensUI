# Lens brand kit

Everything that makes Lens look, move and sound like Lens, in one folder. Use it for Lens itself, as a starting point for other projects, or as a reference when you design a UI, a user flow or a backend.

**Start here:** open `index.html` in a browser. It's the live gallery, built from Lens's real CSS, with a dark/light switch, a working motion demo and the orb billowing. For a single picture of everything, open `overview/lens-brand-overview.png`.

## What's inside

| Folder | What it holds |
|---|---|
| `index.html` | The gallery: logo, orb, colour, type, finishes, motion, icons, components, key surfaces, voice, design flows |
| `overview/` | The giant overview image (4200 px wide), dark and light, as PNG and JPG |
| `sheets/` | Each section as its own image, dark and light (2x) |
| `logo/` | `lens-logo.svg`, `lens-logo-small.svg` (use under 48 px), PNGs from 16 to 1024 px, favicon, animated logo, OG image |
| `orb/` | The Lens orb as transparent PNGs from 16 to 512 px, plus `lens-orb-billow.webm` (12 s of it billowing) |
| `icons/` | Lens app icons (SVG, PNG at 64 and 256) and the Lucide utility icons Lens uses |
| `tokens/` | The real CSS: `tokens.css`, `motion.css`, `lens-cloud.css`, `finishes.css`, plus `brand-tokens.json` (the whole system in one machine-readable file) |
| `screenshots/` | Key surfaces: Lens Browser, first-run setup, Lens Magic, Settings, the Desktop drawer, toasts, themes, Lens Mobile |
| `fonts/` | Nunito, the open-source stand-in for Arial Rounded MT Bold |

## The system in one minute

- **Obsidian monochrome chrome.** Near-black `#09090b` or near-white `#fafafa`, 1 px hairlines, depth from luminance steps. Matte, not glossy.
- **Colour is earned.** Only in app icons, the accent on things that are on or selected, semantic fills (volume blue, night amber, power emerald), the window buttons, and the orb: the one rainbow moment.
- **Type.** Arial Rounded MT Bold. Titles 13/600, labels 11 uppercase, body 12.5, metadata 11. Numbers are tabular.
- **Finishes.** 24 Dock materials in four families of six, plus six edges. Matte is the default. Every flyout wears the Dock's finish, always on a solid base.
- **Motion.** Open on the spring (`--lens-ease-open`, 360 ms panels, 260 ms small things), close softly (`--lens-ease-close`, 200 ms). Transform and opacity only. Never from scale 0.
- **Icons.** Lucide lines at stroke 2 to 2.6, no bubble. Lens apps: a white glyph on a matte `#18181B` tile. Third-party icons are never touched.
- **The orb.** Lens Magic's face. It billows; it never spins. No coloured bubble with a sparkle inside, ever.
- **Voice.** A friend who is good with computers, sitting next to you. Plain, specific, short, warm, confident, honest. Sentence case, no exclamation marks.

## Going deeper

- [`DESIGN.md`](https://github.com/CamptonsWorld/LensUI/blob/main/DESIGN.md): the full rule book (look, surfaces, controls, motion, many displays, QA)
- [`docs/VOICE_AND_STYLE.md`](https://github.com/CamptonsWorld/LensUI/blob/main/docs/VOICE_AND_STYLE.md): the voice and style guide
- [`CAMPTON_PHILOSOPHY.md`](https://github.com/CamptonsWorld/LensUI/blob/main/CAMPTON_PHILOSOPHY.md): Campton's product philosophy
- [`LENS_FOR_AGENTS.md`](https://github.com/CamptonsWorld/LensUI/blob/main/LENS_FOR_AGENTS.md): how AI agents build for Lens

## Notes

- The sheets and overview were rendered on Linux, where Nunito stands in for Arial Rounded MT Bold. On Windows with Arial Rounded installed, the gallery shows the real face.
- The Dock finishes in the gallery use Lens's own `finishes.css`, so they match the app. The screenshots come from the parity harness and the website, so they show real Lens surfaces.
- Logo and app icons are Lens's own (MIT, like the rest of LensUI). Lucide icons are ISC. Nunito is SIL OFL.
- To rebuild: `node brand/tools/data.mjs && node brand/tools/render.mjs` (needs Playwright).
