// Settings › Account: your Lens ID (docs/plans/lens-accounts.md, 0.7 wave 2).
// The keys never reach this page: every command returns public data, a file path or a kit code.
import React, { useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Copy, FileDown, KeyRound, Laptop, Upload } from "lucide-react";
import { Hero, HeroTile, Row, Section, StateNote } from "../ui/primitives";
import { Button } from "../../ui";
import { oops } from "../../ui/oops";
import { useResource } from "../useResource";
import type { PageProps } from "./common";
import type { IdentityStatus, KitSaved } from "../../types/generated";
import "./accountPage.css";

interface Profile {
  name?: string;
  updated?: string;
}
interface DeviceCert {
  device: string;
  name?: string;
  created?: string;
  revoked?: boolean;
}

const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "");

/** The ID card as it looks on screen: the Lens ID key, the name and the short ID (the picture replaces the key in wave 3). */
const idCard = (name: string, shortId: string) => (
  <div className="acct-card" aria-label={`Lens ID card for ${name}`}>
    <span className="acct-card-face" aria-hidden>
      <KeyRound size={18} strokeWidth={2.1} />
    </span>
    <span className="acct-card-text">
      <b>{name}</b>
      <span className="acct-card-id">{shortId}</span>
    </span>
  </div>
);

export const AccountPage: React.FC<PageProps> = ({ section }) => {
  const id = useResource<IdentityStatus>("identity_status");
  const st = id.data;
  const profile = (st?.profile ?? {}) as Profile;
  const devices = (st?.devices ?? []) as DeviceCert[];
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [kit, setKit] = useState<KitSaved | null>(null);
  const [kitText, setKitText] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const run = async <T,>(what: string, f: () => Promise<T>) => {
    setBusy(true);
    try {
      return await f();
    } catch (e) {
      oops(what)(e);
      return undefined;
    } finally {
      setBusy(false);
    }
  };

  const create = () =>
    run("make your Lens ID", async () => {
      const next = await invoke<IdentityStatus>("identity_create", { name, deviceName: null });
      id.set(next);
    });

  const rename = (value: string) =>
    run("change your name", async () => {
      const next = await invoke<IdentityStatus>("identity_profile_set", { changes: { name: value } });
      id.set(next);
      setRenaming(false);
    });

  const saveCard = () => run("save your ID card", async () => setSaved(await invoke<string>("identity_card_save")));
  const copyId = () => run("copy your Lens ID", async () => navigator.clipboard.writeText(st?.id ?? ""));
  const makeKit = () => run("make a Recovery kit", async () => setKit(await invoke<KitSaved>("identity_kit_save")));

  const pickKit = async (files: FileList | null) => {
    setRestoreError(null);
    const f = files?.[0];
    setKitText(f ? await f.text() : null);
  };
  const restore = async () => {
    if (!kitText) return;
    setBusy(true);
    setRestoreError(null);
    try {
      id.set(await invoke<IdentityStatus>("identity_kit_restore", { text: kitText, code }));
      setKitText(null);
      setCode("");
    } catch (e) {
      const msg = String(e).replace(/^Error:\s*/, "");
      setRestoreError(msg.length > 0 && msg.length < 140 ? msg : "That kit or code didn't work. Check the code, or pick the file again.");
    } finally {
      setBusy(false);
    }
  };

  if (id.loading && !st) return <StateNote kind="loading">Reading your Lens ID…</StateNote>;
  if (id.error) return <StateNote kind="error">Couldn't read your Lens ID. Close Settings and open it again.</StateNote>;

  const restoreSection = (
    <Section id="restore" title="Bring back a Lens ID" summary="From a Recovery kit" defaultOpen={section === "restore"} forceOpen={section === "restore"}>
      <p className="cc-desc">Pick your Recovery kit file and type the code printed with it. This PC joins your Lens ID as a new device.</p>
      <div className="acct-restore">
        <Button size="sm" icon={<Upload size={13} aria-hidden />} onClick={() => fileRef.current?.click()} disabled={busy}>
          {kitText ? "Kit picked" : "Pick kit file"}
        </Button>
        <input ref={fileRef} type="file" accept=".lenskit,application/json" hidden onChange={(e) => void pickKit(e.target.files)} />
        <input
          className="cc-input acct-code"
          aria-label="Kit code"
          placeholder="Kit code, for example 7QK4-M2XD-…"
          value={code}
          maxLength={40}
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => setCode(e.target.value)}
        />
        <Button size="sm" variant="primary" disabled={busy || !kitText || code.replace(/[^0-9a-z]/gi, "").length < 24} onClick={() => void restore()}>
          Bring it back
        </Button>
      </div>
      {restoreError && <p className="cc-desc acct-error">{restoreError}</p>}
    </Section>
  );

  // ---------------------------------------------------------------- no ID yet
  if (!st?.hasId) {
    return (
      <>
        <Section id="id" title="Your Lens ID" summary="Not made yet" forceOpen={section === "id"}>
          <p className="cc-desc acct-lede">
            A card with your name that you can hand to a friend or a tribe. Made on this PC, with no email or password.
          </p>
          <form
            className="acct-make"
            onSubmit={(e) => {
              e.preventDefault();
              if (name.trim()) void create();
            }}
          >
            <input className="cc-input" aria-label="Your name" placeholder="Your name" value={name} maxLength={48} autoFocus={section === "id"} onChange={(e) => setName(e.target.value)} />
            <Button size="sm" variant="primary" type="submit" icon={<KeyRound size={13} aria-hidden />} disabled={busy || !name.trim()}>
              Make my ID
            </Button>
          </form>
        </Section>
        {restoreSection}
      </>
    );
  }

  // ---------------------------------------------------------------- the ID
  const shown = profile.name ?? "Me";
  const live = devices.filter((d) => !d.revoked);
  return (
    <>
      <Hero>
        <HeroTile icon={<KeyRound size={15} aria-hidden />} label="Lens ID" value={st.shortId ?? "Not set"} active />
        <HeroTile icon={<Laptop size={15} aria-hidden />} label="Devices" value={String(live.length)} sub={live.length === 1 ? "This PC" : undefined} />
      </Hero>
      {st.locked && (
        <StateNote kind="info">
          This Windows account can't unlock this Lens ID's keys, so you can share its card but not change it. Bring it back from a Recovery kit to use it here.
        </StateNote>
      )}
      <Section id="id" title="Your Lens ID" summary={shown} forceOpen={section === "id"}>
        <div className="acct-hero">
          {idCard(shown, st.shortId ?? "")}
          <div className="acct-hero-actions">
            <Button size="sm" icon={<FileDown size={13} aria-hidden />} onClick={() => void saveCard()} disabled={busy}>
              Save ID card
            </Button>
            <Button size="sm" variant="ghost" icon={<Copy size={13} aria-hidden />} onClick={() => void copyId()} disabled={busy}>
              Copy ID
            </Button>
          </div>
        </div>
        {saved && <p className="cc-desc">Saved to {saved}. Send it to anyone who should know it's you. It holds your name and public keys, nothing private.</p>}
        <Row label="Name" desc="Shown on your card">
          {renaming ? (
            <form
              className="acct-rename"
              onSubmit={(e) => {
                e.preventDefault();
                const v = String(new FormData(e.currentTarget).get("name") ?? "").trim();
                if (v) void rename(v);
              }}
            >
              <input name="name" className="cc-input" defaultValue={shown} maxLength={48} aria-label="New name" autoFocus onKeyDown={(e) => e.key === "Escape" && setRenaming(false)} />
              <Button size="sm" type="submit" disabled={busy}>
                Save
              </Button>
            </form>
          ) : (
            <Button size="sm" variant="ghost" onClick={() => setRenaming(true)} disabled={busy || st.locked}>
              Change
            </Button>
          )}
        </Row>
        <Row label="Kept here" desc="Your keys stay on this PC, locked to your Windows account. Updates and reinstalls keep them." />
      </Section>

      <Section id="devices" title="Devices" summary={`${live.length} ${live.length === 1 ? "device" : "devices"}`} defaultOpen={section === "devices"} forceOpen={section === "devices"}>
        {live.map((d) => (
          <Row key={d.device} label={d.name || "Another PC"} desc={d.created ? `Added ${day(d.created)}` : undefined}>
            {d.device === st.thisDevice && <span className="sh-pill live">This PC</span>}
          </Row>
        ))}
      </Section>

      <Section id="kit" title="Recovery kit" summary="For a new PC or a Windows reset" defaultOpen={section === "kit"} forceOpen={section === "kit"}>
        <p className="cc-desc">
          A file plus a code that bring your Lens ID back on another PC. Keep the code somewhere apart from the file, on paper or in your password manager.
        </p>
        {kit ? (
          <div className="acct-kit" role="status">
            <span className="acct-kit-label">Your kit code. Write it down now: Lens won't show it again.</span>
            <code className="acct-kit-code">{kit.code}</code>
            <span className="cc-desc">Kit file saved to {kit.path}</span>
            <div className="acct-hero-actions">
              <Button size="sm" variant="ghost" icon={<Copy size={13} aria-hidden />} onClick={() => void navigator.clipboard.writeText(kit.code).catch(oops("copy the code"))}>
                Copy code
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setKit(null)}>
                I've saved it
              </Button>
            </div>
          </div>
        ) : (
          <Button size="sm" icon={<KeyRound size={13} aria-hidden />} onClick={() => void makeKit()} disabled={busy || st.locked}>
            Make my kit
          </Button>
        )}
      </Section>
      {st.locked && restoreSection}
    </>
  );
};
