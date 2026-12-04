// Small pure helpers the store's screens share: the deep-link parameters, the maker line, the
// words for what a plugin can reach, and errors in plain words. Unit-tested in storeUi.test.ts.
import { failText } from "../ui/oops";
import type { AccessLine } from "./model";
import { sectionFromView, type StoreSectionId } from "./sections";
import type { PluginTrust } from "./types";

export type StoreView = StoreSectionId;

export interface StoreParams {
  view?: StoreView;
  app?: string;
  plugin?: string;
  query: string;
}

/** `?surface=apps&view=<section>&app=<id>&plugin=<id>&q=<query>`. `view` takes any section id
 *  (overview, apps, plugins, games, wallpapers, themes, library) and the old names (discover,
 *  updates). A plugin link opens on Plugins even without `view=plugins`, so one parameter is
 *  enough to share a plugin. */
export function storeParams(search: string | URLSearchParams): StoreParams {
  const p = typeof search === "string" ? new URLSearchParams(search) : search;
  const clean = (v: string | null) => (v && /^[a-z0-9][a-z0-9._-]{0,63}$/i.test(v) ? v : undefined);
  const plugin = clean(p.get("plugin"));
  const app = plugin ? undefined : clean(p.get("app"));
  const view = sectionFromView(p.get("view")) ?? (plugin ? "plugins" : undefined);
  return { view, app, plugin, query: p.get("q") ?? "" };
}

/** Who stands behind a plugin, as plain text (no coloured badge). */
export const MAKER_LINE: Record<PluginTrust, string> = {
  campton: "Made by Campton",
  checked: "Checked by Lens",
  file: "From a file",
};

/** The second line under a sensitive item: it asks again at the moment it would act. */
export function asksAgain(line: AccessLine): string | null {
  if (!line.sensitive) return null;
  if (line.permission === "launch-apps") return "Asks again for each app";
  if (line.permission === "open-urls") return "Asks again for each site";
  return "Asks again each time";
}

/** What the page says when a plugin can reach nothing. */
export const REACHES_NOTHING = "Nothing. It shows the time and matches your theme.";

/** A backend failure in words a person can act on. Long or technical messages are replaced. */
export function plainError(action: "add" | "turnOn" | "turnOff" | "remove", name: string, raw: unknown): string {
  const verb = { add: "add", turnOn: "turn on", turnOff: "turn off", remove: "remove" }[action];
  const text = failText(`${verb} ${name}`, raw instanceof Error ? raw.message : raw);
  // failText keeps only a short sentence meant for people; with none, say what to do next.
  return text === `Couldn't ${verb} ${name}.` ? `${text} Try again, or restart Lens if it keeps happening.` : text;
}

/** The text a broken plugin shows: what is wrong, then what to do. */
export function fixText(error: string | null | undefined, fromFile = false): string {
  const e = (error ?? "").trim();
  const what = e && e.length <= 160 ? e.replace(/\.?$/, ".") : "Its files no longer pass Lens's checks.";
  return `${what} ${fromFile ? "Remove it, then add it again from its file." : "Press Fix to get a fresh copy."}`;
}
