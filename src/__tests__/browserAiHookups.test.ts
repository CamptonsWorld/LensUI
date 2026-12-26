// Lens Browser › AI: "Use your AI" and "Let your AI apps use Lens Browser" (src/browser/hookups.ts).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { CHAT_MAX_TOKENS, ENGINES, copySteps, desktopStep, engineRequest, isEngine, isPlan, magicPatch, patchNote, rowState } from "../browser/hookups";

const status = (o: { installed?: boolean; connected?: boolean; current?: boolean; on?: boolean; seen?: boolean }) => ({
  serverOn: o.on ?? true,
  state: { desktopInstalled: o.installed ?? true, desktopConnected: o.connected ?? true, desktopCurrent: o.current ?? true, codeInstalled: false, codePath: null, codeConnected: false, codeCurrent: false },
  seen: o.seen ? [{ client: "claude-desktop", lastSeenMs: 1 }] : [],
  presetDesktop: null,
  presetCode: null,
}) as any;

describe("Use your AI", () => {
  test("Lens, Claude, Claude plan, ChatGPT and Gemini first, then OpenRouter, Groq and Mistral under More", () => {
    expect(ENGINES.map((e) => e.name)).toEqual(["Lens", "Claude", "Claude plan", "ChatGPT", "Gemini", "OpenRouter", "Groq", "Mistral"]);
    expect(ENGINES.filter((e) => e.more).map((e) => e.id)).toEqual(["openrouter", "groq", "mistral"]);
    expect(engineRequest("groq")).toEqual({ provider: "cloud", cloud_preset: "groq" });
  });

  test("the browser's pick becomes per-ask overrides; empty follows Lens Magic", () => {
    expect(engineRequest("")).toEqual({});
    expect(engineRequest(undefined)).toEqual({});
    expect(engineRequest("skynet")).toEqual({});
    expect(engineRequest("local")).toEqual({ provider: "local" });
    expect(engineRequest("claude")).toEqual({ provider: "claude", claude_via: "key" });
    expect(engineRequest("chatgpt")).toEqual({ provider: "cloud", cloud_preset: "openai" });
    expect(engineRequest("gemini")).toEqual({ provider: "cloud", cloud_preset: "gemini" });
    expect(isEngine("gemini") && !isEngine("openai")).toBe(true);
  });

  test("Lens Magic is turned on, and Local only becomes Ask each time for a cloud pick", () => {
    expect(magicPatch("local", { enabled: true, privacy: "local_only" })).toBeNull();
    expect(magicPatch("local", { enabled: false, privacy: "local_only" })).toEqual({ enabled: true });
    expect(magicPatch("gemini", { enabled: true, privacy: "local_only" })).toEqual({ privacy: "ask_each_time" });
    expect(magicPatch("claude", { enabled: true, privacy: "allow_cloud" })).toBeNull();
    expect(patchNote(magicPatch("chatgpt", { enabled: false, privacy: "local_only" }))).toBe("This turns on Lens Magic and sets sending pages to Ask each time.");
    expect(patchNote(null)).toBe("");
  });

  test("Claude on your plan answers right here, through Claude Code (ORION, 2026-12-09)", () => {
    // The saved id stays "claude-code", so an older pick now answers in the chat.
    expect(engineRequest("claude-code")).toEqual({ provider: "claude", claude_via: "plan" });
    expect(isPlan("claude-code") && !isPlan("claude") && !isPlan("")).toBe(true);
    const plan = ENGINES.find((e) => e.id === "claude-code")!;
    expect(plan.sub).toContain("Answers right here");
    expect(plan.key).toBeUndefined();
    expect(rowState(plan, "", {}, false)).toBe("ready");
    // It sends the ask from this PC, so Local only becomes Ask each time like any cloud AI.
    expect(magicPatch("claude-code", { enabled: true, privacy: "local_only" })).toEqual({ privacy: "ask_each_time" });
    expect(magicPatch("claude-code", { enabled: false, privacy: "allow_cloud" })).toEqual({ enabled: true });
  });

  test("nothing in the chat opens another app with the question typed", () => {
    const panel = readFileSync(new URL("../browser/AgentPanel.tsx", import.meta.url), "utf8");
    expect(panel).not.toContain("handoff");
    expect(panel).not.toContain("Press Enter there");
    expect(readFileSync(new URL("../browser/hookups.ts", import.meta.url), "utf8")).not.toMatch(/handoff: true/);
  });

  test("the browser chat asks for room for code", () => {
    expect(CHAT_MAX_TOKENS).toBe(8192);
    const src = readFileSync("src/browser/AgentPanel.tsx", "utf8");
    expect(src.match(/max_tokens: CHAT_MAX_TOKENS/g)?.length).toBe(2);
  });

  test("Stop ends a page task wherever it is: nothing more is read, asked or run", () => {
    const panel = readFileSync("src/browser/AgentPanel.tsx", "utf8").replace(/\r\n/g, "\n");
    const turn = panel.slice(panel.indexOf("const runTurn = useCallback"), panel.indexOf("const addVerb"));
    const read = turn.indexOf('pageRead<PageSnapshot>("snapshot")');
    const stopped = "if (stops.current !== before) return;";
    expect(turn.indexOf(stopped)).toBeLessThan(read); // after the pause
    expect(turn.lastIndexOf(stopped)).toBeGreaterThan(read); // and after the page was read
    expect(turn.lastIndexOf(stopped)).toBeLessThan(turn.indexOf("await ai.ask("));
    // An answer that comes after Stop runs nothing.
    const late = panel.indexOf("if (askedAt.current !== stops.current) return;");
    expect(late).toBeGreaterThan(0);
    expect(late).toBeLessThan(panel.indexOf("const plan = parsePlan(ai.text);"));
  });

  test("rows say what they need", () => {
    const [lens, claude, , , gemini] = ENGINES;
    expect(rowState(claude, "claude", {}, false)).toBe("in-use");
    expect(rowState(claude, "", {}, false)).toBe("needs-key");
    expect(rowState(gemini, "", { gemini: true }, false)).toBe("ready");
    expect(rowState(lens, "", {}, false)).toBe("no-model");
    expect(rowState(lens, "", {}, true)).toBe("ready");
  });
});

