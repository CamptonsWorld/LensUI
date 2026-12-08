// Lens Browser › AI: "Use your AI" (Lens, Claude, ChatGPT or Gemini answers in the browser) and
// "Let your AI apps use Lens Browser" (Claude Desktop in one press; copy-ready steps for Gemini CLI
// and Codex). Self-contained so the AI section can move into the full-screen Settings as is.
// Decisions and words: hookups.ts. Study plan: docs/plans/browser-ai-hookups.md.
import React, { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Check, Copy, ExternalLink } from "lucide-react";
import { aiCloudPresets, aiSetSecret, aiStatus, type AiStatus, type CloudPreset, type KeyedProvider } from "../ai/client";
import { openExternal } from "../ai/open";
import type * as Gen from "../types/generated";
import type { BrowserAi } from "./api";
import { ENGINES, OLLAMA_URL, copySteps, desktopStep, engineOf, isEngine, magicPatch, patchNote, rowState, type Engine, type EngineId } from "./hookups";
import { failText, oops, quiet } from "./oops";
import "./hookups.css";

const CLAUDE_DOWNLOAD_URL = "https://claude.ai/download";

export function AiHookups({ value, onChange, status }: { value: BrowserAi; onChange(v: BrowserAi): void; status?: AiStatus | null }) {
  const [st, setSt] = useState<AiStatus | null>(status ?? null);
  const [presets, setPresets] = useState<CloudPreset[]>([]);
  const [open, setOpen] = useState<EngineId | null>(null);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(() => {
    // Background reads: the rows fill in when they answer, and a miss leaves them as they were.
    aiStatus().then(setSt).catch(quiet);
    aiCloudPresets().then(setPresets).catch(quiet);
  }, []);
  useEffect(() => {
    if (status === undefined) refresh();
    else aiCloudPresets().then(setPresets).catch(quiet);
  }, [status, refresh]);

  const hasKey: Partial<Record<KeyedProvider, boolean>> = {
    claude: !!st?.providers.find((p) => p.kind === "claude")?.has_key,
    // Each cloud preset's key is stored under the preset's own id (openai, gemini, openrouter…).
    ...Object.fromEntries(presets.map((p) => [p.id, !!p.has_key])),
  };
  const localUp = !!st?.providers.some((p) => p.kind === "local" && p.available);
  const picked = isEngine(value.engine) ? value.engine : undefined;
  const magic = { enabled: !!st && st.active !== "off", privacy: st?.privacy ?? "local_only" };

  const use = async (e: Engine) => {
    setError(null);
    setBusy(true);
    try {
      if (e.key && key.trim()) {
        await aiSetSecret(e.key, key.trim());
        setKey("");
      } else if (e.key && !hasKey[e.key]) {
        setError(`Paste your ${e.keyName} first.`);
        return;
      }
      const patch = magicPatch(e.id, magic);
      if (patch) await invoke("save_config_patch_cmd", { patch: { ai: patch } });
      onChange({ ...value, engine: e.id });
      setOpen(null);
    } catch (err) {
      setError(failText(`use ${e.name}`, err));
    } finally {
      setBusy(false);
      refresh();
    }
  };

  return (
    <>
      <div className="lb-settings-head">
        <h2>Use your AI</h2>
        <p className="lb-dim">Lens answers in the browser with the AI you pick.</p>
      </div>
      <section className="lb-card lb-hooks" aria-label="Use your AI">
        {ENGINES.map((e) => {
          const state = rowState(e, picked, hasKey, localUp);
          const note = patchNote(magicPatch(e.id, magic));
          return (
            <div key={e.id} className={`lb-hook${open === e.id ? " is-open" : ""}`}>
              <div className="lb-hook-row">
                <span className={`lb-dot ${state === "in-use" ? "is-green" : state === "ready" ? "is-blue" : "is-grey"}`} aria-hidden />
                <span className="lb-hook-text">
                  <span className="lb-hook-name">{e.name}</span>
                  <span className="lb-dim">{e.sub}</span>
                </span>
                {state === "in-use" ? (
                  <span className="lb-pill lb-push">In use</span>
                ) : state === "no-model" ? (
                  <button data-weight="medium" type="button" className="lb-btn lb-btn-sm lb-push" onClick={() => openExternal(OLLAMA_URL)}>
                    Get Ollama <ExternalLink size={13} />
                  </button>
                ) : state === "needs-key" ? (
                  <button data-weight="medium" type="button" className="lb-btn lb-btn-sm lb-push" aria-expanded={open === e.id} onClick={() => { setError(null); setKey(""); setOpen(open === e.id ? null : e.id); }}>
                    Add key
                  </button>
                ) : (
                  <button data-weight="medium" type="button" className="lb-btn lb-btn-sm lb-push" disabled={busy} onClick={() => void use(e)}>
                    Use {e.name}
                  </button>
                )}
              </div>
              {open === e.id && e.key ? (
                <form className="lb-hook-key" onSubmit={(ev) => { ev.preventDefault(); void use(e); }}>
                  <input className="lb-input" type="password" autoComplete="off" spellCheck={false} aria-label={e.keyName} placeholder={e.keyName} value={key} onChange={(ev) => setKey(ev.target.value)} autoFocus />
                  <p className="lb-dim lb-hook-note">Keys stay encrypted on this PC.</p>
                  <div className="lb-hook-actions">
                    <button data-weight="light" type="button" className="lb-btn lb-btn-sm" onClick={() => e.keyUrl && openExternal(e.keyUrl)}>
                      Get a key <ExternalLink size={13} />
                    </button>
                    <span className="lb-push" />
                    <button data-weight="medium" type="submit" className="lb-btn lb-btn-sm lb-btn-primary" disabled={busy || !key.trim()}>
                      Save and use
                    </button>
                  </div>
                  {note ? <p className="lb-dim lb-hook-note">{note}</p> : null}
                </form>
              ) : null}
            </div>
          );
        })}
        {error ? <p className="lb-hook-error" role="alert">{error}</p> : null}
        <div className="lb-hook-foot lb-dim">
          {picked ? (
            <>
              <span>Only the browser uses {engineOf(picked).name}. The rest of Lens keeps its own pick.</span>
              <span className="lb-push" />
              <button data-weight="light" type="button" className="lb-btn lb-btn-sm" onClick={() => onChange({ ...value, engine: "" })}>
                Use Lens Magic's pick
              </button>
            </>
          ) : (
            <span>Using Lens Magic's pick{st && st.active !== "off" ? `: ${st.providers.find((p) => p.id === st.active)?.label ?? st.active}` : ""}.</span>
          )}
        </div>
      </section>
      <AppsUseLens />
    </>
  );
}

