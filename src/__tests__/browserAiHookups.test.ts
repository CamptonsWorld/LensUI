// Lens Browser › AI: "Use your AI" and "Let your AI apps use Lens Browser" (src/browser/hookups.ts).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { CHAT_MAX_TOKENS, ENGINES, copySteps, desktopStep, engineRequest, handoffNote, isEngine, isHandoff, magicPatch, patchNote, rowState } from "../browser/hookups";

const status = (o: { installed?: boolean; connected?: boolean; current?: boolean; on?: boolean; seen?: boolean }) => ({
  serverOn: o.on ?? true,
  state: { desktopInstalled: o.installed ?? true, desktopConnected: o.connected ?? true, desktopCurrent: o.current ?? true, codeInstalled: false, codePath: null, codeConnected: false, codeCurrent: false },
  seen: o.seen ? [{ client: "claude-desktop", lastSeenMs: 1 }] : [],
  presetDesktop: null,
  presetCode: null,
}) as any;

describe("Use your AI", () => {
  test("Lens, Claude, Claude Code, ChatGPT and Gemini first, then OpenRouter, Groq and Mistral under More", () => {
    expect(ENGINES.map((e) => e.name)).toEqual(["Lens", "Claude", "Claude Code", "ChatGPT", "Gemini", "OpenRouter", "Groq", "Mistral"]);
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

  test("Claude Code opens typed asks there, and says the answer stays there", () => {
    expect(engineRequest("claude-code", true)).toEqual({ provider: "claude", claude_via: "code", handoff: true });
    // Asks Lens writes itself (page tasks, tab sorting) need an answer here, so they never hand off.
    expect(engineRequest("claude-code")).toEqual({ provider: "claude", claude_via: "code" });
    expect(engineRequest("claude", true)).toEqual({ provider: "claude", claude_via: "key" });
    expect(isHandoff("claude-code") && !isHandoff("claude") && !isHandoff("")).toBe(true);
    const code = ENGINES.find((e) => e.id === "claude-code")!;
    expect(code.sub).toContain("The answer stays in Claude Code.");
    expect(code.key).toBeUndefined();
    expect(rowState(code, "", {}, false)).toBe("ready");
    // Lens sends nothing itself, so Local only can stay.
    expect(magicPatch("claude-code", { enabled: true, privacy: "local_only" })).toBeNull();
    expect(magicPatch("claude-code", { enabled: false, privacy: "local_only" })).toEqual({ enabled: true });
  });

  test("a Claude Code hand-off sends only the address Lens may share, and says what stayed behind", () => {
    expect(handoffNote(0, true)).toBeNull();
    expect(handoffNote(2, true)).toBe("Claude Code gets your question and this page's address. The tabs, files and History you mentioned with @ stay in Lens.");
    expect(handoffNote(1, false)).toBe("Claude Code gets your question. The tabs, files and History you mentioned with @ stay in Lens.");
    const panel = readFileSync(new URL("../browser/AgentPanel.tsx", import.meta.url), "utf8");
    const handoff = panel.slice(panel.indexOf("    if (away) {"), panel.indexOf("let pageText = \"\";"));
    // The address comes from Lens's share check (no banks, private or locked Spaces), never the title.
    expect(handoff).toContain("await shareableUrl(page.id)");
    expect(handoff).toContain("url = null; // Lens couldn't check the tab");
    expect(handoff).toContain("context: { url: url || undefined }");
    expect(handoff).not.toContain("window_title");
    expect(handoff).not.toContain("page?.url");
    expect(handoff).toContain("handoffNote(leftOut, !!url)");
    expect(readFileSync(new URL("../browser/api.ts", import.meta.url), "utf8")).toContain('invoke<string | null>("browser_shareable_url", { tab })');
  });

  test("the browser chat asks for room for code", () => {
    expect(CHAT_MAX_TOKENS).toBe(8192);
    const src = readFileSync("src/browser/AgentPanel.tsx", "utf8");
    expect(src.match(/max_tokens: CHAT_MAX_TOKENS/g)?.length).toBe(2);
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
    // Page task, right-click ask and /organise; a chat answer too, where a greeting can go to the
    // model on this PC while answers otherwise live in the Claude app.
    expect(agent.match(/\.\.\.engineRequest\(engineRef\.current\)/g)?.length).toBe(3);
    expect(agent).toContain('...engineRequest(small ? "local" : engineRef.current)');
    expect(readFileSync("src/browser/AiPanel.tsx", "utf8")).toContain("<AiHookups");
    // Nothing is written to Claude's file without the hash of the file the person was shown.
    const ui = readFileSync("src/browser/AiHookups.tsx", "utf8");
    expect(ui).toContain('invoke<Gen.ClaudeConfigPreview>("mcp_install_claude_desktop", { confirmHash: null })');
    expect(ui).toContain("{ confirmHash: preview.hash }");
  });
});
