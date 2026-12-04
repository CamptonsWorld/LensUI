// Lens Pets: the Pet lab (docs/plans/pets.md §11.1). A small panel that takes the pet to a display you pick and
// lets you put it through everything: every move on a button, who roams, the layer and the level one tap away,
// and a map of the floors and walls it sees. While it is open the pet shows in screenshots; closing it puts the
// pet back on its own display and out of captures again. The panel is a window, so the pet can climb it too.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { ArrowDown, ArrowDownToLine, ArrowUpToLine, ChevronsRight, Footprints, Hand, House, Moon, Mountain, X } from "lucide-react";
import type { PetLevel, PetSettings, PetSpec } from "../pets/types";
import type { PetCommand } from "../pets/life/behaviour";
import { LAYER_COPY, LEVEL_COPY, petSettingsOf, readPets } from "../pets/studio/studio";
import { STARTER_PETS, starterById } from "../pets/art/starters";
import { PetCanvas } from "../pets/studio/PetCanvas";
import { HERO_URL } from "../browser/heroLogo";
import { Button, IconButton, Segmented, Toggle } from "../ui";
import { useLensState } from "../hooks/useLensState";
import { logFail, quiet } from "../failsafe/calls";
import "./PetLabSurface.css";

interface LabDisplay { index: number; x: number; y: number; w: number; h: number; home: boolean }
interface LabState { on: boolean; display: number; map: boolean; displays: LabDisplay[] }

type MoveGroup = "dock" | "around" | "fun";
type Move = { id: PetCommand; label: string; doing: string; group: MoveGroup; icon: React.ReactNode };

const ICON = { size: 16, strokeWidth: 2, "aria-hidden": true } as const;

/** The moves, in the order people try them (labels are what the pet does). */
export const LAB_MOVES: Move[] = [
  { id: "dock", label: "Hop on", doing: "Hopping onto the Dock", group: "dock", icon: <ArrowUpToLine {...ICON} /> },
  { id: "tuck", label: "Hide behind", doing: "Hiding behind the Dock", group: "dock", icon: <ArrowDownToLine {...ICON} /> },
  { id: "climb", label: "Climb a window", doing: "Climbing the nearest window", group: "around", icon: <Mountain {...ICON} /> },
  { id: "fall", label: "Drop down", doing: "Dropping from the top of the screen", group: "around", icon: <ArrowDown {...ICON} /> },
  { id: "walk", label: "Walk", doing: "Walking across", group: "around", icon: <Footprints {...ICON} /> },
  { id: "run", label: "Run", doing: "Running across", group: "around", icon: <ChevronsRight {...ICON} /> },
  { id: "wave", label: "Wave", doing: "Waving at you", group: "fun", icon: <Hand {...ICON} /> },
  { id: "sleep", label: "Nap", doing: "Taking a nap", group: "fun", icon: <Moon {...ICON} /> },
];
const HOME_MOVE: Move = { id: "home", label: "Go home", doing: "Heading back to its spot", group: "fun", icon: <House {...ICON} /> };

const GROUPS: { id: MoveGroup; label: string }[] = [
  { id: "dock", label: "The Dock" },
  { id: "around", label: "Getting around" },
  { id: "fun", label: "For fun" },
];

const LAYERS: { id: PetSettings["layer"]; label: string }[] = [
  { id: "free", label: "Free" },
  { id: "front", label: "In front" },
  { id: "top", label: "Over everything" },
];
const LEVELS: { id: PetLevel; label: string }[] = [
  { id: "resting", label: "Resting" },
  { id: "passive", label: "Passive" },
  { id: "lively", label: "Lively" },
  { id: "showtime", label: "Showtime" },
];

/** How long a pressed move stays lit. */
const PLAYING_MS = 2400;

/** "Display 2 · 2560 × 1440", with Lens's own marked. */
export function displayName(d: LabDisplay): string {
  return `Display ${d.index + 1}${d.home ? " (Lens)" : ""} · ${d.w} × ${d.h}`;
}

