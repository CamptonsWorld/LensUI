// Make it yours › Layout and › New tab: presets for every common browser shape, each part as its
// own switch, deeper switches behind "Every control", and the new tab page's sections and widgets.
// Plan: docs/plans/browser-layouts.md. Models: layout.ts, newTabPrefs.ts.
import React from "react";
import { ChevronDown, ChevronUp, RotateCcw } from "lucide-react";
import { DEFAULT_SIDEBAR, type Appearance } from "./api";
import { Toggle } from "./AiPanel";
import { applyPreset, FRAME_GAP, FRAME_RADIUS, layoutOf, matchingPreset, PRESETS, setLayout, type LayoutPrefs, type PresetId } from "./layout";
import { COLOR_KEYS, lookOf, type LookPrefs } from "./look";
import { COLOR_LINES } from "./palette";
import { MARK, moveSection, newTabOf, SECTIONS, TILES, toggleSection, type NewTabPrefs, type SectionId } from "./newTabPrefs";

function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange(v: T): void; label: string }) {
  return (
    <div className="lb-seg" role="radiogroup" aria-label={label}>
      {options.map(([v, text]) => (
        <button data-weight="medium" key={v} role="radio" aria-checked={value === v} className={value === v ? "is-on" : ""} onClick={() => onChange(v)}>
          {text}
        </button>
      ))}
    </div>
  );
}

function Range({ label, value, min, max, unit = "px", onChange }: { label: string; value: number; min: number; max: number; unit?: string; onChange(v: number): void }) {
  return (
    <label className="lb-slider">
      <span>{label}</span>
      <span className="lb-slider-track">
        <input type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label={label} />
        <span className="lb-slider-fill" style={{ width: `${((value - min) / (max - min)) * 100}%` }} aria-hidden />
      </span>
      <span className="lb-mono lb-dim lb-slider-val">{value}{unit}</span>
    </label>
  );
}

function Switch({ label, on, onChange, hint }: { label: string; on: boolean; onChange(v: boolean): void; hint?: string }) {
  return (
    <label className="lb-make-toggle">
      <span className="lb-switch-text">{label}{hint ? <small className="lb-dim">{hint}</small> : null}</span>
      <Toggle on={on} label={label} onChange={onChange} />
    </label>
  );
}

/** A preset drawn as a tiny window (no images), like the tab style thumbnails. */
export function PresetPic({ id }: { id: Exclude<PresetId, "custom"> }) {
  return (
    <span className={`lb-preset-pic p-${id}`} aria-hidden>
      <i className="side" />
      <i className="bar" />
      <i className="strip" />
      <i className="page" />
    </span>
  );
}

/**
 * Layout: presets, then the parts of the one you're on. Appearance shows the presets as a card of
 * their own and the parts under More options (`part`); setup shows both together.
 */
