// Lens chat as a tab (lensTabModel.ts) and "is an AI connected" (brain.ts). Campton, 2026-12-07.
import { describe, expect, test } from "bun:test";
import { EMPTY_LENS_TABS, STORE_TAB, chatGroups, closeLensTab, focus, frontOf, inSpace, lensTabTitle, leave, openLensTab, prune, retarget } from "../browser/lensTabModel";
import { brainOf } from "../browser/brain";

describe("Lens tabs", () => {
  test("a chat opens as a tab in its space and comes to the front", () => {
    const st = openLensTab(EMPTY_LENS_TABS, "chat", "c1", "work", 1);
    expect(inSpace(st, "work").length).toBe(1);
    expect(frontOf(st, "work")?.ref).toBe("c1");
    expect(frontOf(st, "home")).toBeNull();
  });
  test("the same chat twice in one space is one tab", () => {
    let st = openLensTab(EMPTY_LENS_TABS, "chat", "c1", "work", 1);
    st = leave(st, "work");
    st = openLensTab(st, "chat", "c1", "work", 2);
    expect(st.tabs.length).toBe(1);
    expect(frontOf(st, "work")?.ref).toBe("c1");
  });
  test("each space keeps its own Lens tab in front", () => {
    let st = openLensTab(EMPTY_LENS_TABS, "chat", "c1", "work", 1);
    st = openLensTab(st, "chat", "c2", "home", 2);
    expect(frontOf(st, "work")?.ref).toBe("c1");
    expect(frontOf(st, "home")?.ref).toBe("c2");
    st = leave(st, "work");
    expect(frontOf(st, "work")).toBeNull();
    expect(frontOf(st, "home")?.ref).toBe("c2");
  });
  test("closing the tab in front shows the page tab again", () => {
    let st = openLensTab(EMPTY_LENS_TABS, "chat", "c1", "work", 1);
    const id = st.tabs[0].id;
    st = closeLensTab(st, id);
    expect(st.tabs.length).toBe(0);
    expect(frontOf(st, "work")).toBeNull();
  });
  test("picking another chat in the list points this tab at it, or goes to its tab", () => {
    let st = openLensTab(EMPTY_LENS_TABS, "chat", "c1", "work", 1);
    const a = st.tabs[0].id;
    st = retarget(st, a, "c2");
    expect(st.tabs[0].ref).toBe("c2");
    st = openLensTab(st, "chat", "c3", "work", 2);
    const b = frontOf(st, "work")!.id;
    st = focus(st, a);
    st = retarget(st, a, "c3");
    expect(frontOf(st, "work")?.id).toBe(b);
  });
  test("tabs in a deleted space go", () => {
    let st = openLensTab(EMPTY_LENS_TABS, "chat", "c1", "gone", 1);
    st = prune(st, ["work"], () => true);
    expect(st.tabs.length).toBe(0);
  });
});

describe("chat list groups", () => {
  const now = new Date(2026, 11, 7, 15, 0).getTime();
  const day = 86_400_000;
  const c = (id: string, at: number, title = id) => ({ id, title, at, items: [] });
  test("Today, Yesterday, Previous 7 days, Previous 30 days, then months", () => {
    const g = chatGroups([c("a", now - 60_000), c("b", now - day), c("c", now - 3 * day), c("d", now - 20 * day), c("e", new Date(2026, 6, 2).getTime()), c("f", new Date(2025, 2, 1).getTime())], now);
    expect(g.map((x) => x.label)).toEqual(["Today", "Yesterday", "Previous 7 days", "Previous 30 days", "July", "March 2025"]);
  });
  test("search keeps matching chats", () => {
    const g = chatGroups([c("a", now, "Flights to Porto"), c("b", now, "Dinner")], now, "porto");
    expect(g[0].chats.map((x) => x.id)).toEqual(["a"]);
  });
});

