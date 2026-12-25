// Lens Buddy: one talk, for a window. The talk itself is run by TalkRunner (runner.ts), which has no
// React in it and is tested as it ships. This hook keeps one runner for as long as the Buddy is on
// screen, hands it the newest ports and choices, and tells React when the talk changes.
import { useEffect, useMemo, useSyncExternalStore } from "react";
import type { ShowNews, ShowWord, WatchNews } from "../../types/generated";
import type { BuddyEngine } from "../engine";
import type { Offer, TalkState } from "./machine";
import type { BuddySound } from "../sounds";
import type { Called, TalkPorts } from "./ports";
import { TalkRunner, type TalkOptions } from "./runner";
import type { Where } from "./session";

export type { TalkOptions } from "./runner";

export interface Talk {
  state: TalkState;
  /** The same as of this moment: a question that was only just asked is in it before React has drawn it. */
  now: () => TalkState;
  /** Says something to the Buddy, as typed. */
  send: (text: string) => void;
  /** Says what the person said to it by name somewhere else in Lens. */
  called: (said: Called) => void;
  /** Something is about to be said. */
  ready: () => void;
  /** Opens the microphone. Call it straight from a click or a key press. */
  listen: () => void;
  /** Closes the microphone and sends what was heard. */
  listenDone: () => void;
  /** Says the last answer aloud again. Call it straight from a click or a key press. */
  again: () => void;
  /** Says a line in a voice of its own, to hear how that sounds. It is no part of the talk. */
  sample: (line: string, sound: BuddySound) => void;
  /** Stops whatever it is doing: listening, thinking or speaking. With none of those, what they do together. */
  stop: () => void;
  /** Ends what they do together, without a word: nobody can see it any more. */
  over: () => void;
  /** How far they are with that this moment, or null. */
  where: () => Where | null;
  /** Puts back what the last answer did. */
  undo: () => void;
  /** Opens the place the last answer is about, and marks it. */
  show: () => void;
  /** Does what the last answer offered. */
  doIt: () => void;
  /** How it goes on with something that Lens shows them in an app. */
  shown: (news: ShowNews) => void;
  /** How it goes with what Lens watches them do. */
  learns: (news: WatchNews) => void;
  /** The ring that they asked for goes. */
  unring: () => void;
  /** "Next", "Do it for me" or "Stop", to a step that an AI shows them. */
  toStep: (word: ShowWord) => void;
  /** Forgets the talk. */
  clear: () => void;
  /** Shows a line of its own, without a sound. */
  greet: (text: string) => void;
  /** Says a line by itself, aloud, with what it can do about that. False: not now, so it has to be shown another way. */
  announce: (text: string, offer?: Offer | null) => boolean;
  /** This place has a microphone the Buddy can use. */
  canListen: boolean;
  /** This place has a voice the Buddy can use. */
  canSpeak: boolean;
}

export function useTalk(engine: BuddyEngine, ports: TalkPorts, options: TalkOptions): Talk {
  // The ports and the choices change without the talk starting over: a voice can arrive a moment
  // after the window, and the name can be changed mid-talk.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const runner = useMemo(() => new TalkRunner(engine, ports, options), [engine]);
  runner.ports = ports;
  runner.options = options;
  useEffect(() => runner.close, [runner]);
  const state = useSyncExternalStore(runner.watch, runner.now, runner.now);
  return {
    state,
    now: runner.now,
    send: runner.send,
    called: runner.called,
    ready: runner.ready,
    listen: runner.listen,
    listenDone: runner.listenDone,
    again: runner.again,
    sample: runner.sample,
    stop: runner.stop,
    over: runner.over,
    where: runner.where,
    undo: runner.undo,
    show: runner.show,
    doIt: runner.doIt,
    shown: runner.shown,
    learns: runner.learns,
    unring: runner.unring,
    toStep: runner.toStep,
    clear: runner.clear,
    greet: runner.greet,
    announce: runner.announce,
    canListen: ports.listen !== null,
    canSpeak: ports.speak !== null,
  };
}
