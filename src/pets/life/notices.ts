// What the pet tells you (docs/plans/pets.md §12.3): one-line bubbles for notifications. Pure, so it is tested
// without a window. One bubble at a time, at most one every GAP_MS; while one waits the rest queue, and three or
// more waiting become "3 new". Bodies never reach the pet: only the app's name and the title.

import type { PetSettings } from "../types";

export const GAP_MS = 20_000;
const HOUR_MS = 3_600_000;
const MAX_CHARS = 64;

export type NoticeSource = "lens" | "app" | "sample";

export interface Notice {
  app: string;
  title: string;
  source: NoticeSource;
}

/** "Discord · New message", trimmed to one short line. */
export function noticeText(n: Pick<Notice, "app" | "title">): string {
  const app = n.app.replace(/\.exe$/i, "").trim();
  const title = n.title.replace(/\s+/g, " ").trim();
  const line = app && title ? `${app} · ${title}` : app || title;
  return line.length > MAX_CHARS ? `${line.slice(0, MAX_CHARS - 1).trimEnd()}…` : line;
}

/** Whether this setting lets a notice through. A sample (the lab's "Show me") always shows. */
export function wants(notify: PetSettings["notify"], source: NoticeSource): boolean {
  if (source === "sample") return true;
  if (notify === "off") return false;
  return source === "lens" || notify === "all";
}

export class NoticeQueue {
  private waiting: Notice[] = [];
  private lastAt = -Infinity;
  /** When each bubble of the last hour showed (samples don't count). */
  private shown: number[] = [];

  push(n: Notice): void {
    if (!noticeText(n)) return;
    // A sample jumps the line and the gap: someone just asked to see one.
    if (n.source === "sample") {
      this.waiting.unshift(n);
      this.lastAt = -Infinity;
      return;
    }
    this.waiting.push(n);
  }

  /** The line to show now, or null (nothing waiting, or too soon after the last). */
  next(now: number, perHour = 0): string | null {
    if (!this.waiting.length || now - this.lastAt < GAP_MS) return null;
    const sample = this.waiting[0].source === "sample";
    // The hourly limit (Settings > Pets > Bubbles an hour): past it, the rest wait; a sample always shows.
    this.shown = this.shown.filter((t) => now - t < HOUR_MS);
    if (!sample && perHour > 0 && this.shown.length >= perHour) return null;
    this.lastAt = now;
    if (!sample) this.shown.push(now);
    if (this.waiting.length >= 3) {
      const n = this.waiting.length;
      this.waiting = [];
      return `${n} new notifications`;
    }
    return noticeText(this.waiting.shift()!);
  }

  /** When next() could give something, ms from now; null when nothing waits. */
  dueIn(now: number, perHour = 0): number | null {
    if (!this.waiting.length) return null;
    const gap = Math.max(0, GAP_MS - (now - this.lastAt));
    const live = this.shown.filter((t) => now - t < HOUR_MS);
    if (perHour > 0 && live.length >= perHour && this.waiting[0].source !== "sample") return Math.max(gap, live[live.length - perHour] + HOUR_MS - now);
    return gap;
  }

  clear(): void {
    this.waiting = [];
  }
}

/** Apps that started asking for attention since the last snapshot (by executable path). */
export function newAttention(prev: Set<string>, apps: { exePath: string; processName: string }[]): { names: string[]; now: Set<string> } {
  const now = new Set(apps.map((a) => a.exePath.toLowerCase()));
  const names = apps.filter((a) => !prev.has(a.exePath.toLowerCase())).map((a) => a.processName);
  return { names, now };
}
