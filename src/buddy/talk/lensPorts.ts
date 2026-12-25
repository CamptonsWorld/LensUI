// Lens Buddy: a talk inside Lens. The brain is Lens Magic's own way of asking (src/ai/client.ts),
// routed to the AI the person picked exactly as Lens Chat routes an agent's. Its tools are off unless
// the person lets the Buddy do things on this PC (act.ts). Claude
// on the person's Claude plan is one of them: Lens Core runs their own Claude Code headless for it
// (brains.ts, planPort.ts). The voice is Lens Voice's (src/voice/contract.ts): it speaks through
// Windows and reports each word.
//
// Listening is Lens Voice's too: it opens its own microphone for one sentence and hands this window
// the words instead of reading them as a command (src-tauri/src/voice/dictate.rs). Its switch, its
// mute and its key all still hold.
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  AI_EVENTS, aiAsk, aiCancel, aiIntent, aiPcIntent, aiRunIntent, aiTalkOver, aiTalkReady,
  type AiDeltaEvent, type AiDoneEvent, type AiToolProposalEvent, type AiToolResultEvent, type Intent,
} from "../../ai/client";
import { logFail, quiet } from "../../failsafe/calls";
import { PC_CONTROL_ON } from "../../features";
import { placeOf } from "../../guide/settingPlaces";
import type { ShowAnswer, ShowNews, UndoneAll } from "../../types/generated";
import {
  VOICE_EVENTS, voiceDictate, voiceListTtsVoices, voiceSay, voiceStopSpeaking, type SpokenVoice, type VoiceDictationEvent, type VoiceKeyAct, type VoiceSpeechEvent,
} from "../../voice/contract";
import { magicGet, magicRunRoutine, magicSave, matchRoutine, newId, runnable } from "../../lensmagic/magicApi";
import { languageLabel, sortedVoices, voiceLabel } from "../../voice/voices";
import { mannerOf, windowsId } from "../sounds";
import type { ActPlan, ActPort, ActStep } from "./act";
import { BRAIN_ROUTE, BUDDY_BRAINS } from "./brains";
import { lensGuide } from "./lensGuide";
import { lensWalk } from "./lensWalk";
import { lensTell } from "./lensTell";
import { wordMs, wordsOf } from "./machine";
import { lensPlanPort } from "./planPort";
import type { AskRequest, Called, ListenHandlers, ListenMore, ShowPort, SpeakOptions, TalkPorts, VoiceChoice } from "./ports";
import { voiceboxName, voiceboxSay, voiceboxVoices } from "./voicebox";
import { copyText } from "../save";
import { lensWallpaper, lensWallpaperPicture } from "../wallpaper";

/** A clip or a sticker, as a file to paste: Lens Core keeps it for a day and puts it on the clipboard (src-tauri/src/buddy/sticker.rs). */
async function copyFile(name: string, file: Blob): Promise<boolean> {
  try {
    const bytes = await new Promise<string>((got, failed) => {
      const reader = new FileReader();
      reader.onload = () => got(String(reader.result).replace(/^[^,]*,/, ""));
      reader.onerror = () => failed(reader.error);
      reader.readAsDataURL(file);
    });
    // Lens Core gives it the ending that goes with what it is.
    await invoke("buddy_copy_file", { name: name.replace(/\.\w+$/, ""), bytes });
    return true;
  } catch (e) {
    logFail("Lens Buddy", "put a file on the clipboard")(e);
    return false;
  }
}

/** How long to wait for Windows speech to report a word before showing the words by a guess. */
export const SPEECH_WAIT_MS = 1500;
const NOTHING_HEARD = "I didn't catch that. Try again.";
const NO_MIC = "The microphone couldn't be opened.";

/**
 * Follows one of Lens Core's requests from start to end: its words, and its steps when `onStep` is
 * given. `start` asks for it and gives back its id. Stopping it cancels the request in Lens Core.
 */
