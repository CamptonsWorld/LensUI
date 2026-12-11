// "Build your Dock" (docs/SETUP.md): one setup page where you build your Dock, pick your colours
// and shape the desktop, watching it change on a live preview of your own screen, like the Dock demo
// on the website. Small steps, each one sentence of help: Dock style · Material · Colours ·
// Where it sits (edge and displays) · Top Bar · Desktop icons · Widgets. The live wallpaper has its
// own setup page (Backdrop Lab), and the preview here shows the one picked there.
// Everything is a draft (SetupChoices); Finish on the last setup page writes it.
import { quiet } from "../ui/oops";
import React, { useEffect, useMemo, useState } from "react";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import {
  AppWindow, ArrowRight, Check, FileSpreadsheet, FileText, Folder, Gamepad2, Globe, Minus, Music2, Palette, Square, Trash2, X, FolderOpen, Image as ImageIcon, LayoutGrid, Monitor, MonitorSmartphone, PanelBottom, PanelTop, Search, Sparkles, Wand2,
  type LucideIcon,
} from "lucide-react";
import type { LensConfig } from "../types/lens";
import { DOCK_STYLES, dockAlignmentOf, dockStyleOf } from "../dock/styles";
import { DockScenePreview } from "../dock/DockScenePreview";
import { DockFinishPicker } from "../dock/DockFinishPicker";
import { DOCK_EDGES, dockEdgeOf, dockFinishLabel, dockFinishOf } from "../dock/finishes";
import { PlaygroundView } from "../playground/PlaygroundView";
import type { SceneOptions } from "../playground/types";
import { BACKDROP_SCENE, WALLPAPER_CHOICES, WINDOW_BUTTONS, windowButtonsOf, type SetupChoices } from "./flow";
import { TrafficLights } from "../components/TrafficLights";
import { warmThumb } from "./Tour";
import { LiveFrame } from "./LiveFrame";
import { BarColourPicker } from "./BarColourPicker";
import "../dock/finishes.css";
import "../dock/DockFinishPreview.css";
import "./desktopStudio.css";

export type StudioStep = "dock" | "finish" | "colours" | "place" | "topbar" | "buttons" | "icons" | "widgets";

export const STUDIO_STEPS: readonly { id: StudioStep; label: string; Icon: LucideIcon; help: string }[] = [
  { id: "dock", label: "Dock", Icon: PanelBottom, help: "Where your apps live. Every style keeps your pinned apps, and you can change it any time in Settings › Dock & Bar." },
  { id: "finish", label: "Material", Icon: Wand2, help: "What the Dock is made of, and its edge. Your app icons always stay in full colour." },
  { id: "colours", label: "Colours", Icon: Palette, help: "A look sets colours, font and glass for all of Lens. Everything in this setup changes with it as you pick." },
  { id: "place", label: "Position", Icon: MonitorSmartphone, help: "Which side of the screen, and what happens on a second display." },
  { id: "topbar", label: "Top Bar", Icon: PanelTop, help: "Search, Quick Settings, power, the calendar and the clock along the top of the screen. Turn it off if you'd rather not have it." },
  { id: "buttons", label: "Window buttons", Icon: AppWindow, help: "The buttons on every window, in the order you want. Lens draws them over Windows' own." },
  { id: "icons", label: "Desktop icons", Icon: FolderOpen, help: "Your desktop as one row at the top left: Folders, Apps, Images, Documents and Other. No file moves." },
  { id: "widgets", label: "Widgets", Icon: LayoutGrid, help: "A clock, today's list, notes and what's playing, on your desktop under your windows." },
];

/** The Dock styles offered here; the rest are one click away in Settings › Dock & Bar. */
/** Every Dock style, as Settings offers them. */
export const STUDIO_DOCKS = DOCK_STYLES.map((d) => d.id);

const EDGES = [
  { id: "bottom", label: "Bottom" },
  { id: "left", label: "Left" },
  { id: "right", label: "Right" },
  { id: "top", label: "Top" },
] as const;

/** The scene a wallpaper choice plays in: Backdrop Lab with that look (preset). */
const sceneFor = (id: string): { sceneId: string; options?: SceneOptions } => ({ sceneId: BACKDROP_SCENE, options: { preset: id } as SceneOptions });

