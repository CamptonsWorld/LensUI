// Lens's own UI inside a page (the right-click menu, Magic, the site buttons, language learning)
// is built node by node, never through innerHTML: pages that ask for Trusted Types (YouTube,
// Gmail) refuse a string there, and Lens's menu and buttons threw and never showed.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const DIR = join(import.meta.dir, "..", "..", "src-tauri", "src", "browser");
const agent = readFileSync(join(DIR, "page_agent.js"), "utf8");

// A stand-in document: just enough to record what was built.
class N {
  children: N[] = [];
  attrs: Record<string, string> = {};
  ownerDocument: unknown = null;
  constructor(public kind: "frag" | "el" | "text", public name = "", public ns = "", public text = "") {}
  get firstChild(): N | null { return this.children[0] ?? null; }
  appendChild(c: N) {
    if (c.kind === "frag") { this.children.push(...c.children); c.children = []; } else this.children.push(c);
    return c;
  }
  removeChild(c: N) { this.children = this.children.filter((x) => x !== c); return c; }
  setAttribute(k: string, v: string) { this.attrs[k] = v; }
}
// The natives the tab script takes before the page runs (page_agent.js "What only a person can do").
const method = (owner: { prototype: Record<string, (...a: unknown[]) => unknown> }, name: string) => (self: unknown, ...args: unknown[]) => owner.prototype[name].apply(self, args);
const dom = {
  fragment: (d: typeof doc) => d.createDocumentFragment(),
  element: (d: typeof doc, name: string) => d.createElement(name),
  elementNS: (d: typeof doc, ns: string, name: string) => d.createElementNS(ns, name),
  text: (d: typeof doc, t: string) => d.createTextNode(t),
  append: (n: N, c: N) => n.appendChild(c),
  first: (n: N) => n.firstChild,
  drop: (n: N, c: N) => n.removeChild(c),
  attr: (n: N, k: string, v: string) => n.setAttribute(k, v),
};
const SVG = "http://www.w3.org/2000/svg";
const doc = {
  createDocumentFragment: () => new N("frag"),
  createElement: (name: string) => new N("el", name, "html"),
  createElementNS: (ns: string, name: string) => new N("el", name, ns),
  createTextNode: (t: string) => new N("text", "", "", t),
};
/** The tree as one line: tag[attrs](children), "text"; SVG nodes carry an `svg:` prefix. */
const show = (n: N): string => {
  if (n.kind === "text") return JSON.stringify(n.text);
  const attrs = Object.entries(n.attrs).map(([k, v]) => `${k}=${JSON.stringify(v)}`).join(" ");
  const kids = n.children.map(show).join(",");
  if (n.kind === "frag") return kids;
  return `${n.ns === SVG ? "svg:" : ""}${n.name}${attrs ? `[${attrs}]` : ""}(${kids})`;
};

const start = agent.indexOf("/*LENS_DOM_START*/");
const end = agent.indexOf("/*LENS_DOM_END*/");
const lensDom = new Function("D", "dom", "method", `${agent.slice(start, end)}; return lensDom;`)(doc, dom, method) as {
  build(d: typeof doc, html: string): N;
  fill(target: N, html: string): void;
};
const built = (html: string) => show(lensDom.build(doc, html));

