// Lens Buddy: small games and lucky picks, with no AI: a coin, dice, a choice between things, a number,
// rock paper scissors, a number to guess (by the person or by the Buddy), and Simon says. Only a whole
// sentence that is one of these counts, and "rock" or "50" only while that game is on. Pure: `rand`
// gives 0…1, so a test can play a game to its end.
import type { MoveId } from "../moves";

export type Game =
  /** Over, and what was said for it, to do it again. `told`: the joke it was. */
  | { kind: "again"; say: string; told?: string }
  | { kind: "throws"; you: number; me: number }
  /** The Buddy has a number, and the person guesses. */
  | { kind: "guess"; number: number; tries: number }
  /** The person has a number, from `low` to `high`, and the Buddy guesses. `now` was asked last. */
  | { kind: "ask"; low: number; high: number; now: number; tries: number }
  /** Moves to do after it, in order, and how many of them have been. */
  | { kind: "copy"; moves: readonly Shown[]; at: number };

export interface Played {
  text: string;
  /** The game as it is now. */
  game: Game | null;
  /** What it holds up (wear.ts `PROPS`). Without it, it puts away what it held. */
  prop?: string;
  /** What is going on while that is in the air. */
  doing?: string;
  /** What it does, one after the other. `late`: once it has said its line. */
  moves?: readonly [MoveId, ...MoveId[]];
  late?: true;
  /** Things to say next, a key for each. */
  choices?: readonly string[];
}

type Rand = () => number;
const below = (n: number, rand: Rand): number => Math.min(n - 1, Math.floor(rand() * n));
const one = <T>(all: readonly T[], rand: Rand): T => all[below(all.length, rand)];
const first = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const list = (all: readonly string[]): string => (all.length < 2 ? all.join("") : `${all.slice(0, -1).join(", ")} and ${all[all.length - 1]}`);
/** "A 4", "An 8": 8, 11, 18 and the eighties start with a vowel when they are read. */
const aNumber = (n: number): string => `${/^(?:8|11$|18$)/.test(String(n)) ? "An" : "A"} ${n}`;
const over = (say: string, told?: string): Game => ({ kind: "again", say, ...(told ? { told } : {}) });
const PLAY_AGAIN = ["Play again"];

const UNITS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
/** "42", "forty two", "a hundred": a microphone may write a number either way. Null for anything else. */
export function numberSaid(words: string): number | null {
  const w = words.toLowerCase().replace(/-/g, " ").trim();
  if (/^\d{1,6}$/.test(w)) return Number(w);
  if (/^(?:a|one) hundred$/.test(w)) return 100;
  const [a, b, more] = w.split(" ");
  if (more !== undefined) return null;
  const tens = TENS.indexOf(a), unit = UNITS.indexOf(b ?? a);
  if (b === undefined) return unit >= 0 ? unit : tens >= 2 ? tens * 10 : null;
  return tens >= 2 && unit >= 1 && unit <= 9 ? tens * 10 + unit : null;
}

const NUMBER = "([a-z]+(?:[ -][a-z]+)?|\\d{1,6})";
/** "a", "the", "two", "3": how many. 0 for a word that is no number. */
const many = (word: string | undefined): number => (!word || /^(?:a|an|the|my)$/.test(word) ? 1 : (numberSaid(word) ?? 0));

// ── A coin, dice, a choice, a number ───────────────────────────────────────────────────────────

const COIN = /^(?:(?:flip|toss|throw)(?: (\w+))? coins?|coin (?:flip|toss)|heads or tails)$/;
const DICE = /^(?:roll|throw)(?: me)?(?: (\w+))??(?: (\d+)[- ]sided)?(?: (\d{1,2})?d(\d{1,4})| di(?:e|ce))$/;
/** No more coins or dice than this at once. */
const MOST = 10;

function flip(say: string, n: number, rand: Rand, called?: string): Played {
  const got = Array.from({ length: n }, () => (rand() < 0.5 ? "heads" : "tails"));
  const heads = got.filter((g) => g === "heads").length;
  const text =
    n === 1 ? `${first(got[0])}.${called ? (called === got[0] ? " You called it." : " Not this time.") : ""}`
    : n <= 3 ? `${first(list(got))}.`
    : heads === n || !heads ? `All ${n} are ${got[0]}.`
    : `${heads} heads and ${n - heads} tails.`;
  return { text, game: over(say), prop: got[0], doing: "Flipping", moves: [called === got[0] ? "cheer" : "smile"], choices: ["Flip again"] };
}

