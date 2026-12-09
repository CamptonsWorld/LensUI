// Shared pieces of the Lens server: errors, the database adapters, sessions, limits and the
// proof of work a stranger pays before a first message. Reference: docs/LENS_SERVER.md.

import { b64, unb64, verifySignIn, verifyCard, shortId, cardName, cardPicture } from "./lensid.mjs";

/** A stored picture as the app wants it: an object, or undefined. */
export const pictureOut = (text) => {
  try {
    return text ? JSON.parse(text) : undefined;
  } catch {
    return undefined;
  }
};

export class HttpError extends Error {
  constructor(status, code, message) {
    super(message ?? code);
    this.status = status;
    this.code = code;
  }
}
export const bad = (code, message) => new HttpError(400, code, message);
export const forbidden = (code, message) => new HttpError(403, code, message);
export const missing = (message = "That isn't here any more.") => new HttpError(404, "not-found", message);

// ---------------------------------------------------------------- database

/** Cloudflare D1. */
export function d1(database) {
  const stmt = (sql, params) => database.prepare(sql).bind(...params);
  return {
    all: async (sql, ...p) => (await stmt(sql, p).all()).results ?? [],
    get: async (sql, ...p) => (await stmt(sql, p).first()) ?? null,
    run: async (sql, ...p) => {
      const r = await stmt(sql, p).run();
      return { id: r.meta?.last_row_id ?? 0, changes: r.meta?.changes ?? 0 };
    },
  };
}

/** bun:sqlite or node:sqlite, for tests and for running the server on one PC. */
export function sqlite(database) {
  const prep = (sql) => (database.query ? database.query(sql) : database.prepare(sql));
  return {
    all: async (sql, ...p) => prep(sql).all(...p),
    get: async (sql, ...p) => prep(sql).get(...p) ?? null,
    run: async (sql, ...p) => {
      const r = prep(sql).run(...p);
      return { id: Number(r?.lastInsertRowid ?? 0), changes: Number(r?.changes ?? 0) };
    },
  };
}

// ---------------------------------------------------------------- signed tokens

const enc = new TextEncoder();

async function hmac(secret, text) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64(new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(text))));
}

