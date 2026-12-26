// Lens Chat: chat list on the left, the conversation on the right. People, groups, your AI
// agents, your pet and your messengers in one list. Narrow windows show one pane at a time.
// Plan: docs/plans/lens-chat.md.
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Copy, Info, Palette, Plus, CirclePlus, Reply, Search, SendHorizontal, Smile, Sticker, Mic, X, ImageIcon, Video as VideoIcon, AudioLines } from "lucide-react";
import { LensOrb } from "../presence/LensOrb";
import { STARTER_PETS } from "../pets/art/starters";
import { Avatar, presenceLabel } from "./Avatar";
import { Bubble, ReceiptIcon } from "./Bubble";
import { EmojiPicker, MagicMenu, MessageInfo, ReactBar, Recorder, type MagicAction } from "./Extras";
import { askAgent, MAGIC_ASKS, newAgent, readSelfChange } from "./agents";
import { AboutSheet } from "./AboutSheet";
import {
  badge,
  contactOf,
  filterChats,
  layoutThread,
  listTime,
  markRead,
  nameOf,
  previewOf,
  sendText,
  setReceipt,
  sortChats,
  toggleReaction,
  type Chat,
  type Message,
} from "./model";
import "./chat.css";
import { ChatLookPanel, lookAttrs, lookStyle } from "./themes/ChatLookPanel";
import { lookFor, type ChatLooks } from "./themes/chatThemes";

export type ChatPop = "emoji" | "stickers" | "rec" | "magic" | "info" | "menu" | "about" | "look" | null;
export type AskFn = (chat: Chat, ask: string, onText: (t: string) => void) => Promise<string>;

export interface LensChatProps {
  chats: Chat[];
  onChats: (next: Chat[]) => void;
  now?: number;
  /** Starting state (the parity gallery uses it to show each pop-out). */
  initial?: { open?: string | null; pop?: ChatPop; target?: string; recSeconds?: number; draft?: string; replyTo?: string; thread?: string; lookMore?: boolean };
  ask?: AskFn;
  /** "split" shows both panes; "single" shows one at a time (narrow windows). Auto by width when left out. */
  layout?: "split" | "single";
  onNewChat?: () => void;
  /** Lens Messages rows (kind "bridge") open in their own pane: badge-only apps and Matrix. */
  renderBridge?: (chat: Chat, back: () => void) => React.ReactNode;
  /** Chat looks (themes/chatThemes.ts). Left out, chats wear the window's theme and there is no Look button. */
  looks?: ChatLooks;
  onLooks?: (next: ChatLooks) => void;
}

