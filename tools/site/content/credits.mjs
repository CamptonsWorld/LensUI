// The website's Credits page (credits.html): every open source project Lens is built on, the
// people behind them, the open data, fonts and ideas, and the credits reel. Data: src/credits/credits.json
// (tools/credits/gen.mjs, from the lock files), the same file Settings › About › Open source reads.
// The page works without scripts; js/credits.js adds search, licence filters and the reel.
import { esc } from "../lib/markdown.mjs";
import { REPO } from "../lib/layout.mjs";

const fmt = (n) => n.toLocaleString("en-US");
const ARROW = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9"/></svg>`;
const PLAY = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.6-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/></svg>`;
const HUES = ["#818cf8", "#38bdf8", "#3ddc97", "#ffd43b", "#ff9f43"];

/** Licence families as shares of the shipped packages (mirrors licenceShares in src/credits/model.ts). */
function shares(licences, keep = 5) {
  const total = licences.reduce((s, l) => s + l.n, 0) || 1;
  const rest = licences.slice(keep).reduce((s, l) => s + l.n, 0);
  return [...licences.slice(0, keep), ...(rest ? [{ name: "Other", n: rest }] : [])].map((l) => ({ ...l, pct: Math.round((l.n / total) * 1000) / 10 }));
}

const card = (f) => {
  const href = f.repo ? `https://github.com/${f.repo}` : f.url;
  return `<a class="cr-card" href="${esc(href)}" rel="noopener"><span class="cr-card-top"><b>${esc(f.name)}</b>${ARROW}</span><span class="cr-by">${esc(f.by)}</span><span class="cr-line">${esc(f.line)}</span><span class="cr-foot">${f.licence ? `<span class="cr-chip">${esc(f.licence)}</span>` : ""}${f.repo ? `<span class="cr-gh">${esc(f.repo)}</span>` : ""}</span></a>`;
};

const row = (p) => `<li data-q="${esc([p.name, p.by, p.licence, p.gh ?? "", p.desc, ...p.packages].join(" ").toLowerCase())}" data-l="${esc(p.licence.toLowerCase())}"><a class="cr-row" href="${esc(p.repo)}" rel="noopener" title="${esc(p.packages.join(", "))}"><span class="cr-row-name">${esc(p.name)}${p.packages.length > 1 ? `<small>${p.packages.length} packages</small>` : ""}${p.tool ? "<small>build tool</small>" : ""}</span><span class="cr-row-by">${esc(p.by)}</span><span class="cr-row-desc">${esc(p.desc)}</span><span class="cr-chip">${esc(p.licence)}</span></a></li>`;

/** @param {{ credits: import("../../../src/credits/model").Credits }} o */
export function creditsPage({ credits }) {
  const { counts } = credits;
  const sh = shares(credits.licences);
  const tiers = credits.tiers.map((t) => {
    const items = credits.featured.filter((f) => f.tier === t.id);
    if (!items.length) return "";
    return `<div class="cr-tier" id="${t.id}"><div class="cr-tier-head"><h2>${esc(t.title)}</h2><p>${esc(t.line)}</p></div><div class="cr-grid">${items.map(card).join("")}</div></div>`;
  }).join("");
  return `<section class="hero cr-hero"><div class="inner"><p class="eyebrow">Credits</p>
<h1>Lens stands on <span class="spectrum-text">open source</span>.</h1>
<p class="lede">Every project, person and open dataset that Lens is made from, straight from the build. Thank you.</p>
<div class="actions"><button type="button" class="btn big primary cr-roll" data-roll hidden>${PLAY}Roll the credits</button><a class="btn big ghost" href="${REPO}/blob/main/public/credits/THIRD_PARTY_LICENSES.txt">Licence texts</a></div>
<dl class="cr-stats">
<div><dt>Packages</dt><dd>${fmt(counts.packages)}</dd></div>
<div><dt>Projects</dt><dd>${fmt(counts.projects)}</dd></div>
<div><dt>People named</dt><dd>${fmt(counts.people)}</dd></div>
<div><dt>Data, fonts, ideas</dt><dd>${fmt(credits.featured.filter((f) => f.tier !== "foundation" && f.tier !== "inside").length)}</dd></div>
</dl>
<div class="cr-lic"><div class="cr-bar" role="img" aria-label="Licences: ${esc(sh.map((s) => `${s.name} ${s.pct}%`).join(", "))}">${sh.map((s, i) => `<span style="flex-grow:${s.n};background:${HUES[i] ?? "rgb(var(--ink) / .28)"}"></span>`).join("")}</div>
<div class="cr-keys">${sh.map((s, i) => `<button type="button" class="cr-key" data-lic="${esc(s.name === "Other" ? "" : s.name.toLowerCase())}" aria-pressed="false"${s.name === "Other" ? " disabled" : ""}><i style="background:${HUES[i] ?? "rgb(var(--ink) / .28)"}"></i>${esc(s.name)} <span>${s.pct}%</span></button>`).join("")}</div></div>
</div></section>
<section class="sec tight"><div class="inner">
${tiers}
<div class="cr-tier" id="all"><div class="cr-tier-head"><h2>Every project</h2><p>${fmt(counts.projects)} projects in the Windows build and ${counts.tools} build tools, read from Cargo.lock and bun.lock for every release. Pick a licence above to filter.</p></div>
<label class="cr-search"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input type="search" placeholder="Search projects, people or licences" aria-label="Search open source projects" data-search><span class="cr-count" data-count aria-live="polite"></span></label>
<ul class="cr-list" data-list>${credits.projects.map(row).join("")}</ul>
<p class="cr-none" data-none hidden>Nothing matches.</p>
</div>
<div class="cr-you card"><h2>And you.</h2><p>Everyone who tests Lens, reports a bug, suggests an idea or builds a piece of it. Your name goes in the release notes and <a href="${REPO}/blob/main/CONTRIBUTORS.md">CONTRIBUTORS.md</a>.</p>
<p class="actions"><a class="btn" href="test.html">Test Lens</a><a class="btn" href="feedback.html#write">Report a bug</a><a class="btn" href="build.html">Build Lens</a></p></div>
<p class="meta cr-fine">Something missing or credited wrong? <a href="feedback.html#write">Tell us</a> and it's fixed in the next release. Names and logos belong to their owners. Lens is MIT-licensed; the full text of every licence above ships with the app in <code>THIRD_PARTY_LICENSES.txt</code>.</p>
</div></section>`;
}
