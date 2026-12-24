// "What did I miss" and "what's my day like", in words (docs/plans/what-did-i-miss.md). Pure: the facts
// go in (catchUpFacts.ts collects them) and one short answer comes out, for Lens search, Lens Voice, Lens
// Magic and Lens Buddy alike.
import { dateKeyOf, type CalEvent } from "../deskwidgets/model";
import type { Away, NotificationItem, TimerItem, Waiting } from "../types/generated";

export type CatchUpAsk = "missed" | "today" | "tomorrow";

export type Notice = Pick<NotificationItem, "id" | "title" | "body" | "appName" | "category" | "tsMs">;

export interface MissedFacts {
  now: number;
  away: Away | null;
  notices: readonly Notice[];
  /** Whether Windows lets Lens read the notifications of other apps. */
  others: boolean;
}

export interface DayFacts {
  now: Date;
  day: "today" | "tomorrow";
  events: readonly CalEvent[];
  alarms: readonly Pick<TimerItem, "kind" | "label" | "endsAtMs" | "hour" | "minute" | "weekdays">[];
  waits: readonly Pick<Waiting, "then" | "often" | "at">[];
  /** "It's 8° and raining in Bergen.", or "" where there is no weather to tell. */
  weather: string;
}

const HOUR = 3600_000;
/** Back this long, and "what did I miss" is no longer about the time away. */
const BACK_MS = HOUR;
/** Asked by somebody who was here all along. */
const LATELY_MS = 24 * HOUR;
/** What the person asked Lens for themselves comes in its own words, before other apps'. */
const YOURS = ["told", "timer", "alarm", "calendar"];
const MOST_YOURS = 3;
const MOST_APPS = 4;
const MOST_EVENTS = 5;

export const clean = (s: string, max = 80): string => {
  const one = s.replace(/\s+/g, " ").trim();
  return one.length > max ? `${one.slice(0, max - 1).trimEnd()}…` : one;
};
export const list = (all: readonly string[]): string => (all.length < 2 ? all.join("") : `${all.slice(0, -1).join(", ")} and ${all[all.length - 1]}`);
const sentence = (s: string): string => (/[.!?…]$/.test(s) ? s : `${s}.`);
const clock = (at: Date): string => at.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

/** "3 minutes", "1 hour 5 minutes", "40 seconds". */
export function lengthOf(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  const n = (v: number, unit: string) => `${v} ${unit}${v === 1 ? "" : "s"}`;
  if (s < 60) return n(s, "second");
  const m = Math.round(s / 60);
  if (m < 60) return n(m, "minute");
  const h = Math.floor(m / 60);
  // By then nobody counts the minutes.
  return m % 60 && h < 6 ? `${n(h, "hour")} ${n(m % 60, "minute")}` : n(Math.round(m / 60), "hour");
}

/** Lens's own say it themselves: "Blender has closed", "Tea: time's up". */
function yours(n: Notice): string {
  const title = clean(n.title, 90);
  if (n.category === "told") return sentence(title);
  if (n.category === "calendar") return `A reminder: ${sentence(title)}`;
  return `${title}: ${n.category === "alarm" || /^alarm\b/i.test(n.body) ? "the alarm rang" : "time's up"}.`;
}

/** Each of them once, however often it came: "Stretch, 5 times". In the order they were given. */
function each(own: readonly Notice[]): string[] {
  const many = new Map<string, number>();
  for (const line of own.map(yours)) many.set(line, (many.get(line) ?? 0) + 1);
  return [...many].map(([line, n]) => (n === 1 ? line : `${line.replace(/[.!?…]$/, "")}, ${n === 2 ? "twice" : `${n} times`}.`));
}

/** "3 from Slack, 1 from Outlook and 2 from Edge", the busiest first. */
function byApp(items: readonly Notice[]): string {
  const many = new Map<string, number>();
  for (const n of items) many.set(clean(n.appName, 30) || "Windows", (many.get(clean(n.appName, 30) || "Windows") ?? 0) + 1);
  const all = [...many].sort((a, b) => b[1] - a[1]);
  const named = all.slice(0, MOST_APPS), rest = all.slice(MOST_APPS).reduce((sum, [, n]) => sum + n, 0);
  return list([...named.map(([app, n]) => `${n} from ${app}`), ...(rest ? [`${rest} from others`] : [])]);
}

const words = (n: Notice): string => {
  const title = clean(n.title, 70), body = clean(n.body, 90);
  return sentence(`${title}${body ? `, ${body}` : ""}`.replace(/[.,;:]+$/, ""));
};

