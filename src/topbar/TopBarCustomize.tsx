// Top Bar customization (0.7.3): what sits on the bar, the clock, the see-through ring around the
// pointer and how close to the edge the bar wakes. Used in Settings › Dock & Bar › Top Bar (every
// row, DESIGN.md §4.3 More options) and as one Simple card (`TopBarSimpleCard`). Every choice
// writes one `topBar` field; nothing here changes Windows.
import React from "react";
import type { LensConfig } from "../types/lens";
import { RotaryDial } from "../components/RotaryDial";
import { Segmented } from "../ui";
import { DOCK_EDGES } from "../dock/finishes";
import { topBarEnabled, withTopBarEnabled } from "./enabled";
import { TOPBAR_ITEMS, clockText, haloVars, itemShown, withItem } from "./items";
import "./topBarCustomize.css";

type Props = { config: LensConfig; updateConfig: (next: LensConfig) => void };
type TB = LensConfig["topBar"];

const DEFAULT_TB: TB = { enabled: true, autoHide: "overlap", revealDelayMs: 100, hideDelayMs: 350, height: 34, floating: false };

function useSetTopBar({ config, updateConfig }: Props) {
  return (patch: Partial<TB>) => updateConfig({ ...config, topBar: { ...(config.topBar ?? DEFAULT_TB), ...patch } });
}

/** A small Top Bar drawn from the person's own choices: the parts they keep, the clock, and the ring. */
export const TopBarPreview: React.FC<{ topBar: TB | undefined; ring?: boolean }> = ({ topBar, ring = true }) => {
  const shows = (id: Parameters<typeof itemShown>[1]) => itemShown(topBar, id);
  const centred = topBar?.clockPosition === "center";
  const clock = shows("clock") ? <span className="tbc-clock">{clockText(new Date(2026, 0, 14, 22, 30), topBar, "en-US")}</span> : null;
  const halo = haloVars(topBar);
  return (
    <div className={`tbc-preview ${topBar?.floating ? "is-floating" : ""}`} aria-hidden>
      <div className="tbc-wall" />
      <div className="tbc-bar" style={halo as React.CSSProperties} data-ring={ring && topBar?.pointerHalo !== false ? "on" : "off"}>
        <span className="tbc-left">
          <i className="tbc-orb" />
          {shows("launcher") && <i className="tbc-key" />}
          {shows("overview") && <i className="tbc-key" />}
          {shows("desktops") && <i className="tbc-strip" />}
        </span>
        <span className="tbc-mid">{centred && clock}</span>
        <span className="tbc-right">
          {topBar?.showSearch !== false && <i className="tbc-search" />}
          {(["notifications", "keyboard", "battery", "network", "volume"] as const).filter(shows).map((id) => (
            <i key={id} className="tbc-dot" />
          ))}
          <i className="tbc-dot" />
          {!centred && clock}
        </span>
      </div>
    </div>
  );
};

/** Simple: one card, the bar itself (off, a strip along the top, or a floating pill), shown live. */
export const TopBarSimpleCard: React.FC<Props> = ({ config, updateConfig }) => {
  const value = !topBarEnabled(config) ? "off" : config.topBar?.floating ? "floating" : "strip";
  return (
    <div className="tbc-simple">
      <TopBarPreview topBar={config.topBar} />
      <Segmented
        label="Top Bar"
        value={value}
        options={[
          { id: "off", label: "Off" },
          { id: "strip", label: "Full width" },
          { id: "floating", label: "Floating pill" },
        ]}
        onChange={(v) => {
          if (v === "off") return updateConfig(withTopBarEnabled(config, false));
          const on = topBarEnabled(config) ? config : withTopBarEnabled(config, true);
          updateConfig({ ...on, topBar: { ...(on.topBar ?? DEFAULT_TB), floating: v === "floating" } });
        }}
      />
    </div>
  );
};

/** What's on the bar: one chip per part. A hidden part comes back from its chip (DESIGN.md P12). */
export const TopBarItemsRow: React.FC<Props> = (props) => {
  const set = useSetTopBar(props);
  const tb = props.config.topBar;
  const hidden = (tb?.hiddenItems ?? []).filter((id) => TOPBAR_ITEMS.some((i) => i.id === id));
  return (
    <div className="cc-row tbc-row-wrap">
      <div>
        <div className="cc-label">On the bar</div>
        <div className="cc-desc">
          {hidden.length === 0
            ? "Everything is on the bar. Tap a part to take it off; Quick settings always stays."
            : `Hidden for now · ${hidden.length} ${hidden.length === 1 ? "part" : "parts"}. Tap one to show it again.`}
        </div>
      </div>
      <div className="cc-chip-grid" role="group" aria-label="Parts on the Top Bar">
        {TOPBAR_ITEMS.map((item) => {
          const on = itemShown(tb, item.id);
          return (
            <button
              data-weight="light"
              key={item.id}
              type="button"
              role="switch"
              aria-checked={on}
              aria-label={`${item.label} on the Top Bar`}
              disabled={item.id === "quick"}
              className={`cc-chip ${on ? "active" : ""}`}
              onClick={() => set({ hiddenItems: withItem(tb?.hiddenItems, item.id, !on) })}
            >
              {item.label}
            </button>
          );
        })}
        {hidden.length > 0 && (
          <button data-weight="light" type="button" className="cc-chip" onClick={() => set({ hiddenItems: [] })}>
            Show all
          </button>
        )}
      </div>
    </div>
  );
};

