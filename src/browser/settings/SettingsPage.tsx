// Lens Browser settings: every section a browser needs, full screen inside the browser
// (docs/plans/browser-settings.md). The sections list sits in the left pane (SettingsNav), the open
// section fills the page area, and a search finds any row. Each switch saves at once and reaches
// real behaviour (browser/prefs.rs).
import { PaneGrip, usePaneWidth } from "../../ui/PaneGrip";
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  Check, Lock, Plus, Search, Trash2, X,
} from "lucide-react";
import {
  blockingStatus, blockingUpdate, browserAbout, saveTexts, clearData, defaultBrowserStatus, faviconsClear, linkRuleAdd, linkRuleRemove, makeDefaultBrowser, navigate, passwordsClear, passwordsImport, passwordsPick, passwordsRemoveFile, passwordsSummary, importDetect, pickFolder, pref, sentRequests, settingsReset,
  DEFAULT_APPEARANCE, PERMISSION_KINDS, type Appearance, type BlockingStatus, type BrowserAccount, type BrowserSettings, type BrowserView, type ClearKinds, type DefaultBrowserStatus, type LinkRule, type ImportSource, type PasswordsImported, type PasswordsSummary, type PermissionKind, type SentRequest, type SitePermissions,
} from "../api";
import { Toggle } from "../AiPanel";
import { oops, quiet } from "../oops";
import { SitePermissionsList } from "../SitePermissions";
import { cleanValue, ruleLine, RULE_KINDS } from "../linkRules";
import { PASSWORD_EXPORTS, SENDS } from "../setupFlow";
import { canOpenExport, EXPORT_PRESS, useBringPasswords, waitingLine } from "../bringPasswords";
import { openSettingsAt } from "../../update/useLensUpdate";
import { hslHex } from "../CustomisePanel";
import { SettingsNav } from "./SettingsNav";
import { frameSettings } from "../settingsSave";
import { layoutOf, setLayout, type LayoutPrefs } from "../layout";
import { pinChoices, pinsShown } from "../LayoutPanel";
import {
  ARCHIVE_AFTER, AWAKE_AT_MOST, CLEAR_RANGES, ENGINES, EXTRAS, PANES, PERMISSION_LABELS, SLEEP_AFTER, STARTUP, TRACKING, ZOOMS,
  cleanExt, clearedLine, customEngine, daysLabel, matches, minutesLabel, rangeStart, startupUrl, type Extra, type PaneId, type Patch,
  LEARN_DENSITY, LEARN_LANGS, LEARN_LEVELS, LEARN_LOOKS, TO_LANGS, TRANSLATE_ENGINES, TRANSLATE_LAYOUTS, TRANSLATE_MODES, learnSite,
} from "./panes";
import { languageName, learnCsv } from "../learn";
import { GOOGLE_ACCOUNTS, GOOGLE_APPS, GOOGLE_SIGN_IN, googlePrefs, toggleApp, turnOn, type GoogleAppsPrefs } from "../googleApps";
import "./settings.css";

export interface SettingsPageProps {
  view: BrowserView;
  live: boolean;
  pane: PaneId;
  onPane(p: PaneId): void;
  /** No full left pane to hold the sections list: the page shows it at its side. */
  withNav?: boolean;
  save(patch: Patch): void;
  onView(v: BrowserView): void;
  onClose(): void;
  flash(msg: string): void;
  /** The page in the open tab, for "Use this page" on Start-up. */
  currentUrl?: string;
  perms: SitePermissions;
  onForget(origin: string, kind: PermissionKind | null): void;
  onRunSetup(): void;
  /** Profile: who you are on this PC (the Windows account), and the space actions. */
  account?: BrowserAccount | null;
  onSwitchSpace?(id: string): void;
  onNewSpace?(): void;
  onRenameSpace?(id: string, name: string, color: string | null): void;
  /** The existing panels, drawn inside their panes. */
  look: React.ReactNode;
  importer: React.ReactNode;
  ai: React.ReactNode;
  /** Parity: what About shows without the app behind it. */
  about?: { version: string; engine?: string | null };
  /** Parity: the search box's text. */
  query?: string;
}

const Query = createContext("");

/** One setting: a label, a line on what it does, and its control. Hidden when the search doesn't match. */
function Row({ label, sub, words, children, stack }: { label: string; sub?: string; words?: string; children?: React.ReactNode; stack?: boolean }) {
  const q = useContext(Query);
  if (!matches(q, label, sub, words)) return null;
  return (
    <div className={`lbs-row${stack ? " is-stack" : ""}`}>
      <div className="lbs-row-text">
        <span className="lbs-row-label">{label}</span>
        {sub ? <span className="lbs-row-sub">{sub}</span> : null}
      </div>
      {children ? <div className="lbs-row-control">{children}</div> : null}
    </div>
  );
}

function Seg<T extends string>({ value, options, label, onChange }: { value: T; options: { id: T; label: string }[]; label: string; onChange(v: T): void }) {
  return (
    <div className="lbs-seg" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" data-weight="light" role="radio" aria-checked={value === o.id} className={`lens-raised is-small${value === o.id ? " is-on" : " is-quiet"}`} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** `other` names a value in use that isn't one of the choices (set in Lens Settings, by Lens, or in an
 *  older build), so the box shows what is really set, not its first choice. */
function Pick<T extends string | number>({ value, options, label, onChange, other }: { value: T; options: [T, string][]; label: string; onChange(v: T): void; other?(v: T): string }) {
  const known = options.some(([v]) => v === value);
  return (
    <select className="lens-pill-input is-small" aria-label={label} value={String(value)} onChange={(e) => onChange((typeof value === "number" ? Number(e.target.value) : e.target.value) as T)}>
      {options.map(([v, l]) => <option key={String(v)} value={String(v)}>{l}</option>)}
      {known || !other ? null : <option value={String(value)}>{other(value)}</option>}
    </select>
  );
}

function Btn({ children, onClick, primary, disabled, label }: { children: React.ReactNode; onClick(): void; primary?: boolean; disabled?: boolean; label?: string }) {
  return (
    <button type="button" data-weight="medium" className={`lens-raised is-small${primary ? " is-primary" : ""}`} disabled={disabled} aria-label={label} onClick={onClick}>
      {children}
    </button>
  );
}

function Pane({ id, children }: { id: PaneId; children: React.ReactNode }) {
  const label = PANES.find((p) => p.id === id)!.label;
  return (
    <section className="lbs-pane" aria-labelledby={`lbs-h-${id}`}>
      <h2 id={`lbs-h-${id}`} className="lbs-pane-title">{label}</h2>
      {children}
    </section>
  );
}

function Group({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <div className="lbs-group">
      {title ? <h3 className="lbs-group-title">{title}</h3> : null}
      {children}
    </div>
  );
}

export function SettingsPage(p: SettingsPageProps) {
  const s = p.view.state.settings;
  const [query, setQuery] = useState(p.query ?? "");
  const searching = query.trim().length > 0;
  const body = useRef<HTMLDivElement>(null);
  // Without the left pane the page lists its sections; drag that list's edge to size it.
  const [navW, navGrip] = usePaneWidth("browser-settings-nav", 220, { min: 180, max: 360 });
  useEffect(() => {
    body.current?.scrollTo({ top: 0 });
  }, [p.pane, searching]);
  const shown: PaneId[] = searching ? PANES.map((x) => x.id) : [p.pane];
  const pick = (id: PaneId) => {
    setQuery("");
    p.onPane(id);
  };
  const panes = {
    you: <ProfilePane {...p} />,
    look: <EmbedPane id="look" searching={searching} onOpen={() => pick("look")}>{p.look}</EmbedPane>,
    import: (
      <>
        <EmbedPane id="import" searching={searching} onOpen={() => pick("import")}>{p.importer}</EmbedPane>
        <PasswordsImport live={p.live} />
      </>
    ),
    search: <SearchPane s={s} save={p.save} />,
    privacy: <PrivacyPane {...p} />,
    sites: <SitesPane {...p} />,
    passwords: <PasswordsPane s={s} save={p.save} onPane={p.onPane} live={p.live} flash={p.flash} />,
    downloads: <DownloadsPane {...p} />,
    startup: <StartupPane {...p} />,
    tabs: <TabsPane {...p} />,
    access: <AccessPane s={s} save={p.save} />,
    languages: <LanguagesPane s={s} save={p.save} live={p.live} flash={p.flash} />,
    pages: <PagesPane s={s} save={p.save} />,
    extras: <ExtrasPane s={s} save={p.save} />,
    ai: <EmbedPane id="ai" searching={searching} onOpen={() => pick("ai")}>{p.ai}</EmbedPane>,
    system: <SystemPane live={p.live} />,
    reset: <ResetPane {...p} />,
    about: <AboutPane {...p} />,
  } satisfies Record<PaneId, React.ReactNode>;
  return (
    <div className={`lbs${p.withNav ? " has-nav" : ""}`} role="region" aria-label="Browser Settings" style={p.withNav && navW !== 220 ? { gridTemplateColumns: `${navW}px minmax(0, 1fr)` } : undefined}>
      {p.withNav ? <SettingsNav pane={p.pane} onPane={pick} searching={searching} /> : null}
      {p.withNav ? <PaneGrip {...navGrip} label="Settings list width" className="lbs-grip" /> : null}
      <div className="lbs-body" ref={body}>
        <div className="lbs-top">
          <label className="lbs-search">
            <Search size={13} aria-hidden />
            <input className="lens-pill-input is-small" type="search" placeholder="Search settings" aria-label="Search Settings" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === "Escape" && query && (e.stopPropagation(), setQuery(""))} />
          </label>
          <button type="button" data-weight="medium" className="lens-raised is-icon is-small lbs-close" aria-label="Close Settings" onClick={p.onClose}><X size={14} /></button>
        </div>
        <Query.Provider value={query}>
          <div className={`lbs-col${searching ? " is-search" : ""}`}>
            {shown.map((id) => <React.Fragment key={id}>{panes[id]}</React.Fragment>)}
            {searching ? <p className="lbs-none">No setting matches “{query.trim()}”.</p> : null}
          </div>
        </Query.Provider>
      </div>
    </div>
  );
}

