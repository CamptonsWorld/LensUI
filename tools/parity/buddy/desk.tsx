// Lens Buddy on the desktop: a mock-up of the Buddy as Lens's own body, on a Lens desktop (Top Bar,
// Dock, wallpaper), showing what Lens is doing across it: music, a download, Ask Lens, an approval
// card, Lens Voice, Focus, a game, Night Mode, and a nap. It plays desk/script.ts on a loop, for
// review and for recording. The desktop round it is drawn here, not Lens's own windows: it is how
// the suggested features in docs/plans/lens-buddy.md would look, not what Lens does yet.
//
//   /studio/desk.html            in `bun run buddy:play` (http://127.0.0.1:5180/studio/desk.html)
//   out/preview/desk.html        after `node tools/parity/buddy/build.mjs --preview`
//
// Address options: at=<s> start there, loop=0 stop at the end, captions=0 no corner line,
// look=<id> another ready look (nebula), hold=1 start paused (for stills), scenes=0 no scene keys.
// Keys: Space pause or play, R from the start, C captions. The scene keys top left jump to a scene.
import React, { useEffect, useMemo, useRef, useState } from "react";
import ReactDOM from "react-dom/client";
import "../../../src/styles/tokens.css";
import "../../../src/styles/global.css";
import { BuddyView } from "../../../src/buddy/BuddyView";
import { BuddyEngine } from "../../../src/buddy/engine";
import { lookById } from "../../../src/buddy/looks";
import { styleFor, withLook } from "../../../src/buddy/style";
import type { BuddyStyle } from "../../../src/buddy/types";
import { wearById } from "../../../src/buddy/wear";
import { DESK, DESK_SECONDS, deskCuesBetween, deskShownAt, deskWearAt, type DeskCue, type DeskThing } from "./desk/script";
import { talkAt, talkSeconds, type ShowTalk } from "./show/script";
import "./desk/desk.css";

const q = new URLSearchParams(location.search);
const LOOP = q.get("loop") !== "0";
const START = Math.min(DESK_SECONDS, Math.max(0, Number(q.get("at")) || 0));
const slotOf = (id: string) => wearById(id)?.slot ?? null;
const SCENES = DESK.filter((c) => c.caption);
const BASE: BuddyStyle = withLook(styleFor("ray"), lookById(q.get("look") ?? "nebula") ?? lookById("nebula")!);

function styleAt(t: number): BuddyStyle {
  return { ...BASE, wear: { ...BASE.wear, ...deskWearAt(t, slotOf) } };
}
const last = <K extends keyof DeskCue>(t: number, key: K): DeskCue[K] | undefined => [...DESK].reverse().find((c) => c.at <= t && c[key] !== undefined)?.[key];

const DOCK_APPS: readonly [string, string][] = [["Files", "#3b82f6"], ["Lens Browser", "#a855f7"], ["Lens Music", "#ec4899"], ["Lens Chat", "#22c55e"], ["Notes", "#f59e0b"], ["Settings", "#71717a"], ["Lens Snip", "#06b6d4"]];

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(id);
  }, []);
  return <span className="bdesk-clock">{now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>;
}

