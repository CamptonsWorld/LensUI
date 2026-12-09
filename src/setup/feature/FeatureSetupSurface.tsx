// The feature setup window (`?surface=featuresetup`, docs/SETUP.md "Feature setups"): full-screen
// slides that turn on one feature. Settings opens it when you switch camera gestures, voice or
// Lens Mobile on for the first time, and from each feature's "Run setup again"; Lens Feeds opens the Feeds &
// Messages setup from its empty column.
import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useLensState } from "../../hooks/useLensState";
import { ToastHost } from "../../ui/Toast";
import { useSurfaceExitAck } from "../../ui/motion/useSurfaceTransition";
import { quiet } from "../../ui/oops";
import { GesturesFlow } from "./GesturesFlow";
import { VoiceFlow } from "./VoiceFlow";
import { SocialFlow } from "./SocialFlow";
import { MobileFlow } from "./MobileFlow";
import { packById } from "../../themes/packs";
import { continueLater } from "../queue";
import type { LensConfig, WindowsThemeInfo } from "../../types/lens";
import "../../components/VoiceCard.css";

type Flow = "gestures" | "calibrate" | "voice" | "social" | "mobile";
const asFlow = (f: string): Flow => (f === "voice" || f === "calibrate" || f === "social" || f === "mobile" ? f : "gestures");

export function FeatureSetupSurface() {
  const { config, winTheme, updateConfig } = useLensState();
  useSurfaceExitAck("featuresetup");
  const [flow, setFlow] = useState<Flow | null>(null);
  // A fresh run each time the window opens.
  const [run, setRun] = useState(0);

  useEffect(() => {
    invoke<string>("feature_setup_flow")
      .then((f) => setFlow(asFlow(f)))
      .catch(() => setFlow("gestures"));
    const un = listen<string>("lens://featuresetup/open", (e) => {
      setFlow(asFlow(e.payload));
      setRun((r) => r + 1);
    });
    return () => void un.then((f) => f()).catch(quiet);
  }, []);

  const close = () => {
    // Lens setup may have queued more setups ("Set up after this"): the next one opens once this
    // window is out of the way (src/setup/queue.ts). Nothing is queued when opened from Settings.
    invoke("hide_surface", { label: "featuresetup" })
      .catch(quiet)
      .finally(() => window.setTimeout(continueLater, 350));
    setRun((r) => r + 1);
  };

  if (!config || !flow) return <div className="wiz wiz-full" aria-busy="true" />;
  return (
    <>
      {flow === "gestures" || flow === "calibrate" ? (
        <GesturesFlow key={`${flow}${run}`} mode={flow === "calibrate" ? "calibrate" : "setup"} config={config} accent={accentOf(config, winTheme)} save={(next) => void updateConfig(next)} onClose={close} />
      ) : flow === "mobile" ? (
        <MobileFlow key={`m${run}`} accent={accentOf(config, winTheme)} onSaved={(on, level) => void updateConfig({ ...config, mobile: { ...config.mobile, enabled: on, level } })} onClose={close} />
      ) : flow === "social" ? (
        <SocialFlow key={`s${run}`} accent={accentOf(config, winTheme)} onClose={close} />
      ) : (
        <VoiceFlow key={`v${run}`} accent={accentOf(config, winTheme)} onClose={close} />
      )}
      <ToastHost />
    </>
  );
}

/** The accent Lens setup would wear: the person's own, the Windows one, or the look's. */
function accentOf(c: LensConfig, w: WindowsThemeInfo | null | undefined): string | undefined {
  const t = c.theme;
  if (t.accentMode === "custom") return t.customAccent;
  if (t.accentMode === "windows") return w?.accentHex;
  return packById(t.preset)?.accent ?? w?.accentHex;
}

export default FeatureSetupSurface;
