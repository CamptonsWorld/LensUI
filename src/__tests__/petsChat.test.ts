// The pet chat (docs/plans/pets.md §10.3): messages, the words Lens is asked with, and what the chat says when
// nobody can answer yet.
import { describe, expect, test } from "bun:test";
import { addMessage, cantAnswerLine, CONTEXT_MESSAGES, emptyLine, isChatMessage, lensAsk, sendsOnKey, type ChatMessage } from "../pets/chat/chat";

const msg = (id: number, from: ChatMessage["from"], text: string, to: ChatMessage["to"] = null): ChatMessage => ({ id, from, to, who: from === "app" ? "Claude Code" : "", text, at: id });

describe("pet chat messages", () => {
  test("only well-formed messages are taken", () => {
    expect(isChatMessage(msg(1, "you", "hi"))).toBe(true);
    expect(isChatMessage({ id: "1", from: "you", text: "x" })).toBe(false);
    expect(isChatMessage({ cleared: true })).toBe(false);
  });
  test("a message is added once, in order", () => {
    let l = addMessage([], msg(2, "lens", "b"));
    l = addMessage(l, msg(1, "you", "a"));
    l = addMessage(l, msg(2, "lens", "b"));
    expect(l.map((m) => m.id)).toEqual([1, 2]);
  });
});

describe("what Lens is asked", () => {
  test("it is Lens, answering through the pet, in words only", () => {
    const a = lensAsk("Mochi", [], "What's a good name for a cat?");
    expect(a).toContain("You are Lens");
    expect(a).toContain("Mochi");
    expect(a).toContain("can't change anything on the PC");
    expect(a.trim().endsWith("Lens:")).toBe(true);
  });
  test("it sees its own recent conversation, not what was said to connected apps", () => {
    const h = [msg(1, "you", "for apps", "apps"), msg(2, "app", "from an app"), msg(3, "you", "hello lens", "lens"), msg(4, "lens", "hi there")];
    const a = lensAsk("Mochi", h, "and you?");
    expect(a).toContain("Person: hello lens");
    expect(a).toContain("Lens: hi there");
    expect(a).not.toContain("for apps");
    expect(a).not.toContain("from an app");
    const long = Array.from({ length: 40 }, (_, i) => msg(i + 1, i % 2 ? "lens" : "you", `m${i + 1}`, i % 2 ? null : "lens"));
    expect(lensAsk("Mochi", long, "x").split("\n").filter((l) => /^(Person|Lens): m/.test(l)).length).toBe(CONTEXT_MESSAGES);
  });
});

describe("when nobody can answer yet", () => {
  test("says what to turn on, in one line", () => {
    expect(cantAnswerLine("lens", false, false)).toMatch(/Settings › Lens Magic/);
    expect(cantAnswerLine("lens", true, false)).toBeNull();
    expect(cantAnswerLine("apps", true, false)).toMatch(/Allow AI apps to connect/);
    expect(cantAnswerLine("apps", false, true)).toBeNull();
    expect(emptyLine("lens", "Mochi")).toBe("Say hi to Mochi. Lens answers here.");
    expect(emptyLine("apps", "Mochi")).toMatch(/Claude Code/);
  });
  test("Enter sends, Shift+Enter is a new line", () => {
    expect(sendsOnKey({ key: "Enter", shiftKey: false })).toBe(true);
    expect(sendsOnKey({ key: "Enter", shiftKey: true })).toBe(false);
    expect(sendsOnKey({ key: "Enter", shiftKey: false, isComposing: true })).toBe(false);
  });
});
