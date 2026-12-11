// One message: text, quoted reply, media grid, voice message, translation, time and receipt,
// reactions underneath and a thread link. Received on the left, yours on the right.
import React, { useEffect, useRef, useState } from "react";
import { AlertCircle, Check, CheckCheck, Clock3, CornerDownRight, Pause, Play, X } from "lucide-react";
import { clock, type Chat, type Message, type Receipt } from "./model";

/** One to three emoji and nothing else: a look may show those large (themes/chatThemes.ts `emoji`). */
export const emojiOnly = (text: string): boolean => {
  const t = text.trim();
  return t.length > 0 && t.length <= 24 && /^(?:\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}|[\u{1F3FB}-\u{1F3FF}])*\s*){1,3}$/u.test(t);
};

export const ReceiptIcon: React.FC<{ r?: Receipt; size?: number }> = ({ r, size = 13 }) => {
  if (!r) return null;
  const common = { size, strokeWidth: 2.2, "aria-hidden": true } as const;
  if (r === "sending") return <Clock3 {...common} className="lc-rc lc-rc-sending" />;
  if (r === "sent") return <Check {...common} className="lc-rc lc-rc-sent" />;
  if (r === "delivered") return <CheckCheck {...common} className="lc-rc lc-rc-delivered" />;
  if (r === "read") return <CheckCheck {...common} className="lc-rc lc-rc-read" />;
  return <AlertCircle {...common} className="lc-rc lc-rc-error" />;
};

const receiptWord = (r?: Receipt) => (r === "read" ? "read" : r === "delivered" ? "delivered" : r === "sent" ? "sent" : r === "sending" ? "sending" : r === "error" ? "didn't send" : "");

export const Meta: React.FC<{ m: Message; mine: boolean; extra?: string }> = ({ m, mine, extra }) => (
  <span className="lc-meta">
    {extra ? <span className="lc-meta-extra">{extra}</span> : null}
    <time dateTime={new Date(m.at).toISOString()}>{clock(m.at)}</time>
    {mine ? <ReceiptIcon r={m.receipt} /> : null}
  </span>
);

/** A voice message: play, waveform that fills as it plays, elapsed / total. */
export const AudioBubble: React.FC<{ m: Message; mine: boolean; onDismiss?: () => void }> = ({ m, mine, onDismiss }) => {
  const a = m.audio!;
  const [pos, setPos] = useState(m.id.endsWith("-playing") ? a.seconds * 0.75 : 0);
  const [playing, setPlaying] = useState(m.id.endsWith("-playing"));
  const raf = useRef(0);
  useEffect(() => {
    if (!playing || m.id.endsWith("-playing")) return;
    let last = performance.now();
    const tick = (t: number) => {
      setPos((p) => {
        const n = p + (t - last) / 1000;
        last = t;
        if (n >= a.seconds) {
          setPlaying(false);
          return 0;
        }
        return n;
      });
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [playing, a.seconds, m.id]);
  const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  const done = pos / a.seconds;
  return (
    <div className="lc-audio">
      <button type="button" className="lc-audio-play" onClick={() => setPlaying((p) => !p)} aria-label={playing ? "Pause voice message" : "Play voice message"}>
        {playing ? <Pause size={16} fill="currentColor" strokeWidth={0} /> : <Play size={16} fill="currentColor" strokeWidth={0} />}
      </button>
      <div className="lc-audio-body">
        <div className="lc-wave" aria-hidden="true">
          {a.peaks.map((p, i) => (
            <i key={i} className={i / a.peaks.length < done ? "on" : ""} style={{ height: `${Math.max(14, p * 100)}%` }} />
          ))}
        </div>
        <span className="lc-audio-time">{mmss(pos)}/{mmss(a.seconds)}</span>
      </div>
      {onDismiss ? (
        <button type="button" className="lc-audio-x" onClick={onDismiss} aria-label="Remove voice message">
          <X size={12} strokeWidth={2.4} />
        </button>
      ) : null}
    </div>
  );
};

const MediaGrid: React.FC<{ m: Message }> = ({ m }) => {
  const list = m.media!;
  return (
    <div className={`lc-media lc-media-${Math.min(list.length, 3)}`}>
      {list.slice(0, 3).map((x, i) => (
        <div key={i} className="lc-media-cell">
          <img src={x.src} alt={x.alt} draggable={false} />
          {x.kind === "video" ? (
            <span className="lc-media-play" aria-hidden="true">
              <Play size={18} fill="currentColor" strokeWidth={0} />
            </span>
          ) : null}
        </div>
      ))}
    </div>
  );
};

export const Bubble: React.FC<{
  chat: Chat;
  m: Message;
  mine: boolean;
  first: boolean;
  last: boolean;
  showName: boolean;
  quoted?: Message;
  quotedName?: string;
  senderName?: string;
  onReact?: (emoji: string) => void;
  onOpenThread?: () => void;
  onMenu?: (e: React.MouseEvent) => void;
}> = ({ m, mine, first, last, showName, quoted, quotedName, senderName, onReact, onOpenThread, onMenu }) => {
  if (m.system) return <div className="lc-sys">{m.text}</div>;
  const kind = m.audio ? "audio" : m.media?.length ? "media" : "text";
  const label = `${mine ? "You" : senderName ?? ""}, ${clock(m.at)}${mine && m.receipt ? `, ${receiptWord(m.receipt)}` : ""}`;
  return (
    <div className={`lc-msg ${mine ? "mine" : "theirs"}${first ? " first" : ""}${last ? " last" : ""}`} aria-label={label}>
      {showName && first && senderName ? <div className="lc-sender">{senderName}</div> : null}
      <div className={`lc-bubble lc-k-${kind}`} onContextMenu={onMenu}>
        {quoted ? (
          <div className="lc-quote">
            <b>{quotedName}</b>
            <span>{quoted.text ?? (quoted.audio ? "Voice message" : "Photo")}</span>
          </div>
        ) : null}
        {kind === "media" ? <MediaGrid m={m} /> : null}
        {kind === "audio" ? <AudioBubble m={m} mine={mine} /> : null}
        {m.text ? <p className="lc-text" data-emoji-only={emojiOnly(m.text) || undefined}>{m.text}</p> : null}
        {m.translated ? (
          <>
            <hr className="lc-tr-rule" />
            <p className="lc-text">{m.translated}</p>
          </>
        ) : null}
        <Meta m={m} mine={mine} extra={m.translated ? "Text translated" : undefined} />
      </div>
      {m.reactions?.length ? (
        <div className="lc-reacts">
          {m.reactions.map((r) => (
            <button key={r.emoji} type="button" className={`lc-react${r.mine ? " mine" : ""}`} onClick={() => onReact?.(r.emoji)} aria-label={`${r.emoji} ${r.count}${r.mine ? ", yours" : ""}`} aria-pressed={!!r.mine}>
              <span className="lc-react-emoji">{r.emoji}</span>
              {r.count > 1 || !mine ? <span className="lc-react-n">{r.count}</span> : null}
            </button>
          ))}
        </div>
      ) : null}
      {m.threadCount ? (
        <button type="button" className="lc-thread" onClick={onOpenThread}>
          <CornerDownRight size={13} strokeWidth={2} aria-hidden="true" />
          {m.threadCount} {m.threadCount === 1 ? "reply" : "replies"}
          {m.threadUnread ? <span className="lc-count">{m.threadUnread}</span> : null}
        </button>
      ) : null}
    </div>
  );
};
