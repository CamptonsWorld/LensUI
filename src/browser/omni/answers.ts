// Instant answers: the card at the top of the search box's list. Sums, unit conversions, the
// time somewhere, and where a country is. All worked out on this PC from bundled data.
// Pure for a given `now`; tested in src/__tests__/omniAnswers.test.ts.
import { calcAnswer, groupDigits } from "./calc";
import { capitalName, countryByCapital, countryByName, listNames, type Country } from "./countries";
import { timeAnswer } from "./time";
import { unitAnswer } from "./units";

export interface InstantAnswer {
  kind: "calc" | "unit" | "time" | "place";
  /** The answer, big: "42", "3.10686 miles", "11:10 AM", "Peru". */
  title: string;
  /** One line under it. */
  detail: string;
  /** What was asked, shown small above the answer ("5 kilometres ="). */
  question?: string;
  /** What Copy puts on the clipboard. */
  copy?: string;
  /** A map for the place. */
  map?: string;
}

export interface AnswerOpts {
  now: number;
  here?: string;
  locale?: string;
}

/** The map Lens opens for a place (OpenStreetMap: no account, no tracking). */
export const mapUrl = (place: string) => `https://www.openstreetmap.org/search?query=${encodeURIComponent(place)}`;

function countryCard(c: Country, lead?: string): InstantAnswer {
  const cap = capitalName(c);
  const sameAsCountry = cap === c.name;
  const borders = c.neighbours.length ? `Borders ${listNames(c.neighbours)}` : "No land borders";
  const parts = [`Country in ${c.region}`, sameAsCountry ? "" : `Capital: ${c.capital}`, borders].filter(Boolean);
  return { kind: "place", title: lead ?? c.name, detail: parts.join(" · "), copy: lead ?? c.name, map: mapUrl(c.name) };
}

/** Where-is and capital questions about countries and capitals. */
export function placeAnswer(input: string): InstantAnswer | null {
  const q = input.trim().replace(/[?.!]+$/, "").toLowerCase().replace(/\s+/g, " ");
  let m = /^(?:what(?:'s| is) the )?capital (?:city )?of (.+)$/.exec(q) ?? /^(.+?)(?:'s)? capital(?: city)?$/.exec(q);
  if (m) {
    const c = countryByName(m[1]);
    if (c) {
      const cap = capitalName(c);
      return { kind: "place", title: c.capital, detail: `Capital of ${c.name}, in ${c.region}`, copy: cap, map: mapUrl(`${cap}, ${c.name}`) };
    }
  }
  m = /^(?:where(?:'s| is)|where are|location of|map of|show me) (?:the )?(.+)$/.exec(q) ?? /^(.+?) (?:on (?:a |the )?map|map|location|country)$/.exec(q);
  const name = m ? m[1] : q;
  const c = countryByName(name);
  if (c) return countryCard(c);
  if (m) {
    const of = countryByCapital(name);
    if (of) {
      const cap = capitalName(of);
      return { kind: "place", title: cap, detail: `Capital of ${of.name}, in ${of.region}`, copy: cap, map: mapUrl(`${cap}, ${of.name}`) };
    }
  }
  return null;
}

/** The instant answer for what was typed, or null. */
export function instantAnswer(input: string, o: AnswerOpts): InstantAnswer | null {
  const q = input.trim();
  if (q.length < 2 || q.length > 120) return null;
  const unit = unitAnswer(q);
  if (unit) return { kind: "unit", title: unit.text, question: `${unit.from} =`, detail: "", copy: unit.copy };
  const calc = calcAnswer(q);
  if (calc) return { kind: "calc", title: groupDigits(calc.text), question: `${calc.expr} =`, detail: "", copy: calc.text };
  const t = timeAnswer(q, o);
  if (t) return { kind: "time", title: t.text, detail: t.detail, copy: t.copy };
  return placeAnswer(q);
}
