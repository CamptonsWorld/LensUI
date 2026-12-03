// Sample chats for the Lens Chat gallery. Layouts follow the reference shots; the people,
// pictures and words are Lens's own (pets for faces, flat drawn scenes for photos).
import type { Chat, Contact, Message } from "../../../src/chat/model";

export const NOW = new Date(2026, 11, 3, 16, 58).getTime();
const t = (h: number, m: number) => new Date(2026, 11, 3, h, m).getTime();

/** A flat landscape as an SVG data URL: sky, sun, hills, water. No gradients. */
function scene(sky: string, sun: string, far: string, near: string, water?: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260"><rect width="400" height="260" fill="${sky}"/><circle cx="300" cy="70" r="30" fill="${sun}"/><path d="M0 170 L80 100 L150 150 L230 80 L330 160 L400 120 L400 260 L0 260Z" fill="${far}"/><path d="M0 210 L120 160 L220 200 L320 170 L400 200 L400 260 L0 260Z" fill="${near}"/>${water ? `<rect y="218" width="400" height="42" fill="${water}"/><rect x="40" y="230" width="90" height="3" fill="${sky}" opacity=".5"/><rect x="210" y="242" width="120" height="3" fill="${sky}" opacity=".5"/>` : ""}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
export const PICS = {
  lake: scene("#9cc7d9", "#f6e3b4", "#5f8a8b", "#3c5d55", "#4f8fa6"),
  dunes: scene("#e9c9a0", "#fff1d6", "#c98e5b", "#9c6440"),
  peaks: scene("#b9c9e0", "#fdf3dc", "#6c7a96", "#3f4a63"),
  night: scene("#1f2440", "#e8e2c9", "#323a5e", "#20263f", "#2a3358"),
};

const lumina: Contact = { id: "lumina", kind: "agent", name: "Lumina", ai: "claude", avatar: { kind: "pet", petId: "luna" }, presence: "online", about: "Calm, a little dry, explains code slowly" };
const christopher: Contact = { id: "christopher", kind: "agent", name: "Christopher", ai: "chatgpt", avatar: { kind: "initials", text: "CH", color: "#155e75" }, presence: "online" };
const gemini: Contact = { id: "gem", kind: "agent", name: "Gemini", ai: "gemini", avatar: { kind: "icon", icon: "bot", color: "#1e40af" }, presence: "away" };
const mochi: Contact = { id: "mochi", kind: "pet", name: "Mochi", avatar: { kind: "pet", petId: "mochi" }, presence: "online" };
const andrea: Contact = { id: "andrea", kind: "person", name: "Andrea Jordan", avatar: { kind: "initials" }, presence: "online" };
const sam: Contact = { id: "sam", kind: "person", name: "Sam Fletcher", avatar: { kind: "initials", text: "SF", color: "#5b21b6" } };
const rowan: Contact = { id: "rowan", kind: "person", name: "Rowan Hale", avatar: { kind: "pet", petId: "ember" } };
const nia: Contact = { id: "nia", kind: "person", name: "Nia Brooks", avatar: { kind: "pet", petId: "clover" } };
const tribe: Contact = { id: "tribe", kind: "group", name: "Lens site tribe", avatar: { kind: "pet", petId: "tide" } };

const m = (id: string, from: string, h: number, mi: number, over: Partial<Message> = {}): Message => ({ id, from, at: t(h, mi), ...over });
const peaks = (n: number, seed: number) => Array.from({ length: n }, (_, i) => 0.25 + 0.75 * Math.abs(Math.sin(i * 0.9 + seed) * Math.cos(i * 0.37 + seed * 2)));

/** The 1:1 conversation from the references, with Lens's own people. */
export const andreaChat: Chat = {
  id: "andrea",
  contact: andrea,
  unread: 1,
  mentions: 0,
  lastAt: t(16, 56),
  messages: [
    m("a1", "me", 16, 52, { text: "Is the desk lamp still for sale?", receipt: "read", deliveredAt: t(16, 52), readAt: t(16, 53) }),
    m("a2", "andrea", 16, 53, { text: "Yes, it's still here." }),
    m("a3", "me", 16, 54, { text: "Great. Could you send a couple of photos?", receipt: "read", deliveredAt: t(16, 54), readAt: t(16, 55) }),
    m("a4", "andrea", 16, 55, { text: "Sure, sending them over now." }),
    m("a5", "me", 16, 56, { text: "Thanks, looks good.", receipt: "delivered", deliveredAt: t(16, 56) }),
  ],
};

export const andreaAudio: Chat = {
  ...andreaChat,
  id: "andrea-audio",
  messages: [
    ...andreaChat.messages.slice(0, 3),
    m("a6", "me", 16, 56, { receipt: "read", audio: { seconds: 32, peaks: peaks(40, 1) } }),
    m("a7", "me", 16, 57, { receipt: "read", media: [{ kind: "image", src: PICS.night, alt: "A lake at night" }] }),
  ],
};

export const tribeChat: Chat = {
  id: "tribe",
  contact: tribe,
  members: [rowan, nia, lumina],
  unread: 24,
  mentions: 1,
  lastAt: t(16, 50),
  previewMention: "@Sam",
  messages: [
    m("t1", "rowan", 16, 40, { text: "I'm bringing the new icons to the review.", reactions: [{ emoji: "😄", count: 5 }] }),
    m("t2", "nia", 16, 44, {
      media: [
        { kind: "image", src: PICS.lake, alt: "Lake" },
        { kind: "image", src: PICS.dunes, alt: "Dunes" },
        { kind: "image", src: PICS.peaks, alt: "Peaks" },
      ],
      reactions: [{ emoji: "😍", count: 12 }, { emoji: "🔥", count: 8 }, { emoji: "👍", count: 4 }],
    }),
    m("t3", "lumina", 16, 47, { text: "I put the three shots on the site's hero. Preview is up.", threadCount: 4, threadUnread: 2, thread: [m("t3a", "rowan", 16, 48, { text: "Looks right on my screen." }), m("t3b", "me", 16, 49, { text: "Ship it.", receipt: "read" })] }),
    m("t4", "rowan", 16, 50, { text: "Sure, sending them over now.", translated: "Claro, te los mando ahora." }),
    m("t5", "me", 16, 52, { text: "Thanks, looks good.", receipt: "read", replyTo: "t4", reactions: [{ emoji: "👍", count: 1, mine: false }] }),
  ],
};

export const luminaChat: Chat = {
  id: "lumina",
  contact: lumina,
  unread: 0,
  mentions: 0,
  lastAt: t(16, 30),
  messages: [
    m("l1", "me", 16, 20, { text: "Can you make the Dock a bit calmer?", receipt: "read" }),
    m("l2", "lumina", 16, 21, { text: "Done. Matte finish, slower hover. Undo is in the Dock menu if you miss it." }),
    m("l3", "lumina", 16, 22, { text: "Lumina changed their picture", system: true }),
    m("l4", "me", 16, 30, { text: "[sticker:luna]", receipt: "read" }),
  ],
};

export const CHATS: Chat[] = [
  { id: "christopher", contact: christopher, unread: 0, mentions: 0, lastAt: t(16, 30), messages: [m("c1", "christopher", 16, 30, { text: "Thanks for sharing the plan." })] },
  { id: "slack", contact: { id: "slack", kind: "bridge", name: "Slack", avatar: { kind: "initials", text: "S", color: "#4a154b" }, source: "space:slack" }, messages: [], unread: 0, mentions: 0, lastAt: t(16, 5), preview: "Sender: I'm on my way" },
  andreaChat,
  { id: "mochi", contact: mochi, unread: 0, mentions: 0, lastAt: t(15, 59), messages: [m("p1", "me", 15, 58, { text: "Mochi, nap time?", receipt: "read" }), m("p2", "mochi", 15, 59, { media: [{ kind: "image", src: PICS.peaks, alt: "Mochi's photo" }], text: "Here are the pictures…" })] },
  tribeChat,
  { id: "sam", contact: sam, unread: 0, mentions: 0, lastAt: t(14, 30), messages: [m("s1", "me", 14, 30, { receipt: "read", audio: { seconds: 8, peaks: peaks(30, 3) } })] },
  luminaChat,
  { id: "gem", contact: gemini, unread: 0, mentions: 0, lastAt: t(11, 2), messages: [m("g1", "gem", 11, 2, { text: "Here's the summary you asked for." })] },
];
