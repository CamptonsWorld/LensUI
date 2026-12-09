// Lens Forum in the app (src/forum): the safe markup, the shared rules, and the client run
// against the real server code. Docs: docs/FORUM.md.
import { describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { inline, parse, plain, quoteOf, safeHref } from "../forum/markup";
import { ago, draftKey, forumApi, keepDraft, nest, pollShares, short, timeline, topicProblem, withReaction, MAX_DRAFTS, type Post } from "../forum/model";
import { LensServer, ServerError } from "../forum/server";
// @ts-ignore plain JS modules shared with the Worker
import { handle } from "../../tools/lens-server/src/worker.mjs";
// @ts-ignore
import { sqlite } from "../../tools/lens-server/src/core.mjs";
// @ts-ignore
import { seedBoards } from "../../tools/lens-server/src/forum.mjs";
// @ts-ignore
import { makeIdentity } from "../../tools/lens-server/testkit.mjs";

describe("forum markup", () => {
  test("the familiar marks become a tree", () => {
    expect(inline("**Bold** and *it* and ~~gone~~ and `code *x*`")).toEqual([
      { t: "bold", children: [{ t: "text", text: "Bold" }] }, { t: "text", text: " and " },
      { t: "italic", children: [{ t: "text", text: "it" }] }, { t: "text", text: " and " },
      { t: "strike", children: [{ t: "text", text: "gone" }] }, { t: "text", text: " and " },
      { t: "code", text: "code *x*" },
    ]);
    const blocks = parse("# Title\n\nFirst line\nsecond line\n\n> **Rhea wrote**\n> until I alt-tab\n\n1. One\n2. Two\n\n- a\n- b\n\n```sh\nlens-ui.exe --diagnose\n```\n\n---");
    expect(blocks.map((b) => b.t)).toEqual(["h", "p", "quote", "list", "list", "pre", "rule"]);
    expect(blocks[3]).toMatchObject({ ordered: true, items: [[{ t: "text", text: "One" }], [{ t: "text", text: "Two" }]] });
    expect(blocks[5]).toEqual({ t: "pre", text: "lens-ui.exe --diagnose", lang: "sh" });
    expect(plain(blocks)).toBe("Title First line second line One Two a b");
  });

  test("links go to the web or into Lens and nowhere else; mentions are Lens IDs", () => {
    expect(safeHref("https://lensdesktop.com/a?b=1")).toBe("https://lensdesktop.com/a?b=1");
    expect(safeHref("lens://id?card=abc")).toBe("lens://id?card=abc");
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "file:///c:/x", "//evil", " JAVASCRIPT:x", "https://a b"]) expect(safeHref(bad)).toBeNull();
    expect(inline("[x](javascript:alert(1))")).toEqual([{ t: "text", text: "[x](javascript:alert(1))" }]);
    expect(inline("See https://lensdesktop.com/help. Thanks @lens:7K2M-9QXD!")).toEqual([
      { t: "text", text: "See " }, { t: "link", href: "https://lensdesktop.com/help", children: [{ t: "text", text: "https://lensdesktop.com/help" }] },
      { t: "text", text: ". Thanks " }, { t: "mention", short: "lens:7K2M-9QXD" }, { t: "text", text: "!" },
    ]);
    expect(inline("mail@lens:7K2M-9QXD snake_case_name 2*3*4")).toEqual([{ t: "text", text: "mail@lens:7K2M-9QXD snake_case_name 2*3*4" }]);
  });

  test("HTML is only ever text, deep nesting stops, and quoting someone escapes their name", () => {
    const blocks = parse('<img src=x onerror=alert(1)><script>x</script>');
    expect(blocks).toEqual([{ t: "p", children: [{ t: "text", text: '<img src=x onerror=alert(1)><script>x</script>' }] }]);
    expect(() => parse(">".repeat(500) + " deep\n" + "**".repeat(400))).not.toThrow();
    expect(() => inline("*a ".repeat(3000))).not.toThrow();
    expect(quoteOf("Rh*ea", "one\ntwo")).toBe("> **Rhea wrote**\n> one\n> two\n\n");
  });
});

