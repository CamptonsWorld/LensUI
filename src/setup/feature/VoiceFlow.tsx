// Voice setup and tutorial (docs/VOICE.md, "Setting up"): what voice is and how it stays private,
// the speech engine, a microphone check, how to start a command, then try real commands and see
// what you can say. Choices are saved at Finish. Try it turns voice on while it's open, so the
// commands are real; Skip setup puts back exactly what was there before.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { Cpu, Keyboard, ShieldCheck } from "lucide-react";
import { RainbowOrb } from "../Tour";
import { SetupSlides, SlideHead, TryItem, DoneSlide } from "./SetupSlides";
import { VOICE_PAGES, VOICE_TRIES, VOICE_TUTORIAL, matchTry, voiceDraft, voicePatch, voiceRestore, voiceSummary, type VoiceDraft } from "./flows";
import {
  VOICE_EVENTS,
  prettyKeys,
  voiceCommands,
  voiceListMics,
  voiceRunText,
  voiceSetConfig,
  voiceStatus,
  voiceTestMic,
  type VoiceCommandInfo,
  type VoiceConfig,
  type VoiceHeardEvent,
  type VoiceMic,
  type VoiceResultEvent,
  type VoiceStatus,
} from "../../voice/contract";
import { micHeard, offerLine, type DownloadPlan, type VoiceSetupFound } from "../../voice/setupFlow";
import { fillStyle } from "../../ui/motion";
import { oops, quiet } from "../../ui/oops";

