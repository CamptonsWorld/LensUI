// The Performance tier this run of Lens uses ("light", "balanced" or "full"; Settings › Windows &
// Keys, src-tauri/src/app/perf_tier.rs). Read once per page and shared; "balanced" until known, or
// when the backend can't say.
import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { PerfTierInfo } from "../types/generated";
import { quiet } from "./oops";

let known: string | null = null;
let asking: Promise<string> | null = null;

/** The tier in use, asked once per page. */
export function perfTier(): Promise<string> {
  if (known) return Promise.resolve(known);
  asking ??= invoke<PerfTierInfo>("perf_tier_cmd")
    .then((i) => (known = i?.tier || "balanced"))
    .catch(() => {
      asking = null; // no answer (not in Lens, or the backend is busy): ask again next time
      return "balanced";
    });
  return asking;
}

/** The tier in use, for a component: "balanced" until the first answer arrives. */
export function usePerfTier(): string {
  const [tier, setTier] = useState(known ?? "balanced");
  useEffect(() => {
    let alive = true;
    perfTier().then((t) => alive && setTier(t)).catch(quiet);
    return () => {
      alive = false;
    };
  }, []);
  return tier;
}