/** Look, Import and AI keep their own panels; while searching they show one row that opens them. */
function EmbedPane({ id, searching, onOpen, children }: { id: PaneId; searching: boolean; onOpen(): void; children: React.ReactNode }) {
  const pane = PANES.find((x) => x.id === id)!;
  if (searching) {
    return (
      <Pane id={id}>
        <Row label={pane.label} sub={`Open ${pane.label} to change it.`} words={pane.words}>
          <Btn onClick={onOpen}>Open</Btn>
        </Row>
      </Pane>
    );
  }
  return (
    <section className="lbs-pane is-embed" aria-labelledby={`lbs-h-${id}`}>
      <h2 id={`lbs-h-${id}`} className="lbs-pane-title">{pane.label}</h2>
      {children}
    </section>
  );
}

// ---- Profile ---------------------------------------------------------------------------------

/** Colours a space can wear: eight hues at one strength, worked out rather than picked by hand. */
export const SPACE_COLOURS: string[] = [210, 250, 290, 330, 10, 35, 140, 175].map((h) => hslHex(h, 0.62, 0.56));
const SPACE_COLOUR_NAMES = ["Blue", "Indigo", "Purple", "Pink", "Red", "Orange", "Green", "Teal"];

/** A CSS custom property set from a colour, or nothing when there is no colour. */
function tint(name: string, color: string | null | undefined): React.CSSProperties | undefined {
  return color ? ({ [name]: color } as React.CSSProperties) : undefined;
}

function ProfilePane(p: SettingsPageProps) {
  const st = p.view.state;
  const space = st.spaces.find((x) => x.id === st.activeSpace) ?? st.spaces[0];
  const [name, setName] = useState(space?.name ?? "");
  useEffect(() => setName(space?.name ?? ""), [space?.id, space?.name]);
  const who = p.account?.name || "You";
  const rename = (color: string | null = space?.color ?? null) => space && p.onRenameSpace?.(space.id, name.trim() || space.name, color);
  return (
    <Pane id="you">
      <div className="lbs-me" style={tint("--lbs-space", space?.color)}>
        {p.account?.picture ? (
          <img className="lbs-me-pic" src={p.account.picture} alt="" draggable={false} />
        ) : (
          <span className="lbs-me-pic is-initials" aria-hidden>{p.account?.initials || "?"}</span>
        )}
        <span className="lbs-me-text">
          <b>{who}</b>
          <span>In your {space?.name ?? ""} space</span>
        </span>
      </div>
      <Group title="This space">
        <Row label="Name" sub="Shown at the top of the left pane and on this page." words="rename space title" stack>
          <div className="lbs-inline">
            <input className="lens-pill-input is-small lbs-grow" aria-label="Space name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && rename()} />
            <Btn primary disabled={!name.trim() || name.trim() === space?.name} onClick={() => rename()}>Save</Btn>
          </div>
        </Row>
        <Row label="Colour" sub="Marks this space so you can tell it apart at a glance." words="color tint space" stack>
          <div className="lbs-swatches" role="radiogroup" aria-label="Space colour">
            <button type="button" data-weight="light" role="radio" aria-checked={!space?.color} aria-label="No colour" className="lbs-swatch is-none" onClick={() => rename(null)}>
              {!space?.color ? <Check size={13} /> : null}
            </button>
            {SPACE_COLOURS.map((c, i) => (
              <button key={c} type="button" data-weight="light" role="radio" aria-checked={space?.color === c} aria-label={SPACE_COLOUR_NAMES[i]} className="lbs-swatch" style={tint("--lbs-swatch", c)} onClick={() => rename(c)}>
                {space?.color === c ? <Check size={13} /> : null}
              </button>
            ))}
          </div>
        </Row>
        <Row label="Sync" sub="Off. Your tabs, history, sign-ins and saved passwords stay on this PC, in this space only." words="sync cloud account backup" />
        <Row label="Lens account" sub="There's nothing to sign in to. Lens Browser works fully without an account." words="sign in cloud login" />
      </Group>
      <GoogleAppsGroup s={p.view.state.settings} save={p.save} />
      <Group title="Spaces">
        <Row label="Switch space" sub="Each space keeps its own tabs, sign-ins, cookies and saved passwords." words="profiles accounts switch" stack>
          <ul className="lbs-list" aria-label="Spaces">
            {st.spaces.map((sp) => (
              <li key={sp.id}>
                <span className="lbs-dot" style={tint("--lbs-space", sp.color)} aria-hidden />
                <span className="lbs-list-main">{sp.name}</span>
                {sp.locked ? <span className="lbs-list-tag"><Lock size={11} aria-hidden /> Locked</span> : null}
                {sp.id === st.activeSpace ? (
                  <span className="lbs-list-tag">Open now</span>
                ) : p.onSwitchSpace ? (
                  <Btn label={`Switch to ${sp.name}`} onClick={() => p.onSwitchSpace!(sp.id)}>Switch</Btn>
                ) : null}
              </li>
            ))}
          </ul>
          {p.onNewSpace ? (
            <div className="lbs-inline">
              <Btn onClick={p.onNewSpace}><Plus size={13} /> New space</Btn>
            </div>
          ) : null}
        </Row>
        <Row label="Bring your bookmarks and tabs over" sub="From Chrome, Edge, Arc, Brave or Firefox. Takes a few seconds." words="import">
          <Btn onClick={() => p.onPane("import")}>Import</Btn>
        </Row>
        <Row label="Run setup again" sub="The first-open setup: look, theme, privacy and AI." words="welcome onboarding">
          <Btn onClick={p.onRunSetup}>Run setup</Btn>
        </Row>
      </Group>
    </Pane>
  );
}

// ---- Profile › Google apps ---------------------------------------------------------------------

const ACCOUNT_NAMES = ["First", "Second", "Third", "Fourth", "Fifth"];

/**
 * Google apps in the + list (src/browser/googleApps.ts, docs/plans/google-apps.md). Off until you
 * turn it on. One switch first; which apps and recent files once it's on; how tiles open and which
 * Google account under More options (DESIGN §4.3).
 */
