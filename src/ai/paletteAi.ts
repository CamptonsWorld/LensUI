/**
 * Commands and AI results for Lens search.
 *
 * - A command ("turn on night light", "mute Spotify", "bigger text") is read by Lens Core with no AI
 *   (debounced). A confident, harmless one becomes a one-key "Do it" result at the top; a risky or unsure
 *   one needs Enter twice. The Top Bar's search adds the row here, the Dock's and the Launcher's through
 *   useUnifiedSearch. The local plan (parseNaturalLanguageActions) wins when it matches.
 * - Question-like queries get an "Ask AI" result near the top; other longer queries get it at the bottom,
 *   just above "Search the web".
 * - "ai: …", "/ask …", "@ai …" open the Ask panel directly and hide everything else.
 *
 * Integration snippet: docs/AI_SURFACES.md §2.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type { SearchItem } from "../search/engine";
import { aiCommand, type AiIntent } from "./surfaceApi";
import { decideIntent, leads, routeQuery, speaksForItself, worthReading, type QueryRoute } from "./intent";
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
  const command = input.intent && (route.kind === "command" || (worthReading(route, input.query) && speaksForItself(input.intent)));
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
      special: route.kind === "question" ? "top" : "bottom",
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

/** What a query means as a command, asked once typing pauses (the latest query wins). null: none, or not known yet. */
export function useTypedIntent(query: string, skip: boolean, debounceMs = 220): AiIntent | null {
  const [intent, setIntent] = useState<{ q: string; intent: AiIntent | null } | null>(null);
  const seq = useRef(0);
  const route: QueryRoute = useMemo(() => routeQuery(query), [query]);

  useEffect(() => {
    if (skip || !worthReading(route, query)) return;
    const my = ++seq.current;
    const t = window.setTimeout(() => {
      aiCommand(query.trim())
        .then((r) => {
          if (my === seq.current) setIntent({ q: query, intent: r });
        })
        .catch(() => {
          if (my === seq.current) setIntent({ q: query, intent: null });
        });
    }, debounceMs);
    return () => window.clearTimeout(t);
  }, [query, route, skip, debounceMs]);

  return intent && intent.q === query ? intent.intent : null;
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
