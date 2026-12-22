// The Lens server's front door: one Cloudflare Worker for Lens Forum (/forum) and Lens Relay
// (/relay), signed in to with a Lens ID (/auth). Reference: docs/LENS_SERVER.md.
//
// env: DB (D1), SECRET (a long random string), AUDIENCE (this server's own address, which
// sign-in proofs are tied to), MAKERS (comma-separated Lens IDs that are makers from day one),
// ORIGINS (comma-separated web origins allowed to call it, on top of Lens's own windows).
// Optional: RELAY_URL and FORUM_KEY (a secret) send "This is a bug" topics to the bug inbox;
// FORUM_SITE is the website's forum page that links in those copies point at.

import { HttpError, d1, newChallenge, signIn, whoIs, member } from "./core.mjs";
import * as forum from "./forum.mjs";
import * as relay from "./relay.mjs";

const MAX_BODY = 256 * 1024;

async function readBody(request) {
  if (request.method === "GET" || request.method === "HEAD") return {};
  const text = await request.text();
  if (text.length > MAX_BODY) throw new HttpError(413, "too-big", "That's too big to send.");
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, "bad-json");
  }
}

/**
 * A new topic. With `bug` ({ version, windows }) and the relay set up (RELAY_URL, FORUM_KEY), a copy
 * goes to the private bug inbox through Lens's report relay (tools/report-relay), so the twice-daily
 * digest sees it next to reports from Lens and the website. The topic is posted either way: a relay
 * that is down or slow never costs the person their post.
 */
