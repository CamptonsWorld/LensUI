// The Lens Chat gallery: ?scene=split|convo|audio|group|emoji|rec|magic|info|thread|avatars&preset=…
import React, { useState } from "react";
import ReactDOM from "react-dom/client";
import "../../../src/styles/tokens.css";
import "../../../src/styles/global.css";
import { LensChat, type LensChatProps } from "../../../src/chat/LensChat";
import { Avatar } from "../../../src/chat/Avatar";
import { lighten, packById } from "../../../src/themes/packs";
import type { Chat } from "../../../src/chat/model";
import { andreaAudio, andreaChat, CHATS, NOW, tribeChat } from "./sample";

import { CHAT_THEMES, DEFAULT_LOOK, DEFAULT_LOOKS, chatThemeById, withTheme, type ChatLooks } from "../../../src/chat/themes/chatThemes";
const p = new URLSearchParams(location.search);
const scene = p.get("scene") || "split";
const preset = p.get("preset") || "obsidian";
const root = document.documentElement;
const pack = packById(preset);
root.dataset.preset = preset;
root.dataset.scheme = pack?.scheme ?? "dark";
if (pack?.base) {
  root.style.setProperty("--lens-pack-base", pack.base);
  root.style.setProperty("--lens-pack-elevated", pack.scheme === "light" ? "#FFFFFF" : lighten(pack.base, 0.045));
}
root.style.setProperty("--lens-accent", pack?.accent ?? "#fafafa");

// Keys on pretend Lens Core: saved, except in the "key" scene, where saving one works.
const savedKeys = new Set<string>(scene === "key" ? [] : ["claude", "gemini"]);
const fakeKeys: NonNullable<LensChatProps["keys"]> = {
  has: async (ai) => savedKeys.has(ai),
  save: async (ai) => void savedKeys.add(ai),
  open: () => {},
};

const fakeAsk: LensChatProps["ask"] = async (_c, ask, onText) => {
  const out = ask.includes("one short reply") ? "Perfect, I'll pick it up tomorrow." : "Sure. Here's what I'd do.";
  onText(out);
  return out;
};

type S = { noKey?: boolean; look?: string; more?: boolean; fade?: boolean; w: number; h: number; chats: Chat[]; layout?: "split" | "single"; initial?: LensChatProps["initial"] };
const SCENES: Record<string, S> = {
  split: { w: 780, h: 580, chats: CHATS, layout: "split", initial: { open: "andrea" } },
  convo: { w: 400, h: 770, chats: [andreaChat], layout: "single", initial: { open: "andrea" } },
  audio: { w: 400, h: 770, chats: [andreaAudio], layout: "single", initial: { open: "andrea-audio" } },
  group: { w: 420, h: 780, chats: [tribeChat], layout: "single", initial: { open: "tribe" } },
  emoji: { w: 780, h: 620, chats: CHATS, layout: "split", initial: { open: "tribe", pop: "emoji" } },
  stickers: { w: 780, h: 620, chats: CHATS, layout: "split", initial: { open: "lumina", pop: "stickers" } },
  rec: { w: 420, h: 760, chats: [andreaChat], layout: "single", initial: { open: "andrea", pop: "rec", recSeconds: 10 } },
  magic: { w: 420, h: 760, chats: [andreaChat], layout: "single", initial: { open: "andrea", pop: "magic", draft: "" } },
  info: { w: 780, h: 580, chats: CHATS, layout: "split", initial: { open: "andrea", pop: "info", target: "a1" } },
  menu: { w: 780, h: 580, chats: CHATS, layout: "split", initial: { open: "tribe", pop: "menu", target: "t4" } },
  thread: { w: 420, h: 640, chats: [tribeChat], layout: "single", initial: { open: "tribe", thread: "t3" } },
  reply: { w: 420, h: 760, chats: [tribeChat], layout: "single", initial: { open: "tribe", replyTo: "t1", draft: "Bring the dark ones too" } },
  list: { w: 380, h: 640, chats: CHATS, layout: "single" },
  about: { w: 780, h: 640, chats: CHATS, layout: "split", initial: { open: "lumina", pop: "about" } },
  key: { w: 780, h: 760, chats: CHATS, layout: "split", initial: { open: "lumina", pop: "about" }, noKey: true },
  // Chat looks (src/chat/themes): the look page, and a few themes worn by a real conversation.
  look: { w: 860, h: 820, chats: CHATS, layout: "split", initial: { open: "tribe", pop: "look" }, look: "obsidian" },
  "look-paper": { w: 780, h: 580, chats: CHATS, layout: "split", initial: { open: "tribe" }, look: "paper" },
  "look-terminal": { w: 780, h: 580, chats: CHATS, layout: "split", initial: { open: "andrea" }, look: "terminal" },
  "look-more": { w: 860, h: 850, chats: CHATS, layout: "split", initial: { open: "andrea", pop: "look", lookMore: true }, look: "midnight", more: true },
  "look-fade": { w: 780, h: 580, chats: CHATS, layout: "split", initial: { open: "andrea" }, look: "midnight", fade: true },
  "look-colour": { w: 780, h: 580, chats: CHATS, layout: "split", initial: { open: "andrea" }, look: "" },
};

