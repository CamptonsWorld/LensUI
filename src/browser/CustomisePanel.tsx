import React, { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { ImagePlus, Monitor, Moon, Palette, Sun, Trash2 } from "lucide-react";
import { clearPicture, pickPicture, usePicture } from "./newTabPicture";
import { DEFAULT_APPEARANCE, DEFAULT_SIDEBAR, SIDEBAR_WIDTH, type Appearance, type SidebarPrefs } from "./api";
import { Toggle } from "./AiPanel";
import { sidebarPrefs } from "./tabAi";
import { oops } from "./oops";
import { TAB_STYLES, validStyle, type TabStyle } from "./tabModes";
import { LayoutSection, LookSection, NewTabSection } from "./LayoutPanel";
import { DEFAULT_LAYOUT } from "./layout";
import { DEFAULT_LOOK } from "./look";
import { DEFAULT_NEWTAB } from "./newTabPrefs";
import { BrowserLooks } from "./BrowserLooks";
import { applyTheme, BACKDROPS, matchingTheme, STOCK_THEMES, type StockTheme } from "./themes";
import { activeTheme, browserPalette, SCHEME_TOKENS } from "./palette";
import { themeAccentInput } from "../themes/accentTokens";
import { MoreOptions } from "../settings/simple/MoreOptions";
import "./appearance.css";

/** hsl → #rrggbb */
export function hslHex(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255).toString(16).padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

/** #rrggbb → [hue 0–360, lightness 0–1] for placing the picker knob. */
export function hexHueLight(hex: string): [number, number] {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return [220, 0.6];
  const [r, g, b] = [m[1], m[2], m[3]].map((x) => parseInt(x, 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [Math.round((h * 60 + 360) % 360), l];
}

/** Field position (0–1, 0–1) → colour: x is hue, y runs from vivid (top) to deep (bottom). */
export function fieldColor(x: number, y: number): string {
  const cx = Math.max(0, Math.min(1, x));
  const cy = Math.max(0, Math.min(1, y));
  return hslHex(cx * 360, 0.82, 0.68 - cy * 0.42);
}


function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string, React.ReactNode?][]; onChange(v: T): void; label: string }) {
  return (
    <div className="lb-seg" role="radiogroup" aria-label={label}>
      {options.map(([v, text, icon]) => (
        <button data-weight="medium" key={v} role="radio" aria-checked={value === v} className={value === v ? "is-on" : ""} onClick={() => onChange(v)}>
          {icon}
          {text}
        </button>
      ))}
    </div>
  );
}

function Slider({ label, value, onChange, dithered, min = 0, max = 100 }: { label: string; value: number; onChange(v: number): void; dithered?: boolean; min?: number; max?: number }) {
  return (
    <label className="lb-slider">
      <span>{label}</span>
      <span className={`lb-slider-track${dithered ? " is-dither" : ""}`}>
        <input type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label={label} />
        <span className="lb-slider-fill" style={{ width: `${((value - min) / (max - min)) * 100}%` }} aria-hidden />
      </span>
      <span className="lb-mono lb-dim lb-slider-val">{value}</span>
    </label>
  );
}

/**
 * How Lens Browser looks when it's new, every part named: Reset puts all of Appearance back, and a
 * save only changes the fields it names (settingsSave.ts), so none may be left out.
 */
export const FRESH_APPEARANCE: Appearance = {
  ...DEFAULT_APPEARANCE,
  tabRowAbove: false,
  newtabHidden: [],
  layout: DEFAULT_LAYOUT,
  newtab: DEFAULT_NEWTAB,
  look: DEFAULT_LOOK,
};

/** Accents to pick with one click; the field under "Your own" picks any other. */
export const ACCENTS: { hex: string; label: string }[] = [
  { hex: "#f0879f", label: "Rose" },
  { hex: "#fb923c", label: "Orange" },
  { hex: "#eab308", label: "Yellow" },
  { hex: "#4ade80", label: "Green" },
  { hex: "#2dd4bf", label: "Teal" },
  { hex: "#38bdf8", label: "Sky" },
  { hex: "#818cf8", label: "Indigo" },
  { hex: "#c084fc", label: "Violet" },
];

const MORE_KEY = "lb.look.more";
function moreSaved(): boolean {
  try {
    return localStorage.getItem(MORE_KEY) === "1";
  } catch {
    return false;
  }
}

