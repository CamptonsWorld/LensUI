/**
 * Left column: every look and preset with live thumbnails, search and filters
 * (family, mood, colour temperature, motion). Hover a tile to play it. Worlds have a tab of their own.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Ban, Search, Shuffle, Trash2 } from "lucide-react";
import { WORLDS_ON } from "../../../features";
import { FAMILIES, MODES, WORLDS, WORLD_KINDS, allPresets, defaultState, modeById, srgbToOklch, hexToRgb, worldPicture, type BackdropState, type ModeId, type Preset, type ThumbnailService, type WorldAs } from "../engine";
import { MODE_ENERGY } from "../engine/inspire";
import { decodeState } from "../engine";
import type { MyPreset } from "../store";
import { useWorldCards } from "./world";
import { findWorlds, sayAs, type FoundWorld } from "./world-search";

type Tab = "looks" | "presets" | "worlds" | "mine";
const TABS: Tab[] = WORLDS_ON ? ["looks", "presets", "worlds", "mine"] : ["looks", "presets", "mine"];
type Motion = "any" | "calm" | "lively";
type Temp = "any" | "cool" | "warm";

const Thumb: React.FC<{ svc: ThumbnailService | null; state: BackdropState; name: string }> = ({ svc, state, name }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c || !svc) return;
    svc.add(c, state);
    return () => svc.remove(c);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [svc]);
  useEffect(() => {
    if (ref.current && svc) svc.update(ref.current, state);
  }, [state, svc]);
  return (
    <canvas
      ref={ref}
      className="bd-thumb"
      aria-hidden="true"
      data-name={name}
      onPointerEnter={() => ref.current && svc?.setHot(ref.current, true)}
      onPointerLeave={() => ref.current && svc?.setHot(ref.current, false)}
      style={svc?.available ? undefined : { background: `linear-gradient(135deg, ${state.stops.map((s) => s.color).join(",")})` }}
    />
  );
};

function warmthOf(s: BackdropState): number {
  // Average hue position on a warm (red–yellow) vs cool (cyan–violet) axis, chroma-weighted.
  let w = 0;
  let n = 0;
  for (const st of s.stops) {
    const [, c, h] = srgbToOklch(hexToRgb(st.color));
    const warm = Math.cos(((h - 50) * Math.PI) / 180);
    w += warm * c;
    n += c;
  }
  return n > 0 ? 0.5 + 0.5 * (w / n) : 0.5;
}

/** The worlds by kind, with "No world" and "Surprise me" first. A search gives one list, the best match first. */
const WorldTiles: React.FC<{ needle: string; kind: string; current: string | null; onPick: (id: string | null, as?: WorldAs) => void }> = ({ needle, kind, current, onPick }) => {
  const cards = useWorldCards();
  const found = useMemo(() => (needle ? findWorlds(needle, cards) : WORLDS), [needle, cards]);
  const list: readonly FoundWorld[] = found.filter((w) => kind === "all" || w.kind === kind);
  /** The surprises so far, so that none comes twice before all have been shown. */
  const shown = useRef(new Set<string>());
  const surprise = () => {
    const others = list.filter((w) => w.id !== current);
    let fresh = others.filter((w) => !shown.current.has(w.id));
    if (!fresh.length) {
      shown.current.clear();
      fresh = others;
    }
    const next = fresh[Math.floor(Math.random() * fresh.length)];
    if (!next) return;
    shown.current.add(next.id);
    onPick(next.id);
  };
  const tile = (w: FoundWorld) => (
    <button data-weight="light" key={w.id} role="option" aria-selected={current === w.id} aria-description={cards?.[w.id]?.about} className={`bd-tile ${current === w.id ? "on" : ""}`} onClick={() => onPick(w.id, w.as)}>
      <img className="bd-thumb is-art" src={worldPicture(w.id)} alt="" loading="lazy" draggable={false} />
      <span>{w.name}</span>
      {(w.as || w.touch) && <small>{sayAs(w.as) || w.touch}</small>}
    </button>
  );
  if (!list.length) return <p className="bd-empty">No worlds match.</p>;
  if (needle) return <div className="bd-grid is-found">{list.map(tile)}</div>;
  return (
    <>
      <div className="bd-grid">
        <button data-weight="light" role="option" aria-selected={current === null} className={`bd-tile ${current === null ? "on" : ""}`} onClick={() => onPick(null)}>
          <span className="bd-thumb bd-thumb-none">
            <Ban size={18} aria-hidden />
          </span>
          <span>No world</span>
        </button>
        <button data-weight="light" role="option" aria-selected={false} className="bd-tile" onClick={surprise}>
          <span className="bd-thumb bd-thumb-none">
            <Shuffle size={18} aria-hidden />
          </span>
          <span>Surprise me</span>
        </button>
      </div>
      {WORLD_KINDS.map((k) => {
        const own = list.filter((w) => w.kind === k);
        return (
          own.length > 0 && (
            <div key={k} className="bd-group">
              <div className="bd-group-title">{k}</div>
              <div className="bd-grid">{own.map(tile)}</div>
            </div>
          )
        );
      })}
    </>
  );
};

