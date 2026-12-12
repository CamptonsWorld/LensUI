// Ends the Lens a test started, never the Lens the person is using.
//
// The suites used `taskkill /IM lens-ui.exe /F`, which on a developer's PC also killed the
// installed Lens they were working in (and the `--mcp-stdio` bridges AI apps run), with no Quit:
// the guardian then had to put Windows back. This ends every lens-ui.exe except the installed
// one (%LOCALAPPDATA%\Lens UI\lens-ui.exe) and the MCP bridges. On CI nothing is installed, so
// it ends every test Lens, as before. docs/SAFETY_PROTOCOL.md, "Ending Lens from a script".
import { execFileSync } from "node:child_process";

const SCRIPT = `
$installed = Join-Path $env:LOCALAPPDATA 'Lens UI\\lens-ui.exe'
Get-CimInstance Win32_Process -Filter "Name='lens-ui.exe'" |
  Where-Object { $_.ExecutablePath -and ($_.ExecutablePath -ne $installed) -and ($_.CommandLine -notmatch '--mcp-stdio') } |
  ForEach-Object { & taskkill.exe /PID $_.ProcessId TREE /F 2>$null | Out-Null }
`;

/** Ends the test's Lens (`tree`: with its WebView2 children, like End process tree). */
export function killTestLens({ tree = true } = {}) {
  const script = SCRIPT.replace("TREE", tree ? "/T" : "");
  try {
    execFileSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", script], { stdio: "ignore" });
  } catch {}
}
