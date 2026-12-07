// Lens Browser site buttons: the Lens orb in YouTube's player controls (Transcript, Save
// transcript, Download video, Summarise, Copy link at this time, Picture in picture), on hover at the top right of a post on X or
// Reddit (Copy post, Summarise, Download video, Picture in picture) and, on every other site, a
// lone Picture in picture key at the top right of the video under the pointer.
//
// Injected right after the page agent and marksLogic.js (host.rs page_agent_script), so it runs
// before any page script. It takes the page agent's one-time port and queues its clicks there,
// exactly like the right-click menu: Lens pulls them; the page never pushes and gets no IPC.
// The bars live in CLOSED shadow roots. Which buttons show is decided by the shared pure logic in
// LensMarks (siteButtons, postLink, postCopyText, youtubeLink, postBarPosition).
(() => {
  const M = globalThis.LensMarks;
  // Keep the shared logic to ourselves (the marks script, when on, brings its own copy).
  try { delete globalThis.LensMarks; } catch (_) { /* not ours to remove */ }
  if (window.top !== window) return;
  const port = window.__lensSitePort; // read once; gone for everyone after this
  if (!port || !M) return;
  const W = window;
  const D = document;
  const site0 = M.siteFor(location.hostname, "/watch") === "youtube";
  const postSite = site0 ? null : M.siteFor(location.hostname, "/");
  // Any other site: only the picture-in-picture key over its videos. YouTube's other pages (home,
  // search) play muted previews on hover, so they get nothing.
  const anySite = !site0 && !postSite && !/(^|\.)youtube\.com$/.test(location.hostname);
  if (!site0 && !postSite && !anySite) return;
  const natAttach = Element.prototype.attachShadow;
  const natWrite = navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText.bind(navigator.clipboard) : null;
  const MO = W.MutationObserver;
  const raf = W.requestAnimationFrame.bind(W);
  const reduce = W.matchMedia && W.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Built from nodes, never from HTML strings: YouTube enforces Trusted Types, so any innerHTML
  // there throws ("This document requires 'TrustedHTML' assignment") and the bar never showed.
  const natCreate = Document.prototype.createElement;
  const natCreateNS = Document.prototype.createElementNS;
  const SVGNS = "http://www.w3.org/2000/svg";
  const el = (tag, attrs, kids) => {
    const n = natCreate.call(D, tag);
    for (const k in attrs || {}) n.setAttribute(k, attrs[k]);
    for (const c of kids || []) n.append(c);
    return n;
  };
  const styleOf = (css) => { const n = natCreate.call(D, "style"); n.textContent = css; return n; };
  const ICON = {
    text: [["rect", { x: 3, y: 5, width: 18, height: 14, rx: 2 }], ["path", { d: "M7 13h3M14 13h3M7 16h10" }]],
    captions: [["rect", { x: 3, y: 5, width: 18, height: 14, rx: 2 }], ["path", { d: "M10 10.5a2 2 0 1 0 0 3M17 10.5a2 2 0 1 0 0 3" }]],
    download: [["path", { d: "M12 4v11M7 10l5 5 5-5M5 20h14" }]],
    lines: [["path", { d: "M4 6h16M4 12h12M4 18h8" }]],
    pip: [["rect", { x: 3, y: 5, width: 18, height: 14, rx: 2 }], ["rect", { x: 12, y: 12, width: 6, height: 4, rx: 1 }]],
    copy: [["rect", { x: 9, y: 9, width: 11, height: 11, rx: 2 }], ["path", { d: "M5 15V6a2 2 0 0 1 2-2h9" }]],
    link: [["path", { d: "M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1" }]],
    gear: [["circle", { cx: 12, cy: 12, r: 3 }], ["path", { d: "M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8" }]],
    check: [["path", { d: "M5 12l5 5 9-10" }]],
  };
  const svg = (n) => {
    const s = natCreateNS.call(D, SVGNS, "svg");
    s.setAttribute("viewBox", "0 0 24 24");
    s.setAttribute("aria-hidden", "true");
    for (const [t, a] of ICON[n] || []) {
      const e = natCreateNS.call(D, SVGNS, t);
      for (const k in a) e.setAttribute(k, String(a[k]));
      s.append(e);
    }
    return s;
  };
  // Obsidian, matte: near-black plate, hairline, white bold icons, no glow or shadow.
  const CSS = `
    :host{all:initial}
    .bar{display:flex;gap:2px;padding:3px;border-radius:10px;background:rgb(12 12 14/.92);border:1px solid rgb(255 255 255/.14);
      opacity:0;pointer-events:none;${reduce ? "" : "transition:opacity .16s cubic-bezier(.22,1,.36,1)"}}
    .bar.on{opacity:1;pointer-events:auto}
    button{all:unset;box-sizing:border-box;width:30px;height:30px;display:grid;place-items:center;border-radius:7px;color:#fafafa;cursor:pointer}
    button:hover,button:focus-visible{background:rgb(255 255 255/.12)}
    button:focus-visible{outline:2px solid #fafafa;outline-offset:-2px}
    button:active{background:rgb(255 255 255/.18)}
    svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2.25;stroke-linecap:round;stroke-linejoin:round}
    .tip{position:absolute;bottom:calc(100% + 6px);padding:3px 10px;border-radius:999px;background:#0b0b0d;color:#fafafa;
      border:1px solid rgb(255 255 255/.14);font:12px/18px "Segoe UI Variable Text","Segoe UI",system-ui,sans-serif;white-space:nowrap;
      pointer-events:none;opacity:0;${reduce ? "" : "transition:opacity .12s ease"}}
    .tip.on{opacity:1}
    .tip.below{bottom:auto;top:calc(100% + 6px)}`;

  /** Keeps every press inside a shadow root: YouTube would toggle play, X would open the post. */
  function hold(root, onClick) {
    for (const t of ["click", "dblclick", "mousedown", "mouseup", "pointerdown", "pointerup", "keydown", "keyup", "keypress", "contextmenu", "wheel"]) {
      root.addEventListener(t, (e) => {
        e.stopPropagation();
        if (t === "click" && onClick) onClick(e);
      });
    }
  }

  /** A closed-shadow bar: { host, bar, draw(buttons), flash(id) }. `onPick(id, button)` on click. */
  function makeBar(tag, hostCss, onPick, tipBelow) {
    const host = natCreate.call(D, tag);
    host.style.cssText = hostCss;
    const root = natAttach.call(host, { mode: "closed" });
    const bar = el("div", { class: "bar", role: "toolbar", "aria-label": "Lens" });
    const tip = el("div", { class: `tip${tipBelow ? " below" : ""}`, "aria-hidden": "true" });
    root.append(styleOf(CSS), bar, tip);
    let key = "";
    const showTip = (b) => {
      if (!b) return tip.classList.remove("on");
      tip.textContent = b.dataset.tip;
      tip.classList.add("on");
      const w = tip.offsetWidth;
      tip.style.left = `${Math.round(b.offsetLeft + b.offsetWidth / 2 - w / 2)}px`;
    };
    hold(root, (e) => {
      const b = e.target.closest && e.target.closest("button");
      if (b) onPick(b.dataset.id, b);
    });
    root.addEventListener("pointerover", (e) => showTip(e.target.closest && e.target.closest("button")));
    root.addEventListener("pointerout", (e) => { if (!e.relatedTarget || !bar.contains(e.relatedTarget)) showTip(null); });
    root.addEventListener("focusin", (e) => showTip(e.target.closest && e.target.closest("button")));
    root.addEventListener("focusout", () => showTip(null));
    return {
      host,
      bar,
      draw(buttons) {
        const k = buttons.map((b) => b.id).join(",");
        if (k === key) return;
        key = k;
        bar.replaceChildren(...buttons.map((b) => el("button", { type: "button", "data-id": b.id, "data-tip": b.label, "aria-label": b.label }, [svg(b.icon)])));
      },
      flash(b, label) {
        const icon = b.firstChild;
        const was = b.dataset.tip;
        b.replaceChildren(svg("check"));
        b.dataset.tip = label;
        showTip(b);
        setTimeout(() => { b.replaceChildren(icon); b.dataset.tip = was; showTip(null); }, 1400);
      },
      visible(on) { bar.classList.toggle("on", !!on); if (!on) showTip(null); },
      rects() {
        return [...bar.querySelectorAll("button")].map((b) => {
          const r = b.getBoundingClientRect();
          return { id: b.dataset.id, label: b.dataset.tip, x: r.left + r.width / 2, y: r.top + r.height / 2 };
        });
      },
    };
  }

  const settings = () => port.settings();

  // ---- YouTube: the Lens orb in the player's own controls, opening a short list ----------------
  // The orb sits first in YouTube's right-hand controls (before autoplay, CC, settings, full
  // screen), so it fades and returns with them. If YouTube changes that row's shape, the orb sits
  // over the player's bottom-right corner instead and fades with the controls the same way. The
  // list opens above the orb, inside the player, so it works in full screen too.
  const SPRING = "linear(0, 0.019, 0.067, 0.134, 0.214, 0.298, 0.384, 0.467, 0.546, 0.618, 0.684, 0.742, 0.793, 0.837, 0.874, 0.906, 0.931, 0.952, 0.969, 0.982, 0.992, 1, 1.005, 1.009, 1.011, 1.012, 1.013, 1.013, 1.012, 1.011, 1.01, 1.009, 1.008, 1.007, 1.006, 1.005, 1.004, 1.004, 1.003, 1.002, 1)";
  const ORB_CSS = `
    :host{all:initial}
    .o{all:unset;box-sizing:border-box;position:relative;display:grid;place-items:center;width:48px;height:100%;min-height:40px;cursor:pointer;border-radius:12px}
    .o:focus-visible{outline:2px solid #fafafa;outline-offset:-4px}
    .face{position:relative;width:24px;height:24px;border-radius:50%;overflow:hidden;background:#0b0b14;outline:1.5px solid rgb(250 250 250/.85);outline-offset:0;
      ${reduce ? "" : `transition:transform 260ms ${SPRING}`}}
    .o:hover .face,.o[aria-expanded=true] .face{transform:scale(1.08)}
    .o:active .face{transform:scale(.94)}
    .mk{position:absolute;inset:0;width:100%;height:100%;display:block}
    .cloud,.cloud i{position:absolute;inset:0;border-radius:50%}
    .cloud{filter:blur(1.2px) saturate(1.3)}
    .cloud i{mix-blend-mode:screen;opacity:.9}
    .cloud i:nth-child(1){background:radial-gradient(circle at 30% 35%,#ff5f6d 0,transparent 55%)}
    .cloud i:nth-child(2){background:radial-gradient(circle at 70% 30%,#ffd43b 0,transparent 50%)}
    .cloud i:nth-child(3){background:radial-gradient(circle at 60% 72%,#3ddc97 0,transparent 55%)}
    .cloud i:nth-child(4){background:radial-gradient(circle at 28% 70%,#38bdf8 0,transparent 55%)}
    .cloud i:nth-child(5){background:radial-gradient(circle at 50% 50%,#c084fc 0,transparent 45%)}
    ${reduce ? "" : `.o:hover .cloud i,.o[aria-expanded=true] .cloud i{animation:b var(--d) ease-in-out infinite alternate}
    .cloud i:nth-child(1){--d:2.3s}.cloud i:nth-child(2){--d:2.9s;animation-delay:-.7s}.cloud i:nth-child(3){--d:3.7s;animation-delay:-1.3s}
    .cloud i:nth-child(4){--d:3.1s;animation-delay:-.4s}.cloud i:nth-child(5){--d:4.3s;animation-delay:-2s}
    @keyframes b{0%{transform:translate(0,0) scale(1)}50%{transform:translate(12%,-10%) scale(1.25)}100%{transform:translate(-10%,8%) scale(.85)}}`}
    .float{width:40px;height:40px;border-radius:50%;background:rgb(12 12 14/.92);border:1px solid rgb(255 255 255/.14);opacity:0;pointer-events:none;
      ${reduce ? "" : "transition:opacity .16s cubic-bezier(.22,1,.36,1)"}}
    .float.on{opacity:1;pointer-events:auto}`;
  // The list: an Obsidian plate, rows are quiet keys that raise on hover (DESIGN.md §4.2), labels
  // over lone icons. Opens on the spring, closes on the soft curve (§5.0).
  const MENU_CSS = `
    :host{all:initial}
    .m{box-sizing:border-box;width:272px;padding:6px;border-radius:14px;background:#0b0b0e;color:#fafafa;border:1px solid rgb(255 255 255/.14);
      font:600 13px/18px "Segoe UI Variable Text","Segoe UI",system-ui,sans-serif;user-select:none;cursor:default;transform-origin:bottom right;
      ${reduce ? "" : `animation:in 260ms ${SPRING}`}}
    .m.out{${reduce ? "opacity:0" : "animation:out 150ms cubic-bezier(.4,0,.2,1) forwards"}}
    @keyframes in{from{opacity:0;transform:translateY(6px) scale(.97)}to{opacity:1;transform:none}}
    @keyframes out{to{opacity:0;transform:translateY(4px) scale(.98)}}
    .hd{display:flex;align-items:center;gap:8px;padding:4px 8px 8px;font-size:11px;font-weight:700;letter-spacing:.04em;color:#d4d4d8}
    .hd img{width:16px;height:16px;display:block}
    .t{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600;letter-spacing:0;color:#a1a1aa}
    button{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:10px;width:100%;min-height:36px;padding:7px 10px;border-radius:10px;
      border:1px solid transparent;cursor:pointer;${reduce ? "" : "transition:background-color 140ms cubic-bezier(.22,1,.36,1),border-color 140ms cubic-bezier(.22,1,.36,1)"}}
    button:hover,button:focus-visible{background:#1c1c21;border-color:rgb(255 255 255/.1);box-shadow:inset 0 1px 0 rgb(255 255 255/.05),0 1px 0 rgb(0 0 0/.6)}
    button:active{background:#141418;box-shadow:inset 0 1px 2px rgb(0 0 0/.5)}
    button:focus-visible{outline:2px solid rgb(250 250 250/.6);outline-offset:-2px}
    button svg{flex:none;width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2.25;stroke-linecap:round;stroke-linejoin:round}
    .l{flex:1;min-width:0}
    .l small{display:block;font-weight:400;font-size:11.5px;line-height:15px;color:#a1a1aa}
    .sep{height:1px;margin:5px 6px;background:rgb(255 255 255/.08)}`;
  const ROW_LINE = {
    yt_transcript: "Read along, or transcribe on this PC",
    yt_transcript_download: "Text and subtitles to Downloads",
    media_download: "Saves to Downloads",
    yt_video_setup: "Off until you turn it on in Settings",
    yt_summarize: "The short version, from Lens",
  };
  const DONE = {
    yt_transcript: "Opening the transcript",
    yt_transcript_download: "Saving to Downloads",
    media_download: "Downloading",
    yt_video_setup: "Opening Settings",
    yt_summarize: "Opening in Lens",
    yt_copy_time: "Link copied",
  };
  let yt = null; // { host, btn, float }
  let menu = null; // { host, plate, rows, closing }
  let player = null;
  let hoverPlayer = false;
  const classWatch = MO ? new MO(() => schedule()) : null;
  function findPlayer() {
    if (location.pathname.startsWith("/shorts/")) {
      return D.querySelector("ytd-reel-video-renderer[is-active] .html5-video-player") || D.querySelector("#shorts-player");
    }
    return D.getElementById("movie_player");
  }
  const ytVideo = () => player && player.querySelector("video");
  const rightControls = () => (player && player.querySelector(".ytp-chrome-bottom .ytp-right-controls")) || null;
  const markUrl = () => { const s = settings(); return typeof s.mark === "string" && s.mark.startsWith("data:image/") ? s.mark : ""; };
  function face() {
    const f = el("span", { class: "face" });
    const cloud = el("span", { class: "cloud" }, [el("i"), el("i"), el("i"), el("i"), el("i")]);
    const url = markUrl();
    if (!url) return f.append(cloud), f;
    const img = el("img", { class: "mk", src: url, alt: "" });
    img.addEventListener("error", () => img.replaceWith(cloud), { once: true });
    f.append(img);
    return f;
  }
  function makeOrb() {
    const host = natCreate.call(D, "lens-yt-orb");
    const root = natAttach.call(host, { mode: "closed" });
    const btn = el("button", { class: "o", type: "button", "aria-label": "Lens", "aria-haspopup": "menu", "aria-expanded": "false" }, [face()]);
    root.append(styleOf(ORB_CSS), btn);
    hold(root, () => (menu && !menu.closing ? closeMenu(false) : openMenu()));
    root.addEventListener("keydown", (e) => {
      if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); if (!menu || menu.closing) openMenu(); }
      if (e.key === "Escape" && menu) { e.preventDefault(); closeMenu(true); }
    });
    return { host, btn, inRow: false };
  }
  function placeOrb() {
    const rc = rightControls();
    if (rc) {
      if (yt.host.parentNode !== rc) rc.insertBefore(yt.host, rc.firstChild);
      if (!yt.inRow) {
        yt.inRow = true;
        yt.host.style.cssText = "all:initial;display:inline-block;position:relative;height:100%;vertical-align:top;float:left;";
        yt.btn.classList.remove("float", "on");
      }
      return;
    }
    if (yt.host.parentNode !== player) player.appendChild(yt.host);
    if (yt.inRow || !yt.host.style.cssText.includes("absolute")) {
      yt.inRow = false;
      yt.host.style.cssText = "all:initial;position:absolute;right:12px;bottom:60px;z-index:61;";
      yt.btn.classList.add("float");
    }
    yt.btn.classList.toggle("on", !!(menu || hoverPlayer || !player.classList.contains("ytp-autohide")));
  }
  function rowsNow() {
    const v = ytVideo();
    return M.youtubeRows(settings(), { hasVideo: !!v, encrypted: !!(v && v.mediaKeys), url: location.href, host: location.hostname });
  }
  function openMenu() {
    if (!player || !yt) return;
    if (menu) menu.host.remove();
    const host = natCreate.call(D, "lens-yt-menu");
    const root = natAttach.call(host, { mode: "closed" });
    const rows = rowsNow();
    const title = (D.title || "").replace(/ - YouTube$/, "").replace(/^\(\d+\)\s*/, "");
    const head = el("div", { class: "hd", role: "presentation" });
    const url = markUrl();
    if (url) head.append(el("img", { src: url, alt: "" }));
    head.append(el("span", {}, ["Lens"]), el("span", { class: "t" }, [title]));
    const plate = el("div", { class: "m", role: "menu", "aria-label": "Lens" }, [head]);
    rows.forEach((r, i) => {
      if (r.id === "pip" || (r.id === "yt_copy_time" && i && rows[i - 1].id !== "pip")) plate.append(el("div", { class: "sep", role: "separator" }));
      const line = ROW_LINE[r.id];
      const label = el("span", { class: "l" }, [r.label]);
      if (line) label.append(el("small", {}, [line]));
      plate.append(el("button", { type: "button", role: "menuitem", "data-id": r.id }, [svg(r.icon), label]));
    });
    root.append(styleOf(MENU_CSS), plate);
    hold(root, (e) => {
      const b = e.target.closest && e.target.closest("button");
      if (b) menuPick(b.dataset.id, b);
    });
    root.addEventListener("keydown", (e) => {
      const items = [...plate.querySelectorAll("button")];
      const at = items.indexOf(root.activeElement);
      if (e.key === "Escape") { e.preventDefault(); closeMenu(true); }
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const n = items.length;
        items[(at + (e.key === "ArrowDown" ? 1 : n - 1) + n) % n].focus();
      } else if (e.key === "Home" || e.key === "End") { e.preventDefault(); items[e.key === "Home" ? 0 : items.length - 1].focus(); }
      else if (e.key === "Tab") closeMenu(false);
    });
    // Above the orb, its right edge on the orb's right edge, inside the player.
    const pr = player.getBoundingClientRect();
    const or = yt.host.getBoundingClientRect();
    const right = Math.max(8, Math.round(pr.right - or.right));
    const bottom = Math.max(8, Math.round(pr.bottom - or.top + 8));
    host.style.cssText = `all:initial;position:absolute;right:${right}px;bottom:${bottom}px;z-index:70;max-height:${Math.max(160, Math.round(pr.height - bottom - 8))}px;`;
    player.appendChild(host);
    menu = { host, plate, closing: false };
    yt.btn.setAttribute("aria-expanded", "true");
    const first = plate.querySelector("button");
    if (first) first.focus({ preventScroll: true });
    schedule();
  }
  function closeMenu(refocus) {
    if (!menu || menu.closing) return;
    const m = menu;
    m.closing = true;
    if (yt) yt.btn.setAttribute("aria-expanded", "false");
    m.plate.classList.add("out");
    setTimeout(() => { m.host.remove(); if (menu === m) menu = null; schedule(); }, reduce ? 0 : 160);
    if (refocus && yt) yt.btn.focus({ preventScroll: true });
  }
  function confirmRow(b, label, then) {
    const small = b.querySelector("small");
    b.replaceChildren(svg("check"), el("span", { class: "l" }, [label]));
    if (small) b.querySelector(".l").append(small);
    setTimeout(then, 700);
  }
  function menuPick(id, b) {
    const v = ytVideo();
    if (id === "pip") {
      closeMenu(false);
      if (v && v.requestPictureInPicture && !v.disablePictureInPicture) v.requestPictureInPicture().catch(() => {});
      return;
    }
    if (id === "yt_copy_time") {
      const link = M.timeLink(M.youtubeLink(location.href) || location.href, v ? v.currentTime : 0);
      const done = () => confirmRow(b, DONE.yt_copy_time, () => closeMenu(false));
      if (natWrite) natWrite(link).then(done, () => { port.push("post_copy", { text: link, url: link, copied: false }); done(); });
      else { port.push("post_copy", { text: link, url: link, copied: false }); done(); }
      return;
    }
    port.push(id, { url: M.youtubeLink(location.href) || location.href, text: "", hasVideo: !!v });
    confirmRow(b, DONE[id] || "Opening in Lens", () => closeMenu(false));
  }
  // A press anywhere else closes the list (the orb's own press toggles it).
  D.addEventListener("pointerdown", (e) => {
    if (!menu || menu.closing) return;
    const path = e.composedPath ? e.composedPath() : [];
    if (path.includes(menu.host) || (yt && path.includes(yt.host))) return;
    closeMenu(false);
  }, { capture: true, passive: true });
  function ytRender() {
    const s = settings();
    const p = s.on && M.siteFor(location.hostname, location.pathname) === "youtube" ? findPlayer() : null;
    if (p !== player) {
      if (player) {
        player.removeEventListener("pointerenter", onEnter);
        player.removeEventListener("pointerleave", onLeave);
      }
      if (classWatch) classWatch.disconnect();
      if (menu) { menu.host.remove(); menu = null; }
      player = p;
      hoverPlayer = false;
      if (player) {
        player.addEventListener("pointerenter", onEnter);
        player.addEventListener("pointerleave", onLeave);
        if (classWatch) classWatch.observe(player, { attributes: true, attributeFilter: ["class"] });
      }
    }
    if (!player) {
      if (yt && yt.host.isConnected) yt.host.remove();
      if (menu) { menu.host.remove(); menu = null; }
      return;
    }
    if (!yt) yt = makeOrb();
    placeOrb();
  }
  const onEnter = () => { hoverPlayer = true; schedule(); };
  const onLeave = () => { hoverPlayer = false; schedule(); };
  /** What the checks read: where the orb is, whether it shows, and the list's rows when open. */
  function ytStatus() {
    if (!yt || !yt.host.isConnected) return null;
    const r = yt.host.getBoundingClientRect();
    const shown = yt.inRow ? r.width > 0 : yt.btn.classList.contains("on");
    const rows = menu && !menu.closing ? [...menu.plate.querySelectorAll("button")].map((b) => {
      const q = b.getBoundingClientRect();
      return { id: b.dataset.id, label: b.querySelector(".l").firstChild.textContent, x: q.left + q.width / 2, y: q.top + q.height / 2 };
    }) : [];
    return { shown, inControls: yt.inRow, orb: { x: r.left + r.width / 2, y: r.top + r.height / 2 }, open: rows.length > 0, rows };
  }

  // ---- X and Reddit: one bar that moves to the post under the pointer ------------------------
  const POST_SEL = postSite === "x" ? 'article[data-testid="tweet"]' : postSite === "reddit" ? "shreddit-post" : "";
  let pb = null;
  let post = null;
  let hideTimer = 0;
  const postInfo = (el) => {
    if (postSite === "x") {
      const textEl = el.querySelector('[data-testid="tweetText"]');
      const time = el.querySelector('a[href*="/status/"] time');
      const a = time ? time.closest("a") : el.querySelector('a[href*="/status/"]');
      const v = el.querySelector('[data-testid="videoPlayer"], [data-testid="videoComponent"], video');
      return { text: textEl ? textEl.innerText : "", url: M.postLink(a ? a.getAttribute("href") : location.href, location.href), video: v };
    }
    const title = el.getAttribute("post-title") || "";
    const body = el.querySelector('[slot="text-body"]');
    const v = el.querySelector("shreddit-player, shreddit-player-2, video");
    return {
      text: [title, body ? body.innerText : ""].filter(Boolean).join("\n\n"),
      url: M.postLink(el.getAttribute("permalink") || location.href, location.href),
      video: v || (el.getAttribute("post-type") === "video" ? el : null),
    };
  };
  /** The <video> inside a post: in the page, or in a player's open shadow root (Reddit's). */
  function videoIn(el) {
    if (!el) return null;
    if (el.tagName === "VIDEO") return el;
    const v = el.querySelector("video");
    if (v) return v;
    for (const h of el.querySelectorAll("shreddit-player, shreddit-player-2, [data-testid='videoPlayer']")) {
      const r = h.shadowRoot;
      const w = r && r.querySelector("video");
      if (w) return w;
    }
    return el.shadowRoot ? el.shadowRoot.querySelector("video") : null;
  }
  /** Picture in picture from a press inside the page (a real click, so the page's rule is met). */
  function popOut(v, bar, b) {
    if (!v || !v.requestPictureInPicture || v.disablePictureInPicture) return bar.flash(b, "Press play first");
    if (D.pictureInPictureElement === v) return void D.exitPictureInPicture().catch(() => {});
    v.requestPictureInPicture().catch(() => bar.flash(b, "This video can't pop out"));
  }
  function postPick(id, b) {
    if (!post) return;
    if (id === "pip") return popOut(videoIn(post), pb, b);
    const info = postInfo(post);
    if (id === "post_copy") {
      const text = M.postCopyText(info.text, info.url);
      const done = (ok) => {
        pb.flash(b, "Copied");
        port.push("post_copy", { text, url: info.url, copied: ok });
      };
      if (natWrite) natWrite(text).then(() => done(true), () => done(false));
      else done(false);
      return;
    }
    port.push(id, { text: info.text, url: info.url, hasVideo: !!info.video });
    pb.flash(b, id === "media_download" ? "Downloading" : "Opening in Lens");
  }
  /** The left edge of the buttons already in the post's top-right corner (X's ⋯ and Grok). */
  function cornerOf(el, r) {
    let best = null;
    for (const b of el.querySelectorAll('button, [role="button"]')) {
      const q = b.getBoundingClientRect();
      if (q.width < 8 || q.top > r.top + 64 || q.left < r.right - 180 || q.bottom < r.top) continue;
      if (!best || q.left < best.left) best = { left: q.left, top: q.top, height: q.height };
    }
    return best;
  }
  function postRender() {
    if (!pb) return;
    const s = settings();
    if (!post || !post.isConnected || !s.on) return pb.visible(false);
    const r = post.getBoundingClientRect();
    if (r.bottom < 48 || r.top > innerHeight - 24) return pb.visible(false);
    const info = postInfo(post);
    const buttons = M.siteButtons(s, { site: postSite, hasVideo: !!info.video, encrypted: !!(info.video && info.video.mediaKeys), url: info.url, host: location.hostname });
    pb.draw(buttons);
    const vp = { width: D.documentElement.clientWidth || innerWidth, height: innerHeight };
    const pos = M.postBarPosition(r, cornerOf(post, r), buttons.length * 32 + 6, vp);
    pb.host.style.left = `${pos.left}px`;
    pb.host.style.top = `${pos.top}px`;
    pb.visible(true);
  }
  if (POST_SEL) {
    D.addEventListener("pointerover", (e) => {
      if (!settings().on) return;
      const t = e.target;
      if (pb && t === pb.host) return clearTimeout(hideTimer);
      const el = t && t.closest ? t.closest(POST_SEL) : null;
      if (el) {
        clearTimeout(hideTimer);
        if (!pb) {
          pb = makeBar("lens-site-bar", "all:initial;position:fixed;left:0;top:0;z-index:2147483645;", postPick, true);
        }
        if (!pb.host.isConnected) D.documentElement.appendChild(pb.host);
        if (el !== post) { post = el; schedule(); }
      } else if (post) {
        clearTimeout(hideTimer);
        hideTimer = setTimeout(() => { post = null; schedule(); }, 260);
      }
    }, { passive: true, capture: true });
    addEventListener("scroll", () => schedule(), { passive: true, capture: true });
    addEventListener("resize", () => schedule(), { passive: true });
  }

  // ---- Every other site: one key at the top right of the video under the pointer --------------
  // Like the post bar, it moves to whichever video the pointer is over and fades 260 ms after the
  // pointer leaves. Pages with no <video> pay one length check per pointer move, nothing more.
  const vids = anySite ? D.getElementsByTagName("video") : null;
  let gb = null;
  let gv = null;
  let gHide = 0;
  function videoAt(x, y) {
    let best = null;
    let area = 0;
    for (const v of vids) {
      if (v.disablePictureInPicture) continue;
      const r = v.getBoundingClientRect();
      if (r.width < 200 || r.height < 112 || x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
      if (r.width * r.height > area) { best = v; area = r.width * r.height; }
    }
    return best;
  }
  function anyRender() {
    if (!gb) return;
    if (!gv || !gv.isConnected || !settings().on || D.fullscreenElement) return gb.visible(false);
    const r = gv.getBoundingClientRect();
    if (r.bottom < 40 || r.top > innerHeight - 40) return gb.visible(false);
    gb.draw(M.siteButtons(settings(), { site: "page", hasVideo: true, url: location.href, host: location.hostname }));
    const vw = D.documentElement.clientWidth || innerWidth;
    gb.host.style.left = `${Math.round(Math.min(r.right, vw) - 36 - 10)}px`;
    gb.host.style.top = `${Math.round(Math.max(r.top, 0) + 10)}px`;
    gb.visible(true);
  }
  if (anySite) {
    D.addEventListener("pointermove", (e) => {
      if (!vids.length || !settings().on) return;
      if (gb && e.target === gb.host) return clearTimeout(gHide);
      const v = videoAt(e.clientX, e.clientY);
      if (v) {
        clearTimeout(gHide);
        if (!gb) gb = makeBar("lens-site-bar", "all:initial;position:fixed;left:0;top:0;z-index:2147483645;", (id, b) => { if (id === "pip") popOut(gv, gb, b); }, true);
        if (!gb.host.isConnected) D.documentElement.appendChild(gb.host);
        if (v !== gv) { gv = v; schedule(); }
      } else if (gv) {
        clearTimeout(gHide);
        gHide = setTimeout(() => { gv = null; schedule(); }, 260);
      }
    }, { passive: true, capture: true });
    addEventListener("scroll", () => { if (gv) schedule(); }, { passive: true, capture: true });
  }

  // ---- One render per frame at most, nothing while the tab is hidden ---------------------------
  let queued = false;
  function render() {
    queued = false;
    try {
      if (site0) ytRender();
      if (POST_SEL) postRender();
      if (anySite) anyRender();
    } catch (_) {
      /* a site changed shape: the bar just doesn't show */
    }
  }
  function schedule() {
    if (queued || D.hidden) return;
    queued = true;
    raf(render);
  }
  // YouTube builds its player late and swaps pages without loading: watch the tree for it.
  const tree = site0 && MO ? new MO(schedule) : null;
  const watch = () => {
    if (!tree) return;
    if (D.hidden) return tree.disconnect();
    if (D.documentElement) tree.observe(D.documentElement, { childList: true, subtree: true });
    schedule();
  };
  D.addEventListener("visibilitychange", watch);
  if (site0) {
    D.addEventListener("yt-navigate-finish", schedule);
    addEventListener("popstate", schedule);
    if (D.documentElement) watch();
    else D.addEventListener("DOMContentLoaded", watch, { once: true });
  }
  port.listen(schedule);
  port.status(() => ({
    loaded: true,
    site: M.siteFor(location.hostname, location.pathname),
    youtube: ytStatus(),
    post: pb && pb.bar.classList.contains("on") ? { buttons: pb.rects() } : null,
    video: gb && gb.bar.classList.contains("on") ? { buttons: gb.rects() } : null,
  }));
})();
