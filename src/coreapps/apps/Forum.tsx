// Lens Forum, the window: the forum screens (src/forum/LensForum.tsx) inside the shared app
// frame, signed in with the Lens ID on this PC. Reading needs nothing; the first thing a person
// posts asks the identity core for a proof (identity_sign_in), which only ever signs for Lens's
// own server. Hidden until the server is live (features.ts COMMUNITY_ON). Reference: docs/FORUM.md.
import React, { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { IdentityStatus, LensConfig } from "../../types/generated";
import { browserOpen } from "../../browser/api";
import { AppShell } from "../shell/AppShell";
import { LensForum } from "../../forum/LensForum";
import { forumApi, type Drafts } from "../../forum/model";
import { LensServer, type SessionStore, type Signer } from "../../forum/server";
import { safeHref } from "../../forum/markup";
import { ALL_CORE_APPS } from "../registry";
import { quiet } from "../../ui/oops";
import { LensIdSetup, profileName, profilePicture } from "../../identity/LensIdSetup";
import type { Picture } from "../../identity/picture";

/** Lens's own server. Must match OWN_AUDIENCES in src-tauri/src/identity/mod.rs. */
export const COMMUNITY_SERVER = "https://community.lensdesktop.com";
const SESSION_KEY = "lens.community.session.v1";
const DRAFTS_KEY = "lens.forum.drafts.v1";
const SERVER_KEY = "lens.community.server";

/** A build run with `tauri dev` may point at a server on this PC (bun tools/lens-server/local.mjs). */
export function serverBase(dev: boolean, override: string | null): string {
  return dev && override && /^http:\/\/127\.0\.0\.1:\d{2,5}$/.test(override) ? override : COMMUNITY_SERVER;
}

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
    /* storage full or off: the session just doesn't outlive the window */
  }
};

const sessionStore: SessionStore = { get: () => read(SESSION_KEY, null), set: (v) => write(SESSION_KEY, v) };
const signer: Signer = {
  card: async () => JSON.parse(await invoke<string>("identity_card")),
  prove: (audience, challenge) => invoke("identity_sign_in", { audience, challenge }),
};
const drafts = { load: () => read<Drafts>(DRAFTS_KEY, {}), save: (d: Drafts) => write(DRAFTS_KEY, Object.keys(d).length ? d : null) };


export interface ForumDemo {
  api: ReturnType<typeof forumApi>;
  me: { name: string; short: string; picture?: Picture | null } | null;
  /** Open the Lens ID sheet at start, and the status it starts from (null: no ID yet). */
  setup?: boolean;
  status?: IdentityStatus | null;
  now?: number;
  initial?: { topic?: number; view?: string; composing?: boolean };
  /** The website's forum (tools/site/live/surfaces/forum.tsx): a real Lens ID kept in the browser, real drafts, links in a new tab. */
  web?: { create: (name: string, picture: Picture | null) => Promise<IdentityStatus>; card: () => Promise<string>; drafts: { load: () => Drafts; save: (d: Drafts) => void }; openLink: (href: string) => void };
}

export const Forum: React.FC<{ config: LensConfig | null; updateConfig: (c: LensConfig) => Promise<void>; initialView?: string; demo?: ForumDemo }> = ({ config, updateConfig, initialView, demo }) => {
  const app = ALL_CORE_APPS.find((a) => a.id === "forum")!;
  const [status, setStatus] = useState<IdentityStatus | null>(null);
  const [making, setMaking] = useState(!!demo?.setup);

  useEffect(() => {
    if (demo) return;
    invoke<IdentityStatus>("identity_status").then(setStatus).catch(quiet);
  }, [demo]);

  // The parity scenes have no identity core: the sheet makes a pretend ID so every step can be shot.
  const [demoStatus, setDemoStatus] = useState<IdentityStatus | null>(demo?.status ?? null);
  useEffect(() => {
    if (demo?.web) setDemoStatus(demo.status ?? null);
  }, [demo?.web, demo?.status]);
  const demoCreate = (n: string, picture: Picture | null): IdentityStatus => ({ hasId: true, id: "did:key:z6MkDemo", shortId: "lens:DEMO-0001", profile: { name: n, picture }, devices: [], thisDevice: null, locked: false });

  const usable = !!status?.hasId && !status.locked;
  const api = useMemo(() => {
    if (demo) return demo.api;
    const base = serverBase(location.port === "1420", read<string | null>(SERVER_KEY, null));
    return forumApi(new LensServer({ base, signer: usable ? signer : undefined, store: sessionStore }));
  }, [demo, usable]);
  const me = demo ? (demoStatus?.hasId ? { name: profileName(demoStatus) || "You", short: demoStatus.shortId ?? "", picture: profilePicture(demoStatus) } : demo.me) : usable && status ? { name: profileName(status) || "You", short: status.shortId ?? "", picture: profilePicture(status) } : null;

  const topic = initialView && /^topic:\d+$/.test(initialView) ? Number(initialView.slice(6)) : undefined;

  return (
    <AppShell
      app={app}
      config={config}
      updateConfig={updateConfig}
      keys={[
        { keys: "Ctrl+Enter", label: "Send your reply" },
        { keys: "Esc", label: "Close a sheet" },
      ]}
      meta={demo?.web && !me ? "Reading needs no account. Posting uses a Lens ID kept in this browser." : me ? `Signed in with your Lens ID · ${me.short}` : status?.locked ? "Your Lens ID is locked on this PC, so you can read but not post" : "Reading needs no account. Posting uses your Lens ID."}
    >
      <LensForum
        api={api}
        me={me}
        now={demo?.now}
        initial={demo?.initial ?? (topic ? { topic } : initialView ? { view: initialView } : undefined)}
        drafts={demo ? demo.web?.drafts : drafts}
        onNeedId={() => setMaking(true)}
        onLink={(href) => {
          const safe = safeHref(href);
          if (!safe) return;
          if (demo?.web) demo.web.openLink(safe);
          else void browserOpen(safe).catch(quiet);
        }}
      />
      {making && <LensIdSetup status={demo ? demoStatus : status} onStatus={demo ? setDemoStatus : setStatus} onClose={() => setMaking(false)} reason={me ? undefined : "to post, reply and follow"} demo={demo ? (demo.web ? { create: demo.web.create, card: demo.web.card, where: "browser" } : { create: demoCreate }) : undefined} />}
    </AppShell>
  );
};
