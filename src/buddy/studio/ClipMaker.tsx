// Lens Buddy studio: making a clip or a picture (src/buddy/clip.ts), opened from the Share panel. Who is
// in it, what they do, what is behind them, the shape of it and words over it, with the thing itself
// beside them: what shows here is what is saved. The words and the picture behind it stay in this window
// and in the file the person saves.
import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowLeft, Camera, Clapperboard, Monitor, Square } from "lucide-react";
import { logFail } from "../../failsafe/calls";
import { Button, IconButton, Segmented } from "../../ui";
import { reducedMotion } from "../../ui/motion";
import {
  CLIP_ACTS, CLIP_FPS, CLIP_SIZE, ClipBench, NoEncoder, Take, WORDS_MAX, makeClip, makePicture, paintBehind, pictureAt, pictureSize,
  type ClipAsk, type ClipBehind, type ClipPick, type ClipPicture, type ClipShape, type ClipWish,
} from "../clip";
import { paintFor, type LookPaint } from "../looks";
import { saveFile } from "../save";
import type { SavedBuddy } from "../store";
import type { BuddyStyle, BuddyTemper } from "../types";
import { useLensLook } from "../useLensLook";
import { Choices } from "./Choices";
import { CLIP_COPY, actLabel, clipFileName, clipLine, clipName, pictureLine } from "./model";
import { useThumbs } from "./thumbs";

const ICON = { size: 14, strokeWidth: 2.2, "aria-hidden": true } as const;
/** The longest side the clip plays at here, in CSS px. */
const VIEW = 300;
/** How often a picture that hasn't changed is drawn again. */
const AGAIN_MS = 400;

/** How large the clip plays here: its own shape, as large as fits. */
export function viewSize(shape: ClipShape): [number, number] {
  const [w, h] = CLIP_SIZE[shape];
  const k = VIEW / Math.max(w, h);
  return [Math.round(w * k), Math.round(h * k)];
}

/** What is behind the clip, painted small, for the key that chooses it. */
const Ground: React.FC<{ ask: ClipAsk; paint: LookPaint }> = ({ ask, paint }) => {
  const at = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = at.current?.getContext("2d");
    if (g) paintBehind(g, ask, paint);
  }, [ask, paint]);
  return <canvas ref={at} className="bst-clip-ground" width={136} height={36} aria-hidden="true" />;
};

const filled = (part: number): React.CSSProperties => ({ "--fill": part }) as React.CSSProperties;

/** What was chosen last, for the next one: people make a few in a row. Not kept when the window closes. */
let last: { act: ClipPick; behind: ClipBehind; shape: ClipShape } = { act: "hello", behind: "colour", shape: "square" };

const NOBODY: readonly SavedBuddy[] = [];

