// The Pet maker (docs/plans/pets.md §10.1): making a pet as a full-screen, one-idea-per-step flow. A big stage on the
// left shows every change at once (P7); six steps on the right; nothing is saved until Adopt or Keep. The last step
// shows the full set (every pose Lens draws) and saves it as a sheet to paint over (docs/pet.md §4).

import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Dices, Download, X } from "lucide-react";
import { PET_POSES, type PetPose, type PetSpec } from "../types";
import { STARTER_PETS } from "../art/starters";
import { rollPet } from "../art/roll";
import { BODY_PLANS } from "../art/validate";
import { setPng } from "../art/sheetPng";
import { Button, IconButton, Segmented } from "../../ui";
import { PetCanvas } from "../studio/PetCanvas";
import { COLOR_SLOTS, Describe, PARTS, TRAITS } from "../studio/PetStudio";
import { bonesKey, exportPet, newSeed, partLabel, SWATCHES, tweakPet } from "../studio/studio";
import { MAKER_STEPS, nextStep, personalityLine, prevStep, setFileNames, stagePoses, stepIndex, type MakerStep } from "./maker";
import "../studio/studio.css";
import "./maker.css";

/** Every pose, in words, for the full set. */
const POSE_WORDS: Record<PetPose, string> = {
  idle: "Idle", blink: "Blink", look: "Look around", lookUp: "Look up", walk: "Walk", run: "Run", sit: "Sit", sleep: "Sleep",
  jump: "Jump", fall: "Fall", land: "Land", drag: "Carried", climb: "Climb", think: "Think", work: "Work", ask: "Needs you",
  happy: "Happy", oops: "Oops", wave: "Wave", petted: "Petted",
};

export interface PetMakerProps {
  /** Where to begin: your pet, or a starter. */
  start: PetSpec;
  aiOn: boolean;
  onAdopt: (spec: PetSpec, nameEdited: boolean) => Promise<void> | void;
  onKeep: (spec: PetSpec) => Promise<void> | void;
  onClose: () => void;
  busy?: boolean;
  notice?: React.ReactNode;
  /** Start on this step (the parity rig shows each one). */
  initialStep?: MakerStep;
}

