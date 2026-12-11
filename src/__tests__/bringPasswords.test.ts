// Bringing passwords over (src/browser/bringPasswords.ts + src-tauri/src/browser/bring.rs).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { canOpenExport, EXPORT_PRESS, waitingLine } from "../browser/bringPasswords";

const read = (p: string) => readFileSync(join(import.meta.dir, "..", "..", p), "utf8");

describe("bring passwords over", () => {
  test("every browser with a button has an export page in the backend, and back", () => {
    const rust = read("src-tauri/src/browser/bring.rs");
    const arm = rust.slice(rust.indexOf("pub fn export_page"), rust.indexOf("pub fn exe_candidates"));
    const backend = [...arm.matchAll(/"([a-z_]+)"/g)].map((m) => m[1]).filter((x) => !x.includes(":") && !x.includes("/"));
    expect(new Set(Object.keys(EXPORT_PRESS))).toEqual(new Set(backend));
    expect(canOpenExport("chrome")).toBe(true);
    expect(canOpenExport("arc")).toBe(false);
  });

  test("the waiting line says what to press and that Lens takes the file itself", () => {
    const line = waitingLine({ kind: "waiting", browser: "chrome", label: "Google Chrome", opened: true, n: 1 }, EXPORT_PRESS.chrome);
    expect(line).toContain("Google Chrome is open on its passwords page");
    expect(line).toContain("Download file");
    expect(line).toContain("picks the file up by itself");
    expect(waitingLine({ kind: "waiting", browser: "edge", label: "Microsoft Edge", opened: false, n: 2 }, "")).toContain("couldn't open Microsoft Edge");
    expect(waitingLine({ kind: "idle" }, "")).toBe("");
  });

  test("Lens never reads another browser's password store; the file is deleted on request only", () => {
    const rust = read("src-tauri/src/browser/bring.rs");
    expect(rust).not.toContain("Login Data");
    expect(rust).toContain("Lens only deletes a passwords file you gave it.");
    expect(read("src-tauri/src/lib.rs")).toContain("commands::browser::browser_passwords_remove_file,");
  });
});
