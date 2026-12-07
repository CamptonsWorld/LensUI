import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile } from "remotion";
import { CUES } from "./sound";
import { SCENES, sceneStarts, type SceneId } from "./storyboard";
import { C, loadFont } from "./theme";
import { Browser } from "./scenes/Browser";
import { Docks } from "./scenes/Docks";
import { End } from "./scenes/End";
import { Magic } from "./scenes/Magic";
import { Open } from "./scenes/Open";
import { Settings } from "./scenes/Settings";
import { Store } from "./scenes/Store";
import { Themes } from "./scenes/Themes";
import { Wallpapers } from "./scenes/Wallpapers";

export const SCENE_COMPONENTS: Record<SceneId, React.FC> = {
  open: Open,
  docks: Docks,
  settings: Settings,
  themes: Themes,
  browser: Browser,
  store: Store,
  magic: Magic,
  wallpapers: Wallpapers,
  end: End,
};

export const Hero: React.FC<{ sound?: boolean }> = ({ sound = true }) => {
  loadFont();
  const starts = sceneStarts();
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      {SCENES.map((s) => {
        const Comp = SCENE_COMPONENTS[s.id];
        return (
          <Sequence key={s.id} name={s.id} from={starts[s.id]} durationInFrames={s.frames}>
            <Comp />
          </Sequence>
        );
      })}
      {sound &&
        CUES.map((c, i) => (
          <Sequence key={i} from={starts[c.scene] + c.at} durationInFrames={90} name={`sfx ${c.sfx}`}>
            <Audio src={staticFile(`sfx/${c.sfx}.wav`)} volume={c.volume ?? 1} />
          </Sequence>
        ))}
    </AbsoluteFill>
  );
};

/** One scene on its own, for fast iteration in Studio and stills. */
export const OneScene: React.FC<{ id: SceneId }> = ({ id }) => {
  loadFont();
  const Comp = SCENE_COMPONENTS[id];
  return <Comp />;
};
