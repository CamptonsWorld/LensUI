// Lens Chat agents: a named contact (Lumina, Christopher) that talks through the AI the person
// picked. The persona and the primer travel with each ask; the reply streams back into the chat.
// Wave 2 moves the persona into the backend (AiRequest.persona) so each agent keeps its own AI
// and model; until then an agent uses the AI chosen in Settings › Lens Magic.
import { listen } from "@tauri-apps/api/event";
import { aiAsk, AI_EVENTS, type AiDeltaEvent, type AiDoneEvent } from "../ai/client";
import { AI_NAMES, transcript, type AgentAi, type Avatar, type Chat, type Contact } from "./model";
import { AGENT_PRIMER } from "./primer";

export interface AgentProfile extends Contact {
  kind: "agent";
  ai: AgentAi;
  /** Personality in the person's words ("calm, funny, explains code slowly"). */
  about?: string;
}

/** What each AI needs to connect, said plainly (docs/plans/lens-chat.md §4.1). */
export const AI_ROUTES: Record<AgentAi, { title: string; how: string; action: string; url?: string }> = {
  chatgpt: { title: "ChatGPT", how: "Sign in with your ChatGPT account in the browser. Your plan covers it.", action: "Sign in with ChatGPT" },
  claude: { title: "Claude", how: "Paste a key from the Claude Console, or use Claude's own app with Lens connected.", action: "Get a Claude key", url: "https://console.anthropic.com/settings/keys" },
  gemini: { title: "Gemini", how: "Paste a free key from Google AI Studio.", action: "Get a Gemini key", url: "https://aistudio.google.com/apikey" },
  local: { title: "On this PC", how: "Uses Ollama or LM Studio on this PC. Nothing leaves it.", action: "Find models" },
  lens: { title: "Lens", how: "Built in. Answers quick things without any setup.", action: "Use Lens" },
};

export function newAgent(ai: AgentAi, name?: string, avatar?: Avatar): AgentProfile {
  const n = (name ?? "").trim() || AI_NAMES[ai];
  return {
    id: `agent-${n.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now().toString(36)}`,
    kind: "agent",
    name: n.slice(0, 24),
    ai,
    avatar: avatar ?? { kind: "initials" },
    presence: "online",
  };
}

/** What a profile change by the agent itself may touch. Anything else is ignored. */
export interface SelfChange {
  name?: string;
  avatar?: Avatar;
  about?: string;
}

/**
 * An agent changes its own name or face by ending a reply with one line:
 *   lens-chat: {"avatar": {"kind": "icon", "icon": "bot", "color": "#155e75"}}
 * Photos must be ones the person already picked (photo src starting with "lens-photo:"), so a
 * model can't put an image from the web on someone's screen. Returns the reply without the line.
 */
export function readSelfChange(reply: string): { text: string; change: SelfChange | null } {
  const m = reply.match(/\n?^lens-chat:(.*)$/m);
  if (!m) return { text: reply, change: null };
  const text = reply.replace(m[0], "").trimEnd();
  try {
    const raw = JSON.parse(m[1].trim()) as Record<string, unknown>;
    const change: SelfChange = {};
    if (typeof raw.name === "string" && raw.name.trim()) change.name = raw.name.trim().slice(0, 24);
    if (typeof raw.about === "string") change.about = raw.about.slice(0, 200);
    const a = raw.avatar as Record<string, unknown> | undefined;
    if (a && typeof a === "object") {
      const color = typeof a.color === "string" && /^#[0-9a-f]{6}$/i.test(a.color) ? a.color : undefined;
      if (a.kind === "initials") change.avatar = { kind: "initials", color, text: typeof a.text === "string" ? a.text.slice(0, 2).toUpperCase() : undefined };
      else if (a.kind === "icon" && ["person", "group", "bot", "pet"].includes(String(a.icon))) change.avatar = { kind: "icon", icon: a.icon as "bot", color };
      else if (a.kind === "pet" && typeof a.petId === "string") change.avatar = { kind: "pet", petId: a.petId };
      else if (a.kind === "photo" && typeof a.src === "string" && a.src.startsWith("lens-photo:")) change.avatar = { kind: "photo", src: a.src };
    }
    return { text, change: Object.keys(change).length ? change : null };
  } catch {
    return { text, change: null };
  }
}

export function personaText(agent: Contact): string {
  return [
    `You are ${agent.name}, a character the person made in Lens Chat${agent.ai ? ` (talking through ${AI_NAMES[agent.ai]})` : ""}.`,
    agent.about ? `Your personality, in their words: ${agent.about}` : "",
    AGENT_PRIMER,
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** How each agent's AI maps onto Lens Magic's providers. ChatGPT uses the OpenAI key until
 *  Sign in with ChatGPT lands (wave 2); Gemini uses the Gemini key. */
export const PROVIDER: Record<AgentAi, { provider: string; cloud_preset?: string }> = {
  chatgpt: { provider: "cloud", cloud_preset: "openai" },
  claude: { provider: "claude" },
  gemini: { provider: "cloud", cloud_preset: "gemini" },
  local: { provider: "local" },
  lens: { provider: "script" },
};

/** Streams one reply. `onText` gets the text so far; resolves with the whole reply. */
export async function askAgent(chat: Chat, ask: string, onText: (t: string) => void): Promise<string> {
  const agent = chat.contact;
  const prompt = `${personaText(agent)}\n\nThe chat so far:\n${transcript(chat)}\n\n${ask}`;
  let text = "";
  let id = "";
  const early: { delta: AiDeltaEvent[]; done: AiDoneEvent | null } = { delta: [], done: null };
  return new Promise<string>((resolve, reject) => {
    let offD = () => {};
    let offE = () => {};
    const finish = (d: AiDoneEvent) => {
      offD();
      offE();
      if (d.error) reject(new Error(d.error));
      else resolve(text);
    };
    const onDelta = (d: AiDeltaEvent) => {
      text += d.text;
      onText(text);
    };
    Promise.all([
      listen<AiDeltaEvent>(AI_EVENTS.delta, (e) => (id ? e.payload.id === id && onDelta(e.payload) : early.delta.push(e.payload))),
      listen<AiDoneEvent>(AI_EVENTS.done, (e) => (id ? e.payload.id === id && finish(e.payload) : (early.done = e.payload))),
    ])
      .then(([d, e]) => {
        offD = d;
        offE = e;
        const route = agent.ai ? PROVIDER[agent.ai] : undefined;
        return aiAsk({ prompt, context: {}, provider: route?.provider, cloud_preset: route?.cloud_preset, model: agent.model || undefined, allow_tools: false, handoff: false });
      })
      .then((rid) => {
        id = rid;
        early.delta.filter((d) => d.id === id).forEach(onDelta);
        if (early.done?.id === id) finish(early.done);
      })
      .catch((err) => {
        offD();
        offE();
        reject(err);
      });
  });
}

export const MAGIC_ASKS = {
  suggest: "Write one short reply I could send next, in my voice. Only the reply.",
  sum: "Sum up this chat in three short lines.",
};
