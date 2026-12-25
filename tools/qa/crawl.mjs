// Lens QA crawl: opens every Lens window (every surface in src/main.tsx) in the robustness harness
// and presses everything a person can press: buttons, tabs, switches, menu items, links, checkboxes,
// selects, sliders and text boxes. Controls that a press reveals (a menu, a Settings page, the next
// setup step) join the queue, so it walks into sub-pages on its own.
//
// For every press it records:
//   crash    the window's "This part of Lens hit a problem" card, or the page reloading itself
//   error    an uncaught exception, console.error, a failed request or an unhandled rejection
//   dead     nothing happened: no change on screen, no call to Lens, nothing opened
//   unnamed  a control with no name a screen reader can read
//
// Crashes and errors fail the run unless tools/qa/known.json lists them (each entry says why).
// Dead and unnamed controls are reported, not failed: some do nothing on purpose in the harness
// (there is no real Windows behind it), so a person reads that list.
//
//   node tools/robust/build.mjs && node tools/qa/crawl.mjs [--surface settings,setup] [--preset alabaster-daylight]
//        [--max 160] [--budget 150] [--workers 4] [--shots]
//   --max is presses per window, --budget seconds per window, --deadline seconds for the whole run.
//
// Output: tools/qa/out/report.json, report.md and (with --shots) one screenshot per window.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { serve, launch, openSurface, root, out as harnessDir, here as robustDir } from "../robust/lib.mjs";

const qaDir = join(robustDir, "../qa");
const outDir = join(qaDir, "out");
mkdirSync(outDir, { recursive: true });

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const flag = (name) => process.argv.includes(`--${name}`);

/** Every surface the app can open, read from src/main.tsx so a new window is crawled without a list to keep. */
export function allSurfaces() {
  const src = readFileSync(join(root, "src/main.tsx"), "utf8");
  const block = src.slice(src.indexOf("const surfaces"), src.indexOf("const params"));
  return [...block.matchAll(/^\s{2,8}([a-z]+):\s*lazy\(/gm)].map((m) => m[1]);
}

// Test-only sheets and click-through overlays have nothing to press.
const SKIP = new Set(["iconsheet", "orbsheet", "cursorfx", "lyricsline", "gestures", "gesturehud"]);
// Window sizes for surfaces lib.mjs does not list (the real window sizes, roughly).
const SIZES = {
  setup: [1100, 760], magic: [420, 520], snip: [1280, 800], lensmagic: [480, 680], magicstart: [640, 560],
  testerhub: [900, 680], approval: [440, 360], nowplaying: [900, 600], apps: [1000, 700], cleaner: [1000, 700],
  coreapp: [900, 640], presence: [420, 600], presencebar: [600, 80], watchbar: [720, 80], voicehud: [480, 160], arcade: [1000, 700],
  studio: [1200, 760], conversation: [480, 680], missioncontrol: [1280, 800], bubble: [520, 80], magicsearch: [720, 520],
  sizeflyout: [320, 260], edgeshelf: [360, 600], dashboard: [1440, 900], lensmenu: [248, 364], focusdim: [1200, 700], pet: [800, 600],
};
// Surfaces that need a query to show their main state.
const QUERY = { missioncontrol: "mcmock=1", deskwidgets: "", coreapp: "app=notes" };

const known = existsSync(join(qaDir, "known.json")) ? JSON.parse(readFileSync(join(qaDir, "known.json"), "utf8")) : [];
const isKnown = (surface, text) => known.find((k) => (k.surface === "*" || k.surface === surface) && new RegExp(k.match).test(text));

// What a person can press, type in or choose. Disabled and hidden things are filtered in the page.
const CLICKABLE = [
  "button", "a[href]", "summary", "select", "textarea",
  "input:not([type=hidden]):not([type=file])",
  "[role=button]", "[role=tab]", "[role=switch]", "[role=menuitem]", "[role=menuitemradio]",
  "[role=menuitemcheckbox]", "[role=checkbox]", "[role=radio]", "[role=option]", "[role=link]",
  "[onclick]", "[tabindex='0']",
].join(",");

/**
 * Tags every visible, enabled control with data-qa (a signature that survives re-renders: role, name
 * and the n-th time that pair occurs) and returns the controls not seen before.
 */
async function discover(page, seen) {
  const found = await page.evaluate((sel) => {
    const out = [];
    const counts = {};
    const nameOf = (el) =>
      (el.getAttribute("aria-label") || el.getAttribute("title") || el.getAttribute("placeholder") ||
        (el.labels && el.labels[0] && el.labels[0].textContent) || el.textContent || el.getAttribute("value") || "")
        .replace(/\s+/g, " ").trim().slice(0, 60);
    for (const el of document.querySelectorAll(sel)) {
      // A control inside another control is pressed through its parent.
      if (el.parentElement && el.parentElement.closest(sel) && el.matches("[tabindex='0'],[onclick]")) continue;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      if (!r.width || !r.height || cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) === 0) continue;
      if (el.disabled || el.getAttribute("aria-disabled") === "true") continue;
      if (el.closest("[inert],[aria-hidden=true]")) continue;
      const role = el.getAttribute("role") || el.tagName.toLowerCase() + (el.type ? `:${el.type}` : "");
      const name = nameOf(el);
      const key = `${role}|${name}`;
      counts[key] = (counts[key] || 0) + 1;
      const sig = `${key}#${counts[key]}`;
      el.setAttribute("data-qa", sig);
      const unnamed = !name && !el.getAttribute("aria-labelledby") && !/^input:(text|search|range|checkbox|radio|number|email|url|password)$/.test(role) && role !== "textarea";
      out.push({ sig, role, name, unnamed });
    }
    return out;
  }, CLICKABLE);
  return found.filter((f) => !seen.has(f.sig) && seen.add(f.sig));
}

