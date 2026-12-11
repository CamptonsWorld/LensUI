import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  askText, commandsFor, commandText, contextLine, friendlyAppName, hasApp, NO_CONTEXT, QUICK_ACTIONS, startersFor, windowActionsFor,
  type LensMagicContext,
} from "../lensmagic/model";
import { HINTS_OFF, hintKey, hintVisible, hintsOn, withTip } from "../ui/hints";
import { EMPTY_PROGRESS } from "../guide/types";

const ROOT = join(import.meta.dir, "..", "..");
const ctx = (over: Partial<LensMagicContext>): LensMagicContext => ({ ...NO_CONTEXT, hwnd: 42, ...over });

describe("Lens Magic: what it offers", () => {
  test("names apps people know by their everyday names", () => {
    expect(friendlyAppName(ctx({ appName: "msedge" }))).toBe("Edge");
    expect(friendlyAppName(ctx({ appName: "Code" }))).toBe("VS Code");
    expect(friendlyAppName(ctx({ appName: "", process: "C:\\Apps\\figma.exe" }))).toBe("Figma");
    expect(friendlyAppName(NO_CONTEXT)).toBe("");
  });

  test("browser commands put the page first; terminal explains errors first", () => {
    expect(commandsFor(ctx({ appName: "chrome", category: "browser" })).map((c) => c.id)).toEqual(["summarise", "ask-page", "explain", "translate"]);
    expect(commandsFor(ctx({ appName: "wt", category: "terminal" }))[0].id).toBe("explain-error");
    expect(commandsFor(ctx({ appName: "code", category: "code" })).map((c) => c.id)).toContain("review");
  });

  test("never offers the built-in Ask or Add to Shelf tiles as commands", () => {
    for (const category of ["code", "explorer", "browser", "office", "notes", "terminal", "chat", "other"]) {
      const ids = commandsFor(ctx({ appName: "x", category }), 6).map((c) => c.id);
      expect(ids).not.toContain("ask");
      expect(ids).not.toContain("shelf-add");
      expect(ids.length).toBeGreaterThan(0);
    }
  });

  test("with no app (or only Lens) it talks about the desktop and offers no window actions", () => {
    expect(hasApp(NO_CONTEXT)).toBe(false);
    expect(contextLine(NO_CONTEXT)).toBe("Your desktop");
    expect(windowActionsFor(NO_CONTEXT)).toEqual([]);
    const lens = ctx({ appName: "lens-ui", category: "lens" });
    expect(hasApp(lens)).toBe(false);
    expect(windowActionsFor(lens)).toEqual([]);
    expect(commandsFor(NO_CONTEXT).length).toBeGreaterThan(0);
    expect(startersFor(NO_CONTEXT).length).toBe(3);
  });

  test("Next display only with more than one display", () => {
    const one = windowActionsFor(ctx({ appName: "notepad", category: "notes", monitors: 1 })).map((a) => a.action);
    const two = windowActionsFor(ctx({ appName: "notepad", category: "notes", monitors: 2 })).map((a) => a.action);
    expect(one).not.toContain("monitor:next");
    expect(two).toContain("monitor:next");
    expect(one).toContain("snip");
  });

  test("the context line says the app and its kind once", () => {
    expect(contextLine(ctx({ appName: "msedge", category: "browser" }))).toBe("Edge · Browser");
    expect(contextLine(ctx({ appName: "explorer", category: "explorer" }))).toBe("File Explorer");
    expect(contextLine(ctx({ appName: "figma", category: "other" }))).toBe("Figma");
  });

  test("text for Command: commands run as /id, questions are trimmed and capped", () => {
    expect(commandText("summarise")).toBe("/summarise");
    expect(commandText("translate", "  into French ")).toBe("/translate into French");
    expect(askText("   ")).toBeNull();
    expect(askText(" how do I snap? ")).toBe("how do I snap?");
    expect(askText("x".repeat(5000))?.length).toBe(4000);
  });

  test("eight quick actions, each with a unique id", () => {
    expect(QUICK_ACTIONS.length).toBe(8);
    expect(new Set(QUICK_ACTIONS.map((q) => q.id)).size).toBe(8);
  });
});

