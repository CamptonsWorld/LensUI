// Agents are paused: a request that waits can't be allowed, by Enter or by any button, until the
// person resumes (docs/plans/conduct-lens.md §3).
import { describe, expect, test } from "bun:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ApprovalCard } from "../approval/ApprovalCard";
import { PlanCard } from "../approval/PlanCard";
import { enterApproves, type ApprovalPreview, type ApprovalRequest } from "../approval/model";
import { planSteps } from "../approval/plan";

const preview: ApprovalPreview = {
  question: "Apply 3 changes to your desktop?",
  reason: "Claude Desktop wants to change 3 settings.",
  verb: "Apply",
  kind: "none",
  details: [],
  reversible: true,
  risk: "low",
  capabilities: ["change_look"],
};
const req = (held: boolean): ApprovalRequest => ({ id: "a", origin: "mcp", source: "Claude Desktop", createdMs: 0, preview, held });
const buttons = (html: string) => [...html.matchAll(/<button[^>]*>(.*?)<\/button>/gs)].map((m) => m[1].replace(/<kbd.*?<\/kbd>/gs, "").replace(/<[^>]+>/g, "").trim()).filter(Boolean);

describe("one request while agents are paused", () => {
  const card = (held: boolean) => renderToStaticMarkup(<ApprovalCard request={req(held)} onApprove={() => true} onDeny={() => {}} onAllowSession={() => {}} />);
  test("Enter answers it only once agents are resumed", () => {
    expect(enterApproves(req(false))).toBe(true);
    expect(enterApproves(req(true))).toBe(false);
  });
  test("Resume agents stands where the approve button was, and nothing else allows it", () => {
    expect(buttons(card(false))).toContain("Apply");
    expect(buttons(card(true))).toEqual(["Deny", "Resume agents"]);
    expect(card(true)).toContain("Agents are paused. Resume them, then answer this.");
    expect(card(false)).not.toContain("Resume agents");
  });
});

describe("a plan while agents are paused", () => {
  const steps = planSteps([
    { call_id: "r-0", tool: "close_app", summary: "Close Notepad", risk: "confirm", plan: { index: 0, total: 2 } },
    { call_id: "r-1", tool: "lock_screen", summary: "Lock the PC", risk: "confirm", plan: { index: 1, total: 2 } },
  ])!;
  const plan = (held: boolean) => buttons(renderToStaticMarkup(<PlanCard steps={steps} still held={held} onDecide={() => {}} />));
  test("each step can still be denied; Allow and Allow all come back after Resume", () => {
    expect(plan(false)).toEqual(["Deny", "Allow", "Deny", "Allow", "Deny all", "Allow all 2"]);
    expect(plan(true)).toEqual(["Deny", "Deny", "Deny all", "Resume agents"]);
  });
});
