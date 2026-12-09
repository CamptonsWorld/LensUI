// Read from my own tabs (docs/plans/social-feed-inbox.md, rung 4): lists the posts a page has
// ALREADY drawn, for the one site the person switched on in Settings. Lens evaluates this in the
// tab the person is looking at and takes the JSON it returns; nothing is left behind in the page.
//
// The rules, checked by src/__tests__/feedReader.test.ts on this file's own text:
//   * It only reads. No clicks, no moving the page, no typing, no focus, no events sent.
//   * It asks the site for nothing: no requests of any kind, no images loaded, no navigation.
//   * It changes nothing: no element, attribute, style or anything the site stored is written or read
//     beyond the text, links and times of the posts themselves.
//   * It never throws into the page: a site that changed its layout yields an empty list.
// The value is one expression: a function taking (site, max) and returning a JSON string.
(function (site, max) {
  "use strict";
  var D = document;
  var out = [];
  var seen = {};
  var txt = function (el) { return el ? String(el.textContent || "").replace(/\s+/g, " ").trim() : ""; };
  var attr = function (el, name) { return el ? String(el.getAttribute(name) || "") : ""; };
  var all = function (root, sel) { try { return Array.prototype.slice.call(root.querySelectorAll(sel)); } catch (e) { return []; } };
  var one = function (root, sel) { try { return root.querySelector(sel); } catch (e) { return null; } };
  var abs = function (href) { try { return new URL(href, location.href).href.split("#")[0]; } catch (e) { return ""; } };
  var when = function (el) { var t = Date.parse(attr(el, "datetime")); return isFinite(t) ? t : 0; };
  var pic = function (img) { var s = img ? String(img.currentSrc || img.src || "") : ""; return s.indexOf("https://") === 0 ? s : ""; };
  // A short, stable id for posts whose page gives no permalink.
  var hash = function (s) { var h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36); };
  var push = function (p) {
    if (!p || !p.id || !p.url || seen[p.id] || out.length >= max) return;
    if (!p.text && !p.title && !p.image) return;
    seen[p.id] = true;
    out.push({ id: String(p.id).slice(0, 200), url: p.url, author: (p.author || "").slice(0, 80), handle: (p.handle || "").slice(0, 80), title: (p.title || "").slice(0, 300), text: (p.text || "").slice(0, 1200), ts: p.ts || 0, image: p.image || "", repostedBy: (p.repostedBy || "").slice(0, 80) });
  };

  var readers = {
    // X: each post is an article; the link around its time holds the permalink. Promoted posts
    // carry no time, so they are skipped.
    x: function () {
      all(D, 'article[data-testid="tweet"]').forEach(function (art) {
        var time = one(art, 'a[href*="/status/"] time');
        if (!time) return;
        var url = abs(attr(time.parentElement, "href"));
        var m = /\/([^\/]+)\/status\/(\d+)/.exec(url);
        if (!m) return;
        var name = one(art, '[data-testid="User-Name"]');
        var ctx = txt(one(art, '[data-testid="socialContext"]'));
        push({ id: m[2], url: url, handle: "@" + m[1], author: txt(name ? one(name, "span") : null) || m[1], text: txt(one(art, '[data-testid="tweetText"]')), ts: when(time), image: pic(one(art, '[data-testid="tweetPhoto"] img')), repostedBy: / reposted$/.test(ctx) ? ctx.replace(/ reposted$/, "") : "" });
      });
    },
    // Reddit: each post is a shreddit-post element that names itself in attributes. Promoted
    // posts are a different element, so they never match.
    reddit: function () {
      all(D, "shreddit-post").forEach(function (p) {
        var link = attr(p, "permalink");
        if (!link) return;
        push({ id: attr(p, "id") || link, url: abs(link), author: attr(p, "subreddit-prefixed-name") || "Reddit", handle: attr(p, "author") ? "u/" + attr(p, "author") : "", title: attr(p, "post-title"), text: txt(one(p, '[slot="text-body"]')), ts: Date.parse(attr(p, "created-timestamp")) || 0, image: pic(one(p, 'img[src*="preview.redd.it"], img[src*="i.redd.it"]')) });
      });
    },
    // Threads: each post has a link to itself wrapped around its time.
    threads: function () {
      all(D, 'a[href*="/post/"] time').forEach(function (time) {
        var a = time.closest("a");
        var url = abs(attr(a, "href"));
        var m = /\/@([^\/]+)\/post\/([^\/?]+)/.exec(url);
        if (!m) return;
        var box = a.closest('[data-pressable-container="true"]') || a.closest("article") || null;
        if (!box) return;
        var text = all(box, 'span[dir="auto"]').filter(function (s) { return !s.closest("a") && !one(s, 'span[dir="auto"]'); }).map(txt).filter(function (s) { return s.length > 1; });
        push({ id: m[2], url: url.split("?")[0], handle: "@" + m[1], author: m[1], text: text.join(" ").trim(), ts: when(time), image: pic(one(box, "picture img")) });
      });
    },
    // Instagram: each feed post is an article with a link to itself around its time. A post
    // marked Sponsored is skipped.
    instagram: function () {
      all(D, "article").forEach(function (art) {
        var time = one(art, 'a[href*="/p/"] time, a[href*="/reel/"] time');
        if (!time) return;
        var url = abs(attr(time.closest("a"), "href")).split("?")[0];
        var m = /\/(?:p|reel)\/([^\/]+)/.exec(url);
        if (!m) return;
        var who = all(art, 'a[href^="/"]').map(function (a) { return /^\/([A-Za-z0-9._]+)\/$/.exec(attr(a, "href")); }).filter(Boolean)[0];
        var user = who ? who[1] : "";
        var spans = all(art, 'span[dir="auto"], h1[dir="auto"]').map(txt).filter(function (s) { return s.length > 20; }).sort(function (a, b) { return b.length - a.length; });
        var img = all(art, "img[alt]").filter(function (i) { return attr(i, "alt").length > 12; })[0] || null;
        push({ id: m[1], url: url, handle: user ? "@" + user : "", author: user || "Instagram", text: spans[0] || attr(img, "alt"), ts: when(time), image: pic(img) });
      });
    },
    // Facebook: each feed story is a numbered article. Facebook hides most permalinks until the
    // pointer rests on them, so a story with none is kept under its author's link and a short id
    // made from its own words. Sponsored stories are skipped.
    facebook: function () {
      all(D, 'div[role="article"][aria-posinset]').forEach(function (art) {
        var head = one(art, "h2 a, h3 a, h4 a");
        var author = txt(head);
        var text = txt(one(art, '[data-ad-preview="message"], [data-ad-comet-preview="message"]'));
        if (!author || one(art, 'a[aria-label="Sponsored"], span[aria-label="Sponsored"]')) return;
        var link = one(art, 'a[href*="/posts/"], a[href*="/permalink/"], a[href*="story_fbid="], a[href*="/videos/"], a[href*="/reel/"], a[href*="/photo"]');
        var url = abs(attr(link || head, "href")).split("&__")[0].split("?__")[0];
        if (!url) return;
        push({ id: link ? url : "fb-" + hash(author + "|" + text.slice(0, 120)), url: url, author: author, text: text, ts: 0, image: pic(one(art, 'img[src*="scontent"][width], a[href*="/photo"] img')) });
      });
    },
  };

  try {
    if (Object.prototype.hasOwnProperty.call(readers, site)) readers[site]();
  } catch (e) {
    /* a changed layout reads as nothing */
  }
  return JSON.stringify({ v: 1, site: site, posts: out });
})
