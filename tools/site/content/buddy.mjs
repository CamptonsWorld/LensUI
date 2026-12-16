// The Lens Buddy pages, under the site's Buddy tab: buddy.html is the Buddy maker (the demo), and
// buddy-studio.html is the full studio, a Buddy live in the browser. The figure is drawn by the same code
// Lens uses (js/lensbuddy.js, built from src/buddy by tools/buddy/build.mjs), so what you see and
// make here is what Lens shows. The controls are filled in by js/buddy.js.
import { REPO } from "../lib/layout.mjs";

// The Buddy maker, the Buddy page's demo: a live Buddy (js/lensbuddy.js, the same figure Lens draws)
// on the left, five steps on the right (its shape on sliders, look, hair, what it wears, its name),
// each pick shown on the figure at once (js/buddymaker.js). It ends on the full studio
// (buddy-studio.html).
// The looks here are the ones Lens shows (SHOWN_LOOKS in src/buddy/looks.ts: clay is held back).
const BUDDY_MOVES = [["hello", "Wave"], ["dance", "Dance"], ["cheer", "Cheer"], ["bow", "Bow"]];
const BUDDY_STEPS = [["Shape", "Set its shape"], ["Look", "Pick a look"], ["Hair", "Pick its hair"], ["Wear", "Dress it up"], ["Name", "Give it a name"]];
// The same nine nudges as the studio's Shape panel (src/buddy/render/shape.ts SHAPE_COPY), from -1 to 1.
const BUDDY_SHAPE = [["head", "Head", "Smaller", "Bigger"], ["shoulders", "Shoulders", "Narrower", "Wider"], ["waist", "Waist", "Narrower", "Wider"], ["hips", "Hips", "Narrower", "Wider"], ["torso", "Torso", "Shorter", "Longer"], ["arms", "Arms", "Shorter", "Longer"], ["legs", "Legs", "Shorter", "Longer"], ["limbs", "Arms and legs", "Finer", "Sturdier"], ["hands", "Hands and feet", "Smaller", "Bigger"]];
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
// Small line icons for the maker (24-unit box, drawn with currentColor).
const ICON = {
  shape: `<path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="17" r="2"/>`,
  look: `<path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.8-.8 1.8-1.7 0-.5-.2-.9-.5-1.2-.3-.4-.5-.8-.5-1.3 0-1 .8-1.8 1.8-1.8H17a4 4 0 0 0 4-4c0-4.4-4-8-9-8z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10.5" cy="7" r="1.2"/><circle cx="15" cy="7.5" r="1.2"/>`,
  hair: `<circle cx="12" cy="13" r="6"/><path d="M5.5 12.5C5.5 7.5 9 5 12 5s6.5 2.5 6.5 7.5c-2-.3-4.5-1.6-6-4-1.5 2.4-4 3.7-7 4z"/>`,
  wear: `<path d="M9 4 4 7l2 4 2-1v10h8V10l2 1 2-4-5-3c-.6 1.4-1.7 2-3 2s-2.4-.6-3-2z"/>`,
  name: `<path d="M3 4h8.5L21 13.5 13.5 21 4 11.5z" stroke-linejoin="round"/><circle cx="8" cy="8.5" r="1.4"/>`,
  hello: `<path d="M8 13V6.5a1.5 1.5 0 0 1 3 0V11m0-5.5V4.5a1.5 1.5 0 0 1 3 0V11m0-5a1.5 1.5 0 0 1 3 0v6m0-3a1.5 1.5 0 0 1 3 0v4.5A7.5 7.5 0 0 1 12.5 21 6.5 6.5 0 0 1 7 18l-3-4.5a1.6 1.6 0 0 1 2.6-1.8L8 13.5"/>`,
  dance: `<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>`,
  cheer: `<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.7 1.8 1.8.7-1.8.7L19 20l-.7-1.8-1.8-.7 1.8-.7z"/>`,
  bow: `<circle cx="12" cy="5" r="2"/><path d="M12 8c-2.5 0-4 1.6-4 4l1 2.5M12 8c2.5 0 4 1.6 4 4l-1 2.5M10 14l-1 7M14 14l1 7"/>`,
  back: `<path d="M15 5l-7 7 7 7"/>`,
  next: `<path d="M9 5l7 7-7 7"/>`,
  done: `<path d="M5 12.5l4.5 4.5L19 7.5"/>`,
  reset: `<path d="M4 4v6h6"/><path d="M5.5 15a7.5 7.5 0 1 0 1.6-8.1L4 10"/>`,
  studio: `<path d="M14 4h6v6M20 4l-8 8M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>`,
};
const icon = (id) => `<svg class="bdx-i" viewBox="0 0 24 24" aria-hidden="true">${ICON[id]}</svg>`;
const bdcPick = (group, list, on, extra = "") => list.map(([id, label], i) => `<button type="button" role="radio" class="bdc-opt" data-${group}="${id}" aria-checked="${id === on}" tabindex="${id === on || (!on && i === 0) ? 0 : -1}"${extra}>${label}</button>`).join("");
const STEP_ICONS = ["shape", "look", "hair", "wear", "name"];
const BUDDY_MAKER = `<section id="f-buddy" class="bdx" aria-label="Make your Buddy">
  <div class="bdb-figure" id="bdb-figure" role="img" aria-label="Your Buddy. It looks at your pointer; drag it to turn it round."></div>
  <div class="bdx-title">
    <p class="bdx-eyebrow"><b class="beta-chip">Beta preview</b> Coming to Lens 0.7.5</p>
    <h1>Lens Buddy.</h1>
    <p class="bdx-lede">A little figure that keeps you company on your desktop. Make yours: every pick shows on it at once.</p>
    <a class="bdx-desk-link" href="buddy-desk.html">See it on a live Lens desktop</a>
  </div>
  <p class="meta bdb-none" id="bdb-none" hidden>This browser can't draw the Buddy (it needs WebGL 2). It will still run in Lens.</p>
  <div class="bdx-foot">
    <p class="bdc-tag"><b id="bdc-name">Buddy</b><span class="bdc-turn">Drag to turn it round</span></p>
    <div class="bdx-moves" role="group" aria-label="Try a move">${BUDDY_MOVES.map(([id, l]) => `<button type="button" class="bdx-ib" data-move="${id}" aria-label="${l}" title="${l}">${icon(id)}</button>`).join("")}</div>
  </div>
  <div class="bdx-panel" id="bdc">
    <div class="bdc-steps" role="tablist" aria-label="Buddy steps">${BUDDY_STEPS.map(([n], i) => `<button type="button" role="tab" class="bdc-st" id="bdc-t-${i}" aria-controls="bdc-p-${i}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" title="${n}">${icon(STEP_ICONS[i])}<span>${n}</span></button>`).join("")}</div>
    <div class="bdc-panels">
      <div class="bdc-p" role="tabpanel" id="bdc-p-0" aria-labelledby="bdc-t-0">
        <div class="bdc-ph"><h3>${BUDDY_STEPS[0][1]}</h3><button type="button" class="bdx-ib bdx-ib-s" id="bdc-shape-reset" aria-label="Put the shape back as drawn" title="As drawn" disabled>${icon("reset")}</button></div>
        <div class="bdc-sliders">${BUDDY_SHAPE.map(([id, label, less, more]) => `<label class="bdc-slider"><span class="bdc-sl-top"><b>${label}</b><span class="bdc-sl-ends" aria-hidden="true">${less} · ${more}</span></span><input type="range" min="-1" max="1" step="0.05" value="0" data-shape="${id}" aria-label="${label}" aria-valuetext="As drawn"></label>`).join("")}</div>
      </div>
      <div class="bdc-p" role="tabpanel" id="bdc-p-1" aria-labelledby="bdc-t-1" hidden>
        <div class="bdc-ph"><h3>${BUDDY_STEPS[1][1]}</h3><p class="bdc-line" id="bdc-look-line">The Lens cloud, in the shape of a body.</p></div>
        <div class="bdc-looks" role="radiogroup" aria-label="Look">${BUDDY_LOOKS.map(([id, n], i) => `<button type="button" role="radio" class="bdc-look" data-look="${id}" aria-checked="${i === 0}" tabindex="${i === 0 ? 0 : -1}"><i class="bdc-sw bdc-sw-${id}" aria-hidden="true"></i>${n}</button>`).join("")}</div>
      </div>
      <div class="bdc-p" role="tabpanel" id="bdc-p-2" aria-labelledby="bdc-t-2" hidden>
        <div class="bdc-ph"><h3>${BUDDY_STEPS[2][1]}</h3></div>
        <div class="bdc-opts" role="radiogroup" aria-label="Hair">${bdcPick("hair", BUDDY_HAIR, "none")}</div>
      </div>
      <div class="bdc-p" role="tabpanel" id="bdc-p-3" aria-labelledby="bdc-t-3" hidden>
        <div class="bdc-ph"><h3>${BUDDY_STEPS[3][1]}</h3></div>
        ${BUDDY_SLOTS.map(([slot, label]) => `<div class="bdc-row"><p class="bdc-rl" id="bdc-w-${slot}">${label}</p><div class="bdc-opts" role="radiogroup" aria-labelledby="bdc-w-${slot}">${bdcPick("wear", [["none", "None"], ...BUDDY_WEAR[slot]], "none", ` data-slot="${slot}"`)}</div></div>`).join("")}
      </div>
      <div class="bdc-p" role="tabpanel" id="bdc-p-4" aria-labelledby="bdc-t-4" hidden>
        <div class="bdc-ph"><h3>${BUDDY_STEPS[4][1]}</h3></div>
        <input class="bdc-input" id="bdc-input" type="text" maxlength="20" autocomplete="off" spellcheck="false" placeholder="Buddy" aria-label="Name">
        <p class="bdc-line">It's kept on this page only.</p>
      </div>
      <div class="bdc-p bdc-done" id="bdc-p-5" role="region" aria-labelledby="bdc-done-h" hidden>
        <div class="bdc-ph"><h3 id="bdc-done-h">Say hi to <span id="bdc-done-name">Buddy</span>.</h3></div>
        <ul class="bdc-sum" id="bdc-sum"></ul>
        <div class="bdc-go"><a class="btn primary" href="buddy-studio.html">${icon("studio")}Full studio</a><button type="button" class="btn" id="bdc-again">${icon("reset")}Start again</button></div>
        <p class="bdc-line">The full studio adds eyes, colours for what it wears, and talking to it.</p>
      </div>
    </div>
    <div class="bdc-foot"><button type="button" class="bdx-ib bdc-back" aria-label="Back" title="Back" hidden>${icon("back")}</button><span class="bdc-gap"></span><button type="button" class="bdx-ib bdx-ib-go bdc-next" aria-label="Next" title="Next">${icon("next")}${icon("done")}</button></div>
  </div>
</section>
`;