describe("brain", () => {
  const prov = (over: object) => ({ id: "ollama", kind: "local", label: "Ollama", available: true, model: "m", is_local: true, needs_key: false, has_key: false, ...over });
  const st = (active: string, providers: object[], privacy = "local_only") => ({ active, privacy, providers }) as never;
  test("unknown until the status arrives", () => expect(brainOf(null, "", {})).toEqual({ ready: false, why: "unknown" }));
  test("Lens Magic off asks for an AI", () => expect(brainOf(st("off", [prov({})]), "", {}).ready).toBe(false));
  test("Offline commands can't answer", () => expect(brainOf(st("script", [prov({ id: "script", kind: "script" })]), "", {})).toMatchObject({ ready: false, why: "offline-only" }));
  test("a local model is ready", () => expect(brainOf(st("ollama", [prov({})]), "", {})).toMatchObject({ ready: true, local: true }));
  test("the browser's own pick needs its key", () => {
    expect(brainOf(st("ollama", [prov({})]), "gemini", {})).toMatchObject({ ready: false, why: "needs-key" });
    expect(brainOf(st("ollama", [prov({})], "ask_each_time"), "gemini", { gemini: true })).toMatchObject({ ready: true, name: "Gemini" });
  });
  test("a setting in the way is not ready: the first ask would be refused", () => {
    // Lens Magic off: every ask is refused, even with a key.
    expect(brainOf(st("off", [prov({})], "allow_cloud"), "claude", { claude: true })).toMatchObject({ ready: false, why: "magic-off", engine: "claude" });
    // Local only blocks a cloud AI but never the model on this PC.
    expect(brainOf(st("ollama", [prov({})]), "groq", { groq: true })).toMatchObject({ ready: false, why: "local-only", engine: "groq" });
    expect(brainOf(st("ollama", [prov({})]), "local", {})).toMatchObject({ ready: true, local: true });
  });
  test("Claude on your plan answers in the chat once Claude Code is set up", () => {
    const ok = { installed: true, npmOnly: false, signedIn: true, otherSignIn: false };
    // Not checked yet doesn't block: a failed ask says what's missing.
    expect(brainOf(st("ollama", [prov({})]), "claude-code", {})).toMatchObject({ ready: false, why: "local-only", engine: "claude-code" });
    expect(brainOf(st("ollama", [prov({})], "ask_each_time"), "claude-code", {}, ok)).toEqual({ ready: true, name: "Claude", local: false });
    expect(brainOf(st("ollama", [prov({})], "ask_each_time"), "claude-code", {}, { ...ok, signedIn: false })).toMatchObject({ ready: false, why: "plan-setup", engine: "claude-code" });
    expect(brainOf(st("ollama", [prov({})], "ask_each_time"), "claude-code", {}, { ...ok, installed: false })).toMatchObject({ ready: false, why: "plan-setup" });
    expect(brainOf(st("off", [prov({})]), "claude-code", {})).toMatchObject({ ready: false, why: "magic-off" });
  });
});

describe("Lens apps as tabs (2026-12-09)", () => {
  test("an app from the Lens apps grid opens as a tab once per space, and the Store does too", () => {
    let st = openLensTab(EMPTY_LENS_TABS, "app", "calculator", "work", 1);
    st = openLensTab(st, "app", "calculator", "work", 2);
    expect(inSpace(st, "work").length).toBe(1);
    st = openLensTab(st, "app", STORE_TAB, "work", 3);
    expect(frontOf(st, "work")?.ref).toBe(STORE_TAB);
    expect(inSpace(st, "work").map((t) => t.kind)).toEqual(["app", "app"]);
  });
  test("its name is the app's, and the Store is the Lens Store", () => {
    const st = openLensTab(EMPTY_LENS_TABS, "app", "timer", "work", 1);
    const t = frontOf(st, "work")!;
    expect(lensTabTitle(t, [], undefined, (id) => (id === "timer" ? "Timer" : undefined))).toBe("Timer");
    expect(lensTabTitle({ ...t, ref: STORE_TAB }, [])).toBe("Lens Store");
  });
});
