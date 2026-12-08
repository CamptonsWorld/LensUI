// "Use your AI" and "Let your AI apps use Lens Browser": the words and decisions behind
// AiHookups.tsx, kept pure so they're tested (src/__tests__/browserAiHookups.test.ts).
// Study plan: docs/plans/browser-ai-hookups.md.
//
// The browser asks through Lens Magic's plumbing (ai_ask) with per-ask overrides, so picking
// Claude here doesn't change what the orb or the rest of Lens uses. Keys go to Lens's sealed
// store (ai_set_secret, DPAPI) exactly as in Settings › Lens Magic.
import type { AiRequest, PrivacyMode } from "../ai/contract";
import type { KeyedProvider } from "../ai/client";
import type * as Gen from "../types/generated";

export type EngineId = "local" | "claude" | "claude-code" | "chatgpt" | "gemini" | "openrouter" | "groq" | "mistral";

export interface Engine {
  id: EngineId;
  name: string;
  /** One line: what you get. */
  sub: string;
  /** Lens Magic provider id the ask runs on. */
  provider: "local" | "claude" | "cloud";
  /** Cloud preset for "cloud" asks (src-tauri/src/ai/providers/cloud.rs). */
  preset?: "openai" | "gemini" | "openrouter" | "groq" | "mistral";
  /** The key it needs, if any. */
  key?: KeyedProvider;
  keyName?: string;
  keyUrl?: string;
  /** Listed after the main four (the chat tab's setup shows them under "More"). */
  more?: boolean;
  /** The ask opens in this Claude app, typed and ready, and its answer stays there: nothing comes
   *  back to the chat (src-tauri/src/ai/providers/claude_app.rs). */
  handoff?: "code";
}

export const ENGINES: readonly Engine[] = [
  { id: "local", name: "Lens", sub: "A model on this PC, through Ollama or LM Studio. Pages never leave it.", provider: "local" },
  { id: "claude", name: "Claude", sub: "Anthropic's Claude, on your own API key.", provider: "claude", key: "claude", keyName: "Anthropic API key", keyUrl: "https://console.anthropic.com/settings/keys" },
  { id: "claude-code", name: "Claude Code", sub: "Your question opens in Claude Code, on your Claude plan, to build or change code on this PC. The answer stays in Claude Code.", provider: "claude", handoff: "code" },
  { id: "chatgpt", name: "ChatGPT", sub: "OpenAI's models, on your own API key. Billed apart from a ChatGPT plan.", provider: "cloud", preset: "openai", key: "openai", keyName: "OpenAI API key", keyUrl: "https://platform.openai.com/api-keys" },
  { id: "gemini", name: "Gemini", sub: "Google's Gemini, on a Google AI Studio key. It has a free tier.", provider: "cloud", preset: "gemini", key: "gemini", keyName: "Google AI Studio key", keyUrl: "https://aistudio.google.com/apikey" },
  { id: "openrouter", name: "OpenRouter", sub: "One key for hundreds of models: Llama, DeepSeek, Qwen, Claude, GPT and more.", provider: "cloud", preset: "openrouter", key: "openrouter", keyName: "OpenRouter key", keyUrl: "https://openrouter.ai/keys", more: true },
  { id: "groq", name: "Groq", sub: "Open models, on a Groq key. It has a free tier.", provider: "cloud", preset: "groq", key: "groq", keyName: "Groq API key", keyUrl: "https://console.groq.com/keys", more: true },
  { id: "mistral", name: "Mistral", sub: "Mistral's models, on a Mistral API key.", provider: "cloud", preset: "mistral", key: "mistral", keyName: "Mistral API key", keyUrl: "https://console.mistral.ai/api-keys", more: true },
];

export const OLLAMA_URL = "https://ollama.com/download";

export const isEngine = (x: unknown): x is EngineId => typeof x === "string" && ENGINES.some((e) => e.id === x);
export const engineOf = (id: EngineId): Engine => ENGINES.find((e) => e.id === id) ?? ENGINES[0];

/** Room for a whole answer in the browser's chat: code and long write-ups aren't cut off. Lens
 *  uses the saved setting instead when it's higher. */
export const CHAT_MAX_TOKENS = 8192;

/** The longest question that fits a Claude Code hand-off (claude_app.rs MAX_PROMPT_CHARS). */
export const HANDOFF_MAX_CHARS = 6000;

/** True when the browser's pick opens asks in Claude Code instead of answering in the chat. */
export const isHandoff = (engine: string | undefined): boolean => isEngine(engine) && !!engineOf(engine).handoff;

/** The chat's line after a Claude Code hand-off when the ask @-mentioned tabs, files or History:
 *  only the question (and the open page's address, when Lens may share it) goes to Claude Code.
 *  Null when nothing was left out. Pure. */
export function handoffNote(leftOut: number, pageSent: boolean): string | null {
  if (leftOut <= 0) return null;
  const sent = pageSent ? "your question and this page's address" : "your question";
  return `Claude Code gets ${sent}. The tabs, files and History you mentioned with @ stay in Lens.`;
}

