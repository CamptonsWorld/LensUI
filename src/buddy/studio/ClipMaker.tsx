// Lens Buddy studio: making a clip, a picture (src/buddy/clip.ts) or a sticker (src/buddy/sticker.ts),
// opened from the Share panel. Who is in it, what they do, what is behind them, the shape of it and words
// over it, with the thing itself beside them: what shows here is what is saved or copied. The words and
// the picture behind it stay in this window and in the file.
import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowLeft, Copy, Download, Monitor, Rotate3d, Slash, Square } from "lucide-react";
import { logFail } from "../../failsafe/calls";
import { Button, IconButton, Segmented } from "../../ui";
import { reducedMotion } from "../../ui/motion";
import {
  CLIP_ACTS, CLIP_FIRST, CLIP_FPS, CLIP_SIZE, ClipBench, NoEncoder, Take, WORDS_MAX, clipFrames, makeClip, makePicture, paintBehind, pictureAt, pictureSize,
  type ClipAct, type ClipAsk, type ClipBehind, type ClipKind, type ClipPicture, type ClipShape, type ClipWish,
} from "../clip";
import { paintFor, type LookPaint } from "../looks";
import type { Box } from "../render/layout";
import { copyPicture, saveFile } from "../save";
import { STICKERS, STICKER_EDGES, Sticker, TooLarge, makeSticker, measured, type StickerAsk, type StickerEdge, type StickerFor } from "../sticker";
import { holdsSign, putDownSign, takeUpSign } from "../sign";
import type { SavedBuddy } from "../store";
import type { BuddyStyle, BuddyTemper } from "../types";
import { useLensLook } from "../useLensLook";
import { Choices } from "./Choices";
import { CLIP_COPY, actLabel, clipFileName, clipLine, clipName, pictureLine, stickerLine } from "./model";
import { useThumbs } from "./thumbs";

const ICON = { size: 14, strokeWidth: 2.2, "aria-hidden": true } as const;
/** The longest side the clip plays at here, in CSS px. */
const VIEW = 300;
/** How often a picture that hasn't changed is drawn again. */
const AGAIN_MS = 400;
const KINDS = ["clip", "picture", "sticker"] as const satisfies readonly ClipKind[];
const SIDES = ["dark", "light"] as const;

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
let last: { act: ClipAct; behind: ClipBehind; shape: ClipShape; goes: StickerFor; edge: StickerEdge; onSign: boolean } = { act: "hello", behind: "colour", shape: "square", goes: "chat", edge: "white", onSign: false };

const NOBODY: readonly SavedBuddy[] = [];

/** A file that was made here, and of what: with nothing changed since, it is the one to copy or save. */
interface Made {
  of: object;
  name: string;
  file: Blob;
  url: string;
}

