//! The desktop Buddy's way somewhere (docs/plans/buddy-comes-here.md, "Going somewhere"): along the floor on
//! its feet, then up or down in one leap.
//!
//! desk.rs moves the window along it. Its page is told the same legs and when they began, and sets each
//! foot where it stands on the screen, so the two have to agree on where it is at any moment
//! (src/buddy/way.ts). One list of examples holds them together (src/__tests__/fixtures/buddyWays.json).
//! Pure, and tested here.

use serde::Serialize;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    /// It stays where it is.
    Wait,
    Feet,
    Leap,
    /// Down onto the edge it sits on, or up from it.
    Seat,
}

/// One part of a way, in seconds and px of the screen.
#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
pub struct Leg {
    pub kind: Kind,
    pub secs: f64,
    /// How far to the right it goes, and how far down.
    pub dx: f64,
    pub dy: f64,
    /// On its feet: how long it takes to get going, and to come to a stop. 0 where it runs on from the leg before, or
    /// into the next. In a leap `up` is how long it gathers itself first.
    pub up: f64,
    pub down: f64,
    /// In a leap: the highest it goes above where it takes off.
    pub top: f64,
    /// How large it is on that screen: its scale times how big the person has it.
    pub px: f64,
}

/// Seconds to gather itself for a leap from where it stands.
const GATHER: f64 = 0.24;
/// Down onto its seat and up again. As long as its body takes (src/buddy/seat.ts, SIT_S and UP_S).
pub const SITS: f64 = 1.15;
pub const GETS_UP: f64 = 0.85;

// What follows is in px of the figure at its first size, 152 of them from its crown to its soles.

/// Nearer than this it is there.
pub const THERE: f64 = 8.0;
/// Up or down by no more than this, and by no more than an eighth of how far it goes, it takes that along on its feet.
const SLOPE: f64 = 26.0;
/// From a stroll to a sprint, in px a second. It takes about `ABOUT` seconds for any distance in between.
const PACE: (f64, f64) = (112.0, 780.0);
const ABOUT: f64 = 2.2;
/// Asked to run, it does.
const RUNS: f64 = 420.0;
/// It takes this many steps' worth of floor to run into a leap. With less, it leaps from where it stands.
const RUN_UP: f64 = 70.0;
/// It clears what it leaps onto by this much, and how it falls.
const CLEARS: f64 = 16.0;
const FALLS: f64 = 2400.0;
/// Told to stop, it stands still this many seconds later.
const BRAKES: f64 = 0.3;
/// The shortest and the longest leap, in seconds.
const IN_THE_AIR: (f64, f64) = (0.34, 0.85);

impl Leg {
    /// How far it has got after `t` seconds of this leg: to the right, and down.
    pub fn moved(&self, t: f64) -> (f64, f64) {
        match self.kind {
            Kind::Wait => (0.0, 0.0),
            Kind::Feet => {
                let k = gone(t, self.secs, self.up, self.down);
                (self.dx * k, self.dy * k)
            }
            Kind::Leap => {
                let q = ((t - self.up) / (self.secs - self.up)).clamp(0.0, 1.0);
                // The parabola that is `top` high and ends `dy` further down.
                let (rise, z) = (self.top.sqrt(), self.top.sqrt() + (self.top + self.dy).max(0.0).sqrt());
                (self.dx * q, -(z * q * (2.0 * rise - z * q)))
            }
            Kind::Seat => {
                let q = (t / self.secs).clamp(0.0, 1.0);
                (0.0, self.dy * q * q * (3.0 - 2.0 * q))
            }
        }
    }

    pub fn wait(secs: f64, px: f64) -> Leg {
        Leg { kind: Kind::Wait, secs, dx: 0.0, dy: 0.0, up: 0.0, down: 0.0, top: 0.0, px }
    }

    /// Onto the edge it sits on, `dy` px further down than it stands there, or up from it.
    pub fn seat(dy: f64, px: f64) -> Leg {
        Leg { kind: Kind::Seat, dy, ..Leg::wait(if dy > 0.0 { SITS } else { GETS_UP }, px) }
    }
}

