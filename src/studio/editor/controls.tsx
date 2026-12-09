// The controls Lens Studio draws for a setting. One control per kind of value, built from the
// catalogue's schema (Advanced) or a curated Simple spec, using Lens's own pieces: raised keys,
// the shared Toggle, recessed pill inputs (DESIGN P1: one desktop, one language).
import React, { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { Toggle } from "../../ui/Toggle";
import type { LookSetting } from "./catalogue";
import type { ChatControl } from "./chatLook";
import { valueWords } from "./model";
import { vars } from "./vars";

type Set = (value: unknown) => void;

/** A row of embossed keys, one per choice; the chosen one sinks in (aria-pressed). */
export function KeyChoices<T extends string | number | boolean>({
  label,
  value,
  options,
  onPick,
  columns,
}: {
  label: string;
  value: unknown;
  options: { value: T; label: string; art?: React.ReactNode }[];
  onPick: (v: T) => void;
  columns?: number;
}) {
  return (
    <div className="lse-keys" role="group" aria-label={label} style={columns ? { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` } : undefined}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          className={`lse-key${o.art ? " has-art" : ""}`}
          aria-pressed={value === o.value}
          data-weight="medium"
          onClick={() => onPick(o.value)}
        >
          {o.art}
          <span>{o.label}</span>
        </button>
      ))}
    </div>
  );
}

/** A slider whose number is always shown; it moves at once and records one undo step on release. */
export function RangeField({
  label,
  value,
  min,
  max,
  step,
  unit,
  onSet,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onSet: (v: number) => void;
}) {
  const [local, setLocal] = useState(value);
  const held = useRef(false);
  useEffect(() => {
    if (!held.current) setLocal(value);
  }, [value]);
  const pct = ((local - min) / (max - min || 1)) * 100;
  const shown = step < 1 ? local.toFixed(2) : String(Math.round(local));
  return (
    <div className="lse-range">
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={local}
        style={vars({ "--lse-fill": `${pct}%` })}
        onPointerDown={() => (held.current = true)}
        onChange={(e) => {
          const v = Number(e.target.value);
          setLocal(v);
          if (!held.current) onSet(v);
        }}
        onPointerUp={() => {
          held.current = false;
          onSet(local);
        }}
      />
      <span className="lse-range-num">
        {shown}
        {unit ? ` ${unit}` : ""}
      </span>
    </div>
  );
}

/** A colour well plus its hex, in a recessed pill. */
export function ColourField({ label, value, onSet, allowAuto, autoLabel }: { label: string; value: unknown; onSet: Set; allowAuto?: boolean; autoLabel?: string }) {
  const hex = typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value) ? value : "";
  return (
    <div className="lse-colour">
      <input type="color" aria-label={label} value={hex || "#888888"} onChange={(e) => onSet(e.target.value.toUpperCase())} />
      <span className="lse-colour-hex">{hex || autoLabel || "Auto"}</span>
      {allowAuto && hex ? (
        <button type="button" className="lens-raised is-small is-quiet" onClick={() => onSet(null)}>
          {autoLabel ?? "Auto"}
        </button>
      ) : null}
    </div>
  );
}

/** Any catalogue setting, drawn from its schema (Advanced). */
export function SettingControl({ s, value, onSet }: { s: LookSetting; value: unknown; onSet: Set }) {
  const sc = s.schema;
  if (sc.enum) {
    const opts = sc.enum.map((v) => ({ value: v, label: valueWords(s.path, v) }));
    if (opts.length <= 4) return <KeyChoices label={s.label} value={value} options={opts} onPick={onSet} columns={opts.length} />;
    return (
      <select className="lens-pill-input is-small lse-select" aria-label={s.label} value={String(value ?? "")} onChange={(e) => onSet(opts.find((o) => String(o.value) === e.target.value)?.value)}>
        {opts.map((o) => (
          <option key={String(o.value)} value={String(o.value)}>
            {o.label}
          </option>
        ))}
      </select>
    );
  }
  if (sc.type === "boolean") return <Toggle label={s.label} checked={value === true} onChange={(v) => onSet(v)} />;
  if ((sc.type === "integer" || sc.type === "number") && sc.minimum !== undefined && sc.maximum !== undefined) {
    const step = sc.type === "integer" ? 1 : sc.maximum - sc.minimum <= 2 ? 0.01 : 0.1;
    return <RangeField label={s.label} value={Number(value ?? sc.minimum)} min={sc.minimum} max={sc.maximum} step={step} onSet={onSet} />;
  }
  if (sc.type === "integer" || sc.type === "number")
    return <input className="lens-pill-input is-small lse-num" type="number" aria-label={s.label} value={Number(value ?? 0)} onChange={(e) => onSet(Number(e.target.value))} />;
  if (sc.format === "hex-color" || sc.format === "hex-color-or-empty" || sc.format === "accent-or-hex")
    return <ColourField label={s.label} value={value} onSet={onSet} />;
  return <TextField label={s.label} value={typeof value === "string" ? value : ""} max={sc.maxLength ?? 400} onSet={onSet} />;
}

/** Text that is recorded when you leave the field or press Enter (one undo step, not one a key). */
export function TextField({ label, value, max, onSet }: { label: string; value: string; max: number; onSet: Set }) {
  const [t, setT] = useState(value);
  useEffect(() => setT(value), [value]);
  const done = () => t !== value && onSet(t);
  return (
    <input
      className="lens-pill-input is-small lse-text"
      aria-label={label}
      value={t}
      maxLength={max}
      onChange={(e) => setT(e.target.value)}
      onBlur={done}
      onKeyDown={(e) => e.key === "Enter" && done()}
    />
  );
}

/** A Lens Chat look option, drawn from Lens Chat's own description (LOOK_CONTROLS). */
export function ChatControlView({ c, value, onSet }: { c: ChatControl; value: unknown; onSet: Set }) {
  switch (c.kind) {
    case "choice": {
      const opts = c.values.map((v) => ({ value: v, label: c.labels[v] ?? v }));
      if (opts.length <= 4) return <KeyChoices label={c.title} value={value} options={opts} onPick={onSet} columns={opts.length} />;
      return <KeyChoices label={c.title} value={value} options={opts} onPick={onSet} />;
    }
    case "emoji":
      return <KeyChoices label={c.title} value={value} options={c.values.map((v) => ({ value: v, label: v }))} onPick={onSet} columns={Math.min(6, c.values.length)} />;
    case "toggle":
      return <Toggle label={c.title} checked={value === true} onChange={(v) => onSet(v)} />;
    case "range": {
      const isAuto = c.auto !== undefined && value === c.auto;
      const n = typeof value === "number" && !isAuto ? value : c.min;
      return (
        <div className="lse-range-auto">
          <RangeField label={c.title} value={n} min={c.min} max={c.max} step={c.step} unit={c.unit} onSet={onSet} />
          {c.auto !== undefined ? (
            <button type="button" className="lens-raised is-small" aria-pressed={isAuto} onClick={() => onSet(isAuto ? c.min : c.auto)}>
              Auto
            </button>
          ) : null}
        </div>
      );
    }
    case "color":
      return <ColourField label={c.title} value={value} onSet={onSet} allowAuto autoLabel={c.autoLabel} />;
  }
}

/** The row around a control in Advanced: name, optional setting path, changed mark and reset. */
export function Row({
  title,
  path,
  showPath,
  changed,
  wide,
  onReset,
  children,
}: {
  title: string;
  path?: string;
  showPath?: boolean;
  changed?: boolean;
  wide?: boolean;
  onReset?: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className={`lse-row${wide ? " is-wide" : ""}${changed ? " is-changed" : ""}`} data-path={path}>
      <div className="lse-row-head">
        <span className="lse-row-title">
          {changed ? <span className="lse-dot" aria-label="Changed in this draft" /> : null}
          {title}
        </span>
        {showPath && path ? <code className="lse-row-path">{path}</code> : null}
        {changed && onReset ? (
          <button type="button" className="lse-reset" aria-label={`Put ${title} back`} data-tip="Put back" onClick={onReset}>
            <RotateCcw size={12} strokeWidth={2.4} aria-hidden />
          </button>
        ) : null}
      </div>
      <div className="lse-row-control">{children}</div>
    </div>
  );
}
