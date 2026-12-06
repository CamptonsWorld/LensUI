// A Lens doc in the middle of Lens Browser, where the page goes (docs/plans/browser-workspace.md).
// Writing is blocks: Enter starts a new one, "/" picks a kind, Markdown at the start of a block
// ("# ", "- ", "[] ", "> ") turns it into that kind, Backspace at the start undoes a kind. Saved on
// this PC as you type.
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, Copy, MoveHorizontal, Sparkles, Trash2, X } from "lucide-react";
import { block, joinUp, shortcutFor, slashMatches, splitAt, toMarkdown, type Block, type BlockKind, type Doc } from "./workspace";

interface Props {
  doc: Doc;
  onChange(d: Doc): void;
  onClose(): void;
  onDelete(id: string): void;
  /** Ask Lens about this doc (shown while Lens chat is on). */
  onAsk?(markdown: string): void;
  flash?(msg: string): void;
}

const PLACEHOLDER: Partial<Record<BlockKind, string>> = {
  h1: "Heading 1",
  h2: "Heading 2",
  h3: "Heading 3",
  todo: "Task",
  bullet: "List",
  number: "List",
  quote: "Quote",
  callout: "Note",
  code: "Code",
};

export function DocView({ doc, onChange, onClose, onDelete, onAsk, flash }: Props) {
  const refs = useRef(new Map<string, HTMLTextAreaElement>());
  const want = useRef<{ id: string; caret: number } | null>(null);
  const [slash, setSlash] = useState<{ id: string; at: number } | null>(null);
  const [copied, setCopied] = useState(false);
  // Delete asks for a second click within 4 s (the trash key reads "Delete?" until then).
  const [sure, setSure] = useState(false);
  useEffect(() => {
    if (!sure) return;
    const t = window.setTimeout(() => setSure(false), 4000);
    return () => window.clearTimeout(t);
  }, [sure]);
  const titleRef = useRef<HTMLInputElement>(null);

  const put = (blocks: Block[], focus?: { id: string; caret: number }) => {
    if (focus) want.current = focus;
    onChange({ ...doc, blocks, at: Date.now() });
  };
  const setBlock = (id: string, patch: Partial<Block>) => put(doc.blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)));

  // A new doc starts in its title.
  useEffect(() => {
    if (!doc.title && doc.blocks.length === 1 && !doc.blocks[0].text) titleRef.current?.focus();
  }, [doc.id]);

  // Move the caret where the last edit asked, after React has drawn the blocks.
  useLayoutEffect(() => {
    const w = want.current;
    if (!w) return;
    want.current = null;
    const el = refs.current.get(w.id);
    if (!el) return;
    el.focus();
    el.setSelectionRange(w.caret, w.caret);
  });

  const kindOf = (id: string, kind: BlockKind) => {
    setSlash(null);
    const b = doc.blocks.find((x) => x.id === id);
    if (!b) return;
    const text = b.text.startsWith("/") ? "" : b.text;
    if (kind === "divider") {
      const i = doc.blocks.indexOf(b);
      const after = block("text");
      const next = doc.blocks.slice();
      next.splice(i, 1, { id: b.id, kind: "divider", text: "" }, after);
      return put(next, { id: after.id, caret: 0 });
    }
    put(doc.blocks.map((x) => (x.id === id ? { id: x.id, kind, text, ...(kind === "todo" ? { done: false } : {}) } : x)), { id, caret: text.length });
  };

  const onText = (b: Block, value: string) => {
    if (b.kind !== "code") {
      const sc = shortcutFor(value);
      if (sc) {
        if (sc.kind === "divider") return kindOf(b.id, "divider");
        return put(doc.blocks.map((x) => (x.id === b.id ? { id: x.id, kind: sc.kind, text: sc.text, ...(sc.kind === "todo" ? { done: false } : {}) } : x)), { id: b.id, caret: sc.text.length });
      }
    }
    setSlash(value.startsWith("/") && !value.includes(" ") ? { id: b.id, at: 0 } : null);
    setBlock(b.id, { text: value });
  };

  const onKey = (b: Block, e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    const matches = slash?.id === b.id ? slashMatches(b.text) : [];
    if (matches.length) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const d = e.key === "ArrowDown" ? 1 : -1;
        return setSlash({ id: b.id, at: (slash!.at + d + matches.length) % matches.length });
      }
      if (e.key === "Enter") {
        e.preventDefault();
        return kindOf(b.id, matches[Math.min(slash!.at, matches.length - 1)].kind);
      }
      if (e.key === "Escape") {
        e.preventDefault();
        return setSlash(null);
      }
    }
    if (e.key === "Enter" && !e.shiftKey && b.kind !== "code") {
      e.preventDefault();
      const r = splitAt(doc.blocks, b.id, el.selectionStart);
      return put(r.blocks, { id: r.focus, caret: r.caret });
    }
    if (e.key === "Backspace" && el.selectionStart === 0 && el.selectionEnd === 0) {
      const r = joinUp(doc.blocks, b.id);
      if (r) {
        e.preventDefault();
        return put(r.blocks, { id: r.focus, caret: r.caret });
      }
      if (doc.blocks.length === 1) {
        e.preventDefault();
        titleRef.current?.focus();
      }
    }
    const i = doc.blocks.indexOf(b);
    if (e.key === "ArrowUp" && el.selectionStart === 0 && i > 0) {
      const prev = doc.blocks.slice(0, i).reverse().find((x) => x.kind !== "divider");
      if (prev) {
        e.preventDefault();
        want.current = { id: prev.id, caret: prev.text.length };
        refs.current.get(prev.id)?.focus();
      } else titleRef.current?.focus();
    }
    if (e.key === "ArrowDown" && el.selectionEnd === el.value.length) {
      const nxt = doc.blocks.slice(i + 1).find((x) => x.kind !== "divider");
      if (nxt) {
        e.preventDefault();
        refs.current.get(nxt.id)?.focus();
        refs.current.get(nxt.id)?.setSelectionRange(0, 0);
      }
    }
  };

  const copy = () => {
    void navigator.clipboard
      ?.writeText(toMarkdown(doc))
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1400);
      })
      .catch(() => flash?.("Couldn't copy. Select the text and press Ctrl C."));
  };

  let n = 0;
  return (
    <section className={`lb-docview${doc.wide ? " is-wide" : ""}`} aria-label={`Doc: ${doc.title || "Untitled"}`}>
      <header className="lb-docview-head">
        <span className="lb-docview-saved lb-dim">Saved on this PC</span>
        <span className="lb-push" />
        {onAsk ? (
          <button data-weight="medium" className="lb-icon-btn sm" aria-label="Ask Lens about this doc" onClick={() => onAsk(toMarkdown(doc))}><Sparkles size={14} /></button>
        ) : null}
        <button data-weight="medium" className="lb-icon-btn sm" aria-label={copied ? "Copied" : "Copy as Markdown"} onClick={copy}>{copied ? <Check size={14} /> : <Copy size={14} />}</button>
        <button data-weight="medium" className={`lb-icon-btn sm${doc.wide ? " is-on" : ""}`} aria-label={doc.wide ? "Reading width" : "Full width"} data-tip={doc.wide ? "Back to a reading column" : "Fill the page width"} aria-pressed={!!doc.wide} onClick={() => onChange({ ...doc, wide: !doc.wide })}><MoveHorizontal size={14} /></button>
        {sure ? (
          <button data-weight="medium" className="lb-btn lb-btn-sm lb-doc-sure" aria-label="Click again to delete this doc" onClick={() => onDelete(doc.id)}><Trash2 size={13} /> Delete?</button>
        ) : (
          <button data-weight="medium" className="lb-icon-btn sm" aria-label="Delete doc" onClick={() => setSure(true)}><Trash2 size={14} /></button>
        )}
        <button data-weight="medium" className="lb-icon-btn sm" aria-label="Close doc" onClick={onClose}><X size={14} /></button>
      </header>
      <div className="lb-docview-scroll">
        <div className="lb-docview-col">
          <input
            ref={titleRef}
            className="lb-doc-title"
            value={doc.title}
            placeholder="Untitled"
            aria-label="Title"
            onChange={(e) => onChange({ ...doc, title: e.target.value, at: Date.now() })}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === "ArrowDown") {
                e.preventDefault();
                const first = doc.blocks.find((b) => b.kind !== "divider");
                if (first) refs.current.get(first.id)?.focus();
              }
            }}
          />
          <div className="lb-doc-blocks">
            {doc.blocks.map((b, idx) => {
              n = b.kind === "number" ? n + 1 : 0;
              if (b.kind === "divider") return <hr key={b.id} className="lb-doc-rule" />;
              const matches = slash?.id === b.id ? slashMatches(b.text) : [];
              const only = doc.blocks.length === 1 && idx === 0;
              return (
                <div key={b.id} className={`lb-doc-block is-${b.kind}${b.done ? " is-done" : ""}`} data-n={b.kind === "number" ? `${n}.` : undefined}>
                  {b.kind === "todo" ? (
                    <button data-weight="light" className={`lb-doc-check${b.done ? " is-on" : ""}`} role="checkbox" aria-checked={!!b.done} aria-label={b.done ? "Mark not done" : "Mark done"} onClick={() => setBlock(b.id, { done: !b.done })}>
                      {b.done ? <Check size={12} strokeWidth={3} /> : null}
                    </button>
                  ) : null}
                  <AutoText
                    el={(el) => (el ? refs.current.set(b.id, el) : refs.current.delete(b.id))}
                    value={b.text}
                    placeholder={only ? "Write, or type / for blocks" : PLACEHOLDER[b.kind] ?? ""}
                    label={b.kind === "text" ? "Text" : PLACEHOLDER[b.kind] ?? "Text"}
                    mono={b.kind === "code"}
                    onChange={(v) => onText(b, v)}
                    onKeyDown={(e) => onKey(b, e)}
                    onBlur={() => slash?.id === b.id && window.setTimeout(() => setSlash(null), 120)}
                  />
                  {matches.length ? (
                    <div className="lb-doc-slash" role="listbox" aria-label="Turn into">
                      {matches.map((m, i) => (
                        <button key={m.kind} data-weight="medium" role="option" aria-selected={i === slash!.at} className={`lb-doc-slash-item${i === slash!.at ? " is-on" : ""}`} onMouseDown={(e) => e.preventDefault()} onClick={() => kindOf(b.id, m.kind)}>
                          <span>{m.label}</span>
                          <span className="lb-make-keys">{m.hint}</span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
          <button
            data-weight="light"
            className="lb-doc-tail"
            aria-label="Add a block"
            onClick={() => {
              const last = doc.blocks[doc.blocks.length - 1];
              if (last && last.kind === "text" && !last.text) return refs.current.get(last.id)?.focus();
              const nb = block("text");
              put([...doc.blocks, nb], { id: nb.id, caret: 0 });
            }}
          />
        </div>
      </div>
    </section>
  );
}

/** A textarea that grows with its text, so a block reads like a line of a page. */
function AutoText(p: {
  el(el: HTMLTextAreaElement | null): void;
  value: string;
  placeholder: string;
  label: string;
  mono?: boolean;
  onChange(v: string): void;
  onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>): void;
  onBlur(): void;
}) {
  const ref = useRef<HTMLTextAreaElement | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${el.scrollHeight}px`;
  }, [p.value]);
  return (
    <textarea
      ref={(el) => {
        ref.current = el;
        p.el(el);
      }}
      rows={1}
      className={`lb-doc-text${p.mono ? " lb-mono" : ""}`}
      value={p.value}
      placeholder={p.placeholder}
      aria-label={p.label}
      spellCheck
      onChange={(e) => p.onChange(e.target.value)}
      onKeyDown={p.onKeyDown}
      onBlur={p.onBlur}
    />
  );
}
