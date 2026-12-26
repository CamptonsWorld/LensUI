// Lens Studio, the everything editor (docs/plans/lens-studio.md): every part of a desktop's look in
// one window, on one draft with undo and redo, with a live preview. Simple shows each part's big
// choices; Advanced shows every look setting from the catalogue. Lens Magic and outside AI apps
// work on the same draft. Nothing reaches the desktop until Apply, and Apply has an Undo.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { AppWindow, Check, Eye, MessageCircle, Monitor, MousePointer2, Palette, Plus, Redo2, Share2, Type, Undo2, Activity, PanelBottom, Smile } from "lucide-react";
import { LensMark } from "../../presence/LensMark";
import { Segmented } from "../../ui/Segmented";
import { toast } from "../../ui/Toast";
import { canRedo, canUndo, edit, open, redo, undo, type Draft } from "../v2/draft";
import { partOf, type PartId } from "./catalogue";
import { PARTS, partById } from "./parts";
import { changesBetween, fromAI, pathWords, putBack, valueWords, withChanges, withTheme, type Values } from "./model";
import { applyDraft, readLiveValues, undoApply } from "./apply";
import { Preview } from "./Preview";
import { PartPane } from "./panes";
import { MagicCard, ProposalCard, type Proposal } from "./magicCards";
import { listDesks, openDesk, saveDesk, type DeskInfo } from "./desks";
import { STUDIO_EVENTS, reportDraft, readPendingPart, openStudioOn, takePending } from "./bridge";
import { vars } from "./vars";
import "./editor.css";

const ICONS: Record<PartId, React.ComponentType<{ size?: number; strokeWidth?: number }>> = {
  looks: Palette,
  desktop: Monitor,
  dock: PanelBottom,
  windows: AppWindow,
  chat: MessageCircle,
  icons: MousePointer2,
  colour: Type,
  motion: Activity,
  buddy: Smile,
  share: Share2,
};

export type Mode = "simple" | "advanced";

export interface StudioEditorProps {
  /** The Studio window's own buttons (minimise, maximise, close). */
  windowControls?: React.ReactNode;
  /** Opens Backdrop Lab or the wallpaper picker in the same window. */
  onOpenTool?: (tool: "backdrop" | "wallpapers") => void;
  /** Starting values instead of the live ones (tests, the parity harness). */
  initialValues?: Values;
}

