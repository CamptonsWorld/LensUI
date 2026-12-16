// HTML for the hand-designed pages: Home (hero desk, one section per idea with a real exhibit) and
// Download. Text lives here and in content/features.mjs; theme values come from the real packs.
import { miniDemo } from "./lib/minidemos.mjs";
import { esc } from "./lib/markdown.mjs";
import { WORKS_ON } from "./content/features.mjs";
import { THUMBDESK } from "./content/thumbdesk.mjs";
import { REPO, SITE_BUDDY } from "./lib/layout.mjs";
import { SUPPORT, HEART_SVG, SP_ICON } from "./lib/support.mjs";
export { SUPPORT };
import { readFileSync } from "node:fs";
// The Backdrop Lab's looks as stills (tools/site/shoot-backdrop-looks.mjs): the grid Start opens on a
// machine the live Lab would be too much for. Written into the page so it opens at its full size.
const BACKDROP_LOOKS = (() => { try { return JSON.parse(readFileSync(new URL("../../docs/media/backdrop/looks.json", import.meta.url), "utf8")); } catch { return []; } })();
const HEART = HEART_SVG;


// The big hero demo desk (js/showcases.js tours) is off for now: the page opens on the Dock widget.
// Set to true to bring it back; the code stays.
export const HERO_DESK = false;
// The Magic Mouse section (hold for Magic, drag to grab) is off the home page for now (Campton, 2026-12-01).
// Set to true to bring it back; the section, its exhibit (js/exhibits.js) and its styles stay.
export const MAGIC_MOUSE_SECTION = false;
// The "Say it. Lens does it." section (Bring your own AI: voice card, Lens cursor, approval card) is off the
// home page (ORION, 2026-12-11: "remove say it lens does it from the site", "the area").
// Set to true to bring it back; the section, its exhibit (js/exhibits.js) and its styles stay.
export const AGENT_SECTION = false;
// Lens Mobile (control your PC from your phone) is hidden on the site for now (ORION, 2026-12-11: "lets also
// hide mobile control from site for now"): its home section and its Features entry. Set to true to bring
// both back; the section, the phone demo (mobile/, js/exhibits.js) and its styles stay.
export const MOBILE_SECTION = false;
// Each exhibit plays three steps, slowly and on repeat: [step id, step label, caption].
/** A tiny real Dock plate wearing a finish or rim: the app's own finishes.css paints it (media/dock-finishes.css). */
const finChip = (cls, kind = "fin") => `<span class="dw-chip dfp ${cls}${kind === "rim" ? " dw-chip-rim" : ""}" aria-hidden="true"><span class="dfp-plate"><span class="dfp-tile"><span class="dfp-app dfp-app-1"></span></span><span class="dfp-tile"><span class="dfp-app dfp-app-3"></span></span></span></span>`;
const MAGIC_STEPS = [
  ["hold", "Hold", "Hold the pointer still on anything, a link here: Magic opens right at the pointer, and knows what it is."],
  ["drag", "Hold, then drag", "Hold the left button a moment, then drag: you grab an area of the screen, once, only when you do."],
  ["grab", "Into Snip", "Let go: the area opens in Snip, ready to copy, copy its text, save, put on the Shelf or ask Claude."],
];
// The Magic Dock's section mark: a little dock in glass, its apps in the logo's nebula colours, magnified
// under the pointer like the real one. Fixed colours, so it reads the same in every accent.
const DOCK_MARK = `<svg viewBox="0 22 48 22" aria-hidden="true"><defs><linearGradient id="kd-a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff5f8f"/><stop offset="1" stop-color="#ff9a4d"/></linearGradient><linearGradient id="kd-b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff9a4d"/><stop offset="1" stop-color="#ffd25e"/></linearGradient><linearGradient id="kd-c" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5fe3a6"/><stop offset="1" stop-color="#4cc9f0"/></linearGradient><linearGradient id="kd-d" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4cc9f0"/><stop offset="1" stop-color="#7d86ff"/></linearGradient><linearGradient id="kd-e" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7d86ff"/><stop offset="1" stop-color="#c77dff"/></linearGradient></defs><rect x="0.50" y="30" width="47.00" height="11" rx="5.5" fill="rgb(255 255 255 / .12)" stroke="rgb(255 255 255 / .32)" stroke-width="1"/><rect x="3.50" y="33" width="5" height="5" rx="1.4" fill="url(#kd-a)"/><rect x="10.00" y="31" width="7" height="7" rx="2.0" fill="url(#kd-b)"/><rect x="18.50" y="27" width="11" height="11" rx="3.1" fill="url(#kd-c)"/><rect x="31.00" y="31" width="7" height="7" rx="2.0" fill="url(#kd-d)"/><rect x="39.50" y="33" width="5" height="5" rx="1.4" fill="url(#kd-e)"/><circle cx="24" cy="39.6" r="0.8" fill="#fff"/></svg>`;
// Lens Mobile's section mark: a phone in glass, its screen the nebula, a touch ripple on it.
const MOBILE_MARK = `<svg viewBox="0 0 24 32" aria-hidden="true"><defs><linearGradient id="km-s" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff5f8f"/><stop offset=".35" stop-color="#ffd25e"/><stop offset=".65" stop-color="#4cc9f0"/><stop offset="1" stop-color="#c77dff"/></linearGradient></defs><rect x="3" y="1" width="18" height="30" rx="4.2" fill="rgb(255 255 255 / .12)" stroke="rgb(255 255 255 / .38)" stroke-width="1"/><rect x="5" y="4" width="14" height="22" rx="2.4" fill="url(#km-s)" opacity=".92"/><circle cx="13.5" cy="16" r="3.4" fill="none" stroke="#fff" stroke-width="1" opacity=".75"/><circle cx="13.5" cy="16" r="1.4" fill="#fff"/><rect x="10" y="28" width="4" height="1.2" rx=".6" fill="rgb(255 255 255 / .6)"/></svg>`;
// The agentic desktop: [step id, step label, caption].
const AGENT_STEPS = [
  ["voice", "You say it", "Hold the voice key and say it: “Lens, book Friday dinner for four.”"],
  ["open", "Lens opens the browser", "Lens opens Lens Browser from the Dock and types the search, where you can see it."],
  ["find", "Lens finds a table", "Lens reads the results and picks Harbor & Vine: free at 8:00, with plant mains for Maya."],
  ["ask", "You say yes", "The booking has a $25 no-show fee, so it waits on the real “Needs your OK” card. Hold Book and it's done."],
];
// The Dock widget's pickers, drawn here so the section has its full height before js/home.js runs
// (no layout shift); js/home.js wires them from the cards' data attributes. The styles are the app's
// own list (src/dock/styles.ts via lib/dockstyles.mjs), each drawn with the app's DockStylePreview,
// so a new style gets a card here with no site change. Accents follow the lab's ACCENTS.
const DOCK_EDGES = [["bottom", "Bottom", "Along the bottom, under your windows."], ["top", "Top", "Across the top of the screen."], ["left", "Left", "Up the left side of the screen."], ["right", "Right", "Up the right side of the screen."]];
/** A tiny screen with the dock on one edge, in the same drawing language as the style cards. */
function edgeSvg(edge) {
  const W = 112, H = 64, T = 0, side = edge === "left" || edge === "right";
  let dock;
  if (side) {
    const h = 6 * 6 + 5 * 2 + 8, y = T + (H - T - h) / 2, x = edge === "left" ? 3 : W - 3 - 11;
    dock = `<rect class="dsp-pill" x="${x}" y="${y}" width="11" height="${h}" rx="3"/>` + Array.from({ length: 6 }, (_, i) => `<rect class="dsp-icon" x="${x + 2.5}" y="${y + 4 + i * 8}" width="6" height="6" rx="1.5"/>`).join("");
  } else {
    const w = 6 * 6 + 5 * 2 + 8, x = (W - w) / 2, y = edge === "top" ? T + 3 : H - 11 - 3;
    dock = `<rect class="dsp-pill" x="${x}" y="${y}" width="${w}" height="11" rx="3"/>` + Array.from({ length: 6 }, (_, i) => `<rect class="dsp-icon" x="${x + 4 + i * 8}" y="${y + 2.5}" width="6" height="6" rx="1.5"/>`).join("");
  }
  const arrow = { bottom: "M56 40v8m-3-3 3 3 3-3", top: "M56 32v-8m-3 3 3-3 3 3", left: "M42 34.5h-8m3-3-3 3 3 3", right: "M70 34.5h8m-3-3 3 3-3 3" }[edge];
  return `<svg class="dsp dsp-edge" viewBox="0 0 ${W} ${H}" aria-hidden="true" focusable="false"><rect class="dsp-screen" x="0.5" y="0.5" width="111" height="63" rx="3"/><path class="dsp-arrow" d="${arrow}"/>${dock}</svg>`;
}
// The Dock flow's steps: [tab name, panel heading]. One step shows at a time, under the live dock.
const DK_STEPS = [["Type", "Pick a dock type"], ["Material", "Choose a material"], ["Size", "Size and place"], ["Feel", "How it feels"]];
const DK_SIZES = [["s", "Small", "Smaller icons, a slimmer dock."], ["m", "Medium", "The type's own size."], ["l", "Large", "Bigger icons, easy to hit."]];
const DK_SPACING = [["compact", "Compact", "Icons close together."], ["normal", "Normal", "The usual room between icons."], ["roomy", "Roomy", "More air between icons."]];
const DK_MAG = [["off", "Off", "A gentle lift on hover, no zoom."], ["subtle", "Subtle", "Icons grow a little under the pointer."], ["classic", "Big", "Icons swell under the pointer, neighbours too."]];
const DK_LAUNCH = [["lift", "Lift", "The icon rises as the app opens."], ["bounce", "Bounce", "The icon bounces as the app opens."], ["jelly", "Jelly", "The icon wobbles as the app opens."]];
const DK_MARKS = [["line", "Line", "A short line under running apps."], ["dot", "Dot", "A dot under running apps."], ["none", "None", "No mark under running apps."]];
/** A row of text options (one radio group with a sliding ring): [value, name, line] each. */
const seg = (id, label, opts, pick, key = "v") => `<div class="dk-row"><p class="dk-rl" id="${id}-l">${esc(label)}</p><div class="dk-seg" id="${id}" role="radiogroup" aria-labelledby="${id}-l"><span class="dw-ind" aria-hidden="true"></span>${opts.map(([v, n, line]) => `<button type="button" role="radio" class="dk-opt" data-${key}="${v}" data-label="${esc(n)}" data-line="${esc(line)}" aria-checked="${v === pick}" tabindex="${v === pick ? 0 : -1}">${esc(n)}</button>`).join("")}</div></div>`;
// The Dock's and the Top Bar's own colour, as in Build your Dock (src/setup/BarColourPicker.tsx): follow,
// the same eight swatches (src/dock/barColour.ts BAR_SWATCHES), or any colour from the picker.
const BAR_SWATCHES = [["#0b0b0f", "Black"], ["#1f2430", "Graphite"], ["#f4f4f5", "White"], ["#1e3a8a", "Navy"], ["#14532d", "Forest"], ["#4c1d95", "Violet"], ["#7f1d1d", "Wine"], ["#c2410c", "Ember"]];
const PIPETTE = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m2 22 1-1h3l9-9M3 21v-3l9-9M15 6l3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3z"/></svg>`;
const barColour = (id, label, follow, which) => `<div class="dk-row"><p class="dk-rl" id="${id}-l">${esc(label)}</p><div class="bc" id="${id}" role="radiogroup" aria-labelledby="${id}-l" data-bar="${which}"><button type="button" role="radio" class="bc-follow" aria-checked="true" data-hex="" data-weight="light">${esc(follow)}</button>${BAR_SWATCHES.map(([hex, n]) => `<button type="button" role="radio" class="bc-sw" aria-checked="false" aria-label="${esc(n)}" data-hex="${hex}" data-name="${esc(n)}" style="--c:${hex}" data-weight="light"></button>`).join("")}<label class="bc-sw bc-any" data-name="Your colour"><span class="bc-anyc"></span>${PIPETTE}<input type="color" value="#1f2430" aria-label="${esc(label)}: any colour"></label></div></div>`;
const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen"];
const word = (n) => WORDS[n] ?? String(n);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const PICK_ACCENTS = [["", "Theme's own"], ["#FAFAFA", "Snow"], ["#818CF8", "Iris"], ["#38BDF8", "Sky"], ["#34D399", "Mint"], ["#FBBF24", "Amber"], ["#FB923C", "Tangerine"], ["#FB7185", "Coral"], ["#C084FC", "Violet"]];
const CHECK_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`;
const inkOn = (h) => { const n = parseInt(h.slice(1, 7), 16); return (((n >> 16) & 255) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 150 ? "#09090b" : "#fafafa"; };
const radio = (i, inner, cls, extra = "") => `<button type="button" role="radio" class="${cls}" aria-checked="${i === 0}" tabindex="${i ? -1 : 0}"${extra}>${inner}</button>`;
// The Dock widget's capabilities, as one short line of chips.
const DOCK_CHIPS = (n) => [`${cap(word(n))} styles`, "Any edge", "Live window previews", "Calm attention", "Magic from the dock", "Settings joined to the dock"];
// Scenes of the real BrowserSurface (tools/parity/browser/entry.tsx).
const S = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
// The Lens Browser section: the real browser with Lens home on (browser.html?site=1&home=1), a guided tour
// that rings one real part at a time, and the browser's real setup (the states live in
// tools/parity/browser/entry.tsx, the tour and captions in docs/site/js/exhibits.js). Keep the facts true on main (docs/LENS_BROWSER.md,
// src/lensmagic/brand.ts, src-tauri/src/browser/import/mod.rs).
// The tour's controls and the setup button (bold strokes, like the app's icons).
const BW = (d) => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const BW_IC = {
  back: BW(`<path d="m15 18-6-6 6-6"/>`),
  next: BW(`<path d="m9 18 6-6-6-6"/>`),
  pause: BW(`<path d="M9 5v14M15 5v14"/>`).replace("<svg", `<svg class="bw-i-pause"`),
  resume: BW(`<path d="M7 5.5v13a1 1 0 0 0 1.5.86l10.6-6.5a1 1 0 0 0 0-1.72L8.5 4.64A1 1 0 0 0 7 5.5z"/>`).replace("<svg", `<svg class="bw-i-resume"`),
  setup: BW(`<circle cx="13.5" cy="6.5" r="1.5"/><circle cx="17.5" cy="10.5" r="1.5"/><circle cx="8.5" cy="7.5" r="1.5"/><circle cx="6.5" cy="12.5" r="1.5"/><path d="M12 2a10 10 0 0 0 0 20 2.5 2.5 0 0 0 2-4 2.5 2.5 0 0 1 2-4h2a4 4 0 0 0 4-4c0-4.4-4.5-8-10-8z"/>`),
};
// "Where tabs go": the browser's own Layout presets (src/browser/layout.ts PRESETS, same ids, names and lines),
// as small pictures of the frame. Picking one lays it on the live browser above (docs/site/js/exhibits.js).
const LG = (d) => `<svg viewBox="0 0 30 22" width="34" height="25" fill="currentColor" aria-hidden="true"><rect x=".75" y=".75" width="28.5" height="20.5" rx="3.5" fill="none" stroke="currentColor" stroke-width="1.5"/>${d}</svg>`;
// Tabs are solid, the address bar and the pane are faint.
const T = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.2"/>`;
const A = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.2" opacity=".38"/>`;
const BW_LAYOUTS = [
  ["lens", "Lens", "Tabs in the pane, plus a slim row under the address bar.", LG(A(3, 3, 7, 16) + T(4.5, 5, 4, 2.4) + T(4.5, 9, 4, 2.4) + A(12, 3, 15, 3) + T(12, 8, 6, 2.4) + T(19.5, 8, 6, 2.4))],
  ["top", "Tabs on top", "A strip of tabs across the top, the address bar under it.", LG(T(3, 3, 7, 3) + T(11, 3, 7, 3) + T(19, 3, 5, 3) + A(3, 8, 24, 3))],
  ["side", "Side tabs", "Tabs down the side, the address bar across the top.", LG(A(3, 3, 24, 3) + T(3, 8, 6, 2.6) + T(3, 12, 6, 2.6) + T(3, 16, 6, 2.6))],
  ["sidebar", "Sidebar", "Everything in the pane, the page in a frame beside it.", LG(A(3, 3, 7, 3) + T(3, 8, 7, 2.6) + T(3, 12, 7, 2.6) + `<rect x="12.5" y="3.5" width="14" height="15" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.3" opacity=".6"/>`)],
  ["compact", "Compact", "One slim row: the address, then tab icons.", LG(A(3, 3, 12, 3.4) + T(17, 3, 3, 3.4) + T(21.5, 3, 3, 3.4))],
  ["rail", "Icon rail", "A narrow rail of tab icons, the address bar across the top.", LG(A(8, 3, 19, 3) + T(3, 3, 3, 3) + T(3, 8, 3, 3) + T(3, 13, 3, 3))],
];
const BROWSER_FACTS = ["Built from scratch, on the engine Windows already has", "Moves in from Chrome, Edge, Firefox, Arc and more", "Any AI you like, or none", "No telemetry, ever"];
// What Lens Browser does differently, true on main today (docs/BROWSER_AAA.md, docs/LENS_BROWSER.md,
// docs/BROWSER_RESEARCH.md for what other AI browsers do).
const WHY_MOBILE = [
  [S('<rect x="2" y="5" width="20" height="13" rx="2"/><path d="M8 21h8M12 18v3"/><path d="M9 10.5l2 2 4-4"/>'), "Your desktop, sideways", "Turn your phone and your whole screen fills it, live. Tap to click, drag windows, pinch to zoom, type into anything."],
  [S('<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>'), "Message Lens", "Ask what's open, find a file or tidy your windows. Lens does it on your PC and tells you how it went."],
  [S('<path d="M12 8V4H8"/><rect x="4" y="8" width="16" height="12" rx="2"/><path d="M2 14h2M20 14h2M15 13v2M9 13v2"/>'), "Answer your agents", "When Lens, Claude or TribeCode needs your OK, your phone gets it too. Allow it, turn it down, or stop a run."],
  [S('<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/>'), "A remote too", "Trackpad, keys, music and slides, all under Remote."],
  [S('<path d="M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/>'), "Sealed and local", "Home Wi-Fi only. Every message is encrypted with a key that never crosses the network."],
  [S('<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/>'), "Scan, and you're in", "No app and no account. Point your camera at the QR code and Lens opens in your phone's browser."],
];
// The Dock: what it does (docs/brain/FEATURES.md › Desktop shell and docks). Shown as tiles when the
// hero desk is on; the Dock widget shows DOCK_CHIPS instead.
export const DOCK_CAPS = [
  [S('<rect x="3" y="15" width="18" height="5" rx="2.5"/><rect x="6" y="5" width="12" height="6" rx="2"/>'), "Ten styles", "Floating by default; Taskbar, Slim, Studio, Minimal, Split, Islands, Unified and two with their own packs."],
  [S('<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M7 21v-3h10v3M3 7h3v10H3"/>'), "Any edge", "Bottom, top, left or right, with auto-hide that always comes back."],
  [S('<rect x="4" y="4" width="16" height="10" rx="2"/><path d="M9 18h6M12 14v4"/>'), "Live window previews", "Hover a running app to see its windows, anchored to the icon."],
  [S('<circle cx="12" cy="12" r="3"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4"/>'), "Attention, calmly", "An app that needs you flashes once, bounces once, and stays highlighted until you look."],
  [S('<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/>'), "Magic from the dock", "Right-click any icon: a new window, run as admin, window controls, and the Lens menu."],
  [S('<rect x="5" y="4" width="14" height="11" rx="2"/><rect x="8" y="16" width="8" height="4" rx="2"/>'), "Settings and Search, joined", "They open from the dock as one shape, each at its own size, with a × and Esc to close."],
];
// The agentic exhibit's action trail: what the Lens cursor does, and which steps wait for you.
const AGENT_PLAN = [
  ["You say it", "“Book Friday dinner for four”", "runs"],
  ["Lens opens the browser", "From the Dock, then the search", "runs"],
  ["Lens finds a table", "Harbor & Vine, free at 8:00", "runs"],
  ["You say yes", "Booking waits for your OK", "ask"],
];
// The small apps, all real Lens surfaces: [id, name, line, picture, opens on the desk?].
const SMALL = [
  ["music", "Lens Music", "Now Playing for any app", "surface-music", true],
  ["cleaner", "Lens Cleaner", "Free space safely, undo in one click", "surface-cleaner", true],
  ["notes", "Notes", "Checklists and stickies", "core-notes", true],
  ["feeds", "Lens Feeds", "Your feeds in calm columns", "surface-feeds", false],
  ["messages", "Lens Messages", "Every inbox, one list", "surface-messages", false],
  ["thumbdesk", "ThumbDesk", "The PC from a controller", "shot-thumbdesk-studio", false],
];
const CORE = [["monitor", "Monitor", "What's slowing your PC"], ["timer", "Timer", "Timers, pomodoro, alarms"], ["notes", "Notes", "Checklists and stickies"], ["calculator", "Calculator", "Units and history"], ["color", "Color", "Pick any pixel"], ["power", "Power", "Battery health"], ["network", "Network", "Who's using the network"], ["clipboard", "Clipboard", "History, pins"], ["startup", "Startup", "What runs at sign-in"]];
// What a card's pop-out says under its picture: three short descriptors each.
const POP = {
  music: ["Now Playing for Spotify, browsers and any app that reports media", "Play, skip and scrub from the dock, the top bar or the music card", "Album colours tint the card; lyrics when the app shares them"],
  cleaner: ["Finds caches, temp files and leftovers worth removing", "Shows what each item is before anything goes", "One click undoes a clean-up"],
  notes: ["Checklists, notes and stickies on the desktop", "Pin a note above your windows", "Saved on your PC, no account"],
  feeds: ["RSS, YouTube and news in calm columns", "No algorithm: newest first, your sources only", "Read later and offline"],
  messages: ["Your inboxes in one list", "Reply from Lens, open in the real app when you need it", "Quiet hours and per-chat mutes"],
  thumbdesk: ["Drive the whole PC with a game controller", "On-screen keyboard, mouse and app launcher", "From the makers of Lens"],
  monitor: ["CPU, memory, disk and network at a glance", "Names what is slowing your PC right now", "End or pause a busy app in one click"],
  timer: ["Timers, a pomodoro and alarms", "Shows its countdown in the top bar", "Rings even when its window is closed"],
  calculator: ["Maths, unit and currency conversions", "Keeps a history you can copy from", "Type sums straight into Lens Command too"],
  color: ["Pick any pixel on any screen", "Copy as HEX, RGB or HSL", "Keeps the colours you picked"],
  power: ["Battery health and wear", "What used the most power today", "Power plans in one switch"],
  network: ["Which apps are using the network", "Live speed and data used", "Wi-Fi details and a quick speed check"],
  clipboard: ["Everything you copied, searchable", "Pin the snippets you reuse", "Clear it any time; never leaves your PC"],
  startup: ["What runs when you sign in", "How much each one slows start-up", "Turn one off, and back on, in a click"],
  "backdrop-lab": ["Animated gradient wallpapers", "Set it live or save it into a theme", "Light on power, pauses for games"],
  snip: ["Capture a window, an area or the screen", "Blur what's private, mark it up", "Copy, save or send it on"],
  shelf: ["A clipboard for everything you collect", "Drop files, links, text and images on it", "Drag them back out where you need them"],
  voice: ["Hold a key and speak", "“Lens, tile my windows”, “open Music”, “dark mode”", "Speech stays on your PC unless you pick a cloud model"],
};
/** "Small tools, built in." (was "And the extras"): one stage, a list beside it. Lines and points come from content/features.mjs. */
// One glyph per extra, drawn like Lens's own app icons: a bold white line on a matte tile.
const XT_ICON = {
  snip: `<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.1 8.1 12 12M20 4 8.1 15.9M14.8 14.8 20 20"/>`,
  shelf: `<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2M9 12h6M9 16h4"/>`,
  voice: `<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3ZM19 10v2a7 7 0 0 1-14 0v-2M12 19v3"/>`,
  mini: `<path d="M15 6v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3"/>`,
  rightclick: `<path d="M9 9l5 12 1.8-5.2L21 14ZM7.2 2.2 8 5.1M5.1 8l-2.9-.8M14 4.1 12 6M6 12l-1.9 2"/>`,
  focus: `<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><rect x="7.5" y="7.5" width="9" height="9" rx="1.5"/>`,
  pointers: `<path d="M4 4l7.1 17 2.5-7.4L21 11.1zM18 3v4M16 5h4"/>`,
  guide: `<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>`,
};
const EXTRAS = [
  { id: "snip", name: "Lens Snip", clip: "snip", poster: "poster-snip.webp", line: "Capture, blur what's private, mark it up, send it.", points: ["Region, window or screen, with a loupe", "Suggests blurring e-mails, API keys and card-like numbers it finds", "One key to copy, pin to the screen or add to the Shelf"] },
  { id: "shelf", name: "The Shelf", clip: "shelf-packs", poster: "poster-shelf-packs.webp", line: "A clipboard for everything you collect.", points: ["Keeps selections, pages, files and transcripts", "Drop things on it, drag them back out where you need them", "Clipboard history is encrypted and skips password managers"] },
  { id: "voice", name: "Voice", clip: "voice", poster: "poster-voice.webp", line: "Hold a key and say “Lens, tile my windows”.", points: ["Windows, apps, themes, volume and timers, with confirm and undo", "Speech is recognised on your PC", "“Hey Lens” is opt-in and pauses in calls and games"] },
  { id: "mini", name: "Lens Mini", clip: "command-mini", poster: "poster-command-mini.webp", line: "A command bar that opens at your pointer.", points: ["Opens where your pointer is", "Expands into Lens Command", "One thread for answers, actions and approvals"] },
  { id: "rightclick", name: "Right-click", clip: "right-click", poster: "poster-right-click.webp", line: "One menu everywhere, fitted to what you clicked.", points: ["Works in the browser and in File Explorer", "Summarise, translate or add to the Shelf", "Or pack what you clicked as context for Claude"] },
  { id: "focus", name: "Focus borders", clip: "focus-borders", poster: "poster-focus-borders.webp", line: "The window you're in stands out.", points: ["Dims the windows you're not using", "A solid or gradient border on the active one", "Full-screen apps and games are left alone"] },
  { id: "pointers", name: "Pointer effects", clip: "cursor-effects", poster: "cursor-effects.webp", line: "Glow trails and click ripples in your accent.", points: ["Six pointer families, sharp from 32 to 128 px", "Click ripples, trails, a spotlight and shake to find", "Your original pointers are saved first, and one button puts them back"] },
  { id: "guide", name: "Ask Lens", clip: "guide", poster: "guide.webp", line: "Answers “how do I…” and shows you where.", points: ["An offline index of every setting, theme and shortcut", "Show me opens the right Settings tab and highlights the setting", "Eleven short lessons that notice when you've done each step"] },
];
const SUITE = ["artcraft", "wordcraft", "deckcraft", "gridcraft"];
const PICKS = ["thumbdesk", "concat", "degenview", "ollama", "obs-studio", "krita", "blender", "affine"];
const LINES = {
  artcraft: "Image and video, with controllable AI", wordcraft: "Documents", deckcraft: "Slides", gridcraft: "Spreadsheets",
  thumbdesk: "The whole PC from a controller. From the makers of Lens",
  concat: "A local-first video editor with AI captions", degenview: "Charting in Rust. Charts and paper trading only", ollama: "Run AI models on your PC", "obs-studio": "Record and stream",
  krita: "Digital painting", blender: "3D, animation, video", affine: "Notes, docs and whiteboards", excalidraw: "Hand-drawn diagrams",
};
const GH = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.9 1.52 2.34 1.08 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.02a9.6 9.6 0 0 1 5 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.38.2 2.4.1 2.65.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.69-4.57 4.93.36.31.68.92.68 1.86v2.75c0 .27.18.58.69.48A10 10 0 0 0 12 2z"/></svg>`;
// Original OS glyphs (not the vendors' logos): a four-pane window, the ⌘ key, a penguin.
export const OS_ICON = {
  windows: `<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><rect x="3" y="3" width="8.4" height="8.4" rx="1.4"/><rect x="12.6" y="3" width="8.4" height="8.4" rx="1.4"/><rect x="3" y="12.6" width="8.4" height="8.4" rx="1.4"/><rect x="12.6" y="12.6" width="8.4" height="8.4" rx="1.4"/></svg>`,
  mac: `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M9 9V6.5A2.5 2.5 0 1 0 6.5 9H9zm0 0h6m-6 0v6m6-6V6.5A2.5 2.5 0 1 1 17.5 9H15zm0 0v6m0 0h2.5a2.5 2.5 0 1 1-2.5 2.5V15zm0 0H9m0 0v2.5A2.5 2.5 0 1 1 6.5 15H9z"/></svg>`,
  linux: `<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M12 2.5c-2.6 0-4 2.2-4 5 0 1.3.3 2.3-.6 3.7C6.2 13 5 14.8 5 17c0 1 .3 1.8.8 2.4-.9.4-1.3 1-1 1.6.4.8 2 .7 3.4.4.9.4 2.2.6 3.8.6s2.9-.2 3.8-.6c1.4.3 3 .4 3.4-.4.3-.6-.1-1.2-1-1.6.5-.6.8-1.4.8-2.4 0-2.2-1.2-4-2.4-5.8-.9-1.4-.6-2.4-.6-3.7 0-2.8-1.4-5-4-5zm-1.6 4.2c.5 0 .8.5.8 1.1s-.3 1.1-.8 1.1-.8-.5-.8-1.1.3-1.1.8-1.1zm3.2 0c.5 0 .8.5.8 1.1s-.3 1.1-.8 1.1-.8-.5-.8-1.1.3-1.1.8-1.1zM12 9.6c.9 0 1.9.5 1.9.9 0 .5-1 1.1-1.9 1.1s-1.9-.6-1.9-1.1c0-.4 1-.9 1.9-.9zM9.3 13.5c.8.7 1.7 1 2.7 1s1.9-.3 2.7-1c.8 1.2 1.3 2.4 1.3 3.6 0 2-1.7 2.8-4 2.8s-4-.8-4-2.8c0-1.2.5-2.4 1.3-3.6z"/></svg>`,
};
export const fmtStars = (n) => (n == null ? "" : n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : String(n));

