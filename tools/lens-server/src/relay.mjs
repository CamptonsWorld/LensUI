// Lens Relay: a blind mailbox for Lens Chat between people. It stores sealed envelopes until the
// other PC collects them, and it can't read them: every `blob` is ciphertext made on a PC.
// What the relay does know, and must: who is allowed to write to whom (so strangers can't flood
// anyone), and how big and how old each envelope is. Reference: docs/LENS_SERVER.md §4.

import { bad, forbidden, missing, spend, trustOf, powBits, powOk, storedCard } from "./core.mjs";

export const MAX_BLOB = 96 * 1024; // base64 text; about 70 KB of ciphertext
export const MAX_WAITING = 2000; // envelopes waiting for one person
export const KEEP_MS = 30 * 24 * 3600_000;
export const MAX_KEY_PACKAGES = 100;
export const FETCH_PAGE = 200;

const need = (me) => {
  if (!me) throw forbidden("sign-in", "Sign in with your Lens ID to do that.");
  return me;
};

function cleanBlob(value, max = MAX_BLOB) {
  if (typeof value !== "string" || !value || value.length > max || !/^[A-Za-z0-9_-]+$/.test(value)) throw bad("bad-blob");
  return value;
}

// ---------------------------------------------------------------- keys

/** A PC uploads one-time key packages so others can start an encrypted chat while it is off. */
export async function putKeyPackages(db, me, body, now) {
  need(me);
  const device = String(body?.device ?? "");
  const card = await storedCard(db, me.id);
  if (!card?.devices?.some((d) => d.device === device && d.revoked !== true)) throw bad("unknown-device", "That device isn't on your Lens ID.");
  const blobs = (Array.isArray(body.packages) ? body.packages : []).slice(0, MAX_KEY_PACKAGES).map((b) => cleanBlob(b, 8192));
  if (body.replace) await db.run("DELETE FROM key_packages WHERE member = ? AND device = ?", me.id, device);
  const have = (await db.get("SELECT COUNT(*) AS n FROM key_packages WHERE member = ? AND device = ?", me.id, device)).n;
  for (const blob of blobs.slice(0, Math.max(0, MAX_KEY_PACKAGES - have))) await db.run("INSERT INTO key_packages (member, device, blob, created) VALUES (?, ?, ?, ?)", me.id, device, blob, now);
  return { waiting: (await db.get("SELECT COUNT(*) AS n FROM key_packages WHERE member = ? AND device = ?", me.id, device)).n };
}

/**
 * Hands out a person's card and one key package per device, each used once. Only for someone they
 * accepted, or someone about to send a first request (who then pays the proof of work to send it).
 */
export async function takeKeyPackages(db, me, peerId, now) {
  need(me);
  const card = await storedCard(db, String(peerId));
  if (!card) throw missing("That Lens ID isn't on Lens Chat.");
  if (await blockedBy(db, card.id, me.id)) throw missing("That Lens ID isn't on Lens Chat.");
  await spend(db, me, "send", now);
  const devices = await db.all("SELECT DISTINCT device FROM key_packages WHERE member = ?", card.id);
  const packages = [];
  for (const { device } of devices) {
    const row = await db.get("SELECT id, blob FROM key_packages WHERE member = ? AND device = ? ORDER BY id LIMIT 1", card.id, device);
    if (!row) continue;
    // The last package stays so a chat can always start; the PC is told to top up when it's low.
    const left = (await db.get("SELECT COUNT(*) AS n FROM key_packages WHERE member = ? AND device = ?", card.id, device)).n;
    if (left > 1) await db.run("DELETE FROM key_packages WHERE id = ?", row.id);
    packages.push({ device, blob: row.blob, last: left <= 1 });
  }
  return { card, packages };
}

// ---------------------------------------------------------------- who may write to whom

const stateOf = async (db, owner, peer) => (await db.get("SELECT state FROM contacts WHERE owner = ? AND peer = ?", owner, peer))?.state ?? null;
const blockedBy = async (db, owner, peer) => (await stateOf(db, owner, peer)) === "blocked";

