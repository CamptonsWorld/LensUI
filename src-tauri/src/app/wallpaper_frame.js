// Runs first in every page inside a wallpaper window's frame (a web page used as the wallpaper).
// Such a page draws as often as the screen refreshes and has no idea what Lens's settings say. This
// keeps it to the wallpaper's frame rate, and holds it still in place while the wallpaper rests
// (Calm, a covering window, battery, the lock screen).
//
// The window around the frame (src/surfaces/WallpaperSurface.tsx) sends { lensWallpaper: { fps, still } }
// whenever those change; a page that has just started asks for it. Held still means: no animation
// frames, no timers, and its videos, sounds and animations paused, all of them picked up where they
// were afterwards. A page's own workers aren't reached.
(function () {
  "use strict";
  var win = window;
  if (win === win.top || win.__lensWallpaperFrame) return;
  win.__lensWallpaperFrame = true;

  // A page always gets time to draw its first picture, or a still wallpaper would be a blank one:
  // it is held only this long after it loaded and after the last file it fetched while starting.
  var SETTLE = 3000;
  var NEVER_LOADED = 20000;
  var STARTING = 60000;

  var clock = win.performance;
  var raf = win.requestAnimationFrame.bind(win);
  var after = win.setTimeout.bind(win);
  var every = win.setInterval.bind(win);
  var stopAfter = win.clearTimeout.bind(win);
  var stopEvery = win.clearInterval.bind(win);
  var began = clock.now();

  // --- animation frames at the wallpaper's rate ---
  var gap = 0; // ms between frames; 0 is every one the screen shows
  var held = false;
  var waiting = new Map();
  var running = new Map();
  var ids = 0;
  var last = 0;
  var armed = false;

  function arm() {
    if (armed || held || !waiting.size) return;
    armed = true;
    // Sleep through the frames that would only be skipped, and wake just before the one wanted.
    var spare = gap > 20 && last ? last + gap - 12 - clock.now() : 0;
    if (spare > 4) after(function () { raf(frame); }, spare);
    else raf(frame);
  }
  function frame(now) {
    armed = false;
    if (held || !waiting.size) return;
    var over = now - last - gap; // how late this one is; a hair early counts as on time
    if (gap && last && over < -1) return arm();
    last = gap && last && over > 0 && over < gap ? now - over : now;
    running = waiting;
    waiting = new Map();
    running.forEach(function (cb, id) {
      running.delete(id);
      try { cb(now); } catch (e) { after(function () { throw e; }, 0); }
    });
  }
  win.requestAnimationFrame = function (cb) {
    if (typeof cb !== "function") return raf(cb); // the browser's own error for it
    waiting.set(++ids, cb);
    arm();
    return ids;
  };
  win.cancelAnimationFrame = function (id) {
    waiting.delete(id);
    running.delete(id);
  };

  // --- timers that can wait ---
  var timers = new Map();
  function startTimer(id, t) {
    t.due = clock.now() + t.left;
    t.native = t.repeat
      ? every(t.run, t.left)
      : after(function () { timers.delete(id); t.run(); }, t.left);
  }
  function stopTimer(t) {
    if (t.repeat) stopEvery(t.native);
    else stopAfter(t.native);
  }
  function timer(repeat, native) {
    return function (cb, ms) {
      if (typeof cb !== "function") return native.apply(null, arguments);
      var args = Array.prototype.slice.call(arguments, 2);
      var id = ++ids + 1e9; // a number, and never one of the browser's own
      var t = { repeat: repeat, left: Math.max(0, Number(ms) || 0), due: 0, native: 0, run: function () { cb.apply(win, args); } };
      timers.set(id, t);
      if (!held) startTimer(id, t);
      return id;
    };
  }
  win.setTimeout = timer(false, after);
  win.setInterval = timer(true, every);
  win.clearTimeout = win.clearInterval = function (id) {
    var t = timers.get(id);
    if (!t) return stopAfter(id);
    stopTimer(t);
    timers.delete(id);
  };

  // --- holding still ---
  var resting = [];
  function hold() {
    held = true;
    timers.forEach(function (t) {
      stopTimer(t);
      if (!t.repeat) t.left = Math.max(0, t.due - clock.now());
    });
    var doc = win.document;
    Array.prototype.forEach.call(doc.querySelectorAll("video, audio"), function (m) {
      if (!m.paused) { m.pause(); resting.push(m); }
    });
    if (doc.getAnimations) doc.getAnimations().forEach(function (a) {
      if (a.playState === "running") { a.pause(); resting.push(a); }
    });
  }
  function go() {
    held = false;
    last = 0;
    timers.forEach(function (t, id) { startTimer(id, t); });
    resting.splice(0).forEach(function (r) {
      try {
        var p = r.play();
        if (p && p.catch) p.catch(function () {});
      } catch (_) { /* its element went away meanwhile */ }
    });
    arm();
  }

  var still = false;
  var holdFrom = began + NEVER_LOADED;
  var check = 0;
  function settle() {
    stopAfter(check);
    var wait = holdFrom - clock.now();
    var want = still && wait <= 0;
    if (want !== held) (want ? hold : go)();
    if (still && wait > 0) check = after(settle, wait + 10);
  }
  function drawing() { // it is still putting its first picture together
    holdFrom = clock.now() + SETTLE;
    settle();
  }
  win.addEventListener("load", drawing);
  win.addEventListener("resize", drawing); // a canvas is empty after it: let the page draw it again
  if (win.PerformanceObserver) {
    try {
      var files = new win.PerformanceObserver(function () {
        if (clock.now() - began > STARTING) return files.disconnect();
        if (win.document.readyState === "complete") drawing();
      });
      files.observe({ type: "resource", buffered: false });
    } catch (_) { /* no such timing here: the load event decides */ }
  }

  // --- what the wallpaper's settings say ---
  var rest = { fps: 0, still: false };
  function pass(to) { to.postMessage({ lensWallpaper: rest }, "*"); }
  win.addEventListener("message", function (e) {
    var m = e.data;
    if (!m || typeof m !== "object" || !("lensWallpaper" in m)) return;
    e.stopImmediatePropagation(); // the page's own listeners never see these
    if (e.source === win.parent && m.lensWallpaper && typeof m.lensWallpaper === "object") {
      rest = { fps: Number(m.lensWallpaper.fps) || 0, still: !!m.lensWallpaper.still };
      gap = rest.fps > 0 ? 1000 / rest.fps : 0;
      still = rest.still;
      settle();
      for (var i = 0; i < win.frames.length; i++) pass(win.frames[i]);
    } else if (m.lensWallpaper === "ask" && e.source) {
      pass(e.source); // a frame inside this page
    }
  });
  win.parent.postMessage({ lensWallpaper: "ask" }, "*");
})();
