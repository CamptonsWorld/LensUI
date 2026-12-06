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
  blockingStatus, blockingUpdate, browserAbout, clearData, defaultBrowserStatus, faviconsClear, linkRuleAdd, linkRuleRemove, makeDefaultBrowser, pickFolder, pref, sentRequests, settingsReset,
  PERMISSION_KINDS, type BlockingStatus, type BrowserAccount, type BrowserSettings, type BrowserView, type ClearKinds, type DefaultBrowserStatus, type LinkRule, type PermissionKind, type SentRequest, type SitePermissions,
} from "../api";
import { Toggle } from "../AiPanel";
import { oops, quiet } from "../oops";
import { SitePermissionsList } from "../SitePermissions";
import { cleanValue, ruleLine, RULE_KINDS } from "../linkRules";
import { SENDS } from "../setupFlow";
import { openSettingsAt } from "../../update/useLensUpdate";
import { hslHex } from "../CustomisePanel";
import { SettingsNav } from "./SettingsNav";
import { MAX_CSV_BYTES, SOURCE_LABEL, summarisePasswordsCsv, type CsvSummary } from "./passwordsCsv";
import {
  ARCHIVE_AFTER, AWAKE_AT_MOST, CLEAR_RANGES, ENGINES, EXTRAS, PANES, PERMISSION_LABELS, SLEEP_AFTER, STARTUP, TRACKING, ZOOMS,
  cleanExt, customEngine, daysLabel, matches, minutesLabel, rangeStart, startupUrl, type Extra, type PaneId, type Patch,
} from "./panes";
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