describe("Let your AI apps use Lens Browser", () => {
  test("Claude Desktop's step", () => {
    expect(desktopStep(null).step).toBe("checking");
    expect(desktopStep(status({ installed: false })).step).toBe("missing");
    expect(desktopStep(status({ connected: false })).step).toBe("connect");
    expect(desktopStep(status({ current: false })).step).toBe("fix");
    expect(desktopStep(status({ on: false })).step).toBe("off");
    expect(desktopStep(status({ seen: true }))).toEqual({ step: "connected", line: "Connected. Claude has used Lens." });
  });

  test("copy steps run this copy of Lens's connector", () => {
    const [gemini, chatgpt] = copySteps('C:\\Lens\\"lens-ui.exe"', ["--mcp-stdio"]);
    expect(JSON.parse(gemini.text)).toEqual({ mcpServers: { "lens-ui": { command: "C:\\Lens\\lens-ui.exe", args: ["--mcp-stdio"] } } });
    expect(gemini.where).toContain(".gemini\\settings.json");
    expect(chatgpt.text).toBe('codex mcp add lens-ui -- "C:\\Lens\\lens-ui.exe" --mcp-stdio');
  });

  test("the browser's asks carry the pick, and the AI section renders the hookups", () => {
    const agent = readFileSync("src/browser/AgentPanel.tsx", "utf8");
    // Page task, right-click ask, /organise and the chat answer: every one answers right here.
    expect(agent.match(/\.\.\.engineRequest\(engineRef\.current\)/g)?.length).toBe(4);
    expect(readFileSync("src/browser/AiPanel.tsx", "utf8")).toContain("<AiHookups");
    // Nothing is written to Claude's file without the hash of the file the person was shown.
    const ui = readFileSync("src/browser/AiHookups.tsx", "utf8");
    expect(ui).toContain('invoke<Gen.ClaudeConfigPreview>("mcp_install_claude_desktop", { confirmHash: null })');
    expect(ui).toContain("{ confirmHash: preview.hash }");
  });
});
