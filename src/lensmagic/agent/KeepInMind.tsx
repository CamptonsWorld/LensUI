// The "Keep this in mind?" card under a finished run. Add saves the one line to living notes and
// offers Undo; No thanks hides it. Nothing is written until Add (docs/plans/agent-space.md).
import React, { useState } from "react";
import { BookmarkPlus } from "lucide-react";
import { Button } from "../../ui/Button";
import { oops } from "../../ui/oops";
import { livingGet, livingSet } from "../livingNotes";
import { alreadyNoted, appendNote } from "./notesSuggest";

export function KeepInMind({ line, onDone }: { line: string; onDone?: () => void }) {
  const [state, setState] = useState<"ask" | "added" | "gone">("ask");
  const [before, setBefore] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (state === "gone") return null;

  const add = async () => {
    setBusy(true);
    try {
      const notes = await livingGet();
      if (!alreadyNoted(notes, line)) await livingSet(appendNote(notes, line));
      setBefore(notes);
      setState("added");
    } catch (e) {
      oops("add that to your notes")(e);
    } finally {
      setBusy(false);
    }
  };
  const undo = async () => {
    if (before === null) return;
    setBusy(true);
    try {
      await livingSet(before);
      setState("gone");
      onDone?.();
    } catch (e) {
      oops("take that out of your notes")(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="as-keep" role="group" aria-label="Keep this in mind?">
      <BookmarkPlus size={14} strokeWidth={2.4} aria-hidden className="as-keep-icon" />
      <div className="as-keep-text">
        <span className="as-keep-kicker">{state === "added" ? "Added to your notes" : "Keep this in mind?"}</span>
        <span className="as-keep-line">{line}</span>
      </div>
      <div className="as-keep-btns">
        {state === "ask" ? (
          <>
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => { setState("gone"); onDone?.(); }}>
              Not now
            </Button>
            <Button size="sm" pending={busy} onClick={() => void add()}>
              Add
            </Button>
          </>
        ) : (
          <Button variant="ghost" size="sm" pending={busy} onClick={() => void undo()}>
            Undo
          </Button>
        )}
      </div>
    </div>
  );
}
