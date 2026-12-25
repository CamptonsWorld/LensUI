// Recording frame: a border just outside the recorded area and a small bar with the timer, the
// microphone, Stop and — after stopping — Open, Show in folder and Trim. Without ffmpeg the bar
// offers the verified download instead. Both windows exclude themselves from capture, so they
// never end up in the video.
import React, { useEffect, useState } from "react";
import { Download, FolderOpen, Mic, MicOff, Play, Scissors, Square, Video } from "lucide-react";
import * as tauriWindow from "@tauri-apps/api/window";
import { invoke } from "@tauri-apps/api/core";
import type { RecordState } from "./api";
import { EVT, on, snipRecordAgain, snipRecordGetFfmpeg, snipRecordOpen, snipRecordState, snipRecordStop, snipRecordTrim } from "./api";
import { failLine, logFail, quiet } from "../failsafe/calls";
import { barWidth, recClock, resultLine, trimRange } from "./recordModel";


export const RecBorder: React.FC = () => <div className="snip-root snip-rec-border" aria-hidden />;

/** Resizes the bar to `width` (96-dpi px) x 40, kept centred where it is: one native step in Rust. */
const fitBar = (width: number) => invoke<null>("snip_recbar_resize_cmd", { width });

const hide = () => void tauriWindow.getCurrentWindow().hide().catch(logFail("Snip", "close the recording bar"));

const fileName = (p?: string | null) => p?.split(/[\\/]/).pop() || "Recording";