// Lens Buddy's beta preview on the home page, under the hero: a small Buddy maker. A live Buddy
// (js/lensbuddy.js, the same figure Lens draws) on the left, five steps on the right (body, look,
// hair, what it wears, its name), each pick shown on the figure at once (js/homebuddy.js). It ends
// on the full studio (buddy.html). Built only with LENS_SITE_BUDDY=1, like the Buddy page.
// The looks here are the ones Lens shows (SHOWN_LOOKS in src/buddy/looks.ts: clay is held back).
const BUDDY_MOVES = [["hello", "Wave"], ["dance", "Dance"], ["cheer", "Cheer"], ["bow", "Bow"]];
const BUDDY_STEPS = [["Body", "Pick a body"], ["Look", "Pick a look"], ["Hair", "Pick its hair"], ["Wear", "Dress it up"], ["Name", "Give it a name"]];
const BUDDY_BODIES = [["ray", "Broad", "Square shoulders, a steady stance."], ["iris", "Slender", "Narrower shoulders, finer arms and legs."]];
const BUDDY_LOOKS = [
  ["nebula", "Nebula"],
  ["aurora", "Aurora"],
  ["hologram", "Hologram"],
  ["neon", "Neon"],
  ["tide", "Tide"],
  ["ember", "Ember"],
  ["dusk", "Dusk"],
  ["smoke", "Smoke"],
  ["chrome", "Chrome"],
  ["gilded", "Gilded"],
  ["obsidian", "Obsidian"],
  ["blueprint", "Blueprint"],
];
const BUDDY_HAIR = [["none", "None"], ["crop", "Crop"], ["bob", "Bob"], ["waves", "Waves"], ["pony", "Ponytail"], ["bun", "Bun"], ["long", "Long"]];
const BUDDY_SLOTS = [["head", "Head"], ["face", "Face"], ["neck", "Neck"], ["back", "Back"], ["hand", "Hand"]];
const BUDDY_WEAR = {
  head: [["cap", "Cap"], ["beanie", "Beanie"], ["tophat", "Top hat"], ["crown", "Crown"], ["party", "Party hat"], ["halo", "Halo"], ["headphones", "Headphones"], ["bow", "Bow"], ["antenna", "Antenna"], ["flower", "Flower"]],
  face: [["glasses", "Glasses"], ["shades", "Shades"], ["monocle", "Monocle"]],
  neck: [["scarf", "Scarf"], ["bowtie", "Bow tie"], ["tie", "Tie"], ["pendant", "Pendant"]],
  back: [["cape", "Cape"], ["backpack", "Backpack"], ["wings", "Wings"]],
  hand: [["magnifier", "Magnifier"], ["mug", "Mug"], ["balloon", "Balloon"], ["wand", "Wand"], ["lantern", "Lantern"], ["book", "Book"]],
};
const bdcPick = (group, list, on, extra = "") => list.map(([id, label], i) => `<button type="button" role="radio" class="bdc-opt" data-${group}="${id}" aria-checked="${id === on}" tabindex="${id === on || (!on && i === 0) ? 0 : -1}"${extra}>${label}</button>`).join("");
const BUDDY_BETA = `<section id="f-buddy" class="sec xsec bdb-sec" aria-labelledby="f-buddy-h">
  <div class="inner">
    <div class="head center"><p class="kicker"><b class="beta-chip">Beta preview</b></p><h2 id="f-buddy-h">Make your Buddy.</h2><p>A little figure that keeps you company on your desktop. It looks at you, shows what Lens is doing, and answers when you talk to it. Make one here: every pick shows on it at once.</p></div>
    <div class="bdc" id="bdc">
      <div class="bdc-stage">
        <div class="bdb-figure" id="bdb-figure" role="img" aria-label="Your Buddy. It looks at your pointer; drag it to turn it round."></div>
        <p class="bdc-tag"><b id="bdc-name">Buddy</b><span class="bdc-turn" aria-hidden="true">Drag to turn it round</span></p>
        <p class="meta bdb-none" id="bdb-none" hidden>This browser can't draw the Buddy (it needs WebGL 2). It will still run in Lens.</p>
        <div class="bdb-keys" role="group" aria-label="Try a move">${BUDDY_MOVES.map(([id, l]) => `<button type="button" class="sb-btn" data-move="${id}">${l}</button>`).join("")}</div>
      </div>
      <div class="bdc-flow">
        <div class="bdc-steps" role="tablist" aria-label="Buddy steps">${BUDDY_STEPS.map(([n], i) => `<button type="button" role="tab" class="bdc-st" id="bdc-t-${i}" aria-controls="bdc-p-${i}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}"><span class="bdc-sn" aria-hidden="true">${i + 1}</span>${n}</button>`).join("")}</div>
        <div class="bdc-panels">
          <div class="bdc-p" role="tabpanel" id="bdc-p-0" aria-labelledby="bdc-t-0">
            <h3>${BUDDY_STEPS[0][1]}</h3>
            <div class="bdc-bodies" role="radiogroup" aria-label="Body">${BUDDY_BODIES.map(([id, n, line], i) => `<button type="button" role="radio" class="bdc-card" data-who="${id}" aria-checked="${i === 0}" tabindex="${i === 0 ? 0 : -1}"><b>${n}</b><span>${line}</span></button>`).join("")}</div>
          </div>
          <div class="bdc-p" role="tabpanel" id="bdc-p-1" aria-labelledby="bdc-t-1" hidden>
            <h3>${BUDDY_STEPS[1][1]}</h3>
            <div class="bdc-looks" role="radiogroup" aria-label="Look">${BUDDY_LOOKS.map(([id, n], i) => `<button type="button" role="radio" class="bdc-look" data-look="${id}" aria-checked="${i === 0}" tabindex="${i === 0 ? 0 : -1}"><i class="bdc-sw bdc-sw-${id}" aria-hidden="true"></i>${n}</button>`).join("")}</div>
            <p class="bdc-line" id="bdc-look-line">The Lens cloud, in the shape of a body.</p>
          </div>
          <div class="bdc-p" role="tabpanel" id="bdc-p-2" aria-labelledby="bdc-t-2" hidden>
            <h3>${BUDDY_STEPS[2][1]}</h3>
            <div class="bdc-opts" role="radiogroup" aria-label="Hair">${bdcPick("hair", BUDDY_HAIR, "none")}</div>
          </div>
          <div class="bdc-p" role="tabpanel" id="bdc-p-3" aria-labelledby="bdc-t-3" hidden>
            <h3>${BUDDY_STEPS[3][1]}</h3>
            ${BUDDY_SLOTS.map(([slot, label]) => `<div class="bdc-row"><p class="bdc-rl" id="bdc-w-${slot}">${label}</p><div class="bdc-opts" role="radiogroup" aria-labelledby="bdc-w-${slot}">${bdcPick("wear", [["none", "Nothing"], ...BUDDY_WEAR[slot]], "none", ` data-slot="${slot}"`)}</div></div>`).join("")}
          </div>
          <div class="bdc-p" role="tabpanel" id="bdc-p-4" aria-labelledby="bdc-t-4" hidden>
            <h3>${BUDDY_STEPS[4][1]}</h3>
            <label class="bdc-namebox"><span class="bdc-rl">Name</span><input id="bdc-input" type="text" maxlength="20" autocomplete="off" spellcheck="false" placeholder="Buddy"></label>
            <p class="bdc-line">Call it what you like. It's kept on this page only.</p>
          </div>
          <div class="bdc-p bdc-done" id="bdc-p-5" role="region" aria-labelledby="bdc-done-h" hidden>
            <h3 id="bdc-done-h">Say hi to <span id="bdc-done-name">Buddy</span>.</h3>
            <ul class="bdc-sum" id="bdc-sum"></ul>
            <div class="bdc-go"><a class="btn primary" href="buddy.html">Open the full studio</a><button type="button" class="btn" id="bdc-again">Start again</button></div>
            <p class="dl-fine">The full studio adds shape, eyes, colours for what it wears, and talking to it. Lens Buddy is coming to Lens 0.7.5 as a beta preview.</p>
          </div>
        </div>
        <div class="bdc-foot"><button type="button" class="btn bdc-back" hidden>Back</button><span class="bdc-gap"></span><button type="button" class="btn primary bdc-next">Next</button></div>
      </div>
    </div>
  </div>
</section>
`;

