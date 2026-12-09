// The new tab's own "Customise" key (bottom right, always in view) and the small sheet it opens:
// themes, the backdrop, the stars, and a way into everything else. Campton 2026-12-06: "a very
// obvious way to customise the look of Lens within that area". Every pick lands at once, so the
// page behind the sheet is the preview.
import React, { useEffect, useRef, useState } from "react";
import { Palette, Settings2, X } from "lucide-react";
import type { Appearance } from "./api";
import { BackdropPicker, ThemeGallery } from "./CustomisePanel";
import { Toggle } from "./AiPanel";
import { applyTheme, matchingTheme } from "./themes";
import { activeTheme } from "./palette";
import { newTabOf } from "./newTabPrefs";

interface Props {
  value: Appearance;
  onChange(a: Appearance): void;
  /** Settings › Appearance, for the rest (layout, colours, sections). */
  onMore(): void;
  /** Parity: open the sheet on first draw. */
  open?: boolean;
}

export function NewTabLook({ value: a, onChange, onMore, open: open0 = false }: Props) {
  const [open, setOpen] = useState(open0);
  const box = useRef<HTMLDivElement>(null);
  const n = newTabOf(a);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away, true);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  return (
    <div className="lb-ntl" ref={box}>
      {open ? (
        <div className="lb-ntl-sheet" role="dialog" aria-label="Customise">
          <div className="lb-ntl-head">
            <span className="lb-ntl-title">Customise</span>
            <button type="button" data-weight="light" className="lb-icon-btn" aria-label="Close Customise" onClick={() => setOpen(false)}><X size={14} /></button>
          </div>
          <span className="lb-label">Theme</span>
          <ThemeGallery value={(activeTheme(a) ?? matchingTheme({ ...a, backdrop: a.backdrop ?? "halo" }))?.id ?? null} onPick={(id) => onChange(applyTheme(a, id))} />
          <span className="lb-label">Backdrop</span>
          <BackdropPicker value={a.backdrop ?? "halo"} onChange={(backdrop) => onChange({ ...a, backdrop })} />
          <label className="lb-make-toggle">
            <span className="lb-switch-text">Stars that follow your pointer</span>
            <Toggle on={n.space} label="Stars that follow your pointer" onChange={(space) => onChange({ ...a, newtab: { ...n, space } })} />
          </label>
          <label className="lb-make-toggle">
            <span className="lb-switch-text">Colours of today's weather</span>
            <Toggle on={n.weatherLook} label="Colours of today's weather" onChange={(weatherLook) => onChange({ ...a, newtab: { ...n, weatherLook } })} />
          </label>
          <button type="button" data-weight="medium" className="lb-btn lb-btn-sm lb-ntl-more" onClick={() => { setOpen(false); onMore(); }}>
            <Settings2 size={13} /> More in Settings
          </button>
        </div>
      ) : null}
      <button type="button" data-weight="heavy" className="lb-ntl-key" aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen((o) => !o)}>
        <Palette size={15} /> Customise
      </button>
    </div>
  );
}
