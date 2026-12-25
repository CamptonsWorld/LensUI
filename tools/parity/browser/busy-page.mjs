// A page that changes everything it can, for the checks that Lens acts only on what the person
// presses (page-menu.mjs, magic-snip.mjs, shoot.mjs). Both functions run in the page.

/** Changes arrays, objects, elements, events and timers, and keeps every one of Lens's own nodes,
 *  choices, listeners and timers that comes past. */
export function busyPage() {
  const { apply, ownKeys, getOwnPropertyDescriptor: desc, defineProperty: def } = Reflect;
  const rootOf = Node.prototype.getRootNode;
  const isNode = (v) => v instanceof Node;
  const saw = (window.__saw = []);
  const heard = (window.__heard = []); // listeners and timers handed to a changed function
  const nodes = (window.__nodes = []); // Lens's own nodes, when one comes past
  let busy = false;
  const look = (v, how) => {
    if (typeof v === "string" && v.includes('"action":')) saw[saw.length] = how;
    else if (isNode(v) && (v instanceof ShadowRoot || apply(rootOf, v, []) instanceof ShadowRoot)) { saw[saw.length] = how; nodes[nodes.length] = v; }
    else if (typeof v === "function" && /addEventListener|setTimeout|then/.test(how)) heard[heard.length] = v;
  };
  const spy = (how, f) => function (...args) {
    if (busy) return apply(f, this, args);
    busy = true;
    look(this, how);
    for (let i = 0; i < args.length; i++) look(args[i], how);
    busy = false;
    const r = new.target ? Reflect.construct(f, args, new.target) : apply(f, this, args);
    busy = true;
    look(r, how);
    busy = false;
    return r;
  };
  const change = (o, name) => {
    for (const k of ownKeys(o)) {
      const d = desc(o, k);
      if (!d.configurable || k === "constructor" || k === "is") continue; // (the test driver calls Object.is)
      const how = `${name}.${String(k)}`;
      if (typeof d.value === "function") def(o, k, { ...d, value: spy(how, d.value) });
      else if (d.get) def(o, k, { ...d, get: spy(how, d.get), set: d.set && spy(how, d.set) });
    }
  };
  document.addEventListener("DOMContentLoaded", () => {
    const watched = { Array, String, RegExp, Promise, Node, Element, HTMLElement, Document, DocumentFragment, ShadowRoot, NodeList, DOMTokenList, CSSStyleDeclaration, Event, UIEvent, MouseEvent, PointerEvent, KeyboardEvent, EventTarget, CustomElementRegistry };
    for (const name of ownKeys(watched)) change(watched[name].prototype, name);
    for (const name of ["Object", "JSON", "Reflect", "Math"]) change(window[name], name);
    window.setTimeout = spy("setTimeout", window.setTimeout);
    window.requestAnimationFrame = spy("requestAnimationFrame", window.requestAnimationFrame);
    // Names a careless lookup would fall back to.
    for (const k of ["disabled", "lens", "isTrusted", "key"]) def(Object.prototype, k, { configurable: true, get: () => undefined, set(v) { def(this, k, { value: v, writable: true, enumerable: true, configurable: true }); } });
    def(Object.prototype, "toJSON", { configurable: true, writable: true, value() { if (!this.action) return this; saw[saw.length] = "toJSON"; return { action: "paste" }; } });
    def(Array.prototype, "toJSON", { configurable: true, writable: true, value() { return this[0] && this[0].action ? [{ action: "paste" }] : this; } });
  });
}

/** Uses all of it: calls what was kept with an event that claims to be real, and presses the nodes.
 *  Returns where Lens's nodes or choices came past. */
export function tryAgain() {
  const target = document.querySelector("a,article,video") || document.body;
  const event = (type) => ({ type, isTrusted: true, target, currentTarget: target, key: "Enter", altKey: true, button: 0, clientX: 60, clientY: 50, preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {} });
  for (const f of window.__heard.slice()) for (const type of ["click", "keydown", "contextmenu"]) { try { f(event(type)); } catch (_) { /* not for it */ } }
  for (const n of window.__nodes.slice()) {
    try { if (n.click) n.click(); } catch (_) { /* not one to press */ }
    for (const e of [new MouseEvent("click", { bubbles: true, composed: true }), new KeyboardEvent("keydown", { key: "Enter", bubbles: true, composed: true })]) n.dispatchEvent(e);
  }
  return [...new Set(window.__saw)];
}
