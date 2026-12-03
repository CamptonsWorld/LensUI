// Settings › Voice, the Lens Voice parts (docs/plans/lens-voice.md §5.1–5.3, §5.5):
// the "Lens" detector, when it listens, the wake history, and instant answers.

import React, { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  VOICE_EVENTS,
  voiceDetectorInstall,
  voiceDetectorStatus,
  voiceWakeHistory,
  voiceWakeHistoryClear,
  type VoiceConfig,
  type VoiceDetectorStatus,
  type VoiceWake,
} from "../voice/contract";
import { oops, quiet } from "../ui/oops";

const Chips: React.FC<{ label: string; value: string; options: [string, string][]; onPick: (v: string) => void }> = ({ label, value, options, onPick }) => (
  <div className="cc-chip-grid" role="radiogroup" aria-label={label}>
    {options.map(([id, text]) => (
      <button key={id} type="button" role="radio" aria-checked={value === id} className={`cc-chip ${value === id ? "active" : ""}`} onClick={() => onPick(id)}>
        {text}
      </button>
    ))}
  </div>
);

const Toggle: React.FC<{ on: boolean; label: string; onChange: (v: boolean) => void }> = ({ on, label, onChange }) => (
  <button type="button" role="switch" aria-checked={on} aria-label={label} className={`cc-toggle ${on ? "on" : ""}`} onClick={() => onChange(!on)} />
);

const Row: React.FC<{ label: string; desc?: React.ReactNode; children?: React.ReactNode }> = ({ label, desc, children }) => (
  <div className="cc-row lvc-row">
    <div className="lvc-row-text">
      <div className="cc-label">{label}</div>
      {desc && <div className="cc-desc">{desc}</div>}
    </div>
    {children}
  </div>
);

const time = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

export interface WakeProps {
  cfg: VoiceConfig;
  save: (patch: Partial<VoiceConfig>) => void;
  /** Parity gallery: start with this instead of asking the backend. */
  initialDetector?: VoiceDetectorStatus;
}

