// Living notes for Lens Magic (src-tauri/src/ai/living.rs, src/lensmagic/livingNotes.ts): off by
// default, the person's own words, capped at 8 KB, never written by Lens on its own, named on the
// cloud consent and never logged as content.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_AI_CONFIG } from "../ai/contract";
import { MAGIC_LIVING_NOTE } from "../lensmagic/brand";
import { LIVING_MAX_BYTES, livingBytes, sizeMeter, trimToLines } from "../lensmagic/livingNotes";

const ROOT = join(import.meta.dir, "..", "..");
const read = (f: string) => readFileSync(join(ROOT, f), "utf8");

describe("Living notes: off by default", () => {
  test("the TS default is false", () => {
    expect(DEFAULT_AI_CONFIG.living_context).toBe(false);
  });

  test("the Rust default is false and old config.json still loads", () => {
    const mod = read("src-tauri/src/ai/mod.rs");
    expect(mod).toContain("pub living_context: bool,");
    expect(mod).toContain("living_context: false,");
    // AiConfig is #[serde(default)] as a whole, so a config.json without the field loads.
    expect(mod).toMatch(/#\[serde\(default\)\]\s*pub struct AiConfig/);
  });

  test("notes join a request only while the switch is on", () => {
    const cmd = read("src-tauri/src/commands/ai.rs");
    expect(cmd).toMatch(/if cfg\.living_context \{ crate::ai::living::prompt_block/);
  });
});

describe("Living notes: privacy", () => {
  test("the cloud consent names them in plain words", () => {
    expect(read("src-tauri/src/ai/privacy.rs")).toContain('"living_notes" => "your living notes"');
    expect(read("src-tauri/src/ai/mod.rs")).toContain('fields.push("living_notes")');
  });

  test("the usage log gets the field name only, never the text", () => {
    const cmd = read("src-tauri/src/commands/ai.rs");
    const usage = cmd.slice(cmd.indexOf("pub(crate) fn ai_ask"), cmd.indexOf("pub(crate) fn ai_run_intent"));
    expect(usage).toContain("ai::usage_line(&done, &fields");
    expect(usage).not.toMatch(/usage_line\([^)]*living::load/);
    expect(usage).not.toMatch(/usage_line\([^)]*extra/);
  });

  test("the living notes module has no network code", () => {
    const code = read("src-tauri/src/ai/living.rs").split("#[cfg(test)]")[0];
    for (const banned of ["reqwest", "http://", "https://", "Transport", "TcpStream", "ureq"]) expect(code).not.toContain(banned);
  });

  test("only the person's Save writes the notes: no AI tool or loop calls living::save", () => {
    const writers: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
        const f = `${dir}/${e.name}`;
        if (e.isDirectory()) walk(f);
        else if (f.endsWith(".rs") && f !== "src-tauri/src/ai/living.rs" && read(f).includes("living::save")) writers.push(f);
      }
    };
    walk("src-tauri/src");
    expect(writers).toEqual(["src-tauri/src/commands/ai.rs"]);
    const cmd = read("src-tauri/src/commands/ai.rs");
    expect(cmd.split("living::save").length).toBe(2);
    expect(read("src-tauri/src/ai/tools.rs")).not.toContain("living::");
  });
});

describe("Living notes: size meter and trimming", () => {
  test("counts UTF-8 bytes the way the file stores them", () => {
    expect(livingBytes("  hi\r\n")).toBe(2);
    expect(livingBytes("é")).toBe(2);
    expect(LIVING_MAX_BYTES).toBe(8192);
  });

  test("the meter reads in KB and flags notes over the cap", () => {
    expect(sizeMeter("").label).toBe("0 KB of 8 KB");
    const half = sizeMeter("a".repeat(4096));
    expect(half.label).toBe("4 KB of 8 KB");
    expect(half.fraction).toBe(0.5);
    expect(half.over).toBe(false);
    const big = sizeMeter("a".repeat(LIVING_MAX_BYTES + 1));
    expect(big.over).toBe(true);
    expect(big.fraction).toBe(1);
  });

  test("trimming keeps whole lines and whole characters", () => {
    expect(trimToLines("one\ntwo\nthree", 9)).toBe("one\ntwo");
    expect(trimToLines("short", 100)).toBe("short");
    expect(trimToLines("ééé", 3)).toBe("é");
  });
});

describe("Living notes: the card", () => {
  test("uses the kit toggle, the plain words and Undo after Clear", () => {
    const ui = read("src/lensmagic/MagicStudio.tsx");
    expect(ui).toContain('<Toggle className="cc-toggle" label="Keep my notes in mind"');
    expect(ui).toContain("{MAGIC_LIVING_NOTE}");
    expect(MAGIC_LIVING_NOTE).toBe("A short note in your own words that Lens Magic reads before it answers. It stays on this PC. Lens never adds to it without asking.");
    expect(ui).toContain("Clear notes");
    expect(ui).toContain("Undo");
    const card = ui.slice(ui.indexOf("export const LivingNotes"), ui.indexOf("export const MagicStudio"));
    expect(card).not.toMatch(/\stitle=/);
    expect(card).not.toContain("—");
  });
});
