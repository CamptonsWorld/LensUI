-- The Lens server's tables (Cloudflare D1, which is SQLite). Reference: docs/LENS_SERVER.md §6.
-- Apply with: wrangler d1 execute lens-server --file=schema.sql
-- Every statement is "IF NOT EXISTS", so applying it twice is safe.

CREATE TABLE IF NOT EXISTS members (
  id TEXT PRIMARY KEY,              -- the Lens ID (did:key:z6Mk…)
  short TEXT NOT NULL,              -- lens:XXXX-XXXX
  name TEXT NOT NULL,
  card TEXT NOT NULL,               -- the signed ID card, as sent at sign-in
  role TEXT NOT NULL DEFAULT 'member',  -- member | helper | mod | maker
  created INTEGER NOT NULL,
  last_seen INTEGER NOT NULL,
  banned_until INTEGER NOT NULL DEFAULT 0,
  posts INTEGER NOT NULL DEFAULT 0,
  likes_received INTEGER NOT NULL DEFAULT 0,
  picture TEXT,                     -- {"kind":"color"|"photo",…} from the card, or NULL
  picture_off INTEGER NOT NULL DEFAULT 0  -- a moderator hid this member's picture
);

CREATE TABLE IF NOT EXISTS boards (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  about TEXT NOT NULL DEFAULT '',
  position INTEGER NOT NULL DEFAULT 0,
  kind TEXT NOT NULL DEFAULT 'open',    -- open | qa (answers can be picked) | announce (makers start topics)
  min_role TEXT NOT NULL DEFAULT 'member'
);

CREATE TABLE IF NOT EXISTS topics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  board TEXT NOT NULL,
  author TEXT NOT NULL,
  title TEXT NOT NULL,
  excerpt TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '[]',
  poll TEXT,                            -- {question, choices[], closes} or NULL
  created INTEGER NOT NULL,
  last_post_at INTEGER NOT NULL,
  first_post INTEGER NOT NULL DEFAULT 0,
  replies INTEGER NOT NULL DEFAULT 0,
  likes INTEGER NOT NULL DEFAULT 0,
  views INTEGER NOT NULL DEFAULT 0,
  pinned INTEGER NOT NULL DEFAULT 0,
  locked INTEGER NOT NULL DEFAULT 0,
  hidden INTEGER NOT NULL DEFAULT 0,
  solved_post INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS topics_board_last ON topics (board, last_post_at DESC);
CREATE INDEX IF NOT EXISTS topics_last ON topics (last_post_at DESC);

CREATE TABLE IF NOT EXISTS posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  topic INTEGER NOT NULL,
  author TEXT NOT NULL,
  body TEXT NOT NULL,
  reply_to INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL,
  edited INTEGER NOT NULL DEFAULT 0,
  hidden INTEGER NOT NULL DEFAULT 0,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS posts_topic ON posts (topic, id);

CREATE TABLE IF NOT EXISTS post_edits (post INTEGER NOT NULL, at INTEGER NOT NULL, body TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS reactions (post INTEGER NOT NULL, member TEXT NOT NULL, kind TEXT NOT NULL, PRIMARY KEY (post, member, kind));
CREATE TABLE IF NOT EXISTS poll_votes (topic INTEGER NOT NULL, member TEXT NOT NULL, choice INTEGER NOT NULL, PRIMARY KEY (topic, member));
CREATE TABLE IF NOT EXISTS follows (member TEXT NOT NULL, topic INTEGER NOT NULL, level TEXT NOT NULL, PRIMARY KEY (member, topic));
CREATE TABLE IF NOT EXISTS saved (member TEXT NOT NULL, topic INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (member, topic));
CREATE TABLE IF NOT EXISTS reads (member TEXT NOT NULL, topic INTEGER NOT NULL, post INTEGER NOT NULL, PRIMARY KEY (member, topic));
CREATE TABLE IF NOT EXISTS mutes (member TEXT NOT NULL, muted TEXT NOT NULL, PRIMARY KEY (member, muted));

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member TEXT NOT NULL,
  kind TEXT NOT NULL,                   -- reply | mention | answer | picked
  topic INTEGER NOT NULL,
  post INTEGER NOT NULL,
  actor TEXT NOT NULL,
  at INTEGER NOT NULL,
  seen INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS notifications_member ON notifications (member, id DESC);

CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reporter TEXT NOT NULL,
  target_kind TEXT NOT NULL,            -- post | topic | member
  target_id TEXT NOT NULL,
  reason TEXT NOT NULL,                 -- spam | abuse | illegal | off-topic | other
  note TEXT NOT NULL DEFAULT '',
  at INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'open',   -- open | kept | removed
  handled_by TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS rate (member TEXT NOT NULL, bucket TEXT NOT NULL, win INTEGER NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (member, bucket, win));

-- The relay: a blind mailbox. `blob` is ciphertext the server can't read.
CREATE TABLE IF NOT EXISTS key_packages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member TEXT NOT NULL,
  device TEXT NOT NULL,
  blob TEXT NOT NULL,
  created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS key_packages_member ON key_packages (member, device);

CREATE TABLE IF NOT EXISTS contacts (owner TEXT NOT NULL, peer TEXT NOT NULL, state TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (owner, peer));

CREATE TABLE IF NOT EXISTS mailbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  to_member TEXT NOT NULL,
  from_member TEXT NOT NULL,
  kind TEXT NOT NULL,                   -- msg | request
  blob TEXT NOT NULL,
  created INTEGER NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS mailbox_to ON mailbox (to_member, id);
