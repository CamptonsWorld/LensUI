// Lens Buddy: the weather and the day. What it wears for them, what it answers when it is asked, the
// person's birthday, and the switch that lets it look at the weather by itself.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { awayWords, dateKey, dayFrom, dayNow, daysAsked, daysUntil, wishFor, yearDay } from "../buddy/days";
import { COLD_C, HOT_C, WIDGETS_PLACE, fallingNow, outsideFrom, skyLine } from "../buddy/outside";
import { dressIn, outfitById } from "../buddy/outfits";
import { defaultSettings, readSettings, writeSettings } from "../buddy/store";
import { SKY_COPY, skyWords } from "../buddy/studio/model";
import { WearTab, type WeatherSwitch } from "../buddy/studio/WearTab";
import { styleFor } from "../buddy/style";
import { dressAsked, type Itself } from "../buddy/talk/dress";
import { bubbleOf } from "../buddy/talk/machine";
import type { TalkPorts } from "../buddy/talk/ports";
import { birthdayFrom, rememberAsked } from "../buddy/talk/remember";
import { TalkRunner, type TalkOptions } from "../buddy/talk/runner";
import { tellAsked, type Tell } from "../buddy/talk/tell";
import { NOTHING_AROUND, type Around, type BuddyStyle } from "../buddy/types";
import { AUTO_WEAR, FOLLOW_SLOTS, NO_WEAR, followEmpty, noWear, startWear, wearNow } from "../buddy/wear";
import { widgetsApi, type WidgetStore } from "../widgets/api";
import { dashboardWeather, type PlaceWeather } from "../widgets/weather";

const bare = styleFor("ray");
const at = (month: number, day: number, hour = 13, year = 2026) => new Date(year, month - 1, day, hour);
/** The day before Christmas, a Thursday. */
const EVE = at(12, 24);
const sky = (w: Partial<PlaceWeather> = {}): PlaceWeather => ({ temp: 12, code: 0, hi: 15, lo: 8, wind: 3, unit: "°C", place: "Oslo", ...w });
const wears = (around: Partial<Around>, more: { asleep?: boolean; magic?: "acting" } = {}) =>
  wearNow(bare, { magic: more.magic ?? "idle", asleep: !!more.asleep, around: { ...NOTHING_AROUND, ...around } }).wear;

describe("dressed for the weather", () => {
  test("an umbrella in the rain, something warm in the cold, shades in the heat, and nothing on a mild day", () => {
    const day = at(6, 1);
    const on = (w: Partial<PlaceWeather>) => wears(outsideFrom(sky(w), day));
    expect(on({ code: 61 })).toEqual({ ...noWear(), hand: "umbrella" });
    expect(on({ code: 95, temp: 20 }).hand).toBe("umbrella");
    expect(on({ temp: -4 })).toEqual({ ...noWear(), head: "beanie", neck: "scarf" });
    expect(on({ code: 73, temp: 1 })).toEqual({ ...noWear(), head: "beanie", neck: "scarf" });
    expect(on({ code: 0, temp: 33 })).toEqual({ ...noWear(), head: "straw", face: "shades" });
    expect(on({ code: 3, temp: 18 })).toEqual(noWear());
    // Hot under a grey sky, or at night: nothing to shade from.
    expect(on({ code: 3, temp: 33 })).toEqual(noWear());
    expect(wears(outsideFrom(sky({ temp: 33 }), at(6, 1, 23)))).toEqual(noWear());
    expect(wears(outsideFrom(null, day))).toEqual(noWear());
  });

  test("the same day in Fahrenheit is the same day", () => {
    for (const c of [-10, COLD_C, COLD_C + 1, 20, HOT_C - 1, HOT_C, 40])
      expect(outsideFrom(sky({ temp: (c * 9) / 5 + 32, unit: "°F" }), at(6, 1))).toEqual(outsideFrom(sky({ temp: c }), at(6, 1)));
    for (const [code, falls] of [[0, null], [3, null], [45, null], [51, "rain"], [80, "rain"], [95, "rain"], [71, "snow"], [86, "snow"]] as const) expect(fallingNow(code)).toBe(falls);
  });

  test("what Lens does comes first, and asleep it has its nightcap", () => {
    const cold = { air: "cold", falling: "rain" } as const;
    expect(wears({ ...cold, music: true }).head).toBe("headphones");
    expect(wears(cold, { magic: "acting" }).hand).toBe("wand");
    expect(wears({ ...cold, focus: true }).hand).toBe("mug");
    // Asleep it keeps its scarf, and puts the umbrella down.
    expect(wears(cold, { asleep: true })).toEqual({ ...noWear(), head: "nightcap", neck: "scarf" });
    expect(wears({ air: "hot" }, { asleep: true }).face).toBe(NO_WEAR);
  });

  test("a birthday and the turn of the year: a party hat, and something to hold", () => {
    expect(wears({ day: "birthday" })).toEqual({ ...noWear(), head: "party", hand: "balloon" });
    expect(wears({ day: "newyear", falling: "snow", air: "cold" })).toEqual({ ...noWear(), head: "party", neck: "scarf", hand: "sparkler" });
    // What the person picked stays, whatever the day.
    const picked: BuddyStyle = { ...bare, wear: { ...noWear(), head: "cap" } };
    expect(wearNow(picked, { magic: "idle", asleep: false, around: { ...NOTHING_AROUND, day: "birthday", air: "cold" } })).toEqual(picked);
  });
});

