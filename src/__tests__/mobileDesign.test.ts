// Lens Mobile's phone page (src-tauri/src/mobile/page) keeps desktop Lens's design rules (DESIGN.md):
// the hero Lens mark (P11), matte surfaces with no glare, gradients or blur (§2.1), fill bars instead
// of dot sliders (§4), and the desktop's motion tokens (§5.0). The site's phone exhibit and the
// README still are drawn from this same page, so this also keeps them true.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "../..");
const css = readFileSync(join(root, "src-tauri/src/mobile/page/mobile.css"), "utf8");
const motion = readFileSync(join(root, "src/styles/motion.css"), "utf8");

// Rules as [selector, body], comments removed.
const rules = [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => [m[1].trim(), m[2]] as const);
const squash = (s: string) => s.replace(/\s+/g, "");

describe("Lens Mobile design parity", () => {
  test("the page stays ASCII (mobile::tests in Rust checks the same)", () => {
    for (const f of ["index.html", "mobile.css", "mobile.js"]) {
      expect({ f, ascii: /^[\x00-\x7f]*$/.test(readFileSync(join(root, "src-tauri/src/mobile/page", f), "utf8")) }).toEqual({ f, ascii: true });
    }
  });

  test("the Lens mark is the hero master art, as vector", () => {
    const m = /--lens-mark:\s*url\("data:image\/svg\+xml;base64,([A-Za-z0-9+/=]+)"\)/.exec(css);
    expect(m).not.toBeNull();
    const master = readFileSync(join(root, "docs/brand/lens-logo.svg"), "utf8");
    expect(Buffer.from(m![1], "base64").toString("utf8")).toBe(master);
    const orb = rules.find(([sel]) => sel === ".orb");
    expect(orb?.[1]).toContain("var(--lens-mark)");
  });

  test("no blur, and gradients only where they draw a pattern or a fill", () => {
    expect(css).not.toMatch(/backdrop-filter/);
    // The trackpad's dot grid, the artwork fade, the fill bar's fill, the typing dots and the "Auto" accent swatch.
    const allowed = [".pad::before", ".glow::after", "input[type=range]::-webkit-slider-runnable-track", ".msg.busy p:empty::after", ".sw8.auto"];
    for (const [sel, body] of rules) {
      if (/gradient\(/.test(body)) expect(allowed).toContain(sel);
    }
  });

  test("sliders are fill bars with a 4x20 thumb, never a dot", () => {
    const thumb = rules.find(([sel]) => sel === "input[type=range]::-webkit-slider-thumb")![1];
    expect(thumb).toMatch(/width:\s*4px/);
    expect(thumb).toMatch(/height:\s*20px/);
  });

  test("transitions use the motion tokens, which match the desktop's", () => {
    for (const [sel, body] of rules) {
      const t = /transition:([^;]*)/.exec(body);
      if (!t || t[1].trim() === "none") continue;
      expect({ sel, raw: /\d(m?s)\b/.test(t[1].replace(/var\([^)]*\)/g, "")) }).toEqual({ sel, raw: false });
    }
    const token = (src: string, name: string) => squash(new RegExp(`${name}:\\s*([^;]+);`).exec(src)![1]);
    for (const [mine, theirs] of [["--ease-open", "--lens-ease-open"], ["--ease-close", "--lens-ease-close"], ["--ease-out", "--lens-ease-out"], ["--dur-open", "--lens-dur-open"], ["--dur-pop", "--lens-dur-pop"], ["--dur-fast", "--lens-dur-fast"]]) {
      expect(token(css, `\\s${mine}`)).toBe(token(motion, theirs));
    }
  });
});