/** One titled part of Appearance: what it is, one line on what it changes, then its controls. */
function Part({ id, title, line, action, children }: { id: string; title: string; line?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="lb-card lb-look-part" aria-labelledby={`lb-look-${id}`}>
      <header className="lb-look-head">
        <div className="lb-look-title">
          <h3 id={`lb-look-${id}`}>{title}</h3>
          {line ? <p className="lb-hint">{line}</p> : null}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

/**
 * Settings › Appearance (docs/plans/browser-appearance.md). Three cards first: Theme, Accent and
 * Layout, each a picture you click. Everything else waits under More options on the same page
 * (DESIGN.md P8), grouped by what it changes. Every colour here goes through palette.ts, so a
 * control changes what its name says.
 */
export function CustomisePanel({ value, onChange, moreOpen }: { value: Appearance; onChange(a: Appearance): void; moreOpen?: boolean }) {
  const a = { ...DEFAULT_APPEARANCE, ...value };
  const field = useRef<HTMLDivElement>(null);
  const [hue, light] = hexHueLight(a.accent ?? "#7c8cf8");
  const knob = { left: `${(hue / 360) * 100}%`, top: `${Math.max(0, Math.min(1, (0.68 - light) / 0.42)) * 100}%` };
  const set = (patch: Partial<Appearance>) => onChange({ ...a, ...patch });
  const [more, setMore] = useState(() => moreOpen ?? moreSaved());
  const toggleMore = (open: boolean) => {
    setMore(open);
    try {
      localStorage.setItem(MORE_KEY, open ? "1" : "0");
    } catch {
      // Private storage is off: it opens again next time.
    }
  };
  // An accent that isn't one of the swatches is your own: the field shows, with the knob on it.
  const preset = ACCENTS.some((x) => x.hex === (a.accent ?? "").toLowerCase());
  const [fieldOpen, setFieldOpen] = useState(!!a.accent && !preset);
  // Reset takes two presses: it puts every part of Appearance back at once.
  const [resetAsk, setResetAsk] = useState(false);
  useEffect(() => {
    if (!resetAsk) return;
    const id = window.setTimeout(() => setResetAsk(false), 6000);
    return () => window.clearTimeout(id);
  }, [resetAsk]);
  const sb = sidebarPrefs(a.sidebar, DEFAULT_SIDEBAR, SIDEBAR_WIDTH);
  const setSb = (patch: Partial<SidebarPrefs>) => set({ sidebar: { ...sb, ...patch } });
  const pick = (e: React.PointerEvent) => {
    const r = field.current!.getBoundingClientRect();
    set({ accent: fieldColor((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height) });
  };
  const nudge = (dx: number, dy: number) => {
    const x = hue / 360 + dx;
    const y = (0.68 - light) / 0.42 + dy;
    set({ accent: fieldColor((x + 1) % 1, y) });
  };
  const worn = activeTheme(a);
  return (
    <div className="lb-settings lb-look-page">
      <Part
        id="theme"
        title="Theme"
        line="Colours the whole browser: the frame, Lens pages, cards and words."
        action={
          <button data-weight="medium" className="lb-btn lb-btn-sm lb-btn-ghost" onClick={() => void invoke("open_dock_popout_tab_cmd", { tab: "theme" }).catch(oops("open Lens themes"))}>
            <Palette size={13} /> Lens themes
          </button>
        }
      >
        <Seg
          label="Light or dark"
          value={a.scheme}
          onChange={(scheme) => set({ scheme })}
          options={[
            ["auto", "Follow Lens", <Monitor key="m" size={13} />],
            ["light", "Light", <Sun key="s" size={13} />],
            ["dark", "Dark", <Moon key="d" size={13} />],
          ]}
        />
        <ThemeGallery value={(worn ?? matchingTheme({ ...a, backdrop: a.backdrop ?? "halo" }))?.id ?? null} onPick={(id) => onChange(applyTheme(a, id))} />
      </Part>

      <Part id="accent" title="Accent" line="Colours the tab you're on, switches and focus rings.">
        <div className="lb-accents" role="radiogroup" aria-label="Accent colour">
          <button type="button" role="radio" aria-checked={!a.accent} data-weight="medium" className="lb-accent is-lens" onClick={() => { setFieldOpen(false); set({ accent: null }); }}>
            Follow Lens
          </button>
          {ACCENTS.map((x) => (
            <button
              key={x.hex}
              type="button"
              role="radio"
              aria-checked={(a.accent ?? "").toLowerCase() === x.hex}
              aria-label={x.label}
              data-weight="medium"
              className="lb-accent"
              style={{ ["--lb-accent-dot" as string]: x.hex } as React.CSSProperties}
              onClick={() => { setFieldOpen(false); set({ accent: x.hex }); }}
            />
          ))}
          <button type="button" role="radio" aria-checked={!!a.accent && !preset} aria-expanded={fieldOpen} data-weight="medium" className="lb-accent is-own" onClick={() => setFieldOpen((o) => !o)}>
            Your own
          </button>
        </div>
        {fieldOpen ? (
          <div
            ref={field}
            className="lb-field"
            role="slider"
            tabIndex={0}
            aria-label="Your own accent colour"
            aria-valuetext={a.accent ?? "Follows Lens"}
            onPointerDown={(e) => {
              (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
              pick(e);
            }}
            onPointerMove={(e) => e.buttons === 1 && pick(e)}
            onKeyDown={(e) => {
              const step = e.shiftKey ? 0.08 : 0.02;
              if (e.key === "ArrowLeft") nudge(-step, 0);
              else if (e.key === "ArrowRight") nudge(step, 0);
              else if (e.key === "ArrowUp") nudge(0, -step);
              else if (e.key === "ArrowDown") nudge(0, step);
              else return;
              e.preventDefault();
            }}
          >
            <span className="lb-field-knob" style={{ ...knob, background: a.accent ?? "transparent" }} />
          </div>
        ) : null}
      </Part>

      <Part id="layout" title="Layout" line="Where your tabs and the address bar sit.">
        <LayoutSection value={a} onChange={onChange} part="presets" />
      </Part>

      <MoreOptions enabled open={more} onToggle={toggleMore} summary="Your own colours, tabs, the sidebar, the new tab page, saved looks">
        <Part id="colours" title="Your colours" line="Change any one colour. A Frame colour sets the rest to match, so words stay readable.">
          <LookSection value={a} onChange={onChange} />
        </Part>

        <Part id="texture" title="Texture and type">
          <Slider label="Dither" value={a.dither} onChange={(dither) => set({ dither })} dithered />
          <Slider label="Grain" value={a.grain} onChange={(grain) => set({ grain })} />
          <div className="lb-make-row">
            <span className="lb-label">Density</span>
            <Seg label="Density" value={a.density} onChange={(density) => set({ density })} options={[["compact", "Compact"], ["comfortable", "Comfortable"]]} />
          </div>
          <div className="lb-make-row">
            <span className="lb-label">Type</span>
            <Seg label="Typeface" value={a.typeface} onChange={(typeface) => set({ typeface })} options={[["lens", "Lens"], ["system", "System"], ["mono", "Mono"], ["serif", "Serif"]]} />
          </div>
        </Part>

        <Part id="tabs" title="Tabs" line="Down the side, or one of five styles along the top.">
          <TabModePicker value={a.tabsLayout === "horizontal" ? validStyle(a.tabStyle) : "vertical"} onChange={(m) => set(m === "vertical" ? { tabsLayout: "vertical" } : { tabsLayout: "horizontal", tabStyle: m })} />
          {a.tabsLayout !== "horizontal" ? (
            <div className="lb-make-row">
              <span className="lb-label">Tab row</span>
              <Seg label="Tab row" value={a.tabRow === false ? "off" : a.tabRowAbove ? "above" : "below"} onChange={(v) => set({ tabRow: v !== "off", tabRowAbove: v === "above" })} options={[["below", "Under the address bar"], ["above", "Above it"], ["off", "Off"]]} />
            </div>
          ) : null}
          <div className="lb-make-row">
            <span className="lb-label">Group</span>
            <Seg label="Group tabs" value={sb.group} onChange={(group) => setSb({ group })} options={[["time", "By time"], ["site", "By site"], ["none", "Off"]]} />
          </div>
          <div className="lb-make-toggles">
            <label className="lb-make-toggle">
              <span>Tab colours by site</span>
              <Toggle on={!!a.tabTint} label="Tint each tab with its site's colour" onChange={(tabTint) => set({ tabTint })} />
            </label>
          </div>
        </Part>

        <Part id="sidebar" title="Sidebar and window" line="The pane your tabs sit in, and each part of the frame.">
          <div className="lb-make-row">
            <span className="lb-label">Sidebar</span>
            <Seg label="Sidebar" value={sb.mode} onChange={(mode) => setSb({ mode })} options={[["full", "Full"], ["stack", "Icons"]]} />
          </div>
          <div className="lb-make-row">
            <span className="lb-label">Side</span>
            <Seg label="Sidebar side" value={sb.side} onChange={(side) => setSb({ side })} options={[["left", "Left"], ["right", "Right"]]} />
          </div>
          {sb.mode === "full" ? <Slider label="Width" value={sb.width} min={SIDEBAR_WIDTH.min} max={SIDEBAR_WIDTH.max} onChange={(width) => setSb({ width })} /> : null}
          <div className="lb-make-toggles">
            {([["showChats", "Chats"], ["showMedia", "Now playing"]] as [keyof SidebarPrefs, string][]).map(([k, label]) => (
              <label key={k} className="lb-make-toggle">
                <span>{label}</span>
                <Toggle on={sb[k] as boolean} label={`Show ${label.toLowerCase()} in the sidebar`} onChange={(v) => setSb({ [k]: v } as Partial<SidebarPrefs>)} />
              </label>
            ))}
          </div>
          <div className="lb-make-row">
            <span className="lb-label">Window</span>
            <Seg label="Window frame" value={a.frame ?? "unified"} onChange={(frame) => set({ frame })} options={[["unified", "Lens buttons"], ["windows", "Windows title bar"]]} />
          </div>
          <LayoutSection value={a} onChange={onChange} part="parts" />
        </Part>

        <Part id="newtab" title="New tab page" line="Its backdrop, what it shows and in what order.">
          <div className="lb-make-row">
            <span className="lb-label">Backdrop</span>
            <BackdropPicker value={a.backdrop ?? "halo"} onChange={(backdrop) => set({ backdrop })} />
          </div>
          <NewTabSection value={a} onChange={onChange} />
        </Part>

        <Part id="looks" title="Your looks" line="Save this look as a file, or put a saved one back on.">
          <BrowserLooks value={a} onChange={onChange} />
        </Part>

        <footer className="lb-make-foot lb-look-foot">
          {resetAsk ? (
            <>
              <span className="lb-dim lb-reset-ask" role="status">Put all of Appearance back?</span>
              <button data-weight="medium" className="lb-btn lb-btn-sm lb-btn-ghost" onClick={() => setResetAsk(false)}>Keep it</button>
              <button data-weight="heavy" className="lb-btn lb-btn-sm lb-btn-primary" autoFocus onClick={() => { setResetAsk(false); setFieldOpen(false); onChange(FRESH_APPEARANCE); }}>Reset</button>
            </>
          ) : (
            <button data-weight="medium" className="lb-btn lb-btn-sm lb-btn-ghost" onClick={() => setResetAsk(true)}>Reset Appearance…</button>
          )}
        </footer>
      </MoreOptions>
    </div>
  );
}

/** A small Lens-drawn picture of each tab mode (no images), like the dock style picker. */
export function ModeThumb({ mode }: { mode: "vertical" | TabStyle }) {
  const parts: Record<string, React.ReactNode> = {
    vertical: <><i className="side" /><i className="bar" /><i className="addr" /><i className="t on" /><i className="t" /><i className="t" /></>,
    curved: <><i className="strip" /><i className="bar" /><i className="addr" /><i className="t on" /><i className="t" /><i className="t" /></>,
    joined: <><i className="strip" /><i className="bar" /><i className="addr" /><i className="t on" /><i className="t" /><i className="t" /></>,
    compact: <><i className="bar" /><i className="addr" /><i className="t on" /><i className="t" /><i className="t" /><i className="t" /></>,
    dynamic: <><i className="bar" /><i className="addr" /><i className="strip" /><i className="t on" /><i className="t" /><i className="t" /></>,
    merged: <><i className="bar" /><i className="addr" /><i className="t" /><i className="t" /><i className="t" /></>,
  };
  return <span className={`lb-mode-pic m-${mode}`} aria-hidden>{parts[mode]}</span>;
}

/** Vertical plus the five horizontal styles, as a radio group of thumbnails. */
export function TabModePicker({ value, onChange }: { value: "vertical" | TabStyle; onChange(m: "vertical" | TabStyle): void }) {
  const modes: { id: "vertical" | TabStyle; label: string; line: string }[] = [{ id: "vertical", label: "Vertical", line: "Tabs in the sidebar, with spaces and folders." }, ...TAB_STYLES];
  const pick = (i: number) => onChange(modes[(i + modes.length) % modes.length].id);
  const at = modes.findIndex((m) => m.id === value);
  return (
    <div className="lb-modes" role="radiogroup" aria-label="Tab style">
      {modes.map((m, i) => (
        <button
          key={m.id}
          role="radio"
          aria-checked={m.id === value}
          aria-label={`${m.label}: ${m.line}`}
          tabIndex={m.id === value ? 0 : -1}
          data-weight="medium"
          className="lb-mode"
          onClick={() => onChange(m.id)}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); pick(at + 1); }
            if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); pick(at - 1); }
          }}
        >
          <ModeThumb mode={m.id} />
          <span>{m.label}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * A stock theme drawn as a tiny browser in the colours it really puts on (palette.ts): the frame
 * with the tab you're on in its accent, and a Lens page with its backdrop. "Lens" shows Lens's own
 * theme, which is what it follows.
 */
function ThemePic({ t }: { t: StockTheme }) {
  const lens = themeAccentInput();
  const tone = t.patch.scheme === "auto" ? lens?.scheme ?? "dark" : t.patch.scheme;
  const base = SCHEME_TOKENS[tone];
  const own = browserPalette({ scheme: t.patch.scheme, theme: t.id }).vars;
  const followsLens = t.patch.scheme === "auto";
  const frame = own["--lb-plate"] ?? (followsLens ? lens?.card : null) ?? base["--lb-plate"];
  const page = own["--lens-bg-base"] ?? (followsLens ? lens?.surface : null) ?? base["--lens-bg-base"];
  const accent = t.patch.accent ?? (followsLens ? lens?.accent : null) ?? own["--lens-fg"] ?? base["--lens-fg"];
  const backdrop = BACKDROPS.find((x) => x.id === t.patch.backdrop)?.css ?? "none";
  const vars = { ["--tp-frame" as string]: frame, ["--tp-page" as string]: page, ["--tp-accent" as string]: accent, ["--tp-backdrop" as string]: backdrop, ["--lens-accent-ui" as string]: accent, ["--lens-border" as string]: own["--lens-border"] ?? base["--lens-border"] };
  return (
    <span className="lb-theme-pic" style={vars as React.CSSProperties} aria-hidden>
      <i />
      <b />
    </span>
  );
}

/** The built-in themes as a radio group. Picking one changes colours only, never tabs or type. */
export function ThemeGallery({ value, onPick }: { value: string | null; onPick(id: string): void }) {
  return (
    <div className="lb-themes" role="radiogroup" aria-label="Themes">
      {STOCK_THEMES.map((t) => (
        <button key={t.id} type="button" role="radio" aria-checked={value === t.id} aria-label={`${t.label}: ${t.line}`} data-weight="medium" className="lb-theme" onClick={() => onPick(t.id)}>
          <ThemePic t={t} />
          <span>{t.label}</span>
        </button>
      ))}
    </div>
  );
}

/** The new-tab backdrop, as small swatches. */
export function BackdropPicker({ value, onChange }: { value: string; onChange(id: string): void }) {
  // "Your picture" (newTabPicture.ts): with none kept yet, its tile asks for a file.
  const picture = usePicture();
  const file = useRef<HTMLInputElement>(null);
  const [cant, setCant] = useState(false);
  const choose = () => file.current?.click();
  return (
    <>
      <div className="lb-backdrops" role="radiogroup" aria-label="New tab backdrop">
        {BACKDROPS.map((b) =>
          b.id === "picture" ? (
            <button key={b.id} type="button" role="radio" aria-checked={value === b.id && !!picture} aria-label={picture ? b.label : "Add your own picture"} data-weight="medium" className={`lb-backdrop lb-backdrop-pic${picture ? "" : " is-empty"}`} style={picture ? { background: `url("${picture}") center / cover no-repeat` } : undefined} onClick={() => (picture ? onChange(b.id) : choose())}>
              {picture ? null : <ImagePlus size={14} aria-hidden />}
            </button>
          ) : (
            <button key={b.id} type="button" role="radio" aria-checked={value === b.id} aria-label={b.label} data-weight="medium" className="lb-backdrop" style={{ background: `${b.id === "halo" ? "radial-gradient(70% 90% at 50% 0%, rgb(56 189 248 / .45), rgb(168 85 247 / .3) 45%, transparent 75%), " : b.css === "none" ? "" : `${b.css}, `}var(--lens-bg-base)` }} onClick={() => onChange(b.id)} />
          ),
        )}
      </div>
      <input
        ref={file}
        type="file"
        accept="image/*"
        hidden
        aria-hidden
        tabIndex={-1}
        onChange={(e) => {
          const f = e.currentTarget.files?.[0];
          e.currentTarget.value = "";
          if (!f) return;
          void pickPicture(f).then((ok) => {
            setCant(!ok);
            if (ok) onChange("picture");
          });
        }}
      />
      {value === "picture" && picture ? (
        <div className="lb-backdrop-pic-keys">
          <button type="button" data-weight="light" className="lb-btn lb-btn-sm" onClick={choose}><ImagePlus size={13} /> Change picture</button>
          <button type="button" data-weight="light" className="lb-btn lb-btn-sm" onClick={() => { clearPicture(); onChange("halo"); }}><Trash2 size={13} /> Remove</button>
        </div>
      ) : null}
      {cant ? <p className="lb-backdrop-pic-note" role="status">That file couldn't be used. Try a JPG or PNG.</p> : null}
    </>
  );
}