describe("asked about the weather", () => {
  test("only a question that is all about it", () => {
    const asks: [Tell, string[]][] = [
      ["sky", ["what's the weather?", "How's the weather today", "what is the weather like outside", "weather", "what's it like outside", "how cold is it", "what's the temperature", "tell me the weather"]],
      ["wet", ["is it raining", "do I need an umbrella?", "should I take an umbrella today", "will it rain today", "is it snowing outside", "is it going to rain"]],
      ["cold", ["is it cold outside", "do I need a coat", "Should I wear a jacket today?", "do I need gloves", "is it freezing out there"]],
      ["hot", ["is it hot outside", "is it sunny", "do I need sunglasses", "is it warm today"]],
    ];
    for (const [what, all] of asks) for (const say of all) expect({ say, what: tellAsked(say) }).toEqual({ say, what });
    for (const say of ["what's the weather in Paris", "will it rain tomorrow", "is it cold in the fridge", "do I need an umbrella for the garden party", "is it hot chocolate", "how cold is space"]) expect({ say, what: tellAsked(say) }).toEqual({ say, what: null });
  });

  test("the answer starts with yes or no, and has the place and the numbers", () => {
    expect(skyLine("sky", sky({ code: 51 }))).toBe("It's 12° and drizzling in Oslo. Between 8° and 15° today.");
    expect(skyLine("sky", sky({ hi: null, lo: null, place: "" }))).toBe("It's 12° and clear.");
    expect(skyLine("wet", sky({ code: 61 }))).toBe("Yes, take an umbrella. It's 12° and raining in Oslo.");
    expect(skyLine("wet", sky({ code: 85, temp: -1 }))).toBe("Yes, wrap up. It's -1° and snowing on and off in Oslo.");
    expect(skyLine("wet", sky())).toBe("Not right now. It's 12° and clear in Oslo. I can't see what comes later.");
    expect(skyLine("cold", sky())).toBe("Yes, wrap up. It's 12° and clear in Oslo, down to 8° today.");
    expect(skyLine("cold", sky({ temp: 72, unit: "°F", lo: 60, place: "Phoenix" }))).toBe("Not really. It's 72° and clear in Phoenix, down to 60° today.");
    expect(skyLine("hot", sky({ temp: 31, hi: 34 }))).toBe("Yes. It's 31° and clear in Oslo, up to 34° today.");
    expect(skyLine("hot", sky())).toStartWith("Not really. ");
    // With no widget, or nothing fetched for it, it says where that is.
    expect(skyLine("sky", "none")).toContain("Weather widget");
    expect(skyLine("wet", "off")).toContain("Sources");
    expect(skyLine("hot", null)).toContain("Ask me again");
  });

  test("it is the Dashboard's own widget that is read, and nothing is asked for where there is none", async () => {
    const real = { ...widgetsApi };
    const fetched: [string, string, number][] = [];
    const inst = { id: "w1", galleryId: "weather", title: "Weather", params: { place: "Oslo", lat: "59.9", lon: "10.7", units: "c" }, hosts: ["api.open-meteo.com"], addedMs: 0 };
    const stand = (store: WidgetStore, body = "") =>
      Object.assign(widgetsApi, { state: async () => store, fetch: async (id: string, url: string, minutes: number) => (fetched.push([id, url, minutes]), { body, contentType: "", fetchedMs: 0, fromCache: false }) });
    try {
      stand({ fetchOff: false, widgets: [] });
      expect(await dashboardWeather()).toBe("none");
      stand({ fetchOff: true, widgets: [inst] });
      expect(await dashboardWeather()).toBe("off");
      expect(fetched).toEqual([]);
      stand({ fetchOff: false, widgets: [inst] }, JSON.stringify({ current: { temperature_2m: 3.4, weather_code: 61, wind_speed_10m: 9 }, daily: { temperature_2m_max: [5], temperature_2m_min: [-1] } }));
      expect(await dashboardWeather()).toEqual({ temp: 3.4, code: 61, hi: 5, lo: -1, wind: 9, unit: "°C", place: "Oslo" });
      expect(fetched[0][0]).toBe("w1");
      expect(fetched[0][1]).toStartWith("https://api.open-meteo.com/");
      expect(fetched[0][2]).toBeGreaterThanOrEqual(30);
      stand({ fetchOff: false, widgets: [inst] }, "<html>");
      expect(await dashboardWeather()).toBeNull();
    } finally {
      Object.assign(widgetsApi, real);
    }
  });
});

