// The Notes panel keeps what you type: it isn't reloaded over your typing when a tab changes
// somewhere, and it is written when the panel closes or the page changes, not only on blur.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { loadedNotes, NO_DRAFT, savedNotes, typedNotes, unsavedNotes } from "../browser/pageNotes";

const A = "https://a.test/page";

describe("page notes draft", () => {
  test("nothing to write until something was typed", () => {
    expect(unsavedNotes(NO_DRAFT)).toBe(null);
    expect(unsavedNotes(loadedNotes(A, "milk"))).toBe(null);
  });
  test("typed text is still owed to the page it was typed for", () => {
    const d = typedNotes(loadedNotes(A, "milk"), A, "milk and eggs");
    expect(unsavedNotes(d)).toEqual({ url: A, text: "milk and eggs" });
    expect(unsavedNotes(savedNotes(d))).toBe(null);
    // Clearing a note is a change too.
    expect(unsavedNotes(typedNotes(loadedNotes(A, "milk"), A, ""))).toEqual({ url: A, text: "" });
  });
  test("typing before the saved text arrived, or for another page, never lands on the wrong page", () => {
    expect(unsavedNotes(typedNotes(NO_DRAFT, A, "early"))).toBe(null);
    expect(unsavedNotes(typedNotes(loadedNotes(A, "milk"), "https://b.test/", "other"))).toBe(null);
  });
});

describe("the Notes panel in the frame", () => {
  const src = readFileSync(join(import.meta.dir, "../browser/BrowserSurface.tsx"), "utf8");
  test("saved notes load per page, never on every change to the tabs", () => {
    const at = src.indexOf("notesGet(url).then(");
    const effect = src.slice(at, src.indexOf("\n  }, [", at) + 40);
    expect(effect).toContain("}, [panel, live, url]);");
    expect(effect).not.toContain("view");
  });
  test("what was typed is written when the box goes away without a blur", () => {
    const at = src.indexOf("notesGet(url).then(");
    const effect = src.slice(at, src.indexOf("}, [panel, live, url]);", at));
    expect(effect).toContain("unsavedNotes(notesDraft.current)");
    expect(effect).toContain("notesSet(left.url, left.text)");
  });
});
