// Lens Studio's live preview: a small desktop drawn from the draft's values. The Dock wears the real
// finish tokens (src/dock/finishes.css, the same rules the Dock and the finish picker use), the
// window wears the draft's roundness, buttons and frame, and the colours come from the draft's
// theme pack and accent. Clicking a part opens its settings.
import React from "react";
import { Search, Settings } from "lucide-react";
import { dockEdgeClasses, dockFinishClasses } from "../../dock/finishes";
import { packById } from "../../themes/packs";
import type { PartId } from "./catalogue";
import type { Values } from "./model";
import { vars } from "./vars";
import "../../dock/finishes.css";
import "../../dock/DockFinishPreview.css";

const SCENES: Record<string, string> = {
  aurora: "radial-gradient(120% 80% at 30% 0%, #1f7a6b 0%, #183a5a 45%, #0a0f1d 100%)",
  flow: "radial-gradient(100% 90% at 80% 10%, #6d3bd1 0%, #2b2364 50%, #0b0a1c 100%)",
  constellation: "radial-gradient(120% 90% at 50% 0%, #22305e 0%, #0c1230 55%, #04060f 100%)",
  rain: "linear-gradient(180deg, #2c3946 0%, #151c24 100%)",
  sand: "radial-gradient(120% 90% at 20% 10%, #c8a374 0%, #7a5634 55%, #2c1d10 100%)",
  ink: "radial-gradient(120% 90% at 60% 20%, #3a3a46 0%, #15151b 60%, #060608 100%)",
  starfield: "radial-gradient(120% 90% at 50% 50%, #141a33 0%, #05070f 100%)",
  "sky-clock": "linear-gradient(180deg, #7fb2e6 0%, #d8c4e8 100%)",
  backdrop: "radial-gradient(120% 90% at 30% 10%, #3b4a8a 0%, #1b1f3d 55%, #080914 100%)",
};

const APPS = ["#2563eb", "#f97316", "#10b981", "#ec4899", "#a855f7", "#eab308"];

const str = (v: unknown, d: string) => (typeof v === "string" && v ? v : d);
const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);

function buttonColours(style: string, accent: string): string[] {
  if (style === "traffic-muted") return ["#8a8a92", "#8a8a92", "#8a8a92"];
  if (style === "minimal-dots") return ["rgb(255 255 255 / 0.5)", "rgb(255 255 255 / 0.5)", "rgb(255 255 255 / 0.5)"];
  if (style === "accent-pills") return [accent, accent, accent];
  return ["#FEBC2E", "#28C840", "#FF5F57"];
}

