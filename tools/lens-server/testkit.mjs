// Makes Lens IDs the way a PC does (src-tauri/src/identity/mod.rs), for tests and for trying the
// server on one PC. Never used by the server itself.
import { didKey, signDoc } from "./src/lensid.mjs";

const iso = (ms) => new Date(ms).toISOString().replace(/\.\d+Z$/, "Z");

async function keyPair() {
  const pair = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  return { private: pair.privateKey, did: didKey(new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey))) };
}

/** A fresh identity: `{ id, device, card, prove(audience, challenge, now) }`. */
export async function makeIdentity(name, now = Date.now(), picture) {
  const root = await keyPair();
  const dev = await keyPair();
  const cert = await signDoc(root.private, { kind: "lens-device", id: root.did, device: dev.did, name: "This PC", created: iso(now) });
  const profile = await signDoc(dev.private, { v: 1, id: root.did, name, ...(picture ? { picture } : {}), updated: iso(now), by: dev.did });
  const card = { kind: "lens-id-card", v: 1, id: root.did, profile, devices: [cert] };
  return {
    id: root.did,
    device: dev.did,
    card,
    keys: { root, dev },
    prove: (aud, challenge, at = Date.now()) => signDoc(dev.private, { kind: "lens-sign-in", id: root.did, by: dev.did, aud, challenge, at: iso(at) }),
  };
}
