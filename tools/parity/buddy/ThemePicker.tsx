// The tester's theme picker: one key showing the theme in use (a swatch and its name), opening a grid
// of swatch cards, Dark themes then Light. Arrow keys move through the cards, Enter picks, Escape
// closes; a pick closes it too.
import React, { useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import type { ThemePack } from "../../../src/themes/packs";
import { Pop } from "../../../src/buddy/studio/Pop";

/** A theme drawn small: its base, a lighter band like a window, and its accent. */
const Swatch: React.FC<{ pack: ThemePack }> = ({ pack }) => {
  const light = pack.scheme === "light";
  const base = pack.base ?? (light ? "#f4f4f5" : "#0b0b0e");
  return (
    <span className="bh-swatch" aria-hidden="true" style={{ background: base }}>
      <i style={{ background: light ? "rgb(0 0 0 / 0.08)" : "rgb(255 255 255 / 0.09)" }} />
      <b style={{ background: pack.accentMode === "windows" ? "#2d7d9a" : pack.accent }} />
    </span>
  );
};

export const ThemePicker: React.FC<{ packs: readonly ThemePack[]; value: string; onPick: (id: string) => void }> = ({ packs, value, onPick }) => {
  const [open, setOpen] = useState(false);
  const grid = useRef<HTMLDivElement>(null);
  const now = packs.find((p) => p.id === value) ?? packs[0];
  const groups = [
    { label: "Dark", packs: packs.filter((p) => p.scheme !== "light") },
    { label: "Light", packs: packs.filter((p) => p.scheme === "light") },
  ].filter((g) => g.packs.length);

  // Arrow keys move by card across and by row down, the way the grid is laid out.
  const onKey = (e: React.KeyboardEvent) => {
    const cards = [...(grid.current?.querySelectorAll<HTMLElement>(".bh-card") ?? [])];
    const at = cards.indexOf(document.activeElement as HTMLElement);
    if (at < 0) return;
    const cols = Math.max(1, Math.round((grid.current?.clientWidth ?? 1) / (cards[0].offsetWidth + 6)));
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols, Home: -at, End: cards.length - 1 - at }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    cards[Math.max(0, Math.min(cards.length - 1, at + step))].focus();
  };

  return (
    <Pop
      open={open}
      onOpen={setOpen}
      label="Theme"
      className="bh-theme-pop"
      trigger={(t) => (
        <button type="button" className="bh-theme-key" {...t} aria-label={`Theme: ${now.label}. Change it`}>
          <Swatch pack={now} />
          <span>{now.label}</span>
          <ChevronDown size={13} strokeWidth={2.2} aria-hidden="true" />
        </button>
      )}
    >
      <div className="bh-themes" ref={grid} onKeyDown={onKey}>
        {groups.map((g) => (
          <section key={g.label} aria-label={g.label}>
            <h3>{g.label}</h3>
            <div className="bh-cards" role="radiogroup" aria-label={`${g.label} themes`}>
              {g.packs.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  className="bh-card"
                  aria-checked={p.id === value}
                  tabIndex={p.id === value || (!packs.some((x) => x.id === value) && p === packs[0]) ? 0 : -1}
                  title={p.description}
                  onClick={() => {
                    onPick(p.id);
                    setOpen(false);
                  }}
                >
                  <Swatch pack={p} />
                  <span className="bh-card-name">{p.label}</span>
                  {p.id === value ? <Check className="bh-card-on" size={12} strokeWidth={3} aria-hidden="true" /> : null}
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </Pop>
  );
};
