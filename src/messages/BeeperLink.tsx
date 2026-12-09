// Link Lens to the Beeper on this PC. One card, used by Settings › Messages and by the Feeds &
// Messages setup, so the steps read the same in both places.
import React, { useCallback, useEffect, useState } from "react";
import { Check } from "lucide-react";
import { messagesApi } from "./api";
import type { BeeperStatus } from "../types/generated";
import { browserOpen } from "../browser/api";
import { oops, quiet } from "../ui/oops";
import "./Messages.css";

export const BEEPER_SITE = "https://www.beeper.com/";

/** What the card says about Beeper before a token is asked for. */
export function beeperLine(s: BeeperStatus | null): string {
  if (!s) return "Looking for Beeper on this PC…";
  if (s.connected && s.running) return "Linked. Your Beeper chats are in your inbox.";
  if (s.connected) return "Linked, but Beeper isn't open right now. Its chats come back when you open Beeper.";
  if (s.running) return `Beeper is open on this PC${s.version ? ` (version ${s.version})` : ""}.`;
  return "Beeper isn't open on this PC. Open it, or get it first, then check again.";
}

export function BeeperLink({ onLinked, onUnlinked }: { onLinked?(chats: number): void; onUnlinked?(): void }) {
  const [status, setStatus] = useState<BeeperStatus | null>(null);
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const check = useCallback(() => messagesApi.beeperStatus().then(setStatus).catch(quiet), []);
  useEffect(() => void check(), [check]);

  const link = async () => {
    setBusy(true);
    setNote(null);
    try {
      const chats = await messagesApi.beeperConnect(token);
      setToken("");
      setNote({ ok: true, text: chats.length === 1 ? "Linked. 1 chat found." : `Linked. ${chats.length} chats found.` });
      onLinked?.(chats.length);
    } catch (e) {
      setNote({ ok: false, text: String(e) });
    }
    setBusy(false);
    void check();
  };
  const unlink = async () => {
    setBusy(true);
    try {
      await messagesApi.beeperDisconnect();
      setNote({ ok: true, text: "Unlinked, and the token was deleted from this PC. You can also remove it in Beeper." });
      onUnlinked?.();
    } catch (e) {
      setNote({ ok: false, text: String(e) });
    }
    setBusy(false);
    void check();
  };

  return (
    <div className="lm-beeper">
      <p className="cc-desc lm-beeper-status" role="status">{beeperLine(status)}</p>
      {status?.connected ? (
        <div className="lm-beeper-row">
          <button data-weight="medium" type="button" className="cc-btn" disabled={busy} onClick={() => void unlink()}>Unlink Beeper</button>
        </div>
      ) : (
        <>
          {status && !status.running ? (
            <div className="lm-beeper-row">
              <button data-weight="medium" type="button" className="cc-btn" onClick={() => void check()}>Check again</button>
              <button data-weight="light" type="button" className="cc-btn" onClick={() => void browserOpen(BEEPER_SITE).catch(oops("open Beeper's site"))}>Get Beeper</button>
            </div>
          ) : null}
          <ol className="cc-desc lm-beeper-steps">
            <li>In Beeper, open Settings, then Integrations.</li>
            <li>Press + beside Approved connections and follow its steps.</li>
            <li>Copy the token it gives you and paste it here.</li>
          </ol>
          <div className="lm-beeper-row">
            <input className="cc-input lm-beeper-token" aria-label="Beeper token" placeholder="Beeper token" type="password" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" spellCheck={false} />
            <button data-weight="medium" type="button" className="cc-btn" disabled={busy || token.trim().length < 8} onClick={() => void link()}>Link Beeper</button>
          </div>
        </>
      )}
      {busy ? <p className="cc-desc" role="status">Asking Beeper…</p> : null}
      {note ? (
        <p className={`cc-desc lm-beeper-note ${note.ok ? "is-ok" : "is-bad"}`} role={note.ok ? "status" : "alert"}>
          {note.ok ? <Check size={13} aria-hidden /> : null} {note.text}
        </p>
      ) : null}
    </div>
  );
}