export const LensChat: React.FC<LensChatProps> = ({ chats, onChats, now: nowProp, initial, ask = askAgent, layout, onNewChat, renderBridge, looks, onLooks }) => {
  const now = nowProp ?? Date.now();
  const [openId, setOpenId] = useState<string | null>(initial?.open ?? null);
  const [q, setQ] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const [auto, setAuto] = useState<"split" | "single">("split");
  useLayoutEffect(() => {
    if (layout || !root.current) return;
    const ro = new ResizeObserver(([e]) => setAuto(e.contentRect.width < 620 ? "single" : "split"));
    ro.observe(root.current);
    return () => ro.disconnect();
  }, [layout]);
  const mode = layout ?? auto;
  const list = useMemo(() => filterChats(sortChats(chats), q), [chats, q]);
  const open = chats.find((c) => c.id === openId) ?? null;
  const [fresh, setFresh] = useState<string | null>(null);
  /** New chat: a new character, opened with its sheet so it gets a name, a face and an AI. */
  const addCharacter = () => {
    const a = newAgent("claude", "New character");
    change((all) => [...all, { id: a.id, contact: a, messages: [], unread: 0, mentions: 0, lastAt: Date.now() }]);
    setFresh(a.id);
    setOpenId(a.id);
  };

  // An answer arrives piece by piece, long after the press that asked for it: each change starts from
  // the chats as they are then, not as they were when that press was drawn.
  const latest = useRef(chats);
  latest.current = chats;
  const change = useCallback(
    (fn: (all: Chat[]) => Chat[]) => {
      latest.current = fn(latest.current);
      onChats(latest.current);
    },
    [onChats],
  );
  const update = useCallback((id: string, fn: (c: Chat) => Chat) => change((all) => all.map((c) => (c.id === id ? fn(c) : c))), [change]);
  const pick = (id: string) => {
    setOpenId(id);
    const c = chats.find((x) => x.id === id);
    if (c && (c.unread || c.mentions)) update(id, markRead);
  };

  const showList = mode === "split" || !open;
  const showConvo = mode === "split" || !!open;
  return (
    <div ref={root} className={`lc lc-${mode}`}>
      {showList ? (
        <aside className="lc-list" aria-label="Chats">
          <header className="lc-list-head">
            <h2>Chats</h2>
            <button type="button" className="lc-icon" onClick={onNewChat ?? addCharacter} aria-label="New chat" data-tip="New chat">
              <Plus size={18} strokeWidth={2} />
            </button>
          </header>
          <label className="lc-search">
            <Search size={15} strokeWidth={2} aria-hidden="true" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search chats" />
          </label>
          <ul className="lc-rows">
            {list.map((c) => (
              <ChatRow key={c.id} chat={c} now={now} active={c.id === openId} onPick={() => pick(c.id)} />
            ))}
            {!list.length ? <li className="lc-empty">{q ? "No chats match that." : "No chats yet. Start one with New chat."}</li> : null}
          </ul>
        </aside>
      ) : null}
      {showConvo ? (
        open && open.contact.kind === "bridge" && renderBridge ? (
          renderBridge(open, () => setOpenId(null))
        ) : open ? (
          <Conversation
            key={open.id}
            chat={open}
            now={now}
            single={mode === "single"}
            initial={fresh === open.id ? { pop: "about" } : initial?.open === open.id ? initial : undefined}
            ask={ask}
            onBack={() => setOpenId(null)}
            onChange={(fn) => update(open.id, fn)}
            looks={looks}
            onLooks={onLooks}
          />
        ) : (
          <section className="lc-convo lc-convo-empty">
            <LensOrb size={40} />
            <p>Pick a chat, or start a new one.</p>
          </section>
        )
      ) : null}
    </div>
  );
};

const PreviewIcon: React.FC<{ icon?: "photo" | "video" | "audio" }> = ({ icon }) =>
  icon === "photo" ? <ImageIcon size={13} strokeWidth={2} aria-hidden="true" /> : icon === "video" ? <VideoIcon size={13} strokeWidth={2} aria-hidden="true" /> : icon === "audio" ? <AudioLines size={13} strokeWidth={2} aria-hidden="true" /> : null;

const ChatRow: React.FC<{ chat: Chat; now: number; active: boolean; onPick: () => void }> = ({ chat, now, active, onPick }) => {
  const p = previewOf(chat);
  const last = Math.max(chat.lastAt, chat.messages[chat.messages.length - 1]?.at ?? 0);
  const mention = chat.previewMention;
  return (
    <li>
      <button type="button" className={`lc-row${active ? " on" : ""}${chat.unread ? " unread" : ""}`} onClick={onPick} aria-current={active ? "true" : undefined}>
        <Avatar name={chat.contact.name} avatar={chat.contact.avatar} presence={chat.contact.presence} size={40} />
        <span className="lc-row-main">
          <span className="lc-row-top">
            <b>{chat.contact.name}</b>
            <time>{listTime(last, now)}</time>
          </span>
          <span className="lc-row-bot">
            <span className="lc-row-prev">
              {p.mine ? <ReceiptIcon r={p.receipt} size={12} /> : null}
              {p.sender ? <span className="lc-row-sender">{p.sender}:</span> : null}
              <PreviewIcon icon={p.icon} />
              {mention && p.text.includes(mention) ? (
                <span>
                  {p.text.split(mention)[0]}
                  <mark>{mention}</mark>
                  {p.text.split(mention).slice(1).join(mention)}
                </span>
              ) : (
                <span>{p.text}</span>
              )}
            </span>
            {chat.mentions ? <span className="lc-at" aria-label={`${chat.mentions} mentions`}>@</span> : null}
            {chat.unread ? <span className="lc-count" aria-label={`${chat.unread} unread`}>{badge(chat.unread)}</span> : null}
          </span>
        </span>
      </button>
    </li>
  );
};

