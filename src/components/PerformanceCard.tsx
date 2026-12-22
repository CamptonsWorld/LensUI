// Settings › Windows & Keys (rows inside the integration card; named Card so the Settings search
// index finds it): how much Lens may use on this PC (src-tauri/src/app/perf_tier.rs) and
// whether Lens's pages share one engine (app/page_share.rs). Both apply after restarting Lens.
import React, { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { LensConfig } from "../types/lens";
import type { PerfTierInfo } from "../types/generated";
import { quiet } from "../ui/oops";

export const PERF_TIERS = [
  { id: "auto", label: "Auto" },
  { id: "light", label: "Light" },
  { id: "balanced", label: "Balanced" },
  { id: "full", label: "Full" },
] as const;

const TIER_NAME: Record<string, string> = { light: "Light", balanced: "Balanced", full: "Full" };

/** What each tier does, in one line. */
export const TIER_LINE: Record<string, string> = {
  light: "Light: rarely opened panels load when you open them, the animated backdrop draws at most 15 frames a second and rests after 2 minutes without input, and the music player holds still.",
  balanced: "Balanced: panels are ready at once, the animated backdrop rests after 10 minutes without input, and the music player's bars move on the main screen only.",
  full: "Full: everything ready at once, the animated backdrop never rests while it's on screen, and the music player moves on every screen.",
};

/** The line under the tier picker: what's in use now and what Auto picks on this PC. */
export function tierSummary(setting: string, info: PerfTierInfo | null): string {
  if (!info) return "";
  const pc = `${info.ramGb} GB of memory, ${info.threads} processor threads${info.softwareGpu ? ", no graphics driver" : ""}`;
  const inUse = TIER_NAME[info.tier] ?? info.tier;
  const chosen = (setting || "auto").toLowerCase();
  const restart = chosen !== "auto" && chosen !== info.tier ? " Restart Lens to use your choice." : "";
  if (chosen === "auto") return `Auto picks ${TIER_NAME[info.autoPick] ?? info.autoPick} for this PC (${pc}).`;
  return `In use now: ${inUse}. Auto would pick ${TIER_NAME[info.autoPick] ?? info.autoPick} for this PC (${pc}).${restart}`;
}

/** Whether the "on demand" switch has a job: not when Light is in use or chosen, since Light does it. */
export function showsOnDemand(setting: string, info: PerfTierInfo | null): boolean {
  const chosen = (setting || "auto").toLowerCase();
  const tier = chosen === "auto" ? info?.autoPick ?? "balanced" : chosen;
  return tier !== "light";
}

export const PerformanceCard: React.FC<{ config: LensConfig; updateConfig: (c: LensConfig) => void }> = ({ config, updateConfig }) => {
  const [info, setInfo] = useState<PerfTierInfo | null>(null);
  useEffect(() => {
    // Without it the row still works; it only can't say what Auto picked.
    invoke<PerfTierInfo>("perf_tier_cmd").then(setInfo).catch(quiet);
  }, []);
  const func = config.func;
  const setting = (func.perfTier || "auto").toLowerCase();
  const shown = setting === "auto" ? info?.autoPick ?? "balanced" : setting;
  const sharePages = func.sharePages !== false;
  const lazy = !!func.lazyWindows;
  return (
    <>
      <div className="cc-row">
        <div>
          <div className="cc-label">Performance</div>
          <div className="cc-desc">
            {TIER_LINE[shown] ?? ""} {tierSummary(setting, info)} Applies after restarting Lens.
          </div>
        </div>
        <div className="cc-chip-grid" role="radiogroup" aria-label="Performance">
          {PERF_TIERS.map((t) => (
            <button
              data-weight="light"
              key={t.id}
              type="button"
              role="radio"
              aria-checked={setting === t.id}
              className={`cc-chip ${setting === t.id ? "active" : ""}`}
              onClick={() => updateConfig({ ...config, func: { ...config.func, perfTier: t.id } })}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Light already builds rarely used panels on first open, so this switch only shows for Balanced and Full. */}
      {showsOnDemand(setting, info) && (
        <div className="cc-row">
          <div>
            <div className="cc-label">Create rarely used windows on demand</div>
            <div className="cc-desc">Saves memory: Control Center, Launcher, Overview and other panels load the first time you open them. Light does this already. Applies after restarting Lens.</div>
          </div>
          <button
            data-weight="light"
            type="button"
            role="switch"
            aria-checked={lazy}
            aria-label="Create rarely used windows on demand"
            className={`cc-toggle ${lazy ? "on" : ""}`}
            onClick={() => updateConfig({ ...config, func: { ...config.func, lazyWindows: !lazy } })}
          />
        </div>
      )}

      <div className="cc-row">
        <div>
          <div className="cc-label">Lens pages share one engine</div>
          <div className="cc-desc">Uses much less memory: the Dock, Top Bar and every Lens panel run in one web engine instead of one each. Turn off if a Lens panel misbehaves. Applies after restarting Lens.</div>
        </div>
        <button
          data-weight="light"
          type="button"
          role="switch"
          aria-checked={sharePages}
          aria-label="Lens pages share one engine"
          className={`cc-toggle ${sharePages ? "on" : ""}`}
          onClick={() => updateConfig({ ...config, func: { ...config.func, sharePages: !sharePages } })}
        />
      </div>
    </>
  );
};
