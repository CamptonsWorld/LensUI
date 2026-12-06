// A Lens doc in the middle of Lens Browser (docs/plans/browser-workspace.md). It looks like the
// documents people know: a slim toolbar tight to the frame, and a page centred on a canvas. Drag the
// page's edges to make it wider or narrower, zoom with the toolbar, and the headings show as an
// outline beside the page when there's room. Writing is blocks: Enter starts a new one, "/" picks a
// kind (or asks Claude or Lens), "@" mentions a doc, a tab or a date, Markdown at the start of a
// block turns it into that kind. Saved on this PC as you type.
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  AtSign, Check, CheckSquare, ChevronDown, Code2, Copy, List, ListOrdered, ListTree, Loader2, Minus, PenLine, Plus, Quote, Sparkles, SquareDashedBottom, StickyNote, Trash2, X,
} from "lucide-react";
import {
  block, blocksFromMarkdown, clampPage, docAsk, insertMention, joinUp, mentionAt, mentionMatches, outlineOf, PAGE, shortcutFor, slashMatches, splitAt, toMarkdown, zoomStep,
  type Block, type BlockKind, type Doc, type Mention,
} from "./workspace";

/** What "/" offers besides block kinds: AI in the page, Claude first. */
type AiPick = "claude" | "lens";

