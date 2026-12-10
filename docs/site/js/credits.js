// Credits page (credits.html): search and licence filters over the server-drawn list, and the
// credits reel (live/credits-reel.js, bundled by tools/site/build.mjs from src/credits/reel.ts).
const list = document.querySelector("[data-list]");
const input = document.querySelector("[data-search]");
const count = document.querySelector("[data-count]");
const none = document.querySelector("[data-none]");
const keys = [...document.querySelectorAll(".cr-key[data-lic]")];
const rows = list ? [...list.children] : [];
let lic = "";

function apply() {
  const q = (input?.value ?? "").trim().toLowerCase();
  let n = 0;
  for (const li of rows) {
    const ok = (!q || li.dataset.q.includes(q)) && (!lic || li.dataset.l.includes(lic));
    li.hidden = !ok;
    if (ok) n++;
  }
  if (count) count.textContent = q || lic ? `${n} of ${rows.length}` : "";
  if (none) none.hidden = n > 0;
}
input?.addEventListener("input", apply);
for (const k of keys) {
  k.addEventListener("click", () => {
    lic = lic === k.dataset.lic ? "" : k.dataset.lic;
    for (const o of keys) o.setAttribute("aria-pressed", String(o.dataset.lic === lic && !!lic));
    apply();
    if (lic) document.getElementById("all")?.scrollIntoView({ behavior: "smooth", block: "start" });
  });
}

const roll = document.querySelector("[data-roll]");
if (roll) {
  roll.hidden = false;
  let mod = null, data = null;
  const go = async () => {
    [mod, data] = await Promise.all([mod ?? import("../live/credits-reel.js"), data ?? fetch(new URL("../data/credits.json", import.meta.url)).then((r) => r.json())]);
    mod.playCredits(data);
  };
  roll.addEventListener("click", go);
  if (location.hash === "#roll") go();
}