export function missedLine({ now, away, notices, others }: MissedFacts): string {
  const gone = away && now - away.to < BACK_MS ? away : null;
  const since = gone ? gone.from : now - LATELY_MS;
  const seen = new Set<string>();
  const fresh = notices
    .filter((n) => n.tsMs >= since && n.tsMs <= now && n.title.trim() && !seen.has(n.id) && seen.add(n.id))
    .sort((a, b) => b.tsMs - a.tsMs);
  const own = each(fresh.filter((n) => YOURS.includes(n.category))), rest = fresh.filter((n) => !YOURS.includes(n.category));
  const line: string[] = [];
  const away_ = gone ? `You were away for ${lengthOf(gone.to - gone.from)}` : "";
  if (!fresh.length) line.push(away_ ? `${away_}, and nothing came in.` : "Nothing new in the last 24 hours.");
  else if (away_) line.push(`${away_}.`);
  // In the order they happened, the last ones if there are many.
  line.push(...own.slice(0, MOST_YOURS).reverse());
  if (own.length > MOST_YOURS) line.push(`${own.length - MOST_YOURS} more of yours before that.`);
  if (rest.length === 1) line.push(`One notification, from ${clean(rest[0].appName, 30) || "Windows"}: ${words(rest[0])}`);
  else if (rest.length) line.push(`${rest.length} notifications: ${byApp(rest)}. The newest, from ${clean(rest[0].appName, 30) || "Windows"}: ${words(rest[0])}`);
  if (!others) line.push("Lens can't see other apps' notifications yet. Open the bell in the Top Bar and choose Request access.");
  return line.join(" ");
}

/** When something is on a day: "08:05" on it, or null for no time. */
const timeOn = (day: Date, time: string): Date | null => {
  const [h, m] = time.split(":").map(Number);
  return time && Number.isFinite(h) && Number.isFinite(m) ? new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m) : null;
};

export function dayLine({ now, day, events, alarms, waits, weather }: DayFacts): string {
  const today = day === "today";
  const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (today ? 0 : 1));
  const from = today ? now.getTime() : at.getTime();
  const to = new Date(at.getFullYear(), at.getMonth(), at.getDate() + 1).getTime();
  const within = (ms: number | null | undefined): ms is number => typeof ms === "number" && ms >= from && ms < to;
  const named = at.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
  const line = [today ? `It's ${named}.` : `Tomorrow is ${named}.`];
  if (today && weather) line.push(weather);

  const key = dateKeyOf(at);
  const on = events
    .filter((e) => e.dateKey === key && !e.done)
    .map((e) => ({ title: clean(e.title, 60), when: timeOn(at, e.time) }))
    .filter((e) => !e.when || e.when.getTime() >= from)
    .sort((a, b) => (a.when?.getTime() ?? Infinity) - (b.when?.getTime() ?? Infinity));
  const more = on.length - MOST_EVENTS;
  const calendar = on.slice(0, MOST_EVENTS).map((e) => `${e.title}${e.when ? ` at ${clock(e.when)}` : ""}`);

  // An alarm knows when it rings next. One that rings on several days may ring on this one as well.
  const weekday = (at.getDay() + 6) % 7;
  const ringing = alarms
    .filter((a) => a.kind === "alarm" && a.endsAtMs !== null)
    .flatMap((a) => {
      const ms = a.weekdays ? ((a.weekdays >> weekday) & 1 ? new Date(at.getFullYear(), at.getMonth(), at.getDate(), a.hour, a.minute).getTime() : null) : a.endsAtMs;
      return within(ms) ? [{ ms, label: clean(a.label, 60) }] : [];
    })
    .sort((a, b) => a.ms - b.ms);
  const plain = (label: string) => !label || /^alarm$/i.test(label);
  const doing = waits.filter((w) => !w.often && w.then && within(w.at)).sort((a, b) => (a.at ?? 0) - (b.at ?? 0));

  if (calendar.length) line.push(`On your calendar: ${more > 0 ? `${calendar.join(", ")} and ${more} more` : list(calendar)}.`);
  else line.push(`Nothing${today && events.some((e) => e.dateKey === key) ? " more" : ""} on your Lens calendar${ringing.length || doing.length ? "" : ", and no alarms"}.`);
  if (ringing.length === 1) line.push(`An alarm at ${clock(new Date(ringing[0].ms))}${plain(ringing[0].label) ? "" : `: ${ringing[0].label}`}.`);
  else if (ringing.length) line.push(`${ringing.length} alarms: ${list(ringing.map((a) => `${plain(a.label) ? "" : `${a.label} at `}${clock(new Date(a.ms))}`))}.`);
  for (const w of doing.slice(0, 3)) line.push(`At ${clock(new Date(w.at!))} Lens will ${w.then}.`);
  return line.join(" ");
}
