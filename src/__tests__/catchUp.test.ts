// "What did I miss" and "what's my day like" (docs/plans/what-did-i-miss.md): what is said, and that search,
// voice and Lens Buddy take the same sentences for it.
import { describe, expect, mock, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { CalEvent } from "../deskwidgets/model";

mock.module("@tauri-apps/api/core", () => ({ invoke: async () => null, convertFileSrc: (p: string) => p, transformCallback: () => 0 }));
mock.module("@tauri-apps/api/event", () => ({ listen: async () => () => {}, emit: async () => {} }));

const { dayLine, lengthOf, missedLine } = await import("../utils/catchUp");
const { routeQuery, worthReading, isCommand } = await import("../ai/intent");
const { tellAsked } = await import("../buddy/talk/tell");
const { readingMs } = await import("../surfaces/NotificationOverlaySurface");

const MIN = 60_000;
const now = new Date(2026, 11, 24, 15, 0).getTime();
const note = (minutes: number, title: string, body = "", appName = "Slack", category = "windows") => ({ id: `${title}${minutes}`, title, body, appName, category, tsMs: now - minutes * MIN });
const back = { from: now - 26 * MIN, to: now - 1 * MIN };

describe("what did I miss", () => {
  const facts = { now, away: null, notices: [], others: true };
  test("yours in their own words and in order, others counted, and the newest read", () => {
    const notices = [
      note(3, "Dana", "Are you coming?"), note(4, "Dana", "Hello"), note(9, "Lee", "Lunch"), note(12, "Invoice", "", "Outlook"),
      note(5, "Tea", "Time's up · 4 min", "Lens Timer", "timer"), note(20, "Blender has closed", "", "Lens Timer", "told"),
      note(40, "Old", "from before"), note(8, "Water the plants", "Reminder for 2:52 PM", "Lens Calendar", "calendar"),
    ];
    expect(missedLine({ ...facts, away: back, notices })).toBe(
      "You were away for 25 minutes. Blender has closed. A reminder: Water the plants. Tea: time's up. 4 notifications: 3 from Slack and 1 from Outlook. The newest, from Slack: Dana, Are you coming?",
    );
  });
  test("one is only read, and nothing is said to be nothing", () => {
    expect(missedLine({ ...facts, away: back, notices: [note(2, "Dana", "Hi.")] })).toBe("You were away for 25 minutes. One notification, from Slack: Dana, Hi.");
    expect(missedLine({ ...facts, away: back })).toBe("You were away for 25 minutes, and nothing came in.");
    expect(missedLine(facts)).toBe("Nothing new in the last 24 hours.");
    expect(missedLine({ ...facts, notices: [note(1, "Wake up", "Alarm · 07:00", "Lens Timer", "alarm")] })).toBe("Wake up: the alarm rang.");
  });
  test("back for over an hour, it is about the last day, and never about anything twice or from tomorrow", () => {
    const long = { from: now - 300 * MIN, to: now - 90 * MIN }, twice = note(400, "Dana", "Hi");
    expect(missedLine({ ...facts, away: long, notices: [twice, twice, note(60 * 30, "Older"), note(-5, "Later")] })).toBe("One notification, from Slack: Dana, Hi.");
  });
  test("many of yours and many apps stay a short answer", () => {
    const mine = Array.from({ length: 6 }, (_, i) => note(10 + i, `App ${i} has closed`, "", "Lens Timer", "told"));
    const line = missedLine({ ...facts, notices: [...mine, ...["A", "B", "C", "D", "E", "F"].map((app, i) => note(i + 1, "x", "", app))] });
    expect(line).toBe("App 2 has closed. App 1 has closed. App 0 has closed. 3 more of yours before that. 6 notifications: 1 from A, 1 from B, 1 from C, 1 from D and 2 from others. The newest, from A: x.");
  });
  test("what came again is said once, with how often", () => {
    const again = (minutes: number, title: string, category = "told") => note(minutes, title, "", "Lens Timer", category);
    const notices = [again(2, "Stretch"), again(3, "Notepad has closed"), again(4, "Notepad has closed"), again(62, "Stretch"), again(122, "Stretch"), again(130, "Tea", "timer")];
    expect(missedLine({ ...facts, notices })).toBe("Tea: time's up. Notepad has closed, twice. Stretch, 3 times.");
  });
  test("it says what it can't see, and where to change that", () => {
    expect(missedLine({ ...facts, others: false })).toBe("Nothing new in the last 24 hours. Lens can't see other apps' notifications yet. Open the bell in the Top Bar and choose Request access.");
  });
  test("a long time is told in hours", () => {
    expect([40_000, 61 * MIN, 65 * MIN, 8.4 * 60 * MIN].map(lengthOf)).toEqual(["40 seconds", "1 hour 1 minute", "1 hour 5 minutes", "8 hours"]);
  });
});

describe("what's my day like", () => {
  const at = new Date(2026, 11, 24, 14, 0);
  const e = (title: string, time: string, dateKey = "2026-12-24", done = false): CalEvent => ({ id: title, title, time, dateKey, done });
  const alarm = (hour: number, label = "Alarm", weekdays = 0, day = 24) => ({ kind: "alarm" as const, label, hour, minute: 0, weekdays, endsAtMs: new Date(2026, 11, day, hour).getTime() });
  const facts = { now: at, day: "today" as const, events: [], alarms: [], waits: [], weather: "" };
  const plain = (s: string) => s.replace(/\u202f/g, " ");

  test("the day, the weather, what is still to come, the alarms and what Lens does", () => {
    const events = [e("Call Ana", "15:30"), e("Dentist", "09:00"), e("Buy milk", ""), e("Paid", "", "2026-12-24", true), e("Trip", "10:00", "2026-12-25")];
    const waits = [{ then: "turn on dark mode", often: "", at: new Date(2026, 11, 24, 20).getTime() }, { then: "", often: "every hour", at: at.getTime() + MIN }, { then: "pause what's playing", often: "", at: null }];
    expect(plain(dayLine({ ...facts, events, alarms: [alarm(17, "take my pills"), alarm(7, "Alarm", 0b1111111, 25)], waits, weather: "It's 8° and raining in Bergen." }))).toBe(
      "It's Thursday, December 24. It's 8° and raining in Bergen. On your calendar: Call Ana at 3:30 PM and Buy milk. An alarm at 5:00 PM: take my pills. At 8:00 PM Lens will turn on dark mode.",
    );
  });
  test("a day with nothing on it says so, and a day that is done says that nothing more comes", () => {
    expect(dayLine(facts)).toBe("It's Thursday, December 24. Nothing on your Lens calendar, and no alarms.");
    expect(dayLine({ ...facts, events: [e("Dentist", "09:00")] })).toBe("It's Thursday, December 24. Nothing more on your Lens calendar, and no alarms.");
  });
  test("tomorrow has its own events and the alarms that ring on several days, and no weather", () => {
    const events = [e("Trip", "10:00", "2026-12-25"), e("Call Ana", "15:30")];
    // The one for weekdays rings today at 16:00 first. It rings on Friday as well.
    const alarms = [alarm(16, "Stand-up", 0b0011111), alarm(8, "Alarm", 0, 25), alarm(9, "Weekend", 0b1100000, 26), { ...alarm(6), endsAtMs: null }];
    expect(plain(dayLine({ ...facts, day: "tomorrow", events, alarms, weather: "It's 8°." }))).toBe("Tomorrow is Friday, December 25. On your calendar: Trip at 10:00 AM. 2 alarms: 8:00 AM and Stand-up at 4:00 PM.");
    expect(dayLine({ ...facts, day: "tomorrow" })).toBe("Tomorrow is Friday, December 25. Nothing on your Lens calendar, and no alarms.");
  });
  test("a full day is cut short", () => {
    const events = Array.from({ length: 8 }, (_, i) => e(`Meeting ${i}`, ""));
    expect(dayLine({ ...facts, events })).toContain("On your calendar: Meeting 0, Meeting 1, Meeting 2, Meeting 3, Meeting 4 and 3 more.");
  });
});

describe("the sentences for it", () => {
  // The rows Lens Core is tested with (src-tauri/src/ai/day.rs).
  const rust = readFileSync(join(import.meta.dir, "../../src-tauri/src/ai/day.rs"), "utf8");
  const rows = [...rust.matchAll(/\("(missed|today|tomorrow)", &\[([^\]]+)\]/g)].map(([, what, says]) => [what, [...says.matchAll(/"([^"]+)"/g)].map((m) => m[1])] as const);
  test("Lens search asks Lens Core about them, and Buddy knows them itself", () => {
    expect(rows.map(([what]) => what)).toEqual(["missed", "today", "tomorrow"]);
    for (const [what, says] of rows) {
      for (const q of says) {
        expect(worthReading(routeQuery(q), q), q).toBe(true);
        expect(isCommand(routeQuery(q), q, { action: "catch_up", args: { what }, confidence: 0.95, summary: "" }), q).toBe(true);
        expect<string | null>(tellAsked(q), q).toBe(what);
      }
    }
  });
  test("what only looks like it is still a question for the AI", () => {
    for (const q of ["what did I miss in the meeting", "what's on tv tomorrow", "how was my day", "plan my day"]) expect(tellAsked(q), q).toBeNull();
    expect(tellAsked("what day is it")).toBe("date");
    expect(tellAsked("any new notifications")).toBe("notices");
  });
});

test("an answer from search stays as long as it takes to read", () => {
  expect(readingMs("Muted Spotify.")).toBe(5500);
  expect(readingMs("x".repeat(150))).toBe(12_500);
  expect(readingMs("x".repeat(900))).toBe(20_000);
});