async function newTopic(c) {
  const made = await forum.newTopic(c.db, c.me, c.body, c.now);
  const bug = c.body?.bug;
  if (!bug || !c.env.RELAY_URL || !c.env.FORUM_KEY) return { ...made, copied: false };
  const site = (c.env.FORUM_SITE || "https://lensdesktop.com/forum.html").replace(/#.*$/, "");
  const windows = typeof bug.windows === "string" ? bug.windows.slice(0, 40) : "";
  const report = {
    label: "bug",
    title: String(c.body.title ?? "").slice(0, 120),
    text: (windows ? `Windows: ${windows}\n\n` : "") + String(c.body.body ?? "").slice(0, 20_000),
    version: typeof bug.version === "string" ? bug.version.slice(0, 40) : "",
    source: "forum",
    topic: `${site}#/t/${made.topic}`,
    member: String(c.me.short ?? "").replace(/[^A-Za-z0-9-]/g, "").slice(0, 40),
    contact: "",
  };
  try {
    const res = await c.fetch(new Request(c.env.RELAY_URL.replace(/\/$/, "") + "/v1/report", { method: "POST", headers: { "content-type": "application/json", "x-relay-key": c.env.FORUM_KEY }, body: JSON.stringify(report), signal: AbortSignal.timeout(5000) }));
    return { ...made, copied: res.ok };
  } catch {
    return { ...made, copied: false };
  }
}

/** [method, pattern, handler(ctx, ...captures)]. Patterns use :n for a number and :id for a Lens ID. */
const ROUTES = [
  ["POST", "/auth/challenge", (c) => newChallenge(c.env, c.now)],
  ["POST", "/auth/sign-in", (c) => signIn(c.env, c.db, c.body, c.now)],
  ["GET", "/auth/me", async (c) => ({ member: c.me ? await member(c.db, c.me.id) : null })],

  ["GET", "/forum/boards", (c) => forum.boards(c.db, c.me)],
  ["GET", "/forum/topics", (c) => forum.listTopics(c.db, c.me, c.query)],
  ["POST", "/forum/topics", (c) => newTopic(c)],
  ["GET", "/forum/topics/:n", (c, id) => forum.readTopic(c.db, c.me, id, c.query)],
  ["POST", "/forum/topics/:n/posts", (c, id) => forum.reply(c.db, c.me, id, c.body, c.now)],
  ["POST", "/forum/topics/:n/answer", (c, id) => forum.pickAnswer(c.db, c.me, id, c.body, c.now)],
  ["POST", "/forum/topics/:n/vote", (c, id) => forum.vote(c.db, c.me, id, c.body, c.now)],
  ["POST", "/forum/topics/:n/follow", (c, id) => forum.follow(c.db, c.me, id, c.body)],
  ["POST", "/forum/topics/:n/save", (c, id) => forum.save(c.db, c.me, id, c.body, c.now)],
  ["POST", "/forum/topics/:n/read", (c, id) => forum.markRead(c.db, c.me, id, c.body)],
  ["PATCH", "/forum/posts/:n", (c, id) => forum.editPost(c.db, c.me, id, c.body, c.now)],
  ["DELETE", "/forum/posts/:n", (c, id) => forum.deletePost(c.db, c.me, id, c.now)],
  ["POST", "/forum/posts/:n/react", (c, id) => forum.react(c.db, c.me, id, c.body, c.now)],
  ["GET", "/forum/notifications", (c) => forum.notifications(c.db, c.me)],
  ["POST", "/forum/notifications/seen", (c) => forum.markSeen(c.db, c.me, c.body)],
  ["GET", "/forum/members/:id", (c, id) => forum.profile(c.db, c.me, id)],
  ["POST", "/forum/mute", (c) => forum.mute(c.db, c.me, c.body)],
  ["POST", "/forum/report", (c) => forum.report(c.db, c.me, c.body, c.now)],
  ["POST", "/forum/leave", (c) => forum.leave(c.db, c.me, c.now)],
  ["GET", "/forum/mod/reports", (c) => forum.modReports(c.db, c.me)],
  ["POST", "/forum/mod/reports/:n", (c, id) => forum.modResolve(c.db, c.me, id, c.body)],
  ["POST", "/forum/mod/topics/:n", (c, id) => forum.modTopic(c.db, c.me, id, c.body)],
  ["POST", "/forum/mod/posts/:n", (c, id) => forum.modPost(c.db, c.me, id, c.body)],
  ["POST", "/forum/mod/members/:id", (c, id) => forum.modMember(c.db, c.me, id, c.body, c.now)],

  ["PUT", "/relay/keys", (c) => relay.putKeyPackages(c.db, c.me, c.body, c.now)],
  ["POST", "/relay/keys/:id", (c, id) => relay.takeKeyPackages(c.db, c.me, id, c.now)],
  ["GET", "/relay/contacts", (c) => relay.contacts(c.db, c.me)],
  ["POST", "/relay/contacts", (c) => relay.setContact(c.db, c.me, c.body, c.now)],
  ["POST", "/relay/send", (c) => relay.send(c.db, c.me, c.body, c.now, c.env)],
  ["GET", "/relay/mail", (c) => relay.fetchMail(c.db, c.me, c.query, c.now)],
  ["POST", "/relay/ack", (c) => relay.ack(c.db, c.me, c.body)],
  ["POST", "/relay/leave", (c) => relay.leave(c.db, c.me)],
].map(([method, pattern, handler]) => [method, new RegExp("^" + pattern.replace(/:n/g, "(\\d{1,12})").replace(/:id/g, "([A-Za-z0-9:%-]{8,120})") + "$"), handler]);

// Lens's own windows (Tauri) call from these. Sessions travel in the Authorization header, never
// a cookie, so allowing an origin gives it nothing a person hasn't signed for.
const LENS_ORIGINS = ["http://tauri.localhost", "https://tauri.localhost", "tauri://localhost", "http://localhost:1420"];

function cors(env, request) {
  const origin = request.headers.get("origin");
  const allowed = [...LENS_ORIGINS, ...(env.ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean)];
  if (!origin || !allowed.includes(origin)) return {};
  return { "access-control-allow-origin": origin, "access-control-allow-headers": "authorization, content-type", "access-control-allow-methods": "GET, POST, PUT, PATCH, DELETE", vary: "origin" };
}

/** Handles one request. `db` and `now` can be passed in (tests, running on one PC). */
export async function handle(request, env, { db = d1(env.DB), now = Date.now(), fetch: send = fetch } = {}) {
  const headers = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", ...cors(env, request) };
  const json = (status, data) => new Response(JSON.stringify(data), { status, headers });
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  try {
    const url = new URL(request.url);
    for (const [method, pattern, handler] of ROUTES) {
      const m = request.method === method && pattern.exec(url.pathname);
      if (!m) continue;
      const ctx = { env, db, now, fetch: send, query: Object.fromEntries(url.searchParams), body: await readBody(request), me: await whoIs(env, db, request, now) };
      return json(200, await handler(ctx, ...m.slice(1).map(decodeURIComponent)));
    }
    return json(404, { error: "not-found" });
  } catch (err) {
    if (err instanceof HttpError) return json(err.status, { error: err.code, message: err.message === err.code ? undefined : err.message });
    console.error("lens-server", err?.stack ?? err);
    return json(500, { error: "server" });
  }
}

export default { fetch: (request, env) => handle(request, env) };
