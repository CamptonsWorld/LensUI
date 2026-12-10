// The website's Build page (build.html): how to change Lens with your own AI and send it in, and
// who already has. Source of truth for the rules: docs/BUILD_WITH_AI.md and CONTRIBUTING.md; plan:
// docs/plans/build-with-ai.md. The contributors list comes from the history at build time
// (tools/contrib/contributors.mjs), so the page needs no script.
import { esc } from "../lib/markdown.mjs";
import { REPO } from "../lib/layout.mjs";

/** The prompt in docs/BUILD_WITH_AI.md, kept word for word (src/__tests__/contribCheck.test.ts checks). */
export const STARTER_PROMPT = `I want to change Lens (this repo). Before writing any code:
1. Read AGENTS.md, CONTRIBUTING.md, DESIGN.md §1 and §8, docs/VOICE_AND_STYLE.md §2-3, and docs/BUILD_WITH_AI.md.
2. If this is a new feature, write docs/plans/<feature>.md first using the template in CAMPTON_PHILOSOPHY.md §12, and show it to me.
3. Keep the change small and to one purpose. Don't add dependencies unless I agree.
4. Follow AGENTS.md: anything that changes Windows is off by default and has an undo in "Remove all Lens changes"; nothing is sent online; nothing signs in or pays on its own.
5. When done, run \`bun run contrib:check\` and fix what it reports, then write the PR description from its summary.

What I want: <describe the change in your own words>`;

const LANES = [
  {
    title: "Share",
    lede: "A look, a desk, a Dock style or a plugin.",
    points: [
      "It's a file, so people can use it as soon as you share it.",
      "Lens checks a look when it's opened; plugins run sealed off and arrive switched off.",
      "Your name, licence and the AI you used travel inside the file.",
    ],
  },
  {
    title: "Change Lens",
    lede: "A feature, a fix, a setting, anything in Lens itself.",
    points: [
      "Send it as a pull request on GitHub.",
      "Checked automatically, read by Claude, then Campton decides.",
      "Ships in the next release, with your name in it.",
    ],
  },
];

const STEPS = [
  ["Fork and open it", `Fork <a href="${REPO}">CamptonsWorld/LensUI</a>, clone your fork and open it with the AI you use.`],
  ["Paste the prompt", "Paste the starter prompt below and say what you want. Your AI reads Lens's own rules first, the same ones our agents follow."],
  ["Try it", "<code>bun install</code>, then <code>bun run tauri dev</code> on Windows 10 or 11. Before and after screenshots, dark and light."],
  ["Check it", "<code>bun run contrib:check</code> checks sign-off, size, dependencies and secrets, runs the tests for what you touched, and writes your PR summary."],
  ["Send it", "Sign off each commit with <code>git commit -s</code>, say which AI helped, and open the pull request."],
  ["Get credit", "Merged changes go in CONTRIBUTORS.md and the release notes, under the name you choose."],
];

const CHECKS = [
  ["Sign-off", "Each commit says you may send it under MIT (<code>git commit -s</code>)."],
  ["AI used", "The PR names the AI that helped, or says none. It isn't held against the change."],
  ["Size", "One purpose, under about 1,500 changed lines. Bigger features start as an idea."],
  ["Safety", "Nothing that changes Windows without an undo, sends data, signs in or pays on its own (AGENTS.md)."],
  ["No surprises", "No new dependencies without a yes, no programs or keys in the code."],
];

/** @param {{ contributors: { name: string, changes: number, first: string }[] }} o */
export function buildPage({ contributors = [] }) {
  const people = contributors.length
    ? `<div class="table"><table><thead><tr><th>Name</th><th>Changes</th><th>Since</th></tr></thead><tbody>${contributors
        .map((p) => `<tr><td>${esc(p.name)}</td><td>${p.changes}</td><td class="meta">${esc(p.first)}</td></tr>`)
        .join("")}</tbody></table></div>`
    : `<p class="note">No one outside the core team yet. The first merged change puts its maker here.</p>`;
  return `<section class="hero" style="padding-top:56px"><div class="inner"><p class="eyebrow">Build Lens</p><h1>Change Lens with your own AI.</h1>
<p class="lede">Lens is open source. Ask the AI you already use for the feature you want, send it in, and if it's accepted it ships in the next release with your name on it.</p>
<p style="margin-top:24px"><a class="btn primary" href="${REPO}/blob/main/docs/BUILD_WITH_AI.md">Read the guide</a> <a class="btn" href="${REPO}/fork">Fork on GitHub</a></p></div></section>
<section style="padding-top:24px"><div class="inner">
<h2 id="lanes">Two kinds of change</h2>
<div class="grid">${LANES.map((l) => `<div class="card"><h3>${esc(l.title)}</h3><p>${esc(l.lede)}</p><ul>${l.points.map((p) => `<li>${esc(p)}</li>`).join("")}</ul></div>`).join("")}</div>
<p class="meta">Not sure which, or it's a big feature? <a href="feedback.html?kind=enhancement#write">Suggest it as an idea</a> first, so nobody builds something that can't be merged.</p>
<h2 id="how" style="margin-top:40px">How it works</h2>
<ol>${STEPS.map(([t, d]) => `<li><strong>${esc(t)}.</strong> ${d}</li>`).join("")}</ol>
<h2 id="prompt" style="margin-top:40px">The starter prompt</h2>
<p>Works with Claude Code, Codex, Cursor, Copilot, Gemini or a local model.</p>
<pre tabindex="0" aria-label="Starter prompt" style="white-space:pre-wrap"><code>${esc(STARTER_PROMPT)}</code></pre>
<h2 id="checks" style="margin-top:40px">What every change is checked for</h2>
<div class="table"><table><tbody>${CHECKS.map(([t, d]) => `<tr><th scope="row">${esc(t)}</th><td>${d}</td></tr>`).join("")}</tbody></table></div>
<p class="note" style="margin-top:16px">Nobody runs your change on their PC until it's merged and released. Windows hooks, Lens ID, the updater and the workflows always get Campton's own review.</p>
<h2 id="people" style="margin-top:40px">People who've built Lens</h2>
${people}
<p class="meta">Pick the name shown: your GitHub handle, your real name or your Lens ID name. <a href="${REPO}/blob/main/CONTRIBUTORS.md">CONTRIBUTORS.md</a></p>
</div></section>`;
}
