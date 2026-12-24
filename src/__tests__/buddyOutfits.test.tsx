// Buddy's ready-made outfits (src/buddy/outfits.ts), the panel they are chosen in
// (src/buddy/studio/WearTab.tsx), the pictures of each thing, and asking for them in words.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BuddyEngine } from "../buddy/engine";
import { OUTFITS, dressIn, inSeason, isSouth, outfitById, outfitNamed, outfitOn, outfitsFor } from "../buddy/outfits";
import { J, bodyRig } from "../buddy/render/body";
import { frameAround, fullness, layoutFor, type Box } from "../buddy/render/layout";
import { buildFor } from "../buddy/render/shape";
import { heldBox, wearScale } from "../buddy/render/wearMeshes";
import { styleFor } from "../buddy/style";
import { OUTFIT_COPY, PLACE_COPY, placeName, type OutfitPlace } from "../buddy/studio/model";
import { heldFrame } from "../buddy/studio/thumbs";
import { WearTab } from "../buddy/studio/WearTab";
import { dressAsked } from "../buddy/talk/dress";
import { BUDDY_WHO, WEAR_SLOTS, type BuddyStyle } from "../buddy/types";
import { AUTO_COPY, AUTO_WEAR, NO_WEAR, WEAR, WEAR_COLOUR, noWear, noWearColour, putOn, wearById, wearFor } from "../buddy/wear";

const bare = styleFor("ray");
const day = (month: number, date: number, year = 2026) => new Date(year, month - 1, date);
const ids = (list: readonly { id: string }[]) => list.map((o) => o.id);
const NORTH = "Europe/London", SOUTH = "Australia/Sydney";

describe("ready-made outfits", () => {
  test("each is at least two things, every one in its own place, with a plain line", () => {
    expect(OUTFITS.length).toBe(26);
    expect(new Set(ids(OUTFITS)).size).toBe(OUTFITS.length);
    for (const o of OUTFITS) {
      const worn = Object.entries(o.wear);
      expect({ id: o.id, enough: worn.length >= 2 }).toEqual({ id: o.id, enough: true });
      for (const [slot, id] of worn) expect({ outfit: o.id, id, slot: wearById(id)?.slot }).toEqual({ outfit: o.id, id, slot: slot as never });
      // A colour is only given to a place that has something in it.
      for (const [slot, colour] of Object.entries(o.colour ?? {})) {
        expect(slot in o.wear).toBe(true);
        expect(colour in WEAR_COLOUR).toBe(true);
      }
      expect(o.label).toMatch(/^[A-Z][A-Za-z ]+$/);
      expect(o.line).toMatch(/^[A-Z][^!—]*\.$/);
      expect(o.line.length).toBeLessThan(60);
    }
  });

  test("no two have the same things on, and no name leads to two of them", () => {
    const worn = OUTFITS.map((o) => WEAR_SLOTS.map((s) => o.wear[s] ?? NO_WEAR).join());
    expect(new Set(worn).size).toBe(OUTFITS.length);
    const names = OUTFITS.flatMap((o) => [...new Set([o.id, o.label.toLowerCase(), ...(o.also ?? [])])]);
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
    for (const o of OUTFITS) for (const n of [o.id, o.label, ...(o.also ?? [])]) expect(outfitNamed(n)).toBe(o);
    expect(outfitNamed("the Halloween")?.id).toBe("spooky");
    expect(outfitNamed("kilt")).toBeNull();
  });

  test("one takes the place of everything it had on, in its own colours, and changes nothing else", () => {
    const had: BuddyStyle = { ...bare, hair: "bun", wear: { ...noWear(), face: "glasses", neck: "tie" }, wearColour: { ...noWearColour(), neck: "blue", hand: "green" } };
    const next = dressIn(had, outfitById("holidays")!);
    expect(next.wear).toEqual({ head: "santa", face: NO_WEAR, neck: "bell", back: NO_WEAR, hand: "gift" });
    expect(next.wearColour).toEqual({ head: "red", face: "look", neck: "red", back: "look", hand: "red" });
    expect({ ...next, wear: had.wear, wearColour: had.wearColour }).toEqual(had);
    expect(dressIn(bare, outfitById("royal")!).wearColour.back).toBe("red");
  });

  test("it knows which one it has on, whatever colours it is in, and that a mix is nobody's", () => {
    for (const o of OUTFITS) expect(outfitOn(dressIn(bare, o))).toBe(o);
    const wizard = dressIn(bare, outfitById("wizard")!);
    expect(outfitOn({ ...wizard, wearColour: { ...wizard.wearColour, head: "green" } } as BuddyStyle)?.id).toBe("wizard");
    expect(outfitOn(putOn(wizard, "face", "glasses"))).toBeNull();
    expect(outfitOn(bare)).toBeNull();
  });
});

