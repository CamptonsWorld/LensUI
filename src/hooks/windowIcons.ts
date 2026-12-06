import type { RunningWindow } from "../types/lens";

/**
 * Window icons by key. `lens://windows-changed` and `get_window_list_cmd` carry `iconKey`, not the
 * icon itself; a page fetches each key once and keeps it, so a focus change sends a few hundred
 * bytes instead of every icon again (docs/plans/performance.md, Wave A).
 */
export type IconFetcher = (keys: string[]) => Promise<Record<string, string | null | undefined>>;

/** A key the backend could not answer is asked again after this long. */
export const ICON_MISS_RETRY_MS = 10 * 60_000;
const MAX_ICONS = 512;

export function createIconCache(fetchIcons: IconFetcher, now: () => number = Date.now) {
  const icons = new Map<string, string>();
  const missedAt = new Map<string, number>();
  const inflight = new Map<string, Promise<void>>();

  const store = (key: string, url: string) => {
    if (icons.get(key) === url) return;
    icons.delete(key);
    icons.set(key, url);
    missedAt.delete(key);
    if (icons.size > MAX_ICONS) icons.delete(icons.keys().next().value as string);
  };

  /** Keys in `list` with no icon yet (and not a recent miss), each once. */
  const need = (list: readonly RunningWindow[]): string[] => {
    const out = new Set<string>();
    const t = now();
    for (const w of list) {
      const k = w.iconKey;
      if (!k || w.iconDataUrl || icons.has(k)) continue;
      const miss = missedAt.get(k);
      if (miss !== undefined && t - miss < ICON_MISS_RETRY_MS) continue;
      out.add(k);
    }
    return [...out];
  };

  const ensure = async (keys: string[]): Promise<void> => {
    const waits: Promise<void>[] = [];
    const fresh: string[] = [];
    for (const k of keys) {
      const p = inflight.get(k);
      if (p) waits.push(p);
      else fresh.push(k);
    }
    if (fresh.length) {
      const p = fetchIcons(fresh)
        .then((got) => {
          const t = now();
          for (const k of fresh) {
            const url = got?.[k];
            if (typeof url === "string" && url) store(k, url);
            else missedAt.set(k, t);
          }
        })
        .catch(() => {
          // Asked again on the next list.
        })
        .finally(() => fresh.forEach((k) => inflight.delete(k)));
      fresh.forEach((k) => inflight.set(k, p));
      waits.push(p);
    }
    await Promise.all(waits);
  };

  /** The list with each window's icon filled in from the cache. Inline icons are kept and learned. */
  const hydrate = (list: readonly RunningWindow[]): RunningWindow[] =>
    list.map((w) => {
      if (w.iconKey && w.iconDataUrl) {
        store(w.iconKey, w.iconDataUrl);
        return w;
      }
      const url = w.iconKey ? icons.get(w.iconKey) : undefined;
      return url ? { ...w, iconDataUrl: url } : w;
    });

  /** Fetches the icons the list still needs, then hands back the filled-in list. */
  const resolve = async (list: readonly RunningWindow[]): Promise<RunningWindow[]> => {
    const keys = need(list);
    if (keys.length) await ensure(keys);
    return hydrate(list);
  };

  return { need, hydrate, resolve, size: () => icons.size };
}

export type IconCache = ReturnType<typeof createIconCache>;

/** What a page re-renders for: one line per window. */
export function windowsSig(list: readonly RunningWindow[]): string {
  return list
    .map(
      (w) =>
        `${w.hwnd}|${w.title}|${w.isFocused ? 1 : 0}${w.isMinimized ? 1 : 0}${w.isMaximized ? 1 : 0}|${w.iconKey ?? ""}|${w.iconDataUrl?.length ?? 0}`
    )
    .join("\n");
}
