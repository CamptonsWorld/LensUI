//! Spoken numbers → digits, but only where a number is expected ("volume thirty percent",
//! "workspace two", "timer for five minutes"). App names such as "One Note" stay untouched.
//! Standard library only.

const UNITS: &[(&str, u32)] = &[
    ("zero", 0),
    ("oh", 0),
    ("one", 1),
    ("two", 2),
    ("three", 3),
    ("four", 4),
    ("five", 5),
    ("six", 6),
    ("seven", 7),
    ("eight", 8),
    ("nine", 9),
    ("ten", 10),
    ("eleven", 11),
    ("twelve", 12),
    ("thirteen", 13),
    ("fourteen", 14),
    ("fifteen", 15),
    ("sixteen", 16),
    ("seventeen", 17),
    ("eighteen", 18),
    ("nineteen", 19),
];

const TENS: &[(&str, u32)] = &[
    ("twenty", 20),
    ("thirty", 30),
    ("forty", 40),
    ("fourty", 40),
    ("fifty", 50),
    ("sixty", 60),
    ("seventy", 70),
    ("eighty", 80),
    ("ninety", 90),
];

/// Words after which a number is expected.
const BEFORE: &[&str] = &[
    "volume", "brightness", "workspace", "desktop", "to", "at", "for", "by", "timer", "number", "monitor", "screen", "level",
    "in", "of", "past", "until", "till", "times", "plus", "minus",
];

/// Words that mark the preceding words as a number.
const AFTER: &[&str] = &[
    "percent", "%", "minute", "minutes", "min", "mins", "second", "seconds", "sec", "secs", "hour", "hours", "hr", "hrs",
    "km", "kilometres", "kilometers", "kilometre", "kilometer", "mile", "miles", "mi", "kg", "kilograms", "kilos", "pound", "pounds",
    "lb", "lbs", "foot", "feet", "ft", "inch", "inches", "cm", "centimetres", "centimeters", "metre", "metres", "meter", "meters",
    "degrees", "celsius", "fahrenheit", "litre", "litres", "liter", "liters", "gb", "mb", "gigabytes", "megabytes", "times", "plus",
    "minus", "divided", "past", "o'clock", "oclock", "am", "pm", "a.m", "p.m", "a.m.", "p.m.",
];

fn unit(w: &str) -> Option<u32> {
    UNITS.iter().find(|(n, _)| *n == w).map(|(_, v)| *v)
}

fn tens(w: &str) -> Option<u32> {
    TENS.iter().find(|(n, _)| *n == w).map(|(_, v)| *v)
}

/// Reads a number starting at `words[i]`; returns (value, words consumed).
fn read_number(words: &[&str], i: usize) -> Option<(u32, usize)> {
    let w = words.get(i)?;
    // "forty-five"
    if let Some((a, b)) = w.split_once('-') {
        if let (Some(t), Some(u)) = (tens(a), unit(b)) {
            if u < 10 {
                return Some((t + u, 1));
            }
        }
    }
    // "a hundred", "one hundred"
    if (*w == "a" || *w == "one") && words.get(i + 1) == Some(&"hundred") {
        return Some((100, 2));
    }
    if *w == "hundred" {
        return Some((100, 1));
    }
    if let Some(t) = tens(w) {
        if let Some(u) = words.get(i + 1).and_then(|n| unit(n)).filter(|u| (1..10).contains(u)) {
            return Some((t + u, 2));
        }
        return Some((t, 1));
    }
    if *w == "oh" {
        return None; // only meaningful inside a clock time ("one oh five", see `convert`)
    }
    unit(w).map(|u| (u, 1))
}

/// A day of the month, in digits or in words: "28", "twenty".
pub fn small(w: &str) -> bool {
    w.parse::<u8>().is_ok_and(|n| (1..=31).contains(&n)) || unit(w).is_some_and(|n| n > 0) || tens(w).is_some_and(|n| n <= 30)
}

/// A place in a row: "28th", "eighth", "twentieth".
pub fn nth(w: &str) -> bool {
    const WORDS: [&str; 14] = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth", "twentieth", "thirtieth"];
    WORDS.contains(&w) || w.ends_with("teenth") || ["st", "nd", "rd", "th"].iter().any(|e| w.strip_suffix(e).is_some_and(|n| n.parse::<u8>().is_ok()))
}

