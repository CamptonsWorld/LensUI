// Lens Magic's card in Studio, and the card for a change list sent by an outside AI app. Both show
// the changes in plain words first; "Show me" lays them on the draft as one undo step (DESIGN P7:
// show, then ask; undo everything). Neither ever presses Apply.
import React, { useState } from "react";
import { ArrowUp, Sparkles } from "lucide-react";
import { LensMark } from "../../presence/LensMark";
import { askMagic } from "./magic";
import { QUICK_ASKS, type Suggestion } from "./recipes";
import { pathWords, valueWords, withChanges, type Values } from "./model";

function ChangeList({ changes, values }: { changes: Record<string, unknown>; values: Values }) {
  const kept = withChanges(values, changes);
  const rows = Object.keys(changes).filter((k) => !kept.refused.some((r) => r.path === k));
  return (
    <div className="lse-changes">
      {rows.slice(0, 14).map((k) => (
        <div key={k} className="lse-change">
          <span className="lse-change-what">{pathWords(k)}</span>
          <span className="lse-change-to">{valueWords(k, kept.values[k])}</span>
        </div>
      ))}
      {rows.length > 14 ? <div className="lse-change lse-change-more">and {rows.length - 14} more</div> : null}
      {kept.refused.length ? <div className="lse-change lse-change-more">{kept.refused.length} left out: not settings Studio can change</div> : null}
    </div>
  );
}

export function MagicCard({ values, onSuggest }: { values: Values; onSuggest: (changes: Record<string, unknown>) => void }) {
  const [ask, setAsk] = useState("");
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<Suggestion | null>(null);
  const [shown, setShown] = useState(false);
  const [error, setError] = useState("");

  const run = async (words: string, preferRecipes = true) => {
    const w = words.trim();
    if (!w || busy) return;
    setBusy(true);
    setError("");
    setShown(false);
    try {
      setFound(await askMagic(w, values, { preferRecipes }));
    } catch (e) {
      setFound(null);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="lse-magic" aria-label="Lens Magic">
      <div className="lse-magic-head">
        <LensMark size={20} />
        <span className="lse-magic-title">Lens Magic</span>
        <span className="lse-head-gap" />
        {found ? <span className="lse-tier">{found.tier === "recipe" ? "No AI needed" : "Your AI"}</span> : null}
      </div>
      {found && !shown ? (
        <div className="lse-magic-found">
          <p className="lse-magic-say">{found.say}</p>
          <ChangeList changes={found.changes} values={values} />
          <div className="lse-magic-actions">
            <button
              type="button"
              className="lens-raised is-small is-primary"
              onClick={() => {
                onSuggest(found.changes);
                setShown(true);
              }}
            >
              Show me
            </button>
            {found.tier === "recipe" ? (
              <button type="button" className="lens-raised is-small" onClick={() => run(ask, false)} data-tip="Ask your AI instead of the quick recipe">
                <Sparkles size={13} strokeWidth={2.4} aria-hidden /> Ask my AI
              </button>
            ) : null}
            <button type="button" className="lens-raised is-small is-quiet" onClick={() => setFound(null)}>
              No thanks
            </button>
          </div>
        </div>
      ) : (
        <>
          {shown ? <p className="lse-magic-say">It's on the preview, in your draft. Undo takes it back; keep asking to tweak it.</p> : null}
          {error ? <p className="lse-magic-error">{error}</p> : null}
          <div className="lse-quick">
            {QUICK_ASKS.map((q) => (
              <button
                key={q}
                type="button"
                className="lens-raised is-small lse-quick-ask"
                onClick={() => {
                  setAsk(q);
                  void run(q);
                }}
              >
                {q}
              </button>
            ))}
          </div>
          <form
            className="lse-ask"
            onSubmit={(e) => {
              e.preventDefault();
              void run(ask);
            }}
          >
            <input
              className="lens-pill-input lse-ask-input"
              aria-label="Ask Lens Magic for a look"
              placeholder="Describe a look: warm and cosy, a neon night desk…"
              value={ask}
              maxLength={600}
              onChange={(e) => setAsk(e.target.value)}
            />
            <button type="submit" className="lens-raised is-icon is-primary" aria-label="Ask" disabled={!ask.trim() || busy}>
              <ArrowUp size={15} strokeWidth={2.6} aria-hidden />
            </button>
          </form>
          {busy ? <p className="lse-magic-say">Thinking about your desk…</p> : null}
        </>
      )}
    </section>
  );
}

export interface Proposal {
  /** The app's name as Lens knows it ("Claude Code"). */
  client: string;
  note?: string;
  changes: Record<string, unknown>;
}

export function ProposalCard({ proposal, values, onShow, onDismiss }: { proposal: Proposal; values: Values; onShow: (changes: Record<string, unknown>) => void; onDismiss: () => void }) {
  return (
    <section className="lse-proposal" aria-label={`${proposal.client} suggests changes`}>
      <div className="lse-proposal-title">{proposal.client} wants to change your draft</div>
      {proposal.note ? <p className="lse-magic-say">{proposal.note}</p> : null}
      <ChangeList changes={proposal.changes} values={values} />
      <div className="lse-magic-actions">
        <button type="button" className="lens-raised is-small is-primary" onClick={() => onShow(proposal.changes)}>
          Show on preview
        </button>
        <button type="button" className="lens-raised is-small" onClick={onDismiss}>
          Not now
        </button>
      </div>
      <p className="lse-proposal-foot">It only changes the draft. Your desktop changes when you press Apply.</p>
    </section>
  );
}
