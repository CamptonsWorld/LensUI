// Lens safety check (docs/SAFETY_STANDARDS.md). Scans every script and the Rust backend for
// things that can harm a PC Lens runs on. Fails with a list of every break.
//   node tools/safety/check.mjs
// A line can be excused only with a trailing comment `safety-ok: <reason>` and a reason a
// reviewer agrees with (e.g. a step that asks the person first).
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..", "..");
const files = execSync("git ls-files", { cwd: root, encoding: "utf8" })
  .split("\n")
  .filter(Boolean)
  .filter((f) => !f.startsWith("node_modules/"));

const SCRIPT = /\.(bat|cmd|ps1|psm1|vbs|nsh)$/i;
const RUST = /^src-tauri\/src\/.*\.rs$/;

/** [rule, what it catches, applies to, pattern] */
export const RULES = [
  ["S3", "shuts down or restarts Windows", "script", /\bshutdown(\.exe)?\s+[/-][srlfp]\b|\bRestart-Computer\b|\bStop-Computer\b/i],
  ["S3", "kills by port or substring (netstat | findstr)", "script", /netstat[^\n]*findstr/i],
  ["S3", "kills an unchecked process id", "script", /taskkill\s+\/F\s+\/PID\s+%/i],
  ["S3", "closes Explorer", "script", /taskkill[^\n]*explorer\.exe|Stop-Process[^\n]*explorer/i],
  ["S3", "writes HKLM", "script", /reg(\.exe)?\s+(add|delete|import)\s+"?HKLM|(Set|New|Remove)-Item(Property)?[^\n]*HKLM:/i],
  ["S3", "deletes the Winlogon Shell value without checking it is Lens's", "script", /reg(\.exe)?\s+delete\s+"?HKCU\\Software\\Microsoft\\Windows NT\\CurrentVersion\\Winlogon"?\s+\/v\s+Shell/i],
  ["S3", "forces a power action (EWX_FORCE)", "rust", /\bEWX_FORCE(IFHUNG)?\b/],
  ["S3", "shuts Windows down outside commands/power.rs", "rust", /\bInitiateSystemShutdown\w*|\bInitiateShutdown\w*|\bshutdown\.exe\b|\bNtShutdownSystem\b/],
  ["S3", "makes a process critical or raises a hard error", "rust", /\bRtlSetProcessIsCritical\b|\bNtSetInformationProcess\b|\bNtRaiseHardError\b|\bRtlAdjustPrivilege\b/],
  ["S3", "kills Explorer from Rust", "rust", /taskkill[^\n]*explorer|"explorer\.exe"[^\n]*(kill|terminate)/i],
  ["S3", "writes HKLM from Rust", "rust", /HKEY_LOCAL_MACHINE[^\n]*(RegSetValue|RegCreateKey|RegDeleteValue|RegDeleteKey|create_subkey|set_value|delete_value)|(RegSetValue|RegCreateKey|RegDeleteValue|RegDeleteKey)\w*\(\s*HKEY_LOCAL_MACHINE/],
  ["S3", "ends the session from Rust outside commands/power.rs", "rust", /\bExitWindowsEx\s*\(/],
];

const breaks = [];
for (const f of files) {
  const kind = SCRIPT.test(f) ? "script" : RUST.test(f) ? "rust" : null;
  if (!kind) continue;
  let text;
  try {
    text = readFileSync(join(root, f), "utf8");
  } catch {
    continue;
  }
  const lines = text.split(/\r?\n/);
  lines.forEach((line, i) => {
    if (/safety-ok:\s*\S/.test(line)) return;
    const trimmed = line.trim();
    if (kind === "rust" && trimmed.startsWith("//")) return;
    if (kind === "script" && /^(rem\b|::|#)/i.test(trimmed)) return;
    for (const [rule, what, applies, re] of RULES) {
      if (applies !== kind || !re.test(line)) continue;
      if (what.includes("outside commands/power.rs") && f === "src-tauri/src/commands/power.rs") continue;
      breaks.push(`${f}:${i + 1}  [${rule}] ${what}\n    ${trimmed.slice(0, 160)}`);
    }
  });
}

if (breaks.length) {
  console.error(`Lens safety check: ${breaks.length} break(s) of docs/SAFETY_STANDARDS.md\n`);
  console.error(breaks.join("\n"));
  process.exit(1);
}
console.log("Lens safety check: pass");