function follow(start: () => Promise<string>, onText: (soFar: string) => void, signal: AbortSignal, onStep?: (step: ActStep) => void): Promise<string> {
  let text = "";
  let id = "";
  // What arrives before Lens Core has said which request is this one. Other windows' requests are
  // in here too, so all of it is kept until this one's id is known. The end is told last.
  const early: { id: string; last: boolean; tell: () => void }[] = [];
  return new Promise<string>((resolve, reject) => {
    const offs: (() => void)[] = [];
    let over = false;
    // Stopped by the person. Once the answer is whole there is nothing left to stop, so a later
    // stop (of the voice saying it, say) asks Lens Core for nothing.
    const stopped = () => {
      if (over) return;
      if (id) aiCancel(id).catch(logFail("Lens Buddy", "stop the answer"));
      end(() => reject(new Error("Stopped.")));
    };
    const end = (how: () => void) => {
      if (over) return;
      over = true;
      signal.removeEventListener("abort", stopped);
      offs.splice(0).forEach((off) => off());
      how();
    };
    if (signal.aborted) {
      end(() => reject(new Error("Stopped.")));
      return;
    }
    signal.addEventListener("abort", stopped, { once: true });
    const hear = <T extends { id: string }>(event: string, tell: (payload: T) => void, last = false) =>
      listen<T>(event, ({ payload }) => {
        if (!id) early.push({ id: payload.id, last, tell: () => tell(payload) });
        else if (payload.id === id && !over) tell(payload);
      }).then((un) => {
        if (over) un();
        else offs.push(un);
      });
    const heard = [
      hear<AiDeltaEvent>(AI_EVENTS.delta, (d) => {
        text += d.text;
        onText(text);
      }),
      hear<AiDoneEvent>(AI_EVENTS.done, (d) => end(() => (d.error ? reject(new Error(d.error)) : resolve(text))), true),
    ];
    if (onStep) {
      heard.push(
        hear<AiToolProposalEvent>(AI_EVENTS.toolProposal, (p) => {
          const waits = p.risk === "confirm";
          // No window the Buddy is in draws the card itself.
          if (waits) invoke<void>("approval_show").catch(logFail("Lens Buddy", "bring up Needs your OK"));
          // What an AI shows somebody comes with the ring, in its own words.
          const shows = p.tool === "lens_pc_show";
          onStep({ line: shows && !waits ? "" : p.summary, waits, ...(shows ? { shows } : {}) });
        }),
        hear<AiToolResultEvent>(AI_EVENTS.toolResult, (r) => onStep({ line: "", waits: false, undo: r.undo_id })),
      );
    }
    Promise.all(heard)
      .then(() => (over ? null : start()))
      .then((rid) => {
        if (rid === null) return;
        id = rid;
        if (over) {
          aiCancel(id).catch(quiet);
          return;
        }
        const mine = early.splice(0).filter((e) => e.id === id);
        for (const last of [false, true]) for (const e of mine) if (e.last === last && !over) e.tell();
      })
      .catch((err: unknown) => end(() => reject(err instanceof Error ? err : new Error(String(err)))));
  });
}

/**
 * One streamed answer from the brain the person picked. No hand-off: the answer comes back here.
 * Lens's tools are offered only when the person lets the Buddy do things; each step then passes the
 * same rules and approval cards as in Lens Magic.
 */
const ask = ({ prompt, about, brain, talk, acts, onStep }: AskRequest, onText: (soFar: string) => void, signal: AbortSignal): Promise<string> =>
  follow(() => aiAsk({ prompt, context: about ? { selection: about } : {}, ...BRAIN_ROUTE[brain], allow_tools: acts === true, handoff: false, ...(talk ? { talk } : {}) }), onText, signal, onStep);

/** Claude on a Claude plan stays open between the asks of a talk. If it can't start, the ask itself says why. */
const keep: TalkPorts["keep"] = {
  ready: (talk, acts) => void aiTalkReady(talk, acts).catch(logFail("Lens Buddy", "start Claude Code")),
  over: (id) => void aiTalkOver(id).catch(logFail("Lens Buddy", "end Claude Code")),
};

/** Below this Lens is guessing, and the brain gets the words instead. */
const SURE = 0.8;
const isSum = (i: Intent): boolean => i.action === "calculate" || i.action === "convert";
/** What Lens is waiting for, and calling it off. Asked and stopped, whatever the Buddy may do. */
const isWait = (i: Intent): boolean => i.action === "waiting";

/** What a routine came to, in one line for a bubble and a voice. Lens Core reports a line for each step. */
export function routineLine(name: string, text: string): string {
  const steps = text.split("\n").filter((l) => /^[✓✗] /.test(l));
  const missed = steps.filter((l) => l.startsWith("✗")).map((l) => l.slice(2).trim());
  if (!missed.length) return `${name} is done.`;
  return `${name} did ${steps.length - missed.length} of ${steps.length} steps. ${missed.join(" ")}`;
}

