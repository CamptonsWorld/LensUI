// The Lens Buddy page: a Buddy, live in the browser. The figure is drawn by the same code
// Lens uses (js/lensbuddy.js, built from src/buddy by tools/buddy/build.mjs), so what you see and
// make here is what Lens shows. The controls are filled in by js/buddy.js.
import { REPO } from "../lib/layout.mjs";

const cards = (list) => `<div class="grid cm-grid">${list.map(([h, p]) => `<div class="card"><h3>${h}</h3><p>${p}</p></div>`).join("")}</div>`;

export function buddyPage() {
  return `<section class="cm-top"><div class="inner">
<p class="eyebrow"><b class="beta-chip">Beta preview</b> Coming to Lens 0.7.5</p>
<h1>Lens Buddy.</h1>
<p class="lede">A figure for Lens that looks at you, moves, and answers when you talk to it. Make it yours: its body, its hair, its look and what it wears, and call it what you like.</p>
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
