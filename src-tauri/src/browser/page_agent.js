// Lens Browser page agent. Injected into the main frame of every tab before page scripts run.
//
// Lens talks to it only through `webview.eval_with_callback("__lensAgent.run(<nonce>, <cmd>)")`:
// the page never gets Tauri IPC. Everything it returns is treated by Lens as untrusted data.
// Captured natives (click, value setters, fetch, JSON) are taken before page scripts can patch
// them, and `__lensAgent` is a frozen, non-configurable global.
//
// Lens acts only on what a person did: see "What only a person can do" below before adding a
// listener, or anything else that queues something for Lens.
(() => {
  "use strict";
  if (window.top !== window || window.__lensAgent) return;
  const W = window;
  const D = document;
  const JSONs = JSON.stringify.bind(JSON);
  const JSONp = JSON.parse.bind(JSON);
  const natClick = HTMLElement.prototype.click;
  const natFetch = W.fetch ? W.fetch.bind(W) : null;
  const inputSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
  const areaSetter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set;
  const selectSetter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set;
  const natCreate = Document.prototype.createElement;
  const natAppend = Node.prototype.appendChild;
  const textSetter = Object.getOwnPropertyDescriptor(Node.prototype, "textContent").set;
  const TEXT_CAP = 200000;
  const refs = new Map(); // ref number → element (rebuilt by each snapshot)
  const jobs = new Map(); // async jobs (captions) → result
  let muted = false;
  let menuHost = null;

  const clip = (s, n) => (s && s.length > n ? s.slice(0, n) : s || "");
  const clean = (s) => (s || "").replace(/\s+/g, " ").trim();

  // ---- What only a person can do ----
  // The right-click menu, Lens's shortcuts, Magic, Alt+click and the site buttons act on a real
  // press or key, heard through `hear`. Everything between that press and Lens (the queue, the menu,
  // the flyout) uses language syntax and the natives taken here, before the page loads, so it works
  // the same on every site. Two habits keep it so: lists grow with `put` and are walked by index,
  // and an object that a missing key is read from starts with `__proto__: null`.
  const apply = Reflect.apply;
  const define = Object.defineProperty;
  const hasOwn = Object.hasOwn;
  const later = W.setTimeout.bind(W);
  const notLater = W.clearTimeout.bind(W);
  const timeNow = Date.now;
  const { max, min } = Math;
  const method = (owner, name) => { const f = owner.prototype[name]; return (self, ...args) => apply(f, self, args); };
  const reader = (o, name) => {
    const get = Object.getOwnPropertyDescriptor(o, name).get;
    return (self) => { try { return apply(get, self, []); } catch (_) { return undefined; } };
  };
  const getter = (owner, name) => reader(owner.prototype, name);
  const put = (list, v) => { define(list, list.length, { __proto__: null, value: v, writable: true, enumerable: true, configurable: true }); };
  const each = (list, fn) => { for (let i = 0; i < list.length; i++) fn(list[i], i); };
  const listOf = (list, fn) => { const out = []; each(list, (v, i) => put(out, fn(v, i))); return out; };
  const joined = (list, sep) => { let out = ""; each(list, (v, i) => { out += (i ? sep : "") + v; }); return out; };
  const lower = method(String, "toLowerCase");
  const cutText = method(String, "slice");

  const on = method(EventTarget, "addEventListener");
  const off = method(EventTarget, "removeEventListener");
  /** Listens for what a person did: an event a script made never reaches `fn`. */
  const hear = (target, type, fn, opts) => on(target, type, (e) => { if (e.isTrusted) fn(e); }, opts);
  const prevent = method(Event, "preventDefault");
  const halt = method(Event, "stopPropagation");
  const haltAll = method(Event, "stopImmediatePropagation");
  const stopped = getter(Event, "defaultPrevented");
  const aim = getter(Event, "target");
  const when = getter(Event, "timeStamp");
  const keyName = getter(KeyboardEvent, "key");
  const keyHeld = { ctrl: getter(KeyboardEvent, "ctrlKey"), meta: getter(KeyboardEvent, "metaKey"), shift: getter(KeyboardEvent, "shiftKey"), alt: getter(KeyboardEvent, "altKey") };
  const mouse = { x: getter(MouseEvent, "clientX"), y: getter(MouseEvent, "clientY"), button: getter(MouseEvent, "button"), shift: getter(MouseEvent, "shiftKey"), alt: getter(MouseEvent, "altKey") };

  const dom = Object.freeze({
    fragment: method(Document, "createDocumentFragment"),
    element: method(Document, "createElement"),
    elementNS: method(Document, "createElementNS"),
    text: method(Document, "createTextNode"),
    append: method(Node, "appendChild"),
    first: getter(Node, "firstChild"),
    drop: method(Node, "removeChild"),
    attr: method(Element, "setAttribute"),
  });
  const natAttach = Element.prototype.attachShadow;
  const attach = (host) => apply(natAttach, host, [{ __proto__: null, mode: "closed" }]);
  const removeEl = method(Element, "remove");
  const unset = method(Element, "removeAttribute");
  const findIn = method(Element, "querySelector");
  const findAllIn = method(Element, "querySelectorAll"); // read it by index: its `length` is the page's
  const rootFind = method(DocumentFragment, "querySelector");
  const focusOn = method(HTMLElement, "focus");
  const inline = getter(HTMLElement, "style");
  const setProp = method(CSSStyleDeclaration, "setProperty");
  const css = (el, name, value) => setProp(inline(el), name, value);
  const docRoot = getter(Document, "documentElement");
  const docBody = getter(Document, "body");
  const inFocus = getter(Document, "activeElement");
  const widthOf = getter(HTMLElement, "offsetWidth");
  const heightOf = getter(HTMLElement, "offsetHeight");
  const animate = method(Element, "animate");
  const styleNow = W.getComputedStyle.bind(W);
  const boxOf = method(Element, "getBoundingClientRect");
  const boxX = getter(DOMRectReadOnly, "x"), boxY = getter(DOMRectReadOnly, "y"), boxW = getter(DOMRectReadOnly, "width"), boxH = getter(DOMRectReadOnly, "height");
  // The engine's own word on whether an element is on screen with nothing over it.
  const Watcher = W.IntersectionObserver;
  const watch = method(Watcher, "observe");
  const unwatch = method(Watcher, "disconnect");
  const isShown = getter(IntersectionObserverEntry, "isVisible");
  const viewWidth = reader(W, "innerWidth");
  const viewHeight = reader(W, "innerHeight");
  // The names of Lens's own elements, taken here so a page can't give them a class of its own.
  for (const name of ["lens-menu", "lens-magic", "lens-site-bar", "lens-yt-orb", "lens-yt-menu", "lens-learn-card", "lens-learn-pill", "lens-learn-line"]) {
    try { customElements.define(name, Object.freeze(class extends HTMLElement { static disabledFeatures = ["internals"]; })); } catch (_) { /* a document without them */ }
  }

  // What waits for Lens to collect it: choices in the menu, shortcuts, Magic, the site buttons.
  // Each is kept as finished text, the newest 20.
  const waiting = { __proto__: null };
  let waitFrom = 0;
  let waitTo = 0;
  function tell(ev) {
    const text = JSONs({ __proto__: null, selection: "", linkUrl: "", imageUrl: "", hasVideo: false, isYouTube: false, url: location.href, title: D.title, videoTime: null, at: timeNow(), ...ev });
    waiting[waitTo++] = text;
    if (waitTo - waitFrom > 20) delete waiting[waitFrom++];
  }
  function collect() {
    let out = "";
    for (; waitFrom < waitTo; waitFrom++) {
      out += (out && ",") + waiting[waitFrom];
      delete waiting[waitFrom];
    }
    return `[${out}]`;
  }

  // ---- Lens's own markup, built node by node ----
  // Pages that ask for Trusted Types (YouTube, Gmail and other Google sites) refuse a string given
  // to innerHTML, also inside a closed shadow root: the right-click menu, Magic and the site
  // buttons threw there and never showed. So Lens's templates are read by this small parser
  // and built with createElement and text nodes, which no page policy stops. It reads what
  // Lens writes (tags, quoted attributes, the entities esc() makes, <style> as plain text,
  // inline SVG) and refuses anything that could run script. The site buttons and language
  // learning get it through their ports.
  /*LENS_DOM_START*/
  const lensDom = (() => {
    const SVG_NS = "http://www.w3.org/2000/svg";
    const VOID = /^(?:area|br|col|hr|img|input|source|track|wbr)$/;
    const NEVER = /^(?:script|iframe|object|embed|frame|base|meta|link|animate|animatemotion|animatetransform|set|handler|foreignobject)$/;
    // Attributes that take a URL: never a javascript:, vbscript: or data: one (data: images are fine) (whitespace and
    // control characters are ignored first, as the browser does).
    const URL_ATTR = /^(?:href|xlink:href|src|action|formaction|data|poster|background|ping)$/i;
    const BAD_URL = /^(?:javascript:|vbscript:|data:(?!image\/))/i;
    const NAMED = { __proto__: null, amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
    const NUMBER = /^#(x?)([0-9a-f]+)$/i;
    const ENTITY = /&(#x[0-9a-f]{1,6}|#[0-9]{1,7}|[a-z]{2,6});/gi;
    const match = method(RegExp, "exec");
    const find = method(String, "indexOf");
    const cut = method(String, "slice");
    const tidy = method(String, "trim");
    const low = method(String, "toLowerCase");
    const toInt = parseInt;
    const fromCode = String.fromCodePoint;
    const entity = (all, e) => {
      const n = match(NUMBER, e);
      if (!n) return NAMED[low(e)] || all;
      const code = toInt(n[2], n[1] ? 16 : 10);
      return code > 0 && code <= 0x10ffff ? fromCode(code) : all;
    };
    const decode = (t) => {
      let out = "";
      let from = 0;
      ENTITY.lastIndex = 0;
      for (let m = match(ENTITY, t); m; m = match(ENTITY, t)) {
        out += cut(t, from, m.index) + entity(m[0], m[1]);
        from = m.index + m[0].length;
      }
      return out + cut(t, from);
    };
    const bare = (t) => { let out = ""; for (let i = 0; i < t.length; i++) if (t[i] > " ") out += t[i]; return out; };
    const ATTR = /\s*([^\s"'<>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/y;
    /** The nodes `html` describes, as a fragment of `doc`. */
    function build(doc, html) {
      const s = `${html}`;
      const frag = dom.fragment(doc);
      // Open elements, by depth: [node, tag name, inside an <svg>].
      const open = { __proto__: null, 0: [frag, "", false] };
      let depth = 0;
      const text = (t) => { if (t) dom.append(open[depth][0], dom.text(doc, t)); };
      let i = 0;
      while (i < s.length) {
        const lt = find(s, "<", i);
        if (lt < 0) { text(decode(cut(s, i))); break; }
        text(decode(cut(s, i, lt)));
        if (cut(s, lt, lt + 4) === "<!--") { const end = find(s, "-->", lt + 4); i = end < 0 ? s.length : end + 3; continue; }
        if (s[lt + 1] === "/") {
          const gt = find(s, ">", lt);
          const name = low(tidy(cut(s, lt + 2, gt < 0 ? s.length : gt)));
          for (let k = depth; k > 0; k--) if (open[k][1] === name) { depth = k - 1; break; }
          i = gt < 0 ? s.length : gt + 1;
          continue;
        }
        const m = match(/^[a-zA-Z][a-zA-Z0-9-]*/, cut(s, lt + 1, lt + 65));
        if (!m) { text("<"); i = lt + 1; continue; }
        const raw = m[0];
        const name = low(raw);
        if (match(NEVER, name)) throw new Error("Lens markup can't hold <" + name + ">");
        const svg = name === "svg" || open[depth][2];
        const el = svg ? dom.elementNS(doc, SVG_NS, raw) : dom.element(doc, name);
        let at = lt + 1 + raw.length;
        for (;;) {
          ATTR.lastIndex = at;
          const a = match(ATTR, s);
          if (!a || !a[1]) break;
          at = ATTR.lastIndex;
          const key = svg ? a[1] : low(a[1]);
          // Never an event handler or an inline frame's document.
          if (match(/^on/i, key) || low(key) === "srcdoc") continue;
          const value = decode(a[2] != null ? a[2] : a[3] != null ? a[3] : a[4] != null ? a[4] : "");
          if (match(URL_ATTR, key) && match(BAD_URL, bare(value))) continue;
          dom.attr(el, key, value);
        }
        const gt = find(s, ">", at);
        const selfClosed = gt > 0 && s[gt - 1] === "/";
        i = gt < 0 ? s.length : gt + 1;
        dom.append(open[depth][0], el);
        if (name === "style" && !svg) {
          // A style sheet is plain text up to its end tag (CSS is full of > and &).
          const end = find(low(s), "</style", i);
          const css = cut(s, i, end < 0 ? s.length : end);
          if (css) dom.append(el, dom.text(doc, css));
          const close = end < 0 ? -1 : find(s, ">", end);
          i = close < 0 ? s.length : close + 1;
          continue;
        }
        if (!selfClosed && !(match(VOID, name) && !svg)) open[++depth] = [el, name, svg];
      }
      return frag;
    }
    /** Replaces what is inside `target` (an element or a shadow root) with `html`. */
    function fill(target, html) {
      const made = build(D, html);
      for (let c = dom.first(target); c; c = dom.first(target)) dom.drop(target, c);
      dom.append(target, made);
    }
    return { build, fill };
  })();
  /*LENS_DOM_END*/

  // ---- Console for agents (lens_browser_console, docs/plans/browser-build-loop-tools.md) ----
  // The page's last 200 console lines and uncaught errors since it loaded, each cut to 1,000
  // characters. They stay in the page until an agent asks; nothing is sent anywhere. Values are
  // shown shallowly (10 keys or items, one level), so logging a big object costs next to nothing.
  const DOC_ID = Math.random().toString(36).slice(2, 10);
  const CON_MAX = 200;
  const CON_TEXT = 1000;
  const conLines = [];
  let conDropped = 0;
  let conBusy = false;
  const perfNow = W.performance && W.performance.now ? W.performance.now.bind(W.performance) : () => 0;
  const conShort = (v, depth) => {
    if (v === null) return "null";
    const t = typeof v;
    if (t === "string") return clip(v, CON_TEXT);
    if (t === "function") return `function ${v.name || "anonymous"}`;
    if (t !== "object") return String(v);
    if (v instanceof Error) {
      const stack = typeof v.stack === "string" ? v.stack.split("\n").slice(1, 6).join("\n") : "";
      return `${v.name || "Error"}: ${v.message || ""}${stack ? "\n" + stack : ""}`;
    }
    if (W.Element && v instanceof W.Element) return `<${v.tagName.toLowerCase()}${v.id ? "#" + v.id : ""}>`;
    // Typed arrays, Maps, Sets by size; at most 10 own data keys; getters and Proxy get traps never run.
    if (ArrayBuffer.isView(v)) return `${conTag(v)}(${v.length ?? v.byteLength})`;
    if (v instanceof ArrayBuffer) return `ArrayBuffer(${v.byteLength})`;
    if (v instanceof Map || v instanceof Set) return `${v instanceof Map ? "Map" : "Set"}(${v.size})`;
    const out = [];
    let more = false;
    if (Array.isArray(v)) {
      const d = conDesc(v, "length");
      const len = d && typeof d.value === "number" ? d.value : 0;
      if (depth > 0) return `Array(${len})`;
      for (let i = 0; i < Math.min(len, 10); i++) out.push(conVal(conDesc(v, String(i))));
      return `[${out.join(", ")}${len > 10 ? ", …" : ""}]`;
    }
    if (depth > 0) return "{…}";
    try {
      for (const k in v) {
        if (out.length >= 10) { more = true; break; }
        const d = conDesc(v, k);
        if (d !== undefined) out.push(`${k}: ${conVal(d)}`); // undefined: inherited
      }
    } catch (_) { more = true; }
    if (more) out.push("…");
    return `{${out.join(", ")}}`;
  };
  // An own property's descriptor (null when a Proxy trap throws), shown without running a getter.
  const conDesc = (v, k) => { try { return Object.getOwnPropertyDescriptor(v, k); } catch (_) { return null; } };
  const conVal = (d) => { try { return d === null ? "(unreadable)" : !d ? "undefined" : "value" in d ? conShort(d.value, 1) : "(getter)"; } catch (_) { return "(unreadable)"; } };
  const conTag = (v) => { try { return Object.prototype.toString.call(v).slice(8, -1); } catch (_) { return "TypedArray"; } };
  const conPush = (level, text, source) => {
    if (conBusy) return;
    conBusy = true;
    try {
      conLines.push({ level, text: clip(String(text), CON_TEXT), at: Math.round(perfNow()) / 1000, source: clip(source || "", 300) });
      if (conLines.length > CON_MAX) { conLines.shift(); conDropped++; }
    } catch (_) { /* a value that throws when read is left out */ } finally { conBusy = false; }
  };
  const conArgs = (args) => { try { return args.map((a) => conShort(a, 0)).join(" "); } catch (_) { return "(a value Lens couldn't read)"; } };
  if (W.console) {
    for (const level of ["log", "info", "warn", "error", "debug"]) {
      const orig = W.console[level];
      if (typeof orig !== "function") continue;
      try {
        W.console[level] = function (...args) {
          if (!conBusy) {
            let text = "";
            conBusy = true;
            try { text = conArgs(args); } finally { conBusy = false; }
            conPush(level, text, "");
          }
          return orig.apply(this, args);
        };
      } catch (_) { /* a locked console stays as it is */ }
    }
  }
  W.addEventListener("error", (e) => {
    const el = e.target;
    if (el && el !== W && el.tagName) {
      conPush("error", `Failed to load ${el.tagName.toLowerCase()} ${clip(String(el.currentSrc || el.src || el.href || ""), 500)}`, "resource");
    } else {
      const where = e.filename ? `${e.filename}:${e.lineno || 0}:${e.colno || 0}` : "";
      conPush("error", `Uncaught ${e.error ? conArgs([e.error]) : e.message || "error"}`, where);
    }
  }, true);
  W.addEventListener("unhandledrejection", (e) => conPush("error", `Uncaught (in promise) ${conArgs([e.reason])}`, ""), true);
  // The newest `limit` lines (all, or errors only) and which document this is.
  const conRead = (c) => {
    const n = Math.max(0, Math.min(CON_MAX, Math.floor(Number(c.limit)) || 50));
    const list = c.errors ? conLines.filter((l) => l.level === "error") : conLines;
    return { doc: DOC_ID, url: location.href, ready: D.readyState, total: conLines.length, dropped: conDropped, lines: n ? list.slice(-n) : [] };
  };
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== "hidden" && cs.display !== "none" && Number(cs.opacity) > 0.05;
  };
  const labelOf = (el) => {
    if (el.labels && el.labels.length) return clean(el.labels[0].textContent);
    const by = el.getAttribute("aria-labelledby");
    if (by) return clean(by.split(/\s+/).map((id) => (D.getElementById(id) || {}).textContent || "").join(" "));
    return clean(el.getAttribute("aria-label") || el.getAttribute("placeholder") || el.getAttribute("title") || "");
  };
  const isCaptcha = (el) => {
    const s = `${el.id} ${el.className} ${el.getAttribute("name") || ""} ${el.src || ""}`.toLowerCase();
    return /captcha|recaptcha|hcaptcha|turnstile|cf-chl/.test(s);
  };
  const formFlags = (form) => {
    if (!form) return { pw: false, card: false };
    const pw = !!form.querySelector('input[type="password"]');
    const card = !!form.querySelector('input[autocomplete^="cc-"],input[name*="card" i],input[name*="cvc" i],input[name*="cvv" i]') ||
      /stripe|braintree|adyen|checkout|payment|paypal/i.test(form.getAttribute("action") || "");
    return { pw, card };
  };
  const pageHasPassword = () => [...D.querySelectorAll('input[type="password"]')].some(visible);
  const captchaOnPage = () => [...D.querySelectorAll("iframe,div")].slice(0, 400).some((e) => isCaptcha(e) && visible(e));

  function targetOf(el) {
    const form = el.form || el.closest("form");
    const f = formFlags(form);
    return {
      tag: el.tagName.toLowerCase(),
      role: el.getAttribute("role") || "",
      inputType: (el.getAttribute("type") || "").toLowerCase(),
      name: clip(el.getAttribute("name") || el.id || "", 80),
      label: clip(labelOf(el), 160),
      text: clip(clean(el.innerText || el.value || ""), 160),
      autocomplete: (el.getAttribute("autocomplete") || "").toLowerCase(),
      href: el.href ? String(el.href).slice(0, 2048) : "",
      inForm: !!form,
      formHasPassword: f.pw,
      formHasCard: f.card,
      isCaptcha: isCaptcha(el) || (!!form && [...form.querySelectorAll("iframe")].some(isCaptcha)),
    };
  }

  // ---- Readable text (a small readability: main/article, minus nav, ads and boilerplate) ----
  function readable() {
    const root = D.querySelector("article, main, [role=main]") || D.body;
    if (!root) return "";
    const skip = /^(nav|header|footer|aside|script|style|noscript|svg|form|button|iframe)$/i;
    const out = [];
    const walk = (n) => {
      if (out.join("").length > TEXT_CAP) return;
      if (n.nodeType === 3) {
        const t = n.textContent.replace(/\s+/g, " ");
        if (t.trim()) out.push(t);
        return;
      }
      if (n.nodeType !== 1 || skip.test(n.tagName)) return;
      const cls = `${n.className}`.toLowerCase();
      if (/\b(ad|ads|advert|cookie|banner|promo|newsletter|share|social|related)\b/.test(cls)) return;
      const tag = n.tagName;
      if (/^H[1-6]$/.test(tag)) out.push(`\n\n${"#".repeat(Number(tag[1]))} `);
      else if (tag === "LI") out.push("\n- ");
      else if (/^(P|DIV|SECTION|BR|TR|BLOCKQUOTE|PRE)$/.test(tag)) out.push("\n");
      if (tag === "A" && n.href && /^https?:/.test(n.href)) {
        const t = clean(n.textContent);
        if (t) { out.push(`[${t}](${n.href})`); return; }
      }
      for (const c of n.childNodes) walk(c);
    };
    walk(root);
    return clip(out.join("").replace(/\n{3,}/g, "\n\n").trim(), TEXT_CAP);
  }

  // Lines that mention money, fees or irreversibility — shown on the approval card.
  function notes() {
    const text = (D.body && D.body.innerText) || "";
    const lines = text.split(/\n+/).map(clean).filter((l) => l.length > 6 && l.length < 220);
    const hits = lines.filter((l) => /(\$|€|£)\s?\d|\bfee\b|no[- ]show|non[- ]refundable|cannot be undone|charged|cancellation/i.test(l));
    return [...new Set(hits)].slice(0, 6);
  }

  function snapshot() {
    refs.clear();
    const sel = 'a[href],button,input,select,textarea,[role=button],[role=link],[role=checkbox],[role=tab],[contenteditable="true"],summary';
    const els = [...D.querySelectorAll(sel)].filter(visible).slice(0, 250);
    const elements = els.map((el, i) => {
      refs.set(i + 1, el);
      const r = el.getBoundingClientRect();
      return { ref: i + 1, ...targetOf(el), rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] };
    });
    return {
      url: location.href,
      title: D.title,
      lang: D.documentElement.lang || "",
      text: readable(),
      elements,
      notes: notes(),
      hasPasswordField: pageHasPassword(),
      captcha: captchaOnPage(),
      scrollY: W.scrollY,
    };
  }

  // ---- Compact snapshot: the page as a short outline for agents (docs/AGENT_CLI.md) ----
  // Document order, accessibility-tree style: headings, short text lines and the interactive
  // elements as "[n] role "name"" with the same numbers `act` and `describe` use. Repeated
  // lines are dropped, every line is capped, and the whole outline stops at `max` characters.
  function compact(max) {
    refs.clear();
    const cap = Math.max(800, Math.min(Number(max) || 6000, 40000));
    const SEL = 'a[href],button,input,select,textarea,[role=button],[role=link],[role=checkbox],[role=tab],[role=switch],[role=menuitem],[contenteditable="true"],summary';
    const skip = /^(script|style|noscript|svg|template|iframe|canvas|head)$/i;
    const lines = [];
    const seen = new Set();
    let used = 0;
    let n = 0;
    let full = false;
    const push = (line) => {
      const l = line.length > 200 ? line.slice(0, 199) + "…" : line;
      if (!l.trim() || seen.has(l)) return;
      if (used + l.length + 1 > cap) { full = true; return; }
      seen.add(l);
      lines.push(l);
      used += l.length + 1;
    };
    const short = (href) => {
      try { const u = new URL(href); return u.origin === location.origin ? (u.pathname + u.search).slice(0, 80) : (u.host + u.pathname).slice(0, 80); } catch { return ""; }
    };
    const roleOf = (el) => {
      const r = el.getAttribute("role");
      if (r) return r;
      const t = el.tagName;
      if (t === "A") return "link";
      if (t === "BUTTON" || t === "SUMMARY") return "button";
      if (t === "SELECT") return "select";
      if (t === "TEXTAREA") return "textbox";
      if (el.isContentEditable) return "textbox";
      const ty = (el.getAttribute("type") || "text").toLowerCase();
      if (ty === "checkbox" || ty === "radio") return ty;
      if (ty === "submit" || ty === "button" || ty === "reset" || ty === "image") return "button";
      if (ty === "password") return "password";
      if (ty === "hidden") return "";
      return "textbox";
    };
    // A label's own words, without the text of the control inside it (a select's options).
    const nameOf = (el) => {
      const lab = el.labels && el.labels[0];
      if (lab) {
        const own = [...lab.childNodes].filter((c) => c.nodeType === 3 || !(c.matches && c.matches("select,input,textarea,button"))).map((c) => c.textContent).join(" ");
        if (clean(own)) return own;
      }
      return labelOf(el) || (el.tagName === "SELECT" ? "" : el.innerText || el.value) || el.getAttribute("name") || "";
    };
    const element = (el, quiet) => {
      const role = roleOf(el);
      if (!role || n >= 250) return;
      n += 1;
      refs.set(n, el);
      const name = clip(clean(nameOf(el)), 80);
      let extra = "";
      if (role === "link" && el.href) extra = ` → ${short(el.href)}`;
      else if (role === "checkbox" || role === "radio") extra = el.checked ? " [x]" : " [ ]";
      else if (role === "select") extra = ` = ${clip(clean(el.options[el.selectedIndex]?.text || ""), 40)} (${el.options.length} options)`;
      else if (role === "password") extra = " (Lens never types here)";
      else if (role === "textbox" && el.value) extra = ` = "${clip(clean(el.value), 40)}"`;
      if (el.disabled) extra += " (disabled)";
      if (isCaptcha(el)) extra += " (CAPTCHA: left to you)";
      const line = `[${n}] ${role} "${name}"${extra}`;
      if (quiet) return `[${n}] ${name || role}`;
      push(line);
    };
    // Navigation bars and footers: their links on one line ("nav: [1] Home · [2] News …").
    const landmark = (node, label) => {
      const parts = [];
      for (const el of node.querySelectorAll(SEL)) if (visible(el)) { const p = element(el, true); if (p) parts.push(p); }
      if (!parts.length) return;
      const line = `${label}: ${parts.join(" · ")}`;
      const l = line.length > 600 ? line.slice(0, 599) + "…" : line;
      if (used + l.length + 1 > cap) { full = true; return; }
      lines.push(l);
      used += l.length + 1;
    };
    const walk = (node) => {
      if (full) return;
      if (node.nodeType === 3) {
        const t = clean(node.textContent);
        if (t.length > 1) push(t);
        return;
      }
      if (node.nodeType !== 1 || skip.test(node.tagName)) return;
      if (node === menuHost) return;
      if (!visible(node) && node.tagName !== "BODY") return;
      if (node.matches(SEL)) { element(node); return; }
      if (/^(NAV|FOOTER)$/.test(node.tagName) || node.getAttribute("role") === "navigation") { landmark(node, node.tagName === "FOOTER" ? "footer" : "nav"); const t = [...node.querySelectorAll("p")].map((p) => clean(p.innerText)).filter(Boolean).join(" "); if (t) push(t); return; }
      // A label's words become the control's name; don't repeat them as text.
      if (node.tagName === "LABEL" && node.querySelector("input,select,textarea")) { for (const el of node.querySelectorAll(SEL)) if (visible(el)) element(el); return; }
      const h = /^H([1-6])$/.exec(node.tagName);
      if (h) { push(`${"#".repeat(Number(h[1]))} ${clean(node.innerText)}`); return; }
      for (const c of node.childNodes) walk(c);
    };
    push(`# ${clean(D.title) || location.host}`);
    push(`url: ${location.href.slice(0, 200)}`);
    if (D.body) walk(D.body);
    const nts = notes();
    if (nts.length) push(`notes: ${nts.join(" | ")}`);
    if (pageHasPassword()) push("This page has a password field: signing in is left to you.");
    if (full) lines.push(`… (outline cut at ${cap} characters; ${n} elements numbered)`);
    return { url: location.href, title: D.title, text: lines.join("\n"), elements: n, truncated: full };
  }

  // Everything the "Needs your OK" card shows about one element.
  function describe(ref) {
    const el = refs.get(ref);
    if (!el || !el.isConnected) return { ok: false, msg: "That element is gone; take a fresh look at the page." };
    el.scrollIntoView({ block: "center", inline: "nearest" });
    const r = el.getBoundingClientRect();
    const form = el.form || el.closest("form");
    const fields = form
      ? [...form.querySelectorAll("input,select,textarea")].filter((f) => f.type !== "hidden" && visible(f)).slice(0, 12).map((f) => {
          const secret = f.type === "password" || /^cc-|one-time-code/.test(f.autocomplete || "");
          return { label: clip(labelOf(f) || f.name || f.type, 60), value: secret ? "••••" : clip(f.type === "checkbox" ? (f.checked ? "yes" : "no") : f.value, 80) };
        })
      : [];
    const cs = getComputedStyle(el);
    return {
      ok: true,
      target: targetOf(el),
      rect: [r.left, r.top, r.width, r.height],
      dpr: W.devicePixelRatio || 1,
      look: { bg: cs.backgroundColor, fg: cs.color, radius: cs.borderRadius, font: cs.fontFamily, weight: cs.fontWeight },
      context: clip(clean((el.closest("section,form,article,div") || el).innerText), 400),
      fields,
      notes: notes(),
      host: location.host,
      title: D.title,
      at: Date.now(),
    };
  }

  function act(cmd) {
    const el = cmd.ref ? refs.get(cmd.ref) : null;
    if (cmd.ref && (!el || !el.isConnected)) return { ok: false, msg: "That element is gone; take a fresh look at the page." };
    switch (cmd.do) {
      case "scroll":
        if (el) el.scrollIntoView({ block: "center" });
        else W.scrollBy({ top: Number(cmd.dy) || 600, behavior: "smooth" });
        return { ok: true, msg: "Scrolled." };
      case "click":
      case "submit":
        el.scrollIntoView({ block: "center" });
        el.focus && el.focus();
        natClick.call(el);
        return { ok: true, msg: `Clicked “${clip(clean(el.innerText || el.value || labelOf(el)), 60)}”.` };
      case "type": {
        if (el.type === "password") return { ok: false, msg: "Lens never types passwords." };
        const v = String(cmd.text ?? "");
        el.focus && el.focus();
        if (el.isContentEditable) el.textContent = v;
        else (el.tagName === "TEXTAREA" ? areaSetter : inputSetter).call(el, v);
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
        return { ok: true, msg: `Typed into “${clip(labelOf(el) || el.name, 40)}”.` };
      }
      case "select": {
        selectSetter.call(el, String(cmd.value ?? ""));
        el.dispatchEvent(new Event("change", { bubbles: true }));
        return { ok: true, msg: "Picked an option." };
      }
      default:
        return { ok: false, msg: "Unknown action." };
    }
  }

  // ---- YouTube captions: the caption tracks the player itself loads (captions only) ----
  // Since 2025 YouTube answers a caption track's own address with an empty page unless it carries
  // the player's proof-of-origin token (`pot`, marked by `exp=xpe` in the address). The token is
  // tied to the video, not the track, and the player only asks for it when captions show. So Lens
  // keeps the last token per video from the player's own caption requests (read from the page's
  // resource timings, never from YouTube's code), and when there is none yet it turns captions on
  // for a moment, hidden, and puts them back exactly as they were (the same way tools like
  // yt-dlp and youtube-transcript-api learned to follow the player's own requests).
  const YT_PAGE = /(^|\.)youtube\.com$/.test(location.hostname);
  const POT_KEYS = ["pot", "potc", "c", "cver"];
  const pots = new Map(); // video id → { pot, potc, c, cver } from the player's last caption request
  function notePot(name) {
    if (typeof name !== "string" || name.indexOf("/api/timedtext") < 0 || name.indexOf("pot=") < 0) return;
    try {
      const u = new URL(name);
      const v = u.searchParams.get("v");
      if (!v || !u.searchParams.get("pot")) return;
      const t = {};
      for (const k of POT_KEYS) { const x = u.searchParams.get(k); if (x) t[k] = x; }
      pots.delete(v);
      pots.set(v, t);
      if (pots.size > 20) pots.delete(pots.keys().next().value);
    } catch (_) { /* not an address */ }
  }
  if (YT_PAGE && typeof PerformanceObserver === "function") {
    try { new PerformanceObserver((l) => { for (const e of l.getEntries()) notePot(e.name); }).observe({ type: "resource", buffered: true }); } catch (_) { /* no timings: the hidden turn-on below still works */ }
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // Shorts play in their own player (the watch page's is absent or holds an older video).
  function ytPlayer() {
    if (/^\/shorts\//.test(location.pathname)) return D.querySelector("ytd-reel-video-renderer[is-active] .html5-video-player") || D.getElementById("shorts-player");
    return D.getElementById("movie_player");
  }
  /** The video the address names (watch ?v= or /shorts/<id>). */
  function ytAddressId() {
    try { return new URL(location.href).searchParams.get("v") || (/^\/shorts\/([\w-]+)/.exec(location.pathname) || [])[1] || ""; } catch (_) { return ""; }
  }
  function captionTracks() {
    let pr = null;
    try {
      const p = ytPlayer();
      pr = (p && p.getPlayerResponse && p.getPlayerResponse()) || W.ytInitialPlayerResponse || null;
    } catch (_) { pr = W.ytInitialPlayerResponse || null; }
    const list = pr && pr.captions && pr.captions.playerCaptionsTracklistRenderer && pr.captions.playerCaptionsTracklistRenderer.captionTracks;
    const vid = pr && pr.videoDetails ? { id: pr.videoDetails.videoId, title: pr.videoDetails.title, author: pr.videoDetails.author, seconds: Number(pr.videoDetails.lengthSeconds) || 0 } : null;
    const audio = pr && pr.captions && pr.captions.playerCaptionsTracklistRenderer && pr.captions.playerCaptionsTracklistRenderer.audioTracks;
    const def = audio && audio[0] && typeof audio[0].defaultCaptionTrackIndex === "number" ? audio[0].defaultCaptionTrackIndex : -1;
    return {
      video: vid,
      def,
      tracks: (list || []).map((t) => ({ baseUrl: t.baseUrl, lang: t.languageCode, name: (t.name && (t.name.simpleText || (t.name.runs || []).map((r) => r.text).join(""))) || t.languageCode, auto: t.kind === "asr" })),
    };
  }
  /** Waits for the player's caption request for `id` to show up in the timings. */
  async function waitPot(id, ms) {
    for (let t = 0; t < ms; t += 100) {
      if (pots.has(id)) return pots.get(id);
      await sleep(100);
    }
    return pots.get(id) || null;
  }
  /** The token for `id`: one already seen, or one the player fetches while captions are briefly on
   * (hidden). Captions, and YouTube's remembered "captions on" choice, end as they started. */
  async function potFor(id) {
    if (pots.has(id)) return pots.get(id);
    const p = ytPlayer();
    if (!p || typeof p.toggleSubtitles !== "function") return null;
    let on = false;
    try { const t = p.getOption && p.getOption("captions", "track"); on = !!(t && t.languageCode); } catch (_) { on = false; }
    const keep = ["yt-player-caption-persistence", "yt-player-sticky-caption"].map((k) => { try { return [k, W.localStorage.getItem(k)]; } catch (_) { return [k, undefined]; } });
    const hide = natCreate.call(D, "style");
    textSetter.call(hide, ".ytp-caption-window-container{visibility:hidden!important}");
    try { natAppend.call(D.head || D.documentElement, hide); } catch (_) { /* no head yet */ }
    let got = null;
    try {
      p.toggleSubtitles();
      if (on) { await sleep(150); p.toggleSubtitles(); }
      got = await waitPot(id, 4000);
    } catch (_) { got = null; }
    try {
      const t = p.getOption && p.getOption("captions", "track");
      if (!!(t && t.languageCode) !== on) p.toggleSubtitles();
    } catch (_) { /* the player went away */ }
    for (const [k, v] of keep) {
      try { if (v === null) W.localStorage.removeItem(k); else if (v !== undefined) W.localStorage.setItem(k, v); } catch (_) { /* storage off */ }
    }
    setTimeout(() => { try { hide.remove(); } catch (_) { /* gone */ } }, 400);
    return got;
  }
  async function fetchTrack(pick, pot) {
    const url = new URL(pick.baseUrl, location.href);
    if (!/(^|\.)youtube\.com$/.test(url.hostname) || url.pathname !== "/api/timedtext") throw new Error("bad_track");
    if (pot) for (const k of POT_KEYS) if (pot[k]) url.searchParams.set(k, pot[k]);
    url.searchParams.set("fmt", "json3");
    const r = await natFetch(url.toString(), { credentials: "same-origin" });
    return r.ok ? r.text() : "";
  }
  function startCaptions(job, lang) {
    const { video, tracks, def } = captionTracks();
    if (!YT_PAGE) { jobs.set(job, { done: true, error: "not_youtube" }); return; }
    // The page moved on (YouTube changes videos without loading) but the player hasn't yet.
    const here = ytAddressId();
    if (here && video && video.id && video.id !== here) { jobs.set(job, { done: true, error: "captions_blocked", video }); return; }
    if (!tracks.length) { jobs.set(job, { done: true, error: "no_captions", video }); return; }
    const base = (l) => String(l || "").toLowerCase().split("-")[0];
    const want = base(lang);
    // Your language (written by people first), then the video's own default track, then English.
    const pick = tracks.find((t) => t.lang === lang && !t.auto) || tracks.find((t) => base(t.lang) === want && !t.auto) || tracks.find((t) => base(t.lang) === want)
      || tracks[def] || tracks.find((t) => base(t.lang) === "en" && !t.auto) || tracks.find((t) => !t.auto) || tracks[0];
    const done = (body) => jobs.set(job, body && body.trim()
      ? { done: true, video, track: { lang: pick.lang, name: pick.name, auto: pick.auto }, tracks: tracks.map(({ baseUrl, ...t }) => t), body: clip(body, 2000000) }
      : { done: true, error: "captions_blocked", video });
    jobs.set(job, { done: false });
    const id = video && video.id;
    (async () => {
      // Old-style tracks (no `exp=xpe`) still answer directly; the rest need the player's token.
      let body = "";
      const needsPot = /[?&]exp=xpe(&|$)/.test(pick.baseUrl || "");
      if (!needsPot || (id && pots.has(id))) body = await fetchTrack(pick, id ? pots.get(id) : null);
      if (!body.trim() && id) {
        // During an ad the player shows the ad's captions, not this video's: try once it ends.
        const p = ytPlayer();
        if (p && p.classList && p.classList.contains("ad-showing")) { jobs.set(job, { done: true, error: "ad_playing", video }); return; }
        pots.delete(id); // a stale token reads as empty too
        const pot = await potFor(id);
        if (pot) body = await fetchTrack(pick, pot);
      }
      done(body);
    })().catch((e) => jobs.set(job, { done: true, error: String((e && e.message) || e) }));
  }

  // ---- Unsaved work: edited fields or chosen files keep the tab awake ----
  let dirty = false;
  addEventListener("input", (e) => { const t = e.target; if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || (t && t.isContentEditable)) dirty = true; }, true);
  addEventListener("submit", () => { dirty = false; }, true);
  const busy = () => dirty || [...D.querySelectorAll('input[type="file"]')].some((f) => f.files && f.files.length > 0);

  // ---- Lens shortcuts while the page has focus (only Lens's own combos) ----
  const LENS_KEYS = {
    "ctrl+l": 1, "ctrl+t": 1, "ctrl+w": 1, "ctrl+shift+t": 1,
    "ctrl+tab": 1, "ctrl+shift+tab": 1, "ctrl+=": 1, "ctrl++": 1, "ctrl+shift++": 1, "ctrl+-": 1, "ctrl+0": 1,
    "ctrl+pageup": 1, "ctrl+pagedown": 1, "ctrl+shift+delete": 1,
    "ctrl+n": 1, "ctrl+shift+w": 1, "ctrl+shift+r": 1, "ctrl+shift+i": 1, "ctrl+shift+j": 1,
    "ctrl+1": 1, "ctrl+2": 1, "ctrl+3": 1, "ctrl+4": 1, "ctrl+5": 1, "ctrl+6": 1, "ctrl+7": 1, "ctrl+8": 1, "ctrl+9": 1,
  };
  // The page's first, as in Chrome (keys.rs, PAGE_FIRST_COMBOS): Ctrl+K adds a link in Docs and
  // searches in Slack. Lens runs them only when nothing on the page took the key.
  const PAGE_FIRST = {
    "ctrl+f": 1, "ctrl+g": 1, "ctrl+shift+g": 1, "ctrl+h": 1, "ctrl+j": 1, "ctrl+d": 1, "ctrl+shift+o": 1, "ctrl+shift+c": 1,
    // The command palette (Ctrl+K, Ctrl+E) and the keyboard shortcuts list (Ctrl+/).
    "ctrl+k": 1, "ctrl+e": 1, "ctrl+/": 1,
    "ctrl+shift+k": 1, "ctrl+shift+a": 1, "ctrl+shift+s": 1, "ctrl+shift+x": 1, "ctrl+shift+l": 1, "ctrl+shift+u": 1,
  };
  // Chrome's keys outside the page (keys.rs catches them first; this is the fallback).
  const PLAIN_KEYS = { F6: "f6", F11: "f11", F12: "f12" };
  const ALT_KEYS = { __proto__: null, d: "alt+d", home: "alt+home" };
  const pushKey = (key) => tell({ action: "key", key });
  // Lens takes the key after every listener the page has: this one is added while the key is on its
  // way down, so it is the last to hear it on its way up. A page that keeps the key from coming
  // back up without using it is caught by the timer.
  const afterPage = (e, combo) => {
    let done = false;
    const last = (up) => {
      if (up !== e) return;
      done = true;
      off(W, "keydown", last);
      if (stopped(e)) return;
      prevent(e); // or the engine's own find bar and downloads list would open too
      pushKey(combo);
    };
    on(W, "keydown", last);
    later(() => {
      if (done) return;
      off(W, "keydown", last);
      if (!stopped(e)) pushKey(combo);
    }, 0);
  };
  // A link preview (Glance): Enter opens it as a tab and S sums it up, as its bar says, while
  // nothing on the page has the focus. Lens says so each time it asks for what the person did.
  let preview = false;
  hear(W, "keydown", (e) => {
    const key = keyName(e) || "";
    const ctrl = keyHeld.ctrl(e) || keyHeld.meta(e);
    const shift = keyHeld.shift(e);
    const alt = keyHeld.alt(e);
    if (preview && !ctrl && !shift && !alt && (key === "Enter" || key === "s")) {
      const at = inFocus(D);
      if (!at || at === docBody(D) || at === docRoot(D)) {
        prevent(e);
        halt(e);
        pushKey(lower(key));
        return;
      }
    }
    const plain = !ctrl && !shift && (alt ? ALT_KEYS[lower(key)] || "" : hasOwn(PLAIN_KEYS, key) ? PLAIN_KEYS[key] : "");
    if (plain) {
      prevent(e);
      halt(e);
      pushKey(plain);
      return;
    }
    // F3 and Shift+F3: the next and previous match while Lens's find bar is open (Chrome's keys).
    if (key === "F3" && !ctrl && !alt) {
      prevent(e);
      halt(e);
      pushKey(shift ? "shift+f3" : "f3");
      return;
    }
    if (!ctrl || alt) return;
    const combo = `ctrl+${shift ? "shift+" : ""}${lower(key)}`;
    // Ctrl+P prints here and now (WebView2 shows its print preview); Lens doesn't need to hear it.
    if (combo === "ctrl+p") { prevent(e); halt(e); later(() => W.print(), 0); return; }
    if (hasOwn(PAGE_FIRST, combo)) { afterPage(e, combo); return; }
    if (!hasOwn(LENS_KEYS, combo)) return;
    prevent(e);
    halt(e);
    if (combo === "ctrl+tab" || combo === "ctrl+shift+tab") cycling = true;
    pushKey(combo);
  }, true);
  // Most-recent-first Ctrl+Tab switches when Ctrl is let go, so Lens hears that release, but only
  // after a Ctrl+Tab (never every Ctrl press).
  let cycling = false;
  const ctrlUp = () => {
    if (!cycling) return;
    cycling = false;
    pushKey("ctrl-up");
  };
  hear(W, "keyup", (e) => { const key = keyName(e); if (key === "Control" || key === "Meta") ctrlUp(); }, true);
  hear(W, "blur", (e) => { if (aim(e) === W) ctrlUp(); });

  // ---- Glance: Alt+click (or a long press) on a link opens a floating preview in Lens ----
  let pressTimer = 0;
  const glance = (a) => tell({ action: "glance", linkUrl: a.href });
  hear(W, "click", (e) => {
    if (!mouse.alt(e)) return;
    const a = e.target.closest && e.target.closest("a[href]");
    if (!a || !/^https?:/.test(a.href)) return;
    prevent(e);
    halt(e);
    glance(a);
  }, true);
  hear(W, "pointerdown", (e) => {
    const a = e.target.closest && e.target.closest("a[href]");
    if (!a || e.pointerType === "mouse" || !/^https?:/.test(a.href)) return;
    pressTimer = later(() => glance(a), 550);
  }, true);
  hear(W, "pointerup", () => notLater(pressTimer), true);
  // Split view: a press inside this page tells Lens which side the person is working in.
  let lastFocus = 0;
  hear(W, "pointerdown", () => {
    const now = timeNow();
    if (now - lastFocus < 500) return;
    lastFocus = now;
    tell({ action: "focus" });
  }, true);

  // ---- Media ----
  const media = () => [...D.querySelectorAll("video,audio")];
  function applyMute() { for (const m of media()) m.muted = muted || m.muted; }
  new MutationObserver(() => { if (muted) applyMute(); }).observe(D, { childList: true, subtree: true });
  // Chromium's built-in error page ("This site can't be reached"): report its code so Lens can
  // draw its own page instead. Empty on every normal page.
  function netError() {
    try {
      const body = D.body;
      const onErrorPage = location.protocol === "chrome-error:" || !!(body && body.classList && body.classList.contains("neterror"));
      if (!onErrorPage) return "";
      const code = D.querySelector(".error-code");
      return ((code && code.textContent) || "ERR_FAILED").trim().slice(0, 60);
    } catch (_) {
      return "";
    }
  }
  function status() {
    const icon = D.querySelector('link[rel~="icon"]');
    const nav = W.navigation;
    return {
      canBack: nav && typeof nav.canGoBack === "boolean" ? nav.canGoBack : history.length > 1,
      canForward: nav && typeof nav.canGoForward === "boolean" ? nav.canGoForward : false,
      ready: D.readyState,
      error: netError(),
      url: location.href,
      title: D.title,
      favicon: icon ? icon.href : "",
      audible: media().some((m) => !m.paused && !m.muted && m.volume > 0),
      hasVideo: !!D.querySelector("video"),
      // A sign-in box is showing: Lens shows its key button when it has a saved sign-in here.
      hasLogin: pageHasPassword(),
      scrollY: W.scrollY,
      isYouTube: /(^|\.)youtube\.com$/.test(location.hostname) && location.pathname === "/watch",
      busy: busy(),
      playing: media().some((m) => !m.paused),
      isPdf: D.contentType === "application/pdf",
    };
  }

  // ---- Lens context menu (docs/plans/context-menu.md) ----
  // One menu: the standard rows for what was clicked (a link, an image, selected text, a text
  // field, a video, or the page), then the Lens section under the Lens mark. Which rows fit is
  // page_menu.js; this part measures the click, draws the menu and runs the rows a page can run
  // itself. Shift+right-click always shows the page's own menu, and a site that draws its own
  // menu (it cancels the event) keeps it.
  const PM = W.LensPageMenu || null;
  const LENS_MARK = "" /*__LENS_MARK__*/;
  let menuEnabled = true;
  let aiItems = true;
  let transcriptItems = true;
  let menuCtx = null; // what the open menu was opened on (for its rows and for Paste)
  let menuPlate = null; // the drawn menu inside menuHost's closed root; never handed to the page
  let menuRows = []; // the rows that can be pressed, top to bottom
  let menuAt = -1; // which of them the arrow keys are on
  let menuSeen = null; // says whether the open menu is on screen where it was drawn, with nothing over it
  const SPRING = "linear(0, 0.019, 0.067, 0.134, 0.214, 0.298, 0.384, 0.467, 0.546, 0.618, 0.684, 0.742, 0.793, 0.837, 0.874, 0.906, 0.931, 0.952, 0.969, 0.982, 0.992, 1, 1.005, 1.009, 1.011, 1.012, 1.013, 1.013, 1.012, 1.011, 1.01, 1.009, 1.008, 1.007, 1.006, 1.005, 1.004, 1.004, 1.003, 1.002, 1)";
  const TEXT_INPUTS = /^(text|search|email|url|tel|password|number)$/i;
  const pushEvent = (ev) => tell({ isYouTube: status().isYouTube, ...ev });
  function closeMenu(soft) {
    const host = menuHost;
    if (!host) return;
    const m = menuPlate;
    menuHost = menuPlate = menuSeen = null;
    menuRows = [];
    menuAt = -1;
    // Close: 150 ms on the soft exit curve (mirrors --lens-dur-exit / --lens-ease-exit; the page
    // can't read Lens's tokens). A closing menu is already gone for the pointer: a click on its fading spot reaches the page.
    if (soft && m && !reduceMotion()) {
      css(m, "pointer-events", "none");
      animate(m, { __proto__: null, opacity: [1, 0], transform: ["none", "scale(.98)"] }, { __proto__: null, duration: 150, easing: "cubic-bezier(0.4, 0, 0.2, 1)", fill: "forwards" });
      later(() => removeEl(host), 160);
    } else removeEl(host);
  }
  function fieldOf(t) {
    if (!t || t.nodeType !== 1) return null;
    if (t.tagName === "TEXTAREA") return t;
    if (t.tagName === "INPUT" && TEXT_INPUTS.test(t.type || "text")) return t;
    if (t.isContentEditable) {
      let el = t;
      while (el.parentElement && el.parentElement.isContentEditable) el = el.parentElement;
      return el;
    }
    return null;
  }
  // Was the click on the selected text? Only then is the menu about the selection.
  function onSelection(x, y) {
    const sel = W.getSelection ? W.getSelection() : null;
    if (!sel || sel.isCollapsed || !sel.rangeCount) return false;
    for (let i = 0; i < sel.rangeCount; i++) {
      const rects = sel.getRangeAt(i).getClientRects();
      for (const r of rects) if (x >= r.left - 2 && x <= r.right + 2 && y >= r.top - 2 && y <= r.bottom + 2) return true;
    }
    return false;
  }
  /** Where a right-click was, and on what. Both zero: it came from the keyboard. */
  const spotOf = (e) => {
    const path = e.composedPath ? e.composedPath() : [];
    return { __proto__: null, x: mouse.x(e), y: mouse.y(e), target: path[0] && path[0].nodeType === 1 ? path[0] : aim(e) };
  };
  function measure(spot) {
    const t = spot.target || D.body;
    let { x, y } = spot;
    if (!x && !y && t.getBoundingClientRect) { const b = t.getBoundingClientRect(); x = Math.max(4, b.left + 8); y = Math.max(4, b.top + Math.min(b.height, 24)); }
    const field = fieldOf(t);
    let fieldFacts = null, selection = "", range = null;
    if (field) {
      const isInput = field.tagName === "INPUT" || field.tagName === "TEXTAREA";
      let has = false, start = 0, end = 0;
      if (isInput) { try { start = field.selectionStart || 0; end = field.selectionEnd || 0; has = end > start; } catch (_) {} if (has) selection = String(field.value).slice(start, end); }
      else { const s = W.getSelection(); has = !!(s && !s.isCollapsed && field.contains(s.anchorNode)); if (has) { selection = String(s); range = s.getRangeAt(0).cloneRange(); } }
      fieldFacts = { password: field.tagName === "INPUT" && /^password$/i.test(field.type), readOnly: !!(field.readOnly || field.disabled), hasSelection: has };
      menuCtx = { field, isInput, start, end, range };
    } else {
      menuCtx = { field: null };
      if (onSelection(x, y)) { const s = W.getSelection(); selection = String(s); range = s.getRangeAt(0).cloneRange(); menuCtx.range = range; }
    }
    const link = t.closest ? t.closest("a[href],area[href]") : null;
    const img = t.closest ? t.closest("img") : null;
    let vid = t.closest ? t.closest("video") : null;
    if (!vid && D.elementsFromPoint) vid = D.elementsFromPoint(x, y).find((el) => el.tagName === "VIDEO") || null;
    const nav = W.navigation;
    const facts = {
      selection: clip(selection, 20000),
      link: link ? { url: link.href, text: clip((link.innerText || link.textContent || "").trim(), 200) } : null,
      image: img ? { src: img.currentSrc || img.src, alt: img.alt || "" } : null,
      video: vid ? { paused: vid.paused, muted: vid.muted, loop: vid.loop } : null,
      field: fieldFacts,
      canBack: nav && typeof nav.canGoBack === "boolean" ? nav.canGoBack : history.length > 1,
      canForward: nav && typeof nav.canGoForward === "boolean" ? nav.canGoForward : false,
      isYouTube: status().isYouTube,
    };
    menuCtx.vid = vid; menuCtx.x = x; menuCtx.y = y;
    return { facts, x, y };
  }
  // Puts text on the clipboard from the page, inside the click that asked for it.
  function copyText(text) {
    const ta = natCreate.call(D, "textarea");
    ta.value = String(text);
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
    const keep = D.activeElement;
    natAppend.call(D.documentElement, ta);
    ta.select();
    let ok = false;
    try { ok = D.execCommand("copy"); } catch (_) {}
    ta.remove();
    if (keep && keep.focus) try { keep.focus({ preventScroll: true }); } catch (_) {}
    if (!ok && navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(String(text)).catch(() => {});
  }
  // Puts the field (and its selection) back the way it was when the menu opened.
  function restoreField() {
    const c = menuCtx;
    if (!c || !c.field || !c.field.isConnected) return null;
    try { c.field.focus({ preventScroll: true }); } catch (_) {}
    if (c.isInput) { try { c.field.setSelectionRange(c.start, c.end); } catch (_) {} }
    else if (c.range) { const s = W.getSelection(); s.removeAllRanges(); s.addRange(c.range); }
    return c.field;
  }
  function restoreSelection() {
    const c = menuCtx;
    if (c && c.range) { const s = W.getSelection(); s.removeAllRanges(); s.addRange(c.range); }
  }
  // Paste: Lens reads the clipboard and hands the text back here (op "paste"). The page's own
  // paste handling runs first; if it doesn't take it, the text goes in at the remembered caret.
  function pasteText(text) {
    const el = restoreField();
    if (!el) return { ok: false };
    let taken = false;
    try {
      const dt = new DataTransfer();
      dt.setData("text/plain", String(text));
      const ev = new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true, composed: true });
      taken = !el.dispatchEvent(ev);
    } catch (_) {}
    if (!taken) {
      let ok = false;
      try { ok = D.execCommand("insertText", false, String(text)); } catch (_) {}
      if (!ok && menuCtx.isInput) { const v = el.value; el.value = v.slice(0, menuCtx.start) + text + v.slice(menuCtx.end); el.dispatchEvent(new Event("input", { bubbles: true })); }
    }
    return { ok: true };
  }
  // What "Copy link to highlight" needs: the words around the selection inside its own block (a
  // text fragment's prefix and suffix must sit in the same block as the words) and the page's
  // visible text, so page_menu.js can add just enough context to make the link unique.
  function fragmentFacts(range, selection) {
    const out = { url: location.href, text: selection, before: "", after: "", page: "" };
    if (!range) return out;
    const blockOf = (node) => {
      for (let e = node.nodeType === 1 ? node : node.parentElement; e && e !== D.body; e = e.parentElement) {
        if (!/^(inline|inline-block|contents)$/.test(getComputedStyle(e).display)) return e;
      }
      return D.body;
    };
    try {
      out.text = String(range.toString() || selection);
      const b1 = blockOf(range.startContainer);
      const pre = D.createRange();
      pre.selectNodeContents(b1);
      pre.setEnd(range.startContainer, range.startOffset);
      out.before = pre.toString().slice(-300);
      const b2 = blockOf(range.endContainer);
      const post = D.createRange();
      post.selectNodeContents(b2);
      post.setStart(range.endContainer, range.endOffset);
      out.after = post.toString().slice(0, 300);
    } catch (_) {}
    out.page = D.body ? clip(D.body.innerText || "", 400000) : "";
    return out;
  }
  function runRow(r, ctx, seen) {
    const c = menuCtx || {};
    const vid = c.vid;
    switch (r.id) {
      // The caret goes back first: when Lens can't paste, it says to press Ctrl+V.
      case "paste": restoreField(); pushEvent({ action: "paste", seen }); return;
      case "copy": if (c.field) { restoreField(); D.execCommand("copy"); } else { restoreSelection(); if (!D.execCommand("copy")) copyText(ctx.selection); } return;
      case "cut": restoreField(); D.execCommand("cut"); return;
      case "undo": restoreField(); D.execCommand("undo"); return;
      case "redo": restoreField(); D.execCommand("redo"); return;
      case "select_all": {
        const el = restoreField();
        if (el && c.isInput) el.select();
        else if (el) { const s = W.getSelection(); s.selectAllChildren(el); }
        else { const s = W.getSelection(); if (D.body) s.selectAllChildren(D.body); }
        return;
      }
      case "copy_link": copyText(ctx.link.url); return;
      case "copy_image_url": copyText(ctx.image.src); return;
      case "copy_page_link": copyText(location.href); return;
      case "copy_link_highlight": {
        const f = PM && PM.textFragment(fragmentFacts(c.range, ctx.selection));
        if (f) { copyText(f.url); pushEvent({ action: "copied_highlight", linkUrl: f.url }); }
        return;
      }
      case "print": later(() => W.print(), 0); return;
      case "video_play": if (vid) { if (vid.paused) vid.play().catch(() => {}); else vid.pause(); } return;
      case "video_mute": if (vid) vid.muted = !vid.muted; return;
      case "video_loop": if (vid) vid.loop = !vid.loop; return;
      case "pip": if (vid && vid.requestPictureInPicture) vid.requestPictureInPicture().catch(() => {}); return;
      case "back": pushEvent({ action: "key", key: "alt+left" }); return;
      case "forward": pushEvent({ action: "key", key: "alt+right" }); return;
      case "reload": pushEvent({ action: "key", key: "ctrl+r" }); return;
      case "find": pushEvent({ action: "key", key: "ctrl+f" }); return;
    }
    // Lens's rows. The AI rows keep the old ids and fields (the Ask panel's quick prompts).
    pushEvent({
      action: r.id,
      selection: ctx.selection,
      linkUrl: ctx.link ? ctx.link.url : "",
      imageUrl: ctx.image ? ctx.image.src : "",
      hasVideo: !!vid,
      linkText: ctx.link ? ctx.link.text : "",
      imageAlt: ctx.image ? ctx.image.alt : "",
      videoTime: vid ? vid.currentTime : null,
    });
  }
  const menuIcon = (name) => `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[name] || ""}</svg>`;
  function openMenu(spot) {
    closeMenu();
    if (!PM) return;
    const { facts, x, y } = measure(spot);
    const ctx = PM.read({ url: location.href, title: D.title, ...facts });
    const set = PM.build(ctx, { __proto__: null, ai: aiItems, transcripts: transcriptItems });
    const SEP = '<div class="sep" role="separator"></div>';
    const rowHtml = (r) => `<button role="menuitem" data-id="${r.id}"${r.disabled ? " disabled aria-disabled=\"true\"" : ""}>${menuIcon(r.icon)}<span class="l">${esc(r.label)}</span>${r.kbd ? `<span class="kb">${esc(r.kbd)}</span>` : ""}</button>`;
    const rowsHtml = (list) => joined(listOf(list, rowHtml), "");
    const groupsHtml = joined(listOf(set.groups, rowsHtml), SEP);
    const lensHtml = set.lens.length
      ? `${set.groups.length ? SEP : ""}<div class="lh" role="presentation">${LENS_MARK ? `<img class="mk" src="${LENS_MARK}" width="18" height="18" alt="">` : ""}<span>Lens</span></div>${rowsHtml(set.lens)}`
      : "";
    const host = dom.element(D, "lens-menu");
    const root = attach(host);
    lensDom.fill(root, `<style>
      :host{all:initial!important}
      .m{position:fixed;z-index:2147483647;box-sizing:border-box;min-width:224px;max-width:300px;max-height:calc(100vh - 12px);overflow:auto;padding:5px;border-radius:12px;
         background:#0b0b0e;color:#fafafa;border:1px solid rgba(255,255,255,.14);box-shadow:0 14px 36px rgba(0,0,0,.38),inset 0 1px 0 rgba(255,255,255,.04);
         font:600 12px/16px "Segoe UI Variable Text","Segoe UI",Arial,system-ui,sans-serif;cursor:default;outline:none;scrollbar-width:thin;user-select:none}
      button{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:9px;width:100%;min-height:28px;padding:6px 8px;border-radius:7px;cursor:default;transition:background-color 140ms cubic-bezier(0.22,1,0.36,1)}
      button:hover:not([disabled]),button:focus-visible{background:rgba(255,255,255,.09)}
      button:focus-visible{outline:2px solid rgba(250,250,250,.55);outline-offset:-2px}
      button[disabled]{opacity:.4}
      button svg{flex:none;opacity:.85}
      .l{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .kb{flex:none;padding-left:14px;font:600 10px/14px ui-monospace,"Cascadia Mono",Consolas,monospace;color:#a1a1aa;font-variant-numeric:tabular-nums}
      .sep{height:1px;background:rgba(255,255,255,.08);margin:4px 4px}
      .lh{display:flex;align-items:center;gap:8px;padding:5px 8px 3px;font-size:11px;font-weight:700;letter-spacing:.04em;color:#d4d4d8}
      .mk{flex:none;width:18px;height:18px;display:block}
      @media (prefers-color-scheme: light){
        .m{background:#fafafa;color:#09090b;border-color:rgba(9,9,11,.14);box-shadow:0 14px 36px rgba(0,0,0,.16),inset 0 1px 0 rgba(255,255,255,.7)}
        button:hover:not([disabled]),button:focus-visible{background:rgba(9,9,11,.07)} button:focus-visible{outline-color:rgba(9,9,11,.5)}
        .sep{background:rgba(9,9,11,.1)} .kb{color:#71717a} .lh{color:#3f3f46}
      }
      .see{position:fixed;z-index:2147483647;pointer-events:none}
    </style><div class="m" role="menu" tabindex="-1" aria-label="${esc(set.title)}">${groupsHtml}${lensHtml}</div><div class="see" aria-hidden="true"></div>`);
    const m = rootFind(root, ".m");
    const see = rootFind(root, ".see");
    // Every row in the order it was drawn, so a press runs the row that was built for that button.
    const rows = [];
    each(set.groups, (g) => each(g, (r) => put(rows, r)));
    each(set.lens, (r) => put(rows, r));
    const buttons = findAllIn(m, "button");
    const live = [];
    each(rows, (r, i) => {
      if (r.disabled) return;
      const button = buttons[i];
      put(live, button);
      hear(button, "click", () => {
        if (menuHost !== host) return;
        const seen = menuSeen();
        closeMenu(true);
        runRow(r, ctx, seen);
      });
    });
    // Keep the page's selection and focus while the pointer is on the menu.
    on(m, "mousedown", (ev) => prevent(ev));
    on(m, "contextmenu", (ev) => { prevent(ev); halt(ev); });
    menuHost = host;
    menuPlate = m;
    menuRows = live;
    dom.append(docRoot(D), host);
    // Down-right of the pointer when it fits, flipped at the edges, always inside the page.
    const w = widthOf(m), h = heightOf(m), vw = viewWidth(W), vh = viewHeight(W);
    const left = x + w + 6 > vw ? max(6, x - w) : x;
    const top = y + h + 6 > vh ? max(6, y - h) : y;
    const atX = max(6, min(left, vw - w - 6)), atY = max(6, min(top, vh - h - 6));
    css(m, "left", `${atX}px`);
    css(m, "top", `${atY}px`);
    menuStats.rect = { x: atX, y: atY, w, h };
    // A clear sheet over the plate stands in for it: it doesn't take part in the opening motion,
    // so the engine can judge it from the first frame.
    each([["left", atX], ["top", atY], ["width", w], ["height", h]], (p) => css(see, p[0], `${p[1]}px`));
    let shown = false;
    const watcher = new Watcher((list) => {
      if (menuHost !== host) return unwatch(watcher);
      shown = isShown(list[list.length - 1]) === true;
    }, { __proto__: null, trackVisibility: true, delay: 100 });
    watch(watcher, see);
    menuSeen = () => {
      const box = boxOf(see);
      const near = (a, b) => a - b < 1 && b - a < 1;
      return shown && near(boxX(box), atX) && near(boxY(box), atY) && near(boxW(box), w) && near(boxH(box), h);
    };
    const fromLeft = left >= x - 1, fromTop = top >= y - 1;
    css(m, "transform-origin", `${fromLeft ? "left" : "right"} ${fromTop ? "top" : "bottom"}`);
    if (!reduceMotion()) {
      animate(m, { __proto__: null, opacity: [0, 1], transform: [`translate(${fromLeft ? -6 : 6}px, ${fromTop ? -6 : 6}px) scale(.96)`, "none"] }, { __proto__: null, duration: 260, easing: SPRING });
    }
    menuAt = !spot.x && !spot.y && live.length ? 0 : -1;
    try { focusOn(menuAt === 0 ? live[0] : m, { __proto__: null, preventScroll: true }); } catch (_) {}
    menuStats.opened++; menuStats.openedAt = perfNow(); menuStats.last = { title: set.title, groups: listOf(set.groups, (g) => listOf(g, (r) => r.id)), lens: listOf(set.lens, (r) => r.id), labels: listOf(rows, (r) => r.label) };
  }
  // The open menu's keys: arrows, Home, End and Tab move between its rows. Enter and Space press
  // the row that has the focus, as on any button, so they need nothing here.
  function menuKey(e) {
    const n = menuRows.length;
    if (!menuHost || !n || aim(e) !== menuHost) return;
    const key = keyName(e);
    let to = -1;
    if (key === "ArrowDown") to = (menuAt + 1) % n;
    else if (key === "ArrowUp") to = (max(menuAt, 0) - 1 + n) % n;
    else if (key === "Home") to = 0;
    else if (key === "End") to = n - 1;
    else if (key === "Tab") to = (keyHeld.shift(e) ? max(menuAt, 0) - 1 + n : menuAt + 1) % n;
    if (to < 0) return;
    prevent(e);
    halt(e);
    menuAt = to;
    focusOn(menuRows[to]);
  }
  const menuStats = { opened: 0, last: null, rect: null, error: "", openedAt: 0 };
  // Opens Lens's menu and says whether it is showing. If anything about this click breaks the
  // menu, the page's own menu shows instead (the event is not cancelled), so a right-click always
  // gives a menu, and the reason is kept for the menu check (menuStatus().error).
  function openMenuSafe(spot) {
    try {
      openMenu(spot);
    } catch (err) {
      closeMenu();
      menuStats.error = String((err && (err.stack || err.message)) || err).slice(0, 400);
      try { console.warn("[Lens] right-click menu:", menuStats.error); } catch (_) {}
      return false;
    }
    return !!menuHost;
  }
  // A focus change or resize in the moment the menu opens is Lens or Windows settling (a bar
  // stepping aside, the tab taking focus), not the person leaving: it doesn't close the menu.
  const menuSettled = () => perfNow() - menuStats.openedAt > 300;
  // ---- Magic snip: hold the right button, then drag over anything (magic_snip.js) ----
  // Hold and let go = Magic on the thing under the pointer; hold and drag = an area. A quick
  // right-click is untouched. The flyout's choice goes to Lens through the same queue as the
  // menu; Lens runs it through the shared safety check. Nothing is captured here: screenshots
  // and recordings are taken by Lens after the flyout and the highlight are gone.
  const MS = W.LensMagicSnip || null;
  // The Magic Mouse pointer frames, rendered by Lens (cursor_art.rs) and put here at injection.
  const MAGIC_CURSORS = [] /*__LENS_MAGIC_CURSORS__*/;
  const MAGIC_FALLBACK = 'url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f73d3d"/><stop offset=".35" stop-color="#f8c432"/><stop offset=".6" stop-color="#28ed6c"/><stop offset=".8" stop-color="#34baf9"/><stop offset="1" stop-color="#805cfc"/></linearGradient></defs><path d="M2 2 L11 6 L7 7 L6 11 Z" fill="#fafafa" stroke="#0b0b0e" stroke-width="1"/><circle cx="18" cy="18" r="10.5" fill="#0b0b0e" stroke="#fafafa" stroke-width="1"/><circle cx="18" cy="18" r="7" fill="url(#g)"/></svg>') + '") 2 2, crosshair';
  let magicOn = true;
  let magicHoldMs = 400;
  let magicAi = true;
  let magicTranscripts = true;
  let gs = MS ? MS.IDLE : null;
  let holdTimer = 0;
  let swallowUntil = 0;
  let deferredMenu = null;
  let magicHost = null;
  let magicParts = null; // { root, ov, box, hint } inside magicHost; never handed to the page
  let magicKeys = null; // what a key does while the flyout is open
  let cursorTimer = 0;
  let magicArea = null;
  let magicFocus = 0;
  const magicStats = { holds: 0, grabs: 0, clicks: 0, last: "", senseMs: 0 };
  let magicSet = null;

  const IC = {
    __proto__: null,
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
    "file-text": '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h6"/>',
    code: '<path d="m16 18 6-6-6-6M8 6l-6 6 6 6"/>',
    table: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
    sparkles: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15v4M17 17h4"/>',
    languages: '<path d="M4 5h8M8 3v2M6 5c0 4 3 7 6 8M10 5c0 4-3 7-6 8"/><path d="M13 21l4-9 4 9M14.5 18h5"/>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
    message: '<path d="M21 12a8 8 0 0 1-11.6 7.1L3 21l1.9-6.4A8 8 0 1 1 21 12z"/>',
    bug: '<rect x="8" y="6" width="8" height="14" rx="4"/><path d="M12 20v-9M4 13h4M16 13h4M5 7l3 2M19 7l-3 2M5 19l3-2M19 19l-3-2"/>',
    scissors: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>',
    camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3"/>',
    record: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5" fill="currentColor"/>',
    pin: '<path d="M12 17v5M9 10.8V5h6v5.8l2 2.2v2H7v-2z"/>',
    scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 9h10M7 13h10M7 17h6"/>',
    shelf: '<path d="M19 21l-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/><path d="M12 7v6M9 10h6"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
    external: '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    captions: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 13h3M14 13h3M7 16h10"/>',
    pip: '<rect x="2" y="4" width="20" height="16" rx="2"/><rect x="12" y="11" width="8" height="6" rx="1"/>',
    volume: '<path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
    // The right-click menu's own rows (Lucide).
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
    clipboard: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>',
    select: '<path d="M5 3a2 2 0 0 0-2 2M19 3a2 2 0 0 1 2 2M21 19a2 2 0 0 1-2 2M5 21a2 2 0 0 1-2-2M9 3h1M9 21h1M14 3h1M14 21h1M3 9v1M21 9v1M3 14v1M21 14v1"/>',
    pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    play: '<path d="M6 4l14 8-14 8z"/>',
    pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
    mute: '<path d="M11 5 6 9H2v6h4l5 4z"/><path d="m22 9-6 6M16 9l6 6"/>',
    repeat: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
    "arrow-left": '<path d="M19 12H5M12 19l-7-7 7-7"/>',
    "arrow-right": '<path d="M5 12h14M12 5l7 7-7 7"/>',
    reload: '<path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/>',
    // Lucide highlighter, columns-2 and qr-code (docs/plans/find-and-share.md).
    highlight: '<path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/>',
    split: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M12 3v18"/>',
    qr: '<rect x="3" y="3" width="5" height="5" rx="1"/><rect x="16" y="3" width="5" height="5" rx="1"/><rect x="3" y="16" width="5" height="5" rx="1"/><path d="M21 16h-3a2 2 0 0 0-2 2v3M21 21v.01M12 7v3a2 2 0 0 1-2 2H7M3 12h.01M12 3h.01M12 16v.01M16 12h1M21 12v.01M12 21v-1"/>',
    printer: '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8" rx="1"/>',
  };
  const icon = (n) => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n] || IC.sparkles}</svg>`;
  const ESC = { __proto__: null, "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  const esc = (s) => {
    const t = `${s}`;
    let out = "";
    for (let i = 0; i < t.length; i++) out += ESC[t[i]] || t[i];
    return out;
  };
  const reduceMotion = () => { try { return W.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (_) { return false; } };
  const ours = (el) => !!el && (el === magicHost || el === menuHost);

  function magicClose() {
    if (cursorTimer) { clearInterval(cursorTimer); cursorTimer = 0; }
    if (magicHost) { removeEl(magicHost); magicHost = magicParts = magicKeys = null; }
    magicArea = null;
  }
  function magicCancel() {
    if (holdTimer) { notLater(holdTimer); holdTimer = 0; }
    if (MS && gs && gs.phase !== "idle") gs = MS.step(gs, { type: "cancel" })[0];
    magicClose();
  }
  /** Armed: the Magic pointer over the page, the dimmer, and the hint. */
  function magicArm() {
    closeMenu();
    magicClose();
    swallowUntil = timeNow() + 60000;
    const host = dom.element(D, "lens-magic");
    const root = attach(host);
    const frames = MAGIC_CURSORS.length ? MAGIC_CURSORS : [MAGIC_FALLBACK];
    lensDom.fill(root, `<style>
      :host{all:initial!important}
      .ov{position:fixed;inset:0;z-index:2147483646;cursor:${frames[0]};background:rgba(0,0,0,.06)}
      .ov.has{background:transparent}
      .r{position:fixed;display:none;border:1.5px solid #fafafa;outline:1px solid rgba(9,9,11,.55);border-radius:4px;background:rgba(250,250,250,.08);box-shadow:0 0 0 100vmax rgba(9,9,11,.28);pointer-events:none}
      .hint{position:fixed;left:50%;top:12px;transform:translateX(-50%);padding:5px 12px;border-radius:999px;background:#09090b;color:#fafafa;border:1px solid rgba(255,255,255,.14);font:12px/18px "Segoe UI Variable Text","Segoe UI",Arial,system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.35);pointer-events:none;white-space:nowrap}
      .f{position:fixed;z-index:2147483647;width:252px;padding:6px;border-radius:12px;background:#09090b;color:#fafafa;border:1px solid rgba(255,255,255,.12);box-shadow:0 16px 40px rgba(0,0,0,.45);font:13px/20px "Segoe UI Variable Text","Segoe UI",Arial,system-ui,sans-serif;cursor:default}
      .hd{display:flex;align-items:center;gap:8px;padding:4px 8px 2px}
      .orb{width:12px;height:12px;border-radius:50%;flex:none;background:conic-gradient(#f73d3d,#f8c432,#28ed6c,#34baf9,#805cfc,#f54ae2,#f73d3d);box-shadow:0 0 0 2px #09090b,0 0 0 3px rgba(255,255,255,.25)}
      .k{font-weight:600;font-size:12px;letter-spacing:.01em}
      .sn{padding:0 8px 6px 28px;font-size:11px;line-height:16px;opacity:.62;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .note{margin:0 4px 6px;padding:4px 8px;border-radius:6px;background:rgba(248,196,50,.12);color:#f8d77a;font-size:11px;line-height:16px}
      button{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:10px;width:100%;padding:5px 8px;border-radius:7px;cursor:default}
      button:hover,button:focus-visible,button.on{background:rgba(255,255,255,.09)}
      button svg{flex:none;opacity:.9}
      .l{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .kb{font:11px/16px ui-monospace,Consolas,monospace;opacity:.45;min-width:10px;text-align:right}
      .g{font:10px/14px ui-monospace,Consolas,monospace;opacity:.45;text-transform:uppercase;letter-spacing:.06em}
      hr{border:0;border-top:1px solid rgba(255,255,255,.08);margin:4px 2px}
      .more{opacity:.7}
      @media (prefers-color-scheme: light){.f,.hint{background:#fafafa;color:#09090b;border-color:rgba(9,9,11,.14)} button:hover,button:focus-visible,button.on{background:rgba(9,9,11,.07)} .orb{box-shadow:0 0 0 2px #fafafa,0 0 0 3px rgba(9,9,11,.2)} hr{border-top-color:rgba(9,9,11,.1)} .note{color:#7a5a00}}
    </style><div class="ov"></div><div class="r"></div><div class="hint">Drag over anything \u00b7 let go for what's under the pointer \u00b7 Esc cancels</div>`);
    const ov = rootFind(root, ".ov");
    magicHost = host;
    magicParts = { root, ov, box: rootFind(root, ".r"), hint: rootFind(root, ".hint") };
    dom.append(docRoot(D), host);
    on(ov, "contextmenu", (e) => prevent(e));
    hear(ov, "pointerdown", (e) => { if (magicArea && mouse.button(e) === 0) { prevent(e); magicClose(); swallowUntil = 0; } });
    if (frames.length > 1 && !reduceMotion()) {
      let i = 0;
      cursorTimer = setInterval(() => { i = (i + 1) % frames.length; if (magicParts) css(magicParts.ov, "cursor", frames[i]); }, 167);
    }
  }
  function magicDraw(r) {
    if (!magicParts || !r) return;
    const { ov, box, hint } = magicParts;
    css(box, "display", "block");
    css(box, "left", `${r.x}px`); css(box, "top", `${r.y}px`); css(box, "width", `${r.w}px`); css(box, "height", `${r.h}px`);
    dom.attr(ov, "class", "ov has");
    if (hint) { removeEl(hint); magicParts.hint = null; }
  }

  // What's under the pointer for "hold and let go": the media first, then a code block, table,
  // link or paragraph; the area is that element's box on screen.
  function pickAt(x, y) {
    const stack = (D.elementsFromPoint ? D.elementsFromPoint(x, y) : []).filter((e) => !ours(e) && e !== D.documentElement && e !== D.body);
    const media = stack.find((e) => /^(VIDEO|IMG|CANVAS)$/.test(e.tagName) || (e.tagName === "IFRAME" && /youtube\.com\/embed|player\.vimeo/.test(e.src || "")));
    const top = stack[0];
    const el = media || (top && top.closest && top.closest("pre,table,[role=table],a[href],figure,blockquote,li,p,h1,h2,h3,h4,h5,h6,td,th,dd,dt,svg,article")) || top;
    const view = { x: 0, y: 0, w: innerWidth, h: innerHeight };
    if (el) {
      const b = el.getBoundingClientRect();
      const r = { x: Math.max(0, b.left), y: Math.max(0, b.top), w: 0, h: 0 };
      r.w = Math.min(view.w, b.right) - r.x; r.h = Math.min(view.h, b.bottom) - r.y;
      if (r.w >= 8 && r.h >= 8 && r.w * r.h < view.w * view.h * 0.9) return r;
    }
    return { x: Math.max(0, x - 160), y: Math.max(0, y - 100), w: Math.min(320, view.w), h: Math.min(200, view.h) };
  }

  /** Measures what is inside `area` (viewport CSS px). Only what a person can see counts. */
  function senseArea(area) {
    const a = { x: area.x, y: area.y, w: Math.max(1, area.w), h: Math.max(1, area.h) };
    const toR = (b) => ({ x: b.left, y: b.top, w: b.width, h: b.height });
    const hits = (b) => b.width > 0 && b.height > 0 && b.right > a.x && b.left < a.x + a.w && b.bottom > a.y && b.top < a.y + a.h;
    const centerIn = (b) => { const cx = b.left + b.width / 2, cy = b.top + b.height / 2; return cx >= a.x && cx <= a.x + a.w && cy >= a.y && cy <= a.y + a.h; };
    const shown = new Map();
    const isShown = (el) => {
      if (shown.has(el)) return shown.get(el);
      const cs = getComputedStyle(el);
      const ok = cs.visibility !== "hidden" && cs.display !== "none" && Number(cs.opacity) > 0.05 && parseFloat(cs.fontSize || "12") >= 4;
      shown.set(el, ok);
      return ok;
    };
    const boxes = new Map();
    const boxOf = (el) => { let b = boxes.get(el); if (!b) { b = el.getBoundingClientRect(); boxes.set(el, b); } return b; };
    const BLOCK = "p,div,li,h1,h2,h3,h4,h5,h6,td,th,pre,blockquote,section,article,tr,dd,dt,figcaption,header,footer,main,aside,nav,ul,ol,table,label";
    let text = "";
    let linkChars = 0;
    let codeChars = 0;
    let codeText = "";
    let codeLang = "";
    let lastBlock = null;
    let lastCodeBlock = null;
    const langs = new Map();
    const rng = D.createRange();
    const walker = D.createTreeWalker(D.body || D.documentElement, NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        const p = n.parentElement;
        if (!p || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|TEXTAREA|OPTION|SELECT)$/.test(p.tagName)) return NodeFilter.FILTER_REJECT;
        return n.textContent.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      },
    });
    let n;
    let visited = 0;
    while ((n = walker.nextNode()) && text.length < TEXT_CAP / 10 && visited < 30000) {
      visited++;
      const p = n.parentElement;
      if (!hits(boxOf(p)) || !isShown(p)) continue;
      rng.selectNodeContents(n);
      const rects = [...rng.getClientRects()].filter((b) => b.width > 0);
      if (!rects.some(hits)) continue;
      const inCode = p.closest("pre,code");
      const raw = n.textContent;
      let part;
      if (rects.every(centerIn)) part = raw;
      else {
        // Partly inside: keep the words whose box centre is in the area.
        const out = [];
        const re = /\S+/g;
        let m;
        let count = 0;
        let lastEnd = -1;
        while ((m = re.exec(raw)) && count++ < 4000) {
          rng.setStart(n, m.index);
          rng.setEnd(n, m.index + m[0].length);
          const wb = rng.getBoundingClientRect();
          if (wb.width > 0 && centerIn(wb)) {
            out.push((lastEnd >= 0 && inCode ? raw.slice(lastEnd, m.index) : out.length ? " " : "") + m[0]);
            lastEnd = m.index + m[0].length;
          }
        }
        part = out.join("");
      }
      if (!part.trim()) continue;
      const block = p.closest(BLOCK);
      const sep = text && block !== lastBlock ? "\n" : text && !/\s$/.test(text) && !/^\s/.test(part) ? " " : "";
      lastBlock = block;
      const piece = inCode ? part : part.replace(/\s+/g, " ");
      text += sep + piece;
      if (p.closest("a[href]")) linkChars += piece.trim().length;
      if (inCode) {
        const cb = inCode.closest("pre") || inCode;
        codeText += (codeText && cb !== lastCodeBlock && !codeText.endsWith("\n") ? "\n" : "") + part;
        lastCodeBlock = cb;
        codeChars += part.trim().length;
        if (!codeLang) {
          const cls = `${cb.className || ""} ${(cb.querySelector && cb.querySelector("code") || {}).className || ""} ${inCode.className || ""}`;
          const m2 = /(?:language|lang|highlight-source)-([a-z0-9+#]+)/i.exec(cls) || /\bhljs ([a-z0-9]+)/i.exec(cls);
          if (m2) codeLang = m2[1].toLowerCase();
        }
      }
      const lg = (p.closest("[lang]") || D.documentElement).getAttribute("lang") || "";
      langs.set(lg, (langs.get(lg) || 0) + piece.length);
    }
    text = clip(text.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim(), 20000);
    let lang = "";
    let most = 0;
    for (const [k, v] of langs) if (v > most) { most = v; lang = k; }

    const links = [...D.querySelectorAll("a[href]")]
      .filter((el) => { const b = boxOf(el); return hits(b) && centerIn(b) && isShown(el); })
      .slice(0, 200)
      .map((el) => ({ href: String(el.href).slice(0, 2048), text: clip(clean(el.innerText || el.getAttribute("aria-label") || ""), 200) }))
      .filter((l) => l.href && !/^javascript:/i.test(l.href));

    const images = [...D.querySelectorAll("img,canvas,svg,[role=img]")]
      .filter((el) => { const b = boxOf(el); return b.width >= 24 && b.height >= 24 && hits(b) && isShown(el) && !(el.closest("svg") && el.tagName !== "svg" && el.closest("svg") !== el); })
      .slice(0, 60)
      .map((el) => {
        const o = MS.overlap(a, toR(boxOf(el)));
        const fig = el.closest("figure");
        const cap = fig && fig.querySelector("figcaption");
        return {
          tag: el.tagName.toLowerCase(),
          src: el.tagName === "IMG" ? String(el.currentSrc || el.src || "").slice(0, 2048) : "",
          alt: clip(clean(el.getAttribute("alt") || el.getAttribute("aria-label") || (cap && cap.textContent) || ""), 300),
          w: Math.round(boxOf(el).width), h: Math.round(boxOf(el).height),
          cover: Math.round(o.cover * 100) / 100, seen: Math.round(o.seen * 100) / 100,
        };
      })
      .filter((im) => im.seen >= 0.3 || im.cover >= 0.1);

    const ytPage = /(^|\.)youtube\.com$/.test(location.hostname) && location.pathname === "/watch";
    const videos = [...D.querySelectorAll("video,iframe")]
      .filter((el) => (el.tagName === "VIDEO" || /youtube\.com\/embed|youtube-nocookie\.com\/embed|player\.vimeo\.com/.test(el.src || "")) && hits(boxOf(el)) && isShown(el))
      .slice(0, 6)
      .map((el) => {
        const o = MS.overlap(a, toR(boxOf(el)));
        const isV = el.tagName === "VIDEO";
        return {
          tag: el.tagName.toLowerCase(),
          src: isV ? String(el.currentSrc || el.src || "").slice(0, 2048) : String(el.src).slice(0, 2048),
          youtube: isV ? ytPage : /youtube/.test(el.src),
          captions: isV ? !!(el.textTracks && el.textTracks.length) : false,
          time: isV ? Math.round(el.currentTime || 0) : 0,
          duration: isV && isFinite(el.duration) ? Math.round(el.duration) : 0,
          pipBlocked: isV ? !!el.disablePictureInPicture : true,
          cover: Math.round(o.cover * 100) / 100, seen: Math.round(o.seen * 100) / 100,
        };
      })
      .filter((v) => v.cover >= 0.05 || v.seen >= 0.3);

    const tables = [...D.querySelectorAll("table,[role=table],[role=grid]")]
      .filter((el) => hits(boxOf(el)) && isShown(el) && !el.parentElement.closest("table"))
      .slice(0, 4)
      .map((el) => {
        const rows = [...el.querySelectorAll("tr,[role=row]")].filter((tr) => tr.closest("table,[role=table],[role=grid]") === el && hits(boxOf(tr))).slice(0, 200);
        const cells = rows
          .map((tr) => [...tr.querySelectorAll("th,td,[role=cell],[role=gridcell],[role=columnheader]")].filter((c) => { const b = boxOf(c); return hits(b) && centerIn(b); }).slice(0, 30).map((c) => clip(clean(c.innerText), 400)))
          .filter((r) => r.length);
        const chars = cells.reduce((s, r) => s + r.join("").length, 0);
        return { rows: cells.length, cols: cells.reduce((m, r) => Math.max(m, r.length), 0), chars, cells };
      })
      .filter((t) => t.rows);

    const password = [...D.querySelectorAll('input[type="password"]')].some((el) => hits(boxOf(el)) && isShown(el));
    return {
      text, words: MS.countWords(text), chars: text.length, lang, links, linkChars,
      images, videos, tables, password,
      code: codeChars ? { chars: codeChars, lang: codeLang, text: clip(codeText.replace(/^\n+|\s+$/g, ""), 20000) } : null,
    };
  }

  function magicShow(area, how) {
    if (!MS) return;
    if (!magicHost) magicArm();
    magicArea = area;
    magicDraw(area);
    const t0 = performance.now();
    const sense = senseArea(area);
    magicStats.senseMs = Math.round(performance.now() - t0);
    const set = MS.actionsFor(sense, { __proto__: null, ai: magicAi, transcripts: magicTranscripts, userLang: navigator.language || "en" });
    magicSet = { kind: set.kind, label: set.label, rows: listOf(set.rows, (r) => r.id), more: listOf(set.more, (r) => r.id), labels: listOf(set.rows, (r) => r.label), password: !!sense.password, words: sense.words };
    magicStats.last = `${how}:${set.kind}`;
    const snippet = set.kind === "link" ? (sense.links[0] || {}).href || ""
      : set.kind === "image" ? (sense.images.slice().sort((x, y) => y.cover - x.cover)[0] || {}).alt || ""
      : set.kind === "video" ? D.title
      : set.kind === "code" && sense.code ? sense.code.text.split("\n").find((l) => l.trim()) || ""
      : sense.text.replace(/\s+/g, " ");
    const row = (r, i) => `<button role="menuitem" data-id="${r.id}" data-i="${i}">${menuIcon(r.icon)}<span class="l">${esc(r.label)}</span><span class="kb">${r.key}</span></button>`;
    const f = dom.element(D, "div");
    dom.attr(f, "class", "f");
    dom.attr(f, "role", "menu");
    dom.attr(f, "aria-label", `Lens Magic: ${set.label}`);
    const rowsHtml = (list, from) => joined(listOf(list, (r, i) => row(r, from + i)), "");
    lensDom.fill(f, `<div class="hd"><span class="orb"></span><span class="k">${esc(set.label)}</span></div>${snippet ? `<div class="sn">${esc(clip(snippet, 140))}</div>` : ""}${sense.password ? '<div class="note">A password field is in this area. Lens left it out.</div>' : ""}${rowsHtml(set.rows, 0)}${set.more.length ? `<hr><button class="more" data-more="1">${icon("sparkles")}<span class="l">More (${set.more.length})</span><span class="kb">\u2026</span></button><div class="mr" hidden>${rowsHtml(set.more, set.rows.length)}</div>` : ""}`);
    const host = magicHost;
    dom.append(magicParts.root, f);
    const place = (left) => {
      const pos = MS.flyoutPosition(area, { w: 252, h: heightOf(f) || 320 }, { w: viewWidth(W), h: viewHeight(W) });
      if (left) css(f, "left", `${pos.x}px`);
      css(f, "top", `${pos.y}px`);
    };
    place(true);
    const runId = (id) => {
      const area0 = magicArea;
      if (!area0 || magicHost !== host) return;
      magicClose();
      swallowUntil = 0;
      const vid = sense.videos[0];
      const img = sense.images.slice().sort((x, y) => y.cover - x.cover)[0];
      const tab = sense.tables.slice().sort((x, y) => y.chars - x.chars)[0];
      tell({
        action: "magic:" + id,
        selection: sense.code && (id === "copy_code" || id === "explain_code" || id === "review_code") ? sense.code.text : sense.text,
        linkUrl: (sense.links[0] || {}).href || "",
        imageUrl: (img && img.src) || "",
        hasVideo: !!vid,
        isYouTube: !!(vid && vid.youtube),
        videoTime: vid ? vid.time : null,
        magic: {
          __proto__: null,
          kind: set.kind, label: set.label,
          rect: { __proto__: null, x: Math.round(area0.x), y: Math.round(area0.y), w: Math.round(area0.w), h: Math.round(area0.h) },
          dpr: W.devicePixelRatio || 1, vw: viewWidth(W), vh: viewHeight(W),
          lang: sense.lang, words: sense.words,
          code: sense.code ? { __proto__: null, lang: sense.code.lang, text: sense.code.text } : null,
          table: tab ? tab.cells : null,
          links: sense.links.slice(0, 100),
          image: img ? { __proto__: null, src: img.src, alt: img.alt } : null,
          video: vid ? { __proto__: null, src: vid.src, time: vid.time, youtube: vid.youtube } : null,
        },
      });
      if (id === "pip") { const v = D.querySelector("video"); v && v.requestPictureInPicture && v.requestPictureInPicture().catch(() => {}); }
    };
    // Each button with the row it was drawn for; More sits between the two lists.
    const buttons = findAllIn(f, "button");
    const pair = (r, i) => { const button = buttons[i]; hear(button, "click", () => runId(r.id)); return { button, id: r.id }; };
    const n = set.rows.length;
    const shown = listOf(set.rows, pair);
    if (set.more.length) {
      const rest = listOf(set.more, (r, i) => pair(r, n + 1 + i));
      hear(buttons[n], "click", () => {
        each(rest, (p) => put(shown, p));
        unset(findIn(f, ".mr"), "hidden");
        removeEl(buttons[n]);
        place(false);
      });
    }
    magicFocus = 0;
    const focus = (i) => {
      if (!shown.length) return;
      magicFocus = (i + shown.length) % shown.length;
      each(shown, (p, j) => dom.attr(p.button, "class", j === magicFocus ? "on" : ""));
      focusOn(shown[magicFocus].button, { __proto__: null, preventScroll: true });
    };
    magicKeys = (e) => {
      const key = keyName(e);
      if (key === "ArrowDown" || key === "ArrowUp") { prevent(e); focus(magicFocus + (key === "ArrowDown" ? 1 : -1)); return; }
      if (key === "Enter") { prevent(e); if (shown[magicFocus]) runId(shown[magicFocus].id); return; }
      for (let i = 0; i < n; i++) if (key && set.rows[i].key === key) { prevent(e); runId(set.rows[i].id); return; }
    };
    focus(0);
  }

  // Pointer wiring. Registered before the Lens menu's listener so a swallowed menu never opens.
  const magicStep = (ev) => {
    const r = MS.step(gs, ev, { holdMs: magicHoldMs });
    gs = r[0];
    return r[1];
  };
  hear(W, "pointerdown", (e) => {
    if (!MS || !magicOn) return;
    const button = mouse.button(e);
    if (button === 2 && ours(aim(e)) && magicHost) {
      // Right-click on the open flyout or the dimmed page: close Magic, eat that menu.
      magicClose();
      swallowUntil = timeNow() + 1500;
      return;
    }
    if (button === 2 && !mouse.shift(e) && !ours(aim(e))) {
      if (magicArea) magicClose();
      if (holdTimer) notLater(holdTimer);
      gs = MS.IDLE;
      deferredMenu = null;
      const t0 = when(e);
      magicStep({ type: "down", button: "right", x: mouse.x(e), y: mouse.y(e), t: t0 });
      holdTimer = later(() => {
        holdTimer = 0;
        const res = magicStep({ type: "tick", t: t0 + magicHoldMs });
        if (res.kind === "armed") magicArm();
      }, magicHoldMs);
    } else if (gs && gs.phase !== "idle" && button === 0) {
      magicCancel();
    }
  }, true);
  hear(W, "pointermove", (e) => {
    if (!MS || !gs || gs.phase === "idle" || gs.phase === "passthrough") return;
    const res = magicStep({ type: "move", x: mouse.x(e), y: mouse.y(e), t: when(e) });
    if (res.kind === "passthrough") {
      if (holdTimer) { notLater(holdTimer); holdTimer = 0; }
      if (deferredMenu) { const d = deferredMenu; deferredMenu = null; if (menuEnabled) openMenuSafe(d); }
      return;
    }
    if (res.kind === "armed") magicArm();
    if (gs.phase === "grabbing") { prevent(e); magicDraw(gs.rect); }
  }, true);
  hear(W, "pointerup", (e) => {
    // The menu that Windows sends right after this release belongs to the gesture: eat it, but
    // never hold on to a swallow longer than that.
    if (mouse.button(e) === 2 && swallowUntil > timeNow()) swallowUntil = timeNow() + 400;
    if (!MS || !gs || gs.phase === "idle" || mouse.button(e) !== 2) return;
    if (holdTimer) { notLater(holdTimer); holdTimer = 0; }
    const res = magicStep({ type: "up", x: mouse.x(e), y: mouse.y(e), t: when(e) });
    if (res.kind === "click") {
      magicStats.clicks++;
      // Platforms that send the menu on press (not Windows) had it held back: open it now.
      if (deferredMenu) { const d = deferredMenu; deferredMenu = null; if (menuEnabled) openMenuSafe(d); }
      return;
    }
    if (res.kind === "hold") {
      magicStats.holds++;
      prevent(e);
      swallowUntil = timeNow() + 400;
      magicShow(pickAt(res.x, res.y), "hold");
    } else if (res.kind === "grab") {
      magicStats.grabs++;
      prevent(e);
      swallowUntil = timeNow() + 400;
      magicShow(res.rect, "grab");
    }
  }, true);
  hear(W, "contextmenu", (e) => {
    if (!MS || !magicOn || mouse.shift(e)) return;
    if (timeNow() < swallowUntil) {
      prevent(e);
      haltAll(e);
      swallowUntil = 0;
      return;
    }
    // A menu sent on press (Linux, macOS) while a hold may still start waits for the release: the
    // window's bubble listener below holds it (after the site had its chance to draw its own).
  }, true);
  hear(W, "keydown", (e) => {
    if (keyName(e) === "Escape" && (magicHost || (gs && gs.phase !== "idle"))) {
      if (magicArea) { prevent(e); swallowUntil = 0; }
      magicCancel();
    } else if (magicKeys && aim(e) === magicHost) magicKeys(e);
  }, true);
  addEventListener("blur", () => { if (gs && gs.phase !== "idle" && gs.phase !== "passthrough") magicCancel(); });
  addEventListener("scroll", () => { if (magicArea) magicClose(); }, { passive: true });

  // Bubble phase on the window: a site that draws its own menu (Docs, Figma, a game) cancels the
  // event first, and keeps its menu.
  hear(W, "contextmenu", (e) => {
    if (!menuEnabled || mouse.shift(e) || e.defaultPrevented) return;
    if (MS && magicOn && gs && gs.phase === "pressed") {
      prevent(e);
      deferredMenu = spotOf(e);
      return;
    }
    // The page's own menu is cancelled only once Lens's is showing.
    if (openMenuSafe(spotOf(e))) prevent(e);
  });
  addEventListener("mousedown", (e) => { if (menuHost && aim(e) !== menuHost) closeMenu(); }, true);
  hear(W, "keydown", (e) => { if (menuHost && keyName(e) === "Escape") { prevent(e); closeMenu(true); } else menuKey(e); }, true);
  addEventListener("blur", () => { if (menuSettled()) closeMenu(); });
  addEventListener("resize", () => { if (menuSettled()) closeMenu(); });
  addEventListener("scroll", () => closeMenu(), { passive: true });

  // ---- Find in page (page_find.js is the matcher; docs/plans/find-and-share.md) ----
  // Every match is painted with the CSS Custom Highlight API (::highlight), so nothing is added
  // to the page's DOM and React pages never notice. The current match is a second, stronger
  // highlight and is scrolled into view. The text is walked again only when the query, the case
  // or the page changed.
  const PF = W.LensPageFind || null;
  const HL = typeof CSS !== "undefined" && CSS.highlights && typeof W.Highlight === "function";
  const findState = { q: "", matchCase: false, ranges: [], index: -1, capped: false, stale: true };
  let findStyle = null;
  let findWatch = null;
  const SKIP_TEXT = /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|TEXTAREA|SELECT|OPTION|SVG|CANVAS|IFRAME|OBJECT|HEAD|TITLE|LENS-MENU)$/;
  const INLINE = /^(inline|inline-block|inline-flex|inline-grid|contents|ruby|ruby-text)$/;
  function findStyles() {
    if (findStyle && findStyle.isConnected) return;
    findStyle = natCreate.call(D, "style");
    // Chrome's own find colours, so the page reads the same in Lens.
    textSetter.call(findStyle, "::highlight(lens-find){background-color:rgba(255,213,0,.55);color:inherit}::highlight(lens-find-current){background-color:#ff9632;color:#000}");
    if (D.documentElement) natAppend.call(D.documentElement, findStyle);
  }
  function findWalk() {
    // Text nodes in reading order, null where a block starts or ends, hidden ones left out.
    const chunks = [];
    const nodes = [];
    if (!D.body) return { chunks, nodes };
    const shown = new Map();
    const isShown = (el) => {
      if (shown.has(el)) return shown.get(el);
      let ok = true;
      if (el.checkVisibility) ok = el.checkVisibility({ checkVisibilityCSS: true });
      else { const cs = getComputedStyle(el); ok = cs.display !== "none" && cs.visibility !== "hidden"; }
      shown.set(el, ok);
      return ok;
    };
    const blockOf = (el) => {
      for (let e = el; e && e !== D.body; e = e.parentElement) {
        if (!INLINE.test(getComputedStyle(e).display)) return e;
      }
      return D.body;
    };
    const tw = D.createTreeWalker(D.body, NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        const p = n.parentElement;
        if (!p || !n.nodeValue || !/\S/.test(n.nodeValue)) return NodeFilter.FILTER_REJECT;
        for (let e = p; e && e !== D.body; e = e.parentElement) if (SKIP_TEXT.test(e.tagName.toUpperCase())) return NodeFilter.FILTER_REJECT;
        return isShown(p) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      },
    });
    let block = null;
    let n;
    let count = 0;
    while ((n = tw.nextNode()) && count < 60000) {
      const b = blockOf(n.parentElement);
      if (block && b !== block) { chunks.push(null); nodes.push(null); }
      block = b;
      chunks.push(n.nodeValue);
      nodes.push(n);
      count++;
    }
    return { chunks, nodes };
  }
  function findPaint() {
    if (!HL) return;
    findStyles();
    CSS.highlights.set("lens-find", new W.Highlight(...findState.ranges));
    const cur = findState.ranges[findState.index];
    const h = cur ? new W.Highlight(cur) : new W.Highlight();
    h.priority = 1;
    CSS.highlights.set("lens-find-current", h);
  }
  function findClear() {
    if (HL) { CSS.highlights.delete("lens-find"); CSS.highlights.delete("lens-find-current"); }
    if (findWatch) { findWatch.disconnect(); findWatch = null; }
    findState.q = ""; findState.ranges = []; findState.index = -1; findState.capped = false; findState.stale = true;
  }
  function findReveal(r) {
    if (!r) return;
    const box = r.getBoundingClientRect();
    const inView = box.height > 0 && box.top >= 0 && box.bottom <= innerHeight && box.left >= 0 && box.right <= innerWidth;
    if (inView) return;
    const el = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement;
    // Instant, like every browser's find: a long smooth scroll per keystroke would lag behind.
    if (el && el.scrollIntoView) el.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
  }
  function findRun(text) {
    const { chunks, nodes } = findWalk();
    const res = PF ? PF.search(chunks, text, { matchCase: findState.matchCase }) : { matches: [], capped: false };
    const ranges = [];
    for (const m of res.matches) {
      try {
        const r = new Range();
        r.setStart(nodes[m.start[0]], m.start[1]);
        r.setEnd(nodes[m.end[0]], m.end[1]);
        ranges.push(r);
      } catch (_) {}
    }
    findState.ranges = ranges;
    findState.capped = res.capped;
    findState.stale = false;
    // The page changing under an open find bar makes the next step walk the text again.
    if (!findWatch && D.body && W.MutationObserver) {
      findWatch = new MutationObserver(() => { findState.stale = true; });
      findWatch.observe(D.body, { childList: true, subtree: true, characterData: true });
    }
  }
  // The first match at or below the top of the window, so typing doesn't jump back up the page.
  function findFirstInView() {
    for (let i = 0; i < findState.ranges.length; i++) {
      const b = findState.ranges[i].getBoundingClientRect();
      if (b.bottom >= 0 && (b.width || b.height)) return i;
    }
    return findState.ranges.length ? 0 : -1;
  }
  /**
   * c: { text, back, step (move to the next or previous match), matchCase, clear, select }.
   * Without `step` it refines: walks the text for the new query and picks the first match in view.
   * `clear` removes every highlight; with `select` the current match is left selected (Ctrl+C copies it).
   */
  function find(c) {
    if (c.clear) {
      const cur = findState.ranges[findState.index];
      if (c.select && cur) { try { const s = W.getSelection(); s.removeAllRanges(); s.addRange(cur); } catch (_) {} }
      findClear();
      return { ok: true, found: false, total: 0, index: 0 };
    }
    const text = clip(String(c.text || ""), 200);
    const matchCase = !!c.matchCase;
    if (!text.trim()) { findClear(); return { ok: true, found: false, total: 0, index: 0 }; }
    const same = text === findState.q && matchCase === findState.matchCase;
    findState.matchCase = matchCase;
    if (!HL) {
      // No highlight API (very old engines): the browser's own find, one match at a time.
      const found = W.find ? W.find(text, matchCase, !!c.back, true, false, false, false) : false;
      findState.q = text;
      return { ok: true, found, total: found ? 1 : 0, index: found ? 1 : 0 };
    }
    if (c.step && same && findState.ranges.length) {
      if (findState.stale) {
        const was = findState.ranges[findState.index];
        findRun(text);
        // Carry on from the match you were on, even though the page changed around it.
        let near = -1, kept = false;
        if (was) {
          for (let i = 0; i < findState.ranges.length; i++) {
            let cmp;
            try { cmp = findState.ranges[i].compareBoundaryPoints(Range.START_TO_START, was); } catch (_) { break; }
            if (cmp >= 0) { near = i; kept = cmp === 0; break; }
          }
        }
        if (near < 0) findState.index = c.back ? 0 : findState.ranges.length - 1;
        else findState.index = c.back || kept ? near : near - 1;
      }
      findState.index = PF.step(findState.index, findState.ranges.length, !!c.back);
    } else {
      findState.q = text;
      findRun(text);
      findState.index = findFirstInView();
    }
    findPaint();
    findReveal(findState.ranges[findState.index]);
    const total = findState.ranges.length;
    return { ok: true, found: total > 0, total, index: total ? findState.index + 1 : 0, capped: findState.capped };
  }

  // In-page Lens marks hand their choice to Lens through the same queue as the right-click menu,
  // with the key Lens gave them (marks.js), so only a press on a mark gets here.
  // Only "mark:<id>" actions; Lens Browser maps them to safe flows (Shelf, panels, Command
  // prefilled for the person to confirm).
  Object.defineProperty(W, "__lensMarkEvent", {
    value: (id, ctx, key) => {
      if (!learnKeyed(key) || !/^[a-z][a-z-]{1,24}$/.test(String(id))) return;
      const c = ctx || {};
      const vid = D.querySelector("video");
      tell({ action: "mark:" + id, selection: String(c.text || c.request || "").slice(0, 20000), linkUrl: String(c.url || "").slice(0, 2000), hasVideo: !!vid, isYouTube: /(^|\.)youtube\.com$/.test(location.hostname), videoTime: vid ? vid.currentTime : null });
    },
    writable: false, configurable: false, enumerable: false,
  });

  // ---- Site buttons (site_actions.js, injected right after this script) ----
  // One hand-off: site_actions.js takes the port in the same script run, before any page script
  // exists, and the property is gone after that first read. Only the site-button ids below can be
  // queued through it, and Lens checks every one again before acting.
  const SITE_IDS = ["yt_transcript", "yt_transcript_download", "yt_summarize", "yt_video_setup", "media_download", "post_copy", "post_summarize"];
  let siteOn = true;
  let videoSaves = false;
  let siteListener = null;
  let siteStatus = null;
  let sitePortTaken = false;
  // What a press on Lens's own buttons needs, for the scripts that take a port (they load with this
  // one): the same trusted-only listener, and the natives a page can't get between.
  const kit = Object.freeze({ on, hear, halt, prevent, attach, dom, later, then: method(Promise, "then") });
  const sitePort = Object.freeze({
    kit,
    push(id, ctx) {
      if (!SITE_IDS.includes(id)) return;
      const c = ctx || {};
      const vid = D.querySelector("video");
      tell({ action: id, selection: clip(String(c.text || ""), 20000), linkUrl: clip(String(c.url || ""), 2000), hasVideo: !!c.hasVideo, isYouTube: /(^|\.)youtube\.com$/.test(location.hostname), videoTime: vid ? vid.currentTime : null, copied: !!c.copied });
    },
    settings: () => ({ on: siteOn, ai: aiItems, transcripts: transcriptItems, videoSaves, mark: LENS_MARK }),
    listen(fn) { siteListener = typeof fn === "function" ? fn : null; },
    // Lens's markup without an HTML sink (lensDom above).
    fill: (target, html) => lensDom.fill(target, html),
    status(fn) { siteStatus = typeof fn === "function" ? fn : null; },
  });
  Object.defineProperty(W, "__lensSitePort", {
    configurable: true,
    enumerable: false,
    get() {
      delete W.__lensSitePort;
      if (sitePortTaken) return undefined;
      sitePortTaken = true;
      return sitePort;
    },
  });

  // ---- Language learning (learn_page.js, injected right after the site buttons) ----
  // The same one-time hand-off as the site buttons. Settings › Languages arrive with the "menu" op
  // (`learn`); translations Lens Magic made come back with the "learn" op. Only the kinds below
  // can be queued, and Lens checks each again (src/browser/learn.ts).
  //
  // The ops that change something in Lens carry the key Lens filled in here when it built this
  // script (new every time Lens starts, host.rs `page_agent_script`).
  const LEARN_KEY = "" /*__LENS_LEARN_KEY__*/;
  const learnKeyed = (k) => LEARN_KEY !== "" && k === LEARN_KEY;
  const LEARN_KINDS = ["learn_translate", "learn_save", "learn_known", "learn_never"];
  let learnSettings = { on: false, translate: "off" };
  let learnListener = null;
  let learnInbox = null;
  let learnStatus = null;
  let learnAct = null;
  let learnPortTaken = false;
  const learnPort = Object.freeze({
    kit,
    push(kind, payload) {
      if (!LEARN_KINDS.includes(kind)) return;
      let body = "";
      try { body = JSONs(payload || {}); } catch (_) { return; }
      if (body.length > 20000) return;
      tell({ action: kind, selection: body });
    },
    settings: () => learnSettings,
    listen(fn) { learnListener = typeof fn === "function" ? fn : null; },
    fill: (target, html) => lensDom.fill(target, html),
    inbox(fn) { learnInbox = typeof fn === "function" ? fn : null; },
    status(fn) { learnStatus = typeof fn === "function" ? fn : null; },
    act(fn) { learnAct = typeof fn === "function" ? fn : null; },
  });
  Object.defineProperty(W, "__lensLearnPort", {
    configurable: true,
    enumerable: false,
    get() {
      delete W.__lensLearnPort;
      if (learnPortTaken) return undefined;
      learnPortTaken = true;
      return learnPort;
    },
  });
  const setLearn = (s) => {
    if (!s || typeof s !== "object") return;
    learnSettings = s;
    if (learnListener) { try { learnListener(s); } catch (_) {} }
  };

  const handlers = {
    __proto__: null,
    snapshot: () => snapshot(),
    compact: (c) => compact(c.max),
    readable: () => ({ url: location.href, title: D.title, text: readable() }),
    describe: (c) => describe(Number(c.ref)),
    act: (c) => act(c.action || {}),
    status: () => status(),
    // The build loop: the page's console since it loaded (newest `limit`), and which document this is.
    console: (c) => conRead(c),
    loadInfo: () => ({ doc: DOC_ID, ready: D.readyState }),
    captionsStart: (c) => { startCaptions(String(c.job), String(c.lang || "en")); return { ok: true }; },
    job: (c) => { const r = jobs.get(String(c.job)); if (r && r.done) jobs.delete(String(c.job)); return r || { done: false }; },
    seek: (c) => { const v = D.querySelector("video"); if (v) v.currentTime = Math.max(0, Number(c.t) || 0); return { ok: !!v }; },
    mute: (c) => { muted = !!c.on; for (const m of media()) m.muted = muted; return { ok: true }; },
    media: (c) => {
      const m = media().find((x) => !x.paused) || media()[0];
      if (!m) return { ok: false };
      if (c.action === "toggle") { if (m.paused) m.play().catch(() => {}); else m.pause(); }
      return { ok: true, playing: !m.paused, title: D.title };
    },
    paste: (c) => pasteText(clip(String(c.text || ""), 1000000)),
    // What the right-click menu showed last (the parity check; its shadow root is closed).
    menuStatus: () => ({ on: menuEnabled, open: !!menuHost, seen: !!menuSeen && menuSeen(), ...menuStats }),
    pip: () => { const v = D.querySelector("video"); if (!v || !v.requestPictureInPicture) return { ok: false }; v.requestPictureInPicture().catch(() => {}); return { ok: true }; },
    pipState: () => ({ ok: true, on: !!D.pictureInPictureElement }),
    find: (c) => find(c),
    // Ctrl+P from the frame and the command palette's Print (the page handles its own Ctrl+P in
    // the key listener above).
    print: () => { setTimeout(() => W.print(), 0); return { ok: true }; },
    menu: (said) => {
      const c = { __proto__: null, ...said };
      if (!learnKeyed(c.learnKey)) return { ok: false };
      menuEnabled = !!c.on; aiItems = c.ai !== false; transcriptItems = c.transcripts !== false; if (!menuEnabled) closeMenu();
      if (typeof c.magic === "boolean") { magicOn = c.magic; if (!magicOn) magicCancel(); }
      if (c.holdMs) magicHoldMs = Math.max(200, Math.min(1200, Number(c.holdMs) || 400));
      magicAi = c.ai !== false; magicTranscripts = c.transcripts !== false;
      siteOn = typeof c.site === "boolean" ? c.site : menuEnabled; videoSaves = c.videoSaves === true;
      if (siteListener) { try { siteListener(); } catch (_) {} }
      if (c.learn && learnKeyed(c.learnKey)) setLearn(c.learn);
      return { ok: true };
    },
    // Language learning: a translation Lens Magic made (`reply`), or a page action from the frame
    // and the parity check ("translate", "original", "card"). Only with Lens's key.
    learn: (c) => {
      if (!learnKeyed(c.key)) return { ok: false };
      if (c.reply && typeof c.reply === "object" && learnInbox) { try { learnInbox(c.reply); } catch (_) {} }
      if (typeof c.act === "string" && learnAct) { try { learnAct(c.act); } catch (_) {} }
      return { ok: true };
    },
    learnStatus: () => (learnStatus ? learnStatus() : { loaded: false }),
    // What the flyout shows right now (Lens's E2E and the parity check; the flyout's shadow root is closed).
    magicStatus: () => {
      const ov = magicParts && magicParts.ov;
      return { on: magicOn && !!MS, holdMs: magicHoldMs, phase: gs ? gs.phase : "off", armed: !!magicHost, open: !!magicArea, cursor: ov ? styleNow(ov).cursor : "", area: magicArea, flyout: magicArea ? magicSet : null, ...magicStats };
    },
    // What the site buttons show right now (the parity check; their shadow root is closed).
    siteStatus: () => (siteStatus ? siteStatus() : { loaded: false }),
    scrollTo: (c) => { W.scrollTo(0, Number(c.y) || 0); return { ok: true }; },
    back: () => { history.back(); return { ok: true }; },
    forward: () => { history.forward(); return { ok: true }; },
    stop: () => { W.stop(); return { ok: true }; },
  };

  // Ad blocking's element hiding: Lens sends the page's selectors as one style sheet (op
  // "cosmetic") when the document starts and checks again when it has loaded. A shadow root can't
  // style the page, so this is a plain <style> on <html>, put back if the page rebuilds its DOM.
  let adCss = "";
  let adStyle = null;
  const placeAdStyle = () => {
    const root = D.documentElement;
    if (!adCss) {
      if (adStyle && adStyle.parentNode) adStyle.parentNode.removeChild(adStyle);
      return false;
    }
    if (!root) return false;
    if (!adStyle) adStyle = natCreate.call(D, "style");
    if (adStyle.textContent !== adCss) textSetter.call(adStyle, adCss);
    if (adStyle.parentNode !== root) natAppend.call(root, adStyle);
    return true;
  };
  D.addEventListener("DOMContentLoaded", placeAdStyle, true);
  W.addEventListener("load", placeAdStyle, true);
  handlers.cosmetic = (c) => {
    if (typeof c.css === "string") adCss = clip(c.css, 4000000);
    return { on: placeAdStyle() };
  };

  // ---- Per-tab volume and boost (docs/plans/tab-tools.md) ----
  // Nothing happens until the person moves the tab's volume. Then each <video>/<audio> goes
  // through one AudioContext → GainNode (0–3×), new media too. A MediaElementSource on media from
  // another origin without CORS plays silence, so that media falls back to el.volume (at most
  // 100 %). The context only routes once it's running: until the page has had a click or key,
  // media keeps el.volume and routing is tried again on the next press.
  let volPct = 100;
  let audioCtx = null;
  let gainNode = null;
  let volWatch = null;
  const routed = new WeakSet();
  const AC = W.AudioContext || W.webkitAudioContext;
  const routable = (m) => {
    if (m.crossOrigin) return true;
    const src = m.currentSrc || m.src || "";
    if (!src || /^(blob|data):/i.test(src)) return true;
    try { return new URL(src, location.href).origin === location.origin; } catch (_) { return false; }
  };
  const volumeOne = (m) => {
    const g = volPct / 100;
    if (routed.has(m)) return;
    if (audioCtx && audioCtx.state === "running" && gainNode && routable(m)) {
      try {
        audioCtx.createMediaElementSource(m).connect(gainNode);
        routed.add(m);
        if (m.__lensVolSet) m.volume = 1;
        return;
      } catch (_) { /* already owned by the page's own audio graph */ }
    }
    m.volume = Math.min(1, g);
    m.__lensVolSet = true;
  };
  const volumeAll = () => { for (const m of media()) volumeOne(m); };
  const retryRoute = () => {
    if (!audioCtx || audioCtx.state === "running") return;
    audioCtx.resume().then(volumeAll, () => {});
  };
  handlers.volume = (c) => {
    volPct = Math.max(0, Math.min(300, Math.round(Number(c.pct))));
    if (!Number.isFinite(volPct)) volPct = 100;
    if (volPct === 100 && !audioCtx) { for (const m of media()) if (m.__lensVolSet) m.volume = 1; return { ok: true, routed: false }; }
    if (!audioCtx && AC) {
      try {
        audioCtx = new AC();
        gainNode = audioCtx.createGain();
        gainNode.connect(audioCtx.destination);
        addEventListener("pointerdown", retryRoute, true);
        addEventListener("keydown", retryRoute, true);
        addEventListener("play", retryRoute, true);
      } catch (_) { audioCtx = null; gainNode = null; }
    }
    if (gainNode) gainNode.gain.value = volPct / 100;
    if (audioCtx && audioCtx.state !== "running") {
      audioCtx.resume().then(volumeAll, () => {});
      setTimeout(volumeAll, 300);
    }
    volumeAll();
    if (!volWatch && D.documentElement) {
      volWatch = new MutationObserver(() => { if (volPct !== 100 || audioCtx) volumeAll(); });
      volWatch.observe(D.documentElement, { childList: true, subtree: true });
    }
    return { ok: true, routed: !!audioCtx && audioCtx.state === "running", count: media().length };
  };

  // ---- After a page has loaded (docs/plans/browser-performance.md, P4) ----
  // Lens used to ask a freshly loaded page five things in five script round trips, each a turn
  // of the engine's UI thread. One op now carries the menu settings, checks element hiding and
  // reads the status; `settle` sets the tab's volume and scroll in one more when either applies.
  handlers.afterLoad = (c) => ({ menu: handlers.menu(c.menu || {}), cosmetic: handlers.cosmetic({}), status: status() });
  handlers.settle = (c) => {
    if (c.volume != null) handlers.volume({ pct: c.volume });
    if (Number(c.y) > 0) W.scrollTo(0, Number(c.y));
    return { ok: true };
  };

  // ---- Read aloud (docs/plans/tab-tools.md) ----
  // Lens speaks; the page only lists its readable blocks and lights the sentence being read with
  // the CSS Custom Highlight API. No element is wrapped or changed.
  const READ_SEL = "p,li,h1,h2,h3,h4,h5,h6,blockquote,pre,dd,dt,figcaption,td,th";
  const READ_SKIP = "nav,header,footer,aside,script,style,noscript,[aria-hidden='true'],[hidden]";
  let readBlocks = [];
  let readStyle = null;
  const HLS = W.CSS && W.CSS.highlights;
  const READ_HL = W.Highlight;
  const textNodes = (el) => {
    const out = [];
    const w = D.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) out.push(n);
    return out;
  };
  const offsetIn = (el, node, off) => {
    let n = 0;
    for (const t of textNodes(el)) {
      if (t === node) return n + off;
      n += t.data.length;
    }
    return 0;
  };
  const rangeIn = (el, start, end) => {
    const r = D.createRange();
    let n = 0;
    let started = false;
    for (const t of textNodes(el)) {
      const len = t.data.length;
      if (!started && start <= n + len) { r.setStart(t, Math.max(0, start - n)); started = true; }
      if (started && end <= n + len) { r.setEnd(t, Math.max(0, end - n)); return r; }
      n += len;
    }
    return started ? r : null;
  };
  handlers.readPrep = () => {
    const root = D.querySelector("article, main, [role='main']") || D.body;
    if (!root) return { blocks: [], start: { block: 0, offset: 0 }, lang: "" };
    let els = [...root.querySelectorAll(READ_SEL)].filter((el) => !el.closest(READ_SKIP) && !el.querySelector(READ_SEL) && el.getClientRects().length > 0 && el.textContent.trim().length > 1);
    if (!els.length && root.textContent.trim()) els = [root];
    readBlocks = els.slice(0, 600);
    let start = { block: 0, offset: 0 };
    const sel = W.getSelection && W.getSelection();
    if (sel && sel.rangeCount && !sel.isCollapsed) {
      const r = sel.getRangeAt(0);
      const i = readBlocks.findIndex((el) => el.contains(r.startContainer));
      if (i >= 0) start = { block: i, offset: r.startContainer.nodeType === 3 ? offsetIn(readBlocks[i], r.startContainer, r.startOffset) : 0 };
    }
    return { blocks: readBlocks.map((el) => clip(el.textContent, 8000)), start, lang: (D.documentElement && D.documentElement.lang) || "", title: D.title };
  };
  handlers.readMark = (c) => {
    const el = readBlocks[Number(c.block)];
    if (!el || !el.isConnected || !HLS || !READ_HL) return { ok: false };
    const r = rangeIn(el, Number(c.start) || 0, Number(c.end) || 0);
    if (!r) return { ok: false };
    if (!readStyle) {
      readStyle = natCreate.call(D, "style");
      textSetter.call(readStyle, "::highlight(lens-read){background-color:rgba(255,200,40,.42);color:inherit}");
    }
    if (readStyle.parentNode !== D.documentElement) natAppend.call(D.documentElement, readStyle);
    HLS.set("lens-read", new READ_HL(r));
    const box = r.getBoundingClientRect();
    if (box.height && (box.top < 60 || box.bottom > W.innerHeight - 60)) {
      const calm = W.matchMedia && W.matchMedia("(prefers-reduced-motion: reduce)").matches;
      W.scrollBy({ top: box.top - W.innerHeight / 3, behavior: calm ? "auto" : "smooth" });
    }
    return { ok: true };
  };
  handlers.readClear = () => {
    if (HLS) HLS.delete("lens-read");
    return { ok: true };
  };

  const agent = Object.freeze({
    // Returns a JSON string. Lens matches `nonce` so a page can't pass off its own reply.
    run(nonce, cmd) {
      try {
        const c = { __proto__: null, ...(typeof cmd === "string" ? JSONp(cmd) : cmd) };
        // What the person chose since Lens last asked. Finished text already, and only for Lens.
        if (c.op === "events" && learnKeyed(c.key)) preview = c.glance === true;
        if (c.op === "events") return `{"nonce":${JSONs(nonce)},"ok":true,"data":${learnKeyed(c.key) ? collect() : "[]"},"error":null}`;
        const h = handlers[c.op];
        return JSONs({ nonce, ok: true, data: h ? h(c) : null, error: h ? null : "unknown_op" });
      } catch (e) {
        let why = "error";
        try { why = cutText(`${(e && e.message) || e}`, 0, 300); } catch (_) { /* an error that can't be read */ }
        return JSONs({ __proto__: null, nonce, ok: false, error: why });
      }
    },
  });
  Object.defineProperty(W, "__lensAgent", { value: agent, writable: false, configurable: false, enumerable: false });
})();
