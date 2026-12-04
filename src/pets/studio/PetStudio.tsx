// The Pet studio (docs/plans/pets.md §6), inline in Settings › Pets › Make a pet. Pick a starter, roll one, describe
// one in words, or tweak every part; the big preview follows every change at once (P7, show then ask). Nothing
// replaces the active pet until Adopt.

import React, { useState } from "react";
import { Dices, Wand2 } from "lucide-react";
import type { PetPose, PetSpec } from "../types";
import { STARTER_PETS } from "../art/starters";
import { rollPet } from "../art/roll";
import { petPrompt } from "../art/describe";
import { ACCESSORIES, BACK_EXTRAS, BODY_PLANS, EAR_KINDS, EYE_KINDS, HEAD_EXTRAS, MARKINGS, TAIL_KINDS } from "../art/validate";
import { Button, Segmented } from "../../ui";
import { PetCanvas } from "./PetCanvas";
import { askPetAi } from "./askAi";
import { bonesKey, makeFromWords, newSeed, NO_AI_LINE, partLabel, POSE_LABEL, STUDIO_POSES, SWATCHES, tweakPet } from "./studio";
import type { ProviderInfo } from "../../ai/contract";
import "./studio.css";

type Tab = "starters" | "roll" | "describe" | "tweak";
const TABS: { id: Tab; label: string }[] = [
  { id: "starters", label: "Starters" },
  { id: "roll", label: "Roll" },
  { id: "describe", label: "Describe" },
  { id: "tweak", label: "Tweak" },
];

export interface PetStudioProps {
  draft: PetSpec;
  onDraft: (spec: PetSpec) => void;
  /** Lens Magic has an AI that can write (not Off, not the built-in script). */
  aiOn: boolean;
  /** Adopt the draft: save it, make it the active pet and turn the pet on. */
  onAdopt: (spec: PetSpec, nameEdited: boolean) => void;
  /** Save the draft to the shelf without adopting it. */
  onKeep: (spec: PetSpec) => void;
  adopting?: boolean;
  /** The result of the last Adopt or Keep, with its Undo. */
  notice?: React.ReactNode;
  /** Start on this tab (the parity rig shows each one). */
  initialTab?: Tab;
  /** The draft is the pet you already have, unchanged: nothing to adopt. */
  isActive?: boolean;
}

export const PetStudio: React.FC<PetStudioProps> = ({ draft, onDraft, aiOn, onAdopt, onKeep, adopting, notice, initialTab = "starters", isActive = false }) => {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [pose, setPose] = useState<PetPose>("idle");
  const [nameEdited, setNameEdited] = useState(false);
  const [rolled, setRolled] = useState(false);

  const pick = (spec: PetSpec) => {
    setNameEdited(false);
    onDraft(spec);
  };

  return (
    <div className="pst-wrap">
    <div className="pst" data-guide-id="pets.studio">
      <div className="pst-stage-col">
        <div className="pst-stage">
          <PetCanvas spec={draft} pose={pose} box={144} label={`${draft.name}, ${POSE_LABEL[pose]?.toLowerCase() ?? pose}`} />
        </div>
        <div className="pst-poses" role="group" aria-label="Pose">
          {STUDIO_POSES.map((p) => (
            <button key={p} type="button" data-weight="light" className={`lens-chip pst-pose ${pose === p ? "is-selected" : ""}`} aria-pressed={pose === p} onClick={() => setPose(p)}>
              {POSE_LABEL[p]}
            </button>
          ))}
        </div>
        <div className="pst-who">
          <b>{draft.name}</b>
          {draft.about && <span>{draft.about}</span>}
        </div>
        <div className="pst-adopt">
          <Button variant="primary" pending={adopting} disabled={isActive} onClick={() => onAdopt(draft, nameEdited)}>
            {isActive ? `${draft.name} is your pet` : `Adopt ${draft.name}`}
          </Button>
        </div>
        {notice}
      </div>

      <div className="pst-tools">
        <Segmented label="Ways to make a pet" value={tab} options={TABS} onChange={setTab} className="pst-tabs sh-seg" buttonClassName="sh-seg-btn" />
        {tab === "starters" && <Starters draft={draft} onPick={pick} />}
        {tab === "roll" && (
          <div className="pst-pane">
            <p className="pst-lede">A new pet each roll, from colours and parts that go together.</p>
            <div className="pst-actions">
              <Button
                icon={<Dices size={14} aria-hidden />}
                onClick={() => {
                  pick(rollPet(newSeed()));
                  setRolled(true);
                }}
              >
                Roll
              </Button>
              <Button variant="ghost" disabled={!rolled} onClick={() => onKeep(draft)}>
                Keep this one
              </Button>
            </div>
            <p className="pst-fine">Keep puts it in Your pets without changing your pet. Roll as often as you like.</p>
          </div>
        )}
        {tab === "describe" && <Describe aiOn={aiOn} onMade={pick} />}
        {tab === "tweak" && (
          <Tweak
            draft={draft}
            onChange={(spec, named) => {
              if (named) setNameEdited(true);
              onDraft(spec);
            }}
          />
        )}
      </div>
    </div>
    </div>
  );
};

