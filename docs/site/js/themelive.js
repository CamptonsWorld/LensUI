// The Themes gallery's live desktops (js/themeshow.js). One small engine for all sixteen looks in
// js/themescenes.js: each scene's parts (windows, title bars, buttons, icons, dock items, lists) are named
// by selectors in LIVE below and stamped with data-tl. The art stays as drawn and stays inert; a clear,
// keyboard-friendly layer of real buttons sits on top and drives it. So a look keeps its own icons,
// folders, window chrome and wallpaper, and a window you open is a copy of that look's own window.

// What a window opened from an icon shows, by what was clicked.
const NAMES = {
  folder: ["Themes", "Wallpapers", "Projects", "Notes", "Music", "Photos"],
  image: ["Beach", "Harbour", "Dunes", "Ferry", "Picnic", "Old town"],
  music: ["Night drive", "Kiln light", "Golden hour", "Rain set", "Slow tide", "Side B"],
  globe: ["Start page", "Theme gallery", "Reading list", "Saved pages"],
  mail: ["Inbox", "Drafts", "Sent", "Archive"],
  doc: ["Ideas", "Theme notes", "Packing list", "Recipes"],
  gear: ["Appearance", "Dock", "Sounds", "Backdrops"],
  chat: ["Sam", "Riley", "Jo", "Theme club"],
  term: ["~/dots", "~/themes", "~/notes"],
  code: ["looks.json", "dock.css", "notes.md"],
  heart: ["Loved songs", "Loved photos", "Loved looks"],
  sun: ["Today", "Tomorrow", "This week"],
  bin: ["old-look.lenstheme", "draft.txt"],
};
const LABEL = { folder: "Files", image: "Photos", music: "Music", globe: "Browser", mail: "Mail", doc: "Notes", gear: "Settings", chat: "Chat", term: "Terminal", code: "Code", heart: "Loved", sun: "Weather", search: "Search", play: "Play" };
const keyOf = (el, label = "") => {
  const k = el.querySelector?.("[data-ic]")?.dataset.ic;
  if (k || !label) return k ?? null;
  const l = label.toLowerCase();
  if (/bin|recycle/.test(l)) return "bin";
  if (/web|browser/.test(l)) return "globe";
  if (/music|\.wav|tape|play/.test(l)) return "music";
  if (/txt|readme|note/.test(l)) return "doc";
  return "folder";
};
const text = (el) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();

