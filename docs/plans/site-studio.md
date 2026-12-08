# Site studio: study plan

Status: **wave 2, built** (branch `claude/browser-site-studio`) · Owner thread: Lens Browser as the place to make things

## The ask

Build "Site studio" inside Lens Browser by embedding TribeCode's website designer (TribeCode is MIT and has the same owner as Lens). Decided by Campton:

- No terminal and no shell. Lens's MCP rule, "never runs shell commands or touches files", stays. The studio writes a file only when the person asks for one: a site as one HTML file or a .zip, into Downloads. Nothing is written into project folders in the background.
- TribeCode's designer is not rewritten in React. Its files are copied in and hosted as a sandboxed Lens tab, with a small shim standing in for TribeCode's app and server, so it runs in its no-server mode.
- Server-only features are hidden. The designer's helper (Flint) and its "Make it beautiful" agent are hidden in this wave.
- The studio loads only when it is opened and stays out of the main bundle.
- It works in a narrow tile (about 600 px), so it can sit beside a localhost preview or Claude Code's docs.
- It follows Lens Browser's light and dark look.

## What the person gets

"+" at the foot of Lens Browser's left pane › **Site studio**, or the palette (Ctrl+K) › Site studio. A Lens tab opens, like a doc: pick what kind of site (link in bio, app page, business, portfolio, event, blog) or see all 25 templates, then click anything on the page to change it. Style changes the whole site (looks, main colour, fonts, corners). Check finds what would embarrass you after publishing: buttons that go nowhere, pictures with no description, faint colours, empty sections, no description for search, anything wider than a phone. **Download HTML** saves one standalone file, the menu beside it saves a .zip with a file per page, pictures, fonts and `site.json`. Both land in Downloads and in Lens Browser's downloads list.

The design is kept on this PC as you go. Undo and redo work as in TribeCode. Close the tab and open Site studio again, and the design is where you left it.

## How it works

```
Lens Browser frame (React)                         sandboxed frame, no origin (allow-scripts only)
  SiteStudio.tsx ──── postMessage ─────────────►  public/site-studio/index.html
  studioBridge.ts     init: drafts + colours        lens-shim.js  (stands in for TribeCode's app and server)
    drafts: IndexedDB  ◄── store changes            TribeCode's designer (vendored, unchanged)
    files: /site-studio/<allowed path> ◄── fetch
    saving: browser_save_texts (.html) ◄── save
            browser_save_site_zip (.zip)
```

- **The sandbox.** The frame has `sandbox="allow-scripts"` and nothing else: no same-origin, so it can't reach Lens's IPC, Lens's storage, the parent page, popups, forms or downloads. Lens's page policy (no inline script, `connect-src 'self'`, `font-src 'self' data:`) still applies inside it.
- **Drafts.** The designer uses `localStorage`; with no origin it has none. The shim gives it one in memory, filled from Lens Browser at the start and sent back as it changes. Lens Browser keeps it in IndexedDB (`lens-site-studio`), capped at 48 MB, on this PC only.
- **Files.** The designer fetches its templates, fonts and background scripts. The shim asks Lens Browser, which loads only the paths in `studioFile` (templates, their pictures, the bundled fonts, `sitefx/`). Everything else is refused, including the network: no CDN, no Google Fonts. Font families that TribeCode would link from Google Fonts fall back to system fonts, and the shim blanks TribeCode's Google Fonts link so an exported site carries no `@import` to Google either.
- **Keys.** Ctrl+Z, Ctrl+Y, Ctrl+S, Esc and the designer's other keys stay in the frame. Lens Browser's own shortcuts (the palette, the address, tabs; `STUDIO_KEYS`) are passed to Lens; reload and print do nothing inside the frame. With any Lens tab in front, page shortcuts (reload, back, bookmark, find, print, zoom) leave the hidden page alone and Ctrl+W closes the Lens tab.
- **The address bar.** With a Lens tab in front (a chat, a doc, Site studio) it shows that tab's mark and name, never the hidden page's address; back, forward and reload are off and the page's own keys (bookmark star, site permissions, shield, sign-ins, reader) are hidden. Typing an address opens it in a new tab.
- **Saving.** The designer's download (an `<a download>` on a blob) is caught by the shim and handed to Lens Browser, which saves `.html` through `browser_save_texts` and `.zip` through the new `browser_save_site_zip` (a real zip only, at most 64 MB, a fresh name each time, never outside Downloads). That is the only write, and it only follows the person's press: the shim tells Lens Browser when a download button is clicked, Lens counts that only while it has a fresh user activation of its own (a click in the frame activates its parent too), and then takes one save, one at a time, within a minute.
- **Colours.** Lens Browser reads its own tokens (surface, text, hairline, the accent tokens) through a probe and sends them; `lens-studio.css` maps TribeCode's tokens onto them, with Obsidian and Alabaster as the fallback. Buttons are raised keys and fields recessed pills (DESIGN.md §4.2); colour only on what is selected and on the one main button.
- **The tab.** `lensTabModel.ts` has a third kind, `studio`, one per space. Once opened, the studio stays loaded while its tab is open (out of sight behind page tabs) so its undo history waits for you; closing the tab unloads it. The page view hides while it is in front, as for a doc.

