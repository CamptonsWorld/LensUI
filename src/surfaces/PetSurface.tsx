// Lens Pets: the `pet-*` windows (docs/plans/pets.md, wave 2). Placeholder: a transparent canvas
// over the whole display that keeps the latest facts from Rust (src-tauri/src/pets). The window is
// click-through except over the pet's rectangle, reported with `pet_set_hit_rect`; with no pet
// drawn yet it reports nothing, so every click passes through. The renderer and behaviour
// (src/pets/art, src/pets/life) plug in here later.
import React, { useEffect, useRef } from "react";
import { listen } from "@tauri-apps/api/event";
import type { PetEnv, PetWorldFacts, PetConfig } from "../types/generated";
import "./PetSurface.css";

export const PetSurface: React.FC = () => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const facts = useRef<{ env?: PetEnv; world?: PetWorldFacts; settings?: PetConfig }>({});

  useEffect(() => {
    document.documentElement.classList.add("lens-pet-page");
    const subs = [
      listen<PetEnv>("pet://env", (e) => void (facts.current.env = e.payload)),
      listen<PetWorldFacts>("pet://world", (e) => void (facts.current.world = e.payload)),
      listen<PetConfig>("pet://settings", (e) => void (facts.current.settings = e.payload)),
    ];
    return () => subs.forEach((p) => p.then((off) => off()).catch((e) => console.warn("[lens] pet: couldn't stop listening", e)));
  }, []);

  return <canvas ref={canvas} className="lens-pet-canvas" aria-hidden="true" />;
};

export default PetSurface;
