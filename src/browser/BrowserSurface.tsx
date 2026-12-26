import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  ArrowLeft, ArrowRight, Bookmark as BookmarkIcon, BookOpen, Captions, ChevronDown, ChevronUp, Download, ExternalLink, Fingerprint, History as HistoryIcon, Lock,
  Minus, NotebookPen, PanelLeft, PanelRight, KeyRound, PictureInPicture2, Plus, RotateCw, Search, Settings, SlidersHorizontal, Sparkles, Star, X,
} from "lucide-react";
import { glideIn, useLingering, type Pose } from "../ui/motion";
import { glideLayout, layoutChanged } from "./layoutGlide";
import { SEARCH_ENGINES } from "./setupFlow";
import { useLensState } from "../hooks/useLensState";
import { useScopedAccent } from "../themes/useScopedAccent";
import { browserAccentLook } from "./accentLook";
import { browserPalette } from "./palette";
import { themeAccentInput } from "../themes/accentTokens";
import { shelfAdd } from "../shelf/contract";
import { isPageMenuEvent, runPageMenu } from "./pageMenu";
import { applyDither } from "../style/dither";
import "../style/dither.css";
import {
  archived as listArchived, bookmarkToggle, browserState, DEFAULT_APPEARANCE, DEFAULT_BROWSER_AI, DEFAULT_SIDEBAR, SIDEBAR_WIDTH, EVT_BROWSER_DOWNLOADS, EVT_BROWSER_STATE, EVT_BROWSER_TAB, folderAdd, printPage,
  folderToggle, glance, historyNav, historySearch, navigate, notesGet, notesSet, openBackground, pageEvents, pageRead, pageStill, passwordsFill, passwordsFor, passwordsImport, passwordsRemoveFile, passwordsRemove, pip, reopenClosed, setOverlay,
  browserAccount, pref, settingsPatch, setViewport, type BrowserAccount, setZoom, spaceAdd, spaceLock, spaceSet, spaceSwitch, spaceUnlockForever, tabActivate, tabClose, tabDuplicate, tabMove, tabMute, tabPin, tabSleep, folderRemove, tidy, unarchive,
  type Appearance, type ArchivedTab, type BrowserAi, type BrowserView, type Download as Dl, type HistoryEntry, type ImportSource, type MenuEvent, type TabChange,
  EVT_BROWSER_INSECURE, insecureAnswer, insecureWaiting, type InsecureOffer,
  EVT_BROWSER_PERMISSION, EVT_BROWSER_PERMISSION_DONE, EVT_BROWSER_KEY, permissionAnswer, permissionForget, permissionsList, permissionsWaiting,
  type PermissionAnswer, type PermissionAsk, type PermissionKind, type SitePermissions,
  split as splitCmd, shield as shieldCmd, shieldAllow, type Shield, importRun, learnSend, type BrowserSettings,
  bookmarkRemove, folderReopen, readAloudPage, tabRename, tabReload, tabsBookmark, tabsSaveFolder, tabsToSpace, tabVolume,
} from "./api";
import { ShieldButton, SplitDivider, SplitDropZone, SplitPill } from "./SplitView";
import { FindBar, useFinder } from "./FindBar";
import { openAddressMenu, pasteAndGoKey } from "./addressMenu";
import { QrPopover } from "./QrPopover";
import { glanceKey } from "./glanceKeys";
import { clampRatio, members, pairFor, pairOnRow, placeAfter, splitOf, splitTiles, SPLIT_MAX_TABS, type Rect } from "./split";
import { TabStrip } from "./TabStrip";
import { BrowserSetup, type SetupSeed } from "./BrowserSetup";
import { cssVars, geometry, validStyle } from "./tabModes";
import { addressInPane, bookmarksBarOn, frameBox, frameVars, layoutOf, paneWidth, pinsWhere } from "./layout";
import { BookmarksBar } from "./BookmarksBar";
import { newTabOf } from "./newTabPrefs";
import { lookClasses, lookOf } from "./look";
import { youOf } from "./you";
import { GRACE_MS, LAUNCH_W, launcherAt, launcherItems, LENS_LAUNCH_APPS, nearLauncher, NewLauncher, type LaunchItem } from "./NewLauncher";
import { GOOGLE_RECENT, googlePrefs, googleRecents, googleTiles, RECENT_QUERIES, type GoogleFile } from "./googleApps";
import { coreApp, iconUrl as coreIconUrl } from "../coreapps/registry";
import { PaneGrip } from "../ui/PaneGrip";
import { BesideGoneBar, QUIET_ASKS, QuietPageBar } from "./PageStateBars";
import { askFor, InsecureBar, lateFor, PermissionBar, PermissionTimedOut, SiteStrip } from "./SitePermissions";
import { AgentPanel, type AgentSeed, type QuickAsk } from "./AgentPanel";
import { AiPanel } from "./AiPanel";
import { Key } from "./ApprovalCard";
import { BookmarksPanel } from "./BookmarksPanel";
import { CustomisePanel } from "./CustomisePanel";
import { ImportPanel, type ImportSeed } from "./ImportPanel";
import { DownloadsPanel, HistoryPanel } from "./Lists";
import { breadcrumb, classifyAddress, dropIndex, hostOf, openTabFor, shownView, tabLabel, withTab } from "./model";
import { NewTabLook } from "./NewTabLook";
import { cycleTab, goesToNewTab, IDLE_NAV, navFromStatus, statusEvery, tabAt, zoomStep, type NavState, type PageStatus } from "./nav";
import { CommandPalette, performOutcome, ShortcutsList, TabCycler } from "./CommandPalette";
import { commandCtx } from "./commands";
import { cyclePick, cycleStart, cycleStep, reconcile, recentTabs, touch, type Cycle } from "./tabOrder";
import { SearchBox, SuggestList, useOmnibox } from "./SearchBox";
import { ErrorPage, ReaderPage, StartPage, type ReaderSeed } from "./Pages";
import { Avatar, Sidebar, spaceLabel, type ChatRef } from "./Sidebar";
import { applyProposal, propose, summarisePrompt, sidebarPrefs, type TabActionKind, type TabProposal } from "./tabAi";
import { TranscriptPanel, type TranscriptSeed } from "./TranscriptPanel";
import { addProject, fileChat, loadChats, loadProjects, newChatId, newProjectId, removeProject, saveChats, saveProjects, upsertChat, type ChatProject, type StoredChat } from "./chats";
import { addFiles, loadFiles, removeFile, saveFiles, type ChatFile } from "./chatFiles";
import { EMPTY_LENS_TABS, STORE_TAB, closeLensTab, focus as focusLensTab, frontOf, inSpace, leave as leaveLensTab, lensKey, lensTabTitle, loadLensTabs, openLensTab, prune as pruneLensTabs, retarget, saveLensTabs, type LensTabsState } from "./lensTabModel";
import { LensPaneTabs, LensStripTabs, LensTabMark } from "./LensTabs";
import { ChatPage, useBrain } from "./ChatPage";
import { chatEngine, type PlanStatus } from "./brain";
import { mentionsPage } from "./ask/converse";
import { BrowserBoot } from "./BrowserBoot";
import { cssColorToHex, toneOfHex } from "./boot";
import "./Browser.css";
import "./frameLook.css";
import "./bolder.css";
import "./layout.css";
import "./layoutGlide.css";
import { HoverTips } from "./HoverTips";
import { DocView } from "./DocView";
import { SiteStudio } from "./SiteStudio";
import { dateMentions, docTitle, loadDocs, newDoc, removeDoc, saveDocs, talkCopies, talkUrl, upsertDoc, type CreateKind, type Doc, type Mention, type TalkId } from "./workspace";
import { askClaudeApp, writeWithLens } from "./docAi";
import "./workspace.css";
import { NEW_FOLDER, TabMenu, type MenuAction, type MenuTarget } from "./TabMenu";
import { inSpaceOrder, isMulti, NO_SELECTION, pruneSelection, rangeTo, toggleTab, type TabSelection } from "./tabSelect";
import { clampVolume, dueReloads, savedFolderName, savedIn, setReloadEvery, spaceTabIds, splitPartners, tabsBelow, type ReloadTimers } from "./tabTools";
import { ReadAloudBar, useReadAloud } from "./ReadAloudBar";
import { readerSource, textSource, type ReadSource, type ReadState, type VoiceLike } from "./readAloud";
import "./tabTools.css";
import { dragToMove } from "./dragToMove";
import { isStoreSection, type StoreSectionId } from "../store/sections";
import { STORE_EVENT, takePendingStore } from "../shell/openStore";
import { StoreBoundary } from "./StoreBoundary";
import { SettingsPage } from "./settings/SettingsPage";
import { diffSettings, frameSettings, layPatch, overlayView } from "./settingsSave";
import { paneFor, type PaneId } from "./settings/panes";
import { oops, quiet } from "./oops";
import { loadedNotes, NO_DRAFT, savedNotes, typedNotes, unsavedNotes } from "./pageNotes";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { toastBus } from "../ui/toastBus";
import { openSettingsAt } from "../update/useLensUpdate";
import { magicCapture, reportPaint } from "./api";
import { askSummary, gateFor, isMagicEvent, planFor, type MagicEvent, type MagicPlan } from "./magicSnip";
import { isSiteAction, runSiteAction } from "./siteActions";
import { isLearnEvent, runLearnEvent, type LearnDeps } from "./learn";
import { askText } from "../ai/askText";
// Language learning's prompt and reply format, shared with the page script (attaches LensLearn).
import "../../src-tauri/src/browser/learn_logic.js";
import { safetyCheck } from "../agentsafe/contract";
import { snipAnalyze, snipExport } from "../snip/api";
import { ApprovalCard, requestForProposal, type ApprovalRequest } from "../approval";
import { WindowButtons } from "./WindowButtons";
import { buttonsHost, frameOf } from "./windowFrame";

// The store loads only when someone opens it, so the browser frame stays light.
const LensAppsLazy = React.lazy(() => import("../apps/LensApps").then((m) => ({ default: m.LensApps })));
// A Lens app opened as a tab from the Lens apps grid (src/coreapps/CoreAppSurface.tsx CoreAppInTab).
const CoreAppInTabLazy = React.lazy(() => import("../coreapps/CoreAppSurface").then((m) => ({ default: m.CoreAppInTab })));

type Panel = "ask" | "transcript" | "downloads" | "history" | "bookmarks" | "notes" | "customise" | "import" | "ai" | "signins" | null;

export interface BrowserInitial {
  view: BrowserView;
  /** Hears each settings change made in this frame (the website's demo keeps the visitor's look between its steps). */
  onSettings?: (settings: BrowserSettings) => void;
  panel?: Panel;
  agent?: AgentSeed;
  transcript?: TranscriptSeed;
  importSeed?: ImportSeed;
  aiStatus?: Parameters<typeof AiPanel>[0]["status"];
  chats?: ChatRef[];
  /** Parity, Lens home: open on Lens chat in the middle (the chat with this id is the open one). */
  chatView?: string;
  /** Parity: chat projects, Files and the first-time intro on the chat page. */
  chatProjects?: ChatProject[];
  chatFiles?: ChatFile[];
  chatIntro?: boolean;
  /** Parity: Claude Code's state for Claude on your plan (Lens chat's setup). */
  chatPlan?: PlanStatus | null;
  /** Setup's demo: take new views from the state event while it runs (the choices beside it). */
  follow?: boolean;
  /** Parity only: draws a stand-in page where the real tab webview would sit. */
  mockPage?: React.ReactNode;
  now?: number;
  address?: string;
  suggestions?: HistoryEntry[];
  find?: string;
  findTotal?: number;
  /** Parity: which match is current (1-based). */
  findIndex?: number;
  /** Parity: the QR code popover, open on this page. */
  qr?: { url: string; title: string };
  glanceSummary?: string;
  /** Parity: user names saved for this site (the key button and its list). */
  signins?: string[];
  /** Parity: toolbar state (back/forward, loading, a load error) the live app reads from the page. */
  nav?: Partial<NavState>;
  /** Parity: Appearance opens with More options showing (true) or folded (false). */
  lookMore?: boolean;
  /** Parity: the new tab's Customise sheet starts open. */
  lookOpen?: boolean;
  /** Parity: show the new-tab page. */
  /** A fixed new-tab note (parity screenshots). */
  noteSeed?: string;
  /** Parity: the weather the new tab's clock shows. */
  weatherSeed?: import("./NewTabWidgets").TabWeather | null;
  start?: boolean;
  /** Parity: a permission request that timed out unanswered. */
  late?: PermissionAsk[];
  /** Parity: sites with no secure connection, waiting on the bar. */
  insecure?: InsecureOffer[];
  /** Parity: the reader view, open on this text. */
  reader?: ReaderSeed;
  /** Parity: history for the start page and the History panel. */
  history?: HistoryEntry[];
  /** Parity: which suggestion row is highlighted. */
  selected?: number;
  /** Parity: show the address bar's inline completion for `address`. */
  inline?: boolean;
  /** Parity: suggestions from the search engine. */
  engine?: string[];
  /** Parity: text typed in the new-tab search (its list opens). */
  startQuery?: string;
  /** Parity: site permission requests waiting, and remembered answers. */
  asks?: PermissionAsk[];
  perms?: SitePermissions;
  /** Parity: a Lens plan waiting in the sidebar. */
  proposal?: TabProposal;
  /** Parity: a tab being dragged over the page (split view drop zones). */
  dragTab?: string;
  /** Parity: the address bar's ads-and-trackers shield. */
  shield?: Shield;
  /** Parity: the stand-in page for the right side of a split. */
  mockPageRight?: React.ReactNode;
  /** Parity: the first-open setup, on this step. */
  setup?: SetupSeed;
  /** Parity: the settings page, open on this pane (with this search typed). */
  settingsPane?: PaneId;
  settingsQuery?: string;
  /** Parity: what Settings › About shows. */
  about?: { version: string; engine?: string | null };
  /** Parity: the profile row's account. */
  account?: BrowserAccount;
  /** Parity: Lens docs, the one open in the middle, and the foot's "+" flyout open. */
  docs?: Doc[];
  docOpen?: string;
  /** Parity: Site studio open as the front tab. */
  studio?: boolean;
  makeOpen?: boolean;
  /** Parity: the command palette, open with this typed (docs/plans/command-palette.md). */
  palette?: string;
  /** Parity: the keyboard shortcuts list. */
  shortcuts?: boolean;
  /** Parity: the Ctrl+Tab cycler, on this row; `recent` is the last-used order. */
  cycler?: number;
  recent?: string[];
  /** Parity: tabs already picked (Ctrl+click), and a tab menu open at a spot (on a ▸ row's choices). */
  picked?: string[];
  menu?: { tab: string; at: { x: number; y: number }; open?: MenuAction };
  /** Parity: Read aloud already playing (with these voices), lighting this sentence in the reader view. */
  readAloud?: Partial<ReadState>;
  voices?: VoiceLike[];
}

/** Parity: where a split's stand-in page sits (the live app places native webviews instead). */
const mockAt = (r: Rect): React.CSSProperties => ({ left: r.x, width: r.w, top: r.y, height: r.h, bottom: "auto" });

/** `https://host[:port]` of a web page, or "" (mirrors `permissions::origin_of`). */
function originOf(url: string): string {
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.origin : "";
  } catch {
    return "";
  }
}

function forgetLocal(p: SitePermissions, origin: string, kind: PermissionKind | null): SitePermissions {
  const next = { ...p };
  if (!kind) delete next[origin];
  else {
    const m = { ...(next[origin] ?? {}) };
    delete m[kind];
    if (Object.keys(m).length) next[origin] = m;
    else delete next[origin];
  }
  return next;
}

/** Shortcuts the frame handles itself (the page agent forwards the same set while a page has focus). */
const nothing = () => {};
const FRAME_KEYS = new Set([
  "ctrl+l", "ctrl+t", "ctrl+w", "ctrl+f", "ctrl+j", "ctrl+shift+t", "ctrl+d", "ctrl+shift+k", "ctrl+shift+a", "ctrl+tab", "ctrl+shift+tab", "ctrl+h", "ctrl+r",
  "ctrl+shift+s", "ctrl+shift+x", "ctrl+shift+l", "ctrl+shift+u", "ctrl+shift+r", "ctrl+pageup", "ctrl+pagedown", "ctrl+shift+delete", "ctrl+k", "ctrl+e", "ctrl+/",
  "ctrl+g", "ctrl+shift+g", "ctrl+p", "ctrl+n", "ctrl+shift+w", "ctrl+shift+o", "ctrl+shift+i", "ctrl+shift+j", "ctrl+shift+c",
  "ctrl+=", "ctrl++", "ctrl+shift++", "ctrl+shift+=", "ctrl+-", "ctrl+shift+_", "ctrl+0", "ctrl+1", "ctrl+2", "ctrl+3", "ctrl+4", "ctrl+5", "ctrl+6", "ctrl+7", "ctrl+8", "ctrl+9",
]);

/** Glides an element in when `on` turns true (suggestions, the find bar). */
function useEnter<T extends HTMLElement>(on: boolean, from: Pose = { y: -4, opacity: 0 }) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    if (on) glideIn(ref.current, from, { duration: "pop" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on]);
  return ref;
}

const QUICK: Record<string, string> = {
  ask: "Answer my question about this",
  summarise: "Summarise this: a TL;DR line, then key points",
  explain: "Explain this simply, with one example",
  translate: `Translate this into ${navigator.language || "English"}`,
  rewrite: "Rewrite this to be clearer and shorter",
  extract: "Extract the tables, links, dates and to-dos as Markdown lists",
};

type PanelDef = [Exclude<Panel, null>, string, React.ComponentType<{ size?: number }>];
const PAGE_PANELS: PanelDef[] = [
  ["transcript", "Transcript", Captions],
  ["bookmarks", "Bookmarks", BookmarkIcon],
  ["notes", "Notes", NotebookPen],
  ["history", "History", HistoryIcon],
  ["downloads", "Downloads", Download],
];

const TYPEFACES: Record<Appearance["typeface"], string> = {
  lens: "",
  system: '"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif',
  mono: 'ui-monospace, "Cascadia Mono", Consolas, monospace',
  serif: '"Iowan Old Style", "Palatino Linotype", Georgia, serif',
};

/** The frame window, or null in the parity harness (no Tauri there). */
function frameWindow() {
  try {
    return getCurrentWindow();
  } catch {
    return null;
  }
}

/** The new tab's search box names the engine it searches with, when it's one Lens knows. */
function newTabPlaceholder(searchUrl: string | undefined): string | undefined {
  const e = SEARCH_ENGINES.find((x) => x.url === searchUrl);
  return e ? `Search ${e.name} or enter an address` : undefined;
}

