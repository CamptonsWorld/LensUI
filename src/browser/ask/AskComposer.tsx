// The Lens chat composer in Lens Browser: chips for the open page and every `@` tab, the `@` and `/`
// lists, the queue, and the sheets for your skills and Notes for Lens. AgentPanel owns what a send
// does; this owns typing. Study plan: docs/plans/dia-parity.md.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, AtSign, BookText, FileText, Globe, Paperclip, History as HistoryIcon, NotebookPen, Pencil, Plus, Send, Square, Trash2, X } from "lucide-react";
import type { Tab } from "../api";
import { hostOf, tabLabel } from "../model";
import { addRef, FILE_ACCEPT, FILE_MAX, mentionQuery, readableFile, mentionRows, removeToken, slashQuery, tabRef, type MentionRef, type MentionRow } from "./mentions";
import { makeSkill, skillRows, type Skill } from "./skills";
import type { LensNote } from "./notes";
import type { Queued } from "./converse";
import "./ask.css";
import { ICON } from "../chatIcons";

type Picker = { kind: "at"; start: number; query: string } | { kind: "slash"; query: string };
type SlashRow = { kind: "skill"; skill: Skill } | { kind: "new" } | { kind: "notes" };

export interface ComposerSend {
  text: string;
  refs: MentionRef[];
  /** The open page goes with the ask: you added it (a starter like "Summarise this page"). A new
   *  ask starts with nothing attached (2026-12-08); @ adds the page or any tab in one click. */
  page: boolean;
}