const cards = (list) => `<div class="grid cm-grid">${list.map(([h, p]) => `<div class="card"><h3>${h}</h3><p>${p}</p></div>`).join("")}</div>`;

export function buddyPage() {
  return `${BUDDY_MAKER}
<section class="cm-body"><div class="inner">
<h2 id="does">What a Buddy does</h2>
${cards([
    ["Shows what Lens is doing", "It thinks while Lens thinks, works while Lens works, and waits with you when something needs your OK."],
    ["Talks with you", "Type or speak. It answers with the AI you already use in Lens, aloud if you like, in Lens Voice or a voice you made in Voicebox."],
    ["Copies your moves", "In the camera gestures setup it stands in the corner, copies your arms and head like a mirror, and cheers when you get a move right."],
    ["Yours to make", "Sixteen looks, hair, a shape you set part by part, and things to wear, each with its own picture and colour."],
    ["On your phone", "Lens Mobile shows your Buddy's head and shoulders at the top of your chat with Lens."],
    ["Easy to share", "A Buddy is a small file or a line of text. It holds a name and a look, and nothing about you."],
  ])}
<p>Lens Buddy is a beta preview: it arrives in Lens 0.7.5, and it may still change. <a href="${REPO}/blob/main/docs/plans/lens-buddy.md">Read the plan</a>.</p>
<p><a class="btn primary" href="download.html">Download Lens</a></p>
</div></section>`;
}

