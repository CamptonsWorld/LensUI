// Just enough of a page for code that looks for things in one. The tests run without a browser and
// without a DOM library, so a page here is a tree of tags, and a selector is what Lens writes:
// `.a`, `#a`, `[a="b"]`, `tag`, `.a .b`, `.a > .b` and a list of those.

type Child = El | string;

const PART = /^([a-z][a-z0-9]*)|\.([\w-]+)|#([\w-]+)|\[([\w-]+)(?:="([^"]*)")?\]/;

export class El {
  readonly nodeType = 1;
  readonly childNodes: (El | { nodeType: 3; textContent: string })[] = [];
  parentElement: El | null = null;
  offsetHeight = 40;
  open = false;
  clicks = 0;
  /** Where it is in the window. */
  box = { top: 0, bottom: 40 };
  onclick: (() => void) | null = null;

  constructor(readonly tag: string, readonly attrs: Record<string, string>, children: Child[]) {
    for (const c of children) {
      if (c instanceof El) c.parentElement = this;
      this.childNodes.push(c instanceof El ? c : { nodeType: 3, textContent: c });
    }
  }
  get textContent(): string {
    return this.childNodes.map((n) => n.textContent).join("");
  }
  get ownerDocument() {
    return { documentElement: { clientHeight: 760 } };
  }
  getAttribute(name: string): string | null {
    return this.attrs[name] ?? null;
  }
  getBoundingClientRect() {
    return { ...this.box, left: 0, right: 100, width: 100, height: this.box.bottom - this.box.top };
  }
  click(): void {
    this.clicks++;
    this.onclick?.();
  }
  /** Itself and everything in it, in the order of the page. */
  all(): El[] {
    return [this, ...this.childNodes.flatMap((n) => (n instanceof El ? n.all() : []))];
  }
  contains(other: El): boolean {
    return this.all().includes(other);
  }
  compareDocumentPosition(other: El): number {
    let top: El = this;
    while (top.parentElement) top = top.parentElement;
    const order = top.all();
    return order.indexOf(other) > order.indexOf(this) ? 4 : 2;
  }
  matches(selectors: string): boolean {
    return selectors.split(",").some((s) => this.fits(s.trim().split(/\s*(>)\s*|\s+/).filter(Boolean)));
  }
  private fits(path: string[]): boolean {
    const [last, before] = [path[path.length - 1], path.slice(0, -1)];
    for (let rest = last; rest; ) {
      const m = PART.exec(rest);
      if (!m) throw new Error(`No such selector here: ${last}`);
      const [, tag, cls, id, attr, value] = m;
      if (tag && tag !== this.tag) return false;
      if (cls && !(this.attrs.class ?? "").split(" ").includes(cls)) return false;
      if (id && this.attrs.id !== id) return false;
      if (attr && (value === undefined ? !(attr in this.attrs) : this.attrs[attr] !== value)) return false;
      rest = rest.slice(m[0].length);
    }
    if (!before.length) return true;
    if (before[before.length - 1] === ">") return !!this.parentElement?.fits(before.slice(0, -1));
    for (let up = this.parentElement; up; up = up.parentElement) if (up.fits(before)) return true;
    return false;
  }
  closest(selectors: string): El | null {
    return this.matches(selectors) ? this : (this.parentElement?.closest(selectors) ?? null);
  }
  querySelectorAll(selectors: string): El[] {
    return this.all().filter((e) => e !== this && e.matches(selectors));
  }
  querySelector(selectors: string): El | null {
    return this.querySelectorAll(selectors)[0] ?? null;
  }
}

/** `h("div.cc-row#a", { "aria-label": "Volume" }, "Volume")` */
export function h(what: string, ...rest: (Record<string, string> | Child)[]): El {
  const [, tag, names] = /^([a-z0-9]+)(.*)$/.exec(what)!;
  const attrs: Record<string, string> = {};
  const cls = [...names.matchAll(/\.([\w-]+)/g)].map((m) => m[1]).join(" ");
  const id = /#([\w-]+)/.exec(names)?.[1];
  if (cls) attrs.class = cls;
  if (id) attrs.id = id;
  const children = rest.filter((r): r is Child => typeof r === "string" || r instanceof El);
  for (const r of rest) if (typeof r !== "string" && !(r instanceof El)) Object.assign(attrs, r);
  return new El(tag, attrs, children);
}