/** The per-ask overrides for the browser's pick. "" or unknown follows Lens Magic. A hand-off
 *  pick (Claude Code) only opens Claude Code for asks the person typed (`typed`); anything else
 *  gets Lens's plain "needs an answer inside Lens" line. Pure. */
export function engineRequest(engine: string | undefined, typed = false): Pick<AiRequest, "provider" | "cloud_preset" | "claude_via" | "handoff"> {
  if (!isEngine(engine)) return {};
  const e = engineOf(engine);
  if (e.handoff) return typed ? { provider: "claude", claude_via: e.handoff, handoff: true } : { provider: "claude", claude_via: e.handoff };
  if (e.provider === "claude") return { provider: "claude", claude_via: "key" };
  if (e.provider === "cloud") return { provider: "cloud", cloud_preset: e.preset };
  return { provider: "local" };
}

/** What Lens Magic must allow before the browser can use `engine`: Magic on, and the cloud not
 *  blocked by Local only (it becomes Ask each time: Lens asks before it sends a page). Null when
 *  nothing needs to change. Pure. */
export function magicPatch(engine: EngineId, ai: { enabled: boolean; privacy: PrivacyMode }): { enabled?: true; privacy?: PrivacyMode } | null {
  const patch: { enabled?: true; privacy?: PrivacyMode } = {};
  if (!ai.enabled) patch.enabled = true;
  // A hand-off sends nothing from Lens: you press Enter in Claude Code. Local only can stay.
  const e = engineOf(engine);
  if (e.provider !== "local" && !e.handoff && ai.privacy === "local_only") patch.privacy = "ask_each_time";
  return Object.keys(patch).length ? patch : null;
}

/** One line under the button, said before anything changes. "" when nothing else changes. */
export function patchNote(patch: ReturnType<typeof magicPatch>): string {
  if (!patch) return "";
  if (patch.enabled && patch.privacy) return "This turns on Lens Magic and sets sending pages to Ask each time.";
  if (patch.enabled) return "This turns on Lens Magic.";
  return "This sets sending pages to Ask each time.";
}

export type RowState = "in-use" | "ready" | "needs-key" | "no-model";

/** Where a row stands. `hasKey` per keyed provider; `localUp` = a model answers on this PC. Pure. */
export function rowState(e: Engine, picked: string | undefined, hasKey: Partial<Record<KeyedProvider, boolean>>, localUp: boolean): RowState {
  if (picked === e.id) return "in-use";
  if (e.key && !hasKey[e.key]) return "needs-key";
  if (e.provider === "local" && !localUp) return "no-model";
  return "ready";
}

// ------------------------------------------------------------------- AI apps using Lens Browser

export type DesktopStep = "checking" | "missing" | "connect" | "fix" | "off" | "connected";

/** Claude Desktop's line and step, from claude_connect_status. Pure. */
export function desktopStep(s: Gen.ClaudeConnectStatus | null): { step: DesktopStep; line: string } {
  if (!s) return { step: "checking", line: "Checking this PC…" };
  if (!s.state.desktopInstalled) return { step: "missing", line: "Claude for Windows isn't on this PC yet." };
  if (!s.state.desktopConnected) return { step: "connect", line: "Ask Claude about the page you have open, or hand it a task in your tabs." };
  if (!s.state.desktopCurrent) return { step: "fix", line: "Claude points at an older copy of Lens." };
  if (!s.serverOn) return { step: "off", line: "Added to Claude, but Connections from AI apps is off." };
  const seen = s.seen.some((c) => c.client === "claude-desktop");
  return { step: "connected", line: seen ? "Connected. Claude has used Lens." : "Connected. Restart Claude once so it loads Lens." };
}

export interface CopyStep {
  id: "gemini" | "chatgpt";
  name: string;
  /** One honest line on what this app can do today. */
  line: string;
  /** Where the text goes. */
  where: string;
  text: string;
}

const exe = (p: string) => p.replace(/"/g, "");

/** Copy-ready setup for apps Lens can't connect by itself. Each runs Lens's connector
 *  (`lens-ui.exe --mcp-stdio`) on this PC. Facts as of 2026-12 (docs/plans/browser-ai-hookups.md):
 *  Gemini CLI reads mcpServers from ~/.gemini/settings.json; the ChatGPT app only reaches MCP
 *  servers on the internet, so OpenAI's Codex is the way in from this PC. */
export function copySteps(command: string, args: string[]): CopyStep[] {
  const cmd = exe(command);
  return [
    {
      id: "gemini",
      name: "Gemini CLI",
      line: "The Gemini app doesn't take tools from your PC yet. Gemini CLI does.",
      where: "Add to %USERPROFILE%\\.gemini\\settings.json, then restart Gemini CLI",
      text: `{\n  "mcpServers": {\n    "lens-ui": { "command": ${JSON.stringify(cmd)}, "args": ${JSON.stringify(args)} }\n  }\n}`,
    },
    {
      id: "chatgpt",
      name: "ChatGPT and Codex",
      line: "The ChatGPT app only connects to servers on the internet, so it can't reach this PC yet. Codex, from OpenAI, can.",
      where: "Run once in a terminal",
      text: `codex mcp add lens-ui -- "${cmd}" ${args.join(" ")}`.trim(),
    },
  ];
}
