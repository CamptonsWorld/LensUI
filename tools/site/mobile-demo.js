// The website's Lens Mobile exhibit: the real phone page (src-tauri/src/mobile/page) with a pretend
// PC on the other end. tools/site/build.mjs copies the page to docs/site/mobile/ and loads this
// first. It swaps in a WebSocket that answers like Lens does over the real sealed protocol
// (seal.js), keeps storage in memory (nothing is saved on the visitor's machine) and skips the
// pairing step and the tour. Nothing leaves the browser tab. tools/parity/mobile/shoot.mjs uses the
// same pretend PC for its screenshots.
(function () {
  "use strict";
  var KEY = "A".repeat(43);
  var ID = "0123456789abcdef";

  // Memory-only storage, pre-seeded as a paired phone that has seen the tour.
  var mem = { "lens.mobile.prefs": JSON.stringify({ toured: true, haptics: false }) };
  var store = {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
    setItem: function (k, v) { mem[k] = String(v); },
    removeItem: function (k) { delete mem[k]; },
    clear: function () { mem = {}; },
  };
  try { Object.defineProperty(window, "localStorage", { value: store, configurable: true }); } catch (e) { /* keeps the real one */ }
  if (!/#p=/.test(location.hash)) history.replaceState(null, "", location.pathname + location.search + "#p=" + ID + "." + KEY);

  var tile = function (glyph, bg) {
    return "data:image/svg+xml;base64," + btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="11" fill="' + bg + '"/><text x="24" y="31" font-size="20" text-anchor="middle" fill="#fff" font-family="Arial">' + glyph + "</text></svg>");
  };
  // Real app icons: the site's own icon set (tools/site/lib/icons.mjs), inlined by build.mjs.
  var ICONS = window.__lensDemoIcons || {};
  var apps = [
    ["Firefox", "firefox", "F", "#ff7139", true], ["Files", "explorer", "F", "#d39b22", true], ["Spotify", "spotify", "S", "#1db954", true], ["VSCodium", "vscodium", "VS", "#2a7bd1", false],
    ["Discord", "discord", "D", "#5865f2", false], ["Steam", "steam", "St", "#1b2838", false], ["Lens Browser", "lens-browser", "L", "#18181b", true], ["Notes", "lens-notes", "N", "#18181b", false],
  ].map(function (a, i) { return { id: "a" + i, name: a[0], icon: ICONS[a[1]] || tile(a[2], a[3]), running: a[4] }; });
  var windows = [
    { id: "w1", app: "Spotify", title: "Harbour Lights - Neon Coast", icon: apps[2].icon, front: false },
    { id: "w2", app: "Lens Browser", title: "Lens, the everything open-source desktop", icon: apps[6].icon, front: true },
    { id: "w3", app: "Files", title: "Downloads", icon: apps[1].icon, front: false },
    { id: "w4", app: "Notes", title: "Saturday plans", icon: apps[7].icon, front: false },
  ];
  var art = function (a, b, c) {
    return "data:image/svg+xml;base64," + btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + a + '"/><stop offset=".55" stop-color="' + b + '"/><stop offset="1" stop-color="' + c + '"/></linearGradient></defs><rect width="300" height="300" fill="url(#g)"/><circle cx="210" cy="96" r="44" fill="#fde68a" opacity=".9"/><path d="M0 230 L70 170 L130 210 L200 150 L300 220 L300 300 L0 300Z" fill="#0b1020" opacity=".85"/></svg>');
  };
  var tracks = [
    { title: "Harbour Lights", artist: "Neon Coast", durationMs: 214000, art: art("#0f172a", "#7c3aed", "#f472b6") },
    { title: "Slow Tide", artist: "Paper Moons", durationMs: 187000, art: art("#042f2e", "#0d9488", "#a7f3d0") },
    { title: "Glasshouse", artist: "Low Orbit", durationMs: 241000, art: art("#1c1917", "#ea580c", "#fde047") },
  ];
  var song = { i: 0, playing: true, pos: 83000, at: Date.now(), volume: 62 };
  // Where each window sits on the pretend 1280 x 800 screen (docs/site/js/mobilepc.js draws the
  // same layout on the monitor beside the phone, and moves it when Lens tidies).
  var geo = { "Lens Browser": [64, 62, 690, 452], Notes: [792, 64, 410, 270], Files: [150, 330, 450, 300], Spotify: [700, 372, 470, 290] };
  var pointer = { x: 640, y: 420 };
  // The pretend PC's look (the gear's "Your PC") and Lens Music's extras (the Media tab).
  var PACKS = [
    { id: "obsidian", label: "Obsidian", base: "#09090B", accent: "#FAFAFA", light: false }, { id: "midnight", label: "Midnight", base: "#050507", accent: "#818CF8", light: false },
    { id: "nord-frost", label: "Nord Frost", base: "#2E3440", accent: "#88C0D0", light: false }, { id: "tokyo-night", label: "Tokyo Night", base: "#1A1B26", accent: "#7AA2F7", light: false },
    { id: "catppuccin-mocha", label: "Catppuccin Mocha", base: "#1E1E2E", accent: "#CBA6F7", light: false }, { id: "gruvbox-warm", label: "Gruvbox Warm", base: "#282828", accent: "#FE8019", light: false },
    { id: "rose-pine", label: "Rosé Pine", base: "#191724", accent: "#EBBCBA", light: false }, { id: "alabaster-daylight", label: "Alabaster Daylight", base: "#EEEEF0", accent: "#2563EB", light: true },
    { id: "paper-minimal", label: "Paper Minimal", base: "#F5F1E8", accent: "#C2410C", light: true },
  ];
  var look = { pack: "obsidian", accent: "", undo: [] };
  var lookMsg = function (list) {
    var p = PACKS.filter(function (x) { return x.id === look.pack; })[0] || PACKS[0];
    var m = { t: "look", pack: p.id, label: p.label, base: p.base, accent: look.accent || p.accent, light: p.light };
    if (list) m.packs = PACKS;
    return m;
  };
  var mus = { shuffle: false, repeat: "none", sleepAt: null, sleepEnd: false };
  var musicMsg = function () {
    return { t: "music", on: true, lyrics: true, history: true, sources: [{ id: "spotify", label: "Spotify", playing: song.playing, active: true }, { id: "firefox", label: "Firefox", playing: false, active: false }], canShuffle: true, canRepeat: true, shuffle: mus.shuffle, repeat: mus.repeat, sleepAt: mus.sleepAt, sleepEnd: mus.sleepEnd };
  };
  var WORDS = ["Harbour lights along the water", "Every window holds a star", "We were quiet, we were laughing", "Counting boats from where we are", "Slow tide, carry us over", "Morning finds us where we fell", "Harbour lights, a little closer", "Nothing more we need to tell"];
  // Agents: a request from a connected app, one run, and what happened lately.
  var agents = {
    waiting: [{ id: "lens-1", client: "Claude", tool: "move_files", text: "Move 14 screenshots from Desktop into Pictures\\Screenshots.", token: "t1", at: Date.now() - 40000 }],
    running: [{ id: "ai-7", goal: "Sum up this week's downloads" }],
    recent: [
      { ts: Date.now() - 300000, client: "TribeCode", tool: "open_app", outcome: "approved", ok: true },
      { ts: Date.now() - 1500000, client: "Lens", tool: "snap_window", outcome: "ok", ok: true },
      { ts: Date.now() - 4000000, client: "Claude", tool: "close_window", outcome: "declined", ok: true },
    ],
  };

  // The site's screen beside the phone listens here: every message the phone sends ("out") and
  // every answer the pretend PC gives ("in"), as plain objects. window.__lensDemoPC.handle() lets
  // that screen act on the pretend PC too (a click on a window or a dock icon), so both stay in step.
  var emit = function (dir, m) { try { window.dispatchEvent(new CustomEvent("lensdemo", { detail: { dir: dir, m: m } })); } catch (e) { /* no listener */ } };
  var live = null;
  window.__lensDemoPC = {
    apps: apps, windows: windows, tracks: tracks, song: song, icons: ICONS, geo: geo, agents: agents,
    handle: function (m) { if (live) live.handle(m); },
    // The site's tour runs again and again: the request from Claude comes back each time.
    resetAgents: function () {
      agents.waiting = [{ id: "lens-" + Date.now(), client: "Claude", tool: "move_files", text: "Move 14 screenshots from Desktop into Pictures\\Screenshots.", token: "t1", at: Date.now() - 40000 }];
      geo["Lens Browser"] = [64, 62, 690, 452]; geo.Notes = [792, 64, 410, 270]; geo.Files = [150, 330, 450, 300]; geo.Spotify = [700, 372, 470, 290];
      if (live) live.push({ t: "agents", waiting: agents.waiting, running: agents.running, recent: agents.recent.slice(0, 8) });
    },
  };

  // ---- the Desk picture: the pretend desktop drawn the way the monitor beside the phone shows it
  var pics = {}, lastKey = "", frameHeld = false, onScreen = true;
  // Whether the phone is on screen in the page around it (the site pauses demos it can't see).
  if (window.IntersectionObserver) {
    new IntersectionObserver(function (e) { onScreen = e[e.length - 1].isIntersecting; }).observe(document.documentElement);
  }
  function img(src) {
    if (!src) return null;
    if (!pics[src]) { var i = new Image(); i.onload = function () { i.ok = true; }; i.src = src; pics[src] = i; }
    return pics[src].ok ? pics[src] : null;
  }
  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function lines(c, x, y, w, n, gap) { c.fillStyle = "#2a2b32"; for (var k = 0; k < n; k++) { rr(c, x, y + k * gap, w * (0.6 + ((k * 37) % 40) / 100), 8, 4); c.fill(); } }
  function drawDesk() {
    var cv = document.createElement("canvas");
    // Drawn at 800 x 500 (the pretend screen scaled to 5/8): a small picture keeps encoding and
    // sealing it short, which matters because the site's other demos share the main thread.
    cv.width = 800; cv.height = 500;
    var c = cv.getContext("2d");
    c.scale(0.625, 0.625);
    var g = c.createLinearGradient(0, 0, 1280, 800);
    g.addColorStop(0, "#14151c"); g.addColorStop(0.6, "#0d0f14"); g.addColorStop(1, "#151826");
    c.fillStyle = g; c.fillRect(0, 0, 1280, 800);
    c.fillStyle = "#101116"; c.fillRect(0, 0, 1280, 30);
    c.fillStyle = "#ececf0"; c.font = "600 13px Arial"; c.textAlign = "center";
    var d = new Date(); c.fillText(((d.getHours() + 11) % 12 + 1) + ":" + ("0" + d.getMinutes()).slice(-2) + (d.getHours() < 12 ? " AM" : " PM"), 640, 20);
    c.textAlign = "left";
    var order = windows.filter(function (w) { return !w.front; }).concat(windows.filter(function (w) { return w.front; }));
    order.forEach(function (w) {
      var r = geo[w.app] || [300, 120, 540, 360];
      var x = r[0], y = r[1], ww = r[2], hh = r[3];
      c.save();
      rr(c, x, y, ww, hh, 12); c.fillStyle = "#17181d"; c.fill();
      c.lineWidth = 1; c.strokeStyle = w.front ? "rgba(255,255,255,.22)" : "rgba(255,255,255,.09)"; c.stroke();
      c.clip();
      c.fillStyle = "#1e1f25"; c.fillRect(x, y, ww, 30);
      var ic = img(w.icon); if (ic) c.drawImage(ic, x + 10, y + 7, 16, 16);
      c.fillStyle = w.front ? "#ececf0" : "#a3a3ad"; c.font = "12px Arial"; c.fillText(String(w.title || w.app).slice(0, 48), x + 34, y + 20);
      var bx = x + 14, by = y + 44;
      if (w.app === "Lens Browser") {
        var hg = c.createLinearGradient(bx, 0, bx + ww - 28, 0); hg.addColorStop(0, "#4338ca"); hg.addColorStop(1, "#0e7490");
        rr(c, bx, by + 28, ww - 28, 92, 10); c.fillStyle = hg; c.fill();
        c.fillStyle = "#fff"; c.font = "700 30px Arial"; c.fillText("Lens", bx + 18, by + 84);
        c.font = "14px Arial"; c.fillText("the everything open-source desktop", bx + 100, by + 84);
        c.fillStyle = "#ececf0"; c.font = "700 16px Arial"; c.fillText("Your desktop, your way.", bx, by + 150);
        lines(c, bx, by + 166, ww - 40, 8, 22);
      } else if (w.app === "Notes") {
        c.fillStyle = "#ececf0"; c.font = "14px Arial";
        ["Pick up the cake", "Call Sam about Sunday", "See you at 7"].forEach(function (t, k) { c.fillText(t, bx, by + 18 + k * 30); });
      } else if (w.app === "Files") {
        c.fillStyle = "#a3a3ad"; c.font = "12px Arial";
        ["Downloads", "Documents", "Pictures", "Music"].forEach(function (t, k) { c.fillText(t, bx, by + 14 + k * 24); });
        c.fillStyle = "#ececf0";
        ["Holiday photos", "Lens-setup.exe", "Saturday plans.txt", "Budget 2027.xlsx", "Harbour Lights.mp3"].forEach(function (t, k) { c.fillText(t, bx + 120, by + 14 + k * 26); });
      } else if (w.app === "Spotify") {
        var t = tracks[song.i], art = img(t.art);
        if (art) c.drawImage(art, bx, by + 6, 130, 130);
        c.fillStyle = "#ececf0"; c.font = "700 17px Arial"; c.fillText(t.title, bx + 148, by + 30);
        c.fillStyle = "#a3a3ad"; c.font = "13px Arial"; c.fillText(t.artist, bx + 148, by + 52);
        rr(c, bx + 148, by + 76, ww - 190, 4, 2); c.fillStyle = "#2a2b32"; c.fill();
        rr(c, bx + 148, by + 76, (ww - 190) * Math.min(1, song.pos / t.durationMs), 4, 2); c.fillStyle = "#ececf0"; c.fill();
        c.beginPath(); c.arc(bx + 148 + (ww - 190) / 2, by + 118, 18, 0, 7); c.fillStyle = "#fafafa"; c.fill();
        c.fillStyle = "#09090b";
        if (song.playing) { c.fillRect(bx + 148 + (ww - 190) / 2 - 6, by + 110, 4, 16); c.fillRect(bx + 148 + (ww - 190) / 2 + 2, by + 110, 4, 16); }
        else { c.beginPath(); c.moveTo(bx + 148 + (ww - 190) / 2 - 5, by + 108); c.lineTo(bx + 148 + (ww - 190) / 2 + 8, by + 118); c.lineTo(bx + 148 + (ww - 190) / 2 - 5, by + 128); c.fill(); }
      }
      c.restore();
    });
    // The Dock.
    var dw = apps.length * 52 + 16, dx = 640 - dw / 2;
    rr(c, dx, 724, dw, 60, 18); c.fillStyle = "rgba(24,24,28,.92)"; c.fill(); c.strokeStyle = "rgba(255,255,255,.1)"; c.stroke();
    apps.forEach(function (a, k) { var ai = img(a.icon); if (ai) c.drawImage(ai, dx + 14 + k * 52, 734, 40, 40); });
    // The pointer.
    var px = pointer.x, py = pointer.y;
    c.beginPath(); c.moveTo(px, py); c.lineTo(px, py + 20); c.lineTo(px + 5, py + 15); c.lineTo(px + 9, py + 23); c.lineTo(px + 12, py + 21); c.lineTo(px + 8, py + 14); c.lineTo(px + 15, py + 14); c.closePath();
    c.fillStyle = "#fff"; c.fill(); c.strokeStyle = "#000"; c.lineWidth = 1.2; c.stroke();
    return cv.toDataURL("image/jpeg", 0.72);
  }

  // ---- Chat: what the pretend Lens answers
  function answer(text) {
    var t = text.toLowerCase();
    if (/tidy|snap|arrange/.test(t)) return { steps: [{ summary: "Snap Lens Browser to the left, Files and Notes to the right", tidy: true }], text: "Done. Lens Browser is on the left, with Files and Notes stacked on the right." };
    if (/pause|stop the music/.test(t)) return { steps: [{ summary: "Pause Spotify", pause: true }], text: "Paused Harbour Lights." };
    if (/download/.test(t)) return { text: "Your latest download is Lens-setup.exe, in Downloads, from 2 minutes ago." };
    if (/open|running|windows/.test(t)) return { text: "You have " + windows.length + " windows open: " + windows.map(function (w) { return w.app; }).join(", ") + ". " + windows.filter(function (w) { return w.front; }).map(function (w) { return w.app; })[0] + " is in front." };
    return { text: "On it. In the real Lens this goes to the AI you picked in Settings, on your PC." };
  }

  function FakeWS(url) {
    var self = this;
    this.readyState = 0;
    this.ctr = 0;
    this.binaryType = "arraybuffer";
    // Like Lens: this connection's key comes from the stored key, the challenge and the page's
    // own random value (the n= in the socket address).
    var n = /[?&]n=([0-9a-f]{32})/.exec(String(url || ""));
    this.aad = new Uint8Array(16).fill(9);
    this.key = window.LensSeal.sessionKey(window.LensSeal.fromB64url(KEY), this.aad, window.LensSeal.fromHex(n ? n[1] : "00".repeat(16)));
    setTimeout(function () {
      self.readyState = 1;
      self.onmessage && self.onmessage({ data: JSON.stringify({ t: "challenge", c: "09".repeat(16), pc: "Your PC" }) });
    }, 30);
  }
  FakeWS.prototype.push = function (obj) {
    var key = this.key;
    var f = window.LensSeal.frame(key, 1, this.ctr++, new TextEncoder().encode(JSON.stringify(obj)), this.aad);
    this.onmessage && this.onmessage({ data: f.buffer });
    emit("in", obj);
  };
  FakeWS.prototype.now = function () {
    var t = tracks[song.i];
    if (song.playing) { song.pos = Math.min(t.durationMs, song.pos + (Date.now() - song.at)); }
    song.at = Date.now();
    this.push({ t: "now", title: t.title, artist: t.artist, app: "Spotify", playing: song.playing, positionMs: song.pos, durationMs: t.durationMs, volume: song.volume });
  };
  FakeWS.prototype.send = function (bytes) {
    var key = this.key;
    var got = window.LensSeal.unframe(key, 0, new Uint8Array(bytes), this.aad);
    if (!got) return;
    var m = JSON.parse(new TextDecoder().decode(got.plain));
    emit("out", m);
    this.handle(m);
  };
  // Claude mode: a pretend Claude app (the real one is read with UI Automation, claude.rs).
  var cid = function (n) { return ("00000000000" + n.toString(16)).slice(-12); };
  var cl = {
    open: true, front: false, mode: "Claude", title: "Plan a picnic for Saturday", stop: false,
    chats: ["Plan a picnic for Saturday", "Sourdough starter, day 3", "Trip budget", "Fix my bike's gears"],
    msgs: {
      "Plan a picnic for Saturday": [{ me: true, text: "Plan a picnic for six on Saturday." }, { me: false, text: "Here's a simple plan:\nSandwiches, fruit and lemonade.\nA blanket, a frisbee and a speaker.\nThe park by the river opens at 9." }],
    },
    asks: [{ id: cid(901), label: "Allow once", q: "Claude wants to read Saturday plans.txt" }, { id: cid(902), label: "Deny", q: "Claude wants to read Saturday plans.txt" }],
  };
  var clView = function () {
    return {
      t: "claudeview", title: cl.title, mode: cl.mode, newId: cid(1), stop: cl.stop ? cid(2) : null, canType: true, canReply: false, model: "Sonnet", usage: "", note: "", tabs: [], thread: [], nav: [],
      modes: ["Claude", "Code"].map(function (n, k) { return { id: cid(10 + k), name: n, on: cl.mode === n }; }),
      projects: [{ id: cid(20), name: "Home", state: "" }, { id: cid(21), name: "Garden", state: "Unread messages" }],
      chats: cl.chats.map(function (c, k) { return { id: cid(100 + k), name: c, pinned: false }; }),
      msgs: cl.msgs[cl.title] || [], asks: cl.asks,
    };
  };
  FakeWS.prototype.handle = function (m) {
    if (m.t === "hello") {
      live = this;
      this.push({ t: "welcome", pc: "Your PC", level: "full", apps: apps });
      this.now();
      this.push({ t: "art", url: tracks[song.i].art });
      this.push({ t: "windows", list: windows });
      this.push(lookMsg(true));
      this.push(musicMsg());
    } else if (m.t === "claude") {
      var me2 = this;
      if (m.a === "watch") { this.push({ t: "claude", open: cl.open, front: cl.front }); if (m.on) this.push(clView()); return; }
      if (m.a === "open") { cl.open = true; cl.front = true; this.push({ t: "claude", open: true, front: true }); }
      else if (m.a === "go") {
        var k = parseInt(m.id, 16);
        if (k >= 100) cl.title = cl.chats[k - 100] || cl.title;
        else if (k === 10 || k === 11) cl.mode = k === 10 ? "Claude" : "Code";
      } else if (m.a === "new") { cl.title = "New chat"; cl.chats.unshift("New chat"); }
      else if (m.a === "stop") cl.stop = false;
      else if (m.a === "press") cl.asks = cl.asks.filter(function (a) { return a.q !== (cl.asks.filter(function (x) { return x.id === m.id; })[0] || {}).q; });
      else if (m.a === "send") {
        (cl.msgs[cl.title] = cl.msgs[cl.title] || []).push({ me: true, text: m.s });
        cl.stop = true;
        setTimeout(function () { cl.msgs[cl.title].push({ me: false, text: "On it. This is the website's pretend PC, so the reply is made up here; with Lens on your PC it is Claude's own." }); cl.stop = false; me2.push(clView()); }, 1200);
      }
      this.push(clView());
    } else if (m.t === "look") {
      var before = { pack: look.pack, accent: look.accent }, id = "u" + Date.now();
      if (m.k === "undo") {
        var u = look.undo.filter(function (x) { return x.id === m.v; })[0];
        if (u) { look.pack = u.pack; look.accent = u.accent; }
        this.push({ t: "note", text: "Put back" });
      } else {
        if (m.k === "pack") { look.pack = m.v; look.accent = ""; }
        else if (m.k === "mode") { look.pack = m.v === "light" ? "alabaster-daylight" : "obsidian"; look.accent = ""; }
        else if (m.k === "accent") look.accent = m.v;
        look.undo.push({ id: id, pack: before.pack, accent: before.accent });
        this.push({ t: "note", text: m.k === "accent" ? "Accent changed on your PC" : "Theme changed on your PC", undo: id });
      }
      this.push(lookMsg(false));
      this.push({ t: "demo", look: lookMsg(false) });
    } else if (m.t === "music") {
      if (m.a === "shuffle") mus.shuffle = !!m.on;
      else if (m.a === "repeat") mus.repeat = ["none", "track", "list"][m.v] || "none";
      else if (m.a === "sleep") { mus.sleepEnd = !!m.end; mus.sleepAt = m.min ? Date.now() + m.min * 60000 : null; }
      else if (m.a === "lyrics") this.push({ t: "lyrics", key: "t" + song.i, found: true, synced: true, instrumental: false, from: "lrclib", lines: WORDS.map(function (w, k) { return [8000 + k * 24000, w]; }) });
      else if (m.a === "played") this.push({ t: "played", list: tracks.map(function (t, k) { return { title: t.title, artist: t.artist, app: "Spotify", at: Date.now() - (k + 1) * 240000 }; }) });
      else if (m.a === "open") this.push({ t: "demo", hud: "Lens Music is on the big screen" });
      this.push(musicMsg());
    } else if (m.t === "list") {
      this.push({ t: "windows", list: windows });
    } else if (m.t === "media") {
      this.now();
      if (m.a === "play_pause" || m.a === "playpause" || m.a === "toggle") song.playing = !song.playing;
      else if (m.a === "play") song.playing = true;
      else if (m.a === "pause") song.playing = false;
      else if (m.a === "next" || m.a === "prev" || m.a === "previous") {
        song.i = (song.i + (m.a === "next" ? 1 : tracks.length - 1)) % tracks.length;
        song.pos = 0;
        windows[0].title = tracks[song.i].title + " - " + tracks[song.i].artist;
        this.push({ t: "art", url: tracks[song.i].art });
        this.push({ t: "windows", list: windows });
      } else if (m.a === "seek" && typeof m.v === "number") song.pos = m.v;
      this.now();
    } else if (m.t === "volume") {
      song.volume = m.v;
      this.now();
    } else if (m.t === "frame") {
      // Drawing and sealing a picture is the demo's heaviest work and the site's other demos share
      // the main thread. So one ask is held at a time, nothing is drawn while the phone is off
      // screen, and a still desktop is answered only after a few seconds.
      if (frameHeld) return;
      frameHeld = true;
      var self = this, held = 0;
      var deskKey = function () { return JSON.stringify([windows, geo, pointer, song.i, song.playing]); };
      var tryNow = function () {
        var key = deskKey();
        if (!onScreen || document.hidden || (key === lastKey && held++ < 14)) { setTimeout(tryNow, 250); return; }
        frameHeld = false;
        lastKey = key;
        self.push({ t: "frame", w: 800, h: 500, jpg: drawDesk() });
      };
      setTimeout(tryNow, 140);
    } else if (m.t === "point") {
      pointer.x = Math.round(m.x * 1279); pointer.y = Math.round(m.y * 799);
    } else if (m.t === "click" || m.t === "button") {
      // A tap on the Desk picture: the monitor beside the phone hit-tests it (mobilepc.js).
    } else if (m.t === "ask") {
      var me = this, ans = answer(m.s), id = "ai-" + Date.now();
      agents.running.unshift({ id: id, goal: m.s.slice(0, 140) });
      this.push({ t: "reply", a: m.a, id: id });
      this.push({ t: "agents", waiting: agents.waiting, running: agents.running, recent: agents.recent });
      var at = 500;
      (ans.steps || []).forEach(function (st, k) {
        setTimeout(function () { me.push({ t: "ai", a: m.a, k: "proposal", ev: { call: "c" + k, summary: st.summary, waits: false } }); }, at);
        setTimeout(function () {
          if (st.tidy) me.push({ t: "demo", tidy: true });
          if (st.pause) { me.handle({ t: "media", a: "pause" }); }
          me.push({ t: "ai", a: m.a, k: "result", ev: { call: "c" + k, ok: true, message: "Done" } });
        }, at + 700);
        at += 1100;
      });
      ans.text.split(/(?= )/).forEach(function (w, k) { setTimeout(function () { me.push({ t: "ai", a: m.a, k: "delta", ev: { text: w } }); }, at + k * 45); });
      setTimeout(function () {
        me.push({ t: "ai", a: m.a, k: "done", ev: {} });
        agents.running = agents.running.filter(function (r) { return r.id !== id; });
        agents.recent.unshift({ ts: Date.now(), client: "Lens", tool: ans.steps ? "snap_window" : "answer", outcome: "ok", ok: true });
        me.push({ t: "agents", waiting: agents.waiting, running: agents.running, recent: agents.recent.slice(0, 8) });
      }, at + ans.text.split(" ").length * 45 + 200);
    } else if (m.t === "agents") {
      this.push({ t: "agents", waiting: agents.waiting, running: agents.running, recent: agents.recent.slice(0, 8) });
    } else if (m.t === "decide") {
      var x = agents.waiting.filter(function (w) { return w.id === m.id; })[0];
      agents.waiting = agents.waiting.filter(function (w) { return w.id !== m.id; });
      if (x) {
        agents.recent.unshift({ ts: Date.now(), client: x.client, tool: x.tool, outcome: m.ok ? "approved" : "declined", ok: true });
        this.push({ t: "demo", hud: m.ok ? x.client + " moved 14 screenshots" : "You turned down " + x.client });
      }
      this.push({ t: "agents", waiting: agents.waiting, running: agents.running, recent: agents.recent.slice(0, 8) });
    } else if (m.t === "stop") {
      agents.running = m.id ? agents.running.filter(function (r) { return r.id !== m.id; }) : [];
      this.push({ t: "agents", waiting: agents.waiting, running: agents.running, recent: agents.recent.slice(0, 8) });
    } else if (m.t === "win") {
      // The X on a window row: the window goes, and the monitor beside the phone follows.
      var gone = windows.findIndex(function (w) { return w.id === m.id; });
      if (m.a === "close" && gone >= 0) windows.splice(gone, 1);
      if (windows.length && !windows.some(function (w) { return w.front; })) windows[windows.length - 1].front = true;
      this.push({ t: "windows", list: windows });
    } else if (m.t === "focus") {
      windows.forEach(function (w) { w.front = w.id === m.id; });
      this.push({ t: "windows", list: windows });
    } else if (m.t === "launch") {
      // Opening an app that already has a window brings it forward; otherwise it gets one.
      var a = apps.filter(function (x) { return x.id === m.id; })[0];
      if (!a) return;
      var w = windows.filter(function (x) { return x.app === a.name; })[0];
      if (!w) { w = { id: "w" + (windows.length + 1), app: a.name, title: a.name, icon: a.icon, front: false }; windows.push(w); a.running = true; }
      windows.forEach(function (x) { x.front = x === w; });
      this.push({ t: "windows", list: windows });
    }
  };
  FakeWS.prototype.close = function () {};
  window.WebSocket = FakeWS;
})();
