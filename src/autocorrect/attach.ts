/**
 * Autocorrect in the page: watches typing in text boxes and applies src/autocorrect/engine.ts when a
 * word ends. Used by every Lens window (src/main.tsx) and, built into one script, by Lens Browser
 * tabs (tools/autocorrect/build-page.mjs). No React, no Lens imports beyond the engine.
 *
 * Replacements go through execCommand("insertText"), so the box's own undo, React's onChange and
 * rich editors all see a normal edit. Ctrl+Z or Backspace right after a correction puts back what
 * was typed; doing that twice for the same word stops that correction (like Word).
 */
import { correct, smartQuote, isTrigger, learnFromUndo, type AutocorrectOptions, type Fix } from "./engine";

export interface AttachOptions extends AutocorrectOptions {
  singleLine: boolean;
}

type Box = HTMLInputElement | HTMLTextAreaElement | HTMLElement;

const TEXT_INPUT = /^(text|)$/;
// Code editors and rich apps that correct on their own.
const SKIP_CLASS = /\b(CodeMirror|cm-content|monaco|ace_|kix-|docs-texteventtarget|ql-code)/;

/** Whether Lens should correct typing in this element. */
export function eligible(el: Element | null, singleLine: boolean): el is Box {
  if (!el || !(el instanceof HTMLElement)) return false;
  if (el.closest("[data-autocorrect='off'],[autocorrect='off'],[translate='no'] code,pre,code")) return false;
  if (el.getAttribute("spellcheck") === "false" && !el.closest("[data-autocorrect='on']")) return false;
  if (SKIP_CLASS.test(el.className || "") || SKIP_CLASS.test(el.parentElement?.className || "")) return false;
  if (el instanceof HTMLTextAreaElement) return !el.readOnly;
  if (el instanceof HTMLInputElement) {
    if (!singleLine || el.readOnly || !TEXT_INPUT.test(el.type)) return false;
    // Search boxes, addresses and command lines are typed to a machine, not a reader.
    const hint = `${el.name} ${el.id} ${el.placeholder} ${el.getAttribute("aria-label") ?? ""} ${el.getAttribute("role") ?? ""} ${el.getAttribute("inputmode") ?? ""} ${el.autocomplete}`.toLowerCase();
    if (/search|url|address|command|query|filter|find|combobox|email|user|login|password|key|token|path|code|otp/.test(hint)) return false;
    return true;
  }
  return el.isContentEditable;
}

interface Last {
  el: Box;
  fix: Fix;
  trigger: string;
  /** Text the correction left right before the caret (fix.to + trigger). */
  tail: string;
}

/**
 * Starts autocorrect on `doc`. `get` returns the current options (read on every keystroke, so a
 * settings change applies at once). `onKeep` saves a word the person undid twice. Returns a stop function.
 */
export function attachAutocorrect(get: () => AttachOptions | null, onKeep?: (keep: string[]) => void, doc: Document = document): () => void {
  let last: Last | null = null;
  const undoCounts = new Map<string, number>();

  const textBefore = (el: Box): string | null => {
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      if (el.selectionStart === null || el.selectionStart !== el.selectionEnd) return null;
      return el.value.slice(0, el.selectionStart);
    }
    const sel = doc.getSelection();
    if (!sel || !sel.isCollapsed || !sel.anchorNode || sel.anchorNode.nodeType !== Node.TEXT_NODE) return null;
    return (sel.anchorNode as Text).data.slice(0, sel.anchorOffset).replace(/ /g, " ");
  };

  /** Selects the `n` characters before the caret, so insertText replaces them. */
  const selectBack = (el: Box, n: number): boolean => {
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      const end = el.selectionStart ?? 0;
      if (end < n) return false;
      el.setSelectionRange(end - n, end);
      return true;
    }
    const sel = doc.getSelection();
    if (!sel || !sel.anchorNode || sel.anchorNode.nodeType !== Node.TEXT_NODE || sel.anchorOffset < n) return false;
    const range = doc.createRange();
    range.setStart(sel.anchorNode, sel.anchorOffset - n);
    range.setEnd(sel.anchorNode, sel.anchorOffset);
    sel.removeAllRanges();
    sel.addRange(range);
    return true;
  };

  const insert = (text: string) => doc.execCommand("insertText", false, text);

  const onBeforeInput = (e: Event) => {
    const ev = e as InputEvent;
    if (ev.inputType !== "insertText" && ev.inputType !== "insertLineBreak" && ev.inputType !== "insertParagraph") return;
    if (ev.isComposing) return;
    const opts = get();
    if (!opts?.on) return;
    const el = ev.target as Element;
    if (!eligible(el, opts.singleLine)) return;
    const data = ev.inputType === "insertText" ? ev.data ?? "" : "\n";
    if (data.length !== 1) return;
    const before = textBefore(el);
    if (before === null) return;
    // One-line boxes don't get a capital forced on their first word (a name, a title).
    const o = el instanceof HTMLInputElement ? { ...opts, sentenceCaps: opts.sentenceCaps && /[.!?]\s/.test(before) } : opts;
    if (data === '"' || data === "'") {
      const q = smartQuote(before, data, o);
      if (q && q !== data) {
        e.preventDefault();
        insert(q);
        last = null;
      }
      return;
    }
    if (!isTrigger(data)) {
      last = null;
      return;
    }
    const fix = correct(before, data, o);
    if (!fix) {
      last = null;
      return;
    }
    // A line break in a contenteditable is a block change; correct the word, then let it through.
    if (data === "\n") {
      if (!selectBack(el, fix.from)) return;
      insert(fix.to);
      last = null;
      return;
    }
    e.preventDefault();
    if (!selectBack(el, fix.from)) return;
    insert(fix.to + data);
    last = { el, fix, trigger: data, tail: fix.to + data };
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!last) return;
    const undoKey = (e.key === "z" || e.key === "Z") && (e.ctrlKey || e.metaKey) && !e.shiftKey;
    const back = e.key === "Backspace" && !e.ctrlKey && !e.altKey && !e.metaKey;
    if (!undoKey && !back) {
      if (!["Shift", "Control", "Alt", "Meta", "CapsLock"].includes(e.key)) last = null;
      return;
    }
    const { el, fix, trigger, tail } = last;
    last = null;
    if (e.target !== el) return;
    const before = textBefore(el);
    if (before === null || !before.endsWith(tail)) return;
    e.preventDefault();
    if (!selectBack(el, tail.length)) return;
    // Ctrl+Z gives back exactly what was typed; Backspace also takes the space away.
    insert(undoKey ? fix.undo + trigger : fix.undo);
    const opts = get();
    if (opts && onKeep) {
      const keep = learnFromUndo(fix, undoCounts, opts.keep);
      if (keep !== opts.keep) onKeep(keep);
    }
  };

  const onPointer = () => {
    last = null;
  };

  doc.addEventListener("beforeinput", onBeforeInput, true);
  doc.addEventListener("keydown", onKeyDown, true);
  doc.addEventListener("pointerdown", onPointer, true);
  return () => {
    doc.removeEventListener("beforeinput", onBeforeInput, true);
    doc.removeEventListener("keydown", onKeyDown, true);
    doc.removeEventListener("pointerdown", onPointer, true);
  };
}
