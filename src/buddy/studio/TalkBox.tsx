// Lens Buddy: where the person talks to it: the microphone key, the box to type in, and Send or
// Stop. The studio and Desk Buddy use this one.
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowUp, Mic, Square } from "lucide-react";
import { IconButton, KeyChip } from "../../ui";
import { poseOf } from "../talk/machine";
import type { TalkPorts } from "../talk/ports";
import type { Talk } from "../talk/useTalk";
import { TALK_KEY, backInBox, sayPlaceholder } from "./model";

/** This much typed is more than most plain commands: an AI may have to answer it. */
const LONG_SAY = 14;
/** The microphone key held this long is being held, not tapped: letting go sends. */
const MIC_HOLD_MS = 350;

/** The key Lens Voice is held with talks to the Buddy while its window is in front. */
export function useVoiceKey(ports: TalkPorts, talk: React.RefObject<Talk>, onStart: () => void): void {
  useEffect(
    () =>
      ports.holdKey?.({
        start: () => {
          onStart();
          talk.current?.listen();
        },
        send: () => talk.current?.listenDone(),
        cancel: () => talk.current?.stop(),
      }),
    [ports, talk, onStart],
  );
}

/** What is said to it by name in Lens search or to Lens Voice is said in this window's talk. */
export function useCalled(ports: TalkPorts, talk: React.RefObject<Talk>, onStart: () => void): void {
  useEffect(
    () =>
      ports.called?.((said) => {
        onStart();
        talk.current?.called(said);
      }),
    [ports, talk, onStart],
  );
}

/** How it goes on with what Lens shows them in an app is told to every window. */
export function useShown(ports: TalkPorts, talk: React.RefObject<Talk>): void {
  useEffect(() => ports.shows?.heard((news) => talk.current?.shown(news)), [ports, talk]);
}

/** So is how it goes while Lens watches them do something, to learn it. */
export function useWatched(ports: TalkPorts, talk: React.RefObject<Talk>): void {
  useEffect(() => ports.watches?.heard((news) => talk.current?.learns(news)), [ports, talk]);
}

/**
 * What is typed in the box. Words that got no answer go back in there, marked: they can be sent again, changed, or typed over.
 * Words that the microphone heard before something closed it wait there as well, for more to be typed behind them.
 */
export function useTyped(box: React.RefObject<HTMLInputElement | null>): { typed: string; setTyped: (text: string) => void; giveBack: (text: string, heard?: boolean) => void } {
  const [typed, setTyped] = useState("");
  const back = useRef<string | null>(null);
  const giveBack = useCallback((text: string, heard = false) => {
    back.current = heard ? null : text;
    setTyped((now) => backInBox(now, text));
  }, []);
  useLayoutEffect(() => {
    if (typed && typed === back.current) box.current?.select();
    back.current = null;
  }, [typed, box]);
  return { typed, setTyped, giveBack };
}

export const TalkBox: React.FC<{
  talk: Talk;
  name: string;
  typed: string;
  onTyped: (text: string) => void;
  box: React.RefObject<HTMLInputElement | null>;
  /** Something new is about to be said, by voice or by typing. */
  onStart: () => void;
  /** Fewer words in the empty box, where there is little room, and no key that jumps to it. */
  small?: boolean;
}> = ({ talk, name, typed, onTyped, box, onStart, small = false }) => {
  // It opened with words in it from the last time.
  useLayoutEffect(() => box.current?.select(), [box]);
  // While a step waits for them there is something to say, and Stop is in the bubble.
  const phase = poseOf(talk.state);
  const listening = phase === "listening";
  const busy = phase === "thinking" || phase === "speaking";
  const say = () => {
    const text = typed.trim();
    if (!text) return;
    onTyped("");
    onStart();
    talk.send(text);
  };
  // Called straight from the press, with nothing awaited first: a microphone opens only that way.
  const toggleListening = () => {
    onStart();
    if (listening) talk.listenDone();
    else talk.listen();
  };
  // Held, the microphone key sends on release. Tapped, it listens until the next tap. A click with
  // no pointer behind it is a keyboard's or a screen reader's, and works like a tap.
  const micHeld = useRef<number | null>(null);
  const micDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    micHeld.current = listening ? null : e.timeStamp;
    e.currentTarget.setPointerCapture(e.pointerId);
    toggleListening();
  };
  const micUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const from = micHeld.current;
    micHeld.current = null;
    if (from !== null && e.timeStamp - from >= MIC_HOLD_MS) talk.listenDone();
  };
  const micLost = () => {
    if (micHeld.current !== null) talk.stop();
    micHeld.current = null;
  };
  const micClick = (e: React.MouseEvent) => {
    if (e.detail === 0) toggleListening();
  };
  // Send goes quiet once it has sent, which would leave the keyboard nowhere.
  const back = (e: React.MouseEvent) => {
    if (e.detail === 0) box.current?.focus();
  };

  return (
    <div className="bst-talk" role="group" aria-label={`Talk to ${name}`}>
      {talk.canListen ? (
        <IconButton
          className="bst-talk-mic"
          // While it listens this key is the one main action, so it wears the accent fill.
          variant={listening ? "primary" : "default"}
          label={listening ? "Stop listening and send" : `Speak to ${name}`}
          icon={<Mic size={16} strokeWidth={2.2} aria-hidden="true" />}
          onPointerDown={micDown}
          onPointerUp={micUp}
          onPointerCancel={micLost}
          onClick={micClick}
        />
      ) : null}
      <span className="bst-talk-field">
        <input
          ref={box}
          className="lens-pill-input bst-talk-box"
          type="text"
          value={typed}
          placeholder={listening ? "Listening" : small ? "Ask or tell" : sayPlaceholder(name)}
          aria-label={sayPlaceholder(name)}
          aria-keyshortcuts={small ? undefined : TALK_KEY}
          autoComplete="off"
          maxLength={600}
          onChange={(e) => {
            onTyped(e.target.value);
            if (e.target.value.length >= LONG_SAY) talk.ready();
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              say();
            }
          }}
        />
        {small || typed || listening ? null : (
          <span className="bst-talk-key" aria-hidden="true">
            <KeyChip keys={TALK_KEY} />
          </span>
        )}
      </span>
      {busy ? (
        <IconButton
          className="bst-talk-send"
          variant="default"
          label={phase === "speaking" ? "Stop speaking" : "Stop"}
          icon={<Square size={14} strokeWidth={2.4} aria-hidden="true" />}
          onClick={(e) => (talk.stop(), back(e))}
        />
      ) : (
        <IconButton
          className="bst-talk-send"
          variant="primary"
          label="Send"
          disabled={!typed.trim()}
          icon={<ArrowUp size={16} strokeWidth={2.4} aria-hidden="true" />}
          onClick={(e) => (say(), back(e))}
        />
      )}
    </div>
  );
};