/** The displays laid out as they sit, scaled into a w × h box (px), centred. */
export function displayTiles(list: LabDisplay[], w: number, h: number, gap = 6): { d: LabDisplay; x: number; y: number; w: number; h: number }[] {
  if (!list.length) return [];
  const minX = Math.min(...list.map((d) => d.x));
  const minY = Math.min(...list.map((d) => d.y));
  const maxX = Math.max(...list.map((d) => d.x + d.w));
  const maxY = Math.max(...list.map((d) => d.y + d.h));
  const k = Math.min(w / (maxX - minX), h / (maxY - minY));
  const ox = (w - (maxX - minX) * k) / 2;
  const oy = (h - (maxY - minY) * k) / 2;
  return list.map((d) => ({
    d,
    x: Math.round(ox + (d.x - minX) * k + gap / 2),
    y: Math.round(oy + (d.y - minY) * k + gap / 2),
    w: Math.max(24, Math.round(d.w * k - gap)),
    h: Math.max(18, Math.round(d.h * k - gap)),
  }));
}

const MAP_W = 344;
/** Keep in step with .plab-screens height in PetLabSurface.css. */
const MAP_H = 96;

export const PetLabSurface: React.FC = () => {
  const { config, updateConfig } = useLensState();
  const [lab, setLab] = useState<LabState | null>(null);
  const [playing, setPlaying] = useState<Move | null>(null);
  const [shelf, setShelf] = useState<PetSpec[]>([]);
  const timer = useRef(0);
  const pet = petSettingsOf(config?.pet as Partial<PetSettings> | undefined);
  const out = pet.enabled && pet.level !== "off";
  const spec = useMemo(
    () => (pet.active ? (shelf.find((p) => p.id === pet.active) ?? starterById(pet.active) ?? null) : null) ?? STARTER_PETS[0],
    [pet.active, shelf],
  );
  const name = spec.name || "your pet";

  useEffect(() => {
    document.documentElement.classList.add("lens-petlab-page");
    // Opened from Settings: Rust already chose the display; a reload asks again.
    invoke<LabState>("pet_lab_state").then((s) => (s.on ? setLab(s) : invoke<LabState>("pet_lab_open", {}).then(setLab))).catch(logFail("Pet lab", "open the Pet lab"));
    invoke<unknown[]>("pet_list").then((rows) => setShelf(readPets(rows ?? []).map((r) => r.spec))).catch(quiet);
    const leave = () => void invoke("pet_lab_close").catch(logFail("Pet lab", "close the Pet lab"));
    window.addEventListener("beforeunload", leave);
    return () => {
      window.removeEventListener("beforeunload", leave);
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

  const setLabState = (args: { display?: number; map?: boolean }) =>
    invoke<LabState>("pet_lab_set", args).then(setLab).catch(logFail("Pet lab", "change the lab"));

  const move = (m: Move) => {
    setPlaying(m);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setPlaying(null), PLAYING_MS);
    invoke("pet_do", { move: m.id }).catch(logFail("Pet lab", "ask the pet to move"));
  };

  const close = () => {
    invoke("pet_lab_close").catch(logFail("Pet lab", "close the Pet lab"));
  };

  const displays = lab?.displays ?? [];
  const chosen = displays.find((d) => d.index === lab?.display);
  const tiles = displayTiles(displays, MAP_W, MAP_H);
  const orb = pet.roamer === "orb";

  const moveButton = (m: Move, wide = false) => (
    <button
      key={m.id}
      type="button"
      className={`plab-move${wide ? " is-wide" : ""}${playing?.id === m.id ? " is-playing" : ""}`}
      disabled={!out}
      onClick={() => move(m)}
    >
      <span className="plab-move-icon">{m.icon}</span>
      <span>{m.label}</span>
    </button>
  );

  return (
    <div className="plab">
      <header className="plab-head" data-tauri-drag-region>
        <span className="plab-avatar" data-tauri-drag-region aria-hidden="true">
          {orb ? <img src={HERO_URL} alt="" draggable={false} /> : <PetCanvas spec={spec} pose={out ? "idle" : "sleep"} box={36} />}
        </span>
        <div className="plab-title" data-tauri-drag-region>
          <b data-tauri-drag-region>Pet lab</b>
          <span data-tauri-drag-region>{orb ? "Put the Lens orb through every move." : `Put ${name} through every move.`}</span>
        </div>
        <IconButton label="Close the Pet lab" icon={<X size={15} aria-hidden />} onClick={close} size="sm" />
      </header>

      <div className="plab-body">
        {!out ? (
          <div className="plab-away">
            <span>{orb ? "The Lens orb is put away." : `${name} is put away.`}</span>
            <Button variant="primary" size="sm" onClick={() => patch({ enabled: true, level: pet.level === "off" ? "lively" : pet.level })}>
              Bring it out
            </Button>
          </div>
        ) : null}

        <section className="plab-card" aria-labelledby="plab-where">
          <div className="plab-card-head">
            <h2 id="plab-where">Where it plays</h2>
            <span className="plab-meta">{chosen ? `${chosen.w} × ${chosen.h}` : ""}</span>
          </div>
          <div className="plab-screens" role="radiogroup" aria-label="Display for the lab">
            {tiles.map(({ d, x, y, w, h }) => {
              const on = lab?.display === d.index;
              // Where the display sits is data, so its tile is placed from it.
              const at: React.CSSProperties = { left: x, top: y, width: w, height: h };
              return (
                <button
                  key={d.index}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={displayName(d)}
                  className={`plab-screen${on ? " is-selected" : ""}`}
                  style={at}
                  onClick={() => setLabState({ display: d.index })}
                >
                  <span className="plab-screen-n">{d.index + 1}</span>
                  {d.home ? <span className="plab-screen-dock" aria-hidden="true" /> : null}
                  {on ? <span className="plab-screen-pet" aria-hidden="true" /> : null}
                </button>
              );
            })}
          </div>
          <p className="plab-fine">{displays.length > 1 ? "Tap a screen to send it there. The one with the Dock line is Lens's." : "It plays on this screen."}</p>
          <label className="plab-row">
            <span className="plab-row-text">
              <span id="plab-map">Show the map</span>
              <small>Lines for every floor and wall it can use.</small>
            </span>
            <Toggle labelledBy="plab-map" checked={!!lab?.map} onChange={(v) => setLabState({ map: v })} />
          </label>
        </section>

        <section className="plab-card" aria-labelledby="plab-moves">
          <div className="plab-card-head">
            <h2 id="plab-moves">Moves</h2>
          </div>
          {GROUPS.map((g) => (
            <div key={g.id} className="plab-group">
              <span className="plab-group-label">{g.label}</span>
              <div className="plab-moves">{LAB_MOVES.filter((m) => m.group === g.id).map((m) => moveButton(m))}</div>
            </div>
          ))}
          {moveButton(HOME_MOVE, true)}
          <p className={`plab-now${playing ? " is-on" : ""}`} role="status">
            {playing ? `${playing.doing}…` : out ? "Pick a move. It plays even when it's resting." : "Bring it out to try the moves."}
          </p>
        </section>

        <section className="plab-card" aria-labelledby="plab-behaves">
          <div className="plab-card-head">
            <h2 id="plab-behaves">How it behaves</h2>
          </div>
          <div className="plab-field">
            <span className="plab-field-label">Who roams</span>
            <div className="plab-who" role="radiogroup" aria-label="Who roams">
              <button type="button" role="radio" aria-checked={!orb} className={`plab-who-card${!orb ? " is-selected" : ""}`} onClick={() => patch({ roamer: "pet" })}>
                <PetCanvas spec={spec} box={40} animate={!orb} />
                <span>{spec.name || "Your pet"}</span>
              </button>
              <button type="button" role="radio" aria-checked={orb} className={`plab-who-card${orb ? " is-selected" : ""}`} onClick={() => patch({ roamer: "orb" })}>
                <img src={HERO_URL} alt="" width={40} height={40} draggable={false} />
                <span>Lens orb</span>
              </button>
            </div>
          </div>
          <div className="plab-field">
            <span className="plab-field-label">Layer</span>
            <Segmented label="Layer" value={pet.layer} options={LAYERS} onChange={(v) => patch({ layer: v })} />
            <small className="plab-hint">{LAYER_COPY[pet.layer]}</small>
          </div>
          <div className="plab-field">
            <span className="plab-field-label">How lively</span>
            <Segmented label="How lively" value={pet.level === "off" ? "passive" : pet.level} options={LEVELS} disabled={!out} onChange={(v) => patch({ level: v })} />
            <small className="plab-hint">{LEVEL_COPY[pet.level === "off" ? "passive" : pet.level]}</small>
          </div>
        </section>

        <p className="plab-fine plab-foot">While the lab is open, {orb ? "the orb" : name} shows in screenshots and recordings. Apps connected to Lens can ask for the same moves.</p>
      </div>
    </div>
  );
};

export default PetLabSurface;