function roll(say: string, n: number, sides: number, rand: Rand): Played {
  const got = Array.from({ length: n }, () => 1 + below(sides, rand));
  const sum = got.reduce((a, b) => a + b, 0);
  const text =
    n > 1 ? `${list(got.map(String))}${n === 2 && got[0] === got[1] ? ", a double" : ""}. That's ${sum}.`
    : sides >= 20 && sum === sides ? `${aNumber(sum)}. It doesn't get better than that.`
    : sides >= 20 && sum === 1 ? "A 1. It happens."
    : `${aNumber(sum)}.`;
  // Only the dice everyone has are held up, one or two of them.
  const prop = sides === 6 && n <= 2 ? { prop: `dice${[...got].sort().join("")}` } : {};
  return { text, game: over(say), ...prop, doing: "Rolling", moves: ["smile"], choices: ["Roll again"] };
}

const PICK = /^(?:help me )?(?:(?:pick|choose)(?: one| for me)*(?: (?:from|of))?|decide(?= between)):? (between )?(.+)$/;
const NUMBER_ASKED = new RegExp(`^(?:(?:pick|choose|give me|say) )?(?:a |any )?(?:random )?number(?: (?:between|from) ${NUMBER} (?:and|to) ${NUMBER})?$`);

/** What to choose between, as it was said: "tea or coffee", "pizza, pasta or sushi", and after "between", "tea and coffee". */
function choicesIn(words: string, between: boolean): string[] {
  const parts = words.split(between ? /,\s*(?:and |or )?|\s+(?:and|or)\s+/ : /,\s*(?:or )?|\s+or\s+/).map((s) => s.trim());
  const thing = (s: string): boolean => s !== "" && s.length <= 60 && s.split(" ").length <= 6 && !/^(?:if|whether|what|which|who|how|when|up|out|off)\b/i.test(s);
  return parts.length >= 2 && parts.length <= 12 && parts.every(thing) ? parts : [];
}

const YES_NO = ["Yes.", "No.", "Yes, and soon.", "Not today.", "It looks good.", "I wouldn't.", "Give it a week.", "Only if you want to.", "Sleep on it first.", "Definitely."] as const;

const COUNT = new RegExp(`^count(?: up)?(?: from ${NUMBER})? (?:up )?to ${NUMBER}$`);
const COUNT_DOWN = new RegExp(`^count ?down(?: from ${NUMBER})?(?: to ${NUMBER})?$`);
/** It counts no further than this many. */
const COUNT_MOST = 30;

function count(s: string): Played | null {
  const up = COUNT.exec(s), m = up ?? COUNT_DOWN.exec(s);
  if (!m) return null;
  const from = m[1] ? numberSaid(m[1]) : up ? 1 : 10, to = m[2] ? numberSaid(m[2]) : 1;
  if (from === null || to === null || from === to || (!up && to > from)) return null;
  const far = Math.abs(to - from);
  if (far >= COUNT_MOST) return { text: `That's a long way. I can count ${COUNT_MOST} at a time.`, game: null };
  const all = Array.from({ length: far + 1 }, (_, i) => from + Math.sign(to - from) * i).join(", ");
  return { text: up ? `${all}.` : `${all}. Go.`, game: null, moves: [up ? "smile" : "jump"], late: true };
}

// ── Rock paper scissors ────────────────────────────────────────────────────────────────────────

const THROWS = ["rock", "paper", "scissors"] as const;
type Throw = (typeof THROWS)[number];
/** What each does to the one it beats, which is the one before it. */
const BEATS: Record<Throw, string> = { rock: "Rock blunts scissors", paper: "Paper covers rock", scissors: "Scissors cut paper" };
const THROWS_ASKED = /^(?:play )?(?:a game of )?rock,? paper,?(?: and| or)? scissors$/;
/** The first to win this many wins. */
const TO_WIN = 3;
const THROW_KEYS = THROWS.map(first);

