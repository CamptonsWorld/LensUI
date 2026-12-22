// Lens Forum, server side: boards, topics, replies, reactions, answers, polls, following, saved
// topics, notifications, reports and the moderation tools. Every function takes the database, the
// signed-in member (or null for reading) and plain data, so the same code runs in the Worker and
// in tests. Reference: docs/LENS_SERVER.md §3, product: docs/FORUM.md.

import { bad, forbidden, missing, spend, roleAtLeast, cleanText, cleanTags, trustOf, pictureOut, ROLES } from "./core.mjs";

export const REACTIONS = ["helpful", "thanks", "same", "like"];
export const REPORT_REASONS = ["spam", "abuse", "illegal", "off-topic", "other"];
export const FOLLOW_LEVELS = ["all", "replies", "none"];
export const PAGE = 30;

export const DEFAULT_BOARDS = [
  { id: "news", name: "Announcements", about: "What's new in Lens, from the people who make it.", kind: "announce" },
  { id: "help", name: "Help", about: "Something not working, or not sure how? Ask here.", kind: "qa" },
  { id: "desks", name: "Show your desk", about: "Your desktop, your way. Show it.", kind: "open" },
  { id: "themes", name: "Themes and looks", about: "Packs, finishes, layouts and chat themes to share.", kind: "open" },
  { id: "plugins", name: "Plugins and apps", about: "Making things for Lens.", kind: "open" },
  { id: "ideas", name: "Ideas", about: "What Lens should do next. Polls welcome.", kind: "open" },
  { id: "browser", name: "Lens Browser", about: "Everything about the browser.", kind: "qa" },
  { id: "lounge", name: "Lounge", about: "Anything else, kindly.", kind: "open" },
];

export async function seedBoards(db) {
  for (const [i, b] of DEFAULT_BOARDS.entries()) {
    await db.run("INSERT OR IGNORE INTO boards (id, name, about, position, kind) VALUES (?, ?, ?, ?, ?)", b.id, b.name, b.about, i, b.kind);
  }
}

const need = (me) => {
  if (!me) throw forbidden("sign-in", "Sign in with your Lens ID to do that.");
  return me;
};
const needMod = (me) => {
  if (!roleAtLeast(need(me), "mod")) throw forbidden("not-a-mod");
  return me;
};

const AUTHOR = "m.name AS author_name, m.short AS author_short, m.role AS author_role, CASE WHEN m.picture_off THEN NULL ELSE m.picture END AS author_picture";

function topicOut(row) {
  const { poll, tags, ...rest } = row;
  return { ...rest, author_picture: pictureOut(row.author_picture), tags: JSON.parse(tags), hasPoll: !!poll, pinned: !!row.pinned, locked: !!row.locked, solved: row.solved_post > 0 };
}