export function LayoutSection({ value, onChange, part }: { value: Appearance; onChange(a: Appearance): void; part?: "presets" | "parts" }) {
  const l = layoutOf(value);
  const current = matchingPreset(value);
  const set = (patch: Partial<LayoutPrefs>) => onChange(setLayout(value, patch));
  const vertical = value.tabsLayout !== "horizontal";
  return (
    <div className="lb-layout">
      {part === "parts" ? null : (
      <div className="lb-presets" role="radiogroup" aria-label="Layout">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={current === p.id}
            aria-label={`${p.label}: ${p.line}`}
            data-weight="medium"
            className="lb-preset"
            onClick={() => onChange(applyPreset(value, p.id, DEFAULT_SIDEBAR))}
          >
            <PresetPic id={p.id} />
            <span>{p.label}</span>
          </button>
        ))}
      </div>
      )}
      {part !== "parts" && current === "custom" ? <p className="lb-hint lb-layout-custom">Your own layout. Pick a preset to start again from one.</p> : null}
      {part === "presets" ? null : (
      <>
      <div className="lb-make-toggles">
        <Switch label="Address in the pane" hint={vertical ? undefined : "with side tabs"} on={l.addressInSidebar} onChange={(addressInSidebar) => set({ addressInSidebar })} />
        <Switch label="Frame around the page" on={l.pageFrame} onChange={(pageFrame) => set({ pageFrame })} />
        <Switch label="New button opens a menu" hint="tab, folder, space or chat" on={l.newMenu} onChange={(newMenu) => set({ newMenu })} />
      </div>
      {l.pageFrame ? (
        <>
          <Range label="Frame gap" value={l.frameGap} min={FRAME_GAP.min} max={FRAME_GAP.max} onChange={(frameGap) => set({ frameGap })} />
          <Range label="Corners" value={l.frameRadius} min={FRAME_RADIUS.min} max={FRAME_RADIUS.max} onChange={(frameRadius) => set({ frameRadius })} />
        </>
      ) : null}
      <PinsAndBookmarks value={value} onChange={onChange} />
      {vertical ? (
        <div className="lb-make-row">
          <span className="lb-label">Top of the pane</span>
          <Seg label="Top of the pane" value={l.badge} onChange={(badge) => set({ badge })} options={[["you", "Your picture"], ["lens", "Lens mark"]]} />
        </div>
      ) : null}
      {vertical && l.badge === "you" ? (
        <div className="lb-make-row">
          <span className="lb-label">Beside your picture</span>
          <Seg label="Beside your picture" value={l.badgeLabel} onChange={(badgeLabel) => set({ badgeLabel })} options={[["space", "Space"], ["name", "Your name"], ["none", "Nothing"]]} />
        </div>
      ) : null}
      {/* A pane on the right keeps the window buttons at the window's corner, so there's no choice. */}
      {l.addressInSidebar && value.sidebar?.side !== "right" ? (
        <div className="lb-make-row">
          <span className="lb-label">Window buttons</span>
          <Seg label="Window buttons in the pane" value={l.lights} onChange={(lights) => set({ lights })} options={[["start", "Left"], ["end", "Right"]]} />
        </div>
      ) : null}
      <div className="lb-make-toggles">
        <Switch label="Every control" hint="each button on its own" on={l.advanced} onChange={(advanced) => set({ advanced })} />
      </div>
      {l.advanced ? (
        <div className="lb-make-toggles lb-advanced" role="group" aria-label="Every control">
          <Switch label="Back" on={l.showBack} onChange={(showBack) => set({ showBack })} />
          <Switch label="Forward" on={l.showForward} onChange={(showForward) => set({ showForward })} />
          <Switch label="Reload" on={l.showReload} onChange={(showReload) => set({ showReload })} />
          <Switch label="Reader view button" on={l.showReader} onChange={(showReader) => set({ showReader })} />
          <Switch label="Buttons at the foot of the pane" on={l.showFoot} onChange={(showFoot) => set({ showFoot })} />
        </div>
      ) : null}
      </>
      )}
    </div>
  );
}

/** Which choices "Pinned tabs" offers for this layout: the tab row only exists with tabs on top or the
 *  thin row under the address; the pane only with side tabs. Hidden is always there. */
export function pinChoices(a: Appearance): [LayoutPrefs["pins"], string][] {
  const vertical = a.tabsLayout !== "horizontal";
  const row = !vertical || a.tabRow !== false;
  return [
    ...(row ? [["row", vertical ? "Icons in the tab row" : "In the tab row"] as [LayoutPrefs["pins"], string]] : []),
    ...(vertical ? [["pane", "In the pane"] as [LayoutPrefs["pins"], string]] : []),
    ["hidden", "Hidden until open"],
  ];
}

/** The choice that's in effect: "row" with no tab row on show means the pane, and the other way round. */
export function pinsShown(a: Appearance): LayoutPrefs["pins"] {
  const l = layoutOf(a);
  const vertical = a.tabsLayout !== "horizontal";
  if (l.pins === "hidden") return "hidden";
  if (!vertical) return "row";
  return a.tabRow !== false && l.pins === "row" ? "row" : "pane";
}

/**
 * Where pinned tabs and bookmarks show, or that they don't (2026-12-11, ORION: "make sure people have
 * where pinned tabs are / bookmarks etc or off"). In Make it yours › Layout and Settings › Tabs.
 */
