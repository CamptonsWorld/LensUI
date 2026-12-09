// The Lens Chat look page: pick a theme, make it yours, see it on a real conversation as you go.
// Simple first (your colour, bubbles, spacing, text size, backdrop), the rest behind "More
// options". A look can be for every chat or just this one, saved as your own, and copied as the
// `chat` part of a .lenstheme file. Model: chatThemes.ts. Reference: docs/CHAT_THEMES.md.
import React, { useMemo, useState } from "react";
import { Check, X } from "lucide-react";
import {
  CHAT_THEMES, LOOK_CONTROLS, LOOK_GROUPS,
  chatFromPart, chatPart, chatTokens, clearChatLook, colorsOf, lookFor, saveLook, setLook, withTheme,
  type ChatColors, type ChatFamily, type ChatLook, type ChatLooks, type LookControl,
} from "./chatThemes";
import "./chatLook.css";

const FAMILIES: ChatFamily[] = ["Lens", "Light", "Night", "Colour", "Material", "True looks"];
const MINE = ["#fafafa", "#2563eb", "#7c3aed", "#db2777", "#dc2626", "#ea580c", "#ca8a04", "#16a34a", "#0d9488", "#0891b2"];
const COLOR_ROWS: [keyof ChatColors, string][] = [["bg", "Background"], ["surface", "Their bubbles"], ["mine", "Your bubbles"], ["text", "Text"]];

/** The style a conversation wears for a look: the tokens, as inline CSS variables. */
export const lookStyle = (look: ChatLook): React.CSSProperties => chatTokens(look) as React.CSSProperties;
/** The data attributes chatLook.css reads next to the tokens. */
export const lookAttrs = (look: ChatLook) => ({
  "data-chat-look": look.follow ? "follow" : "own", "data-backdrop": look.backdrop, "data-bubbles": look.bubbles, "data-times": look.times, "data-avatars": look.avatars,
  "data-align": look.align, "data-emoji": look.emoji, "data-composer": look.composer, "data-header": look.header, "data-receipts": look.receipts, "data-days": look.days,
  "data-motion": look.motion ? "on" : "off", "data-names": look.names ? "on" : "off",
});

/** One option, drawn from its description in LOOK_CONTROLS. Colours the desktop decides are hidden while "Match my desktop" is on. */
const Control: React.FC<{ c: LookControl; look: ChatLook; set: (key: keyof ChatLook, value: unknown) => void; fallback: (key: keyof ChatLook) => string }> = ({ c, look, set, fallback }) => {
  const value = look[c.key];
  if (c.kind === "choice") {
    const many = c.values.length > 3;
    return (
      <div className="cl-row" data-wrap={many || undefined}>
        <span className="cl-row-title">{c.title}</span>
        <div className={many ? "cl-chips" : "cl-seg"} role="group" aria-label={c.title}>
          {c.values.map((o) => (
            <button key={o} type="button" data-weight="light" aria-pressed={value === o} onClick={() => set(c.key, o)}>{c.labels[o] ?? o}</button>
          ))}
        </div>
      </div>
    );
  }
  if (c.kind === "toggle") {
    return <label className="cl-check"><input type="checkbox" checked={!!value} disabled={c.key === "tails" && look.bubbles !== "round"} onChange={(e) => set(c.key, e.target.checked)} /> {c.title}</label>;
  }
  if (c.kind === "range") {
    const n = Number(value);
    return (
      <div className="cl-row">
        <span className="cl-row-title">{c.title}</span>
        <input className="cl-range" type="range" aria-label={c.title} min={c.min} max={c.max} step={c.step} value={n} onChange={(e) => set(c.key, Number(e.target.value))} />
        <span className="cl-num">{c.auto !== undefined && n === c.auto ? "Auto" : `${n}${c.unit ? ` ${c.unit}` : ""}`}</span>
      </div>
    );
  }
  if (c.kind === "emoji") {
    return (
      <div className="cl-row" data-wrap>
        <span className="cl-row-title">{c.title}</span>
        <div className="cl-chips cl-emoji" role="group" aria-label={c.title}>
          {c.values.map((o) => <button key={o} type="button" data-weight="light" aria-pressed={value === o} onClick={() => set(c.key, o)}>{o}</button>)}
        </div>
      </div>
    );
  }
  const own = typeof value === "string" ? value : null;
  return (
    <div className="cl-row">
      <span className="cl-row-title">{c.title}</span>
      <input type="color" className="cl-color" aria-label={c.title} value={own ?? fallback(c.key)} onChange={(e) => set(c.key, e.target.value)} />
      <button type="button" className="cl-swatch cl-swatch-auto" data-weight="light" aria-pressed={own === null} onClick={() => set(c.key, null)}>{c.autoLabel}</button>
    </div>
  );
};

