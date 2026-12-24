// Lens Buddy on the parity harness: a sheet of Buddies side by side, with Lens Core mocked. It is
// how the bodies, looks, hair, things to wear and moves are checked by eye without opening each one
// in the studio (tools/parity/buddy/shoot.mjs screenshots every sheet in a dark and a light theme).
//
//   ?sheet=<name>&preset=<pack>[&accent=RRGGBB][&shot=full|bust|close]
//   sheets: bodies looks looks2 looks3 colours own hair hairs head face body hand moves moves2 tempers moods
//           hats (every hat on one head: &who=ray|iris&hair=<style>&page=1..3[&wear=<look>][&turn=-1..1])
//           things (everything for one place: &slot=head|face|neck|back|hand&page=1.. [&wear=<look>][&spin=<degrees round>])
//           around (one Buddy from several sides: &on=<things>&spins=<degrees>,… [&who=][&hair=][&wear=<look>][&shot=])
//
// Time is held on each Buddy, so a screenshot is the same every run.
import React, { useMemo } from "react";
import ReactDOM from "react-dom/client";
import "../../../src/styles/tokens.css";
import "../../../src/styles/global.css";
import { BuddyEngine } from "../../../src/buddy/engine";
import { BuddyView } from "../../../src/buddy/BuddyView";
import { drawWithStandIns } from "../../../src/buddy/render/drawer";
import { LOOKS, PALETTE_COPY } from "../../../src/buddy/looks";
import type { MoveId } from "../../../src/buddy/moves";
import { styleFor, withLook } from "../../../src/buddy/style";
import { BUDDY_HAIR, BUDDY_PALETTES, WEAR_SLOTS, type Around, type BuddyHair, type BuddyShot, type BuddyStyle, type BuddyTemper, type MagicState, type TalkPhase } from "../../../src/buddy/types";
import { WEAR, inHand, putOn, wearFor, wearNow } from "../../../src/buddy/wear";
import { useLensState } from "../../../src/hooks/useLensState";
import "./harness.css";

const q = new URLSearchParams(location.search);
drawWithStandIns();
const sheet = q.get("sheet") || "bodies";
const SHOT = (q.get("shot") as BuddyShot | null) ?? null;

interface Cell {
  label: string;
  style: BuddyStyle;
  shot?: BuddyShot;
  move?: [MoveId, number];
  magic?: MagicState;
  talk?: TalkPhase;
  look?: { x: number; y: number };
  /** How far round the figure is turned, in degrees. */
  spin?: number;
  temper?: BuddyTemper;
  /** What else is going on, for what follows Lens on it. */
  around?: Partial<Omit<Around, "party">>;
  party?: boolean;
}

const ray = (over: Partial<BuddyStyle> = {}): BuddyStyle => ({ ...styleFor("ray"), ...over });
const iris = (over: Partial<BuddyStyle> = {}): BuddyStyle => ({ ...styleFor("iris"), ...over });
const wearing = (style: BuddyStyle, ...ids: string[]): BuddyStyle => {
  const wear = { ...style.wear };
  for (const id of ids) {
    const item = WEAR.find((w) => w.id === id);
    if (item) wear[item.slot] = id;
  }
  return { ...style, wear };
};
const looked = (style: BuddyStyle, id: string): BuddyStyle => withLook(style, LOOKS.find((l) => l.id === id)!);

/** Every hat on one head, over one hairstyle, ten to a page: what shows whether a hat fits over the hair and inside the picture. */
function hats(): Cell[] {
  const hair = BUDDY_HAIR.find((h) => h === q.get("hair")) ?? ("none" as BuddyHair);
  const plain = q.get("who") === "iris" ? iris({ hair }) : ray({ hair });
  const look = LOOKS.find((l) => l.id === q.get("wear"));
  const base = look ? withLook(plain, look) : plain;
  const turn = Number(q.get("turn") ?? 0) || 0;
  const page = Math.max(1, Number(q.get("page") ?? 1) || 1);
  return wearFor("head").slice((page - 1) * 10, page * 10).map((w) => ({
    label: w.label,
    style: putOn(base, "head", w.id),
    shot: "bust" as BuddyShot,
    look: turn ? { x: turn, y: 0.1 } : undefined,
  }));
}