export const ClipMaker: React.FC<{
  name: string;
  style: BuddyStyle;
  temper: BuddyTemper;
  /** The others that are kept, who can be in it too. */
  others?: readonly SavedBuddy[];
  /** Where the picture on the desktop can be opened. Left out where there is no desktop. */
  wallpaper?: (() => Promise<string | null>) | null;
  /** What was asked for, by the key that opened this or in words, each time it is. */
  asked?: ClipWish | null;
  onBack: () => void;
}> = ({ name, style, temper, others = NOBODY, wallpaper = null, asked = null, onBack }) => {
  const id = useId();
  const { light, accent } = useLensLook();
  const [act, setAct] = useState<ClipPick>(asked?.act ?? last.act);
  const [still, setStill] = useState(asked?.picture ?? false);
  /** The ids of the others who are in it. */
  const [who, setWho] = useState<readonly string[]>(() => (asked?.everyone ? others.map((b) => b.id) : []));
  const [heard, setHeard] = useState(asked);
  if (asked !== heard) {
    // Asked for something else while it is open.
    setHeard(asked);
    if (asked?.act) setAct(asked.act);
    if (asked) {
      setStill(asked.picture);
      setWho(asked.everyone ? others.map((b) => b.id) : []);
    }
  }
  const [behind, setBehind] = useState<ClipBehind>(last.behind === "wallpaper" ? "colour" : last.behind);
  const [shape, setShape] = useState<ClipShape>(last.shape);
  const [words, setWords] = useState("");
  const [picture, setPicture] = useState<ClipPicture | null>(null);
  const [said, setSaid] = useState("");
  /** How far the file is, 0…1, or null while none is being made. */
  const [done, setDone] = useState<number | null>(null);
  const [drawn, setDrawn] = useState(true);
  const view = useRef<HTMLCanvasElement>(null);
  const bench = useRef<ClipBench | null>(null);
  const making = useRef<AbortController | null>(null);
  /** When the move that plays began. */
  const began = useRef(0);
  const box = useRef<HTMLDivElement>(null);

  const inIt = useMemo(() => others.filter((b) => who.includes(b.id)), [others, who]);
  const ask = useMemo<ClipAsk>(
    () => ({ style, temper, others: inIt.map((b) => ({ style: b.style, temper: b.temper ?? temper })), act, behind, accent, picture, words }),
    [style, temper, inIt, act, behind, accent, picture, words],
  );
  // With motion reduced a clip is one picture here too. The file moves.
  const [calm, setCalm] = useState(false);
  useEffect(() => setCalm(reducedMotion()), []);
  const held = still || calm;
  const take = useMemo(() => {
    const it = new Take(ask);
    if (held) it.pose();
    return it;
  }, [ask, held]);
  const portraits = useThumbs(others.map((b) => ({ id: b.id, style: b.style, temper: b.temper })), light, accent);
  const [w, h] = viewSize(shape);
  const busy = done !== null;

  useEffect(() => {
    // A graphics card that took the job and could not do it leaves it to the processor, on a fresh bench.
    const open = () => {
      bench.current?.dispose();
      bench.current = null;
      try {
        bench.current = new ClipBench(open);
      } catch (e) {
        logFail("Lens Buddy", "draw a clip")(e);
        setDrawn(false);
      }
    };
    open();
    return () => {
      making.current?.abort();
      bench.current?.dispose();
      bench.current = null;
    };
  }, []);

  useEffect(() => void (last = { act, behind, shape }), [act, behind, shape]);
  // The key that opened this is gone, so the keyboard carries on from what is chosen here.
  useEffect(() => box.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus({ preventScroll: true }), []);
  // A new move plays from its start. Anything else changes while it plays.
  useEffect(() => void (began.current = performance.now()), [act]);

  // It, playing or held still. While a file is made this stands aside, and each of its pictures shows instead.
  useEffect(() => {
    const g = busy ? null : view.current?.getContext("2d");
    if (!g) return;
    let frame = 0, shown = -1, drew = 0, by: ClipBench | null = null;
    const show = (now: number) => {
      frame = requestAnimationFrame(show);
      const on = bench.current;
      const at = held ? 0 : Math.max(0, Math.floor(((now - began.current) / 1000) * CLIP_FPS)) % take.frames;
      // The same picture again, now and then, until the solid body has arrived. `by` drew that one.
      if (!on || (at === shown && (by === on || now - drew < AGAIN_MS)) || now - drew < 1000 / on.mostFps(take) - 3) return;
      shown = at;
      drew = now;
      by = on.whole ? on : null;
      if (!held) take.seek(at);
      on.draw(g, take, held ? 1 : 0);
    };
    frame = requestAnimationFrame(show);
    return () => cancelAnimationFrame(frame);
  }, [take, held, busy, w, h]);

  const pickBehind = async (next: ClipBehind) => {
    setSaid("");
    if (next !== "wallpaper" || picture) return setBehind(next);
    const url = await wallpaper?.();
    const got = url ? await pictureAt(url) : null;
    if (!got) return setSaid(CLIP_COPY.noWallpaper);
    setPicture(got);
    setBehind("wallpaper");
  };

  const save = async () => {
    if (!bench.current || busy) return;
    const stop = new AbortController();
    making.current = stop;
    setSaid("");
    setDone(0);
    try {
      const file = await (still ? makePicture : makeClip)(bench.current, ask, size, (far, frame) => {
        setDone(far);
        const c = view.current;
        c?.getContext("2d")?.drawImage(frame, 0, 0, c.width, c.height);
      }, stop.signal);
      const called = clipFileName(name, act, { picture: still, others: inIt.length > 0 });
      saveFile(called, file, file.type);
      setSaid(CLIP_COPY.saved(called));
    } catch (e) {
      if (stop.signal.aborted) setSaid(CLIP_COPY.stopped);
      else {
        logFail("Lens Buddy", still ? "make a picture" : "make a clip")(e);
        setSaid(still ? CLIP_COPY.failedPicture : e instanceof NoEncoder ? CLIP_COPY.noEncoder : CLIP_COPY.failed);
      }
    } finally {
      making.current = null;
      setDone(null);
    }
  };

  const paint = useMemo(() => paintFor(style, light, accent), [style, light, accent]);
  // The wallpaper is only opened once it is picked. Until then its key has an icon.
  const grounds = useMemo(
    () =>
      (["colour", "dark", "light", ...(wallpaper ? ["wallpaper" as const] : [])] as const).map((id) => ({
        id,
        pic: id === "wallpaper" && !picture ? <Monitor {...ICON} size={18} /> : <Ground ask={{ style, temper, act: "hello", behind: id, accent, picture }} paint={paint} />,
      })),
    [style, temper, accent, picture, paint, wallpaper],
  );
  const size = still ? pictureSize(shape) : CLIP_SIZE[shape];
  const everyone = who.length > 0 && inIt.length === others.length;
  const dpr = typeof devicePixelRatio === "number" ? Math.min(2, Math.max(1, devicePixelRatio)) : 1;

  return (
    <div className="bst-tab bst-clip" role="group" aria-labelledby={`${id}-title`} ref={box}>
      <div className="bst-clip-top">
        <IconButton size="sm" label={CLIP_COPY.back} icon={<ArrowLeft {...ICON} />} onClick={onBack} />
        <h2 id={`${id}-title`}>{still ? CLIP_COPY.makePicture : CLIP_COPY.make}</h2>
        <Segmented
          className="bst-clip-kind"
          value={still ? "picture" : "clip"}
          label={CLIP_COPY.kind}
          disabled={busy}
          options={(["clip", "picture"] as const).map((k) => ({ id: k, label: CLIP_COPY.kinds[k] }))}
          onChange={(k) => setStill(k === "picture")}
        />
      </div>
      <div className="bst-clip-body">
        <div className="bst-clip-left">
          <figure className="bst-clip-view">
            <span className="bst-clip-stage">
              <canvas ref={view} width={Math.round(w * dpr)} height={Math.round(h * dpr)} role="img" aria-label={clipName([name, ...inIt.map((b) => b.name)], act, still)} />
            </span>
            <figcaption className="bst-line">{still ? pictureLine(size, act) : clipLine(take.frames / CLIP_FPS, size)}</figcaption>
          </figure>
          {others.length ? (
            <section className="bst-sec" aria-labelledby={`${id}-who`}>
              <div className="bst-sec-top bst-clip-who-top">
                <h3 id={`${id}-who`}>{CLIP_COPY.who}</h3>
                <Button size="sm" disabled={busy} onClick={() => setWho(everyone ? [] : others.map((b) => b.id))}>
                  {everyone ? CLIP_COPY.only(name) : CLIP_COPY.everyone}
                </Button>
              </div>
              <div className="bst-clip-who" role="group" aria-labelledby={`${id}-who`}>
                {others.map((b) => {
                  const on = who.includes(b.id);
                  return (
                    <button
                      key={b.id}
                      type="button"
                      className={`lens-key bst-choice${on ? " is-on" : ""}`}
                      data-weight="medium"
                      data-choice={`who-${b.id}`}
                      data-tip={b.name}
                      aria-label={b.name}
                      aria-pressed={on}
                      disabled={busy}
                      onClick={() => setWho(on ? who.filter((x) => x !== b.id) : [...who, b.id])}
                    >
                      <span className="bst-thing-pic">{portraits[b.id] ? <img src={portraits[b.id]} alt="" draggable={false} /> : null}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          ) : null}
        </div>
        <div className="bst-clip-set">
          <section className="bst-sec" aria-labelledby={`${id}-act`}>
            <h3 id={`${id}-act`}>{CLIP_COPY.act(inIt.length > 0)}</h3>
            <Choices
              className="bst-opts is-four"
              labelledBy={`${id}-act`}
              value={act}
              options={CLIP_ACTS.map((a) => ({ id: a, disabled: busy }))}
              onChange={setAct}
              render={(o) => <span className="bst-opt-name">{actLabel(o.id, still)}</span>}
            />
          </section>
          <section className="bst-sec" aria-labelledby={`${id}-behind`}>
            <h3 id={`${id}-behind`}>{CLIP_COPY.behind(inIt.length > 0)}</h3>
            <Choices
              className="bst-opts is-four bst-clip-grounds"
              labelledBy={`${id}-behind`}
              value={behind}
              options={grounds.map((g) => ({ id: g.id, disabled: busy }))}
              onChange={(b) => void pickBehind(b)}
              render={(o) => (
                <>
                  {grounds.find((g) => g.id === o.id)?.pic}
                  <span className="bst-opt-name">{CLIP_COPY.grounds[o.id]}</span>
                </>
              )}
            />
          </section>
          <section className="bst-sec">
            <h3>{CLIP_COPY.shape}</h3>
            <Segmented value={shape} label={CLIP_COPY.shape} disabled={busy} options={(Object.keys(CLIP_SIZE) as ClipShape[]).map((s) => ({ id: s, label: CLIP_COPY.shapes[s] }))} onChange={setShape} />
          </section>
          <section className="bst-sec">
            <label htmlFor={`${id}-words`}>
              <h3>{CLIP_COPY.words}</h3>
            </label>
            <input
              id={`${id}-words`}
              className="lens-pill-input"
              type="text"
              value={words}
              placeholder={CLIP_COPY.wordsLike}
              autoComplete="off"
              maxLength={WORDS_MAX}
              disabled={busy}
              onChange={(e) => setWords(e.target.value)}
            />
          </section>
          <div className="bst-clip-foot">
            {busy ? (
              <>
                <div className="bst-clip-bar" role="progressbar" aria-label={CLIP_COPY.making} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(done * 100)}>
                  <span className="lens-meter">
                    <i className="lens-meter-fill" style={filled(done)} />
                  </span>
                  <b>{CLIP_COPY.making}</b>
                </div>
                <Button icon={<Square {...ICON} size={11} fill="currentColor" />} onClick={() => making.current?.abort()}>
                  {CLIP_COPY.stop}
                </Button>
              </>
            ) : (
              <Button variant="primary" icon={still ? <Camera {...ICON} /> : <Clapperboard {...ICON} />} disabled={!drawn} onClick={() => void save()}>
                {still ? CLIP_COPY.savePicture : CLIP_COPY.save}
              </Button>
            )}
          </div>
        </div>
      </div>
      <p className="bst-line bst-said" role="status">
        {drawn ? said : CLIP_COPY.notDrawn}
      </p>
    </div>
  );
};
