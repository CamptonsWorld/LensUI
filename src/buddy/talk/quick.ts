// Lens Buddy: what it can answer with no AI at all, but for its moves (moving.ts): where to stand, how
// big to be, a clip or a sticker of itself, words about the talk, and a few plain ones when the
// built-in brain is the one chosen, which knows commands and sums and can't hold a talk.
import type { ClipAct, ClipKind, ClipWish } from "../clip";
import type { DeskSide } from "../deskLife";
import { DESK_SIZES, type DeskSize, nextSize } from "../deskSize";
import { asWritten, bare } from "./bare";
import { moveNamed } from "./moving";

/** Said at the end of a day. Asked after the plain commands, so a routine of that name still runs. */
export const goodNight = (say: string): boolean => /^(good ?night|night night|sleep (well|tight))$/.test(bare(say));

const DESKTOP = "(?:(?:out |over |up )?(?:on|onto|to) (?:my|the) desktop)";
/** Being there already, some of this means more ("come back", going.ts). */
const OUT = new RegExp(`^(?:come (?:on )?(?:out|back)(?: here| now)?|(?:come|go|get|stand|sit|live|stay|walk|hop|jump) ${DESKTOP}|come out ${DESKTOP})$`);
const AWAY = /^(?:(?:go|move|step) away|go home|hide(?: yourself)?|put yourself away|leave(?: (?:my|the) desktop)?|(?:get|go) off (?:my|the) (?:desktop|screen))$/;
const HOUR = /^(?:go away|hide(?: yourself)?|leave|rest) for (?:an|one|1) hour$/;
const FILM = "(?:(?:my|the) )?(?:screen )?(?:recordings?|screenshots?|videos?)";
const FILMED = new RegExp(`^(?:show(?: yourself| up)?|be|appear|stay) in ${FILM}$`);
const UNFILMED = new RegExp(`^(?:(?:hide|stay|keep)(?: yourself)? (?:from|out of)|(?:dont|don't|do not) (?:show(?: up)?|be|appear) in) ${FILM}$`);

/** Asked to stand on the desktop, or to go from it (for good, or for an hour), or about recordings. */
export function deskAsked(say: string): "out" | "away" | "hour" | "filmed" | "unfilmed" | null {
  const s = bare(say);
  if (FILMED.test(s)) return "filmed";
  if (UNFILMED.test(s)) return "unfilmed";
  return OUT.test(s) ? "out" : HOUR.test(s) ? "hour" : AWAY.test(s) ? "away" : null;
}

const GO = "(?:go (?:and )?|come )?";
const SEEN = `${GO}(?:peek|peep|pop up|lean)(?: out| up| in)?`;
const UNSEEN = `${GO}(?:hide|duck|crouch|get|stand|sit|wait|be|go)(?: yourself)?(?: down| out)?`;
const SCREEN = "(?: of (?:my|the) screen)?";
const OVER_DOCK = new RegExp(`^(?:${SEEN} (?:over|(?:from )?(?:behind|under|above)|from) (?:my|the) (?:dock|bottom${SCREEN})|${UNSEEN} (?:behind|under) (?:my|the) dock)$`);
const FROM_SIDE = new RegExp(`^(?:${SEEN}|${GO}(?:hide|duck)(?: yourself)?|come in) (?:(?:from |in from |at |to |on |behind |(?:a)?round )?(?:my|the) )(left|right)(?:[- ]hand)?(?: (?:side|edge|corner))?${SCREEN}$`);
const ROUND_A_CORNER = new RegExp(`^(?:${SEEN}|${GO}(?:hide|duck)(?: yourself)?) (?:from|behind|(?:a)?round) (?:the|a|an) (?:side|edge|corner)${SCREEN}$`);
const IN_THE_OPEN = /^(?:(?:come|get|step) (?:on )?out (?:from (?:there|(?:behind|under) (?:my|the) dock|(?:my|the) (?:side|edge|corner))|of (?:there|hiding)|in(?:to)? the open)|stop (?:peeking|peeping|hiding|ducking)|stand up(?: straight)?)$/;

/** Asked to peek out from an edge of the screen: from which, in the order to try them. None of them is back out into the open. */
export function peekAsked(say: string): readonly DeskSide[] | null {
  const s = bare(say);
  if (IN_THE_OPEN.test(s)) return [];
  if (OVER_DOCK.test(s)) return ["bottom"];
  const side = FROM_SIDE.exec(s)?.[1];
  if (side) return [side as DeskSide];
  return ROUND_A_CORNER.test(s) ? ["left", "right"] : null;
}