interface Props {
  /** The step on show. Setup's own Next and Back walk these steps (SetupWizard). */
  step: StudioStep;
  onStep: (step: StudioStep) => void;
  /** The config as it will be after Finish (base + every choice so far). */
  preview: LensConfig;
  /** The config setup opened with. */
  base: LensConfig;
  choices: SetupChoices;
  setChoices: React.Dispatch<React.SetStateAction<SetupChoices>>;
  widgetsOn: boolean;
  onWidgets: (on: boolean) => void;
  rowOn?: boolean;
  onRow?: (on: boolean) => void;
  /** The Colours step's options (light or dark, looks, accent), drawn by the setup. */
  colours: React.ReactNode;
  /** The Colours step's one-line value, e.g. "Obsidian · Windows accent". */
  coloursValue: string;
  /** Moves on one step (the last step goes to the next setup page); its label names where to. */
  onNext?: () => void;
  nextLabel?: string;
}

/** One-line summaries of each step's current value, for the step list. */
export function stepValue(step: StudioStep, preview: LensConfig, choices: SetupChoices, widgetsOn: boolean, rowOn = false, coloursValue = ""): string {
  switch (step) {
    case "colours":
      return coloursValue;
    case "dock":
      return DOCK_STYLES.find((d) => d.id === dockStyleOf(preview))?.label ?? "Floating";
    case "finish": {
      const edge = dockEdgeOf(preview);
      if (preview.dock.plateColor) return `${dockFinishLabel(dockFinishOf(preview))} · ${preview.dock.plateColor.toUpperCase()}`;
      return `${dockFinishLabel(dockFinishOf(preview))}${edge !== "none" ? ` · ${DOCK_EDGES.find((e) => e.id === edge)?.label ?? edge}` : ""}`;
    }
    case "place": {
      const pos = preview.dock.position || "bottom";
      const every = ((preview.func as { targetMonitor?: string }).targetMonitor ?? "cursor") !== "primary";
      return `${pos[0].toUpperCase()}${pos.slice(1)} · ${every ? "every display" : "main display"}`;
    }
    case "topbar":
      return preview.topBar.enabled === false ? "Off" : preview.topBar.floating ? "Floating" : "Full width";
    case "buttons":
      return WINDOW_BUTTONS.find((b) => b.id === (choices.windowButtons ?? windowButtonsOf(preview)))?.label ?? "";
    case "icons":
      return rowOn ? "Tidy row" : "As they are";
    case "widgets":
      return widgetsOn ? "On" : "Off";
  }
}

