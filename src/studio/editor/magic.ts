// Lens Magic in Lens Studio: plain words in, a short change list out, laid on the draft (never on
// the live desktop). Recipes answer first with no AI (recipes.ts); the AI picked in Settings ›
// Lens Magic answers what they can't, through askText (no tools: it can only suggest values, which
// the draft then checks). Studio shows which tier answered.
import { askText } from "../../ai/askText";
import { LOOK_SETTINGS } from "./catalogue";
import { CHAT_CONTROLS } from "./chatLook";
import { fromRecipes, type Suggestion } from "./recipes";
import { packById, THEME_PACKS } from "../../themes/packs";
import { frameOf, fromAI, type Values } from "./model";

/** The settings list the AI sees: path, name and what values are allowed, one per line. */
export function settingsBrief(): string {
  const lines = LOOK_SETTINGS.filter((s) => !s.hidden && !s.careful).map((s) => {
    const sc = s.schema;
    const allowed = sc.enum
      ? sc.enum.map((v) => JSON.stringify(v)).join("|")
      : sc.type === "boolean"
        ? "true|false"
        : sc.type === "integer" || sc.type === "number"
          ? `${sc.type} ${sc.minimum ?? ""}..${sc.maximum ?? ""}`
          : sc.format === "hex-color"
            ? "#RRGGBB"
            : sc.pattern === "pack"
              ? "a theme pack id"
              : "text";
    return `${s.path} (${s.label}): ${allowed}`;
  });
  for (const c of CHAT_CONTROLS) {
    const allowed =
      c.kind === "choice" || c.kind === "emoji"
        ? c.values.map((v) => JSON.stringify(v)).join("|")
        : c.kind === "toggle"
          ? "true|false"
          : c.kind === "range"
            ? `number ${c.min}..${c.max}${c.auto !== undefined ? ` (${c.auto} = auto)` : ""}`
            : "#RRGGBB or null";
    lines.push(`chat.${c.key} (Lens Chat: ${c.title}): ${allowed}`);
  }
  return lines.join("\n");
}

const packList = () =>
  THEME_PACKS.slice(0, 40)
    .map((p) => `${p.id} (${p.label})`)
    .join(", ");

export function magicPrompt(ask: string, values: Values): string {
  const now = Object.entries(values)
    .filter(([k]) => !k.startsWith("wallpaper.") || k === "wallpaper.scene")
    .slice(0, 160)
    .map(([k, v]) => `${k}=${JSON.stringify(v)}`)
    .join("; ");
  const preset = packById(String(values["theme.preset"] ?? ""))?.label ?? String(values["theme.preset"] ?? "");
  return [
    "You help someone design their Windows desktop in Lens Studio. Suggest changes to Lens look settings only.",
    "Answer with one JSON object and nothing else: {\"say\": \"one or two plain sentences about the look\", \"changes\": {\"setting.path\": value}}.",
    "Use only the paths and values listed. At most 25 changes. Keep text readable (contrast). A theme never moves the Dock unless the person asked about the Dock.",
    "A theme brings its own accent colour, corners, icons, folders and window buttons. Give with it only those the person wants to keep or change, for example theme.accentMode and theme.customAccent as they are now.",
    ...(frameOf(values) === "windows" ? ["Other apps' windows have Windows' own frames: leave windowControls.frameStyle out unless the person asked about window frames or borders."] : []),
    `Theme pack ids: ${packList()}.`,
    "Settings:",
    settingsBrief(),
    `Current theme: ${preset}. Current values: ${now}`,
    `The person asks: ${ask.slice(0, 600)}`,
  ].join("\n");
}

/** The first JSON object in a model's answer, or null. */
export function parseAnswer(text: string): { say: string; changes: Record<string, unknown> } | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const o = JSON.parse(text.slice(start, end + 1));
    if (!o || typeof o !== "object" || typeof o.changes !== "object" || o.changes === null || Array.isArray(o.changes)) return null;
    const say = typeof o.say === "string" ? o.say.slice(0, 400) : "Here's a look.";
    return { say, changes: o.changes as Record<string, unknown> };
  } catch {
    return null;
  }
}

/**
 * Asks for a look. Recipes first when `preferRecipes` (or when no AI is set up); the AI when the
 * words need more than a recipe, falling back to a recipe if the AI can't answer.
 */
export async function askMagic(ask: string, values: Values, opts: { preferRecipes?: boolean } = {}): Promise<Suggestion> {
  const recipe = fromRecipes(ask, values);
  if (recipe && opts.preferRecipes !== false) return recipe;
  try {
    const answer = parseAnswer(await askText(magicPrompt(ask, values), { timeoutMs: 60000, reason: "to design a desk" }));
    if (answer) return { ...answer, changes: fromAI(answer.changes), tier: "ai" };
  } catch (e) {
    if (recipe) return recipe;
    throw e;
  }
  if (recipe) return recipe;
  throw new Error("Lens Magic couldn't turn that into settings. Try naming a colour, a mood or a part, like \"warmer\" or \"bigger Dock\".");
}
