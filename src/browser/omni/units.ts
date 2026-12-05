// Unit conversions for the search box: "5 km to miles", "72 f in c", "how many cups in 1 litre".
// Length, mass, volume, area, speed, time, data, energy and temperature. Currencies need live
// rates, so they aren't here (docs/plans/search-box.md, open). Pure; tested in omniAnswers.test.ts.
import { formatNumber } from "./calc";

interface Unit { cat: string; f: number; name: string; plural?: string }

// Factor to the category's base unit (metre, kilogram, litre, m², m/s, second, byte, joule).
const U: Record<string, Unit> = {};
function def(cat: string, f: number, name: string, plural: string, ...aliases: string[]) {
  const u = { cat, f, name, plural };
  for (const a of [name, plural, ...aliases]) U[a] = u;
}
def("length", 0.001, "millimetre", "millimetres", "mm", "millimeter", "millimeters");
def("length", 0.01, "centimetre", "centimetres", "cm", "centimeter", "centimeters");
def("length", 1, "metre", "metres", "m", "meter", "meters");
def("length", 1000, "kilometre", "kilometres", "km", "kms", "kilometer", "kilometers", "k");
def("length", 0.0254, "inch", "inches", "in", '"');
def("length", 0.3048, "foot", "feet", "ft", "'");
def("length", 0.9144, "yard", "yards", "yd", "yds");
def("length", 1609.344, "mile", "miles", "mi");
def("length", 1852, "nautical mile", "nautical miles", "nmi");
def("mass", 1e-6, "milligram", "milligrams", "mg");
def("mass", 0.001, "gram", "grams", "g", "gr", "gramme", "grammes");
def("mass", 1, "kilogram", "kilograms", "kg", "kgs", "kilo", "kilos");
def("mass", 1000, "tonne", "tonnes", "t", "metric ton", "metric tons");
def("mass", 0.028349523125, "ounce", "ounces", "oz");
def("mass", 0.45359237, "pound", "pounds", "lb", "lbs");
def("mass", 6.35029318, "stone", "stone", "st", "stones");
def("volume", 0.001, "millilitre", "millilitres", "ml", "milliliter", "milliliters");
def("volume", 0.01, "centilitre", "centilitres", "cl");
def("volume", 1, "litre", "litres", "l", "liter", "liters", "ltr");
def("volume", 1000, "cubic metre", "cubic metres", "m3", "m³", "cubic meter", "cubic meters");
def("volume", 0.00492892159375, "teaspoon", "teaspoons", "tsp");
def("volume", 0.01478676478125, "tablespoon", "tablespoons", "tbsp");
def("volume", 0.0295735295625, "fluid ounce", "fluid ounces", "fl oz", "floz");
def("volume", 0.2365882365, "cup", "cups");
def("volume", 0.473176473, "pint", "pints", "pt", "us pint");
def("volume", 0.946352946, "quart", "quarts", "qt");
def("volume", 3.785411784, "gallon", "gallons", "gal", "us gallon", "us gallons");
def("volume", 4.54609, "imperial gallon", "imperial gallons", "uk gallon", "uk gallons");
def("area", 1e-4, "square centimetre", "square centimetres", "cm2", "cm²", "sq cm");
def("area", 1, "square metre", "square metres", "m2", "m²", "sq m", "square meter", "square meters", "sqm");
def("area", 1e6, "square kilometre", "square kilometres", "km2", "km²", "sq km", "square kilometer", "square kilometers");
def("area", 1e4, "hectare", "hectares", "ha");
def("area", 4046.8564224, "acre", "acres", "ac");
def("area", 0.09290304, "square foot", "square feet", "sq ft", "sqft", "ft2", "ft²");
def("area", 2589988.110336, "square mile", "square miles", "sq mi", "mi2", "mi²");
def("speed", 1, "metre per second", "metres per second", "m/s", "mps");
def("speed", 1 / 3.6, "kilometre per hour", "kilometres per hour", "km/h", "kmh", "kph", "kmph");
def("speed", 0.44704, "mile per hour", "miles per hour", "mph");
def("speed", 1852 / 3600, "knot", "knots", "kn", "kt");
def("time", 0.001, "millisecond", "milliseconds", "ms");
def("time", 1, "second", "seconds", "s", "sec", "secs");
def("time", 60, "minute", "minutes", "min", "mins");
def("time", 3600, "hour", "hours", "h", "hr", "hrs");
def("time", 86400, "day", "days", "d");
def("time", 604800, "week", "weeks", "wk", "wks");
def("time", 2629800, "month", "months");
def("time", 31557600, "year", "years", "yr", "yrs");
def("data", 0.125, "bit", "bits");
def("data", 1, "byte", "bytes", "b");
def("data", 1e3, "kilobyte", "kilobytes", "kb");
def("data", 1e6, "megabyte", "megabytes", "mb");
def("data", 1e9, "gigabyte", "gigabytes", "gb");
def("data", 1e12, "terabyte", "terabytes", "tb");
def("data", 1024, "kibibyte", "kibibytes", "kib");
def("data", 1024 ** 2, "mebibyte", "mebibytes", "mib");
def("data", 1024 ** 3, "gibibyte", "gibibytes", "gib");
def("data", 1024 ** 4, "tebibyte", "tebibytes", "tib");
def("energy", 1, "joule", "joules", "j");
def("energy", 1000, "kilojoule", "kilojoules", "kj");
def("energy", 4.184, "calorie", "calories", "cal");
def("energy", 4184, "kilocalorie", "kilocalories", "kcal");
def("energy", 3.6e6, "kilowatt hour", "kilowatt hours", "kwh");