/** The first plain words of a post, for the list. Markup is dropped, never rendered. */
export function excerptOf(body) {
  const plain = body.replace(/```[\s\S]*?```/g, " ").replace(/^>.*$/gm, " ").replace(/[*_`#>\[\]()]/g, "").replace(/\s+/g, " ").trim();
  return [...plain].length > 160 ? [...plain].slice(0, 157).join("") + "…" : plain;
}

export const mentionsIn = (body) => [...new Set([...body.matchAll(/(?:^|\s)@(lens:[0-9A-Z]{4}-[0-9A-Z]{4})\b/g)].map((m) => m[1]))].slice(0, 10);

// ---------------------------------------------------------------- reading

export async function boards(db, me) {
  const rows = await db.all("SELECT b.*, (SELECT COUNT(*) FROM topics t WHERE t.board = b.id AND t.hidden = 0) AS topics, (SELECT MAX(last_post_at) FROM topics t WHERE t.board = b.id AND t.hidden = 0) AS last_post_at FROM boards b ORDER BY position");
  return rows.map((b) => ({ ...b, canPost: !!me && roleAtLeast(me, b.kind === "announce" ? "mod" : b.min_role) }));
}

/**
 * The topic list. `sort`: latest (pinned first, then newest activity), top (most liked), new
 * (newest topics). `view`: following, saved, unanswered or mine. `before` pages by the sort key.
 */
export async function listTopics(db, me, q = {}) {
  const where = ["t.hidden = 0"];
  const params = [];
  if (q.board) where.push("t.board = ?"), params.push(String(q.board));
  if (q.tag) where.push("t.tags LIKE ?"), params.push(`%"${cleanTags([q.tag])[0] ?? ""}"%`);
  if (q.q) {
    const words = cleanText(String(q.q), 80, { lines: false }).split(/\s+/).filter(Boolean).slice(0, 5);
    for (const w of words) {
      where.push("(t.title LIKE ? ESCAPE '\\' OR t.excerpt LIKE ? ESCAPE '\\' OR EXISTS (SELECT 1 FROM posts p WHERE p.topic = t.id AND p.hidden = 0 AND p.deleted = 0 AND p.body LIKE ? ESCAPE '\\'))");
      const like = `%${w.replace(/[\\%_]/g, "\\$&")}%`;
      params.push(like, like, like);
    }
  }
  if (q.view === "unanswered") where.push("(t.replies = 0 OR (t.solved_post = 0 AND t.board IN (SELECT id FROM boards WHERE kind = 'qa')))");
  if (q.view === "following") where.push("t.id IN (SELECT topic FROM follows WHERE member = ? AND level != 'none')"), params.push(need(me).id);
  if (q.view === "saved") where.push("t.id IN (SELECT topic FROM saved WHERE member = ?)"), params.push(need(me).id);
  if (q.view === "mine") where.push("t.author = ?"), params.push(need(me).id);
  if (me) where.push("t.author NOT IN (SELECT muted FROM mutes WHERE member = ?)"), params.push(me.id);
  const sort = q.sort === "top" ? "top" : q.sort === "new" ? "new" : "latest";
  const key = { latest: "t.last_post_at", top: "t.likes", new: "t.created" }[sort];
  const before = Number(q.before);
  if (Number.isFinite(before) && q.before !== undefined && q.before !== "") where.push(`${key} < ?`), params.push(before);
  const pin = sort === "latest" && !(Number.isFinite(before) && q.before) ? "t.pinned DESC, " : "";
  const rows = await db.all(
    `SELECT t.id, t.board, t.author, t.title, t.excerpt, t.tags, t.poll, t.created, t.last_post_at, t.replies, t.likes, t.views, t.pinned, t.locked, t.solved_post, ${AUTHOR}
     FROM topics t JOIN members m ON m.id = t.author WHERE ${where.join(" AND ")} ORDER BY ${pin}${key} DESC, t.id DESC LIMIT ${PAGE + 1}`,
    ...params,
  );
  const page = rows.slice(0, PAGE).map(topicOut);
  if (me && page.length) {
    const reads = await db.all(`SELECT topic, post FROM reads WHERE member = ? AND topic IN (${page.map(() => "?").join(",")})`, me.id, ...page.map((t) => t.id));
    const seen = new Map(reads.map((r) => [r.topic, r.post]));
    for (const t of page) t.unread = !seen.has(t.id) || undefined;
  }
  const last = page[page.length - 1];
  return { topics: page, next: rows.length > PAGE && last ? { latest: last.last_post_at, top: last.likes, new: last.created }[sort] : null };
}

async function postsOut(db, me, rows) {
  if (!rows.length) return [];
  const ids = rows.map((p) => p.id);
  const marks = ids.map(() => "?").join(",");
  const counts = await db.all(`SELECT post, kind, COUNT(*) AS n FROM reactions WHERE post IN (${marks}) GROUP BY post, kind`, ...ids);
  const mine = me ? await db.all(`SELECT post, kind FROM reactions WHERE member = ? AND post IN (${marks})`, me.id, ...ids) : [];
  return rows.map((p) => {
    const gone = p.deleted || p.hidden;
    return {
      id: p.id, topic: p.topic, author: p.author, author_name: p.author_name, author_short: p.author_short, author_role: p.author_role, author_picture: pictureOut(p.author_picture),
      body: gone ? "" : p.body, removed: p.deleted ? "author" : p.hidden ? "mod" : undefined,
      reply_to: p.reply_to || undefined, created: p.created, edited: p.edited || undefined,
      reactions: REACTIONS.map((kind) => ({ kind, n: counts.find((c) => c.post === p.id && c.kind === kind)?.n ?? 0, mine: mine.some((r) => r.post === p.id && r.kind === kind) })).filter((r) => r.n > 0),
    };
  });
}

async function pollOut(db, me, topic) {
  if (!topic.poll) return null;
  const poll = JSON.parse(topic.poll);
  const votes = await db.all("SELECT choice, COUNT(*) AS n FROM poll_votes WHERE topic = ? GROUP BY choice", topic.id);
  const mine = me ? await db.get("SELECT choice FROM poll_votes WHERE topic = ? AND member = ?", topic.id, me.id) : null;
  return { ...poll, votes: poll.choices.map((_, i) => votes.find((v) => v.choice === i)?.n ?? 0), mine: mine?.choice ?? null };
}

/** One topic with a page of its posts (oldest first; `after` pages forward). Counts one view. */
export async function readTopic(db, me, id, q = {}) {
  const t = await db.get(`SELECT t.*, ${AUTHOR} FROM topics t JOIN members m ON m.id = t.author WHERE t.id = ?`, Number(id));
  if (!t || (t.hidden && !roleAtLeast(me, "mod"))) throw missing();
  const after = Number(q.after) || 0;
  const rows = await db.all(`SELECT p.*, ${AUTHOR} FROM posts p JOIN members m ON m.id = p.author WHERE p.topic = ? AND p.id > ? ORDER BY p.id LIMIT ${PAGE + 1}`, t.id, after);
  if (!after) await db.run("UPDATE topics SET views = views + 1 WHERE id = ?", t.id);
  const page = rows.slice(0, PAGE);
  const mine = me
    ? {
        follow: (await db.get("SELECT level FROM follows WHERE member = ? AND topic = ?", me.id, t.id))?.level ?? "replies",
        saved: !!(await db.get("SELECT 1 AS x FROM saved WHERE member = ? AND topic = ?", me.id, t.id)),
        read: (await db.get("SELECT post FROM reads WHERE member = ? AND topic = ?", me.id, t.id))?.post ?? 0,
        canPick: (t.author === me.id || roleAtLeast(me, "mod")) && (await db.get("SELECT kind FROM boards WHERE id = ?", t.board))?.kind === "qa",
        canModerate: roleAtLeast(me, "mod"),
      }
    : null;
  const answer = t.solved_post && !page.some((p) => p.id === t.solved_post) ? await db.all(`SELECT p.*, ${AUTHOR} FROM posts p JOIN members m ON m.id = p.author WHERE p.id = ?`, t.solved_post) : [];
  return {
    topic: { ...topicOut(t), poll: await pollOut(db, me, t) },
    posts: await postsOut(db, me, page),
    answer: (await postsOut(db, me, answer))[0] ?? null,
    next: rows.length > PAGE ? page[page.length - 1].id : null,
    mine,
  };
}

export async function notifications(db, me) {
  const rows = await db.all(
    "SELECT n.id, n.kind, n.topic, n.post, n.at, n.seen, t.title, m.name AS actor_name FROM notifications n JOIN topics t ON t.id = n.topic JOIN members m ON m.id = n.actor WHERE n.member = ? AND t.hidden = 0 ORDER BY n.id DESC LIMIT 50",
    need(me).id,
  );
  return { notifications: rows.map((n) => ({ ...n, seen: !!n.seen })), unseen: rows.filter((n) => !n.seen).length };
}

export async function markSeen(db, me, body = {}) {
  if (Array.isArray(body.ids)) for (const id of body.ids.slice(0, 50)) await db.run("UPDATE notifications SET seen = 1 WHERE member = ? AND id = ?", need(me).id, Number(id));
  else await db.run("UPDATE notifications SET seen = 1 WHERE member = ?", need(me).id);
  return { ok: true };
}

export async function profile(db, me, id) {
  const m = await db.get("SELECT id, short, name, role, created, posts, likes_received, CASE WHEN picture_off THEN NULL ELSE picture END AS picture FROM members WHERE id = ? OR short = ?", id, id);
  if (!m) throw missing();
  const recent = await db.all("SELECT id, title, board, created FROM topics WHERE author = ? AND hidden = 0 ORDER BY id DESC LIMIT 5", m.id);
  return { member: { ...m, picture: pictureOut(m.picture), trust: trustOf(m, Date.now()) }, recent, muted: me ? !!(await db.get("SELECT 1 AS x FROM mutes WHERE member = ? AND muted = ?", me.id, m.id)) : false };
}

// ---------------------------------------------------------------- writing

async function notify(db, member, kind, topic, post, actor, now) {
  if (member === actor) return;
  const level = (await db.get("SELECT level FROM follows WHERE member = ? AND topic = ?", member, topic))?.level;
  if (level === "none") return;
  if (await db.get("SELECT 1 AS x FROM mutes WHERE member = ? AND muted = ?", member, actor)) return;
  await db.run("INSERT INTO notifications (member, kind, topic, post, actor, at) VALUES (?, ?, ?, ?, ?, ?)", member, kind, topic, post, actor, now);
}

function cleanPoll(raw, now) {
  if (!raw) return null;
  const question = cleanText(raw.question, 120, { lines: false });
  const choices = (Array.isArray(raw.choices) ? raw.choices : []).map((c) => cleanText(c, 60, { lines: false })).filter(Boolean);
  if (!question || choices.length < 2 || choices.length > 8 || new Set(choices).size !== choices.length) throw bad("bad-poll", "A poll needs a question and two to eight different choices.");
  const days = Math.min(30, Math.max(1, Number(raw.days) || 7));
  return { question, choices, closes: now + days * 24 * 3600_000 };
}

export async function newTopic(db, me, body, now) {
  need(me);
  const board = await db.get("SELECT * FROM boards WHERE id = ?", String(body?.board ?? ""));
  if (!board) throw bad("no-board", "Pick a board for this topic.");
  if (!roleAtLeast(me, board.kind === "announce" ? "mod" : board.min_role)) throw forbidden("board-closed", "Only the makers start topics on this board.");
  const title = cleanText(body.title, 120, { lines: false });
  const text = cleanText(body.body, 20_000);
  if ([...title].length < 8) throw bad("short-title", "Give the topic a title of a few words.");
  if (!text) throw bad("empty", "Write something first.");
  const poll = cleanPoll(body.poll, now);
  await spend(db, me, "topic", now);
  const t = await db.run("INSERT INTO topics (board, author, title, excerpt, tags, poll, created, last_post_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", board.id, me.id, title, excerptOf(text), JSON.stringify(cleanTags(body.tags)), poll ? JSON.stringify(poll) : null, now, now);
  const p = await db.run("INSERT INTO posts (topic, author, body, created) VALUES (?, ?, ?, ?)", t.id, me.id, text, now);
  await db.run("UPDATE topics SET first_post = ? WHERE id = ?", p.id, t.id);
  await db.run("UPDATE members SET posts = posts + 1 WHERE id = ?", me.id);
  await db.run("INSERT OR REPLACE INTO follows (member, topic, level) VALUES (?, ?, 'all')", me.id, t.id);
  await db.run("INSERT OR REPLACE INTO reads (member, topic, post) VALUES (?, ?, ?)", me.id, t.id, p.id);
  for (const short of mentionsIn(text)) {
    const who = await db.get("SELECT id FROM members WHERE short = ?", short);
    if (who) await notify(db, who.id, "mention", t.id, p.id, me.id, now);
  }
  return { topic: t.id, post: p.id };
}

export async function reply(db, me, topicId, body, now) {
  need(me);
  const t = await db.get("SELECT * FROM topics WHERE id = ?", Number(topicId));
  if (!t || t.hidden) throw missing();
  if (t.locked && !roleAtLeast(me, "mod")) throw forbidden("locked", "This topic is closed to new replies.");
  const text = cleanText(body?.body, 20_000);
  if (!text) throw bad("empty", "Write something first.");
  let replyTo = 0;
  if (body.reply_to) {
    const parent = await db.get("SELECT id, author, topic FROM posts WHERE id = ?", Number(body.reply_to));
    if (!parent || parent.topic !== t.id) throw bad("bad-reply");
    replyTo = parent.id;
  }
  await spend(db, me, "postBurst", now);
  await spend(db, me, "post", now);
  const p = await db.run("INSERT INTO posts (topic, author, body, reply_to, created) VALUES (?, ?, ?, ?, ?)", t.id, me.id, text, replyTo, now);
  await db.run("UPDATE topics SET replies = replies + 1, last_post_at = ? WHERE id = ?", now, t.id);
  await db.run("UPDATE members SET posts = posts + 1 WHERE id = ?", me.id);
  await db.run("INSERT OR IGNORE INTO follows (member, topic, level) VALUES (?, ?, 'replies')", me.id, t.id);
  await db.run("INSERT OR REPLACE INTO reads (member, topic, post) VALUES (?, ?, ?)", me.id, t.id, p.id);

  const told = new Set([me.id]);
  const tell = async (id, kind) => {
    if (told.has(id)) return;
    told.add(id);
    await notify(db, id, kind, t.id, p.id, me.id, now);
  };
  for (const short of mentionsIn(text)) {
    const who = await db.get("SELECT id FROM members WHERE short = ?", short);
    if (who) await tell(who.id, "mention");
  }
  if (replyTo) await tell((await db.get("SELECT author FROM posts WHERE id = ?", replyTo)).author, "reply");
  await tell(t.author, "reply");
  for (const f of await db.all("SELECT member FROM follows WHERE topic = ? AND level = 'all'", t.id)) await tell(f.member, "reply");
  return { post: p.id };
}

async function ownPost(db, me, postId) {
  const p = await db.get("SELECT * FROM posts WHERE id = ?", Number(postId));
  if (!p || p.deleted) throw missing();
  if (p.author !== need(me).id && !roleAtLeast(me, "mod")) throw forbidden("not-yours");
  return p;
}

/** Edits keep the earlier words (mods can read them), and the post shows "edited". */
export async function editPost(db, me, postId, body, now) {
  const p = await ownPost(db, me, postId);
  const text = cleanText(body?.body, 20_000);
  if (!text) throw bad("empty", "Write something first.");
  if (text === p.body) return { post: p.id };
  await db.run("INSERT INTO post_edits (post, at, body) VALUES (?, ?, ?)", p.id, now, p.body);
  await db.run("UPDATE posts SET body = ?, edited = ? WHERE id = ?", text, now, p.id);
  const t = await db.get("SELECT first_post FROM topics WHERE id = ?", p.topic);
  if (t.first_post === p.id) {
    const title = body.title === undefined ? null : cleanText(body.title, 120, { lines: false });
    if (title !== null && [...title].length < 8) throw bad("short-title", "Give the topic a title of a few words.");
    await db.run("UPDATE topics SET excerpt = ?, title = COALESCE(?, title), tags = COALESCE(?, tags) WHERE id = ?", excerptOf(text), title, body.tags ? JSON.stringify(cleanTags(body.tags)) : null, p.topic);
  }
  return { post: p.id };
}

/** Removing a reply leaves a quiet "removed" line so the thread still reads; removing the first post hides the topic. */
export async function deletePost(db, me, postId, now) {
  const p = await ownPost(db, me, postId);
  await db.run("INSERT INTO post_edits (post, at, body) VALUES (?, ?, ?)", p.id, now, p.body);
  await db.run("UPDATE posts SET deleted = 1, body = '' WHERE id = ?", p.id);
  const t = await db.get("SELECT first_post, solved_post FROM topics WHERE id = ?", p.topic);
  if (t.first_post === p.id) await db.run("UPDATE topics SET hidden = 1 WHERE id = ?", p.topic);
  if (t.solved_post === p.id) await db.run("UPDATE topics SET solved_post = 0 WHERE id = ?", p.topic);
  return { ok: true };
}

export async function react(db, me, postId, body, now) {
  need(me);
  const kind = REACTIONS.includes(body?.kind) ? body.kind : null;
  if (!kind) throw bad("bad-reaction");
  const p = await db.get("SELECT id, author, topic FROM posts WHERE id = ? AND deleted = 0 AND hidden = 0", Number(postId));
  if (!p) throw missing();
  if (p.author === me.id) throw bad("own-post", "That's your own post.");
  let delta = 0;
  if (body.on === false) delta = -(await db.run("DELETE FROM reactions WHERE post = ? AND member = ? AND kind = ?", p.id, me.id, kind)).changes;
  else {
    await spend(db, me, "react", now);
    delta = (await db.run("INSERT OR IGNORE INTO reactions (post, member, kind) VALUES (?, ?, ?)", p.id, me.id, kind)).changes;
  }
  if (delta) {
    await db.run("UPDATE members SET likes_received = MAX(0, likes_received + ?) WHERE id = ?", delta, p.author);
    await db.run("UPDATE topics SET likes = MAX(0, likes + ?) WHERE id = ?", delta, p.topic);
  }
  return { ok: true };
}

/** The asker (or a mod) picks the reply that answered a question, or clears the pick. */
export async function pickAnswer(db, me, topicId, body, now) {
  need(me);
  const t = await db.get("SELECT t.*, b.kind FROM topics t JOIN boards b ON b.id = t.board WHERE t.id = ?", Number(topicId));
  if (!t || t.hidden) throw missing();
  if (t.kind !== "qa") throw bad("not-a-question", "Answers can be picked on question boards.");
  if (t.author !== me.id && !roleAtLeast(me, "mod")) throw forbidden("not-yours");
  const post = Number(body?.post) || 0;
  if (post) {
    const p = await db.get("SELECT id, author, topic FROM posts WHERE id = ? AND deleted = 0 AND hidden = 0", post);
    if (!p || p.topic !== t.id || p.id === t.first_post) throw bad("bad-answer");
    await notify(db, p.author, "picked", t.id, p.id, me.id, now);
  }
  await db.run("UPDATE topics SET solved_post = ? WHERE id = ?", post, t.id);
  return { ok: true };
}

export async function vote(db, me, topicId, body, now) {
  need(me);
  const t = await db.get("SELECT id, poll, hidden FROM topics WHERE id = ?", Number(topicId));
  if (!t || t.hidden || !t.poll) throw missing();
  const poll = JSON.parse(t.poll);
  if (poll.closes <= now) throw bad("poll-closed", "This poll has closed.");
  if (body?.choice === null) await db.run("DELETE FROM poll_votes WHERE topic = ? AND member = ?", t.id, me.id);
  else {
    const choice = Number(body?.choice);
    if (!Number.isInteger(choice) || choice < 0 || choice >= poll.choices.length) throw bad("bad-choice");
    await db.run("INSERT OR REPLACE INTO poll_votes (topic, member, choice) VALUES (?, ?, ?)", t.id, me.id, choice);
  }
  return pollOut(db, me, t);
}

export async function follow(db, me, topicId, body) {
  if (!FOLLOW_LEVELS.includes(body?.level)) throw bad("bad-level");
  await db.run("INSERT OR REPLACE INTO follows (member, topic, level) VALUES (?, ?, ?)", need(me).id, Number(topicId), body.level);
  return { level: body.level };
}

export async function save(db, me, topicId, body, now) {
  if (body?.on === false) await db.run("DELETE FROM saved WHERE member = ? AND topic = ?", need(me).id, Number(topicId));
  else await db.run("INSERT OR IGNORE INTO saved (member, topic, at) VALUES (?, ?, ?)", need(me).id, Number(topicId), now);
  return { saved: body?.on !== false };
}

export async function markRead(db, me, topicId, body) {
  await db.run("INSERT INTO reads (member, topic, post) VALUES (?, ?, ?) ON CONFLICT (member, topic) DO UPDATE SET post = MAX(post, excluded.post)", need(me).id, Number(topicId), Number(body?.post) || 0);
  await db.run("UPDATE notifications SET seen = 1 WHERE member = ? AND topic = ? AND post <= ?", me.id, Number(topicId), Number(body?.post) || 0);
  return { ok: true };
}

/** Muting hides someone's topics and notifications from you. They aren't told. */
export async function mute(db, me, body) {
  const who = await db.get("SELECT id FROM members WHERE id = ?", String(body?.member ?? ""));
  if (!who || who.id === need(me).id) throw bad("bad-member");
  if (body.on === false) await db.run("DELETE FROM mutes WHERE member = ? AND muted = ?", me.id, who.id);
  else await db.run("INSERT OR IGNORE INTO mutes (member, muted) VALUES (?, ?)", me.id, who.id);
  return { muted: body.on !== false };
}

// ---------------------------------------------------------------- reports and moderation

/** Three different people reporting a post hides it until a mod looks. */
export const AUTO_HIDE_REPORTS = 3;

export async function report(db, me, body, now) {
  need(me);
  const kind = ["post", "topic", "member"].includes(body?.kind) ? body.kind : null;
  const reason = REPORT_REASONS.includes(body?.reason) ? body.reason : null;
  if (!kind || !reason) throw bad("bad-report");
  const id = String(body.id ?? "");
  const table = { post: "posts", topic: "topics", member: "members" }[kind];
  if (!(await db.get(`SELECT 1 AS x FROM ${table} WHERE id = ?`, kind === "member" ? id : Number(id)))) throw missing();
  if (await db.get("SELECT 1 AS x FROM reports WHERE reporter = ? AND target_kind = ? AND target_id = ? AND state = 'open'", me.id, kind, id)) return { ok: true };
  await spend(db, me, "report", now);
  await db.run("INSERT INTO reports (reporter, target_kind, target_id, reason, note, at) VALUES (?, ?, ?, ?, ?, ?)", me.id, kind, id, reason, cleanText(body.note, 500), now);
  if (kind !== "member") {
    const n = (await db.get("SELECT COUNT(DISTINCT reporter) AS n FROM reports WHERE target_kind = ? AND target_id = ? AND state = 'open'", kind, id)).n;
    if (n >= AUTO_HIDE_REPORTS) await db.run(`UPDATE ${table} SET hidden = 1 WHERE id = ?`, Number(id));
  }
  return { ok: true };
}

export async function modReports(db, me) {
  needMod(me);
  return { reports: await db.all("SELECT r.*, m.name AS reporter_name FROM reports r JOIN members m ON m.id = r.reporter WHERE r.state = 'open' ORDER BY r.id LIMIT 100") };
}

/** A mod's decision on a report: keep (the report was wrong, unhide) or remove (hide for good). */
export async function modResolve(db, me, reportId, body) {
  needMod(me);
  const r = await db.get("SELECT * FROM reports WHERE id = ?", Number(reportId));
  if (!r) throw missing();
  const state = body?.remove ? "removed" : "kept";
  if (r.target_kind !== "member") await db.run(`UPDATE ${r.target_kind === "post" ? "posts" : "topics"} SET hidden = ? WHERE id = ?`, body?.remove ? 1 : 0, Number(r.target_id));
  await db.run("UPDATE reports SET state = ?, handled_by = ? WHERE target_kind = ? AND target_id = ? AND state = 'open'", state, me.id, r.target_kind, r.target_id);
  return { state };
}

export async function modTopic(db, me, topicId, body) {
  needMod(me);
  const t = await db.get("SELECT id FROM topics WHERE id = ?", Number(topicId));
  if (!t) throw missing();
  for (const flag of ["pinned", "locked", "hidden"]) if (typeof body?.[flag] === "boolean") await db.run(`UPDATE topics SET ${flag} = ? WHERE id = ?`, body[flag] ? 1 : 0, t.id);
  if (body?.board) {
    if (!(await db.get("SELECT 1 AS x FROM boards WHERE id = ?", String(body.board)))) throw bad("no-board");
    await db.run("UPDATE topics SET board = ? WHERE id = ?", String(body.board), t.id);
  }
  return { ok: true };
}

export async function modPost(db, me, postId, body) {
  needMod(me);
  if (typeof body?.hidden !== "boolean") throw bad("nothing-to-do");
  if (!(await db.run("UPDATE posts SET hidden = ? WHERE id = ?", body.hidden ? 1 : 0, Number(postId))).changes) throw missing();
  return { ok: true };
}

/** Roles and time-outs. Only a maker changes roles; nobody changes a maker from here. */
export async function modMember(db, me, memberId, body, now) {
  needMod(me);
  const m = await db.get("SELECT id, role FROM members WHERE id = ?", String(memberId));
  if (!m) throw missing();
  if (m.role === "maker" || m.id === me.id) throw forbidden("not-allowed");
  if (body?.role !== undefined) {
    if (!roleAtLeast(me, "maker") || !ROLES.includes(body.role) || body.role === "maker") throw forbidden("not-allowed");
    await db.run("UPDATE members SET role = ? WHERE id = ?", body.role, m.id);
  }
  if (typeof body?.pictureOff === "boolean") await db.run("UPDATE members SET picture_off = ? WHERE id = ?", body.pictureOff ? 1 : 0, m.id);
  if (body?.timeoutHours !== undefined) {
    if (m.role === "mod" && !roleAtLeast(me, "maker")) throw forbidden("not-allowed");
    const hours = Math.min(24 * 365, Math.max(0, Number(body.timeoutHours) || 0));
    await db.run("UPDATE members SET banned_until = ? WHERE id = ?", hours ? now + hours * 3600_000 : 0, m.id);
  }
  return { ok: true };
}

// ---------------------------------------------------------------- leaving

/**
 * Leaving the forum (house rules, "Leaving"): the person's name, picture and Lens ID are taken off
 * the forum, and their posts stay under "Former member" so answers keep helping. Their follows,
 * saved topics, reads, mutes and notifications go. Signing in again later with the same Lens ID
 * starts a new, empty member: nothing links it to the old posts. Removing the posts as well is done
 * by hand on request (Help and feedback). Chat has its own leave (/relay/leave).
 */
export async function leave(db, me, now) {
  need(me);
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const gone = "gone:" + [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  const moves = [
    "UPDATE topics SET author = ?1 WHERE author = ?2",
    "UPDATE posts SET author = ?1 WHERE author = ?2",
    "UPDATE reactions SET member = ?1 WHERE member = ?2",
    "UPDATE poll_votes SET member = ?1 WHERE member = ?2",
    "UPDATE notifications SET actor = ?1 WHERE actor = ?2",
    "UPDATE reports SET reporter = ?1 WHERE reporter = ?2",
    "UPDATE reports SET target_id = ?1 WHERE target_kind = 'member' AND target_id = ?2",
  ];
  for (const sql of moves) await db.run(sql, gone, me.id);
  for (const sql of ["DELETE FROM follows WHERE member = ?1", "DELETE FROM saved WHERE member = ?1", "DELETE FROM reads WHERE member = ?1", "DELETE FROM mutes WHERE member = ?1 OR muted = ?1", "DELETE FROM notifications WHERE member = ?1", "DELETE FROM rate WHERE member = ?1"]) await db.run(sql, me.id);
  await db.run("UPDATE members SET id = ?, short = ?, name = 'Former member', card = '', picture = NULL, picture_off = 0, role = 'member', last_seen = ? WHERE id = ?", gone, gone, now, me.id);
  return { ok: true };
}
