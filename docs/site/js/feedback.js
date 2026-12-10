// Feedback page (feedback.html, tools/site/content/feedback.mjs): one box, sent privately through the
// report relay when the page has its address (data-relay), otherwise as a prefilled GitHub issue; and
// a "Lately" list refreshed live from GitHub's public issues. Nothing is sent until Send.
const SITE = new URL("../", import.meta.url);
const API = "https://api.github.com/repos/CamptonsWorld/LensUI";
const URL_LIMIT = 5000; // longer text doesn't fit in a link: copy it, then paste on GitHub
const $ = (id) => document.getElementById(id);
const form = $("fb-form");

if (form) {
  const kinds = JSON.parse(form.dataset.kinds);
  let kind = kinds[0];
  const what = $("fb-what");
  const text = () => what.value.trim();
  /** The issue title: the first sentence, cut at a word under 80 characters. */
  const title = () => {
    const first = (text().split(/(?<=[.!?])\s|\n/)[0] || "").trim();
    return first.length <= 80 ? first.replace(/[.]$/, "") : `${first.slice(0, 78).replace(/\s+\S*$/, "")}…`;
  };
  const body = () => `### ${kind.question}\n\n${text() || "_No response_"}\n\n<sub>Sent from the Lens website.</sub>`;
  const draw = () => { $("fb-preview").textContent = `${title() || "(title)"}\n\n${body()}`; };

  for (const b of form.querySelectorAll("[data-kind]")) b.addEventListener("click", () => {
    kind = kinds.find((k) => k.id === b.dataset.kind);
    for (const o of form.querySelectorAll("[data-kind]")) o.setAttribute("aria-pressed", String(o === b));
    $("fb-q").textContent = kind.question; what.placeholder = kind.placeholder;
    draw();
  });
  what.addEventListener("input", draw);
  form.querySelector(`[data-kind="${new URLSearchParams(location.search).get("kind")}"]`)?.click();
  draw();

  const relay = form.dataset.relay;
  const status = $("fb-status");
  const openOnGitHub = async () => {
    let b = body();
    if (b.length > URL_LIMIT) {
      let ok = false;
      try { await navigator.clipboard.writeText(b); ok = true; } catch { /* no clipboard */ }
      b = ok ? "It was too long for a link, so it's on your clipboard. Paste it here." : b.slice(0, URL_LIMIT);
    }
    window.open(`${form.dataset.repo}/issues/new?labels=${encodeURIComponent(kind.id)}&title=${encodeURIComponent(title())}&body=${encodeURIComponent(b)}`, "_blank", "noopener");
    status.textContent = "Opened on GitHub. Check it there and press Create.";
  };
  $("fb-github")?.addEventListener("click", (e) => { e.preventDefault(); if (text()) openOnGitHub(); else { what.focus(); status.textContent = "Write a sentence first."; } });

  /** Sends privately through the relay. Answers with the reference, or a reason it didn't go. */
  const sendDirect = async () => {
    const send = $("fb-send");
    send.disabled = true;
    status.textContent = "Sending…";
    try {
      const res = await fetch(relay, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ label: kind.id, title: title(), text: body(), contact: $("fb-contact")?.value.trim() ?? "", source: "site", website: $("fb-website")?.value ?? "" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { status.textContent = data.error || "That didn't go through. Try again in a minute."; return; }
      what.value = ""; draw();
      status.textContent = `Sent, thank you. Your reference is ${data.id}.${$("fb-contact")?.value.trim() ? " A reply comes by email." : ""}`;
    } catch {
      status.textContent = "Couldn't reach the report service. Try again, or post it on GitHub from What gets sent.";
    } finally {
      send.disabled = false;
    }
  };

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!text()) { what.focus(); status.textContent = "Write a sentence first."; return; }
    if (relay) await sendDirect(); else await openOnGitHub();
  });
}

// "Lately": refresh from GitHub's public issues so it's never more than a page load old.
const boardEl = $("fb-board");
if (boardEl) (async () => {
  try {
    const [{ default: lib }, areas, { boardHtml }] = await Promise.all([import(new URL("live/feedback-lib.js", SITE).href), fetch(new URL("data/feedback-areas.json", SITE)).then((r) => r.json()), import(new URL("live/feedback-board.js", SITE).href)]);
    const get = (q) => fetch(`${API}/issues?per_page=100&${q}`, { headers: { accept: "application/vnd.github+json" } }).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); });
    const [open, closed] = await Promise.all([get("state=open"), get(`state=closed&since=${new Date(Date.now() - 8 * 864e5).toISOString()}`)]);
    boardEl.innerHTML = boardHtml(lib.board(lib.digest([...open, ...closed], Date.now(), areas.areas)));
  } catch { /* offline or rate-limited: the build-time snapshot stays */ }
})();