/// How much of the way is behind it `t` seconds into `secs` of it: faster and faster for `up` seconds,
/// then steadily, and slower and slower for the last `down` of them.
fn gone(t: f64, secs: f64, up: f64, down: f64) -> f64 {
    let steady = secs - (up + down) / 2.0;
    let t = t.clamp(0.0, secs);
    if t < up {
        t * t / (2.0 * up * steady)
    } else if t < secs - down {
        (t - up / 2.0) / steady
    } else if down > 0.0 {
        1.0 - (secs - t) * (secs - t) / (2.0 * down * steady)
    } else {
        1.0
    }
}

/// How fast it goes for a way this long, in px a second.
fn pace(far: f64, runs: bool) -> f64 {
    (far / ABOUT).clamp(if runs { RUNS } else { PACE.0 }, PACE.1)
}

/// How long it takes to be that fast.
fn ramp(speed: f64) -> f64 {
    0.25 + speed / 2400.0
}

/// How it begins and ends on its feet.
#[derive(Clone, Copy, PartialEq)]
pub struct Ends {
    /// It is on the move already.
    pub runs_on: bool,
    /// It doesn't slow down at the end.
    pub into: bool,
}

/// Along the floor, at `speed` px of the figure a second.
fn on_foot(dx: f64, dy: f64, px: f64, speed: f64, ends: Ends) -> Leg {
    let (up, down) = (if ends.runs_on { 0.0 } else { ramp(speed) }, if ends.into { 0.0 } else { ramp(speed) });
    let secs = (dx.abs() / px / speed + (up + down) / 2.0).max(up + down);
    Leg { kind: Kind::Feet, dx, dy, up, down, ..Leg::wait(secs, px) }
}

/// How long it is in the air to come down `dy` further down, with `clears` px to spare at the top.
fn flight(dy: f64, clears: f64) -> f64 {
    let top = (-dy).max(0.0) + clears;
    ((top.sqrt() + (top + dy).sqrt()) * (2.0 / FALLS).sqrt()).clamp(IN_THE_AIR.0, IN_THE_AIR.1)
}

fn leap(dx: f64, dy: f64, px: f64, gather: f64, secs: f64, clears: f64) -> Leg {
    Leg { kind: Kind::Leap, dx, dy, up: gather, top: (-dy).max(0.0) + clears * px, ..Leg::wait(gather + secs, px) }
}

/// From where it stands to `dx` px to the right and `dy` down from there, on one screen. `px` is how large it
/// is there. Nothing where it is there already.
pub fn over(dx: f64, dy: f64, px: f64, runs: bool) -> Vec<Leg> {
    let (far, down) = (dx.abs() / px, dy / px);
    if far < THERE && down.abs() < THERE {
        return Vec::new();
    }
    let speed = pace(far, runs);
    if down.abs() <= SLOPE.min(far / 8.0) {
        return vec![on_foot(dx, dy, px, speed, Ends { runs_on: false, into: false })];
    }
    let clears = CLEARS + speed / 20.0;
    let air = flight(down, clears);
    let on_its_feet = far - speed * air;
    if on_its_feet < RUN_UP {
        let clears = CLEARS + far * 0.15;
        return vec![leap(dx, dy, px, GATHER, flight(down, clears).max(far / RUNS), clears)];
    }
    let first = dx.signum() * on_its_feet * px;
    vec![on_foot(first, 0.0, px, speed, Ends { runs_on: false, into: true }), leap(dx - first, dy, px, 0.0, air, clears)]
}

/// Off the side of a screen, or in from it, as part of a way that is `far` px of the figure long in all.
pub fn part_way(dx: f64, px: f64, far: f64, runs: bool, ends: Ends) -> Leg {
    on_foot(dx, 0.0, px, pace(far, runs), ends)
}

/// How it comes to a stop halfway.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Stops {
    /// On its feet, with this leg from where it is.
    With(Leg),
    /// Once so many seconds of the way are over: in the air it lands first, and on its way onto its seat it sits down.
    After(f64),
}