/** A small conversation wearing a look: the theme cards and the live preview both use it. */
export const LookSample: React.FC<{ look: ChatLook; small?: boolean }> = ({ look, small }) => (
  <div className="cl-sample lc-look" {...lookAttrs({ ...look, follow: false })} data-small={small || undefined} style={lookStyle({ ...look, follow: false, ...(small ? { textSize: 12, density: "compact" as const } : {}) })} aria-hidden="true">
    <div className="cl-b theirs">{small ? "Hello" : "Did the new look land on your desk?"}</div>
    <div className="cl-b mine">{small ? "Hi there" : "It did. The Dock finally matches the chat."}</div>
    {!small && <div className="cl-b theirs">Send me the file and I'll wear it too.</div>}
  </div>
);

export interface ChatLookPanelProps {
  looks: ChatLooks;
  onLooks: (next: ChatLooks) => void;
  /** The open chat, so the look can be for "just this chat". */
  chatId?: string;
  chatName?: string;
  onClose: () => void;
  /** Starting state, for the parity scenes. */
  initial?: { more?: boolean; scope?: "all" | "chat" };
}

export const ChatLookPanel: React.FC<ChatLookPanelProps> = ({ looks, onLooks, chatId, chatName, onClose, initial }) => {
  const [scope, setScope] = useState<"all" | "chat">(initial?.scope ?? (chatId && looks.byChat[chatId] ? "chat" : "all"));
  const [more, setMore] = useState(!!initial?.more);
  const [name, setName] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [paste, setPaste] = useState<string | null>(null);
  const target = scope === "chat" && chatId ? chatId : undefined;
  const look = target ? lookFor(looks, target) : looks.all;
  const colors = useMemo(() => colorsOf(look), [look]);
  const put = (next: ChatLook) => onLooks(setLook(looks, next, target));
  const set = <K extends keyof ChatLook>(key: K, value: ChatLook[K]) => put({ ...look, [key]: value, name: undefined });
  const setAny = (key: keyof ChatLook, value: unknown) => put({ ...look, [key]: value, name: undefined } as ChatLook);
  /** What a colour well shows while the option is on "auto": the colour really in use. */
  const fallback = (key: keyof ChatLook): string => (key === "theirs" ? colors.surface : key === "mine" || key === "mine2" ? colors.mine : key === "bg2" ? colors.bg : "#3b82f6");
  /** Options that would do nothing right now stay out of the way. */
  const shows = (c: LookControl): boolean => {
    if (look.follow && c.kind === "color") return false;
    if (c.key === "mine2") return look.fill === "gradient";
    if (c.key === "bg2") return look.backdrop === "gradient";
    if (c.key === "backdropDim") return look.backdrop === "wallpaper";
    if (c.key === "fill" || c.key === "radius" || c.key === "opacity" || c.key === "shadow" || c.key === "tails") return look.bubbles !== "plain";
    return true;
  };
  const setColor = (key: keyof ChatColors, value: string) => put({ ...look, theme: "custom", follow: false, colors: { ...colors, [key]: value }, mine: key === "mine" ? null : look.mine, name: undefined });

  const copy = () => {
    const text = JSON.stringify({ kind: "lenstheme", v: 1, name: look.name ?? "My chat look", chat: chatPart(look) }, null, 2);
    void navigator.clipboard?.writeText(text).then(() => setNote("Copied. Paste it into a file ending in .lenstheme, or send it to someone."), () => setNote("Lens couldn't copy that."));
  };
  const wear = () => {
    try {
      const raw = JSON.parse(paste ?? "") as { chat?: unknown };
      put(chatFromPart(raw && typeof raw === "object" && "chat" in raw ? raw.chat : raw, look));
      setPaste(null);
      setNote("Wearing it. Pick any theme to go back.");
    } catch {
      setNote("That isn't a Lens Chat look.");
    }
  };

  return (
    <aside className="cl" aria-label="Chat look">
      <header className="cl-head">
        <b>Chat look</b>
        <button type="button" className="lc-icon" aria-label="Close" onClick={onClose}><X size={17} strokeWidth={2} /></button>
      </header>
      <div className="cl-body">
        <LookSample look={look} />
        {chatId && (
          <div className="cl-seg cl-scope" role="group" aria-label="Where this look shows">
            <button type="button" data-weight="light" aria-pressed={scope === "all"} onClick={() => setScope("all")}>Every chat</button>
            <button type="button" data-weight="light" aria-pressed={scope === "chat"} onClick={() => setScope("chat")}>Just {chatName ?? "this chat"}</button>
          </div>
        )}
        {target && looks.byChat[target] && (
          <button type="button" className="cl-quiet" data-weight="light" onClick={() => (onLooks(clearChatLook(looks, target)), setScope("all"))}>Go back to the look every chat wears</button>
        )}
        <label className="cl-follow">
          <input type="checkbox" checked={look.follow} onChange={(e) => set("follow", e.target.checked)} />
          <span><b>Match my desktop</b><i>Wear whatever theme Lens is wearing.</i></span>
        </label>

        {!look.follow && FAMILIES.map((family) => {
          const list = CHAT_THEMES.filter((t) => t.family === family);
          return list.length ? (
            <section key={family}>
              <div className="cl-label">{family}</div>
              <div className="cl-grid">
                {list.map((t) => {
                  const on = look.theme === t.id;
                  return (
                    <button key={t.id} type="button" className="cl-card" data-weight="medium" aria-pressed={on} data-tip={t.blurb} onClick={() => put(withTheme(look, t.id))}>
                      <LookSample look={withTheme(look, t.id)} small />
                      <span className="cl-card-name">{on && <Check size={12} strokeWidth={3} aria-hidden="true" />}{t.label}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          ) : null;
        })}
        {!look.follow && looks.saved.length > 0 && (
          <section>
            <div className="cl-label">Yours</div>
            <div className="cl-grid">
              {looks.saved.map((s) => (
                <button key={s.name} type="button" className="cl-card" data-weight="medium" aria-pressed={look.name === s.name} onClick={() => put(s)}>
                  <LookSample look={s} small />
                  <span className="cl-card-name">{look.name === s.name && <Check size={12} strokeWidth={3} aria-hidden="true" />}{s.name}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        <section>
          <div className="cl-label">Make it yours</div>
          {!look.follow && (
            <div className="cl-row">
              <span className="cl-row-title">Your bubbles</span>
              <div className="cl-swatches" role="group" aria-label="Your bubble colour">
                <button type="button" className="cl-swatch cl-swatch-auto" data-weight="light" aria-pressed={look.mine === null} onClick={() => set("mine", null)}>Theme's</button>
                {MINE.map((c) => (
                  <button key={c} type="button" className="cl-swatch" data-weight="light" aria-pressed={look.mine === c} aria-label={`Colour ${c}`} style={{ background: c }} onClick={() => set("mine", c)} />
                ))}
              </div>
            </div>
          )}
          {LOOK_CONTROLS.filter((c) => c.level === "simple" && c.key !== "mine").map((c) => <Control key={c.key} c={c} look={look} set={setAny} fallback={fallback} />)}
        </section>

        <button type="button" className="cl-quiet" data-weight="light" aria-expanded={more} onClick={() => setMore(!more)}>{more ? "Fewer options" : "More options"}</button>
        {more && (
          <section>
            {LOOK_GROUPS.map((group) => {
              const list = LOOK_CONTROLS.filter((c) => c.level === "more" && c.group === group && shows(c));
              return list.length ? (
                <React.Fragment key={group}>
                  <div className="cl-label">{group}</div>
                  {list.map((c) => <Control key={c.key} c={c} look={look} set={setAny} fallback={fallback} />)}
                </React.Fragment>
              ) : null;
            })}
            {!look.follow && (
              <>
                <div className="cl-label">Your own colours</div>
                {COLOR_ROWS.map(([key, title]) => (
                  <label key={key} className="cl-row">
                    <span className="cl-row-title">{title}</span>
                    <input type="color" className="cl-color" value={key === "mine" && look.mine ? look.mine : colors[key]} onChange={(e) => setColor(key, e.target.value)} />
                    <span className="cl-num">{(key === "mine" && look.mine ? look.mine : colors[key]).toUpperCase()}</span>
                  </label>
                ))}
                <p className="cl-hint">Lens keeps text readable on any colours you pick.</p>
              </>
            )}
            <div className="cl-label">Keep and share</div>
            <div className="cl-save">
              <input className="lens-pill-input is-small" aria-label="Name this look" placeholder="Name this look" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
              <button type="button" className="lens-raised is-small" data-weight="medium" disabled={!name.trim() || look.follow} onClick={() => (onLooks(saveLook(looks, look, name)), setName(""), setNote("Saved under Yours."))}>Save as mine</button>
            </div>
            <div className="cl-save">
              <button type="button" className="lens-raised is-small" data-weight="medium" onClick={copy}>Copy this look</button>
              <button type="button" className="lens-raised is-small" data-weight="medium" onClick={() => setPaste(paste === null ? "" : null)}>Wear a look someone sent</button>
            </div>
            {paste !== null && (
              <div className="cl-paste">
                <textarea aria-label="Paste a look" placeholder="Paste the look here" value={paste} onChange={(e) => setPaste(e.target.value)} />
                <button type="button" className="lens-raised is-small is-primary" data-weight="heavy" disabled={!paste.trim()} onClick={wear}>Wear it</button>
              </div>
            )}
          </section>
        )}
        {note && <p className="cl-hint" role="status">{note}</p>}
      </div>
    </aside>
  );
};
