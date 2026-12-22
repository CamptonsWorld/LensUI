// Lens Buddy playground: the switches beside the phone and the studio (tools/buddy/play.mjs).
// The studio keeps its Buddy in this page's storage (the same address), so the phone can be handed
// that Buddy as the one line Lens itself hands a paired phone (src/buddy/share.ts `buddyCode`).
// The switches are kept in storage, where the stand-in PC reads them (play/fakepc.js). With the
// playground's server they are also told to it, for a real phone on --lan. Inside the Lens Buddy app
// (apps/buddy) there is no server, and the studio is the app's own window: `?app=1` leaves it out.
import { buddyCode, readBuddyCode } from "../../../src/buddy/share";
import { SETTINGS_KEY, nameNow, readSettings, styleNow } from "../../../src/buddy/store";

declare const __PLAY_STATIC__: boolean | undefined;
const STATIC = typeof __PLAY_STATIC__ !== "undefined" && __PLAY_STATIC__ === true;
const IN_APP = new URLSearchParams(location.search).get("app") === "1";
if (IN_APP) document.body.classList.add("inapp");
// The studio beside the phone, except in the app, where the studio is the window itself.
else (document.getElementById("studioframe") as HTMLIFrameElement).src = "/studio/";

type Mode = "studio" | "plain" | "none";
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const KEEP = "lens.play.hub";
const PAIR = "#p=0123456789abcdef." + "A".repeat(43);

interface Hub { mode: Mode; paste: string; level: "full" | "remote"; pace: number; size: string; tab: string }
let hub: Hub = { mode: "studio", paste: "", level: "full", pace: 1, size: "393x852", tab: "chat" };
try {
  hub = { ...hub, ...JSON.parse(localStorage.getItem(KEEP) || "{}") };
} catch {
  // A first visit, or storage switched off: the defaults stand.
}
const keep = () => {
  try {
    localStorage.setItem(KEEP, JSON.stringify(hub));
  } catch {
    // Not kept: it lasts for this visit.
  }
};

/** The line the stand-in PC hands the phone: null for a PC with no Buddy, "" for "as it comes". */
function buddyLine(): string | null {
  if (hub.mode === "none") return null;
  if (hub.paste.trim()) return readBuddyCode(hub.paste) ? hub.paste.trim() : "";
  if (hub.mode === "plain") return "";
  const s = readSettings(localStorage.getItem(SETTINGS_KEY));
  return buddyCode(nameNow(s), styleNow(s));
}

let sent = "";
function tellPc(): void {
  const body = JSON.stringify({ buddy: buddyLine(), level: hub.level, pace: hub.pace });
  if (body === sent) return;
  sent = body;
  try {
    localStorage.setItem("lens.play.state", body);
  } catch {
    // Storage off: the stand-in PC keeps what it had.
  }
  if (!STATIC) void fetch("/__play/state", { method: "POST", body }).catch(() => undefined);
}

const frame = $<HTMLIFrameElement>("phoneframe");
function size(): void {
  const [w, h] = hub.size.split("x").map(Number);
  frame.style.width = `${w}px`;
  frame.style.height = `${h}px`;
}
function loadPhone(): void {
  try {
    // The tour has been seen: the playground is for the page behind it.
    const prefs = JSON.parse(localStorage.getItem("lens.mobile.prefs") || "{}");
    localStorage.setItem("lens.mobile.prefs", JSON.stringify({ ...prefs, toured: true }));
  } catch {
    // Storage off: the tour shows, and Skip closes it.
  }
  frame.src = "/phone.html?t=" + Date.now() + PAIR;
}
type Phone = Window & { __lensMobile?: { setTab: (t: string) => void } };
frame.addEventListener("load", () => {
  const go = (tries: number) => {
    const w = frame.contentWindow as Phone | null;
    if (w?.__lensMobile) w.__lensMobile.setTab(hub.tab);
    else if (tries) setTimeout(() => go(tries - 1), 100);
  };
  go(20);
});

/** Types a question into the phone's chat and sends it, as a person would. */
function ask(text: string): void {
  const doc = frame.contentDocument;
  const w = frame.contentWindow as Phone | null;
  if (!doc || !w) return;
  w.__lensMobile?.setTab("chat");
  hub.tab = "chat";
  mark("tab", "chat");
  const box = doc.getElementById("chatin") as HTMLTextAreaElement | null;
  const form = doc.getElementById("compose") as HTMLFormElement | null;
  if (!box || !form) return;
  box.value = text;
  form.requestSubmit();
}

function mark(id: string, v: string): void {
  for (const b of $(id).querySelectorAll<HTMLButtonElement>("button")) b.classList.toggle("on", b.dataset.v === v);
}
function seg(id: string, on: (v: string) => void): void {
  $(id).addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-v]");
    if (!b?.dataset.v) return;
    mark(id, b.dataset.v);
    on(b.dataset.v);
    keep();
  });
}

seg("buddymode", (v) => {
  hub.mode = v as Mode;
  note();
  tellPc();
});
seg("level", (v) => {
  hub.level = v === "remote" ? "remote" : "full";
  tellPc();
});
seg("pace", (v) => {
  hub.pace = Number(v) || 1;
  tellPc();
});
seg("size", (v) => {
  hub.size = v;
  size();
});
seg("tab", (v) => {
  hub.tab = v;
  (frame.contentWindow as Phone | null)?.__lensMobile?.setTab(v);
});
function note(): void {
  $("buddynote").textContent =
    hub.mode === "studio" ? (IN_APP ? "Change the Buddy under Studio and the phone follows." : "Change the Buddy in the studio on the right and the phone follows.")
    : hub.mode === "plain" ? "The PC has a Buddy but hasn't shared a look yet: the phone shows the Buddy as it comes."
    : "The PC has no Buddy: the phone's Chat is as it is without one.";
}
const paste = $<HTMLInputElement>("paste");
paste.value = hub.paste;
paste.addEventListener("input", () => {
  hub.paste = paste.value;
  paste.style.outlineColor = !paste.value.trim() || readBuddyCode(paste.value) ? "" : "#f87171";
  keep();
  tellPc();
});
$("asks").addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest("button");
  if (b?.textContent) ask(b.textContent);
});
$("clear").addEventListener("click", () => {
  try {
    localStorage.removeItem("lens.mobile.chat");
  } catch {
    // Nothing kept to clear.
  }
  loadPhone();
});
$("reload").addEventListener("click", loadPhone);

// The studio saved a change: hand the phone the new look.
window.addEventListener("storage", (e) => {
  if (e.key === SETTINGS_KEY && hub.mode === "studio") tellPc();
});
// The playground itself was edited: start again.
if (!STATIC) {
  const es = new EventSource("/__play/events");
  es.onmessage = (e) => {
    try {
      if (JSON.parse(e.data).what === "hub") location.reload();
    } catch {
      // Not one of ours.
    }
  };
}

for (const [id, v] of [["buddymode", hub.mode], ["level", hub.level], ["pace", String(hub.pace)], ["size", hub.size], ["tab", hub.tab]] as const) mark(id, v);
note();
size();
tellPc();
// The PC hears the switches before the phone connects.
setTimeout(loadPhone, 150);
