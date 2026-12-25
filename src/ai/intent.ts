/**
 * Pure routing for the palette and Dock "Ask" field: decide whether a query is a command (ask the backend's
 * ai_intent for a one-key "Do it"), a question (offer "Ask AI"), or neither (normal search only).
 */
import { BUDDY_ON, PC_CONTROL_ON } from "../features";
import { AI_TOOLS, SAID_TOOLS } from "./contract";
import type { AiIntent } from "./surfaceApi";

export type QueryRoute =
  /** "ai: …", "/ask …", "@ai …": go straight to the Ask panel; hide normal results. */
  | { kind: "ask-exclusive"; prompt: string }
  /** Imperative phrasing ("turn on night light", "move spotify to workspace 2"): try ai_intent first. */
  | { kind: "command"; text: string }
  /**
   * Question phrasing ("why is…", "how do I…", ends with "?"): show "Ask AI" near the top.
   * `nicely`: it may be a command that starts like a question ("can you mute Spotify?", "when the
   * download is done, shut down the PC"), so try ai_intent too. `points`: it may be about something in
   * an app that Lens can show ("what's this button?", "where is Bold in Word?"), and nothing else counts.
   */
  | { kind: "question"; prompt: string; nicely?: true; points?: true }
  /** Anything else of 3+ words: "Ask AI" goes to the bottom, above web search. */
  | { kind: "maybe"; prompt: string }
  | { kind: "none" };

const ASK_PREFIX = /^(?:ai:|ask:|\/ask\b|@ai\b|@claude\b)\s*/i;

const COMMAND_VERBS = [
  "open", "launch", "start", "close", "quit", "kill", "end", "turn", "switch", "set", "change", "make",
  "enable", "disable", "toggle", "mute", "unmute", "play", "pause", "resume", "skip", "next", "previous",
  "move", "send", "snap", "tile", "maximize", "maximise", "minimize", "minimise", "hide", "show", "lock",
  "dim", "brighten", "increase", "decrease", "raise", "lower", "volume", "brightness", "remind", "schedule",
  "rename", "pin", "unpin", "focus", "go", "take", "screenshot", "record", "empty", "restart", "sleep",
  "keep", "stop", "put", "use", "more", "less", "bigger", "smaller", "louder", "quieter", "reduce", "unhide", "restore",
  "wake", "cancel", "add", "remove", "reboot", "shut", "log", "sign", "bring", "visit", "google", "search", "arrange",
  "organise", "organize", "tidy", "split", "freeze", "no",
];

/** Verbs for another app's window ("click Save", "type hello in Notepad"), where this Lens has that. */
const APP_VERBS = ["click", "doubleclick", "press", "type", "scroll", "read", "select", "copy", "paste", "save"];

/**
 * Commands that don't start with a verb: "bigger text", "wifi off", "next song". Lens reads whole
 * sentences, so when it is this sure one is meant. A name or a file stays a result.
 */
const STAYS_A_RESULT = ["open_app", "switch_app", "search_files", "calculate", "convert", "use_app", "read_app"];
/** Several things in one sentence, each of them a command (src-tauri/src/ai/mod.rs SEVERAL). */
const SEVERAL = "several";
export const speaksForItself = (intent: AiIntent): boolean =>
  intent.confidence >= (intent.action === SEVERAL ? SURE : 0.9) && !STAYS_A_RESULT.includes(intent.action);

/** Words that say something on their own while Lens watches what somebody does, and nothing at other times. */
const WHILE_WATCHING = /^(?:done|finished|both)[.!]?$/i;

/** Whether to ask Lens Core what a query means: two words or more, and not a question, unless it may be a polite command. */
export function worthReading(route: QueryRoute, query: string, apps: boolean = PC_CONTROL_ON): boolean {
  if (route.kind === "command" || (apps && WHILE_WATCHING.test(query.trim()))) return true;
  if (route.kind === "question") return route.nicely === true || route.points === true;
  return (route.kind === "maybe" || route.kind === "none") && !RESERVED.test(query.trim()) && /\S\s+\S/.test(query);
}

