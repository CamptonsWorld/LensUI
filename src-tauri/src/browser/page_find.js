// Lens Browser's find in page: the pure part (docs/plans/find-and-share.md).
//
// The page agent (page_agent.js) walks the page's visible text once per query and hands it here as
// chunks (one per text node, null where a block ends). `search` returns every match as a pair of
// [chunk, offset] points, so the page agent can turn each one into a Range and paint them all with
// the CSS Custom Highlight API: no DOM wrapping, so React and other frameworks never see a change.
// Matching follows Chrome: case-insensitive unless asked, runs of white space count as one space,
// and a match never runs across a block boundary (a heading and the paragraph under it).
// Classic script (no imports/exports), ASCII only: attaches a frozen globalThis.LensPageFind.
// Also loaded by bun tests (src/__tests__/pageFind.test.ts).
(function (root) {
  "use strict";
  if (root.LensPageFind) return;

  const MAX_MATCHES = 1000;
  const BREAK = "\u0000";
  const WS = /\s/;

  // One char in, one char out, so offsets line up ("I" with a dot lowercases to two chars).
  const fold = (ch, matchCase) => {
    if (matchCase) return ch;
    const l = ch.toLowerCase();
    return l.length === 1 ? l : ch;
  };

  /** The query as the matcher sees it: trimmed, inner white space as one space, folded. */
  function needle(query, matchCase) {
    const q = String(query || "").replace(/\s+/g, " ").trim();
    let out = "";
    for (const ch of q) out += ch.length === 1 ? fold(ch, matchCase) : ch;
    return out;
  }

  /**
   * chunks: array of strings (text nodes) and nulls (block boundaries).
   * Returns { matches: [{ start: [chunk, offset], end: [chunk, offset] }], capped }.
   * `end` is exclusive and points into the chunk that holds the match's last character.
   */
  function search(chunks, query, opts) {
    const o = opts || {};
    const matchCase = !!o.matchCase;
    const max = o.max > 0 ? o.max : MAX_MATCHES;
    const q = needle(query, matchCase);
    if (!q) return { matches: [], capped: false };
    // The page's text with white space collapsed, and where each of its chars came from.
    let hay = "";
    const fromChunk = [];
    const fromOff = [];
    let space = true; // a block starts as if after a space, so leading white space is dropped
    for (let ci = 0; ci < chunks.length; ci++) {
      const c = chunks[ci];
      if (c === null || c === undefined) {
        if (hay && hay[hay.length - 1] !== BREAK) {
          if (hay[hay.length - 1] === " ") { hay = hay.slice(0, -1); fromChunk.pop(); fromOff.pop(); }
          hay += BREAK; fromChunk.push(ci); fromOff.push(0);
        }
        space = true;
        continue;
      }
      const s = String(c);
      for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if (WS.test(ch)) {
          if (space) continue;
          space = true;
          hay += " ";
        } else {
          space = false;
          hay += fold(ch, matchCase);
        }
        fromChunk.push(ci);
        fromOff.push(i);
      }
    }
    const matches = [];
    let at = hay.indexOf(q);
    while (at >= 0) {
      if (matches.length >= max) return { matches, capped: true };
      const last = at + q.length - 1;
      matches.push({ start: [fromChunk[at], fromOff[at]], end: [fromChunk[last], fromOff[last] + 1] });
      at = hay.indexOf(q, at + q.length);
    }
    return { matches, capped: false };
  }

  /** The next match from `index` (0-based), wrapping at either end. -1 when there are none. */
  function step(index, total, back) {
    if (!(total > 0)) return -1;
    if (!(index >= 0)) return back ? total - 1 : 0;
    return back ? (index - 1 + total) % total : (index + 1) % total;
  }

  /** What the find bar says: "3 of 12", "1000+ matches" style caps, "No matches". */
  function label(index, total, capped) {
    if (!(total > 0)) return "No matches";
    const of = capped ? total + "+" : String(total);
    return index >= 0 ? index + 1 + " of " + of : of + (total === 1 && !capped ? " match" : " matches");
  }

  root.LensPageFind = Object.freeze({ search, step, label, needle, MAX_MATCHES });
})(typeof globalThis !== "undefined" ? globalThis : this);
