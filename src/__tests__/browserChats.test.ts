import { describe, expect, test } from "bun:test";
import { chatTime, chatTitle, MAX_CHATS, removeChat, upsertChat, type StoredChat } from "../browser/chats";
import type { AgentItem } from "../browser/agent";

const user = (text: string, at: number): AgentItem => ({ kind: "user", key: `u${at}`, text, at });
const say = (text: string, at: number): AgentItem => ({ kind: "say", key: `s${at}`, text, at });

describe("Lens Browser chats (listed under Chats in the left pane)", () => {
  test("a chat appears once it has a message, named after the first one", () => {
    expect(upsertChat([], "c1", [])).toEqual([]);
    expect(upsertChat([], "c1", [say("hi", 1)])).toEqual([]);
    const list = upsertChat([], "c1", [user("Find seafood for Friday", 10), say("On it", 20)]);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: "c1", title: "Find seafood for Friday", at: 20 });
  });

  test("newest first, the name sticks, and old chats fall off past the cap", () => {
    let list: StoredChat[] = [];
    list = upsertChat(list, "a", [user("First", 1)]);
    list = upsertChat(list, "b", [user("Second", 2)]);
    expect(list.map((c) => c.id)).toEqual(["b", "a"]);
    list = upsertChat(list, "a", [user("First", 1), user("Steer: cheaper", 5)]);
    expect(list.map((c) => c.id)).toEqual(["a", "b"]);
    expect(list[0].title).toBe("First");
    for (let i = 0; i < MAX_CHATS + 5; i++) list = upsertChat(list, `x${i}`, [user(`Chat ${i}`, 100 + i)]);
    expect(list).toHaveLength(MAX_CHATS);
    expect(removeChat(list, list[0].id)).toHaveLength(MAX_CHATS - 1);
  });

  test("titles are one short line without a Steer prefix", () => {
    expect(chatTitle([user("Steer:   book   it", 1)])).toBe("book it");
    expect(chatTitle([user("x".repeat(90), 1)]).length).toBeLessThanOrEqual(60);
    expect(chatTitle([])).toBe("New chat");
  });

  test("times read like the reference: clock today, weekday this week, date before", () => {
    const now = new Date(2026, 11, 3, 18, 30).getTime();
    expect(chatTime(new Date(2026, 11, 3, 18, 2).getTime(), now)).toBe("18:02");
    expect(chatTime(new Date(2026, 11, 1, 9, 0).getTime(), now)).toBe("Tue");
    expect(chatTime(new Date(2026, 8, 28, 9, 0).getTime(), now)).toBe("Sep 28");
  });
});
