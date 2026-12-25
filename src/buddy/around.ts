// Lens Buddy: what else is going on in Lens, read from the events Lens already sends. Music, the Guide
// and a Focus session are on or off. Something long, a download, a transcript, an app being set up,
// files on the move, an answer that took a while, is worth a party hat when it has gone well.
//
// Pure: events in, news out. The listening is in useLensDoing.ts. What a job is about is never said or
// kept: a file on the move is told from the others by its path, and that is let go when the job is over.
import { AI_EVENT } from "../pets/life/magicLink";
import type { TimerNow } from "./types";

/** What kind of long thing is done. */
export type JobKind = "answer" | "transcript" | "app" | "download" | "move" | "focus";

/** What Buddy on the desktop says when one is done. */
export const DONE_LINE: Record<JobKind, string> = {
  answer: "Lens is done. That was a long one.",
  transcript: "Your transcript is ready.",
  app: "Your app is ready.",
  download: "Your download is done.",
  move: "Your file has moved.",
  focus: "That's a Focus session done. Take a break.",
};

/** A job has to take this long for its end to be worth a hat. */
export const LONG_MS = 45_000;
/** No more jobs than this are timed at once. The oldest make way: a job that never says it is over must not pile up. */
const JOBS_KEPT = 60;

/** One word from a job: it is still going, or it is over. */
export interface JobNews {
  kind: JobKind;
  /** Which one, among all there are. */
  job: string;
  /** Not there while it is still going. */
  over?: "well" | "badly";
  /** When it began, where it says so (ms). Otherwise that is when it was first heard of. */
  since?: number;
}

/** Times jobs by what they say, and picks out the long ones that went well. */
export class LongJobs {
  private readonly began = new Map<string, number>();

  /** The kind of thing that is done now and was long, or null. */
  hear(all: readonly JobNews[], now: number): JobKind | null {
    let done: JobKind | null = null;
    for (const { kind, job, over, since } of all) {
      const key = `${kind}:${job}`;
      const from = this.began.get(key);
      if (!over) {
        if (from === undefined) this.began.set(key, Math.min(now, since ?? now));
        continue;
      }
      this.began.delete(key);
      // One that was over before anyone listened (yesterday's downloads) was never heard going.
      if (over === "well" && from !== undefined && now - from >= LONG_MS) done = kind;
    }
    while (this.began.size > JOBS_KEPT) this.began.delete(this.began.keys().next().value as string);
    return done;
  }
}

const rec = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
const id = (v: unknown): string => (typeof v === "string" || typeof v === "number" ? String(v) : "");
const went = (error: unknown): "well" | "badly" => (error ? "badly" : "well");

/** How each event names a job, and says how it stands. */
const READERS: Record<string, (payload: unknown) => JobNews[]> = {
  [AI_EVENT.delta]: (p) => [{ kind: "answer", job: id(rec(p).id) }],
  [AI_EVENT.toolProposal]: (p) => [{ kind: "answer", job: id(rec(p).id) }],
  [AI_EVENT.toolResult]: (p) => [{ kind: "answer", job: id(rec(p).id) }],
  [AI_EVENT.done]: (p) => [{ kind: "answer", job: id(rec(p).id), over: went(rec(p).error) }],
  "lens://transcribe/progress": (p) => [{ kind: "transcript", job: id(rec(p).id) }],
  "lens://transcribe/done": (p) => [{ kind: "transcript", job: id(rec(p).id), over: went(rec(p).error) }],
  "lens://apps/progress": (p) => {
    const { jobId, op, stage } = rec(p);
    // An app that is taken off this PC is no party.
    if (op === "uninstall") return [];
    return [{ kind: "app", job: id(jobId), ...(stage === "done" ? { over: "well" as const } : stage === "failed" ? { over: "badly" as const } : {}) }];
  },
  "lens://browser/downloads": (p) =>
    (Array.isArray(p) ? p : []).map((one) => {
      const { id: job, state, startedMs } = rec(one);
      const over = state === "downloading" ? undefined : state === "done" || state === "complete" || state === "completed" ? ("well" as const) : ("badly" as const);
      return { kind: "download" as const, job: id(job), over, since: typeof startedMs === "number" && startedMs > 0 ? startedMs : undefined };
    }),
  "lens://cleaner/move-progress": (p) => {
    const { path, done, total } = rec(p);
    return [{ kind: "move", job: id(path), ...(typeof done === "number" && done === total ? { over: "well" as const } : {}) }];
  },
};