export function home(o) {
  // A stage reserves its room before its frames load (no layout shift).
  return homeHtml(o).replace(/data-w="(\d+)" data-h="(\d+)"/g, (m, w, h) => `${m} style="aspect-ratio:${w}/${h}"`);
}
function homeHtml({ version = "", credits = null, visionHref, apps = {}, catalog = [], packs = [], stars = null, dockStyles = [], dockFinishes = { families: [], finishes: [], edges: [] } }) {
  void packs;
  const PAUSE = `<button type="button" class="sb-btn x-pause" data-xpause aria-pressed="false"><svg class="i-pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6v12M15 6v12"/></svg><svg class="i-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10-6.5z"/></svg><span class="sr">Pause</span></button>`;
  // The caption strip under each exhibit: a solid matte bar, the step's label and one clear sentence.
  const xbar = (label, [step, first]) => `<div class="xbar"><p class="xcap" aria-live="off"><span class="xcap-n"><span class="xcap-k">1 of 3</span><span class="xcap-l">${esc(step)}</span></span><span class="xcap-t">${esc(first)}</span></p><span class="xdots" aria-hidden="true"><i class="on"></i><i></i><i></i></span>${PAUSE.replace('<span class="sr">Pause</span>', `<span class="sr">Pause ${esc(label)}</span>`)}</div>`;
  return `
<section class="hero" aria-labelledby="hero-h">
  <div class="inner hero-copy">
    <span class="hero-logo hero-mark" data-logo data-speed="0.8" data-site="./"><img class="poster" src="brand/lens-logo.svg" alt="The Lens logo: a silver lens holding a rainbow nebula" width="144" height="144" fetchpriority="high"></span>
    <h1 id="hero-h">The <span class="lens-rainbow">everything</span> <span class="nowrap">open-source desktop.</span></h1>
    <p class="lede">A Dock, Top Bar, launcher, browser, music player and themes, with the AI you pick, in one free app for Windows 10 and 11.</p>
    <div class="actions">
      <a class="btn primary hero-dl" data-dl href="download.html">${OS_ICON.windows}<span class="lbl">Download for Windows</span></a>
      <a class="btn ghost hero-gh" href="${REPO}">${GH}<span>View on GitHub</span>${stars != null ? `<span class="stars" aria-label="${stars} stars">★ ${fmtStars(stars)}</span>` : ""}</a>
    </div>
    <p class="dl-more" aria-label="Other ways to install"><a href="${REPO}/releases">Installer .exe &amp; .msi</a><a href="download.html#platforms">Build from source</a></p>
    <p class="dl-fine">${version ? `<b class="beta-chip">Beta ${esc(version)}</b> · ` : ""}Windows 10 &amp; 11 · free and open source · <a href="download.html#platforms">winget, .zip, macOS and Linux are coming</a></p>
  </div>
  ${HERO_DESK ? `<div class="stage-wrap">
    <div class="stage" id="stage">
      <div id="desk-host" class="desk-host"></div>
      <div class="sc-bar" id="sc-bar">
        <div class="sc-cap" aria-live="off"><span class="sc-n">The Dock</span><span class="sc-t">Every window here is the real Lens app on sample data.</span></div>
        <div class="sc-ctl">
          <span class="sc-dots" aria-hidden="true"></span>
          <button type="button" class="sb-btn sc-play" data-play aria-pressed="false"><svg class="i-pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6v12M15 6v12"/></svg><svg class="i-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10-6.5z"/></svg><span class="lbl">Pause</span></button>
          <button type="button" class="sb-btn sb-fs" data-fs aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 15v5h-5M15 4h5v5M9 20H4v-5"/></svg><span class="lbl">Fullscreen</span></button>
        </div>
      </div>
    </div>
    <div class="sc-tabs" id="sc-tabs" role="tablist" aria-label="What the demo shows"></div>
  </div>` : ""}
</section>

${SITE_BUDDY ? BUDDY_BETA : ""}
<link rel="stylesheet" href="media/dock-finishes.css">
<section id="f-dock" class="sec xsec feature dockw-sec" aria-labelledby="f-dock-h">
  <div class="inner">
    <div class="head center"><p class="kicker kicker-lg"><span class="k-ic k-mark k-dock">${DOCK_MARK}</span>The Magic Dock</p><h2 id="f-dock-h">Make the dock yours.</h2><p>The real Lens Dock and Top Bar, live. Your music sits in the Dock, and the Top Bar turns see-through under the pointer so clicks reach the app behind. Pick a type, a material, a size and how it feels.</p></div>
    <div class="dk" id="dockw">
      <div class="dk-stage"><div id="dock-desk" class="desk-host"></div></div>
      <div class="dk-flow">
        <div class="dk-steps" role="tablist" aria-label="Dock steps">${DK_STEPS.map(([n], i) => `<button type="button" role="tab" class="dk-st" id="dk-t-${i}" aria-controls="dk-p-${i}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}"><span class="dk-sn" aria-hidden="true"><b>${i + 1}</b>${CHECK_SVG}</span><span class="dk-sl">${esc(n)}</span></button>`).join("")}</div>
        <div class="dk-panels">
          <div class="dk-p" role="tabpanel" id="dk-p-0" aria-labelledby="dk-t-0" data-step="0">
            <div class="dk-ph"><h3 id="dw-style-l">${esc(DK_STEPS[0][1])}</h3><p class="dw-hint" id="dw-style-hint" aria-hidden="true">${esc(dockStyles[0]?.description ?? "")}</p></div>
            <div class="dw-cards dw-styles" id="dw-styles" role="radiogroup" aria-labelledby="dw-style-l"><span class="dw-ind" aria-hidden="true"></span>${dockStyles.map((d, i) => radio(i, `<span class="dw-pic">${d.svg}</span><span class="dw-name">${esc(d.label)}</span><span class="dw-mark" aria-hidden="true">${CHECK_SVG}</span>`, "dw-card dw-style", ` data-id="${d.id}" data-style="${d.style}" data-label="${esc(d.label)}" data-line="${esc(d.description)}" data-rec="${d.recommendedIconSize ?? 40}"${d.shape ? ` data-shape="${d.shape}"` : ""}${d.pack ? ` data-pack="${d.pack}"` : ""} aria-describedby="dw-d-${d.id}" data-weight="medium"`)).join("")}</div>
            <div hidden>${dockStyles.map((d) => `<span id="dw-d-${d.id}">${esc(d.description)}</span>`).join("")}</div>
          </div>
          <div class="dk-p" role="tabpanel" id="dk-p-1" aria-labelledby="dk-t-1" data-step="1" hidden>
            <div class="dk-ph"><h3>${esc(DK_STEPS[1][1])}</h3><p class="dw-hint" id="dw-fin-hint" aria-hidden="true">${dockFinishes.finishes.length} materials, on any type</p></div>
            <div class="dw-tabs" id="dw-fin-tabs" role="tablist" aria-label="Material families">${dockFinishes.families.map((fam, i) => `<button type="button" role="tab" class="dw-tab" id="dw-tab-${fam.id}" aria-controls="dw-fam-${fam.id}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-fam="${fam.id}">${esc(fam.label)}<span class="dw-tab-dot" aria-hidden="true"></span></button>`).join("")}</div>
            <div class="dw-fins" id="dw-fins">${dockFinishes.families.map((fam, i) => `<div class="dw-tiles" role="radiogroup" id="dw-fam-${fam.id}" aria-labelledby="dw-tab-${fam.id}" data-fam="${fam.id}"${i === 0 ? "" : " hidden"}>${dockFinishes.finishes.filter((f) => f.family === fam.id).map((f) => `<button type="button" role="radio" class="dw-tile" data-finish="${f.id}" data-label="${esc(f.label)}" data-line="${esc(f.description)}" aria-checked="${f.id === "matte"}" tabindex="${f.id === "matte" ? 0 : -1}">${finChip(f.id === "classic" ? "df-classic" : `df-on df-${f.id}${f.ink && f.ink !== "theme" ? ` df-ink-${f.ink}` : ""}`)}<span class="dw-tile-l">${esc(f.label)}</span></button>`).join("")}</div>`).join("")}</div>
            ${seg("dw-rims", "Rim", dockFinishes.edges.map((e) => [e.id, e.id === "none" ? "None" : e.label, e.id === "none" ? "No extra rim." : e.description]), "none", "rim")}
            ${barColour("dw-dockc", "Dock colour", "From the material", "dock")}
            ${barColour("dw-barc", "Top Bar colour", "Same as the Dock", "bar")}
          </div>
          <div class="dk-p" role="tabpanel" id="dk-p-2" aria-labelledby="dk-t-2" data-step="2" hidden>
            <div class="dk-ph"><h3>${esc(DK_STEPS[2][1])}</h3></div>
            ${seg("dw-size", "Icons", DK_SIZES, "m")}
            ${seg("dw-space", "Spacing", DK_SPACING, "normal")}
            <div class="dk-row"><p class="dk-rl" id="dw-edge-l">Edge</p><div class="dw-cards dw-edges" id="dw-edges" role="radiogroup" aria-labelledby="dw-edge-l"><span class="dw-ind" aria-hidden="true"></span>${DOCK_EDGES.map(([id, n, line], i) => radio(i, `<span class="dw-pic">${edgeSvg(id)}</span><span class="dw-name">${esc(n)}</span>`, "dw-card dw-edge", ` data-edge="${id}" data-label="${esc(n)}" data-line="${esc(line)}" data-weight="medium"`)).join("")}</div></div>
          </div>
          <div class="dk-p" role="tabpanel" id="dk-p-3" aria-labelledby="dk-t-3" data-step="3" hidden>
            <div class="dk-ph"><h3>${esc(DK_STEPS[3][1])}</h3><p class="dw-hint">Every change shows on the dock above.</p></div>
            ${seg("dw-mag", "Magnify", DK_MAG, "off")}
            ${seg("dw-launch", "On click", DK_LAUNCH, "lift")}
            ${seg("dw-run", "Running", DK_MARKS, "line")}
            <div class="dk-row"><p class="dk-rl" id="dw-acc-l">Accent</p><div class="dw-acc" id="dw-acc" role="radiogroup" aria-labelledby="dw-acc-l">${PICK_ACCENTS.map(([h, n], i) => radio(i, CHECK_SVG, h ? "" : "auto", ` data-acc="${h}" data-name="${esc(n)}" aria-label="${esc(n)}" style="--c:${h || "#fafafa"};--on:${inkOn(h || "#fafafa")}"`)).join("")}</div></div>
          </div>
          <div class="dk-p dk-done" id="dk-p-4" data-step="4" role="region" aria-labelledby="dk-done-h" hidden>
            <div class="dk-ph"><h3 id="dk-done-h">That's your dock.</h3><p class="dw-hint">Every pick here is a setting in Lens, under Dock &amp; Bar.</p></div>
            <ul class="dk-sum" id="dk-sum" aria-label="Your picks"></ul>
            <div class="dk-done-go"><a class="btn primary" href="download.html">Get Lens</a><button type="button" class="btn ghost" id="dk-again">Start over</button></div>
          </div>
        </div>
        <div class="dk-foot">
          <p class="dw-info" id="dock-info" aria-live="polite"><span class="dw-info-t"><b>${esc(dockStyles[0]?.label ?? "Floating")}</b>. ${esc(dockStyles[0]?.description ?? "")}</span></p>
          <div class="dk-nav"><button type="button" class="btn ghost dk-back" disabled>Back</button><button type="button" class="btn primary dk-next">Next: ${esc(DK_STEPS[1][0])}</button></div>
        </div>
      </div>
    </div>
    <ul class="dw-chips" aria-label="What the dock does">${DOCK_CHIPS(dockStyles.length).map((c) => `<li>${esc(c)}</li>`).join("")}</ul>
  </div>
</section>

<section id="f-browser" class="sec xsec feature bw-sec" aria-labelledby="f-browser-h">
  <div class="inner">
    <div class="head center"><p class="kicker"><span class="k-ic">${IC.browser}</span>Lens Browser</p><h2 id="f-browser-h">A browser that's part of your desktop.</h2><p>Your sites, tabs and chats with Lens, all in one sidebar. Click around, or take the tour.</p></div>
    <div class="bw bx" data-exhibit="browser" data-offscreen-still>
      <div class="bw-frame"><div class="xstage" data-w="1180" data-h="660"><div class="xf" data-xf="browser.html?site=1&home=1&scene=home" data-marker=".lb-root" role="group" aria-label="Lens Browser, the real app, live. Click around to try it."></div><div class="bw-ring" aria-hidden="true"></div></div>
      <div class="bw-bar">
        <button type="button" class="bw-play" data-weight="medium"><span class="bw-play-orb" aria-hidden="true"><span class="lens-cloud"><i></i><i></i><i></i><i></i><i></i><i></i></span></span><span class="bw-play-l">Take the tour</span></button>
        <div class="bw-ctl" role="group" aria-label="Tour controls" hidden>
          <button type="button" class="bw-ic" data-bw="back" aria-label="Back">${BW_IC.back}</button>
          <button type="button" class="bw-ic" data-bw="pause" aria-label="Pause">${BW_IC.pause}${BW_IC.resume}</button>
          <button type="button" class="bw-ic" data-bw="next" aria-label="Next">${BW_IC.next}</button>
          <span class="bw-dots"></span>
        </div>
        <p class="bw-cap" aria-live="polite">Everything here works: open a tab, fold a folder, split two tabs, or make a new space.</p>
        <button type="button" class="bw-setup" data-weight="medium">${BW_IC.setup}<span>Make it yours</span></button>
      </div>
      <div class="bw-look">
        <span class="bw-look-l" id="bw-look-l">Where tabs go</span>
        <div class="bw-lays" role="radiogroup" aria-labelledby="bw-look-l">${BW_LAYOUTS.map(([id, label, line], i) => `<button type="button" role="radio" class="bw-lay" data-lay="${id}" data-line="${esc(line)}" aria-label="${esc(label)}" aria-checked="${i === 0}" tabindex="${i ? -1 : 0}" title="${esc(line)}">${BW_LAYOUTS[i][3]}<span>${esc(label)}</span></button>`).join("")}</div>
        <button type="button" class="bw-all" data-weight="medium">All browser settings</button>
      </div></div>
      <p class="bw-facts">${BROWSER_FACTS.map((f) => `<span>${esc(f)}</span>`).join("")}</p>
    </div>
  </div>
</section>

${MAGIC_MOUSE_SECTION ? `<section id="f-magic" class="sec xsec" aria-labelledby="f-magic-h">
  <div class="inner">
    <div class="head center"><p class="kicker"><span class="k-ic">${IC.magic}</span>Magic Mouse</p><h2 id="f-magic-h">Hold for Magic. Drag to grab.</h2><p>An optional pointer that works like your normal one, plus two moves: hold to open Magic where you point, or hold and drag to grab any area into Snip. It's off by default, and Lens asks before it turns on.</p></div>
    <div class="mx xmain" id="mx" data-exhibit="magic" data-offscreen-still>
      <div class="xstage" data-w="1180" data-h="640">
        <div class="xf mx-target" data-xf="browser.html?site=1&scene=frame" data-marker=".lb-root" role="img" aria-label="Lens Browser, the real app, with a page open"></div>
        <div class="mx-dim" aria-hidden="true" hidden></div>
        <div class="mm-grab" aria-hidden="true" hidden></div>
        <div class="mm-ptr" aria-hidden="true"><span class="mm-cloud"><span class="lens-cloud"><i></i><i></i><i></i><i></i><i></i><i></i></span></span><svg class="mm-ring" viewBox="0 0 44 44"><circle cx="22" cy="22" r="19"/></svg></div>
        <div class="mx-menu" hidden><div class="xf" data-xf="magic.html?scene=link&amp;drag=0&amp;magic=0" data-marker="[class^=&#39;magic-&#39;]" data-eager="1" role="img" aria-label="The Lens Magic window"></div></div>
      </div>
      ${xbar("Magic Mouse", MAGIC_STEPS[0].slice(1))}
      <script type="application/json" class="xdata">${JSON.stringify(MAGIC_STEPS)}</script>
    </div>
    <p class="fine center-fine">Today, Ctrl + Alt + right-click opens the same Magic window, and every Lens menu ends with a “Lens ›” row.</p>
  </div>
</section>` : ""}

${MOBILE_SECTION ? `<section id="f-mobile" class="sec xsec" aria-labelledby="f-mobile-h">
  <div class="inner">
    <div class="head center"><p class="kicker kicker-lg"><span class="k-ic k-mark k-mobile">${MOBILE_MARK}</span>Lens Mobile</p><h2 id="f-mobile-h">Your whole PC, on your phone.</h2><p>See your desktop live, message Lens, and answer your agents from the sofa. No app to install.</p></div>
    <div class="mob" data-exhibit="phone" data-offscreen-still>
      <div class="mob-stage">
        <figure class="mpc" role="img" aria-label="Your PC's screen. It follows the phone: taps on the phone's desktop click here, Lens tidies the windows when you ask in Chat, and the trackpad moves the pointer.">
          <div class="mpc-body"><div class="mpc-screen"></div></div>
          <div class="mpc-stand" aria-hidden="true"></div><div class="mpc-foot" aria-hidden="true"></div>
        </figure>
        <figure class="mphone">
          <div class="mphone-body">
            <div class="mphone-screen" data-src="mobile/index.html"></div>
          </div>
        </figure>
      </div>
      <p class="mphone-cap" aria-live="polite"><b>Desk</b> <span>Your desktop on your phone, live. Turn it sideways, tap to click, drag to move things.</span></p>
      <ul class="why mob-why">
        ${WHY_MOBILE.map(([ic, t, d]) => `<li><span class="why-ic">${ic}</span><b>${esc(t)}</b><span>${esc(d)}</span></li>`).join("")}
      </ul>
    </div>
  </div>
</section>
` : ""}
<section id="f-backdrop" class="sec xsec bl-sec" aria-labelledby="f-backdrop-h">
  <div class="bl-wall" aria-hidden="true"></div>
  <div class="inner">
    <div class="head center"><p class="kicker"><span class="k-ic">${IC.layers}</span>Backdrop Lab</p><h2 id="f-backdrop-h">Make a wallpaper that moves.</h2><p>The real Backdrop Lab from Lens, running in your browser when you start it. Pick a look, drag its handles, change the colours, then set it live, export it or make a theme from it.</p></div>
    <div class="bl bx" data-exhibit="backdrop" data-offscreen-still>
      <div class="bw-frame"><div class="xstage" data-w="1180" data-h="740"><div class="xf" data-xf="backdrop.html" data-marker=".bd-studio" role="group" aria-label="Backdrop Lab, the real app, live. Click around to try it."></div><button type="button" class="bl-start"><img src="media/backdrop-lab.webp" alt="" loading="lazy" decoding="async" width="1180" height="740"><span class="bl-go"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>Start the Backdrop Lab</span><span class="bl-note"><span class="bl-note-ok">Runs on your graphics card. It rests again when you scroll away.</span><span class="bl-note-bad">Last time the Lab stopped this page on this device, so it opens as pictures now.</span></span></button></div>
      <div class="bl-gal" hidden><p class="bl-gal-why" role="status"></p><div class="bl-looks" role="group" aria-label="Backdrop Lab looks, as pictures">${BACKDROP_LOOKS.map((l) => `<button type="button" class="bl-look" data-look="${esc(l.id)}" aria-pressed="false"><img src="media/backdrop/${esc(l.id)}.webp" alt="" loading="lazy" decoding="async" width="640" height="400"><span>${esc(l.name)}</span></button>`).join("")}</div><p class="bl-gal-foot"><button type="button" class="bw-all bl-live" data-weight="medium">Try the live Lab anyway</button></p></div>
      <div class="bl-bar">
        <p class="bl-cap" aria-live="polite">Everything here works. <b>Set as live wallpaper</b> plays it behind this page, <b>Export</b> saves a picture or a video loop, and <b>Make a theme</b> saves a .lenstheme you can open in Lens.</p>
        <div class="bl-acts">
          <button type="button" class="bw-all bl-desk" data-weight="medium">Put it on the demo desk</button>
          <button type="button" class="bw-all bl-clear" data-weight="medium" hidden>Take the wallpaper away</button>
          <button type="button" class="bw-all bl-check" data-weight="medium">Graphics check</button>
          <a class="bw-all bl-full" href="live/app/backdrop.html?preset=obsidian" target="_blank" rel="noopener">Open full screen</a>
        </div>
      </div></div>
    </div>
  </div>
</section>

<section id="themes" class="sec extras-start" aria-labelledby="themes-h">
  <div class="inner">
    <div class="head center"><p class="kicker"><span class="k-ic">${IC.theme}</span>Themes</p><h2 id="themes-h">Themes people build.</h2><p>${TG_COUNT} whole-desktop looks, from frosted glass to CRT glow, and ${packs.length || 89} colour themes under them. Open one, drag its windows, then try it on the demo desk.</p></div>
        <link rel="stylesheet" href="css/themeshow.css">
    <div class="tg" id="theme-gallery" data-offscreen-still aria-labelledby="tg-h">
      <div class="tg-head">
        <div><h3 id="tg-h">Looks people build</h3><p>Frost Glass leads. Each look sets fonts, materials, title bars, the Dock and a moving wallpaper.</p></div>
        <div class="tg-filters" role="group" aria-label="Show styles">${TG_FAMILIES.map(([id, t], i) => `<button type="button" data-fam="${id}" aria-pressed="${i ? "false" : "true"}">${esc(t)}</button>`).join("")}</div>
      </div>
      <div class="tg-main">
        <div class="tg-stage" tabindex="0" role="region" aria-roledescription="carousel" aria-label="Theme looks. Use the arrow keys to move.">
          <div class="tg-slides" aria-live="off"></div>
          <button type="button" class="tg-nav prev" data-step="-1" aria-label="Previous look"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>
          <button type="button" class="tg-nav next" data-step="1" aria-label="Next look"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>
          <div class="tg-prog" aria-hidden="true"><i></i></div>
        </div>
        <aside class="tg-side" aria-live="polite">
          <p class="tg-count"><span class="tg-n">01</span> / <span class="tg-of">${TG_COUNT}</span> <span class="tg-fam"></span></p>
          <h4 class="tg-name">Frost Glass</h4>
          <p class="tg-style"></p>
          <p class="tg-blurb"></p>
          <div class="tg-pal" role="img" aria-label="The look\u2019s palette"></div>
          <dl class="tg-specs"></dl>
          <div class="tg-acts"><button type="button" class="btn small primary" data-try>Try on the demo desk</button><button type="button" class="tg-pause" data-pause aria-pressed="false" aria-label="Pause the slideshow"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="pz" d="M8 5v14M16 5v14"/><path class="pl" d="M7 4l13 8-13 8z"/></svg></button></div>
          <p class="tg-near"></p>
        </aside>
      </div>
      <div class="tg-strip" role="tablist" aria-label="All looks"></div>
      <p class="fine tg-fine">Every look here ships in Lens as a built-in theme, with its own fonts, materials, title bars and a Backdrop Lab wallpaper. Try it puts the real theme, its Dock and its wallpaper on the demo desk. Original names and artwork, no OS logos or wallpapers. A <code>.lenstheme</code> carries the whole look, checked field by field when it is imported.</p>
    </div>
    <div class="lab-head"><h3>Try a theme on the desk.</h3><p>${packs.length || 89} colour themes for the whole desktop. Point to preview, click to keep, or press <kbd>T</kbd> to shuffle.</p></div>
    <div class="lab">
      <div id="lab-desk" class="desk-host"></div>
      <aside class="lab-side" aria-label="Theme controls">
        <div class="lab-picks" role="group" aria-label="Themes"></div>
        <div class="lab-row"><button type="button" class="btn small" data-all aria-expanded="false" aria-controls="lab-pop">All ${packs.length || 80} themes…</button><button type="button" class="btn small" data-shuffle>Shuffle <kbd>T</kbd></button></div>
        <div class="lab-pop" id="lab-pop" role="dialog" aria-label="All themes" hidden><label class="sr" for="lab-q">Search themes</label><input id="lab-q" type="search" placeholder="Search ${packs.length || 89} themes…"><div class="grid"></div></div>
        <p class="lab-label" id="acc-l">Accent <span>click a colour, or drag one onto the desk</span></p>
        <div class="lab-acc" role="radiogroup" aria-labelledby="acc-l"></div>
        <p class="lab-acc-now" aria-live="polite"></p>
        <div class="lab-row"><button type="button" class="btn small" data-export>Download .lenstheme</button></div>
        <p class="lab-now" aria-live="polite"></p>
      </aside>
    </div>
  </div>
</section>



<section id="more" class="sec xsec" aria-labelledby="more-h">
  <div class="inner">
    <div class="head center"><p class="kicker"><span class="k-ic">${IC.layers}</span>${EXTRAS.length} more in the box</p><h2 id="more-h">Small tools, built in.</h2><p>Pick one and watch it. Each is part of Lens, with nothing more to install.</p></div>
    <div class="xt" id="extras" data-offscreen-still>
      <div class="xt-list" role="tablist" aria-label="Extras" aria-orientation="vertical">${EXTRAS.map((e, i) => `<button type="button" role="tab" class="xt-tab" id="xt-t-${e.id}" aria-controls="xt-stage" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-clip-id="${e.clip}" data-poster="media/${e.poster}" data-name="${esc(e.name)}" data-line="${esc(e.line)}" data-points="${esc(JSON.stringify(e.points))}"><span class="xt-ic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${XT_ICON[e.id] ?? ""}</svg></span><span class="xt-tt"><b>${esc(e.name)}</b><span>${esc(e.line)}</span></span></button>`).join("")}</div>
      <div class="xt-stage" id="xt-stage" role="tabpanel" aria-labelledby="xt-t-${EXTRAS[0].id}">
        <figure class="xt-pic"><video muted playsinline loop preload="none" poster="media/${EXTRAS[0].poster}" aria-label="${esc(EXTRAS[0].name)}"><source src="media/${EXTRAS[0].clip}.mp4" type="video/mp4"></video></figure>
        <div class="xt-body"><h3 class="xt-name">${esc(EXTRAS[0].name)}</h3><ul class="xt-pts">${EXTRAS[0].points.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></div>
      </div>
    </div>
  </div>
</section>
${credits ? (() => {
  const c = credits.counts, total = credits.licences.reduce((n, l) => n + l.n, 0) || 1;
  const HUES = ["#818cf8", "#38bdf8", "#3ddc97", "#ffd43b", "#ff9f43"];
  const lic = [...credits.licences.slice(0, 5), { name: "Other", n: credits.licences.slice(5).reduce((n, l) => n + l.n, 0) }].filter((l) => l.n).map((l) => ({ ...l, pct: Math.round((l.n / total) * 1000) / 10 }));
  const appsN = Array.isArray(catalog) ? catalog.length : 0;
  const names = (tier, n) => credits.featured.filter((f) => f.tier === tier).slice(0, n).map((f) => f.name);
  const feedRow = (f) => `<li class="oc-row"><a href="${esc(f.repo ? `https://github.com/${f.repo}` : f.url)}" rel="noopener"><span class="oc-row-t"><b>${esc(f.name)}</b><span class="oc-row-by">${esc(f.by)}</span>${f.licence ? `<span class="cr-chip">${esc(f.licence)}</span>` : ""}</span><span class="oc-row-l">${esc(f.line)}</span></a></li>`;
  return `<section id="f-open" class="sec xsec oc-sec" aria-labelledby="f-open-h">
  <div class="inner">
    <div class="head center"><p class="kicker"><span class="k-ic">${GH}</span>Open source</p><h2 id="f-open-h">Made from open source, with every name on it.</h2><p>Lens is MIT-licensed and built from ${c.projects} open-source projects. It lists each one with its people and its licence, and Lens Apps installs ${appsN || "more"} open-source apps from their makers' own releases.</p></div>
    <div class="oc">
      <div class="oc-info">
        <dl class="oc-stats">
          <div><dt>Projects in the build</dt><dd>${c.projects}</dd></div>
          <div><dt>Packages</dt><dd>${c.packages}</dd></div>
          <div><dt>People named</dt><dd>${c.people}</dd></div>
          ${appsN ? `<div><dt>Apps in Lens Apps</dt><dd>${appsN}</dd></div>` : ""}
        </dl>
        <div class="oc-lic"><div class="cr-bar" role="img" aria-label="Licences in the build: ${esc(lic.map((l) => `${l.name} ${l.pct}%`).join(", "))}">${lic.map((l, i) => `<span style="flex-grow:${l.n};background:${HUES[i] ?? "rgb(var(--ink) / .28)"}"></span>`).join("")}</div>
          <p class="oc-keys">${lic.map((l, i) => `<span><i style="background:${HUES[i] ?? "rgb(var(--ink) / .28)"}"></i>${esc(l.name)} ${l.pct}%</span>`).join("")}</p></div>
        <ul class="oc-facts">
          <li><b>Lens itself</b><span>MIT licence. The whole app is on <a href="${REPO}">GitHub</a>: read it, build it, change it.</span></li>
          <li><b>Built on</b><span>${esc(names("foundation", 4).join(", "))} and ${c.projects - 4} more, read from the lock files for every release.</span></li>
          <li><b>Open data</b><span>${esc(names("data", 5).join(", "))} feed the music pages, lyrics, weather and maps.</span></li>
          <li><b>Lens Apps</b><span>Each app shows who makes it and its licence, and installs from its maker's official release.</span></li>
        </ul>
        <div class="oc-acts"><a class="btn primary" href="credits.html">See every credit</a><button type="button" class="btn ghost" data-oc-roll hidden>Roll the credits</button><a class="btn ghost" href="build.html">Build Lens with us</a></div>
      </div>
      <div class="oc-feed" data-oc-feed data-offscreen-still>
        <div class="oc-feed-h"><h3>Credits feed</h3><p><span class="oc-live" aria-hidden="true"></span><span data-oc-count>6 of ${credits.featured.length + credits.projects.filter((p) => !credits.featured.some((f) => f.name.toLowerCase() === p.name.toLowerCase())).length}</span></p></div>
        <ul class="oc-list" aria-label="Open-source projects Lens is made from">${credits.featured.slice(0, 6).map(feedRow).join("")}</ul>
        <div class="oc-feed-f"><span>Straight from this build: every project, one after another.</span><button type="button" class="oc-pause" data-oc-pause aria-pressed="false">Pause</button></div>
      </div>
    </div>
  <div class="sp-band"><p class="sp-band-t"><b>Lens is free for everyone.</b> Support helps it grow, and a share goes on to open-source creators.</p><a class="sp-open" href="support.html" data-support-open>${HEART_SVG}<span>Support Lens</span></a></div>
    </div>
</section>`;
})() : ""}

${AGENT_SECTION ? `<section id="byo" class="sec xsec" aria-labelledby="byo-h">
  <div class="inner">
    <div class="head center"><p class="kicker"><span class="k-ic">${IC.agent}</span>Bring your own AI</p><h2 id="byo-h">Say it. Lens does it.</h2><p>Speak, or connect Claude Code, Claude Desktop, a local model or any MCP agent. The Lens cursor works the desktop on its own, in plain sight, and leaves a trail of every step.</p></div>
    <div class="agent-x xmain" data-exhibit="agent">
      <div class="agent-main">
        <div class="ag-desk-wrap"><div id="agent-desk" class="desk-host"></div></div>
        <div class="ag-card" hidden><div class="xstage" data-w="470" data-h="490"><div class="xf" data-xf="approval.html?scene=dinner-voice&amp;bare=1&amp;drag=0&amp;magic=0" data-eager="1" data-marker="[class^=&#39;ap-&#39;]" role="img" aria-label="The real “Needs your OK” card for the booking step: the reservation form and its $25 no-show fee, Deny and hold to Book"></div></div></div>
      </div>
      <ol class="ag-plan" aria-label="What Lens does, step by step">
        ${AGENT_PLAN.map(([t, r, k], i) => `<li class="is-${k}" data-i="${i}"><span class="ag-n">${i + 1}</span><span class="ag-t">${esc(t)}</span><span class="ag-r">${esc(r)}</span></li>`).join("")}
      </ol>
      ${xbar("Bring your own AI", AGENT_STEPS[0].slice(1))}
      <script type="application/json" class="xdata">${JSON.stringify(AGENT_STEPS)}</script>
    </div>
    <div class="learn">
      <span class="learn-ic" aria-hidden="true">${IC.learn}</span>
      <div><h3>Learns as you go <span class="tag">Coming</span></h3><p>Opt in, and Lens learns your habits on this PC: which apps you open when, how you lay out your windows. Each suggestion says why it's there, and one click forgets it. Nothing leaves your PC.</p></div>
    </div>
  </div>
</section>
` : ""}
<section id="apps" class="sec xsec" aria-labelledby="apps-h">
  <div class="inner">
    <div class="head center"><p class="kicker"><span class="k-ic">${IC.apps}</span>Lens Apps</p><h2 id="apps-h">Free and open-source apps, one click away.</h2><p>Official releases, checked before they install.</p></div>
    <div class="app-grid">${[...SUITE, ...PICKS].map((id) => appTile(id, catalog.find((a) => a.id === id), apps[id])).join("")}</div>
    <p class="fine apps-fine">Names, screenshots and trademarks belong to each project; Lens isn't affiliated with any of them. Each screenshot comes from the project's own repository; where a repository has none, the tile is Lens's own drawing.</p>
  </div>
</section>

<link rel="stylesheet" href="css/minidemos.css">
<section id="overlays" class="sec xsec" aria-labelledby="ov-h">
  <div class="inner">
    <div class="head center"><p class="kicker"><span class="k-ic">${IC.layers}</span>Also in Lens</p><h2 id="ov-h">Small apps, already there.</h2><p>Themed tools for the jobs Windows makes awkward. Click one to see what it does.</p></div>
    <div class="mini-grid" id="core-grid" data-cycle data-offscreen-still>
      ${SMALL.map(([id, t, d, img, live]) => miniTile(id, t, d, img, live)).join("")}
      ${CORE.filter(([id]) => id !== "notes").map(([id, t, d]) => miniTile(id, t, d, `core-${id}`, true)).join("")}
    </div>
  </div>
</section>

${maker()}
<dialog class="pop" id="pop" aria-labelledby="pop-t">
  <figure class="pop-pic"></figure>
  <div class="pop-body">
    <h3 id="pop-t"></h3><p class="pop-line"></p>
    <ul class="pop-pts"></ul>
    <div class="pop-acts"><a class="btn small primary pop-go" hidden></a><button type="button" class="btn small primary pop-open" hidden>Open it on the theme desk</button></div>
  </div>
  <button type="button" class="pop-x" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
</dialog>
`;
}
/**
 * The founder's line that closes the home page: a small portrait, one sentence and a link to
 * campton.live. The app shows the same line in Settings › Help & Feedback › About Lens
 * (src/report/founder.ts); keep the two saying the same thing.
 */
export const FOUNDER_LINE = "I made Lens: the everything open-source desktop, free for anyone, with AI as a tool and people first.";
export const FOUNDER_SITE = "https://campton.live";
const ARROW = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8"/></svg>`;
const maker = () => `<section id="maker" class="maker" aria-labelledby="maker-h">
  <div class="inner">
    <div class="maker-card">
      <img class="maker-pic" src="media/founder-campton.webp" alt="Pixel art of Campton, with black hair and glasses, typing on a laptop" width="224" height="208" loading="lazy" decoding="async">
      <p class="maker-line"><b id="maker-h">Hi, I'm Campton.</b> ${esc(FOUNDER_LINE.replace(/^I made Lens: /, "I made Lens, "))}</p>
      <a class="maker-site" href="${FOUNDER_SITE}"><span class="maker-site-host">campton<i>.live</i></span><span class="maker-site-sub">Projects, books, socials, contact</span>${ARROW}</a>
    </div>
  </div>
</section>`;

/** A small app in the compact grid: a live mini demo of it (or a small real picture), its name, one line. */
function miniTile(id, t, d, img, live) {
  const demo = miniDemo(id);
  const pic = `<span class="mini-pic">${demo || `<img src="media/${img}.webp" alt="" loading="lazy" width="320" height="200">`}</span><span class="mini-cap"><b>${esc(t)}</b><span>${esc(d)}</span></span>`;
  const act = id === "thumbdesk" ? { href: THUMBDESK.home } : live ? { open: id } : {};
  return `<button type="button" class="mini" ${popAttrs(id, t, d, `media/${img}.webp`, act)}>${pic}</button>`;
}
/** A short clip that plays only when asked (click, or hover with a mouse). */
const clip = (id, label) => `<figure class="clip" data-clip><video preload="none" muted playsinline loop poster="media/poster-${id}.webp" aria-label="${esc(label)}"><source src="media/${id}.mp4" type="video/mp4"></video><button type="button" class="clip-play" aria-label="Play: ${esc(label)}"><span aria-hidden="true">▶</span></button></figure>`;
// Themes: the gallery's style filters (js/themescenes.js FAMILIES).
const TG_FAMILIES = [["all", "All"], ["linux", "Linux"], ["windows", "Windows"], ["mac", "Mac"], ["retro", "Retro"], ["art", "Art"]];
const TG_COUNT = 16;

const IC = {
  magic: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>`,
  browser: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18M7 6.5h.01M10 6.5h.01"/></svg>`,
  agent: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01M9.5 16h5"/></svg>`,
  layers: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/></svg>`,
  apps: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><path d="M16.5 13v7M13 16.5h7"/></svg>`,
  check: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`,
  dock: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="15" width="18" height="5" rx="2.5"/><path d="M7 17.5h.01M10.5 17.5h.01M14 17.5h.01M17.5 17.5h.01"/><rect x="5" y="4" width="14" height="8" rx="2"/></svg>`,
  theme: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.7-.8 1.7-1.7 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-.9.8-1.7 1.7-1.7H16a5 5 0 0 0 5-5c0-4-4-7.2-9-7.2z"/><path d="M7.5 11.5h.01M10 7.5h.01M14.5 7.5h.01"/></svg>`,
  learn: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 18c3-1 5-4 8-4s5 3 8 4"/><path d="M4 12c3-1 5-4 8-4s5 3 8 4" opacity=".55"/><circle cx="12" cy="5" r="1.4" fill="currentColor"/></svg>`,
};
// Lens Apps: one icon set drawn for Lens (not the projects' logos), a monochrome glyph on a matte tile
// with a single accent mark. [glyph in currentColor, accent mark in var(--a), accent colour].
const G = (main, acc, a) => ({ main, acc, a });
const APP_GLYPH = {
  artcraft: G('<rect x="4" y="5" width="16" height="14" rx="2.5"/><path d="M4 16l4.5-4.5 3.5 3.5 2.5-2.5L20 17.5"/>', '<circle cx="15.5" cy="9" r="1.7"/>', "#f59e0b"),
  wordcraft: G('<path d="M7 3.5h7l4 4V20a.5.5 0 0 1-.5.5h-10.5A.5.5 0 0 1 6.5 20V4a.5.5 0 0 1 .5-.5z"/><path d="M9.5 12h5M9.5 15h5"/>', '<path d="M9.5 9h3"/>', "#60a5fa"),
  deckcraft: G('<rect x="3.5" y="4.5" width="17" height="11" rx="2"/><path d="M12 15.5v4M8.5 20h7"/>', '<path d="M8 12l2.5-3 2 2 3-3.5"/>', "#f97316"),
  gridcraft: G('<rect x="4" y="4" width="16" height="16" rx="2.5"/><path d="M4 9.5h16M4 14.5h16M10 4v16"/>', '<path d="M13 12h4"/>', "#34d399"),
  thumbdesk: G('<path d="M7 8.5h10a4 4 0 0 1 3.9 4.9l-.8 3.3a2.2 2.2 0 0 1-3.8 1L14.6 15.5H9.4l-1.7 2.2a2.2 2.2 0 0 1-3.8-1l-.8-3.3A4 4 0 0 1 7 8.5z"/><path d="M8 11.5v2.5M6.8 12.75h2.4"/>', '<circle cx="16" cy="12.5" r="1"/>', "#a78bfa"),
  concat: G('<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 9h17M3.5 15h17M8 5v4M12 5v4M16 5v4M8 15v4M12 15v4M16 15v4"/>', '<path d="M10.5 10.6v2.8l2.6-1.4z"/>', "#f43f5e"),
  degenview: G('<path d="M4 4v16h16"/><path d="M8 10v5M12 7v9M16 11v4"/>', '<path d="M7 14l4-4 3 2 5-5"/>', "#22d3ee"),
  ollama: G('<rect x="6.5" y="6.5" width="11" height="11" rx="2"/><path d="M9.5 3.5v3M14.5 3.5v3M9.5 17.5v3M14.5 17.5v3M3.5 9.5h3M3.5 14.5h3M17.5 9.5h3M17.5 14.5h3"/>', '<circle cx="12" cy="12" r="1.8"/>', "#e5e7eb"),
  "obs-studio": G('<circle cx="12" cy="12" r="8"/>', '<circle cx="12" cy="12" r="3"/>', "#ef4444"),
  krita: G('<path d="M14.5 4.5l5 5-9.5 9.5H5v-5z"/><path d="M12.5 6.5l5 5"/>', '<path d="M5 19l3-3"/>', "#ec4899"),
  blender: G('<path d="M12 3.5l7.5 4.25v8.5L12 20.5l-7.5-4.25v-8.5z"/><path d="M4.5 7.75L12 12l7.5-4.25M12 12v8.5"/>', '<circle cx="12" cy="12" r="1.2"/>', "#fb923c"),
  affine: G('<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M7 9h6M7 12.5h4"/>', '<rect x="13.5" y="11" width="4" height="4" rx="1"/>', "#818cf8"),
};
// ---- Support Lens (mock-up, from the Dec 11 support page design) -------------------------------------
// Three ways in, as ORION asked: the project, the maker, and the fund for open-source creators.
// GitHub Sponsors and Ko-fi were picked on Dec 10; the links go live when the accounts exist.
/** The three support buttons. `base` is the path back to the site root; on the support page itself the
 * first two go straight to the platform. */
export const supportButtons = ({ base = "", direct = false } = {}) => {
  const to = (id, url) => (direct && url ? url : `${base}support.html#${id}`);
  return `<div class="sp-btns" role="group" aria-label="Support Lens">
  <a class="sp-btn sp-project" href="${to("project", SUPPORT.sponsors)}"><span class="sp-ic">${SP_ICON.project}</span><span><b>Support Lens</b><small>Sponsor the project on GitHub</small></span></a>
  <a class="sp-btn sp-maker" href="${to("maker", SUPPORT.kofi)}"><span class="sp-ic">${SP_ICON.maker}</span><span><b>Support Campton</b><small>Tip the maker once on Ko-fi</small></span></a>
  <a class="sp-btn sp-fund" href="${base}support.html#fund"><span class="sp-ic">${SP_ICON.fund}</span><span><b>Open-source creators fund</b><small>A share of support goes to the projects Lens is made from</small></span></a>
</div>`;
};

export function supportPage({ credits, version = "" }) {
  const n = credits?.counts ?? {};
  const top = (credits?.featured ?? []).filter((f) => f.repo).slice(0, 10);
  return `<section class="hero sp-hero" style="padding-top:56px"><div class="inner">
<p class="eyebrow">Support Lens</p>
<h1>Back Lens and the people it's built on.</h1>
<p class="lede">Lens is one person's work, given to everybody, built on the work of hundreds of others. Support pays for the next version, and a share of it goes on to the open-source projects Lens stands on.</p>
${supportButtons({ direct: true })}
<p class="meta">Monthly or one-time. Nothing in Lens is ever locked for anyone.</p>
</div></section>
<section style="padding-top:24px"><div class="inner">
<div class="sp-two">
  <div class="card sp-card" id="project"><p class="eyebrow">The project</p><h2>Support Lens</h2>
    <p>Lens has no paid version, no locked feature and no ads. Sponsoring it on GitHub pays for the time to build it, the test PCs, and the servers behind bug reports.</p>
    <p><a class="btn primary" href="${SUPPORT.sponsors}">${HEART} Sponsor on GitHub</a></p></div>
  <div class="card sp-card" id="maker"><p class="eyebrow">The maker</p><h2>Support Campton</h2>
    <p>${esc(FOUNDER_LINE)} A one-time tip on Ko-fi goes to Campton directly, and you need no account to give one.</p>
    <p>${SUPPORT.kofi ? `<a class="btn" href="${SUPPORT.kofi}">Tip once on Ko-fi</a>` : `<span class="btn" aria-disabled="true">Tip once on Ko-fi</span> <span class="meta">The Ko-fi page opens soon.</span>`} <a class="btn ghost" href="${FOUNDER_SITE}">campton.live</a></p></div>
</div>
<div class="card sp-card sp-fundcard" id="fund"><p class="eyebrow">The fund</p><h2>Open-source creators fund</h2>
  <p>Every Dock, theme and app in Lens stands on free software that other people wrote and gave away: ${n.projects ?? ""} projects by ${n.people ?? ""} people. Each month, a share of what comes in is paid to a few of those projects, and every payout is listed here.</p>
  <dl class="sp-keys"><div><dt>${SP_ICON.project}</dt><dd><b>Lens.</b> Time to build it, test PCs, the bug-report servers</dd></div><div><dt>${SP_ICON.fund}</dt><dd><b>Open-source creators.</b> A share each month to the projects Lens is built on</dd></div></dl>
  <div class="table"><table><thead><tr><th>Month</th><th>Came in</th><th>Passed on</th><th>Went to</th></tr></thead><tbody><tr><td colspan="4" class="meta">The list starts with the first month of support. It is built from a file in the Lens repo, so anyone can check it.</td></tr></tbody></table></div>
  <h3>Or give to them directly</h3>
  <p class="sp-chips">${top.map((f) => `<a href="https://github.com/${esc(f.repo)}" rel="noopener">${esc(f.name)}</a>`).join("")}<a class="sp-all" href="credits.html">All ${n.projects ?? ""} projects</a></p>
</div>
<h2 style="margin-top:44px">Questions</h2>
<dl class="sp-faq">
  <div><dt>Will Lens stay free if nobody gives?</dt><dd>Yes. Support changes how fast Lens grows, never whether it's free.</dd></div>
  <div><dt>What do supporters get?</dt><dd>A thank-you. No features, because nothing is locked.</dd></div>
  <div><dt>Can I give to the open-source projects directly?</dt><dd>Yes. The links above go to each project's own page.</dd></div>
  <div><dt>Is it tax-deductible?</dt><dd>No. Support goes to Campton personally, not to a charity.</dd></div>
</dl>
</div></section>`;
}

// ---- Testers: today's plan as cards, and how Lens evolves ----------------------------------------------
const RISK_CLASS = { high: "bad", med: "warn", low: "ok" };
const RISK_WORD = { high: "Check first", med: "Worth a look", low: "Quick check" };
export function testersPage({ L, src, version = "", repo }) {
  const steps = L?.test_steps ?? [];
  const order = { high: 0, med: 1, low: 2 };
  const sorted = [...steps].sort((a, b) => (order[a.risk] ?? 3) - (order[b.risk] ?? 3));
  const EVOLVE = [
    ["You try it", `Each plan on this page names what changed and what to check. Ten minutes on a real Windows PC finds things no lab does.`],
    ["You report it", `Press <strong>Report an issue</strong> in Lens, or use the <a href="feedback.html#write">Feedback page</a>. You read every word before anything is sent.`],
    ["It's fixed in the open", `Reports become public issues, and every fix is a public pull request on <a href="${repo}/pulls">GitHub</a>. Anyone can read one or <a href="build.html">send one</a>.`],
    ["It ships to you", `Fixes go out as a numbered release. Lens updates itself, and the <a href="${repo}/releases">release notes</a> name each change.`],
  ];
  return `<section class="hero tp-hero" style="padding-top:56px"><div class="inner">
<p class="eyebrow">For testers</p><h1>Today's test plan.</h1>
<p class="lede tp-lede">Lens is in beta${version ? ` (${esc(version)})` : ""}. Testing on real Windows PCs is the most useful thing anyone can do for it right now.</p>
<p class="tp-jump"><a class="btn primary" href="#steps">See the ${steps.length || ""} checks</a><a class="btn ghost" href="#evolves">How Lens evolves</a><a class="btn ghost" href="#report">How to report</a></p>
<p class="meta tp-meta">${L ? `Plan dated ${esc(L.date ?? "")} · build ${esc(L.build_ref ?? "")}` : ""}${src === "example" ? " · example plan, shown until the first daily notes are published" : ""}</p>
</div></section>
<section style="padding-top:24px"><div class="inner">
${sorted.length ? `<h2 id="steps">Please test</h2>
<ol class="tp-steps">${sorted.map((s, i) => `<li class="tp-step" id="${esc(s.id)}">
  <div class="tp-step-h"><span class="tp-num" aria-hidden="true">${i + 1}</span><b>${esc(s.area)}</b><span class="tp-risk ${RISK_CLASS[s.risk] ?? ""}"><span class="dot ${RISK_CLASS[s.risk] ?? ""}"></span>${esc(RISK_WORD[s.risk] ?? s.risk)}</span></div>
  <div class="tp-step-b"><div><p class="tp-k">Do this</p><p>${esc(Array.isArray(s.steps) ? s.steps.join(" → ") : s.steps)}</p></div><div><p class="tp-k">You should see</p><p>${esc(s.expected)}</p></div></div>
</li>`).join("")}</ol>` : ""}
${L?.changes?.length ? `<h2 id="changes" style="margin-top:44px">What changed</h2><div class="grid">${L.changes.map((c) => `<div class="card"><p class="meta">${esc(c.area)}${c.pr ? ` · <a href="${repo}/pull/${esc(String(c.pr).replace("#", ""))}">#${esc(String(c.pr).replace("#", ""))}</a>` : ""}</p><h3>${esc(c.title)}</h3><p>${esc(c.detail)}</p></div>`).join("")}</div>` : ""}
${L?.known_issues?.length ? `<h2 id="known" style="margin-top:44px">Known issues</h2><ul class="tp-known">${L.known_issues.map((k) => `<li>${esc(k)}</li>`).join("")}</ul>` : ""}
<h2 id="evolves" style="margin-top:56px">How Lens evolves</h2>
<p class="tp-sub">Lens changes because people use it and say what happened. The loop is public from end to end.</p>
<ol class="tp-loop">${EVOLVE.map(([t, d], i) => `<li><span class="tp-num" aria-hidden="true">${i + 1}</span><h3>${t}</h3><p>${d}</p></li>`).join("")}</ol>
<h2 id="report" style="margin-top:56px">How to report</h2>
<ol class="tp-report">
  <li>In Lens, open <strong>Settings › Help &amp; Feedback</strong>. The same checklist is there, with Pass, Fail and Skip for each step.</li>
  <li>While testing, press <kbd>Ctrl</kbd> <kbd>Alt</kbd> <kbd>M</kbd> to mark a moment in the session log.</li>
  <li>Press <strong>Export test report</strong>. You'll see exactly what goes in the zip first; API keys, personal paths and clipboard contents are stripped.</li>
  <li>Press <strong>Report an issue</strong>, or <a href="${repo}/issues/new?labels=tester-report&amp;title=Tester%20report%3A%20">open one here</a>, and drag the zip in.</li>
</ol>
<p class="note">Nothing is uploaded automatically. You decide what to attach.</p>
</div></section>`;
}

export const appGlyph = (id) => {
  const g = APP_GLYPH[id];
  if (!g) return "";
  return `<span class="app-ic" style="--a:${g.a}" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><g>${g.main}</g><g class="acc">${g.acc}</g></svg></span>`;
};
const extra = (id, t, line, { clip: c, img, alt, href } = {}) => `<article class="ex">${c ? clip(c, t) : img ? `<figure class="clip still"><img src="media/${img}" alt="${esc(alt ?? t)}" loading="lazy" width="1100" height="619"></figure>` : ""}<h3><button type="button" class="ex-more" ${popAttrs(id, t, line, c ? `media/poster-${c}.webp` : `media/${img}`, { clip: c ? `media/${c}.mp4` : "", href })}>${esc(t)}<span class="sr">: more about it</span></button></h3><p>${esc(line)}</p></article>`;
/** The data a card's pop-out shows: its picture on top, the name and line, three descriptors, an action. */
const popAttrs = (id, t, line, img, { clip: v = "", open = "", href = "" } = {}) => `data-pop="${esc(id)}" data-pop-t="${esc(t)}" data-pop-line="${esc(line)}" data-pop-img="${esc(img)}"${v ? ` data-pop-clip="${esc(v)}"` : ""}${open ? ` data-pop-open="${esc(open)}"` : ""}${href ? ` data-pop-href="${esc(href)}"` : ""} data-pop-points="${esc(JSON.stringify(POP[id] ?? []))}" aria-haspopup="dialog"`;

/** One app, once: a real screenshot from its own repository (or Lens's drawn tile when the repo has
 *  none), its name and line, who makes it (linked to the source), its licence, the credit, and Get. */
function appTile(id, c, m = {}) {
  if (!c && !m.name) return "";
  const name = c?.name ?? m.name, license = c?.license ?? m.license, repo = c?.repo ?? m.repo ?? c?.homepage ?? m.homepage;
  const author = c?.author ?? c?.publisher ?? "";
  const thumb = c?.thumb?.site ? c.thumb.site.replace(/^docs\//, "") : null;
  const shot = thumb
    ? `<figure class="apt-shot"><img src="${esc(thumb)}" alt="Screenshot of ${esc(name)}" loading="lazy" decoding="async" width="640" height="400"></figure>`
    : m.files?.icon
      // No screenshot we can point to yet: the project's own icon, large, instead of a drawn glyph.
      ? `<div class="apt-shot is-icon"><img src="media/apps/${esc(m.files.icon)}" alt="${esc(name)} icon" loading="lazy" decoding="async" width="128" height="128"></div>`
      : `<div class="apt-shot is-glyph">${appGlyph(id)}</div>`;
  return `<article class="apt" data-app-card="${esc(id)}">
  ${shot}
  <div class="apt-body">
    <div class="apt-t"><h3><a href="${esc(c?.homepage ?? repo)}">${esc(name)}</a></h3><span class="apt-line">${esc(LINES[id] ?? "")}</span>
      <span class="apt-by">${author ? `by <a href="${esc(repo)}" aria-label="${esc(author)}: ${esc(name)} source code">${esc(author)}</a> · ` : ""}<span class="apt-lic">${esc(license)}</span></span>
    </div>
    <button class="get-pill" type="button" data-get="${esc(name)}" aria-live="polite">Get</button>
  </div>
  ${thumb ? `<p class="apt-credit">Screenshot: ${esc(c?.thumb?.credit ?? name)}, ${esc(license)}</p>` : ""}
</article>`;
}

/** The two SmartScreen screens a first-time installer sees, drawn (not a screenshot), step marks on what to click.
 *  Also rendered to docs/media/install-smartscreen.png for the GitHub release notes (tools/site/install-shot.mjs). */
export const smartscreenSteps = (file = "Lens.UI_x64-setup.exe") => `<ol class="ss-steps">
  <li class="ss-step"><p class="ss-n"><span>1</span><em>Choose <b>More info</b></em></p>
    <div class="ss-win" aria-hidden="true"><p class="ss-t">Windows protected your PC</p><p>Microsoft Defender SmartScreen prevented an unrecognised app from starting. Running this app might put your PC at risk.</p><p><u class="ss-hit">More info</u></p><div class="ss-btns"><span class="ss-b">Don't run</span></div></div></li>
  <li class="ss-step"><p class="ss-n"><span>2</span><em>Choose <b>Run anyway</b></em></p>
    <div class="ss-win" aria-hidden="true"><p class="ss-t">Windows protected your PC</p><p>Microsoft Defender SmartScreen prevented an unrecognised app from starting. Running this app might put your PC at risk.</p><p class="ss-meta">App: ${esc(file)}<br>Publisher: Campton Wilkins</p><div class="ss-btns"><span class="ss-b ss-hit">Run anyway</span><span class="ss-b">Don't run</span></div></div></li>
</ol>`;

/** What a tester should know before installing. Each entry drops off the page by itself once the
 *  release on offer reaches `until` (the version that fixes it); no `until` = stays until removed here. */
export const KNOWN_ISSUES = [
  { until: "0.7.3", t: "Send in Help & Feedback doesn't go through", d: `Use the <a href="feedback.html">feedback page</a> on this site instead. Fixed in 0.7.3.` },
  { until: "0.7.3", t: "The selection bar fades too fast", d: "The Copy and Ask Lens bar over selected text goes away after about two seconds. Fixed in 0.7.3." },
  { t: "Lens Browser is not a full browser yet", d: "No private window, no extensions and no second window. Keep your usual browser next to it." },
  { t: "Updating closes Lens", d: "The installer closes Lens to update it, so save your work first." },
];
const verNum = (v) => String(v ?? "").replace(/^v/, "").split(".").map((n) => parseInt(n, 10) || 0);
const verLt = (a, b) => { const x = verNum(a), y = verNum(b); for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) < (y[i] ?? 0); return false; };
export const knownIssues = (version) => KNOWN_ISSUES.filter((k) => !k.until || !version || verLt(version, k.until));
const fmtMB = (bytes) => (bytes ? `${Math.round(bytes / 1048576)} MB` : "");

export function download({ log, stars = null, release = null, version = "" }) {
  const ver = (release?.tag ?? version ?? "").replace(/^v/, "");
  const issues = knownIssues(ver);
  const exeHref = `href="${release?.fileUrl ?? `${REPO}/releases/latest`}"${release?.fileUrl ? " download" : ""}`;
  return `
<section class="hero dl-hero" aria-labelledby="dl-h">
  <div class="inner">
    <h1 id="dl-h">Get the <span class="lens-rainbow">everything</span> <span class="nowrap">open-source desktop.</span></h1>
    <p class="lede">Free, in beta, for Windows 10 and 11. One installer, and nothing else to set up first.</p>
    <div class="actions dl-get" id="get">
      <a class="btn primary hero-dl dl-main" data-dl ${exeHref}>${OS_ICON.windows}<span class="lbl">Download for Windows</span></a>
    </div>
    <p class="dl-fine">${ver ? `<b class="beta-chip">Beta ${esc(ver)}</b> · ` : ""}${release ? `<code>${esc(release.file)}</code>${release.size ? ` · ${fmtMB(release.size)}` : ""} · ` : ""}Windows 10 (1809 or newer) or 11, 64-bit</p>
    <ol class="dl-steps" aria-label="How to install">
      <li><b>Download</b><span>Press the button. The installer saves to your Downloads folder.</span></li>
      <li><b>Open it</b><span>Double-click the file. If Windows shows a blue screen first, choose More info, then Run anyway. <a href="#install">See the two clicks</a>.</span></li>
      <li><b>Follow setup</b><span>Lens installs for your account only, with no administrator prompt, then walks you through setup. You can skip any step.</span></li>
    </ol>
  </div>
</section>
<section id="need" class="sec tight" aria-labelledby="need-h">
  <div class="inner dl-two">
    <div class="dl-card">
      <h2 id="need-h">What your PC needs</h2>
      <ul class="dl-list">
        <li><b>Windows 10 (1809 or newer) or Windows 11</b>, 64-bit. A fresh install of either works.</li>
        <li><b>Nothing else to install.</b> Rust, Bun and Git are only for people who build Lens from its source code.</li>
        <li><b>WebView2</b>, the Microsoft part Lens draws with, is built into Windows 11 and is on almost every Windows 10 PC. If yours doesn't have it, the installer fetches it from Microsoft, so stay online while it runs.</li>
        <li><b>A way back.</b> Lens runs on top of Windows. Remove all Lens changes is one button, and you can uninstall Lens like any app.</li>
      </ul>
    </div>
    <div class="dl-card" id="known">
      <h2>Known issues${ver ? ` in ${esc(ver)}` : ""}</h2>
      <ul class="dl-list">${issues.map((k) => `<li><b>${esc(k.t)}.</b> ${k.d}</li>`).join("")}</ul>
      <p class="fine">Lens is in beta. Found something else? <a href="feedback.html">Tell us</a>.</p>
    </div>
  </div>
</section>
<section id="platforms" class="sec tight" aria-labelledby="pl-h">
  <div class="inner">
    <h2 id="pl-h" class="sr">Platforms</h2>
    <div class="platforms">
      <article class="plat on">
        <div class="plat-h">${OS_ICON.windows}<h3>Windows 10 &amp; 11</h3><span class="tag ok">Beta</span></div>
        <p>Windows 10 (1809 or newer) or 11. <a class="btn small" ${exeHref}>${release ? `Download ${esc(release.tag)}` : "Download the installer"}</a> Windows may ask once before it runs: <a href="#install">see how to install</a>. Updates are signed.</p>
        <p class="fine">Other files, such as the .msi, are on <a href="${release?.url ?? `${REPO}/releases`}">GitHub Releases</a>. A winget package comes later.</p>
        <details class="dl-src"><summary>Build it from source (for developers)</summary>
        <p>Only for changing Lens yourself. You need <a href="https://www.rust-lang.org/tools/install">Rust</a> and <a href="https://bun.sh">Bun</a>.</p>
        <pre><code>git clone ${REPO.toLowerCase()}
cd lensui
bun install
bun run tauri dev</code></pre>
        <p class="fine">Or double-click <code>Build-Lens-UI.bat</code> for a standalone build. If anything looks wrong, run <code>Restore-Windows-Taskbar.bat</code>.</p>
        </details>
      </article>
      <article class="plat">
        <div class="plat-h">${OS_ICON.mac}<h3>macOS</h3><span class="tag">On the roadmap</span></div>
        <p>Not available yet. Lens's dock, windows and system features are built on Windows APIs. The code compiles on macOS in CI, but there's no Mac shell to run.</p>
        <p><a class="btn small" href="${REPO}/releases">${"Watch releases on GitHub"}</a></p>
      </article>
      <article class="plat">
        <div class="plat-h">${OS_ICON.linux}<h3>Linux</h3><span class="tag">On the roadmap</span></div>
        <p>Not available yet, for the same reason. The code compiles on Ubuntu in CI; a Linux shell (GNOME or KDE) would be a separate port.</p>
        <p><a class="btn small" href="${REPO}/releases">${"Watch releases on GitHub"}</a></p>
      </article>
    </div>
    <h3 class="sub-h">What works where today</h3>
    <div class="table"><table><thead><tr><th scope="col">Part</th><th scope="col">Windows</th><th scope="col">macOS</th><th scope="col">Linux</th></tr></thead><tbody>
      <tr><td>Lens app: dock, top bar, Command, browser, apps, AI</td><td>Beta</td><td>Not yet</td><td>Not yet</td></tr>
      <tr><td>Theme files (<code>.lenstheme</code>)</td><td>Import and export</td><td colspan="2">Plain JSON you can keep and share; nothing reads them there yet</td></tr>
      <tr><td>This website's live demo and Theme lab</td><td colspan="3">Any modern browser</td></tr>
    </tbody></table></div>
  </div>
</section>
<section id="install" class="sec tight" aria-labelledby="in-h">
  <div class="inner">
    <div class="head"><h2 id="in-h">Installing on Windows</h2><p>The first time you run the installer, Windows may show a blue “Windows protected your PC” screen. Two clicks and it carries on.</p></div>
    ${smartscreenSteps(release?.file)}
    <p class="fine in-why">Why it appears: SmartScreen goes by how many people have installed an app before, and Lens is new. The installer is code-signed through Microsoft's Artifact Signing, so the screen names its publisher, and it should show up less as more people install Lens. Updates are signed too, and Lens checks each one before it installs it.</p>
    <details class="in-check">
      <summary><h3>Check your download <span class="fine">(optional)</span></h3></summary>
      <p>You don't need this to install Lens. Windows checks the installer's signature by itself when you open it.</p>
      ${release?.sha ? `<p>The SHA-256 of <code>${esc(release.file)}</code> (${esc(release.tag)}):</p>
      <div class="in-hash"><code id="in-sha">${release.sha}</code><button type="button" class="btn small" data-copy="#in-sha">Copy</button></div>
      <p>In PowerShell, in the folder you saved it to, run <code>Get-FileHash .\\${esc(release.file)}</code>. The Hash it prints should match, ignoring upper and lower case.${release.sums ? ` Every file's checksum is in <a href="${release.sums}">SHA256SUMS.txt</a>.` : ""}</p>`
      : `<p>Each release lists a SHA-256 checksum for every file in <code>SHA256SUMS.txt</code>, next to the installer on <a href="${REPO}/releases">GitHub Releases</a>. In PowerShell, run <code>Get-FileHash</code> on the installer and compare the two, ignoring upper and lower case.</p>`}
    </details>
  </div>
</section>
<section id="releases" class="sec tight" aria-labelledby="rel-h">
  <div class="inner split">
    <div><h2 id="rel-h">Releases</h2><p class="muted">Every version is on GitHub. Installers are code-signed. Updates are signed too, and Lens checks each one before it installs it.</p><p><a class="btn small" href="${REPO}/releases">GitHub Releases</a>${stars != null ? ` <span class="fine">★ ${fmtStars(stars)} on GitHub</span>` : ""}</p></div>
    <div><p class="label">Recent changes</p><ul class="search-results">${log.slice(0, 8).map(([h, d, s]) => `<li><a href="${REPO}/commit/${h}">${esc(s.replace(/\s*\(#?\d+\)$/, ""))}<span>${esc(d)} · ${h}</span></a></li>`).join("")}</ul></div>
  </div>
</section>
<section id="works-on" class="sec tight" aria-labelledby="wo-h">
  <div class="inner">
    <div class="head"><h2 id="wo-h">Windows 10 or 11</h2><p>Expected support, based on the Windows features each part uses. Testing on real machines is ongoing.</p></div>
    <div class="table"><table><thead><tr><th scope="col">Feature</th><th scope="col">Windows 10</th><th scope="col">Windows 11</th></tr></thead><tbody>${WORKS_ON.map(([a, b, c]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td><td>${esc(c)}</td></tr>`).join("")}</tbody></table></div>
  </div>
</section>`;
}

// ---- Features page (features.html): every feature on one page, laid out like Docs ---------------
/** Where "Try it live" goes on the home page for each feature (a section, or a tour scene). */
export const FEATURE_TRY = { ai: AGENT_SECTION ? "byo" : "f-browser", dock: "f-dock", themes: "themes", windows: "scene/tiling", "living-desktop": "scene/backdrops", "backdrop-lab": "f-backdrop", pointers: "stage", command: "scene/everyday", voice: "scene/voice", mobile: "f-mobile", browser: "f-browser", snip: "scene/snip", guide: "stage", "small-apps": "more", apps: "apps", tester: "platforms" };
const NAV_GROUPS = [["Your desktop", ["dock", "themes", "windows", "living-desktop", "backdrop-lab", "pointers"]], ["Getting things done", ["command", "voice", "ai", "browser", "snip", "mobile"]], ["Apps and help", ["small-apps", "apps", "guide", "tester"]]];
/**
 * @param {object} o
 * @param {Array} o.features   FEATURES (content/features.mjs)
 * @param {Array} o.trust      TRUST rows
 * @param {(id: string) => string | null} o.poster   poster file for a clip (media/…) or null when the clip is missing
 * @param {(doc: string) => {href: string, title: string}} o.doc   where a doc path links to
 * @param {(lesson: string) => {href: string, title: string} | null} o.lesson
 */
export function featuresPage({ features, trust, poster, doc, lesson }) {
  features = features.filter((f) => MOBILE_SECTION || f.id !== "mobile");
  const byId = Object.fromEntries(features.map((f) => [f.id, f]));
  const grouped = new Set(NAV_GROUPS.flatMap(([, ids]) => ids));
  const groups = [...NAV_GROUPS, ...(features.some((f) => !grouped.has(f.id)) ? [["More", features.filter((f) => !grouped.has(f.id)).map((f) => f.id)]] : [])]
    .map(([h, ids]) => [h, ids.filter((id) => byId[id])]);
  const nav = `<nav class="doc-nav ft-nav" aria-label="Features">
  <a href="#top">Overview</a>
  ${groups.map(([h, ids]) => `<p class="nav-h">${esc(h)}</p>${ids.map((id) => `<a href="#${id}">${esc(byId[id].title)}</a>`).join("")}`).join("\n  ")}
  <p class="nav-h">Good to know</p><a href="#trust">How Lens behaves</a><a href="#works-on">Works on</a>
</nav>`;
  const media = (f) => {
    const c = f.clips.find((id) => poster(id));
    if (c) return `<figure class="clip ft-media" data-clip><video preload="none" muted playsinline loop poster="${poster(c)}" aria-label="${esc(f.title)}"><source src="media/${c}.mp4" type="video/mp4"></video><button type="button" class="clip-play" aria-label="Play: ${esc(f.title)}"><span aria-hidden="true">▶</span></button></figure>`;
    if (f.still) return `<figure class="clip ft-media"><img src="media/${f.still[0]}" alt="${esc(f.still[1] ?? f.title)}" loading="lazy"></figure>`;
    return "";
  };
  const section = (f) => {
    const links = [`<a class="ft-try" href="./#${FEATURE_TRY[f.id] ?? "stage"}">Try it live</a>`];
    const l = f.lesson && lesson(f.lesson);
    if (l) links.push(`<a href="${l.href}">How-to: ${esc(l.title)}</a>`);
    for (const d of f.docs ?? []) { const r = doc(d); links.push(`<a href="${r.href}">${esc(r.title)}</a>`); }
    return `<section id="${f.id}" class="ft" aria-labelledby="${f.id}-h">
  <h2 id="${f.id}-h">${esc(f.title)}</h2>
  <p class="ft-lede">${esc(f.lede)}</p>
  ${media(f)}
  <ul>${f.bullets.map((b) => `<li>${esc(b)}</li>`).join("")}</ul>
  <p class="ft-links">${links.join("")}</p>
</section>`;
  };
  return `<div class="inner doc-layout ft-layout">${nav}<article class="prose ft-page">
<header id="top" class="ft-head">
  <p class="kicker">Features</p>
  <h1>Everything in Lens.</h1>
  <p class="ft-lede">Every part of Lens on one page: what it does, a short clip, and where to try it. Everything is off until you turn it on, and every change can be undone.</p>
</header>
${groups.flatMap(([, ids]) => ids).map((id) => section(byId[id])).join("\n")}
<section id="trust" class="ft" aria-labelledby="trust-h">
  <h2 id="trust-h">How Lens behaves</h2>
  <dl class="ft-trust">${trust.map(([t, d]) => `<div><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join("")}</dl>
</section>
<section id="works-on" class="ft" aria-labelledby="wo-h-ft">
  <h2 id="wo-h-ft">Works on</h2>
  <p>Expected support, based on the Windows features each part uses. Testing on real machines is ongoing.</p>
  <div class="table-wrap"><table><thead><tr><th scope="col">Feature</th><th scope="col">Windows 10</th><th scope="col">Windows 11</th></tr></thead><tbody>${WORKS_ON.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
  <p class="ft-links"><a class="ft-try" href="download.html">Download Lens</a><a href="docs/">Read the docs</a></p>
</section>
</article></div>`;
}
