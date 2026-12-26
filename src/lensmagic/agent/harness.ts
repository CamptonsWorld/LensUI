// The Agent Space harness: one run model for everything Lens Magic does in steps, whether the
// desktop loop (src-tauri ai::run_request, events reduced by src/ai/contract.ts) or the Lens
// Browser loop (src/browser/AgentPanel.tsx, items in src/browser/agent.ts). Pure functions only,
// so the panel, a pet, the Workroom skin and the tests all read the same truth.
//
// The harness never approves anything and never runs anything. Step tokens, the safety check and
// the round limit stay where they are (docs/AGENT_SAFETY.md). It only answers: what is the goal,
// which step are we on, what needs the person, what can be undone, and how to say that in words.
// Design notes and the study it came from: docs/plans/agent-space.md.

import type { AiRunState, AiToolStep } from "../../ai/contract";
import type { AgentItem } from "../../browser/agent";
import type { AiRequestState } from "../../ai/surfaceApi";
import type { MagicPresence } from "./presence";

export type StepState = "queued" | "running" | "waiting" | "ok" | "failed" | "skipped";
export type RunPhase = "idle" | "thinking" | "running" | "waiting" | "paused" | "done" | "error" | "stopped";
export type RunSource = "desktop" | "browser";

export interface AgentStep {
  id: string;
  /** What happens, in plain words: "Snap Edge to the left". */
  label: string;
  /** A short extra line: a result, a reason it was blocked, the site it happened on. */
  detail?: string;
  state: StepState;
  /** True when this step asks the person first (risk "confirm", or a hold-to-approve page action). */
  asks?: boolean;
  /** Takes this step back (`control_undo`). Lens Core sends it only for a step that changed
   *  something it can put back. */
  undoId?: string;
  /** Undo was pressed: the step was put back, or a later change was kept (`detail` says which). */
  undone?: "busy" | "undone" | "kept";
  /** How to do this yourself next time (Teach me as you go). */
  teach?: string;
}

export interface AgentRun {
  source: RunSource;
  goal: string;
  phase: RunPhase;
  steps: AgentStep[];
  /** The answer or summary text, when there is one. */
  answer: string;
  /** Who answered: "Ollama · llama3.2", "Rules, no AI". Shown on every run (Flint's level badge). */
  by?: string;
  error?: string;
  startedAt: number;
  endedAt?: number;
}

export const EMPTY_RUN: AgentRun = { source: "desktop", goal: "", phase: "idle", steps: [], answer: "", startedAt: 0 };

// --- teaching ---------------------------------------------------------------------------------

/** One line on how to do a desktop tool's job by hand. Unknown tools teach nothing. */
const TEACH: Record<string, string> = {
  snap_window: "Win+← or Win+→ snaps the front window to a side. Win+↑ fills the screen.",
  move_window: "Win+Shift+← or Win+Shift+→ moves the front window to the next display.",
  arrange_windows: "Hover a window's green button for layouts, or drag a window to a screen edge.",
  window_action: "The window's own buttons do this: yellow hides, green fills, red closes.",
  launch_app: "Type the app's name in the Dock's search (Tab) and press Enter.",
  focus_app: "Alt+Tab switches apps. Click its Dock icon to bring it forward.",
  close_app: "Right-click the app in the Dock and choose Quit.",
  show_desktop: "Win+D shows the desktop and brings everything back.",
  open_overview: "Win+Tab opens Overview.",
  switch_workspace: "Ctrl+Win+← or Ctrl+Win+→ switches desktops.",
  set_theme_pack: "Settings › Appearance has every theme, with a live preview.",
  set_accent: "Settings › Appearance › Accent has the colour wheel.",
  set_color_mode: "Quick settings on the Top Bar has the light and dark switch.",
  set_dock_style: "Right-click the Dock and pick Dock & Bar for its look.",
  next_wallpaper: "Right-click the desktop for the next wallpaper.",
  set_wallpaper_scene: "Settings › Appearance › Wallpaper has every scene.",
  make_backdrop: "Backdrop Lab builds one by hand: Settings › Appearance › Creator.",
  set_volume: "Quick settings on the Top Bar, or scroll on the volume icon.",
  set_mute: "Click the volume icon on the Top Bar.",
  set_brightness: "Quick settings on the Top Bar has the brightness bar.",
  set_night_light: "Quick settings on the Top Bar has Night light.",
  set_dnd: "Quick settings on the Top Bar has Do not disturb.",
  set_focus_mode: "Quick settings on the Top Bar has Focus.",
  set_calm_mode: "Settings › Appearance › Wallpaper has Calm.",
  start_timer: "Say \"timer 10 minutes\" in the Dock's search.",
  search_files: "Type in the Dock's search (Tab); file names show under Files.",
  open_settings_page: "Settings is the gear at the end of the Dock.",
  create_note: "Lens Notes opens from the Dock's search: type \"note\".",
  lock_screen: "Win+L locks the PC.",
  change_setting: "Settings has every setting of Lens. Search there by name.",
  app_volume: "Settings › Sound › Mixer has a slider for each app.",
  switch_sound: "Settings › Sound lists your speakers and headphones.",
  set_radio: "Quick settings on the Top Bar has Wi-Fi and Bluetooth.",
  hide_taskbar: "Settings › Dock & Bar › Behaviour has Hide the Windows taskbar.",
  show_taskbar: "Settings › Dock & Bar › Behaviour has Hide the Windows taskbar.",
  virtual_desktop: "Ctrl+Win+D opens a new desktop. Ctrl+Win+F4 closes the one in front.",
  power: "Right-click the Lens orb on the Top Bar for sleep, restart and shut down.",
};

