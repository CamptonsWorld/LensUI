// The voice panel: a small card above the Dock (or under the Top Bar) that shows the live
// waveform, what Lens heard, the recognised command, confirmations, undo and errors, and the list
// of what to say. Presentational: state comes from hudState.ts.

import React from "react";
import { Check, CircleHelp, Mic, MicOff, ShieldAlert, Undo2, Volume2, X } from "lucide-react";
import { hudView, waveHeights, type HudButton, type HudState, type HudTone } from "./hudState";
import { VOICE_GROUPS, prettyKeys, type VoiceCommandInfo, type VoiceConfig } from "./contract";
import "./VoiceHud.css";
import { useFading } from "../hooks/useFading";
import { fillStyle } from "../ui/motion";

export interface VoiceHudProps {
  state: HudState;
  commands?: VoiceCommandInfo[];
  /** How to talk to Lens on this PC, for the head of the list. */
  config?: HowToTalk;
  onButton: (b: HudButton) => void;
  onCloseHelp?: () => void;
  /** Every command, with its switch (Settings). */
  onAllCommands?: () => void;
}

/** The card and the list fade out in less than this; `lv-out` in VoiceHud.css. */
const FADE_MS = 170;

const LABELS: Record<HudButton, string> = { yes: "Yes", no: "No", undo: "Undo", cancel: "Cancel", help: "Commands", unmute: "Unmute", stop: "Stop" };

const ICONS: Partial<Record<HudTone, React.ReactNode>> = {
  ok: <Check size={15} strokeWidth={2.4} />,
  warn: <ShieldAlert size={15} strokeWidth={2.2} />,
  error: <CircleHelp size={15} strokeWidth={2.2} />,
  muted: <MicOff size={15} strokeWidth={2.2} />,
  reading: <Volume2 size={15} strokeWidth={2.2} />,
};
const MIC = <Mic size={15} strokeWidth={2.2} />;

export type HowToTalk = Pick<VoiceConfig, "activation" | "ptt_hotkey" | "ptt_style" | "wake_phrase" | "require_prefix">;

/** Pure: how a command begins on this PC. "Hold Right Ctrl and say…", "Say “Hey Lens,” then…". */
export function howToTalk(c: HowToTalk | undefined): string {
  if (!c) return "You can say…";
  const key = `${c.ptt_style === "toggle" ? "press" : "hold"} ${prettyKeys(c.ptt_hotkey)}`;
  const phrase = `say “${c.wake_phrase || "Hey Lens"}”`;
  const line = c.activation === "wake" ? `${phrase}, then…` : c.activation === "both" ? `${phrase} or ${key}, then…` : c.require_prefix ? `${key} and say “Lens”, then…` : `${key} and say…`;
  return line[0].toUpperCase() + line.slice(1);
}

/** How many of each kind the list shows; Settings has them all. */
const EACH = 6;