export function PinsAndBookmarks({ value, onChange }: { value: Appearance; onChange(a: Appearance): void }) {
  const l = layoutOf(value);
  const set = (patch: Partial<LayoutPrefs>) => onChange(setLayout(value, patch));
  const vertical = value.tabsLayout !== "horizontal";
  const shown = pinsShown(value);
  return (
    <div className="lb-pins-marks" role="group" aria-label="Pinned tabs and bookmarks">
      <div className="lb-make-row">
        <span className="lb-label">Pinned tabs</span>
        <Seg label="Pinned tabs" value={shown} onChange={(pins) => set({ pins })} options={pinChoices(value)} />
      </div>
      {shown === "hidden" ? <p className="lb-hint">Pinned tabs stay pinned. One shows while it's open, and Search tabs (Ctrl Shift A) finds them all.</p> : null}
      {shown === "row" ? (
        <div className="lb-make-row">
          <span className="lb-label">Pinned side</span>
          <Seg label="Pinned side" value={l.pinSide} onChange={(pinSide) => set({ pinSide })} options={[["start", "Start of the row"], ["end", "End of the row"]]} />
        </div>
      ) : null}
      <div className="lb-make-row">
        <span className="lb-label">Bookmarks bar</span>
        <Seg label="Bookmarks bar" value={l.bookmarksBar} onChange={(bookmarksBar) => set({ bookmarksBar })} options={[["off", "Off"], ["newtab", "On new tabs"], ["always", "Always"]]} />
      </div>
      <div className="lb-make-toggles">
        {vertical ? <Switch label="Bookmark tiles in the pane" hint="your sites, above your tabs" on={l.showTiles} onChange={(showTiles) => set({ showTiles })} /> : null}
        <Switch label="Bookmark star in the address bar" on={l.showBookmark} onChange={(showBookmark) => set({ showBookmark })} />
      </div>
    </div>
  );
}

/** New tab: which sections show and in what order, then how each looks. */
export function NewTabSection({ value, onChange }: { value: Appearance; onChange(a: Appearance): void }) {
  const n = newTabOf(value);
  const set = (patch: Partial<NewTabPrefs>) => {
    const next = { ...n, ...patch };
    // The older Widgets switch follows the Widgets section, so both stay true.
    onChange({ ...value, newtab: next, newtabWidgets: next.order.includes("widgets") });
  };
  const shown = (id: SectionId) => n.order.includes(id);
  const rows = [...n.order, ...SECTIONS.map((x) => x.id).filter((id) => !n.order.includes(id))];
  return (
    <div className="lb-newtab-prefs">
      <ul className="lb-sections" aria-label="New tab sections">
        {rows.map((id) => {
          const sec = SECTIONS.find((x) => x.id === id)!;
          const on = shown(id);
          const at = n.order.indexOf(id);
          return (
            <li key={id} className={`lb-section-row${on ? "" : " is-off"}`}>
              <Toggle on={on} label={`Show ${sec.label}`} onChange={(v) => set({ order: toggleSection(n.order, id, v) })} />
              <span className="lb-section-name">{sec.label}<small className="lb-dim">{sec.line}</small></span>
              <button data-weight="medium" className="lb-icon-btn sm" aria-label={`Move ${sec.label} up`} disabled={!on || at === 0} onClick={() => set({ order: moveSection(n.order, id, -1) })}><ChevronUp size={13} /></button>
              <button data-weight="medium" className="lb-icon-btn sm" aria-label={`Move ${sec.label} down`} disabled={!on || at === n.order.length - 1} onClick={() => set({ order: moveSection(n.order, id, 1) })}><ChevronDown size={13} /></button>
            </li>
          );
        })}
      </ul>
      <div className="lb-make-row"><span className="lb-label">Width</span><Seg label="Page width" value={n.width} onChange={(width) => set({ width })} options={[["narrow", "Narrow"], ["medium", "Medium"], ["wide", "Wide"]]} /></div>
      <div className="lb-make-row"><span className="lb-label">Place</span><Seg label="Where the page sits" value={n.align} onChange={(align) => set({ align })} options={[["top", "Top"], ["center", "Middle"]]} /></div>
      {shown("mark") ? <Range label="Lens mark" value={n.markSize} min={MARK.min} max={MARK.max} onChange={(markSize) => set({ markSize })} /> : null}
      {shown("used") ? (
        <>
          <Range label="Sites" value={n.tiles} min={TILES.min} max={TILES.max} unit="" onChange={(tiles) => set({ tiles })} />
          <div className="lb-make-row"><span className="lb-label">Site tiles</span><Seg label="Site tile size" value={n.tileSize} onChange={(tileSize) => set({ tileSize })} options={[["small", "Small"], ["medium", "Medium"], ["large", "Large"]]} /></div>
        </>
      ) : null}
      {shown("clock") ? (
        <>
          <div className="lb-make-row"><span className="lb-label">Clock</span><Seg label="Clock size" value={n.clockSize} onChange={(clockSize) => set({ clockSize })} options={[["small", "Small"], ["medium", "Medium"], ["large", "Large"]]} /></div>
          <div className="lb-make-toggles">
            <Switch label="24-hour clock" on={n.clock24} onChange={(clock24) => set({ clock24 })} />
            <Switch label="Seconds" on={n.clockSeconds} onChange={(clockSeconds) => set({ clockSeconds })} />
            <Switch label="Date" on={n.clockDate} onChange={(clockDate) => set({ clockDate })} />
            <Switch label="Greeting" on={n.clockGreeting} onChange={(clockGreeting) => set({ clockGreeting })} />
            <Switch label="Clock face" on={n.clockFace} onChange={(clockFace) => set({ clockFace })} />
            <Switch label="Weather" hint="from your Dashboard's Weather widget" on={n.clockWeather} onChange={(clockWeather) => set({ clockWeather })} />
          </div>
        </>
      ) : null}
      {shown("note") ? (
        <div className="lb-make-row">
          <span className="lb-label">Note</span>
          <div className="lb-note-tints" role="radiogroup" aria-label="Note colour">
            {(["plain", "yellow", "green", "blue", "pink", "violet"] as const).map((t) => (
              <button key={t} type="button" role="radio" aria-checked={n.noteTint === t} aria-label={t[0].toUpperCase() + t.slice(1)} data-weight="medium" className={`lb-note-tint t-${t}`} onClick={() => set({ noteTint: t })} />
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Your colours: any colour of the browser with what it changes beside it, flat or raised keys, line weight. */
export function LookSection({ value, onChange }: { value: Appearance; onChange(a: Appearance): void }) {
  const l = lookOf(value);
  const set = (patch: Partial<LookPrefs>) => onChange({ ...value, look: { ...l, ...patch } });
  const setColor = (id: string, hex: string | null) => {
    const colors = { ...l.colors } as Record<string, string>;
    if (hex) colors[id] = hex;
    else delete colors[id];
    set({ colors });
  };
  const any = Object.keys(l.colors).length > 0;
  return (
    <div className="lb-look">
      <ul className="lb-colors" aria-label="Your colours">
        {COLOR_KEYS.map((k) => {
          const v = l.colors[k.id];
          return (
            <li key={k.id} className="lb-color-row">
              {/* Your colour shows in the native picker; until you pick one, the swatch shows the theme's. */}
              <label className={`lb-color-swatch k-${k.id}${v ? "" : " is-theme"}`}>
                <input type="color" value={v ?? "#808080"} aria-label={`${k.label} colour`} onChange={(e) => setColor(k.id, e.target.value)} />
              </label>
              <span className="lb-color-name">{k.label}<small className="lb-dim lb-color-line">{COLOR_LINES[k.id]}</small><small className="lb-dim">{v ? v.toUpperCase() : "From the theme"}</small></span>
              {v ? <button data-weight="medium" className="lb-icon-btn sm" aria-label={`${k.label}: back to the theme's colour`} onClick={() => setColor(k.id, null)}><RotateCcw size={12} /></button> : null}
            </li>
          );
        })}
      </ul>
      {any ? <button data-weight="medium" className="lb-btn lb-btn-sm lb-btn-ghost lb-colors-reset" onClick={() => set({ colors: {} })}>Use theme colours</button> : null}
      <div className="lb-make-row"><span className="lb-label">Buttons</span><Seg label="Button style" value={l.keys} onChange={(keys) => set({ keys })} options={[["raised", "Raised"], ["flat", "Flat"]]} /></div>
      <div className="lb-make-row"><span className="lb-label">Lines</span><Seg label="Line weight" value={l.borders} onChange={(borders) => set({ borders })} options={[["hairline", "Fine"], ["bold", "Strong"], ["none", "None"]]} /></div>
    </div>
  );
}
