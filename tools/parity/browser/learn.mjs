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
// Lens fills a new key into the tab script each time it starts; settings, replies and actions for
// language learning count only with it. This is the stand-in.
const KEY = "parity-learn-key";
const read = (f) => readFile(join(src, f), "utf8");
const tabScript = [await read("magic_snip.js"), await read("page_menu.js"), (await read("page_agent.js")).replace('"" /*__LENS_MARK__*/', '""').replace('"" /*__LENS_LEARN_KEY__*/', JSON.stringify(KEY)), await read("learn_logic.js"), await read("learn_page.js")].join("\n");
// The word list isn't in the tab script: Lens sends one language of it with the settings
// (learn.rs `page_words`). The same cut, made here from the built list.
await import(pathToFileURL(join(src, "learn_words.js")).href);
const wordsFor = (lang, level) => {
  const all = globalThis.LensLearnWords;
  const i = all.langs.indexOf(lang);
  const words = {};
  for (const [en, row] of Object.entries(all.words)) if (row[0] <= level && String(row[i + 1]).toLowerCase() !== en) words[en] = [row[0], row[i + 1]];
  return { langs: [lang], guard: all.guard.filter((w) => w in words), words };
};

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

const LONG_N = 80;
const LONG = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Long</title>${STYLE}</head><body><main><h1>Une longue promenade</h1>${Array.from({ length: LONG_N }, (_, i) => `<p>Paragraphe ${i + 1}. Chaque matin, je descends à la rivière avec le chien et le soleil se lève derrière la maison.</p>`).join("")}</main></body></html>`;
const browser = await chromium.launch(process.env.PARITY_CHROME ? { executablePath: process.env.PARITY_CHROME } : {});
const ctx = await browser.newContext({ viewport: { width: 980, height: 720 }, locale: "en-US", deviceScaleFactor: 2, colorScheme: scheme });
await ctx.addInitScript({ content: tabScript });
await ctx.route("https://learn.test/**", (route) => {
  const u = route.request().url();
  const body = u.endsWith("/fr") ? FR : u.endsWith("/live") ? REACT : u.endsWith("/long") ? LONG : EN;
  return route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body });
});
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
let nonce = 1;
const raw = async (cmd) => JSON.parse(await page.evaluate(([n, c]) => window.__lensAgent.run(n, JSON.stringify(c)), [nonce++, cmd])).data;
// As Lens sends them: with the key.
const agent = (cmd) => raw(cmd.op === "menu" ? { ...cmd, learnKey: KEY, learn: cmd.learn && { ...cmd.learn, words: cmd.learn.on ? cmd.learn.words : null } } : cmd.op === "learn" || cmd.op === "events" ? { ...cmd, key: KEY } : cmd);
const checks = [];
const check = (name, ok, detail = "") => {
  checks.push({ name, ok });
  console.log(`${ok ? "ok  " : "FAIL"} learn: ${name}${ok ? "" : ` (${detail})`}`);
};
const SETTINGS = { words: wordsFor("es", 2), on: true, lang: "es", level: 2, density: "lots", look: "underline", speak: true, skipSites: [], known: [], saved: [], translate: "offer", to: "en", layout: "replace", neverLangs: [], engine: "magic", magic: true, accent: "#8b7cf6" };
const settle = (ms = 500) => page.waitForTimeout(ms);

// 1. Off by default: nothing changes.
await page.goto("https://learn.test/en");
await settle(300);
const plain = await page.locator("main").innerText();
let st = await agent({ op: "learnStatus" });
check("off until Settings › Languages turns it on", st.loaded && !st.on && st.swaps === 0 && plain.includes("the dog down to the river"), JSON.stringify(st));
await page.screenshot({ path: join(shots, `learn-before-article-${scheme}.png`), clip: { x: 0, y: 0, width: 980, height: 520 } });

// A page calling the agent itself (no key) can't turn learning or translation on, or act for Lens.
await raw({ op: "menu", on: true, learn: { ...SETTINGS, translate: "always" } });
await raw({ op: "learn", act: "translate" });
await raw({ op: "learn", key: "guess", act: "translate" });
await settle(300);
st = await agent({ op: "learnStatus" });
check("a page can't switch learning or translating on for itself", !st.on && st.swaps === 0 && st.pill === "" && (await page.locator("main").innerText()) === plain, JSON.stringify(st));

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

// The keyboard path: Alt+Shift+L steps through the switched words with the card's keys focused; Esc closes.
await page.mouse.move(10, 700);
await page.keyboard.press("Escape");
await settle(300);
await page.keyboard.press("Alt+Shift+KeyL");
await settle(250);
st = await agent({ op: "learnStatus" });
const stepA = st.card;
const focusA = await page.evaluate(() => document.activeElement && document.activeElement.tagName);
await page.keyboard.press("Alt+Shift+KeyL");
await settle(250);
st = await agent({ op: "learnStatus" });
const stepB = st.card;
check("Alt+Shift+L steps through the words and puts the keyboard on the card", !!stepA && stepA.keys && focusA === "LENS-LEARN-CARD" && !!stepB && (stepB.tr !== stepA.tr || stepB.rect.y !== stepA.rect.y || stepB.rect.x !== stepA.rect.x), JSON.stringify([stepA, focusA, stepB]));
// Step to the last word on a short window: the card stays on screen.
await page.setViewportSize({ width: 420, height: 300 });
await settle(300);
let inView = true;
for (let i = 0; i < 6; i++) {
  await page.keyboard.press("Alt+Shift+KeyL");
  await settle(200);
  const c = (await agent({ op: "learnStatus" })).card;
  if (!c || c.rect.x < 0 || c.rect.y < 0 || c.rect.x + c.rect.w > 420 || c.rect.y + c.rect.h > 300) inView = JSON.stringify(c);
}
check("the card stays inside a small window", inView === true, String(inView));
await page.setViewportSize({ width: 980, height: 720 });
await settle(200);
await page.keyboard.press("Alt+Shift+KeyL");
await settle(250);
// "I know it" from the keyboard: Tab to the last key, Enter. The word goes back to English for good.
st = await agent({ op: "learnStatus" });
const knownWord = st.card;
await agent({ op: "events" });
await page.keyboard.press("Tab");
await page.keyboard.press("Enter");
await settle(250);
st = await agent({ op: "learnStatus" });
const evs = await agent({ op: "events" });
const knownEv = evs.find((e) => e.action === "learn_known");
check("I know it puts the word back to English everywhere and tells Lens once", !!knownWord && !st.card && !st.words.some((w) => w.en.toLowerCase() === knownWord.word.toLowerCase()) && !!knownEv && JSON.parse(knownEv.selection).word === knownWord.word.toLowerCase() && evs.filter((e) => e.action === "learn_known").length === 1, JSON.stringify([knownWord, st.card, evs.map((e) => e.action)]));
// Text the page takes away is let go of.
const heldBefore = st.held;
await page.evaluate(() => document.querySelector("main p").remove());
await settle(900);
st = await agent({ op: "learnStatus" });
check("text the page removes is forgotten", st.held < heldBefore && st.total === st.swaps, JSON.stringify([heldBefore, st.held, st.total, st.swaps]));
await page.reload();
await agent({ op: "menu", on: true, learn: SETTINGS });
await settle();

// 4. Settings off: every word goes back.
await agent({ op: "menu", on: true, learn: { ...SETTINGS, on: false } });
await settle(200);
st = await agent({ op: "learnStatus" });
check("turning it off puts every word back and takes the highlight away", (await page.locator("main").innerText()) === plain && !st.highlight && st.held === 0 && (await page.evaluate(() => !CSS.highlights.has("lens-learn"))), JSON.stringify(st));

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
check("the page asks Lens Magic from French to English", ask && ask.from === "fr" && ask.to === "en" && /^t\d{9}$/.test(ask.id), JSON.stringify(ask));
check("the page turns English in place, with Show original", frText.includes("A walk along the river") && st.pill === "done", st.pill + " " + frText.slice(0, 80));
await page.screenshot({ path: join(shots, `learn-translated-${scheme}.png`), clip: { x: 0, y: 0, width: 980, height: 720 } });
// Asked again (the right-click row twice): the same translation, no second ask.
await agent({ op: "learn", act: "translate" });
await settle(300);
st = await agent({ op: "learnStatus" });
check("asking again keeps the one translation", st.pill === "done" && !(await agent({ op: "events" })).some((e) => e.action === "learn_translate") && st.waiting === 0, JSON.stringify(st));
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
await agent({ op: "learn", act: "translate" });
await settle(300);
const again = await page.locator("lens-learn-line").count();
await agent({ op: "learn", act: "original" });
await settle(200);
check("side by side never doubles its lines, and Show original takes them all away", again === sideCount && (await page.locator("lens-learn-line").count()) === 0, `${sideCount} ${again}`);

// A long page: what's on screen is translated first, the rest when it scrolls near.
await page.goto("https://learn.test/long");
await agent({ op: "menu", on: true, learn: { ...SETTINGS, on: false } });
await settle(400);
await agent({ op: "learn", act: "translate" });
const answerAll = async () => {
  let n = 0;
  for (let i = 0; i < 12; i++) {
    for (const e of await agent({ op: "events" })) {
      if (e.action !== "learn_translate") continue;
      const a = JSON.parse(e.selection);
      n += a.texts.length;
      await agent({ op: "learn", reply: { id: a.id, texts: a.texts.map((t) => "EN " + t) } });
    }
    await settle(100);
  }
  return n;
};
const firstAsked = await answerAll();
st = await agent({ op: "learnStatus" });
const firstDone = st.pill;
await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
const restAsked = await answerAll();
st = await agent({ op: "learnStatus" });
const lastP = await page.locator("main p").last().innerText();
const midP = await page.locator("main p").nth(40).innerText();
check("a long page translates what's on screen first, then the rest as it scrolls near", firstAsked > 0 && firstAsked < LONG_N && firstDone === "done" && restAsked > 0 && lastP.startsWith("EN ") && !midP.startsWith("EN ") && st.translated === firstAsked + restAsked, JSON.stringify([firstAsked, restAsked, st.translated, firstDone, lastP.slice(0, 20), midP.slice(0, 20)]));

// 7. A page that rewrites its own text keeps working; Lens picks the new text up.
await page.goto("https://learn.test/live");
await agent({ op: "menu", on: true, learn: SETTINGS });
await page.waitForTimeout(4200);
// Ten rewrites in: words must still switch (each rewrite gives back what the old text had counted).
let liveSt = await agent({ op: "learnStatus" });
for (let i = 0; i < 30 && !(liveSt.swaps > 0 && liveSt.total === liveSt.swaps); i++) { await settle(100); liveSt = await agent({ op: "learnStatus" }); }
const live = await page.locator("#live").innerText();
check("a page rewriting its text keeps running (no errors) and words switch again", errors.length === 0 && /Tick \d+/.test(live) && liveSt.swaps > 0 && liveSt.total === liveSt.swaps && liveSt.held <= 1, errors.join("; ") + " " + live + " " + JSON.stringify(liveSt));

const failed = checks.filter((c) => !c.ok).length;
console.log(`learn: ${checks.length - failed}/${checks.length} checks passed; shots in ${shots}`);
await browser.close();
process.exit(failed ? 1 : 0);
