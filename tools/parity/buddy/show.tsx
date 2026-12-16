// Lens Buddy: the show page. Just the Buddy, full screen, for recording videos and clips of the real
// figure: no studio, no preview strip, no sample-brain line. It plays the scripted show
// (show/script.ts) or, with ?free=1, stands there to be played with by hand.
//
//   /studio/show.html            in `bun run buddy:play` (http://127.0.0.1:5180/studio/show.html)
//   out/preview/show.html        after `node tools/parity/buddy/build.mjs --preview`
//
// Address options, all optional:
//   at=<s>         start that far into the show (a clip from the middle)
//   loop=0         stop at the end instead of starting again
//   captions=0     no line along the bottom
//   bg=stage|black|green|clear   what is behind it (green to key it out; clear is see-through)
//   who=iris       the slender body (with its Waves hair)
//   name=<text>    its name in the talk bubble (Buddy)
//   free=1         no script: it follows the pointer, a click on its head plays a move, and every
//                  move key from the studio works (G wave, D dance, J jump, S smile ...)
//   hud=1          the time and the keys, top left, for lining a recording up
//   preset=<pack>  a Lens theme pack, as on every harness page
// Keys: Space pause or play, R from the start, C captions on or off, F free or scripted.
import React, { useEffect, useMemo, useRef, useState } from "react";
import ReactDOM from "react-dom/client";
import "../../../src/styles/tokens.css";
import "../../../src/styles/global.css";
import { BuddyView } from "../../../src/buddy/BuddyView";
import { BuddyEngine } from "../../../src/buddy/engine";
import { lookById } from "../../../src/buddy/looks";
import { moveForKey } from "../../../src/buddy/moves";
import { readStyle, styleFor } from "../../../src/buddy/style";
import type { BuddyShot, BuddyStyle } from "../../../src/buddy/types";
import { wearById } from "../../../src/buddy/wear";
import { SHOW, SHOW_SECONDS, dressed, showCuesBetween, talkAt, talkSeconds, type ShowCue, type ShowTalk } from "./show/script";
import "./show/show.css";

const q = new URLSearchParams(location.search);
const LOOP = q.get("loop") !== "0";
const BG = ["stage", "black", "green", "clear"].includes(q.get("bg") ?? "") ? q.get("bg")! : "stage";
const NAME = (q.get("name") ?? "Buddy").slice(0, 20);
const START = Math.min(SHOW_SECONDS, Math.max(0, Number(q.get("at")) || 0));
const looks = (id: string) => lookById(id);
const slotOf = (id: string) => wearById(id)?.slot ?? null;

/** The style a show has reached by `t`, from the body asked for in the address. */
function styleAt(t: number): BuddyStyle {
  let style: BuddyStyle = styleFor(q.get("who") === "iris" ? "iris" : "ray");
  for (const cue of showCuesBetween(-1, t)) style = dressed(style, cue, looks, slotOf);
  return readStyle(style, style.who);
}

