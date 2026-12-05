// Small fixes from the 2026-12-05 wide scan: words people read instead of code's.
import { describe, expect, test } from "bun:test";
import { argLabel, argValue } from "../command/cards/Cards";
import { friendlyError } from "../coreapps/models/load";

describe("approval card arguments", () => {
  test("keys read as words, booleans as Yes/No", () => {
    expect(argLabel("hide_dock_badges")).toBe("Hide dock badges");
    expect(argLabel("dnd")).toBe("Do not disturb");
    expect(argLabel("maxItems")).toBe("Max items");
    expect(argValue(true)).toBe("Yes");
    expect(argValue(false)).toBe("No");
    expect(argValue("C:\\a")).toBe("C:\\a");
    expect(argValue(3)).toBe("3");
  });
});

describe("friendlyError", () => {
  test("a slip in Lens's own code never reaches people as a TypeError", () => {
    expect(friendlyError("TypeError: Cannot read properties of null (reading 'id')")).toBe("Something went wrong. Try again.");
    expect(friendlyError("x.map is not a function")).toBe("Something went wrong. Try again.");
  });
  test("a backend sentence still comes through", () => {
    expect(friendlyError("Error: That folder no longer exists.")).toBe("That folder no longer exists.");
  });
});