interface Props {
  doc: Doc;
  onChange(d: Doc): void;
  onClose(): void;
  onDelete(id: string): void;
  /** Other docs, open tabs and dates for "@". */
  mentions?: Mention[];
  /** Open what a mention points at (a doc or a tab). */
  onMention?(m: Mention): void;
  /** Ask Claude about the doc: Claude's own app opens with the ask typed. */
  onAskClaude?(prompt: string): void;
  /** Write with Lens: streams an answer; null when Lens Magic is off. */
  onWrite?: ((prompt: string, onText: (t: string) => void, signal: { stop: boolean }) => Promise<string>) | null;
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

const STYLES: { kind: BlockKind; label: string }[] = [
  { kind: "text", label: "Normal text" },
  { kind: "h1", label: "Heading 1" },
  { kind: "h2", label: "Heading 2" },
  { kind: "h3", label: "Heading 3" },
];

export function DocView({ doc, onChange, onClose, onDelete, mentions = [], onMention, onAskClaude, onWrite, flash }: Props) {
  const refs = useRef(new Map<string, HTMLTextAreaElement>());
  const want = useRef<{ id: string; caret: number } | null>(null);
  const [slash, setSlash] = useState<{ id: string; at: number } | null>(null);
  const [mention, setMention] = useState<{ id: string; start: number; q: string; at: number } | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [styleOpen, setStyleOpen] = useState(false);
  const [outline, setOutline] = useState(true);
  const [ai, setAi] = useState<{ pick: AiPick; under: string; ask: string } | null>(null);
  const [writing, setWriting] = useState<{ under: string; text: string } | null>(null);
  const stopRef = useRef({ stop: false });
  const [sure, setSure] = useState(false);
  useEffect(() => {
    if (!sure) return;
    const t = window.setTimeout(() => setSure(false), 4000);
    return () => window.clearTimeout(t);
  }, [sure]);
  const titleRef = useRef<HTMLInputElement>(null);
  // The outline sits beside the page only when the canvas has room for both.
  const canvasRef = useRef<HTMLDivElement>(null);
  const [canvasW, setCanvasW] = useState(0);
  useLayoutEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setCanvasW(el.clientWidth));
    ro.observe(el);
    setCanvasW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  const zoom = doc.zoom ?? 1;
  const pageW = doc.pageW ?? PAGE.width;
  // The page's width and zoom ride on CSS variables (the edges drag them live, then save).
  const pageRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    pageRef.current?.style.setProperty("--doc-w", `${pageW}px`);
    pageRef.current?.style.setProperty("--doc-z", String(zoom));
  }, [pageW, zoom]);

  const put = (blocks: Block[], f?: { id: string; caret: number }) => {
    if (f) want.current = f;
    onChange({ ...doc, blocks, at: Date.now() });
  };
  const setBlock = (id: string, patch: Partial<Block>) => put(doc.blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)));

  useEffect(() => {
    if (!doc.title && doc.blocks.length === 1 && !doc.blocks[0].text) titleRef.current?.focus();
  }, [doc.id]);

  useLayoutEffect(() => {
    const w = want.current;
    if (!w) return;
    want.current = null;
    const el = refs.current.get(w.id);
    if (!el) return;
    el.focus();
    el.setSelectionRange(w.caret, w.caret);
  });

  const current = doc.blocks.find((b) => b.id === focus) ?? null;

  const kindOf = (id: string | null, kind: BlockKind) => {
    setSlash(null);
    setStyleOpen(false);
    const b = doc.blocks.find((x) => x.id === id) ?? doc.blocks[doc.blocks.length - 1];
    if (!b) return;
    const text = b.text.startsWith("/") ? "" : b.text;
    if (kind === "divider") {
      const i = doc.blocks.indexOf(b);
      const after = block("text");
      const next = doc.blocks.slice();
      next.splice(i, 1, ...(text ? [{ ...b, text }] : []), { id: text ? `${b.id}-d` : b.id, kind: "divider", text: "" }, after);
      return put(next, { id: after.id, caret: 0 });
    }
    // The toolbar toggles: a list button on a list item turns it back into text.
    const to: BlockKind = b.kind === kind && kind !== "text" && !b.text.startsWith("/") ? "text" : kind;
    put(doc.blocks.map((x) => (x.id === b.id ? { id: x.id, kind: to, text, ...(to === "todo" ? { done: false } : {}) } : x)), { id: b.id, caret: text.length });
  };

  const startAi = (pick: AiPick, id: string) => {
    setSlash(null);
    const b = doc.blocks.find((x) => x.id === id);
    if (b?.text.startsWith("/")) setBlock(id, { text: "" });
    setAi({ pick, under: id, ask: "" });
  };

  const runAi = async () => {
    if (!ai) return;
    const prompt = docAsk(doc, ai.ask);
    if (ai.pick === "claude") {
      onAskClaude?.(prompt);
      setAi(null);
      return;
    }
    if (!onWrite) return;
    const under = ai.under;
    setAi(null);
    stopRef.current = { stop: false };
    setWriting({ under, text: "" });
    try {
      const text = await onWrite(`${ai.ask.trim() || "Continue this doc."} Answer in Markdown that can go straight into the doc.\n\n${toMarkdown(doc).slice(0, 12000)}`, (t) => setWriting({ under, text: t }), stopRef.current);
      const add = blocksFromMarkdown(text);
      if (add.length) {
        const i = doc.blocks.findIndex((b) => b.id === under);
        const next = doc.blocks.slice();
        const empty = next[i] && next[i].kind === "text" && !next[i].text;
        next.splice(empty ? i : i + 1, empty ? 1 : 0, ...add);
        put(next, { id: add[add.length - 1].id, caret: add[add.length - 1].text.length });
      } else flash?.("Lens didn't write anything. Check Lens Magic in Settings.");
    } catch {
      flash?.("Lens couldn't finish writing. Check Lens Magic in Settings.");
    } finally {
      setWriting(null);
    }
  };

  const onText = (b: Block, value: string, caret: number) => {
    if (b.kind !== "code") {
      const sc = shortcutFor(value);
      if (sc) {
        if (sc.kind === "divider") return kindOf(b.id, "divider");
        return put(doc.blocks.map((x) => (x.id === b.id ? { id: x.id, kind: sc.kind, text: sc.text, ...(sc.kind === "todo" ? { done: false } : {}) } : x)), { id: b.id, caret: sc.text.length });
      }
    }
    setSlash(value.startsWith("/") && !value.includes(" ") ? { id: b.id, at: 0 } : null);
    const m = mentionAt(value, caret);
    setMention(m ? { id: b.id, ...m, at: 0 } : null);
    setBlock(b.id, { text: value });
  };

  const pickMention = (b: Block, m: Mention) => {
    if (!mention) return;
    const r = insertMention(b.text, mention, m);
    setMention(null);
    put(doc.blocks.map((x) => (x.id === b.id ? { ...x, text: r.text } : x)), { id: b.id, caret: r.caret });
  };

  const onKey = (b: Block, e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    const slashList = slash?.id === b.id ? slashItems(b.text, !!onAskClaude, !!onWrite) : [];
    const atList = mention?.id === b.id ? mentionMatches(mention.q, mentions) : [];
    const list = slashList.length ? slashList : atList;
    const at = slashList.length ? slash!.at : mention?.at ?? 0;
    if (list.length) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const n = (at + (e.key === "ArrowDown" ? 1 : -1) + list.length) % list.length;
        return slashList.length ? setSlash({ id: b.id, at: n }) : setMention({ ...mention!, at: n });
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        if (slashList.length) {
          const it = slashList[Math.min(at, slashList.length - 1)];
          return it.ai ? startAi(it.ai, b.id) : kindOf(b.id, it.kind!);
        }
        return pickMention(b, atList[Math.min(at, atList.length - 1)]);
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setSlash(null);
        return setMention(null);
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
    if (e.key === "ArrowUp" && el.selectionStart === 0) {
      const prev = doc.blocks.slice(0, i).reverse().find((x) => x.kind !== "divider");
      e.preventDefault();
      if (prev) {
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
      .catch(() => flash?.("Couldn't copy. Select the text and press Ctrl+C."));
  };

  // The page's edges: drag either one and the page grows on both sides, like a ruler's margins.
  const edge = (side: -1 | 1) => (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    const x0 = e.clientX;
    const w0 = pageW;
    const page = el.closest<HTMLElement>(".lb-doc-page");
    let last = w0;
    const move = (ev: PointerEvent) => {
      last = clampPage(w0 + ((ev.clientX - x0) * 2 * side) / zoom);
      page?.style.setProperty("--doc-w", `${last}px`);
    };
    const up = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      if (last !== pageW) onChange({ ...doc, pageW: last });
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  };

  const heads = outlineOf(doc);
  let n = 0;
  const kindNow = current?.kind ?? "text";
  const tool = (kind: BlockKind, label: string, icon: React.ReactNode) => (
    <button data-weight="light" className={`lb-icon-btn sm lb-doc-tool${kindNow === kind ? " is-on" : ""}`} aria-label={label} aria-pressed={kindNow === kind} onMouseDown={(e) => e.preventDefault()} onClick={() => kindOf(focus, kind)}>
      {icon}
    </button>
  );

  return (
    <section className="lb-docview" aria-label={`Doc: ${doc.title || "Untitled"}`}>
      <header className="lb-doc-bar" role="toolbar" aria-label="Doc tools">
        <div className="lb-doc-style">
          <button data-weight="light" className="lb-doc-style-btn" aria-haspopup="listbox" aria-expanded={styleOpen} onMouseDown={(e) => e.preventDefault()} onClick={() => setStyleOpen((o) => !o)}>
            <span>{STYLES.find((s) => s.kind === kindNow)?.label ?? PLACEHOLDER[kindNow] ?? "Normal text"}</span>
            <ChevronDown size={13} />
          </button>
          {styleOpen ? (
            <div className="lb-doc-menu" role="listbox" aria-label="Text style">
              {STYLES.map((s) => (
                <button key={s.kind} data-weight="medium" role="option" aria-selected={kindNow === s.kind} className={`lb-doc-menu-item is-${s.kind}`} onMouseDown={(e) => e.preventDefault()} onClick={() => kindOf(focus, s.kind)}>
                  {s.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <span className="lb-doc-sep" aria-hidden />
        {tool("todo", "Task", <CheckSquare size={15} />)}
        {tool("bullet", "Bulleted list", <List size={15} />)}
        {tool("number", "Numbered list", <ListOrdered size={15} />)}
        {tool("quote", "Quote", <Quote size={15} />)}
        {tool("callout", "Callout", <StickyNote size={15} />)}
        {tool("code", "Code", <Code2 size={15} />)}
        {tool("divider", "Divider", <SquareDashedBottom size={15} />)}
        <span className="lb-doc-sep" aria-hidden />
        <button
          data-weight="light"
          className="lb-icon-btn sm lb-doc-tool"
          aria-label="Mention a doc, tab or date"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            const b = current ?? doc.blocks[doc.blocks.length - 1];
            const el = b && refs.current.get(b.id);
            if (!b || !el) return;
            const c = el.selectionStart ?? b.text.length;
            const pre = c > 0 && !/\s/.test(b.text[c - 1]) ? " @" : "@";
            const text = b.text.slice(0, c) + pre + b.text.slice(c);
            setMention({ id: b.id, start: c + pre.length - 1, q: "", at: 0 });
            put(doc.blocks.map((x) => (x.id === b.id ? { ...x, text } : x)), { id: b.id, caret: c + pre.length });
          }}
        >
          <AtSign size={15} />
        </button>
        {onAskClaude ? (
          <button data-weight="medium" className="lb-btn lb-btn-sm lb-doc-ai is-claude" onMouseDown={(e) => e.preventDefault()} onClick={() => startAi("claude", focus ?? doc.blocks[doc.blocks.length - 1].id)}>
            <Sparkles size={13} /> Ask Claude
          </button>
        ) : null}
        {onWrite ? (
          <button data-weight="light" className="lb-btn lb-btn-sm lb-doc-ai" onMouseDown={(e) => e.preventDefault()} onClick={() => startAi("lens", focus ?? doc.blocks[doc.blocks.length - 1].id)}>
            <PenLine size={13} /> Write with Lens
          </button>
        ) : null}
        <span className="lb-push" />
        <div className="lb-doc-zoom" role="group" aria-label="Zoom">
          <button data-weight="light" className="lb-icon-btn sm" aria-label="Zoom out" disabled={zoom <= 0.75} onClick={() => onChange({ ...doc, zoom: zoomStep(zoom, -1) })}><Minus size={13} /></button>
          <button data-weight="light" className="lb-doc-zoom-val" aria-label="Reset zoom to 100 %" onClick={() => onChange({ ...doc, zoom: 1 })}>{Math.round(zoom * 100)} %</button>
          <button data-weight="light" className="lb-icon-btn sm" aria-label="Zoom in" disabled={zoom >= 1.5} onClick={() => onChange({ ...doc, zoom: zoomStep(zoom, 1) })}><Plus size={13} /></button>
        </div>
        <button data-weight="light" className={`lb-icon-btn sm lb-doc-tool${outline ? " is-on" : ""}`} data-tip={canvasW < pageW * zoom + 2 * 228 ? "The outline shows when the page has room beside it" : undefined} aria-label={outline ? "Hide outline" : "Show outline"} aria-pressed={outline} onClick={() => setOutline((o) => !o)}><ListTree size={15} /></button>
        <button data-weight="light" className="lb-icon-btn sm lb-doc-tool" aria-label={copied ? "Copied" : "Copy as Markdown"} onClick={copy}>{copied ? <Check size={15} /> : <Copy size={15} />}</button>
        {sure ? (
          <button data-weight="medium" className="lb-btn lb-btn-sm lb-doc-sure" aria-label="Click again to delete this doc" onClick={() => onDelete(doc.id)}><Trash2 size={13} /> Delete?</button>
        ) : (
          <button data-weight="light" className="lb-icon-btn sm lb-doc-tool" aria-label="Delete doc" onClick={() => setSure(true)}><Trash2 size={15} /></button>
        )}
        <button data-weight="medium" className="lb-icon-btn sm lb-doc-tool" aria-label="Close doc" onClick={onClose}><X size={15} /></button>
      </header>

      <div className="lb-doc-canvas" ref={canvasRef}>
        {outline && heads.length && canvasW >= pageW * zoom + 2 * 228 ? (
          <nav className="lb-doc-outline" aria-label="Outline">
            <div className="lb-make-head">Outline</div>
            {heads.map((h) => (
              <button key={h.id} data-weight="light" className={`lb-doc-outline-item is-l${h.level}`} onClick={() => { const el = refs.current.get(h.id); el?.scrollIntoView({ block: "center", behavior: "smooth" }); el?.focus(); }}>
                {h.text}
              </button>
            ))}
          </nav>
        ) : null}
        <div className="lb-doc-page" ref={pageRef}>
          <div className="lb-doc-edge is-left" role="separator" aria-orientation="vertical" aria-label="Page width" aria-valuenow={pageW} aria-valuemin={PAGE.min} aria-valuemax={PAGE.max} tabIndex={0} onPointerDown={edge(-1)} onDoubleClick={() => onChange({ ...doc, pageW: PAGE.width })} onKeyDown={(e) => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); onChange({ ...doc, pageW: clampPage(pageW + (e.key === "ArrowLeft" ? 16 : -16)) }); } }} />
          <div className="lb-doc-edge is-right" role="separator" aria-orientation="vertical" aria-label="Page width" aria-valuenow={pageW} aria-valuemin={PAGE.min} aria-valuemax={PAGE.max} tabIndex={0} onPointerDown={edge(1)} onDoubleClick={() => onChange({ ...doc, pageW: PAGE.width })} onKeyDown={(e) => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); onChange({ ...doc, pageW: clampPage(pageW + (e.key === "ArrowRight" ? 16 : -16)) }); } }} />
          <div className="lb-doc-sheet">
            <input
              ref={titleRef}
              className="lb-doc-title"
              value={doc.title}
              placeholder="Untitled document"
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
                const after = (
                  <>
                    {ai?.under === b.id ? (
                      <div className={`lb-doc-askrow${ai.pick === "claude" ? " is-claude" : ""}`}>
                        <Sparkles size={14} />
                        <input
                          autoFocus
                          className="lb-doc-askin"
                          value={ai.ask}
                          placeholder={ai.pick === "claude" ? "Ask Claude about this doc" : "Tell Lens what to write"}
                          aria-label={ai.pick === "claude" ? "Ask Claude about this doc" : "Tell Lens what to write"}
                          onChange={(e) => setAi({ ...ai, ask: e.target.value })}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") { e.preventDefault(); void runAi(); }
                            if (e.key === "Escape") { e.preventDefault(); setAi(null); refs.current.get(b.id)?.focus(); }
                          }}
                        />
                        <span className="lb-make-keys">{ai.pick === "claude" ? "Opens the Claude app" : "Enter"}</span>
                      </div>
                    ) : null}
                    {writing?.under === b.id ? (
                      <div className="lb-doc-writing" aria-live="polite">
                        <div className="lb-doc-writing-head"><Loader2 size={13} className="lb-spin" /> Lens is writing <button data-weight="light" className="lb-chip" onClick={() => (stopRef.current.stop = true)}>Stop</button></div>
                        <div className="lb-doc-writing-text">{writing.text || " "}</div>
                      </div>
                    ) : null}
                  </>
                );
                if (b.kind === "divider") return <React.Fragment key={b.id}><hr className="lb-doc-rule" />{after}</React.Fragment>;
                const slashList = slash?.id === b.id ? slashItems(b.text, !!onAskClaude, !!onWrite) : [];
                const atList = mention?.id === b.id && !slashList.length ? mentionMatches(mention.q, mentions) : [];
                const only = doc.blocks.length === 1 && idx === 0;
                return (
                  <React.Fragment key={b.id}>
                    <div className={`lb-doc-block is-${b.kind}${b.done ? " is-done" : ""}`} data-n={b.kind === "number" ? `${n}.` : undefined}>
                      {b.kind === "todo" ? (
                        <button data-weight="light" className={`lb-doc-check${b.done ? " is-on" : ""}`} role="checkbox" aria-checked={!!b.done} aria-label={b.done ? "Mark not done" : "Mark done"} onClick={() => setBlock(b.id, { done: !b.done })}>
                          {b.done ? <Check size={12} strokeWidth={3} /> : null}
                        </button>
                      ) : null}
                      <AutoText
                        el={(el) => (el ? refs.current.set(b.id, el) : refs.current.delete(b.id))}
                        value={b.text}
                        placeholder={only ? "Write, type / for blocks and AI, or @ to mention" : PLACEHOLDER[b.kind] ?? ""}
                        label={b.kind === "text" ? "Text" : PLACEHOLDER[b.kind] ?? "Text"}
                        mono={b.kind === "code"}
                        onFocus={() => setFocus(b.id)}
                        onChange={(v, c) => onText(b, v, c)}
                        onKeyDown={(e) => onKey(b, e)}
                        onBlur={() => window.setTimeout(() => { setSlash((s) => (s?.id === b.id ? null : s)); setMention((m) => (m?.id === b.id ? null : m)); }, 150)}
                      />
                      {slashList.length ? (
                        <div className="lb-doc-slash" role="listbox" aria-label="Turn into">
                          {slashList.map((m, i) => (
                            <button key={m.key} data-weight="medium" role="option" aria-selected={i === slash!.at} className={`lb-doc-slash-item${i === slash!.at ? " is-on" : ""}${m.ai ? " is-ai" : ""}`} onMouseDown={(e) => e.preventDefault()} onClick={() => (m.ai ? startAi(m.ai, b.id) : kindOf(b.id, m.kind!))}>
                              <span>{m.label}</span>
                              <span className="lb-make-keys">{m.hint}</span>
                            </button>
                          ))}
                        </div>
                      ) : null}
                      {atList.length ? (
                        <div className="lb-doc-slash" role="listbox" aria-label="Mention">
                          {atList.map((m, i) => (
                            <button key={m.id} data-weight="medium" role="option" aria-selected={i === mention!.at} className={`lb-doc-slash-item${i === mention!.at ? " is-on" : ""}`} onMouseDown={(e) => e.preventDefault()} onClick={() => pickMention(b, m)}>
                              <span className="lb-make-label">{m.label}</span>
                              <span className="lb-make-keys">{m.kind === "doc" ? "Doc" : m.kind === "tab" ? "Tab" : "Date"}</span>
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                    {after}
                  </React.Fragment>
                );
              })}
            </div>
            <MentionLinks doc={doc} mentions={mentions} onMention={onMention} />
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
      </div>
    </section>
  );
}