/** The events that say how a long thing is going. */
export const JOB_EVENTS: readonly string[] = Object.keys(READERS);

/** What an event says about the jobs it is about. One that names none says nothing. */
export const jobNews = (event: string, payload: unknown): JobNews[] => (Object.hasOwn(READERS, event) ? READERS[event](payload).filter((n) => n.job !== "") : []);

// ── Focus sessions (Lens Timer) ────────────────────────────────────────────────────────────────

/** A Lens Timer, as far as a Focus session and a sign go. */
export interface FocusTimer {
  id: number;
  kind?: string;
  label?: string;
  endsAtMs?: number | null;
  /** How long a paused one has left. */
  remainingMs?: number;
  paused?: boolean;
  done?: boolean;
  phase?: string | null;
  /** Focus rounds finished. */
  round?: number;
}

/** Whether a Focus session is running: a round of one, or a plain timer called that. */
export const focusing = (all: readonly FocusTimer[]): boolean =>
  all.some((t) => !t.paused && !t.done && !!t.endsAtMs && (t.kind === "pomodoro" ? t.phase === "focus" : t.kind === "timer" && /^(?:pomodoro|focus)\b/i.test(t.label ?? "")));

/** Notices the end of each Focus round. */
export class FocusRounds {
  private seen: Map<number, number> | null = null;

  /** True when a round has ended since the last list. The first list is only where things stand. */
  hear(all: readonly FocusTimer[]): boolean {
    const was = this.seen;
    this.seen = new Map(all.filter((t) => t.kind === "pomodoro").map((t) => [t.id, t.round ?? 0]));
    if (!was) return false;
    return [...this.seen].some(([one, round]) => was.has(one) && round > was.get(one)!);
  }
}

/** "Time's up" stays on its sign this long after a timer has rung, unless the person is done with it sooner. */
export const RANG_MS = 60_000;

/** Which timer a sign counts down (sign.ts): one that has just rung, or else the next that will. */
export class NextTimer {
  private last: TimerNow | null = null;
  private going = new Set<number>();
  private rang: { id: number; at: number } | null = null;

  /** One has just rung, so there is news again in `RANG_MS`, whatever the list does. */
  get rings(): boolean {
    return this.last?.done === true;
  }

  /** The same object for as long as nothing has changed about it. */
  hear(all: readonly FocusTimer[], now: number): TimerNow | null {
    const mine = all.filter((t) => t.kind !== "alarm");
    // One that had rung before anyone listened is old news.
    const fresh = mine.find((t) => t.done && this.going.has(t.id));
    if (fresh) this.rang = { id: fresh.id, at: now };
    this.going = new Set(mine.filter((t) => !t.done).map((t) => t.id));
    const { rang } = this;
    if (rang && (now - rang.at >= RANG_MS || !mine.some((t) => t.done && t.id === rang.id))) this.rang = null;
    // One that is paused comes after all that run.
    const left = (t: FocusTimer): number => (t.paused || !t.endsAtMs ? Number.MAX_SAFE_INTEGER : t.endsAtMs);
    const [next] = mine.filter((t) => !t.done && (t.endsAtMs || t.remainingMs)).sort((a, b) => left(a) - left(b));
    const want: TimerNow | null = this.rang
      ? { endsAtMs: null, remainingMs: 0, done: true }
      : next ? { endsAtMs: next.paused ? null : (next.endsAtMs ?? null), remainingMs: next.remainingMs ?? 0, done: false } : null;
    const was = this.last;
    const same = want && was && want.endsAtMs === was.endsAtMs && want.remainingMs === was.remainingMs && want.done === was.done;
    return same ? was : (this.last = want);
  }
}
