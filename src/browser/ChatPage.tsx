// The chat tab's page (Campton, 2026-12-07): the cosmic glass look of the new tab (SpaceField stars,
// layered matte panels with a lit top edge, no blur), a list of chats on the left sorted like other
// AI chat apps (Today, Yesterday, Previous 7 days…), the conversation in the middle with Lens's chat
// box, and, when no AI is connected yet, a few full-screen slides that connect one.
// Model: lensTabModel.ts (tabs, chat groups), brain.ts (is an AI connected). Plan: docs/plans/dia-parity.md §Chat tab.
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { ArrowLeft, ArrowRight, Check, ExternalLink, Search, SquarePen } from "lucide-react";
import { aiCloudPresets, aiSetSecret, aiStatus, type AiStatus, type KeyedProvider } from "../ai/client";
import { openExternal } from "../ai/open";
import type { BrowserAi } from "./api";
import { brainOf, type Brain } from "./brain";
import { chatTime, type StoredChat } from "./chats";
import { ENGINES, OLLAMA_URL, engineOf, magicPatch, type EngineId } from "./hookups";
import { LensLogo } from "./LensLogo";
import { chatGroups } from "./lensTabModel";
import { failText, quiet } from "./oops";
import { SpaceField } from "./SpaceField";
import "./chatPage.css";

/** What the browser's AI can use right now. `status` given (parity) = no live reads. */
export function useBrain(ai: BrowserAi, status?: AiStatus | null) {
  const [st, setSt] = useState<AiStatus | null>(status ?? null);
  const [keys, setKeys] = useState<Partial<Record<KeyedProvider, boolean>>>({});
  const refresh = useCallback(() => {
    if (status !== undefined) return;
    aiStatus().then(setSt).catch(quiet);
    aiCloudPresets()
      .then((ps) => setKeys((k) => ({ ...k, openai: !!ps.find((p) => p.id === "openai")?.has_key, gemini: !!ps.find((p) => p.id === "gemini")?.has_key })))
      .catch(quiet);
  }, [status]);
  useEffect(() => {
    refresh();
    if (status !== undefined) return;
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh, status]);
  const all = { ...keys, claude: !!st?.providers.find((p) => p.kind === "claude")?.has_key };
  return { brain: brainOf(st, ai.engine, all), status: st, keys: all, refresh };
}

interface Props {
  chats: StoredChat[];
  /** The chat this tab shows. */
  activeId: string | null;
  now?: number;
  ai: BrowserAi;
  onAi(v: BrowserAi): void;
  /** Parity: the AI status to show instead of reading it. */
  status?: AiStatus | null;
  onPick(id: string): void;
  onNew(): void;
  /** Settings › AI. */
  onAiSettings(): void;
  away: boolean;
  /** The chat itself (AgentPanel slots). */
  children: React.ReactNode;
}