/** The person's own Lens Magic routines (Settings › Lens Magic): run by name, or listed. */
async function routineAsked(say: string): Promise<ActPlan | null> {
  const all = runnable((await magicGet().catch(quiet)) ?? null);
  if (/^(what (are my|routines do i have|routines are there)|(show|list|tell me)( me)?( my| the)?|my)( routines)?[.?!]*$/i.test(say) && /routines/i.test(say)) {
    const line = all.length ? `You have ${all.map((r) => r.name).join(", ")}. Say a name to run it.` : "You have none yet. Tell me what to do, then say \"remember that as\" and a name.";
    return { summary: "List your routines", run: async () => line };
  }
  const one = matchRoutine(say, all);
  if (!one) return null;
  return { summary: `Run ${one.name}`, run: async (onStep, signal) => routineLine(one.name, await follow(() => magicRunRoutine(one.id), () => undefined, signal, onStep)) };
}

const MAX_ROUTINES = 30;

/** Turned up and down all day: nobody needs the way to these. */
const EVERYDAY = ["set_volume", "change_volume", "set_mute", "app_volume", "switch_sound", "set_brightness", "change_brightness", "switch_workspace"];

/** Commands with no model: first for another app ("click Save"), then for Lens and Windows ("dark mode"). */
const act: ActPort = {
  read: async (say, acts) => {
    const routine = acts ? await routineAsked(say) : null;
    if (routine) return routine;
    const plan = (acts ? await aiPcIntent(say) : null) ?? (await aiIntent(say));
    // "Ask Buddy to dance", said to it: it would only be asked again. And what it shows, it is asked for first (`shows`).
    if (!plan || plan.action === "ask_buddy" || plan.action === "show_app" || !(acts || isSum(plan) || isWait(plan))) return null;
    const guess = plan.confidence < SURE;
    if (guess && plan.args._not_here !== true) return null;
    const run: ActPlan["run"] = (onStep, signal) => follow(() => aiRunIntent(plan), () => undefined, signal, onStep);
    if (plan.action === "read_app") return { summary: plan.summary, noted: `${plan.summary} to you.`, run };
    const place = EVERYDAY.includes(plan.action) ? undefined : placeOf(plan.action, plan.args);
    return { summary: plan.summary, repeats: !guess && !isSum(plan) && !isWait(plan), ...(guess ? { guess } : {}), ...(place ? { place } : {}), run };
  },
  callOff: async (say) => {
    const plan = await aiIntent(say);
    if (!plan || !isWait(plan) || plan.args.do !== "stop") return null;
    return follow(() => aiRunIntent(plan), () => undefined, new AbortController().signal);
  },
  undo: async (ids) => {
    return (await invoke<UndoneAll>("control_undo_all", { ids: [...ids] })).text;
  },
  keep: async (name, steps) => {
    const store = await magicGet();
    const same = (n: string) => n.toLowerCase() === name.toLowerCase();
    if (runnable(store, true).some((r) => same(r.name))) return `You already have a routine called ${name}. Pick another name.`;
    if (store.routines.length >= MAX_ROUTINES) return `You have ${MAX_ROUTINES} routines. Delete one in Settings › Lens Magic first.`;
    await magicSave({ ...store, routines: [...store.routines, { id: newId("r", store.routines.map((r) => r.id)), name, steps: [...steps] }] });
    return `${name} is saved: ${steps.join(", then ")}. Say "run ${name}" and I'll do it again.`;
  },
};

/** Lens Core looks and puts the ring up (src-tauri/src/control/lens/shows.rs). How it goes on with one is told to every window. */
export const lensShows: ShowPort = {
  show: (say, typed, need) => invoke<ShowAnswer | null>("pc_show", { say, typed, need }),
  word: (id, word) => void invoke<boolean>("pc_show_say", { id, word }).catch(logFail("Lens Buddy", "say something to the ring")),
  heard: (on) => {
    let over = false;
    const off = listen<ShowNews>("lens://pc/show", ({ payload }) => {
      if (!over) on(payload);
    });
    off.catch(logFail("Lens Buddy", "follow what is shown"));
    return () => {
      over = true;
      off.then((stop) => stop()).catch(quiet);
    };
  },
};

/**
 * Says a line through Lens Voice. Lens Voice names each line it says and reports that line's words;
 * only this line's are followed, so something else Lens says can't move the Buddy's mouth. Where
 * Windows speech reports no words, they are shown by a guess.
 */
