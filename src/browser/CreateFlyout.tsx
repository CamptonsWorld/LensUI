// The "+" at the foot of the left pane (docs/plans/browser-workspace.md): one place to make
// things (a tab, a doc, a task list, a site in Site studio, a folder, a space), ask Lens with the AI you already use, and
// get back to your recent docs. The key turns into a close key while the flyout is open.
import React, { useEffect, useRef, useState } from "react";
import { ArrowUp, CheckSquare, FileText, FolderPlus, LayoutTemplate, Layers, Plus, SquarePlus, X } from "lucide-react";
import { CREATE_ITEMS, docTitle, docWhen, taskCount, TALK_ROUTES, type CreateKind, type Doc, type TalkId } from "./workspace";

const ICON: Record<CreateKind, React.ReactNode> = {
  tab: <SquarePlus size={16} />,
  doc: <FileText size={16} />,
  tasks: <CheckSquare size={16} />,
  site: <LayoutTemplate size={16} />,
  folder: <FolderPlus size={16} />,
  space: <Layers size={16} />,
};

interface Props {
  docs: Doc[];
  /** Lens chat is on (Lens Magic and the browser's AI): the Lens route shows. */
  ai: boolean;
  onCreate(kind: CreateKind): void;
  onOpenDoc(id: string): void;
  onTalk(route: TalkId, ask: string): void;
  /** Tests and screenshots open it from the start. */
  initialOpen?: boolean;
}

export function CreateFlyout({ docs, ai, onCreate, onOpenDoc, onTalk, initialOpen }: Props) {
  const [open, setOpen] = useState(!!initialOpen);
  const [ask, setAsk] = useState("");
  const [route, setRoute] = useState<TalkId>("claude-app");
  const ref = useRef<HTMLDivElement>(null);
  const routes = TALK_ROUTES.filter((r) => ai || r.id !== "lens");

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("pointerdown", away, true);
    // First row takes focus, so arrows and Enter work straight away.
    window.requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>(".lb-make-item")?.focus());
    return () => window.removeEventListener("pointerdown", away, true);
  }, [open]);

  const pick = (fn: () => void) => {
    setOpen(false);
    fn();
  };
  const send = () => {
    const q = ask.trim();
    if (!q && route === "lens") return;
    pick(() => onTalk(route, q));
    setAsk("");
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      ref.current?.querySelector<HTMLElement>(".lb-make-key")?.focus();
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    if ((e.target as HTMLElement).tagName === "INPUT") return;
    const items = [...(ref.current?.querySelectorAll<HTMLElement>(".lb-make-item") ?? [])];
    const at = items.indexOf(document.activeElement as HTMLElement);
    const next = items[(at + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length];
    if (next) {
      e.preventDefault();
      next.focus();
    }
  };
  const recent = docs.slice(0, 4);

  return (
    <div ref={ref} className="lb-make" onKeyDown={onKey}>
      {open ? (
        <div className="lb-make-pop" role="menu" aria-label="New">
          {CREATE_ITEMS.map((it) => (
            <button key={it.kind} data-weight="medium" role="menuitem" className="lb-make-item" onClick={() => pick(() => onCreate(it.kind))}>
              {ICON[it.kind]}
              <span className="lb-make-label">{it.label}</span>
              {it.keys ? <span className="lb-make-keys">{it.keys}</span> : null}
            </button>
          ))}

          <div className="lb-make-rule" role="separator" />
          <div className="lb-make-talk" role="group" aria-label="Ask Lens">
            <div className="lb-make-ask">
              <input
                className="lb-input lb-make-input"
                value={ask}
                placeholder="Ask anything"
                aria-label="Ask anything"
                onChange={(e) => setAsk(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    send();
                  }
                }}
              />
              <button data-weight="heavy" className="lb-icon-btn sm lb-make-send" aria-label={`Ask with ${routes.find((r) => r.id === route)?.label}`} disabled={!ask.trim() && route === "lens"} onClick={send}>
                <ArrowUp size={14} />
              </button>
            </div>
            <div className="lb-make-routes" role="radiogroup" aria-label="Ask with">
              {routes.map((r) => (
                <button key={r.id} data-weight="light" role="radio" aria-checked={route === r.id} className={`lb-chip lb-make-route${route === r.id ? " is-on" : ""}`} data-tip={r.sub} onClick={() => setRoute(r.id)}>
                  {r.label}
                </button>
              ))}
            </div>
            <p className="lb-make-sub">{routes.find((r) => r.id === route)?.sub}</p>
          </div>

          {recent.length ? (
            <>
              <div className="lb-make-rule" role="separator" />
              <div className="lb-make-head">Docs</div>
              {recent.map((d) => {
                const t = taskCount(d);
                return (
                  <button key={d.id} data-weight="medium" role="menuitem" className="lb-make-item is-doc" onClick={() => pick(() => onOpenDoc(d.id))}>
                    {t.total && d.blocks.every((b) => b.kind === "todo") ? <CheckSquare size={15} /> : <FileText size={15} />}
                    <span className="lb-make-label">{docTitle(d)}</span>
                    <span className="lb-make-keys">{t.total ? `${t.done} of ${t.total}` : docWhen(d.at)}</span>
                  </button>
                );
              })}
            </>
          ) : null}
        </div>
      ) : null}
      <button
        data-weight="medium"
        className={`lb-icon-btn lb-foot-btn lb-make-key${open ? " is-on" : ""}`}
        aria-label={open ? "Close" : "New: tab, doc, task list, folder or space"}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        {open ? <X size={16} /> : <Plus size={17} />}
      </button>
    </div>
  );
}