export const PetMaker: React.FC<PetMakerProps> = ({ start, aiOn, onAdopt, onKeep, onClose, busy, notice, initialStep = "start" }) => {
  const [step, setStep] = useState<MakerStep>(initialStep);
  const [draft, setDraft] = useState<PetSpec>(start);
  const [nameEdited, setNameEdited] = useState(false);
  const meta = MAKER_STEPS[stepIndex(step)];
  const last = step === "meet";

  // A new starting pet (your pet loaded after the window opened) replaces an untouched draft.
  const [startKey, setStartKey] = useState(bonesKey(start) + start.name);
  if (startKey !== bonesKey(start) + start.name) {
    setStartKey(bonesKey(start) + start.name);
    if (step === "start") setDraft(start);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const set = (patch: Partial<PetSpec>) => setDraft((d) => tweakPet(d, patch));
  const pick = (spec: PetSpec) => {
    setNameEdited(false);
    setDraft(spec);
  };

  return (
    <div className="pmk" data-guide-id="pets.maker">
      <header className="pmk-head" data-tauri-drag-region>
        <ol className="pmk-dots" aria-label="Steps">
          {MAKER_STEPS.map((s, i) => (
            <li key={s.id}>
              <button
                type="button"
                data-weight="light"
                className={`pmk-dot ${s.id === step ? "is-current" : ""} ${i < stepIndex(step) ? "is-done" : ""}`}
                aria-current={s.id === step ? "step" : undefined}
                onClick={() => setStep(s.id)}
              >
                <span className="pmk-dot-n">{i + 1}</span>
                <span className="pmk-dot-label">{s.label}</span>
              </button>
            </li>
          ))}
        </ol>
        <IconButton label="Close the Pet maker" icon={<X size={16} aria-hidden />} onClick={onClose} className="pmk-close" />
      </header>

      <div className="pmk-body">
        <Stage draft={draft} step={step} />

        <section className="pmk-panel" aria-labelledby="pmk-title">
          <h1 id="pmk-title" className="pmk-title">
            {meta.title}
          </h1>
          <p className="pmk-lede">{meta.lede}</p>

          <div className="pmk-step" key={step}>
            {step === "start" && <StartStep draft={draft} aiOn={aiOn} onPick={pick} />}
            {step === "shape" && <ShapeStep draft={draft} set={set} />}
            {step === "colours" && <ColoursStep draft={draft} set={set} />}
            {step === "details" && <DetailsStep draft={draft} set={set} />}
            {step === "personality" && <PersonalityStep draft={draft} set={set} />}
            {step === "meet" && (
              <MeetStep
                draft={draft}
                onName={(name) => {
                  setNameEdited(true);
                  set({ name });
                }}
              />
            )}
          </div>

          <footer className="pmk-foot">
            {step !== "start" ? (
              <Button variant="ghost" icon={<ArrowLeft size={14} aria-hidden />} onClick={() => setStep(prevStep(step))}>
                Back
              </Button>
            ) : (
              <span />
            )}
            {last ? (
              <div className="pmk-finish">
                <Button variant="ghost" onClick={() => void onKeep(draft)}>
                  Keep in Your pets
                </Button>
                <Button variant="primary" pending={busy} onClick={() => void onAdopt(draft, nameEdited)}>
                  Adopt {draft.name}
                </Button>
              </div>
            ) : (
              <Button variant="primary" icon={<ArrowRight size={14} aria-hidden />} onClick={() => setStep(nextStep(step))}>
                Next
              </Button>
            )}
          </footer>
          {notice}
        </section>
      </div>
    </div>
  );
};

// ------------------------------------------------------------------ the stage

const Stage: React.FC<{ draft: PetSpec; step: MakerStep }> = ({ draft, step }) => {
  const poses = useMemo(() => stagePoses(draft.personality), [draft.personality]);
  const [i, setI] = useState(0);
  // Cycle what the pet would do; on Personality it shows the new mix at once.
  useEffect(() => {
    setI(0);
    if (poses.length < 2) return;
    const t = window.setInterval(() => setI((n) => (n + 1) % poses.length), 2600);
    return () => window.clearInterval(t);
  }, [poses]);
  const pose = poses[i % poses.length] ?? "idle";
  return (
    <div className="pmk-stage" aria-label={`${draft.name}, ${POSE_WORDS[pose].toLowerCase()}`} role="img">
      <div className="pmk-stage-pet">
        <PetCanvas spec={draft} pose={pose} box={draft.size === 48 ? 288 : 256} label={draft.name} />
      </div>
      <div className="pmk-stage-floor" />
      <div className="pmk-stage-name">
        <b>{draft.name}</b>
        <span>{step === "personality" ? personalityLine(draft.name, draft.personality) : (draft.about ?? partLabel(draft.body))}</span>
      </div>
    </div>
  );
};

// ------------------------------------------------------------------ steps

type SetFn = (patch: Partial<PetSpec>) => void;

const StartStep: React.FC<{ draft: PetSpec; aiOn: boolean; onPick: (s: PetSpec) => void }> = ({ draft, aiOn, onPick }) => {
  const current = bonesKey(draft);
  return (
    <div className="pmk-start">
      <div className="pmk-grid" role="group" aria-label="Starter pets">
        {STARTER_PETS.map((s) => {
          const on = bonesKey(s) === current;
          return (
            <button key={s.id} type="button" data-weight="medium" className={`pmk-tile ${on ? "is-selected" : ""}`} aria-pressed={on} aria-label={`${s.name}: ${s.about ?? s.body}`} onClick={() => onPick({ ...s })}>
              <PetCanvas spec={s} box={56} animate={on} />
              <span>{s.name}</span>
            </button>
          );
        })}
      </div>
      <div className="pmk-actions">
        <Button icon={<Dices size={14} aria-hidden />} onClick={() => onPick(rollPet(newSeed()))}>
          Roll a new one
        </Button>
      </div>
      <div className="pmk-describe">
        <Describe aiOn={aiOn} onMade={onPick} />
      </div>
    </div>
  );
};

const ShapeStep: React.FC<{ draft: PetSpec; set: SetFn }> = ({ draft, set }) => {
  const shape = draft.shape ?? { round: 1, tall: 1 };
  return (
    <div className="pmk-shape">
      <div className="pmk-grid" role="group" aria-label="Body">
        {BODY_PLANS.map((b) => {
          const spec = b === draft.body ? draft : tweakPet(draft, { body: b });
          const on = b === draft.body;
          return (
            <button key={b} type="button" data-weight="medium" className={`pmk-tile ${on ? "is-selected" : ""}`} aria-pressed={on} onClick={() => set({ body: b })}>
              <PetCanvas spec={spec} box={56} animate={on} />
              <span>{partLabel(b)}</span>
            </button>
          );
        })}
      </div>
      <div className="pmk-row">
        <span className="pmk-label">Size</span>
        <Segmented
          label="Size"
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
      <Slider label="Rounder" value={shape.round} min={0.8} max={1.2} onChange={(round) => set({ shape: { ...shape, round } })} />
      <Slider label="Taller" value={shape.tall} min={0.8} max={1.2} onChange={(tall) => set({ shape: { ...shape, tall } })} />
    </div>
  );
};

const ColoursStep: React.FC<{ draft: PetSpec; set: SetFn }> = ({ draft, set }) => (
  <div className="pmk-colours">
    {COLOR_SLOTS.map((slot) => {
      const color = draft.colors[slot.key] ?? (slot.key === "belly" ? draft.colors.body : draft.colors.accent);
      return (
        <div key={slot.key} className="pmk-row pmk-row-top">
          <span className="pmk-label">{slot.label}</span>
          <div className="pst-swatches" role="group" aria-label={`${slot.label} colour`}>
            {SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                data-weight="light"
                className={`pst-swatch ${color.toLowerCase() === hex ? "is-selected" : ""}`}
                aria-label={hex}
                aria-pressed={color.toLowerCase() === hex}
                ref={(el) => el?.style.setProperty("--pst-swatch", hex)}
                onClick={() => set({ colors: { ...draft.colors, [slot.key]: hex } })}
              />
            ))}
            <label className="pst-colorpick">
              <input type="color" value={color} aria-label={`Any ${slot.label.toLowerCase()} colour`} onChange={(e) => set({ colors: { ...draft.colors, [slot.key]: e.target.value } })} />
            </label>
          </div>
        </div>
      );
    })}
  </div>
);