/** Presses (or types into, or chooses in) one control and says whether anything happened. */
async function press(page, item) {
  const loc = page.locator(`[data-qa="${item.sig.replace(/"/g, '\\"')}"]`).first();
  if (!(await loc.count())) return "gone";
  // Point at it first, so hover effects are part of the "before" picture and not counted as an effect.
  await loc.hover({ timeout: 800 }).catch(() => {});
  await page.waitForTimeout(60);
  await page.evaluate(() => {
    window.__qaCalls = (window.__lensCallLog || []).length;
    window.__qaOpened = 0;
    window.__qaBefore = window.__qaSnap();
  });
  try {
    if (item.role === "select") {
      const values = await loc.evaluate((s) => [...s.options].map((o) => o.value));
      const cur = await loc.inputValue();
      const next = values.find((v) => v !== cur);
      if (next === undefined) return "skipped";
      await loc.selectOption(next, { timeout: 1500 });
    } else if (item.role === "input:range") {
      await loc.evaluate((el) => {
        const mid = (Number(el.min || 0) + Number(el.max || 100)) / 2;
        const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
        set.call(el, String(Number(el.value) === mid ? Number(el.min || 0) : mid));
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
      });
    } else if (/^input:(text|search|email|url|number|password|tel)$|^input$|^textarea$/.test(item.role)) {
      await loc.fill(item.role === "input:number" ? "3" : "teh quick test", { timeout: 1500 });
    } else if (/^input:(color|date|time|datetime-local|month|week)$/.test(item.role)) {
      return "skipped";
    } else {
      await loc.click({ timeout: 1500 });
    }
  } catch (e) {
    // Covered by something else, or moved away while we reached for it.
    return /intercepts pointer|not visible|outside of the viewport|detached/i.test(String(e)) ? "covered" : "failed";
  }
  await page.waitForTimeout(140);
  const fx = await page.evaluate(() => ({
    mut: window.__qaSnap() !== window.__qaBefore,
    calls: (window.__lensCallLog || []).length - window.__qaCalls,
    opened: window.__qaOpened,
    crashed: !!document.querySelector(".fs-problem"),
  }));
  if (fx.crashed) return "crash";
  return fx.mut || fx.calls || fx.opened ? "ok" : "dead";
}

