// The chat tab's page (Campton, 2026-12-07): the cosmic glass look of the new tab (SpaceField stars,
// layered matte panels with a lit top edge, no blur), a list of chats on the left sorted like other
// AI chat apps (Today, Yesterday, Previous 7 days…) with projects (folders of chats) and Files (kept
// on this PC), the conversation in the middle with Lens's chat box, and full-screen slides: an intro
// the first time, and connecting any model or subscription when no AI can answer yet.
// Model: lensTabModel.ts (tabs, chat groups), chats.ts (projects), chatFiles.ts, brain.ts.
// Plan: docs/plans/dia-parity.md §Chat tab.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  ArrowLeft, ArrowRight, Check, ChevronDown, ChevronRight, Code2, ExternalLink, FileText, Folder, FolderInput, FolderPlus, HardDrive, KeyRound,
  Layers, Plus, Search, ShieldCheck, SquarePen, Trash2, Upload, X,
} from "lucide-react";
import { aiCloudPresets, aiSetSecret, aiStatus, type AiStatus, type KeyedProvider } from "../ai/client";
import { openExternal } from "../ai/open";
import type { BrowserAi } from "./api";
import { brainOf, chatEngine, planReady, type Brain, type PlanStatus } from "./brain";
import { sizeOf, type ChatFile } from "./chatFiles";
import { chatTime, type ChatProject, type StoredChat } from "./chats";
import { ENGINES, OLLAMA_URL, engineOf, magicPatch, type EngineId } from "./hookups";
import { LensLogo } from "./LensLogo";
import { chatGroups } from "./lensTabModel";
import { FILE_ACCEPT, FILE_MAX, readableFile } from "./ask/mentions";
import { failText, quiet } from "./oops";
import { SpaceField } from "./SpaceField";
import "./chatPage.css";
import { ICON } from "./chatIcons";

const INTRO_KEY = "lens.browser.chatIntro.v1";
const introSeen = () => {
  try {
    return localStorage.getItem(INTRO_KEY) === "1";
  } catch {
    return true;
  }
};
const markIntroSeen = () => {
  try {
    localStorage.setItem(INTRO_KEY, "1");
  } catch {
    // Blocked storage: the intro may show again next time.
  }
};

/** Claude Code on this PC, for Claude on your Claude plan (no window; never reads a token). */
const planStatus = () => invoke<PlanStatus>("claude_plan_status");

/** What the browser's AI can use right now. `status` given (parity) = no live reads; `plan`
 *  given (parity) = Claude Code's state to show. `withPlan` false skips checking Claude Code. */
export function useBrain(ai: BrowserAi, status?: AiStatus | null, withPlan = true, plan?: PlanStatus | null) {
  const [st, setSt] = useState<AiStatus | null>(status ?? null);
  const [keys, setKeys] = useState<Partial<Record<KeyedProvider, boolean>>>({});
  const [cc, setCc] = useState<PlanStatus | null>(plan ?? null);
  const refresh = useCallback(() => {
    if (status !== undefined) return;
    aiStatus()
      .then((s) => {
        setSt(s);
        // Only when the chat answers on your Claude plan: ask Claude Code whether it's signed in.
        if (withPlan && chatEngine(s, ai.engine) === "claude-code") planStatus().then(setCc).catch(quiet);
      })
      .catch(quiet);
    aiCloudPresets()
      .then((ps) => setKeys((k) => ({ ...k, ...Object.fromEntries(ps.map((p) => [p.id, !!p.has_key])) })))
      .catch(quiet);
  }, [status, withPlan, ai.engine]);
  useEffect(() => {
    refresh();
    if (status !== undefined) return;
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh, status]);
  const all = { ...keys, claude: !!st?.providers.find((p) => p.kind === "claude")?.has_key };
  /** Asks Claude Code again (the plan setup's Check again, and after Sign in). */
  const checkPlan = useCallback(() => {
    if (status !== undefined) return Promise.resolve();
    return planStatus().then(setCc).catch(quiet);
  }, [status]);
  const shownPlan = plan !== undefined ? plan : cc;
  return { brain: brainOf(st, ai.engine, all, shownPlan), status: st, keys: all, plan: shownPlan, refresh, checkPlan };
}

