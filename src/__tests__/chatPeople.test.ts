// Lens Chat between people (src/chat/people): events arrive late, twice and out of order and the
// conversation still comes out the same on both PCs. Docs: docs/CHAT_PEOPLE.md.
import { describe, expect, test } from "bun:test";
import { DICE, forwardBody, nameIn, pollView, saved, savedId, schedule, slowWait, LIMITS, apply, direct, directId, due, failed, makeEvent, receiptOf, retryDelay, sweep, toMessages, typingNow, unreadOf, type Body, type ChatEvent, type Conversation } from "../chat/people/protocol";
import { SAFETY_WORDS, safetyWords } from "../chat/people/safety";

const ME = "did:key:z6MkMe";
const JUNO = "did:key:z6MkJuno";
const MORI = "did:key:z6MkMori";
const T0 = Date.parse("2026-12-09T14:00:00Z");
let n = 0;
const ev = (c: Conversation | string, from: string, body: Body, at = T0 + ++n * 1000, id = `event-${String(++n).padStart(6, "0")}`): ChatEvent => ({ v: 1, id, chat: typeof c === "string" ? c : c.id, from, at, body });
const run = (c: Conversation, events: ChatEvent[], now = T0 + 3600_000) => events.reduce((acc, e) => apply(acc, e, now), c);

