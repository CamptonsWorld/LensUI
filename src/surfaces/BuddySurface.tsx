// Lens Buddy: the studio window (docs/plans/lens-buddy.md). It gives the studio four things only a
// Lens window has: the theme, the window's own buttons, what Lens is doing right now, so the Buddy
// mirrors Lens Magic the same way the pet does (src/buddy/useLensDoing.ts), and a brain and a voice to
// talk with (src/buddy/talk/lensPorts.ts).
//
// Not shown yet: the surface is only registered when Lens is built with LENS_BUDDY=1 (src/features.ts).
// The way in is the Lens Buddy page in Settings (src/settings/pages/BuddyPage.tsx), hidden the same way.
import React, { useEffect, useMemo } from "react";
import { WindowButtons } from "../browser/WindowButtons";
import { BuddyEngine } from "../buddy/engine";
import { useKeptNote } from "../buddy/keepNote";
import { BuddyStudio } from "../buddy/studio/BuddyStudio";
import { lensTalkPorts } from "../buddy/talk/lensPorts";
import { useLensState } from "../hooks/useLensState";
import { usePhoneLink } from "../buddy/phoneLink";
import { useDesk } from "../buddy/useDesk";
import { useDrawingLog } from "../buddy/useDrawingLog";
import { useLensDoing } from "../buddy/useLensDoing";
import { useOutside } from "../buddy/useOutside";

export const BuddySurface: React.FC = () => {
  const { config } = useLensState();
  const engine = useMemo(() => new BuddyEngine(), []);
  const ports = useMemo(lensTalkPorts, []);
  const desk = useDesk();
  usePhoneLink();
  useKeptNote();
  useDrawingLog("the studio");
  useLensDoing(engine);
  const sky = useOutside(engine);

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
      windowButtons={<WindowButtons styleVariant={config?.windowControls?.style} order={config?.windowControls?.order} />}
    />
  );
};
