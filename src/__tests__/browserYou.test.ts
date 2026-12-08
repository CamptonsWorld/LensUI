// The picture at the top of the Lens Browser pane: who it shows (src/browser/you.ts).
import { describe, expect, test } from "bun:test";
import { initialsOf, youOf } from "../browser/you";

describe("youOf", () => {
  test("the Windows account, with its picture and initials", () => {
    expect(youOf({ name: "Ada Lovelace", initials: "AL", picture: "data:image/png;base64,AA" })).toEqual({ name: "Ada Lovelace", initials: "AL", picture: "data:image/png;base64,AA", source: "windows" });
  });
  test("a Lens ID profile wins, and borrows the Windows picture when it has none", () => {
    const y = youOf({ name: "Win Name", initials: "WN", picture: "data:image/png;base64,AA" }, { name: "Lens Name" });
    expect(y.name).toBe("Lens Name");
    expect(y.initials).toBe("LN");
    expect(y.picture).toBe("data:image/png;base64,AA");
    expect(y.source).toBe("lens-id");
  });
  test("no account: You, with the person icon", () => {
    expect(youOf(null)).toEqual({ name: "You", initials: "", picture: null, source: "none" });
  });
  test("odd pictures are ignored", () => {
    expect(youOf({ name: "A", initials: "A", picture: "javascript:alert(1)" }).picture).toBeNull();
  });
  test("initials from one or more names", () => {
    expect(initialsOf("ada")).toBe("A");
    expect(initialsOf("  Ada  Lovelace King ")).toBe("AK");
    expect(initialsOf("")).toBe("");
  });
});
