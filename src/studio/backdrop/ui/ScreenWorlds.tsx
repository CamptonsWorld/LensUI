/** "A different world on each screen": the screens as they stand on the desk, each with its world. */
import React from "react";
import { screensBox } from "../../../wallpapers/ScreensPicker";
import { screenNumber } from "../../../surfaces/screenNumber";
import type { WallpaperScreen } from "../../../surfaces/wallpaperTypes";
import { WORLDS, worldAt, worldPicture } from "../engine";
import { vars } from "./vars";
import "../../../wallpapers/screens.css";

export const ScreenWorlds: React.FC<{
  screens: WallpaperScreen[];
  /** The world in the Lab, which the main screen will show. */
  chosen: string | undefined;
  /** The worlds somebody gave to a screen, by the screen's key. The others get one by themselves. */
  given: Record<string, string>;
  onGive: (given: Record<string, string>) => void;
}> = ({ screens, chosen, given, onGive }) => {
  const box = screensBox(screens);
  const shows = (s: WallpaperScreen): string | undefined =>
    s.main ? chosen : (given[s.key] ?? (chosen && worldAt(0, chosen, screenNumber(`wallpaper-${s.key}`, screens))));
  // Pressing a screen that was given this world leaves the choice to Lens again.
  const press = ({ key }: WallpaperScreen) => {
    const { [key]: had, ...rest } = given;
    if (chosen) onGive(had === chosen ? rest : { ...rest, [key]: chosen });
  };
  return (
    <div className="wps">
      <div className="wps-map bd-desk" ref={vars({ "--bd-shape": `${box.w} / ${box.h}` })} role="group" aria-label="Your screens">
        {screens.map((s) => {
          const id = shows(s);
          const name = WORLDS.find((w) => w.id === id)?.name ?? "Your look";
          const at = vars({
            "--bd-x": `${((s.x - box.x) / box.w) * 100}%`,
            "--bd-y": `${((s.y - box.y) / box.h) * 100}%`,
            "--bd-w": `${(s.width / box.w) * 100}%`,
            "--bd-h": `${(s.height / box.h) * 100}%`,
          });
          const inside = (
            <>
              {id && <img className="wps-pic wps-pic-fill" src={worldPicture(id)} alt="" draggable={false} />}
              <span className="wps-tag">{s.main ? <span className="wps-main">Main</span> : <span className="wps-num">{s.number}</span>}</span>
            </>
          );
          return s.main ? (
            <div key={s.key} className="wps-screen" ref={at} role="img" aria-label={`Main screen: ${name}`}>
              {inside}
            </div>
          ) : (
            <button key={s.key} type="button" data-weight="light" className={`wps-screen ${given[s.key] ? "is-selected" : ""}`} ref={at} aria-label={`Screen ${s.number}: ${name}`} aria-pressed={!!given[s.key]} disabled={!chosen} onClick={() => press(s)}>
              {inside}
            </button>
          );
        })}
      </div>
      <p className="bd-hint">{chosen ? "Press a screen to give it the world open in the Lab. Press it again and Lens picks." : "Pick a world, then press the screen it goes on."}</p>
    </div>
  );
};
