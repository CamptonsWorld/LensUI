// Lens Buddy playground: a stand-in PC for Lens Mobile's phone page (tools/buddy/play.mjs).
//
// It takes the place of the WebSocket to Lens and speaks the real sealed protocol (seal.js), so the
// page runs unchanged: it pairs, connects, gets a welcome with apps, music and windows, and its Chat
// gets answers a word at a time, with steps that run, steps that wait for an OK in Agents, and a
// failure. The Buddy in the welcome is whatever the playground's switches chose: kept in this
// page's storage by the switches (tools/buddy/play/hub.ts), or, for a real phone on --lan, told by
// the playground's server. Inside the Lens Buddy app (apps/buddy) there is no server
// (window.__playStatic). Nothing here reaches a PC or the internet.
(function () {
  "use strict";
  var S = window.LensSeal;
  var state = { buddy: "", level: "full", pace: 1 };
  var live = null;
  var KEPT = "lens.play.state";
  var known = false, onKnown = [];
  function whenKnown(f) { if (known) setTimeout(f, 30); else onKnown.push(f); }
  function nowKnown() { if (known) return; known = true; onKnown.splice(0).forEach(function (f) { setTimeout(f, 30); }); }
  setTimeout(nowKnown, 800);

  function tile(glyph, bg) {
    return "data:image/svg+xml;base64," + btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="11" fill="' + bg + '"/><text x="24" y="31" font-size="20" text-anchor="middle" fill="#fff" font-family="Arial">' + glyph + "</text></svg>");
  }
  var apps = [["Edge", "e", "#0b7bd6", true], ["Files", "F", "#d39b22", true], ["Spotify", "S", "#1db954", true], ["VS Code", "VS", "#2a7bd1", false], ["Discord", "D", "#5865f2", false], ["Steam", "St", "#1b2838", false], ["Lens Browser", "L", "#18181b", true], ["Notes", "N", "#18181b", false]].map(function (a, i) {
    return { id: "a" + i, name: a[0], icon: tile(a[1], a[2]), running: a[3] };
  });
  var windows = [
    { id: "w1", app: "Spotify", title: "Harbour Lights - Neon Coast", icon: apps[2].icon, front: false },
    { id: "w2", app: "Lens Browser", title: "Lens - a calm desktop for Windows", icon: apps[6].icon, front: true },
    { id: "w3", app: "Files", title: "Downloads", icon: apps[1].icon, front: false },
  ];
  var art = "data:image/svg+xml;base64," + btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><rect width="300" height="300" fill="#3b1d6e"/><circle cx="210" cy="96" r="44" fill="#fde68a" opacity=".9"/><path d="M0 230 L70 170 L130 210 L200 150 L300 220 L300 300 L0 300Z" fill="#0b1020" opacity=".85"/></svg>');

  // ── What Lens would say. Picked by a word or two in the question. ───────────────────────────────
  // Each is a list of beats: ["say", text], ["step", summary], ["ask", summary] (waits for an OK in
  // Agents), ["fail", message], played at the playground's pace.
  function plan(q) {
    var s = q.toLowerCase();
    if (/fail|error|broken/.test(s)) return [["fail", "Lens couldn't reach Claude just now. Check Lens Magic on your PC, then ask again."]];
    if (/tidy|arrange|snap/.test(s)) return [["say", "Tidying your windows."], ["step", "Snap Lens Browser to the left half"], ["step", "Snap Spotify and Files to the right"], ["say", " Done: three windows side by side, the browser in front."]];
    if (/move|delete|clean|screenshot/.test(s)) return [["say", "I found 14 screenshots on your Desktop. Moving them needs your OK."], ["ask", "Move 14 screenshots from Desktop into Pictures\\Screenshots"], ["say", " Moved. Your Desktop is clear."]];
    if (/open|running|what's on/.test(s)) return [["say", "Three windows are open: Lens Browser in front, Spotify playing Harbour Lights by Neon Coast, and Files in Downloads."]];
    if (/music|pause|play|song/.test(s)) return [["step", "Pause the music"], ["say", "Paused Harbour Lights."]];
    if (/download/.test(s)) return [["say", "Your latest download is lens-0.7.2-setup.exe, 48 MB, a few minutes ago. Want me to show it in Files?"]];
    if (/long|story|explain/.test(s)) return [["say", "Here's a longer answer, so you can see how the chat scrolls above the Buddy. Lens can see your windows, play and pause music, snap windows into place, find files, and run Lens Magic tasks while you're away from your desk. Anything that changes your files or acts as you waits for your OK first, here or on your PC. Ask me again whenever you like."]];
    return [["say", "I'm the playground's stand-in for Lens, so my answers are canned. Try \"tidy my windows\", \"move my screenshots\", \"what's open\", \"something long\" or \"fail\"."]];
  }

  var waiting = [];
  var recent = [];

  function FakeWS(url) {
    var self = this;
    this.readyState = 0;
    this.binaryType = "arraybuffer";
    this.ctr = 0;
    var n = /[?&]n=([0-9a-f]{32})/.exec(String(url || ""));
    this.aad = new Uint8Array(16).fill(9);
    this.key = S.sessionKey(S.fromB64url("A".repeat(43)), this.aad, S.fromHex(n ? n[1] : "00".repeat(16)));
    live = this;
    // The PC answers once the playground has said which Buddy it has, or after a moment without.
    whenKnown(function () {
      self.readyState = 1;
      if (self.onmessage) self.onmessage({ data: JSON.stringify({ t: "challenge", c: "09".repeat(16), pc: "PLAYGROUND" }) });
    });
  }
  FakeWS.prototype.push = function (obj) {
    var f = S.frame(this.key, 1, this.ctr++, new TextEncoder().encode(JSON.stringify(obj)), this.aad);
    if (this.onmessage) this.onmessage({ data: f.buffer });
  };
  FakeWS.prototype.welcome = function () {
    var w = { t: "welcome", pc: "PLAYGROUND", level: state.level, apps: apps };
    // A PC with no Buddy says nothing about one; an empty line means "as it comes".
    if (typeof state.buddy === "string") w.buddy = state.buddy;
    this.push(w);
  };
  FakeWS.prototype.agents = function () {
    this.push({ t: "agents", waiting: waiting.map(function (x) { return { id: x.id, client: "ai", at: x.at, text: x.text }; }), running: [], recent: recent.slice(-5).reverse() });
  };
  FakeWS.prototype.send = function (bytes) {
    var got = S.unframe(this.key, 0, new Uint8Array(bytes), this.aad);
    if (!got) return;
    var m = JSON.parse(new TextDecoder().decode(got.plain));
    var self = this;
    if (m.t === "hello") {
      this.welcome();
      this.push({ t: "now", title: "Harbour Lights", artist: "Neon Coast", app: "Spotify", playing: true, positionMs: 83000, durationMs: 214000, volume: 62 });
      this.push({ t: "art", url: art });
      this.push({ t: "windows", list: windows });
    } else if (m.t === "list") {
      this.push({ t: "windows", list: windows });
    } else if (m.t === "agents") {
      this.agents();
    } else if (m.t === "ask") {
      this.answer(m.a, plan(m.s || ""));
    } else if (m.t === "decide") {
      var w = waiting.filter(function (x) { return x.id === m.id; })[0];
      if (!w) return;
      waiting = waiting.filter(function (x) { return x !== w; });
      recent.push({ client: "ai", tool: w.text, outcome: m.ok ? "approved" : "declined", ok: !!m.ok, ts: Date.now() });
      this.agents();
      w.go(!!m.ok);
    } else if (m.t === "frame") {
      // The Desk tab's picture of the screen: the playground has none to send.
      void self;
    }
  };
  FakeWS.prototype.answer = function (a, beats) {
    var self = this, i = 0, calls = 0;
    var ms = function (n) { return Math.round(n / state.pace); };
    var ai = function (k, ev) { self.push({ t: "ai", a: a, k: k, ev: ev || {} }); };
    function next() {
      if (self !== live) return;
      var b = beats[i++];
      if (!b) { ai("done"); return; }
      if (b[0] === "say") {
        var words = b[1].match(/\S+\s*|\s+/g) || [];
        var j = 0;
        (function word() {
          if (self !== live) return;
          if (j >= words.length) { setTimeout(next, ms(200)); return; }
          ai("delta", { text: words[j++] });
          setTimeout(word, ms(55 + Math.random() * 60));
        })();
      } else if (b[0] === "step") {
        var call = "c" + ++calls;
        ai("proposal", { call: call, summary: b[1], waits: false });
        setTimeout(function () { ai("result", { call: call, ok: true }); next(); }, ms(900));
      } else if (b[0] === "ask") {
        var c = "c" + ++calls;
        ai("proposal", { call: c, summary: b[1], waits: true });
        waiting.push({
          id: "q" + Date.now().toString(36), at: Date.now(), text: b[1],
          go: function (ok) {
            ai("result", { call: c, ok: ok });
            if (ok) next();
            else { ai("delta", { text: " Left as it was." }); ai("done"); }
          },
        });
        self.agents();
      } else if (b[0] === "fail") {
        self.push({ t: "reply", a: a, error: b[1] });
      }
    }
    setTimeout(next, ms(700 + Math.random() * 500));
  };
  FakeWS.prototype.close = function () { if (live === this) live = null; };

  window.WebSocket = FakeWS;

  // The playground's switches: read before the page connects, then followed live.
  function take(next) {
    var was = JSON.stringify(state);
    state = { buddy: next.buddy, level: next.level || "full", pace: next.pace || 1 };
    if (live && live.readyState === 1 && JSON.stringify(state) !== was) live.welcome();
    nowKnown();
  }
  function kept() {
    try { return JSON.parse(localStorage.getItem(KEPT) || "null"); } catch (e) { return null; }
  }
  var first = kept();
  if (first) take(first);
  window.addEventListener("storage", function (e) { if (e.key === KEPT) { var k = kept(); if (k) take(k); } });
  if (!window.__playStatic && typeof EventSource === "function") {
    var es = new EventSource("/__play/events");
    es.onmessage = function (e) {
      var m;
      try { m = JSON.parse(e.data); } catch (err) { return; }
      if (m.what === "state" && m.state) take(m.state);
    };
  }
})();
