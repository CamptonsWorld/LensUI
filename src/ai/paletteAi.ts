/**
 * Commands and AI results for Lens search.
 *
 * - A command ("turn on night light", "mute Spotify", "bigger text", "can you open Notepad?") is read
 *   by Lens Core as it is typed, with no AI. A sure one becomes a one-key "Do it" result at the top; one
 *   Lens isn't sure of waits at the bottom and needs Enter twice. The Top Bar's search adds the row here,
 *   the Dock's and the Launcher's through useUnifiedSearch. Where Lens may not act for the person
 *   (Settings › Lens Magic), the short local plan (parseNaturalLanguageActions) is all there is.
 * - Question-like queries get an "Ask AI" result near the top; other longer queries get it at the bottom,
 *   just above "Search the web".
 * - "ai: …", "/ask …", "@ai …" open the Ask panel directly and hide everything else.
 *
 * Integration snippet: docs/AI_SURFACES.md §2.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type { SearchItem } from "../search/engine";
import { aiCommand, type AiIntent } from "./surfaceApi";
import { quiet } from "../failsafe/calls";
import { decideIntent, isCommand, leads, routeQuery, worthReading, type QueryRoute } from "./intent";
import { clipboardActions, type QuickAction } from "./actions";

export interface AiPaletteHandlers {
  /** Opens the Ask panel inline with this prompt (and sends it). */
  openAsk: (prompt: string) => void;
  /** Runs a backend intent. Until client.ts exposes a direct runner, fall back to openAsk(text) with tools. */
  runIntent: (intent: AiIntent, text: string) => void;
  /** Runs a clipboard/notification quick action (see actions.ts). */
  runQuickAction?: (action: QuickAction) => void;
}

export interface AiPaletteInput {
  query: string;
  /** False when AI is off. Then only a command is added, because reading one uses no AI. */
  enabled: boolean;
  /** True when Lens's local plan already matched this query. */
  hasLocalPlan: boolean;
  /** The intent for this exact query, or null/undefined while loading or when none. */
  intent?: AiIntent | null;
  /** Show clipboard quick actions when the query is empty or "clipboard". */
  clipboardPreview?: string;
}

/** Pure: which items to add for this query. Kept separate from the hook so it can be unit-tested. */
export function aiPaletteItems(input: AiPaletteInput, h: AiPaletteHandlers): { items: SearchItem[]; exclusive: boolean } {
  const route = routeQuery(input.query);
  const items: SearchItem[] = [];
  const command = input.intent && isCommand(route, input.query, input.intent);
  if (!input.enabled && !command) return { items, exclusive: false };

  if (route.kind === "ask-exclusive") {
    return {
      exclusive: true,
      items: [
        {
          key: "ai-ask",
          kind: "nl",
          special: "top",
          title: route.prompt ? `Ask AI: ${route.prompt}` : "Type a question for AI",
          subtitle: "Answer appears here · Esc to go back",
          badge: "Ask",
          run: () => {
            if (route.prompt) h.openAsk(route.prompt);
          },
        },
      ],
    };
  }

  if (command && !input.hasLocalPlan) {
    const d = decideIntent(input.intent);
    if (d.show && input.intent) {
      const intent = input.intent;
      items.push({
        key: `ai-intent:${intent.action}`,
        kind: "nl",
        special: leads(intent) ? "top" : "bottom",
        title: d.title,
        subtitle: d.subtitle,
        badge: "Do it",
        confirm: d.confirm ? `Press Enter again to ${d.title.charAt(0).toLowerCase()}${d.title.slice(1)}` : undefined,
        run: () => h.runIntent(intent, input.query.trim()),
      });
    }
  }

  if (!input.enabled) return { items, exclusive: false };

  const prompt = route.kind === "command" ? route.text : route.kind === "question" || route.kind === "maybe" ? route.prompt : "";
  if (prompt && !(route.kind === "command" && input.hasLocalPlan)) {
    items.push({
      key: "ai-ask",
      kind: "nl",
      special: route.kind === "question" && !command ? "top" : "bottom",
      title: `Ask AI: ${prompt}`,
      subtitle: "Answer appears here",
      badge: "Ask",
      run: () => h.openAsk(prompt),
    });
  }

  const ql = input.query.trim().toLowerCase();
  if (h.runQuickAction && input.clipboardPreview && (ql === "clipboard" || ql === "clip")) {
    for (const a of clipboardActions()) {
      items.push({
        key: `ai-quick:${a.id}`,
        kind: "action",
        special: "top",
        title: a.title,
        subtitle: `Clipboard · ${input.clipboardPreview.slice(0, 60)}`,
        badge: "AI",
        run: () => h.runQuickAction?.(a),
      });
    }
  }

  return { items, exclusive: false };
}

/**
 * What a text means as a command. Lens Core reads it in about a millisecond, so it is asked at every
 * key, one question at a time: while it answers, only the newest text waits. null: not a command, or
 * not known yet, so Enter never runs what an earlier text meant. `text` null asks nothing.
 */
export function useReading(text: string | null): AiIntent | null {
  const [read, setRead] = useState<{ q: string; intent: AiIntent | null } | null>(null);
  const wanted = useRef<string | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    wanted.current = text;
    const next = () => {
      const q = wanted.current;
      if (q === null || busy.current) return;
      wanted.current = null;
      busy.current = true;
      aiCommand(q.trim())
        .catch(quiet)
        .then((intent) => {
          busy.current = false;
          if (wanted.current === null) setRead({ q, intent: intent ?? null });
          else next();
        });
    };
    next();
    return () => void (wanted.current = null);
  }, [text]);

  return text !== null && read && read.q === text ? read.intent : null;
}

/** What a search query means as a command, where it may be one. */
export function useTypedIntent(query: string, skip: boolean): AiIntent | null {
  const route: QueryRoute = useMemo(() => routeQuery(query), [query]);
  return useReading(!skip && worthReading(route, query) ? query : null);
}

/** Hook: the rows to merge into the Top Bar search's results. `commands` is off when Lens may not act. */
export function useAiPaletteItems(
  query: string,
  opts: { enabled: boolean; commands: boolean; hasLocalPlan: boolean; clipboardPreview?: string },
  handlers: AiPaletteHandlers
) {
  const intent = useTypedIntent(query, !opts.commands || opts.hasLocalPlan);

  return useMemo(
    () =>
      aiPaletteItems(
        {
          query,
          enabled: opts.enabled,
          hasLocalPlan: opts.hasLocalPlan,
          intent,
          clipboardPreview: opts.clipboardPreview,
        },
        handlers
      ),
    // handlers are expected to be stable (useCallback) in the caller
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [query, intent, opts.enabled, opts.hasLocalPlan, opts.clipboardPreview]
  );
}