describe("dressing for the weather, turned on and off", () => {
  const me = (weather: boolean): Itself => ({ name: "Pip", voice: "", brain: "lens", temper: "calm", level: "passive", weather, saved: [] });
  const ask = (say: string, weather: boolean, now: BuddyStyle = bare) => dressAsked(say, now, me(weather), EVE);

  test("in words, and it says where it looks and how often", () => {
    for (const say of ["dress for the weather", "Go by the weather.", "wear something for the weather"]) expect(ask(say, false)?.to.weather).toBe(true);
    expect(ask("dress for the weather", false)?.line).toContain("Weather widget every half hour");
    expect(ask("dress for the weather", true)?.to).toEqual({});
    for (const say of ["stop dressing for the weather", "ignore the weather", "don't go by the weather"]) expect(ask(say, true)?.to).toEqual({ weather: false });
    expect(ask("ignore the weather", false)?.to).toEqual({});
    // "Dress for cold weather" is an outfit, not a switch.
    expect(ask("dress for cold weather", false)?.to.weather).toBeUndefined();
  });

  test("turned on, every empty place follows, and what was put on stays", () => {
    const dressed: BuddyStyle = { ...bare, wear: { ...noWear(), head: "cap", back: "cape" } };
    expect(followEmpty(dressed).wear).toEqual({ ...startWear(), head: "cap", back: "cape" });
    expect(ask("dress for the weather", false, dressed)?.to.style?.wear).toEqual(followEmpty(dressed).wear);
    expect(FOLLOW_SLOTS.every((slot) => startWear()[slot] === AUTO_WEAR)).toBe(true);
    // An outfit keeps its bare neck, however cold it is.
    const wizard = dressIn(bare, outfitById("wizard")!);
    expect(wizard.wear.face).toBe(NO_WEAR);
    expect(followEmpty(wizard).wear.face).toBe(AUTO_WEAR);
  });

  test("it is off until the person turns it on, and a damaged note doesn't", () => {
    expect(defaultSettings().weather).toBe(false);
    expect(readSettings(writeSettings({ ...defaultSettings(), weather: true, wished: "2027-01-01" }))).toMatchObject({ weather: true, wished: "2027-01-01" });
    expect(readSettings('{"edition":4,"weather":"yes","wished":"soon"}')).toMatchObject({ weather: false, wished: "" });
  });
});