export function ChatPage(p: Props) {
  const { brain, status, keys, refresh } = useBrain(p.ai, p.status);
  const [find, setFind] = useState("");
  const [later, setLater] = useState(false);
  const [slides, setSlides] = useState(false);
  const groups = useMemo(() => chatGroups(p.chats, p.now, find), [p.chats, p.now, find]);
  const needsBrain = !brain.ready && brain.why !== "unknown";
  const showSlides = slides || (needsBrain && !later);
  const title = p.chats.find((c) => c.id === p.activeId)?.title ?? "New chat";

  return (
    <section className={`lb-chatview lb-cp${p.away ? " is-away" : ""}`} aria-label="Lens chat" aria-hidden={p.away || undefined}>
      <SpaceField seed={11} />
      {showSlides ? (
        <BrainSlides
          ai={p.ai}
          onAi={p.onAi}
          status={status}
          keys={keys}
          brain={brain}
          onDone={() => { setSlides(false); setLater(true); refresh(); }}
          onLater={() => { setSlides(false); setLater(true); }}
          refresh={refresh}
        />
      ) : (
        <>
          <aside className="lb-cp-list" aria-label="Chats">
            <div className="lb-cp-list-head">
              <span className="lb-cp-list-title">Chats</span>
              <button data-weight="medium" className="lb-cp-new" onClick={p.onNew}><SquarePen size={14} /> New chat</button>
            </div>
            <label className="lb-cp-find">
              <Search size={13} aria-hidden />
              <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search chats" aria-label="Search chats" spellCheck={false} />
            </label>
            <nav className="lb-cp-groups">
              {groups.length ? (
                groups.map((g) => (
                  <div key={g.label} className="lb-cp-group" role="group" aria-label={g.label}>
                    <div className="lb-cp-group-label">{g.label}</div>
                    {g.chats.map((c) => (
                      <button
                        data-weight="light"
                        key={c.id}
                        className={`lb-cp-chat${c.id === p.activeId ? " is-active" : ""}`}
                        aria-current={c.id === p.activeId ? "page" : undefined}
                        onClick={() => p.onPick(c.id)}
                      >
                        <span className="lb-cp-chat-title">{c.title}</span>
                        <span className="lb-cp-chat-time">{chatTime(c.at, p.now)}</span>
                      </button>
                    ))}
                  </div>
                ))
              ) : (
                <p className="lb-cp-none">{find ? `No chat matches “${find}”.` : "Your chats with Lens show here."}</p>
              )}
            </nav>
          </aside>
          <div className="lb-cp-main">
            <header className="lb-cp-head">
              <span className="lb-cp-title">{title}</span>
              <button data-weight="light" className={`lb-cp-brain${brain.ready ? "" : " is-off"}`} onClick={() => (brain.ready ? p.onAiSettings() : setSlides(true))}>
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

// ---- Full-screen slides: connect an AI in three steps.

type Step = "hello" | "pick" | "connect" | "done";

function BrainSlides(p: {
  ai: BrowserAi;
  onAi(v: BrowserAi): void;
  status: AiStatus | null;
  keys: Partial<Record<KeyedProvider, boolean>>;
  brain: Brain;
  onDone(): void;
  onLater(): void;
  refresh(): void;
}) {
  const [step, setStep] = useState<Step>("hello");
  const [pick, setPick] = useState<EngineId>("local");
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const steps: Step[] = ["hello", "pick", "connect", "done"];
  const at = steps.indexOf(step);
  const e = engineOf(pick);
  const localUp = !!p.status?.providers.some((x) => x.kind === "local" && x.available);
  const hasKey = !!(e.key && p.keys[e.key]);

  const use = async () => {
    setError(null);
    setBusy(true);
    try {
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

  return (
    <div className="lb-cp-slides" role="dialog" aria-label="Connect an AI to Lens chat">
      <div className="lb-cp-slide" key={step}>
        {step === "hello" ? (
          <>
            <LensLogo size={64} className="lb-cp-hero" />
            <h1>Chat with Lens</h1>
            <p className="lb-cp-lead">Ask about the page you're on, compare your tabs, or hand Lens a task.</p>
            <ul className="lb-cp-points">
              <li><b>@</b> adds open tabs, a file or your History</li>
              <li><b>/</b> runs a skill, like Summarise or Compare tabs</li>
              <li><b>Tasks</b> wait for you before Lens submits a form or pays</li>
            </ul>
            <p className="lb-cp-small">First, pick the AI that answers. It takes a minute.</p>
          </>
        ) : step === "pick" ? (
          <>
            <h1>Who answers?</h1>
            <p className="lb-cp-lead">Pick one. You can change it any time in Settings › AI.</p>
            <div className="lb-cp-engines" role="radiogroup" aria-label="AI">
              {ENGINES.map((x) => (
                <button
                  key={x.id}
                  data-weight="medium"
                  role="radio"
                  aria-checked={pick === x.id}
                  className={`lb-cp-engine${pick === x.id ? " is-on" : ""}`}
                  onClick={() => { setPick(x.id); setError(null); }}
                >
                  <span className="lb-cp-engine-name">{x.name}{x.id === "local" ? <span className="lb-cp-tag">Private</span> : null}</span>
                  <span className="lb-cp-engine-sub">{x.sub}</span>
                </button>
              ))}
            </div>
          </>
        ) : step === "connect" ? (
          e.key ? (
            <>
              <h1>Add your {e.keyName}</h1>
              <p className="lb-cp-lead">{hasKey ? `Your ${e.keyName} is saved. Lens is ready to use ${e.name}.` : "Paste it here. It stays encrypted on this PC."}</p>
              {hasKey ? null : (
                <form className="lb-cp-keyform" onSubmit={(ev) => { ev.preventDefault(); void use(); }}>
                  <input className="lb-input" type="password" autoComplete="off" spellCheck={false} aria-label={e.keyName} placeholder={e.keyName} value={key} onChange={(ev) => setKey(ev.target.value)} autoFocus />
                  <button data-weight="light" type="button" className="lb-btn" onClick={() => e.keyUrl && openExternal(e.keyUrl)}>Get a key <ExternalLink size={13} /></button>
                </form>
              )}
            </>
          ) : (
            <>
              <h1>{localUp ? "A model is ready" : "Get a model on this PC"}</h1>
              <p className="lb-cp-lead">
                {localUp ? "Lens found a model on this PC. Pages never leave it." : "Install Ollama, open it, and pull a model. Lens finds it on its own."}
              </p>
              {localUp ? null : (
                <ol className="lb-cp-points is-steps">
                  <li>Get Ollama and open it</li>
                  <li>Run <code>ollama pull llama3.2</code> once</li>
                  <li>Come back and press Use Lens</li>
                </ol>
              )}
              {localUp ? null : <button data-weight="light" type="button" className="lb-btn" onClick={() => openExternal(OLLAMA_URL)}>Get Ollama <ExternalLink size={13} /></button>}
            </>
          )
        ) : (
          <>
            <span className="lb-cp-check" aria-hidden><Check size={26} /></span>
            <h1>You're set</h1>
            <p className="lb-cp-lead">{e.name} answers in Lens chat. Try “Summarise this page” or type @ to add a tab.</p>
          </>
        )}
        {error ? <p className="lb-cp-error" role="alert">{error}</p> : null}
      </div>

      <footer className="lb-cp-slides-foot">
        {step === "hello" || step === "done" ? (
          <button data-weight="light" className="lb-btn lb-btn-ghost" onClick={p.onLater}>{step === "done" ? "Close" : "Set up later"}</button>
        ) : (
          <button data-weight="light" className="lb-btn lb-btn-ghost" onClick={() => setStep(steps[at - 1])}><ArrowLeft size={14} /> Back</button>
        )}
        <span className="lb-cp-dots" aria-label={`Step ${at + 1} of ${steps.length}`}>
          {steps.map((x, i) => <span key={x} className={`lb-cp-dot${i === at ? " is-on" : i < at ? " is-past" : ""}`} />)}
        </span>
        {step === "hello" ? (
          <button data-weight="heavy" className="lb-btn lb-btn-primary" autoFocus onClick={() => setStep("pick")}>Pick an AI <ArrowRight size={14} /></button>
        ) : step === "pick" ? (
          <button data-weight="heavy" className="lb-btn lb-btn-primary" onClick={() => setStep("connect")}>Next <ArrowRight size={14} /></button>
        ) : step === "connect" ? (
          <button data-weight="heavy" className="lb-btn lb-btn-primary" disabled={busy || (!!e.key && !hasKey && !key.trim())} onClick={() => void use()}>
            {e.key && !hasKey ? "Save and use" : `Use ${e.name}`}
          </button>
        ) : (
          <button data-weight="heavy" className="lb-btn lb-btn-primary" autoFocus onClick={p.onDone}>Start chatting <ArrowRight size={14} /></button>
        )}
      </footer>
    </div>
  );
}