// The full studio, the same one as in Lens, from the maker's last step.
export function buddyStudioPage() {
  return `<section class="cm-top"><div class="inner">
<p class="eyebrow"><b class="beta-chip">Beta preview</b> Coming to Lens 0.7.5</p>
<h1>The Lens Buddy studio.</h1>
<p class="lede">Everything the Buddy maker has, and more: its shape part by part, its eyes, colours for what it wears, and talking to it.</p>
<p><a href="buddy.html">Back to the Buddy maker</a></p>
</div></section>
<section class="cm-body"><div class="inner wide">
<div class="bd-app" id="buddy-studio" data-studio="js/buddystudio.js" data-studio-css="css/buddystudio.css">
  <div class="bd-wait" id="bd-wait">
    <div class="bd-skel-head" aria-hidden="true"><i class="bd-skel-orb"></i><span class="bd-skel-title"><b></b><i></i></span><span class="bd-skel-gap"></span><i class="bd-skel-key"></i><i class="bd-skel-key"></i><i class="bd-skel-key"></i></div>
    <div class="bd-skel-body">
      <div class="bd-skel-main">
        <div class="bd-skel-stage">
          <div class="bd-figure" id="bd-figure" role="img" aria-label="A Lens Buddy, while its studio loads."></div>
          <p class="bd-wait-line" id="bd-wait-line">Opening the studio</p>
        </div>
        <i class="bd-skel-row"></i><i class="bd-skel-row"></i><i class="bd-skel-talk"></i>
      </div>
      <div class="bd-skel-side" aria-hidden="true"><i class="bd-skel-steps"></i><i class="bd-skel-panel"></i><i class="bd-skel-nav"></i></div>
    </div>
  </div>
  <p class="meta bd-none" id="bd-none" hidden>This browser can't draw the Buddy (it needs WebGL 2). It will still run in Lens.</p>
</div>
<p class="meta cm-cap">The Lens Buddy studio, the same one as in Lens, running in your browser. Answers here are sample lines, and nothing you make or type is sent anywhere: it's kept in this browser only.</p>
</div></section>
`;
}