async function crawlSurface(browser, base, surface, preset, max, budget) {
  const [w, h] = SIZES[surface] || [];
  const res = { surface, preset, pressed: 0, ok: 0, dead: [], unnamed: [], crashes: [], errors: [], gaps: [], unmocked: {}, covered: 0, gone: 0, capped: false };
  const open = async () => {
    const page = await openSurface(browser, base, {
      surface, preset, width: w, height: h, settle: 1000, query: QUERY[surface] ?? "",
      init: () => {
        // A cheap picture of the page: its markup without our tags, plus which control has focus
        // and the values of form fields (typing changes .value, not the markup).
        window.__qaSnap = () => {
          const html = document.body ? document.body.innerHTML.replace(/ data-qa="[^"]*"/g, "") : "";
          const vals = [...document.querySelectorAll("input,select,textarea")].map((e) => (e.type === "checkbox" || e.type === "radio" ? e.checked : e.value)).join("\u0001");
          let h = 0;
          const str = html + vals;
          for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
          return `${str.length}:${h}`;
        };
        window.open = () => { window.__qaOpened = (window.__qaOpened || 0) + 1; return null; };
        // Keep the crawl on this window: links never navigate away.
        document.addEventListener("click", (e) => { const a = e.target.closest && e.target.closest("a[href]"); if (a && !a.getAttribute("href").startsWith("#")) { e.preventDefault(); window.__qaOpened = (window.__qaOpened || 0) + 1; } }, true);
      },
    });
    page.on("dialog", (d) => d.dismiss().catch(() => {}));
    page.on("filechooser", () => {});
    return page;
  };
  let page = await open();
  let reloads = 0;
  // The window's own page only: setup's live demos are iframes that navigate on their own.
  page.on("framenavigated", (f) => { if (f === page.mainFrame()) reloads++; });
  const seen = new Set();
  const queue = await discover(page, seen);
  const startReloads = reloads;
  let lastErr = 0;
  const flushErrors = async (where) => {
    await page.collectRejections().catch(() => {});
    const unmocked = await page.evaluate(() => (window.__lensUnmocked || []).splice(0)).catch(() => []);
    for (const c of unmocked) res.unmocked[c] = (res.unmocked[c] || 0) + 1;
    const all = [...page.problems.errors, ...page.problems.rejections];
    for (const e of all.slice(lastErr)) {
      // A null read right after a command the harness does not answer is the harness, not Lens.
      if (unmocked.length && /of (null|undefined) \(reading/.test(e)) res.gaps.push({ after: where, text: e, unmocked: [...new Set(unmocked)] });
      else res.errors.push({ after: where, text: e });
    }
    lastErr = all.length;
  };
  await flushErrors("opening the window");
  const started = Date.now();
  for (let i = 0; i < queue.length; i++) {
    // Each window gets a press cap and a time budget, so one busy window can't hold the run.
    if (res.pressed >= max || Date.now() - started > budget * 1000) { res.capped = queue.length - i; break; }
    const item = queue[i];
    if (item.unnamed) res.unnamed.push(item.sig);
    const r0 = reloads;
    const outcome = await press(page, item).catch(() => "failed");
    res.pressed++;
    const where = `${item.role} "${item.name || "(no name)"}"`;
    if (outcome === "ok") res.ok++;
    else if (outcome === "dead") res.dead.push(where);
    else if (outcome === "covered" || outcome === "failed") res.covered++;
    else if (outcome === "gone") res.gone++;
    if (outcome === "crash" || reloads > r0) {
      res.crashes.push({ after: where, text: outcome === "crash" ? await page.locator(".fs-problem").innerText().catch(() => "problem card") : "the window reloaded itself" });
      await flushErrors(where);
      await page.context().close();
      page = await open();
      page.on("framenavigated", () => reloads++);
      lastErr = 0;
      await discover(page, new Set());
      continue;
    }
    await flushErrors(where);
    // Depth first: what this press revealed (a page, a menu) is pressed before moving on.
    queue.splice(i + 1, 0, ...(await discover(page, seen).catch(() => [])));
  }
  if (flag("shots")) await page.screenshot({ path: join(outDir, `${surface}-${preset}.png`) }).catch(() => {});
  await page.context().close();
  void startReloads;
  return res;
}

let state = { results: [], skipped: [], t0: Date.now() };

async function main() {
  const only = arg("surface", "").split(",").filter(Boolean);
  const presets = arg("preset", "obsidian").split(",");
  const max = Number(arg("max", "160"));
  const budget = Number(arg("budget", "150"));
  // The whole run's time limit in seconds: windows not reached by then are listed as skipped.
  const deadline = Date.now() + (Number(arg("deadline", "0")) || 1e9) * 1000;
  const skipped = [];
  const workers = Number(arg("workers", "4"));
  const surfaces = (only.length ? only : allSurfaces()).filter((s) => only.length || !SKIP.has(s));
  const jobs = presets.flatMap((p) => surfaces.map((s) => [s, p]));
  // The real app also serves public/ (boot page, pictures); the harness folder wins.
  const server = await serve([harnessDir, join(root, "public")]);
  const browser = await launch();
  const results = [];
  const t0 = Date.now();
  state = { results, skipped, t0 };
  // Something can hang inside one press (a page that never settles): past the deadline, write what
  // we have and stop, so CI gets a report instead of a cancelled job.
  const watchdog = Number(arg("deadline", "0")) > 0 && setTimeout(() => {
    console.log("[qa] time limit reached while a window was still busy; writing the report so far");
    finish();
    process.exit(process.exitCode ?? 0);
  }, Math.max(10_000, deadline - Date.now() + 45_000));
  await Promise.all(
    Array.from({ length: Math.min(workers, jobs.length) }, async () => {
      while (jobs.length) {
        const [s, p] = jobs.shift();
        const left = (deadline - Date.now()) / 1000;
        if (left < 5) {
          skipped.push(`${s} (${p})`);
          continue;
        }
        try {
          const r = await crawlSurface(browser, server.base, s, p, max, Math.min(budget, left));
          results.push(r);
          console.log(`[qa] ${s} (${p}): ${r.pressed} pressed, ${r.crashes.length} crash, ${r.errors.length} error, ${r.dead.length} dead, ${r.covered} covered, ${r.gone} gone${r.capped ? `, ${r.capped} left (cap)` : ""}`);
        } catch (e) {
          results.push({ surface: s, preset: p, pressed: 0, ok: 0, dead: [], unnamed: [], crashes: [{ after: "opening", text: String(e).slice(0, 300) }], errors: [], gaps: [], unmocked: {}, covered: 0, gone: 0 });
          console.log(`[qa] ${s} (${p}): could not open: ${String(e).slice(0, 200)}`);
        }
      }
    })
  );
  if (watchdog) clearTimeout(watchdog);
  await browser.close();
  server.close();
  finish();
}

/** Writes the report from `results` (also called by the watchdog with what it has so far). */
function finish() {
  const { results, skipped, t0 } = state;
  results.sort((a, b) => a.surface.localeCompare(b.surface) || a.preset.localeCompare(b.preset));

  // New problems (not in known.json) fail the run.
  const fresh = [];
  for (const r of results) {
    for (const c of r.crashes) if (!isKnown(r.surface, `crash: ${c.text} ${c.after}`)) fresh.push(`${r.surface}: crash after ${c.after}: ${c.text}`);
    for (const e of r.errors) if (!isKnown(r.surface, e.text)) fresh.push(`${r.surface}: ${e.text} (after ${e.after})`);
  }
  const sum = (k) => results.reduce((n, r) => n + (Array.isArray(r[k]) ? r[k].length : r[k] || 0), 0);
  const lines = [
    `# Lens QA crawl`,
    ``,
    `${results.length} windows, ${sum("pressed")} controls pressed in ${Math.round((Date.now() - t0) / 1000)} s. ` +
      `${sum("crashes")} crashes, ${sum("errors")} errors (${fresh.length} new), ${sum("dead")} did nothing, ${sum("unnamed")} unnamed.`,
    ...(skipped.length ? [``, `Not reached before the time limit: ${skipped.join(", ")}.`] : []),
    ``,
    `| Window | Look | Pressed | Worked | Did nothing | Crashes | Errors | Unnamed |`,
    `| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: |`,
    ...results.map((r) => `| ${r.surface} | ${r.preset} | ${r.pressed}${r.capped ? "+" : ""} | ${r.ok} | ${r.dead.length} | ${r.crashes.length} | ${r.errors.length} | ${r.unnamed.length} |`),
    ``,
  ];
  for (const r of results) {
    if (!r.crashes.length && !r.errors.length && !r.gaps.length && !r.dead.length && !r.unnamed.length) continue;
    lines.push(`## ${r.surface} (${r.preset})`, "");
    for (const c of r.crashes) lines.push(`- **Crash** after ${c.after}: ${c.text.replace(/\n/g, " ")}`);
    for (const g of r.gaps) lines.push(`- Harness gap after ${g.after}: no mock for ${g.unmocked.join(", ")} (\`${g.text.split("\n")[0].slice(0, 120)}\`)`);
    for (const e of r.errors) lines.push(`- **Error** after ${e.after}: \`${e.text.replace(/\n/g, " ").replace(/`/g, "'").slice(0, 240)}\`${isKnown(r.surface, e.text) ? " (known)" : ""}`);
    if (r.dead.length) lines.push(`- Did nothing: ${r.dead.slice(0, 40).join(", ")}${r.dead.length > 40 ? ` and ${r.dead.length - 40} more` : ""}`);
    if (r.unnamed.length) lines.push(`- No name for screen readers: ${r.unnamed.slice(0, 20).join(", ")}`);
    lines.push("");
  }
  const unmocked = {};
  for (const r of results) for (const [c, n] of Object.entries(r.unmocked || {})) unmocked[c] = (unmocked[c] || 0) + n;
  const um = Object.entries(unmocked).sort((a, b) => b[1] - a[1]);
  if (um.length) lines.push(`## Commands the harness does not answer`, "", "Each answers null in the crawl, so what depends on it is not really tested. Add a mock in tools/parity/mock/core.ts.", "", um.map(([c, n]) => `\`${c}\` (${n})`).join(", "), "");
  writeFileSync(join(outDir, "report.json"), JSON.stringify({ results, fresh }, null, 2));
  writeFileSync(join(outDir, "report.md"), lines.join("\n"));
  console.log(lines.slice(0, 3).join("\n"));
  if (fresh.length) {
    console.log(`\n[qa] ${fresh.length} new problem(s):\n` + fresh.slice(0, 60).map((f) => `  - ${f}`).join("\n"));
    process.exitCode = 1;
  } else console.log("[qa] no new crashes or errors");
}

if (process.argv[1] && process.argv[1].endsWith("crawl.mjs")) await main();