## What's vendored

`node tools/site-studio/vendor.mjs /path/to/TribeCode` copies, from TribeCode `66ea7fd`, into `public/site-studio/`:

| What | Files | Size |
|---|---|---|
| The designer, model and tools | `sitedesigner.js`, `sitedesigner-frame.js`, `sitecfg.js`, `sitestudio.js` (Style, Check), `siteparts.js` (element tools), `siteimport.js` (Import HTML), `sitefx.js`, `sitefxui.js`, `fontlib.js`, `icons.js`, `designflow-data.js` (the start screen's kinds) and their four style sheets | about 715 KB |
| Moving backgrounds | `sitefx/` (fx.js, fx3d.js, three.js r149, licences, thumbnails) | about 930 KB, of which three.js is 594 KB, loaded only by a site with a 3D background |
| Templates | the 25 offered templates and their thumbnails, `catalog.json` without the retired entries | about 460 KB |
| Fonts | `assets/site-fonts/` (10 SIL OFL families with their licences) | about 270 KB |
| Credits | `LICENSE-TribeCode.txt`, `NOTICE-TribeCode.txt` | 20 KB |

Each copied script and style sheet starts with a header naming its source file, the commit and the MIT licence. Lens's own files there are `index.html`, `lens-shim.js`, `lens-boot.js` and `lens-studio.css` (about 22 KB). The whole folder is 2.36 MB (2,472,489 bytes); a test keeps it under 3 MB. None of it is imported by the app, so the main bundle grows only by `SiteStudio.tsx` and `studioBridge.ts` (a few KB). Credits are in `docs/THIRD_PARTY_NOTICES.md` (TribeCode, OpenPage, ThreeUI, three.js, Lucide, Open Color, the fonts).

Not copied: TribeCode's retired Start Bootstrap, Tailwind Toolbox and HTML5 UP conversions (they only reopen older TribeCode designs), promo art, the rest of the app.

## What's stubbed or hidden

| TribeCode had | In Lens |
|---|---|
| `TribeClient` (server, projects, sync, cowork) | Absent, so the designer runs with no project (`pid: ''`) and keeps its design on this PC |
| `TribeApp.toast`, Flint's replies | A quiet note at the bottom of the studio (`lens-shim.js`) |
| `TribeExport.zip` | The same store-only zip writer, in the shim |
| `TribeI18n` | Drops the "Or tell Flint…" line; hints that mention Flint, tribes or comments are hidden |
| Flint's column and Ctrl J, Comment, Suggested changes, Ideas tab, "Ask a free AI", "Make it beautiful" (agent), "Where it lives", Brand kit and the asset library | Hidden by `lens-studio.css` |
| Native `title` tooltips | Turned into accessible names (AGENTS.md §1) |
| Back to the dashboard | Hidden; the tab's own × closes the studio |
| Publish to a tribe, versions on the server | Not offered; "Save design" keeps one version on this PC |

## Checked

- `src/__tests__/siteStudio.test.ts`: message shapes, the file allow-list, the drafts cap, file names, base64, light and dark, the Create flyout row, the palette action, the Lens tab kind, the sandbox, the shim itself (run in a small stand-in for a browser: hello, drafts both ways, messages from anyone else ignored, files through Lens, the network refused, a download turned into a save), no inline script in the page, the MIT headers and credits, nothing in `src/` importing the studio, the 3 MB cap.
- `cargo test --lib`: `site_studio_saves_only_real_zips_into_downloads`.
- `node tools/parity/browser/site-studio.mjs`: the studio inside the parity harness, Obsidian and Alabaster, full width and about 600 px, gallery, editing, Check, Download HTML and .zip (fails if the saved note doesn't appear).
- **Not checked on a real PC yet:** WebView2's handling of the sandboxed frame under Tauri's page policy (it matches Chromium in the harness), IndexedDB in the browser window's profile, and the downloads list entry.

## Next steps

- **Agent tools** (no shell, no files): `lens_site_read` returns the open design as its JSON (pages, blocks, theme) and the Check results; `lens_site_propose` sends a change as a config the person sees as a list with Apply (one undo step) and Decline, the same shape as TribeCode's `site_propose`. Both `read_pages` / `browse` tier, rate-limited and audited like the other browser tools.
- **Ask Lens in the studio**: route the designer's "Make it beautiful" to Lens Magic as a proposal, once the tools above exist.
- **Side by side**: let a Lens tab take one side of Lens Browser's split view (today a split holds page tabs only), so Site studio can sit beside `http://localhost:5173` in one window. Today it fits a narrow window tiled beside another.
- **Open a downloaded site again**: Import HTML takes a TribeCode export back in; a `site.json` import from the .zip would restore it exactly.
- **Words**: "Saved on this device" and a few other TribeCode lines could say "this PC" through the same TribeI18n table.
