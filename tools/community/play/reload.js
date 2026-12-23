// Lens Chat and Forum playground: reloads this page when what it shows was rebuilt (tools/community/play.mjs).
(function () {
  var me = document.currentScript && document.currentScript.dataset.what;
  if (!me || window.__playStatic || typeof EventSource !== "function") return;
  var es = new EventSource("/__play/events");
  es.onmessage = function (e) {
    var m;
    try { m = JSON.parse(e.data); } catch (err) { return; }
    if (m.what === me) location.reload();
  };
})();
