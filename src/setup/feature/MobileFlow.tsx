// Lens Mobile setup (docs/MOBILE.md, "Setting up"): what it is and how it stays private, what
// phones may do, pairing by QR code, and what is on the phone. It follows docs/SETUP_PATTERN.md:
// choices are saved at Finish. The pairing page is this setup's device check: Lens Mobile is on
// while that page is open so the code can be scanned, and Skip setup puts back exactly what was
// there before, removing any phone paired along the way.
import React, { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { Bot, MessageCircle, Monitor, Music2, ShieldCheck, Smartphone, Wifi } from "lucide-react";
import { RainbowOrb } from "../Tour";
import { SetupSlides, SlideHead, TryItem, DoneSlide } from "./SetupSlides";
import { MOBILE_LEVELS, MOBILE_PAGES, MOBILE_TUTORIAL, mobileDraft, mobileSummary, pairedDuring, type MobileDraft } from "./flows";
import { EVENT_MOBILE, mobile, type MobileInfo } from "../../mobile/api";
import { qrDataUrl } from "../../music/MusicSettingsExtras";
import { quiet } from "../../ui/oops";

export const MobileFlow: React.FC<{ onClose: () => void; onSaved: (on: boolean, level: string) => void; accent?: string }> = ({ onClose, onSaved, accent }) => {
  const [index, setIndex] = useState(0);
  const [info, setInfo] = useState<MobileInfo | null>(null);
  const before = useRef<{ on: boolean; level: string; ids: string[] } | null>(null);
  const [draft, setDraft] = useState<MobileDraft>({ level: "full" });
  const [error, setError] = useState<string | null>(null);
  const page = MOBILE_PAGES[index].id;
  const eyebrow = (what: string) => `Step ${index + 1} of ${MOBILE_PAGES.length} · ${what}`;

  const adopt = (i: MobileInfo) => {
    setInfo(i);
    if (!before.current) {
      before.current = { on: i.on, level: i.level, ids: i.devices.map((d) => d.id) };
      setDraft(mobileDraft(i.level));
    }
  };
  const run = (p: Promise<MobileInfo>) => p.then((i) => (adopt(i), setError(null))).catch((e) => setError(String(e)));

  useEffect(() => {
    void run(mobile.status());
    const un = listen<MobileInfo>(EVENT_MOBILE, (e) => setInfo(e.payload));
    return () => void un.then((f) => f()).catch(quiet);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The pairing page: Lens Mobile on at the chosen level, with a code showing. A used or expired
  // code is replaced while the page stays open.
  useEffect(() => {
    if (page !== "pair" || !before.current) return;
    void run(
      mobile
        .setOn(true)
        .then(() => mobile.setLevel(draft.level))
        .then(() => mobile.pair()),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, draft.level, !!before.current]);

  const fresh = info && before.current ? pairedDuring(before.current.ids, info.devices.map((d) => d.id)) : [];
  const phones = info ? info.devices.map((d) => d.name) : [];
  const qr = page === "pair" && info?.pairUrl ? qrDataUrl(info.pairUrl) : null;

  const skipAll = () => {
    const b = before.current;
    if (b && info) {
      // Back to how it was: the phones paired here go, then the level and the switch.
      void Promise.all(pairedDuring(b.ids, info.devices.map((d) => d.id)).map((id) => mobile.remove(id).catch(quiet)))
        .then(() => mobile.cancelPair())
        .then(() => mobile.setLevel(b.level))
        .then(() => mobile.setOn(b.on))
        .catch(quiet);
    }
    onClose();
  };
  const finish = () => {
    void mobile
      .setOn(true)
      .then(() => mobile.setLevel(draft.level))
      .then(() => onSaved(true, draft.level))
      .catch(quiet)
      .finally(onClose);
  };

  return (
    <SetupSlides
      title="Set up Lens Mobile"
      accent={accent}
      pages={MOBILE_PAGES}
      index={index}
      onIndex={setIndex}
      onSkipAll={skipAll}
      onFinish={finish}
      onSkipStep={() => setIndex((i) => Math.min(MOBILE_PAGES.length - 1, i + 1))}
      nextLabel={page === "welcome" ? "Let's go" : page === "level" ? "Show the code" : page === "pair" && fresh.length === 0 ? "Pair later" : page === "done" ? "Finish" : undefined}
      skippable={(id) => MOBILE_TUTORIAL.has(id)}
    >
      {page === "welcome" && (
        <div className="wiz-slide wiz-split tour-split">
          <div className="wiz-split-text">
            <RainbowOrb size="small" />
            <SlideHead eyebrow="Lens Mobile" title="Your whole PC, on your phone" lead="See your desktop, message Lens, answer your agents and run the music from the sofa." sub="About a minute. Skip setup and Lens Mobile stays as it was." />
          </div>
          <ul className="fsu-promises" aria-label="How Lens Mobile stays private">
            <li>
              <Smartphone size={18} aria-hidden />
              <span>
                <b>Nothing to install</b>
                Scan one code and Lens Mobile opens in your phone's browser. No app, no account.
              </span>
            </li>
            <li>
              <Wifi size={18} aria-hidden />
              <span>
                <b>Your home network only</b>
                Nothing goes through the internet. Lens answers phones on your own Wi-Fi and no others.
              </span>
            </li>
            <li>
              <ShieldCheck size={18} aria-hidden />
              <span>
                <b>Sealed</b>
                Every message is locked with a key from the code, which never crosses the network. Forget a phone and it is refused from then on.
              </span>
            </li>
          </ul>
        </div>
      )}

      {page === "level" && (
        <div className="wiz-slide wiz-slide-wide">
          <SlideHead eyebrow={eyebrow("What phones can do")} title="How much may a phone do?" lead="Everything makes a paired phone as good as sitting at the PC. Choose the smaller set for a shared or family phone." sub="You can change this any time in Settings › Lens Mobile." />
          <div className="tour-paths" role="radiogroup" aria-label="What phones can do">
            {MOBILE_LEVELS.map((o) => (
              <button key={o.id} data-weight="medium" type="button" role="radio" aria-checked={draft.level === o.id} className={`tour-path-btn ${draft.level === o.id ? "is-on" : ""}`} onClick={() => setDraft({ level: o.id })}>
                <span className="tour-path-title">{o.label}</span>
                <span className="tour-path-desc">{o.line}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {page === "pair" && (
        <div className="wiz-slide wiz-split tour-split">
          <div className="wiz-split-text">
            <SlideHead
              eyebrow={eyebrow("Pair your phone")}
              title={fresh.length ? "Your phone is paired" : "Scan this with your phone"}
              lead={fresh.length ? "It reconnects by itself from now on. Scan again with another phone to add it." : "Put your phone on the same Wi-Fi as this PC, open its camera, point it at the code and tap the link."}
              sub={error ?? info?.note ?? "Lens Mobile is on while this page is open so the code works. Skip setup turns it back off. If Windows asks about the network, allow Private networks only."}
            />
          </div>
          <div className="fsu-pair">
            {qr ? <img className="fsu-qr" src={qr} alt="Code to pair a phone with Lens Mobile" /> : <div className="fsu-qr fsu-qr-wait" aria-busy="true" />}
            <ul className="fsu-tries">
              <TryItem done={fresh.length > 0} icon={<Smartphone size={16} aria-hidden />} title="Scan the code" line={fresh.length ? `Paired: ${info?.devices.filter((d) => fresh.includes(d.id)).map((d) => d.name).join(", ")}` : "The code works for one phone, for five minutes."} />
            </ul>
            <button type="button" data-weight="medium" className="cc-btn-ghost" onClick={() => run(mobile.pair())}>
              {fresh.length ? "Pair another phone" : "New code"}
            </button>
          </div>
        </div>
      )}

      {page === "tour" && (
        <div className="wiz-slide wiz-split tour-split">
          <div className="wiz-split-text">
            <SlideHead eyebrow={eyebrow("On your phone")} title="What you'll find there" lead="Five tabs along the bottom, and a gear for the phone's own settings and your PC's theme." sub="On your phone, use Add to Home Screen so Lens Mobile opens like an app." />
          </div>
          <ul className="fsu-promises" aria-label="Lens Mobile's tabs">
            <li>
              <Monitor size={18} aria-hidden />
              <span>
                <b>Desk</b>
                Your desktop, live. Tap to click. Turn the phone sideways and it fills the screen.
              </span>
            </li>
            <li>
              <MessageCircle size={18} aria-hidden />
              <span>
                <b>Chat</b>
                Message Lens. It answers and can act on your PC.
              </span>
            </li>
            <li>
              <Bot size={18} aria-hidden />
              <span>
                <b>Agents</b>
                Allow, turn down or stop what Lens and connected apps ask to do.
              </span>
            </li>
            <li>
              <Music2 size={18} aria-hidden />
              <span>
                <b>Remote</b>
                A trackpad, keys, and Lens Music with lyrics and a sleep timer.
              </span>
            </li>
          </ul>
        </div>
      )}

      {page === "done" && <DoneSlide title="Lens Mobile is ready" sub="Finish saves these. Paired phones, what they can do and Forget are in Settings › Lens Mobile." rows={mobileSummary(draft, phones)} />}
    </SetupSlides>
  );
};