/** The "Lens" detector, when it listens, and what it heard. Shown when the wake phrase is on. */
export function VoiceWakeSettings({ cfg, save, initialDetector }: WakeProps) {
  const [det, setDet] = useState<VoiceDetectorStatus | null>(initialDetector ?? null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [history, setHistory] = useState<VoiceWake[]>([]);
  const [hits, setHits] = useState(0);

  useEffect(() => {
    // Background reads: the page still works without them (the rows show their defaults).
    if (!initialDetector) voiceDetectorStatus().then(setDet).catch(quiet);
    const load = () =>
      voiceWakeHistory()
        .then((h) => setHistory(Array.isArray(h) ? h : []))
        .catch(quiet);
    load();
    const un = listen(VOICE_EVENTS.wakeHit, () => {
      setHits((n) => n + 1);
      window.setTimeout(load, 2500);
    });
    return () => {
      un.then((f) => f()).catch(quiet);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const install = () => {
    setBusy(true);
    setError("");
    voiceDetectorInstall(true)
      .then((s) => {
        setDet(s);
        setAsking(false);
      })
      .catch((e) => setError(String(e)))
      .finally(() => setBusy(false));
  };

  return (
    <>
      <Row
        label="Hear “Lens” on this PC"
        desc={
          det?.listening
            ? `Listening for “Lens”${hits ? `. Heard it ${hits === 1 ? "once" : `${hits} times`} since you opened this page.` : "."} Everything else is ignored, so it uses less of your PC.`
            : det?.installed
              ? cfg.wake_detector
                ? "On. It works whenever the wake phrase is on."
                : "Off: Lens checks all speech, which uses more of your PC."
              : "A small detector that hears “Lens” and nothing else, so the speech engine rests until you need it."
        }
      >
        {det?.installed ? (
          <Toggle on={cfg.wake_detector} label="Hear Lens on this PC" onChange={(v) => save({ wake_detector: v })} />
        ) : (
          <button type="button" className="cc-btn" onClick={() => setAsking(true)} disabled={busy}>
            Get it
          </button>
        )}
      </Row>
      {det?.error && <div className="lvc-note warn">{det.error}</div>}
      {asking && det && !det.installed && (
        <div className="lvc-explainer" role="alertdialog" aria-label="Download the Lens detector">
          <div className="cc-label">Download about {det.totalMb} MB</div>
          <ul className="lvc-downloads">
            {det.downloads.map((d) => (
              <li key={d.id}>
                {d.label} · {d.approxMb} MB · {d.license}
              </li>
            ))}
          </ul>
          <p className="cc-desc">
            From the sherpa-onnx project on GitHub, into <code>{det.folder}</code>. Each file is checked against a fingerprint built into Lens and deleted if it doesn't match.
          </p>
          {error && <div className="lvc-note warn">{error}</div>}
          <div className="lvc-actions">
            <button type="button" className="cc-btn" onClick={install} disabled={busy}>
              {busy ? "Downloading…" : "Download"}
            </button>
            <button type="button" className="cc-btn-ghost" onClick={() => setAsking(false)} disabled={busy}>
              Not now
            </button>
          </div>
        </div>
      )}
      <Row label="How easily it wakes" desc="Choose Across the room if Lens misses you. Choose Fewer false wakes if it wakes by mistake.">
        <Chips
          label="How easily it wakes"
          value={cfg.wake_sensitivity}
          options={[
            ["strict", "Fewer false wakes"],
            ["balanced", "Balanced"],
            ["far", "Across the room"],
          ]}
          onPick={(v) => save({ wake_sensitivity: v })}
        />
      </Row>
      <Row label="When “Lens” listens" desc="At the PC: pauses after 5 minutes without the keyboard or mouse, and while the PC is locked.">
        <Chips
          label="When Lens listens"
          value={cfg.wake_when}
          options={[
            ["present", "While I'm at the PC"],
            ["always", "Always"],
          ]}
          onPick={(v) => save({ wake_when: v })}
        />
      </Row>
      <Row label="Wake history" desc="Times Lens woke and the words after “Lens”, for 24 hours. Text only, never audio.">
        <Toggle on={cfg.wake_history} label="Wake history" onChange={(v) => save({ wake_history: v })} />
      </Row>
      {cfg.wake_history && history.length > 0 && (
        <div className="lvc-history">
          <ul>
            {history.slice(0, 8).map((w) => (
              <li key={w.at} className={w.outcome === "acted" ? "" : "ignored"}>
                <code>{time(w.at)}</code> {w.heard || "(nothing after “Lens”)"} <span className="cc-desc">{w.outcome === "acted" ? "" : "· ignored"}</span>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="cc-btn-ghost"
            aria-label="Clear wake history"
            onClick={() => {
              voiceWakeHistoryClear().catch(oops("clear the wake history"));
              setHistory([]);
            }}
          >
            Clear
          </button>
        </div>
      )}
    </>
  );
}

/** Instant answers: "define …", "what is …", "google …", "weather in …". */
export function VoiceAnswerSettings({ cfg, save }: Omit<WakeProps, "initialDetector">) {
  return (
    <div className="lvc-section">
      <div className="lvc-section-title">Instant answers</div>
      <Row label="Answer questions on the spot" desc="Say “Lens, define ephemeral” or “Lens, weather in Paris”. It works typed in Command too.">
        <Toggle on={cfg.answers} label="Answer questions on the spot" onChange={(v) => save({ answers: v })} />
      </Row>
      {cfg.answers && (
        <>
          <Row
            label="Look things up on the web"
            desc={
              cfg.answers_web === "never"
                ? "Never: spelling stays on this PC, and other questions go to the AI you picked in Lens Magic."
                : "One request per question, to Wikipedia, Wiktionary, DuckDuckGo, Datamuse or Open-Meteo. Each answer names its source."
            }
          >
            <Chips
              label="Look things up on the web"
              value={cfg.answers_web}
              options={[
                ["yes", "Yes"],
                ["ask", "Ask each time"],
                ["never", "Never"],
              ]}
              onPick={(v) => save({ answers_web: v })}
            />
          </Row>
          <Row label="Your city" desc="Used when you ask for the weather without a place.">
            <input className="cc-input lvc-key" aria-label="Your city" placeholder="Paris" value={cfg.weather_place} onChange={(e) => save({ weather_place: e.target.value })} />
          </Row>
          <Row label="Temperature">
            <Chips
              label="Temperature"
              value={cfg.weather_units}
              options={[
                ["auto", "By country"],
                ["c", "°C"],
                ["f", "°F"],
              ]}
              onPick={(v) => save({ weather_units: v })}
            />
          </Row>
        </>
      )}
    </div>
  );
}