describe("Lens Magic: wiring", () => {
  const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
  test("the Top Bar shows the Lens orb at the far left, not the old ? button", () => {
    const bar = read("src/surfaces/TopBarSurface.tsx");
    // docs/plans/lens-menu.md: the orb moved to the far left; a click opens Lens Browser, where Magic lives.
    expect(bar).toContain("<LensOrbButton");
    expect(bar.indexOf("<LensOrbButton")).toBeLessThan(bar.indexOf('aria-label="Open Launcher"'));
    expect(bar).not.toContain('data-guide-id="topbar.help"');
  });
  test("asks run in the Agent Space through the same safety check and approvals; Command stays one tap away", () => {
    const s = read("src/lensmagic/LensMagicSurface.tsx");
    // Campton, 2026-12-03: desktop asks move from Command into the flyout's Agent Space
    // (docs/plans/agent-space.md wave 4). They use surfaceApi's request (ai_ask), so Lens Core's
    // safety gate, step tokens and approvals apply exactly as in Command.
    expect(s).toContain('import { useAiRequest as useSurfaceRequest } from "../ai/surfaceApi";');
    expect(s).toMatch(/onApprove=\{\(id\) => void askRun\.decide\(id, true\)\}/);
    // Command still takes Claude-through-its-app asks, Magic switched off, and "Open in Command".
    expect(s).toContain('invoke("show_command_cmd", { payload: { layout: "full", mode: "ask", text, run: true } })');
    expect(read("src/command/CommandSurface.tsx")).toContain("payload?.run");
  });
  test("\"ask each time\" holds in the Agent Space: only the Ask panel answers the cloud consent itself", async () => {
    const { answersConsentItself } = await import("../ai/surfaceApi");
    // The Ask panel shows its own consent card first, so it may answer Lens Core's.
    expect(answersConsentItself("send_to_cloud", true)).toBe(true);
    // Any other surface: the consent is a step that waits for Allow. Other steps always wait.
    expect(answersConsentItself("send_to_cloud", false)).toBe(false);
    expect(answersConsentItself("set_volume", true)).toBe(false);
    expect(read("src/ai/AskPanel.tsx")).toContain("useAiRequest({ ownConsentCard: true })");
    const s = read("src/lensmagic/LensMagicSurface.tsx");
    expect(s).toContain("const askRun = useSurfaceRequest();");
    expect(read("src/lensmagic/useRoutineRun.ts")).toContain("const r = useAiRequest();");
    // No surface answers the consent on its own without that flag.
    expect(read("src/ai/surfaceApi.ts")).not.toContain("e.payload.tool === CONSENT_TOOL");
  });
  test("the header orb sits on whole device pixels at 125% and 150% scaling", () => {
    const px = Number(read("src/lensmagic/lensMagic.css").match(/\.lmg-orb \{[^}]*width: (\d+)px/)?.[1]);
    expect(px).toBeGreaterThan(0);
    for (const scale of [1.25, 1.5]) expect(Number.isInteger(px * scale)).toBe(true);
  });
  test("the window is declared, registered and allowed", () => {
    const conf = JSON.parse(read("src-tauri/tauri.conf.json"));
    expect(conf.app.windows.find((w: { label: string }) => w.label === "lensmagic")?.create).toBe(false);
    expect(read("src-tauri/src/lib.rs")).toContain("commands::lens_magic::toggle_lens_magic");
    expect(read("src-tauri/capabilities/default.json")).toContain('"lensmagic"');
    expect(read("src/main.tsx")).toContain("lensmagic: lazy(");
  });
});

describe("first-time hints", () => {
  const p = { ...EMPTY_PROGRESS, dismissedTips: [] as string[] };
  test("show until closed, then never again", () => {
    expect(hintVisible(p, "command-intro")).toBe(true);
    const closed = withTip(p, hintKey("command-intro"), true);
    expect(hintVisible(closed, "command-intro")).toBe(false);
    expect(hintVisible(closed, "dock-intro")).toBe(true);
  });
  test("one switch turns every hint off and back on", () => {
    const off = withTip(p, HINTS_OFF, true);
    expect(hintsOn(off)).toBe(false);
    expect(hintVisible(off, "anything")).toBe(false);
    const on = withTip(off, HINTS_OFF, false);
    expect(hintsOn(on)).toBe(true);
    expect(on.dismissedTips).toEqual([]);
  });
  test("adding the same marker twice keeps one", () => {
    const twice = withTip(withTip(p, "hint:a", true), "hint:a", true);
    expect(twice.dismissedTips).toEqual(["hint:a"]);
  });
});
