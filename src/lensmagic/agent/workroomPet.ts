// Which pet sits in the Workroom: the person's adopted pet when pets are on and they chose one
// (src/pets, docs/plans/pets.md D3), otherwise null and Magic's own helper keeps the seat.
// Loaded the same way the pet window loads it: the shelf, the import gate, then a starter.
import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { PetSpec } from "../../pets/types";
import { sanitizePetSpec } from "../../pets/art/validate";
import { starterById } from "../../pets/art/starters";

export interface PetChoice {
  enabled?: boolean;
  active?: string | null;
}

/** True when a pet should take the seat. Pure, for tests. */
export function wantsPet(skin: string | undefined, pet: PetChoice | null | undefined): boolean {
  return skin === "workroom" && !!pet?.enabled && !!pet.active;
}

async function loadPet(active: string): Promise<PetSpec | null> {
  const shelf = await invoke<unknown[]>("pet_list").catch(() => [] as unknown[]);
  const raw = shelf.find((p) => !!p && typeof p === "object" && (p as { id?: unknown }).id === active);
  if (raw) {
    const r = sanitizePetSpec(raw);
    if ("spec" in r) return r.spec;
  }
  return starterById(active) ?? null;
}

export function useWorkroomPet(skin: string | undefined, pet: PetChoice | null | undefined): PetSpec | null {
  const [spec, setSpec] = useState<PetSpec | null>(null);
  const active = wantsPet(skin, pet) ? (pet?.active as string) : null;
  useEffect(() => {
    let alive = true;
    if (!active) {
      setSpec(null);
      return;
    }
    loadPet(active).then((s) => alive && setSpec(s));
    return () => {
      alive = false;
    };
  }, [active]);
  return spec;
}
