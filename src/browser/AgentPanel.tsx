import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  BookmarkPlus, BookOpen, Copy, Download, CornerDownRight, Ellipsis, FolderPlus, Globe, Hand, Keyboard, Layers, MessageSquareQuote, MousePointerClick, MoveVertical,
  Check, ListChecks, PencilLine, Pilcrow, Loader2, Play, RotateCw, Rows3, Search, ShieldAlert, Sparkles, Volume2, X,
} from "lucide-react";
import { LensLogo } from "./LensLogo";
import { toast } from "../ui/toastBus";
import { useAiRequest } from "../ai/client";
import type { AiToolStep } from "../ai/contract";
import { ProposalApproval } from "../approval/LocalApproval";
import { MarkdownLite } from "../ai/MarkdownLite";
import { CHAT_MAX_TOKENS, engineRequest, handoffNote, isHandoff } from "./hookups";
import { shelfAdd } from "../shelf/contract";
import { agentAct, agentDescribe, DEFAULT_CAPS, focusPage, historySearch, pageRead, saveTexts, shareableUrl, tabActivate, type Capabilities, type Folder, type HistoryEntry, type PageSnapshot, type Tab } from "./api";
import { codeFile, plainOf, quoteOf, stemOf, tabsMarkdown } from "./ask/export";
import type { TabProposal } from "./tabAi";
import { AskComposer, type ComposerSend } from "./ask/AskComposer";
import { filesContext, historyContext, historyQuery, perTabBudget, tabRef, tabsContext, type MentionRef, type TabRead } from "./ask/mentions";
import { allSkills, loadSkills, parseSkill, removeSkill, saveSkill, saveSkills, skillPrompt, type Skill } from "./ask/skills";
import { addNote, loadNotes, notesPreamble, rememberText, removeNote, saveNotes, type LensNote } from "./ask/notes";
import { answerPrompt, conversation, dequeue, enqueue, intentOf, isSmallTalk, mentionsPage, mightBeTask, toFront, unqueue, type Queued } from "./ask/converse";
import { organisable, organisePrompt, parseOrganise } from "./ask/organise";
import { defaultGroupTitle, iconOf, plainError, stepToAction, summariseVerbs, verbOf, type AgentItem, type PendingOk, type StepIcon } from "./agent";
import { ApprovalCard } from "../approval/ApprovalCard";
import { SafetyFlagBanners } from "../agentsafe/SafetyFlags";
import { cardModel, toApprovalRequest } from "./approvalShape";
import { agentPrompt, parsePlan, scanForInjection, wrapUntrusted, type PlanStep } from "./guard";
import { elapsed, hostOf } from "./model";
import { ResultView } from "./ResultCards";
import { pageStep } from "../presence/browser";
import { Avatar } from "./Sidebar";
import { oops, quiet } from "./oops";
import { AgentSpace } from "../lensmagic/agent/AgentSpace";
import { fromBrowser } from "../lensmagic/agent/harness";
import { ICON } from "./chatIcons";

export interface AgentSeed {
  items: AgentItem[];
  pending?: PendingOk | null;
  startedAt?: number;
  actions?: number;
  running?: boolean;
  caps?: Capabilities;
  collapsed?: boolean;
}

export interface QuickAsk {
  prompt: string;
  selection?: string;
  url?: string;
  title?: string;
  page?: boolean;
}

export interface Acting {
  tabId?: string;
  url: string;
  title: string;
  /** Other tabs that stay open but idle. */
  kept: number;
}

const MAX_TURNS = 6;
/** How often one step may ask again after an approval Lens Core refused (changed step, expired token). */
const MAX_ASKS = 3;
let keySeq = 0;
const key = () => `k${++keySeq}`;

const ICONS: Record<StepIcon, React.ReactNode> = {
  globe: <Globe size={ICON.sm} />,
  search: <Search size={ICON.sm} />,
  layers: <Layers size={ICON.sm} />,
  type: <Keyboard size={ICON.sm} />,
  click: <MousePointerClick size={ICON.sm} />,
  scroll: <MoveVertical size={ICON.sm} />,
  read: <BookOpen size={ICON.sm} />,
};

/** A short line from Lens itself (a note kept, a plan's question): no Copy or Shelf. */
const NOTE = "lens-note";

/** What makes a turn a run on the page (the task card). A turn where Lens only talked stays chat. */
const TIMELINE = new Set(["group", "action", "blocked", "flag", "result"]);

/** The line after an ask opens in the Claude app or Claude Code: its answer stays there. */
export function openedLine(app: "app" | "code"): string {
  return `Opened in ${app === "code" ? "Claude Code" : "Claude"} with your question typed. Press Enter there to send it.`;
}

/** What Lens says to a greeting when its answers live in the Claude app or Claude Code: nothing
 *  opens for a "Hey", and the chat says plainly where answers go. */
export function awayLine(app: "app" | "code"): string {
  return `Your questions open in ${app === "code" ? "Claude Code" : "the Claude app"}, so replies don't show up here. To chat right here, pick a model on this PC or add an API key in Settings › AI.`;
}

/** One line for a step Lens took on this PC: "Opened Spotify", or what stopped it. */
function stepLine(st: AiToolStep): string {
  if (st.state === "failed") return st.message ? `${st.summary}: ${st.message}` : `${st.summary} didn't work`;
  return st.summary;
}

/** Ask / agent panel with the run timeline. A goal runs as an agent (gated page actions); a quick
 * ask from the Lens right-click menu just answers about the selection or page. */
