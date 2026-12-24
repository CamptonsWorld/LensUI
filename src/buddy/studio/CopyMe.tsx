// Lens Buddy studio: the person's own corner of the Moves panel. Copy me, Teach it a move, and the
// moves it has been taught, each with a key of its own (docs/plans/buddy-copies-you.md). Without a
// camera to be had (the website, the preview) only the moves are left.
import React, { useEffect, useRef, useState } from "react";
import { Camera, GraduationCap, Trash2 } from "lucide-react";
import { Button, IconButton } from "../../ui";
import { TAUGHT_MAX, TAUGHT_NAME_MAX, tidyMoveName, type TaughtMove } from "../taught";
import { KeyPad } from "./KeyPad";
import { SIGHT_COPY, moveNameTaken } from "./model";
import type { Sight } from "./useSight";

const ICON = { size: 15, strokeWidth: 2.2, "aria-hidden": true } as const;

/** One of them in the list for changing them: its name, and the way to take it away. */
const Row: React.FC<{ move: TaughtMove; all: readonly TaughtMove[]; onName: (name: string) => void; onDrop: () => void }> = ({ move, all, onName, onDrop }) => {
  const [typed, setTyped] = useState(move.name);
  useEffect(() => setTyped(move.name), [move.name]);
  const commit = () => {
    const name = tidyMoveName(typed);
    if (!name || name === move.name || moveNameTaken(name, all.filter((m) => m.id !== move.id))) setTyped(move.name);
    else onName(name);
  };
  return (
    <li>
      <input
        className="lens-pill-input"
        type="text"
        value={typed}
        maxLength={TAUGHT_NAME_MAX}
        spellCheck={false}
        autoComplete="off"
        aria-label={`Name of ${move.name}`}
        onChange={(e) => setTyped(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            e.preventDefault();
            setTyped(move.name);
          }
        }}
      />
      <IconButton label={`Take ${move.name} away`} icon={<Trash2 size={14} strokeWidth={2.2} aria-hidden="true" />} onClick={onDrop} />
    </li>
  );
};

export const CopyMe: React.FC<{
  sight: Sight | null;
  taught: readonly TaughtMove[];
  onTaught: (moves: readonly TaughtMove[]) => void;
  onMove: (move: TaughtMove) => void;
}> = ({ sight, taught, onTaught, onMove }) => {
  const [editing, setEditing] = useState(false);
  // What was taken away last, and where it stood, so one press puts it back.
  const [gone, setGone] = useState<{ move: TaughtMove; at: number } | null>(null);
  const edit = useRef<HTMLButtonElement>(null);
  if (!sight && !taught.length) return null;
  const changing = editing && taught.length > 0;
  const full = taught.length >= TAUGHT_MAX;
  const on = sight !== null && sight.phase !== "off";
  return (
    <section className="bst-sec" aria-labelledby="bst-yours">
      <div className="bst-sec-head">
        <h2 id="bst-yours">{SIGHT_COPY.title}</h2>
        {taught.length ? (
          <Button ref={edit} size="sm" variant="ghost" aria-expanded={changing} onClick={() => setEditing(!changing)}>
            {changing ? "Done" : "Edit"}
          </Button>
        ) : null}
      </div>
      {sight ? (
        <>
          <div className="bst-keys is-two">
            <button type="button" className="lens-key bst-key is-wide" data-weight="medium" aria-pressed={on} onClick={() => sight.copy(!on)}>
              <Camera {...ICON} />
              <span className="bst-key-label">{SIGHT_COPY.copy}</span>
            </button>
            <button type="button" id="bst-teach" className="lens-key bst-key is-wide" data-weight="medium" disabled={full || sight.lesson !== null} onClick={() => sight.teach()}>
              <GraduationCap {...ICON} />
              <span className="bst-key-label">{SIGHT_COPY.teach}</span>
            </button>
          </div>
          <p className={`bst-line${sight.why ? " is-trouble" : ""}`}>{sight.why || (full ? SIGHT_COPY.full : SIGHT_COPY.line)}</p>
        </>
      ) : null}
      {changing ? (
        <ul className="bst-taught">
          {taught.map((m, at) => (
            <Row
              key={m.id}
              move={m}
              all={taught}
              onName={(name) => onTaught(taught.map((t) => (t.id === m.id ? { ...t, name } : t)))}
              onDrop={() => {
                setGone({ move: m, at });
                onTaught(taught.filter((t) => t.id !== m.id));
                edit.current?.focus();
              }}
            />
          ))}
        </ul>
      ) : taught.length ? (
        <KeyPad labelledBy="bst-yours" keys={taught.map((m) => ({ id: m.id, label: m.name, onPress: () => onMove(m) }))} />
      ) : null}
      <p className="bst-line bst-said" role="status">
        {gone ? `${gone.move.name} is gone.` : ""}
      </p>
      {gone && !full ? (
        <Button
          size="sm"
          onClick={() => {
            onTaught([...taught.slice(0, gone.at), gone.move, ...taught.slice(gone.at)]);
            setGone(null);
          }}
        >
          Put it back
        </Button>
      ) : null}
    </section>
  );
};
