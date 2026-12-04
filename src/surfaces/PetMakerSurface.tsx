// The `petmaker` window (docs/plans/pets.md §10.1): the Pet maker, full screen on the display it was opened from.
// Opened from Settings › Pets, the pet's menu and the control catalogue. It starts on your pet when you have one.
// Adopt saves the pet to the shelf and makes it yours (Undo puts the settings back); Keep only saves it.

import React, { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { PetSettings, PetSpec } from "../pets/types";
import { STARTER_PETS, starterById } from "../pets/art/starters";
import { PetMaker } from "../pets/maker/PetMaker";
import { askPetAi } from "../pets/studio/askAi";
import { aiConfigured, idForShelf, parseSoul, petSettingsOf, planAdopt, readPets, shouldAskSoul, soulPrompt } from "../pets/studio/studio";
import { Button } from "../ui";
import { useLensState } from "../hooks/useLensState";
import { useSurfaceExitAck } from "../ui/motion/useSurfaceTransition";
import { quiet } from "../ui/oops";

interface Notice {
  text: string;
  undo?: () => void;
}

export const PetMakerSurface: React.FC = () => {
  useSurfaceExitAck("petmaker");
  const { config, updateConfig } = useLensState();
  const cfgRef = useRef(config);
  cfgRef.current = config;
  const [shelf, setShelf] = useState<PetSpec[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  // A fresh maker each time the window opens.
  const [run, setRun] = useState(0);

  const loadShelf = useCallback(
    () =>
      invoke<unknown[]>("pet_list")
        .then((rows) => setShelf(readPets(rows ?? []).map((r) => r.spec)))
        .catch(quiet),
    [],
  );
  useEffect(() => {
    void loadShelf();
    const un = listen<{ label: string; state: string }>("lens://surface-glide", (e) => {
      if (e.payload?.label === "petmaker" && e.payload.state === "pre") {
        setNotice(null);
        setRun((n) => n + 1);
        void loadShelf();
      }
    });
    return () => void un.then((f) => f()).catch(quiet);
  }, [loadShelf]);

  const settings = petSettingsOf(config?.pet as Partial<PetSettings> | undefined);
  const active = settings.active ? (shelf.find((p) => p.id === settings.active) ?? starterById(settings.active) ?? null) : null;
  const start = active ?? STARTER_PETS[0];
  const aiOn = aiConfigured(config?.ai as { enabled?: boolean; provider?: string } | undefined);

  const savePet = (next: PetSettings) => {
    const cfg = cfgRef.current;
    if (cfg) void updateConfig({ ...cfg, pet: next as unknown as NonNullable<typeof cfg.pet> });
  };

  const adopt = async (spec: PetSpec, nameEdited: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      const toSave = { ...spec, id: idForShelf(spec, shelf) };
      const id = (await invoke<string>("pet_save", { json: toSave })) || toSave.id;
      const step = planAdopt(petSettingsOf(cfgRef.current?.pet as Partial<PetSettings> | undefined), id);
      savePet(step.next);
      await loadShelf();
      setNotice({ text: `${toSave.name} is your pet now.`, undo: () => savePet(step.undo) });
      if (shouldAskSoul(aiOn, nameEdited)) {
        // The soul: a name and one line, written once by the AI picked in Lens Magic.
        askPetAi(soulPrompt(toSave), { timeoutMs: 30000 })
          .then(async (reply) => {
            const soul = parseSoul(reply);
            if (!soul) return;
            await invoke("pet_save", { json: { ...toSave, id, name: soul.name, ...(soul.about ? { about: soul.about } : {}) } });
            await loadShelf();
            setNotice({ text: `${soul.name} is your pet now.`, undo: () => savePet(step.undo) });
          })
          .catch(quiet);
      }
    } catch (e) {
      setNotice({ text: `Couldn't adopt ${spec.name}. ${String(e)}` });
    } finally {
      setBusy(false);
    }
  };

  const keep = async (spec: PetSpec) => {
    try {
      const toSave = { ...spec, id: idForShelf(spec, shelf) };
      const id = (await invoke<string>("pet_save", { json: toSave })) || toSave.id;
      await loadShelf();
      setNotice({ text: `Kept ${toSave.name} in Your pets.`, undo: () => void invoke("pet_remove", { id }).then(loadShelf).catch(quiet) });
    } catch (e) {
      setNotice({ text: `Couldn't keep ${spec.name}. ${String(e)}` });
    }
  };

  const close = useCallback(() => {
    invoke("hide_surface", { label: "petmaker" }).catch(quiet);
  }, []);

  if (!config) return <div className="pmk" aria-busy="true" />;
  return (
    <PetMaker
      key={run}
      start={start}
      aiOn={aiOn}
      busy={busy}
      onAdopt={adopt}
      onKeep={keep}
      onClose={close}
      notice={
        notice ? (
          <div className="pmk-notice" role="status">
            <span>{notice.text}</span>
            {notice.undo && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  notice.undo?.();
                  setNotice(null);
                }}
              >
                Undo
              </Button>
            )}
          </div>
        ) : null
      }
    />
  );
};

export default PetMakerSurface;