interface SlashRow {
  key: string;
  label: string;
  hint: string;
  kind?: BlockKind;
  ai?: AiPick;
}

/** "/" rows: AI first (Claude first), then block kinds. */
function slashItems(text: string, claude: boolean, lens: boolean): SlashRow[] {
  const q = text.replace(/^\//, "").trim().toLowerCase();
  const ai: SlashRow[] = [
    ...(claude ? [{ key: "ai-claude", label: "Ask Claude", hint: "Claude app", ai: "claude" as const }] : []),
    ...(lens ? [{ key: "ai-lens", label: "Write with Lens", hint: "AI", ai: "lens" as const }] : []),
  ].filter((r) => !q || r.label.toLowerCase().includes(q) || "ai ask write claude lens".includes(q));
  return [...ai, ...slashMatches(text).map((m) => ({ key: m.kind, label: m.label, hint: m.hint, kind: m.kind }))];
}

/** Mentions in the doc that point somewhere, as chips under the page's text: click to open. */
function MentionLinks({ doc, mentions, onMention }: { doc: Doc; mentions: Mention[]; onMention?(m: Mention): void }) {
  if (!onMention) return null;
  const all = doc.blocks.map((b) => b.text).join("\n");
  const found = mentions.filter((m) => m.kind !== "date" && all.includes(m.insert));
  if (!found.length) return null;
  return (
    <div className="lb-doc-links" aria-label="Mentioned">
      {found.map((m) => (
        <button key={m.id} data-weight="light" className="lb-chip lb-doc-link" onClick={() => onMention(m)}>
          {m.insert}
        </button>
      ))}
    </div>
  );
}

function AutoText(p: {
  el(el: HTMLTextAreaElement | null): void;
  value: string;
  placeholder: string;
  label: string;
  mono?: boolean;
  onFocus(): void;
  onChange(v: string, caret: number): void;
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
      onFocus={p.onFocus}
      onChange={(e) => p.onChange(e.target.value, e.target.selectionStart)}
      onKeyDown={p.onKeyDown}
      onBlur={p.onBlur}
    />
  );
}