describe("outfits for the time of year", () => {
  test("the ones for now come first, the shortest-lived first, and none is left out", () => {
    const winter = outfitsFor(day(12, 23), NORTH);
    expect(ids(winter.now)).toEqual(["holidays", "winter"]);
    for (const at of [day(12, 23), day(2, 14), day(6, 1), day(10, 31)]) {
      for (const zone of [NORTH, SOUTH, ""]) {
        const { now, rest } = outfitsFor(at, zone);
        expect([...ids(now), ...ids(rest)].sort()).toEqual([...ids(OUTFITS)].sort());
        // Out of season they are still there, after the ones for any day.
        const first = rest.findIndex((o) => o.when);
        expect(rest.slice(first).every((o) => o.when)).toBe(true);
      }
    }
    expect(ids(outfitsFor(day(2, 14), NORTH).now)).toEqual(["sweetheart", "winter"]);
    expect(ids(outfitsFor(day(10, 31), NORTH).now)).toEqual(["spooky", "autumn"]);
  });

  test("there is one for every day of the year, north and south", () => {
    for (let d = 1; d <= 366; d++) {
      const at = day(1, d, 2028);
      for (const zone of [NORTH, SOUTH]) expect(outfitsFor(at, zone).now.length).toBeGreaterThan(0);
    }
  });

  test("New Year runs over the end of the year, and both days a range names are in it", () => {
    const party = outfitById("newyear")!;
    for (const [m, d] of [[12, 27], [12, 31], [1, 1], [1, 3]]) expect(inSeason(party, day(m, d))).toBe(true);
    for (const [m, d] of [[12, 26], [1, 4], [6, 30]]) expect(inSeason(party, day(m, d))).toBe(false);
    const heart = outfitById("sweetheart")!;
    expect([[2, 6], [2, 7], [2, 14], [2, 15]].map(([m, d]) => inSeason(heart, day(m, d)))).toEqual([false, true, true, false]);
    expect(inSeason(outfitById("office")!, day(3, 3))).toBe(false);
  });

  test("the seasons are the other way round in the south; the dates are not", () => {
    expect([SOUTH, "Pacific/Auckland", "America/Sao_Paulo", "America/Argentina/Cordoba", "Africa/Johannesburg"].every(isSouth)).toBe(true);
    expect([NORTH, "America/Phoenix", "America/New_York", "Asia/Tokyo", "Africa/Cairo", ""].some(isSouth)).toBe(false);
    expect(ids(outfitsFor(day(12, 23), SOUTH).now)).toEqual(["holidays", "summer"]);
    expect(ids(outfitsFor(day(7, 20), SOUTH).now)).toEqual(["winter"]);
    expect(ids(outfitsFor(day(7, 20), NORTH).now)).toEqual(["summer"]);
  });
});

