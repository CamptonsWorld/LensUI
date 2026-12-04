// Lens Pets: the Pet lab (docs/plans/pets.md §11.1, §12.4). A live demo of the pet on a Dock, and two simple
// choices under it: where it roams (three cards, from least to most on your screen) and what it tells you. Every
// move, the map, the display and the layer sit folded under "More". While the lab is open the pet shows in
// screenshots; closing it puts the pet back on its own display and out of captures again.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { ArrowDown, ArrowDownToLine, ArrowUpToLine, ChevronDown, ChevronsRight, Footprints, Hand, House, Moon, Mountain, X } from "lucide-react";
import type { PetSettings, PetSpec } from "../pets/types";
import type { PetCommand } from "../pets/life/behaviour";
import { LAYER_COPY, NOTIFY_COPY, NOTIFY_OPTIONS, REACH_CARDS, REACH_LEVEL, petSettingsOf, readPets } from "../pets/studio/studio";
import { STARTER_PETS, starterById } from "../pets/art/starters";
import { PetCanvas } from "../pets/studio/PetCanvas";
import { LabDemo } from "../pets/lab/LabDemo";
import { HERO_URL } from "../browser/heroLogo";
import { Button, IconButton, Segmented, Toggle } from "../ui";
import { useLensState } from "../hooks/useLensState";
import { logFail, quiet } from "../failsafe/calls";
import "./PetLabSurface.css";

interface LabDisplay { index: number; x: number; y: number; w: number; h: number; home: boolean }
interface LabState { on: boolean; display: number; map: boolean; displays: LabDisplay[] }

type Move = { id: PetCommand; label: string; icon: React.ReactNode };
const ICON = { size: 15, strokeWidth: 2, "aria-hidden": true } as const;

/** Every move, for testing (labels are what the pet does). */
export const LAB_MOVES: Move[] = [
  { id: "dock", label: "Hop on the Dock", icon: <ArrowUpToLine {...ICON} /> },
  { id: "tuck", label: "Hide behind it", icon: <ArrowDownToLine {...ICON} /> },
  { id: "climb", label: "Climb a window", icon: <Mountain {...ICON} /> },
  { id: "fall", label: "Drop down", icon: <ArrowDown {...ICON} /> },
  { id: "walk", label: "Walk", icon: <Footprints {...ICON} /> },
  { id: "run", label: "Run", icon: <ChevronsRight {...ICON} /> },
  { id: "wave", label: "Wave", icon: <Hand {...ICON} /> },
  { id: "sleep", label: "Nap", icon: <Moon {...ICON} /> },
  { id: "home", label: "Go home", icon: <House {...ICON} /> },
];

const SAMPLE = "Lens · Your timer is done";
const SAMPLE_MS = 5000;

const LAYERS: { id: PetSettings["layer"]; label: string }[] = [
  { id: "free", label: "Free" },
  { id: "front", label: "In front" },
  { id: "top", label: "Over everything" },
];

/** "Display 2 · 2560 × 1440", with Lens's own marked. */
export function displayName(d: LabDisplay): string {
  return `Display ${d.index + 1}${d.home ? " (Lens)" : ""} · ${d.w} × ${d.h}`;
}

