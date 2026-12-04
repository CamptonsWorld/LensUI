import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { resolveLocale, t, tx, LOCALES } from "../i18n";

const ROOT = join(import.meta.dir, "../..");
const run = (script: string, ...args: string[]) => spawnSync("node", [join(ROOT, script), ...args], { encoding: "utf8" });

describe("i18n", () => {
  test("picks the language from the setting, then Windows, then English", () => {
    expect(resolveLocale("de", "en-US")).toBe("de");
    expect(resolveLocale("auto", "fr-CA")).toBe("fr");
    expect(resolveLocale("auto", "pt-PT")).toBe("pt-BR");
    expect(resolveLocale("auto", "zh-Hans-CN")).toBe("zh-CN");
    expect(resolveLocale("auto", "zh-TW")).toBe("en");
    expect(resolveLocale("auto", "sv-SE")).toBe("en");
    expect(resolveLocale("xx", "ja-JP")).toBe("ja");
  });
  test("a string with no translation shows its English", () => {
    expect(t("Something nobody translated")).toBe("Something nobody translated");
    expect(t("topbar.notifications")).toBe("Notifications");
    expect(t("{n} files", { n: 3 })).toBe("3 files");
    expect(tx(42)).toBe(42);
  });
  test("12 languages, English first", () => {
    expect(LOCALES[0].code).toBe("en");
    expect(LOCALES.length).toBe(12);
  });
  test("strings.json is current and every language file is well formed", () => {
    const ex = run("tools/i18n/extract.mjs", "--check");
    expect(ex.stderr + ex.stdout).toContain("up to date");
    const ck = run("tools/i18n/check.mjs");
    expect(ck.status).toBe(0);
  });
  test("Lens Browser's autocorrect script is built from src/autocorrect", () => {
    const r = run("tools/autocorrect/build-page.mjs", "--check");
    expect(r.status).toBe(0);
  });
});
