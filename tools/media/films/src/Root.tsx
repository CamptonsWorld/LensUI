import React from "react";
import { Composition } from "remotion";
import { Hero, OneScene } from "./Hero";
import { FPS, SCENES, totalFrames } from "./storyboard";

export const Root: React.FC = () => (
  <>
    <Composition id="Hero" component={Hero} durationInFrames={totalFrames()} fps={FPS} width={1920} height={1080} defaultProps={{ sound: true }} />
    {SCENES.map((s) => (
      <Composition key={s.id} id={`Scene-${s.id}`} component={OneScene} durationInFrames={s.frames} fps={FPS} width={1920} height={1080} defaultProps={{ id: s.id }} />
    ))}
  </>
);
