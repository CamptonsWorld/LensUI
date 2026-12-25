// Lens Buddy: the studio window (docs/plans/lens-buddy.md). It gives the studio six things only a
// Lens window has: the theme, the window's own buttons, what Lens is doing right now, so the Buddy
// mirrors Lens Magic the same way the pet does (src/buddy/useLensDoing.ts), a brain and a voice to
// talk with (src/buddy/talk/lensPorts.ts), Lens's own yes to what it senses (src/buddy/lensSense.ts),
// and the camera, whose code and models are only loaded once it is asked for (src/buddy/sight.ts).
//
// Not shown yet: the surface is only registered when Lens is built with LENS_BUDDY=1 (src/features.ts).
// The way in is the Lens Buddy page in Settings (src/settings/pages/BuddyPage.tsx), hidden the same way.
import React, { useCallback, useEffect, useMemo, useRef } from "react";
import { WindowButtons } from "../browser/WindowButtons";
import { BuddyEngine } from "../buddy/engine";
import { useKeptNote } from "../buddy/keepNote";
import { lensSense } from "../buddy/lensSense";
import type { OpenSight } from "../buddy/sight";
import { BuddyStudio } from "../buddy/studio/BuddyStudio";
import { lensTalkPorts } from "../buddy/talk/lensPorts";
import { useLensState } from "../hooks/useLensState";
import { usePhoneLink } from "../buddy/phoneLink";
import { useDesk } from "../buddy/useDesk";
import { buddyLog, useDrawingLog } from "../buddy/useDrawingLog";
import { useLensDoing } from "../buddy/useLensDoing";
import { useOutside } from "../buddy/useOutside";

export const BuddySurface: React.FC = () => {
  const { config } = useLensState();
  const engine = useMemo(() => new BuddyEngine(), []);
  const ports = useMemo(lensTalkPorts, []);
  const sense = useMemo(lensSense, []);
  const desk = useDesk();
  usePhoneLink();
  useKeptNote();
  useDrawingLog("the studio");
  useLensDoing(engine);
  const sky = useOutside(engine);
  // The camera picked for gestures is the one a person looks into.
  const camera = useRef("");
  camera.current = config?.gestures?.camera ?? "";
  const sight = useCallback<OpenSight>(async (ask) => {
    const { openSight } = await import("../buddy/sight");
    await openSight({ ...ask, camera: camera.current, told: buddyLog });
  }, []);

  // This page has only just opened, so it has neither on, whatever it had before it was loaded again.
  useEffect(() => {
    sense.off("camera");
    sense.off("microphone");
  }, [sense]);
  useEffect(() => {
    document.documentElement.classList.add("lens-buddy-page");
    return () => {
      document.documentElement.classList.remove("lens-buddy-page");
    };
  }, []);

  return (
    <BuddyStudio
      ports={ports}
      engine={engine}
      desk={desk}
      sky={sky}
      sense={sense}
      sight={sight}
      windowButtons={<WindowButtons styleVariant={config?.windowControls?.style} order={config?.windowControls?.order} />}
    />
  );
};