const TEMP: Record<string, "c" | "f" | "k"> = {
  c: "c", "°c": "c", celsius: "c", centigrade: "c", degc: "c",
  f: "f", "°f": "f", fahrenheit: "f", degf: "f",
  k: "k", kelvin: "k", kelvins: "k",
};
const TEMP_NAME = { c: "°C", f: "°F", k: "K" };

const toC = (v: number, u: "c" | "f" | "k") => (u === "c" ? v : u === "f" ? ((v - 32) * 5) / 9 : v - 273.15);
const fromC = (v: number, u: "c" | "f" | "k") => (u === "c" ? v : u === "f" ? (v * 9) / 5 + 32 : v + 273.15);

const clean = (s: string) => s.trim().toLowerCase().replace(/^(degrees?|deg)\s+/, "").replace(/\s+/g, " ").replace(/\.$/, "");

export interface Conversion {
  value: number;
  /** "3.10686 miles" */
  text: string;
  /** "5 kilometres" */
  from: string;
  /** Just the number, for copying. */
  copy: string;
}

function unitLabel(u: Unit, v: number) {
  return Math.abs(v) === 1 ? u.name : u.plural ?? u.name;
}

function convert(n: number, a: string, b: string): Conversion | null {
  const ta = TEMP[clean(a)];
  const tb = TEMP[clean(b)];
  if (ta && tb) {
    if (ta === tb) return null;
    const v = fromC(toC(n, ta), tb);
    const r = Number(v.toFixed(2));
    return { value: r, text: `${formatNumber(r)} ${TEMP_NAME[tb]}`, from: `${formatNumber(n)} ${TEMP_NAME[ta]}`, copy: formatNumber(r) };
  }
  const ua = U[clean(a)];
  const ub = U[clean(b)];
  if (!ua || !ub || ua.cat !== ub.cat || ua === ub) return null;
  const v = (n * ua.f) / ub.f;
  const r = Number(v.toPrecision(6));
  return { value: r, text: `${formatNumber(r)} ${unitLabel(ub, r)}`, from: `${formatNumber(n)} ${unitLabel(ua, n)}`, copy: formatNumber(r) };
}

const NUM = String.raw`(-?\d[\d,]*(?:\.\d+)?|-?\.\d+)`;

/** "5 km to miles", "5km in mi", "100 f = c", "how many ounces in 2 pounds". */
export function unitAnswer(input: string): Conversion | null {
  const q = input.trim().replace(/\?$/, "");
  let m = new RegExp(String.raw`^${NUM}\s*([a-z°'"/²³ .]+?)\s+(?:to|in|into|as|=|in to)\s+([a-z°'"/²³ .]+)$`, "i").exec(q);
  if (m) return convert(Number(m[1].replace(/,/g, "")), m[2], m[3]);
  m = new RegExp(String.raw`^how many\s+([a-z°'"/²³ .]+?)\s+(?:are\s+)?in\s+(?:a\s+|an\s+|one\s+)?${NUM}?\s*([a-z°'"/²³ .]+)$`, "i").exec(q);
  if (m) return convert(m[2] ? Number(m[2].replace(/,/g, "")) : 1, m[3], m[1]);
  return null;
}
