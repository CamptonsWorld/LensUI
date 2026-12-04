// The `petchat` window (docs/plans/pets.md §10.3): a small chat that belongs to the pet. It opens beside the pet
// from its menu. Talk to Lens (the AI picked in Lens Magic, words only) or, with AI apps allowed to connect, to the
// apps connected to Lens (they read with lens_pet_listen and answer with lens_pet_say). The conversation is kept in
// memory by Lens (src-tauri/src/pets/chat.rs); this page only shows it and streams Lens's answer.

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { ArrowUp, X } from "lucide-react";
import type { PetSettings, PetSpec } from "../pets/types";
import { STARTER_PETS, starterById } from "../pets/art/starters";
import { sanitizePetSpec } from "../pets/art/validate";
import { PetCanvas } from "../pets/studio/PetCanvas";
import { askPetAi } from "../pets/studio/askAi";
import { aiConfigured, petSettingsOf } from "../pets/studio/studio";
import { addMessage, cantAnswerLine, emptyLine, isChatMessage, lensAsk, MAX_TEXT, sendsOnKey, type ChatMessage, type ChatTo } from "../pets/chat/chat";
import { emitPresence } from "../lensmagic/agent/presence";
import type { ProviderInfo } from "../ai/contract";
import { Button, IconButton, Segmented } from "../ui";
import { useLensState, useSurfaceGlide } from "../hooks/useLensState";
import { quiet } from "../ui/oops";
import "../pets/studio/studio.css";
import "./PetChatSurface.css";

const TALK_TO: { id: ChatTo; label: string }[] = [
  { id: "lens", label: "Lens" },
  { id: "apps", label: "Connected apps" },
];

/** The pet's face for the header: the adopted pet, checked by the same gate as every import. */
async function loadPet(active: string | null): Promise<PetSpec> {
  if (active) {
    const shelf = await invoke<unknown[]>("pet_list").catch(() => [] as unknown[]);
    const raw = shelf.find((p) => !!p && typeof p === "object" && (p as { id?: unknown }).id === active);
    if (raw) {
      const r = sanitizePetSpec(raw);
      if ("spec" in r) return r.spec;
    }
    const s = starterById(active);
    if (s) return s;
  }
  return STARTER_PETS[0];
}

