import { describe, expect, test } from "bun:test";
import { ATTACHMENTS, KINDS, LOG_BUNDLE, canSend, emptyRequest, kindOf, openNote } from "../report/model";
import { FOUNDER, LENS_LINKS } from "../report/founder";
import { getPage } from "../settings/registry";

describe("report a problem", () => {
  test("a new report attaches versions, log and crash, not settings or self-test", () => {
    const r = emptyRequest();
    expect(r.includeSystem && r.includeLog && r.includeCrash).toBe(true);
    expect(r.includeSettings || r.includeSelfTest).toBe(false);
  });

  test("every attachment has a toggle and plain words", () => {
    const keys = ATTACHMENTS.map((a) => a.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const a of ATTACHMENTS) {
      expect(a.key in emptyRequest()).toBe(true);
      expect(a.label.length).toBeGreaterThan(3);
    }
  });

  test("needs a few words before it can be sent", () => {
    expect(canSend(emptyRequest())).toBe(false);
    expect(canSend({ ...emptyRequest(), whatHappened: "   " })).toBe(false);
    expect(canSend({ ...emptyRequest(), whatHappened: "Dock froze" })).toBe(true);
  });

  test("says what will happen when the report is long", () => {
    const base = { title: "t", text: "x", issueUrl: "https://github.com/CamptonsWorld/LensUI/issues/new?title=t" };
    expect(openNote({ ...base, needsPaste: true })).toContain("clipboard");
    expect(openNote({ ...base, needsPaste: false })).toContain("Nothing is sent");
    expect(openNote(null)).toBe("");
  });

  test("a problem, an idea and feedback each have their own words; ideas attach only the versions", () => {
    expect(KINDS.map((k) => k.id)).toEqual(["problem", "idea", "feedback"]);
    for (const k of KINDS) expect(k.ask.length && k.placeholder.length && k.send.length).toBeTruthy();
    const idea = emptyRequest("idea");
    expect(idea.kind).toBe("idea");
    expect(idea.includeSystem).toBe(true);
    expect(idea.includeLog || idea.includeCrash || idea.includeSettings || idea.includeSelfTest).toBe(false);
    expect(emptyRequest().kind).toBe("problem");
    expect(kindOf("nonsense").id).toBe("problem");
  });

  test("Export logs explains every file it writes", () => {
    const names = LOG_BUNDLE.map(([f]) => f);
    for (const f of ["system.txt", "session-log.txt", "lens.log", "settings.txt", "crashes/", "README.txt"]) expect(names).toContain(f);
  });

  test("Help & Feedback has the report, troubleshoot, idea and About Lens sections", () => {
    const p = getPage("about");
    expect(p.label).toBe("Help & Feedback");
    const ids = p.sections.map((s) => s.id);
    for (const id of ["report", "feedback", "troubleshoot", "aboutlens"]) expect(ids).toContain(id);
  });

  test("the founder's line is one sentence with a link to campton.live, and every About link is https", () => {
    expect(FOUNDER.hello).toContain("Campton");
    expect(FOUNDER.line.split(". ").length).toBe(1);
    expect(FOUNDER.site).toBe("https://campton.live");
    for (const [, url] of LENS_LINKS) expect(url.startsWith("https://")).toBe(true);
  });
});
