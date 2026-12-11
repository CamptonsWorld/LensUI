import { describe, expect, test } from "bun:test";
import { releaseAge } from "../music/LibraryViews";

// The album page's age chip (ORION's reference, 12-09): recent releases read as "8 months ago",
// older ones and year-only dates as the year.
describe("releaseAge", () => {
  const now = Date.UTC(2026, 11, 9);
  test("recent full dates read as time ago", () => {
    expect(releaseAge("2026-04-01", now)).toBe("8 months ago");
    expect(releaseAge("2026-12-05", now)).toBe("4 days ago");
    expect(releaseAge("2026-11-01", now)).toBe("5 weeks ago");
    expect(releaseAge("2025-12-09", now)).toBe("A year ago");
  });
  test("old or partial dates read as the year", () => {
    expect(releaseAge("2020-06-18", now)).toBe("2020");
    expect(releaseAge("2022", now)).toBe("2022");
    expect(releaseAge("", now)).toBeNull();
  });
});