// Per look: win = moving windows (bar = drag strip inside, else the whole window), close/min = buttons
// inside a window, icons = desktop icons, dock = dock or taskbar items, opens = dock icon -> window index,
// pick = [items, on-class, off-class] groups where one is chosen, toggle = [items, class] switches,
// tpl/pane/tile/title = how a new window is made from the look's own window, menu = [button, panel].
const LIVE = {
  "neon-tiles": { pick: [[".tile", "on", "dim", "glow", null, ["Terminal tile", "Theme file tile", "Music tile", "CPU tile"]], [".ws b", "on", null, null, null, "Workspace"]], hover: [".chip"] },
  "ember-term": { pick: [[".pane", "on", null, "glow", null, ["Shell pane", "System monitor pane", "Music pane"]], [".status > span:not(.r)", "on", "n"]] },
  "frost-glass": {
    win: [".fm", ".player", ".wx"], winNames: [null, "Now playing", "Weather"], bar: ".tb", close: ".ctl i:last-child", min: ".ctl i:first-child",
    pick: [[".side > span", "on"], [".grid > div"]], dock: ".panel .app", opens: { folder: 0, music: 1 },
    tpl: 0, pane: ".grid", tile: ".grid > div", title: ".crumb b",
  },
  "quiet-hills": {
    win: [".win"], bar: ".hb", close: ".hb .x", toggle: [[".sw", "on"]], pick: [[".accs i", "on", null, null, null, "Accent colour"], [".wsp i", "on", null, null, null, "Workspace"]],
  },
  "aero-glass": {
    win: [".aw", ".gadget"], winNames: [null, null, "Clock"], bar: ".at", close: ".cb .x", min: ".cb i:first-child",
    pick: [[".files .file", "sel"], [".nav span"]], dock: ".tbar .pin, .tbar .orb", opens: { folder: 0, music: 1, image: 0 },
    tpl: 0, pane: ".files", tile: ".file", title: ".at",
  },
  "meadow-blue": {
    win: [".xw"], bar: ".xt", close: ".bt .x", min: ".bt i:first-child", icons: ".icon",
    pick: [[".items .it"]], dock: ".task .tk, .task .go", dockMap: [null, 0, null], hide: ".bubble",
    tpl: 0, pane: ".items", tile: ".it", title: ".xt",
  },
  "fluent-bloom": {
    win: [".wid"], menu: [".bar .tb:first-child", ".start"], icons: ".pins > div", dock: ".bar .tb:not(:first-child)",
    pick: [[".rec > div"]], make: `<div class="mica lw"><div class="lt"><span></span><b><i></i><i></i><i class="x"></i></b></div><div class="lb"><div class="lg"><div><i></i>Item</div></div></div></div>`,
    tpl: ".lw", bar: ".lt", close: ".lt .x", min: ".lt b i:first-child", pane: ".lg", tile: ".lg > div", title: ".lt span",
  },
  "aqua-gel": {
    win: [".gwin"], bar: ".gt", close: ".lights i:nth-child(1)", min: ".lights i:nth-child(2)", icons: ".hd",
    pick: [[".lr:not(.lh)", "sel"]], dock: ".docki i", opens: { folder: 0, image: 1 },
    tpl: 0, pane: ".list", tile: ".lr:not(.lh)", title: ".gt",
  },
  "dune-studio": {
    win: [".app", ".cal", ".wxw"], winNames: ["Music", "Calendar", "Weather"], close: ".tl i:nth-child(1)", min: ".tl i:nth-child(2)",
    pick: [[".sb > span:not(.tl)", "on"], [".tracks > div", "on"]], dock: ".dock i", opens: { music: 0 },
  },
  phosphor: { pick: [[".grid2 .mi", "inv"]] },
  platinum: {
    win: [".w"], bar: ".ttl", close: ".b i:nth-child(3)", min: ".b i:nth-child(1)", inactive: "off", icons: ".di", iconSel: "sel",
    pick: [[".mbar span"]], dock: ".tbar .tsk, .tbar .startb", dockMap: [null, 0, 1],
    tpl: 1, pane: ".txt", lines: true, title: ".ttl",
  },
  vapor: { win: [".vw"], bar: ".vt", close: ".b i:last-child", min: ".b i:first-child", dock: ".vbar > span:not(.r)", dockMap: [null, 0, 1] },
  "pixel-quest": { win: [".box"], winNames: ["Quest menu", "Stats", "Coins", "Message"], pick: [[".menu-row", null, null, null, ".arrow", ["Themes", "Files", "Music", "Save look"]], [".slot", "on", null, null, null, "Hotbar slot"]] },
  ukiyo: {
    win: [".pw"], bar: ".pt", close: ".dots i:last-child", min: ".dots i:first-child", pick: [[".list > div"]], hover: [".seal"],
    dock: ".dock i", opens: { doc: 0, folder: 1, image: 1 }, tpl: 1, pane: ".list", tile: ".list > div", title: ".pt",
  },
  riso: { win: [".st"], winNames: ["Now printing", "Notes"], bar: ".sth", dock: ".rdock i", opens: { music: 0 }, tpl: 1, pane: ".st > div:last-child", lines: true, title: ".sth" },
  noir: { win: [".panel"], winNames: ["System", "Now playing"], bar: ".lbl:first-child", dock: ".tb > span:not(.r)", dockMap: [null, null, null, 1, null], dockOn: "on" },
};
export const hasLive = (id) => !!LIVE[id];

