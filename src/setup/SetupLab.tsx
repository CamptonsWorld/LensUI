// Backdrop Lab inside setup (docs/SETUP.md, the wallpaper page). The real Lab grows out of the
// wallpaper examples into a sunken panel on the same page: no new window, and the setup's own Back
// and Next stay where they are. What you make is never lost: the Lab keeps its current look on this
// PC (lens.backdrop.current, src/studio/backdrop/store.ts), so leaving it any way (its own close
// button, Back to the examples, setup's Next) keeps your look as the pick, and opening it again
// carries on where you were. Picking a ready look on the page starts the Lab from that look.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, RotateCcw } from "lucide-react";
import type { LensConfig } from "../types/lens";
import { encodeState, presetById, HERO_PRESET_ID } from "../studio/backdrop/engine";
import { loadCurrent } from "../studio/backdrop/store";
import { BACKDROP_SCENE, type SetupChoices } from "./flow";
import { LiveFrame } from "./LiveFrame";

type LabLook = Record<string, unknown>;

/** The look the Lab is on now, as Backdrop Lab wallpaper options. */
function labNow(): LabLook | null {
  const s = loadCurrent();
  return s ? { preset: "custom", code: encodeState(s) } : null;
}

/** Where the Lab should start: your Lab look from this setup, else the ready look you picked. */
function startCode(choices: SetupChoices): string | null {
  const own = choices.wallpaperLab?.code;
  if (typeof own === "string") return own;
  const p = presetById(choices.wallpaper ?? HERO_PRESET_ID);
  return p ? encodeState(p.state) : null;
}

export function useSetupLab(choices: SetupChoices, setChoices: React.Dispatch<React.SetStateAction<SetupChoices>>) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [frameKey, setFrameKey] = useState(0);
  const openedWith = useRef<string | null>(null);

  const openLab = useCallback(() => {
    const code = startCode(choices);
    const cur = loadCurrent();
    // Start from what is picked on the page. A Lab that is already on that look keeps going as it was.
    if (code && (!cur || encodeState(cur) !== code)) {
      try {
        localStorage.setItem("lens.backdrop.current", JSON.stringify(code)); // what saveCurrent writes
      } catch {
        /* storage unavailable: the Lab starts on its own default */
      }
      setFrameKey((k) => k + 1);
    }
    openedWith.current = code;
    setMounted(true);
    setOpen(true);
  }, [choices]);

  /** keep: leave the Lab, keeping its look if you changed anything. use: pick its look. discard: back to the ready looks. */
  const closeLab = useCallback(
    (how: "keep" | "use" | "discard" = "keep", look?: LabLook) => {
      if (!open && how === "keep" && !look) return;
      setOpen(false);
      if (how === "discard") {
        setChoices((c) => ({ ...c, wallpaperLab: undefined }));
        return;
      }
      const now = look ?? labNow();
      if (!now) return;
      if (how === "use" || look || now.code !== openedWith.current) setChoices((c) => ({ ...c, wallpaper: undefined, wallpaperLab: now }));
    },
    [open, setChoices],
  );

  // Esc closes the Lab, keeping your look (setup's own Esc would skip the whole setup).
  useEffect(() => {
    if (!open) return;
    const on = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      closeLab("keep");
    };
    window.addEventListener("keydown", on, true);
    return () => window.removeEventListener("keydown", on, true);
  }, [open, closeLab]);

  return { open, mounted, frameKey, openLab, closeLab };
}

interface PanelProps {
  lab: ReturnType<typeof useSetupLab>;
  config: LensConfig;
}

/** The sunken panel the real Backdrop Lab runs in, over the wallpaper examples' place. */
export const SetupLabPanel: React.FC<PanelProps> = ({ lab, config }) => {
  if (!lab.mounted) return null;
  return (
    <div className={`wiz-lab ${lab.open ? "is-open" : ""}`} role="region" aria-label="Backdrop Lab" aria-hidden={!lab.open} inert={!lab.open ? true : undefined}>
      <LiveFrame
        key={lab.frameKey}
        className="wiz-lab-frame"
        src="shell.html?surface=studio&view=backdrop&label=studio"
        title="Backdrop Lab"
        config={config}
        width={1440}
        height={900}
        fit="fill"
        zoom={0.8}
        interactive
        onAct={(cmd, args) => {
          const look = (args.settings as { sceneOptions?: Record<string, LabLook> } | undefined)?.sceneOptions?.[BACKDROP_SCENE];
          if (cmd === "set_wallpaper_settings_cmd" && look) lab.closeLab("use", look);
        }}
        // The Lab's own close button: back to the examples, keeping what you made.
        onWindow={() => lab.closeLab("keep")}
      />
    </div>
  );
};

/** The left side while the Lab is open: what to do, and the ways back. */
export const SetupLabFlow: React.FC<{ lab: ReturnType<typeof useSetupLab>; made: boolean }> = ({ lab, made }) => (
  <div className="wiz-lab-flow">
    <ol className="wiz-lab-steps">
      <li>
        <strong>Start from your pick.</strong> The Lab opens on the look you chose here, or press Inspire in it.
      </li>
      <li>
        <strong>Shape it.</strong> Colours, motion and shapes change right away.
      </li>
      <li>
        <strong>Use it.</strong> Press Use this look, or just go back: what you made is kept.
      </li>
    </ol>
    <div className="wiz-lab-actions">
      <button type="button" data-weight="medium" className="wiz-lab-use" onClick={() => lab.closeLab("use")} data-setup-lab-use>
        <Check size={15} strokeWidth={2.6} aria-hidden /> Use this look
      </button>
      <button type="button" data-weight="medium" className="tour-nav wiz-lab-back" onClick={() => lab.closeLab("keep")} data-setup-lab-back>
        <ArrowLeft size={15} aria-hidden /> Back to the examples
      </button>
      {made && (
        <button type="button" data-weight="light" className="wiz-lab-discard" onClick={() => lab.closeLab("discard")}>
          <RotateCcw size={13} aria-hidden /> Use a ready look instead
        </button>
      )}
    </div>
  </div>
);