describe("a direct chat", () => {
  test("both sides get the same id, and the same conversation in any arrival order", () => {
    expect(directId(ME, JUNO)).toBe(directId(JUNO, ME));
    const c = direct(ME, JUNO);
    const a = ev(c, JUNO, { t: "text", text: "Finished the pack." });
    const b = ev(c, ME, { t: "text", text: "Send it.", replyTo: a.id });
    const edit = ev(c, JUNO, { t: "edit", target: a.id, text: "Finished the Saddle pack." });
    const react = ev(c, ME, { t: "react", target: a.id, emoji: "👍", on: true });
    const orders = [[a, b, edit, react], [react, edit, b, a], [b, react, a, edit, a, react]];
    const results = orders.map((o) => run(c, o).messages);
    for (const r of results) expect(r).toEqual(results[0]);
    expect(results[0].map((m) => m.text)).toEqual(["Finished the Saddle pack.", "Send it."]);
    expect(results[0][0]).toMatchObject({ edited: edit.at, reactions: { "👍": [ME] } });
  });

  test("a repeat changes nothing; a stranger's event is dropped; a far-future time is pulled back", () => {
    const c = direct(ME, JUNO);
    const a = ev(c, JUNO, { t: "text", text: "Hi" });
    const once = apply(c, a, T0);
    expect(apply(once, a, T0)).toBe(once);
    expect(apply(once, ev(c, MORI, { t: "text", text: "Let me in" }), T0)).toBe(once);
    expect(apply(once, ev("d:other", JUNO, { t: "text", text: "Wrong chat" }), T0)).toBe(once);
    const late = apply(once, ev(c, JUNO, { t: "text", text: "From 2099" }, Date.parse("2099-01-01")), T0);
    expect(late.messages[1].at).toBe(T0 + LIMITS.skewMs);
    expect(apply(once, ev(c, JUNO, { t: "nudge" } as any), T0).messages.length).toBe(1);
  });

  test("only the sender edits or removes their message; removing leaves a quiet line", () => {
    const c = direct(ME, JUNO);
    const a = ev(c, JUNO, { t: "text", text: "Mine" });
    let s = run(c, [a, ev(c, ME, { t: "edit", target: a.id, text: "Hacked" }), ev(c, ME, { t: "delete", target: a.id })]);
    expect(s.messages[0].text).toBe("Mine");
    s = run(s, [ev(c, JUNO, { t: "react", target: a.id, emoji: "🎉", on: true }), ev(c, JUNO, { t: "delete", target: a.id })]);
    expect(s.messages[0]).toEqual({ id: a.id, from: JUNO, at: a.at, deleted: true, reactions: {} });
    expect(toMessages(s, ME)[0]).toMatchObject({ system: true, text: undefined });
    expect(run(s, [ev(c, JUNO, { t: "edit", target: a.id, text: "Back" })]).messages[0].deleted).toBe(true);
  });

  test("reactions: one per person per emoji, off removes it, text can't pose as an emoji", () => {
    const c = direct(ME, JUNO);
    const a = ev(c, JUNO, { t: "text", text: "Hi" });
    const r = (from: string, emoji: string, on = true) => ev(c, from, { t: "react", target: a.id, emoji, on });
    let s = run(c, [a, r(ME, "👍"), r(ME, "👍"), r(JUNO, "👍"), r(ME, "<b>"), r(ME, "😀")]);
    expect(s.messages[0].reactions).toEqual({ "👍": [ME, JUNO], "😀": [ME] });
    s = run(s, [r(ME, "👍", false), r(JUNO, "👍", false)]);
    expect(s.messages[0].reactions).toEqual({ "😀": [ME] });
    expect(toMessages(s, ME)[0].reactions).toEqual([{ emoji: "😀", count: 1, mine: true }]);
  });

  test("ticks: sent, delivered, read; unread and mentions count from your own read mark", () => {
    const c = direct(ME, JUNO);
    const mine = ev(c, ME, { t: "text", text: "Seen this?" });
    let s = run(c, [mine]);
    expect(receiptOf(s, s.messages[0], ME)).toBe("sent");
    s = run(s, [ev(c, JUNO, { t: "receipt", state: "delivered", upTo: mine.at })]);
    expect(receiptOf(s, s.messages[0], ME)).toBe("delivered");
    s = run(s, [ev(c, JUNO, { t: "receipt", state: "read", upTo: mine.at }), ev(c, JUNO, { t: "receipt", state: "read", upTo: 5 })]);
    expect(receiptOf(s, s.messages[0], ME)).toBe("read");
    expect(toMessages(s, ME, { sending: [mine.id] })[0].receipt).toBe("sending");
    const theirs = ev(c, JUNO, { t: "text", text: "Yes", mentions: [ME, MORI] });
    s = run(s, [theirs]);
    expect(s.messages[1].mentions).toEqual([ME]);
    expect(unreadOf(s, ME)).toEqual({ unread: 1, mentions: 1 });
    expect(unreadOf(run(s, [ev(c, ME, { t: "receipt", state: "read", upTo: theirs.at })]), ME)).toEqual({ unread: 0, mentions: 0 });
  });

  test("typing shows for a few seconds and stops when the message lands", () => {
    const c = direct(ME, JUNO);
    const typing = ev(c, JUNO, { t: "typing", on: true });
    let s = apply(c, typing, typing.at);
    expect(typingNow(s, ME, typing.at + 1000)).toEqual([JUNO]);
    expect(typingNow(s, ME, typing.at + LIMITS.typingMs + 1)).toEqual([]);
    s = apply(s, ev(c, JUNO, { t: "text", text: "Done" }, typing.at + 500), typing.at + 500);
    expect(typingNow(s, ME, typing.at + 1000)).toEqual([]);
  });

  test("disappearing messages: the timer applies to what comes after, and sweep removes what is due", () => {
    const c = direct(ME, JUNO);
    const before = ev(c, JUNO, { t: "text", text: "Stays" });
    const timer = ev(c, ME, { t: "timer", seconds: 3600 });
    const after = ev(c, JUNO, { t: "text", text: "Goes" });
    let s = run(c, [before, timer, after, ev(c, ME, { t: "timer", seconds: 17 })]);
    expect(s.timer).toBe(3600);
    expect(s.messages.map((m) => m.expiresAt)).toEqual([undefined, undefined, after.at + 3600_000]);
    s = sweep(s, after.at + 3600_001);
    expect(s.messages.map((m) => m.text)).toEqual(["Stays", "timer:3600"]);
    expect(sweep(s, after.at + 3600_002)).toBe(s);
  });

  test("files, voice messages and packs carry a sealed pointer, never the bytes; bad ones are dropped", () => {
    const c = direct(ME, JUNO);
    const file = (extra: object) => ({ kind: "voice", name: "Voice", size: 4200, mime: "audio/ogg", at: "blob:abc", key: "k", ...extra }) as any;
    const s = run(c, [
      ev(c, JUNO, { t: "file", file: file({ seconds: 19, peaks: [0.2, 3, -1] }) }),
      ev(c, JUNO, { t: "file", file: file({ kind: "pack", name: "Saddle.lenspack" }), text: "Try it" }),
      ev(c, JUNO, { t: "file", file: file({ size: LIMITS.fileBytes + 1 }) }),
      ev(c, JUNO, { t: "file", file: file({ kind: "exe" }) }),
    ]);
    expect(s.messages.length).toBe(2);
    expect(toMessages(s, ME)[0].audio).toEqual({ seconds: 19, peaks: [0.2, 1, 0] });
    expect(s.messages[1]).toMatchObject({ text: "Try it", file: { kind: "pack" } });
  });

  test("polls: one choice unless many are allowed; a new vote replaces the old", () => {
    const c = direct(ME, JUNO);
    const poll = ev(c, JUNO, { t: "poll", question: "Friday?", choices: ["Yes", "No", "Later"] });
    const s = run(c, [poll, ev(c, ME, { t: "vote", target: poll.id, choices: [0, 2] }), ev(c, JUNO, { t: "vote", target: poll.id, choices: [1] }), ev(c, JUNO, { t: "vote", target: poll.id, choices: [9] })]);
    expect(s.messages[0].poll!.votes).toEqual({ [ME]: [0] });
  });
});

