// Lens Pets: the Pet lab (docs/plans/pets.md §11.1). A small panel that takes the pet to a display you pick and
// lets you put it through everything: every move on a button, who roams, the layer and the level one tap away,
// and a map of the floors and walls it sees. While it is open the pet shows in screenshots; closing it puts the
// pet back on its own display and out of captures again. The panel is a window, so the pet can climb it too.
import React, { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { X } from "lucide-react";
import type { PetLevel, PetSettings } from "../pets/types";
import type { PetCommand } from "../pets/life/behaviour";
import { petSettingsOf } from "../pets/studio/studio";
import { Button, IconButton, Segmented, Toggle } from "../ui";
import { useLensState } from "../hooks/useLensState";
import { logFail } from "../failsafe/calls";
import "./PetLabSurface.css";

interface LabDisplay { index: number; x: number; y: number; w: number; h: number; home: boolean }
interface LabState { on: boolean; display: number; map: boolean; displays: LabDisplay[] }

/** The moves, in the order people try them (labels are what the pet does). */
export const LAB_MOVES: { id: PetCommand; label: string }[] = [
  { id: "dock", label: "Hop on the Dock" },
  { id: "tuck", label: "Behind the Dock" },
  { id: "climb", label: "Climb a window" },
  { id: "walk", label: "Walk across" },
  { id: "run", label: "Run across" },
  { id: "fall", label: "Drop from the top" },
  { id: "sleep", label: "Nap" },
  { id: "wave", label: "Wave" },
  { id: "home", label: "Go home" },
];

const LAYERS: { id: PetSettings["layer"]; label: string }[] = [
  { id: "free", label: "Free" },
  { id: "front", label: "In front" },
  { id: "top", label: "Over everything" },
];
const ROAMERS: { id: PetSettings["roamer"]; label: string }[] = [
  { id: "pet", label: "Your pet" },
  { id: "orb", label: "Lens orb" },
];
const LEVELS: { id: PetLevel; label: string }[] = [
  { id: "resting", label: "Resting" },
  { id: "passive", label: "Passive" },
  { id: "lively", label: "Lively" },
  { id: "showtime", label: "Showtime" },
];

/** "Display 2 · 2560 × 1440", with Lens's own marked. */
export function displayName(d: LabDisplay): string {
  return `Display ${d.index + 1}${d.home ? " (Lens)" : ""} · ${d.w} × ${d.h}`;
}

export const PetLabSurface: React.FC = () => {
  const { config, updateConfig } = useLensState();
  const [lab, setLab] = useState<LabState | null>(null);
  const [last, setLast] = useState<string | null>(null);
  const pet = petSettingsOf(config?.pet as Partial<PetSettings> | undefined);
  const out = pet.enabled && pet.level !== "off";

  useEffect(() => {
    document.documentElement.classList.add("lens-petlab-page");
    // Opened from Settings: Rust already chose the display; a reload asks again.
    invoke<LabState>("pet_lab_state").then((s) => (s.on ? setLab(s) : invoke<LabState>("pet_lab_open", {}).then(setLab))).catch(logFail("Pet lab", "open the Pet lab"));
    const leave = () => void invoke("pet_lab_close").catch(logFail("Pet lab", "close the Pet lab"));
    window.addEventListener("beforeunload", leave);
    return () => window.removeEventListener("beforeunload", leave);
  }, []);

  const patch = useCallback(
    (p: Partial<PetSettings>) => {
      if (!config) return;
      const next = { ...pet, ...p };
      void updateConfig({ ...config, pet: next as unknown as NonNullable<typeof config.pet> }).catch(logFail("Pet lab", "change the pet"));
    },
    [config, pet, updateConfig],
  );

  const setLabState = (args: { display?: number; map?: boolean }) =>
    invoke<LabState>("pet_lab_set", args).then(setLab).catch(logFail("Pet lab", "change the lab"));

  const move = (m: (typeof LAB_MOVES)[number]) => {
    setLast(m.label);
    invoke("pet_do", { move: m.id }).catch(logFail("Pet lab", "ask the pet to move"));
  };

  const close = () => {
    invoke("pet_lab_close").catch(logFail("Pet lab", "close the Pet lab"));
  };

  return (
    <div className="plab">
      <header className="plab-head" data-tauri-drag-region>
        <div className="plab-title" data-tauri-drag-region>
          <b data-tauri-drag-region>Pet lab</b>
          <span data-tauri-drag-region>Try every move on the display you pick.</span>
        </div>
        <IconButton label="Close the Pet lab" icon={<X size={15} aria-hidden />} onClick={close} size="sm" />
      </header>

      <div className="plab-body">
        {!out ? (
          <div className="plab-away">
            <span>Your pet is put away.</span>
            <Button variant="primary" onClick={() => patch({ enabled: true, level: pet.level === "off" ? "lively" : pet.level })}>
              Bring it out
            </Button>
          </div>
        ) : null}

        <section className="plab-sec" aria-label="Display">
          <h2>Display</h2>
          <div className="plab-displays" role="radiogroup" aria-label="Display for the lab">
            {(lab?.displays ?? []).map((d) => (
              <button
                key={d.index}
                type="button"
                role="radio"
                aria-checked={lab?.display === d.index}
                className={`plab-display${lab?.display === d.index ? " is-selected" : ""}`}
                onClick={() => setLabState({ display: d.index })}
              >
                {displayName(d)}
              </button>
            ))}
          </div>
          <label className="plab-row">
            <span id="plab-map">Show the map</span>
            <Toggle labelledBy="plab-map" checked={!!lab?.map} onChange={(v) => setLabState({ map: v })} />
          </label>
        </section>

        <section className="plab-sec" aria-label="Moves">
          <h2>Moves</h2>
          <div className="plab-moves">
            {LAB_MOVES.map((m) => (
              <Button key={m.id} variant="default" disabled={!out} onClick={() => move(m)}>
                {m.label}
              </Button>
            ))}
          </div>
          <p className="plab-fine" role="status">
            {last ? `${last}.` : "Moves play even when your pet is resting."}
          </p>
        </section>

        <section className="plab-sec" aria-label="How it behaves">
          <h2>How it behaves</h2>
          <div className="plab-field">
            <span>Who roams</span>
            <Segmented label="Who roams" value={pet.roamer} options={ROAMERS} onChange={(v) => patch({ roamer: v })} />
          </div>
          <div className="plab-field">
            <span>Layer</span>
            <Segmented label="Layer" value={pet.layer} options={LAYERS} onChange={(v) => patch({ layer: v })} />
          </div>
          <div className="plab-field">
            <span>How lively</span>
            <Segmented label="How lively" value={pet.level === "off" ? "passive" : pet.level} options={LEVELS} disabled={!out} onChange={(v) => patch({ level: v })} />
          </div>
        </section>

        <p className="plab-fine">
          While the lab is open your pet shows in screenshots and recordings. Apps connected to Lens can ask for the same moves.
        </p>
      </div>
    </div>
  );
};

export default PetLabSurface;