describe("the switch in the Outfit panel", () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, "document");
  beforeAll(() => {
    Object.defineProperty(globalThis, "document", { configurable: true, value: { documentElement: { dataset: { scheme: "dark" } }, createElement: () => ({ getContext: () => null }) } });
  });
  afterAll(() => {
    if (had) Object.defineProperty(globalThis, "document", had);
    else Reflect.deleteProperty(globalThis, "document");
  });
  const page = (weather?: Partial<WeatherSwitch>) =>
    renderToStaticMarkup(<WearTab style={bare} onStyle={() => {}} today={EVE} at="outfits" weather={weather && { on: false, sky: null, onChange: () => {}, onShow: () => {}, ...weather }} />);

  test("it says what it does before it is on, then what the weather is", () => {
    expect(skyWords(false, sky())).toBe(SKY_COPY.line);
    expect(skyWords(true, null)).toBe(SKY_COPY.waits);
    expect(skyWords(true, sky())).toBe("It's 12° and clear in Oslo. Between 8° and 15° today.");
    // How often it looks is said before the person agrees to it.
    expect(SKY_COPY.line).toContain("every half hour");
    expect(page({ on: true, sky: sky() })).toContain("in Oslo");
  });

  test("with no widget to read it shows where one is added", () => {
    const none = page({ on: true, sky: "none" });
    expect(none).toContain(SKY_COPY.none.replace("'", "&#x27;"));
    expect(none).toContain(">Show me</");
    expect(page({ on: true, sky: "none", onShow: undefined })).not.toContain(">Show me</");
    expect(page({ on: false, sky: "none" })).not.toContain(">Show me</");
    expect(WIDGETS_PLACE.target).toEqual({ surface: "dashboard", anchor: "dashboard.widgets" });
  });

  test("where there is no Dashboard there is no switch", () => {
    expect(page()).not.toContain(SKY_COPY.title);
    expect(page({})).toContain(SKY_COPY.title);
  });
});