export const RecBar: React.FC<{ demo?: RecordState }> = ({ demo }) => {
  const [st, setSt] = useState<RecordState | null>(demo ?? null);
  const [now, setNow] = useState(Date.now());
  const [startedAt, setStartedAt] = useState(Date.now() - (demo?.elapsedMs ?? 0));
  const [trim, setTrim] = useState<{ start: string; end: string } | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (demo) return;
    snipRecordState()
      .then((s) => {
        setSt(s);
        setStartedAt(Date.now() - s.elapsedMs);
      })
      .catch((e) => setMsg(failLine("Snip", "read the recording state", e)));
    const un = on<RecordState>(EVT.record, (s) => {
      setSt(s);
      setTrim(null);
      setMsg("");
      if (s.recording) setStartedAt(Date.now() - s.elapsedMs);
    });
    return () => {
      un.then((f) => f()).catch(quiet);
    };
  }, [demo]);

  // The clock only runs while something is being recorded (the bar stays around afterwards).
  const recording = !!st?.recording && !demo;
  useEffect(() => {
    if (!recording) return;
    const t = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(t);
  }, [recording]);

  const width = barWidth(st, !!trim);
  useEffect(() => {
    if (demo || !st) return;
    fitBar(width).catch(logFail("Snip", "resize the recording bar"));
  }, [width, demo, st]);

  const stop = async () => {
    let failed = "";
    try {
      await snipRecordStop();
      void tauriWindow.getCurrentWindow().show().catch(logFail("Snip", "show the recording bar"));
    } catch (e) {
      failed = failLine("Snip", "stop the recording", e);
    }
    // What Lens says now, so the bar never counts on after a failed Stop, or shows an old result
    // over a newer recording.
    const s = await snipRecordState().catch(logFail("Snip", "read the recording state"));
    if (s) setSt(s);
    setMsg(failed);
  };

  const open = async (reveal: boolean) => {
    if (!st?.path) return;
    try {
      await snipRecordOpen(st.path, reveal);
    } catch (e) {
      setMsg(String(e));
    }
  };

  if (!st) return null;
  if (st.needsFfmpeg) {
    return (
      <div className="snip-root snip-recbar" role="status" aria-label="Recording needs ffmpeg">
        <Video size={14} />
        <span className="snip-rec-text">{msg || (busy ? "Getting ffmpeg (100 MB)…" : "Needs ffmpeg · free, 100 MB")}</span>
        <span className="grow" />
        {msg.startsWith("Got ffmpeg") ? (
          <button type="button" className="snip-btn primary" data-weight="heavy" onClick={() => void snipRecordAgain().catch((e) => setMsg(String(e)))}>
            <Video size={13} /> Record
          </button>
        ) : (
          <button
            type="button"
            className="snip-btn primary"
            data-weight="heavy"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setMsg("");
              try {
                const ok = await snipRecordGetFfmpeg();
                setMsg(ok ? "Got ffmpeg. Ready to record." : "ffmpeg downloaded, but Lens can't find it. Restart Lens.");
              } catch (e) {
                setMsg(String(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            <Download size={13} /> {busy ? "Getting…" : "Get ffmpeg"}
          </button>
        )}
        <button type="button" className="snip-btn" data-weight="medium" disabled={busy} onClick={hide}>
          Not now
        </button>
      </div>
    );
  }
  if (st.recording) {
    const note = st.message && st.message !== "Recording" ? st.message : "";
    return (
      <div className="snip-root snip-recbar" role="toolbar" aria-label="Recording">
        <span className="snip-recdot" aria-hidden />
        <span aria-live="off" className="snip-rectime">{recClock(demo ? st.elapsedMs : now - startedAt)}</span>
        {msg ? (
          <span className="snip-rec-text" role="alert">{msg}</span>
        ) : (
          <span className={`snip-recmic${st.mic ? "" : " off"}`} data-tip={st.mic || note || "No sound"}>
            {st.mic ? <Mic size={13} /> : <MicOff size={13} />}
            <span className="snip-rec-text">{st.mic ? "Mic on" : note || "No sound"}</span>
          </span>
        )}
        <span className="grow" />
        <button type="button" className="snip-btn danger" data-weight="heavy" onClick={stop} aria-label="Stop recording">
          <Square size={13} fill="currentColor" /> Stop
        </button>
      </div>
    );
  }
  const canTrim = !!st.path?.toLowerCase().endsWith(".mp4") && st.elapsedMs > 0;
  return (
    <div className="snip-root snip-recbar" role="status" aria-label={st.path ? "Recording saved" : "Recording"}>
      {trim ? (
        <>
          <input className="snip-input" style={{ width: 64, height: 28 }} aria-label="Start (seconds)" value={trim.start} onChange={(e) => setTrim({ ...trim, start: e.target.value })} />
          <span>–</span>
          <input className="snip-input" style={{ width: 64, height: 28 }} aria-label="End (seconds)" value={trim.end} onChange={(e) => setTrim({ ...trim, end: e.target.value })} />
          <span className="grow" />
          <button
            type="button"
            className="snip-btn primary"
            data-weight="heavy"
            onClick={async () => {
              const range = trimRange(trim.start, trim.end, st.elapsedMs);
              if (!range) {
                setMsg("The end has to come after the start.");
                setTrim(null);
                return;
              }
              try {
                const out = await snipRecordTrim(st.path!, range.start, range.end);
                setSt({ ...st, path: out, elapsedMs: Math.round((range.end - range.start) * 1000) });
                setMsg(`Saved ${fileName(out)}`);
                setTrim(null);
              } catch (e) {
                setMsg(String(e));
              }
            }}
          >
            Trim
          </button>
          <button type="button" className="snip-btn" data-weight="medium" onClick={() => setTrim(null)}>
            Cancel
          </button>
        </>
      ) : (
        <>
          <span className="snip-rec-text" data-tip={st.path ?? undefined}>{msg || resultLine(st, fileName(st.path))}</span>
          <span className="grow" />
          {st.path ? (
            <>
              <button type="button" className="snip-btn" data-weight="medium" aria-label="Play the recording" onClick={() => void open(false)}>
                <Play size={13} /> Open
              </button>
              <button type="button" className="snip-btn icon" data-weight="medium" aria-label="Show in folder" data-tip="Show in folder" onClick={() => void open(true)}>
                <FolderOpen size={13} />
              </button>
            </>
          ) : null}
          {canTrim ? (
            <button type="button" className="snip-btn icon" data-weight="medium" aria-label="Trim" data-tip="Trim" onClick={() => setTrim({ start: "0", end: (st.elapsedMs / 1000).toFixed(1) })}>
              <Scissors size={13} />
            </button>
          ) : null}
          <button type="button" className="snip-btn" data-weight="medium" onClick={hide}>
            Done
          </button>
        </>
      )}
    </div>
  );
};
