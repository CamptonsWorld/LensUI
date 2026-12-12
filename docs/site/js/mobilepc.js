/**
 * The PC beside the Lens Mobile phone on the home page. It is a small, plain-DOM picture of a Lens
 * desktop that does what the real PC does when the phone talks to it: the pointer glides, taps
 * click, two fingers scroll, typing lands in the front window, the music changes, Lens buttons open
 * Overview, Search or Lens Command, and Lens Arcade games run here with the phone as the controller.
 *
 * It listens to the phone page's pretend PC (tools/site/mobile-demo.js), so every message the real
 * phone page sends shows up here. The phone does not show this screen: Lens Mobile is a remote, and
 * this is the monitor you would be looking at from the sofa.
 */
import { reducedMotion } from "./site.js";

const W = 1280, H = 800, TOP = 30, GAIN = 1.5;
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const ic = (d, extra = "") => `<svg viewBox="0 0 24 24" aria-hidden="true" ${extra}>${d}</svg>`;
const I = {
  phone: ic('<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>'),
  wifi: ic('<path d="M2 9a15 15 0 0 1 20 0M5.5 12.5a10 10 0 0 1 13 0M9 16a5 5 0 0 1 6 0"/><path d="M12 19.5h.01"/>'),
  vol: ic('<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>'),
  prev: ic('<path d="M6 5v14M19 5l-10 7 10 7z"/>'),
  next: ic('<path d="M18 5v14M5 5l10 7-10 7z"/>'),
  play: ic('<path d="M7 4l13 8-13 8z"/>'),
  pause: ic('<path d="M8 5v14M16 5v14"/>'),
  search: ic('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>'),
  mic: ic('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'),
  folder: ic('<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/>'),
  file: ic('<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>'),
  ship: ic('<path d="M12 2l5 14-5-3-5 3z"/>'),
  star: ic('<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>'),
  hand: ic('<path d="M18 11V6a2 2 0 0 0-4 0M14 10V4a2 2 0 0 0-4 0v2M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-6-2.4L2.4 16a2 2 0 0 1 2.8-2.8L7 15"/>'),
};
// Where each app's window sits on the 1280 x 800 screen.
const GEO = {
  "Lens Browser": [64, 62, 690, 452],
  Notes: [792, 64, 410, 270],
  Files: [150, 330, 450, 300],
  Spotify: [700, 372, 470, 290],
};
const GAMES = { stars: "Star Catcher", duel: "Paddle Duel", says: "Lens Says" };
const KEYNAME = { backspace: "⌫", enter: "Enter", tab: "Tab", esc: "Esc", escape: "Esc", up: "↑", down: "↓", left: "←", right: "→", home: "Home", end: "End", pageup: "PgUp", pagedown: "PgDn", delete: "Del", win: "Win", ctrl: "Ctrl", alt: "Alt", shift: "Shift", space: "Space" };
// The phone page carries its icons inline; the screen shows the same files from the site's icon set.
const PICS = new Map();
const pic = (src) => PICS.get(src) ?? src;
const fmt = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