const ON_DESKTOP = / on (?:my|the) desktop$/;
const STEP = /^(?:(?:(?:be|get|grow|become|make yourself) )?(?:a (?:bit|little|lot|touch) |much |even |way )?(?:(bigger|larger)|smaller|tinier)|(grow)(?: (?:up|a bit|a little|a lot))?|shrink(?: (?:down|a bit|a little|a lot))?)$/;
const SIZED: Record<string, DeskSize["id"]> = { big: "large", large: "large", huge: "huge", massive: "huge", enormous: "giant", giant: "giant", gigantic: "giant", "as big as you can": "giant" };
/** On the stage these are a build of its own (restyle.ts), so here they need the desktop named. */
const SMALL = /^(?:small|little|tiny|as small as you can)$/;
const OWN_SIZE = /^(?:(?:be|go back to|get back to) your|back to your) (?:usual|normal|own|first) size$|^(?:usual|normal) size$/;

/** Asked to be another size on the desktop, where it is `big` now: that size, which can be the same at the end of them. */
export function sizeAsked(say: string, big: number): DeskSize | null {
  const all = bare(say), s = all.replace(ON_DESKTOP, "");
  const step = STEP.exec(s);
  if (step) return nextSize(big, !!(step[1] || step[2]));
  if (OWN_SIZE.test(s)) return big === 1 ? null : DESK_SIZES[1];
  const [, to = ""] = /^(?:be|get|become|make yourself|grow) (?:a |really |very )?(.+)$/.exec(s) ?? [];
  const id = Object.hasOwn(SIZED, to) ? SIZED[to] : s !== all && SMALL.test(to) ? "small" : null;
  return DESK_SIZES.find((d) => d.id === id) ?? null;
}

/** What was said to it, without calling it: "hey Pip, open Notepad" is "open Notepad". It is Buddy by any name. */
export function withoutName(say: string, name: string): string {
  const called = `(?:${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}|buddy)`;
  const rest = say
    .replace(new RegExp(`^(?:ask|tell|get)\\s+${called}\\s+to\\s+`, "i"), "")
    // "Pip is my cat" is about a Pip. "Pip open Notepad", heard with no comma, is said to it.
    .replace(new RegExp(`^(?:(?:hey|hi|ok|okay|yo|hello)[, ]+)?${called}(?:[,.!:]+\\s*|\\s+(?!(?:is|was|has|had|and|or|are|were|will|would|isn't|hasn't)\\b))`, "i"), "")
    .replace(new RegExp(`,\\s*${called}([.!?]*)$`, "i"), "$1");
  return rest.trim() || say;
}

/** What the built-in brain says to anything that isn't a command. */
export function quickReply(say: string, name: string, acts: boolean, person = ""): string {
  const s = bare(say);
  if (/^(hi|hello|hey|good (morning|afternoon|evening))\b/.test(s)) return `${person ? `Hello, ${person}.` : `Hello. I'm ${name}.`} ${acts ? "Tell me what to do." : "It's good to see you."}`;
  if (/^(thanks|thank you|cheers)\b/.test(s)) return "Any time.";
  if (/your name|who are you|what are you/.test(s)) return `I'm ${name}, your Lens Buddy.`;
  if (/what can you do|^help\b/.test(s))
    return acts
      ? "I open apps, press buttons, type, read a window to you and change how Lens looks. Ask me how to do something in Lens, or say \"show me around\" for a tour, or \"stretch with me\" for a break. Say \"remember that as\" and a name, and I'll do it all again when you say the name."
      : "I can wave, dance, do sums and stretch with you. Turn on \"Do things on this PC\" in the Voice panel and I can use your apps too.";
  return acts
    ? "I didn't catch a command in that. Try \"open Notepad\" or \"click Save\". To talk about anything, pick another brain in the Voice panel."
    : "The built-in brain only knows a few words. Pick another one in the Voice panel and we can talk about anything.";
}

