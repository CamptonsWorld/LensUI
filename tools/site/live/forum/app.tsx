// Lens Forum as a website page (forum.html): the full forum, not an app window in a frame.
// Pages are hash routes, so one static page on GitHub Pages serves them all:
//   #/  #/top  #/unanswered  #/following  #/saved  #/b/<board>  #/t/<id>  #/new[?board=]
//   #/search?q=  #/tag/<tag>  #/u/<id>  #/me  #/mod
// Data: ./data.ts (the live Lens server, or the preview snapshot). Design: the "Lens Forum, full
// site mock-up" canvas; plan: docs/plans/lens-forum.md. Styles: ./forum.css on css/site.css.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ago, short, pollShares, withReaction, keepDraft, draftKey, topicProblem, REACTION_LABELS, FOLLOW_LABELS, type Board, type Topic, type TopicPage, type Post, type ReactionKind, type FollowLevel, type Notice, type Member, type Sort } from "../../../../src/forum/model";
import { Markup } from "../../../../src/forum/PostText";
import { parse, plain, quoteOf, safeHref } from "../../../../src/forum/markup";
import type { IdentityStatus } from "../../../../src/types/generated";
import type { Picture } from "../../../../src/identity/picture";
import * as webid from "../webid";
import { connect, drafts as draftStore, PREVIEW, PREVIEW_NOW, sessionStore, type Conn, type MeMember, type Report } from "./data";
import { Dot, Face, Icon, MakeId, RoleBadge, Rules, Sheet, boardColor, problemText } from "./parts";

const POST_REACTIONS: ReactionKind[] = ["helpful", "thanks", "same"];
const now = () => (PREVIEW ? PREVIEW_NOW : Date.now());
const openLink = (href: string) => {
  const safe = safeHref(href);
  if (safe) window.open(safe, "_blank", "noopener,noreferrer");
};

// ---------------------------------------------------------------- routes

type Route =
  | { page: "list"; view: "latest" | "top" | "unanswered" | "following" | "saved" | "mine"; board?: string; q?: string; tag?: string }
  | { page: "topic"; id: number }
  | { page: "new"; board?: string }
  | { page: "member"; id: string }
  | { page: "me" }
  | { page: "mod" };

