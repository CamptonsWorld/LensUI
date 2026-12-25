// Lens Buddy: the studio's camera and microphone, as Lens Core allows them (sense.ts).
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { logFail, quiet } from "../failsafe/calls";
import { type Sense, SenseError, type SensePort, isWhyOff } from "./sense";

export function lensSense(): SensePort {
  // One at a time, so an off and the on right after it arrive in that order.
  let last: Promise<unknown> = Promise.resolve();
  const say = (what: Sense, on: boolean): Promise<void> => {
    const said = last.catch(quiet).then(() => invoke<void>("buddy_sense", { what, on }));
    last = said;
    return said;
  };
  return {
    on: (what) =>
      say(what, true).catch((e: unknown) => {
        throw new SenseError(isWhyOff(e) ? e : null);
      }),
    off: (what) => void say(what, false).catch(logFail("Lens Buddy", `turn the ${what} off`)),
    ended(heard) {
      const off = listen<string>("lens://buddy/sense", ({ payload: why }) => heard(isWhyOff(why) ? why : "late"));
      off.catch(logFail("Lens Buddy", "follow its camera and microphone"));
      return () => void off.then((stop) => stop()).catch(quiet);
    },
  };
}
