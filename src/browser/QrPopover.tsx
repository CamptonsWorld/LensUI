// "QR code for this page" (docs/plans/find-and-share.md): point a phone at it and the page opens
// there, with no account or sync. Opened from the page's right-click menu. A small pop-out in the
// top right of the page: the code on a white tile (phones read black on white in any theme), the
// site under it, and Copy image / Save. Esc, the × or a click outside closes it.
import React, { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Copy, Download, X } from "lucide-react";
import { glideIn } from "../ui/motion";
import { saveTexts } from "./api";
import { hostOf } from "./model";
import { qrEncode, qrFileStem, qrPath, qrSvg } from "./qr";

/** Draws the code as a PNG (Copy image puts a picture on the clipboard, not SVG text). */
async function qrPng(svg: string, px: number): Promise<Blob> {
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = px;
  c.height = px;
  const g = c.getContext("2d");
  if (!g) throw new Error("no canvas");
  g.imageSmoothingEnabled = false;
  g.drawImage(img, 0, 0, px, px);
  return new Promise((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error("no image"))), "image/png"));
}

export function QrPopover({ url, title, live, onClose, flash }: { url: string; title: string; live: boolean; onClose: () => void; flash: (msg: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const qr = useMemo(() => qrEncode(url), [url]);
  const border = 4;
  const n = qr ? qr.size + border * 2 : 0;

  useLayoutEffect(() => {
    glideIn(ref.current, { x: 6, y: -6, scale: 0.96, opacity: 0 }, { duration: "pop" });
    // The pop-out takes the keyboard (Tab reaches Copy image and Save; Esc closes) without a ring on open.
    ref.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onClose(); } };
    const down = (e: PointerEvent) => { if (ref.current && !e.composedPath().includes(ref.current)) onClose(); };
    window.addEventListener("keydown", key, true);
    window.addEventListener("pointerdown", down, true);
    return () => { window.removeEventListener("keydown", key, true); window.removeEventListener("pointerdown", down, true); };
  }, [onClose]);

  const copy = async () => {
    if (!qr) return;
    try {
      const png = await qrPng(qrSvg(qr, { px: n * 10 }), n * 10);
      await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
      flash("QR code copied.");
    } catch {
      flash("Couldn't copy the QR code. Try Save instead.");
    }
  };
  const save = async () => {
    if (!qr) return;
    if (!live) return flash("Saved to Downloads.");
    try {
      await saveTexts(qrFileStem(url), url, [["svg", qrSvg(qr)]]);
      flash("Saved to Downloads.");
    } catch (e) {
      flash(String(e).replace(/^Error:\s*/, "") || "Couldn't save the QR code. Try again.");
    }
  };

  return (
    <div ref={ref} className="lb-qr" role="dialog" aria-label="QR code for this page" tabIndex={-1}>
      <div className="lb-qr-head">
        <span>QR code for this page</span>
        <button data-weight="medium" className="lb-icon-btn sm" aria-label="Close QR code" onClick={onClose}><X size={12} /></button>
      </div>
      {qr ? (
        <svg className="lb-qr-code" viewBox={`0 0 ${n} ${n}`} role="img" aria-label={`QR code for ${title.trim() || hostOf(url) || url}`} shapeRendering="crispEdges">
          <rect width={n} height={n} fill="#ffffff" />
          <path d={qrPath(qr, border)} fill="#000000" />
        </svg>
      ) : (
        <p className="lb-qr-none">This address is too long for a QR code.</p>
      )}
      <p className="lb-qr-site lb-mono">{hostOf(url) || url}</p>
      <div className="lb-qr-actions">
        <button data-weight="medium" className="lb-btn lb-btn-sm" disabled={!qr} onClick={() => void copy()}><Copy size={14} /> Copy image</button>
        <button data-weight="medium" className="lb-btn lb-btn-sm" disabled={!qr} onClick={() => void save()}><Download size={14} /> Save</button>
      </div>
    </div>
  );
}