export function AskComposer(p: {
  tabs: Tab[];
  activeTab?: Tab | null;
  skills: Skill[];
  notes: LensNote[];
  queue: Queued[];
  running: boolean;
  /** A page task is running: what's typed steers it instead of queueing. */
  steering: boolean;
  onSend(s: ComposerSend): void;
  onStop(): void;
  onSendNow(id: string): void;
  onUnqueue(id: string): void;
  onSaveSkill(skill: Skill, was?: string): void;
  onRemoveSkill(slash: string): void;
  onAddNote(text: string): void;
  onRemoveNote(id: string): void;
  /** Files read for an ask, so the chat page's Files list keeps them (this PC only). */
  onAttached?(files: { name: string; text: string }[]): void;
  /** A file picked from the Files list to go with the next ask (`seq` changes each pick). */
  attach?: { seq: number; name: string; text: string } | null;
  /** Words put in the chat box from a message's options (Edit, Ask about this); `seq` changes each time. */
  fill?: { seq: number; text: string } | null;
  /** Lens's chat box (the chat tab): chips, words and keys in one panel. */
  boxed?: boolean;
  /** Drawn with the keys, before Send (the chat tab's "This task can"). */
  extra?: React.ReactNode;
}) {
  const [input, setInput] = useState("");
  const [refs, setRefs] = useState<MentionRef[]>([]);
  // Nothing goes with an ask until you add it (2026-12-08, Campton: "don't start a chat with tab context").
  const [page, setPage] = useState(false);
  const [picker, setPicker] = useState<Picker | null>(null);
  const [index, setIndex] = useState(0);
  const [sheet, setSheet] = useState<null | "notes" | { was?: string; name: string; prompt: string }>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileNote, setFileNote] = useState("");
  const [deleted, setDeleted] = useState<LensNote | null>(null);

  /** Reads picked files as text in the frame (nothing is uploaded); other kinds get a plain line. */
  const attach = async (list: FileList | null) => {
    if (!list?.length) return;
    const skipped: string[] = [];
    const read: { name: string; text: string }[] = [];
    for (const f of Array.from(list).slice(0, 4)) {
      if (!readableFile(f.name, f.type)) {
        skipped.push(f.name);
        continue;
      }
      try {
        const text = (await f.text()).slice(0, FILE_MAX);
        setRefs((r) => addRef(r, { kind: "file", name: f.name.slice(0, 80), text }));
        read.push({ name: f.name.slice(0, 80), text });
      } catch {
        skipped.push(f.name);
      }
    }
    if (read.length) p.onAttached?.(read);
    setFileNote(skipped.length ? `Lens can read text and code files (.txt, .md, .csv, .json, .html, .py, .ts and more). Left out: ${skipped.join(", ")}.` : "");
    focus();
  };
  const lastAttach = useRef(0);
  useEffect(() => {
    const a = p.attach;
    if (!a || a.seq === lastAttach.current) return;
    lastAttach.current = a.seq;
    setRefs((r) => addRef(r, { kind: "file", name: a.name, text: a.text }));
    focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.attach]);

  const lastFill = useRef(0);
  useEffect(() => {
    const f = p.fill;
    if (!f || f.seq === lastFill.current) return;
    lastFill.current = f.seq;
    setInput(f.text);
    setPicker(null);
    focus();
    // The caret goes to the end, ready to keep typing.
    window.setTimeout(() => inputRef.current?.setSelectionRange(f.text.length, f.text.length), 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.fill]);

  const active = p.activeTab && /^https?:/i.test(p.activeTab.url) ? p.activeTab : null;
  const pageOn = page && !!active && !refs.some((r) => r.kind === "tab" && r.id === active.id);

  const atRows: MentionRow[] = useMemo(
    () => (picker?.kind === "at" ? mentionRows(p.tabs, picker.query, active && pageOn ? [...refs, tabRef(active)] : refs, active?.id) : []),
    [picker, p.tabs, refs, active, pageOn],
  );
  const slashRows: SlashRow[] = useMemo(() => {
    if (picker?.kind !== "slash") return [];
    const rows: SlashRow[] = skillRows(p.skills, picker.query).map((skill) => ({ kind: "skill", skill }));
    if (!picker.query || "new skill".startsWith(picker.query)) rows.push({ kind: "new" });
    if (!picker.query || "notes".startsWith(picker.query)) rows.push({ kind: "notes" });
    return rows;
  }, [picker, p.skills]);
  const rows = picker?.kind === "at" ? atRows : slashRows;
  useEffect(() => setIndex(0), [picker?.kind, picker?.query]);

  const readPicker = (text: string, caret: number) => {
    const at = mentionQuery(text, caret);
    if (at) return setPicker({ kind: "at", ...at });
    const sl = slashQuery(text, caret);
    setPicker(sl !== null ? { kind: "slash", query: sl } : null);
  };

  const focus = () => window.setTimeout(() => inputRef.current?.focus(), 0);

  const pickAt = (row: MentionRow) => {
    if (picker?.kind !== "at") return;
    const caret = inputRef.current?.selectionStart ?? input.length;
    const next = removeToken(input, picker.start, caret);
    setInput(next.text);
    setRefs((r) => addRef(r, row.kind === "tab" ? tabRef(row.tab) : { kind: "history", query: "" }));
    setPicker(null);
    focus();
  };

  const pickSlash = (row: SlashRow) => {
    setPicker(null);
    if (row.kind === "new") {
      setInput("");
      setSheet({ name: "", prompt: "" });
      return;
    }
    if (row.kind === "notes") {
      setInput("");
      setSheet("notes");
      return;
    }
    setInput(`/${row.skill.slash} `);
    focus();
  };

  const pick = (i: number) => {
    const row = rows[i];
    if (!row) return;
    if (picker?.kind === "at") pickAt(row as MentionRow);
    else pickSlash(row as SlashRow);
  };

  const send = () => {
    const text = input.trim();
    if (!text) return;
    p.onSend({ text, refs, page: pageOn });
    setInput("");
    if (!p.steering) {
      setRefs([]);
      setPage(false);
    }
    setPicker(null);
  };

  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (picker && rows.length) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setIndex((i) => (i + 1) % rows.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setIndex((i) => (i - 1 + rows.length) % rows.length);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        pick(index);
        return;
      }
    }
    if (e.key === "Escape" && picker) {
      e.preventDefault();
      e.stopPropagation();
      setPicker(null);
      return;
    }
    if (e.key === "Backspace" && !input && (e.currentTarget.selectionStart ?? 0) === 0) {
      if (refs.length) setRefs((r) => r.slice(0, -1));
      else if (pageOn) setPage(false);
    }
  };

  const openAt = () => {
    const next = input && !/\s$/.test(input) ? `${input} @` : `${input}@`;
    setInput(next);
    setPicker({ kind: "at", start: next.length - 1, query: "" });
    focus();
  };

  const editing = sheet && sheet !== "notes" ? sheet : null;
  const draftSkill = editing ? makeSkill(editing.name, editing.prompt) : null;

  const chipsEl = pageOn || refs.length ? (
        <div className="lb-ask-chips" aria-label="Going with this ask">
          {pageOn && active ? (
            <span className="lb-ask-chip">
              <TabMark tab={active} />
              <span className="lb-ask-chip-name">{tabLabel(active)}</span>
              <button type="button" data-weight="light" aria-label="Leave this page out" onClick={() => setPage(false)}><X size={ICON.xs} /></button>
            </span>
          ) : null}
          {refs.map((r) => (
            <span key={r.kind === "tab" ? r.id : r.kind === "file" ? `f:${r.name}` : "history"} className={`lb-ask-chip${r.kind === "tab" && r.asleep ? " is-asleep" : ""}`}>
              {r.kind === "tab" ? <span className="lb-ask-mark sm"><Globe size={ICON.xs} /></span> : r.kind === "file" ? <FileText size={ICON.xs} /> : <HistoryIcon size={ICON.xs} />}
              <span className="lb-ask-chip-name">{refName(r)}</span>
              {r.kind === "tab" && r.asleep ? <span className="lb-dim">Asleep</span> : null}
              <button type="button" data-weight="light" aria-label={`Leave ${refName(r)} out`} onClick={() => setRefs((x) => x.filter((y) => y !== r))}><X size={ICON.xs} /></button>
            </span>
          ))}
        </div>
      ) : null;

  return (
    <div className="lb-ask">
      {p.queue.length ? (
        <ul className="lb-ask-queue" aria-label="Waiting to send">
          {p.queue.map((q) => (
            <li key={q.id}>
              <span className="lb-ask-queue-text">{q.text}</span>
              <button data-weight="light" className="lb-chip" onClick={() => p.onSendNow(q.id)}><Send size={ICON.xs} /> Send now</button>
              <button data-weight="light" className="lb-icon-btn sm" aria-label="Don't send" onClick={() => p.onUnqueue(q.id)}><X size={ICON.xs} /></button>
            </li>
          ))}
        </ul>
      ) : null}

      {sheet === "notes" ? (
        <div className="lb-ask-sheet" role="dialog" aria-label="Notes for Lens">
          <div className="lb-ask-sheet-head">
            <b>Notes for Lens</b>
            <button data-weight="light" className="lb-icon-btn sm" aria-label="Close Notes for Lens" onClick={() => setSheet(null)}><X size={ICON.sm} /></button>
          </div>
          <p className="lb-dim">Lens keeps these in mind in every chat here. They stay on this PC and go only to the AI you picked.</p>
          {p.notes.length ? (
            <ul className="lb-ask-notes">
              {p.notes.map((n) => (
                <li key={n.id}>
                  <span>{n.text}</span>
                  <button data-weight="light" className="lb-icon-btn sm" aria-label={`Delete “${n.text}”`} onClick={() => { p.onRemoveNote(n.id); setDeleted(n); }}><Trash2 size={ICON.xs} /></button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="lb-dim">No notes yet. Try “I'm vegetarian” or “Prices in euros”.</p>
          )}
          {deleted ? (
            <p className="lb-ask-row lb-dim" role="status">
              Note deleted.
              <button data-weight="light" className="lb-chip" onClick={() => { p.onAddNote(deleted.text); setDeleted(null); }}>Undo</button>
            </p>
          ) : null}
          <form
            className="lb-ask-row"
            onSubmit={(e) => {
              e.preventDefault();
              if (noteDraft.trim()) p.onAddNote(noteDraft);
              setNoteDraft("");
            }}
          >
            <input value={noteDraft} maxLength={200} onChange={(e) => setNoteDraft(e.target.value)} placeholder="Add a note" aria-label="Add a note" />
            <button data-weight="medium" className="lb-chip" type="submit" disabled={!noteDraft.trim()}>Add</button>
          </form>
        </div>
      ) : null}

      {editing ? (
        <div className="lb-ask-sheet" role="dialog" aria-label={editing.was ? "Edit skill" : "New skill"}>
          <div className="lb-ask-sheet-head">
            <b>{editing.was ? "Edit skill" : "New skill"}</b>
            <button data-weight="light" className="lb-icon-btn sm" aria-label="Close skill" onClick={() => setSheet(null)}><X size={ICON.sm} /></button>
          </div>
          <label className="lb-ask-field">
            <span>Name</span>
            <input value={editing.name} maxLength={40} autoFocus onChange={(e) => setSheet({ ...editing, name: e.target.value })} placeholder="Weekly recap" />
          </label>
          <label className="lb-ask-field">
            <span>Ask</span>
            <textarea value={editing.prompt} maxLength={2000} rows={3} onChange={(e) => setSheet({ ...editing, prompt: e.target.value })} placeholder="Sum up these tabs as a note for my team." />
          </label>
          <div className="lb-ask-row">
            <span className="lb-dim lb-mono">{draftSkill ? `/${draftSkill.slash}` : ""}</span>
            {editing.was ? (
              <button data-weight="light" className="lb-chip" onClick={() => { p.onRemoveSkill(editing.was!); setSheet(null); }}><Trash2 size={ICON.xs} /> Delete</button>
            ) : null}
            <button data-weight="heavy" className="lb-chip" disabled={!draftSkill} onClick={() => { if (draftSkill) { p.onSaveSkill(draftSkill, editing.was); setSheet(null); setInput(`/${draftSkill.slash} `); focus(); } }}>Save</button>
          </div>
        </div>
      ) : null}

      {picker && rows.length ? (
        <ul className="lb-ask-list" role="listbox" aria-label={picker.kind === "at" ? "Add to this ask" : "Skills"}>
          {picker.kind === "at"
            ? atRows.map((r, i) => (
                <li key={r.kind === "tab" ? r.tab.id : "history"} role="option" data-weight="light" aria-selected={i === index} className={i === index ? "is-on" : ""} onMouseDown={(e) => { e.preventDefault(); pick(i); }} onMouseEnter={() => setIndex(i)}>
                  {r.kind === "tab" ? (
                    <>
                      <TabMark tab={r.tab} />
                      <span className="lb-ask-list-name">{tabLabel(r.tab)}</span>
                      <span className="lb-dim lb-ask-list-sub">{r.tab.id === active?.id ? "This page" : r.tab.life === "sleeping" ? "Asleep" : hostOf(r.tab.url)}</span>
                    </>
                  ) : (
                    <>
                      <span className="lb-ask-mark"><HistoryIcon size={ICON.sm} /></span>
                      <span className="lb-ask-list-name">History</span>
                      <span className="lb-dim lb-ask-list-sub">Pages you've visited</span>
                    </>
                  )}
                </li>
              ))
            : slashRows.map((r, i) => (
                <li key={r.kind === "skill" ? r.skill.slash : r.kind} role="option" data-weight="light" aria-selected={i === index} className={i === index ? "is-on" : ""} onMouseDown={(e) => { e.preventDefault(); pick(i); }} onMouseEnter={() => setIndex(i)}>
                  {r.kind === "skill" ? (
                    <>
                      <span className="lb-ask-mark"><BookText size={ICON.sm} /></span>
                      <span className="lb-ask-list-name">{r.skill.name}</span>
                      <span className="lb-dim lb-ask-list-sub">{r.skill.sub}</span>
                      {!r.skill.builtIn ? (
                        <button
                          data-weight="light"
                          className="lb-icon-btn sm"
                          aria-label={`Edit ${r.skill.name}`}
                          onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); setPicker(null); setInput(""); setSheet({ was: r.skill.slash, name: r.skill.name, prompt: r.skill.prompt }); }}
                        >
                          <Pencil size={ICON.xs} />
                        </button>
                      ) : null}
                    </>
                  ) : r.kind === "new" ? (
                    <>
                      <span className="lb-ask-mark"><Plus size={ICON.sm} /></span>
                      <span className="lb-ask-list-name">New skill</span>
                      <span className="lb-dim lb-ask-list-sub">Save an ask you use often</span>
                    </>
                  ) : (
                    <>
                      <span className="lb-ask-mark"><NotebookPen size={ICON.sm} /></span>
                      <span className="lb-ask-list-name">Notes for Lens</span>
                      <span className="lb-dim lb-ask-list-sub">{p.notes.length ? `${p.notes.length} note${p.notes.length === 1 ? "" : "s"}` : "Things Lens keeps in mind"}</span>
                    </>
                  )}
                </li>
              ))}
        </ul>
      ) : null}

      {p.boxed ? null : chipsEl}

      {fileNote ? <p className="lb-dim lb-ask-filenote" role="status">{fileNote}</p> : null}
      <form
        className={`lb-compose${p.boxed ? " is-box" : ""}`}
        onSubmit={(e) => {
          e.preventDefault();
          if (picker && rows.length) pick(index);
          else send();
        }}
      >
        <button data-weight="medium" type="button" className="lb-icon-btn" aria-label="Add tabs or history" onClick={openAt}><AtSign size={ICON.md} /></button>
        <button data-weight="medium" type="button" className="lb-icon-btn" aria-label="Attach a text or code file" onClick={() => fileRef.current?.click()}><Paperclip size={ICON.md} /></button>
        <input ref={fileRef} type="file" multiple hidden className="lb-ask-file" accept={FILE_ACCEPT} onChange={(e) => { void attach(e.target.files); e.target.value = ""; }} />
        {p.boxed ? chipsEl : null}
        <button data-weight="medium" type="button" className="lb-icon-btn" aria-label="Skills" onClick={() => { setInput("/"); setPicker({ kind: "slash", query: "" }); focus(); }}><BookText size={ICON.md} /></button>
        {p.extra}
        <input
          ref={inputRef}
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            readPicker(e.target.value, e.target.selectionStart ?? e.target.value.length);
          }}
          onKeyDown={onKey}
          onBlur={() => window.setTimeout(() => setPicker(null), 120)}
          placeholder={p.steering ? "Tell Lens what to change…" : p.running ? "Ask next. Lens answers after this one." : "Ask Lens anything, or type @ or /"}
          aria-label="Ask Lens"
          aria-autocomplete="list"
          aria-expanded={!!picker && rows.length > 0}
        />
        {p.running && !input.trim() ? (
          <button data-weight="heavy" type="button" className="lb-send" aria-label="Stop" onClick={p.onStop}><Square size={ICON.xs} /></button>
        ) : (
          <button data-weight="heavy" type="submit" className="lb-send" aria-label={p.steering ? "Send a change" : p.running ? "Queue" : "Send"} disabled={!input.trim()}><ArrowUp size={ICON.md} /></button>
        )}
      </form>
    </div>
  );
}

/** A tab's site as a small mark: its favicon when Lens has one, else the first letter. */
function TabMark({ tab }: { tab: Tab }) {
  const [broken, setBroken] = useState(false);
  if (tab.favicon && !broken) return <img className="lb-ask-mark sm" src={tab.favicon} alt="" onError={() => setBroken(true)} />;
  return <span className="lb-ask-mark sm"><Globe size={ICON.xs} /></span>;
}


const refName = (r: MentionRef) => (r.kind === "tab" ? r.title : r.kind === "file" ? r.name : "History");