export const PetLabSurface: React.FC = () => {
  const { config, updateConfig } = useLensState();
  const [lab, setLab] = useState<LabState | null>(null);
  const [shelf, setShelf] = useState<PetSpec[]>([]);
  const [sample, setSample] = useState<string | null>(null);
  const [lastMove, setLastMove] = useState<string | null>(null);
  const timer = useRef(0);
  const pet = petSettingsOf(config?.pet as Partial<PetSettings> | undefined);
  const out = pet.enabled && pet.level !== "off";
  const spec = useMemo(
    () => (pet.active ? (shelf.find((p) => p.id === pet.active) ?? starterById(pet.active) ?? null) : null) ?? STARTER_PETS[0],
    [pet.active, shelf],
  );
  const orb = pet.roamer === "orb";
  const name = orb ? "the Lens orb" : spec.name || "your pet";

  useEffect(() => {
    document.documentElement.classList.add("lens-petlab-page");
    // Only read the state: Rust opens the lab (Settings › Pets › Open Pet lab). The window can load hidden ahead
    // of time, and opening from here would put it on screen at start-up.
    const read = () => void invoke<LabState>("pet_lab_state").then(setLab).catch(logFail("Pet lab", "read the Pet lab"));
    read();
    // Shown again (Open Pet lab from Settings): the display may have changed.
    const onShow = () => document.visibilityState === "visible" && read();
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("focus", read);
    invoke<unknown[]>("pet_list").then((rows) => setShelf(readPets(rows ?? []).map((r) => r.spec))).catch(quiet);
    const leave = () => void invoke("pet_lab_close").catch(logFail("Pet lab", "close the Pet lab"));
    window.addEventListener("beforeunload", leave);
    return () => {
      window.removeEventListener("beforeunload", leave);
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener("focus", read);
      window.clearTimeout(timer.current);
    };
  }, []);

  const patch = useCallback(
    (p: Partial<PetSettings>) => {
      if (!config) return;
      const next = { ...pet, ...p };
      void updateConfig({ ...config, pet: next as unknown as NonNullable<typeof config.pet> }).catch(logFail("Pet lab", "change the pet"));
    },
    [config, pet, updateConfig],
  );

  const pickReach = (reach: PetSettings["reach"]) => patch({ reach, level: REACH_LEVEL[reach], enabled: true });

  const showSample = () => {
    setSample(SAMPLE);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setSample(null), SAMPLE_MS);
    invoke("pet_notify_sample").catch(logFail("Pet lab", "show a sample bubble"));
  };

  const setLabState = (args: { display?: number; map?: boolean }) =>
    invoke<LabState>("pet_lab_set", args).then(setLab).catch(logFail("Pet lab", "change the lab"));

  const move = (m: Move) => {
    setLastMove(m.label);
    invoke("pet_do", { move: m.id }).catch(logFail("Pet lab", "ask the pet to move"));
  };

  const close = () => {
    invoke("pet_lab_close").catch(logFail("Pet lab", "close the Pet lab"));
  };

  const displays = lab?.displays ?? [];
  const reachCard = REACH_CARDS.find((c) => c.id === pet.reach) ?? REACH_CARDS[0];

  return (
    <div className="plab">
      <header className="plab-head" data-tauri-drag-region>
        <div className="plab-title" data-tauri-drag-region>
          <b data-tauri-drag-region>Pet lab</b>
          <span data-tauri-drag-region>See how {name} gets around, then pick.</span>
        </div>
        <IconButton label="Close the Pet lab" icon={<X size={15} aria-hidden />} onClick={close} size="sm" />
      </header>

      <div className="plab-body">
        <figure className="plab-stage">
          <LabDemo spec={spec} reach={pet.reach} orb={orb} bubble={sample} />
          <figcaption>{reachCard.line}</figcaption>
        </figure>

        {!out ? (
          <div className="plab-away">
            <span>{orb ? "The Lens orb is put away." : `${spec.name || "Your pet"} is put away.`}</span>
            <Button variant="primary" size="sm" onClick={() => patch({ enabled: true, level: pet.level === "off" ? REACH_LEVEL[pet.reach] : pet.level })}>
              Bring it out
            </Button>
          </div>
        ) : null}

        <section className="plab-sec" aria-labelledby="plab-where">
          <h2 id="plab-where">Where it roams</h2>
          <div className="plab-reach" role="radiogroup" aria-labelledby="plab-where">
            {REACH_CARDS.map((c, i) => {
              const on = pet.reach === c.id;
              return (
                <button key={c.id} type="button" role="radio" aria-checked={on} className={`plab-reach-card${on ? " is-selected" : ""}`} onClick={() => pickReach(c.id)}>
                  <span className="plab-reach-meter" aria-hidden="true">
                    {[0, 1, 2].map((k) => (
                      <i key={k} className={k <= i ? "is-on" : ""} />
                    ))}
                  </span>
                  <span className="plab-reach-label">{c.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="plab-sec" aria-labelledby="plab-tells">
          <div className="plab-sec-head">
            <h2 id="plab-tells">What it tells you</h2>
            <Button variant="ghost" size="sm" disabled={!out} onClick={showSample}>
              Preview
            </Button>
          </div>
          <Segmented label="What it tells you" value={pet.notify} options={NOTIFY_OPTIONS} onChange={(v) => patch({ notify: v })} />
          <small className="plab-hint">{NOTIFY_COPY[pet.notify]}</small>
        </section>

        <details className="plab-more">
          <summary>
            <span>More</span>
            <ChevronDown size={15} aria-hidden />
          </summary>
          <div className="plab-more-body">
            <div className="plab-field">
              <span className="plab-field-label">Who roams</span>
              <div className="plab-who" role="radiogroup" aria-label="Who roams">
                <button type="button" role="radio" aria-checked={!orb} className={`plab-who-card${!orb ? " is-selected" : ""}`} onClick={() => patch({ roamer: "pet" })}>
                  <PetCanvas spec={spec} box={32} animate={!orb} />
                  <span>{spec.name || "Your pet"}</span>
                </button>
                <button type="button" role="radio" aria-checked={orb} className={`plab-who-card${orb ? " is-selected" : ""}`} onClick={() => patch({ roamer: "orb" })}>
                  <img src={HERO_URL} alt="" width={32} height={32} draggable={false} />
                  <span>Lens orb</span>
                </button>
              </div>
            </div>

            <div className="plab-field">
              <span className="plab-field-label">Display</span>
              <div className="plab-displays" role="radiogroup" aria-label="Display for the lab">
                {displays.map((d) => (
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
            </div>

            <label className="plab-row">
              <span id="plab-map">Show the map</span>
              <Toggle labelledBy="plab-map" checked={!!lab?.map} onChange={(v) => setLabState({ map: v })} />
            </label>

            <div className="plab-field">
              <span className="plab-field-label">Layer</span>
              <Segmented label="Layer" value={pet.layer} options={LAYERS} onChange={(v) => patch({ layer: v })} />
              <small className="plab-hint">{LAYER_COPY[pet.layer]}</small>
            </div>

            <div className="plab-field">
              <span className="plab-field-label">Moves</span>
              <div className="plab-moves">
                {LAB_MOVES.map((m) => (
                  <button key={m.id} type="button" className="plab-move" disabled={!out} onClick={() => move(m)}>
                    {m.icon}
                    <span>{m.label}</span>
                  </button>
                ))}
              </div>
              <small className="plab-hint" role="status">
                {lastMove ? `${lastMove}.` : "Plays once, then it carries on."}
              </small>
            </div>

            <p className="plab-hint">While the lab is open, {name} shows in screenshots and recordings. Apps connected to Lens can ask for the same moves.</p>
          </div>
        </details>
      </div>
    </div>
  );
};

export default PetLabSurface;