// The website (&site=1) shows what Lens Chat does today: chats with characters. Chats with people,
// groups and bridges are left out there, and so are pet faces (Desktop Pets are hidden for now).
const SITE = p.get("site") === "1";
const noPets = <T,>(v: T): T => (Array.isArray(v) ? (v.map(noPets) as T) : v && typeof v === "object" ? ((v as { kind?: string; petId?: string }).petId ? ({ kind: "initials" } as T) : (Object.fromEntries(Object.entries(v).map(([k, x]) => [k, noPets(x)])) as T)) : v);
const forSite = (s: S): S => {
  const chats = noPets(CHATS.filter((c) => c.contact.kind === "agent"));
  return { ...s, chats, initial: { ...s.initial, open: chats[0]?.id } };
};

const Gallery: React.FC = () => {
  const s = SITE ? forSite(SCENES[scene] ?? SCENES.split) : SCENES[scene] ?? SCENES.split;
  const [chats, setChats] = useState(s.chats);
  const start = s.look === undefined ? undefined : s.look && chatThemeById(s.look) ? withTheme(DEFAULT_LOOK, s.look) : withTheme(DEFAULT_LOOK, CHAT_THEMES.find((t) => t.family === "Colour")!.id);
  const worn = start && (s.fade || s.more) ? { ...start, fill: "gradient" as const, mine: "#7c3aed", mine2: "#db2777", backdrop: "gradient" as const, shadow: "soft" as const, composer: "pill" as const, days: "line" as const, radius: 20 } : start;
  const [looks, setLooks] = useState<ChatLooks | undefined>(worn ? { ...DEFAULT_LOOKS, all: worn } : undefined);
  React.useEffect(() => {
    if (!s.more) return;
    // The options sit under the themes: bring them into the shot.
    const t = setTimeout(() => {
      const labels = [...document.querySelectorAll(".cl-body .cl-label")];
      labels.find((l) => l.textContent === "Make it yours")?.scrollIntoView({ block: "start" });
    }, 80);
    return () => clearTimeout(t);
  }, [s.more]);
  if (scene === "avatars") return <Avatars />;
  return (
    <div style={{ padding: 24, background: SITE ? "transparent" : "var(--lens-bg-base)", minHeight: "100%", boxSizing: "border-box" }}>
      <div id="frame" style={{ width: s.w, height: s.h }}>
        <LensChat chats={chats} onChats={setChats} now={NOW} initial={s.initial} layout={s.layout} ask={fakeAsk} keys={fakeKeys} looks={looks} onLooks={looks ? setLooks : undefined} />
      </div>
    </div>
  );
};

const Avatars: React.FC = () => {
  const faces = [
    { name: "Andrea Bell", avatar: { kind: "initials" as const, color: "#5b21b6" } },
    { name: "Person", avatar: { kind: "icon" as const, icon: "person" as const, color: "#5b21b6" } },
    { name: "Lumina", avatar: { kind: "pet" as const, petId: "luna" } },
  ];
  return (
    <div id="frame" style={{ padding: 32, display: "grid", gridTemplateColumns: "1fr", gap: 18, background: "var(--lens-bg-base)", width: 520 }} className="lc">
      {faces.map((f) => (
        <div key={f.name} style={{ display: "flex", gap: 18 }}>
          {(["circle", "square"] as const).flatMap((shape) =>
            ([undefined, "online", "offline"] as const).map((pr) => <Avatar key={shape + pr} name={f.name} avatar={f.avatar} shape={shape} presence={pr} size={44} />)
          )}
        </div>
      ))}
      <div style={{ display: "flex", gap: 18 }}>
        {(["online", "safety", "protected", "away"] as const).map((pr) => (
          <Avatar key={pr} name="Sam Fletcher" avatar={{ kind: "initials", color: "#5b21b6" }} shape="square" presence={pr} size={44} />
        ))}
      </div>
    </div>
  );
};

ReactDOM.createRoot(document.getElementById("root")!).render(<Gallery />);