interface Props {
  chats: StoredChat[];
  projects: ChatProject[];
  files: ChatFile[];
  /** The chat this tab shows. */
  activeId: string | null;
  now?: number;
  ai: BrowserAi;
  onAi(v: BrowserAi): void;
  /** Parity: the AI status to show instead of reading it. */
  status?: AiStatus | null;
  /** Parity: show the first-time intro (live reads this PC's flag). */
  intro?: boolean;
  /** Parity: Claude Code's state for Claude on your plan (live asks Claude Code). */
  plan?: PlanStatus | null;
  onPick(id: string): void;
  /** A new chat; in a project when one is given. */
  onNew(project?: string): void;
  /** A new project; `chat` is filed in it straight away. */
  onNewProject(name: string, chat?: string): void;
  onFileChat(chatId: string, project: string | null): void;
  onToggleProject(id: string): void;
  onRemoveProject(id: string): void;
  onAttachFile(f: ChatFile): void;
  onAddFiles(files: { name: string; text: string }[]): void;
  onRemoveFile(name: string): void;
  /** Settings › AI. */
  onAiSettings(): void;
  away: boolean;
  /** The chat itself (AgentPanel slots). */
  children: React.ReactNode;
}

export function ChatPage(p: Props) {
  const { brain, status, keys, plan, refresh, checkPlan } = useBrain(p.ai, p.status, true, p.plan);
  const [find, setFind] = useState("");
  const [later, setLater] = useState(false);
  const [slides, setSlides] = useState<"intro" | "connect" | null>(null);
  const [intro, setIntro] = useState(() => p.intro ?? (p.status === undefined ? !introSeen() : false));
  const [view, setView] = useState<"chats" | "files">("chats");
  const [naming, setNaming] = useState<string | null>(null);
  const [moving, setMoving] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const loose = useMemo(() => p.chats.filter((c) => !c.project || !p.projects.some((x) => x.id === c.project)), [p.chats, p.projects]);
  const groups = useMemo(() => chatGroups(loose, p.now, find), [loose, p.now, find]);
  const q = find.trim().toLowerCase();
  const needsBrain = !brain.ready && brain.why !== "unknown";
  const shown = slides ?? (intro ? "intro" : needsBrain && !later ? "connect" : null);
  const title = p.chats.find((c) => c.id === p.activeId)?.title ?? "New chat";
  const closeSlides = () => {
    setSlides(null);
    setLater(true);
    setIntro(false);
    markIntroSeen();
    refresh();
  };

  const chatRow = (c: StoredChat, nested = false) => (
    <div key={c.id} className={`lb-cp-chatrow${nested ? " is-nested" : ""}`}>
      <button
        data-weight="light"
        className={`lb-cp-chat${c.id === p.activeId ? " is-active" : ""}`}
        aria-current={c.id === p.activeId ? "page" : undefined}
        onClick={() => p.onPick(c.id)}
      >
        <span className="lb-cp-chat-title">{c.title}</span>
        <span className="lb-cp-chat-time">{chatTime(c.at, p.now)}</span>
      </button>
      <button data-weight="light" className="lb-cp-move" aria-label={`Move ${c.title} to a project`} aria-expanded={moving === c.id} onClick={() => setMoving(moving === c.id ? null : c.id)}>
        <FolderInput size={ICON.sm} />
      </button>
      {moving === c.id ? (
        <div className="lb-cp-menu" role="menu" aria-label="Move to project" onKeyDown={(e) => { if (e.key === "Escape") setMoving(null); }}>
          {p.projects.map((x) => (
            <button key={x.id} data-weight="light" role="menuitem" className={c.project === x.id ? "is-on" : undefined} onClick={() => { p.onFileChat(c.id, x.id); setMoving(null); }}>
              <Folder size={ICON.sm} /> {x.name}
            </button>
          ))}
          <button data-weight="light" role="menuitem" onClick={() => { setMoving(null); setNaming(`move:${c.id}`); }}><FolderPlus size={ICON.sm} /> New project</button>
          {c.project ? <button data-weight="light" role="menuitem" onClick={() => { p.onFileChat(c.id, null); setMoving(null); }}><X size={ICON.sm} /> Take out of project</button> : null}
        </div>
      ) : null}
    </div>
  );

  const addFiles = async (list: FileList | null) => {
    if (!list?.length) return;
    const read: { name: string; text: string }[] = [];
    for (const f of Array.from(list).slice(0, 8)) {
      if (!readableFile(f.name, f.type)) continue;
      try {
        read.push({ name: f.name.slice(0, 80), text: (await f.text()).slice(0, FILE_MAX) });
      } catch {
        // A file that can't be read is left out.
      }
    }
    if (read.length) p.onAddFiles(read);
  };

  return (
    <section className={`lb-chatview lb-cp${p.away ? " is-away" : ""}`} aria-label="Lens chat" aria-hidden={p.away || undefined}>
      <SpaceField seed={11} />
      {shown ? (
        <BrainSlides
          ai={p.ai}
          onAi={p.onAi}
          status={status}
          keys={keys}
          plan={plan}
          checkPlan={checkPlan}
          brain={brain}
          start={shown === "intro" ? "hello" : "how"}
          onDone={closeSlides}
          onLater={closeSlides}
          refresh={refresh}
        />
      ) : (
        <>
          <aside className="lb-cp-list" aria-label="Chats">
            <div className="lb-cp-list-head">
              <span className="lb-cp-list-title">Chats</span>
              <button data-weight="medium" className="lb-cp-new" onClick={() => p.onNew()}><SquarePen size={ICON.sm} /> New chat</button>
            </div>
            <label className="lb-cp-find">
              <Search size={ICON.sm} aria-hidden />
              <input value={find} onChange={(e) => setFind(e.target.value)} placeholder={view === "files" ? "Search files" : "Search chats"} aria-label={view === "files" ? "Search files" : "Search chats"} spellCheck={false} />
            </label>
            <div className="lb-cp-nav">
              <button data-weight="light" className={`lb-cp-navrow${view === "files" ? " is-active" : ""}`} aria-pressed={view === "files"} onClick={() => setView(view === "files" ? "chats" : "files")}>
                <FileText size={ICON.sm} /> Files {p.files.length ? <span className="lb-cp-count">{p.files.length}</span> : null}
              </button>
              <button data-weight="light" className="lb-cp-navrow" onClick={() => { setView("chats"); setNaming("new"); }}>
                <FolderPlus size={ICON.sm} /> New project
              </button>
            </div>
            {naming ? (
              <form
                className="lb-cp-naming"
                onSubmit={(e) => {
                  e.preventDefault();
                  const name = new FormData(e.currentTarget).get("name");
                  if (typeof name === "string" && name.trim()) p.onNewProject(name, naming.startsWith("move:") ? naming.slice(5) : undefined);
                  setNaming(null);
                }}
              >
                <Folder size={ICON.sm} aria-hidden />
                <input name="name" autoFocus maxLength={40} placeholder="Project name" aria-label="Project name" onKeyDown={(e) => { if (e.key === "Escape") setNaming(null); }} onBlur={(e) => { if (!e.currentTarget.value.trim()) setNaming(null); }} />
              </form>
            ) : null}

            {view === "files" ? (
              <div className="lb-cp-files">
                <p className="lb-cp-note"><ShieldCheck size={ICON.sm} aria-hidden /> Files stay on this PC. A file only leaves it when you send an ask with it, and only to the AI you picked.</p>
                <button data-weight="light" className="lb-cp-navrow is-add" onClick={() => fileRef.current?.click()}><Upload size={ICON.sm} /> Add files</button>
                <input ref={fileRef} type="file" multiple hidden accept={FILE_ACCEPT} onChange={(e) => { void addFiles(e.target.files); e.target.value = ""; }} />
                <div className="lb-cp-groups">
                  {p.files.filter((f) => !q || f.name.toLowerCase().includes(q)).map((f) => (
                    <div key={f.name} className="lb-cp-chatrow">
                      <button data-weight="light" className="lb-cp-chat lb-cp-file" onClick={() => p.onAttachFile(f)}>
                        <FileText size={ICON.sm} className="lb-cp-file-mark" aria-hidden />
                        <span className="lb-cp-chat-title">{f.name}</span>
                        <span className="lb-cp-chat-time">{sizeOf(f.text)}</span>
                      </button>
                      <button data-weight="light" className="lb-cp-move" aria-label={`Remove ${f.name}`} onClick={() => p.onRemoveFile(f.name)}><Trash2 size={ICON.sm} /></button>
                    </div>
                  ))}
                  {p.files.length ? null : <p className="lb-cp-none">Files you add to a chat show here. Pick one to add it to your next ask.</p>}
                </div>
              </div>
            ) : (
              <nav className="lb-cp-groups">
                {p.projects.length ? (
                  <div className="lb-cp-group" role="group" aria-label="Projects">
                    <div className="lb-cp-group-label">Projects</div>
                    {p.projects.map((x) => {
                      const inside = p.chats.filter((c) => c.project === x.id && (!q || c.title.toLowerCase().includes(q)));
                      const open = x.open || (!!q && inside.length > 0);
                      return (
                        <div key={x.id} className="lb-cp-project">
                          <div className="lb-cp-chatrow">
                            <button data-weight="light" className="lb-cp-chat lb-cp-folder" aria-expanded={open} onClick={() => p.onToggleProject(x.id)}>
                              {open ? <ChevronDown size={ICON.sm} aria-hidden /> : <ChevronRight size={ICON.sm} aria-hidden />}
                              <Folder size={ICON.sm} className="lb-cp-folder-mark" aria-hidden />
                              <span className="lb-cp-chat-title">{x.name}</span>
                              <span className="lb-cp-chat-time">{inside.length}</span>
                            </button>
                            <button data-weight="light" className="lb-cp-move" aria-label={`New chat in ${x.name}`} onClick={() => p.onNew(x.id)}><Plus size={ICON.sm} /></button>
                          </div>
                          {open ? (
                            <>
                              {inside.map((c) => chatRow(c, true))}
                              {inside.length ? null : (
                                <p className="lb-cp-none is-nested">
                                  No chats yet.{" "}
                                  <button data-weight="light" className="lb-cp-link" onClick={() => p.onRemoveProject(x.id)}>Remove project</button>
                                </p>
                              )}
                            </>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                ) : null}
                {groups.map((g) => (
                  <div key={g.label} className="lb-cp-group" role="group" aria-label={g.label}>
                    <div className="lb-cp-group-label">{g.label}</div>
                    {g.chats.map((c) => chatRow(c))}
                  </div>
                ))}
                {groups.length || p.projects.length ? null : <p className="lb-cp-none">{find ? `No chat matches “${find}”.` : "Your chats with Lens show here."}</p>}
              </nav>
            )}
          </aside>
          <div className="lb-cp-main">
            <header className="lb-cp-head">
              <span className="lb-cp-title">{title}</span>
              <button data-weight="light" className={`lb-cp-brain${brain.ready ? "" : " is-off"}`} onClick={() => (brain.ready ? p.onAiSettings() : setSlides("connect"))}>
                <span className="lb-cp-brain-dot" aria-hidden />
                {brain.ready ? `${brain.name}${brain.local ? " · on this PC" : ""}` : "Connect an AI"}
              </button>
            </header>
            <div className="lb-cp-col">{p.children}</div>
          </div>
        </>
      )}
    </section>
  );
}

// ---- Full-screen slides: what Lens chat is, then connect any model or subscription.

/** One click for a model on this PC: Ollama downloads Lens's suggested model (ai_local_pull). */
function GetModel({ onReady }: { onReady(): void }) {
  const [pull, setPull] = useState<{ pct: number | null; error?: string; done?: boolean } | null>(null);
  useEffect(() => {
    let un: (() => void) | null = null;
    let alive = true;
    void import("@tauri-apps/api/event")
      .then(({ listen }) =>
        listen<{ completed: number; total: number; done: boolean; error?: string | null }>("lens://ai/local-pull", (e) => {
          const { completed, total, done, error } = e.payload;
          if (done) {
            setPull({ pct: error ? null : 100, error: error ?? undefined, done: true });
            if (!error) onReady();
            return;
          }
          setPull({ pct: total > 0 ? Math.round((completed / total) * 100) : null });
        }),
      )
      .then((u) => (alive ? (un = u) : u()))
      .catch(quiet);
    return () => {
      alive = false;
      un?.();
    };
  }, [onReady]);
  const start = () => {
    setPull({ pct: null });
    invoke("ai_local_pull", { model: null }).catch((e) => setPull({ pct: null, error: String(e), done: true }));
  };
  const working = !!pull && !pull.done;
  return (
    <>
      <button data-weight="heavy" type="button" className="lb-btn" disabled={working} onClick={start}>
        {working ? (pull?.pct != null ? `Getting the model · ${pull.pct}%` : "Getting the model…") : pull?.done && !pull.error ? "Model ready" : "Get a model"}
      </button>
      {pull?.error ? <p className="lb-cp-error" role="alert">{pull.error}</p> : null}
    </>
  );
}

/** The command that installs Claude Code on Windows (code.claude.com/docs/en/setup, WinGet). */
export const CLAUDE_CODE_WINGET = "winget install Anthropic.ClaudeCode";
const CLAUDE_CODE_SETUP_URL = "https://code.claude.com/docs/en/setup";

/** Lens chat's setup for Claude on your Claude plan (ORION, 2026-12-09: "make user setup simple
 *  and in-line"): two steps, each ticks itself off, then Claude answers in the chat. Lens never
 *  sees the sign-in: Claude Code's own sign-in opens in its own window. */
function PlanSetup({ plan, check, onError }: { plan: PlanStatus | null; check(): Promise<void>; onError(e: string | null): void }) {
  const [copied, setCopied] = useState(false);
  const [checking, setChecking] = useState(false);
  const installed = !!plan?.installed;
  const signed = !!plan && (plan.signedIn || plan.otherSignIn);
  const again = async () => {
    setChecking(true);
    onError(null);
    try {
      await check();
    } finally {
      setChecking(false);
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(CLAUDE_CODE_WINGET);
      setCopied(true);
    } catch {
      onError("Couldn't copy. Select the command and copy it.");
    }
  };
  const signIn = async () => {
    onError(null);
    try {
      await invoke("claude_plan_sign_in");
    } catch (err) {
      onError(failText("open Claude Code's sign-in", err));
    }
  };
  return (
    <>
      <h1>{installed && signed ? "Claude is ready" : "Use your Claude plan"}</h1>
      <p className="lb-cp-lead">Claude answers right here, on your Claude plan. Lens runs your own Claude Code for it with its tools off, so it can only talk.</p>
      <ol className="lb-cp-points lb-cp-plansteps" aria-live="polite">
        <li className={installed ? "is-done" : undefined}>
          <span className="lb-cp-stepmark" aria-hidden>{installed ? <Check size={ICON.sm} /> : "1"}</span>
          <span className="lb-cp-stepbody">
            <b>{installed ? "Claude Code is on this PC" : "Get Claude Code"}</b>
            {installed ? null : (
              <>
                <span>Paste this in Terminal, press Enter, then come back.</span>
                <span className="lb-cp-cmd">
                  <code>{CLAUDE_CODE_WINGET}</code>
                  <button data-weight="light" type="button" className="lb-btn" onClick={() => void copy()}>{copied ? <><Check size={ICON.sm} /> Copied</> : "Copy"}</button>
                  <button data-weight="light" type="button" className="lb-btn lb-btn-ghost" onClick={() => openExternal(CLAUDE_CODE_SETUP_URL)}>Other ways <ExternalLink size={ICON.sm} /></button>
                </span>
                {plan?.npmOnly ? <span className="lb-cp-small">Lens found Claude Code from npm, which it can't start. Install it with the command above.</span> : null}
              </>
            )}
          </span>
        </li>
        <li className={signed ? "is-done" : undefined}>
          <span className="lb-cp-stepmark" aria-hidden>{signed ? <Check size={ICON.sm} /> : "2"}</span>
          <span className="lb-cp-stepbody">
            <b>{signed ? (plan?.signedIn ? "Signed in with your Claude plan" : "Signed in") : "Sign in with your Claude plan"}</b>
            {signed ? null : (
              <>
                <span>A Claude Code window opens. Sign in there in your browser, then come back. Lens never sees your sign-in.</span>
                <span className="lb-cp-cmd">
                  <button data-weight="light" type="button" className="lb-btn" disabled={!installed} onClick={() => void signIn()}>Sign in</button>
                </span>
              </>
            )}
          </span>
        </li>
      </ol>
      <p className="lb-cp-small">
        {installed && signed ? "Answers count toward your Claude plan's usage." : "Claude Code needs Claude Pro or higher."}{" "}
        {installed && signed ? null : (
          <button data-weight="light" type="button" className="lb-cp-link" disabled={checking} onClick={() => void again()}>{checking ? "Checking…" : "Check again"}</button>
        )}
      </p>
    </>
  );
}

type Step = "hello" | "how" | "connect" | "done";
type Path = "local" | "key" | "plan";

function BrainSlides(p: {
  ai: BrowserAi;
  onAi(v: BrowserAi): void;
  status: AiStatus | null;
  keys: Partial<Record<KeyedProvider, boolean>>;
  plan: PlanStatus | null;
  checkPlan(): Promise<void>;
  brain: Brain;
  start: "hello" | "how";
  onDone(): void;
  onLater(): void;
  refresh(): void;
}) {
  // Only a setting in the way (Magic off, Local only), or Claude Code still to set up for your
  // Claude plan: straight to that AI's card, where Use turns the setting on.
  const fixing = !p.brain.ready && (p.brain.why === "magic-off" || p.brain.why === "local-only" || p.brain.why === "plan-setup") && p.brain.engine ? p.brain.engine : null;
  const fixEngine = fixing ? engineOf(fixing) : null;
  const [step, setStep] = useState<Step>(fixing && p.start === "how" ? "connect" : p.start);
  const [path, setPath] = useState<Path>(fixEngine ? (fixEngine.plan ? "plan" : fixEngine.provider === "local" ? "local" : "key") : "local");
  const [pick, setPick] = useState<EngineId>(fixEngine && fixEngine.provider !== "local" ? fixEngine.id : "claude");
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const steps: Step[] = ["hello", "how", "connect", "done"];
  const at = steps.indexOf(step);
  const e = engineOf(path === "local" ? "local" : path === "plan" ? "claude-code" : pick);
  const localUp = !!p.status?.providers.some((x) => x.kind === "local" && x.available);
  const hasKey = !!(e.key && p.keys[e.key]);
  const keyed = ENGINES.filter((x) => x.key);
  const planOk = planReady(p.plan);
  // On the plan card, Claude Code's state is checked as soon as the card shows.
  const { checkPlan } = p;
  useEffect(() => {
    if (step === "connect" && path === "plan") void checkPlan();
  }, [step, path, checkPlan]);

  const use = async () => {
    setError(null);
    setBusy(true);
    try {
      if (e.plan && !planOk) {
        await p.checkPlan();
        setError(p.plan?.installed ? "Sign in to Claude Code first, then press Check again." : "Get Claude Code first, then press Check again.");
        return;
      }
      if (e.key && key.trim()) {
        await aiSetSecret(e.key, key.trim());
        setKey("");
      } else if (e.key && !hasKey) {
        setError(`Paste your ${e.keyName} first.`);
        return;
      } else if (e.provider === "local" && !localUp) {
        p.refresh();
        setError("Lens can't find a model on this PC yet. Open Ollama, then try again.");
        return;
      }
      const magic = { enabled: !!p.status && p.status.active !== "off", privacy: p.status?.privacy ?? "local_only" };
      const patch = magicPatch(e.id, magic);
      if (patch) await invoke("save_config_patch_cmd", { patch: { ai: patch } });
      p.onAi({ ...p.ai, engine: e.id });
      setStep("done");
    } catch (err) {
      setError(failText(`use ${e.name}`, err));
    } finally {
      setBusy(false);
      p.refresh();
    }
  };

  const ready = p.brain.ready;
  return (
    <div className="lb-cp-slides" role="dialog" aria-label="Lens chat">
      <div className="lb-cp-slide" key={step}>
        {step === "hello" ? (
          <>
            <LensLogo size={64} className="lb-cp-hero" />
            <h1>Welcome to Lens chat</h1>
            <p className="lb-cp-lead">Ask about your pages, keep chats in projects, and get code written.</p>
            <div className="lb-cp-tour">
              <div className="lb-cp-tour-card"><Layers size={ICON.lg} /><b>Your pages and tabs</b><span>Ask about the open page. Type @ to add tabs, files or History.</span></div>
              <div className="lb-cp-tour-card"><Folder size={ICON.lg} /><b>Projects</b><span>Keep chats about one thing together, on the left.</span></div>
              <div className="lb-cp-tour-card"><Code2 size={ICON.lg} /><b>Code</b><span>/code, /fix and /review. Attach code files, save code blocks.</span></div>
              <div className="lb-cp-tour-card"><Upload size={ICON.lg} /><b>Files</b><span>Add files once. Pick one to add it to an ask.</span></div>
            </div>
          </>
        ) : step === "how" ? (
          <>
            <h1>How should Lens answer?</h1>
            <p className="lb-cp-lead">Use a model on this PC, a key from any provider, or the AI plan you already pay for.</p>
            <div className="lb-cp-paths" role="radiogroup" aria-label="How Lens answers">
              {([
                ["local", HardDrive, "On this PC", "Free and private. Pages never leave it.", "Ollama or LM Studio"],
                ["key", KeyRound, "With a key", "Answers right here, billed by the provider.", "Claude, ChatGPT, Gemini, OpenRouter, Groq, Mistral"],
                ["plan", Layers, "With your Claude plan", "Claude answers right here, on the plan you already pay for.", "Claude Pro or higher"],
              ] as const).map(([id, Icon, name, sub, tag]) => (
                <button key={id} data-weight="medium" role="radio" aria-checked={path === id} className={`lb-cp-engine lb-cp-path${path === id ? " is-on" : ""}`} onClick={() => { setPath(id); setError(null); }}>
                  <Icon size={ICON.lg} className="lb-cp-path-mark" aria-hidden />
                  <span className="lb-cp-engine-name">{name}</span>
                  <span className="lb-cp-engine-sub">{sub}</span>
                  <span className="lb-cp-path-tag">{tag}</span>
                </button>
              ))}
            </div>
          </>
        ) : step === "connect" ? (
          path === "key" ? (
            <>
              <h1>Pick a provider</h1>
              <p className="lb-cp-lead">{hasKey ? `Your ${e.keyName} is saved. Lens is ready to use ${e.name}.` : `Paste your ${e.keyName}. It stays encrypted on this PC.`}</p>
              <div className="lb-cp-chips" role="radiogroup" aria-label="Provider">
                {keyed.map((x) => (
                  <button key={x.id} data-weight="light" role="radio" aria-checked={pick === x.id} className={`lb-cp-start${pick === x.id ? " is-on" : ""}`} onClick={() => { setPick(x.id); setKey(""); setError(null); }}>
                    {x.name}{x.key && p.keys[x.key] ? <Check size={ICON.sm} aria-label="key saved" /> : null}
                  </button>
                ))}
              </div>
              <p className="lb-cp-small">{e.sub}</p>
              {hasKey ? null : (
                <form className="lb-cp-keyform" onSubmit={(ev) => { ev.preventDefault(); void use(); }}>
                  <input className="lb-input" type="password" autoComplete="off" spellCheck={false} aria-label={e.keyName} placeholder={e.keyName} value={key} onChange={(ev) => setKey(ev.target.value)} autoFocus />
                  <button data-weight="light" type="button" className="lb-btn" onClick={() => e.keyUrl && openExternal(e.keyUrl)}>Get a key <ExternalLink size={ICON.sm} /></button>
                </form>
              )}
            </>
          ) : path === "plan" ? (
            <PlanSetup plan={p.plan} check={p.checkPlan} onError={setError} />
          ) : (
            <>
              <h1>{localUp ? "A model is ready" : "Get a model on this PC"}</h1>
              <p className="lb-cp-lead">{localUp ? "Lens found a model on this PC. Pages never leave it." : "Get Ollama, then Lens gets a model for you. Pages never leave this PC."}</p>
              {localUp ? null : (
                <ol className="lb-cp-points is-steps">
                  <li>Get Ollama and open it</li>
                  <li>Press Get a model. Ollama downloads it (about 2.5 GB)</li>
                </ol>
              )}
              {localUp ? null : (
                <div className="lb-cp-row">
                  <button data-weight="light" type="button" className="lb-btn" onClick={() => openExternal(OLLAMA_URL)}>Get Ollama <ExternalLink size={ICON.sm} /></button>
                  <GetModel onReady={p.refresh} />
                </div>
              )}
            </>
          )
        ) : (
          <>
            <span className="lb-cp-check" aria-hidden><Check size={26} /></span>
            <h1>You're set</h1>
            <p className="lb-cp-lead">{path === "plan" ? "Claude answers right here, on your Claude plan. Try “Summarise this page”, or type @ to add a tab." : "Lens chat is ready. Try “Summarise this page”, /code, or type @ to add a tab."}</p>
          </>
        )}
        {error ? <p className="lb-cp-error" role="alert">{error}</p> : null}
      </div>

      <footer className="lb-cp-slides-foot">
        {step === "hello" || step === "done" || (step === "how" && p.start === "how") ? (
          <button data-weight="light" className="lb-btn lb-btn-ghost" onClick={p.onLater}>{step === "done" ? "Close" : ready ? "Skip" : "Set up later"}</button>
        ) : (
          <button data-weight="light" className="lb-btn lb-btn-ghost" onClick={() => setStep(steps[at - 1])}><ArrowLeft size={ICON.sm} /> Back</button>
        )}
        <span className="lb-cp-dots" aria-label={`Step ${at + 1} of ${steps.length}`}>
          {steps.map((x, i) => <span key={x} className={`lb-cp-dot${i === at ? " is-on" : i < at ? " is-past" : ""}`} />)}
        </span>
        {step === "hello" ? (
          ready ? (
            <span className="lb-cp-foot-keys">
              <button data-weight="light" className="lb-btn" onClick={() => setStep("how")}>Change AI</button>
              <button data-weight="heavy" className="lb-btn lb-btn-primary" autoFocus onClick={p.onDone}>Start chatting <ArrowRight size={ICON.sm} /></button>
            </span>
          ) : (
            <button data-weight="heavy" className="lb-btn lb-btn-primary" autoFocus onClick={() => setStep("how")}>Connect an AI <ArrowRight size={ICON.sm} /></button>
          )
        ) : step === "how" ? (
          <button data-weight="heavy" className="lb-btn lb-btn-primary" onClick={() => setStep("connect")}>Next <ArrowRight size={ICON.sm} /></button>
        ) : step === "connect" ? (
          <button data-weight="heavy" className="lb-btn lb-btn-primary" disabled={busy || (path === "key" && !hasKey && !key.trim()) || (path === "plan" && !planOk)} onClick={() => void use()}>
            {path === "plan" ? "Use Claude" : path === "key" && !hasKey ? "Save and use" : `Use ${e.name}`}
          </button>
        ) : (
          <button data-weight="heavy" className="lb-btn lb-btn-primary" autoFocus onClick={p.onDone}>Start chatting <ArrowRight size={ICON.sm} /></button>
        )}
      </footer>
    </div>
  );
}