describe("a group", () => {
  const start = () => {
    const c: Conversation = { ...direct(ME, JUNO), id: "g:testers", kind: "group", members: [] };
    return { c, made: ev(c, ME, { t: "group", op: "create", name: "First testers", members: [JUNO] }) };
  };

  test("the person who makes it is in charge; only admins add, remove, rename, pin and set the timer", () => {
    const { c, made } = start();
    let s = run(c, [made]);
    expect(s).toMatchObject({ name: "First testers", members: [ME, JUNO], admins: [ME] });
    const hi = ev(c, JUNO, { t: "text", text: "Hello" });
    s = run(s, [hi, ev(c, JUNO, { t: "group", op: "add", member: MORI }), ev(c, JUNO, { t: "group", op: "rename", name: "Mine now" }), ev(c, JUNO, { t: "pin", target: hi.id, on: true }), ev(c, JUNO, { t: "timer", seconds: 3600 })]);
    expect(s).toMatchObject({ name: "First testers", members: [ME, JUNO], timer: 0 });
    s = run(s, [ev(c, ME, { t: "group", op: "add", member: MORI }), ev(c, ME, { t: "pin", target: hi.id, on: true }), ev(c, ME, { t: "group", op: "admin", member: JUNO, on: true })]);
    expect(s.members).toEqual([ME, JUNO, MORI]);
    expect(s.messages.find((m) => m.id === hi.id)!.pinned).toBe(true);
    s = run(s, [ev(c, JUNO, { t: "group", op: "remove", member: MORI }), ev(c, MORI, { t: "text", text: "Still here?" })]);
    expect(s.members).toEqual([ME, JUNO]);
    expect(s.messages.some((m) => m.text === "Still here?")).toBe(false);
  });

  test("a group always has someone in charge, and an admin can remove anyone's message", () => {
    const { c, made } = start();
    let s = run(c, [made, ev(c, ME, { t: "group", op: "admin", member: ME, on: false })]);
    expect(s.admins).toEqual([ME]);
    const rude = ev(c, JUNO, { t: "text", text: "Rude" });
    s = run(s, [rude, ev(c, ME, { t: "delete", target: rude.id })]);
    expect(s.messages.find((m) => m.id === rude.id)!.deleted).toBe(true);
    s = run(s, [ev(c, ME, { t: "group", op: "leave" })]);
    expect(s).toMatchObject({ members: [JUNO], admins: [JUNO] });
    expect(receiptOf(run(s, [ev(c, JUNO, { t: "text", text: "Alone" })]), s.messages[0], JUNO)).toBe("sent");
  });

  test("a second create can't take a group over", () => {
    const { c, made } = start();
    const s = run(c, [made, ev(c, JUNO, { t: "group", op: "create", name: "Taken", members: [] })]);
    expect(s).toMatchObject({ name: "First testers", admins: [ME] });
  });
});