export function teachFor(tool: string): string | undefined {
  return TEACH[tool];
}

// --- adapters ---------------------------------------------------------------------------------

function deskStep(s: AiToolStep): AgentStep {
  const state: StepState = s.state === "awaiting" ? "waiting" : s.state;
  return {
    id: s.call_id,
    label: s.summary || s.tool.replace(/_/g, " "),
    detail: s.state === "failed" ? s.message || "That didn't work." : s.state === "ok" ? s.message || undefined : undefined,
    state,
    asks: s.risk === "confirm",
    undoId: s.undoId,
    teach: teachFor(s.tool),
  };
}

/** The desktop loop's run state, as an Agent Space run. */
export function fromDesktop(goal: string, s: AiRunState, opts: { startedAt: number; endedAt?: number; paused?: boolean; stopped?: boolean } = { startedAt: 0 }): AgentRun {
  const steps = s.steps.map(deskStep);
  let phase: RunPhase;
  if (opts.stopped || s.status === "cancelled") phase = "stopped";
  else if (s.status === "idle") phase = "idle";
  else if (s.status === "error") phase = "error";
  else if (s.status === "done") phase = "done";
  else if (opts.paused) phase = "paused";
  else if (s.status === "waiting" || steps.some((x) => x.state === "waiting")) phase = "waiting";
  else if (steps.some((x) => x.state === "running")) phase = "running";
  else phase = s.text ? "running" : "thinking";
  const by = s.provider ? (s.model ? `${s.provider} · ${s.model}` : s.provider) : undefined;
  return { source: "desktop", goal, phase, steps, answer: s.text, by, error: s.error, startedAt: opts.startedAt, endedAt: opts.endedAt };
}

/** A surface request (src/ai/surfaceApi useAiRequest: routines, Magic Search), as a run. */
export function fromSurface(goal: string, s: AiRequestState, opts: { startedAt: number; endedAt?: number; paused?: boolean }): AgentRun {
  const steps: AgentStep[] = s.tools.map((t) => {
    const asks = t.risk !== "low";
    const state: StepState = t.result ? (t.result.ok ? "ok" : "failed") : t.decision === "denied" ? "skipped" : asks && !t.decision ? "waiting" : "running";
    return {
      id: t.call_id,
      label: t.summary || t.tool.replace(/_/g, " "),
      detail: t.result && !t.result.ok ? t.result.message || "That didn't work." : state === "skipped" ? "You skipped this" : undefined,
      state,
      asks,
      undoId: t.result?.undo_id,
      teach: teachFor(t.tool),
    };
  });
  const phase: RunPhase =
    s.phase === "idle" ? "idle"
    : s.phase === "cancelled" ? "stopped"
    : s.phase === "error" ? "error"
    : s.phase === "done" ? "done"
    // Pause agents holds steps, not the first answer to a question.
    : opts.paused && steps.length ? "paused"
    : steps.some((x) => x.state === "waiting") ? "waiting"
    : steps.some((x) => x.state === "running") ? "running"
    : s.text ? "running" : "thinking";
  const by = s.provider ? (s.model ? `${s.provider} · ${s.model}` : s.provider) : undefined;
  // Routines put their step lines in the text; with steps shown, keep the text for the answer.
  return { source: "desktop", goal, phase, steps, answer: s.text.trim(), by, error: s.error, startedAt: opts.startedAt, endedAt: opts.endedAt };
}

