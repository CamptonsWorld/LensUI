/**
 * Lens i18n: deliberately tiny. Flat string dictionaries (locales/<code>.json), `{name}`
 * placeholders, English fallback. Plan: docs/plans/qa-languages-autocorrect.md §2.
 *
 *   import { useLocale, t } from "../i18n";
 *   useLocale();                       // re-render when the language changes
 *   <button aria-label={t("Notifications")}>
 *
 * Keys are either the English text itself ("Quick settings") or an older slug key
 * ("topbar.notifications", found in locales/en.json). A key with no translation shows the English,
 * so wiring a string can never break a screen. Translations load on first use, so each window
 * only downloads the language it shows.
 *
 * Locale resolution: the `locale` setting ("auto" or a code such as "de") → Windows UI language
 * (WebView2 reports it as navigator.language) → "en".
 */
import { useEffect, useMemo, useState } from "react";
import en from "./locales/en.json";

type Dict = Record<string, string>;

/** Every language Lens offers. `reviewed` turns true once a speaker has checked it. */
export const LOCALES: { code: string; label: string; reviewed: boolean }[] = [
  { code: "en", label: "English", reviewed: true },
  { code: "es", label: "Español", reviewed: false },
  { code: "fr", label: "Français", reviewed: false },
  { code: "de", label: "Deutsch", reviewed: false },
  { code: "pt-BR", label: "Português (Brasil)", reviewed: false },
  { code: "it", label: "Italiano", reviewed: false },
  { code: "nl", label: "Nederlands", reviewed: false },
  { code: "pl", label: "Polski", reviewed: false },
  { code: "tr", label: "Türkçe", reviewed: false },
  { code: "ja", label: "日本語", reviewed: false },
  { code: "ko", label: "한국어", reviewed: false },
  { code: "zh-CN", label: "简体中文", reviewed: false },
];

// One dynamic import per language (explicit, so Vite and the test harness both split them).
const LOADERS: Record<string, () => Promise<{ default: Dict }>> = {
  es: () => import("./locales/es.json"),
  fr: () => import("./locales/fr.json"),
  de: () => import("./locales/de.json"),
  "pt-BR": () => import("./locales/pt-BR.json"),
  it: () => import("./locales/it.json"),
  nl: () => import("./locales/nl.json"),
  pl: () => import("./locales/pl.json"),
  tr: () => import("./locales/tr.json"),
  ja: () => import("./locales/ja.json"),
  ko: () => import("./locales/ko.json"),
  "zh-CN": () => import("./locales/zh-CN.json"),
};

const DICTS: Record<string, Dict> = { en };
const CODES = LOCALES.map((l) => l.code);

let current = "en";
const listeners = new Set<(code: string) => void>();

/** "de-AT" → "de", "pt-PT" → "pt-BR", "zh-Hans-CN" → "zh-CN"; unknown languages → "en". */
export function resolveLocale(setting?: string | null, systemLanguage?: string): string {
  const pick = (raw?: string | null): string | null => {
    if (!raw) return null;
    const tag = raw.trim().replace(/_/g, "-");
    const exact = CODES.find((c) => c.toLowerCase() === tag.toLowerCase());
    if (exact) return exact;
    const base = tag.toLowerCase().split("-")[0];
    if (base === "zh") return /tw|hk|mo|hant/i.test(tag) ? null : "zh-CN";
    return CODES.find((c) => c.toLowerCase().split("-")[0] === base) ?? null;
  };
  if (setting && setting !== "auto") {
    const chosen = pick(setting);
    if (chosen) return chosen;
  }
  const sys = systemLanguage ?? (typeof navigator !== "undefined" ? navigator.language : undefined);
  return pick(sys) ?? "en";
}

function announce(code: string) {
  if (typeof document !== "undefined") document.documentElement.lang = code;
  listeners.forEach((fn) => fn(code));
}

/** Switches the language (loading its strings first). Resolves to the code in use. */
export function setLocale(setting?: string | null): string {
  const next = resolveLocale(setting);
  if (next === current) return current;
  current = next;
  if (DICTS[next]) announce(next);
  else {
    LOADERS[next]?.()
      .then((m) => {
        DICTS[next] = m.default;
        if (current === next) announce(next);
      })
      .catch(() => {
        /* the strings stay English; the language picker still shows the choice */
      });
  }
  return current;
}

export function getLocale(): string {
  return current;
}

/** Translate `key` (English text or a slug key), replacing `{name}` placeholders from `vars`. */
export function t(key: string, vars?: Record<string, string | number>, locale = current): string {
  const raw: string | undefined = DICTS[locale]?.[key] ?? (en as Dict)[key];
  let text = raw ?? key;
  if (vars) text = text.replace(/\{(\w+)\}/g, (m, name) => (name in vars ? String(vars[name]) : m));
  return text;
}

/** Translates a string prop if it is one (labels can also be elements, which pass through). */
export function tx<T>(value: T): T {
  return (typeof value === "string" && value ? t(value) : value) as T;
}

/** React hook: re-renders when the language changes, without changing it. Returns the code. */
export function useLocale(): string {
  const [code, setCode] = useState(current);
  useEffect(() => {
    const fn = (c: string) => setCode(c);
    listeners.add(fn);
    if (code !== current) setCode(current);
    return () => {
      listeners.delete(fn);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return code;
}

/** React hook: applies the `locale` setting and returns a translate function bound to it. */
export function useT(setting?: string | null) {
  useEffect(() => {
    if (setting !== undefined) setLocale(setting);
  }, [setting]);
  const code = useLocale();
  return useMemo(() => (key: string, vars?: Record<string, string | number>) => t(key, vars, code), [code]);
}
