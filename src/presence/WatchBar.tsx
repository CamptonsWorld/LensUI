// "Lens is watching · 3 steps": up for as long as Lens watches what somebody does, to learn it, and then it asks whether to keep
// that (docs/plans/buddy-watches-you.md). No bar, no watching: Lens Core waits for this page before it looks at anything. Its
// window never takes the keyboard. Window: "watchbar" (src-tauri/src/presence/watching.rs).
import { useCallback, useEffect, useReducer, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { aiIntent, aiRunIntent } from "../ai/client";
import { followSteps } from "../ai/follow";
import { logFail, quiet } from "../failsafe/calls";
import { useLensState } from "../hooks/useLensState";
import type { WatchAnswer, WatchNews, WatchWord } from "../types/generated";
import { openSettingsAt } from "../update/useLensUpdate";
import { ORB_URL } from "./orb";
import { barWords, EVT_WATCH, NOTHING_YET, watchBar, type WatchBarWords, type WatchKeyId } from "./watching";
import "./presence.css";

const WHERE = "Lens is watching";

export interface WatchBarProps {
  /** Null: nothing to say. The words' place stays, so that a screen reader hears them when they come. */
  words: WatchBarWords | null;
  onKey: (id: WatchKeyId) => void;
  onDrag?: () => void;
}

/** Pure bar (also used by the overlay gallery). */
export function WatchBar({ words, onKey, onDrag }: WatchBarProps) {
  return (
    <div
      className="pr-bar pr-watch"
      data-empty={words ? undefined : ""}
      data-tells={words?.tells ? "" : undefined}
      onPointerDown={(e) => {
        if (e.button === 0 && !(e.target as Element).closest("button")) onDrag?.();
      }}
    >
      <img className="pr-bar-orb" src={ORB_URL} alt="" draggable={false} />
      <span className="pr-watch-words" role="status">
        <b>
          {words?.title}
          {words?.count ? (
            <>
              {" · "}
              <span key={words.count} className="pr-watch-count">{words.count}</span>
            </>
          ) : null}
        </b>
        <span className="pr-watch-line">{words?.line}</span>
      </span>
      {words?.keys.map((k) => (
        <button type="button" key={k.id} data-key={k.id} className={k.main ? "pr-main" : "pr-pause"} onClick={() => onKey(k.id)}>
          {k.label}
        </button>
      ))}
    </div>
  );
}

/** What a key says, in the words anybody could have typed: Lens Core hears both the same way. */
const SAYS: Partial<Record<WatchKeyId, string>> = { keep: "keep it", replace: "replace it", both: "keep both", forget: "forget it" };
const WORDS: Partial<Record<WatchKeyId, WatchWord>> = { back: "back", drop: "drop", done: "done" };

export function WatchBarSurface() {
  useLensState();
  const [state, tell] = useReducer(watchBar, NOTHING_YET);
  const running = useRef<AbortController | null>(null);
  useEffect(() => {
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
    const un = listen<WatchNews>(EVT_WATCH, ({ payload }) => tell({ type: "news", news: payload }));
    // Lens Core only looks once this has been asked: from then on the bar shows what it says.
    un.then(() => invoke<WatchNews | null>("pc_watch_now"))
      .then((news) => tell({ type: "news", news }))
      .catch(logFail(WHERE, "ask how it stands"));
    return () => {
      un.then((off) => off()).catch(quiet);
    };
  }, []);

  /** Does the steps once, as they are, to see whether they work. */
  const doIt = useCallback(async () => {
    const stop = new AbortController();
    running.current = stop;
    tell({ type: "does", text: "" });
    try {
      const intent = await aiIntent("do it now");
      if (!intent) return tell({ type: "failed", why: "There's nothing to do any more." });
      const text = await followSteps(
        WHERE,
        () => aiRunIntent(intent),
        stop.signal,
        (step) => step.waits && tell({ type: "waits" }),
        (soFar) => tell({ type: "does", text: soFar }),
      );
      tell({ type: "did", text });
    } catch (e) {
      tell(stop.signal.aborted ? { type: "stopped" } : { type: "failed", why: e instanceof Error ? e.message : String(e) });
    } finally {
      if (running.current === stop) running.current = null;
    }
  }, []);

  const onKey = (id: WatchKeyId) => {
    const word = WORDS[id], say = SAYS[id];
    const failed = (e: unknown) => tell({ type: "failed", why: String(e) });
    if (word) invoke<boolean>("pc_watch_say", { word }).catch(logFail(WHERE, "tell Lens"));
    else if (say) invoke<WatchAnswer | null>("pc_watch", { say }).then((answer) => tell({ type: "answer", answer })).catch(failed);
    else if (id === "try") void doIt();
    else if (id === "stop") running.current?.abort();
    else if (id === "see") void openSettingsAt("ai#make");
  };
  return <WatchBar words={barWords(state)} onKey={onKey} onDrag={() => void invoke("pc_watch_drag").catch(logFail(WHERE, "move the bar"))} />;
}