/** Whether what Lens Core read is shown as a command for this query. */
export function isCommand(route: QueryRoute, query: string, intent: AiIntent, apps: boolean = PC_CONTROL_ON): boolean {
  if (intent.args?._not_here === true) return false;
  if (route.kind === "command") return true;
  if (route.kind === "question") return (route.nicely === true || (route.points === true && intent.action === "show_app")) && intent.confidence >= SURE;
  return worthReading(route, query, apps) && speaksForItself(intent);
}

/**
 * What somebody says while Lens watches them do something, and about what it learned (src-tauri/src/ai/mod.rs WATCH). The bar
 * that is up then says what came of it, or a Buddy does; only when neither is there, or there is more to say, it has to be told.
 */
export const tellsOfWatching = (intent: AiIntent): boolean => intent.action === "watch_me" && intent.args?.shows !== true;

/** A step in another app, or one that reads its window out (src-tauri/src/ai/mod.rs USE_APP, READ_APP). */
const forAnApp = (intent: AiIntent): boolean => intent.action === "use_app" || intent.action === "read_app";

/**
 * Whether a command goes above the results. "press release" can be a search as easily as a button,
 * so a step in another app does only when it names one that is open; otherwise it waits below. So
 * does one Lens isn't sure of.
 */
export const leads = (intent: AiIntent): boolean =>
  intent.confidence >= INTENT_CONFIRM_THRESHOLD && (intent.action !== "use_app" || typeof intent.args?.app === "string");

const QUESTION_WORDS = [
  "what", "why", "how", "who", "when", "where", "which", "is", "are", "can", "could", "should", "would",
  "will", "was", "were", "has", "does", "do", "did", "explain", "summarise", "summarize", "translate", "write", "draft", "rewrite",
  "fix", "help", "tell", "compare", "describe", "define",
];

/**
 * Prefixes owned by other palette features. Never route these to AI:
 * ">" shell, "?" web search, "=" calculator.
 */
const RESERVED = /^[>?=]/;

/** "Can you mute Spotify?", "hey Lens, could you please open Notepad". */
const ASKED_NICELY = /^(?:hey\s+lens,?\s+)?(?:please\s+)?(?:can|could|would|will)\s+you\s+(?=\S)/i;
/** "Do the weekly report", "do it now": they start like "do I need an umbrella". */
const DOES = /^do\s+(?:the|my|it|that|this|them)\b/i;
/** "Tell me when the download is done", "when Blender closes, pause the music", "what are you waiting for". */
const WAITS = /^(?:hey\s+lens,?\s+)?(?:please\s+)?(?:(?:tell|warn|notify|alert|ping)\s+me\s+|when\s+|what\s+(?:are\s+(?:you|we)|is\s+lens)\s+waiting)/i;
/** "What did I miss", "what's my day like", "do I have anything on tomorrow" (src-tauri/src/ai/day.rs). */
const YOUR_DAY =
  /\b(?:miss(?:ed)?|my\s+(?:day|calendar|schedule|agenda|diary|plans?)|while\s+(?:i|we)|(?:on|have|got|doing|up|happening|planned|scheduled|plans?|schedule|agenda|calendar|anything|something)\b.*\b(?:today|tomorrow)|(?:today|tomorrow)\s+look(?:ing)?)\b/i;

/** "Buddy, what's the time?", "ask Pip to dance": may be said to Lens Buddy by name (src-tauri/src/buddy/called.rs). */
const CALLS = /^(?:(?:hey|hi|hello|okay|ok|yo|dear),?\s+\S|(?:ask|tell)\s+\S+\s+\S|[^\s,]+(?:\s[^\s,]+)?,\s*\S)/i;

/** "What's this button?", "which app is this?", "how do I print in Word?": Lens Core knows whether it is one of these (src-tauri/src/pc/show.rs). */
const POINTS = /^(?:hey\s+lens,?\s+)?(?:what|which|whose|who|where|how)\b/i;

