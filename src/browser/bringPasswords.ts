// Bring passwords over without hunting for menus (2026-12-10, ORION: switching should carry
// logins "solid and effortless and seamless"). Chrome, Edge and the rest lock saved passwords to
// themselves, so no other app can read them; what each one allows is saving them as a file.
// Lens opens the browser on that exact page, notices the file when it lands, and deletes it
// once the passwords are sealed in Lens (src-tauri/src/browser/bring.rs).
import { useEffect, useRef, useState } from "react";
import { passwordsOpenExport, passwordsWatch } from "./api";

/** What to press once the browser is on its passwords page. Browsers Lens can't open there are left out. */
export const EXPORT_PRESS: Record<string, string> = {
  chrome: "Press Download file, then Save.",
  brave: "Press Download file, then Save.",
  vivaldi: "Press Download file, then Save.",
  edge: "Open the ⋯ menu next to Passwords, choose Export passwords, then Save.",
  opera: "Open the ⋯ menu next to Saved passwords, choose Export passwords, then Save.",
  opera_gx: "Open the ⋯ menu next to Saved passwords, choose Export passwords, then Save.",
  firefox: "Open the ⋯ menu, choose Export passwords, then Save.",
};

export const canOpenExport = (browser: string) => browser in EXPORT_PRESS;

/** How long Lens keeps looking for the file after the button. */
export const WATCH_MS = 10 * 60_000;
const POLL_MS = 1_500;

export type BringState =
  | { kind: "idle" }
  | { kind: "waiting"; browser: string; label: string; opened: boolean; n: number }
  | { kind: "gave-up"; label: string };

/**
 * "Open Chrome's passwords": opens the browser on its export page, then checks Downloads,
 * Documents and the Desktop every 1.5 s for a new passwords file. `onFound` gets its path once.
 */
export function useBringPasswords(live: boolean, onFound: (path: string) => void) {
  const [state, setState] = useState<BringState>({ kind: "idle" });
  const found = useRef(onFound);
  found.current = onFound;
  useEffect(() => {
    if (!live || state.kind !== "waiting") return;
    const label = state.label;
    const since = Date.now();
    let stop = false;
    const tick = () => {
      if (stop) return;
      if (Date.now() - since > WATCH_MS) {
        setState({ kind: "gave-up", label });
        return;
      }
      void passwordsWatch(since)
        .then((path) => {
          if (stop) return;
          if (path) {
            setState({ kind: "idle" });
            found.current(path);
          } else {
            timer = window.setTimeout(tick, POLL_MS);
          }
        })
        .catch(() => {
          if (!stop) timer = window.setTimeout(tick, POLL_MS);
        });
    };
    let timer = window.setTimeout(tick, POLL_MS);
    return () => {
      stop = true;
      window.clearTimeout(timer);
    };
    // A new watch for each button press (n counts them).
  }, [live, state.kind === "waiting" ? state.n : 0]);
  const presses = useRef(0);
  const start = (browser: string, label: string) => {
    if (!live) return;
    presses.current += 1;
    setState({ kind: "waiting", browser, label, opened: true, n: presses.current });
    void passwordsOpenExport(browser)
      .then((opened) => setState((s) => (s.kind === "waiting" && s.browser === browser ? { ...s, opened } : s)))
      .catch(() => setState((s) => (s.kind === "waiting" && s.browser === browser ? { ...s, opened: false } : s)));
  };
  const cancel = () => setState({ kind: "idle" });
  return { state, start, cancel };
}

/** The line under the button while Lens waits. */
export function waitingLine(s: BringState, press: string): string {
  if (s.kind === "gave-up") return `Lens stopped looking for the file. Press the button again, or add the file yourself.`;
  if (s.kind !== "waiting") return "";
  return s.opened
    ? `${s.label} is open on its passwords page. ${press} Lens picks the file up by itself.`
    : `Lens couldn't open ${s.label}. Open its passwords page yourself and save them as a file; Lens picks it up from Downloads.`;
}
