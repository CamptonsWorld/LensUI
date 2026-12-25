// A command picked in Lens search (the Top Bar's, the Dock's or the Launcher's). Search closes as it
// runs, so the page you were on is in front again. If it couldn't be done, the Top Bar's search comes
// back and says why, and the others say it in a notification. So does a command whose result you can't
// see, such as an alarm. A window you asked to have read is read out by Lens Voice.
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { AI_EVENTS, aiRunIntent, type AiDeltaEvent, type AiDoneEvent, type Intent } from "./client";
import { ranLine } from "./follow";
import { tellsOfWatching } from "./intent";
import { quiet } from "../failsafe/calls";
import { toast } from "../ui/toastBus";
import { voiceReadOut } from "../voice/contract";

/** Where it was typed. */
export type SearchPlace = "palette" | "dock" | "launcher";

/** Commands that leave nothing on the screen to see, that say how to go back, or that are several, of which one may not have worked. One that shows something says nothing while its ring is there to be seen. */
const TELLS = ["set_alarm", "change_timer", "start_timer", "tell_when", "when_do", "when_ask", "waiting", "catch_up", "app_volume", "switch_sound", "set_radio", "desktop_icons", "hide_taskbar", "change_setting", "pin_app", "show_app", "several", "run_routine"];

export const tells = (intent: Intent): boolean => TELLS.includes(intent.action) || tellsOfWatching(intent);

const notice = (text: string): Promise<unknown> =>
  invoke("push_notification_cmd", { title: "Lens", body: text, appName: "Lens", category: "answer" }).catch(quiet);

export async function runFromSearch(intent: Intent, from: SearchPlace): Promise<void> {
  const comeBack = async (why: string): Promise<void> => {
    if (from !== "palette") return void (await notice(why));
    await invoke("open_surface", { label: "palette" }).catch(quiet);
    toast.error(why);
  };
  let id = "";
  let over = false;
  const offs: (() => void)[] = [];
  const said = new Map<string, string>();
  const ended = new Map<string, AiDoneEvent>();
  const finish = (d: AiDoneEvent) => {
    if (over) return;
    over = true;
    offs.splice(0).forEach((off) => off());
    const text = said.get(d.id)?.trim() ?? "", ran = ranLine(text);
    // When no step of a routine worked, why is in its list.
    if (d.error) void comeBack(ran === text ? d.error : ran);
    else if (intent.action === "read_app" && text) voiceReadOut(text).catch((e: unknown) => comeBack(String(e)));
    else if (text && tells(intent)) void notice(ran);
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
