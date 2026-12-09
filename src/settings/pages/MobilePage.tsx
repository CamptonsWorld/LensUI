import React, { useEffect, useRef, useState } from "react";
import { emit, listen } from "@tauri-apps/api/event";
import { Camera, Gamepad2, Smartphone } from "lucide-react";
import { GestureGlyph } from "../../gestures/Glyphs";
import { Hero, HeroTile, Row, Section, Segmented, Select, StateNote, Toggle } from "../ui/primitives";
import { FillSlider } from "../ui/FillSlider";
import type { PageProps } from "./common";
import { EVENT_GESTURE_CAMERAS, EVENT_GESTURE_STATE, EVENT_MOBILE, gestures, mobile, openFeatureSetup, seenLine, type GestureCamera, type GestureState, type MobileInfo } from "../../mobile/api";
import { useHandFeed, toCamera } from "../../gestures/useHandFeed";
import { FigureView } from "../../gestures/figure";
import { rateLine } from "../../setup/feature/flows";
import { encodeQr, qrSvg } from "../../music/qr";
import { Classifier } from "../../gestures/classify";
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

const PICK = ACTIONS.map((a) => ({ id: a.id, label: a.label }));

/** Lens › Lens Mobile: the phone companion, camera gestures and the Lens Arcade. */
export const MobilePage: React.FC<PageProps> = ({ section, config, updateConfig }) => {
  const m = config.mobile ?? { enabled: false, level: "full" };
  const g: GestureSettings = (config.gestures as GestureSettings | undefined) ?? { enabled: false, when: "media", sensitivity: 3, off: [] };
  const [info, setInfo] = useState<MobileInfo | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [gs, setGs] = useState<GestureState>({ watching: false, awake: false });
  const [cameras, setCameras] = useState<GestureCamera[]>([]);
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
    const un3 = listen<GestureCamera[]>(EVENT_GESTURE_CAMERAS, (e) => setCameras(Array.isArray(e.payload) ? e.payload : []));
    const t = window.setInterval(() => setNow(Date.now()), 15000);
    return () => {
      window.clearInterval(t);
      [un, un2, un3].forEach((u) => u.then((f) => f()).catch(quiet));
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
  /** Turning gestures on the first time opens the setup; it switches them on at Finish. */
  const switchGestures = (on: boolean) => {
    if (on && !g.setupDone) openFeatureSetup("gestures").catch(oops("open the camera gestures setup"));
    else setGestures({ enabled: on });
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
          <Toggle label="Camera gestures" checked={g.enabled} onChange={switchGestures} />
        </HeroTile>
        <HeroTile icon={<Gamepad2 size={15} aria-hidden />} label="Lens Arcade" value="3 games" onClick={() => mobile.openArcade().catch(oops("open Lens Arcade"))} />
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
          <div>
            <button type="button" data-weight="medium" className="cc-btn cc-btn-ghost" onClick={() => openFeatureSetup("gestures").catch(oops("open the camera gestures setup"))}>
              {g.setupDone ? "Run setup again" : "Set up gestures"}
            </button>
          </div>
        </div>
        <Row label="Camera gestures" desc="Preview, off until you turn it on. Your hand is read on this PC and no picture is kept or sent. A camera chip shows in the Top Bar whenever the camera is on.">
          <Toggle label="Camera gestures" checked={g.enabled} onChange={switchGestures} />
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
        {cameras.length > 1 && (
          <Row label="Camera" desc="Which camera watches for your hand. Automatic picks a USB webcam, and never a virtual camera.">
            <Select
              label="Camera"
              value={g.camera ?? ""}
              options={[{ id: "", label: "Automatic" }, ...cameras.map((c) => ({ id: c.id, label: c.label }))]}
              onChange={(v) => setGestures({ camera: v })}
            />
          </Row>
        )}
        <Row label="Where you sit" desc={g.calibration ? "Lens answers a hand about where you held it up in the setup, so someone walking past doesn't move anything." : "Not set yet, so any hand in view can make a move. Set it so Lens answers only you, where you sit."}>
          <button type="button" data-weight="medium" className="cc-btn" onClick={() => openFeatureSetup("calibrate").catch(oops("open the camera gestures setup"))}>
            {g.calibration ? "Recalibrate" : "Set where you sit"}
          </button>
        </Row>
        <Row label="Always looking" desc={g.calibration ? "No open-palm wake: a hand where you sit works at once. Lens still ignores a hand passing by." : "No open-palm wake. Where you sit isn't set yet, so any hand in view works at once. Set it first."}>
          <Toggle label="Always looking" checked={!!g.alwaysLooking} disabled={!g.enabled} onChange={(v) => setGestures({ alwaysLooking: v })} />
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
        {gs.note && <StateNote kind="error">{gs.note}</StateNote>}
        {!g.enabled && (
          <StateNote
            kind="info"
            action={
              <button type="button" data-weight="medium" className="cc-btn" onClick={() => switchGestures(true)}>
                Turn on
              </button>
            }
          >
            Camera gestures are off, so your desktop doesn't answer your hand.
          </StateNote>
        )}
        <Practice enabled={g.enabled} sensitivity={g.sensitivity} rate={gs.rate} cost={gs.cost} level={gs.level} />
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
            <button key={id} type="button" className={`lmob-game lmob-game-${id}`} onClick={() => mobile.openArcade(id).catch(oops("open Lens Arcade"))}>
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
const Practice: React.FC<{ enabled: boolean; sensitivity: number; rate?: number | null; cost?: number | null; level?: number | null }> = ({ enabled, sensitivity, rate, cost, level }) => {
  const [on, setOn] = useState(false);
  const [seen, setSeen] = useState<string>("");
  const [pose, setPose] = useState<string>("");
  const [slide, setSlide] = useState<string>("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const clf = useRef(new Classifier({ sensitivity, alwaysAwake: true }));
  useEffect(() => clf.current.setOptions({ sensitivity }), [sensitivity]);
  // Gestures switched off while Practice is open: Practice stops too.
  useEffect(() => {
    if (!enabled) setOn(false);
  }, [enabled]);

  // The camera runs only while Practice is open and Settings is on screen (useHandFeed).
  const figure = useRef<FigureView | null>(null);
  if (!figure.current) figure.current = new FigureView(() => canvas.current);
  useEffect(() => () => figure.current?.stop(), []);
  useHandFeed(
    on,
    (hand) => {
      figure.current?.setHand(hand);
      if (!hand) {
        setPose("");
        setSlide("");
        clf.current.push(performance.now(), null);
        return;
      }
      // The practice view sees the person's view (already mirrored); the classifier expects the
      // camera's own image.
      const got = clf.current.push(performance.now(), toCamera(hand)) as readonly string[];
      setPose(POSE[String(clf.current.pose)] ?? "In view");
      // While a grab is held, the classifier reports how far the hand has slid (up is positive).
      const drag = clf.current.drag;
      setSlide(drag.active ? (drag.dy > 0 ? "Sliding up: volume up" : drag.dy < 0 ? "Sliding down: volume down" : "Pinch, hold and slide") : "");
      if (got.length) {
        const last = String(got[got.length - 1]);
        setSeen(SEEN[last] ?? last.replace(/_/g, " "));
      }
    },
    (b) => figure.current?.setBody(b),
  );

  return (
    <div className="lmob-practice">
      <div className="lmob-practice-head">
        <div>
          <b>Practice</b>
          <span>Shows you as a stick figure while this is open, never your picture. Moves don't do anything here, so try them freely. Pinch, hold and slide really changes the volume.</span>
        </div>
        <button type="button" data-weight="medium" className="cc-btn" disabled={!enabled} onClick={() => setOn((v) => !v)}>
          {on ? "Stop practice" : "Start practice"}
        </button>
      </div>
      {on && (
        <div className="lmob-practice-body">
          <canvas ref={canvas} width={320} height={240} className="lmob-skeleton" aria-label="You and your hand, as a stick figure" />
          <div className="lmob-practice-read" aria-live="polite">
            <span>Hand</span>
            <b>{pose || "Not in view"}</b>
            <span>Last gesture</span>
            <b>{slide ? (typeof level === "number" ? `Volume ${level} %` : slide) : seen || "None yet"}</b>
            {rateLine(rate) && <span className="lmob-practice-rate">{rateLine(rate)}</span>}
            {!!cost && <span className="lmob-practice-rate">Each check takes {cost} ms.</span>}
          </div>
        </div>
      )}
    </div>
  );
};

export default MobilePage;
