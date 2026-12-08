import React from "react";
import { Composition } from "remotion";
import { Hero, OneScene } from "./Hero";
import { FPS, SCENES, totalFrames } from "./storyboard";
import { CutFilm } from "./cut/CutFilm";
import { CUTS, cutFrames } from "./cut/cuts";

export const Root: React.FC = () => (
  <>
    {CUTS.map((c) => (
      <Composition key={c.id} id={`Cut-${c.id}`} component={CutFilm} durationInFrames={cutFrames(c)} fps={FPS} width={c.width} height={c.height} defaultProps={{ id: c.id, sound: true }} />
    ))}
    <Composition id="Hero" component={Hero} durationInFrames={totalFrames()} fps={FPS} width={1920} height={1080} defaultProps={{ sound: true }} />
    {SCENES.map((s) => (
      <Composition key={s.id} id={`Scene-${s.id}`} component={OneScene} durationInFrames={s.frames} fps={FPS} width={1920} height={1080} defaultProps={{ id: s.id }} />
    ))}
  </>
);
