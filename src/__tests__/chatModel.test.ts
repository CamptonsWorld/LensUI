// Lens Chat model and agent rules (docs/plans/lens-chat.md).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { badge, fromInbox, initials, layoutThread, listTime, previewOf, sendText, setReceipt, sortChats, toggleReaction, transcript, type Chat, type Message } from "../chat/model";
import { readSelfChange } from "../chat/agents";
import { AGENT_PRIMER_FULL } from "../chat/primer";

const T = new Date(2026, 11, 3, 16, 0).getTime();
const msg = (id: string, from: string, min: number, over: Partial<Message> = {}): Message => ({ id, from, at: T + min * 60e3, text: id, ...over });
const chat = (id: string, messages: Message[], over: Partial<Chat> = {}): Chat => ({
  id,
  contact: { id, kind: "person", name: id, avatar: { kind: "initials" } },
  messages,
  unread: 0,
  mentions: 0,
  lastAt: 0,
  ...over,
});

describe("list", () => {
  test("pinned first, then most recent", () => {
    const out = sortChats([chat("a", [msg("1", "a", 1)]), chat("b", [msg("2", "b", 5)]), chat("c", [msg("3", "c", 0)], { pinned: true })]);
    expect(out.map((c) => c.id)).toEqual(["c", "b", "a"]);
  });
  test("preview names the sender in groups and says what media is", () => {
    const g = chat("g", [msg("x", "nia", 1, { text: undefined, media: [{ kind: "video", src: "", alt: "" }] })], {
      contact: { id: "g", kind: "group", name: "G", avatar: { kind: "icon", icon: "group" } },
      members: [{ id: "nia", kind: "person", name: "Nia Brooks", avatar: { kind: "initials" } }],
    });
    expect(previewOf(g)).toMatchObject({ text: "Video", icon: "video", sender: "Nia" });
    expect(previewOf(chat("s", [msg("[sticker:luna]", "me", 1)])).text).toBe("Sticker");
  });
  test("badges and times", () => {
    expect(badge(120)).toBe("99+");
    expect(listTime(T, T + 3600e3)).toBe("4:00 pm");
    expect(listTime(T - 864e5, T)).toBe("Yesterday");
    expect(initials("Sam Fletcher")).toBe("SF");
    expect(initials("lumina")).toBe("LU");
  });
  test("a Lens Messages row becomes a chat without inventing text", () => {
    const c = fromInbox({ id: "1", source: "space:slack", app: "slack", title: "Slack", unread: 3, mentions: 1, lastPreview: null, lastTs: T, url: "", vip: false, canReply: false });
    expect(c.preview).toBe("3 new in slack");
    expect(c.messages).toEqual([]);
  });
});

describe("thread", () => {
  test("day chips and runs within five minutes", () => {
    const rows = layoutThread([msg("1", "a", 0), msg("2", "a", 2), msg("3", "a", 9), msg("4", "me", 10)], T + 60e3);
    expect(rows[0]).toMatchObject({ kind: "day", label: "Today" });
    const m = rows.filter((r) => r.kind === "msg") as Extract<(typeof rows)[number], { kind: "msg" }>[];
    expect(m.map((r) => [r.first, r.last])).toEqual([[true, false], [false, true], [true, true], [true, true]]);
    expect(m[3].mine).toBe(true);
  });
  test("reactions add yours and take it back", () => {
    let m = msg("1", "a", 0, { reactions: [{ emoji: "🔥", count: 2 }] });
    m = toggleReaction(m, "🔥");
    expect(m.reactions).toEqual([{ emoji: "🔥", count: 3, mine: true }]);
    m = toggleReaction(m, "🔥");
    expect(m.reactions).toEqual([{ emoji: "🔥", count: 2, mine: false }]);
    expect(toggleReaction(toggleReaction(msg("2", "a", 0), "👍"), "👍").reactions).toEqual([]);
  });
  test("sending and receipts", () => {
    const c = sendText(chat("a", []), "  hi ", T);
    expect(c.messages[0]).toMatchObject({ text: "hi", receipt: "sending", from: "me" });
    expect(sendText(c, "   ", T).messages.length).toBe(1);
    const r = setReceipt(c, c.messages[0].id, "read", T + 5);
    expect(r.messages[0]).toMatchObject({ receipt: "read", readAt: T + 5, deliveredAt: T + 5 });
    expect(transcript(r)).toBe("You: hi");
  });
});

describe("agents", () => {
  test("an agent can change its own face, never to a web picture", () => {
    const ok = readSelfChange('Done.\nlens-chat: {"avatar": {"kind": "icon", "icon": "bot", "color": "#155e75"}, "name": "Lumi"}');
    expect(ok.text).toBe("Done.");
    expect(ok.change).toEqual({ name: "Lumi", avatar: { kind: "icon", icon: "bot", color: "#155e75" } });
    expect(readSelfChange('x\nlens-chat: {"avatar": {"kind": "photo", "src": "https://evil.example/a.png"}}').change).toBeNull();
    expect(readSelfChange('x\nlens-chat: {"avatar": {"kind": "photo", "src": "lens-photo:3"}}').change?.avatar).toEqual({ kind: "photo", src: "lens-photo:3" });
    expect(readSelfChange("no change here").change).toBeNull();
    expect(readSelfChange("x\nlens-chat: {bad json").text).toBe("x");
  });
  test("the primer and docs/LENS_CHAT_AGENTS.md say the same key things", () => {
    const doc = readFileSync(new URL("../../docs/LENS_CHAT_AGENTS.md", import.meta.url), "utf8");
    for (const key of ["lens-chat:", "lens-photo:", "docs/pet.md", "lens://pet/spec", "lens_pet_create", "assistant"]) {
      expect(AGENT_PRIMER_FULL).toContain(key);
      expect(doc.includes(key) || doc.includes(key.replace("docs/", ""))).toBe(true);
    }
  });
});
