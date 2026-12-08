// Skills: asks you use often, saved as one word. Type `/` in the Lens chat composer to pick one.
// Built-in skills come with Lens; your own are plain text kept on this PC (the frame's storage).
// Pure logic, unit-tested in src/__tests__/browserAsk.test.ts. Study plan: docs/plans/dia-parity.md.

export interface Skill {
  /** What follows `/`, lower case, letters, digits and dashes. */
  slash: string;
  name: string;
  /** What Lens is asked to do. The words typed after the skill are added as "Also: …". */
  prompt: string;
  /** One line in the `/` list. */
  sub: string;
  builtIn?: boolean;
  /** Works across tabs: with no `@` tab added, every open tab in the space is used. */
  allTabs?: boolean;
  /** Organises tabs: the reply is a folder plan, shown before anything moves. */
  organise?: boolean;
  /** Runs in Lens with no AI: "export" writes this space's tabs as Markdown. */
  local?: "export";
}

export const BUILT_IN_SKILLS: readonly Skill[] = [
  { slash: "summarise", name: "Summarise", sub: "One line, then the key points", prompt: "Summarise this: a one-line TL;DR, then the key points as a short list.", builtIn: true },
  { slash: "compare", name: "Compare tabs", sub: "Side by side, with a pick", prompt: "Compare these tabs side by side as a Markdown table with the points that matter most, then say which one you'd pick and why in one line.", builtIn: true, allTabs: true },
  { slash: "explain", name: "Explain", sub: "In plain words, with one example", prompt: "Explain this in plain words, with one example.", builtIn: true },
  { slash: "facts", name: "Key facts", sub: "Names, numbers, dates and prices", prompt: "Pull out the key facts: names, numbers, dates, prices and deadlines, as a short list.", builtIn: true },
  { slash: "todo", name: "To-dos", sub: "Every action and date, as a checklist", prompt: "List every action I need to take and every date or deadline, as a Markdown checklist.", builtIn: true },
  { slash: "reply", name: "Draft a reply", sub: "A short, friendly reply to this", prompt: "Draft a short, friendly reply to this, ready to paste. Keep my voice plain and direct.", builtIn: true },
  { slash: "translate", name: "Translate", sub: "Into your language", prompt: "Translate this into {lang}. Keep the formatting.", builtIn: true },
  // Coding (2026-12-07, Campton: "add coding capabilities"): paste code, attach code files, or @ a tab.
  { slash: "code", name: "Write code", sub: "Working code, with how to run it", prompt: "Write the code for this. Use fenced code blocks with the language named, one file per block with its file name above it, then say in two or three lines how to run it.", builtIn: true },
  { slash: "fix", name: "Fix code", sub: "Finds the bug, gives the fixed code", prompt: "Find what's wrong in this code. Say the cause in one or two lines, then give the fixed code in a fenced block with the language named.", builtIn: true },
  { slash: "review", name: "Review code", sub: "What to change, most important first", prompt: "Review this code: bugs first, then risks, then clarity. A short list with line references, and a fixed snippet for anything serious.", builtIn: true },
  { slash: "organise", name: "Organise tabs", sub: "Suggests folders. Nothing moves until you say", prompt: "Group my open tabs into a few folders by topic.", builtIn: true, allTabs: true, organise: true },
  { slash: "export", name: "Export tabs", sub: "Your tabs as a list. Stays on this PC", prompt: "", builtIn: true, local: "export" },
];

export const MAX_SKILLS = 40;
const KEY = "lens.browser.skills.v1";

/** A slash word from a name: "Weekly recap!" becomes "weekly-recap". */
export function slashOf(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 30);
}

/** Built-ins first, then yours; yours can't hide a built-in (same slash gets a number). */
export function allSkills(custom: Skill[]): Skill[] {
  const taken = new Set(BUILT_IN_SKILLS.map((s) => s.slash));
  const mine = custom.map((s) => {
    let slash = s.slash;
    for (let n = 2; taken.has(slash); n++) slash = `${s.slash}-${n}`;
    taken.add(slash);
    return { ...s, slash };
  });
  return [...BUILT_IN_SKILLS, ...mine];
}

/** Skills whose slash or name starts with (or contains) what was typed after `/`. */
export function skillRows(skills: Skill[], query: string): Skill[] {
  const q = query.toLowerCase();
  if (!q) return skills;
  const starts = skills.filter((s) => s.slash.startsWith(q) || s.name.toLowerCase().startsWith(q));
  const has = skills.filter((s) => !starts.includes(s) && (s.slash.includes(q) || s.name.toLowerCase().includes(q)));
  return [...starts, ...has];
}

/** "/compare which is cheaper" → the skill and "which is cheaper". Unknown slashes stay plain text. */
export function parseSkill(text: string, skills: Skill[]): { skill: Skill; rest: string } | null {
  const m = /^\/([a-z0-9-]+)(?:\s+([\s\S]*))?$/i.exec(text.trim());
  if (!m) return null;
  const skill = skills.find((s) => s.slash === m[1].toLowerCase());
  return skill ? { skill, rest: (m[2] ?? "").trim() } : null;
}

/** The instruction a skill sends, with anything typed after it. */
export function skillPrompt(skill: Skill, rest: string, lang = "English"): string {
  const base = skill.prompt.replace(/\{lang\}/g, lang);
  return rest ? `${base}\nAlso: ${rest}` : base;
}

/** A skill as you'd write it: needs a name and something to do. Null when either is missing. */
export function makeSkill(name: string, prompt: string): Skill | null {
  const n = name.replace(/\s+/g, " ").trim().slice(0, 40);
  const p = prompt.trim().slice(0, 2000);
  const slash = slashOf(n);
  if (!n || !p || !slash) return null;
  return { slash, name: n, prompt: p, sub: p.replace(/\s+/g, " ").slice(0, 70) };
}

/** Adds or replaces (by slash) one of your skills; `was` is the slash being edited, if any. */
export function saveSkill(list: Skill[], skill: Skill, was?: string): Skill[] {
  const rest = list.filter((s) => s.slash !== skill.slash && s.slash !== was);
  return [...rest, { ...skill, builtIn: undefined }].slice(-MAX_SKILLS);
}

export function removeSkill(list: Skill[], slash: string): Skill[] {
  return list.filter((s) => s.slash !== slash);
}

const valid = (s: unknown): s is Skill =>
  !!s && typeof s === "object" && typeof (s as Skill).slash === "string" && typeof (s as Skill).name === "string" && typeof (s as Skill).prompt === "string" && /^[a-z0-9-]{1,30}$/.test((s as Skill).slash);

export function loadSkills(): Skill[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    const list: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter(valid).map((s) => ({ slash: s.slash, name: s.name, prompt: s.prompt, sub: typeof s.sub === "string" ? s.sub : s.prompt.slice(0, 70) })).slice(0, MAX_SKILLS) : [];
  } catch {
    return [];
  }
}

export function saveSkills(list: Skill[]) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX_SKILLS)));
  } catch {
    // Storage full or blocked: the skills still work this session.
  }
}
