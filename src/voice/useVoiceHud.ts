// Binds the voice events to the panel's reducer, and plays Lens Voice's tones: this page is there
// for as long as Voice is on (src/surfaces/VoiceHudSurface.tsx).

import { useEffect, useReducer, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  VOICE_EVENTS,
  voiceAnswer,
  voiceCancel,
  voiceCommands,
  voiceMute,
  voiceStatus,
  voiceStopSpeaking,
  voiceUndo,
  type VoiceApplyEvent,
  type VoiceCommandInfo,
  type VoiceConfig,
  type VoiceHeardEvent,
  type VoiceResultEvent,
  type VoiceStateEvent,
} from "./contract";
import { INITIAL_HUD, hudView, phaseShown, reduceHud, staysFor, type HudButton } from "./hudState";
import { earconFor, playEarcon } from "./sounds";
import { logFail, quiet } from "../failsafe/calls";

/** A card the pointer rested on stays at least this long after it left. */
const AFTER_POINTER_MS = 1500;

export function useVoiceHud() {
  const [state, dispatch] = useReducer(reduceHud, INITIAL_HUD);
  const [commands, setCommands] = useState<VoiceCommandInfo[]>([]);
  const [config, setConfig] = useState<VoiceConfig>();
  const [held, setHeld] = useState(false);
  const phase = useRef(state.phase);
  const wave = useRef(false);
  wave.current = hudView(state).showWave;

  useEffect(() => {
    const uns = [
      listen<VoiceStateEvent>(VOICE_EVENTS.state, (e) => {
        const next = phaseShown(e.payload);
        const ear = earconFor(phase.current, next);
        phase.current = next;
        // Not in a talk: it is one long turn, and its window shows whose turn it is.
        if (ear && e.payload.sounds && !e.payload.conversation) playEarcon(ear);
        dispatch({ kind: "state", payload: e.payload });
      }),
      listen<{ level: number }>(VOICE_EVENTS.level, (e) => {
        if (wave.current) dispatch({ kind: "level", level: e.payload.level });
      }),
      listen<VoiceHeardEvent>(VOICE_EVENTS.heard, (e) => dispatch({ kind: "heard", payload: e.payload })),
      listen<VoiceResultEvent>(VOICE_EVENTS.result, (e) => dispatch({ kind: "result", payload: e.payload })),
      listen<VoiceApplyEvent>(VOICE_EVENTS.apply, (e) => {
        if (e.payload.action === "help") dispatch({ kind: "help", open: e.payload.args.open !== false });
      }),
      // The window lets clicks through outside its cards, so Lens Core says where the pointer is.
      listen<boolean>("lens://notice-pointer", (e) => setHeld(e.payload)),
    ];
    return () => {
      uns.forEach((u) => u.then((f) => f()).catch(quiet));
    };
  }, []);

  // Read when the list opens: what is turned on, and the key that talks, may have changed since.
  const help = state.help;
  useEffect(() => {
    if (!help) return;
    Promise.all([voiceCommands(), voiceStatus()])
      .then(([all, status]) => {
        const off = new Set(status.config.disabled_commands);
        setConfig(status.config);
        setCommands(all.filter((c) => !off.has(c.id)));
      })
      .catch(logFail("Voice", "load the command list"));
  }, [help]);

  // Results fade on their own, but not from under the pointer. Questions stay until answered.
  const rested = useRef<unknown>(null);
  const { result } = state;
  const stays = staysFor(state);
  useEffect(() => {
    if (held) rested.current = result;
    if (stays === null || held) return;
    const t = window.setTimeout(() => dispatch({ kind: "dismiss" }), rested.current === result ? AFTER_POINTER_MS : stays);
    return () => window.clearTimeout(t);
  }, [result, stays, held]);

  const onButton = (b: HudButton) => {
    if (b === "yes" || b === "no") voiceAnswer(b === "yes").catch(logFail("Voice", "send your answer"));
    else if (b === "cancel") voiceCancel().catch(logFail("Voice", "cancel"));
    else if (b === "undo") voiceUndo().catch(logFail("Voice", "undo that")).finally(() => dispatch({ kind: "dismiss" }));
    else if (b === "help") dispatch({ kind: "help", open: true });
    else if (b === "unmute") voiceMute(false).catch(logFail("Voice", "unmute the microphone"));
    else if (b === "stop") voiceStopSpeaking().catch(logFail("Voice", "stop reading"));
  };

  return { state, commands, config, onButton, closeHelp: () => dispatch({ kind: "help", open: false }) };
}
