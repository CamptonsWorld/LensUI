/**
 * Settings › Appearance › Interactive wallpapers: the 13 interactive wallpapers, each one a still
 * until you point at it (one live preview at a time, so Settings never holds a pile of GPU
 * contexts), its own choices, "Set as wallpaper" with Undo, and the way into Backdrop Lab for
 * looks you make yourself. docs/plans/interactive-wallpapers.md
 */
import React, { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { ExternalLink, Monitor } from "lucide-react";
import { Button, Toggle } from "../../../ui";
import { oops } from "../../../ui/oops";
import type { WallpaperState } from "../../../surfaces/wallpaperTypes";
import { PlaygroundView } from "../../PlaygroundView";
import { normaliseOptions, type SceneOptions, type SettingField } from "../../types";
import { WONDER_SCENES, wonderById } from "..";
import { playWonder, restoreWonder } from "../apply";
import { setPendingStudioView } from "../../../wallpapers/open";
import "./wonders.css";

const still = (id: string) => `/wallpapers/interactive/${id}.jpg`;

function Field({ f, value, onChange }: { f: SettingField; value: SceneOptions[string]; onChange: (v: SceneOptions[string]) => void }) {
  if (f.type === "text") return null;
  if (f.type === "toggle")
    return (
      <div className="wn-field wn-inline">
        <div>
          <div className="cc-label">{f.label}</div>
          {f.hint && <div className="cc-desc">{f.hint}</div>}
        </div>
        <Toggle label={f.label} checked={!!value} onChange={(on) => onChange(on)} />
      </div>
    );
  if (f.type === "choice")
    return (
      <div className="wn-field">
        <div className="cc-label">{f.label}</div>
        <div className="wn-chips" role="radiogroup" aria-label={f.label}>
          {f.options.map((o) => (
            <button key={o.id} type="button" role="radio" data-weight="light" aria-checked={value === o.id} className={`wn-chip ${value === o.id ? "on" : ""}`} onClick={() => onChange(o.id)}>
              {o.label}
            </button>
          ))}
        </div>
      </div>
    );
  return (
    <div className="wn-field">
      <div className="cc-label">{f.label}</div>
      <input className="cc-range" type="range" min={f.min} max={f.max} step={f.step} value={Number(value)} aria-label={f.label} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  );
}

export const WondersCard: React.FC = () => {
  const [state, setState] = useState<WallpaperState | null>(null);
  const [selected, setSelected] = useState<string>(WONDER_SCENES[0].id);
  const [live, setLive] = useState(false);
  const [note, setNote] = useState<{ text: string; undo?: () => void } | null>(null);

  const refresh = useCallback(() => {
    invoke<WallpaperState>("get_wallpaper_state_cmd")
      .then((s) => {
        setState(s);
        // Open on the one that's playing.
        setSelected((cur) => (cur === WONDER_SCENES[0].id && wonderById(s.settings.scene) ? s.settings.scene : cur));
      })
      .catch(oops("read the wallpaper settings"));
  }, []);
  useEffect(() => {
    refresh();
    const un = listen("lens://wallpaper-changed", () => refresh());
    return () => void un.then((f) => f());
  }, [refresh]);

  const scene = wonderById(selected) ?? WONDER_SCENES[0];
  const settings = state?.settings;
  const options = normaliseOptions(scene, settings?.sceneOptions?.[scene.id]);
  const playing = !!settings?.enabled && settings.scene === scene.id;

  const setOption = async (key: string, v: SceneOptions[string]) => {
    try {
      // Read what's saved now, change only this scene's options, and save (another window may
      // have changed something else since this card loaded).
      const now = (await invoke<WallpaperState>("get_wallpaper_state_cmd")).settings;
      const all = (now.sceneOptions ?? {}) as Record<string, SceneOptions>;
      const next = { ...now, sceneOptions: { ...all, [scene.id]: { ...normaliseOptions(scene, all[scene.id]), [key]: v } } };
      const res = await invoke<WallpaperState>("set_wallpaper_settings_cmd", { settings: next });
      if (res) setState(res);
    } catch (e) {
      oops(`change ${scene.name}`)(e);
    }
  };

  const setWallpaper = () =>
    playWonder(scene.id)
      .then((prev) => {
        setNote({ text: `${scene.name} is on your desktop.`, undo: () => restoreWonder(prev).catch(oops("undo the wallpaper change")) });
        refresh();
      })
      .catch((e) => setNote({ text: String(e) }));

  const credit = scene.meta.credit;
  return (
    <div className="cc-card wn-card">
      <div className="wn-top">
        <div
          className="wn-preview"
          onPointerEnter={() => setLive(true)}
          onPointerLeave={() => setLive(false)}
          onFocus={() => setLive(true)}
          onBlur={() => setLive(false)}
        >
          <img src={still(scene.id)} alt="" className="wn-still" />
          {live && <PlaygroundView key={scene.id} sceneId={scene.id} options={options} preview fps={30} dprCap={1} seed={7} domInput className="wn-live" />}
          {!live && <span className="wn-hint">Point here to try it</span>}
        </div>
        <div className="wn-side">
          <div className="cc-label wn-name">{scene.name}</div>
          <div className="cc-desc">{scene.blurb}</div>
          {credit && (
            <div className="cc-desc wn-credit">
              From{" "}
              <a href={credit.url} target="_blank" rel="noreferrer">
                {credit.name}
              </a>{" "}
              ({credit.licence === "Apache-2.0" ? "Apache 2.0" : credit.licence})
            </div>
          )}
          <div className="wn-row">
            <Button size="sm" variant="primary" disabled={playing} onClick={setWallpaper}>
              <Monitor size={13} aria-hidden /> {playing ? "On your desktop" : "Set as wallpaper"}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => { setPendingStudioView("backdrop"); invoke("open_surface", { label: "studio" }).catch(oops("open Backdrop Lab")); }}>
              <ExternalLink size={13} aria-hidden /> Make your own
            </Button>
          </div>
          {note && (
            <div className="wn-note" role="status">
              {note.text}
              {note.undo && (
                <Button
                  size="sm"
                  onClick={() => {
                    note.undo?.();
                    setNote(null);
                  }}
                >
                  Undo
                </Button>
              )}
            </div>
          )}
          <div className="wn-fields">
            {scene.settings.map((f) => (
              <Field key={f.key} f={f} value={options[f.key]} onChange={(v) => void setOption(f.key, v)} />
            ))}
          </div>
        </div>
      </div>
      <div className="wn-grid" role="radiogroup" aria-label="Interactive wallpapers">
        {WONDER_SCENES.map((w) => {
          const on = !!settings?.enabled && settings.scene === w.id;
          return (
            <button
              key={w.id}
              type="button"
              role="radio"
              data-weight="medium"
              aria-checked={w.id === scene.id}
              aria-label={`${w.name}${on ? " (on your desktop)" : ""}`}
              className={`wn-tile ${w.id === scene.id ? "sel" : ""}`}
              onClick={() => {
                setSelected(w.id);
                setNote(null);
              }}
            >
              <img src={still(w.id)} alt="" loading="lazy" className="wn-thumb" />
              <span className="wn-tile-name">
                {w.name}
                {on && <span className="wn-dot" aria-hidden />}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