/** A few words about the talk itself: put the last thing back, say it again, show it, do it, or that is all. */
export function wordFor(say: string): "undo" | "again" | "show" | "do" | "clear" | "forget" | "stop" | null {
  const s = say.toLowerCase().replace(/[.!?,]+/g, "").replace(/^(please|ok|okay|no|thanks)\s+/, "").replace(/\s+(please|thanks|thank you)$/, "").trim();
  if (/^(undo|undo (that|it)|take (that|it) back|put (that|it) back)$/.test(s)) return "undo";
  if (/^(again|say (that|it) again|repeat that|what did you say)$/.test(s)) return "again";
  if (/^(show me( (that|it|where( it is| that is)?|how))?|where is (it|that)|point (to|at) (it|that))$/.test(s)) return "show";
  if (/^(yes|yeah|yep|sure|go ahead|do (it|that)( for me)?|yes do (it|that)( for me)?)$/.test(s)) return "do";
  if (/^forget (this|our) (talk|chat|conversation)$/.test(s)) return "clear";
  if (/^forget (that|it)$/.test(s)) return "forget";
  if (/^(stop|stop (it|talking|listening)|(be )?quiet|silence|hush|shush|shut up|enough|never ?mind|that'?s (all|it|enough)|that is all|nothing( else)?|bye|goodbye)$/.test(s)) return "stop";
  return null;
}

/** Whether this can be to something Lens is about to do. Lens Core has the last word (`stop_typed` in tellme/watch.rs). */
export const callsOff = (say: string): boolean => /^(?:stop|cancel|abort|wait|no|don'?t|do not|not now|never ?mind)\b/.test(bare(say));

const TALK = "(?:this|our|the) (?:whole )?(?:talk|chat|conversation)";
const COPIES = new RegExp(`^copy (?:(your|that|the|the last) (?:answer|reply)|(what you (?:just )?said)|${TALK}|everything we(?:'ve)? said)(?: to (?:my|the) clipboard)?$`);
const SAVES = new RegExp(`^(?:save|keep|download|export) ${TALK}(?: (?:as (?:text|a file|a text file)|to a file))?$`);

/** "Copy this talk", "copy your answer", "save this talk". "Copy that" could be about a program, so it is left alone. */
export function copyAsked(say: string): "talk" | "answer" | "save" | null {
  const s = bare(say);
  if (SAVES.test(s)) return "save";
  const m = COPIES.exec(s);
  return m ? (m[1] || m[2] ? "answer" : "talk") : null;
}

const MAKES = "(?:make|create|record|film|take|save|export)(?: me)? (?:a|another) (?:(?:short|little|quick) )?";
const YOU = "(?:of|with) (?:you|yourself)";
/** The Buddies that are kept, too. "My friends" are people, so those are left alone. */
const ALL = "(?:of|with) (?:you all|all of you|you lot|yourselves|everyone|everybody|(?:you and )?(?:all )?(?:your (?:friends|buddies)|(?:my|the) (?:other )?buddies|the others)|the (?:whole )?(?:group|gang|family))";
const CLIPS = new RegExp(`^${MAKES}(?:(group) clip|clip(?: (${ALL})| (${YOU}))?)(?: (.+))?$`);
/** "A video" alone could be one of the screen. Of the Buddy, it is a clip. */
const FILMS = new RegExp(`^(?:${MAKES}(?:(group )?(?:video|movie|film|animation)) (?:(${ALL})|${YOU})|(?:film|record) (?:(yourselves|all of you)|yourself))(?: (.+))?$`);
/** "A picture" alone could be one of the screen as well, or of anything. */
const PICTURE = "(?:picture|photo|photograph|pic|portrait|snapshot|selfie)";
const PICTURES = new RegExp(`^(?:(?:${MAKES})?(group) ${PICTURE}(?: (?:${ALL}|${YOU}))?|${MAKES}(?:selfie(?: (${ALL}))?|${PICTURE} (?:(${ALL})|${YOU})))(?: (.+))?$`);
/** Which of its moves it is to do in one: any of them, or once round. It nods off in one, and doesn't sleep. */
function actIn(words: string | undefined): ClipAct | null {
  // "A sticker of a hug", "a clip of your moonwalk".
  const doing = words?.replace(/^of (?=(?:an?|the|your) )/, "");
  if (!doing) return null;
  if (/^(turn(ing)?( (a)?round)?|from (every|all) sides?)$/.test(doing)) return "round";
  const move = moveNamed(doing);
  return move === "sleep" ? "doze" : move;
}

const STICKERS = new RegExp(`^(?:(?:make|create|save|export|copy)(?: me)? (?:(?:an?|another|some) )?(?:(.+) )?(stickers?|emojis?|emotes?|gifs?)(?: (?:(${ALL})|(${YOU})))?(?: (.+))?|turn (?:(yourselves|all of you)|yourself) into an? (?:(.+) )?(sticker|emoji|emote|gif))$`);
/** What is on a sticker: everything after "that says". */
const SAYS = /^(.*?),?\s+(?:(?:that|which) (?:says|reads)|saying|with(?: the)? words?)[:,]?\s+(.+)$/i;
/** Where one goes. Slack and Teams have no stickers of their own, so there it is pasted. */
const GOES = /\b(?:for|on|in|to use in) (discord|slack|teams|(?:a|the|my) chat)\b/;
/** As many letters as fit on one: WORDS_MAX in clip.ts, which would bring all of the drawing along. */
const WORDS = 60;
/** What people put on one, said before the word itself: "a thank you sticker". */
const GREETS =
  /^(?:thanks|thank you|sorry|welcome|congratulations|congrats|well done|good job|good luck|happy birthday|happy new year|merry christmas|good morning|good night|hello|hi|bye|goodbye|see you|lol|yes|no|ok|okay|oops|wow|i love you|love you|miss you|get well soon|on my way|nailed it|no problem|sounds good|let'?s go)$/;
/** What it does with its words, where nobody said. The first that fits. */
const FITS: readonly (readonly [RegExp, ClipAct])[] = [
  [/\b(thanks?|thank you|sorry|you'?re welcome|no problem)\b/, "bow"],
  [/\b(ha(ha)+|he(he)+|lol|lmao)\b/, "laugh"],
  [/\b(congrat\w*|well done|good job|(nice|great|good) work|bravo)\b/, "clap"],
  [/\b(kiss(es)?|mwah|xx+)\b/, "kiss"],
  [/\b(hugs?|(miss|thinking of) you|get well|feel better)\b/, "hug"],
  [/\b(love|xoxo|valentine'?s?)\b/, "heart"],
  [/\b(nailed it|too easy|gg|boom|mic drop)\b/, "dab"],
  [/\b(happy|merry|yay|hooray|(did|made) it|we won|let'?s go|party|good luck)\b/, "cheer"],
  [/\b(oops|oh no|ugh|doh|not again|my bad|seriously)\b/, "facepalm"],
  [/\b(on my way|omw|(running )?late|brb|coming|hurry)\b/, "run"],
  [/\b(shh+|secrets?|quiet|don'?t tell)\b/, "shush"],
  [/\b((good ?)?night|sleepy|tired|zz+|coffee|mondays?)\b/, "yawn"],
  [/\b(morning|rise and shine|wake up)\b/, "stretch"],
  [/\b(no idea|who knows|idk|dunno|don'?t know|whatever|not sure|maybe)\b/, "shrug"],
  [/\b(wow|omg|whoa|no way|wait what)\b|^(what|huh)\b[?!]*$/, "surprised"],
  [/\b(hmm+|let me think)\b/, "think"],
  [/\b((yes|aye|ok|okay) (boss|chef|sir|captain)|on it|roger)\b/, "salute"],
  [/\b(strong|you can do it|(you'?ve )?got this|gym)\b/, "flex"],
  [/\b(fridays?|weekend)\b/, "disco"],
  [/\b(yes|yep|yup|ok|okay|sure|deal|got it|agreed|approved|will do|(sounds|looks) good|perfect|nice)\b/, "thumbsUp"],
  [/\b(no|nope|never)\b/, "shake"],
  [/\b(this way|over (here|there)|look here|see this)\b/, "point"],
];

const fitting = (words: string): ClipAct | null => FITS.find(([fits]) => fits.test(words.toLowerCase()))?.[1] ?? null;

/** "Make a sticker of you clapping that says well done", "make an emoji", "turn yourself into a GIF". */
function stickerAsked(say: string): ClipWish | null {
  const [, head = say, said = ""] = SAYS.exec(say.trim()) ?? [];
  const s = bare(head), where = GOES.exec(s)?.[1], m = STICKERS.exec(s.replace(GOES, "").replace(/ {2,}/g, " ").trim());
  if (!m) return null;
  const what = m[2] ?? m[8], everyone = !!(m[3] || m[6]), itself = everyone || !!(m[4] || !m[2]);
  // "A moving sticker", "a Discord sticker", "a thank you sticker", "a waving emoji". "A cat sticker" is about something else.
  const how = (m[1] ?? m[7] ?? "").replace(/\b(?:moving|animated|little|small|discord|slack|teams|new)\b ?/g, "").trim();
  const greets = GREETS.test(how) ? how : "", act = actIn(m[5]) ?? actIn(how);
  if ((how && !greets && !actIn(how)) || (m[5] && !actIn(m[5]) && !itself)) return null;
  // A GIF alone could be one of anything.
  if (/^gif/.test(what) && !itself && !act && !greets) return null;
  const words = asWritten(said || greets).slice(0, WORDS);
  return {
    kind: "sticker",
    act: act ?? fitting(words),
    everyone,
    goes: /^emo/.test(what) ? "emoji" : /^sticker/.test(what) && (where === "discord" || /\bdiscord\b/.test(m[1] ?? m[7] ?? "")) ? "discord" : "chat",
    ...(words ? { words } : {}),
  };
}

/** "… of you holding a sign that says thanks": what it is of, and what is on the sign. */
const HOLDS_SIGN = /^(.+?),? (?:(?:holding|carrying)(?: up)?|with) (?:an?|your|the) (?:sign|placard)(?:,? (?:(?:that|which) (?:says|reads)|saying|reading|with(?: the)? words?)[:,]? (.+))?$/i;
/** "… that says thanks on a sign". */
const ON_SIGN = /^(.+) (?:up )?on (?:an?|your|the) sign[.!?]*$/i;

/** One in which it holds a sign, with the words on that. */
function signedAsked(say: string): ClipWish | null {
  const whole = say.trim(), [, of, said = ""] = HOLDS_SIGN.exec(whole) ?? [], on = of ? null : ON_SIGN.exec(whole);
  const wish = of || on ? clipAsked(of ?? on![1]) : null;
  if (!wish) return null;
  const words = asWritten(said).slice(0, WORDS) || wish.words;
  return { ...wish, act: wish.act ?? (words && wish.kind === "sticker" ? fitting(words) : null), sign: true, ...(words ? { words } : {}) };
}

/** "Make a clip of you dancing", "take a group picture", "make a sticker": what was asked for, or null where it wasn't that. */
export function clipAsked(say: string): ClipWish | null {
  const signed = signedAsked(say) ?? stickerAsked(say);
  if (signed) return signed;
  const s = bare(say);
  const clip = CLIPS.exec(s);
  if (clip) {
    const [, group, all, you, doing] = clip, act = actIn(doing);
    // "Make a clip of the match" is about something else.
    return doing && !act && !(group || all || you) && !/^(to|for) /.test(doing) ? null : { kind: "clip", act, everyone: !!(group || all) };
  }
  const film = FILMS.exec(s);
  if (film) return { kind: "clip", act: actIn(film[4]), everyone: !!(film[1] || film[2] || film[3]) };
  const picture = PICTURES.exec(s);
  // "Take a selfie with me" can't be done: it has no camera.
  if (!picture || /^with me\b/.test(picture[4] ?? "")) return null;
  return { kind: "picture", act: actIn(picture[4]), everyone: !!(picture[1] || picture[2] || picture[3]) };
}

const KEY_FOR: Record<ClipKind, string> = { clip: "Make a clip", picture: "Save a picture", sticker: "Make a sticker" };
const STICKER_LINES = {
  chat: "Copy it, then paste it in a chat.",
  discord: "Save it, then add it to your server in Discord.",
  emoji: "Save it, then add it as an emoji in Slack, Teams or Discord.",
} as const;

/** What it says to that. `others`: there is someone else to be in it. `here`: the panel for it is open now. */
export function clipLineFor({ kind, everyone, goes = "chat" }: ClipWish, others: boolean, here: boolean): string {
  if (!here) return `Open my studio for that. It's under Your Buddies and sharing › ${everyone && others && kind !== "sticker" ? "Group picture" : KEY_FOR[kind]}.`;
  if (everyone && !others) return "It's only me so far. Keep another Buddy, and we'll both be in it.";
  const lead = everyone ? "Here we all are." : "Here it is.";
  return `${lead} ${kind === "sticker" ? STICKER_LINES[goes] : `Pick what's behind ${everyone ? "us" : "me"}, then save it.`}`;
}

/** "remember that as morning": the name to keep what was just done under. `last`: only the last thing. */
export function keepAsked(say: string): { name: string; last: boolean } | null {
  const m = /^(?:please )?(?:(?:remember|save|keep) (this|that|it|these|those|all of that|the last one)(?: as(?: a routine)?(?: called| named)?| called| named)|call (that|this|those|the last one)) (.+)$/i.exec(
    say.trim().replace(/[.!?]+$/, ""),
  );
  const name = m?.[3].replace(/^["“']|["”']$/g, "").trim().slice(0, 40).trim();
  if (!m || !name) return null;
  return { name: name.charAt(0).toUpperCase() + name.slice(1), last: /last one/i.test(m[1] ?? m[2]) };
}
