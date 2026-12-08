// Lens Browser setup: full screen, one decision per screen, and very little on each one
// (2026-12-03, Campton: the old card was "largely too overwhelming"). The welcome is a greeting and
// one button; each step shows its one choice first and keeps the fine print behind "More".
// Nothing changes until Done (setupFlow.ts), except that a picked theme colours the setup at once.
// Keyboard: Enter = Next, Alt+←/→ = Back/Next, Esc = Skip.
// Each step's parts arrive in order (staggerIn, DESIGN §5.3) after a 6 px crossfade in the
// direction of travel; both are instant with reduced motion (src/ui/motion handles that).
import { LensLogo } from "./LensLogo";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Bot, Brain, Check, CloudSun, Compass, Download, Globe, KeyRound, MousePointerClick, NotebookPen, Palette, Plus, RotateCw, Search, ShieldCheck, Sparkles, Star, UtensilsCrossed } from "lucide-react";
import { TrafficLights } from "../components/TrafficLights";
import { useIcon } from "./icons";
import { LensCloud } from "../presence/LensCloud";
import { glideIn, staggerIn } from "../ui/motion";
import { defaultBrowserStatus, importDetect, importPreview, makeDefaultBrowser, passwordsPick, passwordsPreview, type PasswordsImported, type Appearance, type BrowserSettings, type DefaultBrowserStatus, type ImportCounts, type ImportSource } from "./api";
import { applyDraft, draftAppearance, draftFrom, initialDraft, PASSWORD_EXPORTS, withTheme, previewAppearance, SEARCH_ENGINES, SENDS, skipSettings, stepAfter, STEPS, summary, TOUR, type SetupDraft, type SetupStep, type TabRowPlace } from "./setupFlow";
import { BackdropPicker, ModeThumb, ThemeGallery } from "./CustomisePanel";
import { LayoutSection, LookSection, NewTabSection } from "./LayoutPanel";
import { layoutOf, setLayout } from "./layout";
import { TAB_STYLES, type TabStyle } from "./tabModes";
import { backdropCss } from "./themes";
import { oops, quiet } from "./oops";

export interface SetupSeed {
  step?: SetupStep;
  sources?: ImportSource[];
  counts?: ImportCounts;
  draft?: Partial<SetupDraft>;
  provider?: string;
  /** Open on a tour slide (parity scenes). */
  tour?: number;
  defaultStatus?: DefaultBrowserStatus;
  /** Counts for a picked passwords file (parity scenes). */
  passwords?: PasswordsImported;
}

const TOUR_ICONS: Record<string, React.ReactNode> = {
  ai: <Sparkles size={40} strokeWidth={1.75} />,
  magic: <MousePointerClick size={40} strokeWidth={1.75} />,
  brain: <Brain size={40} strokeWidth={1.75} />,
  agents: <Bot size={40} strokeWidth={1.75} />,
  colour: <Palette size={40} strokeWidth={1.75} />,
};

const TITLES: Record<SetupStep, string> = {
  welcome: "Welcome to Lens Browser",
  import: "Bring your stuff",
  look: "Where should your tabs live?",
  theme: "Pick a theme",
  newtab: "Your new tab",
  privacy: "Privacy",
  ai: "AI, only if you want it",
  done: "All set",
};

type Mode = "vertical" | TabStyle;
// Where tabs live (2026-12-07, Campton): the left pane always stays, with spaces and folders; the
// choice is whether the same tabs also run in a row at the top, and where. Tabs across the top with
// no pane are still there, under More.
const PLACES: { id: TabRowPlace; label: string; line: string }[] = [
  { id: "below", label: "Under the address bar", line: "Tabs in the left pane, and a slim row of them under the address bar." },
  { id: "above", label: "Above the address bar", line: "Tabs in the left pane, and a slim row of them above the address bar." },
  { id: "off", label: "Only in the pane", line: "Tabs in the left pane only. The most room for pages." },
];
// With the address in the pane, a tab row has nothing to sit under or above: it's one row on top.
const PANE_PLACES: typeof PLACES = [
  { id: "below", label: "A row across the top", line: "Tabs in the left pane, and a slim row of them across the top." },
  PLACES[2],
];
const ADDRESS_LINE = " The address sits at the top of the pane, and comes back across the top when you hide the pane.";