export function parseRoute(hash: string): Route {
  const h = hash.replace(/^#/, "");
  const legacy = /^topic\/(\d+)$/.exec(h);
  if (legacy) return { page: "topic", id: Number(legacy[1]) };
  const [path, qs = ""] = h.split("?");
  const q = new URLSearchParams(qs);
  const parts = path.split("/").filter(Boolean);
  switch (parts[0]) {
    case "t":
      return Number(parts[1]) ? { page: "topic", id: Number(parts[1]) } : { page: "list", view: "latest" };
    case "b":
      return { page: "list", view: q.get("sort") === "top" ? "top" : "latest", board: parts[1] };
    case "new":
      return { page: "new", board: q.get("board") ?? undefined };
    case "search":
      return { page: "list", view: "latest", q: q.get("q") ?? "" };
    case "tag":
      return { page: "list", view: "latest", tag: decodeURIComponent(parts[1] ?? "") };
    case "u":
      return { page: "member", id: decodeURIComponent(parts[1] ?? "") };
    case "me":
      return { page: "me" };
    case "mod":
      return { page: "mod" };
    case "top":
    case "unanswered":
    case "following":
    case "saved":
    case "mine":
      return { page: "list", view: parts[0] };
    default:
      return { page: "list", view: "latest" };
  }
}

const go = (hash: string) => {
  if (location.hash === hash) window.dispatchEvent(new HashChangeEvent("hashchange"));
  else location.hash = hash;
};

function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(location.hash));
  useEffect(() => {
    const on = () => {
      setRoute(parseRoute(location.hash));
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}

// ---------------------------------------------------------------- the app

interface Ctx {
  conn: Conn;
  boards: Board[];
  status: IdentityStatus | null;
  me: MeMember | null;
  isMod: boolean;
  unseen: number;
  /** Runs `then` once this browser has a Lens ID (asks to make one first if it hasn't). */
  needId: (then?: () => void) => void;
  refreshMe: () => void;
}
const C = React.createContext<Ctx>(null as unknown as Ctx);
const useForum = () => React.useContext(C);

export function ForumSite() {
  const route = useRoute();
  const [status, setStatus] = useState<IdentityStatus | null>(null);
  const [supported, setSupported] = useState(true);
  const [boards, setBoards] = useState<Board[]>([]);
  const [me, setMe] = useState<MeMember | null>(null);
  const [unseen, setUnseen] = useState(0);
  const [asking, setAsking] = useState<null | (() => void)>(null);
  const [problem, setProblem] = useState("");
  const hasId = !!status?.hasId;
  const conn = useMemo(() => connect(hasId), [hasId]);

  useEffect(() => {
    if (PREVIEW) return void setStatus({ hasId: false, id: null, shortId: null, profile: null, devices: [], thisDevice: null, locked: false });
    void webid.supported().then(setSupported);
    void webid.status().then(setStatus);
  }, []);
  useEffect(() => {
    conn.api.boards(hasId).then(setBoards, (e) => setProblem(problemText(e)));
  }, [conn, hasId]);
  const refreshMe = useCallback(() => {
    if (!hasId || PREVIEW) return;
    conn.me().then((r) => setMe(r.member), () => setMe(null));
    conn.api.notices().then((n) => setUnseen(n.unseen), () => undefined);
  }, [conn, hasId]);
  useEffect(refreshMe, [refreshMe]);

  const needId = useCallback(
    (then?: () => void) => {
      if (PREVIEW) return void setProblem("This is a preview of Lens Forum. Posting opens with the forum.");
      if (hasId) return void then?.();
      setAsking(() => then ?? (() => undefined));
    },
    [hasId]
  );
  const made = async (name: string, picture: Picture) => {
    const next = await webid.save(name, picture);
    sessionStore.set(null);
    setStatus(next);
    const then = asking;
    setAsking(null);
    // The connection is rebuilt with the new ID on the next render; run the waiting step after it.
    if (then) setTimeout(then, 0);
  };

  const isMod = me?.role === "mod" || me?.role === "maker";
  const ctx: Ctx = { conn, boards, status, me, isMod, unseen, needId, refreshMe };
  const page =
    route.page === "topic" ? <TopicView key={route.id} id={route.id} />
    : route.page === "new" ? <ComposeView board={route.board} />
    : route.page === "member" ? <MemberView id={route.id} />
    : route.page === "me" ? <MeView supported={supported} onStatus={setStatus} />
    : route.page === "mod" ? <ModView />
    : <ListView key={`${route.view}|${route.board ?? ""}|${route.q ?? ""}|${route.tag ?? ""}`} route={route} />;
  return (
    <C.Provider value={ctx}>
      {PREVIEW ? <p className="fs-preview inner">Preview: the forum isn't open yet. These are sample topics, and nothing you do here is sent anywhere.</p> : null}
      {problem ? (
        <div className="fs-toast" role="status">
          {problem}
          <button type="button" className="fs-link" onClick={() => setProblem("")}>Close</button>
        </div>
      ) : null}
      {page}
      <Sheet open={!!asking} onClose={() => setAsking(null)} label="Make your Lens ID">
        <MakeId supported={supported} onMade={made} onCancel={() => setAsking(null)} />
      </Sheet>
    </C.Provider>
  );
}

// ---------------------------------------------------------------- the forum's top band and side

const SearchBox: React.FC<{ initial?: string }> = ({ initial = "" }) => {
  const [q, setQ] = useState(initial);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // "/" is taken by the site's guide; the forum's own search answers to "s".
    const on = (e: KeyboardEvent) => {
      if (e.key !== "s" || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable]")) return;
      e.preventDefault();
      ref.current?.focus();
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);
  return (
    <form role="search" className="fs-search" onSubmit={(e) => (e.preventDefault(), go(q.trim() ? `#/search?q=${encodeURIComponent(q.trim())}` : "#/"))}>
      <label htmlFor="fs-q" className="fs-sr">Search the forum</label>
      <span className="fs-search-icon">{Icon.search}</span>
      <input ref={ref} id="fs-q" type="search" placeholder="Search topics and posts" value={q} onChange={(e) => setQ(e.target.value)} />
      <kbd aria-hidden="true">S</kbd>
    </form>
  );
};

const Band: React.FC<{ children: React.ReactNode; actions?: React.ReactNode; crumbs?: React.ReactNode }> = ({ children, actions, crumbs }) => (
  <section className="fs-band">
    <div className="inner fs-wide">
      {crumbs ? <nav aria-label="Breadcrumb" className="fs-crumbs">{crumbs}</nav> : null}
      <div className="fs-band-row">
        <div className="fs-band-main">{children}</div>
        {actions ? <div className="fs-band-actions">{actions}</div> : null}
      </div>
    </div>
  </section>
);

const NewButton: React.FC<{ board?: string; label?: string }> = ({ board, label = "New topic" }) => {
  const { needId } = useForum();
  return (
    <button type="button" className="fs-btn fs-primary" onClick={() => needId(() => go(board ? `#/new?board=${board}` : "#/new"))}>
      {Icon.plus}
      {label}
    </button>
  );
};

const Side: React.FC<{ active: string }> = ({ active }) => {
  const { boards, status, isMod, unseen } = useForum();
  const views: [string, string, React.ReactNode, boolean][] = [
    ["latest", "Latest", Icon.clock, true],
    ["top", "Top", Icon.trend, true],
    ["unanswered", "Unanswered", Icon.ask, true],
    ["following", "Following", Icon.bell, !!status?.hasId],
    ["saved", "Saved", Icon.bookmark, !!status?.hasId],
  ];
  return (
    <aside className="fs-side" aria-label="Views and boards">
      <nav aria-label="Views" className="fs-side-list">
        {views.filter((v) => v[3]).map(([id, label, icon]) => (
          <a key={id} href={id === "latest" ? "#/" : `#/${id}`} className="fs-side-item" aria-current={active === id ? "page" : undefined}>
            {icon}
            {label}
          </a>
        ))}
        {status?.hasId ? (
          <a href="#/me" className="fs-side-item" aria-current={active === "me" ? "page" : undefined}>
            {Icon.person}
            You{unseen ? <span className="fs-count" aria-label={`${unseen} new`}>{unseen}</span> : null}
          </a>
        ) : null}
        {isMod ? (
          <a href="#/mod" className="fs-side-item" aria-current={active === "mod" ? "page" : undefined}>
            {Icon.shield}
            Moderation
          </a>
        ) : null}
      </nav>
      <div>
        <h2 className="fs-eyebrow">Boards</h2>
        <ul className="fs-side-list">
          {boards.map((b) => (
            <li key={b.id}>
              <a href={`#/b/${b.id}`} className="fs-side-item" aria-current={active === `b:${b.id}` ? "page" : undefined}>
                <Dot board={b.id} size={10} />
                <span className="fs-grow">{b.name}</span>
                <span className="fs-num">{short(b.topics)}</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
};

const Rail: React.FC = () => {
  const { status, needId } = useForum();
  return (
    <aside className="fs-rail" aria-label="About the forum">
      {!status?.hasId ? (
        <section className="fs-card">
          <h2>New here?</h2>
          <p>Reading is open to everyone. To post, make a Lens ID: a key kept in this browser. No email, no password.</p>
          <div className="fs-row">
            <button type="button" className="fs-btn fs-primary fs-small" onClick={() => needId()}>Make a Lens ID</button>
            <a className="fs-btn fs-small" href="#/rules" onClick={(e) => (e.preventDefault(), document.getElementById("fs-rules-card")?.scrollIntoView({ behavior: "smooth" }))}>House rules</a>
          </div>
        </section>
      ) : null}
      <section className="fs-card">
        <span className="fs-bugmark">{Icon.bug}</span>
        <h2>Found a bug in the beta?</h2>
        <p>Post it in Help and tick "This is a bug", or send it privately to the people who make Lens. No account needed for that.</p>
        <a className="fs-btn fs-small" href="feedback.html#write">Report a bug privately</a>
      </section>
      <section className="fs-card" id="fs-rules-card">
        <h2>House rules</h2>
        <details className="fs-rules-box">
          <summary>Read the seven rules</summary>
          <Rules />
        </details>
      </section>
    </aside>
  );
};

// ---------------------------------------------------------------- topic lists

const TopicRow: React.FC<{ t: Topic; boardName: string }> = ({ t, boardName }) => {
  const n = now();
  return (
    <li className="fs-trow">
      <Face name={t.author_name} picture={t.author_picture} size={34} />
      <div className="fs-tmain">
        <a className="fs-ttitle" href={`#/t/${t.id}`}>
          {t.pinned ? <span className="fs-pin" role="img" aria-label="Pinned">{Icon.pin}</span> : null}
          {t.locked ? <span className="fs-muted" role="img" aria-label="Closed">{Icon.lock}</span> : null}
          {t.title}
          {t.unread ? <span className="fs-unread"><span className="fs-sr">New replies</span></span> : null}
        </a>
        <div className="fs-tmeta">
          <a href={`#/b/${t.board}`} className="fs-board"><Dot board={t.board} />{boardName}</a>
          {t.solved ? <span className="fs-solved">{Icon.check}Solved</span> : null}
          {t.hasPoll ? <span className="fs-pollmark">{Icon.poll}Poll</span> : null}
          {t.tags.map((tag) => <a key={tag} href={`#/tag/${encodeURIComponent(tag)}`} className="fs-tag">#{tag}</a>)}
          <span>{t.author_name}</span>
        </div>
      </div>
      <span className={`fs-stat${t.replies ? "" : " fs-zero"}`}><b>{short(t.replies)}</b><span className="fs-statlbl">{t.replies === 1 ? "reply" : "replies"}</span></span>
      <span className="fs-stat fs-views"><b>{short(t.views)}</b><span className="fs-statlbl">views</span></span>
      <span className="fs-when">{ago(t.last_post_at, n)}</span>
    </li>
  );
};

const VIEW_TITLES: Record<string, string> = { latest: "Latest", top: "Top", unanswered: "Unanswered", following: "Following", saved: "Saved", mine: "Your topics" };

const ListView: React.FC<{ route: Extract<Route, { page: "list" }> }> = ({ route }) => {
  const { conn, boards } = useForum();
  const board = route.board ? boards.find((b) => b.id === route.board) : undefined;
  const [sort, setSort] = useState<Sort>(route.view === "top" ? "top" : "latest");
  const [solved, setSolved] = useState<"all" | "unsolved" | "solved">("all");
  const [topics, setTopics] = useState<Topic[] | null>(null);
  const [next, setNext] = useState<number | null>(null);
  const [problem, setProblem] = useState("");
  const view = route.view === "latest" || route.view === "top" ? "home" : route.view;
  const load = useCallback(
    (before?: number) => {
      setProblem("");
      conn.api
        .topics({ board: route.board, sort, view, q: route.q || undefined, tag: route.tag || undefined, before })
        .then((r) => {
          setTopics((had) => (before && had ? [...had, ...r.topics] : r.topics));
          setNext(r.next);
        }, (e) => (setProblem(problemText(e)), setTopics((had) => had ?? [])));
    },
    [conn, route.board, route.q, route.tag, sort, view]
  );
  useEffect(() => load(), [load]);
  const name = (id: string) => boards.find((b) => b.id === id)?.name ?? id;
  const shown = (topics ?? []).filter((t) => solved === "all" || (solved === "solved") === t.solved);
  const qa = board?.kind === "qa";
  const title = route.q !== undefined ? `Search: ${route.q}` : route.tag ? `#${route.tag}` : board ? board.name : VIEW_TITLES[route.view];

  const band = board ? (
    <Band crumbs={<><a href="#/">Forum</a><span aria-hidden="true">/</span><span aria-current="page">{board.name}</span></>} actions={board.canPost || !board.canPost ? <NewButton board={board.id} label={qa ? "Ask a question" : "New topic"} /> : null}>
      <div className="fs-boardhead">
        <span className="fs-boardmark" style={{ background: boardColor(board.id) }} aria-hidden="true" />
        <div>
          <h1>{board.name}</h1>
          <p className="fs-lede">{board.about}{qa ? " The person who asks can mark the reply that fixed it, and that answer shows first." : ""}</p>
          <p className="fs-muted">{board.topics} {board.topics === 1 ? "topic" : "topics"}{board.kind === "announce" ? ". Only the makers start topics here." : ""}</p>
        </div>
      </div>
    </Band>
  ) : (
    <Band actions={<><SearchBox initial={route.q} /><NewButton /></>}>
      <p className="fs-eyebrow">Community</p>
      <h1>Lens Forum</h1>
      <p className="fs-lede">Questions, fixes, desks and ideas from people who use Lens. Read anything without an account. Post with your Lens ID.</p>
    </Band>
  );

  return (
    <>
      {band}
      <div className="inner fs-wide fs-cols">
        <Side active={board ? `b:${board.id}` : route.q !== undefined || route.tag ? "" : route.view} />
        <main className="fs-main" aria-labelledby="fs-list-h">
          <div className="fs-toolbar">
            <h2 id="fs-list-h">{board ? "Topics" : title}</h2>
            <div className="fs-row">
              {qa ? (
                <div role="group" aria-label="Show" className="fs-seg">
                  {(["all", "unsolved", "solved"] as const).map((s) => (
                    <button key={s} type="button" aria-pressed={solved === s} onClick={() => setSolved(s)}>{s === "all" ? "All" : s === "solved" ? "Solved" : "Unsolved"}</button>
                  ))}
                </div>
              ) : null}
              {route.view === "latest" || route.view === "top" || board ? (
                <>
                  <label htmlFor="fs-sort" className="fs-sr">Sort</label>
                  <select id="fs-sort" className="fs-select" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                    <option value="latest">Newest activity</option>
                    <option value="top">Most liked</option>
                    <option value="new">Newest topics</option>
                  </select>
                </>
              ) : null}
            </div>
          </div>
          {problem ? <p className="fs-problem" role="alert">{problem}</p> : null}
          {topics === null ? (
            <p className="fs-muted fs-loading">Loading topics…</p>
          ) : shown.length === 0 ? (
            <div className="fs-empty">
              <p>{route.q !== undefined ? "Nothing matches that search yet." : route.view === "following" ? "You aren't following any topics yet. Topics you start or reply to are followed for you." : route.view === "saved" ? "Nothing saved yet. Press Save on a topic to keep it here." : "No topics here yet."}</p>
              {board ? <NewButton board={board.id} label="Start the first one" /> : null}
            </div>
          ) : (
            <ol className="fs-tlist" aria-label={title}>
              {shown.map((t) => <TopicRow key={t.id} t={t} boardName={name(t.board)} />)}
            </ol>
          )}
          {next ? (
            <div className="fs-center">
              <button type="button" className="fs-btn" onClick={() => load(next)}>More topics</button>
            </div>
          ) : null}
        </main>
        <Rail />
      </div>
    </>
  );
};

// ---------------------------------------------------------------- a topic

const ReportSheet: React.FC<{ target: { kind: "post" | "topic" | "member"; id: number | string } | null; onClose: () => void }> = ({ target, onClose }) => {
  const { conn } = useForum();
  const [reason, setReason] = useState<"spam" | "abuse" | "illegal" | "off-topic" | "other">("spam");
  const [note, setNote] = useState("");
  const [done, setDone] = useState("");
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target) return;
    try {
      await conn.api.report(target.kind, target.id, reason, note);
      setDone("Thanks. A moderator will look at it. Only moderators see who reported.");
    } catch (err) {
      setDone(problemText(err));
    }
  };
  return (
    <Sheet open={!!target} onClose={() => (setDone(""), setNote(""), onClose())} label="Report">
      <form className="fs-makeid" onSubmit={send}>
        <h2>Report this {target?.kind === "member" ? "person" : target?.kind}</h2>
        {done ? (
          <p role="status">{done}</p>
        ) : (
          <>
            <label className="fs-label" htmlFor="fs-reason">What's wrong</label>
            <select id="fs-reason" className="fs-select" value={reason} onChange={(e) => setReason(e.target.value as typeof reason)}>
              <option value="spam">Spam or an ad</option>
              <option value="abuse">Rude, hateful or harassing</option>
              <option value="illegal">Illegal or unsafe</option>
              <option value="off-topic">In the wrong place</option>
              <option value="other">Something else</option>
            </select>
            <label className="fs-label" htmlFor="fs-note">Anything moderators should know (optional)</label>
            <textarea id="fs-note" className="fs-input" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
          </>
        )}
        <div className="fs-row-end">
          <button type="button" className="fs-btn" onClick={() => (setDone(""), setNote(""), onClose())}>{done ? "Close" : "Cancel"}</button>
          {done ? null : <button type="submit" className="fs-btn fs-primary">Send report</button>}
        </div>
      </form>
    </Sheet>
  );
};

const Composer: React.FC<{ topic: number; replyTo: Post | null; seed: string; onSeedUsed: () => void; onClearReply: () => void; onPosted: () => void; locked: boolean }> = ({ topic, replyTo, seed, onSeedUsed, onClearReply, onPosted, locked }) => {
  const { conn, status, needId, isMod } = useForum();
  const key = draftKey(topic);
  const [body, setBody] = useState(() => draftStore.load()[key]?.body ?? "");
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!seed) return;
    setBody((b) => (b.trim() ? `${b.trimEnd()}\n\n${seed}` : seed));
    onSeedUsed();
    setPreview(false);
    setTimeout(() => area.current?.focus(), 0);
  }, [seed, onSeedUsed]);
  useEffect(() => {
    if (replyTo) setTimeout(() => area.current?.focus(), 0);
  }, [replyTo]);
  useEffect(() => {
    draftStore.save(keepDraft(draftStore.load(), key, { body }, Date.now()));
  }, [body, key]);
  if (locked && !isMod) return <p className="fs-card fs-muted">This topic is closed to new replies.</p>;
  const post = async () => {
    if (!body.trim()) return setProblem("Write something first.");
    setBusy(true);
    setProblem("");
    try {
      await conn.api.reply(topic, body, replyTo?.id);
      setBody("");
      draftStore.save(keepDraft(draftStore.load(), key, { body: "" }, Date.now()));
      onClearReply();
      onPosted();
    } catch (err) {
      setProblem(problemText(err));
    }
    setBusy(false);
  };
  const wrap = (before: string, after = before) => {
    const el = area.current;
    if (!el) return;
    const [a, b] = [el.selectionStart, el.selectionEnd];
    const next = body.slice(0, a) + before + body.slice(a, b) + after + body.slice(b);
    setBody(next);
    setTimeout(() => (el.focus(), el.setSelectionRange(a + before.length, b + before.length)), 0);
  };
  const name = status?.profile && typeof (status.profile as { name?: unknown }).name === "string" ? (status.profile as { name: string }).name : "";
  return (
    <section className="fs-composer" aria-labelledby="fs-reply-h">
      <h2 id="fs-reply-h" className="fs-sr">Write a reply</h2>
      {!status?.hasId ? (
        <div className="fs-signin">
          <p>Make a Lens ID to reply. It takes a few seconds: a name and a colour, no email.</p>
          <button type="button" className="fs-btn fs-primary" onClick={() => needId()}>Make a Lens ID</button>
        </div>
      ) : (
        <>
          {replyTo ? (
            <p className="fs-replying">
              Replying to {replyTo.author_name}
              <button type="button" className="fs-link" onClick={onClearReply}>Reply to the topic instead</button>
            </p>
          ) : null}
          <div className="fs-editbar">
            <div role="toolbar" aria-label="Formatting" className="fs-row-tight">
              <button type="button" className="fs-tool" aria-label="Bold" onClick={() => wrap("**")}><b>B</b></button>
              <button type="button" className="fs-tool" aria-label="Italic" onClick={() => wrap("*")}><i>I</i></button>
              <button type="button" className="fs-tool" aria-label="Code" onClick={() => wrap("`")}>{"</>"}</button>
              <button type="button" className="fs-tool" aria-label="Link" onClick={() => wrap("[", "](https://)")}>{Icon.link}</button>
              <button type="button" className="fs-tool" aria-label="Quote" onClick={() => wrap("\n> ", "\n")}>{Icon.quote}</button>
            </div>
            <div role="group" aria-label="Mode" className="fs-seg fs-seg-small">
              <button type="button" aria-pressed={!preview} onClick={() => setPreview(false)}>Write</button>
              <button type="button" aria-pressed={preview} onClick={() => setPreview(true)}>Preview</button>
            </div>
          </div>
          {preview ? (
            <div className="fs-previewbox">{body.trim() ? <Markup source={body} onLink={openLink} /> : <p className="fs-muted">Nothing to preview yet.</p>}</div>
          ) : (
            <>
              <label htmlFor="fs-reply" className="fs-sr">Your reply</label>
              <textarea ref={area} id="fs-reply" className="fs-area" rows={5} placeholder="Write a reply. **bold**, *italic*, `code`, > quote and - lists work." value={body} onChange={(e) => setBody(e.target.value)} onKeyDown={(e) => (e.key === "Enter" && (e.ctrlKey || e.metaKey) ? (e.preventDefault(), void post()) : undefined)} />
            </>
          )}
          {problem ? <p className="fs-problem" role="alert">{problem}</p> : null}
          <div className="fs-row fs-composer-foot">
            <p className="fs-fine fs-grow">Posting as {name || "you"}. Be kind and stay on topic. Your draft is kept in this browser.</p>
            <button type="button" className="fs-btn fs-primary" disabled={busy} onClick={() => void post()}>{busy ? "Posting…" : "Reply"}</button>
          </div>
        </>
      )}
    </section>
  );
};

const PostCard: React.FC<{
  p: Post; index: number; page: TopicPage; isAnswer: boolean; mineId: string | null;
  onReact: (p: Post, k: ReactionKind, on: boolean) => void; onReply: (p: Post) => void; onQuote: (p: Post) => void; onReport: (p: Post) => void; onChanged: () => void;
}> = ({ p, index, page, isAnswer, mineId, onReact, onReply, onQuote, onReport, onChanged }) => {
  const { conn, isMod, needId, status } = useForum();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(p.body);
  const [confirm, setConfirm] = useState(false);
  const [problem, setProblem] = useState("");
  const n = now();
  const byId = new Map(page.posts.map((x) => [x.id, x]));
  const to = p.reply_to ? byId.get(p.reply_to) : undefined;
  const mine = !!mineId && p.author === mineId;
  const run = (f: () => Promise<unknown>) => f().then(onChanged, (e) => setProblem(problemText(e)));
  if (p.removed) return <article id={`post-${p.id}`} className="fs-post fs-post-gone"><p className="fs-muted">{p.removed === "mod" ? "A moderator removed this post." : "The author deleted this post."}</p></article>;
  return (
    <article id={`post-${p.id}`} className={`fs-post${isAnswer ? " fs-post-answer" : ""}`} aria-label={isAnswer ? `Answer from ${p.author_name}` : undefined}>
      {isAnswer ? <p className="fs-answerlabel">{Icon.check}Answer</p> : null}
      <div className="fs-post-row">
        <a href={`#/u/${encodeURIComponent(p.author)}`} tabIndex={-1} aria-hidden="true"><Face name={p.author_name} picture={p.author_picture} size={40} /></a>
        <div className="fs-post-body">
          <div className="fs-post-head">
            <a href={`#/u/${encodeURIComponent(p.author)}`} className="fs-name">{p.author_name}</a>
            <RoleBadge role={p.author_role} />
            {to ? <a href={`#/t/${p.topic}`} onClick={(e) => (e.preventDefault(), document.getElementById(`post-${to.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }))} className="fs-to">{Icon.reply}to {to.author_name}</a> : null}
            <span className="fs-when">{ago(p.created, n)}{p.edited ? " · edited" : ""}</span>
            <a className="fs-postnum" href={`#/t/${p.topic}`} onClick={(e) => (e.preventDefault(), void navigator.clipboard?.writeText(`${location.origin}${location.pathname}#/t/${p.topic}`))} aria-label={`Copy a link to post ${index + 1}`}>#{index + 1}</a>
          </div>
          {editing ? (
            <div className="fs-edit">
              <label htmlFor={`fs-edit-${p.id}`} className="fs-sr">Edit your post</label>
              <textarea id={`fs-edit-${p.id}`} className="fs-area" rows={5} value={text} onChange={(e) => setText(e.target.value)} />
              <div className="fs-row-end">
                <button type="button" className="fs-btn fs-small" onClick={() => (setEditing(false), setText(p.body))}>Cancel</button>
                <button type="button" className="fs-btn fs-primary fs-small" onClick={() => run(() => conn.api.edit(p.id, text)).then(() => setEditing(false))}>Save</button>
              </div>
            </div>
          ) : (
            <Markup source={p.body} onLink={openLink} />
          )}
          {problem ? <p className="fs-problem" role="alert">{problem}</p> : null}
          <div className="fs-post-foot">
            <div className="fs-row-tight">
              {POST_REACTIONS.filter((k) => index > 0 || k !== "helpful").map((k) => {
                const r = p.reactions.find((x) => x.kind === k);
                return (
                  <button key={k} type="button" className="fs-react" aria-pressed={!!r?.mine} disabled={mine} onClick={() => needId(() => onReact(p, k, !r?.mine))}>
                    {REACTION_LABELS[k]}{r?.n ? <b>{r.n}</b> : null}
                  </button>
                );
              })}
            </div>
            <div className="fs-row-tight fs-post-actions">
              {page.mine?.canPick && index > 0 && !mine ? (
                <button type="button" className="fs-act" onClick={() => run(() => conn.api.pickAnswer(p.topic, isAnswer ? null : p.id))}>{Icon.check}{isAnswer ? "Not the answer" : "Mark as answer"}</button>
              ) : null}
              <button type="button" className="fs-act" onClick={() => needId(() => onReply(p))}>{Icon.reply}Reply</button>
              <button type="button" className="fs-icon" aria-label="Quote this post" onClick={() => needId(() => onQuote(p))}>{Icon.quote}</button>
              {mine ? (
                <>
                  <button type="button" className="fs-act" onClick={() => setEditing(true)}>Edit</button>
                  {confirm ? (
                    <>
                      <button type="button" className="fs-act fs-danger" onClick={() => run(() => conn.api.remove(p.id))}>Delete it</button>
                      <button type="button" className="fs-act" onClick={() => setConfirm(false)}>Keep it</button>
                    </>
                  ) : (
                    <button type="button" className="fs-act" onClick={() => setConfirm(true)}>Delete</button>
                  )}
                </>
              ) : status?.hasId ? (
                <button type="button" className="fs-icon" aria-label="Report this post" onClick={() => onReport(p)}>{Icon.flag}</button>
              ) : null}
            </div>
          </div>
          {isMod && !mine ? (
            <div className="fs-modrow" aria-label="Moderator actions">
              <span className="fs-eyebrow">Moderator</span>
              <button type="button" className="fs-act" onClick={() => run(() => conn.mod.post(p.id, true))}>Hide post</button>
              <button type="button" className="fs-act" onClick={() => run(() => conn.mod.member(p.author, { timeoutHours: 24 }))}>Time out 1 day</button>
              <button type="button" className="fs-act" onClick={() => run(() => conn.mod.member(p.author, { timeoutHours: 24 * 7 }))}>Time out 7 days</button>
            </div>
          ) : null}
        </div>
      </div>
    </article>
  );
};

const TopicView: React.FC<{ id: number }> = ({ id }) => {
  const { conn, boards, me, isMod, needId, status } = useForum();
  const [page, setPage] = useState<TopicPage | null>(null);
  const [problem, setProblem] = useState("");
  const [replyTo, setReplyTo] = useState<Post | null>(null);
  const [seed, setSeed] = useState("");
  const [reporting, setReporting] = useState<{ kind: "post" | "topic" | "member"; id: number | string } | null>(null);
  const [copied, setCopied] = useState(false);
  const load = useCallback(async () => {
    try {
      const first = await conn.api.topic(id);
      let all = first;
      // Read every page: a forum topic is one page to scroll, however long.
      for (let i = 0; all.next && i < 20; i++) {
        const more = await conn.api.topic(id, all.next);
        all = { ...more, posts: [...all.posts, ...more.posts] };
      }
      setPage({ ...first, posts: all.posts, next: null });
      const last = all.posts.at(-1);
      if (last && status?.hasId && !PREVIEW) void conn.api.markRead(id, last.id).catch(() => undefined);
    } catch (err) {
      setProblem(problemText(err));
    }
  }, [conn, id, status?.hasId]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (page) document.title = `${page.topic.title} — Lens Forum`;
  }, [page]);
  if (problem && !page) return <div className="inner fs-wide fs-pad"><p className="fs-problem" role="alert">{problem}</p><a href="#/">Back to the forum</a></div>;
  if (!page) return <div className="inner fs-wide fs-pad"><p className="fs-muted fs-loading">Loading the topic…</p></div>;
  const t = page.topic;
  const board = boards.find((b) => b.id === t.board);
  const react = (p: Post, k: ReactionKind, on: boolean) => {
    setPage((pg) => (pg ? { ...pg, posts: pg.posts.map((x) => (x.id === p.id ? withReaction(x, k, on) : x)) } : pg));
    conn.api.react(p.id, k, on).catch((e) => (setProblem(problemText(e)), void load()));
  };
  const answerId = page.answer?.id ?? 0;
  const people = [...new Map(page.posts.filter((p) => !p.removed).map((p) => [p.author, p])).values()];
  const modTopic = (change: Parameters<Conn["mod"]["topic"]>[1]) => conn.mod.topic(t.id, change).then(load, (e) => setProblem(problemText(e)));
  return (
    <>
      <Band crumbs={<><a href="#/">Forum</a><span aria-hidden="true">/</span><a href={`#/b/${t.board}`}>{board?.name ?? t.board}</a></>}>
        <h1 className="fs-topic-title">{t.title}</h1>
        <div className="fs-tmeta fs-topic-meta">
          <a href={`#/b/${t.board}`} className="fs-board"><Dot board={t.board} />{board?.name ?? t.board}</a>
          {t.solved ? <span className="fs-solved fs-chip">{Icon.check}Solved</span> : null}
          {t.pinned ? <span className="fs-pin">{Icon.pin}Pinned</span> : null}
          {t.locked ? <span>{Icon.lock} Closed</span> : null}
          {t.tags.map((tag) => <a key={tag} href={`#/tag/${encodeURIComponent(tag)}`} className="fs-tag">#{tag}</a>)}
          <span>{t.replies + 1} posts</span>
          <span>{short(t.views)} views</span>
          <span>{people.length} {people.length === 1 ? "person" : "people"}</span>
        </div>
        <div className="fs-row fs-topic-actions">
          {page.mine ? (
            <>
              <label htmlFor="fs-follow" className="fs-sr">Notifications for this topic</label>
              <span className="fs-selectwrap">{Icon.bell}
                <select id="fs-follow" className="fs-select" value={page.mine.follow} onChange={(e) => conn.api.follow(t.id, e.target.value as FollowLevel).then(load)}>
                  {(Object.keys(FOLLOW_LABELS) as FollowLevel[]).map((l) => <option key={l} value={l}>{l === "none" ? "Not following" : `Following: ${FOLLOW_LABELS[l].label.toLowerCase()}`}</option>)}
                </select>
              </span>
              <button type="button" className="fs-btn fs-small" aria-pressed={page.mine.saved} onClick={() => conn.api.save(t.id, !page.mine!.saved).then(load)}>{Icon.bookmark}{page.mine.saved ? "Saved" : "Save"}</button>
            </>
          ) : (
            <button type="button" className="fs-btn fs-small" onClick={() => needId(() => void load())}>{Icon.bell}Follow</button>
          )}
          <button type="button" className="fs-btn fs-small" onClick={() => void navigator.clipboard?.writeText(location.href).then(() => (setCopied(true), setTimeout(() => setCopied(false), 1600)))}>{Icon.link}{copied ? "Link copied" : "Copy link"}</button>
          {status?.hasId && page.posts[0]?.author !== me?.id ? <button type="button" className="fs-btn fs-small" onClick={() => setReporting({ kind: "topic", id: t.id })}>{Icon.flag}Report</button> : null}
        </div>
        {isMod ? (
          <div className="fs-modrow" aria-label="Moderator actions for this topic">
            <span className="fs-eyebrow">Moderator</span>
            <button type="button" className="fs-act" onClick={() => modTopic({ pinned: !t.pinned })}>{t.pinned ? "Unpin" : "Pin"}</button>
            <button type="button" className="fs-act" onClick={() => modTopic({ locked: !t.locked })}>{t.locked ? "Reopen" : "Close"}</button>
            <label htmlFor="fs-move" className="fs-sr">Move to board</label>
            <select id="fs-move" className="fs-select fs-select-small" value={t.board} onChange={(e) => modTopic({ board: e.target.value })}>
              {boards.map((b) => <option key={b.id} value={b.id}>Move to {b.name}</option>)}
            </select>
            <button type="button" className="fs-act fs-danger" onClick={() => modTopic({ hidden: true }).then(() => go(`#/b/${t.board}`))}>Hide topic</button>
          </div>
        ) : null}
      </Band>
      <div className="inner fs-wide fs-cols fs-cols-topic">
        <main className="fs-main fs-topic">
          {problem ? <p className="fs-problem" role="alert">{problem}</p> : null}
          {page.topic.poll ? <PollBox topic={t.id} poll={page.topic.poll} onVoted={load} /> : null}
          {page.posts.map((p, i) => (
            <React.Fragment key={p.id}>
              <PostCard p={p} index={i} page={page} isAnswer={p.id === answerId} mineId={me?.id ?? null} onReact={react} onReply={setReplyTo} onQuote={(q) => setSeed(quoteOf(q.author_name, plain(parse(q.body))))} onReport={(q) => setReporting({ kind: "post", id: q.id })} onChanged={() => void load()} />
              {i === 0 && page.answer && page.posts.length > 1 ? (
                <a className="fs-solvedby" href={`#/t/${t.id}`} onClick={(e) => (e.preventDefault(), document.getElementById(`post-${answerId}`)?.scrollIntoView({ behavior: "smooth", block: "start" }))}>
                  <span className="fs-solved">{Icon.check}Solved by {page.answer.author_name}</span>
                  <span className="fs-solvedtext">{plain(parse(page.answer.body)).slice(0, 180)}{plain(parse(page.answer.body)).length > 180 ? "…" : ""}</span>
                  <span className="fs-linktext">Jump to the answer</span>
                </a>
              ) : null}
            </React.Fragment>
          ))}
          <Composer topic={t.id} replyTo={replyTo} seed={seed} onSeedUsed={() => setSeed("")} onClearReply={() => setReplyTo(null)} onPosted={() => void load()} locked={t.locked} />
        </main>
        <aside className="fs-rail" aria-label="About this topic">
          <section className="fs-card">
            <h2>In this topic</h2>
            <ul className="fs-people">
              {people.map((p) => (
                <li key={p.author}>
                  <Face name={p.author_name} picture={p.author_picture} size={26} />
                  <a href={`#/u/${encodeURIComponent(p.author)}`} className="fs-grow">{p.author_name}</a>
                  <span className="fs-num">{page.posts.filter((x) => x.author === p.author && !x.removed).length}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className="fs-card">
            <span className="fs-bugmark">{Icon.bug}</span>
            <h2>Same bug?</h2>
            <p>Press Same here on the first post so it rises to the top, or report it privately.</p>
            <a className="fs-btn fs-small" href="feedback.html#write">Report a bug privately</a>
          </section>
        </aside>
      </div>
      <ReportSheet target={reporting} onClose={() => setReporting(null)} />
    </>
  );
};

const PollBox: React.FC<{ topic: number; poll: NonNullable<TopicPage["topic"]["poll"]>; onVoted: () => void }> = ({ topic, poll, onVoted }) => {
  const { conn, needId } = useForum();
  const closed = poll.closes < now();
  const total = poll.votes.reduce((a, b) => a + b, 0);
  return (
    <section className="fs-card fs-poll" aria-labelledby="fs-poll-q">
      <h2 id="fs-poll-q">{Icon.poll}{poll.question}</h2>
      <ul>
        {pollShares(poll).map((c, i) => (
          <li key={i}>
            <button type="button" className="fs-pollrow" aria-pressed={c.mine} disabled={closed} onClick={() => needId(() => void conn.api.vote(topic, c.mine ? null : i).then(onVoted))}>
              <span className="fs-pollbar" style={{ width: `${c.percent}%` }} aria-hidden="true" />
              <span className="fs-grow">{c.choice}</span>
              <b>{c.percent}%</b>
            </button>
          </li>
        ))}
      </ul>
      <p className="fs-fine">{total} {total === 1 ? "vote" : "votes"} · {closed ? "Closed" : `Closes ${ago(poll.closes, now()).replace(" ago", "")}`}. One vote each; press yours again to take it back.</p>
    </section>
  );
};

// ---------------------------------------------------------------- a new topic

const ComposeView: React.FC<{ board?: string }> = ({ board: initial }) => {
  const { conn, boards, needId, status } = useForum();
  const saved = draftStore.load()[draftKey()];
  const [board, setBoard] = useState(initial ?? saved?.board ?? "help");
  const [title, setTitle] = useState(saved?.title ?? "");
  const [body, setBody] = useState(saved?.body ?? "");
  const [tags, setTags] = useState((saved?.tags ?? []).join(", "));
  const [bug, setBug] = useState(false);
  const [version, setVersion] = useState("0.7.2 beta");
  const [windows, setWindows] = useState("Windows 11");
  const [similar, setSimilar] = useState<Topic[]>([]);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const open = boards.filter((b) => b.canPost || (!status?.hasId && b.kind !== "announce"));
  useEffect(() => {
    if (!status?.hasId && !PREVIEW) needId();
  }, [status?.hasId, needId]);
  useEffect(() => {
    draftStore.save(keepDraft(draftStore.load(), draftKey(), { title, body, board, tags: tags.split(",").map((s) => s.trim()).filter(Boolean) }, Date.now()));
  }, [title, body, board, tags]);
  useEffect(() => {
    const words = title.trim();
    if (words.length < 8) return setSimilar([]);
    const timer = setTimeout(() => conn.api.topics({ q: words.split(/\s+/).slice(0, 5).join(" ") }).then((r) => setSimilar(r.topics.slice(0, 4)), () => undefined), 450);
    return () => clearTimeout(timer);
  }, [title, conn]);
  const post = async (e: React.FormEvent) => {
    e.preventDefault();
    const issue = topicProblem({ board, title, body });
    if (issue) return setProblem(issue);
    needId(async () => {
      setBusy(true);
      setProblem("");
      try {
        const made = await conn.newTopic({ board, title, body, tags: tags.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 5), ...(bug ? { bug: { version, windows } } : {}) });
        draftStore.save(keepDraft(draftStore.load(), draftKey(), { body: "", title: "" }, Date.now()));
        go(`#/t/${made.topic}`);
      } catch (err) {
        setProblem(problemText(err));
        setBusy(false);
      }
    });
  };
  return (
    <>
      <Band crumbs={<><a href="#/">Forum</a><span aria-hidden="true">/</span><span aria-current="page">New topic</span></>}>
        <h1>Start a topic</h1>
        <p className="fs-lede">Ask a question, share your desk or suggest an idea. Your draft is kept in this browser until you post.</p>
      </Band>
      <div className="inner fs-wide fs-cols fs-cols-topic">
        <form className="fs-main fs-compose" onSubmit={post}>
          <fieldset className="fs-boards">
            <legend className="fs-label">Board</legend>
            <div className="fs-boardgrid">
              {open.map((b) => (
                <label key={b.id} className="fs-boardpick">
                  <input type="radio" name="fs-board" value={b.id} checked={board === b.id} onChange={() => setBoard(b.id)} />
                  <Dot board={b.id} />
                  {b.name}
                </label>
              ))}
            </div>
          </fieldset>
          <div>
            <label className="fs-label" htmlFor="fs-title">Title</label>
            <input id="fs-title" className="fs-input fs-input-big" type="text" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Say what happened, or what you'd like, in a few words" />
            {similar.length ? (
              <div className="fs-similar">
                <p className="fs-fine">These might already answer it</p>
                <ul>
                  {similar.map((s) => (
                    <li key={s.id}>
                      <a href={`#/t/${s.id}`} target="_blank" rel="noopener">{s.title}</a>
                      {s.solved ? <span className="fs-solved">Solved</span> : <span className="fs-fine">{s.replies} {s.replies === 1 ? "reply" : "replies"}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
          <div>
            <div className="fs-row fs-labelrow">
              <label className="fs-label" htmlFor="fs-body">{board === "help" || board === "browser" ? "What happened?" : "What's on your mind?"}</label>
              <div role="group" aria-label="Mode" className="fs-seg fs-seg-small">
                <button type="button" aria-pressed={!preview} onClick={() => setPreview(false)}>Write</button>
                <button type="button" aria-pressed={preview} onClick={() => setPreview(true)}>Preview</button>
              </div>
            </div>
            {preview ? (
              <div className="fs-previewbox fs-previewbox-big">{body.trim() ? <Markup source={body} onLink={openLink} /> : <p className="fs-muted">Nothing to preview yet.</p>}</div>
            ) : (
              <textarea id="fs-body" className="fs-area fs-area-big" rows={9} value={body} onChange={(e) => setBody(e.target.value)} placeholder={"What you did, what you expected, and what happened instead.\n\n**bold**, *italic*, `code`, > quote and - lists work."} />
            )}
          </div>
          <div>
            <label className="fs-label" htmlFor="fs-tags">Tags <span className="fs-muted">(up to 5, separated by commas)</span></label>
            <input id="fs-tags" className="fs-input" type="text" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="dock, displays" />
          </div>
          <div className="fs-card fs-bugbox">
            <label className="fs-check">
              <input type="checkbox" checked={bug} onChange={(e) => setBug(e.target.checked)} />
              <span>
                <strong>This is a bug</strong>
                <span className="fs-muted fs-block">Your topic stays here for others to find. A copy with the versions below also goes to the bug inbox the people who make Lens read every day.</span>
              </span>
            </label>
            {bug ? (
              <div className="fs-two">
                <div>
                  <label className="fs-label" htmlFor="fs-ver">Lens version</label>
                  <select id="fs-ver" className="fs-select fs-full" value={version} onChange={(e) => setVersion(e.target.value)}>
                    <option>0.7.2 beta</option>
                    <option>0.7.1</option>
                    <option>0.7.0</option>
                    <option>Not sure</option>
                  </select>
                </div>
                <div>
                  <label className="fs-label" htmlFor="fs-win">Windows</label>
                  <select id="fs-win" className="fs-select fs-full" value={windows} onChange={(e) => setWindows(e.target.value)}>
                    <option>Windows 11</option>
                    <option>Windows 10</option>
                    <option>Not sure</option>
                  </select>
                </div>
              </div>
            ) : null}
          </div>
          {problem ? <p className="fs-problem" role="alert">{problem}</p> : null}
          <div className="fs-row">
            <button type="submit" className="fs-btn fs-primary fs-big" disabled={busy}>{busy ? "Posting…" : "Post topic"}</button>
            <a className="fs-btn" href={initial ? `#/b/${initial}` : "#/"}>Cancel</a>
          </div>
        </form>
        <aside className="fs-rail" aria-label="Before you post">
          <section className="fs-card">
            <h2>Before you ask</h2>
            <ol className="fs-steps">
              <li>Search first. Someone may have fixed it already.</li>
              <li>Say your Windows version, your Lens version and how many screens you use.</li>
              <li>When a reply fixes it, mark it as the answer.</li>
            </ol>
          </section>
          <section className="fs-card">
            <h2>Only want to report a bug?</h2>
            <p>Skip the forum. Send it privately to the people who make Lens.</p>
            <a className="fs-btn fs-small" href="feedback.html#write">Report a bug privately</a>
          </section>
        </aside>
      </div>
    </>
  );
};

// ---------------------------------------------------------------- people

const MemberView: React.FC<{ id: string }> = ({ id }) => {
  const { conn, status, me, isMod, boards } = useForum();
  const [data, setData] = useState<{ member: Member & { picture?: unknown }; recent: { id: number; title: string; board: string; created: number }[]; muted: boolean } | null>(null);
  const [problem, setProblem] = useState("");
  const [reporting, setReporting] = useState<{ kind: "member"; id: string } | null>(null);
  const load = useCallback(() => conn.api.member(id).then(setData, (e) => setProblem(problemText(e))), [conn, id]);
  useEffect(() => void load(), [load]);
  if (!data) return <div className="inner fs-wide fs-pad">{problem ? <p className="fs-problem" role="alert">{problem}</p> : <p className="fs-muted fs-loading">Loading…</p>}</div>;
  const m = data.member;
  const self = me?.id === m.id;
  return (
    <>
      <Band crumbs={<><a href="#/">Forum</a><span aria-hidden="true">/</span><span aria-current="page">{m.name}</span></>}>
        <div className="fs-boardhead">
          <Face name={m.name} picture={m.picture} size={64} />
          <div>
            <h1>{m.name} <RoleBadge role={m.role} /></h1>
            <p className="fs-muted">Joined {ago(m.created, now())} · {m.posts} {m.posts === 1 ? "post" : "posts"} · <span className="fs-mono">{m.short}</span></p>
          </div>
        </div>
      </Band>
      <div className="inner fs-wide fs-pad">
        {problem ? <p className="fs-problem" role="alert">{problem}</p> : null}
        <h2>Recent topics</h2>
        {data.recent.length ? (
          <ul className="fs-simple">
            {data.recent.map((r) => (
              <li key={r.id}><a href={`#/t/${r.id}`}>{r.title}</a> <span className="fs-fine"><Dot board={r.board} /> {boards.find((b) => b.id === r.board)?.name ?? r.board} · {ago(r.created, now())}</span></li>
            ))}
          </ul>
        ) : <p className="fs-muted">No topics yet.</p>}
        {status?.hasId && !self ? (
          <div className="fs-row">
            <button type="button" className="fs-btn fs-small" onClick={() => conn.api.mute(m.id, !data.muted).then(load)}>{data.muted ? "Unmute" : "Mute"} {m.name}</button>
            <button type="button" className="fs-btn fs-small" onClick={() => setReporting({ kind: "member", id: m.id })}>{Icon.flag}Report</button>
          </div>
        ) : null}
        {isMod && !self && m.role !== "maker" ? (
          <div className="fs-modrow" aria-label="Moderator actions for this person">
            <span className="fs-eyebrow">Moderator</span>
            <button type="button" className="fs-act" onClick={() => conn.mod.member(m.id, { timeoutHours: 24 }).then(load)}>Time out 1 day</button>
            <button type="button" className="fs-act" onClick={() => conn.mod.member(m.id, { timeoutHours: 0 }).then(load)}>End time-out</button>
            <button type="button" className="fs-act" onClick={() => conn.mod.member(m.id, { pictureOff: true }).then(load)}>Hide picture</button>
            {me?.role === "maker" ? (
              <>
                <button type="button" className="fs-act" onClick={() => conn.mod.member(m.id, { role: "helper" }).then(load)}>Make helper</button>
                <button type="button" className="fs-act" onClick={() => conn.mod.member(m.id, { role: "mod" }).then(load)}>Make moderator</button>
                <button type="button" className="fs-act" onClick={() => conn.mod.member(m.id, { role: "member" }).then(load)}>Make member</button>
              </>
            ) : null}
          </div>
        ) : null}
      </div>
      <ReportSheet target={reporting} onClose={() => setReporting(null)} />
    </>
  );
};

const MeView: React.FC<{ supported: boolean; onStatus: (s: IdentityStatus) => void }> = ({ supported, onStatus }) => {
  const { conn, status, me, needId, refreshMe } = useForum();
  const [notices, setNotices] = useState<Notice[] | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [left, setLeft] = useState(false);
  const [copied, setCopied] = useState(false);
  const [problem, setProblem] = useState("");
  useEffect(() => {
    if (!status?.hasId) return;
    conn.api.notices().then((n) => {
      setNotices(n.notifications);
      if (n.unseen) void conn.api.seen().then(refreshMe);
    }, (e) => setProblem(problemText(e)));
  }, [conn, status?.hasId, refreshMe]);
  if (left) return <div className="inner fs-wide fs-pad"><h1>You've left the forum</h1><p>Your name, picture and Lens ID are off the forum, and your posts now show as Former member. To have your posts removed too, ask through <a href="feedback.html#write">Help and feedback</a>.</p><a className="fs-btn" href="#/">Back to the forum</a></div>;
  if (!status?.hasId) return (
    <div className="inner fs-wide fs-pad">
      <h1>You</h1>
      <p>You don't have a Lens ID in this browser yet.</p>
      <button type="button" className="fs-btn fs-primary" onClick={() => needId()}>Make a Lens ID</button>
    </div>
  );
  const name = (status.profile as { name?: string } | null)?.name ?? "You";
  const leave = async () => {
    try {
      await conn.leave();
      sessionStore.set(null);
      setLeft(true);
    } catch (err) {
      setProblem(problemText(err));
    }
  };
  return (
    <>
      <Band crumbs={<><a href="#/">Forum</a><span aria-hidden="true">/</span><span aria-current="page">You</span></>}>
        <div className="fs-boardhead">
          <Face name={name} picture={(status.profile as { picture?: unknown } | null)?.picture} size={64} />
          <div>
            <h1>{name} {me ? <RoleBadge role={me.role} /> : null}</h1>
            <p className="fs-muted"><span className="fs-mono">{status.shortId}</span>{me ? ` · ${me.posts} ${me.posts === 1 ? "post" : "posts"}` : ""}</p>
          </div>
        </div>
      </Band>
      <div className="inner fs-wide fs-cols fs-cols-topic">
        <main className="fs-main">
          {problem ? <p className="fs-problem" role="alert">{problem}</p> : null}
          <h2>Notifications</h2>
          {notices === null ? <p className="fs-muted">Loading…</p> : notices.length === 0 ? <p className="fs-muted">Nothing yet. Replies to your topics and mentions of you show up here.</p> : (
            <ul className="fs-simple">
              {notices.map((n) => (
                <li key={n.id} className={n.seen ? "" : "fs-new"}>
                  <a href={`#/t/${n.topic}`}>{n.title}</a>
                  <span className="fs-fine"> {n.kind === "reply" ? `${n.actor_name} replied` : n.kind === "mention" ? `${n.actor_name} mentioned you` : n.kind === "answer" ? `${n.actor_name} answered` : `${n.actor_name} picked your reply as the answer`} · {ago(n.at, now())}</span>
                </li>
              ))}
            </ul>
          )}
          <h2>Your topics</h2>
          <p><a href="#/mine">See the topics you started</a> · <a href="#/following">Following</a> · <a href="#/saved">Saved</a></p>
        </main>
        <aside className="fs-rail" aria-label="Your Lens ID">
          <section className="fs-card">
            <h2>Your Lens ID</h2>
            <p>Kept in this browser. Moderators may ask for the full ID to give you a role.</p>
            <button type="button" className="fs-btn fs-small" onClick={() => void navigator.clipboard?.writeText(status.id ?? "").then(() => (setCopied(true), setTimeout(() => setCopied(false), 1600)))}>{copied ? "Copied" : "Copy the full ID"}</button>
          </section>
          <section className="fs-card">
            <h2>Change name or colour</h2>
            <ChangeName supported={supported} onStatus={onStatus} />
          </section>
          <section className="fs-card">
            <h2>Leave the forum</h2>
            <p>Your name, picture and Lens ID come off the forum. Your posts stay, shown as Former member, so answers keep helping. To have them removed too, ask through Help and feedback.</p>
            {leaving ? (
              <div className="fs-row">
                <button type="button" className="fs-btn fs-small fs-dangerbtn" onClick={() => void leave()}>Leave for good</button>
                <button type="button" className="fs-btn fs-small" onClick={() => setLeaving(false)}>Stay</button>
              </div>
            ) : (
              <button type="button" className="fs-btn fs-small" onClick={() => setLeaving(true)}>Leave the forum</button>
            )}
          </section>
        </aside>
      </div>
    </>
  );
};

const ChangeName: React.FC<{ supported: boolean; onStatus: (s: IdentityStatus) => void }> = ({ supported, onStatus }) => {
  const { status } = useForum();
  const [name, setName] = useState((status?.profile as { name?: string } | null)?.name ?? "");
  const [done, setDone] = useState("");
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2 || !supported) return;
    const picture = ((status?.profile as { picture?: Picture } | null)?.picture ?? null) as Picture | null;
    const next = await webid.save(name.trim().slice(0, 40), picture);
    sessionStore.set(null);
    onStatus(next);
    setDone("Saved. New posts show the new name.");
  };
  return (
    <form onSubmit={save} className="fs-stack">
      <label className="fs-label" htmlFor="fs-rename">Name to show</label>
      <input id="fs-rename" className="fs-input" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
      <button type="submit" className="fs-btn fs-small">Save</button>
      {done ? <p className="fs-fine" role="status">{done}</p> : null}
    </form>
  );
};

// ---------------------------------------------------------------- moderation

const ModView: React.FC = () => {
  const { conn, isMod } = useForum();
  const [reports, setReports] = useState<Report[] | null>(null);
  const [problem, setProblem] = useState("");
  const load = useCallback(() => conn.mod.reports().then((r) => setReports(r.reports), (e) => setProblem(problemText(e))), [conn]);
  useEffect(() => {
    if (isMod) void load();
  }, [isMod, load]);
  if (!isMod) return <div className="inner fs-wide fs-pad"><h1>Moderation</h1><p>This page is for the forum's moderators.</p></div>;
  const groups = new Map<string, Report[]>();
  for (const r of reports ?? []) groups.set(`${r.target_kind}:${r.target_id}`, [...(groups.get(`${r.target_kind}:${r.target_id}`) ?? []), r]);
  return (
    <>
      <Band crumbs={<><a href="#/">Forum</a><span aria-hidden="true">/</span><span aria-current="page">Moderation</span></>}>
        <h1>Moderation</h1>
        <p className="fs-lede">Open reports, oldest first. Three reports hide a post or topic until someone here decides.</p>
      </Band>
      <div className="inner fs-wide fs-pad">
        {problem ? <p className="fs-problem" role="alert">{problem}</p> : null}
        {reports === null ? <p className="fs-muted">Loading…</p> : groups.size === 0 ? <p className="fs-muted">No open reports.</p> : (
          <ul className="fs-reports">
            {[...groups.values()].map((rs) => {
              const r = rs[0];
              const link = r.target_kind === "member" ? `#/u/${encodeURIComponent(r.target_id)}` : r.target_kind === "topic" ? `#/t/${r.target_id}` : null;
              return (
                <li key={r.id} className="fs-card">
                  <p><strong>{rs.length} {rs.length === 1 ? "report" : "reports"}</strong> on a {r.target_kind} · {[...new Set(rs.map((x) => x.reason))].join(", ")}</p>
                  {rs.filter((x) => x.note).map((x) => <p key={x.id} className="fs-fine">“{x.note}” · {x.reporter_name}</p>)}
                  <p className="fs-fine">{link ? <a href={link}>Open it</a> : `Post ${r.target_id}`} · first reported {ago(r.at, now())}</p>
                  <div className="fs-row">
                    <button type="button" className="fs-btn fs-small" onClick={() => conn.mod.resolve(r.id, false).then(load)}>Keep it</button>
                    <button type="button" className="fs-btn fs-small fs-dangerbtn" onClick={() => conn.mod.resolve(r.id, true).then(load)}>Remove it</button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
};
