// Lens Forum: boards on the left, topics in the middle, what's waiting for you on the right; a
// topic opens in place with its replies, its answer, its poll and a reply box. Reading needs no
// Lens ID; the first thing you post signs you in with it. Plan: docs/plans/lens-forum.md.
// Reference: docs/FORUM.md. Looks: DESIGN.md (raised keys, recessed fields, labels over icons).
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, Heart, MessageSquare, Pin, Plus, Search, X } from "lucide-react";
import { Markup } from "./PostText";
import { quoteOf } from "./markup";
import {
  FOLLOW_LABELS, NOTICE_TEXT, REACTION_LABELS, ROLE_LABELS, SORT_LABELS,
  ago, draftKey, keepDraft, nest, pollShares, short, timeline, topicProblem, withReaction,
  type Board, type Drafts, type FollowLevel, type Notice, type Poll, type Post, type ReactionKind, type Sort, type Topic, type TopicPage, type View, type forumApi,
} from "./model";
import { ServerError } from "./server";
import { quiet } from "../ui/oops";
import { PICTURE_COLORS, cleanPicture, initialsOf, type Picture } from "../identity/picture";
import "./forum.css";

export type ForumApi = ReturnType<typeof forumApi>;

export interface LensForumProps {
  api: ForumApi;
  /** The person's own name and short ID once they have a Lens ID; null shows "Make a Lens ID". */
  me: { name: string; short: string; picture?: Picture | null } | null;
  /** Called when something needs a Lens ID and there isn't one yet. */
  onNeedId: () => void;
  /** Opens a link from a post (Lens Browser). */
  onLink: (href: string) => void;
  now?: number;
  /** Starting state, for the parity scenes. */
  initial?: { topic?: number; view?: string; composing?: boolean };
  drafts?: { load: () => Drafts; save: (d: Drafts) => void };
}

const VIEWS: { id: View; label: string }[] = [
  { id: "home", label: "Home" },
  { id: "following", label: "Following" },
  { id: "unanswered", label: "Unanswered" },
  { id: "saved", label: "Saved" },
];
const SORTS: Sort[] = ["latest", "top", "new"];
const POST_REACTIONS: ReactionKind[] = ["helpful", "thanks", "same"];

/** A person's face: their Lens ID picture, or their initials on their colour. */
export const Face: React.FC<{ name: string; picture?: Picture | null; size?: number }> = ({ name, picture, size = 34 }) => {
  const p = cleanPicture(picture);
  if (p?.kind === "photo") return <img className="lf-face" data-size={size} src={p.data} alt="" draggable={false} />;
  return <span className="lf-face" data-size={size} data-tone={PICTURE_COLORS.indexOf((p?.color ?? "") as (typeof PICTURE_COLORS)[number]) + 1 || undefined} aria-hidden="true">{initialsOf(name)}</span>;
};
const say = (err: unknown): string => (err instanceof ServerError && err.message && err.message !== err.code ? err.message : "That didn't work. Try again.");
const memoryDrafts = (() => {
  let d: Drafts = {};
  return { load: () => d, save: (n: Drafts) => void (d = n) };
})();