export function GoogleAppsGroup({ s, save, more }: { s: BrowserSettings; save(patch: Patch): void; more?: boolean }) {
  const g = googlePrefs(s.googleApps);
  const put = (next: GoogleAppsPrefs) => save({ googleApps: next });
  return (
    <Group title="Google apps">
      <Row
        label="Google account"
        sub="Sign in once and every Google app, and every site's Sign in with Google, knows you in this Space. Google asks for your password on its own page; Lens never sees it."
        words="google sign in log in account gmail youtube login"
      >
        <Btn onClick={() => void navigate(GOOGLE_SIGN_IN, true).catch(quiet)}>Sign in to Google</Btn>
      </Row>
      <Row
        label="Google apps in the + list"
        sub={g.on
          ? "On: Docs, Sheets, Slides and the others you pick sit in the list under +, and each opens in a tab with the Google account you're signed in to here."
          : "Off. Turn on to open Google Docs, Sheets, Slides, Drive, Gmail and more as a tab from the list under +."}
        words="google docs sheets slides drive gmail calendar meet forms keep photos workspace sign in account new tab list plus"
      >
        <Toggle label="Google apps in the + list" on={g.on} onChange={(on) => put(on ? turnOn(s.googleApps) : { ...g, on: false })} />
      </Row>
      {g.on ? (
        <>
          <Row label="Apps" sub="Shown in this order. Each opens in a new tab." words="google docs sheets slides drive gmail calendar meet forms keep photos" stack>
            <div className="lbs-inline" role="group" aria-label="Google apps to show">
              {GOOGLE_APPS.map((a) => (
                <button key={a.id} type="button" data-weight="light" aria-pressed={g.apps.includes(a.id)} className={`lens-raised is-small${g.apps.includes(a.id) ? " is-on" : " is-quiet"}`} onClick={() => put(toggleApp(g, a.id))}>
                  {g.apps.includes(a.id) ? <Check size={12} aria-hidden /> : null} {a.name}
                </button>
              ))}
            </div>
          </Row>
          <Row label="Recent Google files" sub="Up to three Docs, Sheets, Slides, Forms or Drive files you opened lately in Lens Browser. Lens finds them in its own history on this PC and asks Google for nothing." words="google recent files history docs">
            <Toggle label="Recent Google files" on={g.recent} onChange={(on) => put({ ...g, recent: on })} />
          </Row>
          <details className="lbs-more" open={more}>
            <summary>More options</summary>
            <Row label="A tile opens" sub={g.opens === "new" ? "A new blank file, email, event or call. Drive, Keep and Photos open as usual." : "The app's own list of your files, newest first."} words="google new blank file home">
              <Seg label="A Google tile opens" value={g.opens} options={[{ id: "home", label: "Your files" }, { id: "new", label: "A new file" }]} onChange={(opens) => put({ ...g, opens })} />
            </Row>
            <Row label="Google account" sub="Signed in to more than one Google account here? Google counts them in the order you signed in." words="google account authuser second work school">
              <Pick label="Google account" value={g.account} options={Array.from({ length: GOOGLE_ACCOUNTS }, (_, i): [number, string] => [i, i === 0 ? "First signed in (usual)" : `${ACCOUNT_NAMES[i]} signed in`])} onChange={(account) => put({ ...g, account })} />
            </Row>
            <Row label="What Lens sends" sub="Nothing. A tile is an ordinary link to Google. Google sees what it sees from any browser; Lens never signs in for you or reads your Google files." words="privacy google data" />
          </details>
        </>
      ) : null}
    </Group>
  );
}

// ---- Import: passwords from a file -------------------------------------------------------------

/**
 * Passwords from Chrome, Edge, Firefox, Safari or a password manager, through the file each of
 * them can save (docs/plans/browser-settings.md §4.1). Windows' Open box picks the file and the
 * backend reads it and seals the sign-ins to the Windows account (src-tauri/src/browser/passwords.rs):
 * this page only ever gets counts, never a password or a user name.
 */
export function PasswordsImport({ live, seed }: { live: boolean; seed?: { saved?: PasswordsSummary; imported?: PasswordsImported } }) {
  const [saved, setSaved] = useState<PasswordsSummary | null>(seed?.saved ?? null);
  const [done, setDone] = useState<PasswordsImported | null>(seed?.imported ?? null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (live) void passwordsSummary().then(setSaved).catch(quiet);
  }, [live]);
  // The file just imported: Lens offers to delete it (it holds every password in plain text).
  const [file, setFile] = useState<{ path: string; name: string; gone: boolean } | null>(null);
  const [sources, setSources] = useState<ImportSource[]>([]);
  useEffect(() => {
    if (live) void importDetect().then((all) => setSources(all.filter((x) => canOpenExport(x.browser)))).catch(quiet);
  }, [live]);
  const take = (path: string) => {
    setBusy(true);
    setFile(null);
    return passwordsImport(path)
      .then((r) => {
        setDone(r);
        setFile({ path, name: path.split(/[\\/]/).pop() || path, gone: false });
        return passwordsSummary().then(setSaved);
      })
      .finally(() => setBusy(false));
  };
  const add = () => {
    if (!live) return;
    setError("");
    void passwordsPick()
      .then((path) => (path ? take(path) : undefined))
      .catch((e) => setError(String(e)));
  };
  // "Open Chrome's passwords": the browser opens on its export page; Lens takes the file when it lands.
  const bring = useBringPasswords(live, (path) => {
    setError("");
    void take(path).catch((e) => setError(String(e)));
  });
  const removeFile = () => {
    if (!file) return;
    void passwordsRemoveFile(file.path)
      .then(() => setFile({ ...file, gone: true }))
      .catch((e) => setError(String(e)));
  };
  return (
    <section className="lbs-pane" aria-labelledby="lbs-h-pw-import">
      <h2 id="lbs-h-pw-import" className="lbs-pane-title is-sub">Passwords</h2>
      <Group>
        <Row label="Bring your passwords over" sub="Save your passwords as a file there, then add the file here. Lens locks them to your Windows account on this PC." words="passwords csv export chrome edge firefox safari bitwarden 1password lastpass proton dashlane import logins" stack>
          <ul className="lbs-steps">
            {PASSWORD_EXPORTS.map((x) => <li key={x.app}><b>{x.app}:</b> {x.where}</li>)}
          </ul>
          <div className="lbs-inline">
            {sources.map((x) => (
              <Btn key={x.browser} primary disabled={busy} onClick={() => bring.start(x.browser, x.label)}>{`Open ${x.label} passwords`}</Btn>
            ))}
            <Btn primary={!sources.length} disabled={busy} onClick={add}>{busy ? "Saving…" : sources.length ? "Pick the file" : "Add passwords file"}</Btn>
            {saved?.total ? <span className="lbs-row-sub">{plural(saved.total, "password")} saved for {plural(saved.sites, "site")}</span> : null}
          </div>
          {done ? (
            <p className="lbs-note" role="status">
              <b>{done.added ? `${plural(done.added, "password")} added` : "Nothing new"}</b>
              {done.updated ? `, ${done.updated.toLocaleString()} updated` : ""} from {done.source}
              {done.skipped ? `. ${plural(done.skipped, "row")} without a web address left out` : ""}.
              {file && !file.gone ? ` Anyone who opens ${file.name} can read your passwords.` : ""}
              {!file ? " Delete the file now, since anyone who opens it can read your passwords." : ""}
              {file?.gone ? ` ${file.name} deleted.` : ""}
            </p>
          ) : null}
          {file && !file.gone ? (
            <div className="lbs-inline">
              <Btn primary onClick={removeFile}>{`Delete ${file.name}`}</Btn>
            </div>
          ) : null}
          {bring.state.kind !== "idle" ? (
            <p className="lbs-note" role="status" aria-live="polite">
              {waitingLine(bring.state, bring.state.kind === "waiting" ? EXPORT_PRESS[bring.state.browser] ?? "" : "")}
            </p>
          ) : null}
          {error ? <p className="lbs-note is-warn" role="status">{error}</p> : null}
        </Row>
      </Group>
    </section>
  );
}