export const ClipMaker: React.FC<{
  name: string;
  style: BuddyStyle;
  temper: BuddyTemper;
  /** The others that are kept, who can be in it too. */
  others?: readonly SavedBuddy[];
  /** Where the picture on the desktop can be opened. Left out where there is no desktop. */
  wallpaper?: (() => Promise<string | null>) | null;
  /** Puts a file on the clipboard. Left out where there is no PC. */
  copyFile?: ((name: string, file: Blob) => Promise<boolean>) | null;
  /** What was asked for, by the key that opened this or in words, each time it is. */
  asked?: ClipWish | null;
  onBack: () => void;
}> = ({ name, style, temper, others = NOBODY, wallpaper = null, copyFile = null, asked = null, onBack }) => {
  const id = useId();
  const { light, accent } = useLensLook();
  const [act, setAct] = useState<ClipAct>(asked?.act ?? last.act);
  const [kind, setKind] = useState<ClipKind>(asked?.kind ?? "clip");
  /** The ids of the others who are in it. */
  const [who, setWho] = useState<readonly string[]>(() => (asked?.everyone ? others.map((b) => b.id) : []));
  const [goes, setGoes] = useState<StickerFor>(asked?.goes ?? last.goes);
  const [edge, setEdge] = useState<StickerEdge>(last.edge);
  // One that holds a sign has it in whatever is made of it, unless words were asked for that go over it.
  const [words, setWords] = useState(asked?.words ?? (holdsSign(style) ? style.sign.words : ""));
  const [onSign, setOnSign] = useState(asked?.sign ?? (!asked?.words && (holdsSign(style) || last.onSign)));
  const [heard, setHeard] = useState(asked);
  if (asked !== heard) {
    // Asked for something else while it is open.
    setHeard(asked);
    if (asked?.act) setAct(asked.act);
    if (asked?.goes) setGoes(asked.goes);
    if (asked?.words) setWords(asked.words);
    if (asked?.words || asked?.sign) setOnSign(!!asked.sign);
    if (asked) {
      setKind(asked.kind);
      setWho(asked.everyone ? others.map((b) => b.id) : []);
    }
  }
  const [ground, setBehind] = useState<ClipBehind>(last.behind === "wallpaper" ? "colour" : last.behind);
  // A clip can't have nothing behind it: an MP4 has no such thing.
  const behind = kind === "clip" && ground === "none" ? "colour" : ground;
  const [shape, setShape] = useState<ClipShape>(last.shape);
  const [picture, setPicture] = useState<ClipPicture | null>(null);
  const [said, setSaid] = useState("");
  /** How far the file is, 0…1, or null while none is being made. */
  const [done, setDone] = useState<number | null>(null);
  const [drawn, setDrawn] = useState(true);
  const [made, setMade] = useState<Made | null>(null);
  const view = useRef<HTMLCanvasElement>(null);
  /** The same picture in the other places it shows: an emoji is on dark and on light, large and as small as in a line of text. */
  const copies = useRef<HTMLDivElement>(null);
  const bench = useRef<ClipBench | null>(null);
  /** Which bench that is: a new one has to look at everything again. */
  const [round, setRound] = useState(0);
  const making = useRef<AbortController | null>(null);
  /** When the move that plays began. */
  const began = useRef(0);
  const box = useRef<HTMLDivElement>(null);

  const inIt = useMemo(() => others.filter((b) => who.includes(b.id)), [others, who]);
  const poser = useMemo(() => (onSign ? takeUpSign(style, { words: "" }) : putDownSign(style)), [style, onSign]);
  /** Who does what: all there is to know to see how far they reach. */
  const doing = useMemo(() => ({ style: poser, temper, others: inIt.map((b) => ({ style: b.style, temper: b.temper ?? temper })), act }), [poser, temper, inIt, act]);
  /** The same with the words on it: on its sign, or over the picture. */
  const saying = useMemo(() => (onSign ? { ...doing, style: { ...poser, sign: { ...poser.sign, words } }, words: "" } : { ...doing, words }), [doing, poser, onSign, words]);
  const ask = useMemo<ClipAsk>(() => ({ ...saying, behind, light, accent, picture }), [saying, behind, light, accent, picture]);
  const stick = useMemo<StickerAsk>(() => ({ ...saying, accent, goes, edge }), [saying, accent, goes, edge]);
  const wanted = useMemo(() => ({ kind, ask: kind === "sticker" ? stick : ask, shape }), [kind, ask, stick, shape]);
  // With motion reduced a clip is one picture here too. The file moves.
  const [calm, setCalm] = useState(false);
  useEffect(() => setCalm(reducedMotion()), []);
  const still = kind === "picture", held = still || calm;

  // How close a sticker is seen, once what they do has been looked at. Until then the one before it stays.
  const [reach, setReach] = useState<{ of: object; box: Box } | null>(null);
  const known = reach?.of === doing;
  const busy = done !== null;
  useEffect(() => {
    if (kind !== "sticker" || known || busy || !bench.current) return;
    const stop = new AbortController();
    measured(bench.current, { ...doing, accent, goes: "chat", edge: "white" }, stop.signal)
      .then((found) => setReach({ of: doing, box: found }))
      .catch((e: unknown) => void (stop.signal.aborted || logFail("Lens Buddy", "measure a sticker")(e)));
    return () => stop.abort();
  }, [kind, known, busy, doing, accent, round]);
  const sticker = useMemo(() => (kind === "sticker" && reach && known ? new Sticker(stick, reach.box) : null), [kind, reach, known, stick]);
  const take = useMemo(() => {
    if (kind === "sticker" && !sticker) return null;
    const it = sticker ? sticker.take() : new Take(ask);
    if (held) it.pose();
    return it;
  }, [kind, sticker, ask, held]);
  const portraits = useThumbs(others.map((b) => ({ id: b.id, style: b.style, temper: b.temper })), light, accent);
  // A few moves, or all of them. The chosen one is there in any case.
  const [all, setAll] = useState(false);
  const first: readonly ClipAct[] = CLIP_ACTS.slice(0, CLIP_FIRST), every: readonly ClipAct[] = CLIP_ACTS;
  const acts = all ? (every.includes(act) ? every : [...every, act]) : first.includes(act) ? first : [...first.slice(0, -1), act];
  const doings = useThumbs(acts.map((a) => ({ id: a, style: poser, act: a })), light, accent);
  const [w, h] = viewSize(shape);

  useEffect(() => {
    // A graphics card that took the job and could not do it leaves it to the processor, on a fresh bench.
    const open = () => {
      bench.current?.dispose();
      bench.current = null;
      try {
        bench.current = new ClipBench(open);
        setRound((n) => n + 1);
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

  useEffect(() => void (last = { act, behind: ground, shape, goes, edge, onSign }), [act, ground, shape, goes, edge, onSign]);
  // The key that opened this is gone, so the keyboard carries on from what is chosen here.
  useEffect(() => box.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus({ preventScroll: true }), []);
  // A new move plays from its start. Anything else changes while it plays.
  useEffect(() => void (began.current = performance.now()), [act]);
  // A file is let go once there is another, or none.
  useEffect(() => (made ? () => URL.revokeObjectURL(made.url) : undefined), [made]);
  const file = made?.of === wanted ? made : null;
  /** A sticker that was made shows itself: this is the file. */
  const shown = kind === "sticker" && !calm ? (file?.url ?? null) : null;

  /** Shows a picture that is ready, everywhere it shows. */
  const spread = useCallback((from: HTMLCanvasElement) => {
    for (const c of [view.current, ...(copies.current?.querySelectorAll("canvas") ?? [])]) {
      const g = c && c !== from ? c.getContext("2d") : null;
      if (!g) continue;
      g.clearRect(0, 0, g.canvas.width, g.canvas.height);
      g.imageSmoothingQuality = "high";
      g.drawImage(from, 0, 0, g.canvas.width, g.canvas.height);
    }
  }, []);

  // It, playing or held still. While a file is made this stands aside, and each of its pictures shows instead.
  useEffect(() => {
    const g = busy || shown || !take ? null : view.current?.getContext("2d");
    if (!g || !take) return;
    let frame = 0, at = -1, drew = 0, by: ClipBench | null = null;
    const show = (now: number) => {
      frame = requestAnimationFrame(show);
      const on = bench.current;
      const next = held ? 0 : Math.max(0, Math.floor(((now - began.current) / 1000) * CLIP_FPS)) % take.frames;
      // The same picture again, now and then, until the solid body has arrived. `by` drew that one.
      if (!on || (next === at && (by === on || now - drew < AGAIN_MS)) || now - drew < 1000 / on.mostFps(take) - 3) return;
      at = next;
      drew = now;
      by = on.whole ? on : null;
      if (!held) take.seek(at);
      if (sticker) {
        g.putImageData(sticker.picture(on, take, held ? 1 : 0), 0, 0);
        spread(g.canvas);
      } else on.draw(g, take, held ? 1 : 0);
    };
    frame = requestAnimationFrame(show);
    return () => cancelAnimationFrame(frame);
  }, [take, sticker, held, busy, shown, spread, w, h]);

  const pickBehind = async (next: ClipBehind) => {
    setSaid("");
    if (next !== "wallpaper" || picture) return setBehind(next);
    const url = await wallpaper?.();
    const got = url ? await pictureAt(url) : null;
    if (!got) return setSaid(CLIP_COPY.noWallpaper);
    setPicture(got);
    setBehind("wallpaper");
  };

  /** The file as it is now: the one that is there, or a new one. Null where there is none, and why is said. */
  const make = async (): Promise<Made | null> => {
    if (file) return file;
    if (!bench.current) return null;
    const stop = new AbortController();
    making.current = stop;
    setDone(0);
    try {
      const on = (far: number, frame: HTMLCanvasElement) => {
        setDone(far);
        spread(frame);
      };
      const got = await (kind === "sticker" ? makeSticker(bench.current, stick, on, stop.signal) : (still ? makePicture : makeClip)(bench.current, ask, size, on, stop.signal));
      const it = { of: wanted, name: clipFileName(name, act, { kind, goes, others: inIt.length > 0 }), file: got, url: URL.createObjectURL(got) };
      setMade(it);
      return it;
    } catch (e) {
      if (stop.signal.aborted) setSaid(CLIP_COPY.stopped);
      else {
        logFail("Lens Buddy", `make a ${kind}`)(e);
        setSaid(e instanceof NoEncoder ? CLIP_COPY.noEncoder : e instanceof TooLarge ? CLIP_COPY.tooLarge : CLIP_COPY.failed[kind]);
      }
      return null;
    } finally {
      making.current = null;
      setDone(null);
    }
  };
  const save = async () => {
    setSaid("");
    const it = await make();
    if (!it) return;
    saveFile(it.name, it.file, it.file.type);
    setSaid(CLIP_COPY.saved(it.name) + (kind === "sticker" ? CLIP_COPY.addIt[goes] : ""));
  };
  const copy = async () => {
    setSaid("");
    const it = await make();
    if (it) setSaid((await (still ? copyPicture(it.file) : copyFile?.(it.name, it.file))) ? CLIP_COPY.copied[kind] : CLIP_COPY.notCopied);
  };

  const paint = useMemo(() => paintFor(style, light, accent), [style, light, accent]);
  // The wallpaper is only opened once it is picked. Until then its key has an icon.
  const grounds = useMemo(
    () =>
      (["colour", "dark", "light", ...(wallpaper ? ["wallpaper" as const] : []), ...(still ? ["none" as const] : [])] as const).map((id) => ({
        id,
        pic:
          id === "none" ? <Slash {...ICON} size={18} />
          : id === "wallpaper" && !picture ? <Monitor {...ICON} size={18} />
          : <Ground ask={{ style, temper, act: "hello", behind: id, accent, picture }} paint={paint} />,
      })),
    [style, temper, accent, picture, paint, wallpaper, still],
  );
  const size = still ? pictureSize(shape) : CLIP_SIZE[shape];
  const everyone = who.length > 0 && inIt.length === others.length;
  const dpr = typeof devicePixelRatio === "number" ? Math.min(2, Math.max(1, devicePixelRatio)) : 1;
  const sticks = kind === "sticker", px = STICKERS[goes].size;
  const label = clipName([name, ...inIt.map((b) => b.name)], act, still);
  const line = sticks ? stickerLine(goes, clipFrames(act, temper) / CLIP_FPS, file?.file.size ?? null) : still ? pictureLine(size, act) : clipLine((take?.frames ?? 0) / CLIP_FPS, size);
  const canCopy = still || !!copyFile;
  /** One place an emoji shows: the first is the one that is drawn, the others are copies of it. */
  const emoji = (side: (typeof SIDES)[number], wide: 128 | 32) => {
    const first = side === "dark" && wide === 128, to = { width: px, height: px, className: wide === 32 ? "is-small" : undefined };
    return shown ? <img src={shown} alt={first ? label : ""} {...to} draggable={false} /> : <canvas ref={first ? view : undefined} {...to} {...(first ? { role: "img", "aria-label": label } : { "aria-hidden": true })} />;
  };

  return (
    <div className="bst-tab bst-clip" role="group" aria-labelledby={`${id}-title`} ref={box}>
      <div className="bst-clip-top">
        <IconButton size="sm" label={CLIP_COPY.back} icon={<ArrowLeft {...ICON} />} onClick={onBack} />
        <h2 id={`${id}-title`}>{CLIP_COPY.make[kind]}</h2>
        <Segmented className="bst-clip-kind" value={kind} label={CLIP_COPY.kind} disabled={busy} options={KINDS.map((k) => ({ id: k, label: CLIP_COPY.kinds[k] }))} onChange={setKind} />
      </div>
      <div className="bst-clip-body">
        <div className="bst-clip-left">
          <figure className="bst-clip-view">
            {sticks && goes === "emoji" ? (
              <div className="bst-clip-stage is-emoji" ref={copies} key="emoji">
                {SIDES.map((side) => (
                  <span key={side} className={`is-${side}`}>
                    {emoji(side, 128)}
                    {emoji(side, 32)}
                  </span>
                ))}
              </div>
            ) : (
              <div className={`bst-clip-stage${sticks || behind === "none" ? " is-clear" : ""}`} key={sticks ? "sticker" : "clip"}>
                {shown ? (
                  <img src={shown} alt={label} width={px} height={px} draggable={false} />
                ) : (
                  <canvas ref={view} width={sticks ? px : Math.round(w * dpr)} height={sticks ? px : Math.round(h * dpr)} role="img" aria-label={label} />
                )}
              </div>
            )}
            <figcaption className="bst-line">{line}</figcaption>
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
            <div className="bst-sec-top is-keyed">
              <h3 id={`${id}-act`}>{CLIP_COPY.act(inIt.length > 0)}</h3>
              <span className="bst-sec-now">{actLabel(act, still)}</span>
              <Button size="sm" variant="ghost" aria-expanded={all} onClick={() => setAll(!all)}>
                {all ? CLIP_COPY.fewer : CLIP_COPY.more}
              </Button>
            </div>
            <Choices
              className="bst-acts"
              labelledBy={`${id}-act`}
              value={act}
              options={acts.map((a) => ({ id: a, name: actLabel(a, still), tip: true, disabled: busy }))}
              onChange={setAct}
              render={(o) => (
                <span className="bst-thing-pic">
                  {doings[o.id] ? <img src={doings[o.id]} alt="" draggable={false} /> : null}
                  {o.id === "round" && !still ? <Rotate3d className="bst-key-sign" {...ICON} /> : null}
                </span>
              )}
            />
          </section>
          {sticks ? (
            <>
              <section className="bst-sec">
                <h3>{CLIP_COPY.goes}</h3>
                <Segmented value={goes} label={CLIP_COPY.goes} disabled={busy} options={(Object.keys(STICKERS) as StickerFor[]).map((f) => ({ id: f, label: CLIP_COPY.places[f] }))} onChange={setGoes} />
              </section>
              <section className="bst-sec">
                <h3>{CLIP_COPY.edge}</h3>
                <Segmented value={edge} label={CLIP_COPY.edge} disabled={busy} options={STICKER_EDGES.map((e) => ({ id: e, label: CLIP_COPY.edges[e] }))} onChange={setEdge} />
              </section>
            </>
          ) : (
            <>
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
            </>
          )}
          <section className="bst-sec">
            <div className="bst-sec-top is-keyed">
              <label htmlFor={`${id}-words`}>
                <h3>{CLIP_COPY.words}</h3>
              </label>
              <Segmented
                className="bst-clip-words"
                value={onSign ? "sign" : "over"}
                label={CLIP_COPY.wordsAt}
                disabled={busy}
                options={[{ id: "over", label: CLIP_COPY.wordsOver(sticks) }, { id: "sign", label: CLIP_COPY.wordsSign }]}
                onChange={(at) => setOnSign(at === "sign")}
              />
            </div>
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
              <>
                {canCopy ? (
                  <Button variant={sticks && goes === "chat" ? "primary" : undefined} icon={<Copy {...ICON} />} disabled={!drawn} onClick={() => void copy()}>
                    {CLIP_COPY.copy}
                  </Button>
                ) : null}
                <Button variant={canCopy && sticks && goes === "chat" ? undefined : "primary"} icon={<Download {...ICON} />} disabled={!drawn} onClick={() => void save()}>
                  {CLIP_COPY.save}
                </Button>
              </>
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