export const LIVE_CSS = `
.tl-hit { position: absolute; left: 0; top: 0; width: 1280px; height: 800px; transform-origin: 0 0; transform: scale(var(--k, 1)); pointer-events: none; z-index: 3; }
.tl-f { position: absolute; pointer-events: auto; }
.tl-f[hidden], .tl-p[hidden] { display: none; }
.tl-p { position: absolute; margin: 0; padding: 0; border: 0; border-radius: 6px; background: transparent; cursor: pointer; pointer-events: auto; -webkit-tap-highlight-color: transparent; }
.tl-p:focus-visible { outline: calc(3px / var(--k, 1)) solid var(--hue, #6ea8ff); outline-offset: calc(2px / var(--k, 1)); }
.tl-bar { cursor: grab; touch-action: none; } .tl-bar.is-grab { cursor: grabbing; }
.tsc [data-tl="icon"], .tsc [data-tl="dock"], .tsc [data-tl="ctl"], .tsc [data-tl="pick"] { transition: translate .22s cubic-bezier(.2,.8,.2,1), filter .18s, box-shadow .18s; }
.tsc .tl-hot[data-tl="icon"], .tsc .tl-hot[data-tl="ctl"], .tsc .tl-hot[data-tl-h="glow"] { filter: brightness(1.16); }
.tsc .tl-hot[data-tl="dock"] { translate: 0 -5px; filter: brightness(1.12); }
.tsc .tl-hot[data-tl="pick"]:not([data-tl-h]) { box-shadow: inset 0 0 0 999px color-mix(in srgb, currentColor 9%, transparent); }
.tsc [data-tl-sel] { box-shadow: inset 0 0 0 999px color-mix(in srgb, currentColor 15%, transparent), 0 0 0 1px color-mix(in srgb, currentColor 28%, transparent) !important; border-radius: 6px; }
.tsc [data-tl="win"].tl-front { z-index: var(--tl-z); }
@media (prefers-reduced-motion: reduce) { .tsc [data-tl] { transition: none !important; } }
.ts-pixel .menu-row > svg:last-child path { fill: #a8b0ff; } .ts-pixel .menu-row:has(.arrow) > svg:last-child path { fill: #fff; }
/* Silk Bloom has no window in its art: this one is drawn in its own mica. */
.ts-silk .lw { display: none; width: 560px; height: 380px; overflow: hidden; }
.ts-silk .lt { height: 44px; display: flex; align-items: center; padding: 0 0 0 16px; font-size: 12.5px; color: rgb(255 255 255 / .85); }
.ts-silk .lt b { margin-left: auto; display: flex; height: 100%; } .ts-silk .lt b i { width: 46px; height: 100%; display: grid; place-items: center; font: 400 14px/44px system-ui; font-style: normal; }
.ts-silk .lt b i:nth-child(1)::before { content: "\\2013"; } .ts-silk .lt b i:nth-child(2)::before { content: "\\25A1"; } .ts-silk .lt b i.x::before { content: "\\2715"; }
.ts-silk .lt b i.x { border-radius: 0 10px 0 0; } .ts-silk .lt b i.x.tl-hot { background: #c42b1c; filter: none; }
.ts-silk .lb { position: absolute; inset: 44px 0 0; padding: 18px 20px; background: rgb(255 255 255 / .03); border-top: 1px solid rgb(255 255 255 / .06); }
.ts-silk .lg { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; text-align: center; font-size: 12px; }
.ts-silk .lg div { padding: 12px 4px 10px; border-radius: 6px; } .ts-silk .lg i { display: block; width: 56px; height: 44px; margin: 0 auto 8px; border-radius: 4px 4px 6px 6px; background: linear-gradient(170deg, #ffd36b, #f29d38); box-shadow: inset 0 6px 0 rgb(255 255 255 / .25); }
`;

/**
 * Bring a scene to life. `root` is the scene's .tsc canvas (already in the page); the button layer goes
 * right after it, in the same 1280x800 space. Returns { destroy }.
 */
