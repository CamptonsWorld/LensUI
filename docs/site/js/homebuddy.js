// The home page's Lens Buddy beta preview (pages.mjs BUDDY_BETA): a live Buddy, drawn by
// js/lensbuddy.js, that waves when it first comes into view, plays a move or puts on a look for each
// key under it, and stops drawing while it is off screen. Nothing is sent anywhere.
(function () {
  var box = document.getElementById("bdb-figure");
  var B = window.LensBuddy;
  if (!box) return;
  if (!B) {
    document.getElementById("bdb-none").hidden = false;
    return;
  }
  var still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var light = document.documentElement.dataset.scheme === "light";
  var view = null;
  var style = B.styleFor("ray");
  function start() {
    view = B.mount(box, { style: style, shot: "full", light: light, level: still ? "resting" : "lively", turnable: true, follow: true });
    if (!view.ok) {
      document.getElementById("bdb-none").hidden = false;
      return;
    }
    if (!still) setTimeout(function () { view.perform("hello"); }, 700);
  }
  // Only once it is near the screen, and only drawing while it is on it.
  if (window.IntersectionObserver) {
    new IntersectionObserver(function (seen) {
      var on = seen[0].isIntersecting;
      if (on && !view) start();
      if (view) view.setPaused(!on);
    }, { rootMargin: "120px" }).observe(box);
  } else start();

  document.querySelectorAll("#f-buddy [data-move]").forEach(function (b) {
    b.addEventListener("click", function () {
      if (view) view.perform(b.getAttribute("data-move"));
    });
  });
  var looks = document.querySelectorAll("#f-buddy [data-look]");
  looks.forEach(function (b) {
    b.addEventListener("click", function () {
      var look = B.LOOKS.filter(function (l) { return l.id === b.getAttribute("data-look"); })[0];
      if (!look || !view) return;
      style = B.withLook(style, look);
      view.setStyle(style);
      if (!still) view.perform("smile");
      looks.forEach(function (o) { o.setAttribute("aria-pressed", String(o === b)); });
    });
  });
  // The site's light and dark switch: the Buddy's glass follows it.
  new MutationObserver(function () {
    light = document.documentElement.dataset.scheme === "light";
    if (view) view.setLook(light);
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-scheme"] });
})();