export const VoiceFlow: React.FC<{ onClose: () => void; accent?: string }> = ({ onClose, accent }) => {
  const [index, setIndex] = useState(0);
  const [cfg, setCfg] = useState<VoiceConfig | null>(null);
  const before = useRef<VoiceConfig | null>(null);
  const [draft, setDraft] = useState<VoiceDraft>({ start: "ptt", micId: "" });
  const [found, setFound] = useState<VoiceSetupFound | null>(null);
  const [plan, setPlan] = useState<DownloadPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [level, setLevel] = useState(0);
  const [peak, setPeak] = useState(0);
  const [mics, setMics] = useState<VoiceMic[]>([]);
  const [heard, setHeard] = useState("");
  const [result, setResult] = useState("");
  const [tried, setTried] = useState<Set<number>>(new Set());
  const [commands, setCommands] = useState<VoiceCommandInfo[]>([]);
  const turnedOn = useRef(false);
  const micPicked = useRef(false);
  const page = VOICE_PAGES[index].id;
  const eyebrow = (what: string) => `Step ${index + 1} of ${VOICE_PAGES.length} · ${what}`;

  const adopt = (s: VoiceStatus) => {
    setCfg(s.config);
    if (!before.current) {
      before.current = s.config;
      setDraft(voiceDraft(s.config));
    }
  };

  useEffect(() => {
    voiceStatus().then(adopt).catch((e) => setError(String(e)));
    voiceListMics().then((m) => setMics(Array.isArray(m) ? m : [])).catch(quiet);
    voiceCommands().then((c) => setCommands(Array.isArray(c) ? c : [])).catch(quiet);
    invoke<VoiceSetupFound>("voice_setup_find")
      .then(async (f) => {
        setFound(f);
        if (f.downloadIds.length > 0) {
          try {
            setPlan(await invoke<DownloadPlan>("transcribe_setup_plan", { ids: f.downloadIds }));
          } catch {
            /* the offer still works without sizes */
          }
        }
      })
      .catch((e) => setError(String(e)));
    const uns = [
      listen<{ level: number }>(VOICE_EVENTS.level, (e) => setLevel(e.payload.level)),
      listen<VoiceHeardEvent>(VOICE_EVENTS.heard, (e) => setHeard(e.payload.text)),
      listen<VoiceResultEvent>(VOICE_EVENTS.result, (e) => {
        const r = e.payload;
        setResult(r.message && r.message !== r.label ? `${r.label}: ${r.message}` : r.label);
        const i = r.status === "done" ? matchTry(r.heard) : -1;
        if (i >= 0) setTried((s) => new Set(s).add(i));
      }),
    ];
    return () => {
      uns.forEach((u) => u.then((f) => f()).catch(quiet));
      voiceTestMic(false).catch(quiet);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => setPeak((p) => (page === "mic" ? Math.max(p, level) : p)), [level, page]);

  // The microphone test runs only while its page is open. Lens keeps a test open for 8 s, so it is
  // asked again every 5 s: otherwise the bar froze while the person was still on the page.
  useEffect(() => {
    if (page !== "mic") return;
    voiceTestMic(true).catch(oops("start the microphone test"));
    const again = window.setInterval(() => void voiceTestMic(true).catch(quiet), 5000);
    return () => {
      window.clearInterval(again);
      void voiceTestMic(false).catch(quiet);
    };
  }, [page]);

  const engineSet = !!cfg && cfg.whisper_server_path.trim() !== "" && cfg.whisper_model_path.trim() !== "";
  const write = (patch: Partial<VoiceConfig>) => {
    if (!cfg) return Promise.resolve();
    return voiceSetConfig({ ...cfg, ...patch })
      .then((s) => setCfg(s.config))
      .catch(oops("save voice settings"));
  };

  // Try it and What to say use real voice: turn it on with the choices while they're open.
  useEffect(() => {
    if ((page === "try" || page === "say") && engineSet && !turnedOn.current) {
      turnedOn.current = true;
      void write(voicePatch(draft));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, engineSet]);

  const download = async () => {
    if (!found) return;
    setError(null);
    setBusy(true);
    try {
      await invoke("transcribe_setup_download", { ids: found.downloadIds, confirm: true });
      adopt(await invoke<VoiceStatus>("voice_setup_use_found"));
      setFound({ ...found, downloadIds: [] });
    } catch (e) {
      setError(`Couldn't get the speech engine. Check your internet, then try again.\n${String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    // Already on this PC: use what's there (fills in the paths; nothing is downloaded).
    if (page === "engine" && found && found.downloadIds.length === 0 && !engineSet) {
      invoke<VoiceStatus>("voice_setup_use_found").then(adopt).catch((e) => setError(String(e)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, found]);

  // The microphone picked on the mic page is saved at once, so the bar shows that microphone.
  const pickMic = (micId: string) => {
    setDraft((d) => ({ ...d, micId }));
    micPicked.current = true;
    setPeak(0);
    void write({ mic_id: micId });
  };
  const skipAll = () => {
    const b = before.current;
    if ((turnedOn.current || micPicked.current) && b) void write(voiceRestore(b));
    onClose();
  };
  const finish = () => {
    void write(voicePatch(draft, engineSet)).then(onClose);
  };

  const keys = prettyKeys(cfg?.ptt_hotkey ?? "RightCtrl");
  const wake = cfg?.wake_phrase || "Hey Lens";
  const sayHow = (c: string) => (draft.start === "ptt" ? `Hold ${keys} and say “${c}”.` : `Say “${wake}, ${c}”, or hold ${keys} and say it.`);
  const micName = mics.find((m) => m.id === draft.micId)?.name ?? "";
  const groups = useMemo(() => {
    const by = new Map<string, string[]>();
    for (const c of commands) {
      if (c.risk !== "low" || !c.examples?.length) continue;
      const list = by.get(c.group) ?? [];
      if (list.length < 3) list.push(c.examples[0]);
      by.set(c.group, list);
    }
    return [...by.entries()].slice(0, 6);
  }, [commands]);

  return (
    <SetupSlides
      title="Set up voice"
      accent={accent}
      pages={VOICE_PAGES}
      index={index}
      onIndex={setIndex}
      onSkipAll={skipAll}
      onFinish={finish}
      nextLabel={page === "welcome" ? "Let's go" : page === "done" ? "Finish" : undefined}
      skippable={(id) => VOICE_TUTORIAL.has(id)}
    >
      {page === "welcome" && (
        <div className="wiz-slide wiz-split tour-split">
          <div className="wiz-split-text">
            <RainbowOrb size="small" />
            <SlideHead eyebrow="Voice" title="Talk to your PC" lead={`Hold ${keys}, say “open Notepad”, and it opens.`} sub="About 2 minutes. Skip setup and voice stays as it was." />
          </div>
          <ul className="fsu-promises" aria-label="How voice stays private">
            <li>
              <Cpu size={18} aria-hidden />
              <span>
                <b>Heard on this PC</b> Your speech becomes words right here, so it works offline.
              </span>
            </li>
            <li>
              <ShieldCheck size={18} aria-hidden />
              <span>
                <b>Nothing kept</b> Audio is never saved or sent anywhere.
              </span>
            </li>
            <li>
              <Keyboard size={18} aria-hidden />
              <span>
                <b>Listens when you ask</b> Hold a key while you talk, or say a wake phrase. You choose.
              </span>
            </li>
          </ul>
        </div>
      )}

      {page === "engine" && (
        <div className="wiz-slide wiz-split tour-split">
          <div className="wiz-split-text">
            <SlideHead
              eyebrow={eyebrow("Speech engine")}
              title={engineSet ? "The speech engine is ready" : "Get the speech engine"}
              lead={engineSet ? "Everything voice needs is on this PC." : found ? offerLine(found, plan) : "Looking for the speech engine…"}
            />
            {error && (
              <details className="fsu-note">
                <summary>{error.split("\n")[0]}</summary>
                {error.split("\n").slice(1).join(" ")}
              </details>
            )}
            {!engineSet && found && found.downloadIds.length > 0 && (
              <div>
                <button type="button" data-weight="medium" className="cc-btn" disabled={busy || plan?.verified === false} onClick={download}>
                  {busy ? "Downloading…" : "Download it"}
                </button>
              </div>
            )}
          </div>
          {plan && !engineSet && (
            <ul className="fsu-tries" aria-label="What Lens will download">
              {plan.items.map((i) => (
                <TryItem key={i.id} done={false} state="" title={i.label} line={`About ${i.approxMb} MB · ${i.license}`} />
              ))}
            </ul>
          )}
        </div>
      )}

      {page === "mic" && (
        <div className="wiz-slide wiz-split tour-split">
          <div className="wiz-split-text">
            <SlideHead eyebrow={eyebrow("Microphone")} title="Say something" lead="The bar moves when Lens can hear you. Nothing is recorded." sub={micHeard(peak) ? "Lens can hear you." : "Nothing heard yet. Pick another microphone if the bar stays still."} />
          </div>
          <div className="cc-card fsu-card">
            <div className="lvc-meter fsu-meter" role="meter" aria-label="Microphone level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(level * 100)}>
              <span style={fillStyle(level)} />
            </div>
            <label className="fsu-row">
              <span>
                <b>Microphone</b>
              </span>
              <select className="cc-select" value={draft.micId} onChange={(e) => pickMic(e.target.value)}>
                <option value="">Windows default</option>
                {mics.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      )}

      {page === "start" && (
        <div className="wiz-slide wiz-split tour-split">
          <div className="wiz-split-text">
            <SlideHead eyebrow={eyebrow("How to start")} title="How should you start a command?" lead="Hold a key while you talk, or also let Lens listen for a wake phrase." sub="With the wake phrase the microphone stays on and Windows shows its microphone icon." />
          </div>
          <div className="tour-path" role="radiogroup" aria-label="How to start a command">
            {[
              { id: "ptt" as const, label: `Hold ${keys} to talk`, line: "The microphone opens only while you hold the key." },
              { id: "both" as const, label: `Also listen for “${wake}”`, line: "Say the phrase, then your command. The key still works." },
            ].map((o) => (
              <button key={o.id} data-weight="medium" type="button" role="radio" aria-checked={draft.start === o.id} className={`tour-path-btn ${draft.start === o.id ? "is-on" : ""}`} onClick={() => setDraft((d) => ({ ...d, start: o.id }))}>
                <span className="tour-path-title">{o.label}</span>
                <span className="tour-path-desc">{o.line}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {page === "try" && (
        <div className="wiz-slide wiz-split tour-split">
          <div className="wiz-split-text">
            <SlideHead eyebrow={eyebrow("Try it")} title="Try a real command" lead={engineSet ? "Voice is on now. Each one ticks when Lens does it." : "Voice needs the speech engine first. Get it on the Speech engine step, or skip for now."} sub={heard ? `Heard: “${heard}”${result ? ` · ${result}` : ""}` : "Each of these can be undone. Say “undo”."} />
          </div>
          <ul className="fsu-tries">
            {VOICE_TRIES.map((t, i) => (
              <li key={t.say} className={`fsu-try ${tried.has(i) ? "is-done" : ""}`}>
                <span className="fsu-try-text">
                  <b>{sayHow(t.say)}</b>
                </span>
                <button type="button" data-weight="medium" className="cc-btn-ghost" disabled={!engineSet} aria-label={`Run “${t.say}”`} onClick={() => voiceRunText(`Lens, ${t.say}`).catch(oops("run that command"))}>
                  Run it
                </button>
                <span className="fsu-try-state">{tried.has(i) ? "Done" : "Try it"}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {page === "say" && (
        <div className="wiz-slide wiz-split tour-split">
          <div className="wiz-split-text">
            <SlideHead eyebrow={eyebrow("What to say")} title="Things you can say" lead={`Hold ${keys} and say it plainly. Say “help” any time for the full list.`} sub="Closing a window with unsaved work waits for your yes." />
          </div>
          <div className="fsu-say">
            {groups.map(([group, examples]) => (
              <div key={group} className="fsu-say-group">
                <b>{group}</b>
                {examples.map((x) => (
                  <span key={x}>“{x}”</span>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {page === "done" && <DoneSlide
          title={engineSet ? "Voice is ready" : "Voice stays off for now"}
          sub={engineSet ? "Finish saves these. Keys, the wake phrase and every command are in Settings › Hands-free › Voice." : "Finish saves these, but voice needs the speech engine first. Go back to Speech engine, or turn voice on later in Settings › Hands-free › Voice."}
          rows={voiceSummary(draft, keys, wake, micName, engineSet)}
        />}
    </SetupSlides>
  );
};
