// Settings › Lens Magic › Make it yours: routines (plain steps Lens runs in order, each through the
// usual approvals) and skills (instructions you turn on). Your own / commands live in Lens
// Command and are linked from here. Nothing in this card learns from you or sends anything.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { Check, Download, Eye, FileUp, Play, Plus, Trash2, X } from "lucide-react";
import { useRoutineRun } from "./useRoutineRun";
import { openSettingsAt } from "../update/useLensUpdate";
import {
  EMPTY_STORE,
  MAGIC_UPDATED,
  MAX_ROUTINE_STEPS,
  STARTER_ROUTINES,
  STARTER_SKILLS,
  magicGet,
  magicPreviewRun,
  magicPreviewSteps,
  magicReset,
  magicSave,
  magicSkillMarkdown,
  magicSkillParse,
  newId,
  skillFileName,
  takeSaved,
  type MagicRoutine,
  type MagicSkill,
  type MagicStore,
  type SavedRun,
  type SavedStepPreview,
  type StepPreview,
} from "./magicApi";
import { oops } from "../ui/oops";
import { Toggle } from "../ui/Toggle";
import { Segmented } from "../ui/Segmented";
import { invoke } from "@tauri-apps/api/core";
import { aiSetConfig } from "../ai/client";
import { DEFAULT_AI_CONFIG, type AiConfig, type AgentSkinId } from "../ai/contract";
import { MAGIC_LIVING_NOTE } from "./brand";
import { LIVING_FILE, livingGet, livingReset, livingSet, sizeMeter } from "./livingNotes";
import "./meetMagic.css";
import { PC_CONTROL_ON, PETS_ON, SAVE_RUN_ON } from "../features";

const allIds = (s: MagicStore) => [...s.routines, ...s.skills, ...s.saved_runs].map((x) => x.id);

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const RoutineEditor: React.FC<{
  routine: MagicRoutine;
  onChange: (r: MagicRoutine) => void;
  onDelete: () => void;
  onRun: () => void;
  running: boolean;
}> = ({ routine, onChange, onDelete, onRun, running }) => {
  const [preview, setPreview] = useState<StepPreview[]>([]);
  useEffect(() => {
    const t = window.setTimeout(() => {
      magicPreviewSteps(routine.steps).then(setPreview).catch(() => setPreview([]));
    }, 250);
    return () => window.clearTimeout(t);
  }, [routine.steps]);
  const setStep = (i: number, v: string) => onChange({ ...routine, steps: routine.steps.map((s, j) => (j === i ? v : s)) });
  return (
    <div className="ms-item">
      <div className="ms-item-row">
        <input
          className="cc-input"
          aria-label="Routine name"
          value={routine.name}
          maxLength={60}
          onChange={(e) => onChange({ ...routine, name: e.target.value })}
          data-strong="1"
        />
        <button type="button" className="cc-btn" onClick={onRun} disabled={running || routine.steps.every((s) => !s.trim())}>
          <Play size={12} strokeWidth={2.6} aria-hidden="true" /> Run
        </button>
        <button type="button" className="cc-btn-ghost ms-icon-btn" aria-label={`Delete ${routine.name}`} onClick={onDelete}>
          <Trash2 size={13} strokeWidth={2.4} aria-hidden="true" />
        </button>
      </div>
      <div className="ms-steps">
        {routine.steps.map((s, i) => {
          const p = preview[i];
          const known = p && p.text === s;
          return (
            <React.Fragment key={i}>
              <div className="ms-step">
                <span className={`ms-step-check ${known ? (p.ok ? "ok" : "bad") : ""}`} aria-hidden="true">
                  {known ? p.ok ? <Check size={13} strokeWidth={2.8} /> : <X size={13} strokeWidth={2.8} /> : <span className="ms-item-sub">{i + 1}</span>}
                </span>
                <input
                  className="cc-input"
                  aria-label={`Step ${i + 1}`}
                  value={s}
                  maxLength={160}
                  placeholder="e.g. do not disturb for an hour"
                  onChange={(e) => setStep(i, e.target.value)}
                />
                <button
                  type="button"
                  className="cc-btn-ghost ms-icon-btn"
                  aria-label={`Remove step ${i + 1}`}
                  onClick={() => onChange({ ...routine, steps: routine.steps.filter((_, j) => j !== i) })}
                >
                  <X size={12} strokeWidth={2.4} aria-hidden="true" />
                </button>
              </div>
              {known && s.trim() && (
                <div className={`ms-step-sum ${p.ok ? "" : "bad"}`}>{p.ok ? p.summary : "Lens doesn't understand this step yet. Try simpler words."}</div>
              )}
            </React.Fragment>
          );
        })}
        {routine.steps.length < MAX_ROUTINE_STEPS && (
          <button type="button" className="cc-btn-ghost ms-start" onClick={() => onChange({ ...routine, steps: [...routine.steps, ""] })}>
            <Plus size={12} strokeWidth={2.6} aria-hidden="true" /> Add a step
          </button>
        )}
      </div>
    </div>
  );
};