export function Preview({ values, onPick }: { values: Values; onPick: (part: PartId) => void }) {
  const pack = packById(str(values["theme.preset"], "obsidian"));
  const light = pack?.scheme === "light";
  const accent = str(values["theme.accentMode"], "custom") === "windows" ? "#2D7D9A" : str(values["theme.customAccent"], pack?.accent ?? "#60A5FA");
  const base = pack?.base ?? (light ? "#F4F4F5" : "#09090B");
  const radius = num(values["theme.borderRadius"], 8);
  const scene = str(values["wallpaper.scene"], "");
  const dim = num(values["wallpaper.dim"], 0);
  const wall =
    SCENES[scene] ??
    (light
      ? `radial-gradient(120% 90% at 70% 0%, ${accent}55 0%, #dfe6f3 45%, #c9d3e6 100%)`
      : `radial-gradient(120% 90% at 70% 0%, ${accent}66 0%, ${base} 55%, #030304 100%)`);
  const topBar = values["topBar.enabled"] !== false;
  const style = str(values["dock.style"], "floating");
  const edge = str(values["dock.position"], "bottom");
  const vertical = edge === "left" || edge === "right";
  const icon = Math.round(Math.max(14, Math.min(40, num(values["dock.iconSize"], 40) * 0.62)) * (style === "slim" ? 0.8 : 1));
  const finish = str(values["dock.finish"], "matte");
  const indicator = str(values["dock.indicator"], "dot");
  const glass = num(values["theme.glassOpacity"], 0.96);
  const btnStyle = str(values["windowControls.style"], "traffic-classic");
  const left = str(values["windowControls.position"], "top-right") === "top-left";
  const frame = str(values["windowControls.frameStyle"], "obsidian-hairline");
  const [yellow, green, red] = buttonColours(btnStyle, accent);
  const order = str(values["windowControls.order"], "yellow-green-red");
  const byName: Record<string, string> = { yellow, green, red };
  const buttons = order.split("-").map((n) => byName[n] ?? yellow);
  const winShadow =
    frame === "accent-glow" ? `0 0 0 1px ${accent}aa, 0 0 22px ${accent}55, 0 18px 40px rgb(0 0 0 / 0.4)` : frame === "neon" ? `0 0 0 1.5px ${accent}, 0 0 16px ${accent}` : frame === "none" ? "0 18px 40px rgb(0 0 0 / 0.4)" : "0 0 0 1px rgb(255 255 255 / 0.12), 0 18px 40px rgb(0 0 0 / 0.4)";
  const groups = style === "islands" ? [APPS.slice(0, 2), APPS.slice(2, 4), APPS.slice(4)] : style === "split" ? [APPS.slice(0, 3), APPS.slice(3)] : [APPS];
  const full = style === "taskbar" || style === "split" || style === "islands";
  const plateless = style === "minimal" || style === "islands";

  return (
    <div
      className={`lse-pv${light ? " is-light" : ""}`}
      style={vars({ "--pv-accent": accent, "--pv-base": base, "--pv-radius": `${radius}px`, "--pv-glass": glass, "--pv-wall": wall, "--pv-dim": dim / 100, "--pv-win-shadow": winShadow, "--pv-win-top": topBar ? "18%" : "12%" })}
    >
      <button type="button" className="lse-pv-wall" aria-label="Desktop: wallpaper and scenes" onClick={() => onPick("desktop")}>
        {dim > 0 ? <span className="lse-pv-dim" /> : null}
      </button>
      {topBar ? (
        <button type="button" className="lse-pv-bar" aria-label="Top Bar" onClick={() => onPick("dock")}>
          <span>‹ Desktop 1 ›</span>
          <span className="lse-pv-bar-title">Lens Music — Now playing</span>
          <span className="lse-pv-clock">6:10 PM</span>
        </button>
      ) : null}
      <button type="button" className="lse-pv-win" aria-label="Windows: buttons and frames" onClick={() => onPick("windows")}>
        <span className={`lse-pv-win-head${left ? " is-left" : ""}`}>
          <span className="lse-pv-btns">
            {(left ? [...buttons].reverse() : buttons).map((c, i) => (
              <span key={i} style={vars({ "--c": c })} />
            ))}
          </span>
          <span className="lse-pv-win-title">Lens Music</span>
        </span>
        <span className="lse-pv-win-body">
          <span className="lse-pv-cover" />
          <span className="lse-pv-lines">
            <span className="lse-pv-l1">Slow Morning</span>
            <span className="lse-pv-l2">Lofi Collective</span>
            <span className="lse-pv-progress">
              <span />
            </span>
          </span>
        </span>
      </button>
      <button
        type="button"
        className={`lse-pv-dockwrap is-${edge}${full ? " is-full" : ""}`}
        aria-label="Dock: shape, material and size"
        onClick={() => onPick("dock")}
      >
        <span
          className={`lse-pv-dock ${dockFinishClasses(finish)} ${dockEdgeClasses(str(values["dock.edge"], "none"))}${vertical ? " is-vertical" : ""}${full ? " is-full" : ""}`}
          style={vars({ "--dock-effective-icon-size": `${icon}px`, "--dock-full-icon-size": `${icon}px` })}
        >
          {groups.map((g, gi) => (
            <span key={gi} className={`dfp-plate lse-pv-group${plateless && style === "minimal" ? " is-bare" : ""}`}>
              {gi === 0 ? (
                <span className="dfp-tile dfp-tool">
                  <Search size={Math.round(icon * 0.5)} strokeWidth={2.4} />
                </span>
              ) : null}
              {g.map((c, i) => (
                <span key={i} className="dfp-tile lse-pv-app">
                  <span className="lse-pv-appicon" style={vars({ "--c": c })} />
                  {indicator !== "none" && gi === 0 && i < 2 ? <span className={`lse-pv-mark is-${indicator}`} /> : null}
                </span>
              ))}
              {gi === groups.length - 1 ? (
                <span className="dfp-tile dfp-tool">
                  <Settings size={Math.round(icon * 0.5)} strokeWidth={2.4} />
                </span>
              ) : null}
            </span>
          ))}
        </span>
      </button>
    </div>
  );
}
