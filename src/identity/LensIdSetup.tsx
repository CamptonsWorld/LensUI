// Lens ID setup, as one sheet any Lens window can show: say what a Lens ID is, pick a name and a
// picture, make it; afterwards the same sheet changes the name or picture and saves the ID card.
// The keys are made and kept by the identity core (src-tauri/src/identity); this file never sees
// one. Follows docs/SETUP_PATTERN.md: nothing is made until the last press, and every step can be
// left. Docs: docs/LENS_ID.md.
import React, { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { IdentityStatus } from "../types/generated";
import { PICTURE_COLORS, cleanPicture, colorFor, initialsOf, photoFrom, type Picture } from "./picture";
import "./lensId.css";

export const profileName = (s: IdentityStatus | null): string => {
  const p = s?.profile as { name?: unknown } | null | undefined;
  return typeof p?.name === "string" && p.name.trim() ? p.name : "";
};
export const profilePicture = (s: IdentityStatus | null): Picture | null => cleanPicture((s?.profile as { picture?: unknown } | null | undefined)?.picture);

export const IdFace: React.FC<{ name: string; picture: Picture | null; size?: "big" | "small" }> = ({ name, picture, size = "big" }) =>
  picture?.kind === "photo" ? (
    <img className="li-face" data-size={size} src={picture.data} alt="" draggable={false} />
  ) : (
    <span className="li-face" data-size={size} data-tone={PICTURE_COLORS.indexOf((picture?.color ?? colorFor(name || "?")) as (typeof PICTURE_COLORS)[number]) + 1} aria-hidden="true">{initialsOf(name || "?")}</span>
  );

export interface LensIdSetupProps {
  status: IdentityStatus | null;
  /** Called with the new status after the ID is made or changed. */
  onStatus: (s: IdentityStatus) => void;
  onClose: () => void;
  /** What the person was about to do, for the first line ("to post on Lens Forum"). */
  reason?: string;
  /**
   * A host with no identity core on a PC. The parity scenes pass a pretend `create`. The website
   * (tools/site/live/webid.ts) makes a real Lens ID whose key is kept in the browser, and says so
   * with `where: "browser"`.
   */
  demo?: { create: (name: string, picture: Picture | null) => IdentityStatus | Promise<IdentityStatus>; card?: () => Promise<string>; where?: "browser" };
}

export const LensIdSetup: React.FC<LensIdSetupProps> = ({ status, onStatus, onClose, reason, demo }) => {
  const has = !!status?.hasId;
  const locked = !!status?.locked;
  const [name, setName] = useState(profileName(status));
  const [picture, setPicture] = useState<Picture | null>(profilePicture(status));
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [made, setMade] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const clean = name.trim();
  const changed = has && (clean !== profileName(status) || JSON.stringify(picture) !== JSON.stringify(profilePicture(status)));

  const pick = async (f: File | undefined) => {
    if (!f) return;
    try {
      setPicture(await photoFrom(f));
      setNote(null);
    } catch (err) {
      setNote(err instanceof Error ? err.message : "Lens couldn't read that picture.");
    }
  };

  const save = async () => {
    if (!clean || busy) return;
    setBusy(true);
    setNote(null);
    try {
      let next: IdentityStatus;
      if (demo) next = await demo.create(clean, picture);
      else {
        if (!has) await invoke<IdentityStatus>("identity_create", { name: clean, deviceName: null });
        next = await invoke<IdentityStatus>("identity_profile_set", { changes: { name: clean, picture } });
      }
      onStatus(next);
      if (has) onClose();
      else setMade(true);
    } catch (err) {
      setNote(typeof err === "string" && err ? err : "That didn't work. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const saveCard = async () => {
    try {
      const text = demo ? ((await demo.card?.()) ?? "{}") : await invoke<string>("identity_card");
      const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `${clean || "my"}.lensid`;
      a.click();
      URL.revokeObjectURL(url);
      setNote("Saved your ID card. It holds your name and picture, never a key.");
    } catch {
      setNote("Lens couldn't save the card.");
    }
  };

  const web = demo?.where === "browser";
  const title = locked ? "Your Lens ID is locked" : made ? "This is you" : has ? "Your Lens ID" : "Make your Lens ID";
  return (
    <div className="li-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="li-sheet lens-enter" role="dialog" aria-label={title}>
        <header><b>{title}</b></header>
        {locked ? (
          <>
            <p>The keys for your Lens ID can't be opened from this Windows account, so Lens can't sign in as you here. You can still read everything.</p>
            <div className="li-row li-end"><button type="button" className="lens-raised is-primary" data-weight="heavy" onClick={onClose}>OK</button></div>
          </>
        ) : made ? (
          <>
            <div className="li-card">
              <IdFace name={clean} picture={picture} />
              <span className="li-card-text"><b>{clean}</b><i>{status?.shortId ?? ""}</i></span>
            </div>
            <ul className="li-facts">
              {web ? <li><b>It lives in this browser.</b> If you clear this site's data it is gone, and nobody can bring it back.</li> : <li><b>It lives on this PC.</b> Windows keeps the key locked to your account.</li>}
              <li><b>Your ID card is safe to share.</b> It is how people add you. Save a copy now if you like.</li>
              {web ? <li><b>Lens on your PC has its own Lens ID.</b> Joining the two comes later.</li> : <li><b>Moving to a new PC comes later.</b> Until then, this PC is where you sign in.</li>}
            </ul>
            <div className="li-row">
              <span className="li-hint" role="status">{note ?? "You can change your name and picture any time."}</span>
              <span className="li-keys">
                <button type="button" className="lens-raised" data-weight="medium" onClick={() => void saveCard()}>Save my ID card</button>
                <button type="button" className="lens-raised is-primary" data-weight="heavy" onClick={onClose}>Done</button>
              </span>
            </div>
          </>
        ) : (
          <form onSubmit={(e) => (e.preventDefault(), void save())}>
            {!has && (
              <>
                <p>{reason ? `You need a Lens ID ${reason}. ` : ""}A Lens ID is you, across everything in Lens. It is made here, in a second.</p>
                <ul className="li-facts">
                  <li><b>No email, no password.</b> {web ? "A key kept in this browser is the account." : "A key on this PC is the account."}</li>
                  <li><b>People see your name and picture.</b> {web ? "Nothing else about you." : "Nothing else about you or your PC."}</li>
                  <li><b>Nothing goes online by making it.</b> It is used only where you choose to sign in.</li>
                </ul>
              </>
            )}
            <div className="li-me">
              <IdFace name={clean} picture={picture} />
              <div className="li-fields">
                <input className="lens-pill-input" aria-label="Your name" placeholder="The name people will see" value={name} maxLength={40} autoFocus onChange={(e) => setName(e.target.value)} />
                <div className="li-pics" role="group" aria-label="Your picture">
                  {PICTURE_COLORS.map((c, i) => (
                    <button key={c} type="button" className="li-swatch" data-weight="light" data-tone={i + 1} aria-label={`Colour ${i + 1}`} aria-pressed={picture?.kind === "color" && picture.color === c} onClick={() => setPicture({ kind: "color", color: c })} />
                  ))}
                  <button type="button" className="lens-raised is-small" data-weight="medium" onClick={() => file.current?.click()}>{picture?.kind === "photo" ? "Change picture" : "Use a picture"}</button>
                  <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => (void pick(e.target.files?.[0]), (e.target.value = ""))} />
                </div>
              </div>
            </div>
            {has && status?.shortId && <p className="li-hint">Your short ID is {status.shortId}. It never changes.</p>}
            <div className="li-row">
              <span className="li-hint" role="status">{note ?? (picture?.kind === "photo" ? "Your picture is made small and kept in your ID. People you talk to can see it." : "Pick a colour, or use a picture.")}</span>
              <span className="li-keys">
                {has && <button type="button" className="lens-raised" data-weight="medium" onClick={() => void saveCard()}>Save my ID card</button>}
                <button type="button" className="lens-raised" data-weight="medium" onClick={onClose}>{has ? "Close" : "Not now"}</button>
                <button type="submit" className="lens-raised is-primary" data-weight="heavy" disabled={busy || !clean || (has && !changed)}>{has ? "Save" : "Make my Lens ID"}</button>
              </span>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