/** Accept, block or forget someone. Accepting a request is what lets their messages through. */
export async function setContact(db, me, body, now) {
  need(me);
  const peer = String(body?.peer ?? "");
  if (peer === me.id || !(await db.get("SELECT 1 AS x FROM members WHERE id = ?", peer))) throw bad("bad-member");
  if (body.state === "accepted" || body.state === "blocked") {
    await db.run("INSERT OR REPLACE INTO contacts (owner, peer, state, at) VALUES (?, ?, ?, ?)", me.id, peer, body.state, now);
    // Blocking drops what they already sent and shuts the door; they aren't told.
    if (body.state === "blocked") await db.run("DELETE FROM mailbox WHERE to_member = ? AND from_member = ?", me.id, peer);
  } else if (body.state === null) await db.run("DELETE FROM contacts WHERE owner = ? AND peer = ?", me.id, peer);
  else throw bad("bad-state");
  return { peer, state: body.state };
}

export async function contacts(db, me) {
  return { contacts: await db.all("SELECT peer, state, at FROM contacts WHERE owner = ? ORDER BY at DESC", need(me).id) };
}

// ---------------------------------------------------------------- envelopes

/**
 * Sends sealed envelopes. To someone who accepted you: straight through. To anyone else it is a
 * message request: one waiting request per pair, a daily budget, and a proof of work, so reaching
 * a stranger costs the sender something and costs the stranger nothing.
 */
export async function send(db, me, body, now, env) {
  need(me);
  const list = Array.isArray(body?.envelopes) ? body.envelopes.slice(0, 50) : [];
  if (!list.length) throw bad("nothing-to-send");
  const results = [];
  for (const e of list) {
    const to = String(e?.to ?? "");
    try {
      const blob = cleanBlob(e.blob);
      if (to === me.id) throw bad("bad-member");
      if (!(await db.get("SELECT 1 AS x FROM members WHERE id = ?", to))) throw missing("That Lens ID isn't on Lens Chat.");
      const theirs = await stateOf(db, to, me.id);
      // A blocked sender gets the same answer as a delivered one, so a block can't be probed.
      if (theirs === "blocked") {
        results.push({ to, ok: true, kind: "msg" });
        continue;
      }
      let kind = "msg";
      if (theirs !== "accepted") {
        kind = "request";
        if (await db.get("SELECT 1 AS x FROM mailbox WHERE to_member = ? AND from_member = ? AND kind = 'request'", to, me.id)) throw new Error("request-waiting");
        if (!(await powOk(me.id, to, e.pow, powBits(trustOf(me, now), env), now))) throw new Error("pow-needed");
        await spend(db, me, "request", now);
      } else await spend(db, me, "send", now);
      if ((await db.get("SELECT COUNT(*) AS n FROM mailbox WHERE to_member = ?", to)).n >= MAX_WAITING) throw new Error("mailbox-full");
      const row = await db.run("INSERT INTO mailbox (to_member, from_member, kind, blob, created, expires) VALUES (?, ?, ?, ?, ?, ?)", to, me.id, kind, blob, now, now + KEEP_MS);
      // Writing to someone means you accept their replies.
      await db.run("INSERT OR IGNORE INTO contacts (owner, peer, state, at) VALUES (?, ?, 'accepted', ?)", me.id, to, now);
      results.push({ to, ok: true, kind, id: row.id });
    } catch (err) {
      results.push({ to, ok: false, error: err.code ?? err.message, bits: err.message === "pow-needed" ? powBits(trustOf(me, now), env) : undefined });
    }
  }
  return { results };
}

/** Collects waiting envelopes, oldest first. They stay until acknowledged. */
export async function fetchMail(db, me, q = {}, now) {
  need(me);
  await db.run("DELETE FROM mailbox WHERE expires <= ?", now);
  const rows = await db.all(`SELECT id, from_member AS "from", kind, blob, created FROM mailbox WHERE to_member = ? AND id > ? ORDER BY id LIMIT ${FETCH_PAGE + 1}`, me.id, Number(q.after) || 0);
  return { envelopes: rows.slice(0, FETCH_PAGE), more: rows.length > FETCH_PAGE };
}

/** The PC has the envelopes safely: the relay forgets them. */
export async function ack(db, me, body) {
  need(me);
  const upTo = Number(body?.upTo) || 0;
  const r = await db.run("DELETE FROM mailbox WHERE to_member = ? AND id <= ?", me.id, upTo);
  return { forgotten: r.changes };
}

/** Leaving: everything the relay holds about this ID's chats is deleted. */
export async function leave(db, me) {
  need(me);
  for (const sql of ["DELETE FROM mailbox WHERE to_member = ?1 OR from_member = ?1", "DELETE FROM key_packages WHERE member = ?1", "DELETE FROM contacts WHERE owner = ?1 OR peer = ?1"]) await db.run(sql, me.id);
  return { ok: true };
}