function lensVoiceSpeak(text: string, { onWord, onSound, signal, ...sound }: SpeakOptions): Promise<void> {
  return new Promise<void>((resolve) => {
    let off = () => {};
    let timer: number | undefined;
    /** The line's own number, once Lens Voice has given it one. */
    let line: number | null = null;
    const early: VoiceSpeechEvent[] = [];
    let reported = false;
    let over = false;
    // Stopped by the person. Lens Voice has one voice: once this line is over, a late stop must
    // not cut off whatever Lens is saying next, so it does nothing.
    const stopped = () => {
      if (over) return;
      voiceStopSpeaking().catch(logFail("Lens Buddy", "stop speaking"));
      end();
    };
    const end = () => {
      if (over) return;
      over = true;
      signal.removeEventListener("abort", stopped);
      window.clearTimeout(timer);
      off();
      resolve();
    };
    const all = wordsOf(text);
    const guess = (i: number) => {
      if (over || reported) return;
      if (i >= all.length) {
        end();
        return;
      }
      onWord(i);
      timer = window.setTimeout(() => guess(i + 1), wordMs(all[i]));
    };
    const heard = (e: VoiceSpeechEvent) => {
      if (over) return;
      // A stop names no line: it ends whichever one was being said, and by now that is this one.
      const stopped = e.done && e.interrupted;
      if (!stopped && e.id !== line) return;
      reported = true;
      window.clearTimeout(timer);
      if (e.done) end();
      else if (e.sound) onSound?.(e.sound);
      else onWord(e.word);
    };
    // Stopped before it began: nothing is said, and nobody is left waiting.
    if (signal.aborted) {
      end();
      return;
    }
    signal.addEventListener("abort", stopped, { once: true });
    listen<VoiceSpeechEvent>(VOICE_EVENTS.speech, (e) => {
      // Until the line has its number, its first words wait. A stop heard this early belongs to
      // the line before it, so it is not kept.
      if (line === null) {
        if (!e.payload.interrupted) early.push(e.payload);
      } else heard(e.payload);
    })
      .then((un) => {
        off = un;
        if (over) un();
      })
      .catch(logFail("Lens Buddy", "follow the spoken words"));
    voiceSay(text, mannerOf(sound)).then(
      (id) => {
        line = id;
        early.splice(0).forEach(heard);
        if (!over && !reported) timer = window.setTimeout(() => guess(0), SPEECH_WAIT_MS);
      },
      (e: unknown) => {
        // No voice on this PC, or speech is off: the words still appear, at a reading pace.
        logFail("Lens Buddy", "speak the answer")(e);
        guess(0);
      },
    );
  });
}

/** Shows a line's words one by one at a reading pace, for a voice that does not say where it is. */
function paceWords(text: string, { onWord, signal }: SpeakOptions): Promise<void> {
  return new Promise<void>((resolve) => {
    const all = wordsOf(text);
    let timer: number | undefined;
    const end = () => {
      window.clearTimeout(timer);
      signal.removeEventListener("abort", end);
      resolve();
    };
    const next = (i: number) => {
      if (signal.aborted || i >= all.length) return end();
      onWord(i);
      timer = window.setTimeout(() => next(i + 1), wordMs(all[i]));
    };
    signal.addEventListener("abort", end, { once: true });
    next(0);
  });
}

/**
 * Says a line. A Voicebox voice, when one is chosen and Voicebox is running on this PC, says it
 * itself; otherwise, and whenever Voicebox does not take the line, Lens Voice says it.
 */
async function speak(text: string, opts: SpeakOptions): Promise<void> {
  const name = voiceboxName(opts.voice);
  if (name && (await voiceboxSay(text, name, opts.signal))) return paceWords(text, opts);
  if (opts.signal.aborted) return;
  return lensVoiceSpeak(text, opts);
}

/** A Windows voice as a choice, with its language where that isn't the person's own. */
const windowsVoice = ({ name, language }: SpokenVoice): VoiceChoice => ({ id: windowsId(name), label: voiceLabel(name), line: languageLabel(language) });

/** Every voice this PC has: Windows' newer ones and Voicebox's at once, and a moment later those only its older speech has. */
async function findVoices(more?: (voices: readonly VoiceChoice[]) => void): Promise<readonly VoiceChoice[]> {
  const windows = (older: boolean) =>
    voiceListTtsVoices(older).then((all) => sortedVoices(all, navigator.languages).map(windowsVoice), (e: unknown) => {
      logFail("Lens Buddy", "list the voices")(e);
      return [];
    });
  const [newer, made] = await Promise.all([windows(false), voiceboxVoices()]);
  if (more) void windows(true).then((all) => all.length > newer.length && more([...all, ...made]));
  return [...newer, ...made];
}