export const DesktopStudio: React.FC<Props> = ({ step, onStep: setStep, preview, base, choices, setChoices, widgetsOn, onWidgets, rowOn = false, onRow, colours, coloursValue, onNext, nextLabel = "Next" }) => {
  const at = STUDIO_STEPS.findIndex((s) => s.id === step);
  const info = STUDIO_STEPS[at];
  const tb = preview.topBar;
  const setTopBar = (part: NonNullable<SetupChoices["topBar"]>) =>
    // What you pick is kept as you picked it, even if it's how setup opened: a look can move these too.
    setChoices((c) => ({ ...c, topBar: { ...c.topBar, ...part } }));
  const monitor = ((preview.func as { targetMonitor?: string }).targetMonitor ?? "cursor") === "primary" ? "primary" : "cursor";

  return (
    <div className="dsk">
      <div className="dsk-panel">
        <ol className="dsk-steps" aria-label="Build your Dock">
          {STUDIO_STEPS.map((s, i) => (
            <li key={s.id}>
              <button
                type="button"
                data-weight="light"
                className={`dsk-step ${s.id === step ? "is-on" : ""} ${i < at ? "is-done" : ""}`}
                aria-current={s.id === step ? "step" : undefined}
                onClick={() => setStep(s.id)}
                data-studio-step={s.id}
              >
                <span className="dsk-step-icon" aria-hidden>
                  {i < at ? <Check size={14} strokeWidth={3} /> : <s.Icon size={15} strokeWidth={2.3} />}
                </span>
                <span className="dsk-step-text">
                  <span className="dsk-step-label">{s.label}</span>
                  <span className="dsk-step-value">{stepValue(s.id, preview, choices, widgetsOn, rowOn, coloursValue)}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>

        <div className="dsk-options" key={step}>
          <p className="dsk-help">
            <Sparkles size={14} strokeWidth={2.4} aria-hidden /> {info.help}
          </p>

          {step === "colours" && <div className="dsk-colours">{colours}</div>}

          {step === "dock" && (
            // The same eight styles, names, order and pictures as Settings › Dock & Bar (DockStylePicker).
            <div className="dsk-styles dfk-grid-styles ss-docks" role="radiogroup" aria-label="Dock style">
              {DOCK_STYLES.map((d) => {
                const on = dockStyleOf(preview) === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    data-weight="medium"
                    data-dock-style-card={d.id}
                    className={`dsk-card ${on ? "is-on" : ""}`}
                    onClick={() => setChoices((c) => ({ ...c, dockStyle: d.id }))}
                  >
                    <DockScenePreview styleId={d.id} accent="var(--lens-accent)" alignment={dockAlignmentOf(preview)} height={56} showWindow={false} features={false} wallpaper />
                    <span className="dsk-card-name">{d.label}</span>
                    <span className="dsk-card-desc">{d.description}</span>
                  </button>
                );
              })}
            </div>
          )}

          {step === "finish" && (
            <div className="dsk-finish">
              <DockFinishPicker
                config={preview}
                updateConfig={(next) =>
                  setChoices((c) => {
                    const finish = dockFinishOf(next);
                    const rim = dockEdgeOf(next);
                    return {
                      ...c,
                      dockFinish: finish,
                      dockRim: rim,
                    };
                  })
                }
              />
              <BarColourPicker
                label="Dock colour"
                followLabel="From the material"
                color={preview.dock.plateColor ?? ""}
                opacity={preview.dock.plateOpacity ?? 100}
                onChange={({ color, opacity }) => setChoices((c) => ({ ...c, ...(color !== undefined && { dockColor: color }), ...(opacity !== undefined && { dockOpacity: opacity }) }))}
              />
            </div>
          )}

          {step === "place" && (
            <div className="dsk-place">
              <div className="dsk-field-label">Side of the screen</div>
              <div className="dsk-seg" role="radiogroup" aria-label="Dock position">
                {EDGES.map((e) => {
                  const on = (preview.dock.position || "bottom") === e.id;
                  return (
                    <button
                      key={e.id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      data-weight="light"
                      className={`dsk-seg-btn ${on ? "is-on" : ""}`}
                      onClick={() => setChoices((c) => ({ ...c, dockEdge: e.id }))}
                    >
                      {e.label}
                    </button>
                  );
                })}
              </div>
              <div className="dsk-field-label">With more than one display</div>
              <div className="dsk-monitors" role="radiogroup" aria-label="Displays">
                {(
                  [
                    { id: "cursor", label: "Every display", desc: "Push the pointer to the edge of any display and the Dock and Top Bar come to it." },
                    { id: "primary", label: "Main display only", desc: "They stay on your main display. Others are left as they are." },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    role="radio"
                    aria-checked={monitor === m.id}
                    data-weight="medium"
                    className={`dsk-mon ${monitor === m.id ? "is-on" : ""}`}
                    onClick={() => setChoices((c) => ({ ...c, monitor: m.id }))}
                  >
                    <span className={`dsk-mon-art is-${m.id}`} aria-hidden>
                      <span className="dsk-mon-screen">
                        <i />
                      </span>
                      <span className="dsk-mon-screen is-second">
                        <i />
                      </span>
                    </span>
                    <span className="dsk-card-name">{m.label}</span>
                    <span className="dsk-card-desc">{m.desc}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === "topbar" && (
            <div className="dsk-switches">
              <StudioSwitch label="Show the Top Bar" desc="Search, Lens Magic, Quick Settings and the clock." on={tb.enabled !== false} onChange={(on) => setTopBar({ enabled: on })} />
              <div className={`dsk-sub ${tb.enabled === false ? "is-off" : ""}`} inert={tb.enabled === false || undefined}>
                <div className="dsk-field-label">Style</div>
                <div className="dsk-seg" role="radiogroup" aria-label="Top Bar style">
                  {[
                    { v: false, label: "Full width" },
                    { v: true, label: "Floating" },
                  ].map((o) => (
                    <button
                      key={o.label}
                      type="button"
                      role="radio"
                      aria-checked={!!tb.floating === o.v}
                      data-weight="light"
                      className={`dsk-seg-btn ${!!tb.floating === o.v ? "is-on" : ""}`}
                      onClick={() => setTopBar({ floating: o.v })}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
                <div className="dsk-field-label">When a window is in the way</div>
                <div className="dsk-seg" role="radiogroup" aria-label="Top Bar hiding">
                  {[
                    { v: "never", label: "Always show" },
                    { v: "overlap", label: "Hide under windows" },
                    { v: "always", label: "Hide until I reach it" },
                  ].map((o) => (
                    <button
                      key={o.v}
                      type="button"
                      role="radio"
                      aria-checked={(tb.autoHide || "overlap") === o.v}
                      data-weight="light"
                      className={`dsk-seg-btn ${(tb.autoHide || "overlap") === o.v ? "is-on" : ""}`}
                      onClick={() => setTopBar({ autoHide: o.v })}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
                <StudioSwitch label="Music controls" desc="Play, pause and skip from the bar while something plays." on={tb.showMediaControls ?? true} onChange={(on) => setTopBar({ showMediaControls: on })} />
                <BarColourPicker
                  label="Top Bar colour"
                  followLabel="Same as the Dock"
                  color={tb.barColor ?? ""}
                  opacity={tb.barOpacity ?? 100}
                  onChange={({ color, opacity }) => setChoices((c) => ({ ...c, ...(color !== undefined && { barColor: color }), ...(opacity !== undefined && { barOpacity: opacity }) }))}
                />
              </div>
            </div>
          )}

          {step === "buttons" && (
            <>
              <p className="dsk-experimental">
                <span className="wiz-tag wiz-tag-experimental">Experimental</span> Lens's window buttons are still being finished. Windows' own buttons are always one click away.
              </p>
              <div className="dsk-styles dsk-buttons" role="radiogroup" aria-label="Window buttons">
                {WINDOW_BUTTONS.map((b) => {
                  const now = choices.windowButtons ?? windowButtonsOf(preview);
                  const on = now === b.id;
                  const wc = preview.windowControls;
                  const pick = () => setChoices((c) => ({ ...c, windowButtons: b.id }));
                  // A radio card, not a button: the sample inside is the real window buttons, and a
                  // button can't hold buttons.
                  return (
                    <div
                      key={b.id}
                      role="radio"
                      tabIndex={0}
                      aria-checked={on}
                      aria-label={b.label}
                      data-weight="medium"
                      data-window-buttons={b.id}
                      className={`dsk-card ${on ? "is-on" : ""}`}
                      onClick={pick}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          pick();
                        }
                      }}
                    >
                      <WindowSample order={b.order} styleVariant={wc?.style} />
                      <span className="dsk-card-name">{b.label}</span>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {step === "icons" && (
            <div className="dsk-switches">
              <StudioSwitch
                label="Tidy my desktop into a row"
                desc="Windows' icons step aside while it's on. Turn it off and every one is back."
                on={rowOn}
                onChange={(on) => onRow?.(on)}
              />
            </div>
          )}

          {step === "widgets" && (
            <div className="dsk-switches">
              <StudioSwitch label="Put widgets on my desktop" desc="Drag one to move it; right-click to resize, edit or remove it. Type /widgets in Command to add more." on={widgetsOn} onChange={onWidgets} />
            </div>
          )}
        </div>

        {onNext && (
          // Next sits right under the choices it moves on from, not across the screen in the footer.
          <div className="dsk-next">
            <span className="dsk-next-count">
              Step {at + 1} of {STUDIO_STEPS.length}
            </span>
            <button type="button" data-weight="medium" className="dsk-next-btn" data-studio-next onClick={onNext}>
              {nextLabel} <ArrowRight size={15} aria-hidden />
            </button>
          </div>
        )}
      </div>

      <DesktopPreview preview={preview} wallpaper={choices.wallpaper} widgetsOn={widgetsOn} rowOn={rowOn} focus={step} />
    </div>
  );
};

const StudioSwitch: React.FC<{ label: string; desc: string; on: boolean; onChange: (on: boolean) => void }> = ({ label, desc, on, onChange }) => (
  <div className="dsk-switch">
    <div className="dsk-switch-text">
      <div className="dsk-card-name">{label}</div>
      <div className="dsk-card-desc">{desc}</div>
    </div>
    <button type="button" role="switch" aria-checked={on} aria-label={label} data-weight="light" className={`cc-toggle ${on ? "on" : ""}`} onClick={() => onChange(!on)} />
  </div>
);

/** The person's own Windows wallpaper (read on this PC only), when there is one. */
function useOwnWallpaper(): string | null {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    invoke<string | null>("snapshot_windows_wallpaper_cmd")
      .then((p) => alive && p && setSrc(convertFileSrc(p)))
      .catch(quiet); // no snapshot: the preview keeps its plain backdrop
    return () => {
      alive = false;
    };
  }, []);
  return src;
}

/** A live miniature of the desktop as it will look: wallpaper, Top Bar, widgets, a window, the Dock. */
/** The person's own pinned app icons (read on this PC), for the real Dock in the preview. */
function usePinnedIcons(preview: LensConfig): Record<string, string> | undefined {
  const paths = useMemo(() => (preview.dock.pinnedApps ?? []).map((a) => a.path).filter(Boolean).join("\n"), [preview.dock.pinnedApps]);
  const [icons, setIcons] = useState<Record<string, string>>();
  useEffect(() => {
    let alive = true;
    const list = paths ? paths.split("\n") : [];
    Promise.all(list.map((p) => invoke<string | null>("get_icon_for_path", { path: p }).then((v) => [p.toLowerCase(), v] as const).catch(() => [p.toLowerCase(), null] as const))).then((pairs) => {
      if (alive) setIcons(Object.fromEntries(pairs.filter((x): x is readonly [string, string] => typeof x[1] === "string")));
    });
    return () => {
      alive = false;
    };
  }, [paths]);
  return icons;
}

/** A small window with these buttons where Lens puts them: top right, over Windows' own. */
const WindowSample: React.FC<{ order?: string; styleVariant?: string; big?: boolean }> = ({ order, styleVariant, big = false }) => (
  <span className={`dsk-btn-win ${big ? "is-big" : ""}`} aria-hidden>
    <span className="dsk-btn-bar">
      <span className="dsk-btn-app" />
      <span className="dsk-btn-title">Notes</span>
      {order ? (
        <span className="dsk-btn-lights" inert>
          <TrafficLights styleVariant={styleVariant} order={order} onMinimize={() => {}} onMaximize={() => {}} onClose={() => {}} />
        </span>
      ) : (
        <span className="dsk-btn-native">
          <i><Minus size={12} strokeWidth={1.6} /></i>
          <i><Square size={10} strokeWidth={1.6} /></i>
          <i className="is-close"><X size={13} strokeWidth={1.6} /></i>
        </span>
      )}
    </span>
    <span className="dsk-btn-body">
      <i />
      <i />
    </span>
  </span>
);

/** Example icons for the preview's desktop: what a lived-in Windows desktop looks like. */
const DESK_EXAMPLES: readonly { name: string; Icon: LucideIcon; tone: "folder" | "doc" | "image" | "app" | "bin" }[] = [
  // The same sample desktop the tidy row shows (tools/parity/mock, ?row=1), so you can see where each one goes.
  { name: "Recycle Bin", Icon: Trash2, tone: "bin" },
  { name: "Google Chrome", Icon: Globe, tone: "app" },
  { name: "Spotify", Icon: Music2, tone: "app" },
  { name: "Steam", Icon: Gamepad2, tone: "app" },
  { name: "Projects", Icon: Folder, tone: "folder" },
  { name: "Lens screenshots", Icon: Folder, tone: "folder" },
  { name: "holiday-lisbon-04.jpg", Icon: ImageIcon, tone: "image" },
  { name: "Invoice 2026-10.pdf", Icon: FileText, tone: "doc" },
  { name: "Budget.xlsx", Icon: FileSpreadsheet, tone: "doc" },
  { name: "notes.txt", Icon: FileText, tone: "doc" },
];

/** The preview's screen, in real pixels: the real windows inside are laid out at this size. */
export const PREVIEW_SCREEN = { width: 1600, height: 1000 };

/**
 * A live miniature of the desktop as it will look: your wallpaper with the real Lens Dock, Top Bar,
 * desktop row and widgets on it (LiveFrame), each wearing the config Finish will save. Hover the
 * Dock and it lifts; open its search and it opens, the way it does on your desktop.
 */
export const DesktopPreview: React.FC<{ preview: LensConfig; wallpaper?: string; widgetsOn: boolean; rowOn?: boolean; focus?: StudioStep }> = ({ preview, wallpaper, widgetsOn, rowOn = false, focus }) => {
  const own = useOwnWallpaper();
  const icons = usePinnedIcons(preview);
  const barOn = preview.topBar.enabled !== false;
  const sc = wallpaper ? sceneFor(wallpaper) : null;
  const desk = useMemo(
    // On the Desktop icons step the widgets step aside, so the icons and the row are easy to see.
    () => ({ ...preview, func: { ...preview.func, desktopRow: rowOn }, magicWaves: { ...((preview as { magicWaves?: object }).magicWaves ?? {}), desktopWidgets: widgetsOn && focus !== "icons" } }),
    [preview, rowOn, widgetsOn, focus],
  );
  const { width, height } = PREVIEW_SCREEN;
  // "Hide until I reach it": the bar slides away, and pointing at the top of the preview brings it back.
  const barAuto = barOn && preview.topBar.autoHide === "always";
  const [reached, setReached] = useState(false);
  return (
    <div className={`dsk-preview is-focus-${focus ?? "none"}`} aria-label="Preview of your desktop">
      <div className={`dsk-screen ${barAuto ? "is-bar-auto" : ""} ${barAuto && reached ? "is-bar-reached" : ""}`} onPointerLeave={() => setReached(false)}>
        {sc ? (
          <PlaygroundView key={wallpaper} sceneId={sc.sceneId} options={sc.options} preview fps={30} dprCap={1} seed={7} className="dsk-wallpaper" />
        ) : own ? (
          <img className="dsk-wallpaper" src={own} alt="" />
        ) : (
          <span className="dsk-wallpaper dsk-wallpaper-plain" />
        )}

        {/* Example desktop icons, the way Windows lays them out. The tidy row puts them away, and they
            step aside while widgets show (widgets fill from the top left, where these sit); on the
            Desktop icons step the widgets step aside instead. */}
        <div className={`dsk-icons ${rowOn ? "is-tidied" : ""} ${!rowOn && widgetsOn && focus !== "icons" ? "is-under-widgets" : ""}`} aria-hidden>
          {DESK_EXAMPLES.map(({ name, Icon, tone }) => (
            <span key={name} className="dsk-icon">
              <span className={`dsk-icon-art is-${tone}`}>
                <Icon size={18} strokeWidth={1.9} />
              </span>
              <span className="dsk-icon-name">{name}</span>
            </span>
          ))}
        </div>
        {focus === "buttons" && (
          <div className="dsk-sample-win">
            <WindowSample order={WINDOW_BUTTONS.find((b) => b.id === windowButtonsOf(preview))?.order} styleVariant={preview.windowControls?.style} big />
          </div>
        )}
        {(rowOn || (widgetsOn && focus !== "icons")) && <LiveFrame className="dsk-live dsk-live-desk" src="shell.html?surface=deskwidgets&quiet=1&row=1&label=deskwidgets" title="Your desktop row and widgets" config={desk} width={width} height={height} fit="cover" />}
        {barOn && <LiveFrame className="dsk-live dsk-live-bar" src="shell.html?surface=topbar&quiet=1&label=topbar" title="Your Top Bar" config={preview} width={width} height={height} fit="cover" />}
        <LiveFrame className="dsk-live dsk-live-dock" src="dock.html?quiet=1&label=dock" title="Your Dock" config={preview} icons={icons} width={width} height={height} fit="cover" interactive />
        {barAuto && !reached && <div className="dsk-bar-reach" aria-hidden onPointerEnter={() => setReached(true)} />}
      </div>
      <div className="dsk-caption">
        <span className="dsk-caption-dot" /> Your real Dock and Top Bar, live. Point at the Dock to try it{barAuto ? ", or at the top to bring the bar back" : ""}. Nothing changes until you press Finish.
      </div>
    </div>
  );
};