function body(app, w) {
  if (app === "Lens Browser") {
    return `<div class="mw-tabs"><span class="mw-url" data-type="url">lens.desktop</span></div>
      <div class="mw-scroll"><article class="mw-page">
        <div class="mw-hero"><b>Lens</b><span>the everything open-source desktop</span></div>
        <p class="mw-h">Your desktop, your way.</p>
        <p>Themes, a Magic Dock, Lens Browser and a phone remote, in one free app.</p>
        <i class="ln" style="width:92%"></i><i class="ln" style="width:84%"></i><i class="ln" style="width:88%"></i>
        <div class="mw-cards"><span></span><span></span><span></span></div>
        <i class="ln" style="width:90%"></i><i class="ln" style="width:76%"></i><i class="ln" style="width:86%"></i><i class="ln" style="width:60%"></i>
        <div class="mw-cards"><span></span><span></span><span></span></div>
        <i class="ln" style="width:80%"></i><i class="ln" style="width:70%"></i>
      </article></div>`;
  }
  if (app === "Notes") return `<div class="mw-note"><p>Pick up the cake</p><p>Call Sam about Sunday</p><p class="mw-typed"><span data-type="note"></span><i class="caret"></i></p></div>`;
  if (app === "Files") {
    const rows = [["Holiday photos", 1], ["Lens-setup.exe", 0], ["Saturday plans.txt", 0], ["Budget 2027.xlsx", 0], ["Harbour Lights.mp3", 0]];
    return `<div class="mw-files"><nav><b>Downloads</b><span>Documents</span><span>Pictures</span><span>Music</span></nav><ul>${rows.map(([n, d]) => `<li data-act="row">${d ? I.folder : I.file}<span>${esc(n)}</span></li>`).join("")}</ul></div>`;
  }
  if (app === "Spotify") {
    return `<div class="mw-music"><span class="mw-art" data-art></span><div class="mw-mi"><b data-song>Harbour Lights</b><span data-artist>Neon Coast</span>
      <div class="mw-prog"><i data-prog></i></div><div class="mw-times"><span data-pos>1:23</span><span data-dur>3:34</span></div>
      <div class="mw-ctl"><span data-act="media" data-a="prev">${I.prev}</span><span data-act="media" data-a="play_pause" class="big" data-pp>${I.pause}</span><span data-act="media" data-a="next">${I.next}</span></div></div></div>`;
  }
  return `<div class="mw-app"><img src="${esc(pic(w.icon))}" alt=""><b>${esc(app)}</b></div>`;
}

