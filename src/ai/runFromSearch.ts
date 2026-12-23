// A command picked in Lens search. Search closes as it runs, so the page you were on is in front
// again; if it couldn't be done, search comes back and says why. A window you asked to have read is
// read out by Lens Voice.
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { AI_EVENTS, aiRunIntent, type AiDeltaEvent, type AiDoneEvent, type Intent } from "./client";
import { quiet } from "../failsafe/calls";
import { toast } from "../ui/toastBus";
import { voiceSay } from "../voice/contract";

async function comeBack(why: string): Promise<void> {
  await invoke("open_surface", { label: "palette" }).catch(quiet);
  toast.error(why);
}

export async function runFromSearch(intent: Intent): Promise<void> {
  let id = "";
  let over = false;
  const offs: (() => void)[] = [];
  const said = new Map<string, string>();
  const ended = new Map<string, AiDoneEvent>();
  const finish = (d: AiDoneEvent) => {
    if (over) return;
    over = true;
    offs.splice(0).forEach((off) => off());
    const text = said.get(d.id)?.trim() ?? "";
    if (d.error) void comeBack(d.error);
    else if (intent.action === "read_app" && text) voiceSay(text).catch((e: unknown) => comeBack(String(e)));
  };
  try {
    offs.push(await listen<AiDeltaEvent>(AI_EVENTS.delta, ({ payload: p }) => void said.set(p.id, (said.get(p.id) ?? "") + p.text)));
    offs.push(
      await listen<AiDoneEvent>(AI_EVENTS.done, ({ payload: p }) => {
        // Everything runs so fast that the end can come before Lens Core has given the request's id.
        if (!id) ended.set(p.id, p);
        else if (p.id === id) finish(p);
      }),
    );
    id = await aiRunIntent(intent);
    const early = ended.get(id);
    if (early) finish(early);
  } catch (e) {
    over = true;
    offs.splice(0).forEach((off) => off());
    void comeBack(String(e));
  }
}
