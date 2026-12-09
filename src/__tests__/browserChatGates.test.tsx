// "This task can" left the chat (2026-12-08, Campton: "get rid of this"). What a task may do now
// lives in Lens Browser's Settings › AI › Tasks on pages; the gates behind it are exactly as before:
// same tiers, same Ask first / Blocked / Never, and a step that needs your OK still asks on the
// task's approval card.
import { describe, expect, test } from "bun:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { actRequest, DEFAULT_CAPS, taskCapsOf } from "../browser/api";
import { CAP_ROWS, TaskCapsCard } from "../browser/ApprovalCard";
import { AiPanel } from "../browser/AiPanel";
import { PANES } from "../browser/settings/panes";
import { brainOf, chatEngine, magicOnPlan } from "../browser/brain";

const src = (f: string) => readFileSync(join(import.meta.dir, "..", "browser", f), "utf8");

describe("the gates still apply", () => {
  test("a task starts with the same permissions: read, search, fill in; submit asks first; never pays", () => {
    expect(DEFAULT_CAPS).toEqual({ readPage: true, search: true, navigate: true, fillForms: true, submit: true, payments: false });
    // Settings saved before Tasks on pages existed get the same defaults.
    expect(taskCapsOf(undefined)).toEqual(DEFAULT_CAPS);
    expect(taskCapsOf({ enabled: true } as never)).toEqual(DEFAULT_CAPS);
    expect(taskCapsOf({ taskCaps: { ...DEFAULT_CAPS, submit: false } } as never).submit).toBe(false);
  });
  test("the tiers read the same: Ask first, Blocked behind a hold, Never for sign-ins", () => {
    expect(CAP_ROWS.map((r) => [r.key, r.note ?? ""])).toEqual([
      ["readPage", ""], ["search", ""], ["fillForms", ""], ["submit", "Ask first"], ["payments", ""], ["logins", "Never"],
    ]);
    const html = renderToStaticMarkup(<TaskCapsCard caps={DEFAULT_CAPS} onChange={() => {}} />);
    expect(html).toContain("Ask first");
    expect(html).toContain("Never");
    expect(html).toContain(">Blocked</span>");
    expect(html).toContain('aria-label="Hold to let tasks ask before paying"');
    // Sign-ins have no switch at all.
    expect(html).not.toMatch(/aria-label="Sign in or type passwords"/);
    for (const label of ["Read this page", "Search the web", "Fill in forms", "Submit, book or send"]) expect(html).toContain(`role="switch" aria-checked="true" aria-label="${label}"`);
    const paying = renderToStaticMarkup(<TaskCapsCard caps={{ ...DEFAULT_CAPS, payments: true }} onChange={() => {}} />);
    expect(paying).toContain("Card numbers are never typed");
  });
  test("they live in Settings › AI, where the search finds them", () => {
    const ai = renderToStaticMarkup(<AiPanel value={{ enabled: true } as never} onChange={() => {}} status={null} />);
    expect(ai).toContain("Tasks on pages");
    expect(ai).toContain("Submit, book or send");
    const words = PANES.find((p) => p.id === "ai")!.words;
    for (const w of ["pay", "passwords", "submit", "tasks"]) expect(words).toContain(w);
  });
  test("every task uses them, and Lens Core never lets a task do more", () => {
    expect(src("BrowserSurface.tsx")).toContain("taskCaps={ai.taskCaps}");
    expect(src("AgentPanel.tsx")).toContain("const caps: Capabilities = taskCaps ?? seed?.caps ?? DEFAULT_CAPS;");
    const core = readFileSync(join(import.meta.dir, "..", "..", "src-tauri", "src", "commands", "browser.rs"), "utf8");
    expect(core).toContain(".within(&limit)");
    expect(readFileSync(join(import.meta.dir, "..", "..", "src-tauri", "src", "browser", "gating.rs"), "utf8")).toContain("payments: self.payments && limit.payments");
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

describe("nothing about permissions in the chat", () => {
  test("no shield, no summary line, no panel in the chat box", () => {
    const panel = src("AgentPanel.tsx");
    expect(panel).not.toContain("TaskCan");
    expect(panel).not.toContain("ShieldCheck");
    expect(src("ask/AskComposer.tsx")).not.toContain("lb-can");
    for (const css of ["chatPage.css", "Browser.css", "ask/ask.css"]) expect(src(css)).not.toMatch(/\.lb-can[-\s{.]/);
  });
  test("no button in the chat box can take Enter from Send", () => {
    // Enter in a form presses its first submit button: every other button there is type="button".
    const html = renderToStaticMarkup(<TaskCapsCard caps={DEFAULT_CAPS} onChange={() => {}} />);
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

describe("Claude on your Claude plan answers in the chat (ORION, 2026-12-09)", () => {
  const prov = (over: object) => ({ id: "claude", kind: "claude", label: "Claude app (your Claude plan)", available: true, model: "claude-app", is_local: false, needs_key: false, has_key: false, ...over });
  const st = (p: object, privacy = "ask_each_time") => ({ active: "claude", privacy, providers: [p] }) as never;
  test("Lens Magic on your plan (Claude app or Claude Code) makes the chat ask Claude through your plan", () => {
    expect(magicOnPlan(st(prov({})))).toBe(true);
    expect(chatEngine(st(prov({})), "")).toBe("claude-code");
    expect(chatEngine(st(prov({ model: "claude-code" })), undefined)).toBe("claude-code");
    // An API key answers here already; the browser's own pick wins over Lens Magic.
    expect(chatEngine(st(prov({ needs_key: true, has_key: true, model: "claude-sonnet" })), "")).toBe("");
    expect(chatEngine(st(prov({})), "local")).toBe("local");
    expect(brainOf(st(prov({})), "", {}, { installed: true, npmOnly: false, signedIn: true, otherSignIn: false })).toEqual({ ready: true, name: "Claude", local: false });
    expect(brainOf(st(prov({})), "", {}, { installed: false, npmOnly: false, signedIn: false, otherSignIn: false })).toMatchObject({ ready: false, why: "plan-setup" });
  });
  test("nothing says the answer is somewhere else", () => {
    expect(src("AgentPanel.tsx")).not.toContain("Opened in");
    expect(src("ChatPage.tsx")).not.toContain("answers there");
  });
});