describe("forum rules", () => {
  const post = (id: number, reply_to?: number): Post => ({ id, topic: 1, author: "a", author_name: "A", author_short: "lens:AAAA-AAAA", author_role: "member", body: "", reply_to, created: id, reactions: [] });

  test("replies nest one level, in order", () => {
    const tree = nest([post(1), post(2), post(3, 2), post(4, 3), post(5), post(6, 99)]);
    expect(tree.map((n) => [n.post.id, n.replies.map((r) => r.id)])).toEqual([[1, []], [2, [3, 4]], [5, []], [6, []]]);
  });

  test("timeline, times and counts", () => {
    expect(timeline([10, 11, 12], 11, 6)).toEqual({ label: "2 of 6", at: 0.2 });
    expect(timeline([10], 10, 1)).toEqual({ label: "1 of 1", at: 0 });
    const now = new Date(2026, 11, 9, 14, 0).getTime();
    expect([20_000, 18 * 60_000, 5 * 3600_000, 30 * 3600_000].map((d) => ago(now - d, now))).toEqual(["Just now", "18 min ago", "5 h ago", "Yesterday"]);
    expect(ago(new Date(2026, 11, 3).getTime(), now)).toBe("Dec 3");
    expect(ago(new Date(2025, 4, 3).getTime(), now)).toBe("May 3, 2025");
    expect([999, 1240, 18_500, 2_300_000].map(short)).toEqual(["999", "1.2k", "18k", "2.3m"]);
    expect(pollShares({ question: "q", choices: ["Yes", "No"], closes: 0, votes: [3, 1], mine: 1 })).toEqual([{ choice: "Yes", votes: 3, percent: 75, mine: false }, { choice: "No", votes: 1, percent: 25, mine: true }]);
  });

  test("a reaction shows at once; drafts are kept, newest thirty, empty ones dropped", () => {
    let p = withReaction(post(1), "helpful", true);
    expect(p.reactions).toEqual([{ kind: "helpful", n: 1, mine: true }]);
    expect(withReaction(p, "helpful", true)).toBe(p);
    expect(withReaction(p, "helpful", false).reactions).toEqual([]);
    let drafts = keepDraft({}, draftKey(4, 9), { body: "Half a thought" }, 1);
    expect(Object.keys(drafts)).toEqual(["t4:r9"]);
    expect(keepDraft(drafts, "t4:r9", { body: "  " }, 2)).toEqual({});
    for (let i = 0; i < MAX_DRAFTS + 3; i++) drafts = keepDraft(drafts, `t${100 + i}`, { body: "x" }, 10 + i);
    expect(Object.keys(drafts).length).toBe(MAX_DRAFTS);
    expect(drafts["t4:r9"]).toBeUndefined();
    expect(topicProblem({ title: "Short", body: "x", board: "help" })).toBe("Give the topic a title of a few words.");
    expect(topicProblem({ title: "Long enough title", body: "x", board: "help" })).toBeNull();
  });
});

describe("the app talking to the real server", () => {
  async function setup() {
    const database = new Database(":memory:");
    database.exec(readFileSync(join(import.meta.dir, "../../tools/lens-server/schema.sql"), "utf8"));
    const db = sqlite(database);
    await seedBoards(db);
    const env = { SECRET: "s", AUDIENCE: "https://community.test" };
    const who = await makeIdentity("Rhea");
    let signIns = 0;
    const server = new LensServer({
      base: "https://community.test",
      fetch: (request) => handle(request, env, { db }),
      signer: { card: async () => who.card, prove: async (aud, challenge) => (signIns++, who.prove(aud, challenge)) },
    });
    return { server, api: forumApi(server), count: () => signIns, who, env, db };
  }

  test("reading is signed out; the first write signs in once; the flow works end to end", async () => {
    const { server, api, count } = await setup();
    expect((await api.boards()).length).toBe(8);
    expect(count()).toBe(0);
    const [a, b] = await Promise.all([
      api.newTopic({ board: "help", title: "Dock hides on my second screen", body: "After a game.", poll: { question: "You too?", choices: ["Yes", "No"] } }),
      api.newTopic({ board: "desks", title: "Saddle finish and orange", body: "Leather." }),
    ]);
    expect(count()).toBe(1);
    expect(server.signedIn).toBe(true);
    await api.reply(a.topic, "More detail.");
    expect((await api.vote(a.topic, 0)).votes).toEqual([1, 0]);
    await api.save(b.topic, true);
    expect((await api.topics({ view: "saved" })).topics.map((t) => t.id)).toEqual([b.topic]);
    const page = await api.topic(a.topic);
    expect(page.mine).toMatchObject({ follow: "all", canPick: true });
    expect(nest(page.posts).length).toBe(2);
    expect((await api.notices()).unseen).toBe(0);
  });

  test("a refused session signs in again; a server naming another address is refused; offline says so", async () => {
    const { server, api, count, env, db } = await setup();
    await api.newTopic({ board: "lounge", title: "Hello to everyone here", body: "Hi." });
    env.SECRET = "rotated";
    await api.newTopic({ board: "lounge", title: "Hello again to everyone", body: "Hi." });
    expect(count()).toBe(2);
    const who = await makeIdentity("Eve");
    const lying = new LensServer({ base: "https://elsewhere.test", fetch: (r) => handle(new Request(r.url.replace("elsewhere", "community"), r), env, { db }), signer: { card: async () => who.card, prove: who.prove } });
    await expect(lying.signIn()).rejects.toMatchObject({ code: "wrong-server" });
    const offline = new LensServer({ base: "https://community.test", fetch: async () => { throw new Error("down"); } });
    await expect(forumApi(offline).boards()).rejects.toBeInstanceOf(ServerError);
    await expect(forumApi(offline).reply(1, "x")).rejects.toMatchObject({ code: "no-lens-id" });
    server.signOut();
    expect(server.signedIn).toBe(false);
  });
});
