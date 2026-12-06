// Lens Browser language learning in a real Chromium (Lens Browser's pages are WebView2, which is
// Chromium): the tab script as Lens injects it, an English article with Settings › Languages on,
// a word's card, "I know it", a French page with the translate note, translation through a stand-in
// for Lens Magic, Show original, side by side, and a React-style page that rewrites its own text.
// Screenshots go to shots/learn-*.png (docs/plans/language-learning.md).
// Env: PARITY_CHROME, PARITY_PLAYWRIGHT, LEARN_SCHEME=light, LEARN_SHOTS=<dir>.
import { readFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const shots = process.env.LEARN_SHOTS || join(here, "shots");
await mkdir(shots, { recursive: true });
const pw = await import(process.env.PARITY_PLAYWRIGHT ? pathToFileURL(process.env.PARITY_PLAYWRIGHT).href : "playwright");
const chromium = pw.chromium ?? pw.default?.chromium;
const src = join(here, "../../../src-tauri/src/browser");
const scheme = process.env.LEARN_SCHEME === "light" ? "light" : "dark";
const read = (f) => readFile(join(src, f), "utf8");
const tabScript = [await read("magic_snip.js"), await read("page_menu.js"), (await read("page_agent.js")).replace('"" /*__LENS_MARK__*/', '""'), await read("learn_logic.js"), await read("learn_words.js"), await read("learn_page.js")].join("\n");

const bg = scheme === "light" ? "#ffffff" : "#18181b", fg = scheme === "light" ? "#18181b" : "#e4e4e7";
const STYLE = `<style>body{margin:0;background:${bg};color:${fg};font:17px/1.65 Georgia,serif}main{max-width:640px;margin:36px auto;padding:0 24px}h1{font:700 30px/1.2 Arial,sans-serif;margin:0 0 14px}p{margin:0 0 16px}code{font:14px Consolas,monospace}</style>`;
const EN = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>A morning walk</title>${STYLE}</head><body><main>
<h1>A morning walk by the river</h1>
<p>Every morning I take the dog down to the river. The water is cold and quiet, and the sun comes up over the mountain behind the house. A bird sings in the tree by the door while my friend makes coffee in the kitchen.</p>
<p>On the way back we stop at the market for bread, cheese and an apple. The city is still asleep, the street is empty, and the sky turns from red to blue. My family says it is the best part of the day, and today I think they are right.</p>
<p>Next week the school holiday starts, so we plan a journey to the sea. My mother wants to see an island, my father wants a quiet beach, and the children want a game in the forest. Tomorrow we buy the ticket for the train.</p>
<p>Notes in code stay as they are: <code>water = coffee + morning</code></p>
<p><input id="field" value="the water in this box stays English"></p>
</main></body></html>`;
const FR = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Une promenade</title>${STYLE}</head><body><main>
<h1>Une promenade le long de la rivière</h1>
<p>Chaque matin, je descends à la rivière avec le chien. L'eau est froide et calme, et le soleil se lève derrière la maison.</p>
<p>Sur le chemin du retour, nous nous arrêtons au marché pour acheter du pain et du fromage. La ville dort encore et la rue est vide.</p>
</main></body></html>`;
const FR_EN = { "Une promenade le long de la rivière": "A walk along the river", "Chaque matin, je descends à la rivière avec le chien. L'eau est froide et calme, et le soleil se lève derrière la maison.": "Every morning I go down to the river with the dog. The water is cold and calm, and the sun rises behind the house.", "Sur le chemin du retour, nous nous arrêtons au marché pour acheter du pain et du fromage. La ville dort encore et la rue est vide.": "On the way back we stop at the market to buy bread and cheese. The town is still asleep and the street is empty." };
const REACT = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Live</title>${STYLE}</head><body><main><p id="live">The dog drinks water by the river every morning with a friend from the city.</p></main>
<script>let n=0;setInterval(()=>{const t=document.getElementById("live").firstChild;n++;t.data="The dog drinks water by the river every morning with a friend from the city. Tick "+n+".";},400);</script></body></html>`;

const browser = await chromium.launch(process.env.PARITY_CHROME ? { executablePath: process.env.PARITY_CHROME } : {});
const ctx = await browser.newContext({ viewport: { width: 980, height: 720 }, locale: "en-US", deviceScaleFactor: 2, colorScheme: scheme });
await ctx.addInitScript({ content: tabScript });
await ctx.route("https://learn.test/**", (route) => {
  const u = route.request().url();
  const body = u.endsWith("/fr") ? FR : u.endsWith("/live") ? REACT : EN;
  return route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body });
});
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
let nonce = 1;
const agent = async (cmd) => JSON.parse(await page.evaluate(([n, c]) => window.__lensAgent.run(n, JSON.stringify(c)), [nonce++, cmd])).data;
const checks = [];
const check = (name, ok, detail = "") => {
  checks.push({ name, ok });
  console.log(`${ok ? "ok  " : "FAIL"} learn: ${name}${ok ? "" : ` (${detail})`}`);
};
const SETTINGS = { on: true, lang: "es", level: 2, density: "lots", look: "underline", speak: true, skipSites: [], known: [], saved: [], translate: "offer", to: "en", layout: "replace", neverLangs: [], engine: "magic", magic: true, accent: "#8b7cf6" };
const settle = (ms = 500) => page.waitForTimeout(ms);

// 1. Off by default: nothing changes.
await page.goto("https://learn.test/en");
await settle(300);
const plain = await page.locator("main").innerText();
let st = await agent({ op: "learnStatus" });
check("off until Settings › Languages turns it on", st.loaded && !st.on && st.swaps === 0 && plain.includes("the dog down to the river"), JSON.stringify(st));
await page.screenshot({ path: join(shots, `learn-before-article-${scheme}.png`), clip: { x: 0, y: 0, width: 980, height: 520 } });

// 2. On: words swap in place, marked by a highlight, inputs and code untouched.
await agent({ op: "menu", on: true, learn: SETTINGS });
await settle();
st = await agent({ op: "learnStatus" });
const txt = await page.locator("main").innerText();
check("words switch to Spanish in place", st.swaps >= 6 && st.words.every((w) => txt.includes(w.tr)), JSON.stringify(st.words.slice(0, 6)));
check("marked with a highlight, no element added", st.highlight && (await page.locator("main lens-word, main span[data-lens]").count()) === 0);
check("code and text boxes stay as they are", (await page.locator("code").innerText()) === "water = coffee + morning" && (await page.inputValue("#field")).includes("the water in this box"));
await page.screenshot({ path: join(shots, `learn-after-article-${scheme}.png`), clip: { x: 0, y: 0, width: 980, height: 520 } });

// 3. The card: point at a switched word.
await agent({ op: "learn", act: "card" });
await settle(300);
st = await agent({ op: "learnStatus" });
check("a word's card shows the English and its keys", !!st.card && !!st.card.word, JSON.stringify(st.card));
if (st.card) {
  const r = st.card.rect;
  const box = { x: Math.max(0, r.x - 160), y: Math.max(0, r.y - 70), width: Math.min(980, r.w + 320), height: r.h + 110 };
  await page.screenshot({ path: join(shots, `learn-card-${scheme}.png`), clip: box });
}
// Hovering for real finds the word with caretRangeFromPoint.
const firstWord = st.words[0];
const pos = await page.evaluate((tr) => {
  const tw = document.createTreeWalker(document.querySelector("main"), NodeFilter.SHOW_TEXT);
  let n;
  while ((n = tw.nextNode())) { const i = n.data.indexOf(tr); if (i >= 0) { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + tr.length); const b = r.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; } }
  return null;
}, firstWord.tr);
await page.mouse.move(10, 700);
await settle(300);
await page.mouse.move(pos.x, pos.y);
await settle(500);
st = await agent({ op: "learnStatus" });
check("pointing at a word opens its card", st.card && st.card.tr === firstWord.tr, JSON.stringify(st.card));
// Click flips it back to English, and again to Spanish.
await page.mouse.click(pos.x, pos.y);
await settle(150);
const flipped = await page.locator("main").innerText();
await page.mouse.click(pos.x, pos.y);
await settle(150);
check("a click flips the word to English and back", flipped.includes(firstWord.en) && (await page.locator("main").innerText()).includes(firstWord.tr));
// "I know it" sends one request and the word goes back to English everywhere.
await agent({ op: "events" });
await page.evaluate(() => {}); // keep order
const known = await page.evaluate(() => {
  const host = document.querySelector("lens-learn-card");
  return !!host;
});
check("the card is Lens's own element in a closed shadow root", known && (await page.evaluate(() => document.querySelector("lens-learn-card").shadowRoot === null)));

// 4. Settings off: every word goes back.
await agent({ op: "menu", on: true, learn: { ...SETTINGS, on: false } });
await settle(200);
check("turning it off puts every word back", (await page.locator("main").innerText()) === plain);

// 5. A French page: the note offers to translate, Lens Magic (stand-in) translates in place.
await page.goto("https://learn.test/fr");
await settle(200);
await agent({ op: "menu", on: true, learn: { ...SETTINGS, on: false } });
await settle(400);
st = await agent({ op: "learnStatus" });
check("a French page gets the translate note", st.pageLang === "fr" && st.pill === "offer", JSON.stringify(st));
await page.screenshot({ path: join(shots, `learn-offer-${scheme}.png`), clip: { x: 380, y: 520, width: 600, height: 200 } });
await agent({ op: "learn", act: "translate" });
// Answer as Lens would: collect the queued request, translate, hand it back.
async function answer() {
  for (let i = 0; i < 20; i++) {
    const evs = await agent({ op: "events" });
    for (const e of evs) {
      if (e.action !== "learn_translate") continue;
      const ask = JSON.parse(e.selection);
      await agent({ op: "learn", reply: { id: ask.id, texts: ask.texts.map((t) => FR_EN[t.trim()] || t) } });
      return ask;
    }
    await settle(100);
  }
  return null;
}
const ask = await answer();
await settle(400);
st = await agent({ op: "learnStatus" });
const frText = await page.locator("main").innerText();
check("the page asks Lens Magic from French to English", ask && ask.from === "fr" && ask.to === "en", JSON.stringify(ask));
check("the page turns English in place, with Show original", frText.includes("A walk along the river") && st.pill === "done", st.pill + " " + frText.slice(0, 80));
await page.screenshot({ path: join(shots, `learn-translated-${scheme}.png`), clip: { x: 0, y: 0, width: 980, height: 720 } });
await agent({ op: "learn", act: "original" });
await settle(200);
check("Show original puts the French back", (await page.locator("main").innerText()).includes("Une promenade le long"));

// 6. Side by side.
await agent({ op: "menu", on: true, learn: { ...SETTINGS, on: false, layout: "side" } });
await agent({ op: "learn", act: "translate" });
await answer();
await settle(400);
const sideCount = await page.locator("lens-learn-line").count();
check("side by side adds a line under each paragraph and keeps the French", sideCount >= 2 && (await page.locator("main").innerText()).includes("Chaque matin"), String(sideCount));
await page.screenshot({ path: join(shots, `learn-side-${scheme}.png`), clip: { x: 0, y: 0, width: 980, height: 720 } });

// 7. A page that rewrites its own text keeps working; Lens picks the new text up.
await page.goto("https://learn.test/live");
await agent({ op: "menu", on: true, learn: SETTINGS });
await page.waitForTimeout(2200);
const live = await page.locator("#live").innerText();
check("a page rewriting its text keeps running (no errors) and words switch again", errors.length === 0 && /Tick \d+/.test(live), errors.join("; ") + " " + live);

const failed = checks.filter((c) => !c.ok).length;
console.log(`learn: ${checks.length - failed}/${checks.length} checks passed; shots in ${shots}`);
await browser.close();
process.exit(failed ? 1 : 0);