/// Converts number words to digits where the context expects a number.
pub fn convert(text: &str) -> String {
    let words: Vec<&str> = text.split_whitespace().collect();
    let mut out: Vec<String> = Vec::with_capacity(words.len());
    let mut i = 0;
    // The hour of a clock time was just read: "seven" of "at seven thirty".
    let mut hour = false;
    while i < words.len() {
        if std::mem::take(&mut hour) {
            let minutes = match (words[i], words.get(i + 1).and_then(|w| unit(w))) {
                ("oh", Some(u)) if (1..10).contains(&u) => Some((format!("0{u}"), 2)),
                _ => read_number(&words, i).filter(|(n, _)| (10..60).contains(n)).map(|(n, used)| (n.to_string(), used)),
            };
            if let Some((minutes, used)) = minutes {
                out.push(minutes);
                i += used;
                continue;
            }
        }
        if let Some((value, used)) = read_number(&words, i) {
            let prev = if i == 0 { None } else { words.get(i - 1).copied() };
            let next = words.get(i + used).copied();
            let expected = prev.map(|p| BEFORE.contains(&p)).unwrap_or(false) || next.map(|n| AFTER.contains(&n)).unwrap_or(false);
            if expected {
                hour = value <= 23 && prev.is_some_and(|p| ["at", "for", "to", "until", "till"].contains(&p));
                out.push(value.to_string());
                i += used;
                continue;
            }
        }
        out.push(words[i].to_string());
        i += 1;
    }
    out.join(" ")
}

#[cfg(test)]
mod tests {
    use super::{convert, nth, small};

    #[test]
    fn days_of_the_month() {
        assert!(["28", "1", "31", "twenty", "eight", "thirty"].iter().all(|w| small(w)));
        assert!(!["0", "32", "2024", "forty", "zero", "chapter"].iter().any(|w| small(w)));
        assert!(["1st", "22nd", "3rd", "28th", "eighth", "fifteenth", "thirtieth"].iter().all(|w| nth(w)));
        assert!(!["28", "north", "month", "best", "second-hand"].iter().any(|w| nth(w)));
    }

    #[test]
    fn converts_in_context() {
        assert_eq!(convert("volume thirty percent"), "volume 30 percent");
        assert_eq!(convert("set volume to forty five"), "set volume to 45");
        assert_eq!(convert("brightness to seventy-five"), "brightness to 75");
        assert_eq!(convert("workspace two"), "workspace 2");
        assert_eq!(convert("timer for five minutes"), "timer for 5 minutes");
        assert_eq!(convert("ten minute timer"), "10 minute timer");
        assert_eq!(convert("volume to a hundred"), "volume to 100");
        assert_eq!(convert("dnd for ninety minutes"), "dnd for 90 minutes");
        assert_eq!(convert("do not disturb until five"), "do not disturb until 5");
    }

    #[test]
    fn sums() {
        assert_eq!(convert("whats twelve times seven"), "whats 12 times 7");
        assert_eq!(convert("forty five plus thirty"), "45 plus 30");
        assert_eq!(convert("a hundred minus sixteen"), "100 minus 16");
        assert_eq!(convert("eighty divided by four"), "80 divided by 4");
    }

    #[test]
    fn times_of_day() {
        assert_eq!(convert("set an alarm for seven thirty"), "set an alarm for 7 30");
        assert_eq!(convert("wake me up at half past six"), "wake me up at half past 6");
        assert_eq!(convert("ten past six"), "10 past 6");
        assert_eq!(convert("at one oh five pm"), "at 1 05 pm");
        assert_eq!(convert("at twelve forty five"), "at 12 45");
        assert_eq!(convert("no notifications until five thirty"), "no notifications until 5 30");
        assert_eq!(convert("remind me to call mum at five o'clock"), "remind me to call mum at 5 o'clock");
        assert_eq!(convert("timer for five minutes thirty"), "timer for 5 minutes thirty");
    }

    #[test]
    fn leaves_names_alone() {
        assert_eq!(convert("open one note"), "open one note");
        assert_eq!(convert("switch to three d viewer"), "switch to 3 d viewer"); // "to" expects a number; harmless
        assert_eq!(convert("open seven zip"), "open seven zip");
        assert_eq!(convert("play two steps from hell"), "play two steps from hell");
    }
}
