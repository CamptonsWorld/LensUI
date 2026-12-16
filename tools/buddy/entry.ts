// What a plain page gets as window.LensBuddy (tools/buddy/build.mjs): the way to put a Buddy in a
// box, its two bodies and its hair, the ready looks (and the ones shown while some are held back) and shapes, what it can wear, and the reader for a shared Buddy.
import { mountBuddy } from "../../src/buddy/embed";
import { LOOKS, SHOWN_LOOKS } from "../../src/buddy/looks";
import { MOVES } from "../../src/buddy/moves";
import { SHAPE_PRESETS } from "../../src/buddy/render/shape";
import { readBuddyCode, rollStyle } from "../../src/buddy/share";
import { BODY_COPY, BUDDY_NAME, readStyle, styleFor, withLook } from "../../src/buddy/style";
import { HAIR_COPY } from "../../src/buddy/studio/model";
import { SLOT_COPY, WEAR } from "../../src/buddy/wear";

const api = { mount: mountBuddy, styleFor, readStyle, withLook, rollStyle, readBuddyCode, LOOKS, SHOWN_LOOKS, MOVES, WEAR, SLOT_COPY, SHAPE_PRESETS, BODY_COPY, HAIR_COPY, BUDDY_NAME };
(globalThis as unknown as { LensBuddy: typeof api }).LensBuddy = api;
