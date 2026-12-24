// Lens Buddy: what was said, without the words around it that say nothing.

/** A sentence without the words around it that say nothing: "please", "can you", "again". */
export const bare = (say: string): string =>
  say
    .toLowerCase()
    .replace(/[.!?]+$/, "")
    .replace(/^(please|can you|could you|now)\s+/, "")
    .replace(/,?\s+(for me|again|please)$/, "")
    .trim();