export const LensForum: React.FC<LensForumProps> = ({ api, me, onNeedId, onLink, now: nowProp, initial, drafts: draftStore = memoryDrafts }) => {
  const now = nowProp ?? Date.now();
  const [boards, setBoards] = useState<Board[]>([]);
  const [view, setView] = useState<string>(initial?.view ?? "home");
  const [sort, setSort] = useState<Sort>("latest");
  const [q, setQ] = useState("");
  const [topics, setTopics] = useState<Topic[] | null>(null);
  const [next, setNext] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<number | null>(initial?.topic ?? null);
  const [composing, setComposing] = useState(!!initial?.composing);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [news, setNews] = useState<Topic | null>(null);
  const [drafts, setDrafts] = useState<Drafts>(() => draftStore.load());
  const [toast, setToast] = useState<string | null>(null);
  const load = useRef(0);

  const saveDraft = useCallback((key: string, d: { title?: string; body: string; board?: string }) => {
    setDrafts((cur) => {
      const n = keepDraft(cur, key, d, Date.now());
      draftStore.save(n);
      return n;
    });
  }, [draftStore]);

  const needsMe = view === "following" || view === "saved";
  const refresh = useCallback(async () => {
    const mine = ++load.current;
    setError(null);
    if (needsMe && !me) return setTopics([]);
    try {
      const isView = VIEWS.some((v) => v.id === view);
      const r = await api.topics({ sort, q: q.trim() || undefined, view: isView ? (view as View) : undefined, board: isView ? undefined : view });
      if (mine !== load.current) return;
      setTopics(r.topics);
      setNext(r.next);
    } catch (err) {
      if (mine === load.current) setError(err instanceof ServerError && err.code === "offline" ? "Can't reach Lens Forum right now." : say(err));
    }
  }, [api, view, sort, q, me, needsMe]);

  useEffect(() => {
    const t = setTimeout(() => void refresh(), q ? 250 : 0);
    return () => clearTimeout(t);
  }, [refresh, q]);
  useEffect(() => {
    void api.boards().then(setBoards).catch(quiet);
    void api.topics({ board: "news", sort: "new" }).then((r) => setNews(r.topics[0] ?? null)).catch(quiet);
  }, [api]);
  useEffect(() => {
    if (me) void api.notices().then((r) => setNotices(r.notifications)).catch(quiet);
  }, [api, me, openId]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const more = async () => {
    if (next === null || !topics) return;
    const isView = VIEWS.some((v) => v.id === view);
    const r = await api.topics({ sort, q: q.trim() || undefined, view: isView ? (view as View) : undefined, board: isView ? undefined : view, before: next }).catch((err) => (setToast(say(err)), null));
    if (!r) return;
    setTopics([...topics, ...r.topics.filter((t) => !topics.some((x) => x.id === t.id))]);
    setNext(r.next);
  };

  const board = boards.find((b) => b.id === view);
  const heading = board?.name ?? VIEWS.find((v) => v.id === view)?.label ?? "Home";
  const sub = board?.about ?? (view === "home" ? "Everything new across the boards." : view === "unanswered" ? "Questions still waiting for an answer." : "");
  const unseen = notices.filter((n) => !n.seen);
  // Boards read while signed out say nobody can post. Before the first topic, ask again as this person.
  const startTopic = async () => {
    if (!me) return onNeedId();
    if (!boards.some((b) => b.canPost)) {
      const mine = await api.boards(true).catch((err) => (setToast(say(err)), null));
      if (!mine) return;
      setBoards(mine);
    }
    setComposing(true);
  };

  return (
    <div className="lf" data-open={openId ? "topic" : "home"}>
      <nav className="lf-nav" aria-label="Forum">
        {VIEWS.map((v) => (
          <button key={v.id} type="button" className="lf-navrow" data-weight="light" aria-pressed={view === v.id && !openId} onClick={() => (setView(v.id), setOpenId(null))}>
            <span>{v.label}</span>
          </button>
        ))}
        <div className="lf-label">Boards</div>
        {boards.map((b) => (
          <button key={b.id} type="button" className="lf-navrow" data-weight="light" aria-pressed={view === b.id && !openId} onClick={() => (setView(b.id), setOpenId(null))}>
            <span>{b.name}</span>
            <span className="lf-count">{b.topics ? short(b.topics) : ""}</span>
          </button>
        ))}
        <div className="lf-grow" />
        {me ? (
          <button type="button" className="lf-me lf-me-on" data-weight="light" aria-label="Your Lens ID" onClick={onNeedId}>
            <Face name={me.name} picture={me.picture} size={32} />
            <span className="lf-me-text"><b>{me.name}</b><span className="lf-id">{me.short}</span></span>
          </button>
        ) : (
          <button type="button" className="lens-key lf-me" data-weight="medium" onClick={onNeedId}>
            <span className="lf-me-text"><b>Make a Lens ID</b><span className="lf-id">To post, reply and follow</span></span>
          </button>
        )}
      </nav>

      {openId ? (
        <TopicView key={openId} api={api} id={openId} me={me} now={now} onBack={() => (setOpenId(null), void refresh())} onNeedId={onNeedId} onLink={onLink} onToast={setToast} draft={drafts} saveDraft={saveDraft} />
      ) : (
        <>
          <main className="lf-main">
            <header className="lf-head">
              <div className="lf-head-text">
                <h1>{heading}</h1>
                {sub && <p>{sub}</p>}
              </div>
              <label className="lens-pill-input is-small lf-search">
                <Search size={14} strokeWidth={2.55} aria-hidden="true" />
                <input aria-label="Search the forum" placeholder="Search topics" value={q} onChange={(e) => setQ(e.target.value)} />
              </label>
              <div className="lf-seg" role="group" aria-label="Sort">
                {SORTS.map((s) => (
                  <button key={s} type="button" data-weight="light" aria-pressed={sort === s} onClick={() => setSort(s)}>{SORT_LABELS[s]}</button>
                ))}
              </div>
              <button type="button" className="lens-raised is-primary" data-weight="heavy" onClick={() => void startTopic()}>
                <Plus size={15} strokeWidth={2.6} aria-hidden="true" /> New topic
              </button>
            </header>

            {error ? (
              <div className="lf-empty" role="status">
                <b>{error}</b>
                <button type="button" className="lens-raised is-small" data-weight="medium" onClick={() => void refresh()}>Try again</button>
              </div>
            ) : topics === null ? (
              <div className="lf-rows" aria-busy="true" />
            ) : topics.length === 0 ? (
              <div className="lf-empty" role="status">
                <b>{needsMe && !me ? "Make a Lens ID to keep topics here." : q ? "Nothing matches that." : "Nothing here yet."}</b>
                {!q && !needsMe && <span>Be the first to start a topic.</span>}
              </div>
            ) : (
              <ul className="lf-rows">
                {topics.map((t) => (
                  <li key={t.id}>
                    <button type="button" className="lf-topic" data-weight="light" data-unread={t.unread || undefined} onClick={() => setOpenId(t.id)}>
                      <Face name={t.author_name} picture={t.author_picture} />
                      <span className="lf-topic-main">
                        <span className="lf-topic-title">
                          {t.pinned && <Pin size={13} strokeWidth={2.4} aria-label="Pinned" />}
                          <b>{t.title}</b>
                          {t.solved && <span className="lf-answered"><Check size={12} strokeWidth={3} aria-hidden="true" />Answered</span>}
                        </span>
                        {t.excerpt && <span className="lf-excerpt">{t.excerpt}</span>}
                        <span className="lf-meta">
                          <span className="lf-author">{t.author_name}</span>
                          {!board && <span>in {boards.find((b) => b.id === t.board)?.name ?? t.board}</span>}
                          <span>{ago(t.last_post_at, now)}</span>
                          {t.hasPoll && <span className="lf-tag">poll</span>}
                          {t.tags.map((tag) => <span key={tag} className="lf-tag">{tag}</span>)}
                        </span>
                      </span>
                      <span className="lf-nums">
                        <span aria-label={`${t.replies} replies`}><MessageSquare size={13} strokeWidth={2.3} aria-hidden="true" />{short(t.replies)}</span>
                        <span aria-label={`${t.likes} likes`}><Heart size={13} strokeWidth={2.3} aria-hidden="true" />{short(t.likes)}</span>
                      </span>
                    </button>
                  </li>
                ))}
                {next !== null && (
                  <li className="lf-more"><button type="button" className="lens-raised is-small" data-weight="medium" onClick={() => void more()}>Show more</button></li>
                )}
              </ul>
            )}
          </main>

          <aside className="lf-rail" aria-label="For you">
            {news && (
              <section className="lf-card">
                <div className="lf-label">From the makers</div>
                <b className="lf-card-title">{news.title}</b>
                {news.excerpt && <p>{news.excerpt}</p>}
                <button type="button" className="lens-raised is-small lf-cardkey" data-weight="medium" onClick={() => setOpenId(news.id)}>Read it</button>
              </section>
            )}
            {me && (
              <section className="lf-card">
                <div className="lf-label">Waiting for you</div>
                {unseen.length === 0 ? (
                  <p>Nothing new. Replies and mentions show up here.</p>
                ) : (
                  <ul className="lf-notices">
                    {unseen.slice(0, 5).map((n) => (
                      <li key={n.id}>
                        <button type="button" data-weight="light" onClick={() => setOpenId(n.topic)}>
                          <b>{NOTICE_TEXT[n.kind](n.actor_name)}</b>
                          <span>{n.title}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {Object.keys(drafts).length > 0 && (
                  <button type="button" className="lf-draftrow" data-weight="light" onClick={() => (drafts.new ? setComposing(true) : setOpenId(Number(Object.keys(drafts)[0].slice(1).split(":")[0]) || null))}>
                    <span>Drafts</span><span className="lf-count">{Object.keys(drafts).length}</span>
                  </button>
                )}
              </section>
            )}
          </aside>
        </>
      )}

      {composing && (
        <Composer
          boards={boards.filter((b) => b.canPost)}
          startBoard={drafts.new?.board ?? (board?.canPost ? board.id : undefined)}
          draft={drafts.new}
          onDraft={(d) => saveDraft("new", d)}
          onClose={() => setComposing(false)}
          onPost={async (t) => {
            const r = await api.newTopic(t);
            saveDraft("new", { body: "" });
            setComposing(false);
            setOpenId(r.topic);
          }}
        />
      )}
      {toast && <div className="lf-toast" role="status">{toast}</div>}
    </div>
  );
};

// ---------------------------------------------------------------- a topic

interface TopicViewProps {
  api: ForumApi;
  id: number;
  me: LensForumProps["me"];
  now: number;
  onBack: () => void;
  onNeedId: () => void;
  onLink: (href: string) => void;
  onToast: (text: string) => void;
  draft: Drafts;
  saveDraft: (key: string, d: { body: string }) => void;
}

const TopicView: React.FC<TopicViewProps> = ({ api, id, me, now, onBack, onNeedId, onLink, onToast, draft, saveDraft }) => {
  const [page, setPage] = useState<TopicPage | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<Post | null>(null);
  const key = draftKey(id);
  const [body, setBody] = useState(draft[key]?.body ?? "");
  const [busy, setBusy] = useState(false);
  const [current, setCurrent] = useState(0);
  const [reporting, setReporting] = useState<{ kind: "post" | "topic"; id: number } | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  const loadPage = useCallback(async () => {
    try {
      const p = await api.topic(id);
      setPage(p);
      setPosts(p.posts);
      setCurrent((c) => c || p.posts[0]?.id || 0);
      const last = p.posts[p.posts.length - 1];
      if (me && last && last.id > (p.mine?.read ?? 0)) void api.markRead(id, last.id).catch(quiet);
    } catch (err) {
      setError(err instanceof ServerError && err.status === 404 ? "This topic isn't here any more." : err instanceof ServerError && err.code === "offline" ? "Can't reach Lens Forum right now." : say(err));
    }
  }, [api, id, me]);
  useEffect(() => void loadPage(), [loadPage]);

  const tree = useMemo(() => nest(posts), [posts]);
  const act = async (fn: () => Promise<unknown>, undo?: () => void) => {
    if (!me) return onNeedId();
    try {
      await fn();
    } catch (err) {
      undo?.();
      onToast(say(err));
    }
  };
  const react = (p: Post, kind: ReactionKind) => {
    if (!me) return onNeedId();
    const on = !p.reactions.find((r) => r.kind === kind)?.mine;
    setPosts((cur) => cur.map((x) => (x.id === p.id ? withReaction(x, kind, on) : x)));
    void act(() => api.react(p.id, kind, on), () => setPosts((cur) => cur.map((x) => (x.id === p.id ? withReaction(x, kind, !on) : x))));
  };
  const quote = (p: Post) => {
    const sel = window.getSelection?.()?.toString().trim();
    const next = body + (body && !body.endsWith("\n") ? "\n\n" : "") + quoteOf(p.author_name, sel || p.body);
    setBody(next);
    saveDraft(key, { body: next });
    box.current?.focus();
  };
  const send = async () => {
    if (!me) return onNeedId();
    if (!body.trim() || busy) return;
    setBusy(true);
    try {
      await api.reply(id, body, replyTo?.id);
      setBody("");
      saveDraft(key, { body: "" });
      setReplyTo(null);
      await loadPage();
    } catch (err) {
      onToast(say(err));
    } finally {
      setBusy(false);
    }
  };

  if (error) {
    return (
      <main className="lf-main lf-topicview">
        <div className="lf-empty" role="status"><b>{error}</b><button type="button" className="lens-raised is-small" data-weight="medium" onClick={onBack}>Back to the forum</button></div>
      </main>
    );
  }
  if (!page) return <main className="lf-main lf-topicview" aria-busy="true" />;
  const t = page.topic;
  const mine = page.mine;
  const line = timeline(posts.map((p) => p.id), current, t.replies + 1);

  const PostBody: React.FC<{ p: Post; small?: boolean; answer?: boolean }> = ({ p, small, answer }) => (
    <article className="lf-post" data-small={small || undefined} data-answer={answer || undefined} onMouseEnter={() => setCurrent(p.id)} onFocus={() => setCurrent(p.id)}>
      <Face name={p.author_name} picture={p.author_picture} size={small ? 28 : 38} />
      <div className="lf-post-main">
        <div className="lf-post-head">
          <b>{p.author_name}</b>
          {ROLE_LABELS[p.author_role] && <span className="lf-role">{ROLE_LABELS[p.author_role]}</span>}
          <span className="lf-id">{p.author_short}</span>
          <time>{ago(p.created, now)}{p.edited ? " · edited" : ""}</time>
          {answer && <span className="lf-answered lf-right"><Check size={13} strokeWidth={3} aria-hidden="true" />The answer</span>}
        </div>
        {p.removed ? (
          <p className="lf-removed">{p.removed === "author" ? "Removed by its author." : "Hidden by a moderator."}</p>
        ) : (
          <Markup source={p.body} onLink={onLink} />
        )}
        {!p.removed && (
          <div className="lf-actions">
            {POST_REACTIONS.map((kind) => {
              const r = p.reactions.find((x) => x.kind === kind);
              if (!r && small) return null;
              return (
                <button key={kind} type="button" className="lf-react" data-weight="light" aria-pressed={!!r?.mine} onClick={() => react(p, kind)}>
                  {REACTION_LABELS[kind]}{r ? <span className="lf-count">{r.n}</span> : null}
                </button>
              );
            })}
            {!t.locked && <button type="button" className="lf-quiet" data-weight="light" onClick={() => (setReplyTo(p), box.current?.focus())}>Reply</button>}
            {!t.locked && <button type="button" className="lf-quiet" data-weight="light" onClick={() => quote(p)}>Quote</button>}
            {mine?.canPick && p.id !== posts[0]?.id && (
              <button type="button" className="lf-quiet" data-weight="light" onClick={() => void act(() => api.pickAnswer(id, t.solved_post === p.id ? null : p.id).then(loadPage))}>
                {t.solved_post === p.id ? "Not the answer" : "This answered it"}
              </button>
            )}
            <button type="button" className="lf-quiet" data-weight="light" onClick={() => (me ? setReporting({ kind: p.id === posts[0]?.id ? "topic" : "post", id: p.id === posts[0]?.id ? id : p.id }) : onNeedId())}>Report</button>
          </div>
        )}
      </div>
    </article>
  );

  return (
    <>
      <main className="lf-main lf-topicview">
        <div className="lf-topichead">
          <button type="button" className="lens-raised is-icon is-small" data-weight="medium" aria-label="Back to the forum" onClick={onBack}><ArrowLeft size={15} strokeWidth={2.6} /></button>
          <div className="lf-meta">
            {t.solved && <span className="lf-answered"><Check size={13} strokeWidth={3} aria-hidden="true" />Answered</span>}
            {t.locked && <span className="lf-tag">Closed</span>}
            {t.tags.map((tag) => <span key={tag} className="lf-tag">{tag}</span>)}
          </div>
        </div>
        <h1 className="lf-title">{t.title}</h1>
        <div className="lf-toolbar">
          <button type="button" className="lens-raised is-small" data-weight="medium" aria-pressed={!!mine?.saved} onClick={() => void act(() => api.save(id, !mine?.saved).then(loadPage))}>{mine?.saved ? "Saved" : "Save"}</button>
          <button type="button" className="lens-raised is-small" data-weight="medium" onClick={() => void navigator.clipboard?.writeText(`lens://forum/topic/${id}`).then(() => onToast("Link copied."))}>Copy link</button>
        </div>

        {page.answer && <PostBody p={page.answer} answer />}
        {tree.map((n, i) => (
          <div key={n.post.id} className="lf-thread">
            <PostBody p={n.post} answer={n.post.id === t.solved_post} />
            {n.replies.length > 0 && <div className="lf-replies">{n.replies.map((r) => <PostBody key={r.id} p={r} small answer={r.id === t.solved_post} />)}</div>}
            {i === 0 && t.poll && <PollCard poll={t.poll} now={now} onVote={(choice) => void act(() => api.vote(id, choice).then((poll) => setPage((cur) => (cur ? { ...cur, topic: { ...cur.topic, poll } } : cur))))} />}
          </div>
        ))}
        {page.next !== null && (
          <div className="lf-more"><button type="button" className="lens-raised is-small" data-weight="medium" onClick={() => void api.topic(id, page.next!).then((p) => (setPosts((cur) => [...cur, ...p.posts]), setPage((cur) => (cur ? { ...cur, next: p.next } : cur))))}>Show more replies</button></div>
        )}

        {t.locked ? (
          <p className="lf-removed lf-closed">This topic is closed to new replies.</p>
        ) : (
          <section className="lf-compose" aria-label="Write a reply">
            {replyTo && (
              <div className="lf-replyingto">Replying to {replyTo.author_name}<button type="button" className="lf-x" aria-label="Reply to the topic instead" onClick={() => setReplyTo(null)}><X size={13} /></button></div>
            )}
            <textarea ref={box} aria-label="Your reply" placeholder={me ? "Write a reply. **Bold**, *italic*, `code`, > quote and lists work." : "Make a Lens ID to reply."} value={body} onChange={(e) => (setBody(e.target.value), saveDraft(key, { body: e.target.value }))} onKeyDown={(e) => (e.ctrlKey || e.metaKey) && e.key === "Enter" && void send()} />
            <div className="lf-compose-row">
              <span className="lf-hint">{me ? `Posting as ${me.name} · Ctrl+Enter` : ""}</span>
              <button type="button" className="lens-raised is-primary" data-weight="heavy" disabled={busy || (!!me && !body.trim())} onClick={() => void send()}>{me ? "Reply" : "Make a Lens ID"}</button>
            </div>
          </section>
        )}
      </main>

      <aside className="lf-rail" aria-label="About this topic">
        <section className="lf-timeline">
          <div className="lf-track" aria-hidden="true"><span style={{ transform: `translateY(${Math.round(line.at * 76)}px)` }} /></div>
          <div><b className="lf-count">{line.label}</b></div>
        </section>
        {mine && (
          <section className="lf-card">
            <div className="lf-label">Tell me about</div>
            <div className="lf-levels" role="group" aria-label="Notifications for this topic">
              {(Object.keys(FOLLOW_LABELS) as FollowLevel[]).map((level) => (
                <button key={level} type="button" data-weight="light" aria-pressed={mine.follow === level} onClick={() => void act(() => api.follow(id, level).then(loadPage))}>
                  <b>{FOLLOW_LABELS[level].label}</b><span>{FOLLOW_LABELS[level].hint}</span>
                </button>
              ))}
            </div>
          </section>
        )}
        <section className="lf-card">
          <div className="lf-label">Topic</div>
          <dl className="lf-facts">
            <div><dt>Replies</dt><dd>{short(t.replies)}</dd></div>
            <div><dt>Views</dt><dd>{short(t.views)}</dd></div>
            <div><dt>Started</dt><dd>{ago(t.created, now)}</dd></div>
          </dl>
        </section>
      </aside>

      {reporting && (
        <ReportSheet
          onClose={() => setReporting(null)}
          onSend={async (reason, note) => {
            await act(() => api.report(reporting.kind, reporting.id, reason, note).then(() => onToast("Thanks. A moderator will look.")));
            setReporting(null);
          }}
        />
      )}
    </>
  );
};

const PollCard: React.FC<{ poll: Poll; now: number; onVote: (choice: number | null) => void }> = ({ poll, now, onVote }) => {
  const closed = poll.closes <= now;
  const total = poll.votes.reduce((a, b) => a + b, 0);
  return (
    <section className="lf-card lf-poll" aria-label="Poll">
      <div className="lf-poll-head"><b>{poll.question}</b><span className="lf-count">{total} {total === 1 ? "vote" : "votes"} · {closed ? "closed" : `closes ${new Date(poll.closes).toLocaleDateString(undefined, { weekday: "long" })}`}</span></div>
      {pollShares(poll).map((s, i) => (
        <button key={i} type="button" className="lf-choice" data-weight="light" aria-pressed={s.mine} disabled={closed} onClick={() => onVote(s.mine ? null : i)}>
          <span className="lf-fill" style={{ transform: `scaleX(${s.percent / 100})` }} aria-hidden="true" />
          <span>{s.choice}</span><span className="lf-count">{s.percent} %</span>
        </button>
      ))}
    </section>
  );
};

// ---------------------------------------------------------------- sheets

const Sheet: React.FC<{ title: string; onClose: () => void; children: React.ReactNode }> = ({ title, onClose, children }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="lf-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="lf-sheet lens-enter" role="dialog" aria-label={title}>
        <header><b>{title}</b><button type="button" className="lf-x" aria-label="Close" onClick={onClose}><X size={15} /></button></header>
        {children}
      </div>
    </div>
  );
};

const Composer: React.FC<{
  boards: Board[];
  startBoard?: string;
  draft?: { title?: string; body: string };
  onDraft: (d: { title?: string; body: string; board?: string }) => void;
  onClose: () => void;
  onPost: (t: { board: string; title: string; body: string; tags: string[]; poll?: { question: string; choices: string[] } }) => Promise<void>;
}> = ({ boards, startBoard, draft, onDraft, onClose, onPost }) => {
  const [board, setBoard] = useState(startBoard ?? "");
  const [title, setTitle] = useState(draft?.title ?? "");
  const [body, setBody] = useState(draft?.body ?? "");
  const [tags, setTags] = useState("");
  const [more, setMore] = useState(false);
  const [question, setQuestion] = useState("");
  const [choices, setChoices] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => onDraft({ title, body, board }), [title, body, board]); // eslint-disable-line react-hooks/exhaustive-deps
  const problem = topicProblem({ board, title, body });
  const post = async () => {
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    const list = choices.split("\n").map((c) => c.trim()).filter(Boolean);
    try {
      await onPost({ board, title, body, tags: tags.split(/[,\s]+/).filter(Boolean), poll: question.trim() && list.length >= 2 ? { question, choices: list } : undefined });
    } catch (err) {
      setError(say(err));
      setBusy(false);
    }
  };
  return (
    <Sheet title="New topic" onClose={onClose}>
      <div className="lf-form">
        <div className="lf-chips" role="group" aria-label="Board">
          {boards.map((b) => <button key={b.id} type="button" className="lf-react" data-weight="light" aria-pressed={board === b.id} onClick={() => setBoard(b.id)}>{b.name}</button>)}
        </div>
        <input className="lens-pill-input" aria-label="Title" placeholder="Title: what is this about?" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
        <textarea className="lf-area" aria-label="Your post" placeholder="Say it plainly. What happened, what you expected, what you tried." value={body} onChange={(e) => setBody(e.target.value)} />
        <button type="button" className="lf-quiet lf-morekey" data-weight="light" aria-expanded={more} onClick={() => setMore(!more)}>{more ? "Fewer options" : "More options: tags, a poll"}</button>
        {more && (
          <>
            <input className="lens-pill-input is-small" aria-label="Tags" placeholder="Tags, up to four (dock, displays)" value={tags} onChange={(e) => setTags(e.target.value)} />
            <input className="lens-pill-input is-small" aria-label="Poll question" placeholder="Poll question (optional)" value={question} onChange={(e) => setQuestion(e.target.value)} />
            {question.trim() && <textarea className="lf-area lf-area-small" aria-label="Poll choices" placeholder={"One choice per line\nYes\nNo"} value={choices} onChange={(e) => setChoices(e.target.value)} />}
          </>
        )}
        <div className="lf-compose-row">
          <span className="lf-hint" role="status">{error ?? "Kept as a draft until you post it."}</span>
          <button type="button" className="lens-raised is-primary" data-weight="heavy" disabled={busy} onClick={() => void post()}>Post topic</button>
        </div>
      </div>
    </Sheet>
  );
};

const REASONS = [["spam", "Spam"], ["abuse", "Abuse or harassment"], ["illegal", "Something illegal"], ["off-topic", "In the wrong place"], ["other", "Something else"]] as const;

const ReportSheet: React.FC<{ onClose: () => void; onSend: (reason: (typeof REASONS)[number][0], note: string) => Promise<void> }> = ({ onClose, onSend }) => {
  const [reason, setReason] = useState<(typeof REASONS)[number][0]>("spam");
  const [note, setNote] = useState("");
  return (
    <Sheet title="Report this" onClose={onClose}>
      <div className="lf-form">
        <div className="lf-levels" role="group" aria-label="Reason">
          {REASONS.map(([id, label]) => <button key={id} type="button" data-weight="light" aria-pressed={reason === id} onClick={() => setReason(id)}><b>{label}</b></button>)}
        </div>
        <textarea className="lf-area lf-area-small" aria-label="Anything to add" placeholder="Anything a moderator should know (optional)" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
        <div className="lf-compose-row">
          <span className="lf-hint">Only the moderators see who reported.</span>
          <button type="button" className="lens-raised is-primary" data-weight="heavy" onClick={() => void onSend(reason, note)}>Send report</button>
        </div>
      </div>
    </Sheet>
  );
};
