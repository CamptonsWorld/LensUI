// Lens Forum on the website: the real Forum window (src/coreapps/apps/Forum.tsx), in one of two ways.
//
// Open (the site was built with LENS_FORUM_SERVER set to the Lens server's address): the same forum
// as in the app. Reading needs nothing. Posting signs in with a Lens ID made and kept in this
// browser (../webid.ts). The server must list the site's origin in ORIGINS (tools/lens-server/README.md).
//
// Preview (no address: the forum isn't open): signed out, reading a snapshot of the real server's
// answers (tools/site/content/forum-snapshot.json, made by tools/site/forum-snapshot.mjs). No
// server is called, and anything that would post says it's a preview.
//   forum.html?scene=home|topic|poll&preset=<pack>      &topic=<n> opens a topic (open forum)
import "./embed";
import React, { useEffect, useMemo, useState } from "react";
import ReactDOM from "react-dom/client";
import "../../../../src/styles/tokens.css";
import "../../../../src/styles/global.css";
import "../../../../src/styles/raised.css";
import "../../../../src/styles/motion.css";
import "../../../../src/coreapps/shell/shell.css";
import "../../../../src/coreapps/apps/apps.css";
import { useLensState } from "../../../../src/hooks/useLensState";
import { Forum, type ForumDemo } from "../../../../src/coreapps/apps/Forum";
import { forumApi } from "../../../../src/forum/model";
import { LensServer } from "../../../../src/forum/server";
import { safeHref } from "../../../../src/forum/markup";
import type { Drafts } from "../../../../src/forum/model";
import type { IdentityStatus } from "../../../../src/types/generated";
import { profileName, profilePicture } from "../../../../src/identity/LensIdSetup";
import * as webid from "../webid";
import snapshot from "../../content/forum-snapshot.json";

declare const __LENS_FORUM_SERVER__: string;

const BASE = "https://forum.preview.invalid";
const answers = snapshot.answers as Record<string, unknown>;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** Answers the app's requests from the snapshot. Search narrows the snapshot's own list by its words. */
export async function previewFetch(request: Request): Promise<Response> {
  const url = new URL(request.url);
  if (request.method !== "GET") return json({ error: "preview", message: "This is a preview. Posting happens in Lens, once the forum opens." }, 403);
  const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
  url.searchParams.delete("q");
  const keys = [...url.searchParams.keys()].sort();
  const key = url.pathname + (keys.length ? "?" + keys.map((k) => `${k}=${encodeURIComponent(url.searchParams.get(k) ?? "")}`).join("&") : "");
  const hit = answers[key];
  if (hit === undefined) return json({ error: "not-found", message: "That isn't in the preview." }, 404);
  if (!q || url.pathname !== "/forum/topics") return json(hit);
  const list = hit as { topics: { title: string; excerpt: string; tags: string[] }[] };
  return json({ topics: list.topics.filter((t) => `${t.title} ${t.excerpt} ${t.tags.join(" ")}`.toLowerCase().includes(q)), next: null });
}

const first = (board: string) => (answers[`/forum/topics?board=${board}&sort=latest`] as { topics: { id: number; hasPoll: boolean; solved?: boolean }[] }).topics;
const params = new URLSearchParams(location.search);
const scene = params.get("scene") || "home";

function Preview() {
  const { config, updateConfig } = useLensState();
  const demo = useMemo<ForumDemo>(() => {
    const topic = scene === "topic" ? first("help").find((t) => t.solved)?.id : scene === "poll" ? first("ideas").find((t) => t.hasPoll)?.id : undefined;
    return { api: forumApi(new LensServer({ base: BASE, fetch: previewFetch, now: () => snapshot.now })), me: null, now: snapshot.now, initial: topic ? { topic } : undefined };
  }, []);
  return <Forum config={config} updateConfig={updateConfig} demo={demo} />;
}

// ---------------------------------------------------------------- the open forum
/** The server this build talks to. A page served from this computer may name a local one (bun tools/lens-server/local.mjs). */
export function serverFor(built: string, host: string, override: string | null): string {
  const local = host === "127.0.0.1" || host === "localhost";
  if (local && override && /^http:\/\/127\.0\.0\.1:\d{2,5}$/.test(override)) return override;
  return /^https:\/\/[a-z0-9.-]+$/.test(built) ? built : "";
}
const SERVER = serverFor(__LENS_FORUM_SERVER__, location.hostname, params.get("server"));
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
const store = { get: () => read<{ session: string; expires: number } | null>(SESSION_KEY, null), set: (v: { session: string; expires: number } | null) => write(SESSION_KEY, v) };
const drafts = { load: () => read<Drafts>(DRAFTS_KEY, {}), save: (d: Drafts) => write(DRAFTS_KEY, Object.keys(d).length ? d : null) };
/** A topic the page asked for (forum.html#topic/12 on the site becomes &topic=12 on this frame). */
const deep = Number(params.get("topic")) || undefined;

function Open() {
  const { config, updateConfig } = useLensState();
  const [status, setStatus] = useState<IdentityStatus | null>(null);
  const [can, setCan] = useState(true);
  useEffect(() => {
    void webid.supported().then(setCan);
    void webid.status().then(setStatus);
  }, []);
  const has = !!status?.hasId;
  const demo = useMemo<ForumDemo>(() => {
    const server = new LensServer({ base: SERVER, signer: has ? webid.signer : undefined, store });
    return {
      api: forumApi(server),
      me: has && status ? { name: profileName(status) || "You", short: status.shortId ?? "", picture: profilePicture(status) } : null,
      status,
      initial: deep ? { topic: deep } : undefined,
      web: {
        create: async (name, picture) => {
          if (!can) throw "This browser can't keep a Lens ID. Try a newer browser, or post from Lens.";
          const next = await webid.save(name, picture);
          // The server learns a new name or picture from the card at the next sign-in.
          store.set(null);
          setStatus(next);
          return next;
        },
        card: webid.cardText,
        drafts,
        openLink: (href) => {
          const safe = safeHref(href);
          if (safe) window.open(safe, "_blank", "noopener,noreferrer");
        },
      },
    };
  }, [has, status, can]);
  return <Forum config={config} updateConfig={updateConfig} demo={demo} />;
}

ReactDOM.createRoot(document.getElementById("root")!).render(SERVER ? <Open /> : <Preview />);
