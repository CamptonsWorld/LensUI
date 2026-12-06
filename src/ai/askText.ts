// One text answer from Lens Magic, with no tools, for features that need the words back in Lens
// (page translation in Lens Browser). A local model is used when one is running; otherwise the AI
// picked in Settings › Lens Magic. Under "Ask each time" a cloud AI's consent step is declined here,
// so nothing leaves the PC from a background ask: the caller says so instead.
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { aiAsk, aiCancel, aiConfirmTool, aiStatus, AI_EVENTS, CONSENT_TOOL, type AiDeltaEvent, type AiDoneEvent, type AiToolProposalEvent } from "./client";
import { chooseProvider } from "../music/translate";
import { quiet } from "../ui/oops";

// The `quiet` catches below are clean-up after an ask that has already ended (cancel, decline):
// the caller has its answer or its error by then.
export async function askText(prompt: string, opts: { timeoutMs?: number; reason?: string } = {}): Promise<string> {
  let status: Awaited<ReturnType<typeof aiStatus>> | null;
  try {
    status = await aiStatus();
  } catch {
    // No status means no AI to ask: chooseProvider says so in words the caller shows.
    status = null;
  }
  const { provider, reason } = chooseProvider(status);
  if (!provider) throw new Error(opts.reason ? reason.replace("to translate lyrics", opts.reason) : reason);
  let id: string | null = null;
  let out = "";
  const early: { kind: "delta" | "done" | "proposal"; payload: { id: string } }[] = [];
  const stops: UnlistenFn[] = [];
  return new Promise<string>((resolve, reject) => {
    let settled = false;
    let timer = 0;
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
      if (kind === "delta") out += (payload as AiDeltaEvent).text ?? "";
      else if (kind === "done") {
        const d = payload as AiDoneEvent;
        finish(d.error ? new Error(d.error) : null);
      } else {
        const p = payload as AiToolProposalEvent;
        aiConfirmTool(p.call_id, false, p.approval_token).catch(quiet);
        if (p.tool === CONSENT_TOOL) finish(new Error(`${provider.label} asks each time before page text leaves this PC. Start a local model, or allow it in Settings › Lens Magic.`));
      }
    };
    (async () => {
      stops.push(await listen<AiDeltaEvent>(AI_EVENTS.delta, (e) => handle("delta", e.payload)));
      stops.push(await listen<AiDoneEvent>(AI_EVENTS.done, (e) => handle("done", e.payload)));
      stops.push(await listen<AiToolProposalEvent>(AI_EVENTS.toolProposal, (e) => handle("proposal", e.payload)));
      timer = window.setTimeout(() => finish(new Error("Lens Magic didn't answer in time.")), opts.timeoutMs ?? 90000);
      id = await aiAsk({ prompt, context: {}, provider: provider.id, allow_tools: false, claude_via: "key" });
      // Timed out while the ask was still starting: stop it now that it has a name.
      if (settled) return void aiCancel(id).catch(quiet);
      for (const e of early.splice(0)) handle(e.kind, e.payload);
    })().catch((e) => finish(e instanceof Error ? e : new Error(String(e))));
  });
}
