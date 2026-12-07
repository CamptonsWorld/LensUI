// Find and share (docs/plans/find-and-share.md): the find matcher (page_find.js), the text fragment
// builder behind "Copy link to highlight" (page_menu.js), the QR encoder wrapper (qr.ts) and the
// address bar's Paste and go (addressMenu.ts, appMenuModel.ts).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
// @ts-ignore — classic scripts; attach globalThis.LensPageFind / LensPageMenu
await import("../../src-tauri/src/browser/page_find.js");
// @ts-ignore
await import("../../src-tauri/src/browser/page_menu.js");
import { qrEncode, qrFileStem, qrPath, qrSvg, QR_MAX_CHARS } from "../browser/qr";
import { pasteKind } from "../browser/addressMenu";
import { appMenu } from "../menu/appMenuModel";

const PF: any = (globalThis as any).LensPageFind;
const PM: any = (globalThis as any).LensPageMenu;

/** The text a match covers, read back from the chunks. */
function text(chunks: (string | null)[], m: { start: [number, number]; end: [number, number] }): string {
  let out = "";
  for (let ci = m.start[0]; ci <= m.end[0]; ci++) {
    const c = chunks[ci];
    if (c === null) continue;
    const a = ci === m.start[0] ? m.start[1] : 0;
    const b = ci === m.end[0] ? m.end[1] : c.length;
    out += c.slice(a, b);
  }
  return out;
}