export function StudioEditor({ windowControls, onOpenTool, initialValues }: StudioEditorProps) {
  const [draft, setDraft] = useState<Draft<Values> | null>(initialValues ? open(initialValues) : null);
  const [part, setPart] = useState<PartId>(() => readPendingPart() ?? "looks");
  const [mode, setMode] = useState<Mode>(() => (localStorage.getItem("lens.studio.mode") === "advanced" ? "advanced" : "simple"));
  const [comparing, setComparing] = useState(false);
  const [deskName, setDeskName] = useState("My desk");
  const [desks, setDesks] = useState<DeskInfo[]>([]);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    if (initialValues) return;
    readLiveValues().then((v) => setDraft(open(v)));
  }, [initialValues]);
  const refreshDesks = useCallback(() => void listDesks().then(setDesks), []);
  useEffect(refreshDesks, [refreshDesks]);
  useEffect(() => localStorage.setItem("lens.studio.mode", mode), [mode]);

  const values = draft?.present ?? {};
  const base = draft?.base ?? {};
  const changes = useMemo(() => (draft ? changesBetween(draft.base, draft.present) : []), [draft]);

  /** Lays changes on the draft as one undo step; says what was refused. `quiet`: putting one setting back. */
  const change = useCallback((next: Record<string, unknown>, quiet = false) => {
    setDraft((d) => {
      if (!d) return d;
      const m = withChanges(d.present, quiet ? next : withTheme(d.present, next));
      if (m.refused.length && !quiet) toast.error(`Lens Studio left out ${m.refused.map((r) => pathWords(r.path)).join(", ")}: ${m.refused[0].why}.`);
      return edit(d, m.values);
    });
  }, []);
  const set = useCallback((path: string, value: unknown) => change({ [path]: value }), [change]);
  const reset = useCallback((path: string) => change(putBack(base, values, path), true), [change, base, values]);

  // Ctrl+Z / Ctrl+Y, except while typing in a field (its own undo wins there).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) {
        e.preventDefault();
        setDraft((d) => (d ? undo(d) : d));
      } else if (k === "y" || (k === "z" && e.shiftKey)) {
        e.preventDefault();
        setDraft((d) => (d ? redo(d) : d));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Outside AI apps (MCP lens_studio_*): open on a part, and proposals that wait for the person.
  // A window that was still being built when an app asked picks the ask up from Lens Core here.
  useEffect(() => {
    takePending().then((p) => {
      if (p.part) setPart(p.part);
      if (p.proposal) setProposal({ ...p.proposal, changes: fromAI(p.proposal.changes ?? {}) });
    });
    const uns = [
      listen<{ part?: string }>(STUDIO_EVENTS.open, (e) => {
        const p = e.payload?.part;
        if (p && PARTS.some((x) => x.id === p)) setPart(p as PartId);
      }),
      listen<Proposal>(STUDIO_EVENTS.proposal, (e) => setProposal({ ...e.payload, changes: fromAI(e.payload.changes ?? {}) })),
    ];
    return () => uns.forEach((u) => u.then((f) => f()));
  }, []);
  useEffect(() => {
    if (draft) reportDraft(part, mode, draft.base, draft.present);
  }, [draft, part, mode]);

  const apply = async () => {
    if (!draft || !changes.length || applying) return;
    setApplying(true);
    const before = draft.base;
    const after = draft.present;
    try {
      const result = await applyDraft(before, after);
      setDraft((d) => (d ? { ...d, base: after } : d));
      toast.success(`Applied ${result.applied} ${result.applied === 1 ? "change" : "changes"} to your desktop.`, {
        durationMs: 8000,
        action: {
          label: "Undo",
          onClick: () => {
            undoApply(result, before)
              .then(() => setDraft((d) => (d ? { ...d, base: before } : d)))
              .catch((e) => toast.error(`Couldn't undo: ${String(e)}`));
          },
        },
      });
    } catch (e) {
      toast.error(`Lens didn't apply the draft: ${String(e)}`);
    } finally {
      setApplying(false);
    }
  };

  const saveAsDesk = async (name: string) => {
    const n = name.trim() || "My desk";
    try {
      await saveDesk(n, values);
      setDeskName(n);
      toast.success(`Saved "${n}".`);
      refreshDesks();
    } catch (e) {
      toast.error(`Couldn't save the desk: ${String(e)}`);
    }
  };
  const loadDesk = async (name: string) => {
    try {
      const got = await openDesk(name, values);
      setDraft((d) => (d ? edit(d, got.values) : d));
      setDeskName(name);
      toast(`Opened "${name}" as a draft${got.skipped ? `; ${got.skipped} settings this Lens doesn't have were left out` : ""}. Apply to use it.`);
    } catch (e) {
      toast.error(String(e));
    }
  };

  if (!draft) {
    return (
      <div className="lse is-loading" aria-busy="true">
        <div className="lse-loading">Reading your desktop's look…</div>
      </div>
    );
  }

  const shown = comparing ? draft.base : draft.present;
  const p = partById(part);

  return (
    <div className="lse" data-mode={mode}>
      <header className="lse-head" data-tauri-drag-region>
        <LensMark size={28} />
        <div className="lse-brand" data-tauri-drag-region>
          <span className="lse-brand-name">Lens Studio</span>
          <span className="lse-brand-sub">Make your whole desktop</span>
        </div>
        <span className="lse-desk-chip" data-tip="The desk you're editing">
          <span className="lse-desk-swatch" style={vars({ "--sw": String(values["theme.customAccent"] ?? "#60A5FA") })} />
          {deskName}
          <span className="lse-desk-state">{changes.length ? "· draft" : "· as now"}</span>
        </span>
        <span className="lse-head-gap" data-tauri-drag-region />
        <Segmented<Mode>
          label="How much to show"
          className="lse-mode"
          value={mode}
          options={[
            { id: "simple", label: "Simple" },
            { id: "advanced", label: "Advanced" },
          ]}
          onChange={setMode}
        />
        <button type="button" className="lens-raised is-icon is-small" aria-label="Undo" data-tip="Undo (Ctrl+Z)" disabled={!canUndo(draft)} onClick={() => setDraft(undo(draft))}>
          <Undo2 size={14} strokeWidth={2.4} aria-hidden />
        </button>
        <button type="button" className="lens-raised is-icon is-small" aria-label="Redo" data-tip="Redo (Ctrl+Y)" disabled={!canRedo(draft)} onClick={() => setDraft(redo(draft))}>
          <Redo2 size={14} strokeWidth={2.4} aria-hidden />
        </button>
        <button
          type="button"
          className="lens-raised is-small"
          aria-pressed={comparing}
          disabled={!changes.length}
          data-tip="Hold to see your desktop as it is now"
          onPointerDown={() => setComparing(true)}
          onPointerUp={() => setComparing(false)}
          onPointerLeave={() => setComparing(false)}
          onKeyDown={(e) => (e.key === " " || e.key === "Enter") && setComparing(true)}
          onKeyUp={() => setComparing(false)}
        >
          <Eye size={14} strokeWidth={2.4} aria-hidden /> Compare
        </button>
        <button type="button" className="lens-raised is-small is-primary" disabled={!changes.length || applying} onClick={apply} data-studio-apply>
          <Check size={14} strokeWidth={2.6} aria-hidden /> {applying ? "Applying…" : "Apply to my desktop"}
        </button>
        {windowControls ? <span className="lse-winbtns">{windowControls}</span> : null}
      </header>

      <div className="lse-body">
        <nav className="lse-rail" aria-label="What to edit">
          <span className="lse-label">Edit</span>
          <div className="lse-plate">
            {PARTS.map((x) => {
              const Icon = ICONS[x.id];
              const count = changes.filter((c) => partOfChange(c.path) === x.id).length;
              return (
                <button key={x.id} type="button" className="lse-railkey" aria-current={part === x.id ? "page" : undefined} data-weight="medium" data-part={x.id} onClick={() => setPart(x.id)}>
                  <span className="lse-railkey-ico">
                    <Icon size={16} strokeWidth={2.2} />
                  </span>
                  <span className="lse-railkey-text">
                    <span className="lse-railkey-label">{x.label}</span>
                    <span className="lse-railkey-sub">{x.sub}</span>
                  </span>
                  {count ? <span className="lse-railkey-count" aria-label={`${count} changed`}>{count}</span> : null}
                </button>
              );
            })}
          </div>
          <span className="lse-rail-gap" />
          <span className="lse-label">Your desks</span>
          <div className="lse-desks">
            {desks.slice(0, 6).map((d) => (
              <button key={d.name} type="button" className="lse-desk" aria-pressed={d.name === deskName} data-tip={`Open "${d.name}" as a draft`} onClick={() => loadDesk(d.name)}>
                <span className="lse-desk-thumb" style={vars({ "--sw": d.accent ?? "#60A5FA" })}>
                  <span />
                </span>
                <span className="lse-desk-name">{d.name}</span>
              </button>
            ))}
          </div>
          <button type="button" className="lens-raised is-small lse-savedesk" onClick={() => setPart("share")}>
            <Plus size={14} strokeWidth={2.4} aria-hidden /> Save as a new desk
          </button>
        </nav>

        <main className="lse-stage">
          <div className="lse-stage-head">
            <span className="lse-live" aria-hidden />
            <span className="lse-stage-title">{comparing ? "Your desktop now" : "Live preview"}</span>
            <span className="lse-stage-sub">Your Dock, bar and windows, wearing the draft</span>
            <span className="lse-head-gap" />
            <span className="lse-count">{changes.length ? `${changes.length} ${changes.length === 1 ? "change" : "changes"} in the draft` : "No changes yet"}</span>
          </div>
          <div className="lse-frame">
            <Preview values={shown} onPick={setPart} />
          </div>
          <div className="lse-stage-foot">
            <span>Click anything in the preview to edit it</span>
            <span className="lse-head-gap" />
            <span>
              <kbd>Ctrl</kbd> <kbd>Z</kbd> undo · <kbd>Ctrl</kbd> <kbd>Y</kbd> redo
            </span>
            <span>Nothing changes on your desktop until Apply</span>
          </div>
        </main>

        <aside className="lse-pane" aria-label={`${p.label} settings`}>
          <div className="lse-pane-scroll">
            {proposal ? (
              <ProposalCard
                proposal={proposal}
                values={values}
                onShow={(next) => {
                  change(next);
                  setProposal(null);
                }}
                onDismiss={() => setProposal(null)}
              />
            ) : null}
            <div className="lse-pane-head">
              <span className="lse-pane-ico">{React.createElement(ICONS[part], { size: 17, strokeWidth: 2.3 })}</span>
              <span className="lse-pane-titles">
                <span className="lse-pane-title">{p.label}</span>
                <span className="lse-pane-intro">{p.intro}</span>
              </span>
            </div>
            <PartPane
              part={part}
              mode={mode}
              values={values}
              base={base}
              set={set}
              change={change}
              reset={reset}
              deskName={deskName}
              desks={desks}
              onSaveDesk={saveAsDesk}
              onOpenDesk={loadDesk}
              onDesksChanged={refreshDesks}
              onOpenTool={onOpenTool}
              onShowAdvanced={() => setMode("advanced")}
            />
          </div>
          <MagicCard values={values} onSuggest={(next) => change(next)} />
        </aside>
      </div>
      {changes.length ? (
        <div className="lse-sr" aria-live="polite">
          {changes
            .slice(-1)
            .map((c) => `${pathWords(c.path)}: ${valueWords(c.path, c.to)}`)
            .join("")}
        </div>
      ) : null}
    </div>
  );
}

function partOfChange(path: string): PartId | null {
  return partOf(path);
}

/** Opens Lens Studio from anywhere in Lens, optionally on a part. */
export function openLensStudio(part?: PartId): void {
  openStudioOn(part);
}
