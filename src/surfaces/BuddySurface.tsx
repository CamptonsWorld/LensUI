// Lens Buddy: the studio window (docs/plans/lens-buddy.md). It gives the studio four things only a
// Lens window has: the theme, the window's own buttons, what Lens is doing right now, so the Buddy
// mirrors Lens Magic the same way the pet does (src/buddy/lensLink.ts), and a brain and a voice to
// talk with (src/buddy/talk/lensPorts.ts).
//
// Not shown yet: the surface is only registered when Lens is built with LENS_BUDDY=1 (src/features.ts).
// The way in is the Lens Buddy page in Settings (src/settings/pages/BuddyPage.tsx), hidden the same way.
import React, { useEffect, useMemo } from "react";
import { listen } from "@tauri-apps/api/event";
import { WindowButtons } from "../browser/WindowButtons";
import { BuddyEngine } from "../buddy/engine";
import { LENS_EVENTS, stateFromEvent } from "../buddy/lensLink";
import { BuddyStudio } from "../buddy/studio/BuddyStudio";
import { lensTalkPorts } from "../buddy/talk/lensPorts";
import { logFail, quiet } from "../failsafe/calls";
import { useLensState } from "../hooks/useLensState";
import { usePhoneLink } from "../buddy/phoneLink";

export const BuddySurface: React.FC = () => {
  const { config } = useLensState();
  const engine = useMemo(() => new BuddyEngine(), []);
  const ports = useMemo(lensTalkPorts, []);
  usePhoneLink();

  useEffect(() => {
    document.documentElement.classList.add("lens-buddy-page");
    // Every event is heard, even one that repeats the state: hearing it again is what keeps a long
    // "thinking" from being taken for a stuck one.
    const offs = LENS_EVENTS.map((name) =>
      listen(name, (e) => {
        const state = stateFromEvent(name, e.payload, Date.now());
        if (state) engine.setMagic(state);
      }),
    );
    for (const off of offs) off.catch(logFail("Lens Buddy", "listen for what Lens is doing"));
    return () => {
      document.documentElement.classList.remove("lens-buddy-page");
      // A listener that never attached has nothing to remove; that failure was logged above.
      for (const off of offs) void off.then((stop) => stop()).catch(quiet);
    };
  }, [engine]);

  return (
    <BuddyStudio
      ports={ports}
      engine={engine}
      windowButtons={<WindowButtons styleVariant={config?.windowControls?.style} order={config?.windowControls?.order} />}
    />
  );
};