function Pick<T extends string | number>({ value, options, label, onChange }: { value: T; options: [T, string][]; label: string; onChange(v: T): void }) {
  return (
    <select className="lens-pill-input is-small" aria-label={label} value={String(value)} onChange={(e) => onChange((typeof value === "number" ? Number(e.target.value) : e.target.value) as T)}>
      {options.map(([v, l]) => <option key={String(v)} value={String(v)}>{l}</option>)}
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
        <PasswordsImport />
      </>
    ),
    search: <SearchPane s={s} save={p.save} />,
    privacy: <PrivacyPane {...p} />,
    sites: <SitesPane {...p} />,
    passwords: <PasswordsPane s={s} save={p.save} onPane={p.onPane} />,
    downloads: <DownloadsPane {...p} />,
    startup: <StartupPane {...p} />,
    tabs: <TabsPane {...p} />,
    access: <AccessPane s={s} save={p.save} />,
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

// ---- Import: passwords from a file -------------------------------------------------------------

/**
 * Passwords from Chrome, Edge, Firefox or Safari, through the file each of them can save. Wave 1
 * checks the file here and keeps nothing; wave 2 seals them into this space (docs/plans/browser-settings.md).
 * Never shows or logs a password, a user name or a note: only counts leave summarisePasswordsCsv.
 */
export function PasswordsImport({ seed }: { seed?: CsvSummary }) {
  const file = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<CsvSummary | null>(seed ?? null);
  const [reading, setReading] = useState(false);
  const check = (f: File | undefined) => {
    if (!f) return;
    if (f.size > MAX_CSV_BYTES) return setResult({ ok: false, reason: "That file is too big to be a passwords file." });
    setReading(true);
    f.text()
      .then((text) => setResult(summarisePasswordsCsv(text)))
      .catch(() => setResult({ ok: false, reason: "Lens couldn't open that file." }))
      .finally(() => {
        setReading(false);
        if (file.current) file.current.value = "";
      });
  };
  return (
    <section className="lbs-pane" aria-labelledby="lbs-h-pw-import">
      <h2 id="lbs-h-pw-import" className="lbs-pane-title is-sub">Passwords</h2>
      <Group>
        <Row label="Passwords from another browser" sub="Chrome, Edge and Firefox can save your passwords as a file. Pick that file and Lens checks what's in it, right here on this PC." words="passwords csv export chrome edge firefox safari import" stack>
          <ol className="lbs-steps">
            <li><b>Chrome or Edge:</b> Settings › Passwords (in Edge, Passwords under Profiles) › Export passwords.</li>
            <li><b>Firefox:</b> Passwords › the ⋯ menu › Export passwords.</li>
            <li>Then pick the file here.</li>
          </ol>
          <div className="lbs-inline">
            <Btn primary disabled={reading} onClick={() => file.current?.click()}>{reading ? "Checking…" : "Pick the passwords file"}</Btn>
            <input ref={file} type="file" accept=".csv,text/csv" hidden aria-hidden tabIndex={-1} onChange={(e) => check(e.target.files?.[0])} />
          </div>
          {result ? (
            result.ok ? (
              <p className="lbs-note" role="status">
                <b>{result.count === 1 ? "1 password" : `${result.count.toLocaleString()} passwords`} for {result.sites === 1 ? "1 site" : `${result.sites.toLocaleString()} sites`}</b>, from {SOURCE_LABEL[result.source]}
                {result.skipped ? `, and ${result.skipped} ${result.skipped === 1 ? "row" : "rows"} without a web address` : ""}. Lens hasn't kept them: saving them into this space comes in the next update. Delete the file once you're done, as anyone who opens it can read your passwords.
              </p>
            ) : (
              <p className="lbs-note is-warn" role="status">{result.reason}</p>
            )
          ) : null}
        </Row>
      </Group>
    </section>
  );
}

// ---- Search ------------------------------------------------------------------------------------

function SearchPane({ s, save }: { s: BrowserSettings; save(p: Patch): void }) {
  const known = ENGINES.some(([u]) => u === s.searchUrl);
  const [own, setOwn] = useState(known ? "" : s.searchUrl.replace(/\{q\}/g, "%s"));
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
  const any = CLEAR_ITEMS.some((i) => kinds[i.key]);
  const run = () => {
    if (!p.live) return p.onDone();
    setBusy(true);
    void clearData(kinds, rangeStart(range))
      .then(() => { p.flash("Cleared."); p.onDone(); })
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
      <span className="lbs-row-sub">Cookies, cache, passwords and form entries clear in every space that has a tab open.</span>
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

function PasswordsPane({ s, save, onPane }: { s: BrowserSettings; save(p: Patch): void; onPane(p: PaneId): void }) {
  return (
    <Pane id="passwords">
      <Group>
        <Row label="Offer to save passwords" sub="Saved in this space only, on this PC." words="password manager">
          <Toggle label="Offer to save passwords" on={pref(s, "savePasswords")} onChange={(on) => save({ savePasswords: on })} />
        </Row>
        <Row label="Fill in forms" sub="Addresses, names and phone numbers you typed before." words="autofill addresses">
          <Toggle label="Fill in forms" on={pref(s, "autofill")} onChange={(on) => save({ autofill: on })} />
        </Row>
        <Row label="Passwords from another browser" sub="Check a passwords file from Chrome, Edge or Firefox in Import." words="import csv chrome edge firefox export">
          <Btn onClick={() => onPane("import")}>Open Import</Btn>
        </Row>
        <Row label="Remove saved passwords" sub="In Privacy, under Clear browsing data." words="delete">
          <Btn onClick={() => onPane("privacy")}>Open Privacy</Btn>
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
  return (
    <Pane id="tabs">
      <Group title="Memory">
        <Row label="Tabs sleep after" sub="A sleeping tab keeps its place and frees its memory. Tabs playing sound stay awake." words="sleeping memory saver">
          <Pick label="Tabs sleep after" value={s.sleepAfterMin} options={SLEEP_AFTER.map((m) => [m, minutesLabel(m)] as [number, string])} onChange={(v) => p.save({ sleepAfterMin: v })} />
        </Row>
        <Row label="Tabs awake at most" sub="The ones you used longest ago sleep first." words="memory limit">
          <Pick label="Tabs awake at most" value={s.maxLiveTabs} options={AWAKE_AT_MOST.map((n) => [n, String(n)] as [number, string])} onChange={(v) => p.save({ maxLiveTabs: v })} />
        </Row>
        <Row label="Archive tabs not opened for" sub="Archived tabs leave the sidebar and wait in History. Pinned tabs stay." words="archive auto close">
          <Pick label="Archive tabs not opened for" value={s.archiveAfterDays ?? 14} options={ARCHIVE_AFTER.map((d) => [d, daysLabel(d)] as [number, string])} onChange={(v) => p.save({ archiveAfterDays: v })} />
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
  const zoom = ZOOMS.includes(s.defaultZoom) ? s.defaultZoom : 1;
  return (
    <Pane id="access">
      <Group title="Reading">
        <Row label="Page zoom" sub="How big pages open. Sites you zoom yourself keep their own size." words="text size font bigger">
          <Pick label="Page zoom" value={zoom} options={ZOOMS.map((z) => [z, `${Math.round(z * 100)} %`] as [number, string])} onChange={(v) => save({ defaultZoom: v })} />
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
        <Row label="Put browser settings back" sub="Every setting returns to how Lens Browser came. Your tabs, spaces, bookmarks, history and rules stay." words="restore defaults factory">
          {sure ? (
            <div className="lbs-inline">
              <span className="lbs-row-sub">Put every browser setting back?</span>
              <Btn primary onClick={() => { setSure(false); if (p.live) void settingsReset().then(p.onView).then(() => p.flash("Browser settings are back to how they came.")).catch((e) => p.flash(String(e))); }}>Reset settings</Btn>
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
