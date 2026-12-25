// Lens Browser's right-click menu: which rows fit what was clicked (docs/plans/context-menu.md).
//
// One menu, two parts: the standard rows every browser has (Back, Copy, Open link in new tab,
// Save image as...), then the Lens section (headed by the Lens mark) with the Lens rows that fit.
// The menu is about the thing under the pointer: a link, an image, selected text, a text field, a
// video, or, when there is nothing else, the page.
//
// This file is the pure part (no DOM): `read(facts)` turns what the page agent measured into a
// context, `build(ctx, flags)` returns the rows. The page agent (page_agent.js) draws them and runs
// the ones a page can run itself; the rest go to Lens (src/browser/pageMenu.ts).
// Classic script (no imports/exports), ASCII only (use \u escapes): attaches a frozen
// globalThis.LensPageMenu. Also loaded by bun tests (src/__tests__/pageMenu.test.ts).
(function (root) {
  "use strict";
  if (root.LensPageMenu) return;

  // The rows are the same whatever a page has changed about arrays and objects: lists grow with
  // `put` and are walked by index, and a row is frozen and inherits nothing.
  const define = Object.defineProperty;
  const freeze = Object.freeze;
  const put = (list, ...items) => {
    for (let i = 0; i < items.length; i++) define(list, list.length, { __proto__: null, value: items[i], writable: true, enumerable: true, configurable: true });
  };

  const ELLIPSIS = "\u2026";
  const clip = (s, n) => {
    const t = String(s || "").replace(/\s+/g, " ").trim();
    if (t.length <= n) return t;
    // Cut at a word when one ends in the second half, so a label never ends mid-word.
    const cut = t.slice(0, n - 1);
    const sp = cut.lastIndexOf(" ");
    return (sp > n / 2 ? cut.slice(0, sp) : cut).trimEnd() + ELLIPSIS;
  };
  const isWeb = (u) => /^https?:\/\//i.test(String(u || ""));

  /**
   * facts: { selection, link: {url, text}|null, image: {src, alt}|null, video: {paused, muted, loop}|null,
   *          field: {password, readOnly, hasSelection, canUndo, canRedo}|null, canBack, canForward,
   *          isYouTube, url, title }
   */
  function read(f) {
    const facts = f || {};
    const field = facts.field || null;
    const selection = field && field.password ? "" : String(facts.selection || "").trim();
    const link = facts.link && facts.link.url && !/^javascript:/i.test(facts.link.url) ? { url: String(facts.link.url), text: String(facts.link.text || "") } : null;
    const image = facts.image && facts.image.src ? { src: String(facts.image.src), alt: String(facts.image.alt || "") } : null;
    const video = facts.video ? { paused: !!facts.video.paused, muted: !!facts.video.muted, loop: !!facts.video.loop } : null;
    const kinds = [];
    if (field) put(kinds, "field");
    else if (selection) put(kinds, "selection");
    if (image) put(kinds, "image");
    if (video && !field) put(kinds, "video");
    if (link && !field) put(kinds, "link");
    if (!kinds.length) put(kinds, "page");
    return {
      kinds,
      selection,
      link,
      image,
      video,
      field: field
        ? {
            password: !!field.password,
            readOnly: !!field.readOnly,
            hasSelection: !!field.hasSelection && !field.password,
            canUndo: field.canUndo !== false,
            canRedo: field.canRedo !== false,
            // Lens Browser's address bar: "go" when the clipboard holds an address, "search" for other text.
            pasteGo: field.pasteGo === "go" || field.pasteGo === "search" ? field.pasteGo : null,
          }
        : null,
      canBack: !!facts.canBack,
      canForward: !!facts.canForward,
      isYouTube: !!facts.isYouTube,
      url: String(facts.url || ""),
      title: String(facts.title || ""),
    };
  }

  // A row: { id, label, icon, kbd?, disabled?, run: "page" | "lens" }. "page" rows run in the tab;
  // "lens" rows go to Lens through the event queue.
  const row = (id, label, icon, run, extra) => freeze({ __proto__: null, id, label, icon, run, ...extra });

  /** flags: { ai (AI helper on), transcripts (video transcripts on), lens (Lens section on) } */
  function build(ctx, flags) {
    const fl = flags || {};
    const ai = fl.ai !== false;
    const transcripts = fl.transcripts !== false;
    const lensOn = fl.lens !== false;
    const groups = [];
    const lens = [];
    const has = (k) => {
      for (let i = 0; i < ctx.kinds.length; i++) if (ctx.kinds[i] === k) return true;
      return false;
    };

    if (has("field")) {
      const fd = ctx.field;
      const ro = fd.readOnly;
      const g1 = [];
      if (!ro) put(g1, row("undo", "Undo", "undo", "page", { kbd: "Ctrl+Z", disabled: !fd.canUndo }), row("redo", "Redo", "redo", "page", { kbd: "Ctrl+Y", disabled: !fd.canRedo }));
      const g2 = [];
      if (!ro && !fd.password) put(g2, row("cut", "Cut", "scissors", "page", { kbd: "Ctrl+X", disabled: !fd.hasSelection }));
      if (!fd.password) put(g2, row("copy", "Copy", "copy", "page", { kbd: "Ctrl+C", disabled: !fd.hasSelection }));
      if (!ro) put(g2, row("paste", "Paste", "clipboard", "lens", { kbd: "Ctrl+V" }));
      if (!ro && !fd.password && fd.pasteGo) put(g2, row("paste_go", fd.pasteGo === "go" ? "Paste and go" : "Paste and search", "clipboard", "lens", { kbd: "Ctrl+Shift+V" }));
      put(g2, row("select_all", "Select all", "select", "page", { kbd: "Ctrl+A" }));
      if (g1.length) put(groups, g1);
      put(groups, g2);
      if (ai && fd.hasSelection && !fd.password) {
        if (!ro) put(lens, row("rewrite", "Rewrite", "pen", "lens"));
        put(lens, row("translate", "Translate", "languages", "lens"), row("explain", "Explain simply", "book", "lens"));
      }
    }

    if (has("selection")) {
      // "Copy link to highlight": a link that opens this page at these words, marked (text fragments).
      const g = [row("copy", "Copy", "copy", "page", { kbd: "Ctrl+C" })];
      if (isWeb(ctx.url)) put(g, row("copy_link_highlight", "Copy link to highlight", "highlight", "page"));
      put(g, row("search_web", "Search the web for \u201c" + clip(ctx.selection, 20) + "\u201d", "search", "lens"));
      put(groups, g);
      if (ai) put(lens, row("ask", "Ask about this", "message", "lens"), row("explain", "Explain simply", "book", "lens"), row("translate", "Translate", "languages", "lens"), row("summarise", "Summarise", "sparkles", "lens"));
      put(lens, row("shelf_add", "Add to Shelf", "shelf", "lens"), row("copy_markdown", "Copy as Markdown", "file-text", "lens"));
    }

    if (has("image")) {
      const web = isWeb(ctx.image.src);
      const g = [];
      if (web) put(g, row("open_image_tab", "Open image in new tab", "external", "lens"), row("save_image", "Save image as" + ELLIPSIS, "download", "lens"));
      put(g, row("copy_image", "Copy image", "image", "lens"));
      if (web) put(g, row("copy_image_url", "Copy image address", "link", "page"));
      put(groups, g);
      if (web && !has("field")) put(lens, row("shelf_image", "Add image to Shelf", "shelf", "lens"));
    }

    if (has("video")) {
      const v = ctx.video;
      put(groups, [
        row("video_play", v.paused ? "Play" : "Pause", v.paused ? "play" : "pause", "page"),
        row("video_mute", v.muted ? "Unmute" : "Mute", v.muted ? "volume" : "mute", "page"),
        row("video_loop", v.loop ? "Stop looping" : "Loop", "repeat", "page"),
        row("pip", "Picture in picture", "pip", "page"),
      ]);
      if (ai && transcripts) put(lens, row("transcribe", "Transcribe video", "captions", "lens"));
      if (transcripts && ctx.isYouTube) put(lens, row("yt_transcript", "YouTube transcript", "captions", "lens"));
    }

    if (has("link")) {
      const web = isWeb(ctx.link.url);
      const g = [];
      if (web) put(g, row("open_link_tab", "Open link in new tab", "external", "lens"), row("open_link_split", "Open link in split view", "split", "lens"));
      put(g, row("copy_link", "Copy link address", "link", "page"));
      if (web) put(g, row("save_link", "Save link as" + ELLIPSIS, "download", "lens"));
      put(groups, g);
      if (web) {
        put(lens, row("glance", "Peek at link", "eye", "lens"));
        if (!has("selection") && !has("image")) put(lens, row("shelf_link", "Add link to Shelf", "shelf", "lens"));
      }
    }

    if (has("page")) {
      put(groups, [
        row("back", "Back", "arrow-left", "lens", { kbd: "Alt+\u2190", disabled: !ctx.canBack }),
        row("forward", "Forward", "arrow-right", "lens", { kbd: "Alt+\u2192", disabled: !ctx.canForward }),
        row("reload", "Reload", "reload", "lens", { kbd: "Ctrl+R" }),
      ]);
      const g = [
        row("find", "Find on page" + ELLIPSIS, "search", "lens", { kbd: "Ctrl+F" }),
        row("print", "Print" + ELLIPSIS, "printer", "page", { kbd: "Ctrl+P" }),
        row("copy_page_link", "Copy page link", "link", "page"),
      ];
      if (isWeb(ctx.url)) put(g, row("qr_code", "QR code for this page", "qr", "lens"));
      put(groups, g);
      if (ai) put(lens, row("ask", "Ask about this page", "message", "lens"), row("summarise", "Summarise page", "sparkles", "lens"), row("translate", "Translate page", "languages", "lens"), row("extract", "Extract" + ELLIPSIS, "table", "lens"));
      put(lens, row("shelf_add", "Add page to Shelf", "shelf", "lens"), row("copy_markdown", "Copy as Markdown", "file-text", "lens"));
      if (ai) put(lens, row("context_add", "Copy into context", "pin", "lens"));
    }

    // One row per id: the first wins (an image in a link keeps the image's rows first).
    const seen = { __proto__: null };
    const once = (list) => {
      const kept = [];
      for (let i = 0; i < list.length; i++) {
        if (seen[list[i].id]) continue;
        seen[list[i].id] = true;
        put(kept, list[i]);
      }
      return kept;
    };
    const out = [];
    for (let i = 0; i < groups.length; i++) {
      const g = once(groups[i]);
      if (g.length) put(out, g);
    }
    const lensRows = lensOn && !(ctx.field && ctx.field.password) ? once(lens) : [];
    return { title: TITLES[ctx.kinds[0]] || "Page", groups: out, lens: lensRows };
  }

  const TITLES = { field: "Text field", selection: "Selection", image: "Image", video: "Video", link: "Link", page: "Page" };

  // ---- Copy link to highlight (https://wicg.github.io/scroll-to-text-fragment/) ----
  // #:~:text=[prefix-,]start[,end][,-suffix]. Chromium (so WebView2), Edge, Firefox 131+ and Safari
  // open such a link scrolled to the words, with them marked. The words are matched
  // case-insensitively over the page's rendered text, so the link names just enough context to
  // hit the one passage that was selected: a prefix and suffix when the words appear more than
  // once, and start and end words instead of the whole passage when it's long.
  const squash = (s) => String(s || "").replace(/\s+/g, " ").trim();
  // encodeURIComponent leaves "-" alone, but it's part of the syntax here; so are "," and "&".
  const encFrag = (s) => encodeURIComponent(s).replace(/-/g, "%2D").replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
  const occurrences = (hay, needle) => {
    if (!needle) return 0;
    let n = 0;
    for (let at = hay.indexOf(needle); at >= 0; at = hay.indexOf(needle, at + 1)) n++;
    return n;
  };
  const LONG_CHARS = 80;
  const EDGE_WORDS = 3;
  const MAX_CONTEXT_WORDS = 5;

  /**
   * o: { url, text (the selection), before (text just before it, in the same block), after (just
   *      after it), page (the page's whole visible text, for the uniqueness check) }.
   * Returns { url, directive } or null when there's nothing to link to.
   */
  function textFragment(o) {
    const opts = o || {};
    const sel = squash(opts.text);
    const url = String(opts.url || "");
    if (!sel || !isWeb(url)) return null;
    const page = squash(opts.page || sel).toLowerCase();
    const words = sel.split(" ");
    let start = sel;
    let end = "";
    if (sel.length > LONG_CHARS && words.length > EDGE_WORDS * 2) {
      start = words.slice(0, EDGE_WORDS).join(" ");
      // The end words must not turn up earlier in the passage, or the match would stop there.
      const lower = sel.toLowerCase();
      for (let n = EDGE_WORDS; n <= Math.min(words.length - EDGE_WORDS, 8); n++) {
        end = words.slice(-n).join(" ");
        if (lower.indexOf(end.toLowerCase()) === lower.length - end.length) break;
      }
    }
    const bw = squash(opts.before).split(" ").filter(Boolean);
    const aw = squash(opts.after).split(" ").filter(Boolean);
    let p = 0;
    let q = 0;
    const prefix = () => bw.slice(bw.length - p).join(" ");
    const suffix = () => aw.slice(0, q).join(" ");
    // How many places on the page the link would fit: prefix, start words, suffix (with the
    // range in between when there are end words; only the start can make it ambiguous then).
    const hits = () => {
      const head = (p ? prefix() + " " : "") + start.toLowerCase();
      if (end) return occurrences(page, head.toLowerCase());
      return occurrences(page, ((p ? prefix() + " " : "") + sel + (q ? " " + suffix() : "")).toLowerCase());
    };
    // Add a word of context at a time, before then after, until the words are unique.
    while (hits() > 1 && (p < Math.min(bw.length, MAX_CONTEXT_WORDS) || q < Math.min(aw.length, MAX_CONTEXT_WORDS))) {
      if (p <= q && p < Math.min(bw.length, MAX_CONTEXT_WORDS)) p++;
      else if (q < Math.min(aw.length, MAX_CONTEXT_WORDS)) q++;
      else p++;
    }
    // A long passage that is still ambiguous gets its suffix after the end words too.
    if (end && hits() > 1 && aw.length) q = Math.min(aw.length, MAX_CONTEXT_WORDS);
    const parts = [];
    parts.push((p ? encFrag(prefix()) + "-," : "") + encFrag(start));
    if (end) parts.push(encFrag(end));
    let directive = "text=" + parts.join(",");
    if (q) directive += ",-" + encFrag(suffix());
    // Keep the page's own #anchor, drop any old directive, then add ours.
    const hashAt = url.indexOf("#");
    const base = hashAt >= 0 ? url.slice(0, hashAt) : url;
    const hash = hashAt >= 0 ? url.slice(hashAt + 1).split(":~:")[0] : "";
    return { url: base + "#" + hash + ":~:" + directive, directive };
  }

  root.LensPageMenu = Object.freeze({ read, build, clip, textFragment });
})(typeof globalThis !== "undefined" ? globalThis : this);