function sameText(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function seal(secret, kind, payload) {
  const body = b64(enc.encode(JSON.stringify(payload)));
  return `${kind}.${body}.${await hmac(secret, `${kind}.${body}`)}`;
}

async function unseal(secret, kind, token, now) {
  if (typeof token !== "string") return null;
  const [k, body, mac] = token.split(".");
  if (k !== kind || !body || !mac || !sameText(mac, await hmac(secret, `${kind}.${body}`))) return null;
  try {
    const payload = JSON.parse(new TextDecoder().decode(unb64(body)));
    return payload.exp > now ? payload : null;
  } catch {
    return null;
  }
}

export const CHALLENGE_MS = 5 * 60_000;
export const SESSION_MS = 30 * 24 * 3600_000;

/** A fresh sign-in challenge. Nothing is stored: the challenge carries its own expiry and seal. */
export async function newChallenge(env, now) {
  const nonce = b64(crypto.getRandomValues(new Uint8Array(16)));
  return { audience: env.AUDIENCE, challenge: await seal(env.SECRET, "c1", { n: nonce, exp: now + CHALLENGE_MS }), expires: now + CHALLENGE_MS };
}

/**
 * Sign in with a Lens ID: no email, no password. The PC sends its ID card and a proof that it
 * signed this server's challenge. The first sign-in makes the member row.
 */
export async function signIn(env, db, body, now) {
  const { card, proof } = body ?? {};
  if (!(await unseal(env.SECRET, "c1", proof?.challenge, now))) throw bad("challenge-expired", "That sign-in took too long. Try again.");
  if (!(await verifySignIn(card, proof, env.AUDIENCE, proof.challenge, now))) throw forbidden("bad-proof", "That Lens ID couldn't be checked.");
  const cardText = JSON.stringify(card);
  if (cardText.length > 64_000) throw bad("card-too-big");
  const name = cardName(card);
  const had = await db.get("SELECT id, banned_until, role FROM members WHERE id = ?", card.id);
  if (had && had.banned_until > now) throw forbidden("banned", "This Lens ID can't sign in here right now.");
  const picture = cardPicture(card);
  if (had) await db.run("UPDATE members SET name = ?, picture = ?, card = ?, last_seen = ? WHERE id = ?", name, picture, cardText, now, card.id);
  else {
    const role = env.MAKERS?.split(",").map((s) => s.trim()).includes(card.id) ? "maker" : "member";
    await db.run("INSERT INTO members (id, short, name, picture, card, role, created, last_seen) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", card.id, await shortId(card.id), name, picture, cardText, role, now, now);
  }
  return { session: await seal(env.SECRET, "s1", { id: card.id, exp: now + SESSION_MS }), expires: now + SESSION_MS, member: await member(db, card.id) };
}

/** The signed-in member for a request, or null. A banned member counts as signed out. */
export async function whoIs(env, db, request, now) {
  const header = request.headers.get("authorization") ?? "";
  const session = await unseal(env.SECRET, "s1", header.replace(/^Bearer\s+/i, ""), now);
  if (!session) return null;
  const row = await db.get("SELECT * FROM members WHERE id = ?", session.id);
  return row && row.banned_until <= now ? row : null;
}

export async function member(db, id) {
  const m = await db.get("SELECT id, short, name, role, created, posts, likes_received, CASE WHEN picture_off THEN NULL ELSE picture END AS picture FROM members WHERE id = ?", id);
  return m ? { ...m, picture: pictureOut(m.picture), trust: trustOf(m, Date.now()) } : null;
}

/** Re-checks a stored card (used when someone asks for a member's card to start a chat). */
export async function storedCard(db, id) {
  const row = await db.get("SELECT card FROM members WHERE id = ?", id);
  if (!row) return null;
  const card = JSON.parse(row.card);
  return (await verifyCard(card)).ok ? card : null;
}

// ---------------------------------------------------------------- roles, trust, limits

export const ROLES = ["member", "helper", "mod", "maker"];
export const roleAtLeast = (m, role) => ROLES.indexOf(m?.role ?? "") >= ROLES.indexOf(role);

/**
 * Trust grows by taking part, never by paying or asking: 0 new (first day), 1 member, 2 regular.
 * It only sets how much someone can do per day; it is never shown as a score.
 */
export function trustOf(m, now) {
  if (roleAtLeast(m, "helper")) return 2;
  if (now - m.created < 24 * 3600_000 || m.posts < 3) return 0;
  return m.posts >= 20 && m.likes_received >= 10 ? 2 : 1;
}

/** Per-day and per-minute budgets, by trust level [new, member, regular]. */
export const LIMITS = {
  topic: { win: 24 * 3600_000, max: [3, 10, 30] },
  post: { win: 24 * 3600_000, max: [15, 120, 400] },
  postBurst: { win: 60_000, max: [2, 6, 12] },
  react: { win: 24 * 3600_000, max: [50, 300, 1000] },
  report: { win: 24 * 3600_000, max: [5, 20, 40] },
  request: { win: 24 * 3600_000, max: [3, 10, 25] },
  send: { win: 60_000, max: [30, 120, 240] },
};

/** Counts one action against a budget; throws 429 when it is spent. */
export async function spend(db, m, bucket, now) {
  const limit = LIMITS[bucket];
  const win = Math.floor(now / limit.win);
  const max = limit.max[trustOf(m, now)];
  const row = await db.get("SELECT n FROM rate WHERE member = ? AND bucket = ? AND win = ?", m.id, bucket, win);
  if ((row?.n ?? 0) >= max) throw new HttpError(429, "slow-down", "That's a lot at once. Try again in a little while.");
  await db.run("INSERT INTO rate (member, bucket, win, n) VALUES (?, ?, ?, 1) ON CONFLICT (member, bucket, win) DO UPDATE SET n = n + 1", m.id, bucket, win);
}

// ---------------------------------------------------------------- proof of work

/** Leading zero bits of a SHA-256. */
async function zeroBits(text) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(text)));
  let bits = 0;
  for (const byte of h) {
    if (byte === 0) {
      bits += 8;
      continue;
    }
    bits += Math.clz32(byte) - 24;
    break;
  }
  return bits;
}

const day = (now) => Math.floor(now / (24 * 3600_000));
export const powText = (from, to, dayNumber, nonce) => `lens-request|${from}|${to}|${dayNumber}|${nonce}`;
/** How hard a first message is to send: about a second of work for a new ID, less once trusted. */
export const POW_BITS = [18, 14, 10];
/** Bits by trust level. `env.POW_BITS` ("18,14,10") tunes it without a new build; bad values are ignored. */
export function powBits(trust, env) {
  const tuned = String(env?.POW_BITS ?? "").split(",").map(Number);
  const table = tuned.length === 3 && tuned.every((n) => Number.isInteger(n) && n >= 4 && n <= 28) ? tuned : POW_BITS;
  return table[trust] ?? table[0];
}

export async function powOk(from, to, nonce, bits, now) {
  if (typeof nonce !== "string" || nonce.length > 32) return false;
  for (const d of [day(now), day(now) - 1]) if ((await zeroBits(powText(from, to, d, nonce))) >= bits) return true;
  return false;
}

/** Finds a nonce (the PC does this; here for tests and the local tools). */
export async function powSolve(from, to, bits, now) {
  for (let i = 0; ; i++) if ((await zeroBits(powText(from, to, day(now), String(i)))) >= bits) return String(i);
}

// ---------------------------------------------------------------- text

/** Trims, drops control characters except new lines, and enforces a length. */
export function cleanText(value, max, { lines = true } = {}) {
  if (typeof value !== "string") return "";
  let out = "";
  for (const c of value.replace(/\r\n?/g, "\n")) {
    if (c === "\n" ? lines : c >= " " && c !== "\u007f") out += c;
    else if (c === "\t") out += " ";
  }
  out = out.replace(/\n{4,}/g, "\n\n\n").trim();
  return [...out].slice(0, max).join("");
}

export function cleanTags(value) {
  if (!Array.isArray(value)) return [];
  const tags = value.map((t) => cleanText(String(t), 24, { lines: false }).toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "")).filter(Boolean);
  return [...new Set(tags)].slice(0, 4);
}