describe("what Messenger and Telegram people expect", () => {
  const group = () => {
    const c: Conversation = { id: "g:desk", kind: "group", members: [], admins: [], messages: [], seen: {}, delivered: {}, read: {}, typing: {}, timer: 0, waiting: [] };
    return apply(c, ev(c, ME, { t: "group", op: "create", name: "Desk club", members: [JUNO, MORI] }), T0 + 3600_000);
  };
  const NOW = T0 + 3600_000;

  test("a chat's shared look, one-press reaction and nicknames reach everyone, and say so in the chat", () => {
    let c = direct(ME, JUNO);
    c = run(c, [ev(c, JUNO, { t: "emoji", emoji: "🔥" }), ev(c, ME, { t: "nick", member: JUNO, name: "  June bug " }), ev(c, JUNO, { t: "look", look: { theme: "paper" } })]);
    expect(c).toMatchObject({ emoji: "🔥", nicks: { [JUNO]: "June bug" }, look: { theme: "paper" } });
    expect(nameIn(c, JUNO, "Juno Park")).toBe("June bug");
    expect(nameIn(c, ME, "Me")).toBe("Me");
    expect(c.messages.every((m) => m.system)).toBe(true);
    expect(apply(c, ev(c, JUNO, { t: "emoji", emoji: "ok" }), NOW)).toMatchObject({ emoji: "🔥" });
    expect(apply(c, ev(c, JUNO, { t: "look", look: { junk: "x".repeat(5000) } }), NOW).look).toEqual({ theme: "paper" });
    expect(apply(c, ev(c, ME, { t: "look", look: null }), NOW).look).toBeUndefined();
    expect(apply(c, ev(c, ME, { t: "nick", member: JUNO, name: "" }), NOW).nicks).toEqual({});
  });

  test("view once: opened by the other person, then gone for everyone; the sender can't mark it opened", () => {
    let c = direct(ME, JUNO);
    const pic = ev(c, ME, { t: "file", once: true, file: { kind: "image", name: "desk.png", size: 2000, mime: "image/png", at: "blob:1", key: "k" } });
    c = apply(c, pic, NOW);
    expect(c.messages[0]).toMatchObject({ once: true, file: { name: "desk.png" } });
    expect(apply(c, ev(c, ME, { t: "viewed", target: pic.id }), NOW).messages[0].file).toBeDefined();
    c = apply(c, ev(c, JUNO, { t: "viewed", target: pic.id }), NOW);
    expect(c.messages[0]).toMatchObject({ opened: true, file: undefined });
    expect(forwardBody(c.messages[0], "Me")).toBeNull();
    const doc = apply(c, ev(c, ME, { t: "file", once: true, file: { kind: "file", name: "a.pdf", size: 10, mime: "application/pdf", at: "blob:2", key: "k" } }), NOW);
    expect(doc.messages[doc.messages.length - 1].once).toBeUndefined();
  });

  test("silent messages, effects, spoilers, forwards, GIFs and round video notes are kept; unknown effects are dropped", () => {
    let c = direct(ME, JUNO);
    c = run(c, [
      ev(c, ME, { t: "text", text: "Happy birthday", effect: "confetti", silent: true }),
      ev(c, ME, { t: "text", text: "x", effect: "explode" as any }),
      ev(c, JUNO, { t: "file", spoiler: true, file: { kind: "gif", name: "cat.gif", size: 900, mime: "image/gif", at: "blob:3", key: "k" } }),
      ev(c, JUNO, { t: "file", file: { kind: "round", name: "note.webm", size: 900, mime: "video/webm", at: "blob:4", key: "k", seconds: 12 } }),
    ]);
    expect(c.messages[0]).toMatchObject({ effect: "confetti", silent: true });
    expect(c.messages[1].effect).toBeUndefined();
    expect(c.messages[2]).toMatchObject({ spoiler: true, file: { kind: "gif" } });
    expect(c.messages[3].file?.kind).toBe("round");
    expect(forwardBody(c.messages[0], "Rhea")).toEqual({ t: "text", text: "Happy birthday", forward: "Rhea" });
    const fwd = apply(c, ev(c, JUNO, forwardBody(c.messages[0], "Rhea")!), NOW);
    expect(fwd.messages[fwd.messages.length - 1]).toMatchObject({ forward: "Rhea", reactions: {} });
  });

  test("places, contacts, a wave and dice are messages; nonsense coordinates and loaded dice are refused", () => {
    let c = direct(ME, JUNO);
    c = run(c, [
      ev(c, ME, { t: "location", lat: 33.45, lon: -112.07, label: "Here", live: 900 }),
      ev(c, ME, { t: "location", lat: 133, lon: 0 }),
      ev(c, JUNO, { t: "contact", id: "did:key:z6MkMori", name: "Mori" }),
      ev(c, JUNO, { t: "contact", id: "https://evil.example", name: "Mori" }),
      ev(c, JUNO, { t: "wave" }),
      ev(c, ME, { t: "dice", emoji: DICE[0], value: 4 }),
      ev(c, ME, { t: "dice", emoji: "💣", value: 6 }),
      ev(c, ME, { t: "dice", emoji: DICE[0], value: 6.5 }),
    ]);
    expect(c.messages.map((m) => (m.location ? "place" : m.contact ? "contact" : m.wave ? "wave" : m.dice ? "dice" : "?"))).toEqual(["place", "contact", "wave", "dice"]);
    expect(c.messages[0].location!.liveUntil).toBe(c.messages[0].at + 900_000);
  });

  test("a quiz takes one answer each and hides the right one until you answer; anonymous polls never say who; a closed poll takes no votes", () => {
    let c = group();
    const quiz = ev(c, ME, { t: "poll", question: "Which finish is new in 0.7?", choices: ["Frost", "Liquid", "Glare"], correct: 1, many: true });
    const anon = ev(c, ME, { t: "poll", question: "Weather on the Bar?", choices: ["Yes", "No"], anonymous: true });
    c = run(c, [quiz, anon]);
    const q = () => c.messages.find((m) => m.id === quiz.id)!;
    expect(q().poll).toMatchObject({ many: false, correct: 1 });
    expect(pollView(q(), JUNO)!.correct).toBeNull();
    c = run(c, [ev(c, JUNO, { t: "vote", target: quiz.id, choices: [0] }), ev(c, JUNO, { t: "vote", target: quiz.id, choices: [1] }), ev(c, MORI, { t: "vote", target: anon.id, choices: [0] })]);
    expect(pollView(q(), JUNO)).toMatchObject({ mine: [0], correct: 1, counts: [1, 0, 0], total: 1 });
    expect(pollView(c.messages.find((m) => m.id === anon.id)!, ME)).toMatchObject({ voters: null, counts: [1, 0] });
    expect(apply(c, ev(c, JUNO, { t: "pollClose", target: anon.id }), NOW)).toBe(c);
    c = apply(c, ev(c, ME, { t: "pollClose", target: anon.id }), NOW);
    const closed = apply(c, ev(c, JUNO, { t: "vote", target: anon.id, choices: [1] }), NOW);
    expect(pollView(closed.messages.find((m) => m.id === anon.id)!, ME)!.counts).toEqual([1, 0]);
    expect(pollView(q(), MORI)!.correct).toBeNull();
  });

  test("group rules: who may post, add, pin and change things; slow mode spaces out everyone but admins", () => {
    let c = group();
    expect(apply(c, ev(c, JUNO, { t: "perm", key: "send", who: "admins" }), NOW)).toBe(c);
    c = run(c, [ev(c, ME, { t: "perm", key: "send", who: "admins" })]);
    const n = c.messages.length;
    expect(apply(c, ev(c, JUNO, { t: "text", text: "Hello?" }), NOW).messages.length).toBe(n);
    expect(apply(c, ev(c, ME, { t: "text", text: "Announcement" }), NOW).messages.length).toBe(n + 1);
    c = run(c, [ev(c, ME, { t: "perm", key: "send", who: "all" }), ev(c, ME, { t: "perm", key: "add", who: "all" }), ev(c, ME, { t: "perm", key: "pin", who: "all" }), ev(c, ME, { t: "about", text: "Desks, mostly." })]);
    expect(c.about).toBe("Desks, mostly.");
    expect(apply(c, ev(c, JUNO, { t: "about", text: "Mine now" }), NOW).about).toBe("Desks, mostly.");
    const added = apply(c, ev(c, JUNO, { t: "group", op: "add", member: "did:key:z6MkTal" }), NOW);
    expect(added.members).toContain("did:key:z6MkTal");
    c = apply(c, ev(c, ME, { t: "slow", seconds: 30 }), NOW);
    const t = T0 + 1800_000;
    const first = ev(c, JUNO, { t: "text", text: "One" }, t);
    c = apply(c, first, NOW);
    expect(slowWait(c, JUNO, t + 10_000)).toBe(20);
    expect(slowWait(c, ME, t)).toBe(0);
    const tooSoon = apply(c, ev(c, JUNO, { t: "text", text: "Two" }, t + 5000), NOW);
    expect(tooSoon.messages.some((m) => m.text === "Two")).toBe(false);
    expect(apply(c, ev(c, JUNO, { t: "text", text: "Three" }, t + 31_000), NOW).messages.some((m) => m.text === "Three")).toBe(true);
    expect(apply(c, ev(c, ME, { t: "text", text: "Admin" }, t + 1000), NOW).messages.some((m) => m.text === "Admin")).toBe(true);
    expect(apply(c, ev(c, ME, { t: "slow", seconds: 7 }), NOW).slow).toBe(30);
    expect(apply(c, ev(c, JUNO, { t: "pin", target: first.id, on: true }), NOW).messages.find((m) => m.id === first.id)!.pinned).toBe(true);
  });

  test("topics keep a big group readable: admins open, rename and close them; a message to a closed topic lands in the main chat", () => {
    let c = group();
    expect(apply(c, ev(c, JUNO, { t: "topic", op: "open", id: "themes", name: "Themes" }), NOW).topics).toBeUndefined();
    c = run(c, [ev(c, ME, { t: "topic", op: "open", id: "themes", name: "Themes" }), ev(c, ME, { t: "topic", op: "open", id: "themes", name: "Again" }), ev(c, ME, { t: "topic", op: "rename", id: "themes", name: "Looks" })]);
    expect(c.topics).toEqual([{ id: "themes", name: "Looks" }]);
    c = apply(c, ev(c, JUNO, { t: "text", text: "Paper Lantern is out", topic: "themes" }), NOW);
    expect(c.messages[c.messages.length - 1].topic).toBe("themes");
    c = apply(c, ev(c, ME, { t: "topic", op: "close", id: "themes" }), NOW);
    c = apply(c, ev(c, JUNO, { t: "text", text: "Late", topic: "themes" }), NOW);
    expect(c.messages[c.messages.length - 1].topic).toBeUndefined();
  });

  test("saved messages is a chat with yourself; a scheduled message waits for its time", () => {
    let c = saved(ME);
    expect(c.id).toBe(savedId(ME));
    c = apply(c, ev(c, ME, { t: "text", text: "Buy a second monitor arm" }), NOW);
    expect(c.messages.length).toBe(1);
    expect(receiptOf(c, c.messages[0], ME)).toBe("sent");
    expect(apply(c, ev(c, JUNO, { t: "text", text: "Hi" }), NOW)).toBe(c);
    const later = schedule(ev(c, ME, { t: "text", text: "Good morning" }), NOW + 8 * 3600_000, NOW);
    expect(later).toMatchObject({ scheduled: true, nextAt: NOW + 8 * 3600_000 });
    expect(due([later], NOW + 3600_000).send).toEqual([]);
    expect(due([later], NOW + 8 * 3600_000).send).toEqual([later]);
    expect(schedule(ev(c, ME, { t: "text", text: "Past" }), NOW - 5, NOW).nextAt).toBe(NOW);
  });
});

