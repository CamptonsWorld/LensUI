// Where the website's forum gets its answers, and what it keeps in this browser.
//
// Open (the site was built with LENS_FORUM_SERVER naming the Lens server): the real forum. Reading
// needs nothing; posting signs in with a Lens ID made and kept in this browser (../webid.ts). The
// server must list the site's origin in ORIGINS (tools/lens-server/README.md).
// Preview (no address): signed out, reading a snapshot of the real server's answers
// (tools/site/content/forum-snapshot.json, made by tools/site/forum-snapshot.mjs). Nothing is sent.
import { forumApi, type Drafts } from "../../../../src/forum/model";
import { LensServer } from "../../../../src/forum/server";
import * as webid from "../webid";
import snapshot from "../../content/forum-snapshot.json";

declare const __LENS_FORUM_SERVER__: string;

const PREVIEW_BASE = "https://forum.preview.invalid";
const answers = snapshot.answers as Record<string, unknown>;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** Answers the forum's requests from the snapshot. Search narrows the snapshot's own list by its words. */
export async function previewFetch(request: Request): Promise<Response> {
  const url = new URL(request.url);
  if (request.method !== "GET") return json({ error: "preview", message: "This is a preview of Lens Forum. Posting opens with the forum." }, 403);
  const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
  url.searchParams.delete("q");
  const keys = [...url.searchParams.keys()].sort();
  const key = url.pathname + (keys.length ? "?" + keys.map((k) => `${k}=${encodeURIComponent(url.searchParams.get(k) ?? "")}`).join("&") : "");
  const hit = answers[key] ?? (url.pathname === "/forum/topics" ? answers[`/forum/topics?sort=latest`] : undefined);
  if (hit === undefined) return json({ error: "not-found", message: "That isn't in the preview." }, 404);
  if (!q || url.pathname !== "/forum/topics") return json(hit);
  const list = hit as { topics: { title: string; excerpt: string; tags: string[] }[] };
  return json({ topics: list.topics.filter((t) => `${t.title} ${t.excerpt} ${t.tags.join(" ")}`.toLowerCase().includes(q)), next: null });
}

/** The server this build talks to. A page served from this computer may name a local one (bun tools/lens-server/local.mjs). */
export function serverFor(built: string, host: string, override: string | null): string {
  const local = host === "127.0.0.1" || host === "localhost";
  if (local && override && /^http:\/\/127\.0\.0\.1:\d{2,5}$/.test(override)) return override;
  return /^https:\/\/[a-z0-9.-]+$/.test(built) ? built : "";
}

export const SERVER = serverFor(__LENS_FORUM_SERVER__, location.hostname, new URLSearchParams(location.search).get("server"));
export const PREVIEW = !SERVER;
export const PREVIEW_NOW = snapshot.now as number;

const SESSION_KEY = "lens.community.session.v1";
const DRAFTS_KEY = "lens.forum.drafts.v1";
const read = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};
const write = (key: string, value: unknown) => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or off: it just doesn't outlive the page */
  }
};
export const sessionStore = { get: () => read<{ session: string; expires: number } | null>(SESSION_KEY, null), set: (v: { session: string; expires: number } | null) => write(SESSION_KEY, v) };
export const drafts = { load: () => read<Drafts>(DRAFTS_KEY, {}), save: (d: Drafts) => write(DRAFTS_KEY, Object.keys(d).length ? d : null) };

/** One connection: the live server with this browser's Lens ID, or the preview. */
export function connect(hasId: boolean) {
  const server = PREVIEW
    ? new LensServer({ base: PREVIEW_BASE, fetch: previewFetch, now: () => PREVIEW_NOW })
    : new LensServer({ base: SERVER, signer: hasId ? webid.signer : undefined, store: sessionStore });
  const api = forumApi(server);
  const mod = {
    reports: () => server.write<{ reports: Report[] }>("GET", "/forum/mod/reports"),
    resolve: (id: number, remove: boolean) => server.write<{ state: string }>("POST", `/forum/mod/reports/${id}`, { remove }),
    topic: (id: number, change: { pinned?: boolean; locked?: boolean; hidden?: boolean; board?: string }) => server.write<{ ok: true }>("POST", `/forum/mod/topics/${id}`, change),
    post: (id: number, hidden: boolean) => server.write<{ ok: true }>("POST", `/forum/mod/posts/${id}`, { hidden }),
    member: (id: string, change: { timeoutHours?: number; role?: "member" | "helper" | "mod"; pictureOff?: boolean }) => server.write<{ ok: true }>("POST", `/forum/mod/members/${encodeURIComponent(id)}`, change),
  };
  return {
    server,
    api,
    mod,
    me: () => server.write<{ member: MeMember | null }>("GET", "/auth/me"),
    newTopic: (t: { board: string; title: string; body: string; tags?: string[]; bug?: { version: string; windows: string } }) => server.write<{ topic: number; post: number; copied?: boolean }>("POST", "/forum/topics", t),
    leave: () => server.write<{ ok: true }>("POST", "/forum/leave", {}),
  };
}
export type Conn = ReturnType<typeof connect>;

export interface MeMember { id: string; short: string; name: string; role: "member" | "helper" | "mod" | "maker"; posts: number; created: number }
export interface Report { id: number; reporter: string; reporter_name: string; target_kind: "post" | "topic" | "member"; target_id: string; reason: string; note: string; at: number }
