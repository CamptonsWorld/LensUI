// Lens Buddy studio: the Talk panel. Who answers when the person talks to the Buddy (the brain),
// whether it answers aloud and in which voice, what it is called, and what has been said so far.
import React, { useEffect, useId, useState } from "react";
import { Copy, Download, Trash2 } from "lucide-react";
import { Button, Segmented, Toggle } from "../../ui";
import { copyText, saveFile } from "../save";
import { talkAsText, talkFileName } from "../talk/asText";
import { BRAIN_COPY, brainFor, type BuddyBrain } from "../talk/brains";
import type { TalkTurn } from "../talk/machine";
import type { TalkPorts } from "../talk/ports";
import { voiceboxName } from "../talk/voicebox";
import { ACTING_BRAINS } from "../talk/act";
import type { BuddyWho } from "../types";
import { Choices } from "./Choices";
import { MemoryList } from "./MemoryList";
import { TALK_COPY, TRY_LEARNING, TRY_SAYING } from "./model";
import { PlanSteps } from "./PlanSteps";

const ICON = { size: 14, strokeWidth: 2.2, "aria-hidden": true } as const;

/** Things to say. A press puts one in the talk box, to send or to change first. */
const Sayings: React.FC<{ label: string; list: readonly string[]; onTry: (say: string) => void }> = ({ label, list, onTry }) => (
  <div className="bst-try" role="group" aria-label={label}>
    {list.map((say) => (
      <Button key={say} size="sm" onClick={() => onTry(say)}>
        {say}
      </Button>
    ))}
  </div>
);