function Desk() {
  const engine = useMemo(() => {
    const e = new BuddyEngine({ seed: 11 });
    e.level = "lively";
    (window as unknown as { buddyEngine?: BuddyEngine }).buddyEngine = e;
    return e;
  }, []);
  // Lens Voice's face: a second, close Buddy in the voice panel, talking in step with the first.
  const face = useMemo(() => {
    const e = new BuddyEngine({ seed: 12 });
    e.level = "lively";
    return e;
  }, []);
  const [style, setStyle] = useState<BuddyStyle>(() => styleAt(START));
  const [shown, setShown] = useState<Record<DeskThing, boolean>>(() => deskShownAt(START));
  const [caption, setCaption] = useState(() => last(START, "caption") ?? "");
  const [features, setFeatures] = useState<readonly number[]>(() => last(START, "features") ?? []);
  const [ask, setAsk] = useState("");
  const [talk, setTalk] = useState<{ talk: ShowTalk; at: number } | null>(null);
  const [said, setSaid] = useState(-1);
  const [paused, setPaused] = useState(q.get("hold") === "1");
  const [scene, setScene] = useState(-1);
  const [captions, setCaptions] = useState(q.get("captions") !== "0");
  const [focusLeft, setFocusLeft] = useState(25 * 60);
  const clock = useRef(START);
  const talkRef = useRef(talk);
  talkRef.current = talk;
  const saidRef = useRef(-1);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const typed = useRef<{ text: string; at: number } | null>(null);

  const act = (cue: DeskCue) => {
    if (cue.presence === "leave") engine.leave();
    if (cue.presence === "enter") engine.enter();
    if (cue.on) setStyle(styleAt(cue.at));
    if (cue.show) setShown(deskShownAt(cue.at));
    if (cue.caption !== undefined) setCaption(cue.caption);
    if (cue.features) setFeatures(cue.features);
    if (cue.magic) engine.setMagic(cue.magic);
    if (cue.move) engine.perform(cue.move);
    if (cue.look !== undefined) engine.attend(cue.look, "pad");
    if (cue.talk) setTalk({ talk: cue.talk, at: cue.at });
    if (cue.ask !== undefined) typed.current = { text: cue.ask, at: cue.at };
  };

  const jumpTo = (t: number) => {
    setStyle(styleAt(t));
    setShown(deskShownAt(t));
    setScene(SCENES.reduce((n, c, i) => (c.at <= t ? i : n), -1));
    setCaption(last(t, "caption") ?? "");
    setFeatures(last(t, "features") ?? []);
    engine.setMagic(last(t, "magic") ?? "idle");
    const lastTalk = [...DESK].reverse().find((c) => c.at <= t && c.talk);
    setTalk(lastTalk?.talk && t - lastTalk.at < talkSeconds(lastTalk.talk) ? { talk: lastTalk.talk, at: lastTalk.at } : null);
    saidRef.current = -1;
    const lastAsk = [...DESK].reverse().find((c) => c.at <= t && c.ask !== undefined);
    typed.current = lastAsk && deskShownAt(t).ask ? { text: lastAsk.ask!, at: lastAsk.at } : null;
    setAsk(typed.current ? typed.current.text : "");
    engine.attend(last(t, "look") ?? null, "pad");
    if (last(t, "presence") === "leave") engine.leave();
    else engine.enter();
  };

  const onFrame = (dt: number) => {
    if (pausedRef.current) return;
    const from = clock.current;
    let to = from + Math.min(dt, 0.1);
    if (to > DESK_SECONDS) {
      if (!LOOP) return;
      jumpTo(0);
      engine.replayEnter();
      engine.leave();
      to = 0.0001;
      clock.current = 0;
    }
    for (const cue of deskCuesBetween(from, to)) act(cue);
    clock.current = to;
    const sc = SCENES.reduce((n, c, i) => (c.at <= to ? i : n), -1);
    setScene(sc);
    // Ask Lens types its words a letter at a time.
    const t = typed.current;
    if (t) {
      const n = Math.min(t.text.length, Math.floor((to - t.at) * 22));
      setAsk(t.text.slice(0, n));
    }
    if (deskShownAt(to).focus) setFocusLeft(Math.max(0, Math.ceil(25 * 60 - (to - 47.6) * 4)));
    const now = talkRef.current;
    if (now) {
      const where = talkAt(now.talk, to - now.at);
      engine.setTalk(where.phase);
      face.setTalk(where.phase);
      if (where.said > saidRef.current) {
        engine.word();
        face.word();
      }
      if (where.said !== saidRef.current) {
        saidRef.current = where.said;
        setSaid(where.said);
      }
      if (where.said === -1 && where.phase === "idle") setTalk(null);
    } else if (saidRef.current !== -1) {
      saidRef.current = -1;
      setSaid(-1);
      engine.setTalk("idle");
      face.setTalk("idle");
    }
  };

  useEffect(() => {
    if (START > 0) jumpTo(START);
    else engine.leave();
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === " ") {
        e.preventDefault();
        setPaused((p) => !p);
      } else if (e.key === "r" || e.key === "R") {
        clock.current = 0;
        jumpTo(0);
        engine.replayEnter();
        engine.leave();
      } else if (e.key === "c" || e.key === "C") setCaptions((c) => !c);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const goTo = (at: number) => {
    const t = Math.max(0, at - 0.01);
    clock.current = t;
    jumpTo(t);
    setPaused(false);
  };

  const words = talk ? talk.talk.reply.split(/\s+/).filter(Boolean) : [];
  const phase = talk ? talkAt(talk.talk, clock.current - talk.at).phase : "idle";
  const mm = String(Math.floor(focusLeft / 60)).padStart(2, "0");
  const ss = String(focusLeft % 60).padStart(2, "0");

  return (
    <div className={`bdesk${shown.night ? " is-night" : ""}`}>
      <div className="bdesk-wall" aria-hidden="true" />
      <header className="bdesk-bar">
        <span className="bdesk-orb" aria-hidden="true" />
        <b>Lens</b>
        <span className="bdesk-bar-mid">
          {shown.music && (
            <span className="bdesk-chip bdesk-music">
              <i className="bdesk-eq" aria-hidden="true"><i /><i /><i /></i>Lens Music · Night Drive
            </span>
          )}
          {shown.focus && <span className="bdesk-chip">Focus {mm}:{ss}</span>}
        </span>
        <span className="bdesk-bar-end">
          {shown.night && <span className="bdesk-chip">Night Mode</span>}
          <Clock />
        </span>
      </header>

      {shown.toast && (
        <div className="bdesk-toast" role="status">
          <b>Download finished</b>
          <span>lens-wallpapers.zip · Lens Browser</span>
        </div>
      )}

      {shown.ask && (
        <div className="bdesk-ask">
          <span className="bdesk-orb" aria-hidden="true" />
          <span className="bdesk-ask-text">{ask || <span className="bdesk-dim">Ask Lens</span>}<i className="bdesk-caret" aria-hidden="true" /></span>
        </div>
      )}

      {shown.approval && (
        <div className="bdesk-card" role="dialog" aria-label="Lens needs your OK">
          <p className="bdesk-card-k">Needs your OK</p>
          <b>Move 12 photos to Pictures › Trips?</b>
          <span className="bdesk-dim">From Downloads. You can undo this.</span>
          <span className="bdesk-card-keys"><span className="bdesk-key is-go">Move them</span><span className="bdesk-key">Not now</span></span>
        </div>
      )}

      {shown.voice && (
        <div className="bdesk-voice">
          <div className="bdesk-voice-face">
            <BuddyView engine={face} style={style} shot="close" label="Your Buddy, as the face of Lens Voice" quiet maxFps={60} />
          </div>
          <div className="bdesk-voice-talk">
            <p className="bdesk-voice-k">{phase === "listening" ? "Listening" : phase === "thinking" ? "Thinking" : "Lens Voice"}</p>
            {talk && <p className="bdesk-heard">“{talk.talk.heard}”</p>}
            {talk && said > 0 && (
              <p className="bdesk-reply">
                {words.map((w, i) => (
                  <span key={i} className={i < said ? "" : "bdesk-unsaid"}>{w} </span>
                ))}
              </p>
            )}
          </div>
        </div>
      )}

      {shown.game && (
        <div className="bdesk-game" aria-label="A game, full screen">
          <span>Starfall</span>
          <i className="bdesk-dim">Full screen</i>
        </div>
      )}

      <div className="bdesk-dockrow">
        <div className="bdesk-buddy">
          <BuddyView engine={engine} style={style} shot="full" label="Lens Buddy, on the Dock" follow onFrame={onFrame} />
        </div>
        <nav className="bdesk-dock" aria-label="Dock">
          {DOCK_APPS.map(([name, c]) => (
            <span key={name} className="bdesk-app" title={name} style={{ "--c": c } as React.CSSProperties}>
              {name.replace("Lens ", "")[0]}
              {(name === "Lens Music" && shown.music) || (name === "Lens Browser" && shown.toast) ? <i className="bdesk-run" /> : null}
            </span>
          ))}
        </nav>
      </div>

      {captions && caption && (
        <p className="bdesk-caption">
          {caption}
          {features.length > 0 && <span className="bdesk-feat">Plan {features.map((f) => `#${f}`).join(" ")}</span>}
        </p>
      )}
      {q.get("scenes") !== "0" && (
        <nav className="bdesk-scenes" aria-label="Scenes">
          {SCENES.map((c, i) => (
            <button key={c.at} type="button" className="bdesk-scene" aria-current={i === scene ? "step" : undefined} onClick={() => goTo(c.at)} title={c.caption}>
              {i + 1}
            </button>
          ))}
          {paused && <span className="bdesk-paused">Paused · Space to play</span>}
        </nav>
      )}
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root")!).render(<Desk />);
