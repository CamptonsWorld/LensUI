// "Choose a picture" on an app's page: the person's own thumbnail for the app (pictures.ts). When
// the project publishes no screenshots, it says so and offers the same button.
import { ImagePlus, X } from "lucide-react";
import { useRef, useState } from "react";
import { clearPicture, pictureFromFile, savePicture, usePicture } from "./pictures";
import type { CatalogApp } from "./types";

export function PicturePicker({ app }: { app: CatalogApp }) {
  const mine = usePicture(app.id);
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const none = !mine && app.media.screenshots.length === 0 && !app.media.loop;
  const pick = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      savePicture(app.id, await pictureFromFile(file));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <div className={`la-picture${none ? " is-empty" : ""}`}>
      {none && <p className="la-picture-note">{app.name} hasn't published screenshots. Choose a picture and it shows here and on its card.</p>}
      <div className="la-picture-keys">
        <button type="button" className="lens-key la-picture-key" data-weight="medium" onClick={() => input.current?.click()}>
          <ImagePlus size={15} strokeWidth={2.4} aria-hidden="true" />
          {mine ? "Change picture" : "Choose a picture"}
        </button>
        {mine && (
          <button type="button" className="lens-key la-picture-key" data-weight="medium" onClick={() => clearPicture(app.id)} aria-label={`Remove your picture for ${app.name}`}>
            <X size={15} strokeWidth={2.4} aria-hidden="true" />
            Remove picture
          </button>
        )}
      </div>
      {error && <p className="la-picture-note la-warn-inline" role="alert">{error}</p>}
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        hidden
        aria-label={`Picture for ${app.name}`}
        onChange={(e) => {
          void pick(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </div>
  );
}