export const LooksPanel: React.FC<{
  svc: ThumbnailService | null;
  current: BackdropState;
  mine: MyPreset[];
  onPickMode: (m: ModeId) => void;
  /** A ready-made look. */
  onPickState: (s: BackdropState, name?: string) => void;
  /** A saved look, exactly as it was saved. */
  onPickMine: (s: BackdropState, name: string) => void;
  onPickWorld: (id: string | null, as?: WorldAs) => void;
  /** A world brings the sky it was made for, rather than standing in front of the look on show. */
  ownSky: boolean;
  onOwnSky: (on: boolean) => void;
  onRemoveMine: (id: string) => void;
}> = ({ svc, current, mine, onPickMode, onPickState, onPickMine, onPickWorld, ownSky, onOwnSky, onRemoveMine }) => {
  const [tab, setTab] = useState<Tab>("looks");
  const [kind, setKind] = useState("all");
  const [q, setQ] = useState("");
  const [family, setFamily] = useState<string>("all");
  const [motion, setMotion] = useState<Motion>("any");
  const [temp, setTemp] = useState<Temp>("any");
  const presets = useMemo(() => allPresets(), []);
  // Looks are shown with the current palette, so you compare shapes, not colours.
  const lookStates = useMemo(() => {
    const m = new Map<ModeId, BackdropState>();
    for (const mode of MODES) {
      const d = defaultState(mode.id);
      m.set(mode.id, { ...d, stops: current.stops, space: current.space });
    }
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(current.stops), current.space]);

  const needle = q.trim().toLowerCase();
  const matchMotion = (e: number) => motion === "any" || (motion === "calm" ? e < 0.4 : e >= 0.4);
  const looks = MODES.filter(
    (m) =>
      (family === "all" || m.family === family) &&
      matchMotion(MODE_ENERGY[m.id]) &&
      (!needle || m.name.toLowerCase().includes(needle) || m.blurb.toLowerCase().includes(needle) || m.family.toLowerCase().includes(needle))
  );
  const presetList = presets.filter((p: Preset) => {
    if (family !== "all" && p.group !== family && modeById(p.state.mode)?.family !== family) return false;
    if (!matchMotion(p.energy)) return false;
    if (temp !== "any") {
      const w = warmthOf(p.state);
      if (temp === "warm" ? w < 0.5 : w >= 0.5) return false;
    }
    return !needle || p.name.toLowerCase().includes(needle) || p.group.toLowerCase().includes(needle) || (modeById(p.state.mode)?.name.toLowerCase().includes(needle) ?? false);
  });
  const groups = ["Lens", "Soft", "Light", "Nature", "Pattern", "Glass", "Looks", "Packs"].map((g) => ({ g, list: presetList.filter((p) => p.group === g) })).filter((x) => x.list.length);

  return (
    <aside className="bd-left" aria-label="Looks and presets">
      <div className="bd-tabs" role="tablist">
        {TABS.map((t) => (
          <button data-weight="light" key={t} role="tab" aria-selected={tab === t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>
            {{ looks: "Looks", presets: "Presets", worlds: "Worlds", mine: "Mine" }[t]}
            {/* Four tabs leave no room for the counts. */}
            {!WORLDS_ON && ` ${{ looks: MODES.length, presets: presets.length, worlds: WORLDS.length, mine: mine.length }[t]}`}
          </button>
        ))}
      </div>
      <div className="bd-search">
        <Search size={13} aria-hidden />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tab === "worlds" ? "Search worlds" : "Search looks"} aria-label={tab === "worlds" ? "Search worlds" : "Search looks and presets"} />
      </div>
      {tab === "worlds" && (
        <div className="bd-filters">
          <select aria-label="Kind of world" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="all">All worlds</option>
            {WORLD_KINDS.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
          <select aria-label="Sky behind a world" value={ownSky ? "own" : "mine"} onChange={(e) => onOwnSky(e.target.value === "own")}>
            <option value="own">Its own sky</option>
            <option value="mine">Keep my look</option>
          </select>
        </div>
      )}
      {(tab === "looks" || tab === "presets") && (
        <div className="bd-filters">
          <select aria-label="Family" value={family} onChange={(e) => setFamily(e.target.value)}>
            <option value="all">All families</option>
            {FAMILIES.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
            {tab === "presets" && <option value="Looks">Theme looks</option>}
            {tab === "presets" && <option value="Packs">Theme packs</option>}
          </select>
          <select aria-label="Motion" value={motion} onChange={(e) => setMotion(e.target.value as Motion)}>
            <option value="any">Any motion</option>
            <option value="calm">Calm</option>
            <option value="lively">Lively</option>
          </select>
          {tab === "presets" && (
            <select aria-label="Colour temperature" value={temp} onChange={(e) => setTemp(e.target.value as Temp)}>
              <option value="any">Any colour</option>
              <option value="cool">Cool</option>
              <option value="warm">Warm</option>
            </select>
          )}
        </div>
      )}
      <div className="bd-list" role="listbox" aria-label={tab}>
        {tab === "looks" &&
          (looks.length ? (
            looks.map((m) => (
              <button data-weight="light" key={m.id} role="option" aria-selected={current.mode === m.id} className={`bd-item ${current.mode === m.id ? "on" : ""}`} onClick={() => onPickMode(m.id)}>
                <Thumb svc={svc} state={lookStates.get(m.id)!} name={m.name} />
                <span className="bd-item-text">
                  <b>{m.name}</b>
                  <small>{m.blurb}</small>
                </span>
              </button>
            ))
          ) : (
            <p className="bd-empty">No looks match. Clear the search or filters.</p>
          ))}
        {tab === "presets" &&
          (groups.length ? (
            groups.map(({ g, list }) => (
              <div key={g} className="bd-group">
                <div className="bd-group-title">{g === "Packs" ? "From your theme packs" : g === "Looks" ? "From theme looks" : g}</div>
                <div className="bd-grid">
                  {list.map((p) => (
                    <button data-weight="light" key={p.id} role="option" aria-selected={current.name === p.name} className="bd-tile" onClick={() => onPickState(p.state, p.name)}>
                      <Thumb svc={svc} state={p.state} name={p.name} />
                      <span>{p.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))
          ) : (
            <p className="bd-empty">No presets match.</p>
          ))}
        {tab === "worlds" && <WorldTiles needle={needle} kind={kind} current={current.world?.id ?? null} onPick={onPickWorld} />}
        {tab === "mine" &&
          (mine.length ? (
            <div className="bd-grid">
              {mine.map((p) => {
                const s = decodeState(p.code);
                if (!s) return null;
                return (
                  <div key={p.id} className="bd-tile-wrap">
                    <button data-weight="light" role="option" aria-selected={false} className="bd-tile" onClick={() => onPickMine(s, p.name)}>
                      <Thumb svc={svc} state={s} name={p.name} />
                      <span>{p.name}</span>
                    </button>
                    <button data-weight="medium" className="bd-icon-btn small bd-tile-del" aria-label={`Delete ${p.name}`} onClick={() => onRemoveMine(p.id)}>
                      <Trash2 size={11} aria-hidden />
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="bd-empty">
              Looks you save with <kbd>S</kbd> appear here. They stay on this PC.
            </p>
          ))}
      </div>
    </aside>
  );
};