function Show() {
  const engine = useMemo(() => {
    const e = new BuddyEngine({ seed: 7 });
    e.level = "lively";
    (window as unknown as { buddyEngine?: BuddyEngine }).buddyEngine = e;
    return e;
  }, []);
  const [free, setFree] = useState(q.get("free") === "1");
  const [paused, setPaused] = useState(false);
  const [captions, setCaptions] = useState(q.get("captions") !== "0");
  const [style, setStyle] = useState<BuddyStyle>(() => styleAt(free ? 0 : START));
  const [shot, setShot] = useState<BuddyShot>("full");
  const [caption, setCaption] = useState("");
  const [talk, setTalk] = useState<{ talk: ShowTalk; at: number } | null>(null);
  const [said, setSaid] = useState(-1);
  const [hud, setHud] = useState(0);
  const clock = useRef(free ? 0 : START);

  // Every cue from the start up to `t`, at once: where a show that starts part way through stands.
  const jumpTo = (t: number) => {
    const all = showCuesBetween(-1, t);
    setStyle(styleAt(t));
    setShot([...all].reverse().find((c) => c.shot)?.shot ?? "full");
    setCaption([...all].reverse().find((c) => c.caption !== undefined)?.caption ?? "");
    engine.setMagic([...all].reverse().find((c) => c.magic)?.magic ?? "idle");
    const lastTalk = [...all].reverse().find((c) => c.talk);
    setTalk(lastTalk?.talk && t - lastTalk.at < talkSeconds(lastTalk.talk) ? { talk: lastTalk.talk, at: lastTalk.at } : null);
    const spin = [...all].reverse().find((c) => c.spin !== undefined)?.spin ?? 0;
    engine.spin = spin * Math.PI * 2;
    engine.turn = { x: 0, y: 0 };
    const gone = [...all].reverse().find((c) => c.presence)?.presence === "leave";
    if (gone) {
      engine.settle();
      engine.leave();
    } else if (t > 0.6) engine.settle();
    clock.current = t;
  };

  useEffect(() => {
    if (free) {
      engine.spin = 0;
      engine.setTalk("idle");
      engine.setMagic("idle");
      setCaption("");
      setTalk(null);
      engine.enter();
      return;
    }
    jumpTo(clock.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [free]);

  const act = (cue: ShowCue) => {
    if (cue.presence === "leave") engine.leave();
    if (cue.presence === "enter") engine.replayEnter();
    if (cue.shot) setShot(cue.shot);
    if (cue.magic) engine.setMagic(cue.magic);
    if (cue.move) engine.perform(cue.move);
    if (cue.caption !== undefined) setCaption(cue.caption);
    if (cue.look || cue.who || cue.hair || cue.on) setStyle((s) => readStyle(dressed(s, cue, looks, slotOf), cue.who ?? s.who));
    if (cue.spin !== undefined) {
      engine.spin = cue.spin * Math.PI * 2;
      // Stopping faces it front again, the shortest way round.
      if (!cue.spin) {
        const round = Math.PI * 2;
        engine.turn = { x: Math.round(engine.turn.x / round) * round, y: 0 };
      }
    }
    if (cue.talk) setTalk({ talk: cue.talk, at: cue.at });
  };

  const talkRef = useRef(talk);
  talkRef.current = talk;
  const saidRef = useRef(said);
  const onFrame = (dt: number) => {
    if (free) return;
    const from = clock.current;
    let to = from + dt;
    if (to >= SHOW_SECONDS) {
      if (!LOOP) {
        clock.current = SHOW_SECONDS;
        return;
      }
      jumpTo(0);
      engine.replayEnter();
      engine.leave();
      to = 0.0001;
      clock.current = 0;
    }
    for (const cue of showCuesBetween(from, to)) act(cue);
    clock.current = to;
    const now = talkRef.current;
    if (now) {
      const where = talkAt(now.talk, to - now.at);
      engine.setTalk(where.phase);
      if (where.said > saidRef.current) engine.word();
      if (where.said !== saidRef.current) {
        saidRef.current = where.said;
        setSaid(where.said);
      }
      if (where.said === -1 && where.phase === "idle") setTalk(null);
    } else if (saidRef.current !== -1) {
      saidRef.current = -1;
      setSaid(-1);
      engine.setTalk("idle");
    }
    if (q.get("hud") === "1") setHud(Math.floor(to * 10) / 10);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === " ") {
        e.preventDefault();
        setPaused((p) => !p);
      } else if (e.key === "r" && !free) {
        jumpTo(0);
        engine.leave();
      } else if (e.key === "c") setCaptions((c) => !c);
      else if (e.key === "f") setFree((f) => !f);
      else if (free) {
        const move = moveForKey(e.key);
        if (move) engine.perform(move.id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [free]);

  const words = talk ? talk.talk.reply.split(/\s+/).filter(Boolean) : [];
  const where = talk ? talkAt(talk.talk, clock.current - talk.at) : null;
  return (
    <div className={`bshow is-${BG}`}>
      <BuddyView
        className="bshow-stage"
        engine={engine}
        style={style}
        shot={shot}
        label={`${NAME}, Lens Buddy`}
        follow={free}
        paused={paused}
        onFrame={onFrame}
        turnable
      />
      {talk && where ? (
        <div className="bshow-talk" aria-live="polite">
          <div className="bshow-bubble is-you">
            <b>You</b>
            <p>{talk.talk.heard}</p>
          </div>
          {where.phase !== "listening" ? (
            <div className="bshow-bubble">
              <b>{NAME}</b>
              {where.phase === "thinking" ? (
                <p className="bshow-dots" aria-label="Thinking">
                  <i />
                  <i />
                  <i />
                </p>
              ) : (
                <p>
                  {words.map((w, i) => (
                    <span key={i} className={i < (said < 0 ? words.length : said) ? undefined : "is-unsaid"}>
                      {w}{" "}
                    </span>
                  ))}
                </p>
              )}
            </div>
          ) : null}
        </div>
      ) : null}
      {captions && caption && !free ? (
        <p key={caption} className="bshow-caption">
          {caption}
        </p>
      ) : null}
      {q.get("hud") === "1" ? (
        <p className="bshow-hud">
          {free ? "free" : `${hud.toFixed(1)} s of ${SHOW_SECONDS}`}
          {paused ? " · paused" : ""} · Space pause · R restart · C captions · F free
        </p>
      ) : null}
    </div>
  );
}

document.documentElement.classList.add("lens-buddy-page");
ReactDOM.createRoot(document.getElementById("root")!).render(<Show />);