/** A routine saved from a run: rename it, take a step out, run it or delete it. */
const SavedRunEditor: React.FC<{
  saved: SavedRun;
  onChange: (r: SavedRun) => void;
  onDelete: () => void;
  onRun: () => void;
  running: boolean;
}> = ({ saved, onChange, onDelete, onRun, running }) => {
  const [preview, setPreview] = useState<SavedStepPreview[]>([]);
  useEffect(() => {
    let stale = false;
    magicPreviewRun(saved.steps)
      .then((p) => !stale && setPreview(p))
      .catch(oops("read that routine's steps"));
    return () => {
      stale = true;
    };
  }, [saved.steps]);
  return (
    <div className="ms-item">
      <div className="ms-item-row">
        <input
          className="cc-input"
          aria-label="Routine name"
          value={saved.name}
          maxLength={60}
          onChange={(e) => onChange({ ...saved, name: e.target.value })}
          data-strong="1"
        />
        <button type="button" data-weight="medium" className="cc-btn" onClick={onRun} disabled={running}>
          <Play size={12} strokeWidth={2.6} aria-hidden="true" /> Run
        </button>
        <button type="button" className="cc-btn-ghost ms-icon-btn" aria-label={`Delete ${saved.name}`} onClick={onDelete}>
          <Trash2 size={13} strokeWidth={2.4} aria-hidden="true" />
        </button>
      </div>
      <div className="ms-steps">
        {saved.steps.map((_, i) => {
          const p = preview.length === saved.steps.length ? preview[i] : undefined;
          return (
            <React.Fragment key={i}>
              <div className="ms-step">
                <span className={`ms-step-check ${p ? (p.ok ? "ok" : "bad") : ""}`} aria-hidden="true">
                  {p && !p.ok ? <X size={13} strokeWidth={2.8} /> : <Check size={13} strokeWidth={2.8} />}
                </span>
                <span className="ms-grow">{p?.summary ?? ""}</span>
                {saved.steps.length > 1 && (
                  <button
                    type="button"
                    className="cc-btn-ghost ms-icon-btn"
                    aria-label={`Remove step ${i + 1}`}
                    onClick={() => onChange({ ...saved, steps: saved.steps.filter((_, j) => j !== i) })}
                  >
                    <X size={12} strokeWidth={2.4} aria-hidden="true" />
                  </button>
                )}
              </div>
              {p && (p.detail || !p.ok) && <div className={`ms-step-sum ms-saved-detail ${p.ok ? "" : "bad"}`}>{p.ok ? p.detail : p.reason}</div>}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};

const SkillEditor: React.FC<{ skill: MagicSkill; onChange: (s: MagicSkill) => void; onDelete: () => void }> = ({ skill, onChange, onDelete }) => {
  const [open, setOpen] = useState(!skill.instructions);
  return (
    <div className="ms-item">
      <div className="ms-item-row">
        <button type="button" className="ms-item-name ms-item-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
          {skill.name || "New skill"}
          <span className="ms-item-sub ms-plain">
            {"  "}
            {skill.description || (skill.source === "imported" ? "Imported" : "")}
          </span>
        </button>
        <button
          type="button"
          role="switch"
          aria-checked={skill.enabled}
          aria-label={`Use ${skill.name}`}
          className={`cc-toggle ${skill.enabled ? "on" : ""}`}
          onClick={() => onChange({ ...skill, enabled: !skill.enabled })}
        />
        <button
          type="button"
          className="cc-btn-ghost ms-icon-btn"
          aria-label={`Export ${skill.name}`}
          onClick={() => magicSkillMarkdown(skill).then((md) => download(skillFileName(skill), md)).catch(oops("export the skill"))}
        >
          <Download size={13} strokeWidth={2.4} aria-hidden="true" />
        </button>
        <button type="button" className="cc-btn-ghost ms-icon-btn" aria-label={`Delete ${skill.name}`} onClick={onDelete}>
          <Trash2 size={13} strokeWidth={2.4} aria-hidden="true" />
        </button>
      </div>
      {open && (
        <>
          <div className="ms-item-row">
            <input className="cc-input" aria-label="Skill name" placeholder="Name" value={skill.name} maxLength={60} onChange={(e) => onChange({ ...skill, name: e.target.value })} data-flex="1" />
            <input
              className="cc-input"
              aria-label="When to use it"
              placeholder="When to use it"
              value={skill.description}
              maxLength={200}
              onChange={(e) => onChange({ ...skill, description: e.target.value })}
              data-flex="2"
            />
          </div>
          <textarea
            className="cc-input ms-textarea"
            aria-label="Instructions"
            placeholder="What Lens Magic should do, in your words."
            value={skill.instructions}
            maxLength={6000}
            onChange={(e) => onChange({ ...skill, instructions: e.target.value })}
          />
        </>
      )}
    </div>
  );
};

const readAi = async (): Promise<AiConfig> => {
  const cfg = await invoke<{ ai?: Partial<AiConfig> }>("get_config");
  return { ...DEFAULT_AI_CONFIG, ...(cfg?.ai ?? {}) };
};

/** Living notes: a short note in the person's words that Lens Magic reads before it answers.
 *  Off by default. Only the person's Save and Clear write the file; Lens never adds to it alone. */
export const LivingNotes: React.FC = () => {
  const [on, setOn] = useState(false);
  const [text, setText] = useState("");
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState(false);
  const [cleared, setCleared] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    readAi()
      .then((ai) => setOn(!!ai.living_context))
      .catch(oops("load Lens Magic's settings"));
    livingGet()
      .then((t) => {
        setText(t);
        setSaved(t);
      })
      .catch(oops("load your notes"));
    const un = listen<{ ai?: Partial<AiConfig> }>("lens://config-updated", (e) => setOn(!!e.payload?.ai?.living_context));
    return () => {
      void un.then((f) => f());
    };
  }, []);

  const meter = sizeMeter(text);
  const dirty = text.replace(/\r/g, "").trim() !== saved;

  const toggle = async (next: boolean) => {
    await aiSetConfig({ ...(await readAi()), living_context: next });
    setOn(next);
  };

  const save = async (value: string, done: string) => {
    setBusy(true);
    try {
      const out = await livingSet(value);
      setText(out);
      setSaved(out);
      setError(null);
      setNote(done);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };

  const clear = async () => {
    setBusy(true);
    try {
      await livingReset();
      setCleared(saved || text);
      setText("");
      setSaved("");
      setError(null);
      setNote(null);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="cc-card ms" data-guide-id="lensmagic.living">
      <div className="cc-row">
        <div>
          <div className="ms-title" id="ms-living-title">
            Living notes
          </div>
          <div className="cc-desc">{MAGIC_LIVING_NOTE}</div>
        </div>
        <Toggle className="cc-toggle" label="Keep my notes in mind" checked={on} onChange={toggle} />
      </div>
      <textarea
        className="cc-input ms-textarea ms-living-text"
        aria-labelledby="ms-living-title"
        placeholder={"e.g. Call me Sam. I write in British English.\nMy work lives in D:\\Projects. Keep answers short."}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setCleared(null);
          setNote(null);
        }}
      />
      <div className="ms-item-row">
        <span className={`ms-meter ms-grow ${meter.over ? "is-over" : ""}`} aria-live="polite">
          {meter.over ? `${meter.label}. Make it a little shorter to save.` : meter.label}
          {!on && !meter.over && text.trim() ? ". Turn on Keep my notes in mind to use them." : ""}
        </span>
        {cleared !== null ? (
          <button type="button" data-weight="medium" className="cc-btn-ghost" disabled={busy} onClick={() => void save(cleared, "Notes are back.").then(() => setCleared(null))}>
            Undo
          </button>
        ) : (
          <button type="button" data-weight="medium" className="cc-btn-ghost" disabled={busy || (!text.trim() && !saved)} onClick={() => void clear()}>
            Clear notes
          </button>
        )}
        <button type="button" data-weight="heavy" className="cc-btn" disabled={busy || !dirty || meter.over} onClick={() => void save(text, "Saved.")}>
          Save
        </button>
      </div>
      <div className="cc-desc">
        {cleared !== null ? "Notes cleared. " : note ? `${note} ` : ""}
        Kept in {LIVING_FILE}. You can also open it in any text editor.
      </div>
      {error && (
        <div className="cc-desc" role="alert">
          {error}
        </div>
      )}
    </div>
  );
};

/** Settings › Lens Magic › Make it yours: how Magic's work looks in the Agent Space. */
export const AgentLook: React.FC = () => {
  const [skin, setSkin] = useState<AgentSkinId>("matte");
  useEffect(() => {
    readAi()
      .then((ai) => setSkin(ai.agent_skin === "workroom" ? "workroom" : "matte"))
      .catch(oops("load Lens Magic's settings"));
  }, []);
  const pick = async (next: AgentSkinId) => {
    setSkin(next);
    try {
      await aiSetConfig({ ...(await readAi()), agent_skin: next });
    } catch (e) {
      oops("save the look")(e);
    }
  };
  return (
    <div className="cc-card ms" data-guide-id="lensmagic.look">
      <div className="cc-row">
        <div>
          <div className="ms-title">How Lens shows its work</div>
          <div className="cc-desc">
            {skin === "workroom"
              ? PETS_ON
                ? "A little pixel room where Lens works on each step. If you have a pet, it takes the seat."
                : "A little pixel room where Lens works on each step."
              : "A calm card with the Lens orb, the steps and the answer."}
          </div>
        </div>
        <Segmented<AgentSkinId>
          label="How Lens shows its work"
          value={skin}
          options={[
            { id: "matte", label: "Matte" },
            { id: "workroom", label: "Workroom" },
          ]}
          onChange={(v) => void pick(v)}
        />
      </div>
    </div>
  );
};

export const MagicStudio: React.FC = () => {
  const [store, setStore] = useState<MagicStore>(EMPTY_STORE);
  const [error, setError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [runningId, setRunningId] = useState<string | null>(null);
  const run = useRoutineRun();
  const saveTimer = useRef<number | undefined>(undefined);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    magicGet().then(setStore).catch(oops("load your routines and skills"));
    const un = listen<MagicStore>(MAGIC_UPDATED, (e) => {
      if (!saveTimer.current) setStore((mine) => takeSaved(mine, e.payload));
    });
    return () => {
      void un.then((f) => f());
    };
  }, []);

  /** Edits show at once and save shortly after the last keystroke. */
  const update = useCallback((next: MagicStore) => {
    setStore(next);
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      saveTimer.current = undefined;
      magicSave(next)
        .then(() => setError(null))
        .catch((e) => setError(String(e)));
    }, 500);
  }, []);

  const runRoutine = async (r: MagicRoutine | SavedRun) => {
    window.clearTimeout(saveTimer.current);
    saveTimer.current = undefined;
    setRunningId(r.id);
    try {
      await magicSave(store);
    } catch (e) {
      setError(String(e));
    }
    await run.run(r.id);
  };

  const addRoutine = (base?: Omit<MagicRoutine, "id">) =>
    update({ ...store, routines: [...store.routines, { id: newId("r", allIds(store)), name: base?.name ?? "New routine", steps: base?.steps ?? [""] }] });
  /** The bar that comes up says the rest, and what is kept comes back as `MAGIC_UPDATED` (docs/plans/buddy-watches-you.md). */
  const watchMe = () =>
    invoke("pc_watch", { say: "watch me" })
      .then(() => setError(null))
      .catch((e) => setError(String(e)));
  const addSkill = (base?: Omit<MagicSkill, "id">) =>
    update({
      ...store,
      skills: [...store.skills, { id: newId("s", allIds(store)), name: "", description: "", instructions: "", enabled: false, source: "you", ...base }],
    });

  const importSkill = async (file: File) => {
    try {
      const text = await file.text();
      const skill = await magicSkillParse(text);
      addSkill(skill);
      setError(null);
    } catch (e) {
      setError(String(e));
    }
  };

  const pending = run.asks;

  const runOutput = (id: string) =>
    runningId === id && run.state.phase !== "idle" ? (
      <div className="ms-run-out" role="status">
        {run.state.text || "Running…"}
        {run.state.error && run.state.phase === "error" ? `\n${run.state.error}` : ""}
        {pending.map((t) => (
          <span key={t.call_id} className="ms-item-row ms-ask">
            <span className="ms-grow">{t.summary}</span>
            <button type="button" className="cc-btn" onClick={() => void run.decide(t.call_id, true)}>
              Allow
            </button>
            <button type="button" className="cc-btn-ghost" onClick={() => void run.decide(t.call_id, false)}>
              Skip
            </button>
          </span>
        ))}
      </div>
    ) : null;

  return (
    <div className="cc-card ms" data-guide-id="lensmagic.studio">
      <div className="ms-head">
        <div>
          <div className="ms-title">Routines</div>
          <div className="cc-desc">A name and a few plain steps. Run one here, from the Magic orb, or type or say "run" and its name. Anything risky still asks first.</div>
        </div>
        <div className="ms-btns">
          {PC_CONTROL_ON && (
            <button type="button" className="cc-btn-ghost" data-tip="Do it once, and Lens writes down the steps" onClick={() => void watchMe()}>
              <Eye size={12} strokeWidth={2.4} aria-hidden="true" /> Show Lens how
            </button>
          )}
          <button type="button" className="cc-btn" onClick={() => addRoutine()}>
            <Plus size={12} strokeWidth={2.6} aria-hidden="true" /> New routine
          </button>
        </div>
      </div>
      {store.routines.length === 0 && (
        <div className="ms-chips" aria-label="Starter routines">
          {STARTER_ROUTINES.map((r) => (
            <button key={r.name} type="button" className="ms-chip" onClick={() => addRoutine(r)}>
              + {r.name}
            </button>
          ))}
        </div>
      )}
      <div className="ms-list">
        {store.routines.map((r) => (
          <React.Fragment key={r.id}>
            <RoutineEditor
              routine={r}
              running={runningId === r.id && run.state.phase === "streaming"}
              onChange={(nr) => update({ ...store, routines: store.routines.map((x) => (x.id === r.id ? nr : x)) })}
              onDelete={() => update({ ...store, routines: store.routines.filter((x) => x.id !== r.id) })}
              onRun={() => void runRoutine(r)}
            />
            {runOutput(r.id)}
          </React.Fragment>
        ))}
      </div>

      {SAVE_RUN_ON && store.saved_runs.length > 0 && (
        <>
          <div className="ms-head" data-ms-saved>
            <div>
              <div className="ms-title">Saved routines</div>
              <div className="cc-desc">Steps Lens already did once, ready to do again without an AI. To add one, press Save as routine when Lens finishes.</div>
            </div>
          </div>
          <div className="ms-list">
            {store.saved_runs.map((r) => (
              <React.Fragment key={r.id}>
                <SavedRunEditor
                  saved={r}
                  running={runningId === r.id && run.state.phase === "streaming"}
                  onChange={(nr) => update({ ...store, saved_runs: store.saved_runs.map((x) => (x.id === r.id ? nr : x)) })}
                  onDelete={() => update({ ...store, saved_runs: store.saved_runs.filter((x) => x.id !== r.id) })}
                  onRun={() => void runRoutine(r)}
                />
                {runOutput(r.id)}
              </React.Fragment>
            ))}
          </div>
        </>
      )}

      <div className="cc-divider" />

      <div className="ms-head">
        <div>
          <div className="ms-title">Skills</div>
          <div className="cc-desc">
            Instructions Lens Magic follows while a skill is on, with whichever AI you use. They share as SKILL.md files.
          </div>
        </div>
        <div className="ms-btns">
          <button type="button" className="cc-btn-ghost" onClick={() => fileRef.current?.click()}>
            <FileUp size={12} strokeWidth={2.4} aria-hidden="true" /> Import
          </button>
          <button type="button" className="cc-btn" onClick={() => addSkill()}>
            <Plus size={12} strokeWidth={2.6} aria-hidden="true" /> New skill
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept=".md,.markdown,.txt"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void importSkill(f);
            e.target.value = "";
          }}
        />
      </div>
      {store.skills.length === 0 && (
        <div className="ms-chips" aria-label="Starter skills">
          {STARTER_SKILLS.map((k) => (
            <button key={k.name} type="button" className="ms-chip" onClick={() => addSkill(k)}>
              + {k.name}
            </button>
          ))}
        </div>
      )}
      <div className="ms-list">
        {store.skills.map((k) => (
          <SkillEditor
            key={k.id}
            skill={k}
            onChange={(nk) => update({ ...store, skills: store.skills.map((x) => (x.id === k.id ? nk : x)) })}
            onDelete={() => update({ ...store, skills: store.skills.filter((x) => x.id !== k.id) })}
          />
        ))}
      </div>

      <div className="cc-divider" />

      <div className="cc-row">
        <div>
          <div className="ms-title">Your commands</div>
          <div className="cc-desc">Type / in Lens Command for your own commands, like /standup or /tidy. Make and edit them in Lens Command's settings.</div>
        </div>
        <button type="button" className="cc-btn-ghost" onClick={() => void openSettingsAt("ai#command")}>
          Edit commands
        </button>
      </div>

      <div className="cc-row">
        <div className="cc-desc">Routines and skills are kept in one file on this PC (magic.json). Lens Magic never learns from you on its own.</div>
        {confirmReset ? (
          <span className="ms-btns">
            <button
              type="button"
              className="cc-btn"
              onClick={() => {
                setConfirmReset(false);
                window.clearTimeout(saveTimer.current);
                saveTimer.current = undefined;
                magicReset()
                  .then(() => setStore(EMPTY_STORE))
                  .catch((e) => setError(String(e)));
              }}
            >
              Delete all
            </button>
            <button type="button" className="cc-btn-ghost" onClick={() => setConfirmReset(false)}>
              Keep
            </button>
          </span>
        ) : (
          <button type="button" className="cc-btn-ghost ms-btns" onClick={() => setConfirmReset(true)} disabled={!store.routines.length && !store.skills.length && !store.saved_runs.length}>
            Reset
          </button>
        )}
      </div>
      {error && (
        <div className="cc-desc" role="alert">
          {error}
        </div>
      )}
    </div>
  );
};
