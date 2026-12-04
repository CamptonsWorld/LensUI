// Themes: Lens's twelve featured looks, each a miniature desktop painted from the look's own pack
// (the theme gallery's PackPreview, no screenshots). Applying a look needs the window's settings
// and the gallery's one apply-with-Undo path (ThemeTab: chooseTheme + applyFeaturedLook), which
// lives in Settings. This window doesn't hold the settings, so each look opens Settings ›
// Appearance › Choose a theme instead of writing settings a second way (docs/plans/plugins.md §5.4).
import { useMemo } from "react";
import { PackPreview } from "../components/ThemeGallery";
import { storeLooks, type StoreLook } from "../store/extras";
import { openSettingsAt } from "../update/useLensUpdate";

/** Settings › Appearance › Choose a theme. */
export const openThemesInSettings = (): Promise<void> => openSettingsAt("appearance#choose");

/** One look: its painted preview, its name, its one line and the door to use it. */
export function LookTile({ look }: { look: StoreLook }) {
  return (
    <div className="la-look" role="listitem" data-look-id={look.id}>
      <div className="la-look-preview">
        <PackPreview pack={look.pack} accent={look.pack.accent} height={92} />
      </div>
      <div className="la-look-body">
        <span className="la-look-name">{look.name}</span>
        <span className="la-look-line">{look.line}</span>
      </div>
      <button type="button" className="la-pill la-look-btn" data-weight="medium" aria-label={`Open ${look.name} in Settings, Appearance`} onClick={() => void openThemesInSettings()}>
        Open in Settings
      </button>
    </div>
  );
}

/** A small look for the Overview: preview and name; pressing it goes to Themes. */
export function LookChip({ look, onOpen }: { look: StoreLook; onOpen: () => void }) {
  return (
    <button type="button" className="la-look la-look-compact" role="listitem" data-look-id={look.id} data-weight="heavy" aria-label={`${look.name}. ${look.line}`} onClick={onOpen}>
      <span className="la-look-preview">
        <PackPreview pack={look.pack} accent={look.pack.accent} height={64} />
      </span>
      <span className="la-look-name">{look.name}</span>
    </button>
  );
}

export function Themes() {
  const looks = useMemo(() => storeLooks(), []);
  return (
    <div className="la-sect">
      <p className="la-sect-lede">
        A look sets Lens's colours, glass and window buttons together. Open one in Settings › Appearance. Undo is right there.
      </p>
      <div className="la-looks" role="list" aria-label="Looks">
        {looks.map((l) => (
          <LookTile key={l.id} look={l} />
        ))}
      </div>
      <div className="la-fine">A look never changes your Dock. More themes are in Settings › Appearance.</div>
    </div>
  );
}