// Lens Buddy on a live Lens desktop (js/buddydesk.js): the real Dock, Top Bar and windows, full screen,
// with the Buddy in a corner, travelling as an orb. Not in the site's menus: reached from the Buddy page.
export function buddyDeskPage() {
  return `<section class="bdk" aria-label="Lens Buddy on a live Lens desktop">
  <div class="bdk-desk" id="bdk-desk"></div>
  <div class="bdk-stage" aria-hidden="false">
    <canvas class="bdk-trail" id="bdk-trail" aria-hidden="true"></canvas>
    <div class="bdk-buddy" id="bdk-buddy"><div class="bdk-fig" id="bdk-fig" role="img" aria-label="Lens Buddy. It looks at your pointer."></div></div>
    <div class="bdk-orb" id="bdk-orb" aria-hidden="true" hidden><div class="bdk-orb-in"><span class="bdk-orb-halo"></span><span class="bdk-orb-body"><span class="bdk-orb-glass"><span class="lens-cloud"><i></i><i></i><i></i><i></i><i></i><i></i></span></span><img class="bdk-orb-ov" src="./brand/lens-logo-overlay.svg" alt="" width="80" height="80"><span class="bdk-eyes"><i></i><i></i></span></span></div></div>
  </div>
  <p class="bdk-bubble" id="bdk-bubble" aria-live="polite" hidden></p>
  <p class="meta bdk-none" id="bdk-none" hidden>This browser can't draw the Buddy (it needs WebGL 2). It will still run in Lens.</p>
  <div class="bdk-top">
    <a class="bdk-back" href="buddy.html" title="Back to the Buddy page (Esc)" aria-label="Back to the Buddy page"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></a>
    <nav class="bdk-scenes" id="bdk-scenes" aria-label="Scenes"></nav>
    <button type="button" class="bdk-play" id="bdk-play" title="Stop after this scene" aria-label="Pause"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6v12M15 6v12"/></svg></button>
  </div>
  <p class="bdk-cap" id="bdk-cap"><b class="beta-chip">Mock-up</b> <b id="bdk-cap-k"></b><span></span></p>
</section>`;
}
