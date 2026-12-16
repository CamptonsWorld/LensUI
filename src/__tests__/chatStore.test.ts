// Lens Chat's chats on disk (src/chat/store.ts chooseChats, docs/plans/chat-forum-0.7.5.md wave 1).
import { describe, expect, test } from "bun:test";
import { chooseChats, starterChats } from "../chat/store";
import type { Chat } from "../chat/model";

const NOW = Date.UTC(2026, 11, 16, 17, 0, 0);
const local = starterChats(NOW);
const lumina: Chat = { id: "lumina", contact: { id: "lumina", kind: "agent", name: "Lumina", ai: "claude", presence: "online" }, messages: [{ id: "m1", from: "me", at: NOW, text: "Hi" }], unread: 0, mentions: 0, lastAt: NOW } as Chat;

describe("Lens Chat on disk", () => {
  test("the file wins when it holds chats", () => {
    expect(chooseChats([lumina], local)).toEqual({ chats: [lumina], migrate: false });
  });
  test("no file yet: the window's chats stay and move to disk once", () => {
    expect(chooseChats(null, local)).toEqual({ chats: local, migrate: true });
    expect(chooseChats([], local)).toEqual({ chats: local, migrate: true });
  });
  test("rows that aren't chats, and messenger rows, are left out", () => {
    const bridge = { ...lumina, id: "slack", contact: { ...lumina.contact, id: "slack", kind: "bridge" } } as Chat;
    expect(chooseChats([lumina, bridge, { id: 3 }, null, "x"], local).chats).toEqual([lumina]);
  });
  test("a file of only broken rows falls back to the window's chats", () => {
    expect(chooseChats([{ nope: true }], local)).toEqual({ chats: local, migrate: true });
  });
});

import { keyProblem, takesKey } from "../chat/keys";

describe("Lens Chat keys in the character sheet", () => {
  test("only Claude and Gemini take a pasted key", () => {
    expect(["chatgpt", "claude", "gemini", "local", "lens", undefined].map((a) => takesKey(a as never))).toEqual([false, true, true, false, false, false]);
  });
  test("an obvious mistake is caught before saving", () => {
    expect(keyProblem("claude", "  ")).toBe("Paste the key first.");
    expect(keyProblem("claude", "sk-proj-abc")).toBe("A Claude key starts with sk-ant-.");
    expect(keyProblem("claude", "sk-ant-api03 xyz")).toBe("That has a space in it. Copy the key again.");
    expect(keyProblem("claude", " sk-ant-api03-abcdef ")).toBeNull();
    expect(keyProblem("gemini", "short")).toBe("That's too short for a Gemini key.");
    expect(keyProblem("gemini", "AIzaSyA1234567890abcdefghijklmnopqrs")).toBeNull();
  });
});
