// Top Bar indicators for Lens Mobile and camera gestures. Shown only while Lens Mobile is on, or
// while the camera is open for gestures. A click opens where each one is turned off: the phone chip
// Settings › Lens Mobile, the camera chip Settings › Hands-free › Camera gestures. The gesture chip also shows what a gesture just did ("Next desktop"), the moves while
// Lens is awake and pauses (built from the person's map, src/gestures/catalog.ts) and the volume level
// while they pinch and slide.
import React, { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { emit, listen } from "@tauri-apps/api/event";
import { Camera, Smartphone } from "lucide-react";
import { EVENT_GESTURE_STATE, EVENT_MOBILE, mobile, type GestureState, type MobileInfo } from "./api";
import { cueLine, hintLine, type GestureId, type GestureSettings } from "../gestures/catalog";
import { GestureGlyph } from "../gestures/Glyphs";
import { oops, quiet } from "../ui/oops";
import "./mobilePill.css";

const openAt = (tab: string, what: string) => () =>
  invoke("open_surface", { label: "settings" })
    .then(() => emit("lens://settings-tab", tab))
    .catch(oops(`open ${what} settings`));
const open = openAt("mobile", "Lens Mobile");
const openGestures = openAt("handsfree#gestures", "camera gesture");

export const MobilePill: React.FC<{ gestures?: Partial<GestureSettings> | null }> = ({ gestures: g }) => {
  const [info, setInfo] = useState<MobileInfo | null>(null);
  const [gs, setGs] = useState<GestureState>({ watching: false, awake: false });
  const [label, setLabel] = useState<string | null>(null);
  const [fired, setFired] = useState<{ gesture: string; ok: boolean } | null>(null);
  useEffect(() => {
    mobile.status().then(setInfo).catch(quiet);
    const un = listen<MobileInfo>(EVENT_MOBILE, (e) => setInfo(e.payload));
    let t = 0;
    const un2 = listen<GestureState>(EVENT_GESTURE_STATE, (e) => {
      setGs(e.payload);
      if (e.payload.label) {
        setLabel(e.payload.label);
        setFired(e.payload.fired ?? null);
        window.clearTimeout(t);
        t = window.setTimeout(() => {
          setLabel(null);
          setFired(null);
        }, 1800);
      }
    });
    return () => {
      window.clearTimeout(t);
      [un, un2].forEach((u) => u.then((f) => f()).catch(quiet));
    };
  }, []);
  // One line at a time: the level while sliding, what just happened, the hint, or the state.
  const level = typeof gs.level === "number" ? Math.max(0, Math.min(100, Math.round(gs.level))) : null;
  const hint = gs.awake && gs.hint && (g?.hints ?? true) ? hintLine({ map: g?.map, flip: g?.flip, off: g?.off ?? [] }) : "";
  const cue = level === null && !label ? cueLine(gs.cue, { map: g?.map, flip: g?.flip, off: g?.off ?? [] }) : null;
  const text = level !== null ? `Volume ${level} %` : (label ?? cue?.text ?? (hint || (gs.awake ? "Watching" : "Camera")));
  const kind = level !== null ? "level" : label ? (fired && !fired.ok ? "missed" : "label") : cue ? (cue.tone === "missed" ? "missed" : "cue") : hint ? "hint" : "state";
  const glyph = level !== null ? null : label ? (fired?.gesture ?? null) : (cue?.glyph ?? null);
  const aria =
    level !== null
      ? `Camera gestures: volume ${level} %. Open settings`
      : label || cue
        ? `Camera gestures: ${label ?? cue?.text}. Open settings`
        : hint
          ? `Camera gestures: ${hint}. Open settings`
          : gs.awake
            ? "Camera gestures: watching for a gesture. Open settings"
            : "Camera gestures: the camera is on. Open settings";
  return (
    <>
      {gs.watching && (
        <button
          type="button"
          data-weight="medium"
          className={`th-badge lmob-pill lmob-cam ${gs.awake ? "awake" : ""} ${kind === "missed" ? "is-missed" : kind === "label" ? "is-done" : ""}`}
          aria-label={aria}
          onClick={openGestures}
        >
          <Camera size={11} strokeWidth={2.6} aria-hidden />
          {glyph && (
            <span key={`${kind}-${glyph}`} className="lmob-cam-glyph" aria-hidden>
              <GestureGlyph id={glyph as GestureId} size={14} />
            </span>
          )}
          {/* Keyed by kind so a new kind of line fades in (opacity only); the width just changes. */}
          <span key={kind} className={`lmob-cam-text is-${kind}`}>
            {text}
          </span>
          {level !== null && (
            <span className="lmob-cam-level" aria-hidden>
              <span ref={(el) => el?.style.setProperty("--lmob-level", String(level / 100))} />
            </span>
          )}
          {level === null && typeof cue?.progress === "number" && (
            <span className="lmob-cam-level" aria-hidden>
              <span ref={(el) => el?.style.setProperty("--lmob-level", String(cue.progress))} />
            </span>
          )}
        </button>
      )}
      {info?.on && (
        <button
          type="button"
          data-weight="medium"
          className={`th-badge lmob-pill ${info.connected ? "live" : ""}`}
          aria-label={`Lens Mobile is on, ${info.connected} phone(s) connected. Open settings`}
          onClick={open}
        >
          <Smartphone size={11} strokeWidth={2.6} aria-hidden /> {info.connected ? info.connected : ""}
        </button>
      )}
    </>
  );
};

export default MobilePill;