function thrown(yours: Throw, { you, me }: { you: number; me: number }, rand: Rand): Played {
  const mine = one(THROWS, rand);
  const next = { prop: mine, choices: THROW_KEYS };
  if (mine === yours) return { text: `${first(mine)} too. ${you || me ? `Still ${you} to you, ${me} to me.` : "Go again."}`, game: { kind: "throws", you, me }, moves: ["tilt"], ...next };
  const won = (THROWS.indexOf(yours) - THROWS.indexOf(mine) + 3) % 3 === 1;
  const now = { you: you + (won ? 1 : 0), me: me + (won ? 0 : 1) };
  const what = `${first(mine)}. ${BEATS[won ? yours : mine]}.`;
  const end = { game: over("rock paper scissors"), prop: mine, choices: PLAY_AGAIN };
  if (now.you === TO_WIN) return { text: `${what} You win, ${now.you} to ${now.me}.`, moves: ["clap"], ...end };
  if (now.me === TO_WIN) return { text: `${what} I win, ${now.me} to ${now.you}. Good game.`, moves: ["cheer"], ...end };
  return { text: `${what} ${now.you} to you, ${now.me} to me.`, game: { kind: "throws", ...now }, moves: [won ? "surprised" : "winkRight"], ...next };
}

// ── A number to guess ──────────────────────────────────────────────────────────────────────────

