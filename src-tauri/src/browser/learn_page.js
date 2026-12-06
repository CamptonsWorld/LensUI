// Lens Browser language learning on the page (docs/plans/language-learning.md). Injected into every
// tab right after the page agent, in the same script, so it takes the agent's one-time learn port
// before any page script runs. Does nothing until Settings > Languages turns something on.
//
// Words and pages change IN PLACE: a text node's characters are swapped, never wrapped or moved, so
// sites built with React and friends keep working (wrapping text is what breaks them under other
// translators). Swapped words are marked with the CSS Custom Highlight API (a highlight over a
// range, no element added) and found under the pointer with caretRangeFromPoint. The card, the
// page pill and the side-by-side lines are Lens's own UI in closed shadow roots.
//
// Classic script, ASCII only (\u escapes). Pure decisions live in learn_logic.js (LensLearn) and
// the starter word list in learn_words.js (LensLearnWords).
(() => {
  if (window.top !== window) return;
  const W = window;
  const D = document;
  const L = W.LensLearn;
  const WORDS = W.LensLearnWords;
  // The page agent hands its learn port over exactly once.
  let port;
  try { port = W.__lensLearnPort; } catch (_) { port = undefined; }
  if (!port || !L) return;

  // Natives, taken before page scripts can patch them.
  const natCreate = Document.prototype.createElement;
  const natAppend = Node.prototype.appendChild;
  const dataDesc = Object.getOwnPropertyDescriptor(CharacterData.prototype, "data");
  const getData = (n) => dataDesc.get.call(n);
  const setData = (n, v) => dataDesc.set.call(n, v);
  const caretAt = D.caretRangeFromPoint ? D.caretRangeFromPoint.bind(D) : null;
  const Hl = W.Highlight;
  const highlights = W.CSS && CSS.highlights;
  const NatTranslator = W.Translator;
  const NatDetector = W.LanguageDetector;
  const speech = W.speechSynthesis;
  const Utter = W.SpeechSynthesisUtterance;
  const SPRING = "cubic-bezier(0.22,1,0.36,1)";

  const OFF = { on: false, translate: "off" };
  let S = OFF;
  const stats = { swaps: 0, mode: "", pageLang: "", translated: 0, pill: "", card: null, engine: "", error: "" };

  // ---- Which text Lens may touch --------------------------------------------------------------------

  const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT", "SELECT", "OPTION", "CODE", "PRE", "KBD", "SAMP", "VAR", "SVG", "MATH", "CANVAS", "IFRAME", "BUTTON", "TITLE", "HEAD", "TEMPLATE"]);
  const BLOCKS = "p,li,h1,h2,h3,h4,h5,h6,blockquote,td,th,dd,dt,figcaption,summary,caption";
  function allowed(el) {
    for (let e = el; e && e !== D.documentElement; e = e.parentElement) {
      if (SKIP_TAGS.has(e.tagName)) return false;
      if (e.isContentEditable) return false;
      if (e.getAttribute) {
        if (e.getAttribute("translate") === "no" || (e.classList && e.classList.contains("notranslate"))) return false;
        if (e.getAttribute("aria-hidden") === "true") return false;
        if (e.tagName.startsWith("LENS-")) return false;
      }
    }
    return true;
  }
  function textNodes(rootEl, cap) {
    const out = [];
    if (!rootEl) return out;
    const tw = D.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (/\p{L}{2}/u.test(getData(n)) && n.parentElement && allowed(n.parentElement) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
    });
    let n;
    while ((n = tw.nextNode()) && out.length < cap) out.push(n);
    return out;
  }
  const sample = () => (D.body ? (D.body.innerText || "").slice(0, 4000) : "");

  // ---- Text Lens changed, and how to put it back ---------------------------------------------------

  // node -> { orig, now, kind: "word"|"page", swaps: [{start, end, en, tr, shown}] }
  const ours = new Map();
  function restore(kind) {
    for (const [n, o] of [...ours]) {
      if (kind && o.kind !== kind) continue;
      if (n.isConnected && getData(n) === o.now) setData(n, o.orig);
      ours.delete(n);
    }
    paintHighlights();
  }

  // ---- Highlights over swapped words ----------------------------------------------------------------

  let hl = null;
  let style = null;
  function placeStyle(css) {
    if (!style) style = natCreate.call(D, "style");
    if (style.textContent !== css) style.textContent = css;
    if (style.parentNode !== D.documentElement && D.documentElement) natAppend.call(D.documentElement, style);
  }
  const accentOf = () => (/^#[0-9a-f]{6}$/i.test(S.accent || "") ? S.accent : "#8b7cf6");
  function paintHighlights() {
    if (!highlights || !Hl) return;
    if (!hl) {
      hl = new Hl();
      highlights.set("lens-learn", hl);
    }
    hl.clear();
    let n = 0;
    for (const [node, o] of ours) {
      if (o.kind !== "word" || !node.isConnected) continue;
      for (const s of o.swaps) {
        if (!s.shown) continue;
        const r = D.createRange();
        try {
          r.setStart(node, s.start);
          r.setEnd(node, s.end);
          hl.add(r);
          n++;
        } catch (_) { /* the page changed the text under us */ }
      }
    }
    stats.swaps = n;
    const accent = accentOf();
    const look = S.look === "tint"
      ? `background-color:${accent}33;text-decoration:none`
      : S.look === "plain" ? "text-decoration:none" : `text-decoration:underline dotted ${accent} 2px;text-underline-offset:3px`;
    placeStyle(`::highlight(lens-learn){${look}}`);
  }

  // ---- Words while you browse -----------------------------------------------------------------------

  function wordOn() {
    return !!(S.on && WORDS && L.base(S.lang) && L.base(S.lang) !== "en" && !L.skipped(location.hostname, S.skipSites) && stats.mode !== "page");
  }
  let counts = new Map();
  const pickState = { total: 0 };
  function swapWords(nodes) {
    if (!wordOn()) return;
    const known = new Set(S.known || []);
    const lang = L.base(S.lang);
    for (const node of nodes) {
      if (ours.has(node) || !node.isConnected) continue;
      const orig = getData(node);
      const tokens = L.tokenize(orig);
      if (tokens.length < 3) continue;
      const picked = L.pick(tokens, { words: WORDS, lang, level: S.level || 1, density: S.density, known, counts, total: pickState.total, seed: location.pathname + ":" + orig.slice(0, 40) });
      pickState.total = Math.max(pickState.total, picked.length + pickState.total);
      if (!picked.length) continue;
      let out = "";
      let at = 0;
      const swaps = [];
      for (const p of picked) {
        const t = tokens[p.index];
        out += orig.slice(at, t.start);
        swaps.push({ start: out.length, end: out.length + p.tr.length, en: t.word, tr: p.tr, shown: true });
        out += p.tr;
        at = t.end;
      }
      out += orig.slice(at);
      setData(node, out);
      ours.set(node, { orig, now: out, kind: "word", swaps });
    }
    paintHighlights();
  }
  function startWords() {
    if (!wordOn()) return;
    const lang = stats.pageLang || L.pageLang(D.documentElement.lang, sample());
    stats.pageLang = lang;
    // The starter list goes from English; other pages wait for Bergamot (wave 2).
    if (lang && lang !== "en") return;
    swapWords(textNodes(D.body, 6000));
  }

  /** One swapped word back to English or forward again, rewriting just that stretch of the node. */
  function toggleSwap(node, s) {
    const o = ours.get(node);
    if (!o || getData(node) !== o.now) return;
    const next = s.shown ? s.en : s.tr;
    const delta = next.length - (s.end - s.start);
    const text = o.now.slice(0, s.start) + next + o.now.slice(s.end);
    for (const x of o.swaps) if (x.start > s.start) { x.start += delta; x.end += delta; }
    s.end = s.start + next.length;
    s.shown = !s.shown;
    o.now = text;
    setData(node, text);
    paintHighlights();
  }

  /** Every occurrence of a word goes back to English (marked known, or the list changed). */
  function unswapWord(en) {
    for (const [node, o] of ours) {
      if (o.kind !== "word") continue;
      for (const s of o.swaps) if (s.shown && s.en.toLowerCase() === en.toLowerCase()) toggleSwap(node, s);
    }
  }

  // ---- The card -------------------------------------------------------------------------------------

  let cardHost = null;
  let cardRoot = null;
  let cardFor = null;
  let hideTimer = 0;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const voiceFor = (lang) => {
    if (!speech || !Utter) return null;
    const l = L.langOf(lang);
    const want = (l ? l.speech : lang).toLowerCase();
    const vs = speech.getVoices() || [];
    return vs.find((v) => v.lang.toLowerCase() === want) || vs.find((v) => v.lang.toLowerCase().startsWith(L.base(lang))) || null;
  };
  const ICON = {
    hear: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/></svg>',
    save: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>',
    known: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
  };
  const CSS_BASE = `:host{all:initial}
    .c{position:fixed;z-index:2147483647;box-sizing:border-box;min-width:200px;max-width:280px;padding:10px 10px 8px;border-radius:12px;
       background:#0b0b0e;color:#fafafa;border:1px solid rgba(255,255,255,.14);box-shadow:0 14px 36px rgba(0,0,0,.38),inset 0 1px 0 rgba(255,255,255,.04);
       font:500 12px/16px "Segoe UI Variable Text","Segoe UI",Arial,system-ui,sans-serif;cursor:default;user-select:none}
    .w{font:700 20px/26px "Segoe UI Variable Display","Segoe UI",Arial,system-ui,sans-serif;letter-spacing:-.01em;margin:0 2px}
    .m{color:#a1a1aa;margin:2px 2px 8px}
    .m b{color:#e4e4e7;font-weight:600}
    .k{display:flex;gap:6px}
    button{all:unset;box-sizing:border-box;display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 10px;border-radius:8px;cursor:default;
       font:600 12px/16px "Segoe UI Variable Text","Segoe UI",Arial,system-ui,sans-serif;background:#1c1c21;border:1px solid rgba(255,255,255,.12);border-bottom-color:rgba(0,0,0,.5);
       box-shadow:inset 0 1px 0 rgba(255,255,255,.06);transition:background-color 140ms ${SPRING}}
    button:hover,button:focus-visible{background:#26262c}
    button:focus-visible{outline:2px solid rgba(250,250,250,.55);outline-offset:1px}
    button.on{color:#c4b5fd}
    .x{margin-left:auto;padding:0 8px}
    .s{color:#a1a1aa;font-size:11px}
    @media (prefers-color-scheme: light){
      .c{background:#fafafa;color:#09090b;border-color:rgba(9,9,11,.14);box-shadow:0 14px 36px rgba(0,0,0,.16),inset 0 1px 0 rgba(255,255,255,.7)}
      .m,.s{color:#52525b} .m b{color:#18181b}
      button{background:#fff;border-color:rgba(9,9,11,.14);border-bottom-color:rgba(9,9,11,.24);box-shadow:inset 0 1px 0 #fff}
      button:hover,button:focus-visible{background:#f0f0f2} button:focus-visible{outline-color:rgba(9,9,11,.5)} button.on{color:#6d28d9}
    }
    @media (prefers-reduced-motion: reduce){button{transition:none}}`;

  function host(tag) {
    const h = natCreate.call(D, tag);
    const r = h.attachShadow({ mode: "closed" });
    natAppend.call(D.documentElement, h);
    return [h, r];
  }
  function hideCard() {
    if (cardHost) cardHost.remove();
    cardHost = cardRoot = cardFor = null;
    stats.card = null;
  }
  function showCard(node, s) {
    if (cardFor && cardFor.s === s) return;
    hideCard();
    const lang = L.base(S.lang);
    const savedKey = lang + ":" + s.en.toLowerCase();
    const isSaved = (S.saved || []).some((w) => w.lang + ":" + String(w.word).toLowerCase() === savedKey);
    const voice = S.speak !== false ? voiceFor(lang) : null;
    [cardHost, cardRoot] = host("lens-learn-card");
    cardFor = { node, s };
    cardRoot.innerHTML = `<style>${CSS_BASE}</style><div class="c" role="dialog" aria-label="${esc(s.tr)}: ${esc(L.langName(lang))} for ${esc(s.en)}">
      <div class="w" lang="${esc(lang)}">${esc(s.shown ? s.tr : s.en)}</div>
      <div class="m">${s.shown ? `${esc(L.langName(lang))} for <b>${esc(s.en.toLowerCase())}</b>` : `<b>${esc(s.tr)}</b> in ${esc(L.langName(lang))}`}</div>
      <div class="k">
        ${voice ? `<button data-a="hear" aria-label="Hear it">${ICON.hear}Hear it</button>` : ""}
        <button data-a="save" class="${isSaved ? "on" : ""}" aria-pressed="${isSaved}" aria-label="${isSaved ? "Saved" : "Save word"}">${ICON.save}${isSaved ? "Saved" : "Save"}</button>
        <button data-a="known" class="x" aria-label="I know this word">${ICON.known}I know it</button>
      </div></div>`;
    const c = cardRoot.querySelector(".c");
    const rect = rectOf(node, s);
    const b = c.getBoundingClientRect();
    let top = rect.bottom + 8;
    if (top + b.height > innerHeight - 6) top = Math.max(6, rect.top - b.height - 8);
    c.style.top = top + "px";
    c.style.left = Math.max(6, Math.min(rect.left, innerWidth - b.width - 6)) + "px";
    if (c.animate && !(W.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches)) {
      c.animate([{ opacity: 0, transform: "translateY(-4px) scale(.97)" }, { opacity: 1, transform: "none" }], { duration: 220, easing: SPRING });
    }
    c.addEventListener("mouseenter", () => clearTimeout(hideTimer));
    c.addEventListener("mouseleave", () => scheduleHide());
    c.addEventListener("mousedown", (e) => e.preventDefault());
    c.addEventListener("click", (e) => {
      const b2 = e.target.closest && e.target.closest("button");
      if (!b2) return;
      const a = b2.getAttribute("data-a");
      if (a === "hear" && voice) {
        speech.cancel();
        const u = new Utter(s.tr);
        u.voice = voice;
        u.lang = voice.lang;
        u.rate = 0.9;
        speech.speak(u);
      } else if (a === "save") {
        if (!isSaved) port.push("learn_save", { word: s.en.toLowerCase(), tr: s.tr, lang, url: location.href });
        b2.classList.add("on");
        b2.innerHTML = ICON.save + "Saved";
      } else if (a === "known") {
        port.push("learn_known", { word: s.en.toLowerCase(), lang });
        S = Object.assign({}, S, { known: (S.known || []).concat(lang + ":" + s.en.toLowerCase()) });
        unswapWord(s.en);
        hideCard();
      }
    });
    stats.card = { word: s.en, tr: s.tr, voice: !!voice, saved: isSaved, rect: { x: parseFloat(c.style.left), y: top, w: b.width, h: b.height } };
  }
  function scheduleHide() {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(hideCard, 220);
  }
  function rectOf(node, s) {
    const r = D.createRange();
    try {
      r.setStart(node, s.start);
      r.setEnd(node, s.end);
      return r.getBoundingClientRect();
    } catch (_) {
      return { left: 0, top: 0, bottom: 0, right: 0 };
    }
  }
  /** The swapped word under a point, if any: the caret there, then a check that the point is on it. */
  function swapAt(x, y) {
    if (!caretAt || !ours.size) return null;
    const c = caretAt(x, y);
    if (!c || c.startContainer.nodeType !== 3) return null;
    const node = c.startContainer;
    const o = ours.get(node);
    if (!o || o.kind !== "word" || getData(node) !== o.now) return null;
    const off = c.startOffset;
    const s = o.swaps.find((w) => off >= w.start && off <= w.end);
    if (!s) return null;
    const r = rectOf(node, s);
    if (x < r.left - 1 || x > r.right + 1 || y < r.top - 1 || y > r.bottom + 1) return null;
    return { node, s };
  }
  let hoverTimer = 0;
  let pointer = null;
  addEventListener("mousemove", (e) => {
    if (!ours.size) return;
    pointer = [e.clientX, e.clientY];
    if (hoverTimer) return;
    hoverTimer = requestAnimationFrame(() => {
      hoverTimer = 0;
      const hit = pointer && swapAt(pointer[0], pointer[1]);
      if (hit) {
        clearTimeout(hideTimer);
        if (!cardFor || cardFor.s !== hit.s) {
          clearTimeout(showTimer);
          showTimer = setTimeout(() => showCard(hit.node, hit.s), 160);
        }
      } else {
        clearTimeout(showTimer);
        if (cardFor) scheduleHide();
      }
    });
  }, { passive: true });
  let showTimer = 0;
  // A click on a swapped word shows the English there (and back), like flipping a flash card.
  addEventListener("click", (e) => {
    if (e.button !== 0 || e.defaultPrevented) return;
    const sel = D.getSelection && D.getSelection();
    if (sel && !sel.isCollapsed) return;
    const hit = swapAt(e.clientX, e.clientY);
    if (!hit || e.target.closest && e.target.closest("a,button,[role=button]")) return;
    toggleSwap(hit.node, hit.s);
    if (cardFor) { const f = cardFor; hideCard(); showCard(f.node, f.s); }
  }, true);
  addEventListener("scroll", () => hideCard(), { passive: true });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && cardHost) hideCard(); }, true);

  // ---- Translators ----------------------------------------------------------------------------------

  // On this PC first: the engine's own translator when Windows' page engine has one (Edge's on-device
  // Translator API; WebView2 doesn't ship it today, so this is a bonus when it appears). Then Lens
  // Magic, with the model picked in Settings > Lens Magic (a local model is preferred by Lens).
  const pending = new Map();
  let nextId = 1;
  async function deviceTranslator(from, to) {
    if (!NatTranslator || !from || S.engine === "magic") return null;
    try {
      const a = await NatTranslator.availability({ sourceLanguage: from, targetLanguage: to });
      if (a === "unavailable" || a === "no") return null;
      return await NatTranslator.create({ sourceLanguage: from, targetLanguage: to });
    } catch (_) {
      return null;
    }
  }
  function magicTranslate(texts, from, to) {
    return new Promise((resolve, reject) => {
      const id = "t" + nextId++;
      pending.set(id, { resolve, reject, at: Date.now() });
      port.push("learn_translate", { id, from, to, texts });
      setTimeout(() => {
        if (pending.has(id)) {
          pending.delete(id);
          reject(new Error("Lens Magic didn't answer in time."));
        }
      }, 120000);
    });
  }
  port.inbox((reply) => {
    const p = reply && pending.get(String(reply.id));
    if (!p) return;
    pending.delete(String(reply.id));
    if (reply.error) p.reject(new Error(String(reply.error).slice(0, 200)));
    else if (Array.isArray(reply.texts)) p.resolve(reply.texts.map(String));
    else p.reject(new Error("No translation came back."));
  });
  async function translateAll(texts, from, to) {
    const dev = await deviceTranslator(from, to);
    if (dev) {
      stats.engine = "device";
      const out = [];
      for (const t of texts) out.push(L.keepSpaces(t, await dev.translate(t.trim())));
      return out;
    }
    if (S.engine === "device") throw new Error("Translating on this PC needs a page engine with its own translator. Pick Lens Magic in Settings \u203a Languages.");
    if (!S.magic) throw new Error("Turn on Lens Magic to translate whole pages.");
    stats.engine = "magic";
    const out = new Array(texts.length);
    for (const batch of L.batches(texts)) {
      const got = await magicTranslate(batch.map(([, t]) => t.trim()), from, to);
      batch.forEach(([i, t], k) => { out[i] = L.keepSpaces(t, got[k] || t); });
    }
    return out;
  }

  // ---- Whole pages ----------------------------------------------------------------------------------

  let pageRun = 0;
  const sideHosts = [];
  async function translatePage() {
    const from = stats.pageLang || L.pageLang(D.documentElement.lang, sample());
    const to = L.base(S.to) || "en";
    if (!from || from === to) return;
    restore("word");
    stats.mode = "page";
    stats.error = "";
    const run = ++pageRun;
    pill("working", from, to);
    try {
      if (S.layout === "side") await sideBySide(from, to, run);
      else await inPlace(from, to, run);
      if (run !== pageRun) return;
      pill("done", from, to);
    } catch (e) {
      if (run !== pageRun) return;
      stats.error = String((e && e.message) || e);
      pill("error", from, to);
    }
  }
  /** Visible text first, then the rest as it scrolls near, so a long page starts quickly. */
  async function inPlace(from, to, run) {
    const nodes = textNodes(D.body, 8000).filter((n) => !ours.has(n));
    const vh = innerHeight;
    const near = (n) => {
      const r = n.parentElement ? n.parentElement.getBoundingClientRect() : null;
      return r && r.bottom > -vh && r.top < vh * 2;
    };
    const first = nodes.filter(near);
    const later = nodes.filter((n) => !first.includes(n));
    for (const group of [first, later]) {
      for (let i = 0; i < group.length; i += 40) {
        if (run !== pageRun) return;
        const chunk = group.slice(i, i + 40).filter((n) => n.isConnected);
        const texts = chunk.map(getData);
        const out = await translateAll(texts, from, to);
        if (run !== pageRun) return;
        chunk.forEach((n, k) => {
          if (!n.isConnected || getData(n) !== texts[k]) return;
          setData(n, out[k]);
          ours.set(n, { orig: texts[k], now: out[k], kind: "page", swaps: [] });
          stats.translated++;
        });
      }
    }
  }
  /** Side by side: each paragraph keeps its words and gets its translation underneath. */
  async function sideBySide(from, to, run) {
    const blocks = [...D.querySelectorAll(BLOCKS)].filter((b) => allowed(b) && !b.querySelector(BLOCKS) && (b.innerText || "").trim().length >= 12).slice(0, 1500);
    for (let i = 0; i < blocks.length; i += 30) {
      if (run !== pageRun) return;
      const chunk = blocks.slice(i, i + 30);
      const out = await translateAll(chunk.map((b) => (b.innerText || "").trim()), from, to);
      if (run !== pageRun) return;
      chunk.forEach((b, k) => {
        if (!b.isConnected) return;
        const [h, r] = (() => {
          const el = natCreate.call(D, "lens-learn-line");
          const sr = el.attachShadow({ mode: "closed" });
          natAppend.call(b, el);
          return [el, sr];
        })();
        r.innerHTML = `<style>:host{all:initial;display:block;font:inherit;color:inherit;letter-spacing:inherit}div{margin:.3em 0 .1em;padding-left:.7em;border-left:2px solid ${accentOf()}99;opacity:.72}</style><div lang="${esc(to)}"></div>`;
        r.querySelector("div").textContent = out[k];
        sideHosts.push(h);
        stats.translated++;
      });
    }
  }
  function showOriginal() {
    pageRun++;
    restore("page");
    for (const h of sideHosts.splice(0)) h.remove();
    stats.mode = "";
    stats.translated = 0;
    pill("original", stats.pageLang, L.base(S.to) || "en");
  }

  // ---- The page pill: offer, progress, undo ---------------------------------------------------------

  let pillHost = null;
  function hidePill() {
    if (pillHost) pillHost.remove();
    pillHost = null;
    stats.pill = "";
  }
  function pill(state, from, to) {
    hidePill();
    if (!D.documentElement) return;
    stats.pill = state;
    const fromName = L.langName(from);
    const toName = L.langName(to);
    const text = {
      offer: `This page is in ${fromName}.`,
      working: `Translating from ${fromName}\u2026`,
      done: `Translated from ${fromName}.`,
      original: `Showing the ${fromName} original.`,
      error: stats.error || "Couldn't translate this page.",
    }[state];
    const keys = {
      offer: [["go", `Translate to ${toName}`, true], ["never", `Never ${fromName}`]],
      working: [["stop", "Stop"]],
      done: [["orig", "Show original", true]],
      original: [["go", `Translate to ${toName}`, true]],
      error: [],
    }[state];
    let r;
    [pillHost, r] = host("lens-learn-pill");
    r.innerHTML = `<style>${CSS_BASE}
      .p{position:fixed;z-index:2147483646;right:14px;bottom:14px;display:flex;align-items:center;gap:8px;padding:6px 6px 6px 12px;border-radius:12px;
         background:#0b0b0e;color:#fafafa;border:1px solid rgba(255,255,255,.14);box-shadow:0 10px 28px rgba(0,0,0,.32);font:600 12px/16px "Segoe UI Variable Text","Segoe UI",Arial,system-ui,sans-serif;user-select:none}
      button.pr{background:#fafafa;color:#09090b;border-color:#fafafa}
      button.pr:hover,button.pr:focus-visible{background:#e4e4e7}
      .close{padding:0 8px;background:transparent;border-color:transparent;box-shadow:none}
      @media (prefers-color-scheme: light){.p{background:#fafafa;color:#09090b;border-color:rgba(9,9,11,.14);box-shadow:0 10px 28px rgba(0,0,0,.14)} button.pr{background:#09090b;color:#fafafa;border-color:#09090b} button.pr:hover{background:#27272a}}
    </style><div class="p" role="status" aria-live="polite"><span>${esc(text)}</span>${keys.map(([a, l, pr]) => `<button data-a="${a}"${pr ? ' class="pr"' : ""}>${esc(l)}</button>`).join("")}<button data-a="x" class="close" aria-label="Close">\u2715</button></div>`;
    const p = r.querySelector(".p");
    if (p.animate && !(W.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches)) p.animate([{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], { duration: 240, easing: SPRING });
    p.addEventListener("click", (e) => {
      const b = e.target.closest && e.target.closest("button");
      if (!b) return;
      const a = b.getAttribute("data-a");
      if (a === "go") void translatePage();
      else if (a === "orig" || a === "stop") showOriginal();
      else if (a === "never") { port.push("learn_never", { lang: from }); hidePill(); }
      else hidePill();
    });
    if (state === "done" || state === "original") setTimeout(() => { if (stats.pill === state) hidePill(); }, 9000);
  }

  // ---- Settings arrive; the page reacts --------------------------------------------------------------

  async function detectLang() {
    const s = sample();
    let lang = L.pageLang(D.documentElement.lang, s);
    if (NatDetector && s.length > 40) {
      try {
        const d = await NatDetector.create();
        const top = (await d.detect(s.slice(0, 1500)))[0];
        if (top && top.confidence > 0.6) lang = L.base(top.detectedLanguage) || lang;
      } catch (_) { /* keep the guess */ }
    }
    return lang;
  }
  async function consider() {
    if (!D.body) return;
    if (!S.on && S.translate === "off") return;
    stats.pageLang = await detectLang();
    const to = L.base(S.to) || "en";
    const foreign = stats.pageLang && stats.pageLang !== to && !(S.neverLangs || []).includes(stats.pageLang) && !L.skipped(location.hostname, S.skipSites);
    const canTranslate = !!(NatTranslator || S.magic);
    if (foreign && canTranslate && stats.mode !== "page") {
      if (S.translate === "always") return void translatePage();
      if (S.translate === "offer") pill("offer", stats.pageLang, to);
    }
    startWords();
  }
  let mo = null;
  let moTimer = 0;
  const fresh = new Set();
  function watch() {
    if (mo || !W.MutationObserver) return;
    mo = new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === "characterData") {
          const o = ours.get(m.target);
          // The page rewrote text Lens had changed: forget it, look again shortly.
          if (o && getData(m.target) !== o.now) { ours.delete(m.target); fresh.add(m.target); }
        } else for (const n of m.addedNodes) if (n.nodeType === 1 || n.nodeType === 3) fresh.add(n);
      }
      if (!fresh.size || moTimer) return;
      moTimer = setTimeout(() => {
        moTimer = 0;
        const roots = [...fresh].filter((n) => n.isConnected);
        fresh.clear();
        if (stats.mode === "page" || !wordOn()) return;
        const nodes = [];
        for (const r of roots) {
          if (r.nodeType === 3) { if (r.parentElement && allowed(r.parentElement)) nodes.push(r); }
          else if (!r.tagName.startsWith("LENS-")) nodes.push(...textNodes(r, 400));
          if (nodes.length > 2000) break;
        }
        swapWords(nodes);
      }, 700);
    });
    mo.observe(D.documentElement, { childList: true, subtree: true, characterData: true });
  }
  function apply(next) {
    const before = S;
    S = Object.assign({}, OFF, next || {});
    const wordsChanged = before.on !== S.on || before.lang !== S.lang || before.level !== S.level || before.density !== S.density || String(before.skipSites) !== String(S.skipSites);
    if (wordsChanged) {
      restore("word");
      counts = new Map();
      pickState.total = 0;
      hideCard();
    } else paintHighlights();
    if (S.translate === "off" && stats.pill === "offer") hidePill();
    if (S.on || S.translate !== "off") {
      watch();
      if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", () => void consider(), { once: true });
      else void consider();
    }
  }
  port.listen((s) => apply(s));
  port.status(() => ({
    loaded: true,
    on: !!S.on,
    translate: S.translate,
    ...stats,
    words: [...ours.values()].filter((o) => o.kind === "word").flatMap((o) => o.swaps.filter((s) => s.shown).map((s) => ({ en: s.en, tr: s.tr }))).slice(0, 200),
    highlight: !!(highlights && highlights.has && highlights.has("lens-learn")),
  }));
  port.act((a) => {
    if (a === "translate") void translatePage();
    else if (a === "original") showOriginal();
    else if (a === "card") {
      // The parity check opens the first swapped word's card.
      for (const [node, o] of ours) if (o.kind === "word" && o.swaps.length) return void showCard(node, o.swaps[0]);
    }
  });
  apply(port.settings());
})();
