// The search box's instant answers (src/browser/omni): calculator, units, time, places, bangs.
import { describe, expect, test } from "bun:test";
import { calcAnswer, evaluate, formatNumber, groupDigits } from "../browser/omni/calc";
import { COUNTRIES, countryByCode, countryByName } from "../browser/omni/countries";
import { instantAnswer, placeAnswer } from "../browser/omni/answers";
import { parseBang, TOP_SITES } from "../browser/omni/sites";
import { diffWords, parseClock, placeZone, timeAnswer, zoneOffset } from "../browser/omni/time";
import { unitAnswer } from "../browser/omni/units";

// Saturday 5 December 2026, 16:00 UTC.
const NOW = Date.UTC(2026, 11, 5, 16, 0);
const O = { now: NOW, here: "Europe/London", locale: "en-US" };

describe("calculator", () => {
  test("does sums with the usual precedence", () => {
    expect(evaluate("2+3*4")).toBe(14);
    expect(evaluate("(2+3)*4")).toBe(20);
    expect(evaluate("2^3^2")).toBe(512);
    expect(evaluate("-2^2")).toBe(-4);
    expect(evaluate("10/4")).toBe(2.5);
    expect(evaluate("7 mod 3")).toBe(1);
    expect(evaluate("5!")).toBe(120);
    expect(evaluate("2(3+4)")).toBe(14);
    expect(evaluate("3 x 4")).toBe(12);
    expect(evaluate("6 × 7")).toBe(42);
    expect(evaluate("1,234 + 1")).toBe(1235);
  });
  test("functions, constants and percentages", () => {
    expect(evaluate("sqrt(16)")).toBe(4);
    expect(evaluate("sqrt 16")).toBe(4);
    expect(evaluate("sin 30")).toBeCloseTo(0.5);
    expect(evaluate("pi")).toBeCloseTo(Math.PI);
    expect(evaluate("20% of 150")).toBe(30);
    expect(evaluate("200 + 10%")).toBe(220);
    expect(evaluate("200 - 10%")).toBe(180);
    expect(evaluate("log 1000")).toBe(3);
  });
  test("never runs code", () => {
    for (const bad of ["constructor", "alert(1)", "process.exit()", "this", "__proto__", "1;2", "a=1", "[1]", "`1`", "x"]) {
      expect(evaluate(bad)).toBeNull();
    }
  });
  test("only answers things that are sums", () => {
    expect(calcAnswer("2+2")?.text).toBe("4");
    expect(calcAnswer("what is 7*6")).toMatchObject({ text: "42", expr: "7*6" });
    expect(calcAnswer("= 1/3")?.text).toBe("0.333333333333");
    expect(calcAnswer("0.1+0.2")?.text).toBe("0.3");
    for (const no of ["42", "-5", "2026-12-05", "555-1234", "12/05/2026", "harbor", "best pizza", "1/0", "covid-19"]) expect(calcAnswer(no)).toBeNull();
  });
  test("formats results for reading and copying", () => {
    expect(formatNumber(1e21)).toBe("1e+21");
    expect(formatNumber(-0)).toBe("0");
    expect(groupDigits("1234567.5")).toBe("1,234,567.5");
    expect(groupDigits("-1234")).toBe("-1,234");
  });
});

describe("unit conversions", () => {
  test("converts common units", () => {
    expect(unitAnswer("5 km to miles")).toMatchObject({ text: "3.10686 miles", from: "5 kilometres", copy: "3.10686" });
    expect(unitAnswer("10 lbs in kg")?.value).toBeCloseTo(4.53592);
    expect(unitAnswer("1 mile in km")?.text).toBe("1.60934 kilometres");
    expect(unitAnswer("6 ft in cm")?.value).toBeCloseTo(182.88);
    expect(unitAnswer("1 gb in mb")?.value).toBe(1000);
    expect(unitAnswer("2 hours in minutes")?.value).toBe(120);
    expect(unitAnswer("100 km/h in mph")?.value).toBeCloseTo(62.1371);
    expect(unitAnswer("how many cups in 1 litre")?.value).toBeCloseTo(4.22675);
    expect(unitAnswer("how many ounces in a pound")?.value).toBe(16);
  });
  test("temperatures", () => {
    expect(unitAnswer("100 c to f")?.text).toBe("212 °F");
    expect(unitAnswer("72 f in c")?.text).toBe("22.22 °C");
    expect(unitAnswer("0 kelvin to celsius")?.value).toBe(-273.15);
  });
  test("refuses mismatched or unknown units", () => {
    expect(unitAnswer("5 km to kg")).toBeNull();
    expect(unitAnswer("5 km to km")).toBeNull();
    expect(unitAnswer("5 bananas to apples")).toBeNull();
    expect(unitAnswer("flights to paris")).toBeNull();
  });
});

