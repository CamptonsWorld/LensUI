// A Lens ID for the website: the same card and sign-in proof a PC makes
// (src-tauri/src/identity/mod.rs, checked by tools/lens-server/src/lensid.mjs), with the keys made
// and kept in this browser. The private keys are made non-extractable (the page can ask the browser
// to sign with them but can never read them) and stored in IndexedDB for this site only.
// It is its own ID, apart from the one Lens keeps on a PC. Reference: docs/LENS_ID.md, "On the website".
import { didKey, shortId, signDoc } from "../../lens-server/src/lensid.mjs";
import type { IdentityStatus } from "../../../src/types/generated";
import type { Picture } from "../../../src/identity/picture";
import type { Signer } from "../../../src/forum/server";

interface Key { private: CryptoKey; did: string }
interface Stored { v: 1; root: Key; dev: Key; cert: Record<string, unknown>; profile: Record<string, unknown> }

const DB = "lens-id", STORE = "id", ME = "me";
const iso = (ms: number) => new Date(ms).toISOString().replace(/\.\d+Z$/, "Z");

function open(): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
}
async function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((ok, no) => {
      const r = run(db.transaction(STORE, mode).objectStore(STORE));
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    });
  } finally {
    db.close();
  }
}

async function keyPair(): Promise<Key> {
  const pair = (await crypto.subtle.generateKey({ name: "Ed25519" }, false, ["sign", "verify"])) as CryptoKeyPair;
  return { private: pair.privateKey, did: didKey(new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey))) };
}

/** Whether this browser can make a Lens ID (Ed25519 in WebCrypto, and somewhere to keep it). */
export async function supported(): Promise<boolean> {
  try {
    await crypto.subtle.generateKey({ name: "Ed25519" }, false, ["sign", "verify"]);
    return typeof indexedDB !== "undefined";
  } catch {
    return false;
  }
}

const load = (): Promise<Stored | null> => tx<Stored | undefined>("readonly", (s) => s.get(ME)).then((v) => v ?? null).catch(() => null);
const card = (me: Stored) => ({ kind: "lens-id-card", v: 1, id: me.root.did, profile: me.profile, devices: [me.cert] });

async function statusOf(me: Stored | null): Promise<IdentityStatus> {
  if (!me) return { hasId: false, id: null, shortId: null, profile: null, devices: [], thisDevice: null, locked: false };
  return { hasId: true, id: me.root.did, shortId: await shortId(me.root.did), profile: me.profile, devices: [me.cert], thisDevice: me.dev.did, locked: false };
}

/** The ID in this browser, if one was made here. */
export const status = async (): Promise<IdentityStatus> => statusOf(await load());

/** Makes the ID (first time) or signs a new name and picture into it. */
export async function save(name: string, picture: Picture | null, now = Date.now()): Promise<IdentityStatus> {
  let me = await load();
  if (!me) {
    const [root, dev] = [await keyPair(), await keyPair()];
    const cert = await signDoc(root.private, { kind: "lens-device", id: root.did, device: dev.did, name: "This browser", created: iso(now) });
    me = { v: 1, root, dev, cert, profile: {} };
  }
  me.profile = await signDoc(me.dev.private, { v: 1, id: me.root.did, name, ...(picture ? { picture } : {}), updated: iso(now), by: me.dev.did });
  await tx("readwrite", (s) => s.put(me, ME));
  return statusOf(me);
}

/** The ID card as text: name, picture and public keys, never a private key. */
export async function cardText(): Promise<string> {
  const me = await load();
  if (!me) throw new Error("no-lens-id");
  return JSON.stringify(card(me), null, 1);
}

/** Signs in to the Lens server as this browser's ID. */
export const signer: Signer = {
  card: async () => {
    const me = await load();
    if (!me) throw new Error("no-lens-id");
    return card(me);
  },
  prove: async (audience, challenge) => {
    const me = await load();
    if (!me) throw new Error("no-lens-id");
    return signDoc(me.dev.private, { kind: "lens-sign-in", id: me.root.did, by: me.dev.did, aud: audience, challenge, at: iso(Date.now()) });
  },
};
