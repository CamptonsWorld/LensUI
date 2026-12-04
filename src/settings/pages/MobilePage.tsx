import React, { useEffect, useRef, useState } from "react";
import { emit, listen } from "@tauri-apps/api/event";
import { Camera, Gamepad2, Grab, Hand, Pointer, Smartphone } from "lucide-react";
import { Hero, HeroTile, Row, Section, Segmented, Select, StateNote, Toggle } from "../ui/primitives";
import { FillSlider } from "../ui/FillSlider";
import type { PageProps } from "./common";
import { EVENT_GESTURE_STATE, EVENT_MOBILE, gestures, mobile, seenLine, type GestureState, type MobileInfo } from "../../mobile/api";
import { encodeQr, qrSvg } from "../../music/qr";
import { BONES, Classifier, type Hand as HandPoints } from "../../gestures/classify";
import { ACTIONS, GESTURES, actionFor, action, keyFor, remap, sensitivityWord, type ActionId, type GestureId, type GestureSettings, type RemapId } from "../../gestures/catalog";
import "./mobilePage.css";
import { oops, quiet } from "../../ui/oops";

/** The pairing QR as an image (generated on this PC; nothing is fetched). */
function qrDataUrl(text: string): string | null {
  try {
    return `data:image/svg+xml;utf8,${encodeURIComponent(qrSvg(encodeQr(text)))}`;
  } catch {
    return null;
  }
}

/** Line-drawn hands, Lucide style: 24 px, currentColor, round caps, no tile around them. */
const STROKE = 2.2;
const HAND = "M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15";
/** Lucide's hand with the index and thumb closed into a ring: the pinch. */
const PINCH = "M18 11V6a2 2 0 0 0-4 0M14 10V4a2 2 0 0 0-4 0v3M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34C4.8 18.5 4.5 16.4 5 14.4M10.6 10.5a3.1 3.1 0 1 1-6.2 0a3.1 3.1 0 1 1 6.2 0";
/** A small hand (Lucide's, scaled) with the stroke kept at the same weight. */
const Small: React.FC<{ d: string; x: number; y: number; s?: number }> = ({ d, x, y, s = 0.66 }) => (
  <path d={d} transform={`translate(${x} ${y}) scale(${s})`} strokeWidth={STROKE / s} />
);
const GLYPHS: Partial<Record<GestureId, React.ReactNode>> = {
  swipe_left: (
    <>
      <Small d={HAND} x={8} y={4} />
      <path d="M6 12H1.5M3.8 9.7 1.5 12l2.3 2.3" />
    </>
  ),
  swipe_right: (
    <>
      <Small d={HAND} x={0} y={4} />
      <path d="M17.5 12h5M20.2 9.7l2.3 2.3-2.3 2.3" />
    </>
  ),
  swipe_up: (
    <>
      <Small d={HAND} x={4} y={8.5} />
      <path d="M12 6.5V1.5M9.7 3.8 12 1.5l2.3 2.3" />
    </>
  ),
  swipe_down: (
    <>
      <Small d={HAND} x={4} y={0} />
      <path d="M12 17.5v5M9.7 20.2l2.3 2.3 2.3-2.3" />
    </>
  ),
  pinch: <path d={PINCH} />,
  grab: (
    <>
      <Small d={PINCH} x={0} y={4} s={0.68} />
      <path d="M20 3v18M17.7 5.3 20 3l2.3 2.3M17.7 18.7 20 21l2.3-2.3" />
    </>
  ),
};
const GestureGlyph: React.FC<{ id: GestureId }> = ({ id }) => {
  if (id === "wake") return <Hand size={22} strokeWidth={STROKE} aria-hidden />;
  if (id === "point") return <Pointer size={22} strokeWidth={STROKE} aria-hidden />;
  if (id === "fist") return <Grab size={22} strokeWidth={STROKE} aria-hidden />;
  return (
    <svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={STROKE} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {GLYPHS[id]}
    </svg>
  );
};

const PICK = ACTIONS.map((a) => ({ id: a.id, label: a.label }));

