// Lens Buddy: what it remembers, on show, with a key to take each line out. The studio's Voice panel
// and the Settings page use this one. Lines are added by saying so (src/buddy/talk/remember.ts).
import React, { useState } from "react";
import { Trash2, Undo2, X } from "lucide-react";
import { Button, IconButton } from "../../ui";
import { TALK_COPY } from "./model";

const ICON = { size: 14, strokeWidth: 2.2, "aria-hidden": true } as const;

export const MemoryList: React.FC<{ memory: readonly string[]; onChange: (memory: readonly string[]) => void }> = ({ memory, onChange }) => {
  // The lines as they were before the last one was taken out here, until something else changes them.
  const [was, setWas] = useState<{ before: readonly string[]; after: readonly string[] } | null>(null);
  const change = (after: readonly string[]) => {
    setWas({ before: memory, after });
    onChange(after);
  };
  const undo = was && was.after.join("\n") === memory.join("\n") ? was.before : null;
  return (
    <>
      <p className="bst-line">{TALK_COPY.memoryLine}</p>
      {memory.length ? (
        <ul className="bst-memory">
          {memory.map((line) => (
            <li key={line}>
              <span>{line}</span>
              <IconButton size="sm" label={`Forget "${line}"`} icon={<X size={12} strokeWidth={2.4} aria-hidden="true" />} onClick={() => change(memory.filter((one) => one !== line))} />
            </li>
          ))}
        </ul>
      ) : null}
      <p className="bst-line">{TALK_COPY.memoryKept}</p>
      {memory.length || undo ? (
        <div className="bst-memory-keys">
          {memory.length ? (
            <Button icon={<Trash2 {...ICON} />} onClick={() => change([])}>
              {TALK_COPY.memoryClear}
            </Button>
          ) : null}
          {undo ? (
            <Button
              icon={<Undo2 {...ICON} />}
              onClick={() => {
                setWas(null);
                onChange(undo);
              }}
            >
              Undo
            </Button>
          ) : null}
        </div>
      ) : null}
    </>
  );
};
