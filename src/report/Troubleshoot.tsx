// Settings › Help & Feedback › Troubleshoot (docs/REPORTING.md). One place to gather what someone
// helping you will ask for: a redacted zip of the logs, the logs folder, and the self-test.
// Nothing here sends anything: the zip lands in Downloads and the person decides what to do with it.
import React, { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Row, StateNote } from "../settings/ui/primitives";
import { LOG_BUNDLE } from "./model";
import type { LogExport } from "../types/generated";
import "./report.css";

export const Troubleshoot: React.FC = () => {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<LogExport | null>(null);
  const [note, setNote] = useState<{ kind: "info" | "error"; text: string } | null>(null);
  const [selfTest, setSelfTest] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  const exportLogs = () => {
    setBusy(true);
    setNote(null);
    invoke<LogExport>("troubleshoot_export_logs")
      .then((r) => setDone(r))
      .catch((e) => setNote({ kind: "error", text: `Couldn't export the logs: ${String(e)}` }))
      .finally(() => setBusy(false));
  };

  return (
    <div className="rp-sheet" data-troubleshoot>
      <Row
        label="Export logs"
        desc="Saves a zip to your Downloads folder with Lens's logs and versions. Your name, e-mail addresses and keys are taken out first, and nothing is sent anywhere."
      >
        <button type="button" className="cc-btn" data-weight="medium" disabled={busy} onClick={exportLogs}>
          {busy ? "Exporting…" : "Export logs"}
        </button>
      </Row>
      <details className="rp-preview">
        <summary className="cc-desc">What's in the zip</summary>
        <ul className="rp-list">
          {LOG_BUNDLE.map(([file, what]) => (
            <li key={file}>
              <code>{file}</code> {what}
            </li>
          ))}
        </ul>
      </details>
      {done && (
        <StateNote kind="info">
          Saved to {done.path} ({done.files.length} files). Explorer shows it. Attach it to a report above, or send it to whoever is helping
          you.
        </StateNote>
      )}
      <Row label="Open the logs folder" desc="Where Lens keeps its log file on this PC.">
        <button
          type="button"
          className="cc-btn-ghost"
          data-weight="medium"
          onClick={() => invoke("troubleshoot_open_logs_folder").catch((e) => setNote({ kind: "error", text: String(e) }))}
        >
          Open folder
        </button>
      </Row>
      <Row label="Run self-test" desc="Checks Lens without changing anything. Report a problem can attach it for you.">
        <button
          data-weight="medium"
          type="button"
          className="cc-btn-ghost"
          disabled={running}
          onClick={() => {
            setRunning(true);
            invoke<{ ok: boolean; text: string }>("run_self_test_cmd")
              .then((r) => setSelfTest(r.text))
              .catch((e) => setSelfTest(String(e)))
              .finally(() => setRunning(false));
          }}
        >
          {running ? "Running…" : "Run self-test"}
        </button>
      </Row>
      {selfTest && <pre className="cc-input sh-pre">{selfTest}</pre>}
      <p className="cc-desc rp-hint">
        Something stuck? <b>Safety net</b> below can start Lens in Safe Mode, and <b>Back up &amp; restore</b> can put everything back the
        way Windows had it.
      </p>
      {note && <StateNote kind={note.kind}>{note.text}</StateNote>}
    </div>
  );
};

export default Troubleshoot;