const DetailsStep: React.FC<{ draft: PetSpec; set: SetFn }> = ({ draft, set }) => (
  <div className="pmk-details">
    {PARTS.map((p) => (
      <div key={p.key} className="pmk-row pmk-row-top">
        <span className="pmk-label">{p.label}</span>
        <div className="pmk-chips" role="group" aria-label={p.label}>
          {p.list.map((v) => (
            <button key={v} type="button" data-weight="light" className={`lens-chip ${draft[p.key] === v ? "is-selected" : ""}`} aria-pressed={draft[p.key] === v} onClick={() => set({ [p.key]: v } as Partial<PetSpec>)}>
              {partLabel(v)}
            </button>
          ))}
        </div>
      </div>
    ))}
  </div>
);

const PersonalityStep: React.FC<{ draft: PetSpec; set: SetFn }> = ({ draft, set }) => (
  <div className="pmk-personality">
    {TRAITS.map((t) => (
      <Slider key={t.key} label={t.label} value={draft.personality[t.key]} min={0} max={1} onChange={(v) => set({ personality: { ...draft.personality, [t.key]: v } })} />
    ))}
  </div>
);

const MeetStep: React.FC<{ draft: PetSpec; onName: (name: string) => void }> = ({ draft, onName }) => {
  const [name, setName] = useState(draft.name);
  const [saved, setSaved] = useState<string | null>(null);
  const files = setFileNames(draft);

  const saveSet = async () => {
    const png = await setPng(draft);
    const down = (blob: Blob, file: string) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = file;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    };
    if (png) down(png, files.png);
    down(new Blob([exportPet(draft)], { type: "application/json" }), files.pet);
    setSaved(png ? `Saved ${files.png} and ${files.pet} to your downloads.` : `Saved ${files.pet} to your downloads.`);
  };

  return (
    <div className="pmk-meet">
      <div className="pmk-row">
        <label className="pmk-label" htmlFor="pmk-name">
          Name
        </label>
        <input
          id="pmk-name"
          className="cc-input pmk-name"
          value={name}
          maxLength={24}
          onChange={(e) => {
            setName(e.target.value);
            if (e.target.value.trim()) onName(e.target.value);
          }}
        />
      </div>
      <div className="pmk-set" role="list" aria-label="The full set">
        {PET_POSES.map((p) => (
          <div key={p} className="pmk-set-cell" role="listitem">
            <PetCanvas spec={draft} pose={p} box={64} label={`${draft.name}, ${POSE_WORDS[p].toLowerCase()}`} />
            <span>{POSE_WORDS[p]}</span>
          </div>
        ))}
      </div>
      <div className="pmk-actions">
        <Button variant="ghost" icon={<Download size={14} aria-hidden />} onClick={() => void saveSet()}>
          Save the full set
        </Button>
        <span className="pmk-fine">{saved ?? "A picture of every pose to paint over, and the pet's file to send back."}</span>
      </div>
    </div>
  );
};

const Slider: React.FC<{ label: string; value: number; min: number; max: number; onChange: (v: number) => void }> = ({ label, value, min, max, onChange }) => (
  <label className="pmk-row pmk-slider">
    <span className="pmk-label">{label}</span>
    <input type="range" min={0} max={100} step={5} value={Math.round(((value - min) / (max - min)) * 100)} aria-label={label} onChange={(e) => onChange(min + (Number(e.target.value) / 100) * (max - min))} />
  </label>
);

export default PetMaker;