/** Everything there is for one place, in the colour it comes in, eight to a page. */
function things(): Cell[] {
  const slot = WEAR_SLOTS.find((s) => s === q.get("slot")) ?? "head";
  const page = Math.max(1, Number(q.get("page") ?? 1) || 1);
  const look = LOOKS.find((l) => l.id === q.get("wear"));
  const spin = Number(q.get("spin") ?? 0) || 0;
  const near = slot === "head" || slot === "face" || slot === "neck";
  return wearFor(slot).slice((page - 1) * 8, page * 8).map((w, i) => {
    const plain = i % 2 ? iris({ hair: "none" }) : ray();
    return { label: w.label, style: putOn(look ? withLook(plain, look) : plain, slot, w.id), shot: near ? ("bust" as BuddyShot) : undefined, spin };
  });
}

/** One Buddy in what it wears, seen from several sides. */
function around(): Cell[] {
  const hair = BUDDY_HAIR.find((h) => h === q.get("hair")) ?? ("none" as BuddyHair);
  const plain = q.get("who") === "iris" ? iris({ hair }) : ray({ hair });
  const look = LOOKS.find((l) => l.id === q.get("wear"));
  const style = (q.get("on") ?? "").split(",").reduce((s, id) => {
    const item = WEAR.find((w) => w.id === id);
    return item ? putOn(s, item.slot, id) : s;
  }, look ? withLook(plain, look) : plain);
  return (q.get("spins") ?? "0,60,120,180").split(",").map((d) => ({ label: `${d}°`, style, spin: Number(d) || 0 }));
}

const OWN = {
  pastel: ["#ffc8dd", "#cdb4ff", "#bde0fe", "#b9fbc0", "#fff3b0", "#ffd6a5"],
  white: Array<string>(6).fill("#ffffff"),
  black: Array<string>(6).fill("#000000"),
  clash: ["#ff8a3d", "#2a4bd8", "#40c080", "#40a0ff", "#c050ff", "#ffd040"],
};

