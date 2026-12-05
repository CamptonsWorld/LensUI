// Times around the world for the search box: "time in Tokyo", "london time", "what time is it in
// Kenya", "3pm new york in london". Uses the system's own time zone data (Intl); nothing is
// fetched. Pure for a given `now`; tested in omniAnswers.test.ts.
import { capitalName, countryByCapital, countryByName, fold } from "./countries";

// Big cities that aren't capitals (capitals and countries come from countries.ts).
const CITIES: Record<string, [string, string]> = {
  "new york": ["New York", "America/New_York"], nyc: ["New York", "America/New_York"], boston: ["Boston", "America/New_York"],
  miami: ["Miami", "America/New_York"], atlanta: ["Atlanta", "America/New_York"], toronto: ["Toronto", "America/Toronto"],
  montreal: ["Montreal", "America/Toronto"], chicago: ["Chicago", "America/Chicago"], houston: ["Houston", "America/Chicago"],
  dallas: ["Dallas", "America/Chicago"], austin: ["Austin", "America/Chicago"], denver: ["Denver", "America/Denver"],
  phoenix: ["Phoenix", "America/Phoenix"], "los angeles": ["Los Angeles", "America/Los_Angeles"], la: ["Los Angeles", "America/Los_Angeles"],
  "san francisco": ["San Francisco", "America/Los_Angeles"], sf: ["San Francisco", "America/Los_Angeles"], seattle: ["Seattle", "America/Los_Angeles"],
  "las vegas": ["Las Vegas", "America/Los_Angeles"], vancouver: ["Vancouver", "America/Vancouver"], calgary: ["Calgary", "America/Edmonton"],
  anchorage: ["Anchorage", "America/Anchorage"], honolulu: ["Honolulu", "Pacific/Honolulu"], hawaii: ["Hawaii", "Pacific/Honolulu"],
  "sao paulo": ["São Paulo", "America/Sao_Paulo"], "rio de janeiro": ["Rio de Janeiro", "America/Sao_Paulo"], rio: ["Rio de Janeiro", "America/Sao_Paulo"],
  guadalajara: ["Guadalajara", "America/Mexico_City"], monterrey: ["Monterrey", "America/Monterrey"], tijuana: ["Tijuana", "America/Tijuana"],
  manchester: ["Manchester", "Europe/London"], edinburgh: ["Edinburgh", "Europe/London"], glasgow: ["Glasgow", "Europe/London"],
  barcelona: ["Barcelona", "Europe/Madrid"], milan: ["Milan", "Europe/Rome"], munich: ["Munich", "Europe/Berlin"],
  frankfurt: ["Frankfurt", "Europe/Berlin"], hamburg: ["Hamburg", "Europe/Berlin"], zurich: ["Zurich", "Europe/Zurich"],
  geneva: ["Geneva", "Europe/Zurich"], istanbul: ["Istanbul", "Europe/Istanbul"], "st petersburg": ["St Petersburg", "Europe/Moscow"],
  dubai: ["Dubai", "Asia/Dubai"], mumbai: ["Mumbai", "Asia/Kolkata"], bangalore: ["Bengaluru", "Asia/Kolkata"], bengaluru: ["Bengaluru", "Asia/Kolkata"],
  kolkata: ["Kolkata", "Asia/Kolkata"], chennai: ["Chennai", "Asia/Kolkata"], hyderabad: ["Hyderabad", "Asia/Kolkata"],
  karachi: ["Karachi", "Asia/Karachi"], lahore: ["Lahore", "Asia/Karachi"], shanghai: ["Shanghai", "Asia/Shanghai"],
  shenzhen: ["Shenzhen", "Asia/Shanghai"], guangzhou: ["Guangzhou", "Asia/Shanghai"], osaka: ["Osaka", "Asia/Tokyo"], kyoto: ["Kyoto", "Asia/Tokyo"],
  "ho chi minh city": ["Ho Chi Minh City", "Asia/Ho_Chi_Minh"], saigon: ["Ho Chi Minh City", "Asia/Ho_Chi_Minh"], yangon: ["Yangon", "Asia/Yangon"],
  almaty: ["Almaty", "Asia/Almaty"], "tel aviv": ["Tel Aviv", "Asia/Jerusalem"], jeddah: ["Jeddah", "Asia/Riyadh"],
  lagos: ["Lagos", "Africa/Lagos"], johannesburg: ["Johannesburg", "Africa/Johannesburg"], "cape town": ["Cape Town", "Africa/Johannesburg"],
  casablanca: ["Casablanca", "Africa/Casablanca"], "dar es salaam": ["Dar es Salaam", "Africa/Dar_es_Salaam"],
  sydney: ["Sydney", "Australia/Sydney"], melbourne: ["Melbourne", "Australia/Melbourne"], brisbane: ["Brisbane", "Australia/Brisbane"],
  perth: ["Perth", "Australia/Perth"], adelaide: ["Adelaide", "Australia/Adelaide"], auckland: ["Auckland", "Pacific/Auckland"],
};

