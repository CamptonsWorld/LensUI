// The Buddy page's Buddy maker (tools/site/content/buddy.mjs BUDDY_MAKER): a live Buddy, drawn by js/lensbuddy.js,
// and five steps beside it (its shape on sliders, look, hair, what it wears, its name). Every pick shows on the Buddy
// at once, with a small move to go with it. It waves when it first comes into view and stops drawing
// while it is off screen. Nothing is sent anywhere, and nothing is kept once the page closes.
(function () {
  var root = document.getElementById("bdc");
  var box = document.getElementById("bdb-figure");
  var B = window.LensBuddy;
  if (!root || !box) return;
  var still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var light = document.documentElement.dataset.scheme === "light";
  var view = null;
  var style = B ? B.styleFor("ray") : null;
  var name = "";
  var $ = function (sel) { return root.querySelector(sel); };
  var $$ = function (sel) { return Array.prototype.slice.call(root.querySelectorAll(sel)); };

  if (!B) {
    document.getElementById("bdb-none").hidden = false;
  } else {
    // Only the looks Lens shows today (clay is held back until it is fixed).
    var shown = {};
    (B.SHOWN_LOOKS || B.LOOKS).forEach(function (l) { shown[l.id] = l; });
    $$("[data-look]").forEach(function (b) { if (!shown[b.getAttribute("data-look")]) b.remove(); });
  }

  function start() {
    view = B.mount(box, { style: style, shot: "full", light: light, level: still ? "resting" : "lively", turnable: true, follow: true });
    if (!view.ok) {
      view = null;
      document.getElementById("bdb-none").hidden = false;
      return;
    }
    if (!still) setTimeout(function () { if (view) view.perform("hello"); }, 700);
  }
  if (B) {
    if (window.IntersectionObserver) {
      new IntersectionObserver(function (seen) {
        var on = seen[0].isIntersecting;
        if (on && !view) start();
        if (view) view.setPaused(!on);
      }, { rootMargin: "120px" }).observe(box);
    } else start();
  }

  function show(next, move) {
    style = next;
    if (!view) return;
    view.setStyle(style);
    if (move && !still) view.perform(move);
  }

  // The picks: each radiogroup keeps one checked, with arrow keys moving through it.
  function check(btn) {
    var group = btn.closest("[role=radiogroup]");
    Array.prototype.forEach.call(group.querySelectorAll("[role=radio]"), function (o) {
      o.setAttribute("aria-checked", String(o === btn));
      o.tabIndex = o === btn ? 0 : -1;
    });
  }
  function pick(btn) {
    if (!B) return;
    check(btn);
    var v;
    if ((v = btn.getAttribute("data-look"))) {
      var look = shown[v];
      $("#bdc-look-line").textContent = look.line;
      show(B.withLook(style, look), "smile");
    } else if ((v = btn.getAttribute("data-hair"))) {
      show(Object.assign({}, style, { hair: v }), "tilt");
    } else if ((v = btn.getAttribute("data-wear"))) {
      var wear = Object.assign({}, style.wear);
      wear[btn.getAttribute("data-slot")] = v;
      show(Object.assign({}, style, { wear: wear }), v === "none" ? null : "cheer");
    }
  }
  root.addEventListener("click", function (e) {
    var btn = e.target.closest("[role=radio]");
    if (btn && root.contains(btn)) pick(btn);
  });
  root.addEventListener("keydown", function (e) {
    var btn = e.target.closest && e.target.closest("[role=radio]");
    if (!btn) return;
    var step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    var all = Array.prototype.slice.call(btn.closest("[role=radiogroup]").querySelectorAll("[role=radio]"));
    var to = all[(all.indexOf(btn) + step + all.length) % all.length];
    e.preventDefault();
    to.focus();
    pick(to);
  });

  // Its shape: nine sliders, the studio's nudges, each from -1 to 1. It stretches once you let go.
  var sliders = $$("[data-shape]");
  var reset = $("#bdc-shape-reset");
  function valueText(input) {
    var v = Number(input.value);
    var ends = input.parentNode.querySelectorAll(".bdc-sl-ends span");
    return v === 0 ? "As drawn" : (v < 0 ? ends[0] : ends[1]).textContent + ", " + Math.round(Math.abs(v) * 100) + "%";
  }
  function readShape() {
    var shape = Object.assign({}, style.shape);
    sliders.forEach(function (i) { shape[i.getAttribute("data-shape")] = Number(i.value); });
    return shape;
  }
  function shapeChanged(move) {
    sliders.forEach(function (i) { i.setAttribute("aria-valuetext", valueText(i)); });
    reset.disabled = sliders.every(function (i) { return Number(i.value) === 0; });
    if (B) show(Object.assign({}, style, { shape: readShape() }), move);
  }
  sliders.forEach(function (i) {
    i.addEventListener("input", function () { shapeChanged(null); });
    i.addEventListener("change", function () { if (view && !still) view.perform("stretch"); });
  });
  reset.addEventListener("click", function () {
    sliders.forEach(function (i) { i.value = "0"; });
    shapeChanged("stretch");
  });

  document.querySelectorAll("#f-buddy [data-move]").forEach(function (b) {
    b.addEventListener("click", function () { if (view) view.perform(b.getAttribute("data-move")); });
  });

  // Its name, on the tag under it.
  var input = $("#bdc-input");
  var tag = document.getElementById("bdc-name");
  input.addEventListener("input", function () {
    name = input.value.trim();
    tag.textContent = name || "Buddy";
  });
  input.addEventListener("keydown", function (e) { if (e.key === "Enter") go(5); });

  // The steps.
  var tabs = $$(".bdc-st");
  var panels = $$(".bdc-p");
  var back = $(".bdc-back");
  var next = $(".bdc-next");
  var at = 0;
  var seen = 0;
  function label(group, value) {
    var b = root.querySelector("[data-" + group + '="' + value + '"]');
    return b ? b.textContent.trim() : value;
  }
  function summary() {
    var worn = Object.keys(style.wear).filter(function (k) { return style.wear[k] !== "none"; }).map(function (k) {
      return label("wear", style.wear[k]);
    });
    var rows = [["Shape", sliders.every(function (i) { return Number(i.value) === 0; }) ? "As drawn" : "Your own"], ["Look", (shown && Object.keys(shown).filter(function (id) { return shown[id].material === style.material && shown[id].palette === style.palette; }).map(function (id) { return shown[id].label; })[0]) || "Your own"], ["Hair", label("hair", style.hair)], ["Wearing", worn.length ? worn.join(", ") : "Nothing yet"]];
    var list = $("#bdc-sum");
    list.textContent = "";
    rows.forEach(function (r) {
      var li = document.createElement("li");
      var s = document.createElement("span");
      var b = document.createElement("b");
      s.textContent = r[0];
      b.textContent = r[1];
      li.append(s, b);
      list.appendChild(li);
    });
    $("#bdc-done-name").textContent = name || "Buddy";
  }
  function go(i, focus) {
    at = Math.max(0, Math.min(5, i));
    seen = Math.max(seen, at);
    panels.forEach(function (p, n) { p.hidden = n !== at; });
    tabs.forEach(function (t, n) {
      t.setAttribute("aria-selected", String(n === at));
      t.tabIndex = n === at || (at === 5 && n === 0) ? 0 : -1;
      t.classList.toggle("is-done", n < seen || at === 5);
    });
    back.hidden = at === 0;
    next.hidden = at === 5;
    next.classList.toggle("is-finish", at === 4);
    next.setAttribute("aria-label", at === 4 ? "Finish" : "Next");
    next.title = at === 4 ? "Finish" : "Next";
    if (at === 5) {
      summary();
      if (view && !still) view.perform("hello");
    }
    if (focus && at === 4) input.focus();
  }
  tabs.forEach(function (t, n) { t.addEventListener("click", function () { go(n, true); }); });
  $(".bdc-steps").addEventListener("keydown", function (e) {
    var step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    var n = (Math.min(at, 4) + step + tabs.length) % tabs.length;
    go(n);
    tabs[n].focus();
  });
  back.addEventListener("click", function () { go(at - 1); });
  next.addEventListener("click", function () { go(at + 1, true); });
  $("#bdc-again").addEventListener("click", function () {
    $$("[role=radiogroup]").forEach(function (g) { check(g.querySelector("[role=radio]")); });
    $$('[data-wear="none"]').forEach(check);
    sliders.forEach(function (i) { i.value = "0"; });
    sliders.forEach(function (i) { i.setAttribute("aria-valuetext", "As drawn"); });
    reset.disabled = true;
    input.value = "";
    name = "";
    tag.textContent = "Buddy";
    $("#bdc-look-line").textContent = shown && shown.nebula ? shown.nebula.line : "";
    seen = 0;
    if (B) show(B.styleFor("ray"), still ? null : "bow");
    go(0);
    tabs[0].focus();
  });

  // The site's light and dark switch: the Buddy's glass follows it.
  new MutationObserver(function () {
    light = document.documentElement.dataset.scheme === "light";
    if (view) view.setLook(light);
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-scheme"] });
})();