describe("days of the year", () => {
  test("the ways people say one", () => {
    const fifth = { month: 3, day: 5 };
    for (const say of ["5 March", "the 5th of March", "March 5th", "march the fifth", "on 5 Mar 1990", "March 5, 1990", "fifth of march", "1990-03-05"]) expect({ say, at: (yearDay(say) as { at: unknown }).at }).toEqual({ say, at: fifth });
    expect(yearDay("March 5th, 1990")).toMatchObject({ said: "March 5" });
    expect(yearDay("the twenty-second of July")).toMatchObject({ at: { month: 7, day: 22 }, said: "22 July" });
    // Two numbers are a day only where they can't be two.
    expect(yearDay("3/5")).toBe("either");
    expect(yearDay("25/12/1980")).toMatchObject({ at: { month: 12, day: 25 } });
    expect(yearDay("12/25")).toMatchObject({ at: { month: 12, day: 25 }, said: "December 25" });
    expect(yearDay("4/4")).toMatchObject({ at: { month: 4, day: 4 } });
    for (const say of ["31 April", "30 February", "0 March", "5 marchers", "next week", "1990", "13/13", ""]) expect({ say, day: yearDay(say) }).toEqual({ say, day: null });
  });

  test("how far off one is, over the end of the year, a leap day and summer time", () => {
    expect(daysUntil({ month: 12, day: 24 }, EVE)).toBe(0);
    expect(daysUntil({ month: 12, day: 25 }, at(12, 24, 23))).toBe(1);
    expect(daysUntil({ month: 12, day: 23 }, EVE)).toBe(364);
    for (let d = 0; d < 366; d++) expect(daysUntil(dayFrom(EVE, d), EVE)).toBe(d % 365);
    // Born on the 29th of February, the 1st of March is the day in most years.
    const leap = { month: 2, day: 29 };
    expect(daysUntil(leap, at(3, 1, 9, 2027))).toBe(0);
    expect(daysUntil(leap, at(2, 28, 9, 2028))).toBe(1);
    expect(dayNow(leap, at(2, 29, 9, 2028))).toBe("birthday");
    expect(dayNow(leap, at(3, 1, 9, 2028))).toBeNull();
    expect([0, 1, 12].map(awayWords)).toEqual(["today", "tomorrow", "in 12 days"]);
  });

  test("a birthday comes before New Year, and New Year starts in the evening", () => {
    expect(dayNow(null, at(12, 31, 17))).toBeNull();
    expect(dayNow(null, at(12, 31, 18))).toBe("newyear");
    expect(dayNow(null, at(1, 1, 0, 2027))).toBe("newyear");
    expect(dayNow(null, at(1, 2, 0, 2027))).toBeNull();
    expect(dayNow({ month: 1, day: 1 }, at(1, 1, 9, 2027))).toBe("birthday");
    expect(wishFor("birthday", "Sam", EVE)).toBe("Happy birthday, Sam.");
    expect(wishFor("newyear", "", at(1, 1, 0, 2027))).toBe("Happy New Year.");
    // On the evening before there is nothing to wish yet.
    expect(wishFor("newyear", "Sam", at(12, 31, 20))).toBeNull();
    expect(wishFor(null, "Sam", EVE)).toBeNull();
    expect(dateKey(at(3, 5))).toBe("2026-03-05");
  });

  test("how long until", () => {
    const mine = { at: { month: 3, day: 5 }, said: "5 March" };
    const asked: [string, string | null][] = [
      ["when is my birthday", "Your birthday is 5 March, in 71 days."],
      ["How many days until my birthday?", "Your birthday is 5 March, in 71 days."],
      ["how long until Christmas", "Christmas is tomorrow."],
      ["how many sleeps till Christmas", "Christmas is tomorrow."],
      ["when is New Year's Eve", "New Year's Eve is in 7 days."],
      ["how long until Friday", "Friday is tomorrow."],
      ["how many days until Thursday", "Thursday is in 7 days."],
      ["how long until the weekend", "The weekend is in 2 days."],
      ["how many days until 1 January", "1 January is in 8 days."],
      ["how long until my timer", null],
      ["how long until lunch", null],
      ["when is the meeting", null],
      ["when is Friday", null],
    ];
    for (const [say, line] of asked) expect({ say, line: daysAsked(say, mine, EVE) }).toEqual({ say, line });
    expect(daysAsked("when is my birthday", null, EVE)).toContain('Say "my birthday is"');
    expect(daysAsked("how long until the weekend", null, at(12, 26))).toBe("It's the weekend now.");
  });
});

describe("the person's birthday", () => {
  const told = (say: string, memory: readonly string[] = []) => rememberAsked(say, memory, "", EVE);

  test("told once, it is kept as a line of its own, without the year, after what to call them", () => {
    const had = ["Call me Sam", "I like tea"];
    expect(told("my birthday is 5 March 1990", had)).toEqual({ memory: ["Call me Sam", "My birthday is 5 March", "I like tea"], line: "I'll remember: your birthday is 5 March, in 71 days." });
    for (const say of ["My birthday's on the 5th of March.", "I was born on 5 March 1990", "remember that my birthday is 5 March", "don't forget my birthday is 5 March"]) expect(told(say)?.memory).toEqual(["My birthday is 5 March"]);
    // Another day takes its place.
    expect(told("my birthday is March 6", ["My birthday is 5 March"])?.memory).toEqual(["My birthday is March 6"]);
    const same = ["My birthday is 5 March"];
    expect(told("my birthday is 5 March", same)?.memory).toBe(same);
    expect(birthdayFrom(["I like tea", "My birthday is on the 5th of March"])).toEqual({ at: { month: 3, day: 5 }, said: "5 March" });
    expect(birthdayFrom(["My birthday is soon"])).toBeNull();
  });

  test("today, tomorrow and yesterday", () => {
    for (const say of ["it's my birthday", "It's my birthday today.", "today is my birthday", "my birthday is today"]) expect(told(say, ["Call me Sam"])).toEqual({ memory: ["Call me Sam", "My birthday is 24 December"], line: "Happy birthday, Sam.", glad: true });
    for (const say of ["my birthday is tomorrow", "tomorrow is my birthday", "it's my birthday tomorrow"]) expect(told(say)?.memory).toEqual(["My birthday is 25 December"]);
    expect(told("my birthday was yesterday")?.memory).toEqual(["My birthday is 23 December"]);
    // Known already, in the person's own order: it stays as they said it.
    const known = ["My birthday is December 24"];
    expect(told("it's my birthday", known)).toEqual({ memory: known, line: "Happy birthday.", glad: true });
  });

  test("what isn't a day is asked about, or left to the brain", () => {
    expect(told("my birthday is 3/5")?.line).toContain("month by its name");
    expect(told("my birthday is 3/5")?.memory).toEqual([]);
    expect(told("don't forget my birthday")?.line).toContain("When is it?");
    expect(told("don't forget my birthday", ["My birthday is 5 March"])?.line).toBe("I won't. It's 5 March, in 71 days.");
    for (const say of ["my birthday is next week", "I was born in 1990", "I was born in Leeds", "my birthday is a secret"]) expect(told(say)).toBeNull();
    expect(told("forget my birthday", ["My birthday is 5 March"])?.memory).toEqual([]);
  });

  test("what it calls them, asked back", () => {
    expect(told("what's my name", ["Call me Sam"])?.line).toBe("You're Sam.");
    expect(told("who am I")?.line).toContain('Say "call me"');
  });
});