// Zone abbreviations people type. Daylight names map to the place that uses them.
const ABBR: Record<string, [string, string]> = {
  utc: ["UTC", "UTC"], gmt: ["GMT", "Etc/GMT"], z: ["UTC", "UTC"],
  est: ["Eastern Time", "America/New_York"], edt: ["Eastern Time", "America/New_York"], et: ["Eastern Time", "America/New_York"], eastern: ["Eastern Time", "America/New_York"],
  cst: ["Central Time", "America/Chicago"], cdt: ["Central Time", "America/Chicago"], ct: ["Central Time", "America/Chicago"], central: ["Central Time", "America/Chicago"],
  mst: ["Mountain Time", "America/Denver"], mdt: ["Mountain Time", "America/Denver"], mt: ["Mountain Time", "America/Denver"], mountain: ["Mountain Time", "America/Denver"],
  pst: ["Pacific Time", "America/Los_Angeles"], pdt: ["Pacific Time", "America/Los_Angeles"], pt: ["Pacific Time", "America/Los_Angeles"], pacific: ["Pacific Time", "America/Los_Angeles"],
  bst: ["UK time", "Europe/London"], cet: ["Central European Time", "Europe/Paris"], cest: ["Central European Time", "Europe/Paris"],
  eet: ["Eastern European Time", "Europe/Athens"], ist: ["India", "Asia/Kolkata"], jst: ["Japan", "Asia/Tokyo"], kst: ["Korea", "Asia/Seoul"],
  aest: ["Sydney", "Australia/Sydney"], aedt: ["Sydney", "Australia/Sydney"], nzst: ["New Zealand", "Pacific/Auckland"], sgt: ["Singapore", "Asia/Singapore"],
};

export interface Place {
  label: string;
  tz: string;
}

/** A place's time zone from a city, capital, country or zone abbreviation. */
export function placeZone(text: string): Place | null {
  const k = fold(text).replace(/^the\s+/, "").replace(/[?.!]$/, "");
  if (!k) return null;
  if (CITIES[k]) return { label: CITIES[k][0], tz: CITIES[k][1] };
  if (ABBR[k]) return { label: ABBR[k][0], tz: ABBR[k][1] };
  const cap = countryByCapital(k);
  if (cap) return { label: capitalName(cap), tz: cap.tz };
  const c = countryByName(k);
  if (c) return { label: c.name, tz: c.tz };
  return null;
}

/** Minutes a zone is ahead of UTC at `ms`. */
export function zoneOffset(tz: string, ms: number): number {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(new Date(ms));
  const n = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const asUtc = Date.UTC(n("year"), n("month") - 1, n("day"), n("hour") % 24, n("minute"));
  return Math.round((asUtc - Math.floor(ms / 60000) * 60000) / 60000);
}

const gmt = (min: number) => {
  if (!min) return "GMT";
  const s = min > 0 ? "+" : "−";
  const a = Math.abs(min);
  return `GMT${s}${Math.floor(a / 60)}${a % 60 ? `:${String(a % 60).padStart(2, "0")}` : ""}`;
};

