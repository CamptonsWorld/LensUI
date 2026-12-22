// The Agent Space in every phase, in both skins: ?skin=matte|workroom&preset=…&w=420&pet=<starter id>
import { withUndone } from "../../../src/lensmagic/agent/harness";
import React from "react";
import ReactDOM from "react-dom/client";
import "../../../src/styles/tokens.css";
import "../../../src/styles/global.css";
import { AgentSpace, type AgentSkin } from "../../../src/lensmagic/agent/AgentSpace";
import { fromDesktop } from "../../../src/lensmagic/agent/harness";
import { INITIAL_RUN, type AiRunState, type AiToolStep } from "../../../src/ai/contract";
import { lighten, packById } from "../../../src/themes/packs";
import { KeepInMind } from "../../../src/lensmagic/agent/KeepInMind";
import { Button } from "../../../src/ui/Button";
import { STARTER_PETS } from "../../../src/pets/art/starters";

const p = new URLSearchParams(location.search);
const skin = (p.get("skin") || "matte") as AgentSkin;
const preset = p.get("preset") || "obsidian";
const w = Number(p.get("w") || 400);
const pet = p.get("pet") ? STARTER_PETS.find((x) => x.id === p.get("pet")) ?? STARTER_PETS[0] : null;

const root = document.documentElement;
const pack = packById(preset);
root.dataset.preset = preset;
root.dataset.scheme = pack?.scheme ?? "dark";
if (pack?.base) {
  root.style.setProperty("--lens-pack-base", pack.base);
  root.style.setProperty("--lens-pack-elevated", pack.scheme === "light" ? "#FFFFFF" : lighten(pack.base, 0.045));
}
root.style.setProperty("--lens-accent", pack?.accent ?? "#fafafa");
root.style.setProperty("--lens-radius", `${pack?.radius ?? 14}px`);

const T0 = 1_000_000;
const step = (call_id: string, tool: string, summary: string, state: AiToolStep["state"], risk: AiToolStep["risk"] = "low", message?: string): AiToolStep =>
  ({ call_id, tool, args: {}, summary, state, risk, message, undoId: state === "ok" && tool !== "close_app" ? `undo-${call_id}` : undefined });
const run = (over: Partial<AiRunState>): AiRunState => ({ ...INITIAL_RUN, id: "r", status: "running", ...over });
const goal = "Set me up for focus: Edge left, Code right, quiet notifications";

const SCENES: { id: string; caption: string; state: AiRunState; teach?: boolean; extra?: Record<string, unknown> }[] = [
  { id: "thinking", caption: "Working out the steps", state: run({}) },
  {
    id: "running",
    caption: "Step by step, Pause and Stop always there",
    state: run({ steps: [step("a", "snap_window", "Snap Edge to the left", "ok"), step("b", "snap_window", "Snap VS Code to the right", "running"), ] }),
  },
  {
    id: "waiting",
    caption: "One clear ask when a step needs you",
    state: run({ status: "waiting", steps: [step("a", "snap_window", "Snap Edge to the left", "ok"), step("b", "snap_window", "Snap VS Code to the right", "ok"), step("c", "close_app", "Close Spotify", "awaiting", "confirm")] }),
  },
  {
    id: "done",
    caption: "Done, with Undo and how to do it yourself",
    teach: true,
    state: run({
      status: "done",
      provider: "Ollama",
      model: "llama3.2",
      text: "Edge is on the left, VS Code on the right, and Do not disturb is on until 5 pm.",
      steps: [step("a", "snap_window", "Snap Edge to the left", "ok"), step("b", "snap_window", "Snap VS Code to the right", "ok"), step("c", "set_dnd", "Turn on Do not disturb until 5 pm", "ok")],
    }),
  },
  {
    id: "undone",
    caption: "Undo keeps what you changed since, and says so",
    state: run({
      status: "done",
      steps: [step("a", "snap_window", "Snap Edge to the left", "ok"), step("b", "set_volume", "Set volume to 20%", "ok"), step("c", "set_dnd", "Turn on Do not disturb", "ok")],
    }),
  },
];
const UNDONE = { "undo-a": { state: "undone" as const }, "undo-b": { state: "kept" as const, note: "Volume changed again after that, so Lens left it alone." }, "undo-c": { state: "undone" as const } };

const noop = () => undefined;
ReactDOM.createRoot(document.getElementById("root")!).render(
  <div style={{ display: "flex", gap: 24, padding: 24, alignItems: "flex-start", minHeight: "100%", boxSizing: "border-box", background: "var(--lens-bg-base)" }}>
    {SCENES.map((s) => {
      const base = fromDesktop(goal, s.state, { startedAt: T0, endedAt: s.state.status === "done" ? T0 + 14_000 : undefined });
      const r = s.id === "undone" ? withUndone(base, UNDONE) : base;
      return (
        <figure key={s.id} data-scene={s.id} style={{ margin: 0, width: w, flex: "none" }}>
          <AgentSpace
            run={r}
            skin={skin}
            pet={pet}
            now={T0 + 8_000}
            teach={s.teach}
            onTeach={noop}
            onApprove={noop}
            onDeny={noop}
            onPause={noop}
            onStop={noop}
            onUndo={noop}
            onUndoAll={noop}
            undoNote={s.id === "undone" ? "2 of 3 undone. Volume changed again after that, so Lens left it alone." : undefined}
            onSteer={noop}
            privacy={s.id === "done" ? "Stayed on this PC" : undefined}
            extra={s.id === "done" ? <KeepInMind line="Call me Sam." /> : null}
            actions={s.id === "done" ? <><Button size="sm" variant="ghost">Open in Command</Button><Button size="sm" variant="ghost">Clear</Button></> : null}
          />
          <figcaption style={{ marginTop: 10, font: "12px var(--font-sans)", color: "var(--lens-fg-secondary)" }}>{s.caption}</figcaption>
        </figure>
      );
    })}
  </div>
);
