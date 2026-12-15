// Lens Buddy studio: the Moves panel. A pad of keys, one for each thing the Buddy can do, grouped the
// way a body is (body, face, eyes, head), then what it shows while Lens works, then sleep. Each key
// names the keyboard key that plays the same move from anywhere in the window.
import React from "react";
import { KeyChip } from "../../ui";
import { MOVES, type MoveId } from "../moves";
import type { MagicState } from "../types";
import { LENS_STATES, RAIL_GROUPS } from "./model";

export const MovesTab: React.FC<{
  asleep: boolean;
  /** What the Buddy is showing for Lens right now. */
  magic: MagicState;
  onMove: (id: MoveId) => void;
  /** A held state pressed again goes back to idle; the caller decides. */
  onLens: (id: Exclude<MagicState, "idle">) => void;
  /** The reel's key, at the top: every move in one short show. */
  reel?: React.ReactNode;
}> = ({ asleep, magic, onMove, onLens, reel }) => (
  <div className="bst-tab" role="tabpanel" aria-label="Moves">
    {reel ? <div className="bst-reel-row">{reel}</div> : null}
    {RAIL_GROUPS.map((g) => (
      <section key={g.id} className="bst-sec" aria-labelledby={`bst-group-${g.id}`}>
        <h2 id={`bst-group-${g.id}`}>{g.label}</h2>
        {g.line ? <p className="bst-line is-lead">{g.line}</p> : null}
        <div className="bst-keys">
          {g.id === "lens"
            ? LENS_STATES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className="lens-key bst-key"
                  data-weight="medium"
                  aria-keyshortcuts={s.key}
                  aria-pressed={s.holds ? magic === s.id : undefined}
                  onClick={() => onLens(s.id)}
                >
                  <span className="bst-key-label">{s.label}</span>
                  <span className="bst-key-chip" aria-hidden="true">
                    <KeyChip keys={s.key} />
                  </span>
                </button>
              ))
            : MOVES.filter((m) => m.group === g.id).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className="lens-key bst-key"
                  data-weight="medium"
                  aria-keyshortcuts={m.key}
                  aria-pressed={m.id === "sleep" ? asleep : undefined}
                  onClick={() => onMove(m.id)}
                >
                  <span className="bst-key-label">{m.id === "sleep" && asleep ? "Wake up" : m.label}</span>
                  <span className="bst-key-chip" aria-hidden="true">
                    <KeyChip keys={m.key} />
                  </span>
                </button>
              ))}
        </div>
      </section>
    ))}
  </div>
);
