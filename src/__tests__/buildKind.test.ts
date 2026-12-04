import { describe, expect, test } from "bun:test";
import { buildKind } from "../report/buildKind";

describe("About says which Lens is running", () => {
  test("main-channel builds are the Dev build", () => {
    expect(buildKind("0.5.2-main.104")?.label).toBe("Dev build");
  });
  test("plain versions are releases", () => {
    expect(buildKind("0.5.1")?.label).toBe("Release");
  });
  test("other pre-release numbers are test builds, and no version says nothing", () => {
    expect(buildKind("0.6.0-rc.1")?.label).toBe("Test build");
    expect(buildKind(null)).toBeNull();
  });
});
