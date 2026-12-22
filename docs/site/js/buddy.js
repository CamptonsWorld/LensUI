// The Lens Buddy page (buddy.html): the Lens Buddy studio, the same one Lens and the Lens Buddy app
// show, built for this page into js/buddystudio.js (tools/buddy/site). It is the page's heaviest
// part, so the Buddy itself comes first, drawn by js/lensbuddy.js, and the studio loads once that
// Buddy is on screen. Answers in the studio are sample lines; nothing typed is sent anywhere.
(function () {
  var host = document.getElementById("buddy-studio");
  var box = document.getElementById("bd-figure");
  if (!host || !box) return;
  var B = window.LensBuddy;
  var view = B ? B.mount(box, { style: B.styleFor("ray"), shot: "full", light: false, level: "passive", turnable: false, follow: true }) : null;
  if (view && !view.ok) {
    document.getElementById("bd-none").hidden = false;
    document.getElementById("bd-wait").hidden = true;
    return;
  }
  var line = document.getElementById("bd-wait-line");
  // The guide's orb is fixed in the corner, where the studio has its Next key: while the studio is on
  // screen, the orb steps aside (the guide is still a / away).
  if (window.IntersectionObserver) {
    new IntersectionObserver(function (seen) {
      document.documentElement.classList.toggle("bd-studio-seen", seen[0].isIntersecting);
    }, { threshold: 0.25 }).observe(host);
  }

  function load() {
    var css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = host.getAttribute("data-studio-css");
    document.head.appendChild(css);
    var js = document.createElement("script");
    js.src = host.getAttribute("data-studio");
    js.onload = function () {
      var start = function () {
        if (view) view.destroy();
        host.textContent = "";
        window.LensBuddyStudio.mount(host);
      };
      // The studio's styles first, so it never shows unstyled.
      if (css.sheet) start();
      else css.onload = css.onerror = start;
    };
    js.onerror = function () {
      if (line) line.textContent = "The studio couldn't load. Reload the page to try again.";
    };
    document.head.appendChild(js);
  }

  // Once the first figure is drawn (or soon, if it can't be), the studio follows.
  var went = false;
  var go = function () {
    if (went) return;
    went = true;
    load();
  };
  if (!view || performance.getEntriesByName("lens-buddy:first-figure").length) go();
  else if (window.PerformanceObserver) {
    try {
      new PerformanceObserver(function (list) {
        if (list.getEntriesByName("lens-buddy:first-figure").length) go();
      }).observe({ type: "mark", buffered: true });
    } catch (e) {}
  }
  setTimeout(go, 2500);
})();
