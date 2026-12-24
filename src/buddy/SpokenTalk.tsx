// Lens Buddy: the one you talk to when you talk with Lens out loud. Lens Voice's conversation opens a
// panel with the words and a light that moves with the voice (src/voice/Conversation.tsx). With this on,
// your Buddy stands in that light: it leans in while you speak, thinks while Lens does, and moves with
// each word of the answer, its mouth with the voice.
//
// It is a face and nothing else. Lens Voice hears you, answers and speaks, the way it does without it;
// all that comes here is which of those is going on, the word being said and how loud you are.
import React, { useCallback, useEffect, useMemo, useRef } from "react";
import { UserRound } from "lucide-react";
import { Conversation, type ConversationProps } from "../voice/Conversation";
import type { ConvState } from "../voice/convoState";
import { BuddyView } from "./BuddyView";
import { BuddyEngine } from "./engine";
import type { Frame } from "./render/layout";
import { nameNow, styleNow, type BuddySettings } from "./store";
import { SPOKEN_COPY } from "./studio/model";
import type { TalkPhase } from "./types";
import { useBuddySettings } from "./useBuddySettings";
import { useLensVoice } from "./useLensVoice";
import { VoiceReactor } from "./voice";

/** From the waist up, with room for its hands. */
export const SPOKEN_FRAME: Frame = { zoom: 0.7, aim: 0.2 };

/** Lens Voice's level (0 to 1) back to loudness in dBFS: `meter` in src-tauri/src/voice/audio.rs. */
export const loudnessOf = (level: number): number => level * 50 - 60;

/** What it is seen doing. With the microphone muted nobody is being listened to. */
export const spokenPhase = ({ status, muted }: Pick<ConvState, "status" | "muted">): TalkPhase => (muted && status === "listening" ? "idle" : status);

const Figure: React.FC<{ state: ConvState; levels: readonly number[]; settings: BuddySettings }> = ({ state, levels, settings }) => {
  const engine = useMemo(() => new BuddyEngine(), []);
  useLensVoice(engine);
  useEffect(() => {
    engine.level = settings.level;
    engine.temper = settings.temper;
  }, [engine, settings.level, settings.temper]);

  const phase = spokenPhase(state), word = state.spokenWord;
  useEffect(() => engine.setTalk(phase), [engine, phase]);
  useEffect(() => {
    if (word >= 0 && Number.isFinite(word)) engine.word();
  }, [engine, word]);

  const ears = useRef(new VoiceReactor());
  const loud = useRef<number | null>(null);
  loud.current = phase === "listening" ? levels[levels.length - 1] ?? 0 : null;
  const onFrame = useCallback((dt: number) => engine.hear(loud.current === null ? null : ears.current.sample(loudnessOf(loud.current), dt)), [engine]);

  return (
    // The panel's own status line says what goes on, so a screen reader doesn't need to hear it twice.
    <div className="lc-figure" aria-hidden="true">
      <BuddyView
        engine={engine}
        style={styleNow(settings)}
        shot="full"
        frame={SPOKEN_FRAME}
        follow={settings.follow}
        ownColours={settings.ownColours}
        onFrame={onFrame}
        quiet
        label={nameNow(settings)}
      />
    </div>
  );
};

/** Lens Voice's conversation, with the Buddy in it where the person wants that, and the key in its corner that says so. */
export const SpokenTalk: React.FC<ConversationProps> = (props) => {
  const { settings, patch } = useBuddySettings();
  const there = settings.spoken, says = SPOKEN_COPY.key(nameNow(settings), there);
  return (
    <Conversation
      {...props}
      figure={there ? <Figure state={props.state} levels={props.levels} settings={settings} /> : null}
      corner={
        <button type="button" data-weight="light" className={`lc-corner ${there ? "is-on" : ""}`} aria-label={says} data-tip={says} data-tip-pos="below" onClick={() => patch({ spoken: !there })}>
          <UserRound size={18} aria-hidden />
        </button>
      }
    />
  );
};

export default SpokenTalk;