/** Lens Browser's timeline items, as an Agent Space run. */
export function fromBrowser(
  items: AgentItem[],
  opts: { busy: boolean; paused?: boolean; awaiting?: string | null; startedAt?: number; by?: string },
): AgentRun {
  // The goal is the person's first message of the run; later "Steer: …" lines are steering.
  const users = items.filter((i) => i.kind === "user") as { text: string; at: number }[];
  const goals = users.filter((u) => !u.text.startsWith("Steer: "));
  const goal = (goals[0] ?? users[0])?.text ?? "";
  const steps: AgentStep[] = [];
  let answer = "";
  let by = opts.by;
  for (const i of items) {
    switch (i.kind) {
      case "action":
        steps.push({ id: i.key, label: i.text, state: i.ok ? "ok" : "failed" });
        break;
      case "blocked":
        steps.push({ id: i.key, label: i.text, detail: i.reason, state: "skipped" });
        break;
      case "group":
        steps.push({ id: i.key, label: i.title, detail: [i.host, i.verbs.join(" · ")].filter(Boolean).join(" · ") || undefined, state: "ok" });
        break;
      case "answer":
        answer = i.text;
        by = i.provider ?? by;
        break;
      case "say":
        if (!answer) answer = i.text;
        break;
      case "result": {
        const r = i.result;
        const head = r.type === "place" ? r.name : r.title;
        if (head) steps.push({ id: i.key, label: head, detail: r.type === "place" ? r.sub ?? r.when : undefined, state: "ok" });
        break;
      }
    }
  }
  if (opts.awaiting) steps.push({ id: "awaiting", label: opts.awaiting, state: "waiting", asks: true });
  else if (opts.busy && !opts.paused) steps.push({ id: "now", label: "Working on the page", state: "running" });
  const phase: RunPhase = opts.awaiting ? "waiting" : opts.paused ? "paused" : opts.busy ? (steps.length ? "running" : "thinking") : goal ? "done" : "idle";
  const first = goals[0] ?? users[0];
  return { source: "browser", goal, phase, steps, answer, by, startedAt: opts.startedAt ?? first?.at ?? 0 };
}

// --- reading a run ----------------------------------------------------------------------------

export function isLive(r: AgentRun): boolean {
  return r.phase === "thinking" || r.phase === "running" || r.phase === "waiting" || r.phase === "paused";
}

export function waitingStep(r: AgentRun): AgentStep | undefined {
  return r.steps.find((s) => s.state === "waiting");
}

export function currentStep(r: AgentRun): AgentStep | undefined {
  return waitingStep(r) ?? r.steps.find((s) => s.state === "running");
}

/** Finished steps over all steps; skipped steps count as finished. */
export function progress(r: AgentRun): { done: number; total: number } {
  const done = r.steps.filter((s) => s.state === "ok" || s.state === "failed" || s.state === "skipped").length;
  return { done, total: r.steps.length };
}

export function undoableSteps(r: AgentRun): AgentStep[] {
  return r.steps.filter((s) => s.undoId && !s.undone && s.state === "ok");
}

/** What came of each Undo press, by undo id. */
export type UndoneSteps = Record<string, { state: "busy" | "undone" | "kept"; note?: string }>;

/** The run with its undone steps marked. */
export function withUndone(r: AgentRun, undone: UndoneSteps): AgentRun {
  if (!r.steps.some((s) => s.undoId && undone[s.undoId])) return r;
  return {
    ...r,
    steps: r.steps.map((s) => {
      const u = s.undoId ? undone[s.undoId] : undefined;
      return u ? { ...s, undone: u.state, detail: u.note ?? (u.state === "undone" ? "Undone" : s.detail) } : s;
    }),
  };
}

/** One plain line for the header: what Magic is doing, or how it ended. */
export function narrate(r: AgentRun): string {
  const now = currentStep(r);
  const { done, total } = progress(r);
  switch (r.phase) {
    case "idle":
      return "Ready when you are";
    case "thinking":
      return "Working out the steps";
    case "running":
      return now ? (total > 1 ? `Step ${Math.min(done + 1, total)} of ${total}: ${now.label}` : now.label) : "Writing the answer";
    case "waiting":
      return "Needs your OK to go on";
    case "paused":
      return "Paused. Nothing happens until you go on";
    case "stopped":
      return done ? `Stopped after ${done} ${done === 1 ? "step" : "steps"}` : "Stopped";
    case "error":
      return r.error && r.error.length < 90 ? r.error : "That didn't work. Try again.";
    case "done": {
      const failed = r.steps.filter((s) => s.state === "failed").length;
      if (!total) return "Done";
      return failed ? `Done. ${failed} of ${total} steps didn't work.` : `Done in ${total} ${total === 1 ? "step" : "steps"}`;
    }
  }
}

/** "12s", "1m 05s": tabular-friendly elapsed time. */
export function elapsedLabel(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  return `${m}m ${String(s % 60).padStart(2, "0")}s`;
}

/** The run, as the one presence event pets and the orb follow. */
export function presenceOf(r: AgentRun, at: number): MagicPresence {
  const step = currentStep(r)?.label;
  switch (r.phase) {
    case "thinking":
      return { state: "thinking", at };
    case "running":
      return { state: step ? "acting" : "thinking", step, at };
    case "waiting":
      return { state: "waiting", step, at };
    case "done":
      return { state: "done", at };
    case "error":
      return { state: "error", at };
    default:
      return { state: "idle", at };
  }
}