/// Told to stop `t` seconds into these legs.
pub fn stop(legs: &[Leg], t: f64) -> Stops {
    let mut begins = 0.0;
    for leg in legs {
        let (into, ends) = (t - begins, begins + leg.secs);
        if t < ends {
            return match leg.kind {
                Kind::Wait => Stops::After(t),
                Kind::Leap | Kind::Seat => Stops::After(ends),
                // It slows down as it is, or it has hardly set off.
                Kind::Feet if leg.down > 0.0 && ends - t <= BRAKES => Stops::After(ends),
                Kind::Feet => {
                    let secs = leg.secs - (leg.up + leg.down) / 2.0;
                    let fast = if leg.up > 0.0 { (into / leg.up).min(1.0) } else { 1.0 } * leg.dx / secs;
                    Stops::With(Leg { kind: Kind::Feet, dx: fast * BRAKES / 2.0, down: BRAKES, ..Leg::wait(BRAKES, leg.px) })
                }
            };
        }
        begins = ends;
    }
    Stops::After(begins)
}

/// The legs up to `t`, which is the end of one of them, or somewhere in a wait.
pub fn until(legs: &[Leg], t: f64) -> Vec<Leg> {
    let mut left = t;
    let some = |l: &Leg| {
        let secs = l.secs.min(left);
        left -= secs;
        (secs > 1e-9).then_some(Leg { secs, ..*l })
    };
    legs.iter().map_while(some).collect()
}

/// Seconds for all of them.
pub fn long(legs: &[Leg]) -> f64 {
    legs.iter().map(|l| l.secs).sum()
}