/** The clock: date and time or time only, 12 or 24 hours, at the right or in the middle. */
export const TopBarClockRows: React.FC<Props> = (props) => {
  const set = useSetTopBar(props);
  const tb = props.config.topBar;
  return (
    <>
      <div className="cc-row">
        <div>
          <div className="cc-label">Clock</div>
          <div className="cc-desc">{clockText(new Date(), tb)}</div>
        </div>
        <Segmented
          label="Clock shows"
          value={tb?.clockFormat === "time" ? "time" : "datetime"}
          options={[
            { id: "datetime", label: "Date and time" },
            { id: "time", label: "Time only" },
          ]}
          onChange={(v) => set({ clockFormat: v })}
        />
      </div>
      <div className="cc-row">
        <div>
          <div className="cc-label">Hours</div>
          <div className="cc-desc">Windows' own choice, or always 12 or 24 hours.</div>
        </div>
        <Segmented
          label="Clock hours"
          value={(tb?.clockHours === "12" || tb?.clockHours === "24" ? tb.clockHours : "auto") as "auto" | "12" | "24"}
          options={[
            { id: "auto", label: "Windows" },
            { id: "12", label: "12 h" },
            { id: "24", label: "24 h" },
          ]}
          onChange={(v) => set({ clockHours: v })}
        />
      </div>
      <div className="cc-row">
        <div>
          <div className="cc-label">Clock place</div>
          <div className="cc-desc">Beside Quick settings, or in the middle of the bar.</div>
        </div>
        <Segmented
          label="Clock place"
          value={tb?.clockPosition === "center" ? "center" : "right"}
          options={[
            { id: "right", label: "Right" },
            { id: "center", label: "Middle" },
          ]}
          onChange={(v) => set({ clockPosition: v })}
        />
      </div>
    </>
  );
};

/**
 * The see-through ring around the pointer where clicks pass through the bar (the Pointer halo
 * switch turns it on or off): how big, how see-through, and its light edge. Shown live.
 */
export const TopBarRingRows: React.FC<Props> = (props) => {
  const set = useSetTopBar(props);
  const tb = props.config.topBar;
  const off = tb?.pointerHalo === false;
  return (
    <div className={`tbc-ring ${off ? "is-off" : ""}`}>
      <TopBarPreview topBar={tb} />
      <RotaryDial
        label="Ring size"
        description="How wide the see-through ring around the pointer is."
        value={tb?.haloSize ?? 46}
        min={24}
        max={96}
        step={2}
        unit="px"
        defaultValue={46}
        onChange={(v) => set({ haloSize: v })}
      />
      <div className="cc-divider" />
      <RotaryDial
        label="See-through"
        description="How clear the middle of the ring is: 100 % shows the app behind fully."
        value={tb?.haloStrength ?? 72}
        min={30}
        max={100}
        step={2}
        unit="%"
        defaultValue={72}
        onChange={(v) => set({ haloStrength: v })}
      />
      <div className="cc-divider" />
      <div className="cc-row">
        <div>
          <div className="cc-label">Ring edge</div>
          <div className="cc-desc">A soft light edge, so the ring shows over a dark wallpaper.</div>
        </div>
        <button
          data-weight="light"
          type="button"
          role="switch"
          aria-checked={tb?.haloEdge !== false}
          aria-label="Ring edge"
          className={`cc-toggle ${tb?.haloEdge !== false ? "on" : ""}`}
          onClick={() => set({ haloEdge: tb?.haloEdge === false })}
        />
      </div>
    </div>
  );
};

/** Where the bar wakes and how far the pointer may stray, plus the rim. */
export const TopBarZoneRows: React.FC<Props> = (props) => {
  const set = useSetTopBar(props);
  const tb = props.config.topBar;
  return (
    <>
      <RotaryDial
        label="Reveal zone"
        description="How close to the top of the screen the pointer must come to bring the bar back."
        value={tb?.revealZone ?? 4}
        min={1}
        max={24}
        step={1}
        unit="px"
        defaultValue={4}
        onChange={(v) => set({ revealZone: v })}
      />
      <div className="cc-divider" />
      <RotaryDial
        label="Stay zone"
        description="How far below the bar the pointer can go before the hide delay starts."
        value={tb?.stayZone ?? 10}
        min={0}
        max={60}
        step={2}
        unit="px"
        defaultValue={10}
        onChange={(v) => set({ stayZone: v })}
      />
      <div className="cc-divider" />
      <div className="cc-row tbc-row-wrap">
        <div>
          <div className="cc-label">Rim</div>
          <div className="cc-desc">The bar's edge: the Dock's, or one of its own.</div>
        </div>
        <div className="cc-chip-grid" role="radiogroup" aria-label="Top Bar rim">
          {[{ id: "", label: "Same as the Dock" }, ...DOCK_EDGES.map((e) => ({ id: e.id, label: e.label }))].map((e) => (
            <button
              data-weight="light"
              key={e.id || "dock"}
              type="button"
              role="radio"
              aria-checked={(tb?.edge ?? "") === e.id}
              className={`cc-chip ${(tb?.edge ?? "") === e.id ? "active" : ""}`}
              onClick={() => set({ edge: e.id })}
            >
              {e.label}
            </button>
          ))}
        </div>
      </div>
    </>
  );
};
