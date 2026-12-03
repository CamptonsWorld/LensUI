// Ask the AI the person picked in Lens Magic for one text answer (a pet spec, or a pet's name). Uses the same
// ai_ask path and lens://ai/* events as every other Lens Magic ask, with no tools. Resolves with the whole reply,
// or rejects (AI off, not ready, declined, an error, or no answer in time) so the studio can fall back to the
// keyword map instead of leaving a dead box.

import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { aiAsk, aiCancel, aiConfirmTool, aiStatus, AI_EVENTS, CONSENT_TOOL, type AiDeltaEvent, type AiDoneEvent, type AiToolProposalEvent, type ProviderInfo } from "../../ai/client";
import { pickAiProvider } from "./studio";
import { quiet } from "../../ui/oops";

export interface AskOptions {
  /** Under "Ask each time", a cloud AI waits for the person's OK before the words leave this PC. */
  onConsent?: (provider: ProviderInfo) => Promise<boolean>;
  timeoutMs?: number;
  /** The answer so far, as it streams in (the pet chat shows it growing). */
  onDelta?: (soFar: string) => void;
}

/** The provider the studio would use right now, or null (AI off, the built-in script, or not ready). */
export async function petAiProvider(): Promise<ProviderInfo | null> {
  // Lens Core not answering means no AI to ask: the studio falls back to the keyword map.
  const status = await aiStatus().then(
    (s) => s,
    () => null,
  );
  return pickAiProvider(status);
}

export async function askPetAi(prompt: string, opts: AskOptions = {}): Promise<string> {
  const provider = await petAiProvider();
  if (!provider) throw new Error("No AI is on in Lens Magic.");
  let id: string | null = null;
  let out = "";
  const early: { kind: "delta" | "done" | "proposal"; payload: { id: string } }[] = [];
  const stops: UnlistenFn[] = [];
  let timer = 0;
  return new Promise<string>((resolve, reject) => {
    let settled = false;
    const finish = (err: Error | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      stops.forEach((s) => s());
      if (err) {
        if (id) aiCancel(id).catch(quiet);
        reject(err);
      } else resolve(out);
    };
    const handle = (kind: "delta" | "done" | "proposal", payload: { id: string }) => {
      if (id === null) return void early.push({ kind, payload });
      if (payload.id !== id) return;
      if (kind === "delta") {
        out += (payload as AiDeltaEvent).text ?? "";
        opts.onDelta?.(out);
      }
      else if (kind === "done") {
        const d = payload as AiDoneEvent;
        if (d.error) finish(new Error(d.error));
        else finish(null);
      } else {
        const p = payload as AiToolProposalEvent;
        if (p.tool !== CONSENT_TOOL) {
          // A pet ask has no tools; anything else is declined.
          aiConfirmTool(p.call_id, false, p.approval_token).catch(quiet);
          return;
        }
        // The clock stops while the person decides.
        window.clearTimeout(timer);
        const ask = opts.onConsent ? opts.onConsent(provider) : Promise.resolve(false);
        ask
          .then((ok) => {
            aiConfirmTool(p.call_id, ok, p.approval_token).catch(quiet);
            if (!ok) finish(new Error("Not sent."));
            else timer = window.setTimeout(() => finish(new Error("No answer in time.")), opts.timeoutMs ?? 60000);
          })
          .catch(() => finish(new Error("Not sent.")));
      }
    };
    (async () => {
      stops.push(await listen<AiDeltaEvent>(AI_EVENTS.delta, (e) => handle("delta", e.payload)));
      stops.push(await listen<AiDoneEvent>(AI_EVENTS.done, (e) => handle("done", e.payload)));
      stops.push(await listen<AiToolProposalEvent>(AI_EVENTS.toolProposal, (e) => handle("proposal", e.payload)));
      timer = window.setTimeout(() => finish(new Error("No answer in time.")), opts.timeoutMs ?? 60000);
      id = await aiAsk({ prompt, context: {}, provider: provider.id, allow_tools: false });
      for (const e of early.splice(0)) handle(e.kind, e.payload);
    })().catch((e) => finish(e instanceof Error ? e : new Error(String(e))));
  });
}