export function BrowserSurface({ initial }: { initial?: BrowserInitial }) {
  const { config } = useLensState();
  const [wholeView, setViewState] = useState<BrowserView | null>(initial?.view ?? null);
  // Without what is in a locked space (model.ts).
  const view = useMemo(() => wholeView && shownView(wholeView), [wholeView]);
  // News from the browser (a tab's title, a page's zoom) is shown with this window's settings
  // changes that aren't confirmed yet kept on top, so a layout just picked never flicks back to
  // the old one while its save is on the way (settingsSave.ts).
  const setView = useCallback((next: BrowserView | null | ((old: BrowserView | null) => BrowserView | null)) => {
    setViewState(typeof next === "function" ? (old) => overlayView(frameSettings, next(old)) : overlayView(frameSettings, next));
  }, []);
  // Make it yours, Import and AI are Settings sections now (settingsAt below), never a panel.
  const [panel, setPanel] = useState<Panel>(
    !initial ? null : initial.panel === undefined ? "ask" : initial.panel === "customise" || initial.panel === "import" || initial.panel === "ai" ? null : initial.panel,
  );
  const [sideOpen, setSideOpen] = useState(true);
  const [proposal, setProposal] = useState<TabProposal | null>(initial?.proposal ?? null);
  const [findSignal, setFindSignal] = useState(0);
  const [address, setAddress] = useState(initial?.address ?? "");
  const [editing, setEditing] = useState(!!initial?.address);
  // A new tab puts the caret in the address bar without its dropdown; the first key you type
  // opens it (2026-12-10, Campton: "Don't auto-open address bar on new tab ... but do allow
  // instant typing up there, then when begin typing, the dropdown occurs"). A click opens it too.
  const [addrQuiet, setAddrQuiet] = useState(false);
  useEffect(() => { if (!editing || address) setAddrQuiet(false); }, [editing, address]);
  // Find in page (FindBar.tsx; docs/plans/find-and-share.md).
  const finder = useFinder({ live: !initial, seed: initial?.find !== undefined ? { text: initial.find, total: initial.findTotal, index: initial.findIndex } : undefined, onError: oops("search the page") });
  const find = finder.query;
  // "QR code for this page" (QrPopover.tsx): the page hides under it, a still of it stands in.
  const [qr, setQr] = useState<{ url: string; title: string } | null>(initial?.qr ?? null);
  const [qrStill, setQrStill] = useState<string | null>(null);
  // The address box's right-click menu (addressMenu.ts) is drawn below the bar, over the page.
  const [addrMenu, setAddrMenu] = useState(false);
  const addrMenuRef = useRef(false);
  const [quick, setQuick] = useState<QuickAsk | null>(null);
  // "Needs your OK", per open chat (a chat keeps running while another one, or a page, is in front).
  const [awaitingBy, setAwaitingBy] = useState<Record<string, number>>({});
  const awaiting = Object.values(awaitingBy).reduce((n, x) => n + x, 0) || (initial?.agent?.pending && !Object.keys(awaitingBy).length ? 1 : 0);
  const [toast, setToast] = useState<string | null>(null);
  // A toast's one button (site buttons: "Set up video downloads").
  const [toastAction, setToastAction] = useState<{ text: string; label: string; onClick: () => void } | null>(null);
  // Magic snip: a choice the shared safety check wants the person to OK first.
  const [magicAsk, setMagicAsk] = useState<{ request: ApprovalRequest; run: () => Promise<void> } | null>(null);
  const [downloads, setDownloads] = useState<Dl[]>(initial?.view.downloads ?? []);
  // The Lens Store in the page area, its sections in the left pane (null: your tabs and the page).
  const [store, setStore] = useState<StoreSectionId | null>(null);
  const [dlSeen, setDlSeen] = useState<number>(() => {
    try {
      return Number(localStorage.getItem("lb.downloadsSeen")) || Date.now();
    } catch {
      return Date.now();
    }
  });
  // Settings › Downloads › Show downloads when one starts: the ids already listed, to spot a new one.
  const dlKnown = useRef<Set<number>>(new Set());
  useEffect(() => {
    dlKnown.current = new Set(downloads.map((d) => d.id));
  }, [downloads]);
  const openOnDownload = useRef(true);
  // Who you are on this PC (the Windows account's name and picture), for the profile page.
  const [account, setAccount] = useState<BrowserAccount | null>(initial?.account ?? null);
  // Settings, full screen: the left pane lists its sections, the page area shows this one (null: closed).
  const [settingsAt, setSettingsAt] = useState<PaneId | null>(
    initial?.settingsPane ?? (initial?.panel === "customise" || initial?.panel === "import" || initial?.panel === "ai" ? paneFor(initial.panel) : null),
  );
  const [recent, setRecent] = useState<HistoryEntry[]>(initial?.history ?? []);
  const [nav, setNav] = useState<NavState>({ ...IDLE_NAV, ...(initial?.nav ?? {}) });
  const [startOpen, setStartOpen] = useState(!!initial?.start);
  const [arch, setArch] = useState<ArchivedTab[]>([]);
  // The page hasn't answered for a while: said in a bar, never over the page.
  const [quietTab, setQuietTab] = useState<{ id: string; said: boolean } | null>(null);
  // Reader view: the active page's own text, set by Lens (local; nothing is loaded).
  const [reader, setReader] = useState<ReaderSeed | null>(initial?.reader ?? null);
  // Site permissions: requests waiting for an answer, remembered answers, and the site strip.
  const [asks, setAsks] = useState<PermissionAsk[]>(initial?.asks ?? []);
  const [perms, setPerms] = useState<SitePermissions>(initial?.perms ?? {});
  // The collapsed pane's hover preview (see peekSoon below).
  const [peek, setPeek] = useState(false);
  const [peekStill, setPeekStill] = useState<string | null>(null);
  // The floating pane slides back out the way it came when the pointer leaves (2026-12-06, Campton:
  // slide hide, never snap away). It stays mounted while that runs.
  const [peekLeaving, setPeekLeaving] = useState(false);
  // The address bar's drop-down hides the live page (a native view above the frame), so a still of
  // the page stands in behind it. undefined: not ready yet (the drop-down waits, at most 160 ms).
  const [addrStill, setAddrStill] = useState<string | null | undefined>(undefined);
  // Saved sign-ins for the open page's site (user names only), read while it shows a password box.
  const [signins, setSignins] = useState<string[]>(initial?.signins ?? []);
  // Forgetting a sign-in takes two presses: the × asks, "Forget" does it.
  const [forget, setForget] = useState<string | null>(null);
  const [siteOpen, setSiteOpen] = useState(!!initial?.perms && !initial?.asks?.length);
  const [notes, setNotes] = useState("");
  const [glanceSummary, setGlanceSummary] = useState<string | null>(initial?.glanceSummary ?? null);
  // The command palette (Ctrl+K, Ctrl+E), the shortcuts list (Ctrl+/) and the Ctrl+Tab cycler
  // (CommandPalette.tsx). The page hides under them, so a still of it stands in.
  const [palette, setPalette] = useState(initial?.palette !== undefined);
  const [keysOpen, setKeysOpen] = useState(!!initial?.shortcuts);
  const [overStill, setOverStill] = useState<string | null>(null);
  // Tab ids, last used first (tabOrder.ts); a Ctrl+Tab run while Ctrl is held.
  const recentRef = useRef<string[]>(initial?.recent ?? []);
  const [cyc, setCyc] = useState<Cycle | null>(() => {
    if (initial?.cycler === undefined) return null;
    const st = initial.view.state;
    return { ids: recentTabs(initial.recent ?? [], st.tabs, st.activeSpace, st.activeTab).map((t) => t.id), index: initial.cycler, shown: true };
  });
  const cycRef = useRef<Cycle | null>(cyc);
  const cycTimer = useRef<number | undefined>(undefined);
  const rootRef = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const addrRef = useRef<HTMLInputElement>(null);
  // Press, hold and drag on the address moves the window; a click still edits it.
  const addrDrag = useMemo(dragToMove, []);
  const failures = useRef(0);
  const live = !initial;

  const s = view?.state;
  const tab = s?.tabs.find((t) => t.id === s.activeTab) ?? null;
  // The engine said the page has gone (host.rs engine_failed). Nothing else counts as a crash.
  const crashed = !!tab && !!view?.crashed?.includes(tab.id);
  const besideGone = s?.tabs.find((t) => t.id !== tab?.id && view?.crashed?.includes(t.id));
  const onSettings = initial?.onSettings;
  const shownSettings = s?.settings;
  useEffect(() => { if (shownSettings) onSettings?.(shownSettings); }, [shownSettings]); // eslint-disable-line react-hooks/exhaustive-deps
  // Another tab, or another page in this one: the find bar closes (the old page's highlights went with it).
  const findOn = useRef(`${tab?.id}|${tab?.url}`);
  const hideFind = finder.hide;
  useEffect(() => {
    const now = `${tab?.id}|${tab?.url}`;
    if (findOn.current !== now) { findOn.current = now; hideFind(); }
  }, [tab?.id, tab?.url, hideFind]);
  const url = tab?.url ?? "";
  const urlRef = useRef(url);
  urlRef.current = url;
  // While setup is open, the theme and tabs being picked show at once (nothing is saved until Done).
  const [setupLook, setSetupLook] = useState<Appearance | null>(null);
  const appearance: Appearance = { ...DEFAULT_APPEARANCE, ...(s?.settings.appearance ?? {}), ...(setupLook ?? {}) };
  const accentVars = useScopedAccent(browserAccentLook(appearance));
  const ai: BrowserAi = { ...DEFAULT_BROWSER_AI, ...(s?.settings.ai ?? {}) };
  const aiOn = ai.enabled;
  const space = s?.spaces.find((x) => x.id === s.activeSpace);
  const locked = !!space?.locked && !(view?.unlocked ?? []).includes(space.id);

  const origin = originOf(url);
  // Split view: the active tab's pair, the tab being dragged over the page, the page's area.
  const sp = splitOf(s, tab?.id);
  const [dragTab, setDragTab] = useState<string | null>(initial?.dragTab ?? null);
  const [area, setArea] = useState<Rect>({ x: 0, y: 0, w: 0, h: 0 });
  const [ratio, setRatio] = useState<number | null>(null);
  const shownSplit = sp ? { ...sp, ratio: ratio ?? sp.ratio } : null;
  const ratioFrame = useRef(0);
  // The address bar's ads-and-trackers shield.
  const [shieldState, setShield] = useState<Shield | null>(initial?.shield ?? null);
  const ask = askFor(asks, tab?.id);
  // Requests that timed out unanswered (Lens blocked them): said once on their tab.
  const [late, setLate] = useState<PermissionAsk[]>(initial?.late ?? []);
  // "Always use secure connections" met a site without one: stay, or open it anyway.
  const [insecure, setInsecure] = useState<InsecureOffer[]>(initial?.insecure ?? []);
  const insecureOffer = ask ? undefined : insecure.find((o) => o.tab === tab?.id);
  const answerInsecure = (o: InsecureOffer, open: boolean) => {
    setInsecure((xs) => xs.filter((x) => x.tab !== o.tab));
    if (live) void insecureAnswer(o.tab, open).catch((e) => flash(String(e)));
  };
  const lateAsk = ask || insecureOffer ? undefined : lateFor(late, tab?.id);
  const answer = (a: PermissionAsk, how: PermissionAnswer) => {
    setAsks((xs) => xs.filter((x) => x.id !== a.id));
    if (how !== "once") setPerms((p) => ({ ...p, [a.origin]: { ...(p[a.origin] ?? {}), [a.kind]: how === "site" } }));
    if (live) void permissionAnswer(a.id, how).catch((e) => flash(String(e)));
  };
  const flash = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2200);
  };
  // Failures reported by any part of the browser (`oops(...)`, src/browser/oops.ts) show here.
  useEffect(() => {
    let seen = toastBus.items[toastBus.items.length - 1]?.id ?? 0;
    return toastBus.subscribe((items) => {
      const last = items[items.length - 1];
      if (!last || last.id <= seen) return;
      seen = last.id;
      setToast(last.text);
      setToastAction(last.action ? { text: last.text, ...last.action } : null);
      window.setTimeout(() => setToast((t) => (t === last.text ? null : t)), last.action ? 9000 : last.kind === "error" ? 4200 : 2200);
    });
  }, []);

  const shown: Panel = panel;
  const toastP = useLingering<string>(toast, { enter: { y: 8, opacity: 0 }, exit: { y: 8, opacity: 0 }, enterOptions: { additive: true }, exitOptions: { additive: true } });

  // The address bar's brain (SearchBox.tsx): answers, inline completion, history, tabs, sites.
  const spaceTabs = s ? s.tabs.filter((t) => t.spaceId === s.activeSpace) : [];
  const omni = useOmnibox({
    text: address,
    setText: setAddress,
    // Opens the moment the address bar is clicked, like Chrome's (2026-12-05, Campton).
    open: editing && !!s && (addrStill !== undefined || !live) && !(addrQuiet && !address),
    current: url,
    tabs: spaceTabs,
    bookmarks: s?.bookmarks ?? [],
    activeTab: s?.activeTab,
    ask: aiOn && ai.askInAddressBar,
    live,
    known: s ? pref(s.settings, "suggestions") : true,
    engineOn: !!s?.settings.searchSuggest,
    now: initial?.now,
    seedHistory: initial?.suggestions,
    seedEngine: initial?.engine,
    seedSel: initial?.selected,
    seedInline: initial?.inline,
    inputRef: addrRef,
    onPick: (r, newTab) => {
      if (r.kind !== "tab") return void go(r.value, newTab);
      setEditing(false);
      setStartOpen(false);
      setSettingsAt(null); setStore(null); void apply(tabActivate(r.value));
    },
    onGo: (text, newTab) => void go(text, newTab),
    onEscape: () => { searchNewRef.current = false; setEditing(false); if (tab) setStartOpen(false); },
    onCopied: (text) => flash(`Copied ${text}`),
  });
  const rows = omni.rows;
  const tabLive = !!tab && !!view?.live.includes(tab.id);
  // Parity scenes keep their settings in this frame (saveSettings below), so a view from the stand-in
  // core keeps the look picked here; a scene with no stand-in for a command answers nothing.
  const apply = useCallback(
    (p: Promise<BrowserView>) => p.then((v) => { if (v) setView((old) => (live || !old ? v : { ...v, state: { ...v.state, settings: old.state.settings } })); }).catch((e) => flash(String(e))),
    [live],
  );
  // A change is worked out against the copy it was made from and only that goes to the backend, so
  // a control holding an older copy (a slider's last tick, a handler kept in a ref) can't put back
  // what changed since, here or in another window (settingsSave.ts).
  const saveSettings = (patch: Partial<NonNullable<typeof s>["settings"]>) => {
    if (!s) return;
    const delta = diffSettings(s.settings, { ...s.settings, ...patch });
    if (!delta) return;
    if (live) frameSettings.queue(delta);
    const show = () => setViewState((cur) => (cur ? { ...cur, state: { ...cur.state, settings: layPatch(cur.state.settings, delta) } } : cur));
    // A new layout glides into place (layoutGlide.ts); anything else shows at once.
    const after = layPatch(s.settings, delta);
    const full = (a: unknown) => ({ ...DEFAULT_APPEARANCE, ...((a as object) ?? {}) }) as Record<string, unknown>;
    if (layoutChanged(full(s.settings.appearance), full(after.appearance)) || after.searchUrl !== s.settings.searchUrl) glideLayout(show);
    else show();
  };
  useEffect(() => {
    if (!live) return;
    return frameSettings.listen({
      saved: (v) => setView(v),
      // A save that didn't land: say so, and show what the browser really has.
      failed: (e) => { flash(String(e)); void browserState().then(setView).catch(quiet); },
    });
  }, [live]); // eslint-disable-line react-hooks/exhaustive-deps
  // ---- Tab tools (docs/plans/tab-tools.md): several tabs picked, Reload every…, Read aloud ----
  const viewRef = useRef(view);
  viewRef.current = view;
  const [picked, setPicked] = useState<TabSelection>(initial?.picked?.length ? { ids: initial.picked, anchor: initial.picked[initial.picked.length - 1] } : NO_SELECTION);
  const spaceIdsKey = s ? s.tabs.filter((t) => t.spaceId === s.activeSpace && !t.archivedMs).map((t) => t.id).join(",") : "";
  useEffect(() => setPicked((p) => pruneSelection(p, spaceIdsKey.split(","))), [spaceIdsKey]);
  const onPick = (id: string, how: "toggle" | "range", order: string[]) => setPicked((p) => (how === "toggle" ? toggleTab(p, id, s?.activeTab) : rangeTo(p, id, order, s?.activeTab)));
  const unpick = () => setPicked(NO_SELECTION);
  /** The tabs a drag moves: the whole selection when the dragged tab is in it. */
  const dragged = (id: string, before: string | null) => (s && isMulti(picked) && picked.ids.includes(id) ? inSpaceOrder(s.tabs, picked.ids).map((t) => t.id).filter((x) => x !== before) : [id]);
  /** Moves tabs one after another, each placed before `before` (or at the end), in order. */
  const moveAll = async (ids: string[], before: string | null, folder: string | null) => {
    let cur = viewRef.current?.state;
    for (const id of ids) {
      if (!cur) return;
      const d = dropIndex(cur, before, folder, id);
      try {
        const v = await tabMove(id, d.index, d.folder);
        if (v) { setView(v); cur = v.state; }
      } catch (e) {
        return flash(String(e));
      }
    }
  };
  // Reload every…: one frame timer for every tab that has one (this session only).
  const [reloadTimers, setReloadTimers] = useState<ReloadTimers>({});
  const timersRef = useRef(reloadTimers);
  timersRef.current = reloadTimers;
  const tabsRef = useRef<BrowserView["state"]["tabs"]>([]);
  tabsRef.current = wholeView?.state.tabs ?? [];
  const anyTimer = Object.keys(reloadTimers).length > 0;
  useEffect(() => {
    if (!live || !anyTimer) return;
    const id = window.setInterval(() => {
      const v = viewRef.current;
      if (!v) return;
      // Every tab counts here: a locked space's timers wait for its tabs, they don't end.
      const { reload, timers } = dueReloads(timersRef.current, tabsRef.current, v.live, Date.now());
      if (JSON.stringify(timers) !== JSON.stringify(timersRef.current)) setReloadTimers(timers);
      for (const t of reload) void tabReload(t).catch(quiet);
    }, 15_000);
    return () => window.clearInterval(id);
  }, [live, anyTimer]);
  const ra = useReadAloud(initial?.readAloud, initial?.voices);
  // Which AI the chat asks with: the browser's pick, or Lens Magic's (on your Claude plan, through
  // Claude Code, so answers always come back to the chat; brain.ts chatEngine).
  const { status: aiSt } = useBrain(ai, initial ? initial.aiStatus ?? null : undefined, false);
  const askEngine = chatEngine(aiSt, ai.engine);
  /** Read aloud: the reader view when it's open, else the page (from the selection, if any). */
  const startReading = async (tabId?: string) => {
    if (!ra.available) return flash("Read aloud isn't available on this PC");
    const root = reader ? rootRef.current?.querySelector(".lb-reader") : null;
    if (root && reader) {
      if (!ra.start(readerSource(root, { title: reader.title, lang: navigator.language }))) flash("Lens couldn't find any text to read here");
      return;
    }
    const id = tabId ?? tab?.id;
    if (!live || !id) return;
    try {
      const prep = await readAloudPage<{ blocks: string[]; start: { block: number; offset: number }; lang: string; title: string }>("readPrep", { tab: id });
      const src: ReadSource = {
        kind: "page",
        title: prep.title || tab?.title || "",
        lang: prep.lang || navigator.language,
        blocks: prep.blocks,
        start: prep.start,
        mark: (x) => void readAloudPage("readMark", { tab: id, block: x.block, start: x.start, end: x.end }).catch(quiet),
        clear: () => void readAloudPage("readClear", { tab: id }).catch(quiet),
      };
      if (!ra.start(src)) flash("Lens couldn't find any text to read on this page");
    } catch (e) {
      flash(String(e));
    }
  };
  const startReadingRef = useRef(startReading);
  startReadingRef.current = startReading;
  // Closing the reader view ends reading it.
  useEffect(() => {
    if (!reader && ra.state.kind === "reader" && live) ra.stop();
  }, [reader, ra, live]);
  // Parity: light the sentence the seed says is being read, in the reader view.
  useEffect(() => {
    if (live || !initial?.readAloud || !initial.reader) return;
    const id = window.setTimeout(() => {
      const root = rootRef.current?.querySelector(".lb-reader");
      if (!root) return;
      const src = readerSource(root, { title: initial.reader!.title, lang: "en" });
      const block = Math.min(src.blocks.length - 1, 3);
      const text = src.blocks[block] ?? "";
      const end = text.search(/[.!?](\s|$)/);
      src.mark({ block, start: 0, end: end > 0 ? end + 1 : text.length, text });
    }, 300);
    return () => window.clearTimeout(id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  openOnDownload.current = !!s && pref(s.settings, "downloadsOpenPanel");
  // Language learning acts from the page-event loop, which outlives a render: it reads these.
  const settingsRef = useRef(s?.settings);
  settingsRef.current = s?.settings;
  const saveRef = useRef(saveSettings);
  saveRef.current = saveSettings;
  const learnTab = useRef<string | null>(null);
  learnTab.current = tab?.id ?? null;
  // Make it yours, Import and AI (the start page, a menu or a shortcut) open Settings on their section.
  useEffect(() => {
    if (panel !== "customise" && panel !== "import" && panel !== "ai") return;
    setSettingsAt(paneFor(panel));
    setStore(null);
    setPanel(null);
  }, [panel]);

  // The sidebar's look, and Lens acting on tabs: every plan is shown in the sidebar first and only
  // applied from its Apply button (Summarise changes nothing, it opens the Ask panel).
  const sidePrefs = sidebarPrefs(appearance.sidebar, DEFAULT_SIDEBAR, SIDEBAR_WIDTH);
  const horizontal = appearance.tabsLayout === "horizontal";
  // Layout parts (layout.ts): the page frame and the address in the pane.
  const lay = layoutOf(appearance);
  const frame = frameBox(lay);
  const frameInset = frame?.inset ?? 0;
  const look = lookOf(appearance);
  // The pane's width while its edge is being dragged (saved to the sidebar prefs on release).
  const [liveSide, setLiveSide] = useState<number | null>(null);
  const inSettings = !!settingsAt;
  // Settings' sections sit in the left pane when it shows in full; otherwise the page lists them itself.
  // With the tab row off the pane is the only place your tabs show, so settings keep their list in
  // the page and the pane keeps your tabs (2026-12-08, Campton: "tabs disappearing when changing
  // tabs mode").
  const sideNav = sideOpen && !horizontal && sidePrefs.mode === "full" && appearance.tabRow !== false;
  // Switching to side tabs brings the pane back, so the tabs never land somewhere hidden.
  const wasHorizontal = useRef(horizontal);
  useEffect(() => {
    if (wasHorizontal.current && !horizontal) setSideOpen(true);
    wasHorizontal.current = horizontal;
  }, [horizontal]);
  const openSettings = (at: PaneId | null) => {
    setChatView(null);
    setPanel(null);
    setSiteOpen(false);
    setStore(null);
    setSettingsAt(at);
  };
  // Lists open in the left pane when it is showing in full; lists without a full left pane open as a
  // sheet in the middle. Never a pane on the right. Settings takes the left pane and the page area.
  const sideSheet = !!panel && sideOpen && !horizontal && sidePrefs.mode === "full";
  const inSheet = !!panel && !sideSheet;
  const proposeRef = useRef<(k: TabActionKind) => void>(() => {});
  proposeRef.current = (k) => {
    if (!s) return;
    if (locked) return flash("Unlock this space first");
    if (k === "summarise") {
      setProposal(null);
      if (!aiOn) return;
      setPanel("ask");
      setQuick({ prompt: summarisePrompt(s), page: false });
      return;
    }
    const plan = propose(k, s, initial?.now ?? Date.now());
    if (!plan) {
      setProposal(null);
      flash(k === "duplicates" ? "No duplicate tabs" : k === "tidy" ? "Nothing to tidy" : "No site has two loose tabs");
      return;
    }
    setProposal(plan);
  };
  const applyPlan = async (from?: TabProposal) => {
    const plan = from ?? proposal;
    if (!from) setProposal(null);
    if (!plan || !s) return;
    if (!live) return flash(`Applied: ${plan.title}`);
    let cur = s;
    const take = (v: BrowserView) => {
      cur = v.state;
      setView(v);
      return v;
    };
    try {
      await applyProposal(plan, true, {
        tidy: () => tidy().then((r) => flash(`Tidied: ${r.duplicatesClosed} duplicates closed, ${r.archived} archived`)),
        closeTab: (id) => tabClose(id).then(take),
        addFolder: async (name) => {
          const before = new Set(cur.folders.map((f) => f.id));
          const v = take(await folderAdd(cur.activeSpace, name));
          return shownView(v).state.folders.find((f) => !before.has(f.id))?.id ?? null;
        },
        moveToFolder: async (id, folderId) => {
          const d = dropIndex(cur, null, folderId, id);
          take(await tabMove(id, d.index, d.folder));
        },
      });
      if (plan.kind !== "tidy") flash(`Done: ${plan.title}`);
    } catch (e) {
      flash(String(e));
    }
    void browserState().then(setView).catch(quiet);
  };
  // A plan is for the tabs as they were: switching space drops it.
  const planSpace = useRef(s?.activeSpace);
  useEffect(() => {
    if (planSpace.current !== s?.activeSpace) setProposal(null);
    planSpace.current = s?.activeSpace;
  }, [s?.activeSpace]);

  // AI off: nothing AI-related stays open.
  useEffect(() => {
    if (!aiOn && (panel === "ask" || panel === "transcript")) setPanel(null);
  }, [aiOn, panel]);
  // One layout, no right side pane. Lens chat opens in the middle, where the page is, and anything that
  // opens Ask opens it. Bookmarks, history, downloads, notes and captions open in the left pane; settings
  // open in the middle. Chats are kept on this PC and listed under Chats in the left pane.
  const [chats, setChats] = useState<StoredChat[]>(() => (live ? loadChats() : (initial?.chats ?? []).map((c) => ({ ...c, items: [] }))));
  // Projects (folders of chats) and Files on the chat page, kept on this PC (chats.ts, chatFiles.ts).
  const [projects, setProjects] = useState<ChatProject[]>(() => (live ? loadProjects() : initial?.chatProjects ?? []));
  const [chatFiles, setChatFiles] = useState<ChatFile[]>(() => (live ? loadFiles() : initial?.chatFiles ?? []));
  useEffect(() => { if (live) saveProjects(projects); }, [projects, live]);
  useEffect(() => { if (live) saveFiles(chatFiles); }, [chatFiles, live]);
  // A new chat started in a project is filed there once it has its first message.
  const newInProject = useRef(new Map<string, string>());
  // A file picked from Files, for the chat in front's next ask.
  const [attachReq, setAttachReq] = useState<{ seq: number; name: string; text: string } | null>(null);
  // Parity: the seeded conversation is the first sample chat (or initial.chatView).
  const seedId = initial?.chatView ?? initial?.chats?.[0]?.id ?? "seed";
  // A chat with Lens is a tab like any other (lensTabModel.ts, Campton 2026-12-07): it sits in the tab row
  // and the left pane, belongs to a space, and gives way when you pick a page tab or switch space.
  const [lensTabs, setLensTabs] = useState<LensTabsState>(() => {
    if (live) return loadLensTabs();
    const first = initial?.chatView ?? (initial && (initial.panel === undefined || initial.panel === "ask") ? seedId : null);
    if (initial?.studio && initial.view) return openLensTab(EMPTY_LENS_TABS, "studio", "site", initial.view.state.activeSpace, 0);
    if (initial?.docOpen && initial.view) return openLensTab(EMPTY_LENS_TABS, "doc", initial.docOpen, initial.view.state.activeSpace, 0);
    return first && initial?.view ? openLensTab(EMPTY_LENS_TABS, "chat", first, initial.view.state.activeSpace, 0) : EMPTY_LENS_TABS;
  });
  const spaceKey = s?.activeSpace ?? "";
  const spaceRef = useRef(spaceKey);
  spaceRef.current = spaceKey;
  const frontTab = frontOf(lensTabs, spaceKey);
  // A chat tab needs AI on; a doc tab, an app tab and Site studio don't.
  const lensFront = !!frontTab && (frontTab.kind !== "chat" || aiOn);
  const chatView = frontTab?.kind === "chat" ? frontTab.ref : null;
  // The Lens tab hiding the page, for the shortcuts (combo): none while a page tab is in front.
  const lensFrontRef = useRef<string | null>(null);
  lensFrontRef.current = lensFront && frontTab ? frontTab.id : null;
  const chatViewRef = useRef(chatView);
  chatViewRef.current = chatView;
  // Opens a chat as a tab in this space (or brings its tab forward); null shows the page tab again.
  const setChatView = useCallback((id: string | null) => setLensTabs((st) => (id ? openLensTab(st, "chat", id, spaceRef.current) : leaveLensTab(st, spaceRef.current))), []);
  useEffect(() => {
    if (live) saveLensTabs(lensTabs);
  }, [lensTabs, live]);
  // Picking a page tab (by click, key, the palette or a link that opens one) puts it in front. A
  // space switch changes the open tab too, but each space keeps its own Lens tab in front. Locking or
  // unlocking picks nothing.
  const lastPage = useRef<{ space: string; tab: string | null; locked: boolean } | null>(null);
  useEffect(() => {
    const was = lastPage.current;
    const now = { space: spaceKey, tab: s?.activeTab ?? null, locked };
    lastPage.current = now;
    if (was && was.space === now.space && was.locked === now.locked && was.tab !== now.tab) setLensTabs((st) => leaveLensTab(st, now.space));
  }, [spaceKey, s?.activeTab, locked]);
  // A locked space shows its lock, not the chat or doc that was in front of it.
  useEffect(() => {
    if (locked) setLensTabs((st) => leaveLensTab(st, spaceKey));
  }, [locked, spaceKey]);
  const spaceIds = s ? s.spaces.map((x) => x.id).join(",") : "";
  const lastChat = useRef<string | null>(chatView);
  if (chatView) lastChat.current = chatView;
  // Chats mounted this session: a running task keeps going while you look at a page or another chat.
  const [mounted, setMounted] = useState<string[]>(chatView ? [chatView] : initial?.agent ? [seedId] : []);
  useEffect(() => {
    if (chatView && !mounted.includes(chatView)) setMounted((m) => [...m.filter((id) => id !== chatView).slice(-3), chatView]);
  }, [chatView, mounted]);
  const openChat = useCallback((id?: string) => setChatView(id ?? lastChat.current ?? newChatId()), [setChatView]);
  // Lens docs (docs/plans/browser-workspace.md): made from the pane's "+", kept on this PC, and opened
  // as a tab like a chat (lensTabModel.ts, Campton 2026-12-07: "have docs work this way too").
  const [docs, setDocs] = useState<Doc[]>(() => (live ? loadDocs() : initial?.docs ?? []));
  const docOpen = frontTab?.kind === "doc" ? frontTab.ref : null;
  // Opens a doc as a tab in this space (or brings its tab forward); null shows the page tab again.
  const setDocOpen = useCallback((id: string | null) => setLensTabs((st) => (id ? openLensTab(st, "doc", id, spaceRef.current) : leaveLensTab(st, spaceRef.current))), []);
  const openDocRec = docs.find((d) => d.id === docOpen) ?? null;
  const inDoc = !!openDocRec && !settingsAt && !store;
  // Site studio (SiteStudio.tsx, docs/plans/site-studio.md): one per space, opened from "+" or the palette.
  // Once opened it stays loaded while its tab is open, so its undo history waits while you look at a page.
  const inStudio = frontTab?.kind === "studio" && !settingsAt && !store;
  const studioOpen = lensTabs.tabs.some((t) => t.kind === "studio");
  const openStudio = useCallback(() => {
    setPanel(null);
    setStore(null);
    setSettingsAt(null);
    setStartOpen(false);
    setEditing(false);
    setLensTabs((st) => openLensTab(st, "studio", "site", spaceRef.current));
  }, []);
  // A Lens app open as a tab (the Lens apps grid, 2026-12-09, Campton: "all of these should work to
  // open tabs"). The Lens Store's tab shows the store in the page area, as its other ways in do.
  const appTab = frontTab?.kind === "app" && frontTab.ref !== STORE_TAB ? frontTab : null;
  const storeFront = frontTab?.kind === "app" && frontTab.ref === STORE_TAB;
  const inApp = !!appTab && !settingsAt && !store;
  const openAppTab = useCallback((ref: string) => setLensTabs((st) => openLensTab(st, "app", ref, spaceRef.current)), []);
  // The store's tab and the store view move together: its tab coming forward opens the store, the
  // store's own "Tabs" key puts the page back, and closing or leaving the tab closes the store.
  const storeSync = useRef<{ front: string | null; storeFront: boolean; open: boolean }>({ front: null, storeFront: false, open: false });
  useEffect(() => {
    const was = storeSync.current;
    const front = frontTab?.id ?? null;
    storeSync.current = { front, storeFront, open: !!store };
    if (storeFront && front !== was.front) {
      if (!store) setStore("overview");
    } else if (storeFront && was.open && !store) {
      setLensTabs((st) => leaveLensTab(st, spaceRef.current));
    } else if (was.storeFront && !storeFront && store) {
      setStore(null);
    }
  }, [frontTab?.id, storeFront, store]);
  useEffect(() => {
    if (live) saveDocs(docs);
  }, [docs, live]);
  // A deleted doc's tab goes with it.
  const docIds = docs.map((d) => d.id).join(",");
  useEffect(() => {
    if (spaceIds) setLensTabs((st) => pruneLensTabs(st, spaceIds.split(","), (kind, ref) => (kind === "doc" ? docIds.split(",").includes(ref) : kind === "app" ? ref === STORE_TAB || !!coreApp(ref) : true)));
  }, [docIds, spaceIds]);
  // The foot's "+" (filled in below, once the browser state has loaded); Ctrl+Alt+N makes a doc.
  const makeRef = useRef<(k: CreateKind) => void>(() => {});
  const showDoc = (id: string) => {
    setPanel(null);
    setStore(null);
    setSettingsAt(null);
    setStartOpen(false);
    setEditing(false);
    setDocOpen(id);
  };
  // "Add apps" and "Lens Store…" (Dashboard, Lens menu: src/shell/openStore.ts) land on the store
  // pane: a request made while this window was still loading, then live ones.
  useEffect(() => {
    if (initial) return;
    const pending = takePendingStore();
    if (pending) setStore(isStoreSection(pending) ? pending : "overview");
    const un = listen<{ section?: unknown }>(STORE_EVENT, (e) => {
      const section = e.payload?.section;
      setChatView(null);
      setPanel(null);
      setStore(isStoreSection(section) ? section : "overview");
    });
    // Unlisten fails only once the window is already gone.
    return () => void un.then((f) => f()).catch(quiet);
  }, [initial]);
  useEffect(() => {
    if (panel !== "ask") return;
    setPanel(null);
    if (aiOn) openChat();
  }, [panel, aiOn, openChat]);
  useEffect(() => {
    if (live) saveChats(chats);
  }, [chats, live]);
  const inChat = aiOn && !!chatView;
  // This space's Lens tabs, for the tab row and the left pane. While it is locked, only one opened since.
  const lensRows = inSpace(lensTabs, spaceKey)
    .filter((t) => (t.kind !== "chat" || aiOn) && (!locked || t.id === frontTab?.id))
    .map((t) => ({
      id: t.id,
      kind: t.kind,
      title: lensTabTitle(t, chats, (id) => { const d = docs.find((x) => x.id === id); return d ? docTitle(d) : undefined; }, (id) => coreApp(id)?.short),
      icon: t.kind === "app" && t.ref !== STORE_TAB ? (() => { const a = coreApp(t.ref); return a ? coreIconUrl(a) : undefined; })() : undefined,
      active: frontTab?.id === t.id,
      awaiting: (awaitingBy[t.ref] ?? 0) > 0,
    }));
  const focusLens = useCallback((id: string) => {
    setPanel(null);
    setSettingsAt(null);
    setStore(null);
    setStartOpen(false);
    setLensTabs((st) => focusLensTab(st, id));
  }, []);
  const closeLens = useCallback((id: string) => setLensTabs((st) => closeLensTab(st, id)), []);
  const appTabId = appTab?.id;
  const closeAppTab = useCallback(() => { if (appTabId) closeLens(appTabId); }, [appTabId, closeLens]);
  // The chat page's own list: picking a chat shows it in this tab.
  const pickChat = useCallback((id: string) => setLensTabs((st) => {
    const f = frontOf(st, spaceRef.current);
    return f && f.kind === "chat" ? retarget(st, f.id, id) : openLensTab(st, "chat", id, spaceRef.current);
  }), []);

  // Setup's demo (initial.follow): the choices made beside it arrive as new views, and a new layout
  // glides in the same way a change made in Settings does.
  const followRef = useRef(view);
  followRef.current = view;
  useEffect(() => {
    if (!initial?.follow) return;
    const un = listen<BrowserView>(EVT_BROWSER_STATE, (e) => {
      const show = () => setViewState(e.payload);
      const was = followRef.current?.state.settings;
      const now = e.payload.state.settings;
      // A new layout glides; a new search engine cross-fades the box that names it.
      // A view with no appearance of its own wears the defaults (so the first change glides too).
      const full = (a: unknown) => ({ ...DEFAULT_APPEARANCE, ...((a as object) ?? {}) }) as Record<string, unknown>;
      if (layoutChanged(full(was?.appearance), full(now.appearance)) || (was && was.searchUrl !== now.searchUrl)) glideLayout(show);
      else show();
    });
    return () => void un.then((f) => f()).catch(quiet);
  }, [initial?.follow]);
  useEffect(() => {
    if (!live) return;
    browserState().then(setView).catch(quiet);
    const un1 = listen<BrowserView>(EVT_BROWSER_STATE, (e) => setView(e.payload));
    const un7 = listen<TabChange>(EVT_BROWSER_TAB, (e) => setView((old) => (old ? withTab(old, e.payload) : old)));
    const un2 = listen<Dl[]>(EVT_BROWSER_DOWNLOADS, (e) => {
      const fresh = e.payload.some((d) => d.state === "downloading" && !dlKnown.current.has(d.id));
      setDownloads(e.payload);
      if (fresh && openOnDownload.current) setPanel("downloads");
    });
    permissionsWaiting().then(setAsks).catch(quiet);
    permissionsList().then(setPerms).catch(quiet);
    insecureWaiting().then(setInsecure).catch(quiet);
    const un6 = listen<InsecureOffer[]>(EVT_BROWSER_INSECURE, (e) => setInsecure(e.payload));
    browserAccount().then(setAccount).catch(quiet);
    const un3 = listen<PermissionAsk>(EVT_BROWSER_PERMISSION, (e) => setAsks((xs) => [...xs.filter((x) => x.id !== e.payload.id), e.payload]));
    const un4 = listen<{ id: number; reason?: string }>(EVT_BROWSER_PERMISSION_DONE, (e) =>
      setAsks((xs) => {
        const gone = xs.find((x) => x.id === e.payload.id);
        if (gone && e.payload.reason === "timeout") setLate((l) => [...l.filter((x) => x.tab !== gone.tab), gone].slice(-8));
        return xs.filter((x) => x.id !== e.payload.id);
      })
    );
    // Lens Magic Search while the browser is in front: the browser's own agentic side panel answers.
    const un5 = listen<{ query: string; action?: string | null }>("lens://browser/magic-search", (e) => {
      const q = e.payload?.query?.trim();
      if (!q) return;
      setPanel("ask");
      setQuick({ prompt: e.payload.action ? `${e.payload.action.replace(/_/g, " ")} this` : "Search for this and give a short, cited answer.", selection: q, page: false });
    });
    // Shortcuts pressed while a page (or a frame inside it) has focus, caught before the page
    // sees them (src-tauri/src/browser/keys.rs). "ask": the page was given the key first, so it is
    // asked in a moment whether it left it to Lens. The page agent's poll below stays as the fallback.
    const un8 = listen<{ tab: string; key: string }>(EVT_BROWSER_KEY, (e) => {
      if (e.payload.key === "ask") window.setTimeout(() => askPageRef.current(), 30);
      else comboRef.current(e.payload.key);
    });
    return () => {
      un8.then((u) => u());
      un1.then((u) => u());
      un2.then((u) => u());
      un3.then((u) => u());
      un4.then((u) => u());
      un5.then((u) => u());
      un6.then((u) => u());
      un7.then((u) => u());
    };
  }, [live]);

  // The dither texture follows the browser's own Dither and Grain settings.
  useEffect(() => {
    if (rootRef.current) applyDither(rootRef.current, { dither: appearance.dither, grain: appearance.grain });
  }, [appearance.dither, appearance.grain, appearance.scheme, view === null]);

  // Tell Lens the colour this page ended up painting, so the next window opens in it rather than
  // WebView2's white (browser/boot_paint.rs). Read after the frame has drawn with its colours.
  const paintKey = `${JSON.stringify(s?.settings.appearance ?? null)}|${JSON.stringify(setupLook ?? null)}|${JSON.stringify(config?.theme ?? null)}`;
  useEffect(() => {
    if (!view) return;
    const t = window.setTimeout(() => {
      const el = rootRef.current;
      if (!el) return;
      const page = cssColorToHex(getComputedStyle(el).backgroundColor);
      if (!page) return;
      const own = el.dataset.lbScheme;
      const tone = own === "light" || own === "dark" ? own : toneOfHex(page);
      // Background: the next change of colour reports again.
      reportPaint(page, tone).catch(quiet);
    }, 400);
    return () => window.clearTimeout(t);
  }, [paintKey, view === null]);

  // Report where the page goes; the backend moves the tab webview there.
  useLayoutEffect(() => {
    if (!live || !pageRef.current) return;
    const el = pageRef.current;
    const send = () => {
      // A framed page: the native page sits inside the frame's border and clear of its corners.
      const k = frameInset;
      const r = el.getBoundingClientRect();
      const b = { x: r.left + k, y: r.top + k, w: Math.max(1, r.width - 2 * k), h: Math.max(1, r.height - 2 * k) };
      setArea(b);
      void setViewport(b.x, b.y, b.w, b.h).catch(quiet);
    };
    const ro = new ResizeObserver(send);
    ro.observe(el);
    send();
    return () => ro.disconnect();
  }, [live, sideSheet, sideOpen, find, view?.glance, appearance.tabsLayout, appearance.tabStyle, appearance.density, glanceSummary, sidePrefs.side, sidePrefs.mode, sidePrefs.width, frameInset, lay.addressInSidebar, appearance.tabRow, appearance.tabRowAbove, lay.bookmarksBar, startOpen]);

  useLayoutEffect(() => {
    if (live || !pageRef.current) return;
    const k = frameInset;
    const r = pageRef.current.getBoundingClientRect();
    setArea({ x: r.left + k, y: r.top + k, w: Math.max(1, r.width - 2 * k), h: Math.max(1, r.height - 2 * k) });
  }, [live, sideSheet, sideOpen, frameInset, lay.addressInSidebar]);

  // The shield's count, while a page is showing.
  useEffect(() => {
    if (!live || !tab) return;
    let gone = false;
    const read = () => void shieldCmd(tab.id).then((x) => { if (!gone) setShield(x); }).catch(quiet);
    read();
    const id = window.setInterval(() => document.visibilityState === "visible" && read(), 1500);
    return () => { gone = true; window.clearInterval(id); };
  }, [live, tab?.id, tab?.url]);

  // The key button: which saved sign-ins fit this site, asked again when a password box appears.
  useEffect(() => {
    if (!live) return;
    if (!tab || !nav.hasLogin) return setSignins([]);
    let gone = false;
    void passwordsFor().then((n) => { if (!gone) setSignins(n); }).catch(() => { if (!gone) setSignins([]); });
    return () => { gone = true; };
  }, [live, tab?.id, tab?.url, nav.hasLogin]);
  const signIn = (user: string) => {
    if (!live) return;
    void passwordsFill(user)
      .then((r) => {
        if (r === "filled") flash(user ? `Filled in ${user}'s sign-in` : "Filled in the saved password");
        else if (r === "user") flash(`Filled in ${user}. Press the key again on the next step`);
        else flash("Lens couldn't find a sign-in box here. Click one, then press the key again");
      })
      .catch(oops("fill in the sign-in"));
  };

  // The page draws above the frame UI, so hide it while suggestions, the new-tab page or an
  // error page are showing.
  // The icon stack's Lens menu and plan float over the page, so the page hides while they show.
  const [stackPop, setStackPop] = useState(false);
  // A horizontal strip's folder or space list is open over the page.
  const [stripPop, setStripPop] = useState(false);
  // Rest on + (or right-click it): the list of things to start (NewLauncher.tsx), at this spot.
  // `hover`: opened by resting the pointer, so it folds away again when the pointer wanders off.
  // `anchor`: the + it came from. It folds away (never a snap) and, over the page, a still of the
  // page stands in, so nothing behind it goes dark (2026-12-07, Campton).
  // Recent Google files for the + list, read from Lens's history each time the list opens (googleApps.ts).
  const [googleFiles, setGoogleFiles] = useState<GoogleFile[]>([]);
  const [launcher, setLauncher] = useState<{ x: number; y: number; maxH: number; from: "left" | "right"; hover: boolean; anchor: { left: number; right: number; top: number; bottom: number } } | null>(null);
  const launchP = useLingering(launcher, { animateEnter: false, exit: { scaleY: 0.96, opacity: 0 } });
  const [launchStill, setLaunchStill] = useState<string | null>(null);
  // Opened by hovering: it folds away once the pointer has been off it (and off its +) for a moment.
  useEffect(() => {
    if (!launcher?.hover) return;
    let away = 0;
    const onMove = (e: PointerEvent) => {
      const box = launchP.ref.current?.getBoundingClientRect() ?? null;
      if (nearLauncher(e.clientX, e.clientY, box, launcher.anchor)) { window.clearTimeout(away); away = 0; return; }
      if (!away) away = window.setTimeout(() => setLauncher(null), GRACE_MS);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => { window.removeEventListener("pointermove", onMove); window.clearTimeout(away); };
  }, [launcher, launchP.ref]);
  // Right-click menu on a tab or folder; `cover` hides the page while the menu crosses it.
  const [ctx, setCtx] = useState<{ at: { x: number; y: number }; target: MenuTarget; cover: boolean } | null>(null);
  // The tab menu folds away on close (2026-12-06, Campton: a fold-out, never a snap). While it is
  // up over the page, a still of the page stands in for the live one, so nothing behind it dims.
  const ctxP = useLingering(ctx, { animateEnter: false, exit: { scaleY: 0.94, opacity: 0 } });
  const [ctxStill, setCtxStill] = useState<string | null>(null);
  // First open (or "Run setup again" in Settings): the setup covers the frame until Done or Skip.
  const [setupDismissed, setSetupDismissed] = useState(false);
  const setupOpen = !setupDismissed && (live ? !!view && view.state.settings.setupSeen === false : !!initial?.setup);
  const overlay = peek || launchP.mounted || !!qr || addrMenu || palette || keysOpen || !!cyc?.shown || (ctxP.mounted && !!ctxP.value?.cover) || !!store || inSettings || !!magicAsk || setupOpen || !!dragTab || stripPop || rows.length > 0 || crashed || startOpen || !!nav.error || !!reader || inChat || inSheet || inDoc || inApp || inStudio || awaiting > 0 || (sideOpen && sidePrefs.mode === "stack" && (stackPop || !!proposal));
  useEffect(() => {
    if (live) void setOverlay(overlay).catch(quiet);
  }, [overlay, live]);
  // The QR code pop-out floats over the page, so a still of the page stands in while it shows.
  useEffect(() => {
    if (!qr || !live) { setQrStill(null); return; }
    let on = true;
    void pageStill().then((v) => { if (on) setQrStill(v); }).catch(quiet);
    return () => { on = false; };
  }, [qr, live]);

  useEffect(() => {
    if (!live) return;
    if (panel === "history") listArchived().then(setArch).catch(oops("load archived tabs"));
  }, [panel, live, view]);
  // Page notes load once per page, not on every change to the tabs: a title or a sound changing
  // in any tab used to load the saved text again, over what was being typed. What is typed is
  // written when the box loses focus, and here when the panel closes or the page changes (the
  // box goes away without a blur then).
  const notesDraft = useRef(NO_DRAFT);
  useEffect(() => {
    if (!live || panel !== "notes" || !url) return;
    let on = true;
    notesGet(url).then((text) => { if (!on) return; notesDraft.current = loadedNotes(url, text); setNotes(text); }).catch(oops("load your notes for this page"));
    return () => {
      on = false;
      const left = unsavedNotes(notesDraft.current);
      notesDraft.current = NO_DRAFT;
      if (left) void notesSet(left.url, left.text).catch(oops("save your note"));
    };
  }, [panel, live, url]);

  // The new-tab page lists the sites used most.
  const showStart = !locked && (startOpen || (!!view && !tab));
  useEffect(() => {
    if (live && showStart) historySearch("", 80).then(setRecent).catch(quiet);
  }, [live, showStart]);

  // Toolbar truth: ask the active page whether it can go back or forward, whether it is still
  // loading, and whether it is the engine's error page.
  // Often while something is happening on it, less once it has been the same for a while.
  const tabId = tab?.id;
  const askStatus = useRef(nothing);
  useEffect(() => {
    if (!live) return;
    setNav(IDLE_NAV);
    if (!tabId || !tabLive) return;
    let gone = false;
    let timer = 0;
    let was = "";
    let changed = Date.now();
    const read = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(read, statusEvery(Date.now() - changed));
      if (document.visibilityState !== "visible") return;
      pageRead<PageStatus>("status", tabId)
        .then((st) => {
          if (gone) return;
          const next = navFromStatus(st);
          const now = JSON.stringify(next);
          if (now !== was || next.loading) changed = Date.now();
          was = now;
          setNav((cur) => (JSON.stringify(cur) === now ? cur : next));
        })
        .catch(quiet);
    };
    askStatus.current = () => {
      changed = Date.now();
      read();
    };
    read();
    return () => {
      gone = true;
      askStatus.current = nothing;
      window.clearTimeout(timer);
    };
  }, [live, tabId, tabLive]);
  // Another address or title on the same tab: something happened, so ask at once and often again.
  useEffect(() => askStatus.current(), [tab?.url, tab?.title]);

  const zoomTo = useCallback((z: number) => {
    if (live) void setZoom(z).catch((e) => flash(String(e)));
  }, [live]);
  const reload = useCallback(() => {
    setNav((n) => ({ ...n, loading: true, error: "" }));
    void historyNav("reload").then(() => askStatus.current()).catch(oops("reload the page"));
  }, []);

  // Reader view opens on the text the page agent already extracts; it closes when the tab or the
  // address changes, so it never shows one page's text under another page's address.
  const toggleReader = useCallback(async () => {
    if (reader) return setReader(null);
    if (!tab) return;
    if (!live) return;
    try {
      const r = await pageRead<{ text: string; url: string; title?: string }>("readable");
      setReader({ tabId: tab.id, tabUrl: tab.url, url: r.url || tab.url, title: r.title || tab.title, text: r.text || "" });
    } catch {
      flash("Couldn't read this page. Try again once it has loaded.");
    }
  }, [reader, tab, live]);
  useEffect(() => {
    if (reader && live && (!tab || tab.id !== reader.tabId || tab.url !== reader.tabUrl)) setReader(null);
  }, [reader, live, tab]);

  const openGlance = useCallback(async (u: string) => {
    setGlanceSummary(null);
    try {
      await glance("open", u);
    } catch (e) {
      flash(String(e));
    }
  }, []);

  // The address box only exists while editing, so focusing it needs the edit state first (the
  // pane's "Search anything" used to call focus on nothing and did nothing).
  const openAddress = useCallback(() => {
    searchNewRef.current = false;
    setAddress(urlRef.current);
    setEditing(true);
    window.setTimeout(() => addrRef.current?.select(), 0);
  }, []);
  // The pane's "Search anything" starts a new tab, like Ctrl+T; Ctrl+L edits the open page's address.
  const searchNewRef = useRef(false);
  // The pane's "Search anything" turns into a real box you type in, right where you clicked
  // (2026-12-05, Campton: it must take typing, not route somewhere else). What you pick opens a tab.
  const [paneSearch, setPaneSearch] = useState(false);
  // The collapsed pane's hover preview (2026-12-05, Campton: like Claude's sidebar). Hovering the
  // Show sidebar key floats the pane over the page in its own shade; nothing moves. Clicking in it
  // docks it. The live page is a native view drawn above the frame, so a still of it stands in
  // while the preview is up.
  const peekTimer = useRef<number | undefined>(undefined);
  const peekSoon = useCallback(() => {
    window.clearTimeout(peekTimer.current);
    // Back on the key while it slides away: it comes straight back from where it is.
    if (peek) { setPeekLeaving(false); return; }
    peekTimer.current = window.setTimeout(() => {
      const show = (still: string | null) => { setPeekStill(still); setPeek(true); };
      if (!live) return show(null);
      void pageStill().then(show).catch(() => show(null));
    }, 140);
  }, [live, peek]);

  const peekEnd = useCallback(() => {
    window.clearTimeout(peekTimer.current);
    setPeekLeaving(false);
    setPeek(false);
    setPeekStill(null);
  }, []);
  // Off the key and the pane: it starts sliding out after a short grace (a CSS delay, so coming
  // back in time cancels it), and goes once the slide ends.
  const peekCancel = useCallback(() => {
    window.clearTimeout(peekTimer.current);
    if (peek) setPeekLeaving(true);
  }, [peek]);
  // The slide out has finished: now it goes (and the live page returns).
  const peekGone = useCallback((e: React.TransitionEvent) => {
    if (e.target === e.currentTarget && e.propertyName === "opacity" && e.currentTarget.classList.contains("is-leaving")) peekEnd();
  }, [peekEnd]);
  useEffect(() => {
    if (!editing) { setAddrStill(undefined); return; }
    if (!live || !tab) { setAddrStill(null); return; }
    let on = true;
    const give = (v: string | null) => { if (on) setAddrStill((cur) => (cur === undefined || v ? v : cur)); };
    const t = window.setTimeout(() => give(null), 160);
    void pageStill().then(give).catch(() => give(null));
    return () => { on = false; window.clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);
  const peekWrap = (pane: React.ReactNode) =>
    sideOpen ? pane : (
      // Everything in the floating pane clicks as it does when docked; its top key docks it.
      <div
        className={peekLeaving ? "lb-peek is-leaving" : "lb-peek"}
        role="presentation"
        onPointerEnter={() => { window.clearTimeout(peekTimer.current); setPeekLeaving(false); }}
        onTransitionEnd={peekGone}
        onPointerLeave={peekCancel}
        // Going to a tab or a site puts the floating pane away, so the page you picked shows (the
        // page behind is only a still while it floats). Menus and the rest keep it up.
        onClick={(e) => { if ((e.target as HTMLElement).closest(".lb-tab, .lb-htile, .lb-mini-go")) peekEnd(); }}
      >
        {pane}
      </div>
    );
  const openSearch = useCallback(() => {
    searchNewRef.current = false;
    setEditing(false);
    setPaneSearch(true);
  }, []);

  // Last-used order: the active tab moves to the front whenever it changes (tabOrder.ts).
  const tabIds = s ? s.tabs.map((t) => t.id).join() : "";
  useEffect(() => {
    if (!s) return;
    recentRef.current = touch(reconcile(recentRef.current, s.tabs), s.activeTab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s?.activeTab, tabIds]);
  // The page still behind the palette, the shortcuts list and the cycler.
  const covered = palette || keysOpen || !!cyc?.shown;
  useEffect(() => {
    if (!covered) return setOverStill(null);
    if (live && tab) void pageStill().then(setOverStill).catch(() => setOverStill(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [covered]);
  const sRef = useRef(s);
  sRef.current = s;
  // Most-recent-first Ctrl+Tab: the first press only remembers where it would go; another Tab while
  // Ctrl is held shows the cycler; letting go of Ctrl switches (the page agent forwards "ctrl-up").
  const cycleEnd = useCallback((go = true) => {
    window.clearTimeout(cycTimer.current);
    const c = cycRef.current;
    cycRef.current = null;
    setCyc(null);
    const id = go ? cyclePick(c) : null;
    if (id) { setStartOpen(false); setSettingsAt(null); setStore(null); void apply(tabActivate(id)); }
  }, [apply]);
  const cycle = useCallback((dir: 1 | -1) => {
    const st = sRef.current;
    if (!st) return;
    const cur = cycRef.current;
    const next = cur ? cycleStep(cur, dir) : cycleStart(recentTabs(recentRef.current, st.tabs, st.activeSpace, st.activeTab).map((t) => t.id), dir);
    cycRef.current = next;
    setCyc(next);
    window.clearTimeout(cycTimer.current);
    // A quick press whose Ctrl release never reaches Lens (focus moved away) still switches.
    if (next && !next.shown) cycTimer.current = window.setTimeout(() => cycleEnd(), 1200);
  }, [cycleEnd]);

  // The link preview (Glance), and what its bar's three buttons do.
  const glanceUp = useRef(false);
  glanceUp.current = !!view?.glance;
  const closeGlance = useCallback(() => {
    setGlanceSummary(null);
    setView((v) => v && { ...v, glance: null });
    return glance("close").then(() => undefined, quiet);
  }, []);
  const promoteGlance = useCallback(() => {
    setGlanceSummary(null);
    void glance("promote").catch((e) => flash(String(e)));
  }, []);
  const canSumGlance = aiOn && ai.pageSummaries && glanceSummary === null;
  const canSumGlanceRef = useRef(canSumGlance);
  canSumGlanceRef.current = canSumGlance;

  const combo = useCallback(
    (k: string) => {
      if (glanceUp.current) {
        const what = glanceKey(k);
        if (what === "ignore") return;
        if (what === "open") return promoteGlance();
        if (what === "summary") return canSumGlanceRef.current ? void glanceSummarise(setGlanceSummary) : undefined;
        if (what) void closeGlance();
        if (what === "close") return;
      }
      // A Lens tab in front hides the page: Ctrl+W closes the Lens tab, page shortcuts do nothing.
      const lensTab = lensFrontRef.current;
      if (lensTab) {
        const what = lensKey(k);
        if (what === "skip") return;
        if (what === "close") return closeLens(lensTab);
      }
      switch (k) {
        case "ctrl+k":
        case "ctrl+e":
          setKeysOpen(false);
          setPalette((p) => !p);
          break;
        case "ctrl+/":
          setPalette(false);
          setKeysOpen((o) => !o);
          break;
        case "ctrl+tab":
        case "ctrl+shift+tab":
          cycle(k === "ctrl+tab" ? 1 : -1);
          break;
        case "ctrl-up":
          if (cycRef.current) cycleEnd();
          break;
        case "ctrl+l":
          openAddress();
          break;
        case "ctrl+n":
        // One Lens Browser window: Chrome's "new window" opens a new tab here.
        case "ctrl+t":
          // The lock is what shows there; a new tab page under it would cover the page once unlocked.
          if (locked) return flash("Unlock this space first");
          setAddress("");
          setChatView(null);
          setStartOpen(true);
          setAddrQuiet(true);
          setEditing(true);
          window.setTimeout(() => addrRef.current?.focus(), 0);
          break;
        case "alt+d":
        case "f6":
          openAddress();
          break;
        case "f11": {
          const w = frameWindow();
          if (w) void w.isFullscreen().then((on) => w.setFullscreen(!on)).catch(quiet);
          break;
        }
        case "ctrl+shift+delete":
          setStartOpen(false);
          setSettingsAt("privacy");
          break;
        case "ctrl+pagedown":
        case "ctrl+pageup": {
          // Ctrl+PgUp and Ctrl+PgDn keep the row's order; Ctrl+Tab goes by last used (above).
          const next = s ? cycleTab(s, k === "ctrl+pagedown" ? 1 : -1) : null;
          if (next) { setStartOpen(false); setSettingsAt(null); setStore(null); void apply(tabActivate(next)); }
          break;
        }
        case "ctrl+h":
          setPanel((p) => (p === "history" ? null : "history"));
          break;
        case "f5":
        case "ctrl+r":
          reload();
          break;
        case "ctrl+f5":
        case "ctrl+shift+r":
          // Load again without the cache, as in Chrome.
          setNav((n) => ({ ...n, loading: true, error: "" }));
          void historyNav("hardReload").catch(oops("reload the page"));
          break;
        case "f12":
        case "ctrl+shift+i":
        case "ctrl+shift+j":
        case "ctrl+shift+c":
          if (tab && live) void historyNav("devtools").catch(oops("open the developer tools"));
          break;
        case "alt+home":
          // Chrome's home page: the new tab page here.
          setStartOpen(true);
          break;
        case "ctrl+shift+o":
          setPanel((p) => (p === "bookmarks" ? null : "bookmarks"));
          break;
        case "ctrl+shift+w": {
          const w = frameWindow();
          if (w) void w.close().catch(quiet);
          break;
        }
        case "alt+left":
          void historyNav("back").catch(oops("go back"));
          break;
        case "alt+right":
          void historyNav("forward").catch(oops("go forward"));
          break;
        case "esc":
          if (cycRef.current) return cycleEnd(false);
          // Picked tabs let go first, then reading stops, then the rest.
          if (picked.ids.length) { setPicked(NO_SELECTION); break; }
          if (ra.state.status !== "idle") { ra.stop(); break; }
          window.speechSynthesis?.cancel();
          if (magicAsk) setMagicAsk(null);
          else if (reader) setReader(null);
          else if (startOpen && tab) setStartOpen(false);
          else if (nav.loading) void historyNav("stop").then(() => setNav((n) => ({ ...n, loading: false }))).catch(oops("stop loading"));
          break;
        case "ctrl+=":
        case "ctrl++":
        case "ctrl+shift++":
        case "ctrl+shift+=":
          zoomTo(zoomStep(tab?.zoom ?? 1, 1));
          break;
        case "ctrl+-":
        case "ctrl+shift+_":
          zoomTo(zoomStep(tab?.zoom ?? 1, -1));
          break;
        case "ctrl+0":
          zoomTo(1);
          break;
        case "ctrl+w":
          // With the new tab page up, Ctrl+W closes that page, not the hidden tab underneath.
          if (startOpen && tab) setStartOpen(false);
          // A chat, doc or Lens app tab in front closes itself.
          else if (lensFront && frontTab && !settingsAt && !store) closeLens(frontTab.id);
          else if (tab) void apply(tabClose(tab.id));
          break;
        case "ctrl+shift+t":
          void apply(reopenClosed());
          break;
        case "ctrl+f":
          finder.open();
          break;
        case "f3":
        case "ctrl+g":
          finder.step(false);
          break;
        case "shift+f3":
        case "ctrl+shift+g":
          finder.step(true);
          break;
        case "ctrl+p":
          if (tab && live) void printPage().catch(oops("print this page"));
          break;
        case "ctrl+d":
          if (tab) void bookmarkToggle().then((on) => flash(on ? "Bookmarked" : "Bookmark removed")).catch(oops("change the bookmark"));
          break;
        case "ctrl+j":
          // Downloads, as in every other browser (2026-12-05 gap pass). Lens chat is Ctrl+Shift+L.
          setPanel((p) => (p === "downloads" ? null : "downloads"));
          break;
        case "ctrl+shift+l":
          if (aiOn) setChatView(chatViewRef.current ? null : lastChat.current ?? newChatId());
          break;
        case "ctrl+shift+k":
          // Tidy shows its plan in the sidebar first; nothing changes until Apply.
          setSideOpen(true);
          proposeRef.current("tidy");
          break;
        case "ctrl+shift+a":
          setSideOpen(true);
          setFindSignal((n) => n + 1);
          break;
        case "ctrl+shift+s":
          // Split the active tab with the most recent other tab, or close the split.
          if (tab) void apply(splitOf(s, tab.id) ? splitCmd("close", { tab: tab.id }) : splitCmd("with", { tab: tab.id }));
          break;
        case "ctrl+shift+x":
          if (tab && splitOf(s, tab.id)) void apply(splitCmd("swap", { tab: tab.id }));
          break;
        case "ctrl+shift+u":
          // Read aloud, as in Edge: starts, or pauses and goes on.
          if (ra.state.status === "idle") void startReadingRef.current();
          else ra.toggle();
          break;
        default: {
          const n = /^ctrl\+([1-9])$/.exec(k);
          const id = n && s ? tabAt(s, Number(n[1])) : null;
          if (id) { setStartOpen(false); setSettingsAt(null); setStore(null); void apply(tabActivate(id)); }
        }
      }
    },
    [tab, apply, aiOn, s, locked, startOpen, nav.loading, zoomTo, reload, reader, magicAsk, openAddress, cycle, cycleEnd, finder, live, picked, ra, closeLens, closeGlance, promoteGlance]
  );
  const comboRef = useRef(combo);
  comboRef.current = combo;

  // Magic snip (hold the right button on a page, drag over anything): run the person's choice.
  const execMagic = useCallback(
    async (ev: MagicEvent, plan: MagicPlan) => {
      switch (plan.type) {
        case "copy":
          await navigator.clipboard.writeText(plan.text);
          return flash(plan.toast);
        case "ai":
          if (!aiOn) return flash("Turn on the AI panel to use this");
          setPanel("ask");
          setQuick({ prompt: plan.prompt, selection: plan.selection, url: ev.url, title: ev.title, page: plan.page });
          return;
        case "capture": {
          // A picture is taken of the tab, and a link preview covers it.
          if (glanceUp.current) return flash("Open this page as a tab to capture from it");
          const info = await magicCapture(ev.magic.rect, ev.magic.dpr, plan.mode);
          if (plan.mode !== "capture" || !info) return plan.toast ? flash(plan.toast) : undefined;
          if (plan.then === "ocr") {
            const a = await snipAnalyze(info.id);
            const text = a.ocr?.text?.trim() ?? "";
            if (!text) return flash(a.error || "No text found in this area");
            await navigator.clipboard.writeText(text);
            return flash(plan.toast ?? "Copied the text");
          }
          const action = plan.then === "copy" || plan.then === "pin" || plan.then === "save" || plan.then === "shelf" ? plan.then : "copy";
          const r = await snipExport({ id: info.id, png: info.png, action, title: ev.title, tags: action === "shelf" ? ["magic", ev.magic.kind] : undefined });
          return flash(r.ok ? plan.toast ?? r.message : r.message);
        }
        case "shelf":
          await shelfAdd(plan.item);
          return flash(plan.toast);
        case "open": {
          const r = await navigate(plan.url, true);
          if (r.view) setView(r.view);
          return;
        }
        case "glance":
          return void openGlance(plan.url);
        case "panel":
          if (aiOn && ai.transcripts) setPanel("transcript");
          else flash("Turn on transcripts in Lens Browser's AI settings");
          return;
        case "speak": {
          // The player in the toolbar takes it: pause, speed and voice, Esc to stop.
          if (!ra.available) return flash("Read aloud isn't available on this PC");
          ra.start(textSource(plan.text, ev.magic.lang || navigator.language));
          return;
        }
        case "page":
        case "none":
          return flash(plan.toast);
      }
    },
    [aiOn, ai.transcripts, openGlance, ra]
  );

  const runMagic = useCallback(
    async (ev: MagicEvent) => {
      const id = ev.action.slice("magic:".length);
      const plan = planFor(id, ev, { userLang: navigator.language || "en", searchUrl: s?.settings.searchUrl ?? "" });
      const run = () => execMagic(ev, plan).catch((e) => flash(String(e)));
      // Every choice passes the shared safety check first. If the check can't run, nothing runs.
      let verdict: Awaited<ReturnType<typeof safetyCheck>>;
      try {
        verdict = await safetyCheck(gateFor(id, ev, plan));
      } catch (e) {
        return flash(`Lens couldn't check this step, so it didn't run (${String(e)})`);
      }
      if (verdict.verdict === "block") return flash(verdict.reasons[0]?.detail || "Lens stopped this step");
      if (verdict.verdict === "ask") {
        const request = requestForProposal({ call_id: `magic-${ev.at}-${id}`, tool: "magic_snip", summary: askSummary(id, ev, plan), risk: "low", safety: verdict.reasons });
        setMagicAsk({ request: { ...request, source: "Magic snip", preview: { ...request.preview, holdToConfirm: verdict.holdToConfirm } }, run });
        return;
      }
      await run();
    },
    [execMagic, s?.settings.searchUrl]
  );

  const onMenu = useCallback(
    async (ev: MenuEvent) => {
      if (ev.action === "key") return combo((ev as MenuEvent & { key: string }).key);
      if (isMagicEvent(ev)) return runMagic(ev);
      if (ev.action === "glance") return void openGlance(ev.linkUrl);
      // Settings › Languages: words saved or known on a page, and page translations (learn.ts).
      if (isLearnEvent(ev)) {
        const from = learnTab.current;
        return void runLearnEvent(ev, {
          learn: () => pref(settingsRef.current ?? ({} as BrowserSettings), "learn"),
          // Two requests can arrive in one pass (Save, then I know it): the second must build on the first.
          save: (learn) => {
            if (settingsRef.current) settingsRef.current = { ...settingsRef.current, learn };
            saveRef.current({ learn });
          },
          ask: (prompt) => askText(prompt, { reason: "to translate pages" }),
          reply: (r) => learnSend({ tab: from, reply: r }),
          flash,
          now: () => Date.now(),
          logic: (globalThis as unknown as { LensLearn: LearnDeps["logic"] }).LensLearn,
        });
      }
      // The right-click menu's rows that need Lens (pageMenu.ts, docs/plans/context-menu.md).
      if (isPageMenuEvent(ev)) {
        const openTab = (u: string) => void navigate(u, true).then((r) => r.view && setView(r.view)).catch((e) => flash(String(e)));
        // Open link in split view: a new tab in the background, then beside this one (split.ts).
        const openSplit = (u: string) => {
          if (!tab || !s) return openTab(u);
          const had = new Set(s.tabs.map((t) => t.id));
          void openBackground(u)
            .then((v) => {
              const fresh = shownView(v).state.tabs.find((t) => !had.has(t.id));
              return fresh ? apply(splitCmd("with", { tab: tab.id, other: fresh.id })) : setView(v);
            })
            .catch((e) => flash(String(e)));
        };
        return void runPageMenu(ev, { openTab, openSplit, showQr: (u, title) => setQr({ url: u, title }), flash, shelfAdd, searchUrl: s?.settings.searchUrl });
      }
      // Site buttons on YouTube, X and Reddit, and the marks' "Download video" (siteActions.ts).
      if (isSiteAction(ev)) {
        return runSiteAction(ev, {
          aiOn,
          lang: navigator.language.slice(0, 2) || "en",
          flash,
          summarise: (q) => { setPanel("ask"); setQuick({ prompt: QUICK.summarise, ...q }); },
          offer: (text, label, onClick) => void toastBus.show(text, { kind: "error", action: { label, onClick } }),
          openTab: (u) => void navigate(u, true).then((r) => r.view && setView(r.view)).catch((e) => flash(String(e))),
          openTranscript: () => (aiOn && ai.transcripts ? setPanel("transcript") : flash("Turn on transcripts in Lens Browser's AI settings")),
          openVideoSettings: () => void openSettingsAt("ai#transcription"),
        });
      }
      if (ev.action.startsWith("mark:")) {
        // In-page Lens marks (docs/IN_PAGE_LENS.md). Copies happen in the page; these need Lens.
        const kind = ev.action.slice(5);
        const text = ev.selection?.trim() || "";
        if (kind === "shelf" || kind === "context") {
          await shelfAdd({ kind: "text", title: (text || ev.title).slice(0, 80), text: text || ev.linkUrl || ev.url, url: ev.linkUrl || ev.url, tags: kind === "context" ? ["context"] : [] }).catch((e) => flash(String(e)));
          return flash(kind === "context" ? "Added to Shelf as context" : "Saved to Shelf");
        }
        if (kind === "transcript-shelf" || kind === "transcript-copy") {
          if (aiOn && ai.transcripts) setPanel("transcript");
          return;
        }
        const quick = QUICK[kind === "summarize" ? "summarise" : kind];
        if (quick && aiOn) {
          setPanel("ask");
          setQuick({ prompt: quick, selection: text || undefined, url: ev.url, title: ev.title, page: !text });
          return;
        }
        if (kind === "more" || kind === "command" || quick) {
          if (!aiOn) return flash("Turn on the AI helper to ask about this");
          setPanel("ask");
          setQuick({ prompt: text || "Help me with this page", selection: undefined, url: ev.url, title: ev.title, page: !text });
          return;
        }
        return;
      }
      const sel = ev.selection?.trim();
      // "Translate page" turns the page itself into your language (Settings › Languages), in place.
      if (ev.action === "translate" && !sel) return void learnSend({ tab: learnTab.current, act: "translate" }).catch((e) => flash(String(e)));
      if (QUICK[ev.action]) {
        if (!aiOn) return;
        setPanel("ask");
        setQuick({ prompt: QUICK[ev.action], selection: sel || undefined, url: ev.url, title: ev.title, page: !sel });
        return;
      }
      switch (ev.action) {
        case "shelf_add":
        case "context_add":
          await shelfAdd({
            kind: sel ? "selection" : ev.linkUrl ? "text" : "page",
            title: sel ? sel.slice(0, 80) : ev.title,
            text: sel || (ev.linkUrl ? ev.linkUrl : (await pageRead<{ text: string }>("readable").catch(() => ({ text: "" }))).text),
            url: ev.linkUrl || ev.url,
            tags: ev.action === "context_add" ? ["context"] : [],
          }).catch((e) => flash(String(e)));
          flash(ev.action === "context_add" ? "Added to Shelf as context" : "Added to Shelf");
          return;
        case "copy_markdown": {
          const md = sel ? `> ${sel.replace(/\n/g, "\n> ")}\n\n— [${ev.title}](${ev.url})` : `[${ev.title}](${ev.url})`;
          await navigator.clipboard?.writeText(md).catch(oops("copy the page"));
          flash("Copied as Markdown");
          return;
        }
        case "transcribe":
        case "yt_transcript":
          if (aiOn && ai.transcripts) setPanel("transcript");
          return;
      }
    },
    [combo, openGlance, aiOn, ai.transcripts, runMagic, s, tab, apply]
  );

  // Collect Lens right-click choices and shortcuts from the active page. One ask at a time: a page
  // that is busy, or has a question open, can't answer, and is asked again until it can.
  const asking = useRef(false);
  const askPageRef = useRef(nothing);
  const onMenuRef = useRef(onMenu);
  onMenuRef.current = onMenu;
  const activeId = tab?.id;
  const activeLive = !!activeId && !!view?.live.includes(activeId) && !crashed;
  useEffect(() => {
    failures.current = 0;
    setQuietTab(null);
    if (!live) return;
    let on = true;
    const ask = () => {
      if (document.visibilityState !== "visible" || asking.current) return;
      asking.current = true;
      pageEvents()
        .then((evs) => {
          if (!evs) return;
          evs.forEach((e) => void onMenuRef.current(e));
          if (!on) return;
          failures.current = 0;
          setQuietTab(null);
        })
        .catch((e) => {
          if (!on || !activeId || !activeLive || !/didn't answer/.test(String(e))) return;
          failures.current += 1;
          if (failures.current >= QUIET_ASKS) setQuietTab((q) => q ?? { id: activeId, said: false });
        })
        .finally(() => {
          asking.current = false;
        });
    };
    askPageRef.current = ask;
    const id = window.setInterval(ask, 300);
    return () => {
      on = false;
      askPageRef.current = nothing;
      window.clearInterval(id);
    };
  }, [live, activeId, activeLive]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement;
      if (e.key === "F5") {
        e.preventDefault();
        return combo(e.ctrlKey || e.shiftKey ? "ctrl+f5" : "f5");
      }
      if (e.key === "F12" && !e.ctrlKey && !e.altKey && !e.shiftKey) {
        e.preventDefault();
        return combo("f12");
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key === "Home") {
        e.preventDefault();
        return combo("alt+home");
      }
      if (e.key === "F6" || e.key === "F11") {
        e.preventDefault();
        return combo(e.key.toLowerCase());
      }
      if (e.altKey && e.ctrlKey && (e.key === "n" || e.key === "N")) {
        e.preventDefault();
        return makeRef.current("doc");
      }
      if (e.key === "F3" && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        return combo(e.shiftKey ? "shift+f3" : "f3");
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === "d" || e.key === "D")) {
        e.preventDefault();
        return combo("alt+d");
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        e.preventDefault();
        return combo(e.key === "ArrowLeft" ? "alt+left" : "alt+right");
      }
      if (e.key === "Escape" && !typing) return combo("esc");
      // The link preview's own keys, unless a button has the focus and takes Enter itself.
      if (glanceUp.current && !typing && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && (e.key === "Enter" || e.key === "s") && !(e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement)) {
        e.preventDefault();
        return combo(e.key.toLowerCase());
      }
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const c = `ctrl+${e.shiftKey ? "shift+" : ""}${e.key.toLowerCase()}`;
      if (FRAME_KEYS.has(c)) {
        e.preventDefault();
        combo(c);
      }
    };
    // Letting go of Ctrl ends a Ctrl+Tab run (from the page, the agent sends "ctrl-up").
    const up = (e: KeyboardEvent) => { if (e.key === "Control" || e.key === "Meta") combo("ctrl-up"); };
    const away = () => combo("ctrl-up");
    window.addEventListener("keydown", k);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", away);
    return () => {
      window.removeEventListener("keydown", k);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", away);
    };
  }, [combo]);

  // The first thing searched or gone to always becomes a tab: with no tab open, from the new tab
  // page, or from "Search anything" (2026-12-05, Campton).
  const go = async (input: string, newTab = false) => {
    const fresh = goesToNewTab({ newTab, fromSearch: searchNewRef.current, startOpen, hasTab: !!tab });
    searchNewRef.current = false;
    setEditing(false);
    setStartOpen(false);
    // Settings and the store cover the page now: going somewhere leaves them, or the page loads unseen.
    setSettingsAt(null);
    setStore(null);
    if (!live) return;
    setNav((n) => ({ ...n, loading: true, error: "" }));
    try {
      const r = await navigate(input, fresh);
      if (r.ask) {
        setPanel("ask");
        // The page goes with an address-bar ask only when the ask is about it.
        setQuick({ prompt: r.ask, url, page: mentionsPage(r.ask) });
      } else if (r.view) setView(r.view);
    } catch (e) {
      flash(String(e));
    }
  };

  // Opening (a hook, so it sits above the loading return) the Downloads list marks everything in it as seen.
  useEffect(() => {
    if (panel !== "downloads") return;
    const t = Date.now();
    setDlSeen(t);
    try {
      localStorage.setItem("lb.downloadsSeen", String(t));
    } catch {
      // Storage off (private profile): the dot just comes back next start.
    }
  }, [panel, downloads.length]);

  const openMenu = (e: React.MouseEvent) => {
    if (!s) return;
    const el = (e.target as Element).closest<HTMLElement>("[data-tab-id], [data-folder-id]");
    if (!el || (e.target as Element).closest("input, textarea")) return;
    e.preventDefault();
    const target = el.dataset.tabId ? tabMenuTarget(el.dataset.tabId) : el.dataset.folderId ? folderMenuTarget(el.dataset.folderId) : null;
    if (!target) return;
    // A right-click outside the picked tabs lets them go, like Chrome.
    if (target.kind === "tab" && picked.ids.length) unpick();
    const page = pageRef.current?.getBoundingClientRect();
    // The menu is tall now: it covers the page whenever it reaches across into it.
    const cover = !!page && e.clientX + 256 > page.left;
    const at = { x: e.clientX, y: e.clientY };
    if (!cover || !live || !tab) { setCtxStill(null); setCtx({ at, target, cover }); return; }
    // Over the live page: wait (at most 160 ms) for a still of it to stand in, so the page doesn't
    // blank out behind the menu.
    let done = false;
    const show = (still: string | null) => { if (done) return; done = true; setCtxStill(still); setCtx({ at, target, cover }); };
    window.setTimeout(() => show(null), 160);
    void pageStill().then(show).catch(() => show(null));
  };
  /** The tab menu for `id`: the picked tabs' menu when it's one of several picked. */
  function tabMenuTarget(id: string): MenuTarget | null {
    if (!s) return null;
    const t = s.tabs.find((x) => x.id === id);
    if (!t) return null;
    const spaceTabs = s.tabs.filter((x) => x.spaceId === t.spaceId && !x.archivedMs);
    const spaces = s.spaces.filter((x) => x.id !== t.spaceId).map((x) => ({ id: x.id, name: spaceLabel(x.name) }));
    const folders = s.folders.filter((f) => f.spaceId === t.spaceId).map((f) => ({ id: f.id, name: f.name }));
    const taken = s.folders.map((f) => f.name);
    if (isMulti(picked) && picked.ids.includes(id)) {
      const tabs = inSpaceOrder(spaceTabs, picked.ids);
      return { kind: "tabs", tabs, active: s.activeTab, spaces, folders, saveName: savedFolderName(tabs, taken) };
    }
    const others = spaceTabs.filter((x) => !x.pinned && x.id !== id).length;
    return {
      kind: "tab", tab: t, active: t.id === s.activeTab, others,
      below: tabsBelow(s, id).length,
      spaces, folders,
      partners: splitPartners(s, id).map((x) => ({ id: x.id, name: tabLabel(x) })),
      canJoinSplit: (() => { const sp = s.activeTab ? splitOf(s, s.activeTab) : undefined; return !!sp && !members(sp).includes(id) && members(sp).length < SPLIT_MAX_TABS && t.spaceId === s.activeSpace; })(),
      reloadEvery: reloadTimers[id]?.every ?? 0,
      bookmarked: s.bookmarks.some((b) => b.url === t.url),
      canRead: t.id === s.activeTab && ra.available,
      spaceTabs: spaceTabs.length,
      saveName: savedFolderName(spaceTabs, taken),
    };
  }
  function folderMenuTarget(id: string): MenuTarget | null {
    const f = s?.folders.find((x) => x.id === id);
    return f && s ? { kind: "folder", id: f.id, name: f.name, saved: savedIn(s, f.id).length } : null;
  }
  // Parity: a tab menu already open.
  useEffect(() => {
    const m = initial?.menu;
    const target = m ? tabMenuTarget(m.tab) : null;
    if (m && target) setCtx({ at: m.at, target, cover: false });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /** "Save as a folder and close": one step, with Undo on the toast. */
  const saveAsFolder = async (ids: string[], name: string) => {
    unpick();
    if (!live) return;
    try {
      const r = await tabsSaveFolder(ids, name.trim() || "Saved tabs");
      setView(r.view);
      const called = r.view.state.folders.find((f) => f.id === r.folder)?.name ?? name;
      const undo = () => void folderReopen(r.folder).then(() => apply(folderRemove(r.folder))).catch(oops("bring those tabs back"));
      toastBus.show(`${r.saved} ${r.saved === 1 ? "tab" : "tabs"} saved to “${called}”.`, { kind: "info", action: { label: "Undo", onClick: undo } });
    } catch (e) {
      flash(String(e));
    }
  };
  const menuPick = (a: MenuAction, value?: string) => {
    const t = ctx?.target;
    if (!t || !s) return;
    if (t.kind === "folder") {
      if (a === "ungroup") void apply(folderRemove(t.id));
      if (a === "reopen-folder") void apply(folderReopen(t.id));
      return;
    }
    const ids = t.kind === "tabs" ? t.tabs.map((x) => x.id) : [t.tab.id];
    const one = t.kind === "tab" ? t.tab : null;
    const n = ids.length;
    const each = (f: (id: string) => Promise<BrowserView>, which = ids) => void (async () => { for (const x of which) await apply(f(x)); })();
    switch (a) {
      case "duplicate": return one ? void apply(tabDuplicate(one.id)) : undefined;
      case "pin": case "unpin": return each((x) => tabPin(x, a === "pin"));
      case "mute": case "unmute": return each((x) => tabMute(x, a === "mute"));
      case "sleep": return each(tabSleep, ids.filter((x) => x !== s.activeTab));
      case "copy": return one ? void navigator.clipboard.writeText(one.url).then(() => flash("Link copied")).catch(oops("copy the link")) : undefined;
      case "reopen": return void apply(reopenClosed());
      case "close": unpick(); return each(tabClose);
      case "close-others": return each(tabClose, s.tabs.filter((x) => x.spaceId === s.activeSpace && !x.archivedMs && !x.pinned && x.id !== one?.id).map((x) => x.id));
      case "close-below": return one ? each(tabClose, tabsBelow(s, one.id)) : undefined;
      case "rename": return one ? void apply(tabRename(one.id, value?.trim() || null)) : undefined;
      case "reload":
        if (!one) return;
        if (one.id === s.activeTab) return reload();
        return void tabReload(one.id).then((ok) => { if (!ok) flash("That tab is asleep. It loads fresh when you open it."); }).catch(oops("reload that tab"));
      case "new-below":
        // The new tab page opens; whatever you go to from it lands right below this tab.
        if (!one) return;
        setStartOpen(false); setSettingsAt(null); setStore(null);
        return void apply(tabActivate(one.id)).then(() => combo("ctrl+t"));
      case "volume": return one ? void apply(tabVolume(one.id, clampVolume(value))) : undefined;
      case "reload-every": {
        if (!one) return;
        const min = Number(value) || 0;
        setReloadTimers((r) => setReloadEvery(r, one.id, min, Date.now()));
        return flash(min ? `Reloads every ${min === 60 ? "hour" : `${min} minutes`} while Lens Browser is open` : "Stopped reloading this tab");
      }
      case "read-aloud": return one ? void startReading(one.id) : undefined;
      case "to-space": {
        if (!value) return;
        unpick();
        const name = spaceLabel(s.spaces.find((x) => x.id === value)?.name);
        return void apply(tabsToSpace(ids, value)).then(() => flash(`Moved ${n} ${n === 1 ? "tab" : "tabs"} to ${name}`));
      }
      case "to-folder":
        return void (async () => {
          let folder = value ?? null;
          if (folder === NEW_FOLDER) {
            const before = new Set(s.folders.map((f) => f.id));
            const v = await folderAdd(s.activeSpace, "New folder").catch((e) => { flash(String(e)); return null; });
            if (!v) return;
            setView(v);
            viewRef.current = shownView(v);
            folder = viewRef.current.state.folders.find((f) => !before.has(f.id))?.id ?? null;
          }
          if (folder) await moveAll(ids, null, folder);
          unpick();
        })();
      case "split-with": {
        const group = one ? [one.id, value] : ids.length >= 2 && ids.length <= SPLIT_MAX_TABS ? ids : null;
        if (!group?.[0] || !group[1]) return;
        unpick();
        const [first, second, ...rest] = group as string[];
        return void (async () => {
          await apply(splitCmd("with", { tab: first, other: second }));
          for (const extra of rest) await apply(splitCmd("add", { tab: first, other: extra }));
        })();
      }
      case "split-add": {
        if (!one || !s.activeTab) return;
        return void apply(splitCmd("add", { tab: s.activeTab, other: one.id }));
      }
      case "bookmark": {
        const mark = one && s.bookmarks.find((b) => b.url === one.url);
        if (mark) return void apply(bookmarkRemove(mark.id)).then(() => flash("Bookmark removed"));
        return void tabsBookmark(ids).then((added) => { flash(added ? `Bookmarked ${added} ${added === 1 ? "page" : "pages"}` : "Already bookmarked"); return browserState().then(setView); }).catch(oops("bookmark those tabs"));
      }
      case "save-folder": return void saveAsFolder(ids, value ?? "");
      case "save-space": return void saveAsFolder(spaceTabIds(s), value ?? "");
    }
  };

  // Still reading tabs: the same placeholder the window opened with, so nothing jumps.
  if (!view || !s) return <BrowserBoot />;
  const closeLauncher = () => setLauncher(null);
  const lensLaunch = LENS_LAUNCH_APPS.map((id) => coreApp(id)).filter((a): a is NonNullable<typeof a> => !!a).map((a) => ({ id: a.id, short: a.short, blurb: a.blurb, icon: coreIconUrl(a) }));
  const gPrefs = googlePrefs(s.settings.googleApps);
  const launchList = launcherItems({ ai: aiOn, hasTab: !!tab, store: true, split: !!(tab && splitOf(s, tab.id)), lens: lensLaunch, google: googleTiles(gPrefs), googleFiles });
  const openLauncher = (el: HTMLElement, hover = false) => {
    if (launcher) return;
    if (gPrefs.on && gPrefs.recent) {
      if (!live) setGoogleFiles(googleRecents(initial?.history ?? [], gPrefs));
      else void Promise.all(RECENT_QUERIES.map((q) => historySearch(q, 40)))
        .then((lists) => setGoogleFiles(googleRecents(lists.flat(), gPrefs)))
        .catch(quiet);
    }
    const r = el.getBoundingClientRect();
    // About 37 px a row, 9 px a group line, 20 for each heading, 72 a row of four Lens app tiles,
    // 14 of padding.
    const tiles = launchList.filter((i) => i.group === 1).length;
    const gTiles = launchList.filter((i) => i.id === "google").length;
    // Recent Google files arrive a moment after the list opens: keep room for them (a heading and GOOGLE_RECENT rows).
    const gRoom = gTiles && gPrefs.recent ? 20 + Math.max(0, GOOGLE_RECENT - launchList.filter((i) => i.id === "gfile").length) * 37 : 0;
    const rows = launchList.length - tiles - gTiles - launchList.filter((i) => i.id === "gedit").length;
    const groups = new Set(launchList.map((i) => i.group)).size;
    const h = rows * 37 + (groups - 1) * 9 + (tiles ? 30 + Math.ceil(tiles / 4) * 72 : 0) + (gTiles ? 34 + Math.ceil(gTiles / 4) * 72 + gRoom : 0) + 24;
    const at = launcherAt(r, window.innerWidth, window.innerHeight, LAUNCH_W, Math.min(h, window.innerHeight - 16));
    const next = { ...at, hover, anchor: { left: r.left, right: r.right, top: r.top, bottom: r.bottom } };
    const page = pageRef.current?.getBoundingClientRect();
    const covers = !!page && at.x + LAUNCH_W > page.left && at.y < page.bottom;
    if (!covers || !live || !tab) { setLaunchStill(null); setLauncher(next); }
    else {
      // Over the live page: wait (at most 160 ms) for a still of it, so the page never blanks out.
      let done = false;
      const show = (still: string | null) => { if (done) return; done = true; setLaunchStill(still); setLauncher(next); };
      window.setTimeout(() => show(null), 160);
      void pageStill().then(show).catch(() => show(null));
    }
  };
  const pickLaunch = (it: LaunchItem) => {
    setLauncher(null);
    switch (it.id) {
      case "tab": return combo("ctrl+t");
      case "chat":
        setPanel(null);
        setChatView(newChatId());
        window.setTimeout(() => rootRef.current?.querySelector<HTMLInputElement>(".lb-chatview .lb-chat-slot:not(.is-away) .lb-compose input")?.focus(), 60);
        return;
      case "paste":
        return void navigator.clipboard.readText().then((t) => {
          const v = t.trim();
          if (v) void go(v, true);
          else flash("Copy a link first");
        }).catch(oops("read what you copied"));
      case "reopen": return void apply(reopenClosed());
      case "note": setChatView(null); setPanel("notes"); return;
      case "split": return combo("ctrl+shift+s");
      case "reader": return void toggleReader();
      case "folder": return void apply(folderAdd(s.activeSpace, "New folder"));
      case "space": return void apply(spaceAdd(`Space ${s.spaces.length + 1}`));
      case "app":
        if (it.appId && it.window) return void import("../apps/api").then((api) => api.openApp(it.appId!)).catch(oops("open the app"));
        if (it.tabId) { setStartOpen(false); setSettingsAt(null); setStore(null); return void apply(tabActivate(it.tabId)); }
        return void (it.url ? go(it.url, true) : undefined);
      case "find": return combo("ctrl+shift+a");
      // Lens's own apps and the Store open as tabs, beside your pages (2026-12-09, Campton).
      case "lens":
        if (!it.coreId) return;
        setPanel(null); setSettingsAt(null); setStore(null); setStartOpen(false);
        return openAppTab(it.coreId);
      case "store": setPanel(null); setSettingsAt(null); setStartOpen(false); openAppTab(STORE_TAB); setStore("overview"); return;
      // Google apps and recent Google files open as ordinary tabs; Google asks you to sign in if you aren't.
      case "google":
      case "gfile":
        return void (it.url ? go(it.url, true) : undefined);
      case "gedit": return openSettings("you");
    }
  };

  const kind = classifyAddress(omni.value);
  const showKind = kind && (kind.kind !== "ask" || (aiOn && ai.askInAddressBar)) ? kind : kind?.kind === "ask" ? { kind: "search" as const, value: kind.value } : kind;
  const active = omni.active;
  const running = downloads.filter((d) => d.state === "downloading").length;
  // Finished since the Downloads list was last opened: the foot shows its key only for these.
  const unseenDone = downloads.filter((d) => d.state !== "downloading" && d.startedMs > dlSeen).length;
  const zoomPct = Math.round((tab?.zoom ?? 1) * 100);
  // The new tab page is up: the address bar is empty, like Chrome's, not the hidden tab's address.
  // A Lens tab in front (a chat, a doc, Site studio): the address bar names it, never the hidden page's address.
  const lensAddr = lensFront && frontTab && !inSettings && (!store || storeFront) ? lensRows.find((r) => r.id === frontTab.id) ?? null : null;
  const blankAddr = !lensAddr && (showStart || locked) && !inSettings && !store;
  const pageAddr = !blankAddr && !lensAddr;
  const crumbs = pageAddr ? breadcrumb(url) : lensAddr ? [lensAddr.title] : [];
  // The site-settings mixer shows only when it has something to say for this page: a choice you
  // made for the site, a request waiting, or the panel open (2026-12-05, Campton).
  const siteMatters = siteOpen || Object.keys(s.sitePermissions?.[origin] ?? {}).length > 0 || asks.some((a) => a.origin === origin);
  const zoom = tab?.zoom ?? 1;
  // What the command palette's picks need from the frame (CommandPalette.tsx performOutcome).
  const lastUsed = recentRef.current.find((id) => id !== s.activeTab) ?? null;
  const paletteDeps = {
    apply,
    combo,
    flash,
    leave: () => { setStartOpen(false); setSettingsAt(null); setStore(null); setEditing(false); },
    go: (text: string, newTab: boolean) => void go(text, newTab),
    openSettings: (pane: PaneId) => openSettings(pane),
    openPanel: (p: "bookmarks" | "notes") => setPanel(p),
    toggleReader: () => void toggleReader(),
    toggleSidebar: () => setSideOpen((o) => !o),
    openShortcuts: () => setKeysOpen(true),
    openStudio,
    activeTab: s.activeTab ?? null,
  };
  const pagePanels = PAGE_PANELS.filter(([id]) => (id === "transcript" ? aiOn && ai.transcripts : true));
  const panelTabs = pagePanels;
  // Tab position and style decide the top chrome (tabModes.ts); the page's rectangle follows.
  const tabStyle = validStyle(appearance.tabStyle);
  // The thin row under the address bar shows with the left pane too, unless turned off.
  const tabRow = !horizontal && appearance.tabRow !== false;
  // Pinned tabs sit as icons in the tab row unless Make it yours › Layout puts them in the pane, or
  // hides them until one is open.
  const pinsAt = pinsWhere(lay, { horizontal, tabRow });
  const pinsInRow = pinsAt.inRow;
  const geo = geometry(horizontal ? "horizontal" : "vertical", tabStyle, appearance.density, tabRow, appearance.tabRowAbove === true);
  // The address, keys and window buttons at the top of the left pane (no top row while it's open).
  const inPane = addressInPane(appearance, { sideOpen, horizontal, stack: sidePrefs.mode === "stack" });
  // Every colour the browser paints itself with, from one place (palette.ts): its own light or
  // dark, the theme's frame, your colours. Null tone: it wears Lens's theme as it is.
  const lensLook = themeAccentInput();
  const colours = browserPalette(appearance, { surface: lensLook?.surface, card: lensLook?.card });
  const rootStyle = {
    ...colours.vars,
    ...(appearance.accent ? { "--lens-accent": appearance.accent } : {}),
    // The browser's own accent and scheme feed the accent tokens; never the raw --lens-accent.
    ...accentVars,
    ...(TYPEFACES[appearance.typeface] ? { "--lens-font": TYPEFACES[appearance.typeface] } : {}),
    "--lb-side": `${sidePrefs.mode === "stack" ? 56 : paneWidth(liveSide ?? sidePrefs.width, inPane)}px`,
    ...cssVars(geo),
    ...frameVars(lay),
  } as React.CSSProperties;
  // The window frame: Lens's traffic lights at the start of whichever row owns the top-left corner.
  const host = buttonsHost({ frame: frameOf(appearance), sideOpen, horizontal, sideMode: sidePrefs.mode, side: sidePrefs.side, firstRow: geo.rows[0], paneTop: inPane });
  const winButtons = <WindowButtons styleVariant={config?.windowControls?.style} order={config?.windowControls?.order} />;
  const corner = (where: typeof host) => (host === where ? winButtons : null);
  const sleeping = s.tabs.filter((t) => t.life === "sleeping" && !t.archivedMs).length;
  // Now playing in the pane: any other tab making sound (a YouTube video, music), this space's first.
  const playing = s.tabs.filter((t) => t.audible && t.id !== s.activeTab);
  const you = youOf(account);
  const audible = playing.find((t) => t.spaceId === s.activeSpace) ?? playing[0];
  // What the toolbar's picture-in-picture key pops out: this page's playing video first, else the
  // tab that's playing (unless it's already in the mini player). Nothing playing: no key.
  const pipFrom: { id?: string; title: string } | null = tab && !showStart && !lensFront && nav.videoPlaying
    ? { title: "" }
    : audible && view?.pip !== audible.id && !audible.muted ? { id: audible.id, title: audible.title || hostOf(audible.url) } : null;

  // The address box: in the toolbar, or (merged tabs) in place of the open tab.
  const addressBox = (
    <div className={`lb-addr${editing ? " is-editing" : ""}`}>
      {editing ? (
        <>
          <Search size={14} className="lb-dim" />
          <input
            {...omni.inputProps}
            onKeyDown={(e) => { if (!pasteAndGoKey(e, (t) => void go(t))) omni.inputProps.onKeyDown?.(e); }}
            onContextMenu={(e) =>
              openAddressMenu(e, {
                go: (t) => void go(t),
                onOpen: (on) => {
                  addrMenuRef.current = on;
                  setAddrMenu(on);
                  // Closed by a click elsewhere: stop editing, as a blur would have.
                  if (!on) window.setTimeout(() => { if (!addrMenuRef.current && document.activeElement !== addrRef.current) { searchNewRef.current = false; setEditing(false); } }, 150);
                },
              })
            }
            // A press that blurs and then focuses the address again (the + new tab key on the start page)
            // leaves it open: the late blur used to close it right after the new tab focused it.
            onBlur={() => window.setTimeout(() => { if (addrMenuRef.current || document.activeElement === addrRef.current) return; searchNewRef.current = false; setEditing(false); }, 120)}
            placeholder={aiOn && ai.askInAddressBar ? "Search, enter an address, or start with ask" : "Search or enter an address"}
            aria-label="Address"
            onMouseDown={() => setAddrQuiet(false)}
            aria-controls="lb-suggest"
            aria-activedescendant={active ? `lb-suggest-${rows.indexOf(active)}` : undefined}
            autoFocus
          />
          {showKind ? <Key k={showKind.kind === "ask" ? "Ask ⏎" : showKind.kind === "url" ? "Go ⏎" : "Search ⏎"} /> : null}
        </>
      ) : (
        <button data-weight="light" className="lb-addr-view" {...addrDrag} onClick={() => { if (!pageAddr) searchNewRef.current = true; setAddress(pageAddr ? url : ""); setEditing(true); window.setTimeout(() => addrRef.current?.select(), 0); }} aria-label={lensAddr ? `${lensAddr.title}. Search or enter an address` : "Edit address"}>
          {tab && pageAddr ? <Avatar url={url} title={tab.title} size={14} /> : null}
          {blankAddr ? <span className="lb-dim">Search or enter an address</span> : null}
          {lensAddr ? <LensTabMark kind={lensAddr.kind} size={14} icon={lensAddr.icon} /> : null}
          <span className="lb-crumbs">
            {crumbs.map((c, i) => (
              <React.Fragment key={i}>
                {i ? <span className="lb-crumb-sep">/</span> : null}
                <span className={i === 0 ? "lb-crumb-host" : "lb-crumb"}>{c}</span>
              </React.Fragment>
            ))}
          </span>
        </button>
      )}
      {!editing && tab && origin && pageAddr && siteMatters ? (
        <button data-weight="medium" className={`lb-icon-btn sm${siteOpen ? " is-on" : ""}`} aria-label={`Site permissions for ${hostOf(url)}`} aria-expanded={siteOpen} onClick={() => setSiteOpen((o) => !o)}>
          <SlidersHorizontal size={13} />
        </button>
      ) : null}
      {!editing && tab && shieldState && pageAddr ? (
        <ShieldButton
          shield={shieldState}
          onToggle={() => {
            const next = !shieldState.allowed;
            setShield({ ...shieldState, allowed: next, blocked: next ? 0 : shieldState.blocked });
            if (live) void shieldAllow(shieldState.site, next).then(setShield).catch(oops("change blocking for this site"));
            flash(next ? `Ads and trackers allowed on ${shieldState.site}` : `Lens blocks ads and trackers on ${shieldState.site} again`);
          }}
        />
      ) : null}
      {!editing && tab && pageAddr && signins.length ? (
        <button
          data-weight="medium"
          className={`lb-icon-btn sm lb-key-btn${panel === "signins" ? " is-on" : ""}`}
          aria-label={signins.length === 1 ? `Sign in as ${signins[0] || "your saved account"}` : `Sign in: ${signins.length} saved accounts`}
          onClick={() => (signins.length === 1 ? signIn(signins[0]) : setPanel(panel === "signins" ? null : "signins"))}
        >
          <KeyRound size={14} />
        </button>
      ) : null}
      {!editing && tab && pageAddr && lay.showBookmark ? (
        <button data-weight="medium" className={`lb-icon-btn sm${view.bookmarked ? " is-on" : ""}`} aria-label={view.bookmarked ? "Remove bookmark" : "Bookmark"} onClick={() => combo("ctrl+d")}>
          <Star size={14} fill={view.bookmarked ? "currentColor" : "none"} />
        </button>
      ) : null}
      <SuggestList omni={omni} id="lb-suggest" />
    </div>
  );

  // Back, forward and reload, each one its own switch (Make it yours › Layout › Advanced).
  const navKeys = (
    <>
      {lay.showBack ? <button data-weight="medium" className="lb-icon-btn" aria-label="Back" disabled={!nav.canBack || !!lensAddr} onClick={() => combo("alt+left")}><ArrowLeft size={16} /></button> : null}
      {lay.showForward ? <button data-weight="medium" className="lb-icon-btn" aria-label="Forward" disabled={!nav.canForward || !!lensAddr} onClick={() => combo("alt+right")}><ArrowRight size={16} /></button> : null}
      {!lay.showReload ? null : nav.loading && !lensAddr ? (
        <button data-weight="medium" className="lb-icon-btn" aria-label="Stop loading" onClick={() => combo("esc")}><X size={15} /></button>
      ) : (
        <button data-weight="medium" className="lb-icon-btn" aria-label="Reload" disabled={!tab || !!lensAddr} onClick={reload}><RotateCw size={15} /></button>
      )}
    </>
  );
  // Zoom, downloads, split, reader, picture in picture and approvals: only while they apply.
  const extras = (
    <>
      {Math.abs(zoom - 1) > 0.01 ? (
        <span className="lb-zoom" role="group" aria-label="Zoom">
          <button data-weight="medium" className="lb-icon-btn sm" aria-label="Zoom out" onClick={() => zoomTo(zoomStep(zoom, -1))}><Minus size={12} /></button>
          <button data-weight="medium" className="lb-zoom-val lb-mono" aria-label={`Zoom ${zoomPct}%. Reset to 100%`} onClick={() => zoomTo(1)}>{zoomPct}%</button>
          <button data-weight="medium" className="lb-icon-btn sm" aria-label="Zoom in" onClick={() => zoomTo(zoomStep(zoom, 1))}><Plus size={12} /></button>
        </span>
      ) : null}
      <ReadAloudBar ra={ra} />
      {downloads.length ? (
        <button data-weight="medium" className={`lb-icon-btn lb-tray${panel === "downloads" ? " is-on" : ""}`} aria-label={running ? `Downloads: ${running} running` : "Downloads"} onClick={() => setPanel(panel === "downloads" ? null : "downloads")}>
          <Download size={15} />
          {running ? <span className="lb-tray-n" aria-hidden>{running}</span> : null}
        </button>
      ) : null}
      {tab && shownSplit && !lensAddr ? (
        <SplitPill
          split={shownSplit}
          tabs={s.tabs}
          active={tab.id}
          onActivate={(id) => void apply(tabActivate(id))}
          onSwap={() => void apply(splitCmd("swap", { tab: tab.id }))}
          onClose={() => void apply(splitCmd("close", { tab: tab.id }))}
        />
      ) : null}
      {tab && !showStart && !lensAddr && lay.showReader ? (
        <button data-weight="medium" className={`lb-icon-btn${reader ? " is-on" : ""}`} aria-label={reader ? "Close reader view" : "Reader view"} aria-pressed={!!reader} onClick={() => void toggleReader()}>
          <BookOpen size={15} />
        </button>
      ) : null}
      {/* Only while something is really playing (2026-12-06, Campton): a video on this page, or
          another tab playing, which it pops out without leaving the page you're on. */}
      {pipFrom ? (
        <button data-weight="medium" className="lb-icon-btn" aria-label={pipFrom.id ? `Pop out the video playing in ${pipFrom.title}` : "Pop out the video"} onClick={() => void pip(pipFrom.id).then((ok) => { if (!ok) flash(pipFrom.id ? "No video to pop out in that tab" : "This video can't pop out"); }).catch(oops("start picture in picture"))}><PictureInPicture2 size={15} /></button>
      ) : null}
      {aiOn && awaiting ? (
        <button data-weight="medium" className="lb-approve-pill" onClick={() => { setPanel(null); openChat(Object.entries(awaitingBy).find(([, n]) => n > 0)?.[0]); }}>
          <Sparkles size={12} /> Approve {awaiting} action{awaiting > 1 ? "s" : ""} <Key k="Ctrl+Shift+L" />
        </button>
      ) : null}
    </>
  );

  // A bookmark (a pane tile or the bookmarks bar): its page if it's already open, like Arc's pinned
  // apps; otherwise a new tab, or one behind with Ctrl or a middle click.
  const openBookmark = (u: string, bg?: boolean) => {
    if (bg) return void apply(openBackground(u));
    setChatView(null);
    const open = openTabFor(s, u);
    if (open) { setStartOpen(false); setSettingsAt(null); setStore(null); return void apply(tabActivate(open)); }
    return void go(u, true);
  };

  const strip = horizontal || tabRow ? (
    <TabStrip
      corner={corner("strip")}
      state={s}
      style={horizontal ? tabStyle : "dynamic"}
      withPane={!horizontal && sideOpen}
      hidePinned={pinsAt.stripHides}
      pinsAtEnd={lay.pinSide === "end"}
      fresh={showStart && !inSettings && !store && !lensFront}
      lensFront={lensFront}
      lensTabs={lensRows.length ? <LensStripTabs rows={lensRows} onFocus={focusLens} onClose={closeLens} /> : undefined}
      onDrop={(id, before) => void moveAll(dragged(id, before), before, null)}
      picked={picked.ids}
      onPick={onPick}
      addressSlot={geo.merged ? addressBox : undefined}
      ai={aiOn}
      onActivate={(id) => { unpick(); setChatView(null); setStartOpen(false); setSettingsAt(null); setStore(null); void apply(tabActivate(id)); }}
      onClose={(id) => void apply(tabClose(id))}
      onNewTab={() => combo("ctrl+t")}
      onNewHold={openLauncher}
      onSpace={(id) => void apply(spaceSwitch(id))}
      onPopover={setStripPop}
      onDragTab={setDragTab}
    />
  ) : null;

  // The open list or settings page: in the left pane (lists) or as a sheet in the middle.
  const panelBody = shown ? (
    <>
      {shown === "transcript" && aiOn ? (
        <div className="lb-panel-body">
          <TranscriptPanel url={url} seed={initial?.transcript} onAsk={(prompt, text) => { setPanel("ask"); setQuick({ prompt, selection: text, url }); }} />
        </div>
      ) : null}
      {shown === "bookmarks" ? (
        <div className="lb-panel-body">
          <BookmarksPanel view={view} onView={setView} onOpen={(u, bg) => (bg ? void apply(openBackground(u)) : void go(u, true))} live={live} />
        </div>
      ) : null}
      {shown === "notes" ? (
        <div className="lb-panel-body lb-notes">
          <p className="lb-dim">Notes for {hostOf(url) || "this page"}, kept on this PC. Works on PDFs too.</p>
          <textarea
            className="lb-input lb-notes-area"
            value={notes}
            placeholder="Write a note about this page…"
            aria-label="Page notes"
            onChange={(e) => { notesDraft.current = typedNotes(notesDraft.current, url, e.target.value); setNotes(e.target.value); }}
            onBlur={() => {
              if (!url || !live) return;
              notesDraft.current = savedNotes(notesDraft.current);
              void notesSet(url, notes).catch((e) => flash(String(e)));
            }}
          />
        </div>
      ) : null}
      {shown === "signins" ? (
        <div className="lb-panel-body lb-signins">
          <p className="lb-dim">Saved sign-ins for {hostOf(url) || "this site"}. Pick one and Lens fills it in; nothing is sent.</p>
          <ul className="lb-signin-list">
            {signins.map((u) => (
              <li key={u} className="lb-signin-row">
                <button data-weight="medium" className="lb-signin" onClick={() => { signIn(u); setPanel(null); }}>
                  <KeyRound size={14} aria-hidden />
                  <span>{u || "No username"}</span>
                </button>
                {forget === u ? (
                  <button
                    data-weight="medium"
                    className="lb-btn lb-signin-forget"
                    onClick={() => { setForget(null); if (live) void passwordsRemove(u).then(() => passwordsFor()).then((n) => { setSignins(n); flash(`Lens forgot ${u || "that sign-in"}`); if (!n.length) setPanel(null); }).catch(oops("forget that sign-in")); }}
                  >
                    Forget
                  </button>
                ) : (
                  <button data-weight="light" className="lb-icon-btn sm" aria-label={`Forget ${u || "this sign-in"}`} onClick={() => setForget(u)}>
                    <X size={13} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {shown === "downloads" ? (
        <div className="lb-panel-body">
          <DownloadsPanel items={downloads} live={live} now={initial?.now} onChange={setDownloads} onRetry={(u) => void go(u, true)} onError={flash} />
        </div>
      ) : null}
      {shown === "history" ? (
        <div className="lb-panel-body">
          <HistoryPanel
            live={live}
            now={initial?.now}
            seed={initial?.history}
            stamp={view}
            archived={arch}
            onOpen={(u, bg) => (bg ? void apply(openBackground(u)) : void go(u, true))}
            onUnarchive={(id) => void apply(unarchive(id))}
            onError={flash}
          />
        </div>
      ) : null}
    </>
  ) : null;
  const panelHead = shown === "signins" ? (
    <div className="lb-panel-head">
      <span className="lb-panel-title"><KeyRound size={13} aria-hidden /> Sign in</span>
      <button data-weight="medium" className="lb-icon-btn sm lb-push" aria-label="Close sign-ins" onClick={() => setPanel(null)}><X size={13} /></button>
    </div>
  ) : (
    <div className={`lb-panel-head${panelTabs.length > 4 ? " is-tight" : ""}`} role="tablist" aria-label="Library">
      {panelTabs.map(([id, label, Icon]) => (
        <button data-weight="light" key={id} role="tab" aria-selected={shown === id} aria-label={label} className={`lb-ptab${shown === id ? " is-on" : ""}`} onClick={() => setPanel(id)}>
          <Icon size={13} />
          <span>{label}</span>
        </button>
      ))}
      <button data-weight="medium" className="lb-icon-btn sm lb-push" aria-label="Back to tabs" onClick={() => setPanel(null)}><X size={13} /></button>
    </div>
  );

  // Every chat opened this session stays mounted (hidden when another view is in front), so a task keeps
  // running and its "Needs your OK" card still floats over the page. In front, the card sits inside the
  // chat's Agent Space instead, so it never covers the run it belongs to.
  // The foot's "+": make things, and talk to Lens with the AI you already use (workspace.ts says
  // why Claude and Gemini open in their own app or page, signed in as you).
  makeRef.current = (k) => {
    if (k === "tab") return combo("ctrl+t");
    if (k === "space") return void apply(spaceAdd(`Space ${s.spaces.length + 1}`));
    if (k === "folder") return void apply(folderAdd(s.activeSpace, "New folder"));
    if (k === "site") return openStudio();
    const d = newDoc(k === "tasks" ? "tasks" : "doc");
    setDocs((xs) => upsertDoc(xs, d));
    showDoc(d.id);
  };
  const talk = (route: TalkId, ask: string) => {
    if (route === "lens") {
      if (!aiOn) return;
      setPanel(null);
      setDocOpen(null);
      setChatView(newChatId());
      setQuick({ prompt: ask, page: false });
      return;
    }
    if (route === "claude-app") {
      void askClaudeApp(ask || "Hi Lens")
        .catch(() => go(talkUrl("claude-web", ask) ?? "https://claude.ai/new", true));
      return;
    }
    if (talkCopies(route) && ask) void navigator.clipboard?.writeText(ask).then(() => flash("Your question is copied. Paste it with Ctrl+V.")).catch(quiet);
    const u = talkUrl(route, ask);
    if (u) void go(u, true);
  };
  const make = {
    docs,
    open: initial?.makeOpen,
    onCreate: (k: CreateKind) => makeRef.current(k),
    onOpenDoc: showDoc,
    onTalk: talk,
  };

  const chatPanels = aiOn
    ? mounted.map((id) => {
        const stored = chats.find((c) => c.id === id);
        const front = inChat && id === chatView;
        return (
          <div key={id} className={`lb-chat-slot${front ? "" : " is-away"}`} aria-hidden={front ? undefined : true}>
            <AgentPanel
              seed={initial && id === seedId ? initial.agent : stored ? { items: stored.items } : undefined}
              taskCaps={ai.taskCaps}
              quick={id === chatView ? quick : null}
              onAwaiting={(n) => setAwaitingBy((m) => (m[id] === n ? m : { ...m, [id]: n }))}
              now={initial?.now}
              acting={tab && !locked ? { tabId: tab.id, url: tab.url, title: tab.title, kept: Math.max(0, view.live.length - 1) } : null}
              onOpenUrl={(u) => void go(u, true)}
              floatOk={!front}
              onItems={(items) => {
                if (!live) return;
                setChats((list) => {
                  const next = upsertChat(list, id, items);
                  const pr = newInProject.current.get(id);
                  if (!pr || !next.some((c) => c.id === id)) return next;
                  newInProject.current.delete(id);
                  return fileChat(next, id, pr);
                });
              }}
              attach={id === chatView ? attachReq : null}
              onAttached={(files) => setChatFiles((list) => addFiles(list, files))}
              engine={askEngine}
              onReadAloud={(text) => (ra.available ? ra.start(textSource(text, navigator.language, "Lens")) : flash("Read aloud isn't available on this PC"))}
              tabs={s && !locked ? s.tabs.filter((x) => x.spaceId === s.activeSpace && !x.archivedMs) : []}
              folders={s ? s.folders.filter((f) => f.spaceId === s.activeSpace) : []}
              onApplyTabPlan={(p) => applyPlan(p)}
              onTask={() => {
                // Watch it work: the page comes forward; OK cards float over it, the chat waits in its tab.
                if (!front) return;
                setChatView(null);
                flash("Lens is working on this page. Your chat waits in its tab.");
              }}
            />
          </div>
        );
      })
    : null;

  return (
    <div
      ref={rootRef}
      data-guide-id="browser"
      className={`lb-root${sideOpen && !horizontal ? "" : " no-side"} lb-${appearance.density}${colours.tone ? ` lb-scheme-${colours.tone}` : ""}${appearance.accent ? " lb-own-accent" : ""}${sidePrefs.side === "right" ? " lb-side-right" : ""}${sidePrefs.mode === "stack" ? " lb-side-stack" : ""}${appearance.tabTint ? " lb-tint" : ""}${frame ? " lb-framed" : ""}${lookClasses(look)}${inPane ? " lb-pane-top" : ""}`}
      style={rootStyle}
      data-lb-scheme={colours.tone ?? "auto"}
      onContextMenu={openMenu}
    >
      <HoverTips root={rootRef} />
      {ctxP.mounted && ctxP.value ? <TabMenu at={ctxP.value.at} target={ctxP.value.target} onPick={menuPick} onClose={() => setCtx(null)} boxRef={ctxP.ref} leaving={ctxP.leaving} /> : null}
      {(sideOpen || peek) && !horizontal ? peekWrap(
        <Sidebar
          pinsInRow={pinsInRow || pinsAt.hidden}
          pinsHidden={pinsAt.hidden}
          peeking={!sideOpen}
          onKeepOpen={() => { peekEnd(); setSideOpen(true); }}
          corner={corner("side")}
          grip={sideOpen && sidePrefs.mode === "full" ? (
            <PaneGrip
              label="Pane width"
              width={liveSide ?? sidePrefs.width}
              range={SIDEBAR_WIDTH}
              edge={sidePrefs.side === "right" ? "left" : "right"}
              onLive={setLiveSide}
              onDone={(width) => { setLiveSide(null); saveSettings({ appearance: { ...appearance, sidebar: { ...sidePrefs, width } } }); }}
              onReset={() => { setLiveSide(null); saveSettings({ appearance: { ...appearance, sidebar: { ...sidePrefs, width: DEFAULT_SIDEBAR.width } } }); }}
            />
          ) : undefined}
          paneTop={inPane ? { keys: navKeys, address: addressBox, tools: extras, loading: nav.loading, lightsStart: lay.lights === "start" && sidePrefs.side !== "right" } : undefined}
          newMenu={lay.newMenu}
          showTiles={lay.showTiles}
          showFoot={lay.showFoot}
          badge={lay.badge}
          badgeLabel={lay.badgeLabel}
          onNewHold={openLauncher}
          you={you}
          view={lensFront ? { ...view, state: { ...view.state, activeTab: null } } : view}
          chats={aiOn ? chats : []}
          activeChat={inChat ? chatView : null}
          lensTabs={lensRows.length ? <LensPaneTabs rows={lensRows} stack={sidePrefs.mode === "stack"} onFocus={focusLens} onClose={closeLens} /> : undefined}
          now={initial?.now}
          sleeping={sleeping}
          media={audible ? { id: audible.id, title: audible.title || hostOf(audible.url), url: audible.url, muted: audible.muted } : null}
          onSearch={openSearch}
          searchBox={paneSearch ? (
            <div
              className="lb-hsearch-live"
              onKeyDown={(e) => { if (e.key === "Escape") setPaneSearch(false); }}
              onBlur={(e) => { const box = e.currentTarget; window.setTimeout(() => { if (!box.contains(document.activeElement)) setPaneSearch(false); }, 150); }}
            >
              <SearchBox
                className="lb-hsearch lb-hsearch-form"
                listId="lb-pane-suggest"
                listClass="lb-suggest-pane"
                placeholder="Search anything"
                autoFocus
                known={pref(s.settings, "suggestions")}
                tabs={spaceTabs}
                bookmarks={s.bookmarks}
                activeTab={s.activeTab}
                ask={aiOn && ai.askInAddressBar}
                live={live}
                engineOn={!!s.settings.searchSuggest}
                onGo={(q) => { setPaneSearch(false); void go(q, true); }}
                onSwitch={(id) => { setPaneSearch(false); setStartOpen(false); setSettingsAt(null); setStore(null); void apply(tabActivate(id)); }}
                onCopied={(text) => flash(`Copied ${text}`)}
              />
            </div>
          ) : undefined}
          onSpace={(id) => void apply(spaceSwitch(id))}
          onNewSpace={() => void apply(spaceAdd(`Space ${s.spaces.length + 1}`))}
          onNewTab={() => combo("ctrl+t")}
          onNewFolder={() => void apply(folderAdd(s.activeSpace, "New folder"))}
          onActivate={(id) => { unpick(); setChatView(null); setStore(null); setSettingsAt(null); setStartOpen(false); void apply(tabActivate(id)); }}
          picked={picked.ids}
          onPick={onPick}
          onReopenFolder={(id) => void apply(folderReopen(id))}
          onClose={(id) => void apply(tabClose(id))}
          onMute={(id, on) => void apply(tabMute(id, on))}
          onPin={(id, on) => void apply(tabPin(id, on))}
          onDuplicate={(id) => void apply(tabDuplicate(id))}
          loading={nav.loading}
          onToggleFolder={(id) => void apply(folderToggle(id))}
          onDrop={(id, before, folder) => {
            // Dragging one part of a side by side row somewhere else takes it out of the split
            // (the others stay together). The icons-only pane draws no such rows, so there a
            // drag only reorders.
            void (async () => {
              if (splitOf(s, id) && sidePrefs.mode !== "stack") await apply(splitCmd("leave", { tab: id }));
              await moveAll(dragged(id, before), before, folder);
            })();
          }}
          onPair={(id, target, side) => {
            const pair = pairOnRow(id, target, side);
            if (!pair || !s) return;
            // The dragged tab moves up beside the one it was dropped on, then the two open side by
            // side. Already right after it (dropped on the right half): it stays where it is.
            const folder = s.tabs.find((t) => t.id === target)?.folderId ?? null;
            const to = side === "left" ? { before: target } : placeAfter(s, id, target, folder);
            void (async () => {
              if (to) await moveAll([id], to.before, folder);
              await apply(splitCmd("with", { tab: pair.left, other: pair.right }));
              await apply(tabActivate(id));
            })();
          }}
          onJoin={(id, target) => {
            const sp = splitOf(s, target);
            if (!sp || !s) return;
            // The dragged tab joins the split and moves just after its last tab in the list.
            const order = (x: string) => s.tabs.find((t) => t.id === x)?.order ?? 0;
            const last = [...members(sp)].sort((a, b) => order(a) - order(b)).pop() ?? target;
            const folder = s.tabs.find((t) => t.id === target)?.folderId ?? null;
            const to = placeAfter(s, id, last, folder);
            void (async () => {
              if (to) await moveAll([id], to.before, folder);
              await apply(splitCmd("add", { tab: target, other: id }));
              await apply(tabActivate(id));
            })();
          }}
          onUnpair={(id) => void apply(splitCmd("leave", { tab: id }))}
          dragging={dragTab}
          onOpenUrl={openBookmark}
          onChat={(id) => { setPanel(null); openChat(id); }}
          onNewChat={() => {
            setPanel(null);
            setChatView(newChatId());
            window.setTimeout(() => rootRef.current?.querySelector<HTMLInputElement>(".lb-chatview .lb-chat-slot:not(.is-away) .lb-compose input")?.focus(), 60);
          }}
          onHome={() => { setChatView(null); setPanel(null); setStartOpen(true); }}
          onStore={() => { setChatView(null); setPanel(null); setSettingsAt(null); setStore((cur) => (cur ? null : "overview")); }}
          storeOpen={!!store}
          store={store}
          onStoreSection={setStore}
          onStoreClose={() => setStore(null)}
          downloadsWaiting={running + unseenDone}
          onPanel={(p) => setPanel((cur) => (cur === p || (p === "bookmarks" && (cur === "history" || cur === "notes")) ? null : p))}
          onClosePanel={() => sideSheet && setPanel(null)}
          panel={sideSheet ? shown : null}
          atStart={showStart && !inChat && !inSheet}
          sheet={sideSheet ? { head: panelHead, body: panelBody } : null}
          onCollapse={() => setSideOpen(false)}
          prefs={sidePrefs}
          onPrefs={(patch) => saveSettings({ appearance: { ...appearance, sidebar: { ...sidePrefs, ...patch } } })}
          ai={aiOn}
          proposal={proposal}
          onPropose={(k) => proposeRef.current(k)}
          onCancelProposal={() => setProposal(null)}
          onApplyProposal={() => void applyPlan()}
          findSignal={findSignal}
          onPopover={setStackPop}
          onDragTab={setDragTab}
          locked={locked}
          onLock={() => space && void spaceLock(space.id, !locked).then(() => browserState().then(setView)).catch((e) => flash(String(e)))}
          onUnlockForever={() => space && void spaceUnlockForever(space.id).then(() => browserState().then(setView)).catch((e) => flash(String(e)))}
          onSettings={() => openSettings(inSettings && settingsAt !== "you" ? null : "look")}
          onProfile={() => openSettings(settingsAt === "you" ? null : "you")}
          settings={sideNav ? settingsAt : null}
          settingsOn={inSettings && settingsAt !== "you"}
          onSettingsSection={setSettingsAt}
          onSettingsClose={() => setSettingsAt(null)}
          awaiting={awaiting}
          make={make}
        />
      ) : null}

      {/* Framed, the gap around the page drags the window like the top row does. */}
      <main className="lb-main" data-tauri-drag-region={frame ? true : undefined}>
        {(horizontal || tabRow) && geo.rows[0] === "strip" ? strip : null}
        {inPane ? null : (
        <header className={`lb-top lb-top-${geo.mode}`} data-tauri-drag-region>
          {sideOpen && !horizontal ? null : (
            <button data-weight="medium" className="lb-icon-btn" aria-label="Show sidebar" onPointerEnter={() => { if (!horizontal) peekSoon(); }} onPointerLeave={peekCancel} onClick={() => { peekEnd(); setSideOpen(true); if (horizontal) saveSettings({ appearance: { ...appearance, tabsLayout: "vertical" } }); }}>
              <PanelLeft size={16} />
            </button>
          )}
          {navKeys}

          {geo.merged ? null : addressBox}
          {geo.inline ? strip : null}

          {extras}
          {/* No pane on show (tabs on top, or the pane tucked away): the settings gear waits here, so
              there is always one on screen. With the pane open it sits at the pane's bottom left. */}
          {sideOpen && !horizontal ? null : (
            <button data-weight="medium" className={`lb-icon-btn lb-top-settings${inSettings && settingsAt !== "you" ? " is-on" : ""}`} aria-label="Browser settings" aria-pressed={inSettings && settingsAt !== "you"} onClick={() => openSettings(inSettings && settingsAt !== "you" ? null : "look")}>
              <Settings size={16} />
            </button>
          )}
          {corner("top")}
          {nav.loading ? <span className="lb-loadbar" role="status" aria-label="Loading page" /> : null}
        </header>
        )}

        {(horizontal || tabRow) && geo.rows[1] === "strip" ? strip : null}

        {bookmarksBarOn(lay, showStart && !inSettings && !store && !lensFront) ? (
          <BookmarksBar bookmarks={s.bookmarks} onOpen={openBookmark} onAll={() => setPanel("bookmarks")} />
        ) : null}

        <FindBar
          finder={finder}
          aiOn={aiOn}
          onAsk={(q) => { setPanel("ask"); setQuick({ prompt: `This page doesn't contain the words "${q}". Answer what I'm looking for from the page: ${q}`, url, page: true }); }}
        />

        {view.glance ? (
          <div className="lb-glance-bar">
            <span className="lb-ok-tag"><ExternalLink size={13} /> Glance</span>
            <span className="lb-mono lb-dim">{hostOf(view.glance)}</span>
            {canSumGlance ? (
              <button data-weight="light" className="lb-chip" onClick={() => void glanceSummarise(setGlanceSummary)}><Sparkles size={12} /> 5-second summary <Key k="S" /></button>
            ) : null}
            <span className="lb-push" />
            <button data-weight="heavy" className="lb-btn lb-btn-sm lb-btn-primary" onClick={promoteGlance}>Open as tab <Key k="⏎" /></button>
            <button data-weight="medium" className="lb-btn lb-btn-sm" onClick={() => void closeGlance()}>Close <Key k="Esc" /></button>
            {glanceSummary ? <p className="lb-glance-sum">{glanceSummary}</p> : null}
          </div>
        ) : null}

        {ask ? (
          <div onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); answer(ask, "block"); } }}>
            <PermissionBar ask={ask} more={asks.length - 1} onAnswer={(a) => answer(ask, a)} />
          </div>
        ) : insecureOffer ? (
          <div onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); answerInsecure(insecureOffer, false); } }}>
            <InsecureBar offer={insecureOffer} onAnswer={(open) => answerInsecure(insecureOffer, open)} />
          </div>
        ) : lateAsk ? (
          <div onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); setLate((l) => l.filter((x) => x.id !== lateAsk.id)); } }}>
            <PermissionTimedOut ask={lateAsk} onClose={() => setLate((l) => l.filter((x) => x.id !== lateAsk.id))} />
          </div>
        ) : quietTab && !quietTab.said ? (
          <QuietPageBar url={url} onReload={() => { setQuietTab(null); failures.current = 0; reload(); }} onClose={() => setQuietTab((q) => (q ? { ...q, said: true } : q))} />
        ) : besideGone ? (
          <BesideGoneBar
            title={tabLabel(besideGone)}
            onReload={() => void historyNav("reload", besideGone.id).catch(oops("reload the page"))}
          />
        ) : siteOpen && origin ? (
          <SiteStrip
            origin={origin}
            saved={perms}
            onClose={() => setSiteOpen(false)}
            onForget={(k) => void (live ? permissionForget(origin, k).then(setPerms) : Promise.resolve(forgetLocal(perms, origin, k)).then(setPerms)).catch((e) => flash(String(e)))}
          />
        ) : null}

        <div className="lb-page" ref={pageRef}>
          {qr ? (
            <>
              {qrStill ? <img className="lb-peek-still" src={qrStill} alt="" aria-hidden draggable={false} /> : null}
              <QrPopover url={qr.url} title={qr.title} live={live} flash={flash} onClose={() => setQr(null)} />
            </>
          ) : null}
          {peek && peekStill ? <img className="lb-peek-still" src={peekStill} alt="" aria-hidden draggable={false} /> : ctxP.mounted && ctxP.value?.cover && ctxStill ? <img className="lb-peek-still" src={ctxStill} alt="" aria-hidden draggable={false} /> : launchP.mounted && launchStill ? <img className="lb-peek-still" src={launchStill} alt="" aria-hidden draggable={false} /> : !peek && (rows.length > 0 || addrMenu) && addrStill ? <img className="lb-peek-still" src={addrStill} alt="" aria-hidden draggable={false} /> : covered && overStill ? <img className="lb-peek-still" src={overStill} alt="" aria-hidden draggable={false} /> : null}
          {store ? (
            <section className="lb-store" aria-label="Lens Store">
              <StoreBoundary onBack={() => setStore(null)}>
                <React.Suspense fallback={null}>
                  <LensAppsLazy section={store} onSection={setStore} chrome="embedded" />
                </React.Suspense>
              </StoreBoundary>
            </section>
          ) : null}
          {settingsAt ? (
            // Settings, full screen: its sections in the left pane, the open one here (src/browser/settings).
            <section className="lb-settingsview" aria-label="Settings">
              <SettingsPage
                view={view}
                live={live}
                pane={settingsAt}
                onPane={setSettingsAt}
                withNav={!sideNav}
                save={saveSettings}
                onView={setView}
                onClose={() => setSettingsAt(null)}
                flash={flash}
                currentUrl={tab?.url}
                perms={perms}
                onForget={(o, k) => void (live ? permissionForget(o, k).then(setPerms) : Promise.resolve(forgetLocal(perms, o, k)).then(setPerms)).catch((e) => flash(String(e)))}
                onRunSetup={() => { setSettingsAt(null); setSetupDismissed(false); saveSettings({ setupSeen: false }); }}
                account={account}
                onSwitchSpace={(id) => void apply(spaceSwitch(id))}
                onNewSpace={() => void apply(spaceAdd(`Space ${s.spaces.length + 1}`))}
                onRenameSpace={(id, name, color) => void apply(spaceSet(id, name, color))}
                look={<CustomisePanel value={appearance} onChange={(a) => saveSettings({ appearance: a })} moreOpen={initial?.lookMore} />}
                importer={<ImportPanel seed={initial?.importSeed} searchUrl={s.settings.searchUrl} onChanged={() => live && void browserState().then(setView).catch(quiet)} />}
                ai={<AiPanel value={ai} onChange={(v) => saveSettings({ ai: v })} status={initial ? initial.aiStatus ?? null : undefined} />}
                about={initial?.about}
                query={initial?.settingsQuery}
              />
            </section>
          ) : null}
          {inSheet && !settingsAt ? (
            // A list when there is no full left pane to hold it: a sheet in the middle.
            <section className="lb-pagesheet" aria-label={panelTabs.find((p) => p[0] === shown)?.[1]}>
              {panelHead}
              <div className="lb-pagesheet-col">{panelBody}</div>
            </section>
          ) : null}
          {aiOn ? (
            // Lens chat, a tab like any other: kept mounted while you browse so a task keeps running.
            <ChatPage
              away={!(inChat && !inSheet)}
              chats={chats}
              activeId={chatView}
              now={initial?.now}
              ai={ai}
              onAi={(v) => saveSettings({ ai: v })}
              status={initial ? initial.aiStatus ?? null : undefined}
              onPick={pickChat}
              onNew={(project) => {
                const id = newChatId();
                if (project) newInProject.current.set(id, project);
                setChatView(id);
                window.setTimeout(() => rootRef.current?.querySelector<HTMLInputElement>(".lb-chatview .lb-chat-slot:not(.is-away) .lb-compose input")?.focus(), 60);
              }}
              projects={projects}
              files={chatFiles}
              intro={initial ? !!initial.chatIntro : undefined}
              plan={initial ? initial.chatPlan ?? null : undefined}
              onNewProject={(name, chat) => {
                const pid = newProjectId();
                setProjects((list) => addProject(list, name, pid));
                if (chat) setChats((list) => fileChat(list, chat, pid));
              }}
              onFileChat={(chat, pr) => setChats((list) => fileChat(list, chat, pr))}
              onToggleProject={(pid) => setProjects((list) => list.map((x) => (x.id === pid ? { ...x, open: !x.open } : x)))}
              onRemoveProject={(pid) => {
                const out = removeProject(projects, chats, pid);
                setProjects(out.projects);
                setChats(out.chats);
              }}
              onAttachFile={(f) => setAttachReq((r) => ({ seq: (r?.seq ?? 0) + 1, name: f.name, text: f.text }))}
              onAddFiles={(files) => setChatFiles((list) => addFiles(list, files))}
              onRemoveFile={(name) => setChatFiles((list) => removeFile(list, name))}
              onAiSettings={() => openSettings("ai")}
            >
              {chatPanels}
            </ChatPage>
          ) : null}
          {inDoc && openDocRec ? (
            <DocView
              doc={openDocRec}
              onChange={(d) => setDocs((xs) => upsertDoc(xs, d))}
              onClose={() => setDocOpen(null)}
              onDelete={(id) => { setDocOpen(null); setDocs((xs) => removeDoc(xs, id)); flash("Doc deleted."); }}
              mentions={[
                ...docs.filter((d) => d.id !== openDocRec.id).map((d): Mention => ({ id: d.id, kind: "doc", label: docTitle(d), insert: `@${docTitle(d)}` })),
                ...s.tabs.filter((t) => t.url).slice(0, 30).map((t): Mention => ({ id: t.id, kind: "tab", label: tabLabel(t), insert: `@${tabLabel(t)}` })),
                ...dateMentions(),
              ]}
              onMention={(m) => (m.kind === "doc" ? showDoc(m.id) : m.kind === "tab" ? (setDocOpen(null), void apply(tabActivate(m.id))) : undefined)}
              onAskClaude={(prompt) => void askClaudeApp(prompt).catch(() => go(talkUrl("claude-web", prompt.slice(0, 1800)) ?? "https://claude.ai/new", true))}
              onWrite={aiOn ? (prompt, onText, signal) => writeWithLens(prompt, ai.engine, onText, signal) : null}
              flash={flash}
            />
          ) : null}
          {studioOpen ? <SiteStudio away={!inStudio} live={live} themeKey={`${appearance.scheme}|${JSON.stringify(rootStyle)}`} onKey={(k) => comboRef.current(k)} /> : null}
                    {inApp && appTab ? (
            <section className="lb-appview" aria-label={coreApp(appTab.ref)?.title ?? "Lens app"}>
              <React.Suspense fallback={null}>
                <CoreAppInTabLazy id={appTab.ref} onClose={closeAppTab} />
              </React.Suspense>
            </section>
          ) : null}
          {inChat || inSheet || inDoc || inApp || inStudio ? null : locked ? (

            <div className="lb-start lens-dither lens-dither-vignette">
              <Lock size={22} />
              <h1>{spaceLabel(space?.name)} is locked</h1>
              <p className="lb-dim">Its tabs stay hidden until you unlock it.</p>
              <button data-weight="heavy" className="lb-btn lb-btn-primary" onClick={() => space && void spaceLock(space.id, false).then((how) => { if (how === "unavailable") flash("Windows Hello isn't set up, so this space only hides its tabs."); return browserState().then(setView); }).catch((e) => flash(String(e)))}>
                <Fingerprint size={14} /> Unlock with Windows Hello <Key k="⏎" />
              </button>
            </div>
          ) : crashed ? (
            <div className="lb-start lens-dither lens-dither-vignette">
              <h1>This page crashed</h1>
              <p className="lb-dim">{hostOf(url)} stopped working. Reload opens it again.</p>
              <button data-weight="heavy" className="lb-btn lb-btn-primary" onClick={() => { void historyNav("reload").catch(oops("reload the page")); }}>
                <RotateCw size={14} /> Reload <Key k="⏎" />
              </button>
            </div>
          ) : nav.error && tab ? (
            <ErrorPage
              code={nav.error}
              url={url}
              online={typeof navigator === "undefined" ? true : navigator.onLine}
              canBack={nav.canBack}
              onRetry={reload}
              onBack={() => combo("alt+left")}
              onSearch={(q) => void go(q)}
            />
          ) : reader && tab ? (
            <ReaderPage
              text={reader.text}
              title={reader.title}
              url={reader.url}
              prefs={appearance.reader}
              ask={aiOn && ai.pageSummaries}
              onPrefs={(r) => saveSettings({ appearance: { ...appearance, reader: r } })}
              onClose={() => setReader(null)}
              onGo={(u) => { setReader(null); void go(u, false); }}
              onSummarise={() => { setPanel("ask"); setQuick({ prompt: QUICK.summarise, url: reader.url, page: true }); }}
              onAsk={() => setPanel("ask")}
              onReadAloud={ra.available ? () => (ra.state.kind === "reader" ? ra.toggle() : void startReading()) : undefined}
              reading={ra.state.kind === "reader" && ra.state.status === "playing"}
            />
          ) : showStart ? (
            <StartPage
              searchBox={
                <SearchBox
                  className="lb-newtab-search"
                  placeholder={newTabPlaceholder(s.settings.searchUrl)}
                  known={pref(s.settings, "suggestions")}
                  tabs={spaceTabs}
                  bookmarks={s.bookmarks}
                  activeTab={s.activeTab}
                  ask={aiOn && ai.askInAddressBar}
                  live={live}
                  engineOn={!!s.settings.searchSuggest}
                  now={initial?.now}
                  seed={initial?.startQuery ? { text: initial.startQuery, history: initial.suggestions ?? initial.history, engine: initial.engine, inline: initial.inline } : undefined}
                  onGo={(q, newTab) => void go(q, newTab || !!tab)}
                  onSwitch={(id) => { setStartOpen(false); setSettingsAt(null); setStore(null); void apply(tabActivate(id)); }}
                  onCopied={(text) => flash(`Copied ${text}`)}
                />
              }
              history={recent}
              bookmarks={s.bookmarks}
              closed={s.closed ?? []}
              ask={aiOn}
              now={initial?.now}
              onGo={(q) => void go(q, !!tab)}
              onAsk={(prompt) => { setPanel("ask"); setQuick({ prompt, page: false }); }}
              onReopen={() => { setStartOpen(false); void apply(reopenClosed()); }}
              onImport={() => setPanel("import")}
              onHistory={() => setPanel("history")}
              backdrop={appearance.backdrop}
              widgets={appearance.newtabWidgets !== false}
              prefs={newTabOf(appearance)}
              noteSeed={initial?.noteSeed}
              weatherSeed={initial?.weatherSeed}
              hidden={appearance.newtabHidden}
              onHide={(key) => saveSettings({ appearance: { ...appearance, newtabHidden: [...(appearance.newtabHidden ?? []).filter((h) => h !== key), key].slice(-64) } })}
              onUnhideAll={() => saveSettings({ appearance: { ...appearance, newtabHidden: [] } })}
              customise={<NewTabLook value={appearance} open={initial?.lookOpen} onChange={(a) => saveSettings({ appearance: a })} onMore={() => setPanel("customise")} />}
            />
          ) : shownSplit && !live && area.w > 0 ? (
            // Parity: stand-ins where the core puts the two pages.
            <>
              {splitTiles({ ...area, x: 0, y: 0 }, shownSplit.ratio, members(shownSplit).length).map((r, i) => (
                <div key={i} className={`lb-split-mock${members(shownSplit)[i] === tab?.id ? " is-active" : ""}`} style={mockAt(r)}>
                  {i === 0 ? initial?.mockPage ?? null : initial?.mockPageRight ?? initial?.mockPage ?? null}
                </div>
              ))}
            </>
          ) : (
            // The real page is hidden while a tab is dragged over it; so is the stand-in.
            dragTab ? null : initial?.mockPage ?? null
          )}
          {shownSplit && tab && area.w > 0 && !overlay ? (
            <SplitDivider
              area={area}
              split={shownSplit}
              onRatio={(r) => {
                setRatio(clampRatio(r));
                if (!live) return;
                cancelAnimationFrame(ratioFrame.current);
                ratioFrame.current = requestAnimationFrame(() => void splitCmd("ratio", { tab: tab.id, ratio: r }).catch(quiet));
              }}
              onCommit={(r) => void apply(splitCmd("ratio", { tab: tab.id, ratio: r })).then(() => setRatio(null))}
            />
          ) : null}
          {dragTab && tab && dragTab !== tab.id && area.w > 0 ? (
            <SplitDropZone
              area={area}
              dragged={s.tabs.find((t) => t.id === dragTab) ?? null}
              onDrop={(side, id) => {
                setDragTab(null);
                const pair = pairFor(side, tab.id, id);
                if (pair) void apply(splitCmd("with", { tab: pair.left, other: pair.right }));
              }}
              onCancel={() => setDragTab(null)}
            />
          ) : null}
        </div>
      </main>


      {toastP.mounted ? (
        <div className="lb-toast" role="status" ref={toastP.ref}>
          {toastP.value}
          {toastAction && toastAction.text === toastP.value ? <button data-weight="medium" className="lb-toast-act" onClick={() => { toastAction.onClick(); setToast(null); }}>{toastAction.label}</button> : null}
        </div>
      ) : null}
      {launchP.mounted && launchP.value ? (
        <NewLauncher at={launchP.value} items={launchList} onPick={pickLaunch} onClose={closeLauncher} boxRef={launchP.ref} leaving={launchP.leaving} onHover={launchP.value.hover ? () => undefined : undefined} appIcon={(u, t) => <Avatar url={u} title={t} size={16} />} />
      ) : null}
      <CommandPalette
        open={palette}
        state={s}
        ctx={commandCtx(s, { bookmarked: view.bookmarked, aiOn, lastUsed })}
        recent={recentRef.current}
        unlocked={view.unlocked}
        live={live}
        seedHistory={initial?.history}
        seedQuery={initial?.palette}
        now={initial?.now}
        onClose={() => setPalette(false)}
        onPick={(o) => { setPalette(false); void performOutcome(o, paletteDeps).catch((e) => flash(String(e))); }}
      />
      <ShortcutsList open={keysOpen} onClose={() => setKeysOpen(false)} />
      <TabCycler
        open={!!cyc?.shown}
        tabs={(cyc?.ids ?? []).map((id) => s.tabs.find((t) => t.id === id)).filter((t): t is NonNullable<typeof t> => !!t)}
        index={cyc?.index ?? 0}
        onPick={(id) => { if (cycRef.current) cycRef.current = { ...cycRef.current, index: Math.max(0, cycRef.current.ids.indexOf(id)) }; cycleEnd(); }}
      />
      {magicAsk ? (
        <div className="lb-magic-ask" role="dialog" aria-label="Magic snip needs your OK">
          <ApprovalCard
            request={magicAsk.request}
            compact
            onApprove={async () => {
              const go = magicAsk.run;
              setMagicAsk(null);
              await go();
              return true;
            }}
            onDeny={() => setMagicAsk(null)}
          />
        </div>
      ) : null}
      {setupOpen ? (
        <BrowserSetup
          settings={s.settings}
          seed={initial?.setup}
          live={live}
          buttons={frameOf(appearance) === "unified" ? winButtons : null}
          onPreview={setSetupLook}
          onFinish={(next, from, pwFile) => {
            setSetupLook(null);
            setSetupDismissed(true);
            // Only what setup changed is saved, after anything still on its way.
            const delta = diffSettings(s.settings, next);
            setViewState((cur) => (cur ? { ...cur, state: { ...cur.state, settings: layPatch(cur.state.settings, delta) } } : cur));
            if (!live) return;
            void frameSettings.flush()
              .then(() => (delta ? settingsPatch(delta) : browserState()))
              .then(setView)
              .then(() => (from ? importRun(from.browser, from.profile, { bookmarks: true, history: true, tabs: true, spaces: true }).then(() => { flash(`Imported from ${from.label}. Remove it any time in Import.`); return browserState().then(setView); }) : undefined))
              .then(() =>
                pwFile
                  ? passwordsImport(pwFile.path).then((r) => {
                      const saved = `${r.total.toLocaleString()} ${r.total === 1 ? "password" : "passwords"} saved`;
                      // Sealed in Lens now: the plain-text file goes, unless setup was told to keep it.
                      if (pwFile.remove === false) return flash(saved);
                      return passwordsRemoveFile(pwFile.path)
                        .then(() => flash(`${saved}. ${pwFile.name} deleted.`))
                        .catch(() => flash(`${saved}. Delete ${pwFile.name} yourself with Shift+Delete.`));
                    })
                  : undefined,
              )
              .catch(oops("finish setting up Lens Browser"));
          }}
        />
      ) : null}
    </div>
  );
}

/** A local, at most ~5-second summary of the Glance page (2 sentences). */
async function glanceSummarise(set: (s: string | null) => void) {
  set("Reading…");
  try {
    const text = await glance("read");
    if (!text) return set("Nothing to summarise.");
    const { aiAsk, listenAiEvents, aiCancel } = await import("../ai/client");
    let out = "";
    let unlisten: (() => void) | null = null;
    const id = await aiAsk({ prompt: "Summarise this page in two short sentences.", context: { page_text: text.slice(0, 12000) }, provider: "local", allow_tools: false });
    const done = new Promise<void>((resolve) => {
      void listenAiEvents((ev) => {
        if (ev.payload.id !== id) return;
        if (ev.kind === "delta") {
          out += ev.payload.text;
          set(out);
        }
        if (ev.kind === "done") resolve();
      }).then((u) => (unlisten = u));
    });
    await Promise.race([done, new Promise((r) => setTimeout(r, 5000))]);
    void aiCancel(id).catch(quiet);
    (unlisten as (() => void) | null)?.();
    if (!out) set("No local model answered in time.");
  } catch (e) {
    set(String(e));
  }
}

export type { ImportSource };
