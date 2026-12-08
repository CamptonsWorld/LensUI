// Site studio as a Lens tab (docs/plans/site-studio.md): TribeCode's website designer in a sandboxed
// frame, filling the page area like a Lens doc. The frame has no origin of its own, so everything it
// needs comes through here (studioBridge.ts): its drafts, its own files, its colours, and the one way
// anything leaves it, a download the person pressed, saved into Downloads.
import React, { useEffect, useRef } from "react";
import { saveSiteZip, saveTexts } from "./api";
import { quiet } from "./oops";
import {
  applyStore, loadStudioStore, parseStudioMessage, pressed, readStudioTheme, saveStudioStore, savedNote, siteStem, studioFile, takeSave, toBase64,
  NO_PRESS, STUDIO_ALLOW, STUDIO_NAME, STUDIO_SANDBOX, STUDIO_URL, type ToStudio,
} from "./studioBridge";

interface Props {
  /** Another tab is in front: the studio stays loaded (with its undo history) but out of sight. */
  away: boolean;
  /** Changes when Lens Browser's look changes, so the studio's colours follow. */
  themeKey: string;
  /** Parity and tests: keep drafts in memory only, and pretend to save. */
  live: boolean;
  /** One of Lens Browser's shortcuts, pressed while the studio had the keys (STUDIO_KEYS). */
  onKey?: (key: string) => void;
}

export function SiteStudio({ away, themeKey, live, onKey }: Props) {
  const frame = useRef<HTMLIFrameElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const store = useRef<Promise<Record<string, string>> | null>(null);
  const saveT = useRef(0);
  // The drafts waiting for saveT, so closing the tab writes them instead of dropping them.
  const unsaved = useRef<Record<string, string> | null>(null);
  const gate = useRef(NO_PRESS);
  const keyRef = useRef(onKey);
  keyRef.current = onKey;

  const post = (m: ToStudio, transfer: Transferable[] = []) => frame.current?.contentWindow?.postMessage({ lensStudio: 1, ...m }, "*", transfer);

  useEffect(() => {
    store.current = live ? loadStudioStore().catch(() => ({})) : Promise.resolve({});
    const onMessage = (e: MessageEvent) => {
      if (!frame.current || e.source !== frame.current.contentWindow) return;
      const m = parseStudioMessage(e.data);
      if (!m) return;
      if (m.t === "press") {
        gate.current = pressed(gate.current, Date.now(), (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation);
        return;
      }
      if (m.t === "key") return keyRef.current?.(m.key);
      if (m.t === "hello") {
        void store.current?.then((s) => post({ t: "init", store: s, theme: readStudioTheme(box.current ?? document.body) }));
        return;
      }
      if (m.t === "store") {
        void store.current?.then((s) => {
          const r = applyStore(s, m.changes);
          if (r.full) return post({ t: "saved", text: "This design is too big to keep on this PC. Download it to keep a copy." });
          store.current = Promise.resolve(r.store);
          if (!live) return;
          window.clearTimeout(saveT.current);
          unsaved.current = r.store;
          saveT.current = window.setTimeout(() => {
            unsaved.current = null;
            void saveStudioStore(r.store).catch(() => post({ t: "saved", text: "Couldn't keep this design on this PC. Download it to keep a copy." }));
          }, 300);
        });
        return;
      }
      if (m.t === "fetch") {
        const url = studioFile(m.path);
        if (!url) return post({ t: "fetched", id: m.id, ok: false, status: 403 });
        void fetch(url)
          .then(async (r) => {
            const body = await r.arrayBuffer();
            post({ t: "fetched", id: m.id, ok: r.ok, status: r.status, body, type: r.headers.get("content-type") ?? undefined }, [body]);
          })
          .catch(() => post({ t: "fetched", id: m.id, ok: false, status: 404 }));
        return;
      }
      if (m.t === "save") {
        // Only the save a real press of a download button asked for, one at a time (studioBridge.ts takeSave).
        const g = takeSave(gate.current, Date.now());
        gate.current = g.gate;
        if (!g.ok) return post({ t: "saved", text: "Press Download again to save your site." });
        const stem = siteStem(m.name);
        const done = live ? (m.kind === "zip" ? saveSiteZip(stem, toBase64(m.data)) : saveTexts(stem, "", [["html", m.data]]).then((p) => p[0] ?? `${stem}.html`)) : Promise.resolve(`${stem}.${m.kind}`);
        void done
          .then((path) => post({ t: "saved", text: savedNote(path) }))
          .catch((err) => post({ t: "saved", text: String(err || "Couldn't save the site. Try again.") }))
          .finally(() => void (gate.current = { ...gate.current, busy: false }));
      }
    };
    window.addEventListener("message", onMessage);
    return () => {
      window.removeEventListener("message", onMessage);
      window.clearTimeout(saveT.current);
      // The tab closed within a moment of the last change: keep it anyway. Nothing is left on screen to
      // say so if it fails; the change before it is kept.
      if (unsaved.current && live) void saveStudioStore(unsaved.current).catch(quiet);
      unsaved.current = null;
    };
  }, [live]);

  // The studio's colours follow Lens Browser's: its scheme, its finish and the person's accent.
  useEffect(() => {
    if (!box.current) return;
    post({ t: "theme", theme: readStudioTheme(box.current) });
  }, [themeKey]);
  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    if (!mq) return;
    const on = () => box.current && post({ t: "theme", theme: readStudioTheme(box.current) });
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  // The first paint matches the scheme, before the frame has heard from Lens.
  const [src] = React.useState(() => `${STUDIO_URL}?scheme=${readStudioTheme(document.querySelector<HTMLElement>(".lb-root") ?? document.body).dark ? "dark" : "light"}`);

  return (
    <section ref={box} className={`lb-studio${away ? " is-away" : ""}`} aria-label={STUDIO_NAME} aria-hidden={away || undefined}>
      <iframe ref={frame} className="lb-studio-frame" title={STUDIO_NAME} src={src} sandbox={STUDIO_SANDBOX} allow={STUDIO_ALLOW} referrerPolicy="no-referrer" />
    </section>
  );
}
