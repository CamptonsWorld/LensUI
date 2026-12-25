/** Controls for the world in front of a look: what it does when it is touched, its light and its place. */
import React from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "../../../ui";
import { WORLD_CAMERAS, WORLD_COLOURS, WORLD_LIGHTS, WORLD_PIXELS, WORLD_RANGES, WORLD_STEPS, WORLD_WEATHERS, defaultWorld, openToSky, type Weather, type WorldState } from "../engine";
import { useOutside, type Outside } from "../outside";
import { ChipChoice, LabSlider, Section, Segmented, Toggle } from "./controls";
import type { SetFn } from "./ControlsPanel";
import { useWorld, useWorldCards } from "./world";
import { vars } from "./vars";

const DEGREES = 180 / Math.PI;
type Slider = Exclude<keyof typeof WORLD_RANGES, "yaw">;
/** What each weather is called in "snow now". */
const NOW: Record<Weather, string> = { own: "its own weather", rain: "rain", snow: "snow", mist: "mist", blossom: "blossom", autumn: "autumn leaves", fireflies: "fireflies" };

/** Where the weather of a world comes from while it is "Like outside". */
function weatherSays({ weather, told }: Outside): string {
  if (!told) return `Goes by the season: ${NOW[weather]} now. The real weather comes from the Weather widget on your Dashboard.`;
  if (weather === "rain" || weather === "snow" || weather === "mist") return `From the Weather widget on your Dashboard: ${NOW[weather]} now.`;
  return `The Weather widget says it's dry, so ${weather === "own" ? "this world keeps its own weather" : `it goes by the season: ${NOW[weather]} now`}.`;
}

export const WorldSection: React.FC<{
  place: WorldState;
  set: SetFn;
  advanced: boolean;
  open: boolean;
  onToggle: () => void;
  /** Does what a touch of one of its spots does. */
  onPlay: (touch: string) => void;
  onRemove: () => void;
}> = ({ place, set, advanced, open, onToggle, onPlay, onRemove }) => {
  const world = useWorld(place.id);
  const about = useWorldCards()?.[place.id]?.about;
  const outside = useOutside(place.light === "outside" || place.weather === "outside");
  const change = (patch: Partial<WorldState>, commit = false) => set((s) => (s.world ? { ...s, world: { ...s.world, ...patch } } : s), commit);
  const slider = (key: Slider, label: string) => {
    const [min, max, defaultValue, step] = WORLD_RANGES[key];
    return <LabSlider key={key} label={label} value={place[key]} min={min} max={max} step={step} defaultValue={defaultValue} onChange={(v) => change({ [key]: v })} onCommit={() => set({}, true)} />;
  };
  const reset = () => {
    const { light, ...fresh } = defaultWorld(place.id);
    change({ ...fresh, light: world?.header.light ?? light }, true);
  };
  if (world === null) {
    return (
      <Section id="world" title="World" open={open} onToggle={onToggle}>
        <p className="bd-blurb">Couldn't open this look's world. The rest of the look still works.</p>
        <Button size="sm" className="bd-b" onClick={onRemove}>
          Remove world
        </Button>
      </Section>
    );
  }
  const turn = (world?.header.view.turn ?? WORLD_RANGES.yaw[1]) * DEGREES;
  const lamp = place.lamp ?? world?.header.lamp ?? "#FFC46B";
  return (
    <Section id="world" title={world ? `World: ${world.header.name}` : "World"} open={open} onToggle={onToggle} onReset={reset}>
      {about && <p className="bd-blurb">{about}</p>}
      {world && world.header.spots.length > 0 && (
        <>
          <div className="bd-field-label">Click here or in the scene</div>
          <div className="bd-row wrap">
            {world.header.spots.map(({ name }) => (
              <button data-weight="light" key={name} type="button" className="bd-chip" onClick={() => onPlay(name)}>
                {name}
              </button>
            ))}
          </div>
        </>
      )}
      <Toggle label="Reacts to your pointer" hint="On your desktop too. Your icons work as usual." checked={place.touch} onChange={(touch) => change({ touch }, true)} />
      <Toggle label="Things happen by themselves" hint="Now and then, without a click." checked={place.alive} onChange={(alive) => change({ alive }, true)} />
      <div className="bd-field-label">Light</div>
      <ChipChoice label="Light" value={place.light} options={WORLD_LIGHTS} onChange={(light) => change({ light }, true)} />
      {outside && place.light === "outside" && <p className="bd-hint">Follows the Sun where you are: {outside.light} now.</p>}
      {openToSky(place.id) && (
        <>
          <div className="bd-field-label">Weather</div>
          <ChipChoice label="Weather" value={place.weather} options={WORLD_WEATHERS} onChange={(weather) => change({ weather }, true)} />
          {outside && place.weather === "outside" && <p className="bd-hint">{weatherSays(outside)}</p>}
          {place.weather === "fireflies" && (place.light === "outside" ? outside?.light : place.light) === "day" && <p className="bd-hint">Fireflies come out after the day, so it's dusk here.</p>}
        </>
      )}
      {slider("size", "Size")}
      <LabSlider label="Turn" unit="°" value={place.yaw * DEGREES} min={-turn} max={turn} step={1} defaultValue={0} onChange={(v) => change({ yaw: v / DEGREES })} onCommit={() => set({}, true)} />
      {advanced && (
        <>
          {slider("x", "Across")}
          {slider("y", "Down")}
          <div className="bd-field-label">Pixels</div>
          <Segmented label="Pixels" small value={place.pixels} options={WORLD_PIXELS} onChange={(pixels) => change({ pixels }, true)} />
          <div className="bd-field-label">Colours</div>
          <Segmented label="Colours" small value={place.colours} options={WORLD_COLOURS} onChange={(colours) => change({ colours }, true)} />
          {slider("ink", "Outline")}
          {slider("dither", "Dots between tones")}
          <div className="bd-field-label">Pictures a second</div>
          <Segmented label="Pictures a second" small value={String(place.steps)} options={WORLD_STEPS.map((n) => ({ id: String(n), label: String(n) }))} onChange={(v) => change({ steps: Number(v) }, true)} />
          <div className="bd-field-label">Camera</div>
          <Segmented label="Camera" small value={place.camera} options={WORLD_CAMERAS} onChange={(camera) => change({ camera }, true)} />
          <div className="bd-row">
            <label className="bd-swatch bd-lamp bd-v-bg" ref={vars({ "--bd-bg": lamp })}>
              <input type="color" value={lamp.toLowerCase()} aria-label="Lamp colour" onChange={(e) => change({ lamp: e.target.value.toUpperCase() })} onBlur={() => set({}, true)} />
            </label>
            <span className="bd-field-label">Lamp colour</span>
            {place.lamp && (
              <button data-weight="medium" type="button" className="bd-icon-btn small" aria-label="Use the world's own lamp colour" onClick={() => change({ lamp: null }, true)}>
                <RotateCcw size={12} aria-hidden />
              </button>
            )}
          </div>
          {slider("lampPower", "Lamp brightness")}
          {slider("skyLight", "Sky brightness")}
          {slider("skyCalm", "Flatter sky")}
        </>
      )}
      <div className="bd-row">
        <Button size="sm" className="bd-b" onClick={onRemove}>
          Remove world
        </Button>
      </div>
    </Section>
  );
};
