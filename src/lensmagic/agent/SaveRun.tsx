// The Save as routine sheet under a finished run (docs/plans/conduct-lens.md §5). It shows every
// detail a step keeps before anything is saved, and says why a step was left out.
import React, { useEffect, useRef, useState } from "react";
import { Check, Minus, Play } from "lucide-react";
import { Button } from "../../ui/Button";
import { magicPreviewRun, magicSaveRun, type SavedRun, type SavedStep, type SavedStepPreview } from "../magicApi";

export function SaveRun({ steps, name: startName, onTry, onClose }: {
  steps: SavedStep[];
  name: string;
  /** Runs the routine that was just saved. */
  onTry: (run: SavedRun) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(startName);
  const [preview, setPreview] = useState<SavedStepPreview[] | null>(null);
  const [off, setOff] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<SavedRun | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const key = JSON.stringify(steps);

  // The run can change under the sheet: undoing a step takes it off the list.
  useEffect(() => {
    let stale = false;
    setOff([]);
    magicPreviewRun(steps)
      .then((p) => !stale && setPreview(p))
      .catch((e) => !stale && setError(String(e)));
    return () => {
      stale = true;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const ready = preview?.length === steps.length ? preview : null;
  useEffect(() => {
    if (ready || saved) box.current?.scrollIntoView?.({ block: "nearest" });
  }, [!ready, !saved]); // eslint-disable-line react-hooks/exhaustive-deps

  if (saved) {
    return (
      <div className="as-save" role="status" ref={box}>
        <span className="as-save-title">Saved as {saved.name}</span>
        <span className="as-save-note">Run it from Your routines, or type its name. Edit it in Settings › Lens Magic.</span>
        <div className="as-save-btns">
          <Button variant="ghost" size="sm" onClick={onClose}>
            Done
          </Button>
          <Button variant="primary" size="sm" icon={<Play size={12} strokeWidth={2.6} />} onClick={() => onTry(saved)}>
            Try it
          </Button>
        </div>
      </div>
    );
  }

  const picked = ready ? steps.filter((_, i) => ready[i].ok && !off.includes(i)) : [];
  const canSave = picked.length > 0 && !!name.trim();
  const save = async () => {
    if (!canSave || busy) return;
    setBusy(true);
    setError("");
    try {
      setSaved(await magicSaveRun(name, picked));
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="as-save" role="group" aria-label="Save as routine" ref={box}>
      <label className="as-save-name">
        <span className="as-save-kicker">Routine name</span>
        <input
          className="lens-pill-input is-small"
          value={name}
          maxLength={60}
          spellCheck={false}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void save();
            }
          }}
        />
      </label>
      <ol className="as-save-steps" aria-label="Steps to save">
        {(ready ?? []).map((p, i) =>
          p.ok ? (
            <li key={i}>
              <button
                type="button"
                role="checkbox"
                data-weight="light"
                aria-checked={!off.includes(i)}
                className="as-save-step"
                onClick={() => setOff((o) => (o.includes(i) ? o.filter((x) => x !== i) : [...o, i]))}
              >
                <span className="as-save-tick" aria-hidden="true">
                  <Check size={12} strokeWidth={3} />
                </span>
                <span className="as-save-text">
                  <span className="as-step-label">{p.summary}</span>
                  {p.detail ? <span className="as-save-detail">{p.detail}</span> : null}
                </span>
              </button>
            </li>
          ) : (
            <li key={i} className="as-save-step is-left-out">
              <span className="as-save-tick" aria-hidden="true">
                <Minus size={12} strokeWidth={3} />
              </span>
              <span className="as-save-text">
                <span className="as-step-label">{p.summary}</span>
                <span className="as-save-detail">Left out. {p.reason}</span>
              </span>
            </li>
          ),
        )}
      </ol>
      {error ? (
        <span className="as-save-note" role="alert">
          {error}
        </span>
      ) : (
        <span className="as-save-note">Running it needs no AI. Risky steps still ask first.</span>
      )}
      <div className="as-save-btns">
        <Button variant="ghost" size="sm" disabled={busy} onClick={onClose}>
          Cancel
        </Button>
        <Button variant="primary" size="sm" pending={busy} disabled={!canSave} onClick={() => void save()}>
          Save
        </Button>
      </div>
    </div>
  );
}