/** A small drawing of the window for each place: the pane, the address and the tab row. */
function PlaceThumb({ place, paneAddr }: { place: TabRowPlace; paneAddr: boolean }) {
  return (
    <span className={`lb-mode-pic lb-place-pic p-${place}${paneAddr ? " is-pane-addr" : ""}`} aria-hidden>
      <i className="side" />
      {paneAddr ? <i className="addr in-pane" /> : <><i className="bar" /><i className="addr" /></>}
      {place === "off" ? null : <><i className="strip" /><i className="t on t1" /><i className="t t2" /><i className="t t3" /></>}
      <i className="v" /><i className="v" /><i className="v" />
    </span>
  );
}
const MODES: { id: Mode; label: string; line: string }[] = [
  { id: "vertical", label: "Sidebar", line: "Tabs down the left with spaces and folders, and a thin row of them under the address bar." },
  ...TAB_STYLES,
];

/** Sample tabs for the preview: what a first morning in Lens Browser might hold. */
const SAMPLE_TABS = [
  { title: "Lens home", Icon: null, lens: true },
  { title: "Weather · Today", Icon: CloudSun, lens: false },
  { title: "Pasta recipes", Icon: UtensilsCrossed, lens: false },
  { title: "Project notes", Icon: NotebookPen, lens: false },
];
const noop = () => {};

function Fav({ t }: { t: (typeof SAMPLE_TABS)[number] }) {
  return t.lens ? (
    <span className="lb-pv-fav is-lens" aria-hidden><LensCloud /></span>
  ) : (
    <span className="lb-pv-fav" aria-hidden>{t.Icon ? <t.Icon size={13} /> : null}</span>
  );
}

/**
 * A real-size drawing of the browser in one tab style, so the choice shows how tabs will actually
 * look (the thumbnails alone didn't). Lens's own window buttons sit top-right, as they will.
 */
export function TabPreview({ mode, buttons = true, row = "below", paneAddr = false }: { mode: Mode; buttons?: boolean; row?: TabRowPlace; paneAddr?: boolean }) {
  // The real traffic-light component, inert: the preview shows them, it doesn't press them.
  const dots = buttons ? <span className="lb-pv-dots" aria-hidden inert><TrafficLights onClose={noop} onMinimize={noop} onMaximize={noop} /></span> : null;
  const nav = (
    <span className="lb-pv-nav" aria-hidden>
      <ArrowLeft size={13} /><ArrowRight size={13} /><RotateCw size={12} />
    </span>
  );
  const addr = (wide = false) => (
    <span className={`lb-pv-addr${wide ? " is-wide" : ""}`}><Search size={11} /> lens.example/home<Star size={11} className="lb-pv-star" /></span>
  );
  const tabs = (iconOnly = false, skipFirst = false) => (
    <span className="lb-pv-tabs">
      {SAMPLE_TABS.slice(skipFirst ? 1 : 0).map((t, i) => (
        <span key={t.title} className={`lb-pv-tab${i === 0 && !skipFirst ? " is-on" : ""}`}>
          <Fav t={t} />
          {iconOnly && !(i === 0 && !skipFirst) ? null : <span className="lb-pv-title">{t.title}</span>}
        </span>
      ))}
      <span className="lb-pv-plus"><Plus size={12} /></span>
    </span>
  );
  const page = (
    <span className="lb-pv-page" aria-hidden>
      <LensLogo size={34} className="lb-pv-logo" />
      <b>Good morning</b>
      <span className="lb-pv-search"><Search size={12} /> Search or ask</span>
      <span className="lb-pv-cards"><i /><i /><i /></span>
    </span>
  );
  return (
    <div className={`lb-pv lb-pv-${mode}`} role="img" aria-label={`Preview: ${MODES.find((m) => m.id === mode)?.label} tabs`}>
      {mode === "vertical" ? (
        <>
          <span className="lb-pv-side">
            {/* Address in the pane (Dia, Arc): the keys, the window buttons and the address up here. */}
            {paneAddr ? <span className="lb-pv-row is-keys">{nav}{dots}</span> : <span className="lb-pv-row" />}
            {paneAddr ? addr(true) : null}
            <span className="lb-pv-space"><LensLogo size={14} className="lb-pv-logo" /></span>
            <span className="lb-pv-search is-pane"><Search size={11} /> Search anything</span>
            {SAMPLE_TABS.map((t, i) => (
              <span key={t.title} className={`lb-pv-vtab${i === 0 ? " is-on" : ""}`}><Fav t={t} /><span className="lb-pv-title">{t.title}</span></span>
            ))}
            <span className="lb-pv-vtab is-new"><Plus size={12} /> New tab</span>
          </span>
          <span className="lb-pv-main">
            {/* The pane and the thin tab row, where the real frame draws it (above, under or none). */}
            {row === "above" ? <span className="lb-pv-strip is-row">{tabs()}</span> : null}
            {paneAddr ? null : <span className="lb-pv-bar">{nav}{addr()}{dots}</span>}
            {row === "below" ? <span className="lb-pv-strip is-row">{tabs()}</span> : null}
            {page}
          </span>
        </>
      ) : (
        <span className="lb-pv-main">
          {mode === "curved" || mode === "joined" ? <span className="lb-pv-strip">{tabs()}{dots}</span> : null}
          <span className="lb-pv-bar">
            {nav}
            {mode === "merged" ? (
              <>
                <span className="lb-pv-tab is-on is-address"><Fav t={SAMPLE_TABS[0]} />{addr(true)}</span>
                {tabs(false, true)}
              </>
            ) : mode === "compact" ? (
              <>{addr()}{tabs(true)}</>
            ) : (
              addr(true)
            )}
            {mode === "dynamic" || mode === "compact" || mode === "merged" ? dots : null}
          </span>
          {mode === "dynamic" ? <span className="lb-pv-strip">{tabs()}</span> : null}
          {page}
        </span>
      )}
    </div>
  );
}