export function makeLive(root, scene, { reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches, onUse = () => {} } = {}) {
  const C = LIVE[scene.id];
  if (!C) return null;
  const $$ = (sel, base = root) => (sel ? [...base.querySelectorAll(sel)] : []);
  const hit = document.createElement("div");
  hit.className = "tl-hit";
  hit.setAttribute("role", "group");
  hit.setAttribute("aria-label", `${scene.name}, a desktop to try: open icons, move and close windows`);
  root.after(hit);
  hit.addEventListener("pointerdown", () => onUse(), { capture: true });
  hit.addEventListener("focusin", () => onUse());
  hit.addEventListener("keydown", (e) => { if (e.key !== "Tab") onUse(); e.stopPropagation(); });
  const k = () => root.getBoundingClientRect().width / 1280 || 1;
  const rel = (el, owner = root) => { const R = owner.getBoundingClientRect(), r = el.getBoundingClientRect(), s = k(); return { x: (r.left - R.left) / s, y: (r.top - R.top) / s, w: r.width / s, h: r.height / s }; };
  const place = (b, r) => Object.assign(b.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
  const ms = (n) => (reduced() ? 0 : n);
  const owners = new Map(); // scene element -> its layer frame (windows, menus)
  const ownerOf = (el) => { for (let p = el.parentElement; p && p !== root; p = p.parentElement) if (owners.has(p)) return p; return null; };

  /** A clear button over a scene part. */
  function proxy(el, kind, label, onClick, own = ownerOf(el)) {
    const b = document.createElement("button");
    b.type = "button"; b.className = `tl-p tl-${kind}`; b.setAttribute("aria-label", label);
    place(b, rel(el, own ?? root));
    (own ? owners.get(own) : hit).append(b);
    el.dataset.tl = kind;
    const on = () => el.classList.add("tl-hot"), off = () => el.classList.remove("tl-hot");
    b.addEventListener("pointerenter", on); b.addEventListener("pointerleave", off);
    b.addEventListener("focus", on); b.addEventListener("blur", off);
    if (onClick) b.addEventListener("click", onClick);
    return b;
  }
  const bounce = (el) => el.animate?.([{ translate: "0 0" }, { translate: "0 -14px" }, { translate: "0 0" }], { duration: ms(520), easing: "cubic-bezier(.3,1.5,.5,1)" });

  // ---- windows ----
  const wins = [];
  let z = 40;
  const front = (w) => {
    w.el.style.setProperty("--tl-z", String(++z)); w.el.classList.add("tl-front"); w.f.style.zIndex = String(z);
    if (C.inactive) wins.forEach((o) => o.el.querySelector(C.bar)?.classList.toggle(C.inactive, o !== w));
  };
  const move = (w) => { const t = `${w.dx}px ${w.dy}px`; w.el.style.translate = t; w.f.style.translate = t; };
  function show(w, from) {
    w.open = true; w.min = false; w.el.style.visibility = ""; w.f.hidden = false; front(w);
    w.el.animate?.(from ? [{ translate: from, scale: ".15", opacity: 0 }, { translate: `${w.dx}px ${w.dy}px`, scale: "1", opacity: 1 }] : [{ scale: ".96", opacity: 0 }, { scale: "1", opacity: 1 }], { duration: ms(from ? 380 : 220), easing: "cubic-bezier(.2,.8,.2,1)" });
  }
  function hide(w, to, done) {
    w.f.hidden = true;
    const a = w.el.animate?.(to ? [{ translate: `${w.dx}px ${w.dy}px`, scale: "1", opacity: 1 }, { translate: to, scale: ".15", opacity: 0 }] : [{ scale: "1", opacity: 1 }, { scale: ".96", opacity: 0 }], { duration: ms(to ? 360 : 180), easing: "cubic-bezier(.4,0,.6,1)", fill: "forwards" });
    const end = () => { w.el.style.visibility = "hidden"; a?.cancel(); done?.(); };
    a && ms(1) ? (a.onfinish = end) : end();
  }
  const dockOf = (w) => dockItems.find((d) => d.win === w)?.el;
  /** Where a minimised window goes: its dock item, as a translate from where it sits now. */
  const toDock = (w) => {
    const d = dockOf(w); if (!d) return `${w.dx}px ${w.dy + 260}px`;
    const a = rel(w.el), b = rel(d);
    return `${w.dx + b.x + b.w / 2 - (a.x + a.w / 2)}px ${w.dy + b.y + b.h / 2 - (a.y + a.h / 2)}px`;
  };
  const minimise = (w) => { w.min = true; hide(w, toDock(w)); };
  const close = (w) => { w.open = false; hide(w, null, () => { if (w.spawned) { w.el.remove(); w.f.remove(); wins.splice(wins.indexOf(w), 1); } }); };
  const titleOf = (el) => (el.querySelector(C.title || C.bar || "_") ? text(el.querySelector(C.title || C.bar)) : text(el).split(" ").slice(0, 3).join(" ")).replace(/[–▢✕_□×]+$/, "").trim() || "Window";

  function addWin(el, { spawned = false, name } = {}) {
    const title = name || titleOf(el), f = document.createElement("div");
    f.className = "tl-f"; f.setAttribute("role", "group"); f.setAttribute("aria-label", `${title} window`);
    place(f, rel(el)); hit.append(f);
    owners.set(el, f); el.dataset.tl = "win";
    const w = { el, f, dx: 0, dy: 0, open: true, min: false, title, spawned };
    wins.push(w);
    f.addEventListener("pointerdown", () => front(w));
    // Drag by the title bar (or the whole window when it has none), or nudge it with the arrow keys.
    const handle = (C.bar && el.querySelector(C.bar)) || el;
    const h = proxy(handle, "bar", `Move the ${title} window (arrow keys)`, null, el);
    el.dataset.tl = "win";
    h.addEventListener("pointerdown", (e) => {
      if (e.button) return;
      h.setPointerCapture(e.pointerId); h.classList.add("is-grab");
      const s = k(), x0 = e.clientX, y0 = e.clientY, dx = w.dx, dy = w.dy, r = rel(el);
      const mv = (m) => {
        // Keep a grip of the window on the desk.
        w.dx = Math.max(-r.x - r.w + 80, Math.min(1280 - r.x - 80, dx + (m.clientX - x0) / s));
        w.dy = Math.max(-r.y, Math.min(800 - r.y - 40, dy + (m.clientY - y0) / s));
        move(w);
      };
      const up = () => { h.removeEventListener("pointermove", mv); h.classList.remove("is-grab"); };
      h.addEventListener("pointermove", mv); h.addEventListener("pointerup", up, { once: true }); h.addEventListener("pointercancel", up, { once: true });
    });
    h.addEventListener("keydown", (e) => {
      const d = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key];
      if (!d) return; e.preventDefault(); w.dx += d[0]; w.dy += d[1]; move(w); front(w);
    });
    const c = C.close && el.querySelector(C.close), m = C.min && el.querySelector(C.min);
    if (m) proxy(m, "ctl", `Minimise ${title}`, () => minimise(w));
    if (c) proxy(c, "ctl", `Close ${title}`, () => close(w));
    return w;
  }
  (C.win ?? []).flatMap((sel) => $$(sel)).forEach((el, i) => addWin(el, { name: C.winNames?.[i] }));
  if (C.make) root.insertAdjacentHTML("beforeend", C.make);

  // ---- a new window, made from the look's own ----
  let spawnN = 0;
  function spawn(label, key) {
    const t = typeof C.tpl === "number" ? wins[C.tpl]?.el : C.tpl && root.querySelector(C.tpl);
    if (!t) return false;
    const same = wins.find((w) => w.spawned && w.title === label);
    if (same) { same.open && !same.min ? front(same) : show(same); return true; }
    const live = wins.filter((w) => w.spawned);
    if (live.length >= 3) close(live[0]);
    const el = t.cloneNode(true);
    el.querySelectorAll("[id]").forEach((x) => x.removeAttribute("id"));
    el.querySelectorAll("[data-tl], .tl-hot, [data-tl-sel]").forEach((x) => { delete x.dataset.tl; delete x.dataset.tlSel; delete x.dataset.tlH; x.classList.remove("tl-hot"); });
    el.classList.remove("tl-front"); el.removeAttribute("data-tl");
    el.style.removeProperty("translate"); el.style.removeProperty("--tl-z");
    if (getComputedStyle(t).display === "none") el.style.display = "block";
    // Title: the first words in the title spot become the name of what was opened.
    const te = el.querySelector(C.title || C.bar);
    if (te && !te.children.length) te.textContent = label;
    else if (te) { const tn = [...te.childNodes].find((n) => n.nodeType === 3 && n.data.trim()); if (tn) tn.data = tn.data.match(/^\s*/)[0] + label; else te.append(label); }
    const pane = el.querySelector(C.pane), names = NAMES[key] ?? NAMES.folder;
    if (pane && C.lines) { pane.style.whiteSpace = "pre-line"; pane.textContent = `${label}\n${"=".repeat(Math.min(18, label.length + 4))}\n${names.join("\n")}`; }
    else if (pane && C.tile) {
      const tiles = $$(C.tile, pane), model = tiles[0];
      if (model) {
        const anchor = document.createComment("");
        model.before(anchor); tiles.forEach((x) => x.remove());
        names.forEach((n) => {
          const c = model.cloneNode(true);
          c.classList.remove("sel", "on");
          const tn = document.createTreeWalker(c, NodeFilter.SHOW_TEXT, { acceptNode: (x) => (x.data.trim() ? 1 : 3) }).nextNode();
          if (tn) tn.data = n;
          anchor.before(c);
        });
      }
    }
    root.append(el);
    // Cascade it from the template, then correct for any centring transform the look uses.
    const b = rel(t), n = spawnN++ % 4, tw = wins.find((w) => w.el === t);
    const W = Math.min(b.w || 560, 660), H = Math.min(b.h || 380, 440);
    const want = { x: Math.max(16, Math.min(1280 - W - 16, (tw ? b.x - tw.dx : 360) + 48 + n * 34)), y: Math.max(40, Math.min(800 - H - 70, (tw ? b.y - tw.dy : 120) + 40 + n * 30)) };
    Object.assign(el.style, { left: `${want.x}px`, top: `${want.y}px`, right: "auto", bottom: "auto", width: `${W}px`, height: `${H}px`, visibility: "" });
    const got = rel(el);
    el.style.left = `${want.x * 2 - got.x}px`; el.style.top = `${want.y * 2 - got.y}px`;
    const w = addWin(el, { spawned: true, name: label });
    pickIn(el);
    front(w);
    w.el.animate?.([{ scale: ".92", opacity: 0 }, { scale: "1", opacity: 1 }], { duration: ms(260), easing: "cubic-bezier(.2,.8,.2,1)" });
    return true;
  }

  // ---- lists, tabs and switches ----
  function pickIn(base) {
    (C.pick ?? []).forEach(([sel, on, off, hov, mover, names]) => {
      const items = $$(sel, base);
      const set = (el) => items.forEach((x) => {
        const me = x === el;
        if (on) x.classList.toggle(on, me); else if (me) x.dataset.tlSel = ""; else delete x.dataset.tlSel;
        if (off) x.classList.toggle(off, !me);
        x._tlb?.setAttribute("aria-pressed", String(me));
      });
      const mv = mover && root.querySelector(mover);
      items.forEach((el, i) => {
        const nm = Array.isArray(names) ? names[i] : names ? `${names} ${i + 1}` : text(el).slice(0, 60);
        const b = proxy(el, "pick", nm || `Item ${i + 1}`, () => { set(el); if (mv && !el.contains(mv)) { const sp = el.firstElementChild; mv.replaceWith(sp); el.prepend(mv); } });
        if (hov) el.dataset.tlH = hov;
        b.setAttribute("aria-pressed", String(on ? el.classList.contains(on) : false));
        el._tlb = b;
      });
    });
  }
  pickIn(root);
  (C.toggle ?? []).forEach(([sel, cls]) => $$(sel).forEach((el) => {
    const label = text(el.closest(".row")?.querySelector("span")?.firstChild ?? el) || "Switch";
    const b = proxy(el, "pick", label, () => { el.classList.toggle(cls); b.setAttribute("aria-pressed", String(el.classList.contains(cls))); });
    b.setAttribute("aria-pressed", String(el.classList.contains(cls)));
  }));
  (C.hover ?? []).forEach((sel) => $$(sel).forEach((el, i) => { proxy(el, "pick", text(el) ? `${text(el)} (status)` : `Status ${i + 1}`, () => bounce(el)).dataset.tlH = "glow"; el.dataset.tlH = "glow"; }));
  if (C.hide) $$(C.hide).forEach((el) => proxy(el, "pick", `Dismiss: ${text(el).slice(0, 50)}`, (e) => { el.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: ms(200), fill: "forwards" }); e.currentTarget.hidden = true; setTimeout(() => (el.style.visibility = "hidden"), ms(200)); }));

  // ---- a menu (Silk Bloom's start) ----
  let menu = null;
  if (C.menu) {
    const [bs, ps] = C.menu, panel = root.querySelector(ps), btn = root.querySelector(bs);
    if (panel && btn) {
      const f = document.createElement("div");
      f.className = "tl-f"; f.style.zIndex = "4900"; place(f, rel(panel)); hit.append(f); owners.set(panel, f);
      panel.style.zIndex = "4900";
      let open = true;
      const setOpen = (v) => {
        if (v === open) return; open = v; f.hidden = !v; btn.classList.toggle("on", v); mb.setAttribute("aria-expanded", String(v));
        panel.animate?.(v ? [{ opacity: 0, translate: "0 24px" }, { opacity: 1, translate: "0 0" }] : [{ opacity: 1, translate: "0 0" }, { opacity: 0, translate: "0 24px" }], { duration: ms(240), easing: "cubic-bezier(.2,.8,.2,1)", fill: "forwards" });
        panel.style.pointerEvents = v ? "" : "none";
      };
      const mb = proxy(btn, "dock", "Start", () => setOpen(!open));
      mb.setAttribute("aria-expanded", "true");
      menu = { panel, setOpen };
    }
  }

  // ---- desktop icons ----
  $$(C.icons).forEach((el) => {
    const label = text(el) || "Item", key = keyOf(el, label) ?? "folder";
    proxy(el, "icon", `Open ${label}`, () => {
      $$(C.icons).forEach((x) => { if (C.iconSel) x.classList.toggle(C.iconSel, x === el); else if (x === el) x.dataset.tlSel = ""; else delete x.dataset.tlSel; });
      if (menu && menu.panel.contains(el)) menu.setOpen(false);
      spawn(label, key) || bounce(el);
    });
  });

  // ---- the dock or taskbar ----
  const dockItems = $$(C.dock).map((el, i) => {
    const key = keyOf(el), label = text(el) || LABEL[key] || "Lens";
    const idx = C.dockMap ? C.dockMap[i] : C.opens?.[key];
    return { el, key, label, win: idx == null ? null : wins[idx] };
  });
  dockItems.forEach((d) => {
    // The dock and whatever is drawn after it stay above the windows.
    let top = d.el; while (top.parentElement && top.parentElement !== root) top = top.parentElement;
    for (let p = top; p; p = p.nextElementSibling) if (getComputedStyle(p).position !== "static") p.style.zIndex = "5000";
    proxy(d.el, "dock", d.win ? `${d.label}: show or hide its window` : `Open ${d.label}`, () => {
      menu?.setOpen(false);
      const w = d.win;
      if (w && wins.includes(w)) {
        if (!w.open) show(w);
        else if (w.min) show(w, toDock(w));
        else if (w.el.classList.contains("tl-front") && Number(w.f.style.zIndex) === z) minimise(w);
        else front(w);
      } else if (d.key) spawn(d.label, d.key);
      if (C.dockOn) dockItems.forEach((o) => o.el.classList.toggle(C.dockOn, o === d));
      bounce(d.el);
    });
  });
  hit.querySelectorAll(".tl-dock").forEach((b) => (b.style.zIndex = "6000"));

  return { destroy: () => hit.remove() };
}
