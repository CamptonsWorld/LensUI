import React, { useEffect, useState } from "react";
import { emit, listen } from "@tauri-apps/api/event";
import { Gamepad2, Hand, Smartphone } from "lucide-react";
import { Hero, HeroTile, Row, Section, Segmented, StateNote, Toggle } from "../ui/primitives";
import type { PageProps } from "./common";
import { EVENT_MOBILE, mobile, openFeatureSetup, seenLine, type MobileInfo } from "../../mobile/api";
import { encodeQr, qrSvg } from "../../music/qr";
import "./mobilePage.css";
import { ARCADE_ON } from "../../features";
import { oops, quiet } from "../../ui/oops";

/** The pairing QR as an image (generated on this PC; nothing is fetched). */
function qrDataUrl(text: string): string | null {
  try {
    return `data:image/svg+xml;utf8,${encodeURIComponent(qrSvg(encodeQr(text)))}`;
  } catch {
    return null;
  }
}

/** Lens › Lens Mobile: the phone companion and the Lens Arcade (hidden unless ARCADE_ON). Camera gestures live on Hands-free. */
export const MobilePage: React.FC<PageProps> = ({ section, config, updateConfig }) => {
  const m = config.mobile ?? { enabled: false, level: "full" };
  const gesturesOn = !!(config.gestures as { enabled?: boolean } | undefined)?.enabled;
  const [info, setInfo] = useState<MobileInfo | null>(null);
  const [err, setErr] = useState<string | null>(null);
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
    const t = window.setInterval(() => setNow(Date.now()), 15000);
    return () => {
      window.clearInterval(t);
      [un].forEach((u) => u.then((f) => f()).catch(quiet));
    };
  }, []);

  const run = (p: Promise<MobileInfo>) => p.then((i) => (setInfo(i), setErr(null))).catch((e) => setErr(String(e)));
  const setMobile = (patch: Partial<typeof m>) => updateConfig({ ...config, mobile: { ...m, ...patch } });
  const setup = () => openFeatureSetup("mobile").catch(oops("open the Lens Mobile setup"));
  const turn = (on: boolean) => {
    // The first time (no phone paired yet), the setup turns it on: it shows the code and what
    // phones may do, and Skip setup leaves it off (docs/SETUP_PATTERN.md).
    if (on && (info?.devices.length ?? 0) === 0) {
      void setup();
      return;
    }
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
        <HeroTile icon={<Hand size={15} aria-hidden />} label="Camera gestures" value={gesturesOn ? "On, in Hands-free" : "In Hands-free"} active={gesturesOn} onClick={() => emit("lens://settings-tab", "handsfree#gestures").catch(oops("open Hands-free"))} />
        {ARCADE_ON && <HeroTile icon={<Gamepad2 size={15} aria-hidden />} label="Lens Arcade" value="3 games" onClick={() => mobile.openArcade().catch(oops("open Lens Arcade"))} />}
      </Hero>

      <Section id="phone" title="Lens Mobile" summary={info?.on ? `On at ${info.address}` : "Off"} forceOpen={section === "phone"}>
        <div className="lmob-intro" data-guide-id="mobile.phone">
          See and use this PC from your phone: your desktop live, a chat with Lens, and your agents' requests to allow or stop. It's a trackpad, keyboard and remote too{ARCADE_ON ? ", and a game controller" : ""}. Nothing to install: scan a code and your phone opens Lens Mobile in its browser, over your home Wi-Fi. Nothing goes through the internet.
        </div>
        <Row label="Lens Mobile" desc={info?.on ? `A phone icon shows in the Top Bar while it's on. ${phones.length ? "" : "Pair a phone below."}` : "Off. Nothing is served until you turn it on."}>
          <Toggle label="Lens Mobile" checked={!!info?.on} onChange={turn} />
        </Row>
        <Row label="Setup" desc="What phones can do, the pairing code and a look at what's on the phone, one step at a time.">
          <button type="button" data-weight="medium" className="cc-btn cc-btn-ghost" onClick={() => void setup()}>
            {(info?.devices.length ?? 0) > 0 ? "Run setup again" : "Set up Lens Mobile"}
          </button>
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

      {/* Hidden for now with its way back: build with LENS_ARCADE=1 (src/features.ts). */}
      {ARCADE_ON && (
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
      )}
    </>
  );
};

export default MobilePage;
