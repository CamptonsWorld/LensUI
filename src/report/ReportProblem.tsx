// Settings › Help & Feedback › Report a problem or share an idea (docs/REPORTING.md). Also opened
// from the tray menu, `/report` and `/feedback` in Command, and the card a crashed window shows.
// One box and one Send button: no account, no sign-in. Send goes to the report relay, which files it
// privately for Campton (tools/report-relay). The details that help fix it are one switch; the finer
// switches and the exact text live under "See exactly what's sent", so the person sees every word
// before it leaves. GitHub, Copy and Save stay as quiet links for people who'd rather.
import React, { useEffect, useRef, useState } from "react";
import { Row, StateNote, Toggle } from "../settings/ui/primitives";
import { ATTACHMENTS, DETAILS, canSend, detailsOn, emptyRequest, kindOf, openNote, sentNote, withDetails, type ReportKind, type ReportPreview, type ReportRequest } from "./model";
import { copyText, reportApi } from "./api";
import "./report.css";

export const ReportProblem: React.FC<{ initialKind?: ReportKind }> = ({ initialKind = "problem" }) => {
  const [req, setReq] = useState<ReportRequest>(() => emptyRequest(initialKind));
  const kind = kindOf(req.kind);
  const [preview, setPreview] = useState<ReportPreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState<{ kind: "info" | "error"; text: string } | null>(null);
  const [contact, setContact] = useState("");
  const [sending, setSending] = useState(false);
  const seq = useRef(0);

  // The preview follows the form (debounced), so it always shows exactly what will be shared.
  useEffect(() => {
    const mine = ++seq.current;
    setLoading(true);
    const t = window.setTimeout(() => {
      reportApi
        .preview(req)
        .then((p) => mine === seq.current && setPreview(p))
        .catch((e) => mine === seq.current && setNote({ kind: "error", text: `Couldn't build the report: ${String(e)}` }))
        .finally(() => mine === seq.current && setLoading(false));
    }, 350);
    return () => window.clearTimeout(t);
  }, [req]);

  const set = <K extends keyof ReportRequest>(k: K, v: ReportRequest[K]) => {
    setNote(null);
    setReq((r) => ({ ...r, [k]: v }));
  };
  const ready = canSend(req) && !!preview && !loading && !sending;

  const send = () => {
    setSending(true);
    setNote(null);
    reportApi
      .send(req, contact)
      .then((id) => {
        setNote({ kind: "info", text: sentNote(id, contact) });
        setReq(emptyRequest(kind.id));
      })
      .catch((e) => setNote({ kind: "error", text: String(e) }))
      .finally(() => setSending(false));
  };

  const openGithub = async () => {
    if (!preview) return;
    if (preview.needsPaste && !(await copyText(preview.text))) {
      setNote({ kind: "error", text: "Couldn't copy the report. Use Save instead and attach the file to the issue." });
      return;
    }
    reportApi
      .openIssue(preview.issueUrl)
      .then(() => setNote({ kind: "info", text: openNote(preview) }))
      .catch((e) => setNote({ kind: "error", text: String(e) }));
  };
  const copy = () =>
    preview && void copyText(preview.text).then((ok) => setNote(ok ? { kind: "info", text: "Report copied." } : { kind: "error", text: "Couldn't copy the report." }));
  const save = () =>
    preview &&
    reportApi
      .save(preview.text)
      .then((where) => setNote({ kind: "info", text: `Saved to ${where}` }))
      .catch((e) => setNote({ kind: "error", text: `Couldn't save: ${String(e)}` }));

  return (
    <div className="rp-sheet">
      <textarea
        className="cc-input rp-text"
        rows={4}
        aria-label={kind.ask}
        value={req.whatHappened}
        placeholder={kind.placeholder}
        onChange={(e) => set("whatHappened", e.target.value)}
      />

      <input
        className="cc-input rp-contact"
        type="email"
        aria-label="Your email, if you'd like a reply"
        placeholder="Your email, if you'd like a reply (optional)"
        value={contact}
        onChange={(e) => { setNote(null); setContact(e.target.value); }}
      />

      <Row label={DETAILS.label} desc={DETAILS.desc}>
        <Toggle label={DETAILS.label} checked={detailsOn(req)} onChange={(v) => { setNote(null); setReq((r) => withDetails(r, v)); }} />
      </Row>

      <details className="rp-preview">
        <summary className="cc-desc">{loading ? "Updating…" : "See exactly what's sent"}</summary>
        <div className="rp-attach" role="group" aria-label="What to attach">
          {ATTACHMENTS.map((a) => (
            <Row key={a.key} label={a.label} desc={a.desc}>
              <Toggle label={a.label} checked={req[a.key]} onChange={(v) => set(a.key, v)} />
            </Row>
          ))}
        </div>
        <pre className="cc-input rp-pre" aria-live="polite">
          {preview?.text ?? ""}
        </pre>
      </details>

      <div className="rp-actions">
        <button type="button" className="cc-btn" disabled={!ready} onClick={send}>
          {sending ? "Sending…" : "Send"}
        </button>
        <span className="rp-more">
          <button type="button" className="rp-link" disabled={!ready} onClick={() => void openGithub()}>Open on GitHub</button>
          <button type="button" className="rp-link" disabled={!ready} onClick={copy}>Copy</button>
          <button type="button" className="rp-link" disabled={!ready} onClick={save}>Save</button>
        </span>
      </div>
      {!canSend(req) && <div className="cc-desc rp-hint">{kind.send}</div>}
      <div className="cc-desc rp-hint">No account needed. It goes privately to Campton, who makes Lens.</div>
      {note && <StateNote kind={note.kind}>{note.text}</StateNote>}
    </div>
  );
};

export default ReportProblem;
