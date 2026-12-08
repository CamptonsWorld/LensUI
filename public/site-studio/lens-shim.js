// Site studio's shim (Lens's own file, not TribeCode's). TribeCode's website designer runs here in its
// no-server mode, inside a sandboxed frame with no origin of its own: it can't reach Lens, the PC or the
// network. This file stands in for what TribeCode's app and server gave it:
//   - storage: the designer's drafts live in Lens Browser (IndexedDB, this PC only), handed over at the
//     start and kept up to date as the person edits;
//   - files: the designer's own templates, fonts and backgrounds come through Lens Browser, and nothing
//     else loads (no server, no CDN, no Google Fonts);
//   - downloads: "Download HTML" and the .zip go to Lens Browser, which saves them into Downloads only
//     because the person pressed the button. Nothing is written anywhere else, ever;
//   - TribeCode's toasts and its helper's replies show as a quiet note at the bottom of the studio.
// The message shapes match src/browser/studioBridge.ts (tested in src/__tests__/siteStudio.test.ts).
// docs/plans/site-studio.md has the design.
(function () {
  'use strict';
  var host = window.parent && window.parent !== window ? window.parent : null;
  var send = function (m, transfer) { if (host) host.postMessage(Object.assign({ lensStudio: 1 }, m), '*', transfer || []); };

  // ---------- storage ----------
  var data = new Map(), pending = {}, pendingN = 0, flushT = 0;
  function flush() { clearTimeout(flushT); flushT = 0; if (!pendingN) return; var c = pending; pending = {}; pendingN = 0; send({ t: 'store', changes: c }); }
  function changed(k, v) { pending[k] = v; pendingN++; if (!flushT) flushT = setTimeout(flush, 400); }
  function makeStorage(keep) {
    var m = keep ? data : new Map();
    return {
      get length() { return m.size; },
      key: function (i) { return Array.from(m.keys())[i] || null; },
      getItem: function (k) { k = String(k); return m.has(k) ? m.get(k) : null; },
      setItem: function (k, v) { k = String(k); v = String(v); if (m.get(k) === v) return; m.set(k, v); if (keep) changed(k, v); },
      removeItem: function (k) { k = String(k); if (m.delete(k) && keep) changed(k, null); },
      clear: function () { Array.from(m.keys()).forEach(function (k) { m.delete(k); if (keep) changed(k, null); }); },
    };
  }
  try { Object.defineProperty(window, 'localStorage', { value: makeStorage(true), configurable: true }); } catch (e) { /* a real store already works here */ }
  try { Object.defineProperty(window, 'sessionStorage', { value: makeStorage(false), configurable: true }); } catch (e) { /* as above */ }
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', function () { if (document.hidden) flush(); });

  // ---------- files ----------
  var nativeFetch = window.fetch ? window.fetch.bind(window) : null;
  var base = new URL('./', document.baseURI).href;
  var seq = 0, waiting = new Map();
  function bridged(path) {
    return new Promise(function (resolve, reject) {
      var id = ++seq;
      waiting.set(id, { resolve: resolve, reject: reject });
      send({ t: 'fetch', id: id, path: path });
      setTimeout(function () { if (waiting.delete(id)) reject(new TypeError('Site studio could not load ' + path)); }, 15000);
    });
  }
  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : input && input.url;
    if (!url || /^(data|blob):/i.test(url)) return nativeFetch(input, init);
    var abs = new URL(url, document.baseURI).href;
    if (abs.indexOf(base) !== 0) return Promise.reject(new TypeError('Site studio works offline. It loads only its own files.'));
    var path = abs.slice(base.length).split(/[?#]/)[0];
    if (!host) return nativeFetch(input, init);
    return bridged(decodeURIComponent(path));
  };

  // ---------- downloads ----------
  var nativeClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    var a = this;
    if (!a.download || !/^blob:/i.test(a.href || '')) return nativeClick.call(a);
    var name = a.download, kind = /\.zip$/i.test(name) ? 'zip' : 'html';
    var site = window.TribeSiteDesigner && window.TribeSiteDesigner.cfg && window.TribeSiteDesigner.cfg();
    var stem = (site && site.name) || 'My site';
    nativeFetch(a.href).then(function (r) { return kind === 'zip' ? r.arrayBuffer() : r.text(); }).then(function (body) {
      if (!host) return note('Open Site studio from Lens Browser to save files.');
      send({ t: 'save', kind: kind, name: stem, data: body }, kind === 'zip' ? [body] : []);
    }).catch(function () { note('That file could not be made. Try again.'); });
  };

  // Saving only follows a press: the click on a download button itself tells Lens Browser, which checks that a
  // person really clicked (its own user activation) before it takes the save that follows.
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-wdz="dl-html"], [data-wdz="dl-zip"]') : null;
    if (t && e.isTrusted !== false) send({ t: 'press' });
  }, true);

  // The .zip writer the designer asks for (TribeExport.zip): a store-only zip, the same small writer as
  // TribeCode's app/ui/exporter.js (MIT, same owner), without the rest of that file.
  var CRC = (function () { var t = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { var c = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files, mime) {
    var enc = new TextEncoder(), parts = [], central = [], off = 0, d = new Date();
    var dt = ((d.getFullYear() - 1980) << 25) | ((d.getMonth() + 1) << 21) | (d.getDate() << 16) | (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    files.forEach(function (f) {
      var nb = enc.encode(f[0]), data = typeof f[1] === 'string' ? enc.encode(f[1]) : f[1], crc = crc32(data);
      var h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint32(10, dt, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true);
      h.setUint16(26, nb.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), nb, data);
      var c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
      c.setUint32(12, dt, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true);
      c.setUint16(28, nb.length, true); c.setUint32(42, off, true);
      central.push(new Uint8Array(c.buffer), nb);
      off += 30 + nb.length + data.length;
    });
    var size = central.reduce(function (a, b) { return a + b.length; }, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
    return new Blob(parts.concat(central, [new Uint8Array(e.buffer)]), { type: mime || 'application/zip' });
  }
  window.TribeExport = { zip: zip };

  // ---------- notes ----------
  var box = null, hideT = 0;
  function note(text, acts) {
    if (!text) return;
    if (!box) {
      box = document.createElement('div'); box.className = 'lx-note'; box.setAttribute('role', 'status'); box.hidden = true;
      document.body.appendChild(box);
    }
    box.textContent = '';
    var s = document.createElement('span'); s.textContent = String(text); box.appendChild(s);
    (acts || []).filter(function (a) { return a && a.label && typeof a.fn === 'function'; }).slice(0, 1).forEach(function (a) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm'; b.textContent = a.label;
      b.onclick = function () { box.hidden = true; a.fn(); }; box.appendChild(b);
    });
    requestAnimationFrame(function () { box.hidden = false; });
    clearTimeout(hideT); hideT = setTimeout(function () { box.hidden = true; }, 5000);
  }
  // TribeCode's app toast, and its helper's column: the designer still says what it did; Lens shows it here.
  window.TribeApp = { toast: function (m) { note(m); } };
  window.TribeFlint = {
    mount: function (el) {
      var last = null;
      return { el: el, chips: function () {}, set: function (log) { var m = log && log[log.length - 1]; if (m && m !== last && m.who === 'flint' && m.text) note(m.text, m.acts); last = m; } };
    },
  };

  // ---------- words ----------
  // TribeCode's designer passes its words through TribeI18n; Lens uses that to drop the lines that point at
  // its helper, Flint, which is not here. Hints that are not passed through it are hidden below.
  var WORDS = {
    'Or tell Flint what the site is for: “a page for my band”, “send people to my app”.': '',
  };
  window.TribeI18n = { t: function (s, d) { return Object.prototype.hasOwnProperty.call(WORDS, s) ? WORDS[s] : d; } };
  // Lens surfaces never show native tooltips (AGENTS.md §1): a title becomes the control's name instead.
  function tidy(el) {
    if (!el || el.nodeType !== 1) return;
    var named = el.matches('[title]') ? [el] : [];
    named.concat(Array.prototype.slice.call(el.querySelectorAll('[title]'))).forEach(function (n) {
      if (n.tagName === 'IFRAME') return;
      if (!n.hasAttribute('aria-label') && !n.textContent.trim()) n.setAttribute('aria-label', n.getAttribute('title'));
      n.removeAttribute('title');
    });
    var hints = el.matches('.wdz-hint, .wdz-keys tr, .wdz-keys li') ? [el] : [];
    hints.concat(Array.prototype.slice.call(el.querySelectorAll('.wdz-hint, .wdz-keys tr, .wdz-keys li'))).forEach(function (n) {
      if (/\bFlint\b|\bComment mode\b|\btribe\b/i.test(n.textContent)) n.hidden = true;
    });
  }
  new MutationObserver(function (list) {
    list.forEach(function (r) { Array.prototype.forEach.call(r.addedNodes, tidy); });
  }).observe(document.documentElement, { childList: true, subtree: true });

  // ---------- fonts ----------
  // TribeCode links Google Fonts for its non-bundled families, in the designer and as an @import in the site it
  // exports. Site studio loads nothing from the network and its sites don't either: those families use their
  // fallback stack, and the bundled ones are written into the site as files.
  var fontLib;
  function offlineFonts(v) {
    if (v && typeof v === 'object') { v.href = function () { return ''; }; v.load = function () { return ''; }; }
    fontLib = v;
  }
  try { Object.defineProperty(window, 'TribeFontLib', { configurable: true, get: function () { return fontLib; }, set: offlineFonts }); } catch (e) { /* stays as TribeCode made it */ }

  // ---------- keys ----------
  // Ctrl+Z, Ctrl+Y, Ctrl+S, Esc and the rest of the designer's keys stay here. Lens Browser's own shortcuts (the
  // palette, the address, tabs) go to Lens, the same list as STUDIO_KEYS in src/browser/studioBridge.ts. Reload and
  // print would act on all of Lens Browser from in here, so they do nothing.
  var LENS_KEYS = ['ctrl+k', 'ctrl+e', 'ctrl+l', 'alt+d', 'f6', 'ctrl+t', 'ctrl+n', 'ctrl+w', 'ctrl+shift+t', 'ctrl+tab', 'ctrl+shift+tab', 'ctrl+/', 'ctrl+j', 'ctrl+h', 'ctrl+shift+o', 'ctrl+1', 'ctrl+2', 'ctrl+3', 'ctrl+4', 'ctrl+5', 'ctrl+6', 'ctrl+7', 'ctrl+8', 'ctrl+9'];
  var DEAD_KEYS = ['f5', 'ctrl+f5', 'ctrl+r', 'ctrl+shift+r', 'ctrl+p', 'ctrl+shift+p'];
  function comboOf(e) {
    var k = String(e.key || '');
    if (/^F\d+$/.test(k)) return (e.ctrlKey || e.metaKey ? 'ctrl+' : '') + k.toLowerCase();
    if (e.altKey && !e.ctrlKey && !e.metaKey) return k.length === 1 ? 'alt+' + k.toLowerCase() : '';
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return '';
    if (k === 'Tab') return e.shiftKey ? 'ctrl+shift+tab' : 'ctrl+tab';
    return 'ctrl+' + (e.shiftKey ? 'shift+' : '') + k.toLowerCase();
  }
  window.addEventListener('keydown', function (e) {
    var c = comboOf(e);
    if (c && LENS_KEYS.indexOf(c) >= 0) { e.preventDefault(); e.stopPropagation(); send({ t: 'key', key: c }); return; }
    if (c && DEAD_KEYS.indexOf(c) >= 0) { e.preventDefault(); e.stopPropagation(); return; }
    // C turns on TribeCode's comments, which Site studio doesn't have.
    var t = e.target, typing = t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);
    if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'c' || e.key === 'C')) e.stopPropagation();
  }, true);
  window.addEventListener('keyup', function (e) { if (e.key === 'Control' || e.key === 'Meta') send({ t: 'key', key: 'ctrl-up' }); }, true);

  // ---------- theme ----------
  var KEYS = ['bg', 'surface', 'surface-2', 'surface-3', 'border', 'border-strong', 'fg', 'fg-2', 'fg-3', 'accent-ui', 'accent-fill', 'on-accent-fill'];
  var COLOR = /^(#[0-9a-f]{3,8}|(rgb|rgba|hsl|hsla|color|oklch|oklab|lab|lch)\([0-9a-z.,%/\s-]*\))$/i;
  var themed = false;
  function theme(t, guess) {
    if (!t || (guess && themed)) return;
    if (!guess) themed = true;
    var b = document.body;
    b.classList.toggle('lens-dark', !!t.dark); b.classList.toggle('lens-light', !t.dark);
    KEYS.forEach(function (k) { var v = t.vars && t.vars[k]; if (typeof v === 'string' && COLOR.test(v.trim())) b.style.setProperty('--lx-' + k, v.trim()); else b.style.removeProperty('--lx-' + k); });
  }
  var q = /[?&]scheme=(light|dark)\b/.exec(location.search);
  if (q) document.addEventListener('DOMContentLoaded', function () { theme({ dark: q[1] === 'dark' }, true); });

  // ---------- Lens Browser's side ----------
  var readyFn, ready = new Promise(function (r) { readyFn = r; });
  window.addEventListener('message', function (e) {
    if (!host || e.source !== host) return;
    var m = e.data;
    if (!m || m.lensStudio !== 1 || typeof m.t !== 'string') return;
    if (m.t === 'init') {
      var s = m.store && typeof m.store === 'object' ? m.store : {};
      Object.keys(s).forEach(function (k) { if (typeof s[k] === 'string') data.set(k, s[k]); });
      theme(m.theme); readyFn();
    } else if (m.t === 'theme') theme(m.theme);
    else if (m.t === 'fetched') {
      var w = waiting.get(m.id); if (!w) return; waiting.delete(m.id);
      if (m.ok) w.resolve(new Response(m.body, { status: 200, headers: { 'content-type': m.type || 'application/octet-stream' } }));
      else w.resolve(new Response('', { status: m.status || 404 }));
    } else if (m.t === 'saved') note(m.text);
  });
  // Opened on its own (a test, or the page by itself): no Lens around it, so it keeps nothing.
  if (host) send({ t: 'hello' }); else readyFn();
  setTimeout(readyFn, 3000);
  window.LensStudio = { ready: ready, note: note, flush: flush };
})();