const SHEETS: Record<string, Cell[]> = {
  bodies: [
    { label: "Broad", style: ray() },
    { label: "Slender", style: iris() },
    { label: "Broad, Obsidian", style: looked(ray(), "obsidian") },
    { label: "Slender, Obsidian", style: looked(iris(), "obsidian") },
    { label: "Broad, bust", style: ray(), shot: "bust" },
    { label: "Slender, bust", style: iris(), shot: "bust" },
    { label: "Broad, close", style: ray(), shot: "close" },
    { label: "Slender, close", style: iris(), shot: "close" },
  ],
  looks: LOOKS.slice(0, 8).map((l, i) => ({ label: l.label, style: looked(i % 2 ? iris() : ray(), l.id) })),
  looks2: LOOKS.slice(8, 16).map((l, i) => ({ label: l.label, style: looked(i % 2 ? iris() : ray(), l.id) })),
  looks3: LOOKS.slice(16, 24).map((l, i) => ({ label: l.label, style: looked(i % 2 ? iris() : ray(), l.id) })),
  // Colours of a person's own, as far as they go: white, black, pastel, and two that clash.
  own: (
    [
      ["Pastel glass", "glass", "pastel"], ["White glass", "glass", "white"], ["Black glass", "glass", "black"], ["White matte", "matte", "white"], ["Black matte", "matte", "black"],
      ["Clash, matte", "matte", "clash"], ["Clash, chrome", "chrome", "clash"], ["Black hologram", "hologram", "black"], ["White line", "line", "white"], ["Black line", "line", "black"],
    ] as const
  ).map(([label, material, six], i) => ({ label, style: { ...(i % 2 ? iris() : ray({ hair: "crop" })), material, palette: "own", own: OWN[six] } })),
  // Hair in its own colours, over different styles and materials.
  hairs: (
    [
      ["Black", "waves", "ink", "nebula"], ["Grey", "bob", "silver", "tide"], ["White", "long", "snow", "dusk"], ["Brown", "waves", "brown", "petal"], ["Red", "pony", "red", "fern"],
      ["Ginger", "waves", "orange", "tide"], ["Blonde", "long", "gold", "nebula"], ["Green", "bun", "green", "porcelain"], ["Blue", "waves", "blue", "hologram"], ["Pink", "bob", "pink", "blueprint"],
    ] as const
  ).map(([label, hair, hairColour, look]) => ({ label: `${label}, ${look}`, style: looked(iris({ hair, hairColour }), look), shot: "bust" as BuddyShot })),
  colours: BUDDY_PALETTES.slice(0, 8).map((p, i) => ({ label: PALETTE_COPY[p].label, style: { ...(i % 2 ? iris() : ray()), palette: p, material: i < 4 ? "glass" : "clay" } as BuddyStyle })),
  hair: [
    { label: "Crop", style: ray({ hair: "crop" }), shot: "bust" },
    { label: "Bob", style: iris({ hair: "bob" }), shot: "bust" },
    { label: "Waves", style: iris({ hair: "waves" }), shot: "bust" },
    { label: "Ponytail", style: iris({ hair: "pony" }), shot: "bust" },
    { label: "Bun", style: iris({ hair: "bun" }), shot: "bust" },
    { label: "Long", style: iris({ hair: "long" }), shot: "bust" },
    { label: "Waves, turned", style: iris({ hair: "waves" }), shot: "bust", look: { x: 0.9, y: 0.2 } },
    { label: "Long, turned", style: iris({ hair: "long" }), shot: "bust", look: { x: 0.9, y: 0.2 } },
    { label: "Waves, clay", style: looked(iris({ hair: "waves" }), "petal"), shot: "bust" },
    { label: "Crop, matte", style: looked(ray({ hair: "crop" }), "obsidian"), shot: "bust" },
  ],
  head: [
    { label: "Cap", style: wearing(ray(), "cap"), shot: "bust" },
    { label: "Beanie", style: wearing(iris(), "beanie"), shot: "bust" },
    { label: "Top hat", style: wearing(ray(), "tophat"), shot: "bust" },
    { label: "Crown", style: wearing(iris(), "crown"), shot: "bust" },
    { label: "Party hat", style: wearing(ray(), "party"), shot: "bust" },
    { label: "Halo", style: wearing(iris({ hair: "long" }), "halo"), shot: "bust" },
    { label: "Headphones", style: wearing(ray(), "headphones"), shot: "bust" },
    { label: "Bow", style: wearing(iris(), "bow"), shot: "bust" },
  ],
  face: [
    { label: "Antenna", style: wearing(ray(), "antenna"), shot: "bust" },
    { label: "Flower", style: wearing(iris({ hair: "long" }), "flower"), shot: "bust" },
    { label: "Glasses", style: wearing(ray(), "glasses"), shot: "bust" },
    { label: "Shades", style: wearing(iris(), "shades"), shot: "bust" },
    { label: "Monocle", style: wearing(ray(), "monocle", "tophat"), shot: "bust" },
    { label: "Glasses, turned", style: wearing(ray(), "glasses"), shot: "close", look: { x: 0.9, y: 0.1 } },
    { label: "Headphones, turned", style: wearing(ray(), "headphones"), shot: "bust", look: { x: -0.9, y: 0.1 } },
    { label: "Cap, turned", style: wearing(looked(ray(), "obsidian"), "cap"), shot: "bust", look: { x: 0.8, y: -0.2 } },
  ],
  body: [
    { label: "Scarf", style: wearing(ray(), "scarf") },
    { label: "Bow tie", style: wearing(ray(), "bowtie", "tophat") },
    { label: "Tie", style: wearing(looked(ray(), "obsidian"), "tie") },
    { label: "Pendant", style: wearing(iris(), "pendant") },
    { label: "Cape", style: wearing(ray(), "cape", "crown") },
    { label: "Backpack", style: wearing(iris({ hair: "pony" }), "backpack", "cap") },
    { label: "Wings", style: wearing(iris({ hair: "long" }), "wings", "halo") },
    { label: "Scarf, clay", style: wearing(looked(iris(), "petal"), "scarf", "beanie") },
  ],
  hand: [
    { label: "Magnifier", style: wearing(ray(), "magnifier") },
    { label: "Mug", style: wearing(iris(), "mug") },
    { label: "Balloon", style: wearing(ray(), "balloon", "party") },
    { label: "Wand", style: wearing(iris(), "wand") },
    { label: "Lantern", style: wearing(ray(), "lantern") },
    { label: "Book", style: wearing(iris(), "book", "glasses") },
    { label: "Mug, matte", style: wearing(looked(ray(), "obsidian"), "mug") },
    { label: "Wand, hologram", style: wearing(looked(iris(), "hologram"), "wand") },
  ],
  moves: [
    { label: "Wave hello", style: ray(), move: ["hello", 1.2] },
    { label: "Point", style: iris(), move: ["point", 1.0] },
    { label: "Shrug", style: ray(), move: ["shrug", 0.8] },
    { label: "Cheer", style: iris(), move: ["cheer", 0.9] },
    { label: "Dance", style: ray(), move: ["dance", 1.55] },
    { label: "Bow", style: iris(), move: ["bow", 1.2] },
    { label: "Jump", style: ray(), move: ["jump", 0.7] },
    { label: "Stretch", style: iris(), move: ["stretch", 1.5] },
  ],
  moves2: [
    { label: "Laugh", style: ray(), move: ["laugh", 1.05], shot: "bust" },
    { label: "Yawn", style: iris(), move: ["yawn", 1.7], shot: "bust" },
    { label: "Clap, apart", style: ray(), move: ["clap", 0.97] },
    { label: "Clap, together", style: ray(), move: ["clap", 1.19] },
    { label: "Salute", style: iris(), move: ["salute", 0.95] },
    { label: "Peek", style: ray(), move: ["peek", 1.0] },
    { label: "Doze off", style: iris(), move: ["doze", 2.4], shot: "bust" },
    { label: "Doze off, awake", style: ray(), move: ["doze", 3.6], shot: "bust" },
  ],
  tempers: (["calm", "curious", "sleepy", "playful"] as const).flatMap((temper) => [
    { label: temper, style: ray(), temper, shot: "bust" as const },
    { label: `${temper}, looking at you`, style: iris(), temper, look: { x: 0.1, y: 0 }, shot: "bust" as const },
  ]),
  moods: [
    { label: "Think", style: ray(), move: ["think", 1.4] },
    { label: "Listen", style: iris(), move: ["listen", 1.4] },
    { label: "Lens is thinking", style: ray(), magic: "thinking" },
    { label: "Lens is working", style: iris(), magic: "acting" },
    { label: "Needs your OK", style: ray(), magic: "waiting" },
    { label: "Asleep", style: iris(), move: ["sleep", 2.4] },
    { label: "Listening to you", style: ray(), talk: "listening" },
    { label: "Speaking", style: iris(), talk: "speaking" },
  ],
  // What a Buddy that nobody has dressed puts on by itself.
  follows: [
    { label: "Nothing going on", style: ray() },
    { label: "Lens is thinking", style: iris(), magic: "thinking" },
    { label: "Lens is working", style: ray(), magic: "acting" },
    { label: "The Guide is open", style: iris(), around: { guide: true } },
    { label: "A Focus session", style: ray(), around: { focus: true } },
    { label: "Music", style: iris(), around: { music: true } },
    { label: "Something long is done", style: ray(), party: true, move: ["cheer", 0.9] },
    { label: "Asleep", style: iris(), move: ["sleep", 2.4] },
  ],
  hats: hats(),
  things: things(),
  around: around(),
};