export const PetChatSurface: React.FC = () => {
  const phase = useSurfaceGlide("petchat");
  const { config } = useLensState();
  const settings = petSettingsOf(config?.pet as Partial<PetSettings> | undefined);
  const aiOn = aiConfigured(config?.ai as { enabled?: boolean; provider?: string } | undefined);
  const mcpOn = !!(config as { mcp?: { enabled?: boolean } } | null)?.mcp?.enabled;

  const [pet, setPet] = useState<PetSpec>(STARTER_PETS[0]);
  const [log, setLog] = useState<ChatMessage[]>([]);
  const [to, setTo] = useState<ChatTo>("lens");
  const [text, setText] = useState("");
  const [streaming, setStreaming] = useState<string | null>(null);
  const [consent, setConsent] = useState<{ label: string; answer: (ok: boolean) => void } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const logRef = useRef(log);
  logRef.current = log;

  useEffect(() => {
    void loadPet(settings.active).then(setPet);
  }, [settings.active]);

  // Connected apps only while AI apps may connect.
  useEffect(() => {
    if (!mcpOn && to === "apps") setTo("lens");
  }, [mcpOn, to]);

  const load = useCallback(() => {
    invoke<unknown[]>("pet_chat_history")
      .then((rows) => setLog((rows ?? []).filter(isChatMessage)))
      .catch(quiet);
  }, []);

  useEffect(() => {
    load();
    // Placed beside the pet once built (a window being built misses the first placement).
    invoke("pet_chat_anchor").catch(quiet);
    const uns = [
      listen<unknown>("pet://chat", (e) => {
        const p = e.payload as { cleared?: boolean };
        if (p && p.cleared) return setLog([]);
        if (isChatMessage(e.payload)) {
          const m = e.payload;
          setLog((l) => addMessage(l, m));
          // An app answered: talk back to it by default.
          if (m.from === "app") setTo("apps");
        }
      }),
      listen("lens://surface-glide", (e) => {
        const p = e.payload as { label?: string; state?: string };
        if (p?.label === "petchat" && p.state === "pre") {
          load();
          window.setTimeout(() => inputRef.current?.focus(), 60);
        }
      }),
    ];
    return () => uns.forEach((u) => void u.then((f) => f()).catch(quiet));
  }, [load]);

  // Newest at the bottom, always in view.
  useLayoutEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [log, streaming, consent]);

  const close = useCallback(() => {
    invoke("hide_surface", { label: "petchat" }).catch(quiet);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  const busy = streaming !== null;
  const blocked = cantAnswerLine(to, aiOn, mcpOn);

  const send = async () => {
    const words = text.trim().slice(0, MAX_TEXT);
    if (!words || busy || blocked) return;
    setError(null);
    const before = logRef.current;
    const sent = await invoke<ChatMessage>("pet_chat_send", { text: words, to }).catch((e: unknown) => {
      setError(`Couldn't send that. ${String(e)}`);
      return null;
    });
    if (!sent) return;
    setText("");
    setLog((l) => addMessage(l, sent));
    if (to === "apps") return;

    // Lens answers: the pet thinks while it does (the same presence the Agent Space sends).
    setStreaming("");
    void emitPresence({ state: "thinking", step: "Answering in the pet chat", at: Date.now() });
    try {
      const reply = await askPetAi(lensAsk(pet.name, before, words), {
        timeoutMs: 90000,
        onDelta: (soFar) => setStreaming(soFar),
        onConsent: (prov: ProviderInfo) => new Promise<boolean>((answer) => setConsent({ label: prov.label, answer })),
      });
      setConsent(null);
      // If Lens couldn't keep the answer, it still shows here (it just won't be there next time the chat opens).
      const kept = await invoke<ChatMessage | null>("pet_chat_lens_reply", { text: reply.trim() }).catch((e: unknown) => {
        console.warn("[lens] pet chat: couldn't keep the answer", e);
        return null;
      });
      const m = kept ?? { id: Date.now(), from: "lens" as const, who: "", text: reply.trim(), at: Date.now() };
      if (m.text) setLog((l) => addMessage(l, m));
      void emitPresence({ state: "done", at: Date.now() });
    } catch (e) {
      setConsent(null);
      const why = e instanceof Error ? e.message : String(e);
      setError(why === "Not sent." ? "Not sent. Nothing left this PC." : `Lens couldn't answer. ${why}`);
      void emitPresence({ state: "idle", at: Date.now() });
    } finally {
      setStreaming(null);
    }
  };

  return (
    <div className={`pch lens-glide-dock ${phase}`}>
      <header className="pch-head" data-tauri-drag-region>
        <span className="pch-face" data-tauri-drag-region>
          <PetCanvas spec={pet} pose={busy ? "think" : "idle"} box={36} label={pet.name} />
        </span>
        <div className="pch-who" data-tauri-drag-region>
          <b>{pet.name}</b>
          <span>{to === "apps" ? "Talking to your connected apps" : "Talking to Lens"}</span>
        </div>
        <IconButton label="Close the pet chat" icon={<X size={15} aria-hidden />} onClick={close} size="sm" />
      </header>

      {mcpOn && <Segmented label="Talking to" value={to} options={TALK_TO} onChange={setTo} className="pch-to sh-seg" buttonClassName="sh-seg-btn" />}

      <div className="pch-log" ref={listRef} role="log" aria-live="polite" aria-label={`Chat with ${pet.name}`}>
        {!log.length && streaming === null && <p className="pch-empty">{emptyLine(to, pet.name)}</p>}
        {log.map((m) => (
          <div key={m.id} className={`pch-msg is-${m.from}`}>
            {m.from !== "you" && <span className="pch-from">{m.from === "lens" ? "Lens" : m.who || "An app"}</span>}
            <p>{m.text}</p>
            {m.from === "you" && m.to === "apps" && <span className="pch-to-note">To connected apps</span>}
          </div>
        ))}
        {streaming !== null && (
          <div className="pch-msg is-lens" aria-busy="true">
            <span className="pch-from">Lens</span>
            <p>{streaming || "…"}</p>
          </div>
        )}
        {consent && (
          <div className="pst-consent" role="group" aria-label="Send your words">
            <span>Send your words to {consent.label}? Nothing is sent until you say so.</span>
            <div className="pst-actions">
              <Button size="sm" onClick={() => consent.answer(true)}>
                Send
              </Button>
              <Button size="sm" variant="ghost" onClick={() => consent.answer(false)}>
                Don't send
              </Button>
            </div>
          </div>
        )}
      </div>

      <div className="pch-compose">
        {(blocked || error) && <p className="pch-line">{error ?? blocked}</p>}
        <div className="pch-box">
          <textarea
            ref={inputRef}
            className="pch-input"
            rows={1}
            maxLength={MAX_TEXT}
            value={text}
            placeholder={to === "apps" ? "Write to your apps" : `Message ${pet.name}`}
            aria-label={to === "apps" ? "Message your connected apps" : "Message Lens"}
            disabled={!!blocked}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (sendsOnKey({ key: e.key, shiftKey: e.shiftKey, isComposing: e.nativeEvent.isComposing })) {
                e.preventDefault();
                void send();
              }
            }}
          />
          <IconButton label="Send" icon={<ArrowUp size={15} aria-hidden />} variant="primary" size="sm" disabled={!text.trim() || busy || !!blocked} onClick={() => void send()} />
        </div>
      </div>
    </div>
  );
};

export default PetChatSurface;
