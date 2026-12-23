// What Buddy remembers, on show in the studio and in Settings (src/buddy/studio/MemoryList.tsx).
import { describe, expect, test } from "bun:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryList } from "../buddy/studio/MemoryList";
import { TALK_COPY } from "../buddy/studio/model";

const html = (memory: string[]) => renderToStaticMarkup(<MemoryList memory={memory} onChange={() => {}} />);

describe("what Buddy remembers, on show", () => {
  test("every line is there, each with its own key to take it out, and one key for all of them", () => {
    const page = html(["You like tea", 'Your cat is called "Pixel"']);
    expect(page.match(/<li>/g)).toHaveLength(2);
    expect(page).toContain("You like tea");
    expect(page).toContain('aria-label="Forget &quot;You like tea&quot;"');
    expect(page).toContain(TALK_COPY.memoryClear);
  });

  test("with nothing to remember there is no list and no key, only how to tell it something", () => {
    const page = html([]);
    expect(page).not.toContain("<ul");
    expect(page).not.toContain("<button");
    expect(page).toContain(TALK_COPY.memoryLine.replaceAll('"', "&quot;").replaceAll("'", "&#x27;"));
  });
});
