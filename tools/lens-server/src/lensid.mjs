// Lens ID on the server: the same rules as src-tauri/src/identity/mod.rs, in portable JavaScript
// (WebCrypto only, so it runs in a Cloudflare Worker, Node 22 and bun). The server never holds a
// private key: it only checks cards and sign-in proofs that a PC signed.
// Reference: docs/LENS_SERVER.md §2.

const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export function base58(bytes) {
  let zeros = 0;
  while (zeros < bytes.length && bytes[zeros] === 0) zeros++;
  const digits = [];
  for (const b of bytes) {
    let carry = b;
    for (let i = 0; i < digits.length; i++) {
      carry += digits[i] << 8;
      digits[i] = carry % 58;
      carry = Math.floor(carry / 58);
    }
    while (carry > 0) {
      digits.push(carry % 58);
      carry = Math.floor(carry / 58);
    }
  }
  return "1".repeat(zeros) + digits.reverse().map((d) => B58[d]).join("");
}

export function unbase58(s) {
  let zeros = 0;
  while (zeros < s.length && s[zeros] === "1") zeros++;
  const bytes = [];
  for (const c of s) {
    let carry = B58.indexOf(c);
    if (carry < 0) return null;
    for (let i = 0; i < bytes.length; i++) {
      carry += bytes[i] * 58;
      bytes[i] = carry & 0xff;
      carry >>= 8;
    }
    while (carry > 0) {
      bytes.push(carry & 0xff);
      carry >>= 8;
    }
  }
  // The leading-zero digits were also pushed through the loop above as zero carries, which adds
  // nothing, so the zero count is added back here exactly once.
  return Uint8Array.from([...new Array(zeros).fill(0), ...bytes.reverse()]);
}

export function b64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    const chars = Math.min(3, bytes.length - i) + 1;
    for (let j = 0; j < chars; j++) s += B64[(n >> (18 - 6 * j)) & 63];
  }
  return s;
}

export function unb64(s) {
  const out = [];
  let acc = 0;
  let bits = 0;
  for (const c of s) {
    const v = B64.indexOf(c);
    if (v < 0) return null;
    acc = ((acc << 6) | v) & 0xffffff;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((acc >> bits) & 0xff);
    }
  }
  return Uint8Array.from(out);
}

/** `did:key` for an Ed25519 public key (multicodec 0xed01, base58btc). */
export function didKey(publicKey) {
  return "did:key:z" + base58(Uint8Array.from([0xed, 0x01, ...publicKey]));
}

/** The Ed25519 public key inside a `did:key`, or null. */
export function didPublic(did) {
  if (typeof did !== "string" || !did.startsWith("did:key:z")) return null;
  const bytes = unbase58(did.slice(9));
  if (!bytes || bytes.length !== 34 || bytes[0] !== 0xed || bytes[1] !== 0x01) return null;
  return bytes.slice(2);
}

/** JSON with sorted keys and no spaces: what every signature covers. */
export function canonical(v) {
  if (Array.isArray(v)) return "[" + v.map(canonical).join(",") + "]";
  if (v && typeof v === "object") {
    return "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + canonical(v[k])).join(",") + "}";
  }
  return JSON.stringify(v);
}

function signedBytes(doc) {
  const { sig: _sig, ...rest } = doc;
  return new TextEncoder().encode(canonical(rest));
}

export async function verifyDoc(publicKey, doc) {
  if (!doc || typeof doc !== "object" || typeof doc.sig !== "string") return false;
  const sig = unb64(doc.sig);
  if (!sig || sig.length !== 64) return false;
  try {
    const key = await crypto.subtle.importKey("raw", publicKey, { name: "Ed25519" }, false, ["verify"]);
    return await crypto.subtle.verify({ name: "Ed25519" }, key, sig, signedBytes(doc));
  } catch {
    return false;
  }
}

/** Signs a document in place (tests and local tools only; the server itself never signs as a person). */
export async function signDoc(privateKey, doc) {
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "Ed25519" }, privateKey, signedBytes(doc)));
  doc.sig = b64(sig);
  return doc;
}

/** `lens:XXXX-XXXX`, the short form people read out. Same maths as Rust's `short_id`. */
export async function shortId(did) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(did)));
  let n = 0n;
  for (let i = 0; i < 8; i++) n = (n << 8n) | BigInt(h[i]);
  let c = "";
  for (let i = 0; i < 8; i++) c += CROCKFORD[Number((n >> BigInt(59 - 5 * i)) & 31n)];
  return `lens:${c.slice(0, 4)}-${c.slice(4)}`;
}

/**
 * Checks a whole ID card: every device certificate is signed by the root, and the profile is
 * signed by a device that hasn't been revoked. Returns `{ ok, error?, devices }`.
 */
export async function verifyCard(card) {
  const fail = (error) => ({ ok: false, error, devices: [] });
  if (!card || typeof card !== "object" || card.kind !== "lens-id-card") return fail("not-a-card");
  const root = didPublic(card.id);
  if (!root) return fail("bad-id");
  if (!Array.isArray(card.devices) || card.devices.length === 0 || card.devices.length > 32) return fail("no-devices");
  const live = [];
  for (const c of card.devices) {
    if (!c || c.id !== card.id || !(await verifyDoc(root, c))) return fail("device-not-signed");
    if (c.revoked === true) continue;
    const key = didPublic(c.device);
    if (key) live.push({ did: c.device, key });
  }
  const profile = card.profile;
  if (!profile || profile.id !== card.id) return fail("profile-mismatch");
  const by = live.find((d) => d.did === profile.by);
  if (!by || !(await verifyDoc(by.key, profile))) return fail("profile-not-signed");
  return { ok: true, devices: live.map((d) => d.did) };
}

/**
 * Checks a sign-in proof against a card: right person, right audience, right challenge, signed by
 * a device on the card, and made within `maxAgeMs` of `now`.
 */
export async function verifySignIn(card, proof, audience, challenge, now = Date.now(), maxAgeMs = 5 * 60_000) {
  const checked = await verifyCard(card);
  if (!checked.ok) return false;
  if (!proof || proof.kind !== "lens-sign-in" || proof.id !== card.id) return false;
  if (proof.aud !== audience || proof.challenge !== challenge) return false;
  const at = Date.parse(proof.at);
  if (!Number.isFinite(at) || Math.abs(now - at) > maxAgeMs) return false;
  if (!checked.devices.includes(proof.by)) return false;
  const key = didPublic(proof.by);
  return !!key && (await verifyDoc(key, proof));
}

/** The name a card shows, cleaned the way Rust's `clean_name` does (no control characters, 48 max). */
export function cardName(card) {
  const raw = typeof card?.profile?.name === "string" ? card.profile.name : "";
  const name = [...raw].filter((c) => c >= " " && c !== "\u007f").join("").split(/\s+/).filter(Boolean).join(" ");
  return [...name].slice(0, 48).join("") || "Someone";
}

/**
 * The picture on a card, as JSON text to store, or null. The same rules as the app
 * (src/identity/picture.ts): a colour, or a small bitmap photo. Never SVG, never a link.
 */
export function cardPicture(card) {
  const p = card?.profile?.picture;
  if (!p || typeof p !== "object") return null;
  if (p.kind === "color" && typeof p.color === "string" && /^#[0-9a-f]{6}$/i.test(p.color)) return JSON.stringify({ kind: "color", color: p.color.toLowerCase() });
  if (p.kind === "photo" && typeof p.data === "string" && p.data.length <= 32_000 && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(p.data)) return JSON.stringify({ kind: "photo", data: p.data });
  return null;
}
