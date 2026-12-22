// The Lens server (tools/lens-server): Lens ID sign-in, Lens Forum and the blind chat relay,
// run against an in-memory SQLite with the same SQL the Worker runs on D1.
// Docs: docs/LENS_SERVER.md, docs/FORUM.md, docs/CHAT_PEOPLE.md.
import { beforeEach, describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
// @ts-ignore plain JS modules shared with the Worker
import { handle } from "../../tools/lens-server/src/worker.mjs";
// @ts-ignore
import { sqlite, powSolve, powBits, LIMITS } from "../../tools/lens-server/src/core.mjs";
// @ts-ignore
import { seedBoards, AUTO_HIDE_REPORTS } from "../../tools/lens-server/src/forum.mjs";
// @ts-ignore
import { canonical, didKey, didPublic, shortId, verifyCard, base58, unbase58, b64, unb64 } from "../../tools/lens-server/src/lensid.mjs";
// @ts-ignore
import { makeIdentity } from "../../tools/lens-server/testkit.mjs";

const AUD = "https://community.test";
const DAY = 24 * 3600_000;
let db: any;
let env: any;
let now = Date.parse("2026-12-09T12:00:00Z");

async function call(method: string, path: string, body?: unknown, session?: string) {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (session) headers.authorization = `Bearer ${session}`;
  const res = await handle(new Request(AUD + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env, { db, now });
  return { status: res.status, data: (await res.json()) as any };
}

async function join_(name: string) {
  const who = await makeIdentity(name, now);
  const { data: c } = await call("POST", "/auth/challenge");
  const proof = await who.prove(c.audience, c.challenge, now);
  const { status, data } = await call("POST", "/auth/sign-in", { card: who.card, proof });
  expect(status).toBe(200);
  return { ...who, session: data.session as string, member: data.member };
}

beforeEach(async () => {
  const database = new Database(":memory:");
  database.exec(readFileSync(join(import.meta.dir, "../../tools/lens-server/schema.sql"), "utf8"));
  db = sqlite(database);
  await seedBoards(db);
  env = { SECRET: "test-secret", AUDIENCE: AUD, MAKERS: "", POW_BITS: "8,6,4" }; // small, so the tests stay quick; the real table is checked below
  now = Date.parse("2026-12-09T12:00:00Z");
});

describe("Lens ID on the server", () => {
  test("encodings round-trip and canonical JSON sorts keys", () => {
    const bytes = Uint8Array.from([0, 0, 1, 2, 250, 255, 7]);
    expect([...unbase58(base58(bytes))]).toEqual([...bytes]);
    expect([...unb64(b64(bytes))]).toEqual([...bytes]);
    expect(canonical({ b: 1, a: [true, null, { z: "é", y: 2 }] })).toBe('{"a":[true,null,{"y":2,"z":"é"}],"b":1}');
    const key = crypto.getRandomValues(new Uint8Array(32));
    expect([...didPublic(didKey(key))]).toEqual([...key]);
    expect(didPublic("did:key:zNope")).toBeNull();
  });

  test("the short ID matches the Rust core's vector shape", async () => {
    expect(await shortId("did:key:z6MkExample")).toMatch(/^lens:[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
  });

  test("a card is checked end to end; a changed name or a foreign device fails", async () => {
    const a = await makeIdentity("Rhea");
    expect((await verifyCard(a.card)).ok).toBe(true);
    const renamed = structuredClone(a.card);
    renamed.profile.name = "Not Rhea";
    expect((await verifyCard(renamed)).ok).toBe(false);
    const b = await makeIdentity("Mori");
    const mixed = structuredClone(a.card);
    mixed.devices = b.card.devices;
    expect((await verifyCard(mixed)).ok).toBe(false);
  });
});

describe("signing in", () => {
  test("a Lens ID signs in with no email or password and becomes a member", async () => {
    const rhea = await join_("Rhea");
    expect(rhea.member.name).toBe("Rhea");
    expect(rhea.member.short).toMatch(/^lens:/);
    expect(rhea.member.role).toBe("member");
    const me = await call("GET", "/auth/me", undefined, rhea.session);
    expect(me.data.member.id).toBe(rhea.id);
  });

  test("a proof for another server, an old challenge or someone else's card is refused", async () => {
    const who = await makeIdentity("Rhea", now);
    const other = await makeIdentity("Eve", now);
    const { data: c } = await call("POST", "/auth/challenge");
    expect((await call("POST", "/auth/sign-in", { card: who.card, proof: await who.prove("https://evil.test", c.challenge, now) })).status).toBe(403);
    expect((await call("POST", "/auth/sign-in", { card: other.card, proof: await who.prove(AUD, c.challenge, now) })).status).toBe(403);
    expect((await call("POST", "/auth/sign-in", { card: who.card, proof: await who.prove(AUD, "c1.made.up", now) })).status).toBe(400);
    const proof = await who.prove(AUD, c.challenge, now);
    now += 6 * 60_000;
    expect((await call("POST", "/auth/sign-in", { card: who.card, proof })).status).toBe(400);
  });

  test("the picture on a Lens ID shows on posts; anything that isn't a colour or a small bitmap is dropped; a mod can hide one", async () => {
    const signInAs = async (name: string, picture: unknown) => {
      const who = await makeIdentity(name, now, picture);
      const { data: c } = await call("POST", "/auth/challenge");
      const { data } = await call("POST", "/auth/sign-in", { card: who.card, proof: await who.prove(c.audience, c.challenge, now) });
      return { ...who, session: data.session as string, member: data.member };
    };
    const photo = { kind: "photo", data: "data:image/jpeg;base64,/9j/4AAQSkZJRg==" };
    const rhea = await signInAs("Rhea", photo);
    expect(rhea.member.picture).toEqual(photo);
    expect((await signInAs("Tint", { kind: "color", color: "#2563EB" })).member.picture).toEqual({ kind: "color", color: "#2563eb" });
    for (const bad of [{ kind: "photo", data: "data:image/svg+xml;base64,PHN2Zz4=" }, { kind: "photo", data: "https://example.com/a.png" }, { kind: "photo", data: "data:image/png;base64," + "A".repeat(40_000) }, { kind: "color", color: "red" }, "<img>"]) {
      expect((await signInAs("Bad", bad)).member.picture).toBeUndefined();
    }
    const { data: made } = await call("POST", "/forum/topics", { board: "help", title: "Faces on posts", body: "Do pictures show?" }, rhea.session);
    expect((await call("GET", `/forum/topics/${made.topic}`)).data.posts[0].author_picture).toEqual(photo);
    expect((await call("GET", "/forum/topics")).data.topics[0].author_picture).toEqual(photo);
    const maker = await makeIdentity("Campton", now);
    env.MAKERS = maker.id;
    const { data: c } = await call("POST", "/auth/challenge");
    const boss = (await call("POST", "/auth/sign-in", { card: maker.card, proof: await maker.prove(c.audience, c.challenge, now) })).data.session;
    await call("POST", `/forum/mod/members/${encodeURIComponent(rhea.id)}`, { pictureOff: true }, boss);
    expect((await call("GET", `/forum/topics/${made.topic}`)).data.posts[0].author_picture).toBeUndefined();
  });

  test("a forged or expired session is signed out", async () => {
    const rhea = await join_("Rhea");
    expect((await call("GET", "/auth/me", undefined, rhea.session + "x")).data.member).toBeNull();
    now += 31 * DAY;
    expect((await call("GET", "/auth/me", undefined, rhea.session)).data.member).toBeNull();
  });
});

describe("Lens Forum", () => {
  test("reading needs no sign-in; posting does", async () => {
    expect((await call("GET", "/forum/boards")).data.length).toBe(8);
    expect((await call("GET", "/forum/topics")).data.topics).toEqual([]);
    expect((await call("POST", "/forum/topics", { board: "help", title: "Dock hides on my second screen", body: "It does." })).status).toBe(403);
  });

  test("a question gets a reply, a reaction, a picked answer and notifications", async () => {
    const rhea = await join_("Rhea");
    const mori = await join_("Mori");
    const t = (await call("POST", "/forum/topics", { board: "help", title: "Dock hides on my second screen", body: "It stays **hidden** after a game.\n\n```\nlog line\n```", tags: ["Dock", "displays", "dock"] }, rhea.session)).data;
    now += 60_000;
    const r = (await call("POST", `/forum/topics/${t.topic}/posts`, { body: `Turn on the every-second check, @${rhea.member.short}.` }, mori.session)).data;
    await call("POST", `/forum/posts/${r.post}/react`, { kind: "helpful" }, rhea.session);
    expect((await call("POST", `/forum/posts/${r.post}/react`, { kind: "helpful" }, mori.session)).status).toBe(400);
    expect((await call("POST", `/forum/topics/${t.topic}/answer`, { post: r.post }, mori.session)).status).toBe(403);
    expect((await call("POST", `/forum/topics/${t.topic}/answer`, { post: r.post }, rhea.session)).status).toBe(200);

    const list = (await call("GET", "/forum/topics?board=help", undefined, mori.session)).data.topics;
    expect(list[0]).toMatchObject({ title: "Dock hides on my second screen", replies: 1, likes: 1, solved: true, tags: ["dock", "displays"], author_name: "Rhea" });
    expect(list[0].excerpt).toBe("It stays hidden after a game.");

    const page = (await call("GET", `/forum/topics/${t.topic}`, undefined, rhea.session)).data;
    expect(page.posts.length).toBe(2);
    expect(page.posts[1].reactions).toEqual([{ kind: "helpful", n: 1, mine: true }]);
    expect(page.mine).toMatchObject({ follow: "all", canPick: true });

    const rheaNotes = (await call("GET", "/forum/notifications", undefined, rhea.session)).data;
    expect(rheaNotes.notifications.map((n: any) => n.kind)).toEqual(["mention"]);
    const moriNotes = (await call("GET", "/forum/notifications", undefined, mori.session)).data;
    expect(moriNotes.notifications.map((n: any) => n.kind)).toEqual(["picked"]);
    await call("POST", `/forum/topics/${t.topic}/read`, { post: r.post }, rhea.session);
    expect((await call("GET", "/forum/notifications", undefined, rhea.session)).data.unseen).toBe(0);
  });

  test("sorting, views, search, saved and following", async () => {
    const a = await join_("Juno");
    const b = await join_("Tessel");
    const one = (await call("POST", "/forum/topics", { board: "desks", title: "Saddle finish and an orange accent", body: "Leather all the way." }, a.session)).data.topic;
    now += 1000;
    const two = (await call("POST", "/forum/topics", { board: "themes", title: "Bevel 95 with the right grey", body: "Matched to a screenshot." }, b.session)).data.topic;
    now += 1000;
    await call("POST", `/forum/posts/${(await call("GET", `/forum/topics/${one}`)).data.posts[0].id}/react`, { kind: "like" }, b.session);
    const ids = async (q: string, s?: string) => (await call("GET", "/forum/topics" + q, undefined, s)).data.topics.map((t: any) => t.id);
    expect(await ids("")).toEqual([two, one]);
    expect(await ids("?sort=top")).toEqual([one, two]);
    expect(await ids("?q=leather")).toEqual([one]);
    expect(await ids("?q=100%25")).toEqual([]);
    expect(await ids("?view=unanswered")).toEqual([two, one]);
    await call("POST", `/forum/topics/${two}/save`, {}, a.session);
    expect(await ids("?view=saved", a.session)).toEqual([two]);
    expect(await ids("?view=following", a.session)).toEqual([one]);
    expect((await call("GET", "/forum/topics?view=saved")).status).toBe(403);
    await call("POST", "/forum/mute", { member: b.id }, a.session);
    expect(await ids("", a.session)).toEqual([one]);
  });

  test("polls: one vote each, changeable, closed after the date", async () => {
    const a = await join_("Mori");
    const b = await join_("Okon");
    expect((await call("POST", "/forum/topics", { board: "ideas", title: "A quiet hour for the desktop", body: "Vote.", poll: { question: "Want it?", choices: ["Yes"] } }, a.session)).status).toBe(400);
    const t = (await call("POST", "/forum/topics", { board: "ideas", title: "A quiet hour for the desktop", body: "Vote.", poll: { question: "Want it?", choices: ["Yes", "No"], days: 2 } }, a.session)).data.topic;
    await call("POST", `/forum/topics/${t}/vote`, { choice: 0 }, a.session);
    await call("POST", `/forum/topics/${t}/vote`, { choice: 0 }, b.session);
    const changed = (await call("POST", `/forum/topics/${t}/vote`, { choice: 1 }, b.session)).data;
    expect(changed).toMatchObject({ votes: [1, 1], mine: 1 });
    expect((await call("POST", `/forum/topics/${t}/vote`, { choice: 5 }, b.session)).status).toBe(400);
    now += 3 * DAY;
    expect((await call("POST", `/forum/topics/${t}/vote`, { choice: 0 }, b.session)).status).toBe(400);
  });

  test("edits keep history, deletes leave a quiet line, only the author or a mod can do either", async () => {
    const a = await join_("Ansel");
    const b = await join_("Eve");
    const t = (await call("POST", "/forum/topics", { board: "plugins", title: "Weather strip for the Top Bar", body: "First try." }, a.session)).data;
    const r = (await call("POST", `/forum/topics/${t.topic}/posts`, { body: "Nice." }, b.session)).data.post;
    expect((await call("PATCH", `/forum/posts/${r}`, { body: "Hacked" }, a.session)).status).toBe(403);
    await call("PATCH", `/forum/posts/${r}`, { body: "Very nice." }, b.session);
    await call("DELETE", `/forum/posts/${r}`, undefined, b.session);
    const page = (await call("GET", `/forum/topics/${t.topic}`)).data;
    expect(page.posts[1]).toMatchObject({ body: "", removed: "author" });
    expect((await db.all("SELECT body FROM post_edits WHERE post = ? ORDER BY at, rowid", r)).map((e: any) => e.body)).toEqual(["Nice.", "Very nice."]);
    await call("DELETE", `/forum/posts/${t.post}`, undefined, a.session);
    expect((await call("GET", `/forum/topics/${t.topic}`)).status).toBe(404);
  });

  test("new people have a small daily budget; announcements are for the makers", async () => {
    const a = await join_("Newcomer");
    for (let i = 0; i < LIMITS.topic.max[0]; i++) {
      expect((await call("POST", "/forum/topics", { board: "lounge", title: `Hello there number ${i}`, body: "Hi." }, a.session)).status).toBe(200);
    }
    expect((await call("POST", "/forum/topics", { board: "lounge", title: "One more hello to all", body: "Hi." }, a.session)).status).toBe(429);
    expect((await call("POST", "/forum/topics", { board: "news", title: "Lens 9 is out today", body: "No." }, a.session)).status).toBe(403);
  });

  test("three reports hide a post until a mod decides; mods pin, lock and time people out", async () => {
    const maker = await makeIdentity("Campton", now);
    env.MAKERS = maker.id;
    const c = (await call("POST", "/auth/challenge")).data;
    const m = (await call("POST", "/auth/sign-in", { card: maker.card, proof: await maker.prove(AUD, c.challenge, now) })).data;
    expect(m.member.role).toBe("maker");
    const spammer = await join_("Spam");
    const t = (await call("POST", "/forum/topics", { board: "lounge", title: "Buy my thing right now", body: "Link." }, spammer.session)).data;
    const people = [await join_("A"), await join_("B"), await join_("C")];
    for (const p of people.slice(0, AUTO_HIDE_REPORTS)) {
      await call("POST", "/forum/report", { kind: "topic", id: t.topic, reason: "spam" }, p.session);
      await call("POST", "/forum/report", { kind: "topic", id: t.topic, reason: "spam" }, p.session);
    }
    expect((await call("GET", "/forum/topics")).data.topics.length).toBe(0);
    expect((await call("GET", "/forum/mod/reports", undefined, people[0].session)).status).toBe(403);
    const open = (await call("GET", "/forum/mod/reports", undefined, m.session)).data.reports;
    expect(open.length).toBe(3);
    await call("POST", `/forum/mod/reports/${open[0].id}`, { remove: false }, m.session);
    expect((await call("GET", "/forum/topics")).data.topics.length).toBe(1);
    expect((await call("GET", "/forum/mod/reports", undefined, m.session)).data.reports.length).toBe(0);

    await call("POST", `/forum/mod/topics/${t.topic}`, { locked: true, pinned: true }, m.session);
    expect((await call("POST", `/forum/topics/${t.topic}/posts`, { body: "Still open?" }, people[0].session)).status).toBe(403);
    expect((await call("POST", `/forum/mod/members/${encodeURIComponent(people[0].id)}`, { role: "helper" }, m.session)).status).toBe(200);
    expect((await call("POST", `/forum/mod/members/${encodeURIComponent(spammer.id)}`, { timeoutHours: 24 }, m.session)).status).toBe(200);
    expect((await call("GET", "/auth/me", undefined, spammer.session)).data.member).toBeNull();
    now += 25 * 3600_000;
    expect((await call("GET", "/auth/me", undefined, spammer.session)).data.member.id).toBe(spammer.id);
  });
});

describe("leaving the forum and bug copies", () => {
  test("leaving takes the name, picture and Lens ID off the forum and keeps the posts as Former member", async () => {
    const ann = await join_("Ann");
    const bo = await join_("Bo");
    const { data: t } = await call("POST", "/forum/topics", { board: "help", title: "The Dock flickers on wake", body: "Every morning." }, ann.session);
    const { data: r } = await call("POST", `/forum/topics/${t.topic}/posts`, { body: "Same here, every time." }, bo.session);
    await call("POST", `/forum/posts/${r.post}/react`, { kind: "same", on: true }, ann.session);
    await call("POST", `/forum/topics/${t.topic}/follow`, { level: "all" }, ann.session);
    expect((await call("POST", "/forum/leave", {}, ann.session)).status).toBe(200);
    const { data: page } = await call("GET", `/forum/topics/${t.topic}`);
    expect(page.topic.author_name).toBe("Former member");
    expect(page.posts[0].body).toBe("Every morning.");
    expect(page.posts[0].author).toStartWith("gone:");
    expect(JSON.stringify(page)).not.toContain(ann.member.id);
    expect(page.posts[1].reactions).toEqual([{ kind: "same", n: 1, mine: false }]);
    // The old session is signed out, and the old Lens ID is nowhere in the database.
    expect((await call("GET", "/auth/me", undefined, ann.session)).data.member).toBeNull();
    for (const table of ["members", "topics", "posts", "reactions", "follows", "notifications"]) expect(JSON.stringify(await db.all(`SELECT * FROM ${table}`))).not.toContain(ann.member.id);
    // Signing in again with the same Lens ID starts a new, empty member.
    const { data: c } = await call("POST", "/auth/challenge");
    const again = await call("POST", "/auth/sign-in", { card: ann.card, proof: await ann.prove(c.audience, c.challenge, now) });
    expect(again.data.member.posts).toBe(0);
    expect((await call("POST", "/forum/leave", {})).status).toBe(403);
  });

  test("a topic marked as a bug sends a copy to the bug inbox when the relay is set up, and posts either way", async () => {
    const ann = await join_("Ann");
    const sent: { url: string; key: string | null; body: any }[] = [];
    const relay = async (req: Request) => (sent.push({ url: req.url, key: req.headers.get("x-relay-key"), body: await req.json() }), new Response(JSON.stringify({ id: "LR-1" }), { status: 201 }));
    const post = (body: unknown, fetchImpl?: typeof relay) => handle(new Request(AUD + "/forum/topics", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${ann.session}` }, body: JSON.stringify(body) }), env, { db, now, fetch: fetchImpl }).then((r: Response) => r.json());
    const bug = { board: "help", title: "Dock gone after unplugging", body: "Gone until I restart Lens.", bug: { version: "0.7.2 beta", windows: "Windows 11" } };
    expect((await post(bug, relay)).copied).toBe(false); // no relay set up: nothing sent
    expect(sent).toHaveLength(0);
    env = { ...env, RELAY_URL: "https://relay.test/", FORUM_KEY: "k", FORUM_SITE: "https://lensdesktop.com/forum.html" };
    const made = await post(bug, relay);
    expect(made.copied).toBe(true);
    expect(sent[0].url).toBe("https://relay.test/v1/report");
    expect(sent[0].key).toBe("k");
    expect(sent[0].body).toEqual({ label: "bug", title: "Dock gone after unplugging", text: "Windows: Windows 11\n\nGone until I restart Lens.", version: "0.7.2 beta", source: "forum", topic: `https://lensdesktop.com/forum.html#/t/${made.topic}`, member: ann.member.short.replace(/[^A-Za-z0-9-]/g, ""), contact: "" });
    // A relay that is down never costs the post.
    const down = await post({ ...bug, title: "Another one that is long enough" }, async () => { throw new Error("down"); });
    expect(down.copied).toBe(false);
    expect(down.topic).toBeGreaterThan(made.topic);
    // Without `bug`, nothing is sent.
    await post({ board: "help", title: "Just a question here", body: "How do I?" }, relay);
    expect(sent).toHaveLength(1);
  });
});

describe("Lens Relay (chat between people)", () => {
  const blob = (text: string) => b64(new TextEncoder().encode(text));

  test("a stranger's first message is a request that needs proof of work; accepting opens the door", async () => {
    const rhea = await join_("Rhea");
    const juno = await join_("Juno");
    const first = (await call("POST", "/relay/send", { envelopes: [{ to: juno.id, blob: blob("sealed hello") }] }, rhea.session)).data.results[0];
    expect(first).toMatchObject({ ok: false, error: "pow-needed", bits: 8 });
    expect([powBits(0), powBits(1), powBits(2), powBits(0, { POW_BITS: "nonsense" })]).toEqual([18, 14, 10, 18]);
    const pow = await powSolve(rhea.id, juno.id, first.bits, now);
    const sent = (await call("POST", "/relay/send", { envelopes: [{ to: juno.id, blob: blob("sealed hello"), pow }] }, rhea.session)).data.results[0];
    expect(sent).toMatchObject({ ok: true, kind: "request" });
    const again = (await call("POST", "/relay/send", { envelopes: [{ to: juno.id, blob: blob("second"), pow }] }, rhea.session)).data.results[0];
    expect(again).toMatchObject({ ok: false, error: "request-waiting" });

    const mail = (await call("GET", "/relay/mail", undefined, juno.session)).data.envelopes;
    expect(mail).toMatchObject([{ from: rhea.id, kind: "request", blob: blob("sealed hello") }]);
    await call("POST", "/relay/contacts", { peer: rhea.id, state: "accepted" }, juno.session);
    await call("POST", "/relay/ack", { upTo: mail[0].id }, juno.session);
    const next = (await call("POST", "/relay/send", { envelopes: [{ to: juno.id, blob: blob("second") }] }, rhea.session)).data.results[0];
    expect(next).toMatchObject({ ok: true, kind: "msg" });
    // Juno can answer with no request: Rhea wrote first, so Rhea accepts replies.
    const back = (await call("POST", "/relay/send", { envelopes: [{ to: rhea.id, blob: blob("hi") }] }, juno.session)).data.results[0];
    expect(back).toMatchObject({ ok: true, kind: "msg" });
    expect((await call("GET", "/relay/mail", undefined, juno.session)).data.envelopes.map((e: any) => e.blob)).toEqual([blob("second")]);
  }, 30_000);

  test("a block drops what was sent, and the blocked person can't tell", async () => {
    const rhea = await join_("Rhea");
    const eve = await join_("Eve");
    const pow = await powSolve(eve.id, rhea.id, powBits(0, env), now);
    await call("POST", "/relay/send", { envelopes: [{ to: rhea.id, blob: blob("hey"), pow }] }, eve.session);
    await call("POST", "/relay/contacts", { peer: eve.id, state: "blocked" }, rhea.session);
    expect((await call("GET", "/relay/mail", undefined, rhea.session)).data.envelopes).toEqual([]);
    const after = (await call("POST", "/relay/send", { envelopes: [{ to: rhea.id, blob: blob("hey again") }] }, eve.session)).data.results[0];
    expect(after).toEqual({ to: rhea.id, ok: true, kind: "msg" });
    expect((await call("GET", "/relay/mail", undefined, rhea.session)).data.envelopes).toEqual([]);
    expect((await call("POST", `/relay/keys/${encodeURIComponent(rhea.id)}`, undefined, eve.session)).status).toBe(404);
  }, 30_000);

  test("key packages are handed out once each, and the last one is kept", async () => {
    const rhea = await join_("Rhea");
    const juno = await join_("Juno");
    expect((await call("PUT", "/relay/keys", { device: "did:key:zOther", packages: [blob("k")] }, rhea.session)).status).toBe(400);
    expect((await call("PUT", "/relay/keys", { device: rhea.device, packages: [blob("k1"), blob("k2")] }, rhea.session)).data.waiting).toBe(2);
    const take = async () => (await call("POST", `/relay/keys/${encodeURIComponent(rhea.id)}`, undefined, juno.session)).data;
    const one = await take();
    expect(one.card.id).toBe(rhea.id);
    expect(one.packages).toEqual([{ device: rhea.device, blob: blob("k1"), last: false }]);
    expect((await take()).packages).toEqual([{ device: rhea.device, blob: blob("k2"), last: true }]);
    expect((await take()).packages[0].blob).toBe(blob("k2"));
  });

  test("the relay refuses anything that isn't an opaque blob, forgets old mail and everything on leaving", async () => {
    const rhea = await join_("Rhea");
    const juno = await join_("Juno");
    const pow = await powSolve(rhea.id, juno.id, powBits(0, env), now);
    const bad = (await call("POST", "/relay/send", { envelopes: [{ to: juno.id, blob: "plain text!", pow }] }, rhea.session)).data.results[0];
    expect(bad).toMatchObject({ ok: false, error: "bad-blob" });
    await call("POST", "/relay/send", { envelopes: [{ to: juno.id, blob: blob("x"), pow }] }, rhea.session);
    now += 31 * DAY;
    const junoAgain = await call("POST", "/auth/challenge");
    const session = (await call("POST", "/auth/sign-in", { card: juno.card, proof: await juno.prove(AUD, junoAgain.data.challenge, now) })).data.session;
    expect((await call("GET", "/relay/mail", undefined, session)).data.envelopes).toEqual([]);
    await call("POST", "/relay/leave", undefined, session);
    expect((await db.get("SELECT COUNT(*) AS n FROM contacts")).n).toBe(0);
  }, 30_000);
});