const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? "" : "s"}`;

// ---- Search ------------------------------------------------------------------------------------

function SearchPane({ s, save }: { s: BrowserSettings; save(p: Patch): void }) {
  const known = ENGINES.some(([u]) => u === s.searchUrl);
  const [own, setOwn] = useState(known ? "" : s.searchUrl.replace(/\{q\}/g, "%s"));
  // The box follows the setting when it changes elsewhere (Reset, an import, Lens Settings).
  useEffect(() => setOwn(known ? "" : s.searchUrl.replace(/\{q\}/g, "%s")), [known, s.searchUrl]);
  const ownUrl = customEngine(own);
  const ai = s.ai;
  return (
    <Pane id="search">
      <Group>
        <Row label="Search with" sub="What the address bar uses when you type words instead of an address." words="engine default">
          <Pick label="Search engine" value={known ? s.searchUrl : "own"} options={[...ENGINES, ["own", "Your own…"] as [string, string]]} onChange={(v) => (v === "own" ? undefined : save({ searchUrl: v }))} />
        </Row>
        <Row label="Your own search engine" sub="Paste its search address with %s where the words go." words="custom engine add" stack>
          <div className="lbs-inline">
            <input className="lens-pill-input is-small lbs-grow" placeholder="https://example.com/search?q=%s" aria-label="Your own search address" value={own} onChange={(e) => setOwn(e.target.value)} />
            <Btn primary disabled={!ownUrl || ownUrl === s.searchUrl} onClick={() => ownUrl && save({ searchUrl: ownUrl })}>Use it</Btn>
          </div>
          {own && !ownUrl ? <span className="lbs-row-sub">That needs to be a web address with %s in it.</span> : null}
        </Row>
        <Row label="Suggestions as you type" sub="From your history, bookmarks and open tabs. Worked out on this PC; nothing is sent while you type." words="address bar autocomplete">
          <Toggle label="Suggestions as you type" on={pref(s, "suggestions")} onChange={(on) => save({ suggestions: on })} />
        </Row>
        <Row label="Search suggestions as you type" sub={`On: what you type goes to ${ENGINES.find(([u]) => u === s.searchUrl)?.[1] ?? "your search engine, if Lens knows its suggestions"} as you type. Off: nothing leaves this PC until you press Enter.`} words="engine suggest google duckduckgo privacy">
          <Toggle label="Search suggestions as you type" on={!!s.searchSuggest} onChange={(on) => save({ searchSuggest: on })} />
        </Row>
        <Row label="Ask Lens from the address bar" sub="Start with “ask” to ask about the page." words="ai question">
          <Toggle label="Ask Lens from the address bar" on={!!ai?.enabled && ai.askInAddressBar !== false} disabled={!ai?.enabled} onChange={(on) => ai && save({ ai: { ...ai, askInAddressBar: on } })} />
        </Row>
      </Group>
    </Pane>
  );
}

// ---- Privacy -----------------------------------------------------------------------------------

function PrivacyPane(p: SettingsPageProps) {
  const s = p.view.state.settings;
  const [lists, setLists] = useState<BlockingStatus | null>(null);
  const [sent, setSent] = useState<SentRequest[] | null>(null);
  const [clearing, setClearing] = useState(false);
  useEffect(() => {
    if (p.live) blockingStatus().then(setLists).catch(quiet);
  }, [p.live]);
  const level = pref(s, "trackingLevel");
  return (
    <Pane id="privacy">
      <Group title="Trackers and ads">
        <Row label="Lens blocks ads and trackers" sub="Stops ads and trackers from loading. Turn it off for one site with the shield in the address bar." words="adblock filter lists easylist easyprivacy">
          <Toggle label="Lens blocks ads and trackers" on={s.blockTrackers} onChange={(on) => save(p, { blockTrackers: on })} />
        </Row>
        {lists && s.blockTrackers ? (
          <Row label="Filter lists" sub={`${lists.rules.toLocaleString()} rules. ${lists.lists.map((l) => `${l.name}, ${l.fetchedMs ? new Date(l.fetchedMs).toLocaleDateString(undefined, { day: "numeric", month: "short" }) : "not fetched yet"}`).join(" · ")}`} words="easylist update">
            <Btn disabled={lists.updating} onClick={() => void blockingUpdate().then(setLists).catch((e) => p.flash(String(e)))}>{lists.updating ? "Updating…" : "Update now"}</Btn>
          </Row>
        ) : null}
        <Row label="Tracking prevention" sub={TRACKING.find((t) => t.id === level)?.sub} words="cookies third-party strict balanced basic" stack>
          <Seg label="Tracking prevention" value={level} options={TRACKING} onChange={(v) => save(p, { trackingLevel: v })} />
        </Row>
        <Row label="Ask sites not to track you" sub="Sends Do Not Track and Global Privacy Control with every page. Sites decide whether to honour it." words="dnt gpc">
          <Toggle label="Ask sites not to track you" on={pref(s, "doNotTrack")} onChange={(on) => save(p, { doNotTrack: on })} />
        </Row>
      </Group>
      <Group title="Security">
        <Row label="Always use secure connections" sub="Opens http addresses over https. Addresses on your own network stay as they are." words="https only upgrade">
          <Toggle label="Always use secure connections" on={pref(s, "httpsFirst")} onChange={(on) => save(p, { httpsFirst: on })} />
        </Row>
        <Row label="Warn about unsafe sites and downloads" sub="Checks pages and files against Microsoft's list of scam and malware sites." words="safe browsing smartscreen phishing malware">
          <Toggle label="Warn about unsafe sites and downloads" on={pref(s, "safeBrowsing")} onChange={(on) => save(p, { safeBrowsing: on })} />
        </Row>
      </Group>
      <Group title="What Lens Browser sends">
        <Row label="Site icons" sub="Fetched once from each site and kept on this PC. Off: letter icons, nothing fetched." words="favicons">
          <Toggle label="Site icons" on={s.favicons !== false} onChange={(on) => save(p, { favicons: on })} />
        </Row>
        <Row label="Everything else it sends" sub="Lens Browser itself sends only these. No telemetry, no history, no page text." words="telemetry network" stack>
          <ul className="lbs-list" aria-label="What Lens Browser sends">
            {SENDS.map((x) => <li key={x.what}><span className="lbs-list-main">{x.what}</span><span className="lbs-list-sub">To {x.to}. {x.when}.</span></li>)}
          </ul>
          <div className="lbs-inline">
            <Btn onClick={() => p.live ? void sentRequests().then(setSent).catch((e) => p.flash(String(e))) : setSent([])}>Show this session</Btn>
            <Btn onClick={() => p.live && void faviconsClear().then(() => p.flash("Forgot every saved site icon.")).catch((e) => p.flash(String(e)))}>Forget site icons</Btn>
          </div>
          {sent ? (
            sent.length ? (
              <ul className="lbs-list lbs-mono" aria-label="Sent this session">
                {sent.slice(0, 20).map((x, i) => <li key={i}>{new Date(x.atMs).toLocaleTimeString()} · {x.purpose === "filter_list" ? "filter list" : "site icon"} · {x.host}{x.ok ? "" : " (failed)"}</li>)}
              </ul>
            ) : <span className="lbs-row-sub">Nothing sent yet this session.</span>
          ) : null}
        </Row>
      </Group>
      <Group title="Your data">
        <Row label="Clear browsing data" sub="History, cookies, cached files and more, for a time you pick." words="delete history cookies cache wipe" stack={clearing}>
          {clearing ? <ClearData {...p} onDone={() => setClearing(false)} /> : <Btn onClick={() => setClearing(true)}><Trash2 size={13} /> Choose what to clear</Btn>}
        </Row>
      </Group>
    </Pane>
  );
}

const save = (p: SettingsPageProps, patch: Patch) => p.save(patch);

const CLEAR_ITEMS: { key: keyof ClearKinds; label: string; sub: string }[] = [
  { key: "history", label: "Browsing history", sub: "Pages you visited, from history and the address bar." },
  { key: "cookies", label: "Cookies and site data", sub: "Signs you out of most sites." },
  { key: "cache", label: "Cached images and files", sub: "Sites may load slower the next time." },
  { key: "downloads", label: "Download list", sub: "The files stay where they are." },
  { key: "passwords", label: "Saved passwords", sub: "Passwords the browser offered to save." },
  { key: "autofill", label: "Form entries", sub: "Addresses and other things you typed into forms." },
  { key: "permissions", label: "Site answers", sub: "Camera, microphone and the rest: sites ask again." },
];

function ClearData(p: SettingsPageProps & { onDone(): void }) {
  const [range, setRange] = useState("hour");
  const [kinds, setKinds] = useState<ClearKinds>({ history: true, cookies: false, cache: true });
  const [busy, setBusy] = useState(false);
  // A space that still has its data: said here, with the form still open to try again.
  const [note, setNote] = useState("");
  const any = CLEAR_ITEMS.some((i) => kinds[i.key]);
  const run = () => {
    if (!p.live) return p.onDone();
    setBusy(true);
    setNote("");
    void clearData(kinds, rangeStart(range))
      .then((r) => {
        const line = clearedLine(r, kinds);
        if (r.locked.length || r.missed.length) return setNote(line);
        p.flash(line);
        p.onDone();
      })
      .catch((e) => p.flash(String(e)))
      .finally(() => setBusy(false));
  };
  return (
    <div className="lbs-clear" role="group" aria-label="Clear browsing data">
      <div className="lbs-inline">
        <span className="lbs-row-sub">Time</span>
        <Pick label="Time range" value={range} options={CLEAR_RANGES.map((r) => [r.id, r.label] as [string, string])} onChange={(v) => setRange(String(v))} />
      </div>
      {CLEAR_ITEMS.map((i) => (
        <label key={i.key} className="lbs-check">
          <input type="checkbox" checked={!!kinds[i.key]} onChange={(e) => setKinds((k) => ({ ...k, [i.key]: e.target.checked }))} />
          <span className="lbs-row-text"><span className="lbs-row-label">{i.label}</span><span className="lbs-row-sub">{i.sub}</span></span>
        </label>
      ))}
      <span className="lbs-row-sub">Cookies, cache, passwords and form entries clear in every space. Locked spaces stay as they are.</span>
      {note ? <span className="lbs-row-sub" role="status">{note}</span> : null}
      <div className="lbs-inline">
        <Btn primary disabled={!any || busy} onClick={run}>{busy ? "Clearing…" : "Clear"}</Btn>
        <Btn onClick={p.onDone}>Cancel</Btn>
      </div>
    </div>
  );
}

// ---- Site settings -----------------------------------------------------------------------------

function SitesPane(p: SettingsPageProps) {
  const s = p.view.state.settings;
  const defaults = s.permissionDefaults ?? {};
  const zooms = Object.entries(s.siteZoom ?? {}).sort(([a], [b]) => a.localeCompare(b));
  const allow = s.blockingAllow ?? [];
  return (
    <Pane id="sites">
      <Group title="What sites can ask for">
        {PERMISSION_KINDS.map((k) => (
          <Row key={k} label={PERMISSION_LABELS[k]} sub={defaults[k] === "block" ? "Sites can't ask. Sites you already allowed keep it." : "Sites ask first."} words={`permission ${k}`}>
            <Seg
              label={PERMISSION_LABELS[k]}
              value={defaults[k] === "block" ? "block" : "ask"}
              options={[{ id: "ask", label: "Ask" }, { id: "block", label: "Block" }]}
              onChange={(v) => {
                const next = { ...defaults };
                if (v === "block") next[k] = "block";
                else delete next[k];
                p.save({ permissionDefaults: next });
              }}
            />
          </Row>
        ))}
        <Row label="JavaScript" sub="Most sites need it. Off: pages show without their scripts. Lens's own page tools keep working." words="scripts js">
          <Toggle label="JavaScript" on={pref(s, "javascript")} onChange={(on) => p.save({ javascript: on })} />
        </Row>
      </Group>
      <Group title="Sites you answered">
        <Row label="Allowed and blocked" sub="Forget an answer and the site asks again." words="saved exceptions" stack>
          <SitePermissionsList saved={p.perms} onForget={p.onForget} />
        </Row>
      </Group>
      <Group title="Per-site">
        <Row label="Zoom" sub={zooms.length ? "Sites open at the size you last gave them." : "Sites you zoom keep their size here. None yet."} words="zoom levels size" stack={zooms.length > 0}>
          {zooms.length ? (
            <ul className="lbs-list" aria-label="Zoom per site">
              {zooms.map(([host, z]) => (
                <li key={host}>
                  <span className="lbs-list-main">{host}</span>
                  <span className="lbs-list-tag lbs-mono">{Math.round(z * 100)} %</span>
                  <Btn label={`Reset zoom for ${host}`} onClick={() => { const next = { ...(s.siteZoom ?? {}) }; delete next[host]; p.save({ siteZoom: next }); }}>Reset</Btn>
                </li>
              ))}
            </ul>
          ) : null}
        </Row>
        <Row label="Ads and trackers allowed" sub={allow.length ? "Lens doesn't block on these sites." : "Sites where you turned blocking off with the shield. None yet."} words="allow list whitelist shield" stack={allow.length > 0}>
          {allow.length ? (
            <ul className="lbs-list" aria-label="Sites where ads are allowed">
              {allow.map((site) => (
                <li key={site}>
                  <span className="lbs-list-main">{site}</span>
                  <Btn label={`Block again on ${site}`} onClick={() => p.save({ blockingAllow: allow.filter((x) => x !== site) })}>Block again</Btn>
                </li>
              ))}
            </ul>
          ) : null}
        </Row>
      </Group>
    </Pane>
  );
}

// ---- Passwords and forms -----------------------------------------------------------------------

function PasswordsPane({ s, save, onPane, live, flash }: { s: BrowserSettings; save(p: Patch): void; onPane(p: PaneId): void; live: boolean; flash(m: string): void }) {
  const [saved, setSaved] = useState<PasswordsSummary | null>(null);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    if (live) void passwordsSummary().then(setSaved).catch(quiet);
  }, [live]);
  const removeAll = () => {
    if (!confirm) return setConfirm(true);
    setConfirm(false);
    if (!live) return;
    void passwordsClear()
      .then(() => passwordsSummary().then(setSaved))
      .then(() => flash("Saved passwords removed"))
      .catch((e) => flash(String(e)));
  };
  return (
    <Pane id="passwords">
      <Group>
        <Row
          label="Saved sign-ins"
          sub={saved?.total ? `${plural(saved.total, "password")} for ${plural(saved.sites, "site")}. On a sign-in page, press the key in the address bar and Lens fills one in. Kept on this PC, locked to your Windows account, in ${saved.file}` : "None yet. Bring yours over from another browser or password manager."}
          words="password manager saved logins sign in key vault dpapi"
          stack
        >
          <div className="lbs-inline">
            <Btn primary onClick={() => onPane("import")}>Add passwords file</Btn>
            {saved?.total ? <Btn onClick={removeAll}>{confirm ? `Yes, remove ${saved.total.toLocaleString()}` : "Remove all"}</Btn> : null}
          </div>
        </Row>
        <Row label="Offer to save passwords" sub="When you sign in somewhere new. Saved in this space only, on this PC." words="password manager">
          <Toggle label="Offer to save passwords" on={pref(s, "savePasswords")} onChange={(on) => save({ savePasswords: on })} />
        </Row>
        <Row label="Fill in forms" sub="Addresses, names and phone numbers you typed before." words="autofill addresses">
          <Toggle label="Fill in forms" on={pref(s, "autofill")} onChange={(on) => save({ autofill: on })} />
        </Row>
      </Group>
    </Pane>
  );
}

// ---- Downloads ---------------------------------------------------------------------------------

function DownloadsPane(p: SettingsPageProps) {
  const s = p.view.state.settings;
  const folder = pref(s, "downloadFolder");
  const rules = s.downloadRules ?? [];
  const [ext, setExt] = useState("");
  const choose = (then: (dir: string) => void, start?: string) => {
    if (!p.live) return;
    void pickFolder(start).then((d) => d && then(d)).catch((e) => p.flash(String(e)));
  };
  const cleaned = cleanExt(ext);
  return (
    <Pane id="downloads">
      <Group>
        <Row label="Save files to" sub={folder || "Your Downloads folder"} words="location folder path">
          <div className="lbs-inline">
            <Btn onClick={() => choose((d) => p.save({ downloadFolder: d }), folder)}>Change</Btn>
            {folder ? <Btn onClick={() => p.save({ downloadFolder: "" })}>Use Downloads</Btn> : null}
          </div>
        </Row>
        <Row label="Ask where to save each file" sub="Windows' Save as box opens for every download." words="save as dialog prompt">
          <Toggle label="Ask where to save each file" on={pref(s, "askWhereToSave")} onChange={(on) => p.save({ askWhereToSave: on })} />
        </Row>
        <Row label="Show downloads when one starts" sub="Opens the Downloads list in the left pane." words="shelf panel">
          <Toggle label="Show downloads when one starts" on={pref(s, "downloadsOpenPanel")} onChange={(on) => p.save({ downloadsOpenPanel: on })} />
        </Row>
      </Group>
      <Group title="Rules">
        <Row label="Files by type" sub="Send one kind of file to its own folder: PDFs to Documents, images to Pictures. A rule wins over the folder above." words="rules extension type" stack>
          {rules.length ? (
            <ul className="lbs-list" aria-label="Download rules">
              {rules.map((r) => (
                <li key={r.ext}>
                  <span className="lbs-list-main lbs-mono">.{r.ext.replace(/^\./, "")}</span>
                  <span className="lbs-list-sub">{r.folder}</span>
                  <Btn label={`Remove the .${r.ext} rule`} onClick={() => p.save({ downloadRules: rules.filter((x) => x !== r) })}>Remove</Btn>
                </li>
              ))}
            </ul>
          ) : null}
          <div className="lbs-inline">
            <input className="lens-pill-input is-small" placeholder="pdf" aria-label="File type" value={ext} onChange={(e) => setExt(e.target.value)} />
            <Btn disabled={!cleaned} onClick={() => cleaned && choose((d) => { p.save({ downloadRules: [...rules.filter((r) => r.ext !== cleaned), { ext: cleaned, folder: d }] }); setExt(""); })}>Choose folder</Btn>
          </div>
        </Row>
      </Group>
    </Pane>
  );
}

// ---- Start-up ----------------------------------------------------------------------------------

function StartupPane(p: SettingsPageProps) {
  const s = p.view.state.settings;
  const mode = pref(s, "startup");
  const pages = pref(s, "startupPages");
  const [typed, setTyped] = useState("");
  const url = startupUrl(typed);
  const add = (u: string) => p.save({ startupPages: [...pages.filter((x) => x !== u), u].slice(0, 10) });
  return (
    <Pane id="startup">
      <Group>
        <Row label="When Lens Browser opens" sub={mode === "continue" ? "Your tabs, as you left them." : mode === "newtab" ? "A new tab. Your tabs stay in the sidebar." : "The pages below, in new tabs. Your other tabs stay too."} words="launch start open" stack>
          <Seg label="When Lens Browser opens" value={mode} options={STARTUP} onChange={(v) => p.save({ startup: v })} />
        </Row>
        {mode === "pages" ? (
          <Row label="Pages to open" sub={pages.length ? undefined : "No pages yet."} words="homepage start pages" stack>
            {pages.length ? (
              <ul className="lbs-list" aria-label="Pages to open">
                {pages.map((u) => (
                  <li key={u}>
                    <span className="lbs-list-main lbs-ellipsis">{u}</span>
                    <Btn label={`Remove ${u}`} onClick={() => p.save({ startupPages: pages.filter((x) => x !== u) })}>Remove</Btn>
                  </li>
                ))}
              </ul>
            ) : null}
            <div className="lbs-inline">
              <input className="lens-pill-input is-small lbs-grow" placeholder="example.com" aria-label="Page address" value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && url) { add(url); setTyped(""); } }} />
              <Btn disabled={!url} onClick={() => { if (url) { add(url); setTyped(""); } }}>Add</Btn>
              {p.currentUrl && /^https?:/i.test(p.currentUrl) ? <Btn onClick={() => add(p.currentUrl!)}>Add this page</Btn> : null}
            </div>
          </Row>
        ) : null}
      </Group>
    </Pane>
  );
}

// ---- Tabs and memory ---------------------------------------------------------------------------

function TabsPane(p: SettingsPageProps) {
  const s = p.view.state.settings;
  const spaces = p.view.state.spaces;
  const [when, setWhen] = useState<LinkRule["when"]>("domain");
  const [value, setValue] = useState("");
  const [space, setSpace] = useState(spaces[0]?.id ?? "");
  const clean = cleanValue(when, value);
  const kind = RULE_KINDS.find((k) => k.id === when)!;
  const rules = s.linkRules ?? [];
  const look: Appearance = { ...DEFAULT_APPEARANCE, ...(p.view.state.settings.appearance ?? {}) };
  const lay = layoutOf(look);
  const setLay = (patch: Partial<LayoutPrefs>) => p.save({ appearance: setLayout(look, patch) });
  const pins = pinsShown(look);
  const vertical = look.tabsLayout !== "horizontal";
  return (
    <Pane id="tabs">
      {/* 2026-12-11, ORION: closing a tab opened a pinned one, and "make sure people have where
          pinned tabs are / bookmarks etc or off". The same layout choices live in Make it yours › Layout. */}
      <Group title="Closing tabs">
        <Row label="After you close a tab" sub="A tab you just opened always goes back to the page you opened it from. Pinned tabs never open by themselves." words="close next previous last used order">
          <Pick label="After you close a tab" value={s.afterClose ?? "beside"} options={[["beside", "Go to the tab beside it"], ["recent", "Go to the tab you used last"]]} onChange={(v) => p.save({ afterClose: v })} />
        </Row>
        <Row label="Closing a pinned tab" sub="It stays pinned either way, and sleeps until you open it again." words="pinned close reset own page">
          <Pick label="Closing a pinned tab" value={s.pinCloseResets === false ? "keep" : "reset"} options={[["reset", "Goes back to its own page"], ["keep", "Keeps the page it was on"]]} onChange={(v) => p.save({ pinCloseResets: v === "reset" })} />
        </Row>
      </Group>
      <Group title="Pinned tabs and bookmarks">
        <Row label="Pinned tabs" sub={pins === "hidden" ? "Hidden until one is open. Search tabs (Ctrl Shift A) finds them all." : "Where your pinned tabs sit."} words="pinned pins row pane hidden off">
          <Pick label="Pinned tabs" value={pins} options={pinChoices(look)} onChange={(v) => setLay({ pins: v })} />
        </Row>
        {pins === "row" ? (
          <Row label="Pinned side" sub="Which end of the tab row they sit at." words="pinned start end left right">
            <Pick label="Pinned side" value={lay.pinSide} options={[["start", "Start of the row"], ["end", "End of the row"]]} onChange={(v) => setLay({ pinSide: v })} />
          </Row>
        ) : null}
        <Row label="Bookmarks bar" sub="A row of your bookmarks under the address bar." words="bookmarks bar favorites toolbar">
          <Pick label="Bookmarks bar" value={lay.bookmarksBar} options={[["off", "Off"], ["newtab", "On new tabs"], ["always", "Always"]]} onChange={(v) => setLay({ bookmarksBar: v })} />
        </Row>
        {vertical ? (
          <Row label="Bookmark tiles in the pane" sub="Your sites as tiles above your tabs." words="bookmarks tiles pinned sites">
            <Toggle label="Bookmark tiles in the pane" on={lay.showTiles} onChange={(on) => setLay({ showTiles: on })} />
          </Row>
        ) : null}
        <Row label="Bookmark star in the address bar" words="bookmark star add favorite">
          <Toggle label="Bookmark star in the address bar" on={lay.showBookmark} onChange={(on) => setLay({ showBookmark: on })} />
        </Row>
      </Group>
      <Group title="Memory">
        <Row label="Tabs sleep after" sub="A sleeping tab keeps its place and frees its memory. Tabs playing sound stay awake." words="sleeping memory saver">
          <Pick label="Tabs sleep after" value={s.sleepAfterMin} other={minutesLabel} options={SLEEP_AFTER.map((m) => [m, minutesLabel(m)] as [number, string])} onChange={(v) => p.save({ sleepAfterMin: v })} />
        </Row>
        <Row label="Tabs awake at most" sub="The ones you used longest ago sleep first." words="memory limit">
          <Pick label="Tabs awake at most" value={s.maxLiveTabs} other={String} options={AWAKE_AT_MOST.map((n) => [n, String(n)] as [number, string])} onChange={(v) => p.save({ maxLiveTabs: v })} />
        </Row>
        <Row label="Archive tabs not opened for" sub="Archived tabs leave the sidebar and wait in History. Pinned tabs stay." words="archive auto close">
          <Pick label="Archive tabs not opened for" value={s.archiveAfterDays ?? 14} other={daysLabel} options={ARCHIVE_AFTER.map((d) => [d, daysLabel(d)] as [number, string])} onChange={(v) => p.save({ archiveAfterDays: v })} />
        </Row>
      </Group>
      <Group title="Video">
        <Row label="Mini player when you switch tabs" sub="A video you're watching keeps playing in a small window. Go back to its tab and it slips back into the page." words="picture in picture pip">
          <Toggle label="Mini player when you switch tabs" on={s.autoPip !== false} onChange={(on) => p.save({ autoPip: on })} />
        </Row>
      </Group>
      <Group title="Links from other apps">
        <Row label="Link rules" sub="Send links that arrive from another app or site to a space. The first rule that fits wins." words="route open in space" stack>
          {rules.length ? (
            <ul className="lbs-list" aria-label="Link rules">
              {rules.map((r) => (
                <li key={r.id}>
                  <span className="lbs-list-main">{ruleLine(r, spaces)}</span>
                  <Btn label={`Remove: ${ruleLine(r, spaces)}`} onClick={() => p.live && void linkRuleRemove(r.id).then(p.onView).catch((e) => p.flash(String(e)))}>Remove</Btn>
                </li>
              ))}
            </ul>
          ) : null}
          <div className="lbs-inline" role="group" aria-label="Add a link rule">
            <Pick label="Rule kind" value={when} options={RULE_KINDS.map((k) => [k.id, k.label] as [LinkRule["when"], string])} onChange={(v) => setWhen(v as LinkRule["when"])} />
            <input className="lens-pill-input is-small lbs-grow" aria-label={kind.label} placeholder={kind.hint} value={value} onChange={(e) => setValue(e.target.value)} />
            <Pick label="Open in space" value={space || spaces[0]?.id || ""} options={spaces.map((sp) => [sp.id, sp.name] as [string, string])} onChange={(v) => setSpace(String(v))} />
            <Btn disabled={!clean || !(space || spaces[0])} onClick={() => { if (p.live) void linkRuleAdd(when, value, space || spaces[0].id).then(p.onView).catch((e) => p.flash(String(e))); setValue(""); }}>Add</Btn>
          </div>
        </Row>
      </Group>
    </Pane>
  );
}

// ---- Accessibility -----------------------------------------------------------------------------

function AccessPane({ s, save }: { s: BrowserSettings; save(p: Patch): void }) {
  const a = pref(s, "pageAccess");
  const set = (k: keyof typeof a, on: boolean) => save({ pageAccess: { ...a, [k]: on } });
  const zoom = Number.isFinite(s.defaultZoom) && s.defaultZoom > 0 ? s.defaultZoom : 1;
  return (
    <Pane id="access">
      <Group title="Reading">
        <Row label="Page zoom" sub="How big pages open. Sites you zoom yourself keep their own size." words="text size font bigger">
          <Pick label="Page zoom" value={zoom} other={(z) => `${Math.round(z * 100)} %`} options={ZOOMS.map((z) => [z, `${Math.round(z * 100)} %`] as [number, string])} onChange={(v) => save({ defaultZoom: v })} />
        </Row>
        <Row label="Underline links" sub="Every link on a page gets an underline, so links stand out without colour." words="links">
          <Toggle label="Underline links" on={a.underlineLinks} onChange={(on) => set("underlineLinks", on)} />
        </Row>
        <Row label="Clear focus outline" sub="A bold outline around the link, button or field you reach with Tab." words="keyboard focus ring">
          <Toggle label="Clear focus outline" on={a.focusRings} onChange={(on) => set("focusRings", on)} />
        </Row>
        <Row label="Calmer pages" sub="Stops page animations and smooth scrolling." words="reduce motion animation">
          <Toggle label="Calmer pages" on={a.calmMotion} onChange={(on) => set("calmMotion", on)} />
        </Row>
        <Row label="Show a link's address" sub="When you point at a link, its address shows at the bottom of the page." words="status bar url hover">
          <Toggle label="Show a link's address" on={pref(s, "statusBar")} onChange={(on) => save({ statusBar: on })} />
        </Row>
      </Group>
      <Group title="Touch and touchpad">
        <Row label="Pinch to zoom" sub="Zoom a page with two fingers." words="touch gesture">
          <Toggle label="Pinch to zoom" on={pref(s, "pinchZoom")} onChange={(on) => save({ pinchZoom: on })} />
        </Row>
        <Row label="Swipe to go back" sub="Swipe sideways to go back or forward." words="touch gesture navigation">
          <Toggle label="Swipe to go back" on={pref(s, "swipeNav")} onChange={(on) => save({ swipeNav: on })} />
        </Row>
      </Group>
    </Pane>
  );
}

// ---- Languages ---------------------------------------------------------------------------------

function LanguagesPane({ s, save, live, flash }: { s: BrowserSettings; save(p: Patch): void; live: boolean; flash(m: string): void }) {
  const l = pref(s, "learn");
  const set = (patch: Partial<typeof l>) => save({ learn: { ...l, ...patch } });
  const [site, setSite] = useState("");
  const [showAll, setShowAll] = useState(false);
  const learning = LEARN_LANGS.find(([c]) => c === l.lang)?.[1] ?? "Spanish";
  const known = l.known.filter((k) => k.startsWith(`${l.lang}:`)).length;
  const words = [...l.saved].reverse();
  const shown = showAll ? words : words.slice(0, 8);
  const addSite = () => {
    const h = learnSite(site);
    if (!h) return flash("Type a site like example.com");
    if (!l.skipSites.includes(h)) set({ skipSites: [...l.skipSites, h] });
    setSite("");
  };
  return (
    <Pane id="languages">
      <Group title="Learn a language">
        <Row label="Learn words while you browse" sub={`A few words on English pages switch to ${learning}. Point at one for the English, or click it to flip it back. Alt+Shift+L steps through them.`} words="toucan swap immersion vocabulary keyboard shortcut">
          <Toggle label="Learn words while you browse" on={l.on} onChange={(on) => set({ on })} />
        </Row>
        <Row label="I'm learning" words="language target">
          <Pick label="I'm learning" value={l.lang} options={LEARN_LANGS} onChange={(lang) => set({ lang })} />
        </Row>
        {l.on ? (
          <>
            <Row label="Level" sub="First words are things around you. Everyday adds places, weather and people. Stretch adds ideas." words="difficulty beginner">
              <Seg label="Level" value={String(l.level) as "1" | "2" | "3"} options={LEARN_LEVELS} onChange={(v) => set({ level: Number(v) as 1 | 2 | 3 })} />
            </Row>
            <Row label="How many words" sub="About one word in 70, 35 or 16, never two close together." words="density amount">
              <Seg label="How many words" value={l.density} options={LEARN_DENSITY} onChange={(density) => set({ density })} />
            </Row>
            <Row label="Mark switched words" words="highlight underline colour">
              <Seg label="Mark switched words" value={l.look} options={LEARN_LOOKS} onChange={(look) => set({ look })} />
            </Row>
            <Row label="Hear it" sub="The card reads a word aloud with a Windows voice, when Windows has one for the language." words="pronunciation audio speak voice">
              <Toggle label="Hear it" on={l.speak} onChange={(speak) => set({ speak })} />
            </Row>
          </>
        ) : null}
      </Group>
      <Group title="Your words">
        <Row label="Saved words" sub={words.length ? `${words.length} saved. Save as CSV makes a file Anki, Quizlet and spreadsheets open.` : "Save a word from its card and it shows here."} words="saved list flashcards export anki csv" stack={words.length > 0}>
          {words.length ? (
            <>
              <ul className="lbs-list" aria-label="Saved words">
                {shown.map((w) => (
                  <li key={`${w.lang}:${w.word}`}>
                    <span className="lbs-list-main" lang={w.lang}>{w.tr}</span>
                    <span className="lbs-list-sub">{w.word}</span>
                    <span className="lbs-list-tag">{LEARN_LANGS.find(([c]) => c === w.lang)?.[1] ?? w.lang}</span>
                    <Btn label={`Remove ${w.tr}`} onClick={() => set({ saved: l.saved.filter((x) => !(x.lang === w.lang && x.word === w.word)) })}><Trash2 size={13} /></Btn>
                  </li>
                ))}
              </ul>
              <div className="lbs-inline">
                {words.length > 8 ? <Btn onClick={() => setShowAll(!showAll)}>{showAll ? "Show fewer" : `Show all ${words.length}`}</Btn> : null}
                <Btn onClick={() => {
                  if (!live) return;
                  // The mark at the start tells Excel the file is UTF-8, so accents and Japanese open right.
                  void saveTexts("Lens words", "", [["csv", `\ufeff${learnCsv(l.saved)}`]]).then(() => flash(`${l.saved.length} ${l.saved.length === 1 ? "word" : "words"} saved to Downloads as a CSV file`)).catch((e) => flash(String(e)));
                }}>Save as CSV</Btn>
              </div>
            </>
          ) : null}
        </Row>
        <Row label="Words you know" sub={known ? `${known} ${learning} ${known === 1 ? "word stays" : "words stay"} in English because you know ${known === 1 ? "it" : "them"}.` : "Words you mark \u201cI know it\u201d stay in English."} words="known learnt reset">
          {known ? <Btn onClick={() => set({ known: l.known.filter((k) => !k.startsWith(`${l.lang}:`)) })}>Learn them again</Btn> : null}
        </Row>
      </Group>
      <Group title="Translate pages">
        <Row label="Pages in other languages" sub="Offer adds a small note on the page. Always translates when the page opens." words="translate translation foreign auto">
          <Seg label="Pages in other languages" value={l.translate} options={TRANSLATE_MODES} onChange={(translate) => set({ translate })} />
        </Row>
        <Row label="Translate into" words="target my language">
          <Pick label="Translate into" value={l.to} options={TO_LANGS} onChange={(to) => set({ to })} />
        </Row>
        <Row label="Show translations" sub="In place swaps the words. Side by side keeps each paragraph and adds its translation underneath." words="bilingual parallel layout">
          <Seg label="Show translations" value={l.layout} options={TRANSLATE_LAYOUTS} onChange={(layout) => set({ layout })} />
        </Row>
        <Row label="Who translates" sub="This PC only keeps pages on this PC, and needs a translator few PCs have yet. Lens Magic uses the AI you picked, a local one first." words="engine model on device local privacy offline">
          <Seg label="Who translates" value={l.engine} options={TRANSLATE_ENGINES} onChange={(engine) => set({ engine })} />
        </Row>
        {l.neverLangs.length ? (
          <Row label="Never offered" sub={l.neverLangs.map((c) => languageName(c) || c).join(", ")} words="never languages">
            <Btn onClick={() => set({ neverLangs: [] })}>Offer again</Btn>
          </Row>
        ) : null}
      </Group>
      <Group title="Sites">
        <Row label="Not on these sites" sub={l.skipSites.length ? "Nothing switches or translates here." : "Words switch and pages translate everywhere. Add a site to leave it alone."} words="skip exclude pause site" stack>
          {l.skipSites.length ? (
            <ul className="lbs-list" aria-label="Sites left alone">
              {l.skipSites.map((h) => (
                <li key={h}>
                  <span className="lbs-list-main">{h}</span>
                  <Btn label={`Remove ${h}`} onClick={() => set({ skipSites: l.skipSites.filter((x) => x !== h) })}>Remove</Btn>
                </li>
              ))}
            </ul>
          ) : null}
          <div className="lbs-inline">
            <input className="lens-pill-input is-small" placeholder="example.com" aria-label="Site to leave alone" value={site} onChange={(e) => setSite(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addSite()} />
            <Btn onClick={addSite} label="Add site"><Plus size={13} /> Add</Btn>
          </div>
        </Row>
      </Group>
    </Pane>
  );
}

// ---- Lens on pages -----------------------------------------------------------------------------

function PagesPane({ s, save }: { s: BrowserSettings; save(p: Patch): void }) {
  return (
    <Pane id="pages">
      <Group>
        <Row label="Lens right-click menu" sub="Hold Shift while right-clicking for the page's own menu." words="context menu">
          <Toggle label="Lens right-click menu" on={s.lensContextMenu} onChange={(on) => save({ lensContextMenu: on })} />
        </Row>
        <Row label="Hold right-click for Magic" sub="Hold the right button, then drag over anything: copy, summarise, screenshot, Shelf and more. A quick right-click is unchanged." words="magic snip">
          <Toggle label="Hold right-click for Magic" on={s.magicHold !== false} onChange={(on) => save({ magicHold: on })} />
        </Row>
        <Row label="Lens buttons on pages" sub="A small Lens orb beside videos, images, code and downloads. Applies to tabs opened after you turn it on." words="page marks orb">
          <Toggle label="Lens buttons on pages" on={!!s.pageMarks} onChange={(on) => save({ pageMarks: on })} />
        </Row>
      </Group>
    </Pane>
  );
}

// ---- Extras ------------------------------------------------------------------------------------
// What people install add-ons for in other browsers, built into Lens (docs/plans/browser-extras.md).

function ExtrasPane({ s, save }: { s: BrowserSettings; save(p: Patch): void }) {
  const on = (k: NonNullable<Extra["setting"]>) => (k === "blockTrackers" ? s.blockTrackers : s[k] !== false);
  const ready = EXTRAS.filter((x) => x.setting);
  const coming = EXTRAS.filter((x) => !x.setting);
  return (
    <Pane id="extras">
      <Group title="Built in">
        {ready.map((x) => (
          <Row key={x.id} label={x.label} sub={`${x.line} Instead of ${x.like}.`} words={x.like}>
            <Toggle label={x.label} on={on(x.setting!)} onChange={(v) => save({ [x.setting!]: v } as Patch)} />
          </Row>
        ))}
      </Group>
      <Group title="Coming next">
        {coming.map((x) => (
          <Row key={x.id} label={x.label} sub={`${x.line}${x.sends ? ` ${x.sends}, so it starts off.` : ""} Instead of ${x.like}.`} words={x.like}>
            <span className="lbs-list-tag">Coming</span>
          </Row>
        ))}
      </Group>
    </Pane>
  );
}

// ---- System ------------------------------------------------------------------------------------

function SystemPane({ live }: { live: boolean }) {
  const [def, setDef] = useState<DefaultBrowserStatus | null>(null);
  useEffect(() => {
    if (!live) return;
    const check = () => void defaultBrowserStatus().then(setDef).catch(quiet);
    check();
    window.addEventListener("focus", check);
    return () => window.removeEventListener("focus", check);
  }, [live]);
  return (
    <Pane id="system">
      <Group>
        <Row label="Default browser" sub={def?.isDefault ? "Links from other apps open here." : "Links from other apps open in another browser. Windows asks you to pick in Default apps."} words="windows links default">
          {def?.isDefault ? <span className="lbs-list-tag">Lens Browser is your browser</span> : <Btn onClick={() => live && void makeDefaultBrowser().then(setDef).catch(oops("offer Lens Browser to Windows as a browser"))}>Make default</Btn>}
        </Row>
        <Row label="Spelling and autocorrect" sub="Lens Browser follows Lens's own typing settings, in every text box." words="spell check language typing autocorrect">
          <Btn onClick={() => void openSettingsAt("time#typing")}>Open Typing</Btn>
        </Row>
      </Group>
    </Pane>
  );
}

// ---- Reset -------------------------------------------------------------------------------------

function ResetPane(p: SettingsPageProps) {
  const [sure, setSure] = useState(false);
  return (
    <Pane id="reset">
      <Group>
        <Row label="Put browser settings back" sub="Every setting returns to how Lens Browser came. Your tabs, spaces, bookmarks, history, rules and saved words stay." words="restore defaults factory">
          {sure ? (
            <div className="lbs-inline">
              <span className="lbs-row-sub">Put every browser setting back?</span>
              <Btn primary onClick={() => { setSure(false); frameSettings.drop(); if (p.live) void settingsReset().then(p.onView).then(() => p.flash("Browser settings are back to how they came.")).catch((e) => p.flash(String(e))); }}>Reset settings</Btn>
              <Btn onClick={() => setSure(false)}>Cancel</Btn>
            </div>
          ) : <Btn onClick={() => setSure(true)}>Reset…</Btn>}
        </Row>
      </Group>
    </Pane>
  );
}

// ---- About -------------------------------------------------------------------------------------

function AboutPane(p: SettingsPageProps) {
  const [about, setAbout] = useState(p.about ?? null);
  useEffect(() => {
    if (p.live && !p.about) browserAbout().then(setAbout).catch(quiet);
  }, [p.live, p.about]);
  const updates = useMemo(() => () => void openSettingsAt("about#updates"), []);
  return (
    <Pane id="about">
      <Group>
        <Row label="Lens Browser" sub={about ? `Version ${about.version}` : undefined} words="version">
          <Btn onClick={updates}>Check for updates</Btn>
        </Row>
        {about?.engine ? <Row label="Page engine" sub={`Version ${about.engine}, kept up to date by Windows.`} words="engine edge" /> : null}
        <Row label="Your privacy" sub="No telemetry, ever. Pages talk to their own sites; Lens Browser itself sends only what Privacy lists." words="telemetry" />
      </Group>
    </Pane>
  );
}
