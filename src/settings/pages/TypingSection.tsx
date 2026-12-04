/**
 * Settings › Time & Language › Typing: autocorrect like Word's (File › Options › Proofing ›
 * AutoCorrect), for every text box in Lens and, if wanted, web pages in Lens Browser.
 * Plan: docs/plans/qa-languages-autocorrect.md §3.
 */
import React, { useMemo, useState } from "react";
import type { LensConfig } from "../../types/lens";
import { readTyping, typingPatch, type TypingSettings } from "../../autocorrect/settings";
import { REPLACEMENTS_EN } from "../../autocorrect/lists";
import { Row, Section, Toggle } from "../ui/primitives";
import { t } from "../../i18n";

const RULES: { key: keyof TypingSettings; label: string; desc: string }[] = [
  { key: "replace", label: "Fix typos as you type", desc: "teh becomes the, (c) becomes ©, plus your own list below." },
  { key: "sentenceCaps", label: "Capitalise the first word of a sentence", desc: "Skips Mr., e.g. and other short forms." },
  { key: "twoCaps", label: "Fix TWo INitial CApitals", desc: "THursday becomes Thursday." },
  { key: "dayNames", label: "Capitalise days of the week", desc: "monday becomes Monday." },
  { key: "capsLock", label: "Fix an accidental Caps Lock", desc: "hELLO becomes Hello." },
  { key: "smartQuotes", label: "Curly quotes", desc: "\"Straight\" quotes become “curly” ones." },
  { key: "dashes", label: "Dashes", desc: "Two hyphens become a long dash." },
  { key: "fractions", label: "Fractions", desc: "1/2 becomes ½." },
];

export const TypingSection: React.FC<{ config: LensConfig; updateConfig: (c: LensConfig) => void; forceOpen?: boolean }> = ({ config, updateConfig, forceOpen }) => {
  const typing = useMemo(() => readTyping(config.typing), [config.typing]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [find, setFind] = useState("");

  const save = (next: TypingSettings) => updateConfig({ ...config, typing: typingPatch(next).typing as LensConfig["typing"] });
  const set = (key: keyof TypingSettings, value: boolean) => save({ ...typing, [key]: value });

  const own = Object.entries(typing.custom);
  const builtIn = Object.entries(REPLACEMENTS_EN);
  const q = find.trim().toLowerCase();
  const shownBuiltIn = q ? builtIn.filter(([a, b]) => a.includes(q) || b.toLowerCase().includes(q)).slice(0, 30) : [];

  const add = () => {
    const key = from.trim().toLowerCase();
    if (!key || !to.trim()) return;
    save({ ...typing, custom: { ...typing.custom, [key]: to.trim() }, keep: typing.keep.filter((k) => k.toLowerCase() !== key) });
    setFrom("");
    setTo("");
  };
  const remove = (key: string) => {
    const custom = { ...typing.custom };
    delete custom[key];
    save({ ...typing, custom });
  };

  return (
    <Section id="typing" title="Typing" summary={typing.on ? "Autocorrect on" : "Autocorrect off"} forceOpen={forceOpen}>
      <Row label="Autocorrect" desc="Fixes typos and capitals as you type in Lens, like Word does. Ctrl+Z or Backspace right after puts back what you typed.">
        <Toggle checked={typing.on} label="Autocorrect" onChange={(v) => set("on", v)} />
      </Row>
      {typing.on && (
        <>
          {RULES.map((r) => (
            <Row key={r.key} label={r.label} desc={r.desc}>
              <Toggle checked={typing[r.key] as boolean} label={r.label} onChange={(v) => set(r.key, v)} />
            </Row>
          ))}
          <Row label="Web pages in Lens Browser" desc="Also correct what you type on websites. Code editors, passwords and sites that correct on their own are left alone.">
            <Toggle checked={typing.browser} label="Web pages in Lens Browser" onChange={(v) => set("browser", v)} />
          </Row>
          <Row label="One-line boxes" desc="Names and titles too. Search boxes and addresses are never corrected.">
            <Toggle checked={typing.singleLine} label="One-line boxes" onChange={(v) => set("singleLine", v)} />
          </Row>

          <div className="sh-row ac-own" data-autocorrect="off">
            <div className="sh-row-text">
              <div className="sh-row-label">{t("Your replacements")}</div>
              <div className="sh-row-desc">{t("Type a short form and Lens writes it out. Yours win over the built-in list.")}</div>
              <form
                className="ac-add"
                onSubmit={(e) => {
                  e.preventDefault();
                  add();
                }}
              >
                <input className="cc-input" aria-label={t("Replace")} placeholder={t("Replace")} value={from} maxLength={40} onChange={(e) => setFrom(e.target.value)} />
                <input className="cc-input" aria-label={t("With")} placeholder={t("With")} value={to} maxLength={200} onChange={(e) => setTo(e.target.value)} />
                <button type="submit" className="cc-btn" data-weight="medium" disabled={!from.trim() || !to.trim()}>
                  {t("Add")}
                </button>
              </form>
              {own.length > 0 && (
                <ul className="ac-list" aria-label={t("Your replacements")}>
                  {own.map(([a, b]) => (
                    <li key={a}>
                      <span className="ac-from">{a}</span>
                      <span className="ac-to">{b}</span>
                      <button type="button" className="cc-btn ac-remove" data-weight="light" aria-label={t("Remove {word}", { word: a })} onClick={() => remove(a)}>
                        {t("Remove")}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="sh-row ac-own" data-autocorrect="off">
            <div className="sh-row-text">
              <div className="sh-row-label">{t("Built-in list")}</div>
              <div className="sh-row-desc">{t("{n} common typos and symbols. Search to see what Lens fixes.", { n: builtIn.length })}</div>
              <input className="cc-input" type="search" aria-label={t("Search the built-in list")} placeholder={t("Search, for example teh")} value={find} onChange={(e) => setFind(e.target.value)} />
              {shownBuiltIn.length > 0 && (
                <ul className="ac-list" aria-label={t("Built-in replacements")}>
                  {shownBuiltIn.map(([a, b]) => (
                    <li key={a}>
                      <span className="ac-from">{a}</span>
                      <span className="ac-to">{b}</span>
                    </li>
                  ))}
                </ul>
              )}
              {q && !shownBuiltIn.length && <div className="sh-row-desc">{t("Not in the list. Add it to yours above.")}</div>}
            </div>
          </div>

          {typing.keep.length > 0 && (
            <Row label="Left alone" desc={t("Words you undid twice, so Lens stops changing them: {words}.", { words: typing.keep.join(", ") })}>
              <button type="button" className="cc-btn" data-weight="light" onClick={() => save({ ...typing, keep: [] })}>
                {t("Clear")}
              </button>
            </Row>
          )}
        </>
      )}
    </Section>
  );
};