const TOP = 100;
const GUESS_ASKED = /^(?:(?:play )?(?:guess the number|(?:the |a )?(?:number )?guessing game|higher or lower)|(?:let me guess|i(?:'ll| will) guess) (?:your|a|the) number|think of a number)$/;
const MINE_ASKED = /^(?:guess (?:my number|(?:what|which) number i(?:'m| am) thinking of)|i(?:'m| am) thinking of a number(?: .+)?|i have a number(?: .+)?)$/;
const GUESS = new RegExp(`^(?:(?:is it|i say|i guess|my guess is|how about|what about|maybe|then) )?${NUMBER}$`);

function guessed(n: number, g: Extract<Game, { kind: "guess" }>): Played {
  const tries = g.tries + 1, choices = ["I give up"];
  if (n === g.number) return { text: `That's it. ${n}, in ${tries} ${tries === 1 ? "guess" : "guesses"}.`, game: over("guess the number"), moves: ["cheer"], choices: PLAY_AGAIN };
  if (n < 1 || n > TOP) return { text: `It's from 1 to ${TOP}.`, game: g, choices };
  return { text: `${n < g.number ? "Higher" : "Lower"} than ${n}.`, game: { ...g, tries }, moves: ["shake"], choices };
}

const HINTS = ["Higher", "Lower", "Yes"];
const ask = (low: number, high: number, tries: number, lead = ""): Played => {
  const now = Math.floor((low + high) / 2);
  return { text: `${lead}Is it ${now}?`, game: { kind: "ask", low, high, now, tries: tries + 1 }, moves: ["tilt"], choices: HINTS };
};

function hinted(s: string, g: Extract<Game, { kind: "ask" }>): Played | null {
  const got = (text: string, move: MoveId): Played => ({ text, game: over("guess my number"), moves: [move], choices: PLAY_AGAIN });
  if (/^(?:yes|yeah|yep|correct|right|that(?:'s| is) (?:it|right)|(?:you )?got it)$/.test(s)) return got(`Got it, in ${g.tries}.`, "cheer");
  const up = /^(?:(?:no )?(?:it(?:'s| is) )?(?:higher|more|bigger|up)|too low)$/.test(s), down = /^(?:(?:no )?(?:it(?:'s| is) )?(?:lower|less|smaller|down)|too high)$/.test(s);
  if (!up && !down) return /^(?:no|nope)$/.test(s) ? { text: "Is it higher, or lower?", game: g, choices: HINTS } : null;
  const low = up ? g.now + 1 : g.low, high = up ? g.high : g.now - 1;
  if (low > high) return got("Then there's no number left. I think one of us lost count.", "shrug");
  if (low === high) return got(`Then it's ${low}. That took me ${g.tries + 1}.`, "cheer");
  return ask(low, high, g.tries);
}

// ── Simon says ─────────────────────────────────────────────────────────────────────────────────

/** Moves nobody takes for one another, by the word for each. */
const SHOWS = { wave: "hello", jump: "jump", clap: "clap", nod: "nod" } as const satisfies Record<string, MoveId>;
type Shown = keyof typeof SHOWS;
const SHOWN = Object.keys(SHOWS) as readonly Shown[];
const SIMON_ASKED = /^(?:play )?(?:a game of )?(?:simon says|simon|(?:a |the )?(?:memory|copying) game)$/;
/** Copied this many in a row, the game is won. */
export const SIMON_MOST = 8;

function simon(before: readonly Shown[], lead: string, rand: Rand): Played {
  // Not the same one three times running.
  const [a, b] = before.slice(-2);
  const moves = [...before, one(a !== undefined && a === b ? SHOWN.filter((m) => m !== a) : SHOWN, rand)];
  const [start, ...then] = moves.map((m) => SHOWS[m]);
  return { text: `${lead} Simon says ${moves.join(", ")}.`, game: { kind: "copy", moves, at: 0 }, moves: [start, ...then], choices: SHOWN.map(first) };
}

/** One move, or several in one go: "wave, jump and clap". */
function copied(s: string, g: Extract<Game, { kind: "copy" }>, rand: Rand): Played | null {
  const said = s.replace(/\b(?:and|then|now)\b/g, " ").split(/[\s,]+/).filter(Boolean);
  if (!said.length || !said.every((w): w is Shown => w in SHOWS)) return null;
  let at = g.at;
  for (const w of said) {
    const want = g.moves[at];
    if (want === undefined) break;
    if (w !== want) return { text: `It was ${want}. You copied ${g.moves.length - 1}.`, game: over("simon says"), moves: ["shrug"], choices: PLAY_AGAIN };
    at++;
  }
  if (at < g.moves.length) return { text: `${first(g.moves[at - 1])}. And then?`, game: { ...g, at }, choices: SHOWN.map(first) };
  if (at >= SIMON_MOST) return { text: `That's ${SIMON_MOST} in a row. You win.`, game: over("simon says"), moves: ["clap"], choices: PLAY_AGAIN };
  return simon(g.moves, "Right.", rand);
}

// ── What was asked ─────────────────────────────────────────────────────────────────────────────

/** For the built-in brain. The others tell their own. */
const JOKES = [
  "Why was the computer cold? It left its windows open.",
  "Why did the file stop eating? It had to be down to a zip by Friday.",
  "Why was the keyboard so tired? It had two shifts.",
  "Why did the pixel move out? It needed some space.",
  "I had a good one about the Recycle Bin. I threw it away.",
  "I'd tell you the one about the update, but it needs a restart.",
  "Why did the spider buy a laptop? To work on its web site.",
  "How many tabs does anyone need open? One more than they have.",
  "Why is a cursor good in a talk? It always has a point.",
  "What did the Dock say to the Top Bar? Nothing. They're not that close.",
  "My favourite exercise is dancing. My second favourite is loading.",
  "Why did the browser sleep in? Too many tabs the night before.",
  "What do you call a Buddy with no network? Still here.",
] as const;
const JOKE_ASKED = /^(?:(?:tell|give) (?:me|us) |do you know |know )?(?:a|another|any|some)(?: (?:good|funny|short|new))? jokes?$|^(?:tell (?:me|us) |say )something funny$|^make me laugh$/;

const GAMES_ASKED = /^(?:play (?:a|some|any|another) games?|(?:what|which) games (?:can you play|do you (?:know|have))|what can we play|i(?:'m| am) bored)$/;
const ENDS = /^(?:stop(?: playing)?|(?:i )?(?:give up|quit)|(?:that's )?enough|end (?:the|this) game|i don'?t (?:know|want to play)|what (?:is|was) it|tell me)$/;
const AGAIN = /^(?:(?:once|one) more(?: time)?|again|another(?: one)?|(?:play|go|flip|toss|roll|throw|pick|choose)(?: it| them| one)? again|(?:do|try) (?:it|that) again|best of three)$/;

/** Without the words that only make it polite. `kept`: with its capitals, for something that is said back. */
const plain = (say: string): string =>
  say
    .replace(/’/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.!?]+$/, "")
    .replace(/^(?:(?:please|ok|okay|hey|now|so)[, ]+|(?:can|could|would|will) you (?:please )?|(?:let'?s|let us|can we|shall we|i want to|i'd like to|do you want to|want to|wanna) )+/i, "")
    .replace(/,? (?:please|for me|with me|now)$/i, "")
    .trim();

/** Leaving a game before it is over. */
function leave(game: Exclude<Game, { kind: "again" }>): Played {
  const text =
    game.kind === "guess" ? `It was ${game.number}.`
    : game.kind === "throws" ? `Good game.${game.you || game.me ? ` ${game.you} to you, ${game.me} to me.` : ""}`
    : game.kind === "copy" ? `Good game. You copied ${game.moves.length - 1}.`
    : "Then I'll never know.";
  return { text, game: null, moves: [game.kind === "guess" || game.kind === "ask" ? "shrug" : "smile"] };
}

/**
 * What it says and does about something said that is a game, or a turn of the one that is on. Null when
 * it is neither. `jokes`: it tells its own.
 */
export function playAsked(say: string, game: Game | null, rand: Rand = Math.random, jokes = false): Played | null {
  const said = plain(say), s = said.toLowerCase();

  // A turn of what is on.
  if (game && game.kind !== "again" && ENDS.test(s)) return leave(game);
  if (game?.kind === "throws") {
    const yours = /^(?:i (?:pick|choose|say|play|have|throw) )?(rock|stone|paper|scissors?)$/.exec(s)?.[1];
    if (yours) return thrown(yours === "stone" ? "rock" : yours === "scissor" ? "scissors" : (yours as Throw), game, rand);
  }
  if (game?.kind === "guess") {
    const n = numberSaid(GUESS.exec(s)?.[1] ?? "");
    if (n !== null) return guessed(n, game);
  }
  const turn = game?.kind === "ask" ? hinted(s, game) : game?.kind === "copy" ? copied(s, game, rand) : null;
  if (turn) return turn;
  if (game?.kind === "again") {
    if (AGAIN.test(s)) return playAsked(game.say, game.told ? game : null, rand, jokes);
    if (/coin|heads/.test(game.say) && (s === "heads" || s === "tails")) return flip("flip a coin", 1, rand, s);
  }

  // Something new.
  if (GAMES_ASKED.test(s)) {
    return { text: "Rock paper scissors, Simon says, or I think of a number and you guess it. I have a coin and some dice too.", game: null, choices: ["Rock paper scissors", "Simon says", "Guess the number"] };
  }
  if (THROWS_ASKED.test(s)) return { text: `Rock, paper or scissors? First to ${TO_WIN}.`, game: { kind: "throws", you: 0, me: 0 }, moves: ["smile"], choices: THROW_KEYS };
  if (GUESS_ASKED.test(s)) return { text: `I'm thinking of a number from 1 to ${TOP}. What is it?`, game: { kind: "guess", number: 1 + below(TOP, rand), tries: 0 }, moves: ["think"], choices: ["I give up"] };
  if (MINE_ASKED.test(s)) return ask(1, TOP, 0, `From 1 to ${TOP}? `);
  if (SIMON_ASKED.test(s)) return simon([], "I do it, then you.", rand);

  const coins = COIN.exec(s), coinCount = coins ? many(coins[1]) : 0;
  if (coinCount) return flip(s, Math.min(MOST, coinCount), rand);
  const dice = DICE.exec(s);
  if (dice) {
    const n = dice[3] ? Number(dice[3]) : (!dice[1] || dice[1] === "the") && /dice$/.test(s) ? 2 : dice[1] === "some" ? 2 : many(dice[1]);
    const sides = Number(dice[4] ?? dice[2] ?? 6);
    if (n >= 1 && n <= MOST && sides >= 2 && sides <= 1000) return roll(s, n, sides, rand);
  }
  const number = NUMBER_ASKED.exec(s);
  if (number) {
    const a = number[1] ? numberSaid(number[1]) : 1, b = number[2] ? numberSaid(number[2]) : TOP;
    if (a !== null && b !== null && a !== b) return { text: `${Math.min(a, b) + below(Math.abs(b - a) + 1, rand)}.`, game: over(s), choices: ["Pick again"] };
  }
  const pick = PICK.exec(said.charAt(0).toLowerCase() + said.slice(1));
  const all = pick ? choicesIn(pick[2], !!pick[1]) : [];
  if (all.length) {
    const it = first(one(all, rand));
    return { text: one([`${it}.`, `${it}, I think.`, `${it}. That's my pick.`], rand), game: over(said), moves: ["nod"], choices: ["Pick again"] };
  }
  if (/^(?:yes or no|(?:ask )?(?:the )?(?:magic )?(?:8|eight)[ -]?ball\b.*)$/.test(s)) return { text: one(YES_NO, rand), game: over("yes or no"), moves: ["think"], choices: ["Again"] };
  if (jokes && JOKE_ASKED.test(s)) {
    const last = game?.kind === "again" ? game.told : undefined;
    const joke = one(JOKES.filter((j) => j !== last), rand);
    return { text: joke, game: over("tell me a joke", joke), moves: ["laugh"], late: true, choices: ["Another one"] };
  }
  return count(s);
}
