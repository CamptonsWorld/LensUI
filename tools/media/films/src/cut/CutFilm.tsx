import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile } from "remotion";
import { TONE } from "./palette";
import { SlideView } from "./Slides";
import { CUTS } from "./cuts";
import type { Slide } from "./types";

// Plays a cut: slides back to back with hard cuts, plus calm sounds placed from the slide kinds.
function cues(s: Slide): { at: number; sfx: string; volume: number }[] {
  switch (s.kind) {
    case "logo":
      return [{ at: 0, sfx: "chime", volume: 0.8 }, { at: 10, sfx: "whoosh", volume: 0.6 }];
    case "end":
      return [{ at: 0, sfx: "chime", volume: 0.9 }];
    case "title":
      return [{ at: 0, sfx: "whoosh", volume: 0.55 }];
    case "dock": {
      return s.styles.map((_, i) => ({ at: i * s.each, sfx: "tap", volume: 0.55 }));
    }
    case "looks":
      return s.looks.map((_, i) => ({ at: i * s.each, sfx: "tap", volume: 0.35 }));
    case "magic":
      return [{ at: 0, sfx: "swell", volume: 1 }];
    default:
      return [{ at: 0, sfx: "tap", volume: 0.5 }];
  }
}

export const CutFilm: React.FC<{ id: string; sound?: boolean }> = ({ id, sound = true }) => {
  const cut = CUTS.find((c) => c.id === id)!;
  let at = 0;
  return (
    <AbsoluteFill style={{ background: TONE.ink }}>
      {cut.slides.map((s, i) => {
        const from = at;
        at += s.frames;
        return (
          <Sequence key={i} from={from} durationInFrames={s.frames} name={`${i + 1} ${s.kind}${"label" in s ? ` ${s.label}` : "text" in s ? ` ${s.text}` : ""}`}>
            <SlideView s={s} />
            {sound &&
              cues(s).map((c, j) => (
                <Sequence key={j} from={c.at} durationInFrames={60} layout="none">
                  <Audio src={staticFile(`sfx/${c.sfx}.wav`)} volume={c.volume} />
                </Sequence>
              ))}
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
