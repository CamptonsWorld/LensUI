// The playground's controls (tools/community/play.mjs). What you pick is kept in the address, so a
// reload, or a link you send, opens the same windows.
(function () {
  var CHAT = { split: [780, 580], convo: [400, 770], audio: [400, 770], group: [420, 780], emoji: [780, 620], stickers: [780, 620], rec: [420, 760], magic: [420, 760], info: [780, 580], menu: [780, 580], thread: [420, 640], reply: [420, 760], list: [380, 640], about: [780, 640], key: [780, 760], look: [860, 820] };
  var FORUM = { home: 760, topic: 1100, poll: 760, compose: 760, "signed-out": 760, "id-new": 760, "id-edit": 760 };
  var q = new URLSearchParams(location.search);
  var s = { preset: q.get("preset") || "obsidian", chat: q.get("chat") || "split", forum: q.get("forum") || "home", show: q.get("show") || "both" };

  function seg(id, names) {
    var box = document.getElementById(id);
    if (names) {
      box.innerHTML = "";
      Object.keys(names).forEach(function (k) {
        var b = document.createElement("button");
        b.dataset.v = k;
        b.textContent = k;
        box.appendChild(b);
      });
    }
    box.addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b) return;
      s[id] = b.dataset.v;
      draw();
    });
  }
  seg("preset");
  seg("show");
  seg("chat", CHAT);
  seg("forum", FORUM);

  function src(what) {
    return "/w/" + what + "/?scene=" + encodeURIComponent(s[what]) + "&preset=" + encodeURIComponent(s.preset);
  }
  function set(frame, url) {
    if (frame.getAttribute("src") !== url) frame.setAttribute("src", url);
  }
  function draw() {
    ["preset", "show", "chat", "forum"].forEach(function (id) {
      document.querySelectorAll("#" + id + " button").forEach(function (b) {
        b.classList.toggle("on", b.dataset.v === s[id]);
      });
    });
    var c = CHAT[s.chat] || CHAT.split;
    var fc = document.getElementById("frame-chat");
    fc.style.width = c[0] + 48 + "px";
    fc.style.height = c[1] + 48 + "px";
    var ff = document.getElementById("frame-forum");
    ff.style.width = "1120px";
    ff.style.height = (FORUM[s.forum] || 760) + "px";
    set(fc, src("chat"));
    set(ff, src("forum"));
    document.getElementById("open-chat").href = src("chat");
    document.getElementById("open-forum").href = src("forum");
    document.getElementById("fig-chat").hidden = s.show === "forum";
    document.getElementById("fig-forum").hidden = s.show === "chat";
    history.replaceState(null, "", "/play?" + new URLSearchParams(s).toString());
  }
  draw();
})();
