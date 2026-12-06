// AI inside a Lens doc (docs/plans/browser-workspace.md §5): "Write with Lens" streams an answer into
// the page through Lens Magic's plumbing (ai_ask) on the browser's AI pick; "Ask Claude" hands the
// doc to Claude's own app (claude_via "app", typed, never sent for you).
import type { AiRequest } from "../ai/contract";
import { engineRequest } from "./hookups";
import { oops } from "./oops";

/** Streams an answer; resolves with the whole text. `onText` gets the text so far. */
export async function writeWithLens(prompt: string, engine: string | undefined, onText: (t: string) => void, signal?: { stop: boolean }): Promise<string> {
  const { aiAsk, listenAiEvents, aiCancel } = await import("../ai/client");
  let out = "";
  let id: string | null = null;
  const early: { id: string; kind: string; text?: string }[] = [];
  let finish: () => void = () => {};
  const done = new Promise<void>((r) => (finish = r));
  // Listen first, so no early words are lost while the ask starts.
  const un = await listenAiEvents((ev) => {
    const e = { id: ev.payload.id, kind: ev.kind, text: (ev.payload as { text?: string }).text };
    if (!id) return void early.push(e);
    take(e);
  });
  const take = (e: { id: string; kind: string; text?: string }) => {
    if (e.id !== id) return;
    if (e.kind === "delta" && e.text) {
      out += e.text;
      onText(out);
    }
    if (e.kind === "done" || e.kind === "error") finish();
  };
  try {
    const req: AiRequest = { prompt, context: {}, allow_tools: false, ...engineRequest(engine) };
    id = await aiAsk(req);
    early.splice(0).forEach(take);
    const stop = new Promise<void>((r) => {
      const t = window.setInterval(() => {
        if (signal?.stop) {
          window.clearInterval(t);
          r();
        }
      }, 150);
      void done.then(() => window.clearInterval(t));
    });
    await Promise.race([done, stop, new Promise((r) => window.setTimeout(r, 120000))]);
    if (signal?.stop) void aiCancel(id).catch(oops("stop Lens writing"));
  } finally {
    un();
  }
  return out;
}

/** Opens Claude's app with the ask typed (Lens never signs in to a Claude plan). */
export async function askClaudeApp(prompt: string): Promise<void> {
  const { aiAsk } = await import("../ai/client");
  await aiAsk({ prompt, context: {}, provider: "claude", claude_via: "app", allow_tools: false, handoff: true });
}
