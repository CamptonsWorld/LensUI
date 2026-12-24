// Lens Buddy studio: a move being taught, over the stage (docs/plans/buddy-copies-you.md). It counts the
// person in, says how long is left, and then asks what the move is called. Whoever shows it stands back
// from the screen, so the count is large.
import React, { useEffect, useId, useRef, useState } from "react";
import { Play, RotateCcw, X } from "lucide-react";
import { Button, IconButton } from "../../ui";
import { TAUGHT_NAME_MAX, tidyMoveName, type TaughtMove } from "../taught";
import { SIGHT_COPY, freeMoveName, moveNameTaken, sightNews } from "./model";
import type { Sight } from "./useSight";

const ICON = { size: 14, strokeWidth: 2.2, "aria-hidden": true } as const;

const NameIt: React.FC<{
  move: TaughtMove;
  taught: readonly TaughtMove[];
  onPlay: () => void;
  onKeep: (move: TaughtMove) => void;
  onAgain: () => void;
  onDrop: () => void;
}> = ({ move, taught, onPlay, onKeep, onAgain, onDrop }) => {
  const id = useId();
  const [typed, setTyped] = useState(move.name);
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => box.current?.focus(), []);
  const name = tidyMoveName(typed) || freeMoveName(taught);
  const taken = moveNameTaken(name, []);
  const replaces = taught.some((m) => m.name.toLowerCase() === name.toLowerCase());
  return (
    <form
      className="bst-lesson is-name"
      aria-labelledby={id}
      onSubmit={(e) => {
        e.preventDefault();
        if (!taken) onKeep({ ...move, name });
      }}
    >
      <label id={id} htmlFor={`${id}-name`}>
        {SIGHT_COPY.name}
      </label>
      <div className="bst-lesson-row">
        <input
          ref={box}
          id={`${id}-name`}
          className="lens-pill-input"
          type="text"
          value={typed}
          placeholder={freeMoveName(taught)}
          maxLength={TAUGHT_NAME_MAX}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={taken || undefined}
          aria-describedby={`${id}-line`}
          onChange={(e) => setTyped(e.target.value)}
        />
        <IconButton label={SIGHT_COPY.watch} icon={<Play {...ICON} />} onClick={onPlay} />
      </div>
      <p className="bst-line" id={`${id}-line`} role="status">
        {taken ? SIGHT_COPY.taken : replaces ? SIGHT_COPY.replaces : ""}
      </p>
      <div className="bst-lesson-row">
        <Button type="submit" variant="primary" disabled={taken}>
          {SIGHT_COPY.keep}
        </Button>
        <Button icon={<RotateCcw {...ICON} />} onClick={onAgain}>
          {SIGHT_COPY.again}
        </Button>
        <IconButton label={SIGHT_COPY.drop} icon={<X {...ICON} />} onClick={onDrop} />
      </div>
    </form>
  );
};

export const LessonCard: React.FC<{
  sight: Sight;
  taught: readonly TaughtMove[];
  onPlay: (move: TaughtMove) => void;
  onKeep: (move: TaughtMove) => void;
  /** The keyboard is somewhere else again. */
  onLeave: () => void;
}> = ({ sight, taught, onPlay, onKeep, onLeave }) => {
  const { lesson } = sight;
  const end = () => {
    sight.over();
    onLeave();
  };
  return (
    <>
      {lesson?.at === "count" ? (
        <div className="bst-lesson is-count" aria-hidden="true">
          <b key={lesson.left}>{lesson.left}</b>
          <span>{SIGHT_COPY.ready}</span>
        </div>
      ) : lesson?.at === "show" ? (
        <div className="bst-lesson is-show" aria-hidden="true">
          <b>{SIGHT_COPY.show}</b>
          <i />
        </div>
      ) : lesson?.at === "name" ? (
        <NameIt
          key={lesson.move.id}
          move={lesson.move}
          taught={taught}
          onPlay={() => onPlay(lesson.move)}
          onKeep={(move) => {
            onKeep(move);
            end();
          }}
          onAgain={() => sight.teach(lesson.name)}
          onDrop={end}
        />
      ) : null}
      <p className="lens-sr-only" role="status">
        {sightNews(sight)}
      </p>
    </>
  );
};