export function VoiceHelp({ commands, config, leaving, onClose, onAll }: { commands: VoiceCommandInfo[]; config?: HowToTalk; leaving?: boolean; onClose?: () => void; onAll?: () => void }) {
  return (
    <div className="lv-help" role="dialog" aria-label="Voice commands" data-leaving={leaving || undefined}>
      <div className="lv-help-head">
        <span>{howToTalk(config)}</span>
        {onClose && (
          <button type="button" className="lv-icon-btn" aria-label="Close" data-tip="Close" data-tip-pos="below" onClick={onClose}>
            <X size={16} />
          </button>
        )}
      </div>
      <div className="lv-help-grid" tabIndex={0} role="group" aria-label="What you can say">
        {VOICE_GROUPS.map((g) => {
          const items = commands.filter((c) => c.group === g);
          if (!items.length) return null;
          return (
            <section key={g} className="lv-help-group">
              <h4>{g}</h4>
              <ul>
                {items.slice(0, EACH).map((c) => (
                  <li key={c.id}>“{c.examples[0]}”</li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      {onAll && (
        <div className="lv-help-foot">
          <span className="lv-hint">Press Esc to close</span>
          <button type="button" className="lv-btn" onClick={onAll}>
            All commands
          </button>
        </div>
      )}
    </div>
  );
}

export function VoiceHud({ state, commands = [], config, onButton, onCloseHelp, onAllCommands }: VoiceHudProps) {
  const now = hudView(state);
  const [v, cardLeaving] = useFading(now.visible ? now : null, FADE_MS);
  const [list, listLeaving] = useFading(state.help && commands.length > 0 ? commands : null, FADE_MS);
  if (!v && !list) return null;
  return (
    <div className={`lv-hud lv-pos-${state.position}`} data-tone={v?.tone}>
      {list && <VoiceHelp commands={list} config={config} leaving={listLeaving} onClose={onCloseHelp} onAll={onAllCommands} />}
      {v && (
        <div className="lv-card" data-leaving={cardLeaving || undefined}>
          <div className="lv-badge" aria-hidden="true">
            {ICONS[v.tone] ?? MIC}
          </div>
          <div className="lv-body">
            <div className="lv-title">{v.title}</div>
            {(v.detail || v.showWave) && (
              <div className="lv-detail">
                {v.showWave ? (
                  <span className="lv-wave" aria-hidden="true">
                    {waveHeights(state.levels).map((h, i) => (
                      <i key={i} style={fillStyle(h / 24)} />
                    ))}
                  </span>
                ) : null}
                {v.detail && <span className={`lv-text ${v.showWave && state.partial ? "partial" : ""}`}>{v.detail}</span>}
              </div>
            )}
            {v.hint && <div className="lv-hint">{v.hint}</div>}
          </div>
          {v.buttons.length > 0 && (
            <div className="lv-actions">
              {v.buttons.map((b) => (
                <button key={b} type="button" className={`lv-btn lv-btn-${b}`} onClick={() => onButton(b)}>
                  {b === "undo" && <Undo2 size={13} strokeWidth={2.2} />}
                  {LABELS[b]}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Small always-visible indicator for the Top Bar / Dock: shows when the mic is open. */
export function MicIndicator({ state, onClick }: { state: Pick<HudState, "enabled" | "listening" | "muted" | "pausedReason">; onClick?: () => void }) {
  if (!state.enabled) return null;
  const label = state.muted
    ? "Voice muted"
    : state.listening
      ? "Microphone on: Lens is listening"
      : state.pausedReason
        ? `Voice paused: ${state.pausedReason}`
        : "Voice ready";
  return (
    <button
      type="button"
      className={`lv-mic ${state.listening ? "live" : ""} ${state.muted ? "muted" : ""} ${state.pausedReason ? "paused" : ""}`}
      aria-label={label}
      aria-pressed={state.listening}
      onClick={onClick}
    >
      {state.muted ? <MicOff size={13} strokeWidth={2.2} /> : <Mic size={13} strokeWidth={2.2} />}
      {state.listening && <span className="lv-mic-dot" aria-hidden="true" />}
    </button>
  );
}

/** Press-and-hold mic button for the Dock and Lens Mini. Space/Enter work too. */
export function MicButton({ size = 32, onPress, onRelease, live }: { size?: number; onPress: () => void; onRelease: () => void; live?: boolean }) {
  const held = React.useRef(false);
  const down = () => {
    if (held.current) return;
    held.current = true;
    onPress();
  };
  const up = () => {
    if (!held.current) return;
    held.current = false;
    onRelease();
  };
  return (
    <button
      type="button"
      className={`lv-mic-btn ${live ? "live" : ""}`}
      style={{ width: size, height: size }}
      aria-label="Hold to talk to Lens"
      onPointerDown={(e) => {
        (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
        down();
      }}
      onPointerUp={up}
      onPointerCancel={up}
      onKeyDown={(e) => {
        if ((e.key === " " || e.key === "Enter") && !e.repeat) {
          e.preventDefault();
          down();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === " " || e.key === "Enter") up();
      }}
    >
      <Mic size={Math.round(size * 0.47)} strokeWidth={2.2} />
    </button>
  );
}