const Starters: React.FC<{ draft: PetSpec; onPick: (s: PetSpec) => void }> = ({ draft, onPick }) => {
  const current = bonesKey(draft);
  return (
    <div className="pst-starters" role="group" aria-label="Starter pets">
      {STARTER_PETS.map((s) => {
        const on = draft.id === s.id && bonesKey(s) === current;
        return (
          <button key={s.id} type="button" data-weight="medium" className={`pst-starter ${on ? "is-selected" : ""}`} aria-pressed={on} aria-label={`${s.name}: ${s.about ?? s.body}`} onClick={() => onPick({ ...s })}>
            <PetCanvas spec={s} box={52} />
            <span>{s.name}</span>
          </button>
        );
      })}
    </div>
  );
};

export const Describe: React.FC<{ aiOn: boolean; onMade: (s: PetSpec) => void }> = ({ aiOn, onMade }) => {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [line, setLine] = useState<string | null>(null);
  const [consent, setConsent] = useState<{ label: string; answer: (ok: boolean) => void } | null>(null);

  const make = async () => {
    const words = text.trim();
    if (!words || busy) return;
    setBusy(true);
    setLine(null);
    let reply: string | null = null;
    if (aiOn) {
      const p = petPrompt(words);
      reply = await askPetAi(`${p.system}\n\n${p.user}`, {
        onConsent: (prov: ProviderInfo) => new Promise<boolean>((answer) => setConsent({ label: prov.label, answer })),
      }).catch((e: unknown) => {
        // No answer, a refusal or an error: the keyword map makes the pet instead (said in one quiet line).
        void e;
        return null;
      });
      setConsent(null);
    }
    const made = makeFromWords(words, reply, newSeed());
    onMade(made.spec);
    setLine(made.viaAi ? null : NO_AI_LINE);
    setBusy(false);
  };

  return (
    <div className="pst-pane">
      <label className="pst-label" htmlFor="pst-describe">
        Describe your pet
      </label>
      <textarea
        id="pst-describe"
        className="cc-input pst-text"
        rows={3}
        maxLength={500}
        value={text}
        placeholder="A sleepy moth with a teal scarf"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void make();
        }}
      />
      {consent ? (
        <div className="pst-consent" role="group" aria-label="Send your words">
          <span>Send your words to {consent.label} to design your pet? Nothing is sent until you say so.</span>
          <div className="pst-actions">
            <Button size="sm" onClick={() => consent.answer(true)}>
              Send
            </Button>
            <Button size="sm" variant="ghost" onClick={() => consent.answer(false)}>
              Don't send
            </Button>
          </div>
        </div>
      ) : (
        <div className="pst-actions">
          <Button icon={<Wand2 size={14} aria-hidden />} pending={busy} disabled={!text.trim()} onClick={() => void make()}>
            Make it
          </Button>
        </div>
      )}
      {line && <p className="pst-fine">{line}</p>}
    </div>
  );
};

export const PARTS: { key: "ears" | "tail" | "head" | "back" | "marking" | "eyes" | "accessory"; label: string; list: readonly string[] }[] = [
  { key: "ears", label: "Ears", list: EAR_KINDS },
  { key: "tail", label: "Tail", list: TAIL_KINDS },
  { key: "head", label: "Head", list: HEAD_EXTRAS },
  { key: "back", label: "Back", list: BACK_EXTRAS },
  { key: "marking", label: "Marking", list: MARKINGS },
  { key: "eyes", label: "Eyes", list: EYE_KINDS },
  { key: "accessory", label: "Accessory", list: ACCESSORIES },
];

export const COLOR_SLOTS: { key: "body" | "accent" | "belly" | "accessory"; label: string }[] = [
  { key: "body", label: "Body" },
  { key: "accent", label: "Accent" },
  { key: "belly", label: "Belly" },
  { key: "accessory", label: "Accessory" },
];