describe("Lens markup in a page", () => {
  test("the page agent carries the builder", () => {
    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
  });

  test("tags, attributes and text become nodes", () => {
    expect(built('<div class="m" role="menu" tabindex="-1" aria-label="Page">Hi <b lang="en">there</b></div>')).toBe(
      'div[class="m" role="menu" tabindex="-1" aria-label="Page"]("Hi ",b[lang="en"]("there"))',
    );
    expect(built('<button role="menuitem" data-id="copy" disabled aria-disabled="true"><span class="l">Copy</span></button><div class="mr" hidden></div>')).toBe(
      'button[role="menuitem" data-id="copy" disabled="" aria-disabled="true"](span[class="l"]("Copy")),div[class="mr" hidden=""]()',
    );
  });

  test("what esc() wrote comes back as the words themselves, in text and in attributes", () => {
    expect(built('<span title-x="a &quot;b&quot; &amp; c">Tom &amp; Jerry &lt;3 it&#39;s &gt; that &#x2715; R&D;</span>')).toBe(
      'span[title-x="a \\"b\\" & c"]("Tom & Jerry <3 it\'s > that ✕ R&D;")',
    );
  });

  test("a style sheet stays plain text, with its > and & untouched", () => {
    const css = ":host{all:initial}\n.m > button:hover{background:url(\"data:image/png;base64,AA==\")} a&b{}";
    expect(built(`<style>${css}</style><div class="ov"></div>`)).toBe(`style(${JSON.stringify(css)}),div[class="ov"]()`);
  });

  test("icons are real SVG, with self-closed shapes side by side", () => {
    const icon = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 13h3M14 13h3"/></svg>';
    expect(built(`<button type="button" data-id="pip">${icon}</button>after`)).toBe(
      'button[type="button" data-id="pip"](svg:svg[viewBox="0 0 24 24" aria-hidden="true"](svg:rect[x="3" y="5" width="18" height="14" rx="2"](),svg:path[d="M7 13h3M14 13h3"]())),"after"',
    );
  });

  test("elements with no end tag don't swallow what follows", () => {
    expect(built('<img class="mk" src="data:image/svg+xml;base64,AA==" width="18" height="18" alt=""><span>Lens</span><hr><input class="q" type="text">x')).toBe(
      'img[class="mk" src="data:image/svg+xml;base64,AA==" width="18" height="18" alt=""](),span("Lens"),hr(),input[class="q" type="text"](),"x"',
    );
  });

  test("nothing that could run script is ever built", () => {
    expect(() => built('<div><script>alert(1)</script></div>')).toThrow();
    expect(() => built('<iframe src="https://example.com"></iframe>')).toThrow();
    expect(built('<button onclick="steal()" ONLOAD="x" data-id="a">A</button>')).toBe('button[data-id="a"]("A")');
    // No script URL in a link or an SVG link, however it's spelled; no SVG animation that could set one.
    expect(built('<a href="javascript:steal()">A</a>')).toBe('a("A")');
    expect(built('<a href=" JaVa&#x09;Script:steal()">A</a>')).toBe('a("A")');
    expect(built('<a href="https://lensdesktop.com" target="_blank">A</a>')).toBe('a[href="https://lensdesktop.com" target="_blank"]("A")');
    expect(built('<svg><a xlink:href="javascript:x()"><text>t</text></a></svg>')).toBe('svg:svg(svg:a(svg:text("t")))');
    expect(built('<img src="data:image/png;base64,AAAA" alt="">')).toBe('img[src="data:image/png;base64,AAAA" alt=""]()');
    expect(built('<a href="data:text/html,&lt;script&gt;">A</a>')).toBe('a("A")');
    expect(() => built('<svg><a><animate attributeName="href" to="javascript:x()"/></a></svg>')).toThrow();
    expect(() => built('<svg><set attributeName="href" to="javascript:x()"/></svg>')).toThrow();
    expect(() => built('<svg><foreignObject><div>x</div></foreignObject></svg>')).toThrow();
  });

  test("fill replaces what was there", () => {
    const host = new N("el", "div", "html");
    host.ownerDocument = doc;
    lensDom.fill(host, "<span>one</span>");
    lensDom.fill(host, '<svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg>');
    expect(show(host)).toBe('div(svg:svg[viewBox="0 0 24 24"](svg:path[d="M5 12l5 5 9-10"]()))');
  });
});

describe("scripts Lens puts into pages", () => {
  // Every script host.rs joins into the tab script, plus the ones it runs on demand.
  const files = ["page_agent.js", "site_actions.js", "learn_page.js", "learn_logic.js", "magic_snip.js", "page_menu.js", "page_find.js", "auto_pip.js"];
  test("none hands a string to an HTML sink", () => {
    for (const f of files) {
      const src = readFileSync(join(DIR, f), "utf8").replace(/\/\/[^\n]*/g, "");
      expect(src, f).not.toMatch(/\.(innerHTML|outerHTML)\s*=[^=]/);
      expect(src, f).not.toMatch(/insertAdjacentHTML|document\.write|createContextualFragment|DOMParser/);
    }
  });
  test("language learning builds through the page agent's port", () => {
    expect(agent.match(/fill: \(target, html\) => lensDom\.fill\(target, html\)/g)?.length).toBe(2);
    expect(readFileSync(join(DIR, "learn_page.js"), "utf8")).toContain("port.fill(cardRoot, `<style>");
  });
});