// --- the conversation ------------------------------------------------------------------------

const Conversation: React.FC<{
  chat: Chat;
  now: number;
  single: boolean;
  initial?: LensChatProps["initial"];
  ask: AskFn;
  onBack: () => void;
  onChange: (fn: (c: Chat) => Chat) => void;
  looks?: ChatLooks;
  onLooks?: (next: ChatLooks) => void;
}> = ({ chat, now, single, initial, ask, onBack, onChange, looks, onLooks }) => {
  const [pop, setPop] = useState<ChatPop>(initial?.pop ?? null);
  const [target, setTarget] = useState<string | null>(initial?.target ?? null);
  const [draft, setDraft] = useState(initial?.draft ?? "");
  const [replyTo, setReplyTo] = useState<string | null>(initial?.replyTo ?? null);
  const [threadOf, setThreadOf] = useState<string | null>(initial?.thread ?? null);
  const [busy, setBusy] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ label: string; prev: Chat["contact"] } | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const c = chat.contact;
  const isAgent = c.kind === "agent" || c.kind === "pet";
  const group = c.kind === "group";
  const rows = useMemo(() => layoutThread(chat.messages, now), [chat.messages, now]);
  const byId = useMemo(() => new Map(chat.messages.map((m) => [m.id, m])), [chat.messages]);
  const lastLen = useRef(chat.messages.length);

  useEffect(() => {
    const el = log.current;
    if (!el) return;
    const grew = chat.messages.length > lastLen.current;
    lastLen.current = chat.messages.length;
    if (grew || el.scrollTop === 0) el.scrollTop = el.scrollHeight;
  }, [chat.messages.length]);

  const close = () => (setPop(null), setTarget(null));
  useEffect(() => {
    if (!pop) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [pop]);

  const replyFromAgent = async (base: Chat, askText: string) => {
    const at = Date.now();
    const id = `a${at}`;
    onChange((x) => ({ ...x, messages: [...x.messages, { id, from: c.id, text: "", at }] }));
    setBusy(`${c.name} is typing…`);
    try {
      const full = await ask(base, askText, (t) => onChange((x) => ({ ...x, messages: x.messages.map((m) => (m.id === id ? { ...m, text: readSelfChange(t).text } : m)) })));
      const { text, change } = readSelfChange(full);
      onChange((x) => {
        let next: Chat = { ...x, messages: x.messages.map((m) => (m.id === id ? { ...m, text } : m)) };
        if (change) {
          setUndo({ label: `${x.contact.name} changed ${change.avatar ? "their picture" : change.name ? "their name" : "their personality"}`, prev: x.contact });
          next = { ...next, contact: { ...x.contact, ...change } };
        }
        return next;
      });
    } catch (e) {
      onChange((x) => ({ ...x, messages: x.messages.map((m) => (m.id === id ? { ...m, text: `${c.name} couldn't answer. Check the AI you picked for them, or pick another.`, system: true } : m)) }));
    } finally {
      setBusy(null);
    }
  };

  const send = () => {
    const t = draft.trim();
    if (!t) return;
    const at = Date.now();
    const sent = sendText(chat, t, at, replyTo ?? undefined);
    const id = sent.messages[sent.messages.length - 1].id;
    const next = isAgent ? setReceipt(sent, id, "read", at) : sent;
    onChange((x) => ({ ...x, ...next, messages: [...x.messages, next.messages[next.messages.length - 1]] }));
    setDraft("");
    setReplyTo(null);
    if (isAgent) void replyFromAgent(next, `Reply to the last message as ${c.name}.`);
  };

  const magic = async (a: MagicAction) => {
    close();
    if (a === "ask") {
      if (isAgent) input.current?.focus();
      return;
    }
    setBusy(a === "suggest" ? "Writing a reply…" : "Summing up…");
    try {
      const out = await ask({ ...chat, contact: { ...c, name: "Lens", about: undefined } }, MAGIC_ASKS[a], () => {});
      if (a === "suggest") setDraft(out.trim());
      else onChange((x) => ({ ...x, messages: [...x.messages, { id: `s${Date.now()}`, from: "lens", text: `Lens: ${out.trim()}`, at: Date.now(), system: true }] }));
    } catch (e) {
      onChange((x) => ({ ...x, messages: [...x.messages, { id: `s${Date.now()}`, from: "lens", text: `Lens couldn't do that. Check the AI you picked in Lens Magic, then try again.`, at: Date.now(), system: true }] }));
    } finally {
      setBusy(null);
    }
  };

  const react = (id: string, emoji: string) => onChange((x) => ({ ...x, messages: x.messages.map((m) => (m.id === id ? toggleReaction(m, emoji) : m)) }));
  const tm = target ? byId.get(target) : undefined;
  const thread = threadOf ? byId.get(threadOf) : undefined;
  const presence = c.presence ? presenceLabel(c.presence) : group ? `${(chat.members?.length ?? 0) + 1} people` : "";

  const look = looks ? lookFor(looks, chat.id) : null;

  return (
    <>
    <section className={look ? "lc-convo lc-look" : "lc-convo"} {...(look ? lookAttrs(look) : {})} style={look ? lookStyle(look) : undefined} aria-label={`Chat with ${c.name}`}>
      <header className="lc-head">
        {single || thread ? (
          <button type="button" className="lc-icon" onClick={() => (thread ? setThreadOf(null) : onBack())} aria-label={thread ? "Back to the chat" : "Back to chats"}>
            <ArrowLeft size={18} strokeWidth={2} />
          </button>
        ) : null}
        <Avatar name={c.name} avatar={c.avatar} size={34} />
        <div className="lc-head-who">
          <b>{thread ? "Replies" : c.name}</b>
          <span>{busy ?? (thread ? c.name : presence)}</span>
        </div>
        <div className="lc-head-tools">
          {looks && onLooks ? (
            <button type="button" className={`lc-icon${pop === "look" ? " on" : ""}`} onClick={() => setPop(pop === "look" ? null : "look")} aria-label="Chat look" data-tip="Chat look">
              <Palette size={18} strokeWidth={1.9} />
            </button>
          ) : null}
          <button type="button" className={`lc-icon${pop === "about" ? " on" : ""}`} onClick={() => setPop(pop === "about" ? null : "about")} aria-label={`About ${c.name}`} data-tip={`About ${c.name}`}>
            <Info size={18} strokeWidth={1.9} />
          </button>
        </div>
      </header>

      <div ref={log} className="lc-log" role="log" aria-live="polite" onClick={() => pop && close()}>
        {(thread ? layoutThread([thread, ...(thread.thread ?? [])], now) : rows).map((r) =>
          r.kind === "day" ? (
            <div key={r.key} className="lc-day"><span>{r.label}</span></div>
          ) : (
            <MessageRow
              key={r.key}
              chat={chat}
              m={thread && r.msg.id === thread.id ? { ...r.msg, threadCount: 0 } : r.msg}
              mine={r.mine}
              first={r.first}
              last={r.last}
              group={group}
              quoted={r.msg.replyTo ? byId.get(r.msg.replyTo) : undefined}
              onReact={(e) => react(r.msg.id, e)}
              onThread={() => setThreadOf(r.msg.id)}
              onMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setTarget(r.msg.id);
                setPop("menu");
              }}
            />
          )
        )}
      </div>

      {undo ? (
        <div className="lc-undo" role="status">
          {undo.label}
          <button type="button" onClick={() => (onChange((x) => ({ ...x, contact: undo.prev })), setUndo(null))}>Undo</button>
          <button type="button" className="lc-x" onClick={() => setUndo(null)} aria-label="Dismiss">
            <X size={14} strokeWidth={2} />
          </button>
        </div>
      ) : null}

      <div className="lc-compose">
        {replyTo && byId.get(replyTo) ? (
          <div className="lc-replying">
            <div className="lc-quote">
              <b>{nameOf(chat, byId.get(replyTo)!.from)}</b>
              <span>{byId.get(replyTo)!.text ?? "Photo"}</span>
            </div>
            <button type="button" className="lc-x" onClick={() => setReplyTo(null)} aria-label="Don't reply to this">
              <X size={14} strokeWidth={2} />
            </button>
          </div>
        ) : null}
        <textarea
          ref={input}
          className="lc-input"
          rows={1}
          value={draft}
          placeholder="Message"
          aria-label={`Message ${c.name}`}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
        />
        <div className="lc-tools">
          <button type="button" className="lc-icon" aria-label="Add a photo or file" data-tip="Add a photo or file">
            <CirclePlus size={19} strokeWidth={1.9} />
          </button>
          <button type="button" className={`lc-icon${pop === "rec" ? " on" : ""}`} onClick={() => setPop(pop === "rec" ? null : "rec")} aria-label="Record a voice message" data-tip="Record a voice message">
            <Mic size={18} strokeWidth={1.9} />
          </button>
          <button type="button" className={`lc-icon${pop === "emoji" ? " on" : ""}`} onClick={() => setPop(pop === "emoji" ? null : "emoji")} aria-label="Emoji" data-tip="Emoji">
            <Smile size={18} strokeWidth={1.9} />
          </button>
          <button type="button" className={`lc-icon${pop === "stickers" ? " on" : ""}`} onClick={() => setPop(pop === "stickers" ? null : "stickers")} aria-label="Stickers" data-tip="Stickers">
            <Sticker size={18} strokeWidth={1.9} />
          </button>
          <button type="button" className={`lc-icon lc-orb-btn${pop === "magic" ? " on" : ""}`} onClick={() => setPop(pop === "magic" ? null : "magic")} aria-label="Lens" data-tip="Lens">
            <LensOrb size={18} />
          </button>
          <button type="button" className="lc-send" onClick={send} disabled={!draft.trim()} aria-label="Send">
            <SendHorizontal size={17} strokeWidth={2.1} />
          </button>
        </div>
        {pop === "emoji" ? <EmojiPicker onPick={(e) => setDraft((d) => d + e)} onClose={close} /> : null}
        {pop === "stickers" ? <StickerPicker onPick={(id) => (onChange((x) => ({ ...x, messages: [...x.messages, { id: `k${Date.now()}`, from: "me", text: `[sticker:${id}]`, at: Date.now(), receipt: "sent" }] })), close())} /> : null}
        {pop === "rec" ? (
          <Recorder
            seconds={initial?.recSeconds}
            onCancel={close}
            onDone={(_blob, secs) => {
              close();
              if (secs < 0.5) return;
              const peaks = Array.from({ length: 40 }, (_, i) => 0.3 + 0.7 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.45)));
              onChange((x) => ({ ...x, messages: [...x.messages, { id: `v${Date.now()}`, from: "me", at: Date.now(), receipt: "sent", audio: { seconds: secs, peaks } }] }));
            }}
          />
        ) : null}
        {pop === "magic" ? <MagicMenu askName={isAgent ? c.name : "Lens"} onPick={magic} disabled={!!busy} /> : null}
      </div>

      {pop === "menu" && tm ? (
        <div className="lc-menu" role="menu" aria-label="Message">
          <ReactBar onPick={(e) => (react(tm.id, e), close())} onMore={() => setPop("emoji")} />
          <div className="lc-pop lc-menu-list">
            <button type="button" role="menuitem" onClick={() => (setReplyTo(tm.id), close(), input.current?.focus())}>
              <Reply size={15} strokeWidth={2} /> Reply
            </button>
            {tm.text ? (
              <button type="button" role="menuitem" onClick={() => (void navigator.clipboard?.writeText(tm.text ?? ""), close())}>
                <Copy size={15} strokeWidth={2} /> Copy
              </button>
            ) : null}
            {tm.from === "me" ? (
              <button type="button" role="menuitem" onClick={() => setPop("info")}>
                <Info size={15} strokeWidth={2} /> Message info
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
      {pop === "info" && tm ? <MessageInfo m={tm} onClose={close} /> : null}
      {pop === "about" ? <AboutSheet chat={chat} onClose={close} onChange={(contact) => onChange((x) => ({ ...x, contact }))} /> : null}
    </section>
    {/* Outside the section, so the page keeps the window's own theme while the chat wears the look. */}
    {pop === "look" && looks && onLooks ? <ChatLookPanel looks={looks} onLooks={onLooks} chatId={chat.id} chatName={c.name} onClose={close} initial={initial?.lookMore ? { more: true } : undefined} /> : null}
    </>
  );
};

const MessageRow: React.FC<{
  chat: Chat;
  m: Message;
  mine: boolean;
  first: boolean;
  last: boolean;
  group: boolean;
  quoted?: Message;
  onReact: (e: string) => void;
  onThread: () => void;
  onMenu: (e: React.MouseEvent) => void;
}> = ({ chat, m, mine, first, last, group, quoted, onReact, onThread, onMenu }) => {
  const who = contactOf(chat, m.from);
  const sticker = m.text?.match(/^\[sticker:([a-z0-9-]+)\]$/)?.[1];
  const face = group && !mine && !m.system;
  return (
    <div className={`lc-line ${mine ? "mine" : "theirs"}${face ? " with-face" : ""}`}>
      {face ? <span className="lc-line-face">{first && who ? <Avatar name={who.name} avatar={who.avatar} size={28} /> : null}</span> : null}
      {sticker ? (
        <div className={`lc-msg ${mine ? "mine" : "theirs"} lc-sticker-msg`}>
          <Avatar name={sticker} avatar={{ kind: "pet", petId: sticker }} size={96} shape="square" />
        </div>
      ) : (
        <Bubble
          chat={chat}
          m={m}
          mine={mine}
          first={first}
          last={last}
          showName={group && !mine}
          senderName={who?.name}
          quoted={quoted}
          quotedName={quoted ? (quoted.from === "me" ? "You" : nameOf(chat, quoted.from)) : undefined}
          onReact={onReact}
          onOpenThread={onThread}
          onMenu={onMenu}
        />
      )}
    </div>
  );
};

/** Stickers are Lens's own pets, drawn crisp at any size. */
const StickerPicker: React.FC<{ onPick: (id: string) => void }> = ({ onPick }) => (
  <div className="lc-pop lc-stickers" role="dialog" aria-label="Stickers">
    <div className="lc-pop-title">Pets</div>
    <div className="lc-stickers-grid">
      {STARTER_PETS.map((p) => (
        <button key={p.id} type="button" onClick={() => onPick(p.id)} aria-label={`Send ${p.name}`}>
          <Avatar name={p.name} avatar={{ kind: "pet", petId: p.id }} size={56} shape="square" />
        </button>
      ))}
    </div>
  </div>
);
