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
const bdcPick = (group, list, on, extra = "") => list.map(([id, label], i) => `<button type="button" role="radio" class="bdc-opt" data-${group}="${id}" aria-checked="${id === on}" tabindex="${id === on || (!on && i === 0) ? 0 : -1}"${extra}>${label}</button>`).join("");
const BUDDY_MAKER = `<section id="f-buddy" class="cm-body bdb-sec" aria-label="Make your Buddy">
  <div class="inner wide">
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
            <div class="bdc-ph"><h3>${BUDDY_STEPS[0][1]}</h3><button type="button" class="bdc-reset" id="bdc-shape-reset" disabled>As drawn</button></div>
            <div class="bdc-sliders">${BUDDY_SHAPE.map(([id, label, less, more]) => `<label class="bdc-slider"><span class="bdc-sl-top"><b>${label}</b></span><input type="range" min="-1" max="1" step="0.05" value="0" data-shape="${id}" aria-label="${label}" aria-valuetext="As drawn"><span class="bdc-sl-ends" aria-hidden="true"><span>${less}</span><span>${more}</span></span></label>`).join("")}</div>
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
            <div class="bdc-go"><a class="btn primary" href="buddy-studio.html">Open the full studio</a><button type="button" class="btn" id="bdc-again">Start again</button></div>
            <p class="dl-fine">The full studio adds shape, eyes, colours for what it wears, and talking to it. Lens Buddy is coming to Lens 0.7.5 as a beta preview.</p>
          </div>
        </div>
        <div class="bdc-foot"><button type="button" class="btn bdc-back" hidden>Back</button><span class="bdc-gap"></span><button type="button" class="btn primary bdc-next">Next</button></div>
      </div>
    </div>
  </div>
</section>
`;


const cards = (list) => `<div class="grid cm-grid">${list.map(([h, p]) => `<div class="card"><h3>${h}</h3><p>${p}</p></div>`).join("")}</div>`;

export function buddyPage() {
  return `<section class="cm-top"><div class="inner">
<p class="eyebrow"><b class="beta-chip">Beta preview</b> Coming to Lens 0.7.5</p>
<h1>Lens Buddy.</h1>
<p class="lede">A little figure that keeps you company on your desktop. It looks at you, shows what Lens is doing, and answers when you talk to it. Make one below: every pick shows on it at once.</p>
</div></section>
${BUDDY_MAKER}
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
