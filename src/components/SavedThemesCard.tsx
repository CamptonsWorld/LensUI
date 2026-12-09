import React, { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { LensConfig } from "../types/lens";
import { exportLensTheme, exportLensThemeAsCustomPack, importLensTheme } from "../themes/lenstheme";
import { applyThemeFileBackdrop } from "../studio/backdrop/apply";
import { oops } from "../ui/oops";
import { browserState, DEFAULT_APPEARANCE, settingsPatch } from "../browser/api";
import { diffSettings } from "../browser/settingsSave";
import { browserFromPart, browserPart } from "../browser/lookFile";

/** Puts a theme file's browser look on Lens Browser, keeping what's personal (lookFile.ts). */
async function applyBrowserLook(part: unknown): Promise<void> {
  const view = await browserState();
  const cur = { ...DEFAULT_APPEARANCE, ...(view.state.settings.appearance ?? {}) };
  // Only the look goes to the browser: its other settings are left as they are right now.
  const patch = diffSettings(view.state.settings, { ...view.state.settings, appearance: browserFromPart(part, cur) });
  if (patch) await settingsPatch(patch);
}

interface ThemeFileInfo {
  name: string;
  path: string;
}

interface Props {
  config: LensConfig;
  onUpdateConfig: (next: LensConfig) => Promise<void> | void;
}

/** Save the current look as a `.lenstheme` file, and apply, share or remove saved ones. */
export const SavedThemesCard: React.FC<Props> = ({ config, onUpdateConfig }) => {
  const [files, setFiles] = useState<ThemeFileInfo[]>([]);
  const [name, setName] = useState("");
  // Optional: a surface color of the user's own turns the saved look into a custom pack.
  const [surface, setSurface] = useState("");
  const [status, setStatus] = useState<string | null>(null);

  const refresh = useCallback(() => {
    invoke<ThemeFileInfo[]>("list_theme_files_cmd")
      .then(setFiles)
      .catch(() => setFiles([]));
  }, []);

  useEffect(refresh, [refresh]);

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const base = surface.trim();
    if (base && !/^#[0-9a-fA-F]{6}$/.test(base)) {
      setStatus("Surface color must look like #1A1B26.");
      return;
    }
    try {
      const file = base
        ? exportLensThemeAsCustomPack(config, trimmed, { label: trimmed, base })
        : exportLensTheme(config, trimmed);
      // The whole look travels: desktop, Dock and (when Lens Browser has settings) the browser.
      const browser = await browserState().then((v) => browserPart({ ...DEFAULT_APPEARANCE, ...(v.state.settings.appearance ?? {}) }), () => null);
      await invoke("save_theme_file_cmd", { name: trimmed, json: JSON.stringify(browser ? { ...file, browser } : file) });
      setStatus(base ? `Saved "${trimmed}" as your own pack. Press Apply to use it.` : `Saved "${trimmed}".`);
      setName("");
      setSurface("");
      refresh();
    } catch (e) {
      setStatus(`Couldn't save: ${String(e)}`);
    }
  };

  const apply = async (file: ThemeFileInfo) => {
    try {
      const raw = await invoke<string>("read_theme_file_cmd", { name: file.name });
      const parsed = JSON.parse(raw);
      await onUpdateConfig(importLensTheme(config, parsed));
      const live = await applyThemeFileBackdrop(parsed).catch(() => false);
      // A browser look in the file goes to Lens Browser's own settings.
      const browser = parsed?.browser ? await applyBrowserLook(parsed.browser).then(() => "on", () => "failed") : "none";
      setStatus(`Applied “${file.name}”${live ? " with its live backdrop" : ""}${browser === "on" ? " and its Lens Browser look" : ""}.${browser === "failed" ? " Its Lens Browser look didn't go on; open Lens Browser and try again." : ""}`);
    } catch (e) {
      setStatus(`Couldn't apply "${file.name}": ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const remove = async (file: ThemeFileInfo) => {
    try {
      await invoke("delete_theme_file_cmd", { name: file.name });
      setStatus(`Removed "${file.name}".`);
      refresh();
    } catch (e) {
      setStatus(`Couldn't remove: ${String(e)}`);
    }
  };

  return (
    <div className="cc-card">
      <div className="cc-label">Saved themes</div>
      <div className="cc-desc">
        Save your current look as a .lenstheme file. Add a surface color to make it a pack of your own.
        To use someone else's theme, drop their file into the themes folder and press Refresh.
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <input
          className="cc-input"
          style={{ flex: "1 1 160px", minWidth: 0 }}
          placeholder="Name this look"
          aria-label="Name this look"
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") save();
          }}
        />
        <input
          className="cc-input"
          style={{ width: 118 }}
          placeholder="Surface #hex"
          aria-label="Optional surface color for a pack of your own"
          value={surface}
          maxLength={7}
          onChange={(e) => setSurface(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") save();
          }}
        />
        <button data-weight="medium" type="button" className="cc-btn" onClick={save}>
          Save
        </button>
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <button data-weight="medium" type="button" className="cc-btn-ghost" onClick={refresh}>
          Refresh
        </button>
        <button data-weight="medium"
          type="button"
          className="cc-btn-ghost"
          onClick={() => invoke("open_themes_folder_cmd").catch(oops("open the themes folder"))}
        >
          Open Folder
        </button>
      </div>

      {files.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {files.map((f) => (
            <div key={f.path} className="cc-row" style={{ padding: "6px 0" }}>
              <span className="cc-label">{f.name}</span>
              <div style={{ display: "flex", gap: 8 }}>
                <button data-weight="medium" type="button" className="cc-btn" onClick={() => apply(f)}>
                  Apply
                </button>
                <button data-weight="medium" type="button" className="cc-btn-ghost" onClick={() => remove(f)}>
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {status && <div className="cc-desc">{status}</div>}
    </div>
  );
};
