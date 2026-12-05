// Feedback page (feedback.html, tools/site/content/feedback.mjs): builds the report text as you type,
// looks for a matching issue when you ask, opens a prefilled GitHub issue, and refreshes the board live
// from GitHub's public API (the same numbers the daily dashboard uses: tools/feedback/lib.cjs).
// Nothing is sent anywhere until you press a button; the board only reads public issues.
const SITE = new URL("../", import.meta.url);
const form = document.getElementById("fb-form");
const API = "https://api.github.com/repos/CamptonsWorld/LensUI";
const URL_LIMIT = 5000; // longer reports don't fit in a link: copy first, paste on GitHub (as the app does)
const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const $ = (id) => document.getElementById(id);

if (form) {
  const repo = form.dataset.repo;
  const kinds = JSON.parse(form.dataset.kinds);
  let kind = kinds[0];
  const f = { title: $("fb-title"), area: $("fb-area"), what: $("fb-what"), steps: $("fb-steps"), version: $("fb-version") };
  const status = (t) => { $("fb-status").textContent = t; };

  /** The issue body, with the same headings as the GitHub form so triage reads the Area the same way. */
  const body = () => {
    const parts = [["Area", f.area.value], [kind.question, f.what.value.trim() || "_No response_"]];
    if (kind.id === "bug") parts.push(["Steps to make it happen again", f.steps.value.trim() || "_No response_"]);
    parts.push(["Lens and Windows versions", f.version.value.trim() || "_No response_"]);
    return parts.map(([h, v]) => `### ${h}\n\n${v}`).join("\n\n") + "\n\n<sub>Sent from the Lens website's feedback page.</sub>";
  };
  const draw = () => { $("fb-preview").textContent = `${f.title.value.trim() || "(title)"}\n\n${body()}`; };

  for (const b of form.querySelectorAll("[data-kind]")) b.addEventListener("click", () => {
    kind = kinds.find((k) => k.id === b.dataset.kind);
    for (const o of form.querySelectorAll("[data-kind]")) o.setAttribute("aria-pressed", String(o === b));
    $("fb-q").textContent = kind.question; $("fb-hint").textContent = kind.hint;
    $("fb-steps-row").hidden = kind.id !== "bug";
    draw();
  });
  form.addEventListener("input", draw);
  // ?kind=enhancement (the footer's Suggest an idea) opens on that kind.
  form.querySelector(`[data-kind="${new URLSearchParams(location.search).get("kind")}"]`)?.click();
  draw();

  const ready = () => {
    if (!f.title.value.trim()) { f.title.focus(); status("Add a short title first."); return false; }
    if (!f.what.value.trim()) { f.what.focus(); status(`Add a few words under "${kind.question}".`); return false; }
    return true;
  };
  const copy = async (text) => { try { await navigator.clipboard.writeText(text); return true; } catch { return false; } };

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!ready()) return;
    let text = body();
    if (text.length > URL_LIMIT) {
      const ok = await copy(text);
      text = ok ? "The report was too long for a link, so it's on your clipboard. Paste it here." : text.slice(0, URL_LIMIT);
      status(ok ? "Your report is on the clipboard: paste it into the issue." : "The report was shortened to fit the link.");
    }
    const u = `${repo}/issues/new?labels=${encodeURIComponent(kind.id)}&title=${encodeURIComponent(f.title.value.trim())}&body=${encodeURIComponent(text)}`;
    window.open(u, "_blank", "noopener");
  });
  $("fb-copy").addEventListener("click", async () => {
    if (!ready()) return;
    status((await copy(`${f.title.value.trim()}\n\n${body()}`)) ? "Copied." : "Couldn't reach the clipboard. Select the preview and copy it.");
  });

  // Look for a match: only when asked, searching public issues for the title's words.
  $("fb-check").addEventListener("click", async () => {
    const words = f.title.value.replace(/[^\p{L}\p{N}\s]/gu, " ").trim().split(/\s+/).filter((w) => w.length > 2).slice(0, 6);
    const box = $("fb-match");
    box.hidden = false;
    if (!words.length) { box.innerHTML = `<p class="meta">Type a title first, then look for a match.</p>`; return; }
    box.innerHTML = `<p class="meta">Looking…</p>`;
    try {
      const r = await fetch(`https://api.github.com/search/issues?per_page=5&q=${encodeURIComponent(`repo:CamptonsWorld/LensUI is:issue ${words.join(" ")}`)}`, { headers: { accept: "application/vnd.github+json" } });
      if (!r.ok) throw new Error(String(r.status));
      const hits = (await r.json()).items ?? [];
      box.innerHTML = hits.length
        ? `<p class="meta">These look close. If one is yours, add a 👍 there instead: it moves it up the fix round.</p><ul>${hits.map((i) => `<li><a href="${esc(i.html_url)}" target="_blank" rel="noopener">#${i.number} ${esc(i.title)}</a> <span class="fb-meta">${i.state === "closed" ? "fixed or closed" : "open"}</span></li>`).join("")}</ul>`
        : `<p class="meta">No match found. Yours is new.</p>`;
    } catch {
      box.innerHTML = `<p class="meta">GitHub didn't answer just now. <a href="${repo}/issues?q=${encodeURIComponent(words.join(" "))}" target="_blank" rel="noopener">Search on GitHub</a> instead.</p>`;
    }
  });
}

// The board: refresh from GitHub's public issues so it is never more than a page load old.
const boardEl = $("fb-board");
if (boardEl) (async () => {
  try {
    const [{ default: lib }, areas] = await Promise.all([import(new URL("live/feedback-lib.js", SITE).href), fetch(new URL("data/feedback-areas.json", SITE)).then((r) => r.json())]);
    const since = new Date(Date.now() - 8 * 864e5).toISOString();
    const get = (q) => fetch(`${API}/issues?per_page=100&${q}`, { headers: { accept: "application/vnd.github+json" } }).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); });
    const [open, closed] = await Promise.all([get("state=open"), get(`state=closed&since=${since}`)]);
    const b = lib.board(lib.digest([...open, ...closed], Date.now(), areas.areas));
    const { boardHtml } = await import(new URL("live/feedback-board.js", SITE).href);
    boardEl.innerHTML = boardHtml(b);
    $("fb-board-meta").textContent = `${b.open.bug} open ${b.open.bug === 1 ? "bug" : "bugs"} · ${b.open.enhancement} ${b.open.enhancement === 1 ? "idea" : "ideas"} · ${b.waiting} waiting for a first look · live from GitHub`;
  } catch { /* offline or rate-limited: the build-time snapshot stays */ }
})();
