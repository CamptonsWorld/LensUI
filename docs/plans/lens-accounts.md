# Lens ID (accounts and profiles): study plan

Status: **building 0.7 wave 2** (core merged in PR 82; Settings › Account and Recovery kit in the wave 2 PR) · Owner thread: "Plan Lens accounts and profiles"

## The ask

Campton, 2026-12-06 (the accounts part of a longer message about the Lens Browser flyout):

> And let's start thinking about creating Lens accounts and profiles to unify our chat systems, app systems, and so on and so forth. Sort of a locally created cryptographic account that people can put online in an easy user-friendly way, either through drag and drop or an automatic assumption through the Lens browser.

Campton, 2026-12-07:

> Lens ID made? The local and export / shareable with online capabilities somehow after and effortless link between updates, thought out by fable and planned

The rest of the first message (bottom flyout in Lens Browser with built-in docs, talking to Lens through Claude or Google subscriptions, Lens Browser pinned to the Dock on fresh installs, resizable panes) is planned in its own threads.

## What it's for

One "you" across everything Campton makes. Today a person is a Lens Chat character list on one PC, a member key per tribe in TribeCode, a store library with no owner, and themes and pets that live and die with one install. A Lens ID is made on the PC in a second, needs no email, no password and no server, and carries your name, picture, themes, pets and contacts. When you want it online (TribeCode, a friend's Lens, a website), you hand it over by dragging your ID card in, or Lens Browser signs you in for you after you say yes once. Nothing ever reports home.

## Research

### What Lens and TribeCode already have

| Piece | Today | Where |
|---|---|---|
| Secret storage | Windows DPAPI vault for AI keys; clip sealing | `src-tauri/src/ai/secrets.rs`, `src-tauri/src/clip/seal.rs` |
| Crypto library | `ring` 0.17 is already a dependency (has Ed25519 signing) | `src-tauri/Cargo.toml` |
| Lens Chat | Named AI characters, Matrix rooms, web messengers; no notion of "me" beyond the PC | `docs/plans/lens-chat.md` |
| Store | Lens Apps (apps, plugins, library), no owner | `docs/plans/plugins.md` |
| TribeCode | Per-tribe member keys, plus an accounts scaffold (username, scrypt password, `tca_` sessions, providers Discord/GitHub/Google, guest device keys), flag-gated off | TribeCode `server/accounts.js`, `docs/ACCOUNTS.md` |
| Phone pairing | Lens Mobile pairs a phone to the PC | `docs/MOBILE.md` |
| Relay | "Lens Relay" (Cloudflare Worker, Durable Objects) proposed for P2P signalling | `docs/plans/end-to-end-experience.md` (PR 42) |

The TribeCode scaffold is the important one: it already supports several sign-in **providers** mapped onto one account. A Lens ID can be one more provider, so nothing there needs rewriting.

### How others do keypair identity

| Approach | How it works | What we take | Why not as-is |
|---|---|---|---|
| **Passkeys (WebAuthn)** | Device-held key per site, unlocked by Windows Hello | Windows Hello as the unlock gesture | A passkey is per website, not a portable "you" with a profile. The PRF extension (turning a passkey into an encryption key) is supported unevenly, and Windows Hello support for it is still patchy ([Corbado PRF guide](https://www.corbado.com/blog/passkeys-prf-webauthn), [Bitwarden thread](https://community.bitwarden.com/t/encryption-prf-via-windows-hello-passkey/94236)). Nice later, not a foundation. |
| **Nostr** | One secp256k1 key is you; profile is a signed event; browser extensions sign for sites (NIP-07) | Signed profile document; a browser that signs on your behalf with consent | One key forever, no rotation: lose it or leak it and you lose yourself. Too harsh for ordinary people. |
| **AT Protocol / Bluesky** | `did:plc` identity with separate **rotation keys** and signing keys; handle is a domain; account can move hosts ([identity guide](https://atproto.com/guides/identity), [did:plc spec](https://web.plc.directory/spec/v0.1/did-plc), [recovery](https://atproto.com/guides/account-recovery)) | The two-tier key idea: a rarely used root key that can replace everyday device keys; domain handles | Needs the PLC directory and a data server to be useful. Good bridge target later. |
| **did:key / did:web** (W3C DIDs) | A public key written as a string; or a key published at a domain | Our ID string can be read as `did:key`, and an optional public handle can be `did:web` on lensdesktop.com | Standards only, no product. |
| **Local-first sync** (Automerge, Yjs) | Each device keeps a full copy; changes merge without a server | Own-device sync of profile, themes, contacts | Not identity by itself. |

### The answer

Copy the shape of AT Protocol (root key plus device keys), the signing-browser idea from Nostr, and Windows Hello as the lock, in our own small format that reads as a W3C `did:key`. No server is needed for anything; a server only ever helps (a blind mailbox to reach your other devices, an optional public handle).

## What's built (2026-12-07)

| Piece | State |
|---|---|
| Identity core, `src-tauri/src/identity/` | **Built.** Root and device Ed25519 keys (`ring`), sealed with DPAPI like AI keys, signed profile, device certificates, ID card, sign-in proofs, schema + migration, damaged-file keep-aside. 9 unit tests. |
| Commands | **Built.** `identity_status`, `identity_create`, `identity_profile_set`, `identity_card`, `identity_card_read` (types in `src/types/generated.ts`). None ever returns a private key. |
| Settings › Account page, Recovery kit | **Built in wave 2**: make an ID, rename, Save ID card (`Documents\\Lens`), Copy ID, devices, make a Recovery kit (code shown once), Bring back a Lens ID from a kit (also over a locked ID, by its own kit only). Commands `identity_card_save`, `identity_kit_save`, `identity_kit_restore`. 11 Rust tests. User doc `docs/LENS_ID.md`. |
| Setup step, update-ladder check | Not yet (moved to wave 3 with the Lens-wide work, to keep wave 2 small). |
| Chat, store, themes, pets reading the profile | Not yet (0.7 wave 3). |
| Lens Browser sign-in | Core signing and checking built (`sign_challenge`, `verify_sign_in`); the browser bridge and consent card are 0.7 wave 4. |
| TribeCode sign-in, own-device sync, public handle | 0.8 and later. |

Nothing has run on a real PC yet: the tests run against a stand-in for DPAPI.

## Your ID follows every update

Campton's "effortless link between updates": you make your Lens ID once, and every later Lens finds it without you doing anything.

- **Where it lives**: `%APPDATA%\LensUI\identity\`, outside the install folder. Updates, reinstalls, the dev and release builds and rollbacks all use the same folder, so they all see the same ID.
- **Newer and older Lens read each other**: `identity.json` has a `schema` number. An older Lens keeps fields it doesn't know and never lowers the number; a newer Lens upgrades older files in place (`migrate`). Signatures cover sorted JSON, so the same profile checks out on every build. Tested in `survives_updates_newer_fields_are_kept_and_old_files_migrate`.
- **Crash-safe**: every write goes to a temp file and is renamed over the old one. A damaged file is copied aside, never deleted, and Lens won't make a new ID over keys that are still there.
- **The update ladder** (`tools/fresh/ladder.ps1`) gets one more check in wave 2: make an ID on the oldest build, update step by step, and confirm the same `lens:` short ID and a valid card at the end.
- **What an update can't carry**: the keys are sealed to your Windows account. A Windows reset or a new PC needs the Recovery kit or a second device. The plan says this plainly in Settings, never in small print.
- **No call home**: making, updating or checking an ID never touches the network.

## Export and share

- **ID card (`.lensid`)**: drag it out of Settings › Account, or Save. It holds your public profile and device certificates, never a key. Dropping one into Lens Chat adds that person as a contact with their name and picture, checked by signature (`identity_card_read`).
- **ID link**: "Copy my ID link" makes `lens://id?card=…` (the card, compressed). Opened on a PC with Lens, it shows the same contact card. Lens already handles `lens://` links (`src-tauri/src/bridge/`).
- **QR**: the same link as a QR code, for Lens Mobile and for a friend's phone.
- **Recovery kit (`.lenskit` + one printed page)**: your root key, encrypted with a kit code of 6 groups of 4 characters (PBKDF2-SHA256, 600,000 rounds, then AES-256-GCM, both in `ring`). The code is shown once and printed on the kit page, never stored in the file, so the file alone can't restore you. This is the "kit file plus second device" choice: the code exists, but only on the kit page, never in the file.

## Online later, without a server now

Everything online is built on two things the core already has: a signed card anyone can check, and a sign-in proof (`sign_challenge`) tied to one site and one challenge. So going online later adds pipes, not a new account:

1. **Lens Browser sign-in** (0.7 wave 4): a site asks, you say yes once, Lens Browser answers with a proof. Each site gets its own key, so sites can't link you to each other.
2. **TribeCode** (0.8): "Continue with Lens ID" checks the proof against your card in `server/accounts.js`, one more provider next to Discord, GitHub and Google.
3. **Your other devices** (0.8): QR pairing adds a device certificate; sync goes over your network or as sealed boxes through Lens Relay.
4. **A public handle** (later, only if wanted): `campton.lensdesktop.com` as a `did:web` pointing at your card.

## Design

### Keys

- **Root key** (Ed25519). Made once, on the first PC, during setup or from Settings. It does almost nothing day to day: it signs device keys and can revoke them. It is stored sealed with DPAPI and is also written into your **Recovery kit**.
- **Device key** (Ed25519), one per PC or phone, signed by the root. It signs everything real: your profile, chat messages, sign-ins. Losing a device means revoking one key, not losing yourself.
- **Unlock**: Windows Hello (or your Windows sign-in) before Lens uses a key for anything that leaves the PC. Inside Lens, it just works.
- **Your Lens ID** is the root public key, shown short (`lens:7QK4-M2XD`) with a full form `did:key:z6Mk…`. A friendly name (Campton) sits on top and isn't unique; the key is.

### The profile

One signed JSON document, versioned, small enough for a QR code without the picture:

```json
{ "v": 1, "id": "did:key:z6Mk…", "name": "Campton", "picture": "sha256:…", "pronouns": "",
  "theme": { "look": "obsidian", "dock": "matte" }, "pets": ["…"], "devices": ["…signed device keys…"],
  "updated": "2026-12-06T00:00:00Z", "sig": "…device signature…" }
```

Each app reads the parts it needs: Lens Chat (name, picture, characters you own), the store (your library), Studio (themes), Pets (your pets), TribeCode (name, picture). Private things (contacts, chat history, AI keys) are never in the public profile; they sync only between your own devices, encrypted.

### Putting it online, the easy way

1. **Drag and drop.** Settings › Account shows your **ID card**, a small matte card with your picture and name. Drag it into TribeCode, a friend's Lens Chat, or a site that accepts it. It's a `.lensid` file: the public profile only, never a key. To sign in with it, the receiving side sends a challenge and your Lens signs it after a Windows Hello tap.
2. **Lens Browser does it for you.** A site that supports Lens ID asks `window.lens.id.signIn({ challenge })`. Lens Browser shows one card: "Sign in to tribe.example as Campton?" with **Sign in** / **Not now** and "Remember for this site". After that, it's automatic on that site. Lens Browser never answers a site you haven't approved, and each site gets its own pairwise key so sites can't track you across each other (optional per site: "Show my Lens ID").
3. **QR for phones.** Lens Mobile scans a QR on the PC to add the phone as a device (the same pairing it already does, now signed by your root).

### Your other devices

Profile, themes, contacts and chat history sync between your own devices, end-to-end encrypted with keys only your devices hold. On the same network they talk directly; elsewhere they leave sealed boxes in Lens Relay, which can't read them and keeps nothing past delivery. No relay, no problem: everything still works on each device alone.

### Recovery

The **Recovery kit** is a `.lenskit` file (your root key, encrypted) plus its kit code (6 groups of 4 characters, shown once; see Export and share), offered in setup (wave 3) with a calm "Save this somewhere safe" step that can be skipped and nagged once later. A second device of yours is the other way back: it can sign a new device in. Lose the second device and the kit, and you start a new Lens ID; nothing on your PC is lost, only the link to the old you.

### Look and words

Settings › **Account** (top of the Settings tree): the ID card, Devices (name, last seen, Remove), Sites you're signed in to (Forget), Recovery kit (Save again), Sign out of this PC. Flat matte, raised keys, recessed pills, the Lens orb nowhere near it (this is you, not Magic). Words: "Your Lens ID", "Made on this PC. No email, no password, no account server." Never "wallet", "crypto", "blockchain" or "DID" on screen.

## Gaps filled

- **Several people on one PC**: one Lens ID per Windows user (keys live under the Windows profile). A guest profile is a throwaway ID.
- **No ID at all**: everything in Lens keeps working without one. The ID only adds carrying things across.
- **Key theft**: device keys are DPAPI-sealed to the Windows user; root key use always needs Windows Hello; any device can be revoked from any other.
- **Lens Magic and agents**: a Lens Chat character gets its own sub-identity signed by you ("Lumina, made by Campton"), so a tribe can see an agent belongs to you.
- **TribeCode**: Lens ID becomes a sign-in provider next to Discord, GitHub and Google. Existing member keys and passwords keep working.
- **Telemetry**: none. No call home to create, check or recover an ID.
- **Accessibility and motion**: the card and the sign-in sheet follow DESIGN.md, reduced motion, keyboard-only flow.
- **Agents and MCP**: `lens_identity_profile` (read your public profile) only; no MCP tool can sign or export keys.
- **Interop later**: the profile can be published to Bluesky (as a `did:plc` rotation key) or as `did:web` on lensdesktop.com if people want a public handle. Not in early waves.

## Waves

0.7 (fits the 0.7 batch; each wave is one PR):

| Wave | Scope | Done when |
|---|---|---|
| 0 | This plan, Campton's decisions | Done 2026-12-06 |
| 1 | Identity core: `src-tauri/src/identity/`, five commands, tests | **Built** (this PR). Unit tests pass; first run on CAMPTOP still to do |
| 2 | Settings › Account page (ID card, devices, Recovery kit, Save card), an optional "Make your Lens ID" step in setup, Recovery kit export/restore, update-ladder check | An ID made on a fresh install survives an update and a rollback; card exports and drags out |
| 3 | Lens-wide: Lens Chat "me" and contacts from dropped cards and `lens://id` links, store library owner, themes and pets saved to the profile | Changing name or picture shows in Chat, Store and Pets |
| 4 | Lens Browser sign-in bridge: `window.lens.id.signIn`, per-site consent card, pairwise keys, a test page | A test page signs in after one yes; refused sites get nothing |

0.8: TribeCode "Continue with Lens ID"; own-device pairing and sync (Lens Mobile QR, Lens Relay); revoking a device. Later: public handle, Bluesky bridge, passkey unlock where Windows supports it.

## Decisions

**Decided** (Campton, 2026-12-06, took all four recommendations):

1. **Name on screen**: "Lens ID".
2. **Recovery**: Recovery kit file plus a second device; no 24-word phrase up front (the words stay inside the kit).
3. **Online home**: no server for 0.7: drag and drop and Lens Browser only. A public handle at lensdesktop.com can come back as wave 6.
4. **TribeCode**: Lens ID is one more sign-in next to the existing ones; TribeCode accounts and member keys stay.

## Proof

- 2026-12-07: 9 unit tests for the core (encodings, canonical JSON, create, signed profile changes and tampering, another Windows account sees a locked ID, sign-in proofs, surviving updates, damaged file kept aside), run in a stand-in crate with a fake DPAPI. Not yet run on Windows or on a real PC.