describe("the Outfit panel", () => {
  // The panel asks which scheme the theme has: the one thing it reads from the page before it is on it.
  const had = Object.getOwnPropertyDescriptor(globalThis, "document");
  beforeAll(() => void Object.defineProperty(globalThis, "document", { configurable: true, value: { documentElement: { dataset: { scheme: "dark" } } } }));
  afterAll(() => {
    if (had) Object.defineProperty(globalThis, "document", had);
    else Reflect.deleteProperty(globalThis, "document");
  });
  const page = (style: BuddyStyle, at?: OutfitPlace) => renderToStaticMarkup(<WearTab style={style} onStyle={() => {}} today={day(12, 23)} at={at} />);
  const keys = (html: string) => [...html.matchAll(/data-choice="([^"]+)"/g)].map((m) => m[1]);

  test("a row of places, whole outfits first, and one of them shown at a time", () => {
    const outfits = keys(page(bare));
    expect(outfits.slice(0, 6)).toEqual(["outfits", ...WEAR_SLOTS]);
    expect(outfits.slice(6)).toHaveLength(OUTFITS.length);
    expect(outfits.slice(6, 8)).toEqual(["holidays", "winter"]);
    const head = keys(page(bare, "head"));
    const hats = ids(wearFor("head"));
    expect(head.slice(6, 8 + hats.length)).toEqual([NO_WEAR, AUTO_WEAR, ...hats]);
    // Only a place that can follow Lens offers it.
    for (const slot of ["face", "neck", "hand"] as const) expect(keys(page(bare, slot)).slice(6, 8 + wearFor(slot).length)).toEqual([NO_WEAR, AUTO_WEAR, ...ids(wearFor(slot))]);
    expect(keys(page(bare, "back")).slice(6)).toEqual([NO_WEAR, ...ids(wearFor("back"))]);
  });

  test("each place says what is on there", () => {
    const dressed = { ...bare, wear: { ...noWear(), head: "cap", face: "shades", hand: AUTO_WEAR } };
    expect(placeName("head", dressed)).toBe("Head. Wearing a cap.");
    expect(placeName("face", dressed)).toBe("Face. Wearing shades.");
    expect(placeName("neck", dressed)).toBe("Neck. Nothing on.");
    expect(placeName("hand", dressed)).toBe("Hand. Follows Lens.");
    expect(placeName("outfits", dressed)).toBe("Outfits");
    expect(placeName("outfits", dressIn(bare, outfitById("cat")!))).toBe("Outfits. Cat is on.");
    expect(new Set(Object.values(PLACE_COPY)).size).toBe(6);
    // The dot is for a thing someone picked. What follows Lens comes and goes.
    expect(page(dressed).match(/bst-place-worn/g)).toHaveLength(2);
    expect(page(bare)).not.toContain("bst-place-worn");
  });

  test("what is on stays at the foot: an outfit's line, or the person's own mix, and the way to take it off", () => {
    expect(page(bare)).not.toContain("Take everything off");
    const cat = page(dressIn(bare, outfitById("cat")!));
    expect(cat).toContain("Ears, whiskers, a bell and a tail.");
    expect(cat).toContain("Take everything off");
    const mix = page({ ...bare, wear: { ...noWear(), head: "cap", hand: "mug" } });
    expect(mix).toContain(OUTFIT_COPY.own);
    expect(mix).toContain("A cap and a mug.");
  });

  test("in one place the foot holds the colours, and is not there with nothing on", () => {
    expect(page({ ...bare, wear: noWear() }, "head")).not.toContain("bst-dots-row");
    // Following Lens says what comes when, and what comes can have a colour too.
    const follows = page(bare, "head");
    expect(follows).toContain(AUTO_COPY.head.line);
    expect(follows).toContain("bst-dots-row");
    const cap = page({ ...bare, wear: { ...noWear(), head: "cap" } }, "head");
    expect(cap).toContain("bst-dots-row");
    expect(cap).toContain("A plain cap.");
    expect(cap).toContain('aria-label="On the head: colour"');
  });
});

