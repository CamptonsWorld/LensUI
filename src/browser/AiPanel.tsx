import React, { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Bot, Captions, FileText, Search, Settings2 } from "lucide-react";
import { aiStatus, type AiStatus } from "../ai/client";
import { DEFAULT_BROWSER_AI, taskCapsOf, type BrowserAi } from "./api";
import { Key, TaskCapsCard } from "./ApprovalCard";
import { AiHookups } from "./AiHookups";
import { oops, quiet } from "./oops";

export function Toggle({ on, label, disabled, onChange }: { on: boolean; label: string; disabled?: boolean; onChange(v: boolean): void }) {
  return (
    <button data-weight="medium" type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} className={`lb-switch${on ? " is-on" : ""}`} onClick={() => onChange(!on)}>
      <span />
    </button>
  );
}

const FEATURES: { key: keyof Omit<BrowserAi, "enabled" | "engine" | "taskCaps">; label: string; sub: string; icon: React.ReactNode }[] = [
  { key: "agentInNewTabs", label: "Lens in new tabs", sub: "New tabs open with an Ask box", icon: <Bot size={14} /> },
  { key: "pageSummaries", label: "Page summaries", sub: "Reader view and Summarise in the menu", icon: <FileText size={14} /> },
  { key: "askInAddressBar", label: "Ask in address bar", sub: "Start with ask… to ask the page", icon: <Search size={14} /> },
  { key: "transcripts", label: "Transcripts", sub: "YouTube transcripts and whisper", icon: <Captions size={14} /> },
];

/** "AI only if you want it", then which AI answers and which AI apps can use the browser (AiHookups). */
export function AiPanel({ value, onChange, status }: { value: BrowserAi; onChange(v: BrowserAi): void; status?: AiStatus | null }) {
  const v = { ...DEFAULT_BROWSER_AI, ...value };
  const [st, setSt] = useState<AiStatus | null>(status ?? null);
  useEffect(() => {
    if (status !== undefined) return;
    // Background read for the privacy line; it stays blank if Lens Magic doesn't answer.
    aiStatus().then(setSt).catch(quiet);
  }, [status]);
  return (
    <div className="lb-settings">
      <div className="lb-settings-head">
        <h2>AI only if you want it</h2>
        <p className="lb-dim">Turn every AI feature off with one switch, or keep only the ones you use.</p>
      </div>
      <section className="lb-card lb-toggles">
        <div className="lb-toggle-row is-master">
          <span className="lb-toggle-text"><b>AI features</b></span>
          <Toggle on={v.enabled} label="AI features" onChange={(enabled) => onChange({ ...v, enabled })} />
        </div>
        {FEATURES.map((f) => (
          <div key={f.key} className={`lb-toggle-row${v.enabled ? "" : " is-off"}`}>
            <span className="lb-toggle-icon" aria-hidden>{f.icon}</span>
            <span className="lb-toggle-text">
              <span>{f.label}</span>
              <span className="lb-dim">{f.sub}</span>
            </span>
            <Toggle on={v.enabled && v[f.key]} disabled={!v.enabled} label={f.label} onChange={(on) => onChange({ ...v, [f.key]: on })} />
          </div>
        ))}
      </section>

      <div className="lb-settings-head">
        <h2>Tasks on pages</h2>
        <p className="lb-dim">What Lens may do when you hand it a task. Every task starts with these.</p>
      </div>
      <TaskCapsCard caps={taskCapsOf(v)} disabled={!v.enabled} onChange={(taskCaps) => onChange({ ...v, taskCaps })} />

      <AiHookups value={v} onChange={onChange} status={status} />
      <div className="lb-ok-actions">
        <span className="lb-mono lb-dim">{st ? `privacy: ${st.privacy.replace(/_/g, " ")}` : ""}</span>
        <span className="lb-push" />
        <button data-weight="medium" className="lb-btn lb-btn-sm" onClick={() => void invoke("open_dock_popout_tab_cmd", { tab: "ai" }).catch(oops("open AI settings"))}>
          <Settings2 size={13} /> Lens Magic settings <Key k="⏎" />
        </button>
      </div>
    </div>
  );
}