/** "9 hours ahead", "5 h 30 min behind", "same time as here". */
export function diffWords(min: number): string {
  if (!min) return "same time as here";
  const a = Math.abs(min);
  const h = Math.floor(a / 60);
  const m = a % 60;
  const amount = m ? `${h ? `${h} h ` : ""}${m} min` : `${h} hour${h === 1 ? "" : "s"}`;
  return `${amount} ${min > 0 ? "ahead" : "behind"}`;
}

export interface TimeAnswer {
  /** "11:10 AM" */
  text: string;
  /** "Friday 5 December in Tokyo · GMT+9 · 9 hours ahead" */
  detail: string;
  copy: string;
}

interface Opts {
  now: number;
  /** The person's own zone (tests pass one; the app uses the system's). */
  here?: string;
  locale?: string;
}

const fmtTime = (ms: number, tz: string, locale?: string) => new Intl.DateTimeFormat(locale, { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(new Date(ms));
const fmtDay = (ms: number, tz: string, locale?: string) => new Intl.DateTimeFormat(locale, { timeZone: tz, weekday: "long", day: "numeric", month: "long" }).format(new Date(ms));

/** Parses "3pm", "3:30 pm", "15:00", "noon" into minutes after midnight. */
export function parseClock(s: string): number | null {
  const t = s.trim().toLowerCase();
  if (t === "noon" || t === "midday") return 720;
  if (t === "midnight") return 0;
  const m = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?$/.exec(t);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (min > 59) return null;
  if (m[3]) {
    if (h < 1 || h > 12) return null;
    if (m[3].startsWith("p") && h !== 12) h += 12;
    if (m[3].startsWith("a") && h === 12) h = 0;
  } else if (!m[2] || h > 23) return null;
  return h * 60 + min;
}

/** "time in Tokyo" and friends, or a clock time from one place in another. */
export function timeAnswer(input: string, o: Opts): TimeAnswer | null {
  const q = fold(input).replace(/[?]$/, "");
  const here = o.here ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  // "3pm new york in london", "15:00 utc to tokyo"
  const conv = /^(\d{1,2}(?::\d{2})?\s*(?:am|pm)?|noon|midnight)\s+(.+?)\s+(?:in|to)\s+(.+)$/.exec(q);
  if (conv) {
    const at = parseClock(conv[1]);
    const a = placeZone(conv[2]);
    const b = placeZone(conv[3]);
    if (at !== null && a && b) {
      // That clock time today in place A, as an instant.
      const offA = zoneOffset(a.tz, o.now);
      const dayA = new Date(o.now + offA * 60000);
      const instant = Date.UTC(dayA.getUTCFullYear(), dayA.getUTCMonth(), dayA.getUTCDate()) + at * 60000 - offA * 60000;
      const text = fmtTime(instant, b.tz, o.locale);
      return { text, detail: `${fmtTime(instant, a.tz, o.locale)} in ${a.label} is ${fmtDay(instant, b.tz, o.locale)}, ${text} in ${b.label}`, copy: text };
    }
  }
  const m =
    /^(?:what(?:'s| is) the )?(?:current )?(?:local )?time (?:now )?(?:in|at) (.+)$/.exec(q) ??
    /^what time is it (?:now )?in (.+)$/.exec(q) ??
    /^(?:time|now) (?:in )?(.+)$/.exec(q) ??
    /^(.+?) (?:local )?time(?: now)?$/.exec(q);
  if (!m) return null;
  const p = placeZone(m[1]);
  if (!p) return null;
  const off = zoneOffset(p.tz, o.now);
  const diff = off - zoneOffset(here, o.now);
  const text = fmtTime(o.now, p.tz, o.locale);
  return { text, detail: `${fmtDay(o.now, p.tz, o.locale)} in ${p.label} · ${gmt(off)} · ${diffWords(diff)}`, copy: text };
}