/** A search engine's real icon once Lens has it (a re-run of setup); before that a plain search
 * glyph, never a letter tile (VOICE_AND_STYLE §6). Setup fetches nothing: the privacy choice is
 * being made on this very screen. */
function EngineMark({ url }: { url: string }) {
  const icon = useIcon(url);
  return <span className="lb-engine-mark" aria-hidden>{icon ? <img src={icon} width={20} height={20} alt="" /> : <Search size={16} />}</span>;
}

export function BrowserSetup({ settings, seed, live, buttons, onPreview, onFinish }: {
  settings: BrowserSettings;
  seed?: SetupSeed;
  live: boolean;
  /** Lens's window buttons, when the window has no Windows title bar (the setup covers the frame). */
  buttons?: React.ReactNode;
  /** The look to show while setup is open (the picked theme); null when it closes. */
  onPreview?(a: Appearance | null): void;
  onFinish(next: BrowserSettings, importFrom: SetupDraft["importFrom"], passwordsFile?: SetupDraft["passwordsFile"]): void;
}) {
  const [step, setStep] = useState<SetupStep>(seed?.step ?? "welcome");
  const [draft, setDraft] = useState<SetupDraft>({ ...initialDraft(settings), ...(seed?.draft ?? {}) });
  const [sources, setSources] = useState<ImportSource[] | null>(seed?.sources ?? null);
  const [counts, setCounts] = useState<ImportCounts | null>(seed?.counts ?? null);
  const [counting, setCounting] = useState(false);
  // The tour: a slide index while it shows, over the welcome.
  const [tour, setTour] = useState<number | null>(seed?.tour ?? null);
  const [def, setDef] = useState<DefaultBrowserStatus | null>(seed?.defaultStatus ?? null);
  const [defAsked, setDefAsked] = useState(false);
  const dir = useRef<1 | -1>(1);
  const body = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const set = (p: Partial<SetupDraft>) => setDraft((d) => ({ ...d, ...p }));
  // The Make it yours controls, on the draft: nothing is written until Done.
  const look = draftAppearance(settings, draft);
  const setLook = (a: typeof look) => setDraft((d) => draftFrom(d, a));
  const pins = layoutOf(look).pins;
  const paneAddr = layoutOf(look).addressInSidebar;
  const go = (d: 1 | -1) => {
    dir.current = d;
    setStep((s) => stepAfter(s, d));
  };
  const done = () => onFinish(applyDraft(settings, draft), draft.importFrom, draft.passwordsFile);
  // A picked passwords file: its counts (read by the backend, nothing kept until Done).
  const [pw, setPw] = useState<PasswordsImported | null>(seed?.passwords ?? null);
  const [pwError, setPwError] = useState("");
  const pickPasswords = () => {
    if (!live) return;
    setPwError("");
    void passwordsPick()
      .then((path) => {
        if (!path) return;
        const name = path.split(/[\\/]/).pop() || path;
        return passwordsPreview(path).then((c) => {
          setPw(c);
          set({ passwordsFile: { path, name } });
        });
      })
      .catch((e) => {
        setPw(null);
        set({ passwordsFile: null });
        setPwError(String(e));
      });
  };
  const skip = () => onFinish(skipSettings(settings), null);

  // The picked theme colours everything at once; the frame goes back to the saved look on close.
  const previewRef = useRef(onPreview);
  previewRef.current = onPreview;
  useEffect(() => {
    previewRef.current?.(previewAppearance(settings, draft));
  }, [draft.theme, settings]);
  useEffect(() => () => previewRef.current?.(null), []);

  // Directional crossfade, then the step's parts in order, then focus the heading for readers.
  useLayoutEffect(() => {
    const el = body.current;
    glideIn(el, { x: 6 * dir.current, opacity: 0 }, { duration: "pop" });
    if (el) staggerIn(el.querySelectorAll("[data-reveal]"), { y: 8, opacity: 0 });
    heading.current?.focus({ preventScroll: true });
  }, [step, tour]);

  // Default browser: read it now, and again when the person comes back from Windows Settings.
  useEffect(() => {
    if (!live) return;
    const check = () => void defaultBrowserStatus().then(setDef).catch(quiet);
    check();
    window.addEventListener("focus", check);
    return () => window.removeEventListener("focus", check);
  }, [live]);
  const makeDefault = () => {
    setDefAsked(true);
    if (!live) return;
    void makeDefaultBrowser().then(setDef).catch(oops("offer Lens Browser to Windows as a browser"));
  };
  const tourGo = (d: 1 | -1) => {
    dir.current = d;
    setTour((t) => (t === null ? 0 : t + d < 0 || t + d >= TOUR.length ? null : t + d));
  };

  useEffect(() => {
    if (step !== "import" || sources || !live) return;
    importDetect().then(setSources).catch(oops("look for other browsers"));
  }, [step, sources, live]);

  const pickSource = (src: ImportSource) => {
    const profile = src.profiles[0];
    if (!profile) return;
    set({ importFrom: { browser: src.browser, profile: profile.id, label: src.label } });
    setCounts(null);
    if (!live) return;
    setCounting(true);
    void importPreview(src.browser, profile.id, { bookmarks: true, history: true, tabs: true, spaces: true })
      .then(setCounts)
      .catch(oops(`count what's in ${src.label}`))
      .finally(() => setCounting(false));
  };

  const i = STEPS.indexOf(step);
  const mode: Mode = draft.tabsLayout === "vertical" ? "vertical" : draft.tabStyle;
  const vertical = mode === "vertical";
  const places = vertical && paneAddr ? PANE_PLACES : PLACES;
  const placeOn: TabRowPlace = paneAddr && draft.tabRow === "above" ? "below" : draft.tabRow;
  const welcome = tour === null && step === "welcome";
  const theme = previewAppearance(settings, draft);
  const h1 = (text: string) => <h1 id="lb-setup-title" ref={heading} tabIndex={-1} data-reveal>{text}</h1>;

  return (
    <div
      className={`lb-setup${welcome ? " is-welcome" : ""}`}
      data-step={tour === null ? step : "tour"}
      style={{ "--lb-setup-backdrop": backdropCss(theme.backdrop) } as React.CSSProperties}
      role="dialog"
      aria-modal="true"
      aria-labelledby="lb-setup-title"
      onKeyDown={(e) => {
        if (e.key === "Escape") { e.preventDefault(); skip(); }
        if (tour !== null) {
          if ((e.key === "Enter" && e.target === heading.current) || (e.altKey && e.key === "ArrowRight")) { e.preventDefault(); tourGo(1); }
          if (e.altKey && e.key === "ArrowLeft") { e.preventDefault(); tourGo(-1); }
          return;
        }
        if (e.key === "Enter" && e.target === heading.current) { e.preventDefault(); if (step === "done") done(); else go(1); }
        if (e.altKey && e.key === "ArrowRight") { e.preventDefault(); if (step !== "done") go(1); }
        if (e.altKey && e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
      }}
    >
      <header className="lb-setup-top" data-tauri-drag-region>
        <span className="lb-push" data-tauri-drag-region />
        {welcome ? null : (
          <ol className="lb-setup-dots" aria-label={tour !== null ? `Tour, ${tour + 1} of ${TOUR.length}` : `Step ${i + 1} of ${STEPS.length}`}>
            {tour !== null
              ? TOUR.map((t, k) => <li key={t.id} className={k === tour ? "is-on" : k < tour ? "is-past" : undefined}><span className="lb-sr">{t.title}</span></li>)
              : STEPS.slice(1).map((s, k) => <li key={s} className={k + 1 === i ? "is-on" : k + 1 < i ? "is-past" : undefined} aria-current={k + 1 === i ? "step" : undefined}><span className="lb-sr">{TITLES[s]}</span></li>)}
          </ol>
        )}
        <span className="lb-push" data-tauri-drag-region />
        <button className="lb-btn lb-btn-ghost lb-setup-skip" data-weight="light" onClick={skip}>Skip</button>
        {buttons}
      </header>

      <div className="lb-setup-stage" ref={body}>
        {tour !== null ? (
          <div className="lb-setup-col lb-tour" aria-live="polite">
            <div className="lb-tour-pic" aria-hidden data-reveal>
              {TOUR[tour].id === "colour" ? <LensLogo size={112} className="lb-setup-logo" /> : TOUR_ICONS[TOUR[tour].id]}
            </div>
            {h1(TOUR[tour].title)}
            <p className="lb-setup-lead" data-reveal>{TOUR[tour].body}</p>
            <ul className="lb-tour-tries" aria-label="Try this" data-reveal>{TOUR[tour].tries.map((x) => <li key={x}><ArrowRight size={13} /> {x}</li>)}</ul>
          </div>
        ) : null}

        {welcome ? (
          <div className="lb-setup-col lb-setup-hello">
            <span className="lb-setup-logo-wrap" aria-hidden data-reveal><LensLogo size={112} className="lb-setup-logo" /></span>
            {h1(TITLES.welcome)}
            <p className="lb-setup-lead" data-reveal>A calm browser that's part of your desktop. Ask Lens anything about a page, or let it do the clicking.</p>
            <div className="lb-setup-cta" data-reveal>
              <button className="lb-btn lb-btn-primary lb-btn-lg" data-weight="heavy" onClick={() => go(1)}>Get started <ArrowRight size={16} /></button>
              <button className="lb-btn lb-btn-ghost lb-btn-lg" data-weight="medium" onClick={() => tourGo(1)}><Compass size={16} /> Take the tour</button>
            </div>
            <p className="lb-setup-sub" data-reveal>Five quick choices. Nothing changes until Done.</p>
          </div>
        ) : null}

        {tour === null && step === "import" ? (
          <div className="lb-setup-col">
            <span className="lb-setup-icon" aria-hidden data-reveal><Download size={26} /></span>
            {h1(TITLES.import)}
            <p className="lb-setup-lead" data-reveal>Bookmarks, history, tabs and passwords from the browser you use now.</p>
            <div className="lb-setup-options" role="radiogroup" aria-label="Import from" data-reveal>
              <button role="radio" aria-checked={!draft.importFrom} data-weight="medium" className="lb-setup-option" onClick={() => { set({ importFrom: null }); setCounts(null); }}>
                <span className="lb-setup-option-mark" aria-hidden><Sparkles size={18} /></span>
                <b>Start fresh</b><span>Nothing imported</span>
              </button>
              {(sources ?? []).map((src) => (
                <button key={src.browser} role="radio" aria-checked={draft.importFrom?.browser === src.browser} data-weight="medium" className="lb-setup-option" onClick={() => pickSource(src)}>
                  <span className="lb-setup-option-mark" aria-hidden><Globe size={18} /></span>
                  <b>{src.label}</b><span>{src.profiles.length > 1 ? `${src.profiles.length} profiles, first one` : "Found on this PC"}</span>
                </button>
              ))}
            </div>
            {sources && !sources.length ? <p className="lb-setup-sub">No other browsers found on this PC.</p> : null}
            <p className="lb-setup-sub" aria-live="polite">
              {draft.importFrom
                ? counting
                  ? "Counting…"
                  : counts
                    ? `Brings over ${counts.bookmarks.toLocaleString()} bookmarks, ${counts.history.toLocaleString()} pages of history and ${(counts.openTabs + counts.pinnedTabs).toLocaleString()} tabs${counts.spaces ? ` in ${counts.spaces} spaces` : ""}. One click removes it all again.`
                    : `Lens reads ${draft.importFrom.label}'s bookmarks, history and tabs when you press Done.`
                : ""}
            </p>
            <div className="lb-setup-pw" data-reveal>
              <span className="lb-setup-option-mark" aria-hidden><KeyRound size={18} /></span>
              <div className="lb-setup-pw-text">
                <b>Your passwords</b>
                <span>
                  {draft.passwordsFile && pw
                    ? `${pw.added.toLocaleString()} ${pw.added === 1 ? "password" : "passwords"} for ${pw.sites.toLocaleString()} ${pw.sites === 1 ? "site" : "sites"} from ${pw.source}. Lens locks them to your Windows account when you press Done.`
                    : "Save them as a file in your browser or password manager, then add the file here."}
                </span>
              </div>
              <button className="lb-btn" data-weight="medium" onClick={pickPasswords}>{draft.passwordsFile ? "Change file" : "Add passwords file"}</button>
              {draft.passwordsFile ? (
                <button className="lb-btn lb-btn-ghost" data-weight="light" onClick={() => { set({ passwordsFile: null }); setPw(null); }}>Leave out</button>
              ) : null}
            </div>
            {pwError ? <p className="lb-setup-sub is-warn" role="status">{pwError}</p> : null}
            {!draft.passwordsFile ? (
              <details className="lb-setup-pw-how" data-reveal>
                <summary>Where do I find the file?</summary>
                <ul>{PASSWORD_EXPORTS.map((x) => <li key={x.app}><b>{x.app}:</b> {x.where}</li>)}</ul>
              </details>
            ) : (
              <p className="lb-setup-sub" data-reveal>Delete the file once you're done: anyone who opens it can read your passwords.</p>
            )}
          </div>
        ) : null}

        {tour === null && step === "look" ? (
          <div className="lb-setup-col is-wide">
            {h1(TITLES.look)}
            <div data-reveal><TabPreview mode={mode} buttons={!!buttons || !live} row={draft.tabRow} paneAddr={vertical && paneAddr} /></div>
            <div className="lb-setup-modes is-places" role="radiogroup" aria-label="Where tabs live" data-reveal>
              {places.map((m) => (
                <button key={m.id} role="radio" aria-checked={vertical && placeOn === m.id} aria-label={`${m.label}: ${m.line}`} data-weight="medium" className="lb-setup-mode" onClick={() => set({ tabsLayout: "vertical", tabRow: m.id })}>
                  <PlaceThumb place={m.id} paneAddr={paneAddr} />
                  <b>{m.label}</b>
                  {m.id === "below" && !paneAddr ? <span className="lb-setup-badge">Recommended</span> : null}
                </button>
              ))}
            </div>
            <p className="lb-setup-sub lb-place-line" aria-live="polite" data-reveal>{vertical ? places.find((m) => m.id === placeOn)?.line + (paneAddr ? ADDRESS_LINE : "") : `Tabs across the top, ${MODES.find((m) => m.id === mode)?.label}: ${MODES.find((m) => m.id === mode)?.line} Pick a place above to bring the pane back.`}</p>
            {vertical ? (
              <div className="lb-seg lb-setup-rowpick" role="radiogroup" aria-label="Address bar" data-reveal>
                {([[false, "Address bar across the top"], [true, "Address bar in the pane"]] as const).map(([v, text]) => (
                  <button key={String(v)} role="radio" aria-checked={paneAddr === v} data-weight="light" className={paneAddr === v ? "is-on" : undefined} onClick={() => setLook(setLayout(look, { addressInSidebar: v }))}>{text}</button>
                ))}
              </div>
            ) : null}
            {vertical && draft.tabRow !== "off" ? (
              <div className="lb-seg lb-setup-rowpick" role="radiogroup" aria-label="Pinned tabs" data-reveal>
                {([["row", "Pinned tabs as icons in the row"], ["pane", "Pinned tabs in the pane"]] as const).map(([v, text]) => (
                  <button key={v} role="radio" aria-checked={pins === v} data-weight="light" className={pins === v ? "is-on" : undefined} onClick={() => setLook({ ...look, layout: { ...layoutOf(look), pins: v } })}>{text}</button>
                ))}
              </div>
            ) : null}
            <details className="lb-setup-more" data-reveal>
              <summary>More layouts and every part</summary>
              <span className="lb-label">Tabs across the top, no pane</span>
              <div className="lb-setup-modes is-top" role="radiogroup" aria-label="Tabs across the top">
                {TAB_STYLES.map((m) => (
                  <button key={m.id} role="radio" aria-checked={mode === m.id} aria-label={`${m.label}: ${m.line}`} data-weight="medium" className="lb-setup-mode" onClick={() => set({ tabsLayout: "horizontal", tabStyle: m.id })}>
                    <ModeThumb mode={m.id} />
                    <b>{m.label}</b>
                  </button>
                ))}
              </div>
              <LayoutSection value={look} onChange={setLook} />
            </details>
          </div>
        ) : null}

        {tour === null && step === "theme" ? (
          <div className="lb-setup-col is-wide">
            <span className="lb-setup-icon" aria-hidden data-reveal><Palette size={26} /></span>
            {h1(TITLES.theme)}
            <p className="lb-setup-lead" data-reveal>Click one to try it. Everything else about colour is under More, and in Make it yours later.</p>
            <div data-reveal><ThemeGallery value={draft.theme} onPick={(t) => setDraft((d) => withTheme(d, t))} /></div>
            <details className="lb-setup-more" data-reveal>
              <summary>Backdrop, colours, keys and lines</summary>
              <BackdropPicker value={look.backdrop ?? "halo"} onChange={(backdrop) => setLook({ ...look, backdrop })} />
              <LookSection value={look} onChange={setLook} />
            </details>
          </div>
        ) : null}

        {tour === null && step === "newtab" ? (
          <div className="lb-setup-col is-wide">
            {h1(TITLES.newtab)}
            <p className="lb-setup-lead" data-reveal>What every new tab shows, top to bottom. Switch parts on or off and move them up or down.</p>
            <div className="lb-setup-newtab" data-reveal><NewTabSection value={look} onChange={setLook} /></div>
          </div>
        ) : null}

        {tour === null && step === "privacy" ? (
          <div className="lb-setup-col">
            <span className="lb-setup-icon" aria-hidden data-reveal><ShieldCheck size={26} /></span>
            {h1(TITLES.privacy)}
            <label className="lb-setup-switch" data-reveal>
              <span className="lb-setup-switch-icon" aria-hidden><ShieldCheck size={20} /></span>
              <span><b>Block ads and trackers</b><span className="lb-setup-sub">Pages load without most ads and tracking scripts.</span></span>
              <button type="button" role="switch" aria-checked={draft.blockTrackers} aria-label="Block ads and trackers" data-weight="medium" className={`lb-setup-toggle${draft.blockTrackers ? " is-on" : ""}`} onClick={() => set({ blockTrackers: !draft.blockTrackers })} />
            </label>
            <fieldset className="lb-setup-engines" data-reveal>
              <legend>Search with</legend>
              {SEARCH_ENGINES.map((e) => (
                <label key={e.url} className="lb-setup-engine">
                  <input type="radio" name="lb-engine" checked={draft.searchUrl === e.url} onChange={() => set({ searchUrl: e.url })} />
                  <EngineMark url={e.url} />
                  <span><b>{e.name}</b><span>{e.note}</span></span>
                  <Check size={16} className="lb-setup-engine-check" aria-hidden />
                </label>
              ))}
            </fieldset>
            <details className="lb-setup-sends" data-reveal>
              <summary>What Lens Browser sends on its own</summary>
              <ul>{SENDS.map((x) => <li key={x.what}><b>{x.what}</b> to {x.to}. {x.when}.</li>)}</ul>
              <p className="lb-setup-sub">Nothing else. Pages you visit talk to their own sites, as in any browser. Only Lens Browser is affected by blocking.</p>
            </details>
          </div>
        ) : null}

        {tour === null && step === "ai" ? (
          <div className="lb-setup-col">
            <span className="lb-setup-logo-wrap" aria-hidden data-reveal><LensLogo size={64} className="lb-setup-logo" /></span>
            {h1(TITLES.ai)}
            <label className="lb-setup-switch" data-reveal>
              <span className="lb-setup-switch-icon" aria-hidden><Sparkles size={20} /></span>
              <span><b>Ask Lens about any page</b><span className="lb-setup-sub">Ask about a page, get the short version, or let Lens do a task. Anything that submits, books, sends or pays waits for you.</span></span>
              <button type="button" role="switch" aria-checked={draft.aiEnabled} aria-label="Ask Lens about any page" data-weight="medium" className={`lb-setup-toggle${draft.aiEnabled ? " is-on" : ""}`} onClick={() => set({ aiEnabled: !draft.aiEnabled })} />
            </label>
            <p className="lb-setup-sub" data-reveal>{draft.aiEnabled ? `It uses ${seed?.provider ?? "the model you picked in Settings › Lens Magic"} (local models work too).` : "Off: no AI buttons, menus or panels in Lens Browser."}</p>
            <details className="lb-setup-sends" data-reveal>
              <summary>More</summary>
              <p className="lb-setup-sub">Passwords stay yours. Your own Claude Code or Codex can use Lens through MCP (Settings › Lens Magic › MCP); every action still goes through Lens's approval card.</p>
            </details>
          </div>
        ) : null}

        {tour === null && step === "done" ? (
          <div className="lb-setup-col">
            <span className="lb-setup-icon is-done" aria-hidden data-reveal><Check size={28} /></span>
            {h1(TITLES.done)}
            <ul className="lb-setup-summary" data-reveal>
              {summary(draft, settings).map((line) => <li key={line}><Check size={14} /> {line}</li>)}
            </ul>
            <button type="button" data-weight="medium" className="lb-setup-action" data-done={def?.isDefault ? "true" : undefined} onClick={makeDefault} disabled={!!def?.isDefault} data-reveal>
              <span className="lb-setup-switch-icon" aria-hidden>{def?.isDefault ? <Check size={18} /> : <Globe size={18} />}</span>
              <span>
                <b>{def?.isDefault ? "It's your default" : "Make it your default"}</b>
                <span>{def?.isDefault ? "Links from other apps open here." : defAsked ? "Windows opened Default apps: pick Lens Browser there." : "Links from other apps open in Lens Browser. Windows asks you to confirm."}</span>
              </span>
            </button>
            <p className="lb-setup-sub" data-reveal>
              Change any of this in Settings › Lens Browser.
            </p>
          </div>
        ) : null}
      </div>

      {welcome ? null : (
        <footer className="lb-setup-foot">
          {tour !== null ? (
            <button className="lb-btn lb-btn-lg" data-weight="medium" onClick={() => tourGo(-1)}><ArrowLeft size={15} /> {tour === 0 ? "Welcome" : "Back"}</button>
          ) : (
            <button className="lb-btn lb-btn-lg" data-weight="medium" onClick={() => go(-1)}><ArrowLeft size={15} /> Back</button>
          )}
          <span className="lb-push" />
          {tour !== null ? (
            <button className="lb-btn lb-btn-primary lb-btn-lg" data-weight="medium" onClick={() => tourGo(1)}>{tour === TOUR.length - 1 ? "Back to setup" : "Next"} <ArrowRight size={15} /></button>
          ) : step === "done" ? (
            <button className="lb-btn lb-btn-primary lb-btn-lg" data-weight="heavy" autoFocus onClick={done}>Done <Check size={15} /></button>
          ) : (
            <button className="lb-btn lb-btn-primary lb-btn-lg" data-weight="medium" onClick={() => go(1)}>Next <ArrowRight size={15} /></button>
          )}
        </footer>
      )}
    </div>
  );
}
