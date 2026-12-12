// Builds the GitHub Pages site into docs/site/: Home (live demo windows), Docs (with search),
// Download, Testers, Feedback and Build, plus redirects from the old Features/Try/Vision/Changelog URLs.
//
//   node tools/site/build.mjs              full build
//   node tools/site/build.mjs --data-only  just docs/site/data/packs.json (for tools/media/record.mjs)
//   node tools/site/build.mjs --no-live    skip re-bundling the live widgets (faster while editing)
//
// Inputs: tools/site/pages.mjs, docs/media/ (clips), docs/guide-for-users/*.md, the repository
// docs, src/themes/packs.ts, the Guide index and docs/tester/LATEST.json (or the
// research/daily branch's copy). Outputs are git-ignored (docs/site/.gitignore); Pages builds them.
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, copyFileSync, rmSync } from "node:fs";
import { dirname, join, resolve, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { render, setLinkResolver, slugify, esc } from "./lib/markdown.mjs";
import { page, REPO, setStars, SITE_COMMUNITY } from "./lib/layout.mjs";
import { writePacks } from "./lib/packs.mjs";
import { loadDockStyles, loadDockFinishes } from "./lib/dockstyles.mjs";
import { home, download, featuresPage, AGENT_SECTION, MOBILE_SECTION } from "./pages.mjs";
import { buildBrand } from "./lib/logo.mjs";
import { writeIcons, writeFavicons } from "./lib/icons.mjs";
import { FEATURES, TRUST } from "./content/features.mjs";
import { feedbackPage } from "./content/feedback.mjs";
import { forumPage, chatPage } from "./content/community.mjs";
import { buildPage } from "./content/build.mjs";
import { creditsPage } from "./content/credits.mjs";
import { people as contributorsFrom } from "../contrib/contributors.mjs";
import { createRequire } from "node:module";
const feedbackLib = createRequire(import.meta.url)("../feedback/lib.cjs");

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");
const site = join(root, "docs/site");
const args = new Set(process.argv.slice(2));
const write = (rel, html) => { const f = join(site, rel); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, html); };
const git = (...a) => { try { return execFileSync("git", ["-C", root, ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch { return null; } };
const read = (p) => (existsSync(join(root, p)) ? readFileSync(join(root, p), "utf8") : null);
const stripComments = (md) => md.replace(/<!--[\s\S]*?-->/g, "");

// ---- GitHub stars for the header and hero (build time; offline → no count) --------------------
let stars = null;
try {
  const r = await fetch("https://api.github.com/repos/CamptonsWorld/LensUI", { headers: { accept: "application/vnd.github+json", ...(process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) }, signal: AbortSignal.timeout(4000) });
  if (r.ok) stars = (await r.json()).stargazers_count || null; // 0 stars → no count
} catch { /* offline */ }
setStars(stars);
// ---- the newest release's installer and its SHA-256, for "Check your download" on download.html --------
// GitHub lists a digest for each release file; SHA256SUMS.txt (release.yml) is the fallback. Offline → none.
// LENS_SITE_RELEASE_JSON=<file> stands in for the API answer (testing).
let release = null;
try {
  const gh = { accept: "application/vnd.github+json", ...(process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) };
  const list = process.env.LENS_SITE_RELEASE_JSON ? JSON.parse(readFileSync(process.env.LENS_SITE_RELEASE_JSON, "utf8"))
    : await fetch("https://api.github.com/repos/CamptonsWorld/LensUI/releases?per_page=10", { headers: gh, signal: AbortSignal.timeout(5000) }).then((r) => (r.ok ? r.json() : []));
  const rel = list.find((r) => !r.draft);
  const exe = rel?.assets?.find((a) => /setup\.exe$/i.test(a.name)) ?? rel?.assets?.find((a) => /\.exe$/i.test(a.name));
  if (exe) {
    let sha = /^sha256:([0-9a-f]{64})$/i.exec(exe.digest ?? "")?.[1] ?? null;
    const sums = rel.assets.find((a) => a.name === "SHA256SUMS.txt");
    if (!sha && sums && !process.env.LENS_SITE_RELEASE_JSON) {
      const txt = await fetch(sums.browser_download_url, { signal: AbortSignal.timeout(5000) }).then((r) => (r.ok ? r.text() : ""));
      sha = txt.split("\n").map((l) => l.trim().split(/\s+/)).find(([, n]) => n === exe.name)?.[0] ?? null;
    }
    release = { tag: rel.tag_name, url: rel.html_url, file: exe.name, fileUrl: exe.browser_download_url, size: exe.size ?? null, sha: sha?.toLowerCase() ?? null, sums: sums?.browser_download_url ?? null, pre: !!rel.prerelease };
  }
} catch { /* offline */ }
// The version the site names next to Download: the release on offer, or package.json when offline.
const siteVersion = (release?.tag ?? JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version ?? "").replace(/^v/, "");

// ---- data ----------------------------------------------------------------------------------
const packs = await writePacks(join(site, "data/packs.json"));
if (args.has("--data-only")) { console.log(`[site] data/packs.json (${packs.length} packs)`); process.exit(0); }

if (!args.has("--no-live")) {
  const live = await import("./live/build-live.mjs");
  await live.buildDock(); await live.buildPlayground(); await live.buildThemes(); await live.buildApp();
  const g = await live.buildGuide();
  console.log(`[site] live widgets built (guide search from ${g.source})`);
}

// ---- brand: favicon, OG card, logos and the animated logo's layers ---------------------------
const brandOut = buildBrand(root, site);

// ---- media: copy docs/media into the site (Pages only serves docs/site) --------------------
rmSync(join(site, "media"), { recursive: true, force: true });
mkdirSync(join(site, "media"), { recursive: true });
let clips = [];
if (existsSync(join(root, "docs/media/clips.json"))) {
  clips = JSON.parse(read("docs/media/clips.json")).filter((c) => c.mp4);
  for (const f of readdirSync(join(root, "docs/media"))) if (/\.(mp4|webp|gif|json)$/.test(f)) copyFileSync(join(root, "docs/media", f), join(site, "media", f));
}

// Real icons and screenshots for the apps section, from the pinned commits in the Lens Apps catalogue.
try { execFileSync("node", [join(here, "fetch-app-media.mjs")], { stdio: "inherit" }); } catch { console.warn("[site] app media not fetched; the apps section shows text only"); }
// The Lens Apps cards' thumbnails: real screenshots from each project's repo, committed (tools/site/app-thumbs.mjs).
// The theme looks' wallpapers (tools/site/shoot-look-walls.mjs), for "Try on the demo desk".
if (existsSync(join(root, "docs/media/showcase"))) { mkdirSync(join(site, "media/showcase"), { recursive: true }); for (const f of readdirSync(join(root, "docs/media/showcase"))) if (f.endsWith(".webp")) copyFileSync(join(root, "docs/media/showcase", f), join(site, "media/showcase", f)); }
if (existsSync(join(root, "docs/media/looks"))) { mkdirSync(join(site, "media/looks"), { recursive: true }); for (const f of readdirSync(join(root, "docs/media/looks"))) if (f.endsWith(".webp")) copyFileSync(join(root, "docs/media/looks", f), join(site, "media/looks", f)); }
if (existsSync(join(root, "docs/media/apps"))) { mkdirSync(join(site, "media/apps"), { recursive: true }); for (const f of readdirSync(join(root, "docs/media/apps"))) if (f.endsWith(".webp")) copyFileSync(join(root, "docs/media/apps", f), join(site, "media/apps", f)); }
// App icons for the demo desktops (Lens's own, Simple Icons brand tiles, generic stand-ins).
writeIcons(root, join(site, "media/icons"));
writeFavicons(root, join(site, "media/favicons"));
const appMedia = existsSync(join(site, "data/app-media.json")) ? JSON.parse(readFileSync(join(site, "data/app-media.json"), "utf8")) : {};

// ---- docs ----------------------------------------------------------------------------------
const USER = existsSync(join(root, "docs/guide-for-users")) ? readdirSync(join(root, "docs/guide-for-users")).filter((f) => f.endsWith(".md")) : [];
const userPages = USER.filter((f) => f !== "README.md").map((f) => {
  const md = readFileSync(join(root, "docs/guide-for-users", f), "utf8");
  return { src: `docs/guide-for-users/${f}`, slug: f.replace(/\.md$/, ""), title: (md.match(/^# (.+)$/m) ?? [, f])[1], md };
});
const ORDER = ["first-five-minutes", "make-it-yours", "windows-like-a-pro", "living-desktop", "command-and-shelf", "right-click-everything", "voice-control", "browser-and-approvals", "ai-privacy", "undo-anything", "keyboard-map", "commands-and-shortcuts", "settings-reference"];
const rank = (slug) => (ORDER.includes(slug) ? ORDER.indexOf(slug) : 99);
userPages.sort((a, b) => rank(a.slug) - rank(b.slug));
const REF = [
  ["docs/LENS_MAGIC.md", "Lens Magic"],
  ["docs/DOCK_STYLES.md", "Dock styles"], ["docs/WINDOW_STYLING.md", "Window styling"], ["docs/PRODUCTIVITY.md", "Productivity input"],
  ["docs/PLAYGROUND.md", "Playground"], ["docs/CURSORS.md", "Pointer suite"], ["docs/AI.md", "AI core"], ["docs/AI_SURFACES.md", "AI surfaces"],
  ["docs/COMMAND.md", "Lens Command"], ["docs/SHELF.md", "Shelf"], ["docs/BROWSER_BRIDGE.md", "Browser bridge"], ["docs/TRANSCRIPTION.md", "Transcription"],
  ["docs/MCP.md", "MCP server"], ["docs/PLUGINS.md", "Plugins"], ["docs/SHELL_MODE.md", "Shell mode"], ["docs/TESTER_HUB.md", "Tester Hub"],
  ["docs/MASTERPLAN.md", "Master plan"], ["docs/ROADMAP.md", "Roadmap"], ["DESIGN.md", "Design system"], ["docs/media/README.md", "Feature clips"],
].filter(([p]) => existsSync(join(root, p))).map(([src, title]) => ({ src, title, slug: "ref-" + slugify(basename(dirname(src)) === "media" ? "media" : basename(src, ".md")) }));

let linkPrefix = "";
setLinkResolver((href) => {
  if (/^(https?:|mailto:|#)/.test(href)) return href;
  const [p, hash] = href.split("#");
  const clean = p.replace(/^(\.\.?\/)+/, "");
  const all = [...userPages, ...REF];
  const hit = all.find((d) => d.src === clean || d.src.endsWith("/" + clean) || d.src === "docs/" + clean || d.src === "docs/guide-for-users/" + clean);
  if (hit) return `${linkPrefix}${hit.slug}.html${hash ? "#" + hash : ""}`;
  if (clean === "README.md" && p.includes("guide-for-users")) return `${linkPrefix}index.html`;
  return `${REPO}/blob/main/${clean}${hash ? "#" + hash : ""}`;
});

const docNav = (cur) => `<nav class="doc-nav" aria-label="Documentation">
  <a href="index.html"${cur === "index" ? ' aria-current="page"' : ""}>Overview &amp; search</a>
  <p class="nav-h">How-to</p>${userPages.map((d) => `<a href="${d.slug}.html"${cur === d.slug ? ' aria-current="page"' : ""}>${esc(d.title)}</a>`).join("")}
  <p class="nav-h">Reference</p>${REF.map((d) => `<a href="${d.slug}.html"${cur === d.slug ? ' aria-current="page"' : ""}>${esc(d.title)}</a>`).join("")}
</nav>`;
const docPage = (d, body, desc) => page({ title: d.title, desc, path: `docs/${d.slug}.html`, body: `<div class="inner doc-layout">${docNav(d.slug)}<article class="prose">${body}</article></div>` });

const searchDocs = [];
const sections = (d, html) => {
  const parts = html.split(/(?=<h2 id=")/);
  for (const part of parts) {
    const h = part.match(/<h2 id="([^"]+)">([\s\S]*?)<\/h2>/);
    const text = part.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 600);
    searchDocs.push({ id: `${d.slug}#${h?.[1] ?? ""}`, kind: "doc", title: h ? h[2].replace(/<[^>]+>/g, "") : d.title, text, path: ["Docs", d.title], href: `docs/${d.slug}.html${h ? "#" + h[1] : ""}`, source: d.src });
  }
};
for (const d of userPages) {
  const html = render(stripComments(d.md));
  sections(d, html);
  write(`docs/${d.slug}.html`, docPage(d, html + `<p class="src">Generated from <a href="${REPO}/blob/main/${d.src}">${d.src}</a>.</p>`, `Lens how-to: ${d.title}.`));
}
for (const d of REF) {
  const html = render(stripComments(read(d.src)));
  sections(d, html);
  write(`docs/${d.slug}.html`, docPage(d, html + `<p class="src">Source: <a href="${REPO}/blob/main/${d.src}">${d.src}</a> (developer reference; some sections describe work in progress).</p>`, `Lens reference: ${d.title}.`));
}
write("data/docs-index.json", JSON.stringify({ entries: searchDocs }));
write("docs/index.html", page({
  title: "Docs", desc: "Lens how-to guides and reference docs.", path: "docs/index.html", scripts: ["js/docs-search.js"],
  body: `<div class="inner doc-layout">${docNav("index")}<article class="prose">
<h1>Documentation</h1>
<p class="lede">How to use the everything open-source desktop: short how-tos generated from the same data as the in-app Guide, plus the developer reference.</p>
<form role="search" id="docs-search" style="display:flex;gap:8px;margin:18px 0 4px"><label class="sr" for="docs-q">Search the docs</label><input id="docs-q" type="search" placeholder="Search the docs: hot corners, undo, voice…" style="flex:1"><button class="btn" type="submit">Search</button></form>
<ul class="search-results" id="docs-results" aria-live="polite"></ul>
<h2 id="how-to">How-to</h2>
<ul class="search-results">${userPages.map((d) => `<li><a href="${d.slug}.html">${esc(d.title)}<span>${esc((d.md.split("\n").find((l) => l && !l.startsWith("#") && !l.startsWith("<!--")) ?? "").slice(0, 160))}</span></a></li>`).join("")}</ul>
<h2 id="reference">Reference</h2>
<ul class="search-results">${REF.map((d) => `<li><a href="${d.slug}.html">${esc(d.title)}<span class="mono">${esc(d.src)}</span></a></li>`).join("")}</ul>
</article></div>`,
}));

// ---- Guide index for "Ask the Guide" -----------------------------------------------------
const guideFile = existsSync(join(root, "src/guide/index.json")) ? "src/guide/index.json" : "tools/site/vendor/guide/index.json";
const gi = JSON.parse(read(guideFile));
const tabLabel = Object.fromEntries(gi.tabs.map((t) => [t.id, t.label]));
const CLIP_BY_TAB = { theme: "themes", dock: "dock-styles", system: "focus-borders", sessions: "playground-sand", ai: "ai-dock" };
const refFor = (doc) => REF.find((r) => r.src === doc);
const siteEntries = gi.entries.map((e) => {
  const t = e.target ?? {};
  let href = null, clip = null, doc = null;
  if (t.tab) { href = `docs/settings-reference.html#${slugify(tabLabel[t.tab] ?? t.tab)}`; clip = CLIP_BY_TAB[t.tab] ?? null; }
  if (e.kind === "lesson") href = `docs/${t.lesson}.html`;
  if (e.kind === "command") { href = "#scene/everyday"; }
  if (e.kind === "hotkey") href = "docs/commands-and-shortcuts.html#keyboard-shortcuts";
  if (e.kind === "pack") { href = "#themes"; clip = "themes"; }
  if (e.kind === "dock-style") { href = "#docks"; clip = "dock-styles"; }
  if (e.kind === "scene") { href = "#scene/backdrops"; clip = "playground-sand"; }
  if (e.kind === "doc" && t.doc) { const r = refFor(t.doc); doc = r ? `docs/${r.slug}.html` : null; }
  return { id: e.id, kind: e.kind, title: e.title, text: (e.text ?? "").slice(0, 480), path: e.path, examples: e.examples, href, doc, clip: clips.some((c) => c.id === clip) ? clip : null };
});
// Feature → stage pane (selecting it through the chips) or a home section.
const ANCHOR = { dock: "docks", themes: "themes", windows: "scene/tiling", "living-desktop": "scene/backdrops", pointers: "stage", command: "scene/everyday", voice: "scene/voice", browser: "scene/browser-ai", ai: AGENT_SECTION ? "byo" : "f-browser", snip: "scene/snip", guide: "stage", tester: "platforms", mobile: "f-mobile" };
const featureEntries = FEATURES.filter((f) => MOBILE_SECTION || f.id !== "mobile").map((f) => ({ id: `site.feature.${f.id}`, kind: "card", title: f.title, text: `${f.lede} ${f.bullets.join(" ")}`, path: ["Lens", f.title], href: `#${ANCHOR[f.id] ?? "stage"}`, clip: f.clips.find((id) => clips.some((c) => c.id === id)) ?? null }));
write("data/guide-index.json", JSON.stringify({ version: 1, source: guideFile, entries: [...featureEntries, ...siteEntries, ...searchDocs.map((d) => ({ ...d, text: d.text.slice(0, 300) }))] }));

linkPrefix = "docs/"; // pages below live at the site root
// ---- pages -----------------------------------------------------------------------------------
const log = (git("log", "--first-parent", "-n", "20", "--date=short", "--pretty=format:%h%x09%ad%x09%s") ?? "").split("\n").filter(Boolean).map((l) => l.split("\t"));
const visionHref = read("docs/VISION.md") ? `${REPO}/blob/main/docs/VISION.md` : `${REPO}/pull/25`;
// The Apps pane reads the Lens Apps catalogue (feature/lens-apps; vendored until merged).
const appsCat = read("catalog/apps/catalog.json") ? JSON.parse(read("catalog/apps/catalog.json")) : JSON.parse(read("tools/site/vendor/apps/catalog.json"));
write("data/apps.json", JSON.stringify({ apps: (appsCat.apps ?? appsCat).map((a) => ({ name: a.name, category: a.category, pitch: a.pitch, openSource: a.openSource, license: a.license })) }));
// The dock widget's finish and rim chips are painted by the app's own CSS, so they can't drift from the Dock.
mkdirSync(join(site, "media"), { recursive: true });
writeFileSync(join(site, "media/dock-finishes.css"), ["src/dock/finishes.css", "src/dock/DockFinishPreview.css"].map((f) => readFileSync(join(root, f), "utf8")).join("\n"));
// The Lens Mobile exhibit is the real phone page with a pretend PC (tools/site/mobile-demo.js) loaded first.
{
  const src = join(root, "src-tauri/src/mobile/page");
  rmSync(join(site, "mobile"), { recursive: true, force: true });
  for (const f of ["seal.js", "mobile.js", "mobile.css", "icon.svg"]) { mkdirSync(join(site, "mobile"), { recursive: true }); copyFileSync(join(src, f), join(site, "mobile", f)); }
  // The exhibit's style sheet goes out without its comments: the home page loads it, and its
  // budget is 2.3 MB with everything loaded (tools/site/check.mjs).
  writeFileSync(join(site, "mobile/mobile.css"), readFileSync(join(src, "mobile.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\n\s*\n/g, "\n"));
  const icons = Object.fromEntries(["firefox", "explorer", "spotify", "vscodium", "discord", "steam", "lens-browser", "lens-notes"].map((id) => [id, "data:image/svg+xml;base64," + readFileSync(join(site, "media/icons", `${id}.svg`)).toString("base64")]));
  writeFileSync(join(site, "mobile/demo.js"), `window.__lensDemoIcons = ${JSON.stringify(icons)};\n` + readFileSync(join(here, "mobile-demo.js"), "utf8"));
  const html = readFileSync(join(src, "index.html"), "utf8")
    .replace(/<link rel="manifest"[^>]*>\n?/, "")
    .replace(/(href|src)="\/(?!\/)/g, '$1="')
    .replace('<script src="seal.js">', '<script src="demo.js"></script>\n<script src="seal.js">');
  if (!html.includes('src="demo.js"')) throw new Error("mobile demo: could not inject demo.js into the phone page");
  write("mobile/index.html", html.replace("<head>", '<head>\n<meta name="robots" content="noindex">'));
}
write("index.html", page({ title: "", desc: "Lens, the everything open-source desktop: a Dock, Top Bar, launcher, browser, music player and themes, with the AI you pick, in one free app for Windows 10 and 11. Try it live.", path: "index.html", body: home({ version: siteVersion, visionHref, apps: appMedia, catalog: appsCat.apps ?? appsCat, packs, stars, dockStyles: await loadDockStyles(), dockFinishes: await loadDockFinishes() }), scripts: ["js/home.js"] }));
write("download.html", page({ title: "Download", desc: "How to get Lens on Windows 10 and 11, where macOS and Linux stand, releases, and which Windows versions it works on.", path: "download.html", body: download({ log, stars, release, version: siteVersion }), scripts: ["js/download.js"] }));

// Testers: today's checklist from the daily notes.
let latestSrc = "research/daily";
let latest = git("show", "origin/research/daily:docs/tester/LATEST.json");
if (!latest) { latest = read("docs/tester/LATEST.json"); latestSrc = "docs/tester/LATEST.json"; }
if (!latest) { latest = read("docs/tester/LATEST.example.json"); latestSrc = "example"; }
let L = null;
try { L = JSON.parse(latest); } catch {}
const RISK = { high: "bad", med: "warn", low: "ok" };
write("test.html", page({
  title: "Testers", desc: "Today's Lens test checklist and how to report what you find.", path: "test.html",
  body: `<section class="hero" style="padding-top:56px"><div class="inner"><p class="eyebrow">For testers</p><h1>Today's test plan.</h1>
<p class="lede">Lens is in beta. Testing on real Windows PCs is the most useful thing anyone can do for it right now.</p>
${latestSrc === "example" ? `<p class="note warn">No daily notes have been published yet, so this shows the example plan. The daily notes start once the research task's first run lands.</p>` : ""}
<p class="meta">${L ? `${esc(L.date ?? "")} · build ${esc(L.build_ref ?? "")}` : ""} · source: ${esc(latestSrc)}</p></div></section>
<section style="padding-top:24px"><div class="inner">
${L?.test_steps?.length ? `<h2 id="steps">Please test</h2><div class="table"><table><thead><tr><th>Risk</th><th>Area</th><th>Steps</th><th>Expected</th></tr></thead><tbody>${L.test_steps.map((s) => `<tr id="${esc(s.id)}"><td class="meta"><span class="dot ${RISK[s.risk] ?? ""}"></span>${esc(s.risk)}</td><td>${esc(s.area)}</td><td>${esc(Array.isArray(s.steps) ? s.steps.join(" → ") : s.steps)}</td><td>${esc(s.expected)}</td></tr>`).join("")}</tbody></table></div>` : ""}
${L?.changes?.length ? `<h2 id="changes" style="margin-top:40px">What changed</h2><div class="grid">${L.changes.map((c) => `<div class="card"><p class="meta">${esc(c.area)}${c.pr ? ` · <a href="${REPO}/pull/${esc(String(c.pr).replace("#", ""))}">#${esc(String(c.pr).replace("#", ""))}</a>` : ""}</p><h3>${esc(c.title)}</h3><p>${esc(c.detail)}</p></div>`).join("")}</div>` : ""}
${L?.known_issues?.length ? `<h2 id="known" style="margin-top:40px">Known issues</h2><ul>${L.known_issues.map((k) => `<li>${esc(k)}</li>`).join("")}</ul>` : ""}
<h2 id="report" style="margin-top:40px">How to report</h2>
<ol>
  <li>In Lens, open <strong>Settings › Help &amp; Feedback</strong>. The same checklist is there, with Pass, Fail and Skip for each step.</li>
  <li>While testing, press <kbd>Ctrl</kbd> <kbd>Alt</kbd> <kbd>M</kbd> to mark a moment in the session log.</li>
  <li>Press <strong>Export test report</strong>. You'll see exactly what goes in the zip first; API keys, personal paths and clipboard contents are stripped.</li>
  <li>Press <strong>Report an issue</strong>, or <a href="${REPO}/issues/new?labels=tester-report&amp;title=Tester%20report%3A%20">open one here</a>, and drag the zip in.</li>
</ol>
<p class="note">Nothing is uploaded automatically. You decide what to attach.</p>
</div></section>`,
}));

// Feedback: write a report, look for a match, watch what's being fixed (docs/plans/feedback-hub.md).
// The board is a build-time snapshot of public issues; js/feedback.js refreshes it live on load.
{
  const { areas } = JSON.parse(read(".github/feedback/areas.json"));
  let board = null;
  try {
    const h = { accept: "application/vnd.github+json", ...(process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) };
    const get = async (q) => { const r = await fetch(`https://api.github.com/repos/CamptonsWorld/LensUI/issues?per_page=100&${q}`, { headers: h, signal: AbortSignal.timeout(6000) }); if (!r.ok) throw new Error(String(r.status)); return r.json(); };
    const [open, closed] = await Promise.all([get("state=open"), get(`state=closed&since=${new Date(Date.now() - 8 * 864e5).toISOString()}`)]);
    board = feedbackLib.board(feedbackLib.digest([...open, ...closed], Date.now(), areas));
  } catch { /* offline: the page says the board fills in on load */ }
  write("data/feedback-areas.json", JSON.stringify({ areas }));
  write("live/feedback-lib.js", `const module = { exports: {} };\n${read("tools/feedback/lib.cjs")}\nexport default module.exports;\n`);
  write("live/feedback-board.js", read("tools/site/content/feedback-board.mjs"));
  write("feedback.html", page({ title: "Help & feedback", desc: "Report a bug or suggest an idea for Lens, and see what is being fixed.", path: "feedback.html", body: feedbackPage({ board, areas }), scripts: ["js/feedback.js"] }));
}

// Forum (a preview: the forum isn't open) and Chat: the real windows with sample data. Off the site for
// now: built only with LENS_SITE_COMMUNITY=1 (lib/layout.mjs SITE_COMMUNITY), which also puts them in the header.
// The forum is open on the site once LENS_FORUM_SERVER names the Lens server (see live/surfaces/forum.tsx).
const FORUM_LIVE = /^https:\/\/[a-z0-9.-]+$/.test(process.env.LENS_FORUM_SERVER ?? "");
if (SITE_COMMUNITY) {
  write("forum.html", page({ title: "Lens Forum", desc: FORUM_LIVE ? "Lens Forum, the Lens community: ask, answer, show your desk and share looks." : "A preview of Lens Forum, the Lens community inside Lens. Not open yet: the real window with sample topics.", path: "forum.html", body: forumPage({ live: FORUM_LIVE }), scripts: ["js/community.js"] }));
  write("chat.html", page({ title: "Lens Chat", desc: "Lens Chat comes with Lens: chat with characters you name, in 25 themes you can make your own.", path: "chat.html", body: chatPage(), scripts: ["js/community.js"] }));
}

// Build: change Lens with your own AI (docs/BUILD_WITH_AI.md). Contributors from the history.
let contributorLog = "";
try { contributorLog = execFileSync("git", ["-C", root, "log", "--use-mailmap", "--format=%H%x00%aN%x00%aE%x00%as%x00%s%x00%B%x1e"], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] }); } catch { console.warn("[site] no git history; the Build page lists no contributors"); }
write("build.html", page({ title: "Build Lens", desc: "Change Lens with your own AI, send it in, and get credit in the next release.", path: "build.html", body: buildPage({ contributors: contributorsFrom(contributorLog) }) }));

// Credits: every open source project in the build (src/credits/credits.json, tools/credits/gen.mjs),
// the same data as Settings › About › Open source. The reel is the app's own src/credits/reel.ts.
{
  const credits = JSON.parse(read("src/credits/credits.json"));
  write("data/credits.json", JSON.stringify(credits));
  const { build: esb } = await import("esbuild");
  await esb({ entryPoints: [join(root, "src/credits/reel.ts")], bundle: true, format: "esm", minify: true, target: "es2020", outfile: join(site, "live/credits-reel.js"), logLevel: "warning" });
  write("credits.html", page({ title: "Credits", desc: `Lens is built on ${credits.counts.packages} open source packages from ${credits.counts.projects} projects. Every one, with its people and licence.`, path: "credits.html", body: creditsPage({ credits }), scripts: ["js/credits.js"] }));
}

write("404.html", page({ title: "Not found", desc: "Page not found.", path: "404.html", body: `<div class="inner" style="padding:96px 24px"><h1>Not here.</h1><p class="lede">That page doesn't exist. Try the <a href="./">home page</a>, the <a href="docs/">docs</a>, or press <kbd>/</kbd> to ask the Guide.</p></div>` }));
writeFileSync(join(site, ".nojekyll"), "");

// Old URLs from the first version of the site point somewhere useful.
const moved = (to) => `<!DOCTYPE html><meta charset="utf-8"><title>Moved</title><meta http-equiv="refresh" content="0; url=${to}"><link rel="canonical" href="${to}"><p><a href="${to}">This page moved.</a></p>`;
// Features: its own page, like Docs (ORION, 2026-12-11: "make this go to a new page like docs does, to show everything, clean cut").
write("features.html", page({
  title: "Features", desc: "Everything in Lens: the Dock, themes, Backdrop Lab, windows, Lens Command, voice, Lens Magic, Lens Browser, small apps and more.", path: "features.html", scripts: ["js/features.js"],
  body: featuresPage({
    features: FEATURES, trust: TRUST,
    poster: (id) => (!existsSync(join(site, `media/${id}.mp4`)) ? null : existsSync(join(site, `media/poster-${id}.webp`)) ? `media/poster-${id}.webp` : existsSync(join(site, `media/${id}.webp`)) ? `media/${id}.webp` : null),
    doc: (d) => { const r = refFor(d); return r ? { href: `docs/${r.slug}.html`, title: r.title } : { href: `${REPO}/blob/main/${d}`, title: ({ "docs/THEMES_ROADMAP.md": "Themes roadmap" })[d] ?? (read(d)?.match(/^# (.+)$/m)?.[1] ?? basename(d, ".md")).replace(/[`*]/g, "") }; },
    lesson: (slug) => { const u = userPages.find((d) => d.slug === slug); return u ? { href: `docs/${u.slug}.html`, title: u.title } : null; },
  }),
}));
for (const [from, to] of [["try.html", "./#stage"], ["changelog.html", "download.html#releases"]]) write(from, moved(to));
write("vision.html", moved(visionHref));
console.log(`[site] ${userPages.length + REF.length + 5} pages · ${clips.length} clips · ${packs.length} packs · guide index ${siteEntries.length + featureEntries.length + searchDocs.length} entries · tester notes: ${latestSrc}`);
