// Make it yours › Your looks: save the browser's look as a `.lenstheme` file, put a saved look back
// on (with Undo), and share a copy as a file. The same files hold desktop, Dock and wallpaper looks;
// a file shows here when it carries a browser look. Plan: docs/plans/browser-layouts.md.
import React, { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { FolderOpen, Share2, Undo2 } from "lucide-react";
import type { Appearance } from "./api";
import { browserFromPart, browserPart } from "./lookFile";
import { themeParts, type LensThemeFile } from "../themes/lenstheme";
import { oops } from "./oops";

interface Saved {
  name: string;
  parts: string[];
  file: Record<string, unknown>;
}

const PART_NAMES: Record<string, string> = { desktop: "Desktop", dock: "Dock", browser: "Browser", wallpaper: "Wallpaper" };

export function BrowserLooks({ value, onChange }: { value: Appearance; onChange(a: Appearance): void }) {
  const [saved, setSaved] = useState<Saved[]>([]);
  const [name, setName] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ name: string; prev: Appearance } | null>(null);

  const refresh = useCallback(async () => {
    try {
      const files = await invoke<{ name: string }[]>("list_theme_files_cmd");
      const rows: Saved[] = [];
      for (const f of Array.isArray(files) ? files : []) {
        try {
          const file = JSON.parse(await invoke<string>("read_theme_file_cmd", { name: f.name }));
          const parts = themeParts(file);
          if (parts.includes("browser")) rows.push({ name: f.name, parts, file });
        } catch {
          // A file that can't be read or parsed just isn't listed.
        }
      }
      setSaved(rows);
    } catch {
      setSaved([]);
    }
  }, []);
  useEffect(() => void refresh(), [refresh]);

  const fileFor = (n: string): LensThemeFile => ({ lenstheme: 1, name: n, browser: browserPart(value) as unknown as Record<string, unknown> });

  const save = async () => {
    const n = name.trim();
    if (!n) return;
    // A theme with this name already (a desktop theme, say): add the browser part to it, never replace it.
    let existing: Record<string, unknown> | null = null;
    try {
      const old = JSON.parse(await invoke<string>("read_theme_file_cmd", { name: n }));
      if (old && typeof old === "object" && !Array.isArray(old)) existing = old;
    } catch {
      // No file by that name yet.
    }
    try {
      const file = existing ? { ...existing, ...fileFor(n), name: (existing.name as string) || n } : fileFor(n);
      await invoke("save_theme_file_cmd", { name: n, json: JSON.stringify(file, null, 2) });
      setName("");
      setNote(existing ? `Added this look to your theme “${n}”. Its other parts are as they were.` : `Saved “${n}”. It's with your Lens themes too.`);
      void refresh();
    } catch (e) {
      setNote(`Couldn't save “${n}”. Try another name. (${String(e)})`);
    }
  };

  const use = (row: Saved) => {
    try {
      const next = browserFromPart(row.file.browser, value);
      setUndo({ name: row.name, prev: value });
      onChange(next);
      setNote(null);
    } catch (e) {
      setNote(e instanceof Error ? e.message : String(e));
    }
  };

  const share = (n: string, file: unknown) =>
    void invoke<string | null>("save_lenstheme_dialog_cmd", { suggestedName: n, content: JSON.stringify(file, null, 2) })
      .then((path) => path && setNote(`Saved a copy to ${path}. Send it to anyone with Lens. They add it in Lens themes.`))
      .catch(oops("save a copy of the look"));

  return (
    <div className="lb-looks">
      <form className="lb-looks-save" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <input className="lb-input lens-pill-input is-small" value={name} maxLength={40} placeholder="Name this look" aria-label="Look name" onChange={(e) => setName(e.target.value)} />
        <button data-weight="heavy" type="submit" className="lb-btn lb-btn-sm lb-btn-primary" disabled={!name.trim()}>Save look</button>
        <button data-weight="medium" type="button" className="lb-btn lb-btn-sm" onClick={() => share(name.trim() || "My Lens Browser look", fileFor(name.trim() || "My Lens Browser look"))}><Share2 size={13} /> Share</button>
      </form>
      {undo ? (
        <p className="lb-looks-note" role="status">
          Using “{undo.name}”.
          <button data-weight="light" className="lb-chip" onClick={() => { onChange(undo.prev); setUndo(null); }}><Undo2 size={12} /> Undo</button>
        </p>
      ) : null}
      {note ? <p className="lb-looks-note" role="status">{note}</p> : null}
      {saved.length ? (
        <ul className="lb-looks-list" aria-label="Your looks">
          {saved.map((row) => (
            <li key={row.name} className="lb-looks-row">
              <span className="lb-looks-name">{row.name}<small className="lb-dim">{row.parts.map((p) => PART_NAMES[p] ?? p).join(" · ")}</small></span>
              <button data-weight="medium" className="lb-btn lb-btn-sm" onClick={() => use(row)}>Use</button>
              <button data-weight="medium" className="lb-icon-btn sm" aria-label={`Share ${row.name}`} onClick={() => share(row.name, row.file)}><Share2 size={13} /></button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="lb-hint">Looks you save show up here.</p>
      )}
      <button data-weight="light" className="lb-chip lb-looks-folder" onClick={() => void invoke("open_themes_folder_cmd").catch(oops("open the themes folder"))}><FolderOpen size={12} /> Themes folder</button>
    </div>
  );
}