export const TalkTab: React.FC<{
  ports: TalkPorts;
  name: string;
  brain: BuddyBrain;
  speak: boolean;
  voice: string;
  acts: boolean;
  followUp: boolean;
  memory: readonly string[];
  turns: readonly TalkTurn[];
  onBrain: (brain: BuddyBrain) => void;
  onSpeak: (speak: boolean) => void;
  onVoice: (voice: string) => void;
  onActs: (acts: boolean) => void;
  onFollowUp: (followUp: boolean) => void;
  onMemory: (memory: readonly string[]) => void;
  /** Puts something to say in the talk box. */
  onTry: (say: string) => void;
  onForget: () => void;
}> = ({ ports, name, brain, speak, voice, acts, followUp, memory, turns, onBrain, onSpeak, onVoice, onActs, onFollowUp, onMemory, onTry, onForget }) => {
  const id = useId();
  const using = brainFor(brain, ports.brains);
  const line = (b: BuddyBrain): string => ports.brainLine?.(b) ?? BRAIN_COPY[b].line;
  const voiceNow = ports.voices.some((v) => v.id === voice) ? voice : ports.voices[0]?.id ?? "";
  // Voices from Voicebox, when the person has it running on this PC. Looked for when this panel opens.
  const [found, setFound] = useState<readonly { id: string; label: string }[]>([]);
  useEffect(() => {
    let alive = true;
    void ports.findVoices?.().then((got) => {
      if (alive) setFound(got);
    });
    return () => {
      alive = false;
    };
  }, [ports]);
  // A Voicebox voice chosen earlier stays chosen while Voicebox is closed; Lens Voice speaks until it is back.
  const away = voiceboxName(voice) !== null && !found.some((v) => v.id === voice);
  // What the last press of Copy or Save as text did. A new line in the talk makes it old news.
  const [kept, setKept] = useState({ said: "", of: turns });
  const text = () => talkAsText(name, turns, new Date());
  const copy = async () => setKept({ said: (await copyText(text())) ? TALK_COPY.copied : TALK_COPY.notCopied, of: turns });
  const save = () => {
    // Windows ends a line with two characters, and some of its programs show one long line without both.
    saveFile(talkFileName(name, new Date()), text().replace(/\n/g, "\r\n"), "text/plain;charset=utf-8");
    setKept({ said: TALK_COPY.saved, of: turns });
  };
  const extra = [{ id: "", label: "Lens Voice" }, ...found, ...(away ? [{ id: voice, label: voiceboxName(voice) ?? "" }] : [])];

  return (
    <div className="bst-tab" role="tabpanel" aria-label="Talk">
      <section className="bst-sec" aria-labelledby={`${id}-brain`}>
        <h2 id={`${id}-brain`}>Brain</h2>
        <p className="bst-line is-lead">{TALK_COPY.brain}</p>
        <Choices
          className="bst-brains"
          labelledBy={`${id}-brain`}
          value={using}
          options={ports.brains.map((b) => ({ id: b, name: `${BRAIN_COPY[b].label}. ${line(b)}` }))}
          onChange={onBrain}
          render={(o) => (
            <>
              <b>{BRAIN_COPY[o.id].label}</b>
              <span>{line(o.id)}</span>
            </>
          )}
        />
        {using === "claude-plan" && ports.plan ? <PlanSteps port={ports.plan} /> : null}
      </section>

      {ports.act ? (
        <section className="bst-sec" aria-labelledby={`${id}-do`}>
          <h2 id={`${id}-do`}>Your PC</h2>
          <div className="bst-row">
            <span className="bst-row-words">
              <b id={`${id}-acts`}>{TALK_COPY.acts}</b>
              <span>{TALK_COPY.actsLine}</span>
            </span>
            <Toggle labelledBy={`${id}-acts`} checked={acts} onChange={onActs} />
          </div>
          {acts ? (
            <>
              <Sayings label="Things to say" list={TRY_SAYING} onTry={onTry} />
              <p className="bst-line">{ACTING_BRAINS.includes(using) || using === "lens" ? TALK_COPY.tryLine : TALK_COPY.actsPlan}</p>
            </>
          ) : null}
        </section>
      ) : null}

      {ports.walk ? (
        <section className="bst-sec" aria-labelledby={`${id}-learn`}>
          <h2 id={`${id}-learn`}>{TALK_COPY.learn}</h2>
          <p className="bst-line is-lead">{TALK_COPY.learnLine}</p>
          <Sayings label="Things to say to learn Lens" list={TRY_LEARNING} onTry={onTry} />
        </section>
      ) : null}

      <section className="bst-sec" aria-labelledby={`${id}-voice`}>
        <h2 id={`${id}-voice`}>Voice</h2>
        {ports.speak ? (
          <>
            <div className="bst-row">
              <span className="bst-row-words">
                <b id={`${id}-aloud`}>{TALK_COPY.aloud}</b>
                <span>{TALK_COPY.aloudLine}</span>
              </span>
              <Toggle labelledBy={`${id}-aloud`} checked={speak} onChange={onSpeak} />
            </div>
            {ports.listen ? (
              <div className="bst-row">
                <span className="bst-row-words">
                  <b id={`${id}-follow`}>{TALK_COPY.followUp}</b>
                  <span>{TALK_COPY.followUpLine}</span>
                </span>
                <Toggle labelledBy={`${id}-follow`} checked={followUp && speak} disabled={!speak} onChange={onFollowUp} />
              </div>
            ) : null}
            {ports.voices.length > 1 ? (
              <Segmented
                label="Voice"
                className="bst-level"
                disabled={!speak}
                value={voiceNow}
                options={ports.voices.map((v) => ({ id: v.id, label: v.label }))}
                onChange={onVoice}
              />
            ) : null}
            {ports.findVoices ? (
              <>
                <Choices
                  className="bst-opts is-three"
                  label="Voice"
                  value={extra.some((v) => v.id === voice) ? voice : ""}
                  options={extra.map((v) => ({ id: v.id, name: v.id ? `${v.label}, a Voicebox voice` : v.label, disabled: !speak }))}
                  onChange={onVoice}
                  render={(o) => <span className="bst-opt-name">{extra.find((v) => v.id === o.id)?.label}</span>}
                />
                <p className="bst-line">
                  {away
                    ? "Voicebox isn't running, so Lens Voice speaks until it is."
                    : found.length
                      ? "Voices from Voicebox, running on this PC."
                      : "Run Voicebox on this PC and the voices you made in it show here."}
                </p>
              </>
            ) : null}
            {ports.voiceLine ? <p className="bst-line">{ports.voiceLine}</p> : null}
          </>
        ) : (
          <p className="bst-line">{TALK_COPY.noVoice}</p>
        )}
      </section>

      <section className="bst-sec" aria-labelledby={`${id}-memory`}>
        <h2 id={`${id}-memory`}>{TALK_COPY.memory}</h2>
        <MemoryList memory={memory} onChange={onMemory} />
      </section>

      <section className="bst-sec" aria-labelledby={`${id}-said`}>
        <h2 id={`${id}-said`}>This talk</h2>
        {turns.length ? (
          <ol className="bst-turns">
            {turns.map((t, i) => (
              <li key={i} className={t.from === "you" ? "is-you" : "is-buddy"}>
                <b>{t.from === "you" ? "You" : name}</b>
                <span>{t.text}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="bst-line">{TALK_COPY.empty}</p>
        )}
        <p className="bst-line bst-talk-kept" role="status">
          {kept.of === turns && kept.said ? kept.said : TALK_COPY.kept}
        </p>
        <div className="bst-keys-row">
          <Button icon={<Copy {...ICON} />} disabled={!turns.length} onClick={() => void copy()}>
            {TALK_COPY.copy}
          </Button>
          <Button icon={<Download {...ICON} />} disabled={!turns.length} onClick={save}>
            {TALK_COPY.save}
          </Button>
          <Button icon={<Trash2 {...ICON} />} disabled={!turns.length} onClick={onForget}>
            {TALK_COPY.forget}
          </Button>
        </div>
      </section>
    </div>
  );
};