describe("the small pictures of what it holds", () => {
  /** How it stands holding a thing, as the pictures draw it. */
  const holding = (id: string) => {
    const engine = new BuddyEngine({ seed: 7 });
    engine.hold = wearById(id)!.hold ?? null;
    engine.settle();
    for (let i = 0; i < 120; i++) engine.step(1 / 60);
    return engine.pose;
  };

  test("the whole thing is in the picture, for both bodies, and the body doesn't melt away under it", () => {
    for (const who of BUDDY_WHO) {
      const style = styleFor(who);
      const build = buildFor(who, style.shape);
      for (const { id } of wearFor("hand")) {
        const pose = holding(id);
        const frame = heldFrame(id, pose, style);
        expect(fullness(frame)).toBe(1);
        const l = layoutFor(100, 100, frame);
        const at = bodyRig(pose, build).joints;
        const [k] = wearScale(build, "hand");
        const box = heldBox(id);
        const seen = [
          l.x + (at[J.handL * 2] + box.x0 * k) * l.unit, l.x + (at[J.handL * 2] + box.x1 * k) * l.unit,
          l.y + (at[J.handL * 2 + 1] + box.y0 * k) * l.unit, l.y + (at[J.handL * 2 + 1] + box.y1 * k) * l.unit,
        ];
        for (const px of seen) expect({ who, id, inside: px > 1 && px < 99 }).toEqual({ who, id, inside: true });
        // And it is large enough to tell what it is.
        expect(Math.max(seen[1] - seen[0], seen[3] - seen[2])).toBeGreaterThan(24);
      }
    }
  });

  test("a frame looks at the face unless the thing is somewhere else", () => {
    const beside: Box = { x0: -0.4, x1: -0.2, y0: -0.4, y1: 0 };
    const low: Box = { x0: -0.45, x1: -0.3, y0: 0.6, y1: 0.9 };
    expect(frameAround(beside).side).toBeLessThan(0);
    expect(frameAround(beside).aim).toBeCloseTo(-0.1, 1);
    expect(frameAround(low).aim).toBeGreaterThan(0.3);
    // Something too large for the closest picture is seen from further back.
    expect(frameAround({ x0: -0.8, x1: 0.8, y0: -1, y1: 1 }).zoom).toBeLessThan(frameAround(beside).zoom);
  });
});