/** Lens › Lens Mobile: the phone companion, camera gestures and the Lens Arcade. */
export const MobilePage: React.FC<PageProps> = ({ section, config, updateConfig }) => {
  const m = config.mobile ?? { enabled: false, level: "full" };
  const g: GestureSettings = (config.gestures as GestureSettings | undefined) ?? { enabled: false, when: "media", sensitivity: 3, off: [] };
  const [info, setInfo] = useState<MobileInfo | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [gs, setGs] = useState<GestureState>({ watching: false, awake: false });
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    let paired = -1;
    mobile
      .status()
      .then((i) => {
        paired = i.devices.length;
        setInfo(i);
      })
      .catch(quiet);
    const un = listen<MobileInfo>(EVENT_MOBILE, (e) => {
      // Tells the "Phone & gestures" lesson that a phone was just paired.
      if (paired >= 0 && e.payload.devices.length > paired) emit("lens://guide/event", "phone-paired").catch(quiet);
      paired = e.payload.devices.length;
      setInfo(e.payload);
    });
    const un2 = listen<GestureState>(EVENT_GESTURE_STATE, (e) => setGs(e.payload));
    const t = window.setInterval(() => setNow(Date.now()), 15000);
    return () => {
      window.clearInterval(t);
      [un, un2].forEach((u) => u.then((f) => f()).catch(quiet));
    };
  }, []);

  const run = (p: Promise<MobileInfo>) => p.then((i) => (setInfo(i), setErr(null))).catch((e) => setErr(String(e)));
  const setMobile = (patch: Partial<typeof m>) => updateConfig({ ...config, mobile: { ...m, ...patch } });
  const setGestures = (patch: Partial<GestureSettings>) => {
    updateConfig({ ...config, gestures: { ...g, ...patch } as typeof config.gestures });
    // The setting is saved with the config; then the gestures window follows it.
    window.setTimeout(() => gestures.apply().catch(oops("apply the camera gesture settings")), 400);
  };
  /** Points one gesture row at an action. The default is stored as no key; Nothing turns it off. */
  const point = (id: RemapId, to: ActionId) => {
    const key = keyFor(g, id);
    setGestures({ map: remap(g, id, to), off: (g.off ?? []).filter((k) => k !== key) });
  };
  const turn = (on: boolean) => {
    setMobile({ enabled: on });
    run(mobile.setOn(on));
  };
  const qr = info?.pairUrl ? qrDataUrl(info.pairUrl) : null;
  const left = info?.pairExpiresMs ? Math.max(0, Math.round((info.pairExpiresMs - now) / 60000)) : 0;
  const phones = info?.devices ?? [];

  return (
    <>
      <Hero>
        <HeroTile icon={<Smartphone size={15} aria-hidden />} label="Lens Mobile" value={info?.on ? `${info.connected} connected` : "Off"} active={!!info?.on}>
          <Toggle label="Lens Mobile" checked={!!info?.on} onChange={turn} />
        </HeroTile>
        <HeroTile icon={<Camera size={15} aria-hidden />} label="Camera gestures" value={!g.enabled ? "Off" : gs.watching ? "Camera on" : "Waiting"} active={g.enabled}>
          <Toggle label="Camera gestures" checked={g.enabled} onChange={(v) => setGestures({ enabled: v })} />
        </HeroTile>
        <HeroTile icon={<Gamepad2 size={15} aria-hidden />} label="Lens Arcade" value="3 games" onClick={() => mobile.openArcade().catch((e) => setErr(String(e)))} />
      </Hero>

      <Section id="phone" title="Lens Mobile" summary={info?.on ? `On at ${info.address}` : "Off"} forceOpen={section === "phone"}>
        <div className="lmob-intro" data-guide-id="mobile.phone">
          See and use this PC from your phone: your desktop live, a chat with Lens, and your agents' requests to allow or stop. It's a trackpad, keyboard, remote and game controller too. Nothing to install: scan a code and your phone opens Lens Mobile in its browser, over your home Wi-Fi. Nothing goes through the internet.
        </div>
        <Row label="Lens Mobile" desc={info?.on ? `A phone icon shows in the Top Bar while it's on. ${phones.length ? "" : "Pair a phone below."}` : "Off. Nothing is served until you turn it on."}>
          <Toggle label="Lens Mobile" checked={!!info?.on} onChange={turn} />
        </Row>
        {info?.note && <StateNote kind="info">{info.note}</StateNote>}
        {info?.on && (
          <div className="lmob-pair">
            {qr ? (
              <>
                <img className="lmob-qr" src={qr} alt="Code to pair a phone with Lens Mobile" />
                <div className="lmob-pair-text">
                  <b>Scan with your phone's camera</b>
                  <ol>
                    <li>Make sure your phone is on the same Wi-Fi as this PC.</li>
                    <li>Open the camera and point it at the code, then tap the link.</li>
                    <li>Lens Mobile opens. Add it to your Home Screen to keep it one tap away.</li>
                  </ol>
                  <span className="lmob-fine">This code works for one phone and stops working in {left} minute{left === 1 ? "" : "s"}.</span>
                  <div>
                    <button type="button" data-weight="medium" className="cc-btn cc-btn-ghost" onClick={() => run(mobile.cancelPair())}>
                      Hide code
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="lmob-pair-text">
                <b>{phones.length ? "Paired phones reconnect by themselves." : "No phone paired yet."}</b>
                <div>
                  <button type="button" data-weight="medium" className="cc-btn" onClick={() => run(mobile.pair())}>
                    Pair a phone
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
        <Row label="What phones can do" desc={m.level === "remote" ? "Media, apps, Lens actions, slides and games. No desktop, chat, agents, trackpad or typing." : "Everything: your desktop, chat with Lens, agents, trackpad, keyboard, media, apps, slides and games."}>
          <Segmented
            label="What phones can do"
            value={m.level === "remote" ? "remote" : "full"}
            options={[
              { id: "full", label: "Everything" },
              { id: "remote", label: "Media, apps and games" },
            ]}
            onChange={(v) => {
              setMobile({ level: v });
              mobile.setLevel(v).then(setInfo).catch(oops("change what phones can do"));
            }}
          />
        </Row>
        {phones.length > 0 && (
          <div className="lmob-phones" aria-label="Paired phones">
            {phones.map((p) => (
              <div key={p.id} className="lmob-phone">
                <Smartphone size={16} aria-hidden />
                <div>
                  <b>{p.name}</b>
                  <span className={p.connected ? "lmob-on" : ""}>{seenLine(p.lastSeenMs, p.connected, now)}</span>
                </div>
                <button type="button" data-weight="medium" className="cc-btn cc-btn-ghost" onClick={() => run(mobile.remove(p.id))}>
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
        <details className="lmob-risk">
          <summary className="cc-desc">How Lens Mobile keeps this PC safe</summary>
          <ul className="cc-desc">
            <li>Off until you turn it on. Only phones on your home network (the same subnet) are answered.</li>
            <li>The code holds a one-time key that never crosses the network. When a phone first connects, Lens gives it a new key of its own, so a photo of the code is useless afterwards.</li>
            <li>Every message is encrypted and signed with that key, so others on your Wi-Fi can't read what you type or send commands, and recorded messages can't be replayed.</li>
            <li>Phones can only do what's listed above: no files, settings or programs. Windows keeps them out of administrator windows and the sign-in screen.</li>
            <li>Remove a phone here and it's refused from then on. Lens doesn't change the Windows Firewall; if Windows asks, allow Private networks only.</li>
            <li>Not protected: someone who controls your network and alters the page while it loads (the page uses plain HTTP, since a home network has no certificate). Use Lens Mobile on networks you trust.</li>
          </ul>
        </details>
        {err && (
          <div className="cc-desc lmob-error" role="alert">
            {err}
          </div>
        )}
      </Section>

      <Section id="gestures" title="Camera gestures" summary={g.enabled ? "On (preview)" : "Off"} forceOpen={section === "gestures"}>
        <div className="lmob-intro lmob-gx-intro" data-guide-id="mobile.gestures">
          Lift a hand to the webcam and your desktop moves with it. Wake Lens with an open palm, then swipe, pinch or point.
        </div>
        <Row label="Camera gestures" desc="Preview, off until you turn it on. Your hand is read on this PC and no picture is kept or sent. A camera chip shows in the Top Bar whenever the camera is on.">
          <Toggle label="Camera gestures" checked={g.enabled} onChange={(v) => setGestures({ enabled: v })} />
        </Row>
        <Row label="When the camera may be on">
          <Segmented
            label="When the camera may be on"
            value={(g.when as "media" | "games" | "always") || "media"}
            disabled={!g.enabled}
            options={[
              { id: "media", label: "While media plays" },
              { id: "games", label: "Only in games" },
              { id: "always", label: "Always" },
            ]}
            onChange={(v) => setGestures({ when: v })}
          />
        </Row>
        <Row label="Sensitivity" desc="How small a move Lens reacts to.">
          <div className="lmob-gx-sens">
            <FillSlider
              label="Sensitivity"
              value={g.sensitivity}
              min={1}
              max={5}
              unit=""
              valueText={sensitivityWord(g.sensitivity)}
              disabled={!g.enabled}
              onCommit={(v) => v !== g.sensitivity && setGestures({ sensitivity: v })}
            />
          </div>
        </Row>

        <div className="lmob-gx" role="list" aria-label="Your gestures">
          <div className="lmob-gx-head">Your gestures</div>
          {GESTURES.map((x) => {
            const now = x.remap ? actionFor(g, x.id as RemapId) : null;
            return (
              <div key={x.id} className={`lmob-gx-row ${now === "none" ? "is-off" : ""}`} role="listitem">
                <span className="lmob-gx-glyph">
                  <GestureGlyph id={x.id} />
                </span>
                <span className="lmob-gx-text">
                  <b>{x.name}</b>
                  <span>{now ? action(now).line : x.does}</span>
                </span>
                {now && (
                  <span className="lmob-gx-pick">
                    <Select label={`${x.name} does`} value={now} options={PICK} onChange={(v) => point(x.id as RemapId, v as ActionId)} />
                  </span>
                )}
              </div>
            );
          })}
        </div>

        <details className="lmob-more">
          <summary>More gesture settings</summary>
          <Row
            label="Swipe direction"
            desc={g.flip ? "Your hand points the way: swipe right for the next desktop." : "Content follows your hand, like a trackpad: swipe left for the next desktop."}
          >
            <Segmented
              label="Swipe direction"
              value={g.flip ? "points" : "follows"}
              options={[
                { id: "follows", label: "Content follows" },
                { id: "points", label: "Hand points the way" },
              ]}
              onChange={(v) => setGestures({ flip: v === "points" })}
            />
          </Row>
          <Row label="Show hints in the Top Bar" desc="When you pause with Lens awake, the camera chip lists your moves.">
            <Toggle label="Show hints in the Top Bar" checked={g.hints ?? true} onChange={(v) => setGestures({ hints: v })} />
          </Row>
        </details>
        {gs.note && <StateNote kind="error">{gs.note}</StateNote>}
        <Practice enabled={g.enabled} sensitivity={g.sensitivity} />
      </Section>

      <Section id="arcade" title="Lens Arcade" summary="Star Catcher, Paddle Duel, Lens Says" forceOpen={section === "arcade"}>
        <div className="lmob-intro" data-guide-id="mobile.arcade">
          Small games for the big screen. Play with a phone (Lens Mobile › Play), with your hand, or with the keyboard. Friends join from their own phones.
        </div>
        <div className="lmob-games">
          {[
            ["stars", "Star Catcher", "Catch the stars, dodge the rocks. Up to 4 players."],
            ["duel", "Paddle Duel", "Two phones, one ball. First to 7."],
            ["says", "Lens Says", "Copy the moves. Teaches the gestures."],
          ].map(([id, name, line]) => (
            <button key={id} type="button" className={`lmob-game lmob-game-${id}`} onClick={() => mobile.openArcade(id).catch((e) => setErr(String(e)))}>
              <i aria-hidden />
              <b>{name}</b>
              <span>{line}</span>
            </button>
          ))}
        </div>
      </Section>
    </>
  );
};

/** What Practice calls each move and pose, in the words the gesture list uses. */
const SEEN: Record<string, string> = {
  wake: "Open palm: Lens is awake",
  sleep: "Asleep",
  swipe_left: "Swipe left",
  swipe_right: "Swipe right",
  swipe_up: "Swipe up",
  swipe_down: "Swipe down",
  pinch: "Pinch",
  grab: "Pinch, hold and slide",
  release: "Let go",
  point: "Point up",
  fist: "Fist",
};
const POSE: Record<string, string> = { palm: "Open palm", fist: "Fist", point: "Pointing up", pinch: "Pinch", other: "In view" };

/** Practice: your hand's skeleton (never the video) and what Lens recognises, live. */
const Practice: React.FC<{ enabled: boolean; sensitivity: number }> = ({ enabled, sensitivity }) => {
  const [on, setOn] = useState(false);
  const [seen, setSeen] = useState<string>("");
  const [pose, setPose] = useState<string>("");
  const [slide, setSlide] = useState<string>("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const clf = useRef(new Classifier({ sensitivity, alwaysAwake: true }));

  useEffect(() => {
    if (!on) return;
    gestures.practice(true).catch(oops("start Practice"));
    const un = listen<number[]>("lens://gestures/points", (e) => {
      const pts = e.payload;
      const c = canvas.current;
      const ctx = c?.getContext("2d");
      if (!c || !ctx) return;
      const w = c.width;
      const h = c.height;
      ctx.clearRect(0, 0, w, h);
      if (pts.length < 63) {
        setPose("");
        setSlide("");
        clf.current.push(performance.now(), null);
        return;
      }
      const hand: HandPoints = [];
      for (let i = 0; i < 21; i++) hand.push([pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]]);
      ctx.strokeStyle = "rgba(250,250,250,0.85)";
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      for (const [a, b] of BONES) {
        ctx.beginPath();
        ctx.moveTo(hand[a][0] * w, hand[a][1] * h);
        ctx.lineTo(hand[b][0] * w, hand[b][1] * h);
        ctx.stroke();
      }
      ctx.fillStyle = "#60a5fa";
      for (const p of hand) {
        ctx.beginPath();
        ctx.arc(p[0] * w, p[1] * h, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      // The practice view sees the person's view (already mirrored); mirror back for the
      // classifier, which expects the camera's own image.
      const raw: HandPoints = hand.map((p) => [1 - p[0], p[1], p[2]]);
      // Gesture names are read as plain strings, so new moves ("grab", "release") show as they arrive.
      const got = clf.current.push(performance.now(), raw) as readonly string[];
      setPose(POSE[String(clf.current.pose)] ?? "In view");
      // While a grab is held, the classifier reports how far the hand has slid (dy < 0 is up).
      const drag = (clf.current as unknown as { drag?: { active?: boolean; dy?: number } }).drag;
      setSlide(drag?.active ? ((drag.dy ?? 0) < 0 ? "Sliding up: volume up" : "Sliding down: volume down") : "");
      if (got.length) {
        const last = String(got[got.length - 1]);
        setSeen(SEEN[last] ?? last.replace(/_/g, " "));
      }
    });
    return () => {
      gestures.practice(false).catch(quiet);
      un.then((f) => f()).catch(quiet);
    };
  }, [on]);

  return (
    <div className="lmob-practice">
      <div className="lmob-practice-head">
        <div>
          <b>Practice</b>
          <span>Shows your hand as lines while this is open. Moves don't do anything here, so try them freely.</span>
        </div>
        <button type="button" data-weight="medium" className="cc-btn" disabled={!enabled} onClick={() => setOn((v) => !v)}>
          {on ? "Stop practice" : "Start practice"}
        </button>
      </div>
      {on && (
        <div className="lmob-practice-body">
          <canvas ref={canvas} width={320} height={240} className="lmob-skeleton" aria-label="Your hand, as lines" />
          <div className="lmob-practice-read" aria-live="polite">
            <span>Hand</span>
            <b>{pose || "Not in view"}</b>
            <span>Last gesture</span>
            <b>{slide || seen || "None yet"}</b>
          </div>
        </div>
      )}
    </div>
  );
};

export default MobilePage;