describe("sending", () => {
  test("retries back off to five minutes; stale typing marks are dropped, messages never are", () => {
    expect([1, 2, 3, 20].map(retryDelay)).toEqual([1000, 2000, 4000, 300_000]);
    const c = direct(ME, JUNO);
    const text = { event: makeEvent(c, ME, { t: "text", text: "Hi" }, T0), tries: 0, nextAt: T0 };
    const typing = { event: makeEvent(c, ME, { t: "typing", on: true }, T0), tries: 0, nextAt: T0 };
    expect(text.event.id).toMatch(/^[0-9a-f]{24}$/);
    expect(due([text, typing], T0).send.length).toBe(2);
    const later = due([failed(text, T0), typing], T0 + 61_000);
    expect(later.keep.map((o) => o.event.body.t)).toEqual(["text"]);
    expect(later.send.length).toBe(1);
    expect(due([failed(text, T0)], T0 + 500).send).toEqual([]);
  });
});

describe("check it's really them", () => {
  test("eight words from a fixed list of 256, the same on both PCs, different for another pair", async () => {
    expect(SAFETY_WORDS.length).toBe(256);
    expect(new Set(SAFETY_WORDS).size).toBe(256);
    for (const w of SAFETY_WORDS) expect(w).toMatch(/^[a-z]{3,8}$/);
    const a = await safetyWords(ME, JUNO);
    expect(a.length).toBe(8);
    expect(await safetyWords(JUNO, ME)).toEqual(a);
    expect(await safetyWords(ME, MORI)).not.toEqual(a);
  });
});