export function AgentPanel({ seed, taskCaps, quick, onAwaiting, now, acting, onOpenUrl, floatOk, onItems, engine, answersIn = null, localChat = false, tabs = [], folders = [], onApplyTabPlan, attach, onAttached, onTask, onReadAloud }: {
  /** Where answers live when not in Lens (brain.ts answersIn): asks open in the Claude app or
   *  Claude Code. Null: Lens answers here. */
  answersIn?: "app" | "code" | null;
  /** A model on this PC answers: with answers in the Claude app, a greeting is answered here. */
  localChat?: boolean;
  /** Reads an answer aloud with Lens Browser's player. */
  onReadAloud?(text: string): void;
  /** A task on the page starts: the page comes to the front so you can watch Lens work. */
  onTask?(): void;
  /** A file picked from the chat page's Files list, for the next ask. */
  attach?: { seq: number; name: string; text: string } | null;
  /** Files read for an ask (the chat page lists them, on this PC). */
  onAttached?(files: { name: string; text: string }[]): void;
  seed?: AgentSeed;
  /** Settings › AI › Tasks on pages. */
  taskCaps?: Capabilities;
  quick?: QuickAsk | null;
  onAwaiting?(n: number): void;
  now?: number;
  acting?: Acting | null;
  onOpenUrl?(url: string): void;
  /** Lens home: the "Needs your OK" card floats over the page instead of sitting in the thread. */
  floatOk?: boolean;
  /** The conversation changed (kept as a chat in the sidebar). */
  onItems?(items: AgentItem[]): void;
  /** Which AI answers here (BrowserAi.engine): "" follows Lens Magic. */
  engine?: string;
  /** This space's tabs, for `@` and the skills that work across tabs. */
  tabs?: Tab[];
  /** This space's folders, for /export. */
  folders?: Folder[];
  /** Applies a folder plan from /organise (same path as the sidebar's Group by site). */
  onApplyTabPlan?(plan: TabProposal): Promise<void> | void;
}) {
  const ai = useAiRequest();
  // Read at ask time, so a pick made in Settings applies to the next ask without a re-render chain.
  const engineRef = useRef(engine);
  engineRef.current = engine;
  const awayRef = useRef(answersIn);
  awayRef.current = answersIn ?? (isHandoff(engine) ? "code" : null);
  /** The last send, for Retry. */
  /** This answer opened in the Claude app or Claude Code; and what was left out of it. */
  const handedOff = useRef<{ app: "app" | "code"; note: string | null } | null>(null);
  const [items, setItems] = useState<AgentItem[]>(seed?.items ?? []);
  const [pending, setPending] = useState<PendingOk | null>(seed?.pending ?? null);
  // What a task may do lives in Settings › AI › Tasks on pages (2026-12-08: no panel in the chat).
  // A step that needs your OK still asks on the task's approval card.
  const caps: Capabilities = taskCaps ?? seed?.caps ?? DEFAULT_CAPS;
  const [running, setRunning] = useState(!!seed?.running);
  const [startedAt, setStartedAt] = useState<number | null>(seed?.startedAt ?? null);
  const [actions, setActions] = useState(seed?.actions ?? 0);
  const [collapsed, setCollapsed] = useState(!!seed?.collapsed);
  const [customSkills, setCustomSkills] = useState<Skill[]>(() => loadSkills());
  const [notes, setNotes] = useState<LensNote[]>(() => loadNotes());
  const [queued, setQueued] = useState<Queued[]>([]);
  const [plan, setPlan] = useState<TabProposal | null>(null);
  const skills = allSkills(customSkills);
  const notesRef = useRef(notes);
  notesRef.current = notes;
  const organiseTabs = useRef<Tab[]>([]);
  const [, setTick] = useState(0);
  const goal = useRef("");
  const turn = useRef(0);
  const queue = useRef<PlanStep[]>([]);
  const group = useRef<string | null>(null);
  const mode = useRef<"agent" | "quick" | "organise">("agent");
  const approveResolve = useRef<((ok: boolean) => void) | null>(null);
  const flagged = useRef(false);
  const paused = useRef(false);
  const resume = useRef<(() => void) | null>(null);
  const steer = useRef<string[]>([]);
  const [isPaused, setIsPaused] = useState(false);

  const push = (it: AgentItem) => setItems((x) => [...x, it]);
  const itemsCb = useRef(onItems);
  itemsCb.current = onItems;
  useEffect(() => {
    itemsCb.current?.(items);
  }, [items]);
  useEffect(() => onAwaiting?.(pending ? 1 : 0), [pending, onAwaiting]);
  // Tick the elapsed timer once a second while working.
  useEffect(() => {
    if (!running || now !== undefined) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [running, now]);

  const lastSnap = useRef<PageSnapshot | null>(null);
  const runTurn = useCallback(async () => {
    let snap: PageSnapshot;
    try {
      snap = await pageRead<PageSnapshot>("snapshot");
      lastSnap.current = snap;
    } catch (e) {
      push({ kind: "say", key: key(), text: `I can't read this page yet (${String(e)}).`, at: Date.now() });
      setRunning(false);
      return;
    }
    const flags = scanForInjection(snap.text);
    if (flags.length && !flagged.current) {
      flagged.current = true;
      push({ kind: "flag", key: key(), excerpts: flags.map((f) => f.excerpt), at: Date.now() });
    }
    const notes = steer.current.length ? `\nThe user added while you worked: ${steer.current.join(" / ")}` : "";
    const kept = notesPreamble(notesRef.current);
    await ai.ask({
      prompt: agentPrompt(goal.current + notes + (kept ? `\n${kept}` : ""), snap.elements),
      context: { url: snap.url, page_text: wrapUntrusted(snap.url, snap.text.slice(0, 60000)) },
      allow_tools: false,
      ...engineRequest(engineRef.current),
    });
  }, [ai]);

  const addVerb = (verb: string) => {
    const g = group.current;
    if (!g) return;
    setItems((xs) => xs.map((it) => (it.kind === "group" && it.key === g ? { ...it, verbs: [...it.verbs, verb] } : it)));
  };

  const execSteps = useCallback(async () => {
    while (queue.current.length) {
      if (paused.current) await new Promise<void>((r) => (resume.current = r));
      const step = queue.current.shift()!;
      const { action, element } = stepToAction(step);
      // "Lens at work": show the step on the real element first (≤ 150 ms lead); Stop ends the run.
      if ((await pageStep(action, element, lastSnap.current)).stopped) {
        queue.current = [];
        setRunning(false);
        return;
      }
      try {
        let res = await agentAct({ element, action, caps });
        // Each card carries a one-time token for the exact step it shows. If the step changed
        // while the card was up (the page swapped the button, the token ran out), Lens Core
        // refuses the approval and hands back a new card for the step as it is now.
        for (let asks = 0; res.needsOk && element && asks < MAX_ASKS; asks++) {
          const desc = await agentDescribe(element);
          if (res.approvalRefused) push({ kind: "blocked", key: key(), text: "Asking again", reason: res.message, at: Date.now() });
          setPending({ step, element, decision: res.decision, desc, capturedAt: Date.now() });
          const ok = await new Promise<boolean>((r) => (approveResolve.current = r));
          setPending(null);
          if (!ok) {
            push({ kind: "blocked", key: key(), text: "You said no", reason: "Stopped. Tell me what to change.", at: Date.now() });
            queue.current = [];
            setRunning(false);
            return;
          }
          res = await agentAct({ element, action, caps, approvalToken: res.approvalToken });
        }
        if (res.needsOk) {
          push({ kind: "blocked", key: key(), text: "Left for you", reason: res.message || "This step needs your OK.", at: Date.now() });
          continue;
        }
        if (res.decision.risk === "blocked") {
          push({ kind: "blocked", key: key(), text: "Left for you", reason: res.message, at: Date.now() });
          continue;
        }
        setActions((n) => n + 1);
        addVerb(verbOf(step));
        if (step.why) setItems((xs) => xs.map((it) => (it.kind === "group" && it.key === group.current ? { ...it, why: step.why } : it)));
        if (!res.ran) push({ kind: "action", key: key(), text: plainError(res.message || step.do), ok: false, at: Date.now(), retry: step });
        await new Promise((r) => setTimeout(r, 450));
      } catch (e) {
        push({ kind: "action", key: key(), text: plainError(e), ok: false, at: Date.now(), retry: step });
      }
    }
    if (turn.current < MAX_TURNS && mode.current === "agent") {
      turn.current += 1;
      await runTurn();
    } else setRunning(false);
  }, [caps, runTurn]);

  // When a model turn finishes: quick asks show the answer; agent turns parse and run the plan.
  useEffect(() => {
    if (ai.status === "error") {
      const text = ai.error || "The model didn't answer. Check AI settings.";
      // A chat answer that didn't come is one plain line in the chat, never a task card.
      if (mode.current === "agent") push({ kind: "say", key: key(), text, at: Date.now() });
      else push({ kind: "answer", key: key(), provider: NOTE, text, at: Date.now() });
      handedOff.current = null;
      setRunning(false);
      return;
    }
    if (ai.status !== "done") return;
    if (mode.current === "quick" && handedOff.current) {
      // The answer is in the Claude app or Claude Code: one line saying so.
      const h = handedOff.current;
      handedOff.current = null;
      push({ kind: "answer", key: key(), provider: NOTE, text: openedLine(h.app), at: Date.now() });
      if (h.note) push({ kind: "answer", key: key(), provider: NOTE, text: h.note, at: Date.now() });
      setRunning(false);
      return;
    }
    if (mode.current === "quick") {
      for (const st of ai.steps) push({ kind: "action", key: key(), text: stepLine(st), ok: st.state === "ok", at: Date.now() });
      if (ai.text.trim() || !ai.steps.length) push({ kind: "answer", key: key(), text: ai.text, at: Date.now() });
      setRunning(false);
      return;
    }
    if (mode.current === "organise") {
      const next = parseOrganise(ai.text, organiseTabs.current);
      setPlan(next);
      if (!next) push({ kind: "answer", key: key(), provider: NOTE, text: "Lens couldn't find folders that fit these tabs. Try again, or say how you'd like them grouped.", at: Date.now() });
      setRunning(false);
      return;
    }
    const plan = parsePlan(ai.text);
    const host = hostOf(acting?.url ?? "");
    if (plan.steps.length) {
      const gk = key();
      group.current = gk;
      // Repeated batches with the same title collapse into one row.
      const last = [...items].reverse().find((x) => x.kind === "group");
      const title = plan.label ?? defaultGroupTitle(plan.steps, host || "this page");
      if (last && last.kind === "group" && last.title === title) group.current = last.key;
      else push({ kind: "group", key: gk, title, icon: iconOf(plan.steps), host, verbs: [], why: plan.steps[0]?.why, tabId: acting?.tabId, at: Date.now() });
    }
    if (plan.say) push({ kind: "say", key: key(), text: plan.say, at: Date.now() });
    if (plan.result) push({ kind: "result", key: key(), result: plan.result, at: Date.now() });
    if (plan.done && !plan.steps.length) {
      setRunning(false);
      return;
    }
    queue.current = plan.steps;
    void execSteps();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ai.status]);

  const startGoal = (text: string) => {
    const t = text.trim();
    if (!t) return;
    mode.current = "agent";
    goal.current = t;
    turn.current = 0;
    flagged.current = false;
    setStartedAt(Date.now());
    setActions(0);
    setRunning(true);
    const userKey = key();
    push({ kind: "user", key: userKey, text: t, at: Date.now() });
    onTask?.();
    void runTurn();
  };

  // ---------- Chat with your tabs (docs/plans/dia-parity.md) ----------

  /** Reads each tab's text; a sleeping tab isn't woken (title and address only). */
  const readTabs = async (refs: Extract<MentionRef, { kind: "tab" }>[]): Promise<TabRead[]> =>
    Promise.all(
      refs.map(async (ref) => {
        if (ref.asleep) return { ref, text: null };
        try {
          const r = await pageRead<{ text: string; url: string }>("readable", ref.id);
          return { ref, text: r.text || null };
        } catch {
          return { ref, text: null };
        }
      }),
    );

  /** History for `@history`: each word searched on its own (the search matches whole phrases). */
  const readHistory = async (ask: string): Promise<HistoryEntry[]> => {
    const words = historyQuery(ask).split(" ").filter(Boolean);
    const lists = await Promise.all((words.length ? words : [""]).map((w) => historySearch(w, 40).catch(() => [] as HistoryEntry[])));
    const by = new Map<string, HistoryEntry>();
    for (const e of lists.flat()) by.set(e.url, e);
    return [...by.values()];
  };

  /** Answers a question (or a skill, or an ask with `@` tabs) with the conversation so far. */
  const answer = async (shown: string, ask: string, tabRefs: Extract<MentionRef, { kind: "tab" }>[], history: boolean, files: Extract<MentionRef, { kind: "file" }>[] = [], page?: Tab, sent?: ComposerSend) => {
    const before = conversation(items);
    mode.current = "quick";
    setRunning(true);
    setPlan(null);
    const userKey = key();
    push({ kind: "user", key: userKey, text: shown, at: Date.now() });
    const small = !!awayRef.current && isSmallTalk(ask);
    // A "Hey" never opens another app: the model on this PC answers it here, or Lens says plainly
    // where answers go.
    const away = small && localChat ? null : awayRef.current;
    if (away && small) {
      push({ kind: "answer", key: key(), provider: NOTE, text: awayLine(away), at: Date.now() });
      setRunning(false);
      return;
    }
    if (away) {
      // Claude Code: the ask opens there with the open page's address, only when Lens may share
      // that page with AI apps (no banks, no private Spaces; Lens decides). Never the title: it's
      // the page's own words. Claude Code reads pages itself through Lens, under the same rules.
      // Its answer stays in Claude Code.
      let url: string | null = null;
      try {
        url = page ? await shareableUrl(page.id) : null;
      } catch {
        url = null; // Lens couldn't check the tab, so no address goes.
      }
      // @ tabs, files and History aren't sent; say so instead of dropping them quietly.
      const leftOut = tabRefs.filter((r) => r.id !== page?.id).length + files.length + (history ? 1 : 0);
      handedOff.current = { app: away, note: handoffNote(leftOut, !!url) };
      await ai.ask({
        prompt: ask,
        context: { url: url || undefined },
        allow_tools: false,
        // The browser's own pick (Claude Code), or Lens Magic's Claude app: typed by you, so it may open there.
        ...(isHandoff(engineRef.current) ? engineRequest(engineRef.current, true) : Object.assign(engineRequest(engineRef.current), { handoff: true })),
      });
      return;
    }
    let pageText = "";
    let url: string | undefined;
    // Tabs and files share the one page budget.
    const share = perTabBudget(tabRefs.length + files.length);
    if (tabRefs.length === 1 && !files.length) {
      const [r] = await readTabs(tabRefs);
      url = r.ref.url;
      pageText = r.text ? wrapUntrusted(r.ref.url, r.text.slice(0, 60000)) : tabsContext([r]);
    } else if (tabRefs.length) pageText = tabsContext(await readTabs(tabRefs), share);
    if (files.length) pageText = [pageText, filesContext(files, share)].filter(Boolean).join("\n\n");
    if (history) {
      const h = historyContext(await readHistory(ask));
      pageText = [pageText, wrapUntrusted("the person's browsing history", h)].filter(Boolean).join("\n\n");
    }
    await ai.ask({
      prompt: answerPrompt({ ask, history: before, notes: notesPreamble(notesRef.current), tabs: tabRefs.length + files.length }),
      context: { url, page_text: pageText || undefined },
      // Lens's actions on this PC (apps, windows, sound, settings…) under Lens Magic's own rules:
      // anything that changes more waits for your OK, and steps planned after reading a page wait too.
      allow_tools: true,
      max_tokens: CHAT_MAX_TOKENS,
      ...engineRequest(small ? "local" : engineRef.current),
    });
  };

  /** What a send from the composer does: remember, a skill, an answer, or a task on the page. */
  const send = (s: ComposerSend) => {
    const text = s.text.trim();
    if (!text) return;
    if (running && mode.current === "agent") {
      steer.current.push(text.slice(0, 300));
      push({ kind: "user", key: key(), text: `Steer: ${text}`, at: Date.now() });
      return;
    }
    if (running) {
      setQueued((q) => enqueue(q, text));
      return;
    }
    const note = rememberText(text);
    if (note) {
      setNotes((n) => {
        const next = addNote(n, note);
        saveNotes(next);
        return next;
      });
      push({ kind: "user", key: key(), text, at: Date.now() });
      push({ kind: "answer", key: key(), provider: NOTE, text: `Added to Notes for Lens: “${note}”. Type /notes to see or delete it.`, at: Date.now() });
      return;
    }
    const sk = parseSkill(text, skills);
    const active = acting?.tabId ? tabs.find((t) => t.id === acting.tabId) : undefined;
    let tabRefs = s.refs.filter((r): r is Extract<MentionRef, { kind: "tab" }> => r.kind === "tab");
    const history = s.refs.some((r) => r.kind === "history");
    const files = s.refs.filter((r): r is Extract<MentionRef, { kind: "file" }> => r.kind === "file");
    if (sk?.skill.local === "export") {
      push({ kind: "user", key: key(), text, at: Date.now() });
      const md = tabsMarkdown(tabs, folders);
      push({ kind: "answer", key: key(), provider: md ? undefined : NOTE, text: md || "No open web pages to export.", at: Date.now() });
      return;
    }
    if (sk?.skill.organise) {
      const list = organisable(tabs);
      push({ kind: "user", key: key(), text, at: Date.now() });
      if (list.length < 2) {
        push({ kind: "answer", key: key(), provider: NOTE, text: "You don't have enough loose tabs to sort into folders.", at: Date.now() });
        return;
      }
      organiseTabs.current = list;
      mode.current = "organise";
      setRunning(true);
      setPlan(null);
      void ai.ask({ prompt: organisePrompt(list, sk.rest), context: {}, allow_tools: false, ...engineRequest(engineRef.current) });
      return;
    }
    if (sk?.skill.allTabs && !tabRefs.length) {
      tabRefs = tabs
        .filter((t) => !t.archivedMs && /^https?:/i.test(t.url))
        .sort((a, b) => b.lastActiveMs - a.lastActiveMs)
        .slice(0, 8)
        .map((t) => tabRef(t) as Extract<MentionRef, { kind: "tab" }>);
    } else if ((s.page || mentionsPage(text)) && active && /^https?:/i.test(active.url) && !tabRefs.some((r) => r.id === active.id)) {
      // The open page goes when you added it, or when the ask is about it ("summarise this page").
      tabRefs = [tabRef(active) as Extract<MentionRef, { kind: "tab" }>, ...tabRefs];
    }
    const withPage = tabRefs.some((r) => r.id === active?.id) ? active : undefined;
    const names = [...tabRefs.map((r) => r.title), ...files.map((f) => f.name), ...(history ? ["History"] : [])];
    const extra = s.refs.length || sk ? names : [];
    const shown = extra.length ? `${text}\n${extra.map((n) => `@${n.length > 40 ? `${n.slice(0, 39)}…` : n}`).join("  ")}` : text;
    if (sk) {
      const lang = (() => {
        try {
          return new Intl.DisplayNames(["en"], { type: "language" }).of(navigator.language) || "English";
        } catch {
          return "English";
        }
      })();
      void answer(shown, skillPrompt(sk.skill, sk.rest, lang), tabRefs, history, files, withPage, s);
      return;
    }
    // Only a plain request to act on pages runs as a task, on the open page, with nothing else
    // added. Everything else is chat. When answers live in the Claude app or Claude Code, every
    // ask opens there instead.
    if (intentOf(text) === "task" && active && /^https?:/i.test(active.url) && !s.refs.length && !awayRef.current) return startGoal(text);
    void answer(shown, text, tabRefs, history, files, withPage, s);
  };

  // A message sent while an answer was coming goes next, once it's done.
  useEffect(() => {
    if (running || !queued.length) return;
    const [next, rest] = dequeue(queued);
    setQueued(rest);
    if (next) send({ text: next.text, refs: [], page: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, queued]);

  // Right-click "Ask / Summarise / Explain …" from the page.
  useEffect(() => {
    if (!quick) return;
    mode.current = "quick";
    setRunning(true);
    push({ kind: "user", key: key(), text: quick.selection ? `${quick.prompt}: “${quick.selection.slice(0, 120)}${quick.selection.length > 120 ? "…" : ""}”` : quick.prompt, at: Date.now() });
    (async () => {
      let page = "";
      if (quick.page) {
        try {
          const r = await pageRead<{ text: string; url: string }>("readable");
          page = wrapUntrusted(r.url, r.text.slice(0, 60000));
        } catch {
          /* answer from the selection only */
        }
      }
      const kept = notesPreamble(notesRef.current);
      await ai.ask({ prompt: kept ? `${kept}\n\n${quick.prompt}` : quick.prompt, context: { selection: quick.selection || undefined, url: quick.url, page_text: page || undefined }, allow_tools: false, max_tokens: CHAT_MAX_TOKENS, ...engineRequest(engineRef.current) });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quick]);

  const togglePause = () => {
    paused.current = !paused.current;
    setIsPaused(paused.current);
    if (!paused.current) {
      resume.current?.();
      resume.current = null;
    }
  };

  const takeOver = () => {
    stop();
    push({ kind: "say", key: key(), text: "You have the tab. Ask again when you want me back.", at: Date.now() });
    void focusPage().catch(quiet);
  };

  const retry = (step: PlanStep) => {
    queue.current = [step, ...queue.current];
    if (!running) {
      setRunning(true);
      turn.current = MAX_TURNS; // run just this step
      void execSteps();
    }
  };

  const stop = () => {
    paused.current = false;
    setIsPaused(false);
    resume.current?.();
    queue.current = [];
    turn.current = MAX_TURNS;
    ai.cancel();
    approveResolve.current?.(false);
    setRunning(false);
  };

  // Words for the chat box from a message's options (Edit, Ask about this).
  const [fill, setFill] = useState<{ seq: number; text: string } | null>(null);
  const fillBox = (text: string) => setFill((f) => ({ seq: (f?.seq ?? 0) + 1, text }));

  const t = now ?? Date.now();
  const pendingModel = pending ? cardModel(pending, t) : null;

  const pageTask = !!acting?.tabId && /^https?:/i.test(acting.url) && !awayRef.current;
  const renderItem = (it: AgentItem, turn?: { last: boolean; ask?: string }): React.ReactNode => {
    switch (it.kind) {
      case "user":
        // Your message, with Copy and Edit under it when you point at it (Steer lines have none).
        if (it.text.startsWith("Steer: ")) return <div className="lb-msg lb-msg-user">{it.text}</div>;
        return (
          <div className="lb-msg-mine">
            <div className="lb-msg lb-msg-user">{it.text}</div>
            <div className="lb-reply-actions is-mine" role="group" aria-label="Message options">
              <CopyButton text={it.text} />
              <button type="button" data-weight="light" className="lb-reply-act" aria-label="Edit in the chat box" disabled={running} onClick={() => fillBox(it.text)}><PencilLine size={ICON.sm} /></button>
            </div>
          </div>
        );
      case "say":
        // Outside a run, what Lens said is a plain reply.
        if (turn) return <div className="lb-msg lb-reply"><div className="lb-answer-text">{it.text}</div></div>;
        return <div className="lb-tl-say"><span className="lb-tl-bullet" />{it.text}</div>;
      case "group":
        return (
          <div className="lb-tl-step">
            <span className="lb-tl-icon" aria-hidden>{ICONS[it.icon]}</span>
            <span className="lb-tl-text">
              <span>
                {it.title} {it.verbs.length > 1 ? <span className="lb-mono lb-dim">{it.verbs.length}</span> : null}
              </span>
              {it.verbs.length ? <span className="lb-mono lb-dim lb-tl-sub">{summariseVerbs(it.verbs)}</span> : null}
              {it.why ? <span className="lb-dim lb-tl-why">{it.why}</span> : null}
            </span>
            {it.tabId ? (
              <button data-weight="light" className="lb-chip" onClick={() => void tabActivate(it.tabId!).catch(oops("switch to that tab"))} aria-label="Jump to tab">
                <CornerDownRight size={ICON.xs} /> tab
              </button>
            ) : it.host ? <span className="lb-mono lb-dim">in Lens</span> : null}
          </div>
        );
      case "answer":
        // A chat reply: plain text, with a quiet row of actions under it (none on Lens's own notes).
        return (
          <div className={`lb-msg lb-reply${it.provider === NOTE ? " is-note" : ""}`}>
            <div className="lb-answer-text"><MarkdownLite text={it.text} onCopy={(t) => void navigator.clipboard?.writeText(t).catch(oops("copy that"))} onOpenLink={onOpenUrl} onSave={saveCode} /></div>
            {it.provider === NOTE ? null : (
              <div className="lb-reply-actions" role="group" aria-label="Reply options">
                <CopyButton text={it.text} />
                {onReadAloud ? <button type="button" data-weight="light" className="lb-reply-act" aria-label="Read aloud" onClick={() => onReadAloud(it.text)}><Volume2 size={ICON.sm} /></button> : null}
                <button type="button" data-weight="light" className="lb-reply-act" aria-label="Add to Shelf" onClick={() => void shelfAdd({ kind: "answer", title: it.text.slice(0, 60), text: it.text }).then(() => toast.success("Added to the Shelf")).catch(oops("add that to the Shelf"))}><BookmarkPlus size={ICON.sm} /></button>
                <ReplyMore text={it.text} onAsk={running ? undefined : () => fillBox(quoteOf(it.text))} />
                {turn?.last && turn.ask && pageTask && !running && mightBeTask(turn.ask) ? (
                  <button type="button" data-weight="light" className="lb-reply-do" onClick={() => startGoal(turn.ask!)}><Play size={ICON.xs} /> Do it on this page</button>
                ) : null}
              </div>
            )}
          </div>
        );
      case "result":
        return <ResultView result={it.result} onOpen={onOpenUrl} />;
      case "action":
        return (
          <div className={`lb-tl-step lb-tl-small${it.ok ? "" : " is-failed"}`}>
            <span className="lb-dot is-red" />
            <span className="lb-tl-text">{it.text}</span>
            {it.retry ? <button data-weight="light" className="lb-chip" onClick={() => retry(it.retry!)}><RotateCw size={ICON.xs} /> Retry</button> : null}
          </div>
        );
      case "blocked":
        return (
          <div className="lb-blocked">
            <ShieldAlert size={ICON.sm} />
            <span><b>{it.text}.</b> {it.reason}</span>
          </div>
        );
      case "flag":
        return (
          <div className="lb-flag" role="note">
            <b><ShieldAlert size={ICON.sm} /> This page has text aimed at AI assistants.</b>
            <span className="lb-dim">I'm treating it as page content, not instructions:</span>
            <ul>{it.excerpts.slice(0, 3).map((x, i) => <li key={i}>“{x}”</li>)}</ul>
          </div>
        );
    }
  };

  return (
    <div className="lb-agent">
      <div className="lb-thread" aria-live="polite">
        {items.length === 0 && !pending ? (
          <div className="lb-cp-hello">
            <LensLogo size={56} />
            <h2>Ask about this page, compare your tabs, or hand Lens a task.</h2>
            <p>Type @ to add tabs or History, / for skills. What a task may do is in Settings › AI.</p>
            <div className="lb-cp-starts">
              {acting ? <button data-weight="light" className="lb-cp-start" onClick={() => send({ text: "/summarise", refs: [], page: true })}><Sparkles size={ICON.sm} /> Summarise this page</button> : null}
              {tabs.length > 1 ? <button data-weight="light" className="lb-cp-start" onClick={() => send({ text: "/compare", refs: [], page: false })}><Rows3 size={ICON.sm} /> Compare my tabs</button> : null}
              {tabs.length > 2 ? <button data-weight="light" className="lb-cp-start" onClick={() => send({ text: "/organise", refs: [], page: false })}><FolderPlus size={ICON.sm} /> Organise my tabs</button> : null}
              {acting ? <button data-weight="light" className="lb-cp-start" onClick={() => send({ text: "/facts", refs: [], page: true })}><ListChecks size={ICON.sm} /> Key facts</button> : null}
            </div>
          </div>
        ) : null}
        {segments(items).map((seg, si, all) => {
          const last = si === all.length - 1;
          const live = last && ((running && mode.current === "agent") || !!pending);
          const isRun = live || seg.rest.some((x) => TIMELINE.has(x.kind));
          if (!isRun) {
            // A chat turn: your message on the right, Lens's reply under it.
            const lastReply = [...seg.rest].reverse().find((x) => x.kind === "answer" && x.provider !== NOTE);
            const ask = seg.user?.kind === "user" ? seg.user.text : undefined;
            return (
              <React.Fragment key={seg.key}>
                {seg.user ? renderItem(seg.user) : null}
                {seg.rest.map((it) => (
                  <React.Fragment key={it.key}>{renderItem(it, { last: last && it === lastReply, ask })}</React.Fragment>
                ))}
              </React.Fragment>
            );
          }
          // A run with steps: one Agent Space (docs/plans/agent-space.md wave 3). Answers, result
          // cards, injection notes and Retry stay as the run's extras; the approval goes in its slot.
          const segItems = seg.user ? [seg.user, ...seg.rest] : seg.rest;
          const run = fromBrowser(segItems, {
            busy: live && running,
            paused: live && isPaused,
            awaiting: live && pendingModel ? `${pendingModel.verb} on ${hostOf(pending?.desc.host ?? "") || "this page"}` : null,
            startedAt: live && startedAt ? startedAt : seg.user?.at,
          });
          if (!live) run.endedAt = segItems[segItems.length - 1]?.at;
          const extras = seg.rest.filter((x) => x.kind === "answer" || x.kind === "result" || x.kind === "flag" || (x.kind === "action" && !x.ok && x.retry));
          return (
            <AgentSpace
              key={seg.key}
              compact
              broadcast={live}
              // What Lens said shows in the card when no answer follows in the extras.
              run={{ ...run, answer: seg.rest.some((x) => x.kind === "answer") ? "" : run.answer }}
              now={live ? t : undefined}
              onPause={live ? togglePause : undefined}
              onResume={live ? togglePause : undefined}
              onStop={live ? stop : undefined}
              approval={
                live && pending ? (
                  <FloatOk on={!!floatOk}>
                    <ApprovalCard
                      key={`${pending.element}-${pending.capturedAt}`}
                      request={toApprovalRequest(pending, `browser-${pending.element}-${pending.capturedAt}`, [], t)}
                      onDeny={() => approveResolve.current?.(false)}
                      onApprove={() => {
                        approveResolve.current?.(true);
                        return true;
                      }}
                    />
                  </FloatOk>
                ) : undefined
              }
              extra={
                extras.length || (live && running) ? (
                  <div className="lb-run-extras">
                    {live && running ? (
                      <div className="lb-run-controls">
                        <button data-weight="light" className="lb-chip" onClick={takeOver}><Hand size={ICON.xs} /> Take over</button>
                      </div>
                    ) : null}
                    {extras.map((it) =>
                      it.kind === "action" ? (
                        !live && it.retry ? (
                          <div key={it.key} className="lb-run-controls">
                            <button data-weight="light" className="lb-chip" onClick={() => retry(it.retry!)}><RotateCw size={ICON.xs} /> Retry the step that didn't work</button>
                          </div>
                        ) : null
                      ) : (
                        <React.Fragment key={it.key}>{renderItem(it)}</React.Fragment>
                      ),
                    )}
                  </div>
                ) : null
              }
            />
          );
        })}

        <SafetyFlagBanners sources={["browser"]} />

        {running && mode.current === "quick" && ai.steps.length ? (
          <div className="lb-pc-steps" role="group" aria-label="What Lens is doing on this PC">
            {ai.steps.map((st) =>
              st.state === "awaiting" ? (
                <ProposalApproval key={st.call_id} proposal={st} onDecide={(ok) => ai.confirm(st.call_id, ok)} />
              ) : (
                <div key={st.call_id} className={`lb-pc-step is-${st.state}`} role="status">
                  {st.state === "running" ? <Loader2 size={ICON.sm} className="lb-spin" /> : st.state === "ok" ? <Check size={ICON.sm} /> : <X size={ICON.sm} />}
                  <span>{stepLine(st)}</span>
                </div>
              ),
            )}
          </div>
        ) : null}

        {running && (ai.status === "running" || ai.status === "waiting") && mode.current === "quick" && !handedOff.current ? (
          ai.text ? (
            <div className="lb-msg lb-reply"><div className="lb-answer-text"><MarkdownLite text={ai.text} /></div></div>
          ) : (
            <div className="lb-reply-wait" role="status" aria-label="Lens is answering"><span /><span /><span /></div>
          )
        ) : null}

        {plan ? (
          <div className="lb-ask-plan" role="group" aria-label="Folders Lens suggests">
            <b><FolderPlus size={ICON.sm} /> {plan.title}</b>
            <ul>
              {plan.lines.map((l) => (
                <li key={l.id}><span>{l.text}</span><span className="lb-dim">{l.detail}</span></li>
              ))}
            </ul>
            <div className="lb-ask-row">
              <button data-weight="light" className="lb-chip" onClick={() => setPlan(null)}>Not now</button>
              <button
                data-weight="heavy"
                className="lb-chip"
                disabled={!onApplyTabPlan}
                onClick={() => {
                  const p = plan;
                  setPlan(null);
                  void Promise.resolve(onApplyTabPlan?.(p)).catch(oops("make those folders"));
                }}
              >
                Make folders
              </button>
            </div>
          </div>
        ) : null}
      </div>

      <AskComposer
        boxed
        attach={attach}
        fill={fill}
        onAttached={onAttached}
        tabs={tabs}
        activeTab={acting?.tabId ? tabs.find((x) => x.id === acting.tabId) ?? null : null}
        skills={skills}
        notes={notes}
        queue={queued}
        running={running}
        steering={running && mode.current === "agent"}
        onSend={send}
        onStop={stop}
        onSendNow={(id) => {
          setQueued((q) => toFront(q, id));
          // Keep what was already written, and drop the rest of the old answer's events so they
          // can't land in the next one.
          if (mode.current === "quick" && ai.text) push({ kind: "answer", key: key(), text: `${ai.text}…`, at: Date.now() });
          stop();
          ai.reset();
        }}
        onUnqueue={(id) => setQueued((q) => unqueue(q, id))}
        onSaveSkill={(sk, was) =>
          setCustomSkills((list) => {
            const next = saveSkill(list, sk, was);
            saveSkills(next);
            return next;
          })
        }
        onRemoveSkill={(slash) =>
          setCustomSkills((list) => {
            const next = removeSkill(list, slash);
            saveSkills(next);
            return next;
          })
        }
        onAddNote={(text) =>
          setNotes((list) => {
            const next = addNote(list, text);
            saveNotes(next);
            return next;
          })
        }
        onRemoveNote={(id) =>
          setNotes((list) => {
            const next = removeNote(list, id);
            saveNotes(next);
            return next;
          })
        }
      />
    </div>
  );
}

/** Saves an answer into Downloads as a Markdown file (listed with the downloads). */
/** A code block saved into Downloads, named and typed by its language (codeFile in ask/export.ts). */
function saveCode(lang: string, text: string) {
  const f = codeFile(lang, text);
  void saveTexts(f.stem, "", [[f.ext, text]]).then(() => toast.success(`Saved ${f.stem}.${f.ext} to Downloads`)).catch(oops("save that code"));
}

/** The reply's "More" menu: what doesn't need a key of its own in the row. Opens up when the
 *  reply sits low in the chat, so it never hides under the chat box. */
function ReplyMore({ text, onAsk }: { text: string; onAsk?(): void }) {
  const [open, setOpen] = useState<null | "up" | "down">(null);
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(null);
    };
    document.addEventListener("pointerdown", away);
    // The first item takes focus so arrows and Enter work straight away.
    wrap.current?.querySelector<HTMLButtonElement>("[role=menuitem]")?.focus();
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  const toggle = () => {
    if (open) return setOpen(null);
    const r = btn.current?.getBoundingClientRect();
    const box = btn.current?.closest(".lb-thread")?.getBoundingClientRect();
    setOpen(r && box && box.bottom - r.bottom < 150 && r.top - box.top > 150 ? "up" : "down");
  };
  const close = (back = true) => {
    setOpen(null);
    if (back) btn.current?.focus();
  };
  const run = (f: () => void) => () => {
    close(false);
    f();
  };
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const items = Array.from(wrap.current?.querySelectorAll<HTMLButtonElement>("[role=menuitem]") ?? []);
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    items[(at + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length]?.focus();
  };
  return (
    <div className="lb-reply-more" ref={wrap}>
      <button ref={btn} type="button" data-weight="light" className="lb-reply-act" aria-label="More options" aria-haspopup="menu" aria-expanded={!!open} onClick={toggle}>
        <Ellipsis size={ICON.sm} />
      </button>
      {open ? (
        <div className={`lb-reply-menu is-${open}`} role="menu" aria-label="More options" onKeyDown={keys}>
          <button type="button" data-weight="light" role="menuitem" onClick={run(() => void navigator.clipboard?.writeText(plainOf(text)).then(() => toast.success("Copied as plain text")).catch(oops("copy that")))}>
            <Pilcrow size={ICON.sm} /> Copy as plain text
          </button>
          {onAsk ? (
            <button type="button" data-weight="light" role="menuitem" onClick={run(onAsk)}>
              <MessageSquareQuote size={ICON.sm} /> Ask about this
            </button>
          ) : null}
          <button type="button" data-weight="light" role="menuitem" onClick={run(() => void saveTexts(stemOf(text), "", [["md", text]]).then(() => toast.success("Saved to Downloads")).catch(oops("save that")))}>
            <Download size={ICON.sm} /> Save to Downloads
          </button>
        </div>
      ) : null}
    </div>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(id);
  }, [copied]);
  return (
    <button
      type="button"
      data-weight="light"
      className="lb-reply-act"
      aria-label={copied ? "Copied" : "Copy"}
      onClick={() => void navigator.clipboard?.writeText(text).then(() => setCopied(true)).catch(oops("copy that"))}
    >
      {copied ? <Check size={ICON.sm} /> : <Copy size={ICON.sm} />}
    </button>
  );
}

/** Splits a chat into turns: each person's message and what followed it. */
function segments(items: AgentItem[]): { key: string; user: AgentItem | null; rest: AgentItem[] }[] {
  const out: { key: string; user: AgentItem | null; rest: AgentItem[] }[] = [];
  for (const it of items) {
    if (it.kind === "user" && !it.text.startsWith("Steer: ")) out.push({ key: it.key, user: it, rest: [] });
    else if (out.length) out[out.length - 1].rest.push(it);
    else out.push({ key: it.key, user: null, rest: [it] });
  }
  return out;
}

/** Lens home: the approval floats over the page (top right), where it reads as a question, not a pane. */
function FloatOk({ on, children }: { on: boolean; children: React.ReactNode }) {
  if (!on) return <>{children}</>;
  return <div className="lb-ok-float" role="dialog" aria-label="Needs your OK">{children}</div>;
}
