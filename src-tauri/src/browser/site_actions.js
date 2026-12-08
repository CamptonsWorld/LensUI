// Lens Browser site buttons: a small bar at the bottom right of YouTube's player (Save transcript,
// Download video, Summarise, Picture in picture), on hover at the top right of a post on X or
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

  const ICON = {
    text: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 13h3M14 13h3M7 16h10"/>',
    download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    lines: '<path d="M4 6h16M4 12h12M4 18h8"/>',
    pip: '<rect x="3" y="5" width="18" height="14" rx="2"/><rect x="12" y="12" width="6" height="4" rx="1"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
    check: '<path d="M5 12l5 5 9-10"/>',
  };
  const svg = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[n] || ""}</svg>`;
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

  /** A closed-shadow bar: { host, bar, draw(buttons), flash(id) }. `onPick(id, button)` on click. */
  function makeBar(tag, hostCss, onPick, tipBelow) {
    const host = D.createElement(tag);
    host.style.cssText = hostCss;
    const root = natAttach.call(host, { mode: "closed" });
    // Built node by node (the page agent's port.fill): YouTube refuses a string given to innerHTML.
    port.fill(root, `<style>${CSS}</style><div class="bar" role="toolbar" aria-label="Lens"></div><div class="tip${tipBelow ? " below" : ""}" aria-hidden="true"></div>`);
    const bar = root.querySelector(".bar");
    const tip = root.querySelector(".tip");
    let key = "";
    const showTip = (b) => {
      if (!b) return tip.classList.remove("on");
      tip.textContent = b.dataset.tip;
      tip.classList.add("on");
      const w = tip.offsetWidth;
      tip.style.left = `${Math.round(b.offsetLeft + b.offsetWidth / 2 - w / 2)}px`;
    };
    // Keep every press inside the bar: YouTube would toggle play, X would open the post.
    for (const t of ["click", "dblclick", "mousedown", "mouseup", "pointerdown", "pointerup", "keydown", "keyup", "contextmenu", "wheel"]) {
      root.addEventListener(t, (e) => {
        e.stopPropagation();
        if (t === "click") {
          const b = e.target.closest && e.target.closest("button");
          if (b) onPick(b.dataset.id, b);
        }
      });
    }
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
        port.fill(bar, buttons.map((b) => `<button type="button" data-id="${b.id}" data-tip="${b.label}" aria-label="${b.label}">${svg(b.icon)}</button>`).join(""));
      },
      flash(b, label) {
        const icon = [...b.childNodes];
        const was = b.dataset.tip;
        port.fill(b, svg("check"));
        b.dataset.tip = label;
        showTip(b);
        setTimeout(() => { b.replaceChildren(...icon); b.dataset.tip = was; showTip(null); }, 1400);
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

  // ---- YouTube: a bar inside the player, above its controls, fading with them ----------------
  let yt = null;
  let player = null;
  let hoverPlayer = false;
  const classWatch = MO ? new MO(() => schedule()) : null;
  function findPlayer() {
    if (location.pathname.startsWith("/shorts/")) {
      return D.querySelector("ytd-reel-video-renderer[is-active] .html5-video-player") || D.querySelector("#shorts-player");
    }
    return D.getElementById("movie_player");
  }
  function ytVideo() {
    return player && player.querySelector("video");
  }
  function ytPick(id, b) {
    const v = ytVideo();
    if (id === "pip") {
      if (v && v.requestPictureInPicture) v.requestPictureInPicture().catch(() => {});
      return;
    }
    port.push(id, { url: M.youtubeLink(location.href) || location.href, text: "", hasVideo: !!v });
    yt.flash(b, id === "yt_transcript_download" ? "Saving to Downloads" : id === "media_download" ? "Downloading" : "Opening in Lens");
  }
  function ytRender() {
    const s = settings();
    const p = s.on && M.siteFor(location.hostname, location.pathname) === "youtube" ? findPlayer() : null;
    if (p !== player) {
      if (player) {
        player.removeEventListener("pointerenter", onEnter);
        player.removeEventListener("pointerleave", onLeave);
      }
      if (classWatch) classWatch.disconnect();
      player = p;
      hoverPlayer = false;
      if (player) {
        player.addEventListener("pointerenter", onEnter);
        player.addEventListener("pointerleave", onLeave);
        if (classWatch) classWatch.observe(player, { attributes: true, attributeFilter: ["class"] });
      }
    }
    if (!player) {
      if (yt) yt.visible(false);
      return;
    }
    if (!yt) yt = makeBar("lens-site-bar", "all:initial;position:absolute;right:12px;bottom:60px;z-index:61;", ytPick, false);
    if (yt.host.parentNode !== player) player.appendChild(yt.host);
    const v = ytVideo();
    yt.draw(M.siteButtons(s, { site: "youtube", hasVideo: !!v, encrypted: !!(v && v.mediaKeys), url: location.href, host: location.hostname }));
    // Fades with the player's own controls; YouTube marks them hidden with ytp-autohide.
    yt.visible(hoverPlayer || !player.classList.contains("ytp-autohide"));
  }
  const onEnter = () => { hoverPlayer = true; schedule(); };
  const onLeave = () => { hoverPlayer = false; schedule(); };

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
    youtube: yt && yt.host.isConnected ? { shown: yt.bar.classList.contains("on"), buttons: yt.rects() } : null,
    post: pb && pb.bar.classList.contains("on") ? { buttons: pb.rects() } : null,
    video: gb && gb.bar.classList.contains("on") ? { buttons: gb.rects() } : null,
  }));
})();