export function routeQuery(raw: string, apps: boolean = PC_CONTROL_ON, buddy: boolean = BUDDY_ON): QueryRoute {
  const q = raw.trim();
  if (!q || RESERVED.test(q)) return { kind: "none" };
  const pre = q.match(ASK_PREFIX);
  if (pre) return { kind: "ask-exclusive", prompt: q.slice(pre[0].length).trim() };

  const lower = q.toLowerCase();
  const tokens = lower.split(/\s+/);
  const first = tokens[0].replace(/[^a-z]/g, "");

  const asked = q.endsWith("?") || QUESTION_WORDS.includes(first);
  if (ASKED_NICELY.test(q) || (tokens.length >= 3 && (WAITS.test(q) || DOES.test(q) || (asked && YOUR_DAY.test(q))))) return { kind: "question", prompt: q, nicely: true };
  if (q.endsWith("?") || (QUESTION_WORDS.includes(first) && tokens.length >= 3))
    return { kind: "question", prompt: q, ...(buddy && CALLS.test(q) ? { nicely: true as const } : apps && POINTS.test(q) ? { points: true as const } : {}) };
  // Two words are enough for a command ("mute volume", "lock pc"); one word is just a search.
  if ((COMMAND_VERBS.includes(first) || (apps && APP_VERBS.includes(first))) && tokens.length >= 2) return { kind: "command", text: q };
  if (tokens.length >= 3) return { kind: "maybe", prompt: q };
  return { kind: "none" };
}

/** Intents below this confidence are shown as a suggestion that needs Enter twice, never one-key. */
export const INTENT_CONFIRM_THRESHOLD = 0.75;
/** From here Lens takes something said in another way (a polite question, several things at once) as a command. */
const SURE = 0.8;
/** Intents below this are ignored and the query falls back to "Ask AI". */
export const INTENT_MIN = 0.4;

/** Actions that change or remove something get a second-Enter confirmation even at high confidence. */
const RISKY_ACTION = /(close|quit|kill|end|delete|remove|empty|restart|shutdown|shut_down|sleep|lock|uninstall|send)/i;

/** What a command does: its action, or each one's when several things were asked in one sentence. */
const actionsOf = (intent: AiIntent): readonly string[] => (Array.isArray(intent.args?.steps) ? intent.args.steps : [intent.action]);

/** Lens's own approval card asks before this one runs, so search doesn't ask as well. */
const lensAsks = (action: string): boolean => (AI_TOOLS[action] ?? SAID_TOOLS[action]) === "confirm";

export interface IntentDecision {
  show: boolean;
  /** Needs a second Enter (or a click on "Do it") before running. */
  confirm: boolean;
  title: string;
  subtitle: string;
}

export function decideIntent(intent: AiIntent | null | undefined): IntentDecision {
  if (!intent || !intent.action || intent.confidence < INTENT_MIN)
    return { show: false, confirm: false, title: "", subtitle: "" };
  const does = actionsOf(intent);
  const confirm = intent.confidence < INTENT_CONFIRM_THRESHOLD || does.some((a) => RISKY_ACTION.test(a) && !lensAsks(a));
  return { show: true, confirm, title: intent.summary || intent.action, subtitle: confirm ? `Lens action · ${Math.round(intent.confidence * 100)}% sure · Enter twice to run` : `${kindOf(intent, does)} · Enter to run` };
}

/** What a row says a command is. */
function kindOf(intent: AiIntent, does: readonly string[]): string {
  const asks = does.some(lensAsks);
  if (intent.action === SEVERAL) return asks ? `${does.length} steps, and Lens asks before some of them` : `${does.length} steps`;
  if (forAnApp(intent)) return "In the app you had open";
  if (intent.action === "run_routine") return "Your routine";
  return asks ? "Lens asks you first" : "Lens action";
}