describe("asking for an outfit in words", () => {
  const today = day(12, 23);
  const ask = (say: string, now: BuddyStyle = bare) => dressAsked(say, now, undefined, today);
  const worn = (say: string, now?: BuddyStyle) => outfitOn(ask(say, now)?.to.style ?? bare)?.id ?? null;

  test("by its name, or by what people call it", () => {
    const said: [string, string][] = [
      ["wear the winter outfit", "winter"], ["Put on your Halloween costume.", "spooky"], ["change into your party clothes", "party"], ["wear the cook's costume", "cook"],
      ["dress up as a wizard", "wizard"], ["dress as the king", "royal"], ["dress like an astronaut", "astronaut"], ["get dressed for the beach", "summer"],
      ["please dress up for Christmas", "holidays"], ["dress for cold weather", "winter"], ["dress for Christmas day", "holidays"], ["wear something festive", "holidays"], ["try on the hero outfit", "hero"],
    ];
    for (const [say, id] of said) expect({ say, id: worn(say) }).toEqual({ say, id });
    expect(ask("dress up as a wizard")?.line).toBe("Wizard. A pointed hat, a pendant, a cape and a wand.");
  });

  test("any outfit is the one for this time of year first, then another", () => {
    for (const say of ["dress up", "get dressed", "change your outfit", "change clothes", "wear another outfit", "wear something nice", "dress for the season"]) expect({ say, id: worn(say) }).toEqual({ say, id: "holidays" });
    const again = worn("dress up", dressIn(bare, outfitById("holidays")!));
    expect(again).not.toBeNull();
    expect(again).not.toBe("holidays");
  });

  test("one it doesn't have gets an honest answer with two it does", () => {
    const pirate = ask("dress up as a pirate")!;
    expect(pirate.to).toEqual({});
    for (const [, say] of pirate.line.matchAll(/"([^"]+)"/g)) expect(worn(say)).not.toBeNull();
    // One thing by its own name, or only a colour, is still something to wear.
    expect(ask("dress up as a cloud")?.to.style?.wear.head).toBe("cloud");
    expect(ask("wear something red")?.to.style).toMatchObject({ wear: { neck: "scarf" }, wearColour: { neck: "red" } });
  });

  test("what it can wear and what it has on", () => {
    expect(ask("what can you wear?")?.line).toBe('26 outfits and 91 things. Say "dress up", "wear the Holidays outfit" or "wear the Winter outfit".');
    expect(ask("what are you wearing?")?.line).toBe('Nothing at all. Say "dress up" and I will.');
    expect(ask("what are you wearing", dressIn(bare, outfitById("cat")!))?.line).toBe("The Cat outfit: cat ears, whiskers, a bell and a tail.");
    expect(ask("what are you wearing", { ...bare, wear: { ...noWear(), head: "cap" } })?.line).toBe("I'm wearing a cap.");
  });

  test("a new colour for something it has on, and for nothing else", () => {
    const cap = { ...bare, wear: { ...noWear(), head: "cap", face: "shades" } };
    expect(ask("make your hat red", cap)?.to.style?.wearColour).toEqual({ ...noWearColour(), head: "red" });
    expect(ask("change your glasses to blue", cap)?.to.style?.wearColour.face).toBe("blue");
    expect(ask("make your shades black", cap)?.line).toBe("They are black now.");
    for (const say of ["make your scarf red", "make the light red", "change the theme to blue", "turn the lamp green"]) expect(ask(say, cap)).toBeNull();
  });

  test("a thing comes in its own colour, and leaves with it", () => {
    const bag = ask("carry a bag")!.to.style!;
    expect([bag.wear.back, bag.wearColour.back]).toEqual(["satchel", "brown"]);
    const off = ask("take your bag off", bag)!.to.style!;
    expect([off.wear.back, off.wearColour.back]).toEqual([NO_WEAR, "look"]);
    expect(ask("take off your outfit", dressIn(bare, outfitById("royal")!))?.to.style).toEqual(bare);
  });

  test('"your glasses" are whichever pair is on, and what is not on can\'t come off', () => {
    const shades = ask("wear shades")!.to.style!;
    expect(ask("take off your glasses", shades)?.line).toBe("The shades are off.");
    expect(ask("take off your glasses")?.line).toBe("I'm not wearing any.");
    expect(ask("put away the teddy")?.line).toBe("I'm not holding one.");
  });

  test("every name people use for a thing leads to one that is there", async () => {
    const src = await Bun.file("src/buddy/talk/dress.ts").text();
    const table = src.slice(src.indexOf("const ALSO"), src.indexOf("const COLOUR_ALSO"));
    const pairs = [...table.matchAll(/(?:"([^"]+)"|\b([a-z]+)): "([a-z]+)"/g)].map((m) => [m[1] ?? m[2], m[3]]);
    expect(pairs.length).toBeGreaterThan(80);
    expect(new Set(pairs.map(([word]) => word)).size).toBe(pairs.length);
    for (const [word, id] of pairs) {
      expect({ word, id: wearById(id)?.id }).toEqual({ word, id });
      // A word that is a thing's own name already needs no second entry.
      expect(WEAR.some((w) => w.id === word || w.label.toLowerCase() === word)).toBe(false);
    }
  });

  test("what could be about Lens or an app is left to them", () => {
    for (const say of ["put on something relaxing", "try the new clothes shop", "change to dark", "dress code for tomorrow", "what outfits are popular", "make the light red", "try a different one"]) expect(ask(say)).toBeNull();
  });
});
