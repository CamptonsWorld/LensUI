// The pop-outs around the composer: emoji picker, voice recorder, the Lens menu (suggest a
// reply, sum it up, ask an agent), the quick reaction bar and Message info.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Cat, Clock3, Coffee, Flag, Lightbulb, Mic, Pause, Plane, Plus, Search, Smile, Square, Trash2, Trophy, X } from "lucide-react";
import { LensOrb } from "../presence/LensOrb";
import { ReceiptIcon } from "./Bubble";
import { clock, stamp, QUICK_REACTIONS, type Message } from "./model";

// --- emoji -----------------------------------------------------------------------------------

export const EMOJI_SETS: { id: string; label: string; icon: React.FC<{ size?: number; strokeWidth?: number }>; list: string[] }[] = [
  { id: "recent", label: "Recent", icon: Clock3, list: ["👍", "❤️", "😂", "🔥", "🥳", "😍", "🙏", "👀"] },
  {
    id: "smileys",
    label: "Smiley & people",
    icon: Smile,
    list: "😀 😃 😄 😁 😆 😅 🤣 😂 🙂 🙃 🫠 😉 😊 😇 🥰 😍 🤩 😘 😗 😚 😙 🥲 😋 😛 😜 🤪 😝 🤑 🤗 🤭 🫢 🤫 🤔 🫡 🤐 🤨 😐 😑 😶 😏 😒 🙄 😬 😌 😔 😪 🤤 😴 😷 🤒 🥵 🥶 😵 🤯 🤠 🥳 🥸 😎 🤓 🧐 😕 😟 🙁 😮 😯 😲 😳 🥺 🥹 😦 😧 😨 😰 😥 😢 😭 😱 😖 😣 😞 😓 😩 😫 🥱 👋 👍 👎 👏 🙌 🙏 💪".split(" "),
  },
  { id: "animals", label: "Animals & nature", icon: Cat, list: "🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔 🐧 🐦 🦉 🦋 🐝 🐢 🐙 🦄 🌵 🌲 🌸 🌻 🍀 🌙 ⭐ 🌈".split(" ") },
  { id: "food", label: "Food & drink", icon: Coffee, list: "🍏 🍎 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🫐 🍒 🍑 🥭 🍍 🥥 🥝 🍅 🥑 🥐 🍞 🧀 🍳 🥞 🍔 🍟 🍕 🌮 🍣 🍜 🍩 🍪 ☕".split(" ") },
  { id: "activity", label: "Activities", icon: Trophy, list: "⚽ 🏀 🏈 ⚾ 🎾 🏐 🎱 🏓 🏸 🥊 🎯 🎮 🎲 🧩 🎨 🎬 🎤 🎧 🎹 🥁 🎸 🏆 🥇 🎉".split(" ") },
  { id: "travel", label: "Travel & places", icon: Plane, list: "🚗 🚕 🚌 🚲 🛴 🚂 ✈️ 🚀 🛸 🚢 🏠 🏡 🏢 🏰 🗼 🗽 🏝️ 🏔️ 🌋 🏕️".split(" ") },
  { id: "objects", label: "Objects", icon: Lightbulb, list: "💡 📱 💻 ⌨️ 🖥️ 🖨️ 📷 🎥 📺 ⏰ 📚 ✏️ 📎 🔑 🔒 🧸 🎁 💌 📦 🛠️".split(" ") },
  { id: "flags", label: "Flags", icon: Flag, list: "🏁 🚩 🏳️ 🏴 🏳️‍🌈 🇬🇧 🇺🇸 🇨🇦 🇦🇺 🇫🇷 🇩🇪 🇪🇸 🇮🇹 🇯🇵 🇰🇷 🇧🇷 🇲🇽 🇮🇳".split(" ") },
];

export const EmojiPicker: React.FC<{ onPick: (e: string) => void; onClose: () => void; initial?: string }> = ({ onPick, onClose, initial = "smileys" }) => {
  const [set, setSet] = useState(initial);
  const [q, setQ] = useState("");
  const cur = EMOJI_SETS.find((s) => s.id === set) ?? EMOJI_SETS[1];
  // Search matches the group names ("food", "flags", "animals"); emoji have no names here yet.
  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    if (!n) return cur.list;
    return EMOJI_SETS.filter((s) => s.id !== "recent" && s.label.toLowerCase().includes(n)).flatMap((s) => s.list);
  }, [q, cur]);
  return (
    <div className="lc-pop lc-emoji" role="dialog" aria-label="Emoji" onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <div className="lc-pop-title">{q.trim() ? "Search" : cur.label}</div>
      <label className="lc-search lc-emoji-search">
        <Search size={15} strokeWidth={2} aria-hidden="true" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search emoji" />
      </label>
      <div className="lc-emoji-grid" role="listbox" aria-label={cur.label}>
        {list.map((e) => (
          <button key={e} type="button" role="option" aria-selected={false} onClick={() => onPick(e)}>
            {e}
          </button>
        ))}
      </div>
      <div className="lc-emoji-tabs" role="tablist">
        {EMOJI_SETS.map((s) => (
          <button key={s.id} type="button" role="tab" aria-selected={s.id === set} aria-label={s.label} className={s.id === set ? "on" : ""} onClick={() => (setSet(s.id), setQ(""))}>
            <s.icon size={16} strokeWidth={1.9} />
          </button>
        ))}
      </div>
    </div>
  );
};

// --- voice recorder --------------------------------------------------------------------------

/**
 * Records a voice message with the microphone (MediaRecorder). The gallery passes `seconds` to
 * show a fixed time without a microphone.
 */
