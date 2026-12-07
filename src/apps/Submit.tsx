// Submit: where people send the store something they made, or ask for something they want. Both
// open a prefilled form on GitHub (src/store/submit.ts), so the person sees every word before it's
// public and nothing leaves the PC on its own. Requests land on the daily Feedback dashboard,
// ranked by thumbs up (tools/feedback/lib.cjs). docs/plans/store-refresh.md §5.3.
import { ExternalLink, Gamepad2, Image, LayoutGrid, Palette, Puzzle, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { openExternal } from "../ai/open";
import {
  REQUESTS_URL,
  REVIEW_STEPS,
  SUBMISSIONS_URL,
  SUBMIT_KINDS,
  requestReady,
  requestUrl,
  submissionReady,
  submissionUrl,
  type SubmitKind,
} from "../store/submit";

const KIND_ICON: Record<SubmitKind, LucideIcon> = { app: LayoutGrid, plugin: Puzzle, theme: Palette, wallpaper: Image, game: Gamepad2 };

function KindPicker({ value, onChange, label }: { value: SubmitKind; onChange: (k: SubmitKind) => void; label: string }) {
  return (
    <div className="la-kinds" role="radiogroup" aria-label={label}>
      {SUBMIT_KINDS.map((k) => {
        const Icon = KIND_ICON[k.id];
        const on = value === k.id;
        return (
          <button
            key={k.id}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={`${k.label}: ${k.hint}`}
            className={`la-kind${on ? " is-on" : ""}`}
            data-weight="light"
            data-kind={k.id}
            onClick={() => onChange(k.id)}
          >
            <span className="la-kind-icon" aria-hidden="true">
              <Icon size={15} strokeWidth={2.4} />
            </span>
            {k.label}
          </button>
        );
      })}
    </div>
  );
}

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="la-field">
      <span className="la-field-label">{label}</span>
      {children}
      {hint && <span className="la-field-hint">{hint}</span>}
    </label>
  );
}

export interface SubmitProps {
  /** Opens a link in the browser. Lens's own opener by default; the parity gallery records it. */
  open?: (url: string) => void;
}

export function Submit({ open = openExternal }: SubmitProps) {
  const [mode, setMode] = useState<"share" | "ask">("share");
  const [kind, setKind] = useState<SubmitKind>("plugin");
  const [name, setName] = useState("");
  const [link, setLink] = useState("");
  const [line, setLine] = useState("");
  const [askKind, setAskKind] = useState<SubmitKind>("app");
  const [what, setWhat] = useState("");
  const [like, setLike] = useState("");
  const sub = { kind, name, link, line };
  const ask = { kind: askKind, what, like };
  const hint = SUBMIT_KINDS.find((k) => k.id === kind)?.hint;
  return (
    <div className="la-sect la-submit">
      {/* One form at a time (DESIGN.md P8): the switch picks sharing or asking, and keeps what's typed in both. */}
      <div className="la-submit-switch" role="tablist" aria-label="Share or ask">
        <button type="button" role="tab" className="la-submit-tab" aria-selected={mode === "share"} data-weight="medium" onClick={() => setMode("share")}>
          Share yours
        </button>
        <button type="button" role="tab" className="la-submit-tab" aria-selected={mode === "ask"} data-weight="medium" onClick={() => setMode("ask")}>
          Ask for one
        </button>
      </div>

      {mode === "share" ? (
        <section className="la-submit-card" aria-labelledby="la-submit-share" role="tabpanel">
          <h2 id="la-submit-share" className="la-submit-title">
            Put it in Lens Apps
          </h2>
          <p className="la-submit-line">Free things only. If it's listed, you're named as the maker.</p>
          <KindPicker value={kind} onChange={setKind} label="What it is" />
          {hint && <span className="la-field-hint la-kind-hint">{hint}</span>}
          <div className="la-submit-fields">
            <Field label="Name">
              <input className="la-search lens-pill-input" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="Desk Plants" />
            </Field>
            <Field label="Where it lives" hint="A GitHub repo or a download page">
              <input className="la-search lens-pill-input" value={link} inputMode="url" onChange={(e) => setLink(e.target.value)} placeholder="github.com/you/desk-plants" />
            </Field>
          </div>
          <Field label="What it does">
            <input className="la-search lens-pill-input" value={line} maxLength={200} onChange={(e) => setLine(e.target.value)} placeholder="A little plant on the Dock that grows while you work" />
          </Field>
          <div className="la-submit-foot">
            <button type="button" className="la-pill la-pill-get la-submit-send" data-weight="heavy" disabled={!submissionReady(sub)} onClick={() => open(submissionUrl(sub))}>
              Send on GitHub <ExternalLink size={13} strokeWidth={2.4} aria-hidden="true" />
            </button>
            <span className="la-fine">Opens the form with this filled in. You check it, then send.</span>
          </div>
        </section>
      ) : (
        <section className="la-submit-card" aria-labelledby="la-submit-ask" role="tabpanel">
          <h2 id="la-submit-ask" className="la-submit-title">
            Ask for it
          </h2>
          <p className="la-submit-line">A thumbs up on GitHub counts as a vote. The most wanted get looked at first.</p>
          <KindPicker value={askKind} onChange={setAskKind} label="What you'd like" />
          <Field label="What would you like?">
            <textarea className="la-search lens-pill-input la-submit-area" value={what} maxLength={300} rows={3} onChange={(e) => setWhat(e.target.value)} placeholder="A pomodoro that dims the Dock while I focus" />
          </Field>
          <Field label="Like something you've seen? (optional)">
            <input className="la-search lens-pill-input" value={like} maxLength={120} onChange={(e) => setLike(e.target.value)} placeholder="Like the widgets on my phone" />
          </Field>
          <div className="la-submit-foot">
            <button type="button" className="la-pill la-pill-get la-submit-send" data-weight="heavy" disabled={!requestReady(ask)} onClick={() => open(requestUrl(ask))}>
              Ask on GitHub <ExternalLink size={13} strokeWidth={2.4} aria-hidden="true" />
            </button>
            <button type="button" className="la-see-all" data-weight="light" onClick={() => open(REQUESTS_URL)}>
              See requests
            </button>
          </div>
        </section>
      )}

      <section className="la-block" aria-label="How it's listed">
        <div className="la-block-head">
          <span className="la-block-title">How it's listed</span>
          <span className="la-block-action">
            <button type="button" className="la-see-all" data-weight="light" onClick={() => open(SUBMISSIONS_URL)}>
              See submissions
            </button>
          </span>
        </div>
        <ol className="la-steps">
          {REVIEW_STEPS.map((s, i) => (
            <li key={s.title} className="la-step">
              <span className="la-step-num la-num" aria-hidden="true">
                {i + 1}
              </span>
              <span className="la-step-text">
                <span className="la-step-title">{s.title}</span>
                <span className="la-step-line">{s.line}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
