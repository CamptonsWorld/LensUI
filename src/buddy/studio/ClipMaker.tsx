// Lens Buddy studio: making a clip (src/buddy/clip.ts), opened from the Share panel. What it does, what
// is behind it, the shape of the picture and words over it, with the clip itself playing beside them:
// what plays here is what is saved. The words and the picture behind it stay in this window and in the
// file the person saves.
import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowLeft, Clapperboard, Monitor, Square } from "lucide-react";
import { logFail } from "../../failsafe/calls";
import { Button, IconButton, Segmented } from "../../ui";
import { reducedMotion } from "../../ui/motion";
import { CLIP_ACTS, CLIP_FPS, CLIP_SIZE, ClipBench, NoEncoder, Take, WORDS_MAX, makeClip, paintBehind, pictureAt, type ClipAsk, type ClipBehind, type ClipPick, type ClipPicture, type ClipShape } from "../clip";
import { paintFor, type LookPaint } from "../looks";
import { saveFile } from "../save";
import type { BuddyStyle, BuddyTemper } from "../types";
import { useLensLook } from "../useLensLook";
import { Choices } from "./Choices";
import { CLIP_COPY, actLabel, clipFileName, clipLine } from "./model";

const ICON = { size: 14, strokeWidth: 2.2, "aria-hidden": true } as const;
/** The longest side the clip plays at here, in CSS px. */
const VIEW = 300;
/** Where in the move a still picture of it is taken. */
const MIDDLE = 0.45;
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

export const ClipMaker: React.FC<{
  name: string;
  style: BuddyStyle;
  temper: BuddyTemper;
  /** Where the picture on the desktop can be opened. Left out where there is no desktop. */
  wallpaper?: (() => Promise<string | null>) | null;
  /** The move that was asked for in words, each time it is. */
  asked?: { act: ClipPick | null } | null;
  onBack: () => void;
}> = ({ name, style, temper, wallpaper = null, asked = null, onBack }) => {
  const id = useId();
  const { light, accent } = useLensLook();
  const [act, setAct] = useState<ClipPick>(asked?.act ?? last.act);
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

  const ask = useMemo<ClipAsk>(() => ({ style, temper, act, behind, accent, picture, words }), [style, temper, act, behind, accent, picture, words]);
  const take = useMemo(() => new Take(ask), [ask]);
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
  useEffect(() => void (asked?.act && setAct(asked.act)), [asked]);
  // The key that opened this is gone, so the keyboard carries on from what is chosen here.
  useEffect(() => box.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus({ preventScroll: true }), []);
  // A new move plays from its start. Anything else changes while it plays.
  useEffect(() => void (began.current = performance.now()), [act]);

  // The clip, playing. While a file is made this stands aside, and each of its pictures shows instead.
  useEffect(() => {
    const g = busy ? null : view.current?.getContext("2d");
    if (!g) return;
    // With motion reduced it is one picture, from the middle of the move.
    const calm = reducedMotion();
    let frame = 0, shown = -1, drew = 0;
    const show = (now: number) => {
      frame = requestAnimationFrame(show);
      const at = calm ? Math.round(take.frames * MIDDLE) : Math.max(0, Math.floor(((now - began.current) / 1000) * CLIP_FPS)) % take.frames;
      // The same picture again, now and then: the solid body may have arrived since.
      if (!bench.current || (at === shown && now - drew < AGAIN_MS) || now - drew < 1000 / bench.current.mostFps - 3) return;
      shown = at;
      drew = now;
      take.seek(at);
      bench.current.draw(g, take);
    };
    frame = requestAnimationFrame(show);
    return () => cancelAnimationFrame(frame);
  }, [take, busy, w, h]);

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
      const file = await makeClip(bench.current, ask, CLIP_SIZE[shape], (far, frame) => {
        setDone(far);
        const c = view.current;
        c?.getContext("2d")?.drawImage(frame, 0, 0, c.width, c.height);
      }, stop.signal);
      const called = clipFileName(name, act);
      saveFile(called, file, "video/mp4");
      setSaid(CLIP_COPY.saved(called));
    } catch (e) {
      if (stop.signal.aborted) setSaid(CLIP_COPY.stopped);
      else {
        logFail("Lens Buddy", "make a clip")(e);
        setSaid(e instanceof NoEncoder ? CLIP_COPY.noEncoder : CLIP_COPY.failed);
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
  const dpr = typeof devicePixelRatio === "number" ? Math.min(2, Math.max(1, devicePixelRatio)) : 1;

  return (
    <div className="bst-tab bst-clip" role="tabpanel" aria-labelledby={`${id}-title`} ref={box}>
      <header className="bst-clip-top">
        <IconButton size="sm" label={CLIP_COPY.back} icon={<ArrowLeft {...ICON} />} onClick={onBack} />
        <h2 id={`${id}-title`}>{CLIP_COPY.make}</h2>
      </header>
      <div className="bst-clip-body">
        <figure className="bst-clip-view">
          <span className="bst-clip-stage">
            <canvas ref={view} width={Math.round(w * dpr)} height={Math.round(h * dpr)} role="img" aria-label={`${name}: ${actLabel(act)}`} />
          </span>
          <figcaption className="bst-line">{clipLine(take.frames / CLIP_FPS, CLIP_SIZE[shape])}</figcaption>
        </figure>
        <div className="bst-clip-set">
          <section className="bst-sec" aria-labelledby={`${id}-act`}>
            <h3 id={`${id}-act`}>{CLIP_COPY.act}</h3>
            <Choices
              className="bst-opts is-four"
              labelledBy={`${id}-act`}
              value={act}
              options={CLIP_ACTS.map((a) => ({ id: a, disabled: busy }))}
              onChange={setAct}
              render={(o) => <span className="bst-opt-name">{actLabel(o.id)}</span>}
            />
          </section>
          <section className="bst-sec" aria-labelledby={`${id}-behind`}>
            <h3 id={`${id}-behind`}>{CLIP_COPY.behind}</h3>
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
              <Button variant="primary" icon={<Clapperboard {...ICON} />} disabled={!drawn} onClick={() => void save()}>
                {CLIP_COPY.save}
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
