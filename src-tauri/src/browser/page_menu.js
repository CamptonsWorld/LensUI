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
    if (field) kinds.push("field");
    else if (selection) kinds.push("selection");
    if (image) kinds.push("image");
    if (video && !field) kinds.push("video");
    if (link && !field) kinds.push("link");
    if (!kinds.length) kinds.push("page");
    return {
      kinds,
      selection,
      link,
      image,
      video,
      field: field ? { password: !!field.password, readOnly: !!field.readOnly, hasSelection: !!field.hasSelection && !field.password, canUndo: field.canUndo !== false, canRedo: field.canRedo !== false } : null,
      canBack: !!facts.canBack,
      canForward: !!facts.canForward,
      isYouTube: !!facts.isYouTube,
      url: String(facts.url || ""),
      title: String(facts.title || ""),
    };
  }

  // A row: { id, label, icon, kbd?, disabled?, run: "page" | "lens" }. "page" rows run in the tab;
  // "lens" rows go to Lens through the event queue.
  const row = (id, label, icon, run, extra) => Object.assign({ id, label, icon, run }, extra || {});

  /** flags: { ai (AI helper on), transcripts (video transcripts on), lens (Lens section on) } */
  function build(ctx, flags) {
    const fl = flags || {};
    const ai = fl.ai !== false;
    const transcripts = fl.transcripts !== false;
    const lensOn = fl.lens !== false;
    const groups = [];
    const lens = [];
    const has = (k) => ctx.kinds.indexOf(k) >= 0;

    if (has("field")) {
      const fd = ctx.field;
      const ro = fd.readOnly;
      const g1 = [];
      if (!ro) g1.push(row("undo", "Undo", "undo", "page", { kbd: "Ctrl+Z", disabled: !fd.canUndo }), row("redo", "Redo", "redo", "page", { kbd: "Ctrl+Y", disabled: !fd.canRedo }));
      const g2 = [];
      if (!ro && !fd.password) g2.push(row("cut", "Cut", "scissors", "page", { kbd: "Ctrl+X", disabled: !fd.hasSelection }));
      if (!fd.password) g2.push(row("copy", "Copy", "copy", "page", { kbd: "Ctrl+C", disabled: !fd.hasSelection }));
      if (!ro) g2.push(row("paste", "Paste", "clipboard", "lens", { kbd: "Ctrl+V" }));
      g2.push(row("select_all", "Select all", "select", "page", { kbd: "Ctrl+A" }));
      if (g1.length) groups.push(g1);
      groups.push(g2);
      if (ai && fd.hasSelection && !fd.password) {
        if (!ro) lens.push(row("rewrite", "Rewrite", "pen", "lens"));
        lens.push(row("translate", "Translate", "languages", "lens"), row("explain", "Explain simply", "book", "lens"));
      }
    }

    if (has("selection")) {
      groups.push([
        row("copy", "Copy", "copy", "page", { kbd: "Ctrl+C" }),
        row("search_web", "Search the web for \u201c" + clip(ctx.selection, 20) + "\u201d", "search", "lens"),
      ]);
      if (ai) lens.push(row("ask", "Ask about this", "message", "lens"), row("explain", "Explain simply", "book", "lens"), row("translate", "Translate", "languages", "lens"), row("summarise", "Summarise", "sparkles", "lens"));
      lens.push(row("shelf_add", "Add to Shelf", "shelf", "lens"), row("copy_markdown", "Copy as Markdown", "file-text", "lens"));
    }

    if (has("image")) {
      const web = isWeb(ctx.image.src);
      const g = [];
      if (web) g.push(row("open_image_tab", "Open image in new tab", "external", "lens"), row("save_image", "Save image as" + ELLIPSIS, "download", "lens"));
      g.push(row("copy_image", "Copy image", "image", "lens"));
      if (web) g.push(row("copy_image_url", "Copy image address", "link", "page"));
      groups.push(g);
      if (web && !has("field")) lens.push(row("shelf_image", "Add image to Shelf", "shelf", "lens"));
    }

    if (has("video")) {
      const v = ctx.video;
      groups.push([
        row("video_play", v.paused ? "Play" : "Pause", v.paused ? "play" : "pause", "page"),
        row("video_mute", v.muted ? "Unmute" : "Mute", v.muted ? "volume" : "mute", "page"),
        row("video_loop", v.loop ? "Stop looping" : "Loop", "repeat", "page"),
        row("pip", "Picture in picture", "pip", "page"),
      ]);
      if (ai && transcripts) lens.push(row("transcribe", "Transcribe video", "captions", "lens"));
      if (transcripts && ctx.isYouTube) lens.push(row("yt_transcript", "YouTube transcript", "captions", "lens"));
    }

    if (has("link")) {
      const web = isWeb(ctx.link.url);
      const g = [];
      if (web) g.push(row("open_link_tab", "Open link in new tab", "external", "lens"));
      g.push(row("copy_link", "Copy link address", "link", "page"));
      if (web) g.push(row("save_link", "Save link as" + ELLIPSIS, "download", "lens"));
      groups.push(g);
      if (web) {
        lens.push(row("glance", "Peek at link", "eye", "lens"));
        if (!has("selection") && !has("image")) lens.push(row("shelf_link", "Add link to Shelf", "shelf", "lens"));
      }
    }

    if (has("page")) {
      groups.push([
        row("back", "Back", "arrow-left", "lens", { kbd: "Alt+\u2190", disabled: !ctx.canBack }),
        row("forward", "Forward", "arrow-right", "lens", { kbd: "Alt+\u2192", disabled: !ctx.canForward }),
        row("reload", "Reload", "reload", "lens", { kbd: "Ctrl+R" }),
      ]);
      groups.push([
        row("find", "Find on page" + ELLIPSIS, "search", "lens", { kbd: "Ctrl+F" }),
        row("print", "Print" + ELLIPSIS, "printer", "page", { kbd: "Ctrl+P" }),
        row("copy_page_link", "Copy page link", "link", "page"),
      ]);
      if (ai) lens.push(row("ask", "Ask about this page", "message", "lens"), row("summarise", "Summarise page", "sparkles", "lens"), row("translate", "Translate page", "languages", "lens"), row("extract", "Extract" + ELLIPSIS, "table", "lens"));
      lens.push(row("shelf_add", "Add page to Shelf", "shelf", "lens"), row("copy_markdown", "Copy as Markdown", "file-text", "lens"));
      if (ai) lens.push(row("context_add", "Copy into context", "pin", "lens"));
    }

    // One row per id: the first wins (an image in a link keeps the image's rows first).
    const seen = {};
    const once = (r) => (seen[r.id] ? false : (seen[r.id] = true));
    const out = groups.map((g) => g.filter(once)).filter((g) => g.length);
    const lensRows = lensOn && !(ctx.field && ctx.field.password) ? lens.filter(once) : [];
    return { title: TITLES[ctx.kinds[0]] || "Page", groups: out, lens: lensRows };
  }

  const TITLES = { field: "Text field", selection: "Selection", image: "Image", video: "Video", link: "Link", page: "Page" };

  root.LensPageMenu = Object.freeze({ read, build, clip });
})(typeof globalThis !== "undefined" ? globalThis : this);