/// How far it has got `t` seconds into them.
pub fn moved(legs: &[Leg], t: f64) -> (f64, f64) {
    let (mut at, mut left) = ((0.0, 0.0), t);
    for leg in legs {
        let (x, y) = leg.moved(left);
        at = (at.0 + x, at.1 + y);
        left -= leg.secs;
        if left <= 0.0 {
            break;
        }
    }
    at
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Some of every kind: near and far, up and down, on a small screen and a sharp one.
    const PLACES: [(f64, f64, f64); 14] = [
        (90.0, 0.0, 1.0), (-300.0, 12.0, 1.0), (700.0, 0.0, 1.0), (-1700.0, -20.0, 1.0), (3400.0, 0.0, 1.0),
        (900.0, -500.0, 1.0), (-1500.0, 420.0, 1.0), (60.0, -300.0, 1.0), (0.0, 240.0, 1.0), (180.0, -90.0, 1.0),
        (1800.0, -700.0, 1.75), (-90.0, 60.0, 1.75), (2.0, 900.0, 1.5), (420.0, -36.0, 2.5),
    ];

    #[test]
    fn it_gets_where_it_was_sent_and_never_goes_back() {
        for (dx, dy, px) in PLACES {
            for runs in [false, true] {
                let legs = over(dx, dy, px, runs);
                let all = long(&legs);
                assert_eq!(moved(&legs, 0.0), (0.0, 0.0), "{dx} {dy}");
                let end = moved(&legs, all + 0.001);
                assert!((end.0 - dx).abs() < 1e-6 && (end.1 - dy).abs() < 1e-6, "{dx} {dy}: {end:?}");
                let (mut was, mut step) = (0.0, 0.0);
                for i in 0..=((all / 0.008) as i32) {
                    let (x, y) = moved(&legs, f64::from(i) * 0.008);
                    let on = x * dx.signum();
                    assert!(on >= was - 1e-9, "{dx} {dy}: back at {i}");
                    // Never faster than a sprint, on its feet or in the air.
                    assert!((on - was) / 0.008 <= PACE.1 * px * 1.001, "{dx} {dy}: {} px a second", (on - was) / 0.008);
                    // Without a jolt: its speed changes little from one step to the next on the floor.
                    assert!(legs.iter().any(|l| l.kind == Kind::Leap) || ((on - was) - step).abs() < 0.2 * px, "{dx} {dy}: a jolt at {i}");
                    step = on - was;
                    was = on;
                    assert!(y >= dy.min(0.0) - 70.0 * px && y <= dy.max(0.0) + 1e-6, "{dx} {dy}: {y} at {i}");
                }
            }
        }
    }

    #[test]
    fn no_way_is_long() {
        for far in 1..=350 {
            let far = f64::from(far) * 10.0;
            let secs = long(&over(far, 0.0, 1.0, false));
            assert!(secs <= if far <= 1900.0 { 3.4 } else { 5.2 }, "{far}: {secs}");
            assert!(secs >= 0.5, "{far}: {secs}");
        }
        assert!(long(&over(1200.0, -600.0, 1.0, false)) < 3.6);
    }

    #[test]
    fn near_by_it_walks_and_further_off_it_runs() {
        let speed = |far: f64| over(far, 0.0, 1.0, false).first().map(|l| far / (l.secs - (l.up + l.down) / 2.0)).unwrap();
        assert!((speed(200.0) - 112.0).abs() < 1.0);
        assert!((speed(880.0) - 400.0).abs() < 1.0);
        assert!((speed(3000.0) - 780.0).abs() < 1.0);
        assert!((over(880.0, 0.0, 2.0, false)[0].secs - over(440.0, 0.0, 1.0, false)[0].secs).abs() < 1e-9, "twice as large, twice as fast");
        assert!(over(300.0, 0.0, 1.0, true)[0].secs < over(300.0, 0.0, 1.0, false)[0].secs);
    }

    #[test]
    fn up_or_down_it_leaps_at_the_end_and_a_little_is_taken_along() {
        let kinds = |dx, dy| over(dx, dy, 1.0, false).iter().map(|l| l.kind).collect::<Vec<_>>();
        assert_eq!(kinds(3.0, -5.0), []);
        assert_eq!(kinds(400.0, 20.0), [Kind::Feet]);
        assert_eq!(kinds(100.0, 20.0), [Kind::Leap], "too steep to walk");
        assert_eq!(kinds(100.0, -300.0), [Kind::Leap]);
        assert_eq!(kinds(900.0, -300.0), [Kind::Feet, Kind::Leap]);
        // Out of a run it goes on at the speed it ran at.
        let legs = over(900.0, -300.0, 1.0, false);
        let (run, jump) = (legs[0], legs[1]);
        let ran = run.dx / (run.secs - run.up / 2.0);
        assert!((ran - jump.dx / jump.secs).abs() < 1.0, "{ran} into {}", jump.dx / jump.secs);
        assert_eq!((run.down, jump.up), (0.0, 0.0));
    }

    #[test]
    fn told_to_stop_it_slows_down_and_in_the_air_it_lands_first() {
        let legs = over(900.0, -500.0, 1.0, false);
        let (run, all) = (legs[0].secs, long(&legs));
        let Stops::With(brake) = stop(&legs, run / 2.0) else { panic!() };
        // From the speed it has to none.
        let speed = legs[0].dx / (run - legs[0].up / 2.0);
        assert!((brake.moved(0.001).0 / 0.001 - speed).abs() < speed * 0.01 && (brake.moved(BRAKES).0 - speed * BRAKES / 2.0).abs() < 1e-9, "{brake:?}");
        assert_eq!(stop(&legs, run + 0.1), Stops::After(all));
        let walk = [over(-520.0, 0.0, 1.0, false), vec![Leg::wait(1.5, 1.0)], over(520.0, 0.0, 1.0, false)].concat();
        let there = walk[0].secs;
        assert_eq!(stop(&walk, there + 0.4), Stops::After(there + 0.4), "looking around it stands already");
        let short = until(&walk, there + 0.4);
        assert_eq!((short.len(), short[0], short[1].kind), (2, walk[0], Kind::Wait));
        assert!((long(&short) - there - 0.4).abs() < 1e-9 && until(&legs, all) == legs && until(&legs, 0.0).is_empty());
        assert_eq!(stop(&walk, there - 0.1), Stops::After(there), "it was about to");
        assert!(matches!(stop(&walk, 0.02), Stops::With(l) if l.dx < 0.0 && l.dx > -3.0), "it had hardly set off");
        assert_eq!(stop(&walk, 99.0), Stops::After(long(&walk)));
        assert_eq!(stop(&[Leg::seat(38.0, 1.0)], 0.3), Stops::After(SITS));
    }

    #[test]
    fn onto_its_seat_and_up_it_takes_as_long_as_its_body() {
        assert_eq!((Leg::seat(38.0, 1.0).secs, Leg::seat(-38.0, 1.0).secs), (SITS, GETS_UP));
        assert_eq!(Leg::seat(38.0, 1.0).moved(SITS), (0.0, 38.0));
        assert_eq!(Leg::seat(38.0, 1.0).moved(SITS / 2.0), (0.0, 19.0));
    }

    /// What src/buddy/way.ts is held to as well: every kind of leg, and how they follow one another.
    fn examples() -> Vec<(String, Vec<Leg>)> {
        let named = |i: usize, dx: f64, dy: f64, px: f64| format!("{dx} across, {dy} down at {px}{}", if i % 3 == 2 { ", running" } else { "" });
        let mut all: Vec<_> = PLACES.iter().enumerate().map(|(i, &(dx, dy, px))| (named(i, dx, dy, px), over(dx, dy, px, i % 3 == 2))).collect();
        all.push(("a walk there and back".into(), [over(-520.0, 0.0, 1.0, false), vec![Leg::wait(1.3, 1.0)], over(520.0, 0.0, 1.0, false)].concat()));
        all.push(("onto the Dock".into(), [over(620.0, -44.0, 1.0, false), vec![Leg::seat(38.0, 1.0)]].concat()));
        all.push(("off the Dock".into(), [vec![Leg::seat(-38.0 * 1.4, 1.4)], over(-300.0, 60.0, 1.4, false)].concat()));
        all.push(("off one screen".into(), vec![part_way(800.0, 1.0, 1500.0, false, Ends { runs_on: false, into: true })]));
        all.push(("in from the side of the next".into(), vec![part_way(-900.0, 1.5, 1500.0, false, Ends { runs_on: true, into: false })]));
        let Stops::With(brake) = stop(&over(1700.0, 0.0, 1.0, false), 1.0) else { panic!() };
        all.push(("told to stop".into(), vec![brake]));
        all
    }

    /// To five places: small enough to read, and nearer than anyone could see.
    fn short(v: &mut serde_json::Value) {
        match v {
            serde_json::Value::Number(n) => *v = serde_json::json!((n.as_f64().unwrap() * 1e5).round() / 1e5),
            serde_json::Value::Array(all) => all.iter_mut().for_each(short),
            serde_json::Value::Object(all) => all.values_mut().for_each(short),
            _ => {}
        }
    }

    #[test]
    fn its_page_works_out_the_same_places() {
        let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../src/__tests__/fixtures/buddyWays.json");
        let made: Vec<String> = examples()
            .into_iter()
            .map(|(name, legs)| {
                let all = long(&legs);
                let at: Vec<[f64; 3]> = (0..=12).map(|k| f64::from(k) / 12.0 * all).map(|t| { let (x, y) = moved(&legs, t); [t, x, y] }).collect();
                let mut one = serde_json::json!({ "name": name, "legs": legs, "at": at });
                short(&mut one);
                one.to_string()
            })
            .collect();
        let made = format!("[\n{}\n]\n", made.join(",\n"));
        if std::env::var_os("LENS_WRITE_FIXTURES").is_some() {
            std::fs::write(path, &made).unwrap();
        }
        let kept = std::fs::read_to_string(path).unwrap().replace("\r\n", "\n");
        let first = kept.lines().zip(made.lines()).position(|(a, b)| a != b);
        assert!(kept == made, "line {first:?} is not the same: run this test with LENS_WRITE_FIXTURES=1, and src/__tests__/buddyWay.test.ts after it");
    }
}