describe("time zones", () => {
  test("knows places", () => {
    expect(placeZone("Tokyo")?.tz).toBe("Asia/Tokyo");
    expect(placeZone("new york")?.tz).toBe("America/New_York");
    expect(placeZone("Kenya")?.tz).toBe("Africa/Nairobi");
    expect(placeZone("pst")?.tz).toBe("America/Los_Angeles");
    expect(placeZone("nowhere land")).toBeNull();
  });
  test("offsets and words", () => {
    expect(zoneOffset("Asia/Tokyo", NOW)).toBe(540);
    expect(zoneOffset("Asia/Kolkata", NOW)).toBe(330);
    expect(zoneOffset("America/New_York", NOW)).toBe(-300);
    expect(diffWords(540)).toBe("9 hours ahead");
    expect(diffWords(-60)).toBe("1 hour behind");
    expect(diffWords(330)).toBe("5 h 30 min ahead");
    expect(diffWords(0)).toBe("same time as here");
  });
  test("clock times", () => {
    expect(parseClock("3pm")).toBe(900);
    expect(parseClock("12 am")).toBe(0);
    expect(parseClock("15:30")).toBe(930);
    expect(parseClock("noon")).toBe(720);
    expect(parseClock("25:00")).toBeNull();
    expect(parseClock("7")).toBeNull();
  });
  test("answers the ways people ask", () => {
    for (const q of ["time in tokyo", "tokyo time", "what time is it in Tokyo?", "current time in tokyo"]) {
      const a = timeAnswer(q, O);
      expect(a?.text).toBe("1:00 AM");
      expect(a?.detail).toBe("Sunday, December 6 in Tokyo · GMT+9 · 9 hours ahead");
    }
    expect(timeAnswer("time in mumbai", O)?.detail).toContain("GMT+5:30");
    expect(timeAnswer("3pm new york in london", O)?.text).toBe("8:00 PM");
    expect(timeAnswer("time management tips", O)).toBeNull();
    expect(timeAnswer("screen time", O)).toBeNull();
  });
});

describe("places", () => {
  test("the atlas is sound", () => {
    expect(COUNTRIES.length).toBeGreaterThan(195);
    expect(new Set(COUNTRIES.map((c) => c.code)).size).toBe(COUNTRIES.length);
    for (const c of COUNTRIES) {
      expect(() => new Intl.DateTimeFormat("en", { timeZone: c.tz })).not.toThrow();
      for (const n of c.neighbours) expect(countryByCode(n)?.neighbours ?? []).toContain(c.code);
    }
  });
  test("where is a country", () => {
    expect(placeAnswer("where is Peru")).toMatchObject({
      kind: "place",
      title: "Peru",
      detail: "Country in South America · Capital: Lima · Borders Bolivia, Brazil, Chile, Colombia and Ecuador",
      map: "https://www.openstreetmap.org/search?query=Peru",
    });
    expect(placeAnswer("where's japan?")?.detail).toBe("Country in East Asia · Capital: Tokyo · No land borders");
    expect(placeAnswer("ivory coast")?.title).toBe("Côte d'Ivoire");
    expect(placeAnswer("singapore")?.detail).toBe("Country in Southeast Asia · No land borders");
    expect(countryByName("the uk")?.code).toBe("GB");
  });
  test("capitals both ways", () => {
    expect(placeAnswer("capital of japan")).toMatchObject({ title: "Tokyo", detail: "Capital of Japan, in East Asia" });
    expect(placeAnswer("france capital")?.title).toBe("Paris");
    expect(placeAnswer("where is lima")).toMatchObject({ title: "Lima", detail: "Capital of Peru, in South America" });
    // A bare capital is more often a search than a geography question.
    expect(placeAnswer("lima")).toBeNull();
    expect(placeAnswer("where is my phone")).toBeNull();
  });
});

describe("instant answers", () => {
  test("picks the right kind", () => {
    expect(instantAnswer("5 km to miles", O)?.kind).toBe("unit");
    expect(instantAnswer("(12+4)*3^2", O)).toMatchObject({ kind: "calc", title: "144", question: "(12+4)*3^2 =", copy: "144" });
    expect(instantAnswer("1234567*10", O)).toMatchObject({ title: "12,345,670", copy: "12345670" });
    expect(instantAnswer("time in tokyo", O)?.kind).toBe("time");
    expect(instantAnswer("where is peru", O)?.kind).toBe("place");
    expect(instantAnswer("harbor and vine", O)).toBeNull();
    expect(instantAnswer("x", O)).toBeNull();
  });
});

describe("bangs and known sites", () => {
  test("bangs at either end, or alone", () => {
    expect(parseBang("!yt lofi beats")).toMatchObject({ query: "lofi beats", url: "https://www.youtube.com/results?search_query=lofi%20beats" });
    expect(parseBang("oysters !w")?.url).toBe("https://en.wikipedia.org/w/index.php?search=oysters");
    expect(parseBang("!gh")?.url).toBe("https://github.com");
    expect(parseBang("!nope cats")).toBeNull();
    expect(parseBang("hello!")).toBeNull();
  });
  test("the site list is clean", () => {
    expect(new Set(TOP_SITES.map((s) => s.host)).size).toBe(TOP_SITES.length);
    for (const s of TOP_SITES) expect(s.host).toMatch(/^[a-z0-9.-]+\.[a-z]{2,}$/);
  });
});
