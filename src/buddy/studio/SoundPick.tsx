// Lens Buddy studio: how it sounds. The voices this PC has, how quickly it speaks and how high. Picking
// any of them says a line that way, so nobody has to ask it something to find out.
import React, { useEffect, useState } from "react";
import { Button, Segmented } from "../../ui";
import { BUDDY_PITCHES, BUDDY_SPEEDS, soundName, windowsName, type BuddySound } from "../sounds";
import type { TalkPorts, VoiceChoice } from "../talk/ports";
import { voiceboxName } from "../talk/voicebox";
import { Choices } from "./Choices";
import { SOUND_COPY } from "./model";

/** More voices than this wait behind a key: a PC with several languages has dozens. */
const SHOWN = 9;

export const SoundPick: React.FC<{ ports: TalkPorts; sound: BuddySound; disabled: boolean; onSound: (to: BuddySound) => void }> = ({ ports, sound, disabled, onSound }) => {
  // Looked for when this panel opens.
  const [found, setFound] = useState<readonly VoiceChoice[]>([]);
  const [all, setAll] = useState(false);
  useEffect(() => {
    let alive = true;
    const show = (got: readonly VoiceChoice[]) => alive && setFound(got);
    void ports.findVoices?.(show).then(show);
    return () => {
      alive = false;
    };
  }, [ports]);
  const { voice } = sound;
  const made = voiceboxName(voice) !== null;
  const known = [...(ports.voices.length ? ports.voices : [{ id: "", label: SOUND_COPY.own }]), ...found];
  // A voice chosen earlier stays chosen while it can't be found: Voicebox is closed, or Windows lost it.
  const away = voice !== "" && !known.some((v) => v.id === voice);
  const list: readonly VoiceChoice[] = away ? [...known, { id: voice, label: soundName(voice), line: made ? "Voicebox" : undefined }] : known;
  const first = list.slice(0, SHOWN);
  const chosen = list.find((v) => v.id === voice);
  const shown = all || list.length <= SHOWN + 1 ? list : chosen && !first.includes(chosen) ? [...first, chosen] : first;
  const set = (to: Partial<BuddySound>) => onSound({ ...sound, ...to });
  const boxed = found.some((v) => voiceboxName(v.id) !== null);
  return (
    <>
      <Choices
        className="bst-opts is-three bst-voices"
        label="Voice"
        value={chosen ? voice : list[0].id}
        options={shown.map((v) => ({ id: v.id, name: v.line ? `${v.label}, ${v.line}` : v.label, disabled }))}
        onChange={(id) => set({ voice: id })}
        render={(o) => {
          const v = list.find((one) => one.id === o.id);
          return (
            <>
              <span className="bst-opt-name">{v?.label}</span>
              {v?.line ? <span className="bst-opt-line">{v.line}</span> : null}
            </>
          );
        }}
      />
      {shown.length < list.length ? (
        <Button size="sm" disabled={disabled} onClick={() => setAll(true)}>
          {SOUND_COPY.more(list.length)}
        </Button>
      ) : null}
      <p className="bst-line">{away ? (made ? SOUND_COPY.boxAway : SOUND_COPY.gone(windowsName(voice) ?? "")) : boxed ? SOUND_COPY.box : ports.findVoices ? SOUND_COPY.boxHow : ""}</p>
      <div className="bst-sound">
        <span aria-hidden="true">{SOUND_COPY.speed}</span>
        <Segmented
          label={SOUND_COPY.speed}
          className="bst-level"
          disabled={disabled || made}
          value={sound.speed}
          options={BUDDY_SPEEDS.map((id) => ({ id, label: SOUND_COPY.speeds[id] }))}
          onChange={(speed) => set({ speed })}
        />
        <span aria-hidden="true">{SOUND_COPY.pitch}</span>
        <Segmented
          label={SOUND_COPY.pitch}
          className="bst-level"
          disabled={disabled || made}
          value={sound.pitch}
          options={BUDDY_PITCHES.map((id) => ({ id, label: SOUND_COPY.pitches[id] }))}
          onChange={(pitch) => set({ pitch })}
        />
      </div>
      {made ? <p className="bst-line">{SOUND_COPY.boxOwn}</p> : null}
    </>
  );
};