export const Recorder: React.FC<{ onDone: (blob: Blob | null, seconds: number) => void; onCancel: () => void; seconds?: number }> = ({ onDone, onCancel, seconds }) => {
  const [t, setT] = useState(seconds ?? 0);
  const [paused, setPaused] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  useEffect(() => {
    if (seconds !== undefined) return;
    let stream: MediaStream | null = null;
    let raf = 0;
    let acc = 0;
    let last = performance.now();
    navigator.mediaDevices
      ?.getUserMedia({ audio: true })
      .then((s) => {
        stream = s;
        const r = new MediaRecorder(s);
        r.ondataavailable = (e) => chunks.current.push(e.data);
        r.start();
        rec.current = r;
        const tick = (now: number) => {
          if (rec.current?.state === "recording") acc += (now - last) / 1000;
          last = now;
          setT(acc);
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      })
      .catch(() => setErr("Lens can't use the microphone. Allow it in Windows Settings › Privacy › Microphone."));
    return () => {
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((x) => x.stop());
    };
  }, [seconds]);
  const stop = () => {
    const r = rec.current;
    if (!r) return onDone(null, t);
    r.onstop = () => onDone(new Blob(chunks.current, { type: r.mimeType }), t);
    r.stop();
  };
  const pause = () => {
    const r = rec.current;
    if (r?.state === "recording") r.pause();
    else if (r?.state === "paused") r.resume();
    setPaused((p) => !p);
  };
  const mm = `${String(Math.floor(t / 3600)).padStart(2, "0")}:${String(Math.floor((t / 60) % 60)).padStart(2, "0")}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
  return (
    <div className="lc-pop lc-rec" role="dialog" aria-label="Voice message">
      <div className={`lc-rec-mic${paused ? " paused" : ""}`} aria-hidden="true">
        <Mic size={30} strokeWidth={2} />
      </div>
      <div className="lc-rec-time" aria-live="polite">{err ?? mm}</div>
      <div className="lc-rec-row">
        <button type="button" className="lc-rec-btn" onClick={onCancel} aria-label="Delete recording">
          <Trash2 size={14} strokeWidth={2} />
        </button>
        <button type="button" className="lc-rec-btn lc-rec-pause" onClick={pause} aria-label={paused ? "Carry on recording" : "Pause recording"}>
          {paused ? <Mic size={14} strokeWidth={2} /> : <Pause size={14} strokeWidth={0} fill="currentColor" />}
        </button>
        <button type="button" className="lc-rec-btn" onClick={stop} aria-label="Stop and send">
          <Square size={11} strokeWidth={0} fill="currentColor" />
        </button>
      </div>
    </div>
  );
};

// --- the Lens menu ---------------------------------------------------------------------------

export type MagicAction = "suggest" | "sum" | "ask";
export const MagicMenu: React.FC<{ askName: string; onPick: (a: MagicAction) => void; disabled?: boolean }> = ({ askName, onPick, disabled }) => (
  <div className="lc-pop lc-magic" role="menu" aria-label="Lens">
    {([
      ["suggest", "Suggest a reply"],
      ["sum", "Sum up this chat"],
      ["ask", `Ask ${askName}`],
    ] as [MagicAction, string][]).map(([id, label]) => (
      <button key={id} type="button" role="menuitem" disabled={disabled} onClick={() => onPick(id)}>
        <span className="lc-magic-ico" aria-hidden="true">
          <LensOrb size={16} />
        </span>
        {label}
      </button>
    ))}
  </div>
);

// --- quick reactions -------------------------------------------------------------------------

export const ReactBar: React.FC<{ onPick: (e: string) => void; onMore: () => void }> = ({ onPick, onMore }) => (
  <div className="lc-pop lc-reactbar" role="menu" aria-label="React">
    {QUICK_REACTIONS.map((e) => (
      <button key={e} type="button" role="menuitem" onClick={() => onPick(e)} aria-label={`React ${e}`}>
        {e}
      </button>
    ))}
    <button type="button" role="menuitem" className="lc-reactbar-more" onClick={onMore} aria-label="More reactions">
      <Plus size={16} strokeWidth={2} />
    </button>
  </div>
);

// --- message info ----------------------------------------------------------------------------

export const MessageInfo: React.FC<{ m: Message; onClose: () => void }> = ({ m, onClose }) => (
  <div className="lc-pop lc-info" role="dialog" aria-label="Message info" onKeyDown={(e) => e.key === "Escape" && onClose()}>
    <div className="lc-info-head">
      <h3>Message info</h3>
      <button type="button" className="lc-x" onClick={onClose} aria-label="Close Message info">
        <X size={16} strokeWidth={2} />
      </button>
    </div>
    <div className="lc-info-msg">
      <div className="lc-msg mine first last">
        <div className="lc-bubble lc-text-only">
          <p className="lc-text">{m.text ?? (m.audio ? "Voice message" : "Photo")}</p>
          <span className="lc-meta">
            <time>{clock(m.at)}</time>
            <ReceiptIcon r={m.receipt} />
          </span>
        </div>
      </div>
    </div>
    <dl className="lc-info-rows">
      {m.readAt ? (
        <div>
          <dt><ReceiptIcon r="read" /> Read</dt>
          <dd>{stamp(m.readAt)}</dd>
        </div>
      ) : null}
      {m.deliveredAt ? (
        <div>
          <dt><ReceiptIcon r="delivered" /> Delivered</dt>
          <dd>{stamp(m.deliveredAt)}</dd>
        </div>
      ) : null}
      <div>
        <dt><ReceiptIcon r="sent" /> Sent</dt>
        <dd>{stamp(m.at)}</dd>
      </div>
    </dl>
  </div>
);