describe("find in page: the matcher", () => {
  const page = ["Harbor & Vine", null, "Book a table at ", "Harbor", " & Vine on the harbor front.", null, "HARBOR lights"];
  test("finds every match, case-insensitive, in reading order", () => {
    const r = PF.search(page, "harbor");
    expect(r.matches.length).toBe(4);
    expect(r.matches.map((m: any) => text(page, m))).toEqual(["Harbor", "Harbor", "harbor", "HARBOR"]);
    expect(r.capped).toBe(false);
  });
  test("Match case keeps only the exact spelling", () => {
    expect(PF.search(page, "Harbor", { matchCase: true }).matches.length).toBe(2);
    expect(PF.search(page, "HARBOR", { matchCase: true }).matches.length).toBe(1);
  });
  test("a match can run across inline elements (separate text nodes)", () => {
    const r = PF.search(page, "at harbor & vine");
    expect(r.matches.length).toBe(1);
    const m = r.matches[0];
    expect(m.start[0]).toBe(2);
    expect(m.end[0]).toBe(4);
    expect(text(page, m)).toBe("at Harbor & Vine");
  });
  test("runs of white space count as one space, in the page and in the query", () => {
    const chunks = ["Lens   is\n\ta calm\u00a0desktop"];
    expect(PF.search(chunks, "is a calm desktop").matches.length).toBe(1);
    expect(PF.search(chunks, "  is   a  ").matches.length).toBe(1);
    expect(text(chunks, PF.search(chunks, "calm desktop").matches[0])).toBe("calm\u00a0desktop");
  });
  test("never across a block boundary (a heading and the paragraph under it)", () => {
    expect(PF.search(["Vine", null, "Book"], "vine book").matches.length).toBe(0);
    expect(PF.search(["Vine ", "Book"], "vine book").matches.length).toBe(1);
  });
  test("an empty query finds nothing", () => {
    expect(PF.search(page, "   ").matches).toEqual([]);
  });
  test("caps the count so a huge page stays quick", () => {
    const r = PF.search(["a ".repeat(3000)], "a", { max: 1000 });
    expect(r.matches.length).toBe(1000);
    expect(r.capped).toBe(true);
  });
  test("next and previous wrap at the ends", () => {
    expect(PF.step(0, 3, false)).toBe(1);
    expect(PF.step(2, 3, false)).toBe(0);
    expect(PF.step(0, 3, true)).toBe(2);
    expect(PF.step(-1, 3, true)).toBe(2);
    expect(PF.step(-1, 3, false)).toBe(0);
    expect(PF.step(0, 0, false)).toBe(-1);
  });
  test("the bar says 3 of 12, No matches, and 1000+ when capped", () => {
    expect(PF.label(2, 12, false)).toBe("3 of 12");
    expect(PF.label(-1, 0, false)).toBe("No matches");
    expect(PF.label(0, 1000, true)).toBe("1 of 1000+");
  });
  test("the page agent paints with the CSS Custom Highlight API, not by wrapping the page's text", () => {
    const agent = readFileSync(join(import.meta.dir, "../../src-tauri/src/browser/page_agent.js"), "utf8");
    expect(agent).toContain('CSS.highlights.set("lens-find"');
    expect(agent).toContain('CSS.highlights.set("lens-find-current"');
    expect(agent).toContain("::highlight(lens-find)");
    expect(agent).not.toMatch(/createElement\(["']mark["']\)/);
    const host = readFileSync(join(import.meta.dir, "../../src-tauri/src/browser/host.rs"), "utf8");
    expect(host).toContain('include_str!("page_find.js")');
    expect(host).toContain("{PAGE_FIND_LOGIC}\\n{agent}");
  });
  test("the matcher stays ASCII (the parity harness inlines it without a charset)", () => {
    const src = readFileSync(join(import.meta.dir, "../../src-tauri/src/browser/page_find.js"), "utf8");
    expect(/^[\x00-\x7f]*$/.test(src)).toBe(true);
  });
});

describe("Copy link to highlight: the text fragment", () => {
  const URL0 = "https://lens.example/guide";
  test("unique words link to themselves alone", () => {
    const f = PM.textFragment({ url: URL0, text: "a calm desktop", before: "Lens is", after: "for Windows.", page: "Lens is a calm desktop for Windows." });
    expect(f.url).toBe("https://lens.example/guide#:~:text=a%20calm%20desktop");
  });
  test("words that appear twice get just enough context before and after", () => {
    const page = "Open the Dock. The Dock is yours. Right-click the Dock to change it.";
    const f = PM.textFragment({ url: URL0, text: "the Dock", before: "Open", after: ". The Dock is yours.", page });
    // "Open the Dock" is unique: one word of prefix is enough.
    expect(f.directive).toBe("text=Open-,the%20Dock");
    const g = PM.textFragment({ url: URL0, text: "the Dock", before: "Right-click", after: "to change it.", page });
    expect(g.directive).toBe("text=Right%2Dclick-,the%20Dock");
  });
  test("adds a suffix when the words before don't settle it", () => {
    const page = "Save it. Save it now. Save it later.";
    const f = PM.textFragment({ url: URL0, text: "Save it", before: "", after: "now. Save it later.", page });
    expect(f.directive).toBe("text=Save%20it,-now.");
  });
  test("a long passage becomes its first and last words", () => {
    const sel = "Lens replaces the taskbar, so a build that does not start is not a small bug: it takes the person's desktop away.";
    const f = PM.textFragment({ url: URL0, text: sel, page: `Intro. ${sel} Outro.` });
    expect(f.directive).toBe("text=Lens%20replaces%20the,person%27s%20desktop%20away.");
  });
  test("the end words never stop the match early", () => {
    const sel = "the end of one thing is the end of one thing, as they say, and then after that the end of one thing";
    const f = PM.textFragment({ url: URL0, text: sel, page: sel });
    const end = decodeURIComponent(f.directive.split(",")[1]);
    expect(sel.toLowerCase().indexOf(end.toLowerCase())).toBe(sel.length - end.length);
  });
  test("dashes, commas and ampersands are escaped (they are the syntax)", () => {
    const f = PM.textFragment({ url: URL0, text: "Fish, chips & peas - hot", page: "Fish, chips & peas - hot" });
    expect(f.directive).toBe("text=Fish%2C%20chips%20%26%20peas%20%2D%20hot");
  });
  test("keeps the page's own #anchor and replaces an older highlight", () => {
    expect(PM.textFragment({ url: "https://a.example/p#intro", text: "calm" }).url).toBe("https://a.example/p#intro:~:text=calm");
    expect(PM.textFragment({ url: "https://a.example/p#:~:text=old", text: "new" }).url).toBe("https://a.example/p#:~:text=new");
  });
  test("nothing to link to: no selection, or not a web page", () => {
    expect(PM.textFragment({ url: URL0, text: "   " })).toBeNull();
    expect(PM.textFragment({ url: "file:///C:/a.html", text: "x" })).toBeNull();
  });
});

describe("QR code for this page", () => {
  test("a short address is a version 1 code: 21 modules a side", () => {
    const qr = qrEncode("https://a.co")!;
    expect(qr.version).toBe(1);
    expect(qr.size).toBe(21);
  });
  test("a longer address picks a bigger version, and size follows it (17 + 4 per version)", () => {
    const qr = qrEncode(`https://lens.example/${"a".repeat(120)}?q=1`)!;
    expect(qr.version).toBeGreaterThan(3);
    expect(qr.size).toBe(17 + 4 * qr.version);
  });
  test("it is a real QR code: three finder squares and the timing lines", () => {
    const qr = qrEncode("https://lens.example/guide")!;
    const n = qr.size;
    const finder = (x0: number, y0: number) => {
      for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) {
        const ring = x === 0 || y === 0 || x === 6 || y === 6;
        const core = x >= 2 && x <= 4 && y >= 2 && y <= 4;
        expect(qr.dark(x0 + x, y0 + y)).toBe(ring || core);
      }
    };
    finder(0, 0);
    finder(n - 7, 0);
    finder(0, n - 7);
    for (let i = 8; i < n - 8; i++) {
      expect(qr.dark(i, 6)).toBe(i % 2 === 0);
      expect(qr.dark(6, i)).toBe(i % 2 === 0);
    }
    expect(qr.dark(8, n - 8)).toBe(true); // the dark module
  });
  test("the same address always draws the same code", () => {
    expect(qrPath(qrEncode("https://lens.example/x")!)).toBe(qrPath(qrEncode("https://lens.example/x")!));
    expect(qrPath(qrEncode("https://lens.example/x")!)).not.toBe(qrPath(qrEncode("https://lens.example/y")!));
  });
  test("the SVG is black on white with a quiet zone, so phones read it in any theme", () => {
    const qr = qrEncode("https://lens.example")!;
    const svg = qrSvg(qr);
    expect(svg).toContain(`viewBox="0 0 ${qr.size + 8} ${qr.size + 8}"`);
    expect(svg).toContain('fill="#ffffff"');
    expect(svg).toContain('fill="#000000"');
    // Every dark module is inside the quiet zone.
    for (const m of qrPath(qr).matchAll(/M(\d+) (\d+)h(\d+)/g)) {
      expect(Number(m[1])).toBeGreaterThanOrEqual(4);
      expect(Number(m[2])).toBeGreaterThanOrEqual(4);
      expect(Number(m[1]) + Number(m[3])).toBeLessThanOrEqual(qr.size + 4);
    }
  });
  test("an empty or very long address has no code", () => {
    expect(qrEncode("")).toBeNull();
    expect(qrEncode("https://a.example/" + "x".repeat(QR_MAX_CHARS))).toBeNull();
  });
  test("Save names the file after the site", () => {
    expect(qrFileStem("https://www.lens.example/a?b")).toBe("QR code lens.example");
    expect(qrFileStem("not an address")).toBe("QR code");
  });
  test("the encoder is vendored with its MIT notice, and no npm package was added", () => {
    const vendor = readFileSync(join(import.meta.dir, "../browser/vendor/qrcodegen.ts"), "utf8");
    expect(vendor).toContain("Copyright (c) Project Nayuki. (MIT License)");
    const pkg = readFileSync(join(import.meta.dir, "../../package.json"), "utf8");
    expect(pkg).not.toMatch(/qrcode/i);
  });
});

describe("Paste and go in the address bar", () => {
  test("an address goes, anything else searches", () => {
    expect(pasteKind("lens.example/guide")).toBe("go");
    expect(pasteKind("  https://lens.example  ")).toBe("go");
    expect(pasteKind("localhost:1420")).toBe("go");
    expect(pasteKind("best pizza near me")).toBe("search");
    expect(pasteKind("notes.txt")).toBe("search");
    expect(pasteKind("")).toBeNull();
    expect(pasteKind(null)).toBeNull();
  });
  test("the address box's menu is Lens's field menu with Paste and go after Paste", () => {
    const m = appMenu({ selection: "", field: { password: false, readOnly: false, hasSelection: false, pasteGo: "go" } })!;
    expect(m.groups.flat().map((r) => r.id)).toEqual(["undo", "redo", "cut", "copy", "paste", "paste_go", "select_all"]);
    expect(m.groups.flat().find((r) => r.id === "paste_go")!.label).toBe("Paste and go");
    const s = appMenu({ selection: "", field: { password: false, readOnly: false, hasSelection: false, pasteGo: "search" } })!;
    expect(s.groups.flat().find((r) => r.id === "paste_go")!.label).toBe("Paste and search");
  });
  test("an ordinary field in a Lens window never shows it", () => {
    const m = appMenu({ selection: "", field: { password: false, readOnly: false, hasSelection: false } })!;
    expect(m.groups.flat().map((r) => r.id)).not.toContain("paste_go");
  });
});
