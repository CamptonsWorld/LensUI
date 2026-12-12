// Injected into a YouTube tab (world: MAIN) only after the user clicks "Get transcript"
// (the click grants activeTab for that tab). Reads the caption tracks the player already has
// and fetches the chosen track from youtube.com itself — the same request the player makes
// when you turn captions on. Nothing else on the page is read, and nothing is sent anywhere
// but back to the extension.
//
// Must stay self-contained: `scripting.executeScript({ func })` serialises this one function.

export function ytPageTranscript(preferLang) {
  // assertTimedtextUrl: only same-origin YouTube caption URLs are ever fetched (build check).
  const assertTimedtextUrl = (raw) => {
    const u = new URL(raw, location.origin);
    if (u.origin !== location.origin || u.pathname !== "/api/timedtext") throw new Error("Unexpected caption URL");
    u.searchParams.set("fmt", "json3");
    return u.toString();
  };
  const host = location.hostname.replace(/^(www|m)\./, "");
  if (host !== "youtube.com") return Promise.resolve({ ok: false, reason: "not-youtube" });

  let pr = null;
  try {
    const player = document.getElementById("movie_player");
    pr = player && typeof player.getPlayerResponse === "function" ? player.getPlayerResponse() : null;
  } catch {
    pr = null;
  }
  // On a fresh load ytInitialPlayerResponse is the current video; after in-app navigation the
  // player's own response is the reliable one, so it wins when both exist.
  if (!pr) pr = globalThis.ytInitialPlayerResponse || null;
  const details = (pr && pr.videoDetails) || {};
  const current = new URLSearchParams(location.search).get("v") || (location.pathname.match(/\/shorts\/([\w-]+)/) || [])[1];
  if (details.videoId && current && details.videoId !== current) {
    return Promise.resolve({ ok: false, reason: "stale", message: "Reload the video page, then try again." });
  }
  const meta = {
    title: details.title || document.title.replace(/ - YouTube$/, ""),
    channel: details.author || "",
    lengthSeconds: Number(details.lengthSeconds) || 0,
    videoId: details.videoId || current || "",
  };
  const list = (((pr && pr.captions) || {}).playerCaptionsTracklistRenderer || {}).captionTracks || [];
  const tracks = list.map((t) => ({
    languageCode: t.languageCode || "",
    name: (t.name && (t.name.simpleText || (t.name.runs || []).map((r) => r.text).join(""))) || t.languageCode || "",
    kind: t.kind || "",
    baseUrl: t.baseUrl || "",
  }));
  if (!tracks.length) return Promise.resolve({ ok: false, reason: "no-captions", meta });

  const base = (l) => String(l || "").toLowerCase().split("-")[0];
  const want = base(preferLang || "en");
  const human = (t) => t.kind !== "asr";
  const track =
    tracks.find((t) => base(t.languageCode) === want && human(t)) ||
    tracks.find((t) => base(t.languageCode) === want) ||
    tracks.find((t) => base(t.languageCode) === "en" && human(t)) ||
    tracks.find((t) => base(t.languageCode) === "en") ||
    tracks[0];

  let url;
  try {
    url = assertTimedtextUrl(track.baseUrl);
  } catch (e) {
    return Promise.resolve({ ok: false, reason: "bad-url", meta });
  }
  // Since 2025 YouTube answers a track's address with an empty page unless it carries the
  // player's proof-of-origin token (`pot`; such addresses say `exp=xpe`). The token belongs to the
  // video, and the player fetches it whenever captions show, so: reuse one the player already
  // used, or turn captions on for a moment (hidden) and put them back as they were.
  const POT_KEYS = ["pot", "potc", "c", "cver"];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const player = document.getElementById("movie_player");
  const seenPot = () => {
    const names = performance.getEntriesByType("resource").map((e) => e.name).filter((n) => n.indexOf("/api/timedtext") >= 0 && n.indexOf("pot=") >= 0);
    for (let i = names.length - 1; i >= 0; i--) {
      try {
        const u = new URL(names[i]);
        if (u.searchParams.get("v") === meta.videoId && u.searchParams.get("pot")) return u;
      } catch {
        /* skip */
      }
    }
    return null;
  };
  const withPot = (raw, from) => {
    const u = new URL(raw);
    if (from) for (const k of POT_KEYS) if (from.searchParams.get(k)) u.searchParams.set(k, from.searchParams.get(k));
    return u.toString();
  };
  const grab = async () => {
    let found = seenPot();
    if (found || !player || typeof player.toggleSubtitles !== "function") return found;
    if (player.classList.contains("ad-showing")) return "ad";
    const isOn = () => {
      try {
        const t = player.getOption("captions", "track");
        return !!(t && t.languageCode);
      } catch {
        return false;
      }
    };
    const on = isOn();
    const keep = ["yt-player-caption-persistence", "yt-player-sticky-caption"].map((k) => [k, localStorage.getItem(k)]);
    const hide = document.createElement("style");
    hide.textContent = ".ytp-caption-window-container{visibility:hidden!important}";
    (document.head || document.documentElement).appendChild(hide);
    try {
      player.toggleSubtitles();
      if (on) {
        await sleep(150);
        player.toggleSubtitles();
      }
      for (let t = 0; t < 4000 && !found; t += 100) {
        await sleep(100);
        found = seenPot();
      }
    } finally {
      if (isOn() !== on) player.toggleSubtitles();
      for (const [k, v] of keep) if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v);
      setTimeout(() => hide.remove(), 400);
    }
    return found;
  };
  const read = (u) => fetch(u, { credentials: "same-origin" }).then((r) => (r.ok ? r.text() : Promise.reject(new Error(`HTTP ${r.status}`))));
  return (async () => {
    let body = /[?&]exp=xpe(&|$)/.test(track.baseUrl) ? "" : await read(url);
    if (!body.trim()) {
      const pot = await grab();
      if (pot === "ad") return { ok: false, reason: "ad-playing", message: "Try again once the ad ends.", meta };
      if (pot) body = await read(withPot(url, pot));
    }
    if (!body.trim()) return { ok: false, reason: "fetch-failed", message: "YouTube didn't hand over the captions. Try again in a moment.", meta };
    return {
      ok: true,
      meta,
      language: track.name || track.languageCode,
      languageCode: track.languageCode,
      auto: track.kind === "asr",
      tracks: tracks.map((t) => ({ languageCode: t.languageCode, name: t.name, kind: t.kind })),
      body: body.length > 4_000_000 ? body.slice(0, 4_000_000) : body,
    };
  })().catch((e) => ({ ok: false, reason: "fetch-failed", message: String((e && e.message) || e), meta }));
}