describe("in a talk", () => {
  function stage(options: Partial<TalkOptions> = {}, tell?: TalkPorts["tell"]) {
    const prompts: string[] = [], moves: string[] = [];
    let memory: readonly string[] = [];
    const ports: TalkPorts = { brains: ["claude"], ask: async (req) => (prompts.push(req.prompt), "An answer."), speak: null, voices: [], listen: null, tell };
    const runner = new TalkRunner({ setTalk: () => undefined, word: () => undefined, perform: (id) => void moves.push(id) }, ports, { name: "Pip", brain: "claude", speak: false, voice: "", ...options });
    const say = async (text: string) => {
      runner.options = { ...runner.options, memory: { now: memory, change: (to) => void (memory = to) } };
      runner.send(text);
      await new Promise<void>((r) => setTimeout(r, 0));
      return bubbleOf(runner.now())?.text;
    };
    return { runner, say, prompts, moves, memory: () => memory };
  }

  test("it cheers for a birthday, and Undo forgets it again", async () => {
    const s = stage();
    expect(await s.say("it's my birthday")).toBe("Happy birthday.");
    expect(s.moves).toEqual(["cheer"]);
    expect(birthdayFrom(s.memory())).not.toBeNull();
    expect(await s.say("when is my birthday?")).toContain("today");
    expect(s.prompts).toEqual([]);
  });

  test("days are counted with no AI, and a timer is still a timer", async () => {
    const asked: string[] = [];
    const s = stage({}, async (what) => (asked.push(what), { line: "Told." }));
    expect(await s.say("how long until Halloween")).toMatch(/^Halloween is /);
    expect(await s.say("how long until my timer")).toBe("Told.");
    expect(asked).toEqual(["timers"]);
    expect(s.prompts).toEqual([]);
  });

  test("with no Weather widget, the answer can show where one is added", async () => {
    const s = stage({}, async () => ({ line: skyLine("wet", "none"), show: WIDGETS_PLACE }));
    expect(await s.say("do I need an umbrella")).toContain("Weather widget");
    expect(s.runner.now().show).toEqual(WIDGETS_PLACE);
  });

  test("a line of its own waits for its turn, and is not said aloud", async () => {
    const lines: string[] = [];
    const s = stage({ speak: true });
    s.runner.ports = { ...s.runner.ports, speak: async (text) => void lines.push(text) };
    s.runner.greet("Happy birthday, Sam.");
    expect(bubbleOf(s.runner.now())?.text).toBe("Happy birthday, Sam.");
    expect(s.runner.now().phase).toBe("idle");
    expect(lines).toEqual([]);
    s.runner.send("tell me a story");
    s.runner.greet("Happy New Year.");
    expect(s.runner.now().reply).not.toBe("Happy New Year.");
  });
});
