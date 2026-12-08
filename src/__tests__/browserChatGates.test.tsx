// The chat shows "This task can" only when you open it or a task runs (2026-12-08). The safety
// gates behind it are exactly as before: same tiers, same Ask first / Blocked / Never.
import { describe, expect, test } from "bun:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { actRequest, DEFAULT_CAPS } from "../browser/api";
import { CAP_ROWS, TaskCan, taskCanBrief } from "../browser/ApprovalCard";
import { answersIn, brainOf } from "../browser/brain";
import { awayLine, openedLine } from "../browser/AgentPanel";

const src = (f: string) => readFileSync(join(import.meta.dir, "..", "browser", f), "utf8");

describe("the gates still apply", () => {
  test("a task starts with the same permissions: read, search, fill in; submit asks first; never pays", () => {
    expect(DEFAULT_CAPS).toEqual({ readPage: true, search: true, navigate: true, fillForms: true, submit: true, payments: false });
    expect(taskCanBrief(DEFAULT_CAPS)).toBe("read, search, fill forms · asks before submitting");
  });
  test("the tiers read the same: Ask first, Blocked behind a hold, Never for sign-ins", () => {
    expect(CAP_ROWS.map((r) => [r.key, r.note ?? ""])).toEqual([
      ["readPage", ""], ["search", ""], ["fillForms", ""], ["submit", "Ask first"], ["payments", ""], ["logins", "Never"],
    ]);
    const open = renderToStaticMarkup(<TaskCan caps={DEFAULT_CAPS} onChange={() => {}} open />);
    expect(open).toContain("Blocked");
    expect(open).toContain("Never");
    expect(open).toContain("Ask first");
    expect(open).toMatch(/type="checkbox"[^>]*disabled/);
  });
  test("every page step still goes to Lens Core with the task's permissions and waits for an OK", () => {
    expect(actRequest({ element: 41, action: { kind: "click" } as never, caps: DEFAULT_CAPS }).caps).toEqual(DEFAULT_CAPS);
    const panel = src("AgentPanel.tsx");
    expect(panel).toContain("agentAct({ element, action, caps })");
    expect(panel).toContain("agentAct({ element, action, caps, approvalToken: res.approvalToken })");
    expect(panel).toContain('res.decision.risk === "blocked"');
    expect(panel).toMatch(/<ApprovalCard[\s\S]*onApprove/);
  });
});

describe("nothing opens by itself", () => {
  test("closed by default; in plain chat only a quiet shield shows", () => {
    const quiet = renderToStaticMarkup(<TaskCan caps={DEFAULT_CAPS} onChange={() => {}} quiet />);
    expect(quiet).not.toContain("lb-can-rows");
    expect(quiet).not.toContain("This task can</span>");
    expect(quiet).toContain('aria-label="What a task can do"');
    const running = renderToStaticMarkup(<TaskCan caps={DEFAULT_CAPS} onChange={() => {}} />);
    expect(running).toContain("This task can");
    expect(running).not.toContain("lb-can-rows");
  });
  test("no button in the chat box can take Enter from Send", () => {
    // Enter in a form presses its first submit button: every other button there is type="button".
    const html = renderToStaticMarkup(<TaskCan caps={DEFAULT_CAPS} onChange={() => {}} open />);
    for (const b of html.match(/<button[^>]*>/g) ?? []) expect(b).toContain('type="button"');
    const composer = src("ask/AskComposer.tsx");
    const form = composer.slice(composer.indexOf("<form\n        className={`lb-compose"), composer.indexOf("</form>", composer.indexOf("lb-compose")));
    for (const b of form.match(/<button[^>]*>/g) ?? []) expect(b).toMatch(/type=/);
    for (const chip of composer.match(/<button[^>]*aria-label=("Leave this page out"|\{`Leave)[^>]*>/g) ?? []) expect(chip).toContain('type="button"');
  });
  test("a new chat starts with nothing attached", () => {
    const composer = src("ask/AskComposer.tsx");
    expect(composer).toContain("const [page, setPage] = useState(false);");
    expect(composer).not.toContain("setPage(true)");
    expect(src("AgentPanel.tsx")).toContain("send({ text: next.text, refs: [], page: false })");
  });
});

describe("answers that live in the Claude app", () => {
  const prov = (over: object) => ({ id: "claude", kind: "claude", label: "Claude app (your Claude plan)", available: true, model: "claude-app", is_local: false, needs_key: false, has_key: false, ...over });
  const st = (p: object) => ({ active: "claude", privacy: "local_only", providers: [p] }) as never;
  test("Lens Magic through the Claude app or Claude Code answers there; a key answers here", () => {
    expect(answersIn(st(prov({})), "")).toBe("app");
    expect(answersIn(st(prov({ model: "claude-code" })), undefined)).toBe("code");
    expect(answersIn(st(prov({ needs_key: true, has_key: true, model: "claude-sonnet" })), "")).toBeNull();
    // The browser's own pick wins over Lens Magic.
    expect(answersIn(st(prov({})), "local")).toBeNull();
    expect(answersIn(null, "claude-code")).toBe("code");
    expect(brainOf(st(prov({})), "", {})).toEqual({ ready: true, name: "Claude app", local: false, handoff: true });
  });
  test("the chat says so in one plain line", () => {
    expect(openedLine("app")).toBe("Opened in Claude with your question typed. Press Enter there to send it.");
    expect(openedLine("code")).toContain("Claude Code");
    expect(awayLine("app")).toMatch(/^Your questions open in the Claude app, so replies don't show up here\./);
  });
});
