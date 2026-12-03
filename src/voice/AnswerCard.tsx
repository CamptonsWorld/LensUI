// The instant-answer card (docs/plans/lens-voice.md §5.5). It grows from the Dock with the spring
// open, shows the answer in a few lines with its source, and goes away on its own, on Esc, or
// when "thanks" is said. The same card renders inside Command for typed questions.

import { answerView } from "./answerState";
import type { VoiceAnswer } from "./contract";
import "./AnswerCard.css";

export interface AnswerCardProps {
  answer: VoiceAnswer;
  /** "dock": the floating card window; "inline": inside Command. */
  variant?: "dock" | "inline";
  reducedMotion?: boolean;
  onOpen: (url: string) => void;
  onMore?: (ask: string) => void;
  onClose?: () => void;
}

export function AnswerCard({ answer, variant = "dock", reducedMotion, onOpen, onMore, onClose }: AnswerCardProps) {
  const v = answerView(answer);
  return (
    <section className={`lva lva-${variant} ${reducedMotion ? "still" : ""}`} data-kind={answer.kind} aria-label={`${v.tag}: ${v.heading}`} aria-live="polite">
      <header className="lva-head">
        <div className="lva-titles">
          <span className="lva-tag">{v.tag}</span>
          <h2 className="lva-heading">{v.heading}</h2>
          {v.sub && <span className="lva-sub">{v.sub}</span>}
        </div>
        {v.image && <img className="lva-image" src={v.image} alt="" referrerPolicy="no-referrer" />}
        {onClose && (
          <button type="button" className="lva-close" onClick={onClose} aria-label="Close answer">
            <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
              <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
        )}
      </header>
      {answer.kind === "spell" ? (
        <p className="lva-spell">{v.lines[0]}</p>
      ) : (
        v.lines.length > 0 && (
          <ul className="lva-lines">
            {v.lines.map((l, i) => {
              const [pos, text] = l.includes(" · ") ? [l.split(" · ")[0], l.split(" · ").slice(1).join(" · ")] : ["", l];
              return (
                <li key={i}>
                  {pos && <span className="lva-pos">{pos}</span>}
                  {text}
                </li>
              );
            })}
          </ul>
        )
      )}
      {v.links.length > 0 && (
        <ol className="lva-links">
          {v.links.map((l) => (
            <li key={l.url}>
              <button type="button" className="lva-link" onClick={() => onOpen(l.url)}>
                <span className="lva-link-title">{l.title}</span>
                <span className="lva-link-site">{l.site}</span>
                {l.snippet && <span className="lva-link-snippet">{l.snippet}</span>}
              </button>
            </li>
          ))}
        </ol>
      )}
      <footer className="lva-foot">
        <span className="lva-source">{v.source}</span>
        <span className="lva-actions">
          {v.more && onMore && (
            <button type="button" className="lva-btn" onClick={() => onMore(v.moreAsk)}>
              Ask Lens
            </button>
          )}
          {v.sourceUrl && (
            <button type="button" className="lva-btn" onClick={() => onOpen(v.sourceUrl!)}>
              {answer.kind === "search" ? "All results" : "Open page"}
            </button>
          )}
        </span>
      </footer>
    </section>
  );
}
