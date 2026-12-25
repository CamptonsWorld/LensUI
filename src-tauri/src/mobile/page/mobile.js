// Lens Mobile: the phone side. Served by Lens on this PC's home-network address; no third-party
// code, no fonts or anything else from the internet. ASCII only (served as-is).
//
// Protocol (src-tauri/src/mobile/mod.rs): the QR code opens http://<pc>:<port>/#p=<id>.<key>.
// The key stays on this phone (the fragment is never sent). The page opens a WebSocket to
// /ws?d=<id>&n=<random>; Lens sends a fresh challenge; every message after that is a sealed
// frame (seal.js) under a key made for this connection (S.sessionKey), bound to that challenge,
// with a counter that only goes up.
(function () {
  "use strict";
  var S = window.LensSeal;
  var $ = function (id) { return document.getElementById(id); };
  var enc = new TextEncoder();
  var dec = new TextDecoder();
  var STORE = "lens.mobile.v1";
  var PREFS = "lens.mobile.prefs";

  var dev = null;          // { id, key (b64url) }
  var key = null;          // Uint8Array(32)
  var skey = null;         // this connection's key (S.sessionKey), set when the challenge arrives
  var pn = null;           // this connection's random value, sent with the socket address
  var ws = null;
  var aad = null;
  var sendCtr = 0;
  var recvCtr = -1;
  var ready = false;
  var level = "full";
  var retry = 0;
  // This phone's own settings (the gear). Kept on the phone; the PC never sees them.
  var DEFAULTS = { speed: 5, scroll: 5, natural: false, tapclick: true, haptics: true, toured: false, mode: "simple", look: "pc", accent: "", start: "desk", quality: "auto", text: "normal", calm: false, tabnames: true, clauto: true };
  var prefs = Object.assign({}, DEFAULTS);

  function load(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode: works until closed */ } }
  prefs = Object.assign(prefs, load(PREFS, {}));

  // A short line at the bottom. With `undo` (a change this phone made on the PC) it stays longer
  // and offers to put it back.
  function toast(msg, undo) {
    var t = $("toast");
    $("toasttext").textContent = msg;
    $("toastundo").hidden = !undo;
    toast.undo = undo || "";
    t.classList.toggle("act", !!undo);
    t.classList.add("on");
    clearTimeout(toast.h);
    toast.h = setTimeout(function () { t.classList.remove("on"); }, undo ? 6000 : 2200);
  }
  $("toastundo").addEventListener("click", function () {
    if (toast.undo && act({ t: "look", k: "undo", v: toast.undo })) { toast.undo = ""; $("toast").classList.remove("on"); buzz(8); }
  });

  function buzz(ms) {
    if (prefs.haptics && navigator.vibrate) { try { navigator.vibrate(ms || 8); } catch (e) { /* not on iOS */ } }
  }

  function setConn(state, text) {
    var c = $("conn");
    c.classList.toggle("ok", state === "ok");
    c.classList.toggle("wait", state === "wait");
    $("connstate").textContent = text;
  }

  // ------------------------------------------------------------------ pairing

  function readDevice() {
    var m = /#p=([0-9a-f]{16})\.([A-Za-z0-9_-]{43})/.exec(location.hash);
    if (m) {
      dev = { id: m[1], key: m[2] };
      save(STORE, dev);
      // The key leaves the address bar (and the history) at once.
      history.replaceState(null, "", location.pathname);
    } else {
      dev = load(STORE, null);
    }
    if (dev) key = S.fromB64url(dev.key);
    return !!(dev && key && key.length === 32);
  }

  function phoneName() {
    var ua = navigator.userAgent;
    if (/iPhone/.test(ua)) return "iPhone";
    if (/iPad/.test(ua)) return "iPad";
    var m = /Android [\d.]+; ([^;)]+)/.exec(ua);
    if (m && !/^K$/.test(m[1])) return m[1].trim().slice(0, 40);
    if (/Android/.test(ua)) return "Android phone";
    return "Phone";
  }

  // ------------------------------------------------------------------ connection

  function connect() {
    if (!dev) return;
    setConn("wait", retry ? "Reconnecting" : "Connecting");
    ready = false;
    key = S.fromB64url(dev.key);
    skey = null;
    aad = null;
    pn = new Uint8Array(16);
    try {
      crypto.getRandomValues(pn);
      ws = new WebSocket("ws://" + location.host + "/ws?d=" + dev.id + "&n=" + S.toHex(pn));
    } catch (e) {
      return later();
    }
    ws.binaryType = "arraybuffer";
    ws.onmessage = function (ev) {
      if (typeof ev.data === "string") {
        var m;
        try { m = JSON.parse(ev.data); } catch (e) { return; }
        if (m.t === "challenge") {
          // One challenge per connection: a second one would restart the counters under the same key.
          if (skey || !/^[0-9a-f]{32}$/.test(m.c)) return;
          aad = S.fromHex(m.c);
          skey = S.sessionKey(key, aad, pn);
          sendCtr = 0;
          recvCtr = -1;
          $("pcname").textContent = m.pc || "Your PC";
          send({ t: "hello", name: phoneName(), w: screen.width, h: screen.height });
        } else if (m.t === "refused") {
          refused(m.why);
        }
        return;
      }
      if (!skey) return;
      var got = S.unframe(skey, 1, new Uint8Array(ev.data), aad);
      if (!got || got.counter <= recvCtr) return;
      recvCtr = got.counter;
      var msg;
      try { msg = JSON.parse(dec.decode(got.plain)); } catch (e) { return; }
      onMessage(msg);
    };
    ws.onclose = function (ev) {
      ready = false;
      if (ev.code === 4001) return refused("forgotten");
      if (ev.code === 4002) return refused("off");
      later();
    };
    ws.onerror = function () { /* onclose follows */ };
  }

  function later() {
    retry++;
    setConn("wait", "Looking for your PC");
    clearTimeout(later.h);
    later.h = setTimeout(connect, Math.min(8000, 600 * Math.pow(1.6, retry)));
  }

  function refused(why) {
    ready = false;
    if (why === "forgotten" || why === "unknown") {
      try { localStorage.removeItem(STORE); } catch (e) { /* nothing to remove */ }
      dev = null;
      showPairing();
      toast(why === "forgotten" ? "Your PC removed this phone. Scan a new code to pair again." : "This code was already used. Show a new one in Lens.");
    } else if (why === "off") {
      setConn("", "Lens Mobile is off on your PC");
      clearTimeout(later.h);
      later.h = setTimeout(connect, 5000);
    } else if (why === "full") {
      setConn("", "Too many phones are connected");
    } else {
      later();
    }
  }

  function send(obj) {
    if (!ws || ws.readyState !== 1 || !aad || !skey) return false;
    var f = S.frame(skey, 0, sendCtr++, enc.encode(JSON.stringify(obj)), aad);
    ws.send(f);
    return true;
  }

  function act(obj) {
    if (!ready) { toast("Not connected yet"); return false; }
    return send(obj);
  }

  setInterval(function () { if (ready) send({ t: "ping" }); }, 15000);

  // ------------------------------------------------------------------ messages from the PC

  function onMessage(m) {
    switch (m.t) {
      case "welcome":
        ready = true;
        retry = 0;
        level = m.level || "full";
        setArcade(m.arcade !== false);
        // First connection: Lens hands this phone its own key (the QR code's key is now spent).
        if (m.rekey && /^[A-Za-z0-9_-]{43}$/.test(m.rekey)) {
          dev.key = m.rekey;
          save(STORE, dev);
        }
        $("pcname").textContent = m.pc || "Your PC";
        setConn("ok", "Connected");
        setLocks();
        if (m.apps) renderApps(m.apps);
        setBuddy(m.buddy);
        if (!prefs.toured) showTour();
        send({ t: "claude", a: "watch", on: document.body.dataset.tab === "claude" && level === "full" });
        onTab();
        break;
      case "now": renderNow(m); break;
      case "art": setArt(m.url); break;
      case "apps": renderApps(m.apps || []); break;
      case "windows": renderWindows(m.list || []); break;
      case "game": onGame(m); break;
      case "note": toast(m.text, m.undo); break;
      case "look": onLook(m); break;
      case "music": onMusic(m); break;
      case "lyrics": onLyrics(m); break;
      case "played": onPlayed(m); break;
      case "level":
        level = m.level;
        setLocks();
        onTab();
        break;
      case "frame": onFrame(m); break;
      case "reply": onReply(m); break;
      case "ai": onAi(m); break;
      case "agents": renderAgents(m); break;
      case "claude": onClaude(m); break;
      case "claudeview": onClaudeView(m); break;
      case "bye":
        ready = false;
        setConn("", m.text || "Disconnected");
        if (m.forget) refused("forgotten");
        break;
    }
  }

  // The PC says whether its build offers the Lens Arcade. Without it, Remote has no Play and no
  // line here mentions games (the Arcade is hidden for now, src/features.ts on the PC).
  var arcade = true;
  function setArcade(on) {
    arcade = on;
    var b = $("rseg").querySelector('[data-tab="play"]');
    if (b) b.hidden = !on;
    ["padlocked", "keyslocked", "desklocked"].forEach(function (id) {
      var p = $(id) && $(id).querySelector("p");
      if (!p || on) return;
      for (var n = p.firstChild; n; n = n.nextSibling) {
        if (n.nodeType === 3) n.nodeValue = n.nodeValue.replace("media, apps and games only", "media and apps only");
      }
    });
    if (!on && lastRemote === "play") lastRemote = "pad";
    if (!on && document.body.dataset.tab === "play") setTab("pad");
  }

  function setLocks() {
    ["padlocked", "keyslocked", "desklocked", "chatlocked", "agentslocked", "cllocked"].forEach(function (id) { $(id).hidden = level === "full"; });
    // Closing windows acts as you at the PC, so only Everything phones get the X.
    document.body.classList.toggle("remoteonly", level !== "full");
    drawPc();
  }

  // ------------------------------------------------------------------ tabs

  // Desk, Chat, Agents and Apps are tabs of their own; Trackpad, Keys, Media and Play sit under
  // Remote, with the last one used remembered.
  var REMOTE = { pad: 1, keys: 1, media: 1, play: 1 };
  var lastRemote = "pad";
  function setTab(t) {
    if (t === "remote") t = lastRemote;
    var was = document.body.dataset.tab;
    if (was === "claude" && t !== "claude" && ready) send({ t: "claude", a: "watch", on: false });
    if (t === "claude" && was !== "claude") {
      claude.back = was || "desk";
      if (ready) send({ t: "claude", a: "watch", on: level === "full" });
    }
    if (REMOTE[t]) lastRemote = t;
    document.body.dataset.tab = t;
    document.body.classList.toggle("remote", !!REMOTE[t]);
    document.body.classList.remove("chrome");
    var bs = $("tabs").querySelectorAll("button");
    for (var i = 0; i < bs.length; i++) bs[i].classList.toggle("on", bs[i].dataset.tab === t || (bs[i].dataset.tab === "remote" && !!REMOTE[t]));
    var rs = $("rseg").querySelectorAll("button");
    for (var j = 0; j < rs.length; j++) rs[j].classList.toggle("on", rs[j].dataset.tab === t);
    if (t === "apps") act({ t: "list" });
    if (t === "agents" && ready) send({ t: "agents" });
    if (t === "keys") setTimeout(function () { $("type").focus(); }, 60);
    onTab();
  }
  function onTab() {
    if (document.body.dataset.tab === "desk") { askFrame(); if (ready) send({ t: "list" }); }
    if (document.body.dataset.tab === "chat") scrollChat();
    if (buddyView) buddyView.setPaused(document.body.dataset.tab !== "chat");
    if (document.body.dataset.tab === "claude") drawClaude();
  }
  $("tabs").addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (b) { setTab(b.dataset.tab); buzz(4); }
  });
  $("rseg").addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (b) { setTab(b.dataset.tab); buzz(4); }
  });

  // ------------------------------------------------------------------ Claude mode
  // When Claude (Claude for Windows) is in front on the PC, the phone can turn into Claude: chats
  // and projects, the open chat with Claude's replies as they come, Stop, and the answers Claude
  // waits for. Lens reads only what the Claude app shows on screen (claude.rs) and presses the
  // app's own buttons; nothing here is made up or stored.

  var claude = { open: false, front: false, v: null, sub: "list", dismissed: false, back: "desk", asks: 0, seenMsgs: 0 };
  function onClaude(m) {
    var wasFront = claude.front;
    claude.open = !!m.open;
    claude.front = !!m.front;
    if (!claude.front) claude.dismissed = false;
    drawClaudeCard();
    var t = document.body.dataset.tab;
    if (claude.front && !wasFront && prefs.clauto && !claude.dismissed && level === "full" && t !== "claude" && t !== "keys" && t !== "pad" && t !== "play") {
      setTab("claude");
      buzz(10);
    }
    if (t === "claude") drawClaude();
  }
  function drawClaudeCard() {
    $("clcard").hidden = !(claude.front && !claude.dismissed);
    $("clappstate").textContent = claude.front ? "In front on your PC" : claude.open ? "Open on your PC" : "Open Claude on your PC";
  }
  function onClaudeView(v) {
    var before = claude.v;
    claude.v = v;
    var asks = askCount(v);
    if (asks > claude.asks && document.body.dataset.tab === "claude") { buzz(20); if (claude.sub !== "needs") toast("Claude is waiting for you"); }
    claude.asks = asks;
    if (document.body.dataset.tab !== "claude") return;
    // Opening a chat from the list moves to it once the app shows it.
    if (claude.goChat && before && v.title !== before.title) { claude.goChat = false; setClaudeSub("chat"); }
    drawClaude();
  }
  // One per question: Allow and Deny on the same prompt are one thing to answer.
  function askCount(v) {
    var qs = {};
    (v.asks || []).forEach(function (a) { qs[a.q] = 1; });
    return Object.keys(qs).length;
  }
  function setClaudeSub(s) {
    claude.sub = s;
    var bs = $("clseg").querySelectorAll("button");
    for (var i = 0; i < bs.length; i++) bs[i].classList.toggle("on", bs[i].dataset.cl === s);
    drawClaude();
    if (s === "chat") setTimeout(function () { var b = $("clmsgs"); b.scrollTop = b.scrollHeight; }, 0);
  }
  function claudeRow(name, sub, onTap) {
    var w = el("div", "win");
    var b = el("button", "winmain");
    var d = el("div");
    d.appendChild(el("b", "", name));
    if (sub) d.appendChild(el("small", "", sub));
    b.appendChild(d);
    b.addEventListener("click", onTap);
    w.appendChild(b);
    return w;
  }
  function drawClaude() {
    var v = claude.v || {};
    $("clclosed").hidden = claude.open || level !== "full";
    $("clstate").textContent = !claude.open ? "Not open on your PC" : claude.front ? (v.mode ? v.mode + " \u00b7 in front on your PC" : "In front on your PC") : (v.mode ? v.mode + " \u00b7 open on your PC" : "Open on your PC");
    $("clstate").classList.toggle("live", claude.front);
    var asks = v.asks || [];
    $("clcount").hidden = !asks.length;
    $("clcount").textContent = askCount(v);
    ["list", "chat", "needs"].forEach(function (s) { $("cl-" + s).hidden = claude.sub !== s; });

    // Chats: the Claude/Code switch, New chat, projects, recents.
    var modes = $("clmodes");
    modes.textContent = "";
    modes.hidden = !(v.modes || []).length;
    (v.modes || []).forEach(function (m) {
      var b = el("button", m.on ? "on" : "", m.name);
      b.setAttribute("aria-pressed", m.on ? "true" : "false");
      b.addEventListener("click", function () { act({ t: "claude", a: "go", id: m.id }); buzz(6); });
      modes.appendChild(b);
    });
    $("clnew").hidden = !v.newId;
    var pj = $("clprojects");
    pj.textContent = "";
    $("clprojlabel").hidden = !(v.projects || []).length;
    (v.projects || []).forEach(function (p) {
      var b = el("button", "clchip" + (/running|working/i.test(p.state) ? " run" : /unread|waiting|needs/i.test(p.state) ? " new" : ""));
      b.appendChild(el("i"));
      b.appendChild(el("span", "", p.name));
      if (p.state) b.appendChild(el("small", "", p.state));
      b.addEventListener("click", function () { act({ t: "claude", a: "go", id: p.id }); claude.goChat = true; buzz(6); });
      pj.appendChild(b);
    });
    var cl = $("clchats");
    cl.textContent = "";
    var chats = (v.chats || []).slice().sort(function (a, b) { return (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0); });
    if (!chats.length) cl.appendChild(el("p", "empty", claude.open ? "Your chats show here when Claude's side bar is open on your PC." : "Nothing yet."));
    chats.forEach(function (c) {
      cl.appendChild(claudeRow(c.name, c.name === v.title ? "Open now" : c.state || (c.pinned ? "Pinned" : ""), function () {
        act({ t: "claude", a: "go", id: c.id });
        claude.goChat = true;
        buzz(6);
      }));
    });
    $("clusage").textContent = [v.model ? "Model: " + v.model : "", v.usage ? "Use: " + v.usage : "", v.note || ""].filter(Boolean).join(" \u00b7 ");

    // The open chat.
    $("cltitle").textContent = v.title || "Claude";
    var tabs = $("cltabs");
    tabs.textContent = "";
    var thread = (v.thread || []).length > 0;
    if (thread) {
      ["Chat", "Thread"].forEach(function (n) {
        var on = (claude.pane || "Chat") === n;
        var b = el("button", on ? "on" : "", n);
        b.addEventListener("click", function () { claude.pane = n; drawClaude(); });
        tabs.appendChild(b);
      });
    } else claude.pane = "Chat";
    var list = claude.pane === "Thread" ? v.thread || [] : v.msgs || [];
    var box = $("clmsgs");
    var nearEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
    box.textContent = "";
    if (!list.length) {
      var hi = el("div", "hello");
      hi.appendChild(el("i", "clmark big"));
      hi.lastChild.innerHTML = '<svg><use href="#i-claude"/></svg>';
      hi.appendChild(el("p", "", claude.open ? "Open a chat in Chats, or start one here." : "Claude isn't open on your PC."));
      box.appendChild(hi);
    }
    list.forEach(function (m) {
      var row = el("div", "msg" + (m.me ? " me" : " cl"));
      row.appendChild(el("p", "", m.text));
      box.appendChild(row);
    });
    if (nearEnd || list.length !== claude.seenMsgs) box.scrollTop = box.scrollHeight;
    claude.seenMsgs = list.length;
    var busy = !!v.stop;
    $("clbusy").hidden = !busy;
    $("clstop").hidden = !busy;
    $("clsend").hidden = busy && !$("clin").value.trim();
    $("clin").placeholder = claude.pane === "Thread" ? "Reply in this thread" : "Message Claude on your PC";
    $("clquick").hidden = !list.some(function (m) { return !m.me; });

    // What Claude waits for: its own buttons, grouped by the question they answer.
    var ab = $("clasks");
    ab.textContent = "";
    if (!asks.length) ab.appendChild(el("p", "empty", "Claude isn't waiting for you."));
    var groups = [];
    asks.forEach(function (a) {
      var g = groups.filter(function (x) { return x.q === a.q; })[0];
      if (!g) { g = { q: a.q, list: [] }; groups.push(g); }
      g.list.push(a);
    });
    groups.forEach(function (g) {
      var c = el("div", "card clask");
      var who = el("div", "who");
      who.appendChild(el("b", "", "Claude is waiting"));
      who.appendChild(el("small", "", v.title || ""));
      c.appendChild(who);
      if (g.q) c.appendChild(el("p", "", g.q));
      var row = el("div", "clanswers");
      g.list.forEach(function (a) {
        var b = el("button", /^(deny|don't|do not|decline|reject)/i.test(a.label) ? "ghost" : "primary", a.label);
        b.addEventListener("click", function () {
          c.classList.add("gone");
          act({ t: "claude", a: "press", id: a.id });
          buzz(12);
        });
        row.appendChild(b);
      });
      c.appendChild(row);
      ab.appendChild(c);
    });
  }
  $("clseg").addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (b) { setClaudeSub(b.dataset.cl); buzz(4); }
  });
  $("clback").addEventListener("click", function () { claude.dismissed = true; setTab(claude.back && claude.back !== "claude" ? claude.back : "desk"); buzz(4); });
  $("clshow").addEventListener("click", function () { if (act({ t: "claude", a: "open" })) { toast("Showing Claude on your PC"); buzz(8); } });
  $("clopen").addEventListener("click", function () { if (act({ t: "claude", a: "open" })) { toast("Opening Claude"); buzz(8); } });
  $("clnew").addEventListener("click", function () { act({ t: "claude", a: "new" }); buzz(8); setClaudeSub("chat"); });
  $("clgo").addEventListener("click", function () { setTab("claude"); buzz(8); });
  $("clnotnow").addEventListener("click", function () { claude.dismissed = true; drawClaudeCard(); buzz(4); });
  $("clapp").addEventListener("click", function () {
    if (level === "full") setTab("claude");
    else if (act({ t: "claude", a: "open" })) toast("Opening Claude");
    buzz(8);
  });
  $("clstop").addEventListener("click", function () { act({ t: "claude", a: "stop" }); buzz(12); });
  $("clcopy").addEventListener("click", function () {
    var list = (claude.pane === "Thread" ? (claude.v || {}).thread : (claude.v || {}).msgs) || [];
    var last = list.filter(function (m) { return !m.me; }).pop();
    if (!last) return;
    var done = function () { toast("Copied"); buzz(6); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(last.text).then(done, function () { toast("This browser didn't allow copying"); });
    else toast("This browser didn't allow copying");
  });
  $("clread").addEventListener("click", function () {
    var list = (claude.pane === "Thread" ? (claude.v || {}).thread : (claude.v || {}).msgs) || [];
    var last = list.filter(function (m) { return !m.me; }).pop();
    if (!last || !window.speechSynthesis) return;
    speechSynthesis.cancel();
    speechSynthesis.speak(new SpeechSynthesisUtterance(last.text));
    buzz(6);
  });
  (function () {
    var box = $("clin");
    box.addEventListener("input", function () {
      box.style.height = "auto";
      box.style.height = Math.min(box.scrollHeight, 120) + "px";
      if (claude.v && claude.v.stop) $("clsend").hidden = !box.value.trim();
    });
    $("clcompose").addEventListener("submit", function (e) {
      e.preventDefault();
      var s = box.value.trim();
      if (!s) return;
      if (act({ t: "claude", a: "send", s: s.slice(0, 3000), reply: claude.pane === "Thread" })) {
        box.value = "";
        box.style.height = "auto";
        buzz(8);
      }
    });
  })();

  // ------------------------------------------------------------------ trackpad

  var pad = $("pad");
  var touches = {};
  var pend = { dx: 0, dy: 0, sx: 0, sy: 0 };
  var gesture = null;     // { n, start, moved, x, y, t }
  var lastTap = 0;
  var dragging = false;
  var raf = 0;

  function gain(v) {
    // Pointer acceleration: slow moves stay precise, fast flicks cross the screen.
    var base = 0.6 + prefs.speed * 0.22;
    return base * (1 + Math.min(2.6, Math.max(0, v - 0.25) * 1.8));
  }

  function flush() {
    raf = 0;
    if (Math.abs(pend.dx) >= 1 || Math.abs(pend.dy) >= 1) {
      var dx = Math.trunc(pend.dx), dy = Math.trunc(pend.dy);
      pend.dx -= dx; pend.dy -= dy;
      act({ t: "move", dx: dx, dy: dy });
    }
    if (Math.abs(pend.sx) >= 1 || Math.abs(pend.sy) >= 1) {
      var sx = Math.trunc(pend.sx), sy = Math.trunc(pend.sy);
      pend.sx -= sx; pend.sy -= sy;
      act({ t: "scroll", dx: sx, dy: sy });
    }
  }
  function queue() { if (!raf) raf = requestAnimationFrame(flush); }

  function ripple(x, y) {
    var r = $("ripple"), b = pad.getBoundingClientRect();
    r.style.left = (x - b.left) + "px";
    r.style.top = (y - b.top) + "px";
    r.classList.remove("go");
    void r.offsetWidth;
    r.classList.add("go");
  }

  function count() { return Object.keys(touches).length; }

  pad.addEventListener("pointerdown", function (e) {
    if (e.target.closest(".scrollstrip")) return;
    pad.setPointerCapture(e.pointerId);
    pad.classList.add("active", "used");
    var now = performance.now();
    touches[e.pointerId] = { x: e.clientX, y: e.clientY, t: now };
    var n = count();
    if (n === 1) {
      gesture = { n: 1, start: now, moved: 0, x: e.clientX, y: e.clientY };
      // Tap, then hold: drag.
      if (now - lastTap < 280 && level === "full") {
        dragging = true;
        act({ t: "button", b: "left", down: true });
        buzz(12);
      }
    } else if (gesture) {
      gesture.n = Math.max(gesture.n, n);
    }
  });

  pad.addEventListener("pointermove", function (e) {
    var p = touches[e.pointerId];
    if (!p) return;
    var now = performance.now();
    var dx = e.clientX - p.x, dy = e.clientY - p.y;
    var dt = Math.max(1, now - p.t);
    p.x = e.clientX; p.y = e.clientY; p.t = now;
    if (gesture) gesture.moved += Math.abs(dx) + Math.abs(dy);
    var n = count();
    if (n === 1) {
      var g = gain(Math.hypot(dx, dy) / dt);
      pend.dx += dx * g; pend.dy += dy * g;
    } else if (n === 2) {
      // Two fingers: each finger reports half the scroll.
      var k = prefs.natural ? 1 : -1;
      var sp = 0.24 * prefs.scroll;
      pend.sx += dx * 0.5 * -k * sp; pend.sy += dy * 0.5 * k * sp;
    } else if (n >= 3 && gesture && !gesture.fired) {
      gesture.sx = (gesture.sx || 0) + dx / n;
      gesture.sy = (gesture.sy || 0) + dy / n;
      if (Math.abs(gesture.sx) > 70) { gesture.fired = true; act({ t: "lens", a: gesture.sx < 0 ? "desktop_next" : "desktop_prev" }); buzz(14); }
      else if (gesture.sy < -70) { gesture.fired = true; act({ t: "lens", a: "overview" }); buzz(14); }
      else if (gesture.sy > 70) { gesture.fired = true; act({ t: "lens", a: "show_desktop" }); buzz(14); }
    }
    queue();
  });

  function up(e) {
    if (!touches[e.pointerId]) return;
    delete touches[e.pointerId];
    if (count() > 0) return;
    pad.classList.remove("active");
    var now = performance.now();
    var g = gesture;
    gesture = null;
    if (dragging) {
      dragging = false;
      act({ t: "button", b: "left", down: false });
      lastTap = 0;
      return;
    }
    if (!g || g.fired) return;
    var quick = now - g.start < 240 && g.moved < 14;
    if (!quick) return;
    if (g.n === 1) {
      if (!prefs.tapclick) return;
      act({ t: "click", b: "left" });
      lastTap = now;
      ripple(g.x, g.y);
      buzz(6);
    } else if (g.n === 2) {
      act({ t: "click", b: "right" });
      ripple(g.x, g.y);
      buzz(10);
    } else if (g.n === 3) {
      act({ t: "click", b: "middle" });
    }
  }
  pad.addEventListener("pointerup", up);
  pad.addEventListener("pointercancel", up);

  // The edge strip: one finger scrolls.
  (function () {
    var strip = $("scrollstrip"), y = null;
    strip.addEventListener("pointerdown", function (e) { e.stopPropagation(); strip.setPointerCapture(e.pointerId); y = e.clientY; pad.classList.add("used"); });
    strip.addEventListener("pointermove", function (e) {
      if (y === null) return;
      var d = e.clientY - y; y = e.clientY;
      pend.sy += d * (prefs.natural ? 1.4 : -1.4);
      queue();
    });
    var end = function () { y = null; };
    strip.addEventListener("pointerup", end);
    strip.addEventListener("pointercancel", end);
  })();

  // Physical-feeling mouse buttons: press and hold drags.
  [["lbtn", "left"], ["rbtn", "right"], ["mbtn", "middle"]].forEach(function (pair) {
    var b = $(pair[0]);
    b.addEventListener("pointerdown", function (e) { e.preventDefault(); b.classList.add("down"); act({ t: "button", b: pair[1], down: true }); buzz(8); });
    var rel = function () { if (!b.classList.contains("down")) return; b.classList.remove("down"); act({ t: "button", b: pair[1], down: false }); };
    b.addEventListener("pointerup", rel);
    b.addEventListener("pointercancel", rel);
    b.addEventListener("pointerleave", rel);
  });

  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-lens]");
    if (b) { act({ t: "lens", a: b.dataset.lens }); buzz(8); return; }
    b = e.target.closest("[data-media]");
    if (b) { act({ t: "media", a: b.dataset.media }); buzz(8); return; }
  });

  // Hold to talk: Lens listens while the button is held (voice must be set up on the PC).
  (function () {
    var v = $("voicebtn"), held = false;
    v.addEventListener("pointerdown", function (e) { e.preventDefault(); held = true; v.classList.add("down"); act({ t: "voice", down: true }); buzz(12); });
    var rel = function () { if (!held) return; held = false; v.classList.remove("down"); act({ t: "voice", down: false }); };
    v.addEventListener("pointerup", rel);
    v.addEventListener("pointercancel", rel);
    v.addEventListener("pointerleave", rel);
  })();

  // ------------------------------------------------------------------ keyboard

  var mods = {};
  var ta = $("type");
  function modList() { return Object.keys(mods).filter(function (k) { return mods[k]; }); }
  function clearMods() {
    mods = {};
    var bs = $("mods").querySelectorAll(".mod");
    for (var i = 0; i < bs.length; i++) bs[i].classList.remove("on");
  }
  $("mods").addEventListener("click", function (e) {
    var b = e.target.closest(".mod");
    if (!b) return;
    mods[b.dataset.mod] = !mods[b.dataset.mod];
    b.classList.toggle("on", mods[b.dataset.mod]);
    buzz(5);
  });
  $("keygrid").addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (!b) return;
    act({ t: "key", k: b.dataset.key, mods: modList() });
    clearMods();
    buzz(6);
  });
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-combo]");
    if (!b) return;
    var parts = b.dataset.combo.split("+");
    act({ t: "key", k: parts.pop(), mods: parts });
    buzz(8);
  });

  // Diffs the box against what was sent, so autocorrect and swipe typing come out right.
  function typeInto(box) {
    var sent = "";
    box.addEventListener("input", function () {
      var now = box.value;
      var i = 0;
      while (i < sent.length && i < now.length && sent[i] === now[i]) i++;
      var removed = Array.from(sent.slice(i)).length;
      var added = now.slice(i);
      if (modList().length && added.length === 1 && removed === 0) {
        act({ t: "key", k: added.toLowerCase(), mods: modList() });
        clearMods();
        box.value = sent;
        return;
      }
      for (var r = 0; r < removed; r++) act({ t: "key", k: "backspace", mods: [] });
      if (added) {
        var lines = added.split("\n");
        lines.forEach(function (line, idx) {
          if (line) act({ t: "text", s: line.slice(0, 256) });
          if (idx < lines.length - 1) act({ t: "key", k: "enter", mods: [] });
        });
      }
      sent = now;
      if (sent.length > 400 || /\n$/.test(sent)) { sent = ""; box.value = ""; }
    });
  }
  typeInto(ta);
  typeInto($("desktypein"));
  $("desktype").addEventListener("click", function (e) {
    var b = e.target.closest("[data-key]");
    if (!b) return;
    act({ t: "key", k: b.dataset.key, mods: [] });
    buzz(6);
  });

  // ------------------------------------------------------------------ media

  var nowDur = 0, nowPos = 0, nowAt = 0, playing = false, seeking = false;
  function fmt(ms) {
    var s = Math.max(0, Math.floor(ms / 1000));
    return Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2);
  }
  function fill(el) {
    var max = +el.max || 1;
    el.style.setProperty("--p", (100 * (+el.value) / max) + "%");
  }
  function renderNow(n) {
    $("title").textContent = n.title || "Nothing is playing";
    $("artist").textContent = n.title ? (n.artist || n.app || "") : "Play something on your PC";
    playing = !!n.playing;
    $("ppicon").setAttribute("href", playing ? "#i-pp" : "#i-tri");
    nowDur = n.durationMs || 0; nowPos = n.positionMs || 0; nowAt = Date.now();
    var song = (n.title || "") + "\u001f" + (n.artist || "");
    if (song !== renderNow.song) { renderNow.song = song; if (mopen === "lyrics") { lyr.lines = []; act({ t: "music", a: "lyrics" }); } }
    if (typeof n.volume === "number") { $("vol").value = n.volume; fill($("vol")); }
    tick();
  }
  // ---- Lens Music: which app, shuffle, repeat, lyrics, the sleep timer, Played before.
  var music = { on: false, sources: [], repeat: "none", shuffle: false, sleepAt: 0, sleepEnd: false };
  var lyr = { key: "", lines: [], synced: false, at: -1 }, mopen = "";
  var REPEAT = { none: "Repeat", track: "This song", list: "The list" }, REPEATV = { none: 0, track: 1, list: 2 };
  function musicPanel(which) {
    mopen = mopen === which ? "" : which;
    $("msleeppanel").hidden = mopen !== "sleep";
    $("mlyricspanel").hidden = mopen !== "lyrics";
    $("mplayedpanel").hidden = mopen !== "played";
    $("mlyrics").setAttribute("aria-pressed", mopen === "lyrics" ? "true" : "false");
    $("mplayed").setAttribute("aria-pressed", mopen === "played" ? "true" : "false");
    document.body.classList.toggle("musicopen", !!mopen);
    if (mopen === "lyrics") { lyr.key = ""; $("lyrnote").textContent = "Looking for the words"; $("lyrlines").textContent = ""; act({ t: "music", a: "lyrics" }); }
    if (mopen === "played") act({ t: "music", a: "played" });
  }
  function onMusic(m) {
    music = m;
    var src = $("msources"), list = (m.sources || []);
    // Only worth a row when more than one app is playing.
    src.hidden = list.length < 2;
    src.textContent = "";
    list.forEach(function (x) {
      var b = el("button", x.active ? "on" : "", x.label || "An app");
      b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", x.active ? "true" : "false");
      b.addEventListener("click", function () { act({ t: "music", a: "source", id: x.id }); buzz(6); });
      src.appendChild(b);
    });
    $("mshuffle").hidden = !m.canShuffle;
    $("mshuffle").setAttribute("aria-pressed", m.shuffle ? "true" : "false");
    $("mrepeat").hidden = !m.canRepeat;
    $("mrepeat").setAttribute("aria-pressed", m.repeat && m.repeat !== "none" ? "true" : "false");
    $("mrepeatlabel").textContent = REPEAT[m.repeat] || "Repeat";
    var sleeping = !!m.sleepAt || !!m.sleepEnd;
    $("msleep").setAttribute("aria-pressed", sleeping ? "true" : "false");
    $("msleeplabel").textContent = m.sleepEnd ? "This song" : m.sleepAt ? Math.max(1, Math.round((m.sleepAt - Date.now()) / 60000)) + " min" : "Sleep";
    $("mplayed").hidden = !m.history;
  }
  function onLyrics(m) {
    lyr = { key: m.key || "", lines: m.lines || [], synced: !!m.synced, at: -1 };
    var box = $("lyrlines");
    box.textContent = "";
    box.classList.toggle("plain", !lyr.synced);
    lyr.lines.forEach(function (l) { box.appendChild(el("p", "", l[1] || "\u00b7")); });
    $("lyrnote").textContent = m.instrumental ? "This one has no words." : lyr.lines.length ? (m.from === "lrclib" ? "Lyrics from LRCLIB" : "") : (m.note || "No lyrics found for this song.");
    lyricTick();
  }
  // Follows the song: the line being sung is lit and kept in view.
  function lyricTick() {
    if (mopen !== "lyrics" || !lyr.synced || !lyr.lines.length) return;
    var pos = Math.min(nowDur || Infinity, nowPos + (playing ? Date.now() - nowAt : 0)), at = -1;
    for (var i = 0; i < lyr.lines.length; i++) { if (lyr.lines[i][0] <= pos) at = i; else break; }
    if (at === lyr.at) return;
    var ps = $("lyrlines").children;
    if (ps[lyr.at]) ps[lyr.at].classList.remove("on");
    lyr.at = at;
    if (ps[at]) { ps[at].classList.add("on"); ps[at].scrollIntoView({ block: "center", behavior: prefs.calm ? "auto" : "smooth" }); }
  }
  function onPlayed(m) {
    var box = $("playedlist");
    box.textContent = "";
    if (!m.list || !m.list.length) { box.appendChild(el("p", "empty", "Nothing played yet.")); return; }
    m.list.forEach(function (x) {
      var line = el("div", "line");
      line.appendChild(el("b", "", x.title || "A song"));
      line.appendChild(el("span", "", x.artist || x.app || ""));
      line.appendChild(el("small", "", ago(x.at)));
      box.appendChild(line);
    });
  }
  $("mshuffle").addEventListener("click", function () { act({ t: "music", a: "shuffle", on: !music.shuffle }); buzz(6); });
  $("mrepeat").addEventListener("click", function () { act({ t: "music", a: "repeat", v: ((REPEATV[music.repeat] || 0) + 1) % 3 }); buzz(6); });
  $("mlyrics").addEventListener("click", function () { musicPanel("lyrics"); buzz(4); });
  $("mplayed").addEventListener("click", function () { musicPanel("played"); buzz(4); });
  $("msleep").addEventListener("click", function () { musicPanel("sleep"); buzz(4); });
  $("mopen").addEventListener("click", function () { if (act({ t: "music", a: "open" })) { toast("Showing on your PC"); buzz(8); } });
  $("msleeppick").addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (!b) return;
    var end = b.dataset.end === "1", min = +(b.dataset.min || 0);
    if (act({ t: "music", a: "sleep", min: min, end: end })) { toast(end ? "Pauses after this song" : min ? "Pauses in " + b.textContent : "Sleep timer off"); musicPanel("sleep"); buzz(8); }
  });

  function setArt(url) {
    var img = $("art"), glow = $("artglow");
    if (url) { img.src = url; glow.src = url; img.parentNode.classList.add("has"); }
    else { img.removeAttribute("src"); glow.removeAttribute("src"); img.parentNode.classList.remove("has"); }
  }
  function tick() {
    var pos = Math.min(nowDur, nowPos + (playing ? Date.now() - nowAt : 0));
    $("pos").textContent = fmt(pos);
    $("dur").textContent = fmt(nowDur);
    if (!seeking) { $("seekbar").value = nowDur ? Math.round(1000 * pos / nowDur) : 0; fill($("seekbar")); }
  }
  setInterval(function () { tick(); lyricTick(); }, 500);
  $("seekbar").addEventListener("input", function () { seeking = true; fill(this); });
  $("seekbar").addEventListener("change", function () { seeking = false; act({ t: "media", a: "seek", v: Math.round(nowDur * this.value / 1000) }); });
  $("vol").addEventListener("input", function () { fill(this); });
  $("vol").addEventListener("change", function () { act({ t: "volume", v: +this.value }); });
  document.querySelector(".seg").addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (!b) return;
    var bs = this.querySelectorAll("button");
    for (var i = 0; i < bs.length; i++) bs[i].classList.toggle("on", bs[i] === b);
    $("music").hidden = b.dataset.seg !== "music";
    $("slides").hidden = b.dataset.seg !== "slides";
  });

  // ------------------------------------------------------------------ apps and windows

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  // One of the page's own icons (the <symbol>s at the top of index.html).
  function icon(id) {
    var NS = "http://www.w3.org/2000/svg", g = document.createElementNS(NS, "svg"), u = document.createElementNS(NS, "use");
    g.setAttribute("aria-hidden", "true");
    u.setAttribute("href", "#" + id);
    g.appendChild(u);
    return g;
  }
  function iconImg(src) {
    var i = el("img");
    i.alt = "";
    // Pictures only: PNG, JPEG or SVG as data (Lens's own app icons are URL-encoded SVG).
    if (src && /^data:image\/(png|jpeg|svg\+xml)(;base64)?,/.test(src)) i.src = src;
    return i;
  }
  function renderApps(apps) {
    var g = $("appgrid");
    g.textContent = "";
    if (!apps.length) { g.appendChild(el("p", "empty", "Pin apps to your Dock and they show up here.")); return; }
    apps.forEach(function (a) {
      var b = el("button", "app" + (a.running ? " run" : ""));
      b.appendChild(iconImg(a.icon));
      b.appendChild(el("span", "", a.name));
      b.addEventListener("click", function () { act({ t: "launch", id: a.id }); buzz(8); toast("Opening " + a.name); });
      g.appendChild(b);
    });
  }
  function renderWindows(list) {
    fillWindows($("winlist"), list);
    fillWindows($("deskwins"), list);
  }
  function fillWindows(w, list) {
    w.textContent = "";
    if (!list.length) { w.appendChild(el("p", "empty", "No open windows.")); return; }
    list.forEach(function (x) {
      var row = el("div", "win" + (x.front ? " front" : ""));
      var b = el("button", "winmain");
      b.setAttribute("aria-label", "Switch to " + (x.app || x.title));
      b.appendChild(iconImg(x.icon));
      var d = el("div");
      d.appendChild(el("b", "", x.app || x.title));
      d.appendChild(el("small", "", x.title));
      b.appendChild(d);
      b.addEventListener("click", function () { act({ t: "focus", id: x.id }); buzz(8); });
      row.appendChild(b);
      var c = el("button", "winx");
      c.setAttribute("aria-label", "Close " + (x.app || x.title));
      c.appendChild(icon("i-x"));
      c.addEventListener("click", function () {
        if (act({ t: "win", id: x.id, a: "close" })) { toast("Closing " + (x.app || x.title)); row.classList.add("closing"); buzz(10); }
      });
      row.appendChild(c);
      w.appendChild(row);
    });
  }

  // ------------------------------------------------------------------ desk (the PC's screen)

  // The phone asks for one picture at a time and asks for the next when it has drawn this one,
  // so a slow Wi-Fi gets fewer pictures instead of a backlog.
  var shot = $("shot"), shotbox = $("shotbox"), wrap = $("screenwrap");
  var frameAsked = 0, frameTimer = 0, shotW = 0, shotH = 0;
  var view = { k: 1, x: 0, y: 0 };
  function wantFrames() {
    return ready && level === "full" && document.body.dataset.tab === "desk" && document.visibilityState === "visible";
  }
  function landscape() { return window.innerWidth > window.innerHeight; }
  function askFrame() {
    clearTimeout(frameTimer);
    if (!wantFrames()) return;
    if (frameAsked && Date.now() - frameAsked < 4000) return;
    frameAsked = Date.now();
    var px = Math.max(window.innerWidth, window.innerHeight) * (window.devicePixelRatio || 1) * view.k;
    // Desk picture (the gear): Faster sends smaller pictures, Sharper the largest the PC gives.
    var q = prefs.quality === "fast" ? 0.6 : prefs.quality === "sharp" ? 1.5 : 1;
    send({ t: "frame", w: Math.round(Math.min(prefs.quality === "fast" ? 960 : landscape() || prefs.quality === "sharp" ? 1600 : 1280, Math.max(640, px * q))) });
    // A picture lost on the way would stop the Desk view: ask again if none arrives.
    frameTimer = setTimeout(askFrame, 4100);
  }
  function onFrame(m) {
    clearTimeout(frameTimer);
    frameAsked = 0;
    if (m.error || !/^data:image\/jpeg;base64,/.test(m.jpg || "")) {
      $("shotwait").textContent = m.error || "Couldn't see your screen";
      $("shotwait").hidden = false;
      frameTimer = setTimeout(askFrame, 2500);
      return;
    }
    var next = function () { frameTimer = setTimeout(askFrame, 120); };
    shot.onload = function () {
      $("shotwait").hidden = true;
      if (m.w !== shotW || m.h !== shotH) { shotW = m.w; shotH = m.h; wrap.style.setProperty("--ar", shotW + " / " + shotH); fitShot(); }
      next();
    };
    shot.onerror = next;
    shot.src = m.jpg;
  }
  // The picture keeps the screen's shape and fits the space; zoom and pan move it as a whole.
  function fitShot() {
    if (!shotW) return;
    var r = wrap.getBoundingClientRect();
    var k = Math.min(r.width / shotW, r.height / shotH);
    shotbox.style.width = Math.round(shotW * k) + "px";
    shotbox.style.height = Math.round(shotH * k) + "px";
    applyView();
  }
  function applyView() {
    var w = shotbox.offsetWidth, h = shotbox.offsetHeight;
    var mx = (w * view.k - w) / 2, my = (h * view.k - h) / 2;
    view.x = Math.max(-mx, Math.min(mx, view.x));
    view.y = Math.max(-my, Math.min(my, view.y));
    shotbox.style.transform = "translate(" + view.x + "px," + view.y + "px) scale(" + view.k + ")";
  }
  window.addEventListener("resize", function () { fitShot(); });
  // Where a finger is, as 0..1 across and down the PC's screen.
  function spot(x, y) {
    var b = shot.getBoundingClientRect();
    if (!b.width || !b.height) return null;
    return { x: Math.max(0, Math.min(1, (x - b.left) / b.width)), y: Math.max(0, Math.min(1, (y - b.top) / b.height)) };
  }
  function mark(x, y, cls) {
    var t = $("tapmark"), b = shotbox.getBoundingClientRect();
    t.style.left = ((x - b.left) / view.k) + "px";
    t.style.top = ((y - b.top) / view.k) + "px";
    t.className = "tapmark";
    void t.offsetWidth;
    t.className = "tapmark go " + (cls || "");
  }
  (function () {
    var fingers = {}, g = null, hold = 0;
    function n() { return Object.keys(fingers).length; }
    function pointAt(x, y) { var p = spot(x, y); if (p) act({ t: "point", x: Math.round(p.x * 10000) / 10000, y: Math.round(p.y * 10000) / 10000 }); return p; }
    function pinchState() {
      var ids = Object.keys(fingers), a = fingers[ids[0]], b = fingers[ids[1]];
      return { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
    }
    wrap.addEventListener("pointerdown", function (e) {
      if (e.target.closest(".scrollstrip")) return;
      if (level !== "full") return;
      wrap.setPointerCapture(e.pointerId);
      fingers[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (n() === 1) {
        g = { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0, drag: false, two: false };
        clearTimeout(hold);
        // Hold still: right-click.
        hold = setTimeout(function () {
          if (g && !g.drag && !g.two && g.moved < 10) { g.held = true; pointAt(g.x, g.y); act({ t: "click", b: "right" }); mark(g.x, g.y, "right"); buzz(14); }
        }, 520);
      } else if (n() === 2 && g) {
        clearTimeout(hold);
        if (g.drag) { act({ t: "button", b: "left", down: false }); g.drag = false; }
        g.two = true;
        g.pinch = pinchState();
        g.view = { k: view.k, x: view.x, y: view.y };
      }
    });
    wrap.addEventListener("pointermove", function (e) {
      var f = fingers[e.pointerId];
      if (!f || !g) return;
      g.moved += Math.abs(e.clientX - f.x) + Math.abs(e.clientY - f.y);
      f.x = e.clientX; f.y = e.clientY;
      if (g.two && n() >= 2) {
        // Two fingers: zoom and move the picture (it's the phone's view, the PC doesn't change).
        var p = pinchState();
        view.k = Math.max(1, Math.min(4, g.view.k * p.d / Math.max(1, g.pinch.d)));
        view.x = g.view.x + (p.cx - g.pinch.cx);
        view.y = g.view.y + (p.cy - g.pinch.cy);
        applyView();
        return;
      }
      if (g.two || g.held) return;
      if (!g.drag && g.moved > 12) {
        // One finger that moves: drag on the PC (press where it started).
        clearTimeout(hold);
        g.drag = true;
        pointAt(g.x, g.y);
        act({ t: "button", b: "left", down: true });
        buzz(10);
      }
      if (g.drag) pointAt(e.clientX, e.clientY);
    });
    function up(e) {
      if (!fingers[e.pointerId]) return;
      delete fingers[e.pointerId];
      if (n() > 0 || !g) return;
      clearTimeout(hold);
      var was = g;
      g = null;
      if (was.drag) { act({ t: "button", b: "left", down: false }); askFrame(); return; }
      if (was.two || was.held) return;
      if (performance.now() - was.t < 450 && was.moved < 12) {
        pointAt(was.x, was.y);
        act({ t: "click", b: "left" });
        mark(was.x, was.y);
        buzz(6);
        askFrame();
      }
    }
    wrap.addEventListener("pointerup", up);
    wrap.addEventListener("pointercancel", up);
  })();
  (function () {
    var strip = $("deskstrip"), y = null;
    strip.addEventListener("pointerdown", function (e) { e.stopPropagation(); strip.setPointerCapture(e.pointerId); y = e.clientY; });
    strip.addEventListener("pointermove", function (e) {
      if (y === null) return;
      var d = e.clientY - y;
      if (Math.abs(d) < 4) return;
      y = e.clientY;
      act({ t: "scroll", dx: 0, dy: Math.round(d * (prefs.natural ? 6 : -6)) });
    });
    var end = function () { y = null; };
    strip.addEventListener("pointerup", end);
    strip.addEventListener("pointercancel", end);
  })();
  shotbox.addEventListener("dblclick", function (e) { e.preventDefault(); });
  $("desktypebtn").addEventListener("click", function () {
    var box = $("desktype");
    box.hidden = !box.hidden;
    if (!box.hidden) setTimeout(function () { $("desktypein").focus(); }, 40);
  });
  // Sideways, the tabs hide so the desktop fills the phone; this brings them back for a moment.
  $("deskchrome").addEventListener("click", function () { document.body.classList.toggle("chrome"); });

  // ------------------------------------------------------------------ chat with Lens

  var CHAT = "lens.mobile.chat";
  var chat = load(CHAT, []);
  if (!Array.isArray(chat)) chat = [];
  var asks = {};
  function saveChat() { save(CHAT, chat.slice(-40).map(function (m) { return { me: m.me, text: m.text, err: m.err, steps: m.steps }; })); }
  function scrollChat() { var b = $("msgs"); setTimeout(function () { b.scrollTop = b.scrollHeight; }, 0); }
  function drawChat() {
    buddySync();
    var b = $("msgs");
    b.textContent = "";
    if (!chat.length && buddyView) {
      // With a Buddy, the hello is the first thing it says.
      var greet = el("div", "msg said");
      greet.appendChild(el("p", "", "Hi, I'm " + buddyName + ". Ask me about your PC, or ask me to do something on it."));
      b.appendChild(greet);
    } else if (!chat.length) {
      var hi = el("div", "hello");
      hi.appendChild(el("i", "orb"));
      hi.appendChild(el("b", "", "Lens"));
      hi.appendChild(el("p", "", "Ask about your PC, or ask Lens to do something on it."));
      b.appendChild(hi);
    }
    var lastSaid = -1;
    if (buddyView) chat.forEach(function (m, i) { if (!m.me) lastSaid = i; });
    if (lastSaid >= 0 && lastSaid !== chat.length - 1) lastSaid = -1;
    chat.forEach(function (m, i) {
      var row = el("div", "msg" + (m.me ? " me" : "") + (m.err ? " err" : "") + (m.busy ? " busy" : "") + (i === lastSaid ? " said" : "") + (m.steps && m.steps.length ? " steps" : ""));
      row.appendChild(el("p", "", m.text || (m.busy ? "" : "...")));
      (m.steps || []).forEach(function (st) {
        var s = el("button", "step" + (st.ok === true ? " ok" : st.ok === false ? " no" : st.waits ? " waits" : ""));
        s.appendChild(el("span", "", st.summary));
        if (st.waits && st.ok == null) { s.appendChild(el("b", "", "Answer in Agents")); s.addEventListener("click", function () { setTab("agents"); }); }
        row.appendChild(s);
      });
      b.appendChild(row);
    });
    $("suggest").hidden = chat.length > 0;
    scrollChat();
  }
  function context() {
    var out = "";
    chat.slice(-9, -1).forEach(function (m) { if (m.text) out += (m.me ? "Me: " : "Lens: ") + m.text.replace(/\s+/g, " ").slice(0, 400) + "\n"; });
    return out.slice(-2400);
  }
  function askLens(text) {
    text = (text || "").trim();
    if (!text) return;
    if (!ready) { toast("Not connected yet"); return; }
    var a = "m" + Date.now().toString(36) + Math.floor(Math.random() * 1000);
    chat.push({ me: true, text: text.slice(0, 1000) });
    var reply = { me: false, text: "", busy: true, steps: [] };
    chat.push(reply);
    asks[a] = reply;
    send({ t: "ask", a: a, s: text.slice(0, 1000), ctx: context() });
    // It heard you: a small tilt as your line goes up.
    if (buddyView) buddyView.perform("tilt");
    drawChat();
    buzz(6);
  }
  function onReply(m) {
    var r = asks[m.a];
    if (!r) return;
    if (m.error) { r.text = m.error; r.err = true; r.busy = false; delete asks[m.a]; saveChat(); }
    drawChat();
  }
  function onAi(m) {
    var r = asks[m.a];
    if (!r) return;
    var ev = m.ev || {};
    if (m.k === "delta") r.text += ev.text || "";
    else if (m.k === "proposal") r.steps.push({ call: ev.call, summary: ev.summary || "A step", waits: !!ev.waits });
    else if (m.k === "result") {
      r.steps.forEach(function (st) { if (st.call === ev.call) st.ok = !!ev.ok; });
    } else if (m.k === "done") {
      r.busy = false;
      if (ev.error) { r.text = (r.text ? r.text + "\n\n" : "") + ev.error; r.err = true; }
      if (!r.text && !r.steps.length) r.text = "Done.";
      delete asks[m.a];
      saveChat();
    }
    drawChat();
  }
  // ------------------------------------------------------------------ buddy
  // Your Lens Buddy in the chat, head and shoulders across the bottom half, with what it says above
  // it: the same figure, drawn by the same code, as in Lens on the PC (lensbuddy.js, fetched from
  // the PC only when it has a Buddy to show). Drag it to turn it; tap its head and it answers.
  // The PC sends its look as one line of text; the Buddy's own reader checks it before it is drawn,
  // and only a look is ever taken from it. It moves only while the Chat tab is showing.
  var BUDDY_STORE = "lens.mobile.buddy";
  var TUCK_STORE = "lens.mobile.buddy.tucked";
  var buddyShot = "bust";
  // Head and shoulders, a little closer and lower than the usual bust, so its chest runs on off the
  // bottom of the chat and is cut by it, under the box to talk.
  var BUST = { zoom: 1.12, aim: -0.16 };
  var buddyView = null, buddyName = "Buddy", buddyWas = "", buddyAsked = false, buddyCode = "";
  function hideBuddy() {
    $("buddystage").hidden = true;
    document.body.classList.remove("hasbuddy");
    $("chatin").placeholder = "Message Lens";
    if (buddyView) { buddyView.destroy(); buddyView = null; }
    drawChat();
  }
  function setBuddy(code) {
    // A PC whose Lens has no Buddy says nothing about one.
    if (typeof code !== "string") { hideBuddy(); return; }
    if (code) { try { localStorage.setItem(BUDDY_STORE, code); } catch (e) { /* storage off: it lasts for this visit */ } }
    else { try { code = localStorage.getItem(BUDDY_STORE) || ""; } catch (e) { code = ""; } }
    buddyCode = code;
    if (window.LensBuddy) { showBuddy(code); return; }
    if (buddyAsked) return;
    buddyAsked = true;
    var s = document.createElement("script");
    s.src = "/lensbuddy.js";
    // The newest look the PC sent, if another came while the script was on its way.
    s.onload = function () { showBuddy(buddyCode); };
    s.onerror = function () { buddyAsked = false; };
    document.head.appendChild(s);
  }
  function showBuddy(code) {
    var B = window.LensBuddy;
    if (!B) return;
    var got = code ? B.readBuddyCode(code) : null;
    var style = got ? got.style : B.styleFor("ray");
    buddyName = got ? got.name : "Buddy";
    if (buddyView) buddyView.setStyle(style);
    else {
      // The stage is shown first, so the Buddy is drawn at the size it will have.
      $("buddystage").hidden = false;
      document.body.classList.add("hasbuddy");
      // A phone draws it at 30 frames a second and no more than 1.5 pixels a point, to keep it smooth
      // and cool. A double tap moves between head and shoulders and the whole Buddy.
      buddyView = B.mount($("buddybust"), { style: style, shot: "bust", frame: BUST, light: onLight(), level: "lively", follow: true, turnable: true, maxFps: 30, maxDpr: 1.5, shots: ["bust", "full"] });
      if (document.body.classList.contains("tucked")) buddyView.setShot("close");
    }
    // A phone that cannot draw it keeps the chat as it was.
    if (!buddyView.ok) { buddyView = null; hideBuddy(); return; }
    buddyLook();
    $("buddyname").textContent = buddyName;
    $("chatin").placeholder = "Message " + buddyName;
    $("buddystage").hidden = false;
    document.body.classList.add("hasbuddy");
    buddyView.setPaused(document.body.dataset.tab !== "chat");
    buddyWas = "";
    drawChat();
  }
  // It looks right on the page it stands on (a drawn one is chalk in the dark and pencil on paper),
  // and "Less motion" is for it too.
  function onLight() { return document.documentElement.classList.contains("light"); }
  function buddyLook() {
    if (!buddyView) return;
    buddyView.setLook(onLight());
    buddyView.engine.calm = !!prefs.calm || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
  function buddyState() {
    var last = chat.length ? chat[chat.length - 1] : null;
    if (!last || last.me || !last.busy) return "idle";
    var steps = last.steps || [];
    if (steps.some(function (st) { return st.waits && st.ok == null; })) return "asking";
    if (steps.some(function (st) { return st.ok == null; })) return "working";
    return last.text ? "speaking" : "thinking";
  }
  var BUDDY_SAY = { idle: "Your Lens Buddy", thinking: "Thinking", working: "Working on it", asking: "Needs your OK. Tap to answer", speaking: "Answering" };
  // Called whenever the chat is drawn: the Buddy shows what Lens is doing with the last thing you asked.
  function buddySync() {
    if (!buddyView) return;
    var st = buddyState();
    if (st === buddyWas) return;
    var was = buddyWas;
    var done = st === "idle" && was && was !== "idle";
    buddyWas = st;
    buddyView.setTalk(st === "thinking" ? "thinking" : st === "speaking" ? "speaking" : "idle");
    buddyView.setMagic(st === "working" ? "acting" : st === "asking" ? "waiting" : "idle");
    if (done) buddyView.perform("nod");
    else if (st === "speaking" && was === "thinking") buddyView.perform("smile");
    $("buddysay").textContent = BUDDY_SAY[st];
    $("buddystage").dataset.mood = st;
    $("buddytag").tabIndex = st === "asking" ? 0 : -1;
  }

  var chatin = $("chatin");
  // While you type to your Buddy, the stage steps back and the tabs go, so the talk and the keyboard
  // fit. A phone whose keyboard covers the page rather than shrinking it gets the page fitted above it.
  var vv = window.visualViewport;
  function fitKeyboard() {
    var typing = document.body.classList.contains("typing");
    document.body.style.height = typing && vv && vv.height < window.innerHeight - 80 ? Math.round(vv.height) + "px" : "";
    if (typing) { window.scrollTo(0, 0); scrollChat(); }
  }
  chatin.addEventListener("focus", function () { if (buddyView) { document.body.classList.add("typing"); fitKeyboard(); } });
  // Leaving the box lets the stage come back a moment later, so a tap that took the focus from it
  // lands where it was aimed before anything moves.
  chatin.addEventListener("blur", function () {
    setTimeout(function () {
      if (document.activeElement === chatin) return;
      document.body.classList.remove("typing");
      fitKeyboard();
    }, 220);
  });
  // Send keeps the keyboard up, so the next line can follow at once.
  $("chatsend").addEventListener("pointerdown", function (e) { if (document.activeElement === chatin) e.preventDefault(); });
  if (vv) vv.addEventListener("resize", fitKeyboard);
  $("buddytag").addEventListener("click", function () { if ($("buddystage").dataset.mood === "asking") setTab("agents"); });

  // Swipe down on the Buddy and it tucks into a small head beside the box to talk, so the chat has the whole
  // screen; tap the head and it comes back. It stays tucked until then, across visits. Two fingers
  // pinching move between head and shoulders and the whole Buddy, as a double tap does.
  function setTucked(on) {
    document.body.classList.toggle("tucked", on);
    try { if (on) localStorage.setItem(TUCK_STORE, "1"); else localStorage.removeItem(TUCK_STORE); } catch (e) {}
    if (buddyView) buddyView.setShot(on ? "close" : buddyShot);
    scrollChat();
  }
  try { if (localStorage.getItem(TUCK_STORE) === "1") document.body.classList.add("tucked"); } catch (e) {}
  var fingers = {}, swipe = null, pinch = 0;
  var stage = $("buddybust");
  stage.addEventListener("pointerdown", function (e) {
    fingers[e.pointerId] = { x: e.clientX, y: e.clientY };
    var ids = Object.keys(fingers);
    swipe = ids.length === 1 ? { x: e.clientX, y: e.clientY, t: Date.now() } : null;
    if (ids.length === 2) {
      var a = fingers[ids[0]], b = fingers[ids[1]];
      pinch = Math.hypot(a.x - b.x, a.y - b.y);
    }
  });
  stage.addEventListener("pointermove", function (e) {
    if (!fingers[e.pointerId]) return;
    fingers[e.pointerId] = { x: e.clientX, y: e.clientY };
    var ids = Object.keys(fingers);
    if (ids.length !== 2 || !pinch || !buddyView) return;
    var a = fingers[ids[0]], b = fingers[ids[1]];
    var ratio = Math.hypot(a.x - b.x, a.y - b.y) / pinch;
    if (ratio > 1.25 || ratio < 0.8) {
      buddyShot = ratio > 1 ? "bust" : "full";
      buddyView.setShot(buddyShot);
      pinch = 0;
    }
  });
  function lift(e) {
    delete fingers[e.pointerId];
    if (!Object.keys(fingers).length) pinch = 0;
    var s = swipe;
    swipe = null;
    if (document.body.classList.contains("tucked")) { if (e.type === "pointerup") setTucked(false); return; }
    if (!s || e.type !== "pointerup") return;
    var dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (dy > 70 && dy > Math.abs(dx) * 1.5 && Date.now() - s.t < 700) setTucked(true);
  }
  stage.addEventListener("pointerup", lift);
  stage.addEventListener("pointercancel", lift);
  chatin.addEventListener("input", function () { chatin.style.height = "auto"; chatin.style.height = Math.min(120, chatin.scrollHeight) + "px"; });
  chatin.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("compose").requestSubmit ? $("compose").requestSubmit() : $("chatsend").click(); } });
  $("compose").addEventListener("submit", function (e) {
    e.preventDefault();
    askLens(chatin.value);
    chatin.value = "";
    chatin.style.height = "auto";
  });
  $("suggest").addEventListener("click", function (e) { var b = e.target.closest("[data-ask]"); if (b) askLens(b.dataset.ask); });

  // ------------------------------------------------------------------ agents

  var seenWaiting = {};
  function ago(ts) {
    var s = Math.max(0, Math.round((Date.now() - (+ts || 0)) / 1000));
    if (s < 60) return "just now";
    if (s < 3600) return Math.floor(s / 60) + " min ago";
    if (s < 86400) return Math.floor(s / 3600) + " h ago";
    return Math.floor(s / 86400) + " d ago";
  }
  function who(c) { return !c || c === "ai" ? "Lens" : c; }
  // Pause agents: the same switch as on the PC. It holds every agent until someone resumes.
  function drawPause(on) {
    $("agentpause").textContent = on ? "Resume agents" : "Pause agents";
    $("pausednote").hidden = !on;
    document.body.classList.toggle("agentspaused", on);
  }
  $("agentpause").addEventListener("click", function () {
    act({ t: "pause", on: !document.body.classList.contains("agentspaused") });
    buzz(12);
  });

  // Allow comes back where Resume agents was: a double tap on Resume never lands on it.
  var resumedAt = 0;
  function renderAgents(m) {
    var w = $("waiting"), r = $("running"), rc = $("recent");
    var waiting = m.waiting || [], running = m.running || [], recent = m.recent || [], apps = m.apps || [];
    if (m.paused) resumedAt = Infinity;
    else if (resumedAt === Infinity) resumedAt = Date.now();
    drawPause(!!m.paused);
    w.textContent = "";
    if (!waiting.length) w.appendChild(el("p", "empty", "Nothing is waiting for you."));
    var fresh = 0;
    waiting.forEach(function (x) {
      if (!seenWaiting[x.id]) { seenWaiting[x.id] = 1; fresh++; }
      var c = el("div", "card ask");
      var top = el("div", "who");
      top.appendChild(el("b", "", who(x.client)));
      top.appendChild(el("small", "", ago(x.at)));
      c.appendChild(top);
      c.appendChild(el("p", "", x.text || x.tool));
      var row = el("div", "two");
      var no = el("button", "ghost", "Don't");
      var yes = el("button", "primary", x.held ? "Resume agents" : "Allow");
      no.addEventListener("click", function () { act({ t: "decide", id: x.id, ok: false }); c.classList.add("gone"); buzz(8); });
      yes.addEventListener("click", function () {
        if (x.held) { act({ t: "pause", on: false }); buzz(12); return; }
        if (Date.now() - resumedAt < 400) return;
        act({ t: "decide", id: x.id, ok: true, token: x.token || undefined }); c.classList.add("gone"); buzz(12);
      });
      row.appendChild(no);
      row.appendChild(yes);
      c.appendChild(row);
      w.appendChild(c);
    });
    if (fresh && document.body.dataset.tab !== "agents") { toast(waiting.length === 1 ? "Something is waiting for your OK" : waiting.length + " things are waiting for your OK"); buzz(30); }
    var badge = $("agentbadge");
    badge.hidden = !waiting.length;
    badge.textContent = waiting.length > 9 ? "9+" : String(waiting.length);
    r.textContent = "";
    if (!running.length && !apps.length) r.appendChild(el("p", "empty", "Lens isn't working on anything."));
    running.forEach(function (x) {
      var c = el("div", "card run");
      c.appendChild(el("i", m.paused ? "still" : "spin"));
      c.appendChild(el("p", "", x.goal || "A Lens Magic task from your PC"));
      var stop = el("button", "ghost small", "Stop");
      stop.addEventListener("click", function () { act({ t: "stop", id: x.id }); buzz(10); });
      c.appendChild(stop);
      r.appendChild(c);
    });
    // Apps from outside, such as Claude, that used Lens in the last few minutes.
    apps.forEach(function (name) {
      var c = el("div", "card run");
      c.appendChild(el("i", "still"));
      c.appendChild(el("p", "", name + (m.paused ? " is paused" : " used Lens recently")));
      r.appendChild(c);
    });
    if (running.length + apps.length > 1 || apps.length) {
      var all = el("button", "stopall", "Stop everything");
      all.addEventListener("click", function () { act({ t: "stop" }); buzz(14); });
      r.appendChild(all);
    }
    rc.textContent = "";
    if (!recent.length) rc.appendChild(el("p", "empty", "Nothing yet."));
    recent.forEach(function (x) {
      var row = el("div", "line" + (x.ok === false ? " no" : ""));
      row.appendChild(el("b", "", who(x.client)));
      row.appendChild(el("span", "", (x.tool || "").replace(/_/g, " ") + (x.outcome && x.outcome !== "ok" ? " (" + x.outcome + ")" : "")));
      row.appendChild(el("small", "", ago(x.ts)));
      rc.appendChild(row);
    });
  }

  // ------------------------------------------------------------------ games

  var stick = $("stick"), knob = $("knob");
  var padState = { x: 0, y: 0, a: false, b: false }, padSent = "";
  function sendPad() {
    var s = JSON.stringify(padState);
    if (s === padSent) return;
    padSent = s;
    act({ t: "pad", x: padState.x, y: padState.y, a: padState.a, b: padState.b });
  }
  (function () {
    var id = null;
    function setFrom(e) {
      var r = stick.getBoundingClientRect();
      var cx = r.left + r.width / 2, cy = r.top + r.height / 2, rad = r.width / 2;
      var dx = (e.clientX - cx) / rad, dy = (e.clientY - cy) / rad;
      var m = Math.hypot(dx, dy);
      if (m > 1) { dx /= m; dy /= m; }
      padState.x = Math.round(dx * 100) / 100;
      padState.y = Math.round(dy * 100) / 100;
      knob.style.transform = "translate(" + (dx * rad * 0.62) + "px," + (dy * rad * 0.62) + "px)";
      sendPad();
    }
    stick.addEventListener("pointerdown", function (e) { id = e.pointerId; stick.setPointerCapture(id); stick.classList.add("held"); setFrom(e); });
    stick.addEventListener("pointermove", function (e) { if (e.pointerId === id) setFrom(e); });
    var end = function (e) {
      if (e.pointerId !== id) return;
      id = null; stick.classList.remove("held");
      padState.x = 0; padState.y = 0; knob.style.transform = ""; sendPad();
    };
    stick.addEventListener("pointerup", end);
    stick.addEventListener("pointercancel", end);
  })();
  [["abtn", "a"], ["bbtn", "b"]].forEach(function (p) {
    var b = $(p[0]);
    b.addEventListener("pointerdown", function (e) { e.preventDefault(); padState[p[1]] = true; b.classList.add("down"); sendPad(); buzz(10); });
    var rel = function () { if (!padState[p[1]]) return; padState[p[1]] = false; b.classList.remove("down"); sendPad(); };
    b.addEventListener("pointerup", rel);
    b.addEventListener("pointercancel", rel);
    b.addEventListener("pointerleave", rel);
  });
  var GAMES = { stars: "Star Catcher", duel: "Paddle Duel", says: "Lens Says" };
  $("arcadelist").addEventListener("click", function (e) {
    var b = e.target.closest("[data-game]");
    if (!b) return;
    if (act({ t: "arcade", a: "open", game: b.dataset.game })) showController(b.dataset.game);
  });
  function showController(game) {
    $("gamename").textContent = GAMES[game] || "Lens Arcade";
    $("gamescore").textContent = "";
    $("arcadelist").hidden = true;
    $("controller").hidden = false;
    document.body.classList.add("playing");
  }
  $("quitgame").addEventListener("click", function () {
    act({ t: "arcade", a: "leave" });
    $("arcadelist").hidden = false;
    $("controller").hidden = true;
    document.body.classList.remove("playing");
  });
  function onGame(m) {
    if (m.game && arcade && $("controller").hidden) { setTab("play"); showController(m.game); }
    if (m.score != null) $("gamescore").textContent = m.label ? m.label : String(m.score);
    if (m.buzz) buzz(m.buzz);
    if (m.ended) { toast(m.text || "Game over"); }
  }

  // ------------------------------------------------------------------ settings sheet

  // Simple shows the cards most people change; More options opens the rest in place, and
  // Advanced is the same sheet with More options already open (DESIGN.md 4.3). Nothing lives in
  // one mode only.
  var ACCENTS = ["#A78BFA", "#60A5FA", "#38BDF8", "#34D399", "#FBBF24", "#FB923C", "#F472B6"]; // Settings > Quick on the PC
  var pcLook = { pack: "", label: "", base: "#09090B", accent: "#FAFAFA", light: false, packs: [] };
  var moreOpen = false;

  function hexRgb(h) { var n = parseInt(String(h).slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function isHex(h) { return /^#[0-9a-f]{6}$/i.test(h || ""); }
  function mix(a, b, t) { return "rgb(" + a.map(function (v, i) { return Math.round(v + (b[i] - v) * t); }).join(" ") + ")"; }
  function lum(c) { return (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255; }

  // Paints the phone: the PC's surface and accent ("Match my PC"), or Lens's own dark or light.
  function applyLook() {
    var root = document.documentElement, st = root.style;
    var light = prefs.look === "light" || (prefs.look === "pc" && pcLook.light);
    var base = prefs.look === "pc" && isHex(pcLook.base) ? hexRgb(pcLook.base) : light ? [244, 244, 245] : [9, 9, 11];
    var W = [255, 255, 255], K = [0, 0, 0];
    root.classList.toggle("light", light);
    st.setProperty("--bg", mix(base, K, 0));
    if (light) {
      st.setProperty("--s1", mix(base, W, 0.7)); st.setProperty("--s2", mix(base, K, 0.04)); st.setProperty("--s3", mix(base, K, 0.1));
      st.setProperty("--card", mix(base, W, 0.75)); st.setProperty("--key", mix(base, W, 0.92)); st.setProperty("--key-hi", mix(base, W, 1));
    } else {
      st.setProperty("--s1", mix(base, W, 0.035)); st.setProperty("--s2", mix(base, W, 0.065)); st.setProperty("--s3", mix(base, W, 0.11));
      st.setProperty("--card", mix(base, W, 0.06)); st.setProperty("--key", mix(base, W, 0.15)); st.setProperty("--key-hi", mix(base, W, 0.18));
    }
    var acc = isHex(prefs.accent) ? prefs.accent : prefs.look === "pc" && isHex(pcLook.accent) ? pcLook.accent : light ? "#18181B" : "#FAFAFA";
    // An accent too close to the page would vanish: fall back to ink on paper.
    var a = hexRgb(acc);
    if (Math.abs(lum(a) - lum(base)) < 0.25) { acc = light ? "#18181B" : "#FAFAFA"; a = hexRgb(acc); }
    st.setProperty("--accent", acc);
    st.setProperty("--accent-ink", lum(a) > 0.55 ? "#09090b" : "#fafafa");
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", mix(base, K, 0));
    document.body.classList.toggle("calm", !!prefs.calm);
    document.body.classList.toggle("notabnames", !prefs.tabnames);
    document.body.dataset.text = prefs.text;
    buddyLook();
  }

  function radio(box, attr, value) {
    var bs = box.querySelectorAll("button");
    for (var i = 0; i < bs.length; i++) {
      var on = bs[i].dataset[attr] === value;
      bs[i].classList.toggle("on", on);
      bs[i].setAttribute("aria-checked", on ? "true" : "false");
    }
  }
  function swatch(color, label) {
    var b = el("button", "sw8");
    b.dataset.c = color;
    b.setAttribute("role", "radio");
    b.setAttribute("aria-label", label);
    if (color) b.style.setProperty("--c", color); else b.classList.add("auto");
    return b;
  }
  function drawSettings() {
    radio($("smode"), "mode", prefs.mode);
    radio($("plook"), "look", prefs.look);
    radio($("pstart"), "start", prefs.start);
    radio($("pquality"), "q", prefs.quality);
    radio($("ptext"), "text", prefs.text);
    radio($("paccent"), "c", prefs.accent);
    $("speed").value = prefs.speed; fill($("speed"));
    $("scrollspeed").value = prefs.scroll; fill($("scrollspeed"));
    $("natural").checked = prefs.natural;
    $("tapclick").checked = prefs.tapclick;
    $("haptics").checked = prefs.haptics;
    $("calm").checked = prefs.calm;
    $("tabnames").checked = prefs.tabnames;
    $("clauto").checked = prefs.clauto;
    var open = prefs.mode === "advanced" || moreOpen;
    $("sadv").hidden = !open;
    $("smore").hidden = prefs.mode === "advanced";
    $("smore").setAttribute("aria-expanded", open ? "true" : "false");
    $("smorestate").textContent = open ? "Hide" : "Show";
    drawPc();
  }
  // "Your PC": its look, as the PC last told this phone.
  function drawPc() {
    var full = level === "full";
    $("pcsec").hidden = !full;
    $("pclocked").hidden = full;
    $("lkpc").style.setProperty("--b", pcLook.base);
    $("lkpc").style.setProperty("--a", pcLook.accent);
    $("lkpc").classList.toggle("lt", !!pcLook.light);
    radio($("pcmode"), "mode", pcLook.light ? "light" : "dark");
    $("pcpack").textContent = pcLook.label || "";
    var box = $("pcpacks"), all = prefs.mode === "advanced" || moreOpen;
    box.textContent = "";
    box.classList.toggle("all", all);
    // Simple: the pack in use and the first few; More options: every pack.
    var list = pcLook.packs.slice();
    if (!all) {
      var cur = list.filter(function (p) { return p.id === pcLook.pack; });
      list = cur.concat(list.filter(function (p) { return p.id !== pcLook.pack; })).slice(0, 6);
    }
    list.forEach(function (p) {
      var b = el("button", "pack" + (p.id === pcLook.pack ? " on" : ""));
      b.dataset.pack = p.id;
      b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", p.id === pcLook.pack ? "true" : "false");
      var i = el("i", "lk" + (p.light ? " lt" : ""));
      if (isHex(p.base)) i.style.setProperty("--b", p.base);
      if (isHex(p.accent)) i.style.setProperty("--a", p.accent);
      i.appendChild(el("u")); i.appendChild(el("u")); i.appendChild(el("u"));
      b.appendChild(i);
      b.appendChild(el("span", "", p.label));
      box.appendChild(b);
    });
    radio($("pcaccent"), "c", String(pcLook.accent || "").toUpperCase());
    if (isHex(pcLook.accent)) $("pccolor").value = pcLook.accent.toLowerCase();
  }
  function onLook(m) {
    pcLook.pack = m.pack || ""; pcLook.label = m.label || ""; pcLook.light = !!m.light;
    if (isHex(m.base)) pcLook.base = m.base;
    if (isHex(m.accent)) pcLook.accent = m.accent;
    if (m.packs && m.packs.length) pcLook.packs = m.packs.slice(0, 60);
    applyLook();
    drawPc();
  }
  function setPref(k, v) { prefs[k] = v; save(PREFS, prefs); applyLook(); drawSettings(); }
  function pcLookAsk(k, v) { if (act({ t: "look", k: k, v: v })) buzz(8); }

  (function buildSwatches() {
    var p = $("paccent"), pc = $("pcaccent");
    p.appendChild(swatch("", "The theme's own"));
    ACCENTS.forEach(function (c) { p.appendChild(swatch(c, c)); pc.appendChild(swatch(c, c)); });
    pc.appendChild(swatch("#FAFAFA", "White"));
  })();

  function openSheet() { drawSettings(); $("sheet").hidden = false; }
  function closeSheet() { $("sheet").hidden = true; }
  $("opensheet").addEventListener("click", openSheet);
  $("closesheet").addEventListener("click", closeSheet);
  $("sheet").addEventListener("click", function (e) { if (e.target === this) closeSheet(); });
  function pickFrom(id, attr, fn) {
    $(id).addEventListener("click", function (e) { var b = e.target.closest("button"); if (b && b.dataset[attr] !== undefined) { fn(b.dataset[attr]); buzz(4); } });
  }
  pickFrom("smode", "mode", function (v) { moreOpen = false; setPref("mode", v); });
  pickFrom("plook", "look", function (v) { setPref("look", v); });
  pickFrom("paccent", "c", function (v) { setPref("accent", v); });
  pickFrom("pstart", "start", function (v) { setPref("start", v); });
  pickFrom("pquality", "q", function (v) { setPref("quality", v); });
  pickFrom("ptext", "text", function (v) { setPref("text", v); });
  pickFrom("pcmode", "mode", function (v) { pcLookAsk("mode", v); });
  pickFrom("pcpacks", "pack", function (v) { pcLookAsk("pack", v); });
  pickFrom("pcaccent", "c", function (v) { pcLookAsk("accent", v); });
  $("pccolor").addEventListener("change", function () { if (isHex(this.value)) pcLookAsk("accent", this.value.toUpperCase()); });
  $("smore").addEventListener("click", function () { moreOpen = !moreOpen; drawSettings(); if (moreOpen) $("sadv").scrollIntoView({ block: "start", behavior: prefs.calm ? "auto" : "smooth" }); });
  $("speed").addEventListener("input", function () { prefs.speed = +this.value; fill(this); save(PREFS, prefs); });
  $("scrollspeed").addEventListener("input", function () { prefs.scroll = +this.value; fill(this); save(PREFS, prefs); });
  [["natural", "natural"], ["tapclick", "tapclick"], ["haptics", "haptics"], ["calm", "calm"], ["tabnames", "tabnames"], ["clauto", "clauto"]].forEach(function (x) {
    $(x[0]).addEventListener("change", function () { setPref(x[1], this.checked); });
  });
  $("homescreen").addEventListener("click", function () { $("hsnote").hidden = !$("hsnote").hidden; });
  $("showtour").addEventListener("click", function () { closeSheet(); showTour(); });
  $("resetprefs").addEventListener("click", function () {
    var keep = { toured: prefs.toured, mode: prefs.mode };
    prefs = Object.assign({}, DEFAULTS, keep);
    save(PREFS, prefs);
    applyLook();
    drawSettings();
    toast("This phone's settings are back to how they started");
  });
  $("forget").addEventListener("click", function () {
    send({ t: "forget" });
    try { localStorage.removeItem(STORE); } catch (e) { /* nothing stored */ }
    if (ws) ws.close();
    dev = null;
    closeSheet();
    showPairing();
  });

  // ------------------------------------------------------------------ tour

  var TOUR = [
    { art: "", title: "Your PC, in your hand", text: "Desk shows your desktop live. Tap to click, drag to move things, and turn your phone sideways for the whole screen." },
    { art: "tap", title: "Ask Lens", text: "Chat with Lens about your PC, or ask it to do something there. It works on your PC, over your home Wi-Fi." },
    { art: "scroll", title: "Answer your agents", text: "When Lens, Claude or another connected app needs your OK, it waits in Agents. Allow, turn down or stop it from here." },
    { art: "game", title: "And a remote", text: "Remote has a trackpad, keys, music and slides, and a game controller for the Lens Arcade." }
  ];
  var TOUR_NO_ARCADE = "Remote has a trackpad, keys, and a remote for music and slides.";
  var tourAt = 0;
  function drawTour() {
    var s = TOUR[tourAt], a = $("tourart");
    if (!arcade && s.art === "game") s = { art: "", title: s.title, text: TOUR_NO_ARCADE };
    a.className = "tourart " + s.art;
    a.textContent = "";
    if (s.art === "game") { a.appendChild(el("i", "pc")); a.appendChild(el("i", "star")); }
    else if (s.art === "") { a.appendChild(el("i", "pc")); a.appendChild(el("i", "finger f1")); }
    else { a.appendChild(el("i", "finger f1")); if (s.art !== "tap") a.appendChild(el("i", "finger f2")); }
    $("tourtitle").textContent = s.title;
    $("tourtext").textContent = s.text;
    var d = $("tourdots");
    d.textContent = "";
    TOUR.forEach(function (_, i) { d.appendChild(el("i", i === tourAt ? "on" : "")); });
    $("tournext").textContent = tourAt === TOUR.length - 1 ? "Start" : "Next";
  }
  function showTour() { tourAt = 0; drawTour(); $("tour").hidden = false; }
  function endTour() { $("tour").hidden = true; prefs.toured = true; save(PREFS, prefs); }
  $("tournext").addEventListener("click", function () { if (tourAt < TOUR.length - 1) { tourAt++; drawTour(); } else endTour(); });
  $("tourskip").addEventListener("click", endTour);

  // ------------------------------------------------------------------ start

  function showPairing() {
    document.body.classList.add("unpaired");
    $("pairscreen").hidden = false;
    setConn("", "Not paired");
    $("pcname").textContent = "Lens Mobile";
  }

  applyLook();
  if (prefs.start && prefs.start !== "desk") setTab(prefs.start);
  drawChat();
  if (readDevice()) {
    document.body.classList.remove("unpaired");
    connect();
  } else {
    showPairing();
  }
  // Back from the lock screen or another app. A phone that slept or changed Wi-Fi often keeps a
  // socket that still says "open" but reaches nothing (the PC never answers pings), so after a long
  // time away start a fresh connection rather than showing "Connected" over a dead one.
  var hiddenAt = 0;
  var STALE_AFTER = 45000;
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState !== "visible") { hiddenAt = Date.now(); return; }
    var away = hiddenAt ? Date.now() - hiddenAt : 0;
    hiddenAt = 0;
    if (dev && ws && ws.readyState === 1 && away > STALE_AFTER) {
      ws.onclose = null;
      try { ws.close(); } catch (e) { /* already gone */ }
      ws = null;
    }
    if (dev && (!ws || ws.readyState > 1)) { retry = 0; clearTimeout(later.h); connect(); }
    frameAsked = 0;
    askFrame();
  });

  // For the screenshot harness and tests only (no effect on a real connection).
  window.__lensMobile = { setTab: setTab, showController: showController, showTour: showTour, endTour: endTour, openSheet: openSheet, askLens: askLens, clearChat: function () { chat = []; asks = {}; saveChat(); drawChat(); } };
})();
