// What a step of a tour has whoever is telling it: how far it is, and Skip, Back and Next. Used by
// the spotlight tours (TourLayer) and by the ring of a lesson someone is taken through (CoachMarkLayer).
import React from "react";

/** A dash for each step, lit up to this one. */
export const TourDots: React.FC<{ at: number; of: number }> = ({ at, of }) => (
  <div className="guide-tour-count" role="img" aria-label={`Step ${at + 1} of ${of}`}>
    {Array.from({ length: of }, (_, i) => (
      <span key={i} className={i === at ? "on" : i < at ? "done" : ""} />
    ))}
  </div>
);

export const TourKeys: React.FC<{
  at: number;
  of: number;
  /** What the way out is called: "Skip tour". */
  out: string;
  onOut: () => void;
  onBack: () => void;
  onNext: () => void;
  nextRef?: React.Ref<HTMLButtonElement>;
}> = ({ at, of, out, onOut, onBack, onNext, nextRef }) => (
  <div className="guide-tour-actions">
    <button type="button" data-weight="light" className="lens-raised is-small is-quiet guide-tour-skip" onClick={onOut}>
      {out}
    </button>
    <span className="guide-tour-spacer" />
    {at > 0 && (
      <button type="button" data-weight="light" className="lens-raised is-small" onClick={onBack}>
        Back
      </button>
    )}
    <button ref={nextRef} type="button" className="lens-raised is-small is-primary guide-tour-next" data-weight="medium" onClick={onNext}>
      {at >= of - 1 ? "Done" : "Next"}
    </button>
  </div>
);