export function createPC(host, { remote = () => null } = {}) {
  host.innerHTML = `<div class="mpc-desk" aria-hidden="true">
    <div class="pd-top"><span class="pd-orb"></span><span class="pd-clock"></span><span class="pd-right"><span class="pd-pill">${I.phone}<b>1</b></span>${I.wifi}${I.vol}</span></div>
    <div class="pd-layer"><div class="pd-wins"></div></div>
    <div class="pd-dock"></div>
    <div class="pd-over"></div>
    <div class="pd-hud" hidden></div>
    <div class="pd-keys" hidden></div>
    <div class="pd-cur"><svg viewBox="0 0 24 24"><path d="M5 3l14 8.2-6.3 1.4L9.6 19z"/></svg></div>
  </div>`;
  const desk = host.firstElementChild;
  const $ = (s) => desk.querySelector(s);
  const winsEl = $(".pd-wins"), dock = $(".pd-dock"), over = $(".pd-over"), cur = $(".pd-cur"), hud = $(".pd-hud"), keys = $(".pd-keys"), pill = $(".pd-pill");
  let scale = 1, x = 640, y = 430, stack = [], wins = new Map(), drag = null, mode = "", game = null, deskNo = 1, peek = false;
  let song = { title: "Harbour Lights", artist: "Neon Coast", playing: true, pos: 83000, dur: 214000, vol: 62, at: performance.now() };
  const rm = () => reducedMotion();

  // Fit the 1280 x 800 picture to the monitor.
  const fit = () => { scale = host.clientWidth / W || 1; desk.style.transform = `scale(${scale})`; };
  new ResizeObserver(fit).observe(host);
  fit();
  const clock = () => { $(".pd-clock").textContent = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); };
  clock(); setInterval(clock, 30000);

  // The dock: the same apps the phone lists.
  const R = () => { const r = remote(); if (r?.icons && !PICS.size) for (const [k, v] of Object.entries(r.icons)) PICS.set(v, `media/icons/${k}.svg`); return r; };
  const apps = () => R()?.apps ?? [];
  const drawDock = () => { dock.innerHTML = apps().map((a) => `<span class="pd-app${a.running ? " on" : ""}" data-app="${esc(a.id)}"><img src="${esc(pic(a.icon))}" alt=""></span>`).join(""); };

  const place = () => { cur.style.transform = `translate(${x}px, ${y}px)`; };
  place();
  const ping = () => { if (!rm()) pill.animate([{ background: "rgb(74 222 128 / .45)" }, { background: "rgb(74 222 128 / .14)" }], { duration: 500 }); };

  // ---- windows, drawn from the pretend PC's list (it is the one the phone's Apps tab shows)
  function syncWindows(list) {
    R();
    let n = 0;
    for (const w of list) {
      let el = wins.get(w.id);
      if (!el) {
        const [l, t, ww, hh] = GEO[w.app] ?? [300 + (n % 4) * 34, 110 + (n % 4) * 30, 540, 360];
        el = document.createElement("div");
        el.className = "mw";
        el.dataset.id = w.id;
        el.dataset.app = w.app;
        el.style.cssText = `left:${l}px;top:${t}px;width:${ww}px;height:${hh}px`;
        el.innerHTML = `<div class="mw-title"><img src="${esc(pic(w.icon))}" alt=""><span>${esc(w.title || w.app)}</span><i class="mw-x"><b></b><b></b><b></b></i></div><div class="mw-body">${body(w.app, w)}</div>`;
        winsEl.append(el);
        wins.set(w.id, el);
        if (!stack.includes(w.id)) stack.unshift(w.id);
        if (!rm() && wins.size > 4) el.animate([{ opacity: 0, transform: "scale(.96)" }, { opacity: 1, transform: "none" }], { duration: 220, easing: "cubic-bezier(.22,1,.36,1)" });
      }
      n++;
      const ti = el.querySelector(".mw-title span");
      if (ti && ti.textContent !== (w.title || w.app)) ti.textContent = w.title || w.app;
      if (w.front) { stack = stack.filter((s) => s !== w.id); stack.push(w.id); }
    }
    // A window closed from the phone (its X) leaves the monitor too.
    const open = new Set(list.map((w) => w.id));
    for (const [id, el] of wins) if (!open.has(id)) { el.remove(); wins.delete(id); stack = stack.filter((s) => s !== id); }
    stack.forEach((id, i) => { const el = wins.get(id); if (el) { el.style.zIndex = i + 1; el.classList.toggle("is-front", i === stack.length - 1); } });
    drawDock();
    paintSong();
  }

  function paintSong() {
    const m = winsEl.querySelector('[data-app="Spotify"]');
    if (!m) return;
    const pos = song.playing ? Math.min(song.dur, song.pos + (performance.now() - song.at)) : song.pos;
    m.querySelector("[data-song]").textContent = song.title;
    m.querySelector("[data-artist]").textContent = song.artist;
    m.querySelector("[data-prog]").style.width = `${(pos / song.dur) * 100}%`;
    m.querySelector("[data-pos]").textContent = fmt(pos);
    m.querySelector("[data-dur]").textContent = fmt(song.dur);
    m.querySelector("[data-pp]").innerHTML = song.playing ? I.pause : I.play;
    if (song.art) m.querySelector("[data-art]").style.backgroundImage = `url("${song.art}")`;
  }
  setInterval(() => { if (song.playing && host.isConnected) paintSong(); }, 1000);

  // ---- hit testing in screen coordinates (works even when part of the monitor is scrolled away)
  const box = (el) => { const d = desk.getBoundingClientRect(), r = el.getBoundingClientRect(); return { l: (r.left - d.left) / scale, t: (r.top - d.top) / scale, r: (r.right - d.left) / scale, b: (r.bottom - d.top) / scale }; };
  const inside = (el) => { const b = box(el); return x >= b.l && x <= b.r && y >= b.t && y <= b.b; };
  function hit() {
    if (mode) { const btn = [...over.querySelectorAll("[data-pick]")].reverse().find(inside); return { kind: "over", el: btn }; }
    const app = [...dock.querySelectorAll("[data-app]")].find(inside);
    if (app) return { kind: "app", id: app.dataset.app, el: app };
    if (deskNo !== 1 || peek) return { kind: "desk" };
    for (const id of [...stack].reverse()) {
      const el = wins.get(id);
      if (!el || !inside(el)) continue;
      const act = [...el.querySelectorAll("[data-act]")].find(inside);
      if (act) return { kind: "act", id, el: act };
      if (inside(el.querySelector(".mw-title"))) return { kind: "title", id, el };
      return { kind: "win", id, el };
    }
    return { kind: "desk" };
  }
  const front = () => wins.get(stack[stack.length - 1]);
  const focus = (id) => { if (stack[stack.length - 1] !== id) R()?.handle({ t: "focus", id }); };

  function ripple(kind = "left") {
    if (rm()) return;
    const r = document.createElement("i");
    r.className = `pd-tap ${kind}`;
    r.style.transform = `translate(${x}px, ${y}px)`;
    desk.append(r);
    r.animate([{ opacity: 0.9, scale: 0.3 }, { opacity: 0, scale: 1 }], { duration: 420, easing: "ease-out" }).onfinish = () => r.remove();
  }
  function flash(el) { if (el && !rm()) el.animate([{ filter: "brightness(1.6)" }, { filter: "none" }], { duration: 300 }); }

  function click(button = "left") {
    ripple(button);
    if (button !== "left") return;
    const h = hit();
    if (h.kind === "over") { if (h.el?.dataset.pick && mode === "ov") focus(h.el.dataset.pick); close(); return; }
    if (h.kind === "app") { flash(h.el); R()?.handle({ t: "launch", id: h.id }); return; }
    if (h.kind === "act") {
      focus(h.id);
      flash(h.el);
      if (h.el.dataset.act === "media") R()?.handle({ t: "media", a: h.el.dataset.a });
      if (h.el.dataset.act === "row") { h.el.parentElement.querySelectorAll("li").forEach((li) => li.classList.toggle("on", li === h.el)); }
      return;
    }
    if (h.kind === "title" || h.kind === "win") focus(h.id);
  }

  // ---- typing: into the front window's text spot, otherwise shown as keys
  let keyTimer = 0;
  const showKeys = (txt) => { keys.hidden = false; keys.textContent = txt; clearTimeout(keyTimer); keyTimer = setTimeout(() => { keys.hidden = true; }, 1300); };
  function target() {
    const f = front();
    if (!f || deskNo !== 1 || peek || mode) return null;
    return f.querySelector("[data-type]");
  }
  function type(s) {
    const t = target();
    if (!t) { showKeys(s); return; }
    if (t.dataset.type === "url" && !t.dataset.dirty) { t.textContent = ""; t.dataset.dirty = "1"; }
    t.textContent = (t.textContent + s).slice(-80);
  }
  function key(k, mods = []) {
    const name = KEYNAME[k] ?? (k.length === 1 ? k.toUpperCase() : k);
    if (mods.length || !["backspace", "enter"].includes(k)) showKeys([...mods.map((m) => KEYNAME[m] ?? m), name].join(" + "));
    if (k === "esc" || k === "escape") { close(); return; }
    if (mods.length) return;
    const t = target();
    if (!t) return;
    if (k === "backspace") t.textContent = Array.from(t.textContent).slice(0, -1).join("");
    else if (k === "enter" && t.dataset.type === "note") { const p = t.closest(".mw-typed"); const done = document.createElement("p"); done.textContent = t.textContent; p.before(done); t.textContent = ""; }
  }

  // ---- Lens actions from the phone
  let overTimer = 0;
  function close() {
    clearTimeout(overTimer);
    if (mode === "ov") wins.forEach((el) => { el.style.transform = ""; });
    desk.classList.remove("is-ov");
    mode = ""; over.innerHTML = ""; over.className = "pd-over";
  }
  function overview() {
    if (mode === "ov") { close(); return; }
    close();
    mode = "ov";
    desk.classList.add("is-ov");
    const ids = [...wins.keys()], cols = Math.ceil(Math.sqrt(ids.length)), rows = Math.ceil(ids.length / cols);
    const cw = (W - 160) / cols, ch = (H - 230) / rows;
    over.className = "pd-over m-ov";
    over.innerHTML = ids.map((id) => `<span data-pick="${esc(id)}"></span>`).join("");
    ids.forEach((id, i) => {
      const el = wins.get(id), c = i % cols, r = Math.floor(i / cols);
      const s = Math.min((cw - 40) / el.offsetWidth, (ch - 40) / el.offsetHeight, 0.62);
      const cx = 80 + cw * (c + 0.5), cy = TOP + 70 + ch * (r + 0.5);
      const tx = cx - (el.offsetLeft + el.offsetWidth / 2), ty = cy - (el.offsetTop + el.offsetHeight / 2);
      el.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`;
      const pick = over.children[i];
      pick.style.cssText = `left:${cx - (el.offsetWidth * s) / 2}px;top:${cy - (el.offsetHeight * s) / 2}px;width:${el.offsetWidth * s}px;height:${el.offsetHeight * s}px`;
    });
  }
  function panel(kind) {
    close();
    mode = kind;
    over.className = `pd-over m-panel m-${kind}`;
    if (kind === "launcher") over.innerHTML = `<div class="pd-card"><p class="pd-q">${I.search}<span>Search apps, files and settings</span></p><div class="pd-grid">${apps().map((a) => `<span data-pick=""><img src="${esc(pic(a.icon))}" alt=""><small>${esc(a.name)}</small></span>`).join("")}</div></div>`;
    else if (kind === "command") over.innerHTML = `<div class="pd-card pd-cmd"><p class="pd-q"><span class="pd-orb big"></span><span>Ask Lens, or type a command</span></p><ul><li>Tile two windows</li><li>Make it dark</li><li>Open Downloads</li></ul></div>`;
    else if (kind === "lock") over.innerHTML = `<div class="pd-lock"><b>${esc($(".pd-clock").textContent)}</b><span>${esc(new Date().toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" }))}</span></div>`;
    else if (kind === "snip") over.innerHTML = `<p class="pd-snip">Drag to snip</p>`;
    else if (kind === "voice") over.innerHTML = `<p class="pd-voice">${I.mic}<span>Listening…</span></p>`;
  }
  function lens(a) {
    if (a === "overview") return overview();
    if (a === "show_desktop") { close(); peek = !peek; desk.classList.toggle("is-peek", peek); return; }
    if (a === "desktop_next" || a === "desktop_prev") {
      close();
      deskNo = a === "desktop_next" ? Math.min(2, deskNo + 1) : Math.max(1, deskNo - 1);
      desk.classList.toggle("is-d2", deskNo === 2);
      showHud(`Desktop ${deskNo}`);
      return;
    }
    if (["launcher", "command", "lock", "snip"].includes(a)) { if (mode === a) close(); else panel(a); }
  }

  // Lens tidying the windows (asked from the phone's Chat): browser left, the rest stacked right.
  const TIDY = { "Lens Browser": [16, 42, 700, 660], Files: [728, 42, 536, 320], Notes: [728, 374, 536, 328] };
  function tidy() {
    close();
    const g = R()?.geo;
    for (const el of wins.values()) {
      const t = TIDY[el.dataset.app];
      if (!t) continue;
      el.style.left = `${t[0]}px`; el.style.top = `${t[1]}px`; el.style.width = `${t[2]}px`; el.style.height = `${t[3]}px`;
      if (g) g[el.dataset.app] = t.slice();
    }
    showHud(`<span>Lens tidied your windows</span>`, 1600);
  }

  let hudTimer = 0;
  function showHud(html, ms = 1200) { hud.hidden = false; hud.innerHTML = html; clearTimeout(hudTimer); hudTimer = setTimeout(() => { hud.hidden = true; }, ms); }
  const volHud = (v) => showHud(`${I.vol}<span class="pd-vbar"><i style="width:${v}%"></i></span>`);

  // ---- Lens Arcade: the game runs on the PC, the phone is the controller
  let pad = { x: 0, y: 0 }, loop = 0;
  function openGame(id) {
    closeGame();
    const g = document.createElement("div");
    g.className = `mw is-front pd-game g-${id}`;
    g.style.cssText = `left:${(W - 620) / 2}px;top:${TOP + 60}px;width:620px;height:420px;z-index:50`;
    const field = id === "stars"
      ? `<span class="pd-star s1">${I.star}</span><span class="pd-star s2">${I.star}</span><span class="pd-star s3">${I.star}</span><span class="pd-ship">${I.ship}</span>`
      : id === "duel" ? `<span class="pd-paddle me"></span><span class="pd-paddle them"></span><span class="pd-ball"></span><span class="pd-net"></span>`
      : `<span class="pd-says">${I.hand}<b>Copy the moves</b></span>`;
    g.innerHTML = `<div class="mw-title"><span>${esc(GAMES[id] ?? "Lens Arcade")}</span><small>Lens Arcade</small></div><div class="mw-body pd-field">${field}<b class="pd-score">0</b></div>`;
    winsEl.append(g);
    game = { id, el: g, sx: 290, sy: 300, score: 0 };
    if (!rm()) g.animate([{ opacity: 0, transform: "scale(.96)" }, { opacity: 1, transform: "none" }], { duration: 240, easing: "cubic-bezier(.22,1,.36,1)" });
    paintGame();
  }
  function closeGame() { cancelAnimationFrame(loop); loop = 0; game?.el.remove(); game = null; pad = { x: 0, y: 0 }; }
  function paintGame() {
    if (!game) return;
    const ship = game.el.querySelector(".pd-ship"), me = game.el.querySelector(".pd-paddle.me");
    if (ship) ship.style.transform = `translate(${game.sx}px, ${game.sy}px) rotate(${pad.x * 18}deg)`;
    if (me) me.style.transform = `translateY(${Math.max(10, Math.min(300, game.sy - 40))}px)`;
  }
  function tick() {
    loop = 0;
    if (!game || (!pad.x && !pad.y)) return;
    game.sx = Math.max(10, Math.min(560, game.sx + pad.x * 7));
    game.sy = Math.max(20, Math.min(330, game.sy + pad.y * 7));
    paintGame();
    loop = requestAnimationFrame(tick);
  }

  // ---- everything the phone sends ("out") and the pretend PC answers ("in")
  function apply(dir, m) {
    if (!m) return;
    if (dir === "in") {
      if (m.t === "windows") syncWindows(m.list);
      else if (m.t === "welcome") drawDock();
      else if (m.t === "now") { song = { ...song, title: m.title, artist: m.artist, playing: m.playing, pos: m.positionMs, dur: m.durationMs, vol: m.volume, at: performance.now() }; paintSong(); }
      else if (m.t === "art") { song.art = m.url; paintSong(); }
      else if (m.t === "demo" && m.tidy) tidy();
      else if (m.t === "demo" && m.hud) showHud(`<span>${esc(m.hud)}</span>`, 1800);
      return;
    }
    if (m.t !== "ping" && m.t !== "list" && m.t !== "hello") ping();
    switch (m.t) {
      case "move": {
        x = Math.max(0, Math.min(W - 4, x + m.dx * GAIN));
        y = Math.max(0, Math.min(H - 4, y + m.dy * GAIN));
        if (drag) { const el = wins.get(drag.id); if (el) { el.style.left = `${drag.l + x - drag.x}px`; el.style.top = `${Math.max(TOP, drag.t + y - drag.y)}px`; } }
        place();
        break;
      }
      case "point": {
        // A tap or drag on the phone's Desk picture: the pointer jumps to that spot.
        x = Math.max(0, Math.min(W - 4, m.x * W));
        y = Math.max(0, Math.min(H - 4, m.y * H));
        if (drag) { const el = wins.get(drag.id); if (el) { el.style.left = `${drag.l + x - drag.x}px`; el.style.top = `${Math.max(TOP, drag.t + y - drag.y)}px`; } }
        place();
        break;
      }
      case "click": click(m.b); break;
      case "button":
        if (m.b !== "left") break;
        if (m.down) { const h = hit(); if (h.kind === "title" || h.kind === "win") { focus(h.id); const el = wins.get(h.id); drag = { id: h.id, x, y, l: el.offsetLeft, t: el.offsetTop }; desk.classList.add("is-drag"); } }
        else {
          // Where the window ended up, so the phone's Desk picture shows it there too.
          if (drag) { const el = wins.get(drag.id), g = R()?.geo; if (el && g) g[el.dataset.app] = [el.offsetLeft, el.offsetTop, el.offsetWidth, el.offsetHeight]; }
          drag = null; desk.classList.remove("is-drag");
        }
        break;
      case "scroll": {
        const h = hit();
        const sc = (h.id && wins.get(h.id)?.querySelector(".mw-scroll")) || null;
        if (sc) sc.scrollTop -= m.dy * 1.6;
        break;
      }
      case "text": type(m.s); break;
      case "key": key(m.k, m.mods); break;
      case "volume": volHud(m.v); break;
      case "media":
        if (m.a === "vol_up") volHud(Math.min(100, song.vol + 6));
        else if (m.a === "mute") showHud(`${I.vol}<span>Muted</span>`);
        break;
      case "lens": lens(m.a); break;
      case "voice": if (m.down) panel("voice"); else if (mode === "voice") close(); break;
      case "arcade":
        if (m.a === "open") openGame(m.game);
        else if (m.a === "leave") closeGame();
        break;
      case "pad":
        if (!game) break;
        if (m.a || m.b) {
          game.score++;
          game.el.querySelector(".pd-score").textContent = game.score;
          if (!rm()) game.el.querySelector(".pd-field").animate([{ filter: "brightness(1.35)" }, { filter: "none" }], { duration: 260 });
        }
        pad = { x: m.x || 0, y: m.y || 0 };
        if (rm()) { game.sx = Math.max(10, Math.min(560, game.sx + pad.x * 60)); game.sy = Math.max(20, Math.min(330, game.sy + pad.y * 60)); paintGame(); }
        else if (!loop) loop = requestAnimationFrame(tick);
        break;
    }
  }

  // ---- for the site's guided tour: glide the pointer to a spot, reporting progress
  let glideRaf = 0;
  function glide(tx, ty, ms, onStep) {
    cancelAnimationFrame(glideRaf);
    const x0 = x, y0 = y, t0 = performance.now();
    return new Promise((done) => {
      const step = (now) => {
        const p = rm() ? 1 : Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - p, 3);
        const nx = x0 + (tx - x0) * e, ny = y0 + (ty - y0) * e;
        onStep?.(nx - x, ny - y, p);
        x = nx; y = ny; place();
        if (p < 1) glideRaf = requestAnimationFrame(step); else done();
      };
      glideRaf = requestAnimationFrame(step);
    });
  }
  const spot = (sel) => { const el = typeof sel === "string" ? desk.querySelector(sel) : sel; if (!el) return null; const b = box(el); return [(b.l + b.r) / 2, (b.t + b.b) / 2]; };

  return {
    apply, glide, spot, click,
    get pointer() { return [x, y]; },
    stop() { cancelAnimationFrame(glideRaf); },
    reset() { for (const el of wins.values()) { const g = GEO[el.dataset.app]; if (g) el.style.cssText = `left:${g[0]}px;top:${g[1]}px;width:${g[2]}px;height:${g[3]}px;z-index:${el.style.zIndex}`; } close(); closeGame(); desk.querySelectorAll(".mw-scroll").forEach((s) => { s.scrollTop = 0; }); if (peek) lens("show_desktop"); if (deskNo !== 1) { deskNo = 1; desk.classList.remove("is-d2"); } },
    sync() { const r = R(); if (r) { syncWindows(r.windows); const t = r.tracks?.[r.song.i]; if (t) { song = { ...song, title: t.title, artist: t.artist, dur: t.durationMs, pos: r.song.pos, playing: r.song.playing, vol: r.song.volume, art: t.art, at: performance.now() }; paintSong(); } } },
  };
}
