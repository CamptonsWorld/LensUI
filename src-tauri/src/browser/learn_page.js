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
// Classic script, ASCII only (\u escapes). Pure decisions live in learn_logic.js (LensLearn). The
// starter words don't ride on every page: the ones for the language being learnt arrive with the
// settings (`words`, learn.rs `page_words`) when learning is on.
(() => {
  if (window.top !== window) return;
  const W = window;
  const D = document;
  const L = W.LensLearn;
  // The page agent hands its learn port over exactly once.
  let port;
  try { port = W.__lensLearnPort; } catch (_) { port = undefined; }
  if (!port || !L) return;

  // Natives, taken before page scripts can patch them.
  const natCreate = Document.prototype.createElement;
  const natAppend = Node.prototype.appendChild;
  const natRemove = Element.prototype.remove;
  const natAttr = Element.prototype.getAttribute;
  const dataDesc = Object.getOwnPropertyDescriptor(CharacterData.prototype, "data");
  const getData = (n) => dataDesc.get.call(n);
  const setData = (n, v) => dataDesc.set.call(n, v);
  const textSetter = Object.getOwnPropertyDescriptor(Node.prototype, "textContent").set;
  const caretAt = D.caretRangeFromPoint ? D.caretRangeFromPoint.bind(D) : null;
  const newRange = D.createRange.bind(D);
  const Static = W.StaticRange;
  const Hl = W.Highlight;
  const highlights = W.CSS && CSS.highlights;
  const hlGet = highlights && highlights.get.bind(highlights);
  const hlSet = highlights && highlights.set.bind(highlights);
  const hlDelete = highlights && highlights.delete.bind(highlights);
  const NatTranslator = W.Translator;
  const NatDetector = W.LanguageDetector;
  const speech = W.speechSynthesis;
  const Utter = W.SpeechSynthesisUtterance;
  const random = Math.random;
  const SPRING = "cubic-bezier(0.22,1,0.36,1)";
  const XHTML = "http://www.w3.org/1999/xhtml";
  const calm = () => !!(W.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const remove = (el) => { if (el && el.parentNode) natRemove.call(el); };

  const OFF = { on: false, translate: "off" };
  let S = OFF;
  /** The starter words Lens sent for the language being learnt, or null. */
  let WORDS = null;
  const stats = { swaps: 0, mode: "", pageLang: "", translated: 0, pill: "", card: null, engine: "", error: "" };

  // ---- Which text Lens may touch --------------------------------------------------------------------

  const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT", "SELECT", "OPTION", "DATALIST", "OUTPUT", "CODE", "PRE", "KBD", "SAMP", "VAR", "CANVAS", "IFRAME", "OBJECT", "EMBED", "AUDIO", "VIDEO", "BUTTON", "TITLE", "HEAD", "TEMPLATE", "RT", "RP"]);
  const BLOCKS = "p,li,h1,h2,h3,h4,h5,h6,blockquote,td,th,dd,dt,figcaption,summary,caption,div,section,article";
  /** Whether an element keeps Lens out of itself and everything in it. */
  function blocked(e, langOk) {
    // SVG and MathML text is drawing, not prose.
    if (e.namespaceURI !== XHTML) return true;
    const tag = e.tagName;
    if (SKIP_TAGS.has(tag) || tag.startsWith("LENS-")) return true;
    const edit = natAttr.call(e, "contenteditable");
    if (edit !== null && edit !== "false") return true;
    if (natAttr.call(e, "translate") === "no" || natAttr.call(e, "aria-hidden") === "true") return true;
    if (e.classList.contains("notranslate")) return true;
    if (langOk) {
      const b = L.base(natAttr.call(e, "lang"));
      if (b && !langOk(b)) return true;
    }
    return false;
  }
  function allowed(el, langOk) {
    if (D.designMode === "on") return false;
    for (let e = el; e && e !== D.documentElement; e = e.parentElement) if (blocked(e, langOk)) return false;
    return true;
  }
  /**
   * Text nodes with words under `rootEl`, in page order. The root's ancestors are checked once and
   * a skipped element takes its whole subtree with it, so a long page is one walk. `langOk` (word
   * swaps) leaves out passages marked as another language.
   */
  function textNodes(rootEl, cap, langOk) {
    const out = [];
    if (!rootEl || !allowed(rootEl, langOk)) return out;
    const tw = D.createTreeWalker(rootEl, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => {
        if (n.nodeType === 1) return blocked(n, langOk) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
        return /\p{L}{2}/u.test(getData(n)) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      },
    });
    let n;
    while (out.length < cap && (n = tw.nextNode())) out.push(n);
    return out;
  }
  /** The start of the page's own words, for telling its language (no layout, unlike innerText). */
  function sample() {
    let out = "";
    for (const n of textNodes(D.body, 300)) {
      out += getData(n) + " ";
      if (out.length >= 4000) break;
    }
    return out.slice(0, 4000);
  }
  const englishOnly = (b) => b === "en";
  /** The language pages are translated into: the one picked, or the Windows language. */
  const toLang = () => L.base(S.to) || L.base(W.navigator && navigator.language) || "en";
  const nameOf = (code) => {
    const n = code ? L.langName(code) : "";
    return n && n !== code ? n : "";
  };

  // ---- Text Lens changed, and how to put it back ---------------------------------------------------

  // node -> { orig, now, kind: "word"|"page", swaps: [{start, end, en, tr, shown}] }
  const ours = new Map();
  // How many times each word has swapped on this page, and how many swaps there are in all.
  let counts = new Map();
  let total = 0;
  function uncount(s) {
    const key = s.en.toLowerCase();
    const c = (counts.get(key) || 0) - 1;
    if (c > 0) counts.set(key, c);
    else counts.delete(key);
    total = Math.max(0, total - 1);
  }
  /** Lens lets go of a node (the page rewrote or removed it, or it was put back). */
  function forget(node) {
    const o = ours.get(node);
    if (!o) return;
    ours.delete(node);
    for (const s of o.swaps) uncount(s);
    if (cardFor && cardFor.node === node) hideCard();
  }
  function restore(kind) {
    for (const [n, o] of [...ours]) {
      if (kind && o.kind !== kind) continue;
      if (n.isConnected && getData(n) === o.now) setData(n, o.orig);
      forget(n);
    }
    paint();
  }

  // ---- Highlights over swapped words ----------------------------------------------------------------

  let hl = null;
  let style = null;
  const accentOf = () => (/^#[0-9a-f]{6}$/i.test(S.accent || "") ? S.accent : "#8b7cf6");
  function rangeOf(node, start, end) {
    // A static range costs the page nothing when its DOM changes; Lens repaints whenever it
    // changes a node, and forgets a node the page changes.
    if (Static) return new Static({ startContainer: node, startOffset: start, endContainer: node, endOffset: end });
    const r = newRange();
    r.setStart(node, start);
    r.setEnd(node, end);
    return r;
  }
  /** Draws the mark over every switched word. With none left, Lens takes its highlight and style off the page. */
  function paint() {
    const can = !!(highlights && Hl);
    if (can) {
      if (!hl) hl = new Hl();
      hl.clear();
    }
    let n = 0;
    for (const [node, o] of ours) {
      if (o.kind !== "word" || !node.isConnected) continue;
      for (const s of o.swaps) {
        if (!s.shown) continue;
        n++;
        if (!can) continue;
        try { hl.add(rangeOf(node, s.start, s.end)); } catch (_) { /* the page changed the text under us */ }
      }
    }
    stats.swaps = n;
    if (!can) return;
    if (!n) {
      if (hlGet("lens-learn") === hl) hlDelete("lens-learn");
      remove(style);
      return;
    }
    if (hlGet("lens-learn") !== hl) hlSet("lens-learn", hl);
    const accent = accentOf();
    const look = S.look === "tint"
      ? `background-color:${accent}33;text-decoration:none`
      : S.look === "plain" ? "text-decoration:none" : `text-decoration:underline dotted ${accent} 2px;text-underline-offset:3px`;
    const css = `::highlight(lens-learn){${look}}`;
    if (!style) style = natCreate.call(D, "style");
    if (style.textContent !== css) textSetter.call(style, css);
    if (style.parentNode !== D.documentElement && D.documentElement) natAppend.call(D.documentElement, style);
  }

  // ---- Words while you browse -----------------------------------------------------------------------

  function wordOn() {
    return !!(S.on && WORDS && L.base(S.lang) && L.base(S.lang) !== "en" && !L.skipped(location.hostname, S.skipSites) && stats.mode !== "page");
  }
  /** Swaps the picked words of one text node. True when it changed. */
  function swapNode(node, known, lang) {
    if (ours.has(node) || !node.isConnected || total >= L.PAGE_CAP) return false;
    const orig = getData(node);
    const tokens = L.tokenize(orig);
    if (tokens.length < 3) return false;
    const opts = { words: WORDS, lang, level: S.level || 1, density: S.density, known, counts, total, seed: location.pathname + ":" + orig.slice(0, 40) };
    const picked = L.pick(tokens, opts);
    if (!picked.length) return false;
    total = opts.total;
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
    ours.set(node, { orig, now: out, kind: "word", swaps });
    setData(node, out);
    return true;
  }
  let wordRun = 0;
  /** Swaps words in these nodes, a few hundred at a time so a long page never stalls. */
  function swapWords(nodes) {
    if (!wordOn() || !nodes.length) return;
    const run = wordRun;
    const known = new Set(S.known || []);
    const lang = L.base(S.lang);
    let i = 0;
    const slice = () => {
      if (run !== wordRun || !wordOn()) return;
      const end = Math.min(nodes.length, i + 300);
      let changed = false;
      for (; i < end; i++) changed = swapNode(nodes[i], known, lang) || changed;
      if (changed) paint();
      if (i < nodes.length && total < L.PAGE_CAP) setTimeout(slice, 0);
    };
    slice();
  }
  function startWords() {
    if (!wordOn() || !D.body) return;
    const lang = stats.pageLang || L.pageLang(D.documentElement.lang, sample());
    // The starter list goes from English; other pages wait for Bergamot (wave 2).
    if (lang && lang !== "en") return;
    swapWords(textNodes(D.body, 6000, englishOnly));
  }

  /** One swapped word back to English or forward again, rewriting just that stretch of the node. */
  function toggleSwap(node, s, quiet) {
    const o = ours.get(node);
    if (!o || getData(node) !== o.now || !o.swaps.includes(s)) return false;
    const next = s.shown ? s.en : s.tr;
    const delta = next.length - (s.end - s.start);
    const text = o.now.slice(0, s.start) + next + o.now.slice(s.end);
    for (const x of o.swaps) if (x.start > s.start) { x.start += delta; x.end += delta; }
    s.end = s.start + next.length;
    s.shown = !s.shown;
    o.now = text;
    setData(node, text);
    if (!quiet) paint();
    return true;
  }

  /** Every occurrence of a word goes back to English for good (marked known here or in another tab). */
  function unswapWord(en) {
    const key = String(en).toLowerCase();
    for (const [node, o] of [...ours]) {
      if (o.kind !== "word") continue;
      for (const s of o.swaps.filter((x) => x.en.toLowerCase() === key)) {
        if (s.shown && !toggleSwap(node, s, true)) continue;
        o.swaps.splice(o.swaps.indexOf(s), 1);
        uncount(s);
        if (cardFor && cardFor.s === s) hideCard();
      }
    }
    paint();
  }

  // ---- The card -------------------------------------------------------------------------------------

  let cardHost = null;
  let cardRoot = null;
  let cardFor = null;
  let hideTimer = 0;
  let showTimer = 0;
  let quietScrollUntil = 0;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // Voices load a moment after the first ask (getVoices() is empty until "voiceschanged"), so Lens
  // asks when learning turns on and keeps the list. Only voices on this PC: nothing is sent anywhere.
  let voices = [];
  let voicesHooked = false;
  function loadVoices() {
    try { voices = [...(speech.getVoices() || [])].filter((v) => v.localService !== false); } catch (_) { voices = []; }
  }
  function hookVoices() {
    if (voicesHooked || !speech || !Utter) return;
    voicesHooked = true;
    loadVoices();
    try {
      speech.addEventListener("voiceschanged", () => {
        loadVoices();
        if (cardFor && !cardFor.voice) reshowCard();
      });
    } catch (_) { /* no events: the list read above is what there is */ }
  }
  const voiceFor = (lang) => {
    if (!speech || !Utter) return null;
    if (!voices.length) loadVoices();
    const l = L.langOf(lang);
    const want = (l ? l.speech : lang).toLowerCase();
    const tag = (v) => String(v.lang || "").toLowerCase().replace("_", "-");
    return voices.find((v) => tag(v) === want) || voices.find((v) => L.base(tag(v)) === L.base(lang)) || null;
  };
  const ICON = {
    hear: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/></svg>',
    save: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>',
    known: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
  };
  const CSS_BASE = `:host{all:initial}
    .c{position:fixed;z-index:2147483647;box-sizing:border-box;min-width:200px;max-width:min(280px,calc(100vw - 12px));padding:10px 10px 8px;border-radius:12px;
       background:#0b0b0e;color:#fafafa;border:1px solid rgba(255,255,255,.14);box-shadow:0 14px 36px rgba(0,0,0,.38),inset 0 1px 0 rgba(255,255,255,.04);
       font:500 12px/16px "Segoe UI Variable Text","Segoe UI",Arial,system-ui,sans-serif;cursor:default;user-select:none}
    .w{font:700 20px/26px "Segoe UI Variable Display","Segoe UI",Arial,system-ui,sans-serif;letter-spacing:-.01em;margin:0 2px;overflow-wrap:anywhere}
    .m{color:#a1a1aa;margin:2px 2px 8px}
    .m b{color:#e4e4e7;font-weight:600}
    .k{display:flex;flex-wrap:wrap;gap:6px}
    button{all:unset;box-sizing:border-box;display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 10px;border-radius:8px;cursor:default;white-space:nowrap;
       font:600 12px/16px "Segoe UI Variable Text","Segoe UI",Arial,system-ui,sans-serif;background:#1c1c21;border:1px solid rgba(255,255,255,.12);border-bottom-color:rgba(0,0,0,.5);
       box-shadow:inset 0 1px 0 rgba(255,255,255,.06);transition:background-color 140ms ${SPRING}}
    button:hover,button:focus-visible{background:#26262c}
    button:focus-visible{outline:2px solid rgba(250,250,250,.55);outline-offset:1px}
    button.on{color:#c4b5fd}
    .x{margin-left:auto;padding:0 8px}
    @media (prefers-color-scheme: light){
      .c{background:#fafafa;color:#09090b;border-color:rgba(9,9,11,.14);box-shadow:0 14px 36px rgba(0,0,0,.16),inset 0 1px 0 rgba(255,255,255,.7)}
      .m{color:#52525b} .m b{color:#18181b}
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
  /** Closes the card. `back` returns the keyboard to where it was before the card took it. */
  function hideCard(back) {
    clearTimeout(hideTimer);
    clearTimeout(showTimer);
    const f = cardFor;
    remove(cardHost);
    cardHost = cardRoot = cardFor = null;
    stats.card = null;
    if (back && f && f.from && f.from.isConnected && f.from.focus) { try { f.from.focus({ preventScroll: true }); } catch (_) { /* gone */ } }
  }
  function reshowCard() {
    const f = cardFor;
    if (!f) return;
    hideCard();
    showCard(f.node, f.s, f.keys, f.from);
  }
  /** Where a switched word is on screen: its first line box when it wraps. */
  function rectOf(node, s) {
    try {
      const r = newRange();
      r.setStart(node, s.start);
      r.setEnd(node, s.end);
      const boxes = r.getClientRects();
      return boxes.length ? boxes[0] : r.getBoundingClientRect();
    } catch (_) {
      return { left: 0, top: 0, bottom: 0, right: 0, width: 0, height: 0 };
    }
  }
  /** Opens a word's card. `keys` says it was opened from the keyboard, so the card takes the focus. */
  function showCard(node, s, keys, from) {
    if (cardFor && cardFor.s === s) return;
    const o = ours.get(node);
    if (!o || o.kind !== "word" || !o.swaps.includes(s) || getData(node) !== o.now || !D.documentElement) return;
    const before = keys ? from || cardFor && cardFor.from || D.activeElement : null;
    hideCard();
    const lang = L.base(S.lang);
    const langName = L.langName(lang);
    const savedKey = lang + ":" + s.en.toLowerCase();
    let saved = (S.saved || []).some((w) => w.lang + ":" + String(w.word).toLowerCase() === savedKey);
    const voice = S.speak !== false ? voiceFor(lang) : null;
    [cardHost, cardRoot] = host("lens-learn-card");
    cardFor = { node, s, keys: !!keys, from: before, voice: !!voice };
    port.fill(cardRoot, `<style>${CSS_BASE}</style><div class="c" role="dialog" aria-label="${esc(s.tr)}, ${esc(langName)} for ${esc(s.en.toLowerCase())}">
      <div class="w" lang="${s.shown ? esc(lang) : "en"}">${esc(s.shown ? s.tr : s.en)}</div>
      <div class="m">${s.shown ? `${esc(langName)} for <b lang="en">${esc(s.en.toLowerCase())}</b>` : `<b lang="${esc(lang)}">${esc(s.tr)}</b> in ${esc(langName)}`}</div>
      <div class="k">
        ${voice ? `<button data-a="hear">${ICON.hear}Hear it</button>` : ""}
        <button data-a="save" class="${saved ? "on" : ""}" aria-pressed="${saved}">${ICON.save}<span>${saved ? "Saved" : "Save"}</span></button>
        <button data-a="known" class="x">${ICON.known}I know it</button>
      </div></div>`);
    const c = cardRoot.querySelector(".c");
    const rect = rectOf(node, s);
    const b = c.getBoundingClientRect();
    const vw = D.documentElement.clientWidth || innerWidth;
    const vh = innerHeight;
    let top = rect.bottom + 8;
    if (top + b.height > vh - 6) top = rect.top - b.height - 8;
    top = Math.max(6, Math.min(top, vh - b.height - 6));
    const left = Math.max(6, Math.min(rect.left, vw - b.width - 6));
    c.style.top = top + "px";
    c.style.left = left + "px";
    if (c.animate && !calm()) c.animate([{ opacity: 0, transform: "translateY(-4px) scale(.97)" }, { opacity: 1, transform: "none" }], { duration: 220, easing: SPRING });
    c.addEventListener("mouseenter", () => clearTimeout(hideTimer));
    c.addEventListener("mouseleave", () => { if (!c.matches(":focus-within")) scheduleHide(); });
    // A press on the card never takes the page's selection or focus.
    c.addEventListener("mousedown", (e) => e.preventDefault());
    c.addEventListener("focusout", (e) => { if (cardFor && cardFor.s === s && (!e.relatedTarget || !c.contains(e.relatedTarget))) scheduleHide(); });
    c.addEventListener("focusin", () => clearTimeout(hideTimer));
    c.addEventListener("click", (e) => {
      // Only a real press counts: a page can't click Lens's keys with a made-up event.
      if (!e.isTrusted) return;
      const b2 = e.target.closest && e.target.closest("button");
      if (!b2) return;
      const a = natAttr.call(b2, "data-a");
      if (a === "hear" && voice) {
        speech.cancel();
        const u = new Utter(s.tr);
        u.voice = voice;
        u.lang = voice.lang;
        u.rate = 0.9;
        speech.speak(u);
      } else if (a === "save") {
        if (saved) return;
        saved = true;
        // The word as a dictionary lists it, not with the capital it borrowed from the sentence.
        port.push("learn_save", { word: s.en.toLowerCase(), tr: L.lookup(WORDS, s.en, lang, 3) || s.tr, lang, url: location.href });
        S = Object.assign({}, S, { saved: (S.saved || []).concat({ word: s.en.toLowerCase(), lang }) });
        b2.classList.add("on");
        b2.setAttribute("aria-pressed", "true");
        b2.querySelector("span").textContent = "Saved";
      } else if (a === "known") {
        port.push("learn_known", { word: s.en.toLowerCase(), lang });
        S = Object.assign({}, S, { known: (S.known || []).concat(lang + ":" + s.en.toLowerCase()) });
        const back = cardFor && cardFor.keys;
        unswapWord(s.en);
        hideCard(back);
      }
    });
    stats.card = { word: s.en, tr: s.tr, voice: !!voice, saved, keys: !!keys, rect: { x: left, y: top, w: b.width, h: b.height } };
    if (keys) { try { c.querySelector("button").focus({ preventScroll: true }); } catch (_) { /* no focus, the card still shows */ } }
  }
  function scheduleHide() {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => hideCard(), 220);
  }
  /** The swapped word under a point, if any: the caret there, then a check that the point is on it. */
  function swapAt(x, y) {
    if (!caretAt || !ours.size || stats.mode === "page") return null;
    const c = caretAt(x, y);
    if (!c || c.startContainer.nodeType !== 3) return null;
    const node = c.startContainer;
    const o = ours.get(node);
    if (!o || o.kind !== "word" || getData(node) !== o.now) return null;
    const off = c.startOffset;
    const s = o.swaps.find((w) => off >= w.start && off <= w.end);
    if (!s) return null;
    const r = rectOf(node, s);
    if (x < r.left - 1 || x > r.right + 1 || y < r.top - 1 || y > r.bottom + 1) {
      // A word that wraps has more than one box: check them all before giving up.
      const all = newRange();
      all.setStart(node, s.start);
      all.setEnd(node, s.end);
      if (![...all.getClientRects()].some((q) => x >= q.left - 1 && x <= q.right + 1 && y >= q.top - 1 && y <= q.bottom + 1)) return null;
    }
    return { node, s };
  }
  let hoverFrame = 0;
  let pointer = null;
  addEventListener("mousemove", (e) => {
    if (!ours.size || stats.mode === "page") return;
    pointer = [e.clientX, e.clientY];
    if (hoverFrame) return;
    hoverFrame = requestAnimationFrame(() => {
      hoverFrame = 0;
      const hit = pointer && swapAt(pointer[0], pointer[1]);
      if (hit) {
        clearTimeout(hideTimer);
        if (!cardFor || cardFor.s !== hit.s) {
          clearTimeout(showTimer);
          showTimer = setTimeout(() => showCard(hit.node, hit.s), 160);
        }
      } else {
        clearTimeout(showTimer);
        // A card opened from the keyboard stays until Esc or the focus leaves it.
        if (cardFor && !cardFor.keys) scheduleHide();
      }
    });
  }, { passive: true });
  // The pointer left the page: nothing is under it any more.
  D.addEventListener("mouseleave", () => {
    pointer = null;
    clearTimeout(showTimer);
    if (cardFor && !cardFor.keys) scheduleHide();
  });
  // A click on a swapped word shows the English there (and back), like flipping a flash card.
  addEventListener("click", (e) => {
    if (e.button !== 0 || e.defaultPrevented || !ours.size || stats.mode === "page") return;
    const sel = D.getSelection && D.getSelection();
    if (sel && !sel.isCollapsed) return;
    if (e.target && e.target.closest && e.target.closest("a,button,summary,label,[role=button],[role=link]")) return;
    const hit = swapAt(e.clientX, e.clientY);
    if (!hit || !toggleSwap(hit.node, hit.s)) return;
    if (cardFor) reshowCard();
  }, true);
  // The card is pinned to the screen, so it closes when anything scrolls (capture: scrolls inside
  // the page don't bubble).
  addEventListener("scroll", () => { if (cardHost && performance.now() > quietScrollUntil) hideCard(); }, { passive: true, capture: true });
  addEventListener("resize", () => { if (cardHost) hideCard(); }, { passive: true });

  // The keyboard path: Alt+Shift+L steps through the switched words and opens each one's card with
  // the focus on its keys; Tab moves between them, Esc closes and hands the focus back.
  let lastStep = null;
  function stepWord() {
    const list = [];
    for (const [node, o] of ours) {
      if (o.kind !== "word" || !node.isConnected) continue;
      for (const s of o.swaps) if (s.shown) list.push({ node, s });
    }
    if (!list.length) return;
    list.sort((a, b) => (a.node === b.node ? a.s.start - b.s.start : a.node.compareDocumentPosition(b.node) & 4 ? -1 : 1));
    const cur = cardFor ? cardFor.s : lastStep;
    let i = list.findIndex((x) => x.s === cur);
    // Nothing stepped yet: start with the first word on screen.
    if (i < 0) i = Math.max(0, list.findIndex((x) => { const r = rectOf(x.node, x.s); return r.width > 0 && r.bottom > 0; })) - 1;
    for (let tries = 0; tries < list.length; tries++) {
      i = (i + 1 + list.length) % list.length;
      const { node, s } = list[i];
      let r = rectOf(node, s);
      if (!r.width && !r.height) continue; // hidden text
      if ((r.top < 48 || r.bottom > innerHeight - 150) && node.parentElement) {
        quietScrollUntil = performance.now() + 400;
        node.parentElement.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
        r = rectOf(node, s);
      }
      lastStep = s;
      const from = cardFor ? cardFor.from : null;
      hideCard();
      showCard(node, s, true, from || D.activeElement);
      return;
    }
  }
  addEventListener("keydown", (e) => {
    if (e.key === "Escape" && cardHost) return void hideCard(true);
    if (e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey && e.code === "KeyL" && stats.swaps) {
      e.preventDefault();
      e.stopPropagation();
      stepWord();
    }
  }, true);

  // ---- Translators ----------------------------------------------------------------------------------

  // On this PC first: the engine's own translator when Windows' page engine has one (Edge's on-device
  // Translator API; WebView2 doesn't ship it today, so this is a bonus when it appears). Then Lens
  // Magic, with the model picked in Settings > Lens Magic (a local model is preferred by Lens).
  const pending = new Map();
  // Request ids start somewhere new on every page load, so an answer meant for the page that was
  // in this tab a moment ago never lands on this one.
  let nextId = 100000000 + Math.floor(random() * 800000000);
  const devices = new Map();
  function deviceTranslator(from, to) {
    if (!NatTranslator || !from || S.engine === "magic") return Promise.resolve(null);
    const key = from + ">" + to;
    if (!devices.has(key)) {
      devices.set(key, (async () => {
        try {
          const a = await NatTranslator.availability({ sourceLanguage: from, targetLanguage: to });
          if (a === "unavailable" || a === "no") return null;
          return await NatTranslator.create({ sourceLanguage: from, targetLanguage: to });
        } catch (_) {
          devices.delete(key);
          return null;
        }
      })());
    }
    return devices.get(key);
  }
  function magicTranslate(texts, from, to) {
    return new Promise((resolve, reject) => {
      const id = "t" + nextId++;
      const timer = setTimeout(() => {
        if (pending.delete(id)) reject(new Error("Lens Magic didn't answer in time."));
      }, 240000);
      pending.set(id, { resolve, reject, n: texts.length, timer });
      port.push("learn_translate", { id, from, to, texts });
    });
  }
  port.inbox((reply) => {
    const id = reply && String(reply.id);
    const p = id && pending.get(id);
    if (!p) return;
    pending.delete(id);
    clearTimeout(p.timer);
    if (reply.error) p.reject(new Error(String(reply.error).slice(0, 200)));
    else if (Array.isArray(reply.texts) && reply.texts.length === p.n) p.resolve(reply.texts.map(String));
    else p.reject(new Error("No translation came back."));
  });
  const canTranslate = () => (S.engine === "device" ? !!NatTranslator : S.engine === "magic" ? !!S.magic : !!(NatTranslator || S.magic));
  /** Translations in the order asked. A text too long for one ask comes back null: leave it as it is. */
  async function translateAll(texts, from, to) {
    const out = new Array(texts.length).fill(null);
    const dev = await deviceTranslator(from, to);
    if (dev) {
      stats.engine = "device";
      for (let i = 0; i < texts.length; i++) out[i] = L.keepSpaces(texts[i], await dev.translate(texts[i].trim()));
      return out;
    }
    if (S.engine === "device") throw new Error("This PC can't translate whole pages yet. Pick Lens Magic in Settings \u203a Languages.");
    if (!S.magic) throw new Error("Turn on Lens Magic to translate pages.");
    stats.engine = "magic";
    for (const batch of L.batches(texts)) {
      const got = await magicTranslate(batch.map(([, t]) => t.trim()), from, to);
      batch.forEach(([i, t], k) => { if (got[k] && got[k].trim()) out[i] = L.keepSpaces(t, got[k]); });
    }
    return out;
  }

  // ---- Whole pages ----------------------------------------------------------------------------------

  let pageRun = 0;
  let pageBusy = false;
  let pageLayout = "";
  let stopFollow = null;
  let sideHosts = [];
  let lined = new WeakSet();
  const msg = (e) => String((e && e.message) || e).slice(0, 200);
  /** A page hidden behind another tab waits until it is looked at: nobody is reading it yet. */
  const whenVisible = () => new Promise((resolve) => {
    if (D.visibilityState !== "hidden") return resolve();
    const on = () => { if (D.visibilityState !== "hidden") { D.removeEventListener("visibilitychange", on); resolve(); } };
    D.addEventListener("visibilitychange", on);
  });
  /** `auto` is Lens translating by itself (Always); otherwise someone asked for it. */
  async function translatePage(auto) {
    if (!D.body) return;
    const from = stats.pageLang || L.pageLang(D.documentElement.lang, sample());
    const to = toLang();
    if (from === to || (auto && !from)) {
      if (!auto) pill("same", from, to);
      return;
    }
    const layout = S.layout === "side" ? "side" : "replace";
    if (stats.mode === "page") {
      // Asked again while it runs or after it finished: one translation, never a second copy.
      if (pageBusy) return;
      if (pageLayout !== layout) clearPage();
      else if (!stats.error) return void pill("done", from, to);
    }
    if (stopFollow) stopFollow();
    wordRun++;
    restore("word");
    hideCard();
    stats.mode = "page";
    stats.error = "";
    pageLayout = layout;
    pageBusy = true;
    const run = ++pageRun;
    pill("working", from, to);
    try {
      if (auto) await whenVisible();
      if (run !== pageRun) return;
      if (layout === "side") await sideBySide(from, to, run);
      else await inPlace(from, to, run);
      if (run !== pageRun) return;
      pill("done", from, to);
    } catch (e) {
      if (run !== pageRun) return;
      stats.error = msg(e);
      pill("error", from, to);
    } finally {
      if (run === pageRun) pageBusy = false;
    }
  }
  /**
   * Translates what is on or near the screen now, then the rest as it scrolls near, so a long page
   * starts quickly and only what gets read is translated. `work(items)` translates one chunk.
   */
  async function nearFirst(items, elOf, size, work, run, from, to) {
    let rest = items;
    const pass = async () => {
      const vh = innerHeight;
      const now = [];
      const later = [];
      for (const it of rest) {
        const el = elOf(it);
        if (!el || !el.isConnected) continue;
        const r = el.getBoundingClientRect();
        ((r.width || r.height) && r.bottom > -vh && r.top < vh * 2 ? now : later).push(it);
      }
      rest = later;
      for (let i = 0; i < now.length; i += size) {
        if (run !== pageRun) return;
        await work(now.slice(i, i + size));
      }
    };
    await pass();
    if (run !== pageRun || !rest.length) return;
    let timer = 0;
    let busy = false;
    let again = false;
    const stop = () => {
      removeEventListener("scroll", onMove, true);
      removeEventListener("resize", onMove);
      clearTimeout(timer);
      if (stopFollow === stop) stopFollow = null;
    };
    const onMove = () => {
      if (run !== pageRun) return stop();
      if (timer) return;
      timer = setTimeout(async () => {
        timer = 0;
        if (run !== pageRun) return stop();
        if (busy) { again = true; return; }
        busy = true;
        try {
          await pass();
        } catch (e) {
          if (run === pageRun) { stats.error = msg(e); pill("error", from, to); }
          return stop();
        } finally {
          busy = false;
        }
        if (run !== pageRun || !rest.length) return stop();
        if (again) { again = false; onMove(); }
      }, 250);
    };
    addEventListener("scroll", onMove, { capture: true, passive: true });
    addEventListener("resize", onMove, { passive: true });
    stopFollow = stop;
  }
  /** In place: each text node's words become the translation. */
  function inPlace(from, to, run) {
    const nodes = textNodes(D.body, 8000).filter((n) => !ours.has(n));
    return nearFirst(nodes, (n) => n.parentElement, 40, async (chunk) => {
      const texts = chunk.map(getData);
      const out = await translateAll(texts, from, to);
      if (run !== pageRun) return;
      chunk.forEach((n, k) => {
        if (out[k] == null || !n.isConnected || getData(n) !== texts[k] || ours.has(n)) return;
        ours.set(n, { orig: texts[k], now: out[k], kind: "page", swaps: [] });
        setData(n, out[k]);
        stats.translated++;
      });
    }, run, from, to);
  }
  /** The smallest blocks that hold the page's text: paragraphs, list items, headings, and plain boxes of text. */
  function textBlocks() {
    const found = new Set();
    for (const n of textNodes(D.body, 8000)) {
      const b = n.parentElement && n.parentElement.closest(BLOCKS);
      if (b && b !== D.body) found.add(b);
    }
    const outer = new Set();
    for (const b of found) for (let p = b.parentElement; p && p !== D.body; p = p.parentElement) if (found.has(p)) outer.add(p);
    return [...found].filter((b) => !outer.has(b) && !lined.has(b)).slice(0, 1500);
  }
  /** Side by side: each paragraph keeps its words and gets its translation underneath. */
  function sideBySide(from, to, run) {
    return nearFirst(textBlocks(), (b) => b, 30, async (chunk) => {
      const blocks = chunk.filter((b) => b.isConnected && !lined.has(b) && (b.innerText || "").trim().length >= 12);
      if (!blocks.length) return;
      const texts = blocks.map((b) => (b.innerText || "").trim());
      const out = await translateAll(texts, from, to);
      if (run !== pageRun) return;
      blocks.forEach((b, k) => {
        if (out[k] == null || !b.isConnected || lined.has(b)) return;
        const el = natCreate.call(D, "lens-learn-line");
        const sr = el.attachShadow({ mode: "closed" });
        port.fill(sr, `<style>:host{all:initial;display:block;font:inherit;color:inherit;letter-spacing:inherit;text-align:inherit;direction:inherit}div{margin:.3em 0 .1em;padding-inline-start:.7em;border-inline-start:2px solid ${accentOf()}99;opacity:.72}</style><div lang="${esc(to)}"></div>`);
        textSetter.call(sr.querySelector("div"), out[k].trim());
        lined.add(b);
        natAppend.call(b, el);
        sideHosts.push(el);
        stats.translated++;
      });
    }, run, from, to);
  }
  /** Takes every translation off the page. */
  function clearPage() {
    pageRun++;
    pageBusy = false;
    if (stopFollow) stopFollow();
    restore("page");
    for (const h of sideHosts) remove(h);
    sideHosts = [];
    lined = new WeakSet();
    stats.translated = 0;
    stats.error = "";
  }
  function showOriginal() {
    if (stats.mode !== "page") return;
    clearPage();
    stats.mode = "";
    pill("original", stats.pageLang, toLang());
    startWords();
  }

  // ---- The page pill: offer, progress, undo ---------------------------------------------------------

  let pillHost = null;
  let pillTimer = 0;
  // The offer shows once per page: closing it means no until a translate setting changes.
  let offerClosed = false;
  function hidePill() {
    clearTimeout(pillTimer);
    pillTimer = 0;
    remove(pillHost);
    pillHost = null;
    stats.pill = "";
  }
  function pill(state, from, to) {
    const had = !!pillHost;
    hidePill();
    if (!D.documentElement) return;
    stats.pill = state;
    const fromName = nameOf(from);
    const toName = nameOf(to) || "your language";
    const text = {
      offer: `This page is in ${fromName}.`,
      working: fromName ? `Translating from ${fromName}\u2026` : "Translating\u2026",
      done: fromName ? `Translated from ${fromName}.` : "Translated.",
      original: "Showing the original.",
      same: `This page is already in ${fromName || "your language"}.`,
      error: stats.error || "Couldn't translate this page.",
    }[state];
    const keys = {
      offer: [["go", `Translate to ${toName}`, true], ["never", `Never translate ${fromName}`]],
      working: [["stop", "Stop"]],
      done: [["orig", "Show original", true]],
      original: [["go", `Translate to ${toName}`, true]],
      same: [],
      error: [["go", "Try again"]],
    }[state];
    let r;
    [pillHost, r] = host("lens-learn-pill");
    port.fill(r, `<style>${CSS_BASE}
      .p{position:fixed;z-index:2147483646;right:14px;bottom:14px;max-width:calc(100vw - 28px);box-sizing:border-box;display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:6px 6px 6px 12px;border-radius:12px;
         background:#0b0b0e;color:#fafafa;border:1px solid rgba(255,255,255,.14);box-shadow:0 10px 28px rgba(0,0,0,.32);font:600 12px/16px "Segoe UI Variable Text","Segoe UI",Arial,system-ui,sans-serif;user-select:none}
      button.pr{background:#fafafa;color:#09090b;border-color:#fafafa}
      button.pr:hover,button.pr:focus-visible{background:#e4e4e7}
      .close{padding:0 8px;background:transparent;border-color:transparent;box-shadow:none}
      @media (prefers-color-scheme: light){.p{background:#fafafa;color:#09090b;border-color:rgba(9,9,11,.14);box-shadow:0 10px 28px rgba(0,0,0,.14)} button.pr{background:#09090b;color:#fafafa;border-color:#09090b} button.pr:hover,button.pr:focus-visible{background:#27272a}}
    </style><div class="p"><span role="status" aria-live="polite">${esc(text)}</span>${keys.map(([a, l, pr]) => `<button data-a="${a}"${pr ? ' class="pr"' : ""}>${esc(l)}</button>`).join("")}<button data-a="x" class="close" aria-label="Close this note">\u2715</button></div>`);
    const p = r.querySelector(".p");
    // The note slides in once; a change of state (Translating to Translated) swaps its words in place.
    if (!had && p.animate && !calm()) p.animate([{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], { duration: 240, easing: SPRING });
    p.addEventListener("mousedown", (e) => e.preventDefault());
    p.addEventListener("click", (e) => {
      if (!e.isTrusted) return;
      const b = e.target.closest && e.target.closest("button");
      if (!b) return;
      const a = natAttr.call(b, "data-a");
      if (state === "offer") offerClosed = true;
      if (a === "go") void translatePage(false);
      else if (a === "orig" || a === "stop") showOriginal();
      else if (a === "never") { port.push("learn_never", { lang: from }); hidePill(); }
      else hidePill();
    });
    // Notes that need nothing from you leave after a while, but not from under the pointer or the keyboard.
    if (state === "done" || state === "original" || state === "same") {
      const arm = () => {
        clearTimeout(pillTimer);
        pillTimer = setTimeout(() => {
          if (stats.pill !== state || !pillHost) return;
          if (p.matches(":hover") || p.matches(":focus-within")) return arm();
          hidePill();
        }, 9000);
      };
      arm();
    }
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
  let considerRun = 0;
  let looks = 0;
  async function consider() {
    if (!D.body) return;
    if (!S.on && S.translate === "off") return;
    const run = ++considerRun;
    if (!stats.pageLang) {
      const lang = await detectLang();
      if (run !== considerRun) return;
      stats.pageLang = lang;
      // A page that draws its words late says nothing yet: look twice more, then leave it.
      if (!lang && looks++ < 2) setTimeout(() => { if (!stats.pageLang) void consider(); }, 1500);
    }
    const to = toLang();
    const lang = stats.pageLang;
    const foreign = !!lang && lang !== to && !(S.neverLangs || []).includes(lang) && !L.skipped(location.hostname, S.skipSites);
    const offer = foreign && canTranslate() && stats.mode !== "page" && !!nameOf(lang);
    if (stats.pill === "offer" && !(offer && S.translate === "offer")) hidePill();
    if (offer) {
      if (S.translate === "always") return void translatePage(true);
      if (S.translate === "offer" && !offerClosed && !stats.pill) pill("offer", lang, to);
    }
    startWords();
  }
  let mo = null;
  let moTimer = 0;
  let gone = false;
  const fresh = new Set();
  const isOurs = (n) => n === style || (n.nodeType === 1 && n.tagName.startsWith("LENS-"));
  function watch() {
    if (mo || !W.MutationObserver || !D.documentElement) return;
    mo = new MutationObserver((list) => {
      let dropped = false;
      for (const m of list) {
        if (m.type === "characterData") {
          const o = ours.get(m.target);
          // Lens's own writes leave the text as Lens knows it. Anything else is the page rewriting
          // its text: forget what was there and look again shortly.
          if (o && getData(m.target) === o.now) continue;
          if (o) { forget(m.target); dropped = true; }
          fresh.add(m.target);
        } else {
          if (m.removedNodes.length) gone = true;
          for (const n of m.addedNodes) if ((n.nodeType === 1 || n.nodeType === 3) && !isOurs(n)) fresh.add(n);
        }
      }
      // The marks over text the page just rewrote come off at once, not when Lens looks again.
      if (dropped) paint();
      if ((!fresh.size && !gone) || moTimer) return;
      moTimer = setTimeout(() => {
        moTimer = 0;
        // Text the page took away: let go of it, so nothing Lens holds outlives the page's own DOM.
        if (gone) {
          gone = false;
          for (const n of [...ours.keys()]) if (!n.isConnected) forget(n);
        }
        const roots = [...fresh].filter((n) => n.isConnected);
        fresh.clear();
        if (stats.mode === "page" || !wordOn()) return void paint();
        // A page that drew its words late: now there is something to tell its language from.
        if (!stats.pageLang && roots.length) return void consider();
        if (stats.pageLang && stats.pageLang !== "en") return void paint();
        const nodes = new Set();
        for (const r of roots) {
          if (r.nodeType === 3) { if (r.parentElement && /\p{L}{2}/u.test(getData(r)) && allowed(r.parentElement, englishOnly)) nodes.add(r); }
          else for (const n of textNodes(r, 400, englishOnly)) nodes.add(n);
          if (nodes.size > 2000) break;
        }
        paint();
        swapWords([...nodes]);
      }, 700);
    });
    mo.observe(D.documentElement, { childList: true, subtree: true, characterData: true });
  }
  function unwatch() {
    if (mo) mo.disconnect();
    mo = null;
    clearTimeout(moTimer);
    moTimer = 0;
    fresh.clear();
  }
  const wordSig = (s) => [s.on, s.lang, s.level, s.density, String(s.skipSites || "")].join("|");
  const pageSig = (s) => [s.translate, s.to, s.engine, !!s.magic, String(s.neverLangs || ""), String(s.skipSites || "")].join("|");
  let started = false;
  function apply(next) {
    const before = S;
    S = Object.assign({}, OFF, next || {});
    WORDS = S.words && typeof S.words === "object" && S.words.words && Array.isArray(S.words.langs) ? S.words : null;
    const wordsChanged = wordSig(before) !== wordSig(S);
    const pageChanged = pageSig(before) !== pageSig(S);
    if (wordsChanged) {
      wordRun++;
      restore("word");
      counts = new Map();
      total = 0;
      lastStep = null;
      hideCard();
    } else {
      // A word marked known in another tab goes back to English here too.
      const had = new Set(before.known || []);
      const lang = L.base(S.lang);
      for (const k of S.known || []) if (!had.has(k) && String(k).startsWith(lang + ":")) unswapWord(String(k).slice(lang.length + 1));
      paint();
      if (cardFor && before.speak !== S.speak) reshowCard();
    }
    if (pageChanged) offerClosed = false;
    if (!S.on && S.translate === "off") {
      if (stats.pill === "offer") hidePill();
      if (stats.mode !== "page") unwatch();
      return;
    }
    if (S.on && S.speak !== false) hookVoices();
    // Only word swaps need to follow the page as it changes.
    if (S.on) watch();
    else if (stats.mode !== "page") unwatch();
    // Settings arrive often (any change in Settings reaches every tab): the page is looked at again
    // only when something about words or translating changed.
    if (started && !wordsChanged && !pageChanged) return;
    started = true;
    if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", () => void consider(), { once: true });
    else void consider();
  }
  port.listen((s) => apply(s));
  port.status(() => ({
    loaded: true,
    on: !!S.on,
    translate: S.translate,
    ...stats,
    total,
    held: ours.size,
    lines: sideHosts.length,
    waiting: pending.size,
    words: [...ours.values()].filter((o) => o.kind === "word").flatMap((o) => o.swaps.filter((s) => s.shown).map((s) => ({ en: s.en, tr: s.tr }))).slice(0, 200),
    highlight: !!(highlights && hl && hlGet("lens-learn") === hl),
  }));
  port.act((a) => {
    if (a === "translate") void translatePage(false);
    else if (a === "original") showOriginal();
    else if (a === "card") {
      // The parity check opens the first swapped word's card.
      for (const [node, o] of ours) if (o.kind === "word" && o.swaps.some((s) => s.shown)) return void showCard(node, o.swaps.find((s) => s.shown));
    }
  });
  apply(port.settings());
})();