let turns = 0;

/** Only what Lens Core sends to this very window. The studio and the Buddy on the desktop can both be
 * open, and a plain `listen` hears what was sent to the other one too. */
const toThisWindow = () => ({ target: getCurrentWindow().label });

/** Opens Lens Voice's microphone for one sentence. What it hears comes here as words and runs nothing. */
function listenOnce(on: ListenHandlers, { follow: hands = false }: ListenMore = {}): { stop: () => void; drop: () => void } {
  const turn = ++turns;
  let over = false;
  let off: (() => void) | undefined;
  const end = () => {
    over = true;
    off?.();
  };
  const heard = (e: VoiceDictationEvent) => {
    if (over || e.turn !== turn) return;
    if (e.kind === "partial") {
      on.partial(e.text);
      return;
    }
    end();
    if (e.kind === "kept") on.kept(e.text);
    else if (e.kind === "trouble") on.trouble(e.line, e.text);
    else if (e.text) on.final(e.text);
    // Nobody pressed anything, so hearing nothing is no trouble: the talk just rests.
    else if (hands) on.kept("");
    else on.trouble(NOTHING_HEARD);
  };
  // Closing waits for the opening, so a quick press can't leave the microphone open behind it.
  const opened = listen<VoiceDictationEvent>(VOICE_EVENTS.dictation, (e) => heard(e.payload), toThisWindow()).then((un) => {
    off = un;
    if (over) un();
    else return voiceDictate(turn, hands ? "follow" : "start");
  });
  opened.catch((e: unknown) => {
    if (over) return;
    end();
    on.trouble(typeof e === "string" ? e : NO_MIC);
  });
  const close = (step: "send" | "drop") => void opened.then(() => voiceDictate(turn, step)).catch(logFail("Lens Buddy", "close the microphone"));
  return {
    stop: () => {
      if (!over) close("send");
    },
    drop: () => {
      if (over) return;
      end();
      close("drop");
    },
  };
}

/** The key Lens Voice is held with talks to the Buddy while its window is in front (Lens Core decides). */
function holdKey(on: { start: () => void; send: () => void; cancel: () => void }): () => void {
  let over = false;
  let off: (() => void) | undefined;
  const heard = ({ payload }: { payload: VoiceKeyAct }) => {
    if (payload === "start") on.start();
    else if (payload === "send") on.send();
    else if (payload === "cancel") on.cancel();
  };
  listen<VoiceKeyAct>(VOICE_EVENTS.key, heard, toThisWindow())
    .then((un) => {
      off = un;
      if (over) un();
    })
    .catch(logFail("Lens Buddy", "follow the voice key"));
  return () => {
    over = true;
    off?.();
  };
}

/**
 * "Buddy, tell me a joke" in Lens search or to Lens Voice. Lens Core says that there is something, and
 * the window fetches it: one that has only just opened, because it was called, finds it waiting.
 */
function called(on: (said: Called) => void): () => void {
  let over = false;
  const fetch = () => {
    invoke<Called | null>("buddy_called")
      .then((said) => said && !over && on(said))
      .catch(logFail("Lens Buddy", "hear what was said to it"));
  };
  const off = listen("lens://buddy/called", fetch, toThisWindow());
  off.then(fetch).catch(logFail("Lens Buddy", "hear its name"));
  return () => {
    over = true;
    off.then((stop) => stop()).catch(quiet);
  };
}

/** The talk ports for a Lens window. */
export function lensTalkPorts(): TalkPorts {
  return {
    brains: BUDDY_BRAINS,
    plan: lensPlanPort(),
    ask,
    keep,
    act,
    guide: lensGuide,
    walk: lensWalk,
    shows: PC_CONTROL_ON ? lensShows : null,
    tell: lensTell,
    wallpaper: lensWallpaper,
    wallpaperPicture: lensWallpaperPicture,
    copy: copyText,
    copyFile,
    now: () => new Date().toLocaleString([], { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit" }),
    speak,
    voices: [],
    voiceLine: "Lens Voice is the voice chosen in Settings › Hands-free › Voice.",
    findVoices,
    listen: listenOnce,
    holdKey,
    called,
  };
}
