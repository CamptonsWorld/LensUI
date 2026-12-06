# Lens ID (accounts and profiles): study plan

Status: **planned** (no code yet) · Owner thread: "Plan Lens accounts and profiles"

## The ask

Campton, 2026-12-06 (the accounts part of a longer message about the Lens Browser flyout):

> And let's start thinking about creating Lens accounts and profiles to unify our chat systems, app systems, and so on and so forth. Sort of a locally created cryptographic account that people can put online in an easy user-friendly way, either through drag and drop or an automatic assumption through the Lens browser.

The rest of that message (bottom flyout in Lens Browser with built-in docs, talking to Lens through Claude or Google subscriptions, Lens Browser pinned to the Dock on fresh installs, resizable panes) is planned in its own threads.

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

The **Recovery kit** is a one-page PDF (and the same as a file) with your root key as a QR code and 24 words, made in setup with a calm "Save this somewhere safe" step that can be skipped and nagged once later. A second device of yours is the other way back: it can sign a new device in. Lose both and the kit, and you start a new Lens ID; nothing on your PC is lost, only the link to the old you.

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

| Wave | Scope | Done when |
|---|---|---|
| 0 | This plan, Campton's decisions | Decisions below answered |
| 1 | Rust identity core: `src-tauri/src/identity/` (keygen with `ring`, DPAPI seal, signed profile, device certificate), Settings › Account page, ID card export, Recovery kit | Unit tests for sign/verify/revoke; ID made on a fresh install; card exports |
| 2 | Unify inside Lens: Lens Chat "me" and owned characters, store library owner, themes and pets in the profile | Changing name/picture shows in Chat, Store and Pets |
| 3 | Lens Browser sign-in bridge (`window.lens.id`, per-site consent card, pairwise keys), drag-and-drop `.lensid` | A test page signs in after one approval; refused sites get nothing |
| 4 | TribeCode "Continue with Lens ID" provider (challenge/response in `server/accounts.js`) | Sign in to a tribe from Lens Browser with no password |
| 5 | Own-device sync: QR pairing with Lens Mobile, encrypted sync via LAN or Lens Relay, CRDT for profile/themes/contacts | Two devices converge; relay sees only ciphertext |
| 6 | Optional public handle (lensdesktop.com `did:web`), Bluesky bridge, passkey PRF unlock where supported | Only if Campton wants it |

Target: waves 1 to 3 in 0.7, 4 to 5 in 0.8.

## Decisions

**Open** (2026-12-06, for Campton):

1. **Name on screen**: "Lens ID" (recommended, short, says it's yours) or "Lens account".
2. **Recovery**: Recovery kit file plus a second device (recommended, no words to copy by hand) or the classic 24-word phrase up front.
3. **Online home**: no server at all, drag and drop and Lens Browser only (recommended for 0.7), or also an optional public handle at lensdesktop.com.
4. **TribeCode**: Lens ID as one more sign-in (recommended, keeps everyone's existing access) or Lens ID replaces TribeCode accounts.

## Proof

None yet: planning only.