export const TRAITS: { key: keyof PetSpec["personality"]; label: string }[] = [
  { key: "energy", label: "Energy" },
  { key: "curiosity", label: "Curiosity" },
  { key: "shyness", label: "Shyness" },
  { key: "playfulness", label: "Playfulness" },
  { key: "sleepiness", label: "Sleepiness" },
];

const Tweak: React.FC<{ draft: PetSpec; onChange: (s: PetSpec, named?: boolean) => void }> = ({ draft, onChange }) => {
  const [name, setName] = useState(draft.name);
  const [slot, setSlot] = useState<(typeof COLOR_SLOTS)[number]["key"]>("body");
  // A new pet (a starter, a roll) brings its own name into the box.
  const [forId, setForId] = useState(draft.id);
  if (forId !== draft.id) {
    setForId(draft.id);
    setName(draft.name);
  }
  const set = (patch: Partial<PetSpec>) => onChange(tweakPet(draft, patch));
  const color = draft.colors[slot] ?? (slot === "belly" ? draft.colors.body : draft.colors.accent);

  return (
    <div className="pst-pane pst-tweak">
      <div className="pst-field pst-field-wide">
        <label className="pst-label" htmlFor="pst-name">
          Name
        </label>
        <input
          id="pst-name"
          className="cc-input pst-name"
          value={name}
          maxLength={24}
          onChange={(e) => {
            setName(e.target.value);
            if (e.target.value.trim()) onChange(tweakPet(draft, { name: e.target.value }), true);
          }}
        />
      </div>

      <div className="pst-field pst-field-wide">
        <span className="pst-label">Colours</span>
        <Segmented label="Which colour" value={slot} options={COLOR_SLOTS.map((c) => ({ id: c.key, label: c.label }))} onChange={setSlot} className="pst-slot sh-seg" buttonClassName="sh-seg-btn" />
        <div className="pst-swatches" role="group" aria-label={`${COLOR_SLOTS.find((c) => c.key === slot)?.label} colour`}>
          {SWATCHES.map((hex) => (
            <button
              key={hex}
              type="button"
              data-weight="light"
              className={`pst-swatch ${color.toLowerCase() === hex ? "is-selected" : ""}`}
              aria-label={hex}
              aria-pressed={color.toLowerCase() === hex}
              ref={(el) => el?.style.setProperty("--pst-swatch", hex)}
              onClick={() => set({ colors: { ...draft.colors, [slot]: hex } })}
            />
          ))}
          <label className="pst-colorpick">
            <input type="color" value={color} aria-label="Any colour" onChange={(e) => set({ colors: { ...draft.colors, [slot]: e.target.value } })} />
          </label>
        </div>
      </div>

      <div className="pst-field">
        <label className="pst-label" htmlFor="pst-body">
          Body
        </label>
        <select id="pst-body" className="cc-input pst-select" value={draft.body} onChange={(e) => set({ body: e.target.value as PetSpec["body"] })}>
          {BODY_PLANS.map((b) => (
            <option key={b} value={b}>
              {partLabel(b)}
            </option>
          ))}
        </select>
      </div>
      <div className="pst-field">
        <span className="pst-label">Body size</span>
        <Segmented
          label="Body size"
          value={String(draft.size) as "32" | "48"}
          options={[
            { id: "32", label: "Small" },
            { id: "48", label: "Large" },
          ]}
          onChange={(v) => set({ size: v === "48" ? 48 : 32 })}
          className="sh-seg"
          buttonClassName="sh-seg-btn"
        />
      </div>
      {PARTS.map((p) => (
        <div key={p.key} className="pst-field">
          <label className="pst-label" htmlFor={`pst-${p.key}`}>
            {p.label}
          </label>
          <select id={`pst-${p.key}`} className="cc-input pst-select" value={draft[p.key]} onChange={(e) => set({ [p.key]: e.target.value } as Partial<PetSpec>)}>
            {p.list.map((v) => (
              <option key={v} value={v}>
                {partLabel(v)}
              </option>
            ))}
          </select>
        </div>
      ))}

      <div className="pst-field pst-field-wide">
        <span className="pst-label">Personality</span>
        <div className="pst-traits">
          {TRAITS.map((t) => (
            <label key={t.key} className="pst-trait">
              <span>{t.label}</span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={Math.round(draft.personality[t.key] * 100)}
                aria-label={t.label}
                onChange={(e) => set({ personality: { ...draft.personality, [t.key]: Number(e.target.value) / 100 } })}
              />
            </label>
          ))}
        </div>
      </div>
    </div>
  );
};

export default PetStudio;