/** "Let your AI apps use Lens Browser": Claude Desktop in one press, copy steps for the rest. */
export function AppsUseLens({ bare }: { bare?: boolean } = {}) {
  const [cs, setCs] = useState<Gen.ClaudeConnectStatus | null>(null);
  const [mcp, setMcp] = useState<{ command: string; args: string[] } | null>(null);
  const [preview, setPreview] = useState<Gen.ClaudeConfigPreview | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [shown, setShown] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(() => {
    // Polled on focus: a miss stays quiet and the line keeps saying "Checking".
    invoke<Gen.ClaudeConnectStatus>("claude_connect_status").then(setCs).catch(quiet);
  }, []);
  useEffect(() => {
    refresh();
    invoke<{ command: string; args: string[] }>("get_mcp_status_cmd")
      .then((s) => setMcp({ command: s.command, args: s.args }))
      .catch(oops("find this copy of Lens"));
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh]);

  const { step, line } = desktopStep(cs);
  const serverOn = () => invoke("save_config_patch_cmd", { patch: { mcp: { enabled: true } } });

  // First press: Lens shows exactly what it would add to Claude's settings file. Nothing is
  // written until the second press, which sends back the hash of the file as it was shown.
  const connect = async () => {
    setError(null);
    setDone(null);
    if (step === "missing") return openExternal(CLAUDE_DOWNLOAD_URL);
    setBusy(true);
    try {
      if (step === "off") {
        await serverOn();
        setDone("Connections from AI apps is on.");
        return;
      }
      const p = await invoke<Gen.ClaudeConfigPreview>("mcp_install_claude_desktop", { confirmHash: null });
      if (!p.changed) {
        await serverOn();
        setDone(p.message);
      } else setPreview(p);
    } catch (e) {
      setError(failText("connect Claude Desktop", e));
    } finally {
      setBusy(false);
      refresh();
    }
  };

  const write = async () => {
    if (!preview) return;
    setBusy(true);
    setError(null);
    try {
      await serverOn();
      const r = await invoke<Gen.ClaudeConfigPreview>("mcp_install_claude_desktop", { confirmHash: preview.hash });
      setPreview(null);
      setDone(r.applied ? "Added. Quit Claude from its tray icon and open it again so it loads Lens." : r.message);
    } catch (e) {
      setError(failText("add Lens to Claude Desktop", e));
    } finally {
      setBusy(false);
      refresh();
    }
  };

  const copy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
      window.setTimeout(() => setCopied((c) => (c === id ? null : c)), 1800);
    } catch {
      // Clipboard can be refused (focus, policy); the text is on screen to select by hand.
      setError("Couldn't copy. Select the text and press Ctrl+C.");
    }
  };

  const action = step === "missing" ? "Get Claude" : step === "fix" ? "Fix it" : step === "off" ? "Turn on" : "Connect Claude Desktop";

  return (
    <>
      {bare ? null : (
        <div className="lb-settings-head">
          <h2>Let your AI apps use Lens Browser</h2>
          <p className="lb-dim">Claude and other apps can read the page you have open and work in your tabs.</p>
        </div>
      )}
      <section className="lb-card lb-hooks" aria-label="Let your AI apps use Lens Browser">
        <div className="lb-hook">
          <div className="lb-hook-row">
            <span className={`lb-dot ${step === "connected" ? "is-green" : step === "fix" || step === "off" ? "is-amber" : "is-grey"}`} aria-hidden />
            <span className="lb-hook-text">
              <span className="lb-hook-name">Claude Desktop</span>
              <span className="lb-dim">{line}</span>
            </span>
            {step === "connected" ? (
              <span className="lb-pill lb-push">Connected</span>
            ) : step === "checking" || preview ? null : (
              <button data-weight="medium" type="button" className="lb-btn lb-btn-sm lb-btn-primary lb-push" disabled={busy} onClick={() => void connect()}>
                {action} {step === "missing" ? <ExternalLink size={13} /> : null}
              </button>
            )}
          </div>
          {preview ? (
            <div className="lb-hook-key">
              <p className="lb-dim lb-hook-note">Lens adds this to Claude's settings file and keeps a backup. Passwords and payments stay yours. Anything that sends or books waits for you.</p>
              <pre className="lb-hook-code" aria-label="What Lens adds">{preview.diff}</pre>
              <p className="lb-mono lb-dim lb-hook-path">{preview.path}</p>
              <div className="lb-hook-actions">
                <span className="lb-push" />
                <button data-weight="light" type="button" className="lb-btn lb-btn-sm" onClick={() => setPreview(null)}>Not now</button>
                <button data-weight="medium" type="button" className="lb-btn lb-btn-sm lb-btn-primary" disabled={busy} onClick={() => void write()}>Add to Claude</button>
              </div>
            </div>
          ) : null}
          {done ? <p className="lb-dim lb-hook-note lb-hook-done"><Check size={13} aria-hidden /> {done}</p> : null}
        </div>
        {mcp
          ? copySteps(mcp.command, mcp.args).map((c) => (
              <div key={c.id} className="lb-hook">
                <div className="lb-hook-row">
                  <span className="lb-dot is-grey" aria-hidden />
                  <span className="lb-hook-text">
                    <span className="lb-hook-name">{c.name}</span>
                    <span className="lb-dim">{c.line}</span>
                  </span>
                  {shown === c.id ? (
                    <button data-weight="medium" type="button" className="lb-btn lb-btn-sm lb-push" aria-label={`Copy the ${c.name} setup`} onClick={() => void copy(c.id, c.text)}>
                      {copied === c.id ? <Check size={13} /> : <Copy size={13} />} {copied === c.id ? "Copied" : "Copy"}
                    </button>
                  ) : (
                    <button data-weight="medium" type="button" className="lb-btn lb-btn-sm lb-push" aria-expanded={false} onClick={() => setShown(c.id)}>
                      Set up
                    </button>
                  )}
                </div>
                {shown === c.id ? (
                  <div className="lb-hook-key">
                    <p className="lb-dim lb-hook-note">{c.where}</p>
                    <pre className="lb-hook-code">{c.text}</pre>
                  </div>
                ) : null}
              </div>
            ))
          : null}
        {error ? <p className="lb-hook-error" role="alert">{error}</p> : null}
      </section>
    </>
  );
}