/** A Buddy stepped to a moment worth a picture. */
function posed(cell: Cell): BuddyEngine {
  const engine = new BuddyEngine({ seed: 7 });
  engine.level = "lively";
  if (cell.temper) engine.temper = cell.temper;
  if (cell.around) engine.notice(cell.around);
  if (cell.party) engine.celebrate(true);
  engine.settle();
  if (cell.spin) engine.turn = { x: (cell.spin * Math.PI) / 180, y: 0 };
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      engine.hold = inHand(wearNow(cell.style, engine))?.hold ?? null;
      engine.step(1 / 60);
    }
  };
  run(0.6);
  if (cell.look) engine.attend(cell.look, "pad");
  if (cell.move) {
    engine.perform(cell.move[0]);
    run(cell.move[1]);
  } else if (cell.magic) {
    engine.setMagic(cell.magic);
    run(1.6);
  } else if (cell.talk) {
    engine.setTalk(cell.talk);
    run(1.2);
    if (cell.talk === "speaking") engine.word();
    run(0.05);
  } else {
    run(1.4);
  }
  return engine;
}

function One({ cell }: { cell: Cell }) {
  const engine = useMemo(() => posed(cell), [cell]);
  return (
    <figure className="bg-cell">
      {/* A turned figure is the round body, as in the studio. It is heavy to draw without a graphics card, so once a second will do. */}
      <BuddyView
        engine={engine}
        style={cell.style}
        shot={SHOT ?? cell.shot ?? "full"}
        label={cell.label}
        follow={false}
        turnable={cell.spin !== undefined}
        maxFps={cell.spin === undefined ? undefined : 1}
        paused
      />
      <figcaption>{cell.label}</figcaption>
    </figure>
  );
}

function App() {
  useLensState();
  const cells = SHEETS[sheet] ?? SHEETS.bodies;
  return (
    // One or two are shown as large as there is room for; more go in two rows.
    <div className="bg-sheet" data-cols={cells.length < 3 ? `of-${cells.length}` : Math.ceil(cells.length / 2)}>
      {cells.map((c) => (
        <One key={c.label} cell={c} />
      ))}
    </div>
  );
}

document.documentElement.classList.add("lens-buddy-page");
ReactDOM.createRoot(document.getElementById("root")!).render(<App />);
