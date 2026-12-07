// Drawn thumbnails for the things in the store that have no screenshot of their own: plugins, Lens
// Arcade games, living wallpapers and Backdrop Lab presets. Each one shows the thing where it lives
// (a plugin's chip on a little Top Bar, a widget on the drawer, the game's court, the wallpaper's
// sky), in its own colour, so the store reads at a glance. Pure SVG and CSS: nothing is fetched,
// nothing animates unless hovered, and every thumb is decorative (the card names the thing).
// docs/plans/store-refresh.md §5.2.
import type { CSSProperties, ReactNode } from "react";
import type { GameId } from "../arcade/games";
import type { StorePlugin } from "../store/types";
import { LensOrb } from "../presence/LensOrb";

// ---------------------------------------------------------------------------------------------
// Colour: one hue per plugin category, so Time, Focus, System, Media and Notes each read as a family.
// ---------------------------------------------------------------------------------------------

// The hues themselves live in showcase.css, keyed on data-cat (time, focus, system, media, notes),
// so a card and its thumb always agree and nothing is styled inline.

// ---------------------------------------------------------------------------------------------
// Plugins
// ---------------------------------------------------------------------------------------------

/** What each plugin shows, as the thumb draws it. Unknown plugins fall back to their tagline. */
const PLUGIN_FACE: Record<string, { chip?: ReactNode; widget?: ReactNode }> = {
  clock: { chip: <span className="la-tnum">10:24:36</span> },
  "cpu-sparkline": {
    chip: (
      <>
        <svg viewBox="0 0 36 12" width="36" height="12" aria-hidden="true">
          <polyline points="0,10 5,8 9,9 13,4 17,6 21,2 25,5 29,3 36,6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
        </svg>
        <span className="la-tnum">12 %</span>
      </>
    ),
  },
  "now-playing": {
    chip: (
      <>
        <span className="la-tchip-art" />
        <span>Golden Hour · JVKE</span>
      </>
    ),
  },
  "day-progress": {
    chip: (
      <>
        <span className="la-tbar">
          <span className="is-62" />
        </span>
        <span className="la-tnum">62 %</span>
      </>
    ),
  },
  pomodoro: {
    widget: (
      <div className="la-tw-pomo">
        <svg viewBox="0 0 40 40" width="40" height="40" aria-hidden="true">
          <circle cx="20" cy="20" r="16" fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="4" />
          <circle cx="20" cy="20" r="16" fill="none" stroke="currentColor" strokeWidth="4" strokeDasharray="70 101" strokeLinecap="round" transform="rotate(-90 20 20)" />
        </svg>
        <span className="la-tw-big la-tnum">18:42</span>
        <span className="la-tw-small">Focus</span>
      </div>
    ),
  },
  "quick-note": {
    widget: (
      <div className="la-tw-note">
        <span className="la-tw-small">Note</span>
        <span className="la-tw-line">Call the bakery</span>
        <span className="la-tw-line">Pick up the frame</span>
        <span className="la-tw-line is-faint" />
      </div>
    ),
  },
  "world-clock": {
    widget: (
      <div className="la-tw-cities">
        {[
          ["Phoenix", "10:24"],
          ["London", "17:24"],
          ["Tokyo", "02:24"],
        ].map(([c, t]) => (
          <span key={c} className="la-tw-city">
            <span>{c}</span>
            <span className="la-tnum">{t}</span>
          </span>
        ))}
      </div>
    ),
  },
  countdown: {
    widget: (
      <div className="la-tw-count">
        <span className="la-tw-big la-tnum">12 d 4 h</span>
        <span className="la-tw-small">Until the trip</span>
      </div>
    ),
  },
};

/** The plugin where it lives: its chip on a little Top Bar, or its card on the Widget Drawer. */
export function PluginThumb({ p, on = false }: { p: StorePlugin; on?: boolean }) {
  const face = PLUGIN_FACE[p.id] ?? {};
  const bar = p.manifest.slot !== "widgets" && !face.widget;
  return (
    <div className={`la-thumb la-pthumb${on ? " is-on" : ""}`} data-cat={p.category} aria-hidden="true" data-thumb={bar ? "bar" : "widget"}>
      <div className="la-thumb-backdrop" />
      {bar ? (
        <div className="la-tdesk">
          <div className="la-ttopbar">
            <LensOrb size={12} />
            <span className="la-ttopbar-gap" />
            <span className="la-tchip is-mine">{face.chip ?? <span>{p.manifest.name}</span>}</span>
            <span className="la-tchip is-quiet" />
            <span className="la-tchip is-quiet is-short" />
          </div>
        </div>
      ) : (
        <div className="la-tdrawer">
          <div className="la-twidget is-mine">{face.widget ?? <span className="la-tw-big">{p.manifest.name}</span>}</div>
          <div className="la-twidget is-quiet" />
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Lens Arcade
// ---------------------------------------------------------------------------------------------

const STARS: [number, number, number][] = [
  [14, 12, 1.4], [40, 28, 1], [66, 10, 1.6], [92, 22, 1.1], [120, 8, 1.3], [146, 30, 1], [170, 14, 1.5],
  [26, 50, 1], [58, 62, 1.2], [104, 52, 1], [134, 66, 1.4], [162, 48, 1.1], [80, 78, 1], [18, 84, 1.3],
];

function StarsArt() {
  return (
    <svg viewBox="0 0 180 101" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="180" height="101" fill="#0b1030" />
      {STARS.map(([x, y, r]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill="#e9edff" opacity="0.7" />
      ))}
      <path d="M62 34l3.4 7 7.6 1.1-5.5 5.4 1.3 7.6-6.8-3.6-6.8 3.6 1.3-7.6-5.5-5.4 7.6-1.1z" fill="#fbbf24" />
      <path d="M118 22l2.4 5 5.4.8-3.9 3.8.9 5.4-4.8-2.6-4.8 2.6.9-5.4-3.9-3.8 5.4-.8z" fill="#fde68a" />
      <circle cx="138" cy="58" r="8" fill="#52525b" />
      <circle cx="135" cy="55" r="2" fill="#3f3f46" />
      <circle cx="40" cy="64" r="5.5" fill="#52525b" />
      <path d="M90 92l-9-4 9-20 9 20z" fill="#60a5fa" />
      <path d="M90 92l-3 5h6z" fill="#fb923c" />
    </svg>
  );
}

function DuelArt() {
  return (
    <svg viewBox="0 0 180 101" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="180" height="101" fill="#052e2b" />
      <rect x="10" y="8" width="160" height="85" rx="6" fill="none" stroke="#34d399" strokeOpacity="0.35" strokeWidth="1.5" />
      <line x1="90" y1="10" x2="90" y2="91" stroke="#34d399" strokeOpacity="0.5" strokeWidth="2" strokeDasharray="5 5" />
      <rect x="20" y="30" width="6" height="26" rx="3" fill="#f4f4f5" />
      <rect x="154" y="48" width="6" height="26" rx="3" fill="#f4f4f5" />
      <circle cx="112" cy="40" r="5" fill="#fbbf24" />
      <text x="70" y="28" fill="#a7f3d0" fontSize="14" fontWeight="700" textAnchor="middle" fontFamily="inherit">4</text>
      <text x="110" y="28" fill="#a7f3d0" fontSize="14" fontWeight="700" textAnchor="middle" fontFamily="inherit">6</text>
    </svg>
  );
}

function SaysArt() {
  return (
    <svg viewBox="0 0 180 101" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="180" height="101" fill="#1e1033" />
      <g transform="translate(90 50.5)">
        <path d="M-3-3v-34a37 37 0 0 0-34 34z" fill="#f43f5e" />
        <path d="M3-3v-34a37 37 0 0 1 34 34z" fill="#22c55e" opacity="0.55" />
        <path d="M-3 3v34a37 37 0 0 1-34-34z" fill="#3b82f6" opacity="0.55" />
        <path d="M3 3v34a37 37 0 0 0 34-34z" fill="#eab308" opacity="0.55" />
        <circle r="11" fill="#1e1033" />
      </g>
      <circle cx="32" cy="74" r="10" fill="none" stroke="#c4b5fd" strokeWidth="2" opacity="0.6" />
      <path d="M28 70l8 8M36 70l-8 8" stroke="#c4b5fd" strokeWidth="2" strokeLinecap="round" opacity="0.6" />
      <path d="M150 22l3 6 6 3-6 3-3 6-3-6-6-3 6-3z" fill="#c4b5fd" opacity="0.8" />
    </svg>
  );
}

const GAME_ART: Record<GameId, () => ReactNode> = { stars: StarsArt, duel: DuelArt, says: SaysArt };

export function GameArt({ id }: { id: GameId }) {
  const Art = GAME_ART[id];
  return <div className="la-thumb la-gthumb" aria-hidden="true">{Art ? <Art /> : null}</div>;
}

// ---------------------------------------------------------------------------------------------
// Living wallpapers: each one's sky at a glance, in the painter's own colours.
// ---------------------------------------------------------------------------------------------

type Sky = { top: string; mid: string; low: string; body?: ReactNode };

const ground = (d: string, fill: string, opacity = 1) => <path d={d} fill={fill} opacity={opacity} />;

const LIVING_SKY: Record<string, Sky> = {
  "living-sky": { top: "#3b82d6", mid: "#7ab6ec", low: "#dcecf8", body: <circle cx="132" cy="30" r="11" fill="#fff6c8" /> },
  "living-moonlight": {
    top: "#060a1c",
    mid: "#101a3a",
    low: "#2a3860",
    body: (
      <>
        <circle cx="120" cy="34" r="16" fill="#eef2ff" />
        <circle cx="127" cy="30" r="15" fill="#101a3a" opacity="0.85" />
        {[[30, 20], [52, 36], [74, 14], [160, 22], [150, 58]].map(([x, y]) => <circle key={`${x}`} cx={x} cy={y} r="1" fill="#fff" opacity="0.8" />)}
      </>
    ),
  },
  "living-seasons": {
    top: "#6c96d6",
    mid: "#c4bee2",
    low: "#fad6de",
    body: (
      <>
        {ground("M0 80 Q45 66 90 76 T180 72 V101 H0z", "#78a868")}
        {[[40, 30], [70, 50], [120, 24], [150, 46], [96, 62]].map(([x, y]) => <circle key={`${x}`} cx={x} cy={y} r="2.4" fill="#ffc4d6" />)}
      </>
    ),
  },
  "living-golden-hour": { top: "#74548a", mid: "#ee9270", low: "#ffc470", body: <><circle cx="90" cy="78" r="18" fill="#ffe2a8" />{ground("M0 82 H180 V101 H0z", "#5b3a48")}</> },
  "living-weather": {
    top: "#5b6b84",
    mid: "#8a9bb4",
    low: "#c8d2e0",
    body: (
      <>
        <ellipse cx="70" cy="40" rx="26" ry="10" fill="#eef2f7" opacity="0.9" />
        <ellipse cx="112" cy="54" rx="30" ry="11" fill="#e2e8f0" opacity="0.8" />
        <rect x="6" y="6" width="168" height="89" rx="3" fill="none" stroke="#2a2f3a" strokeWidth="6" />
        <line x1="90" y1="6" x2="90" y2="95" stroke="#2a2f3a" strokeWidth="4" />
      </>
    ),
  },
  "living-tides": { top: "#24406e", mid: "#6a8cc0", low: "#d6e2f2", body: <>{ground("M0 62 H180 V101 H0z", "#1e3a5f")}{ground("M0 70 Q45 64 90 70 T180 70 V101 H0z", "#2c5282", 0.9)}<circle cx="138" cy="34" r="7" fill="#f8fafc" /></> },
  "living-city-night": {
    top: "#0b0f24",
    mid: "#1b2244",
    low: "#3a3266",
    body: (
      <>
        {[[8, 56, 22], [34, 40, 18], [56, 62, 26], [86, 34, 20], [110, 50, 24], [138, 44, 18], [160, 60, 20]].map(([x, y, w]) => (
          <rect key={`${x}`} x={x} y={y} width={w} height={101 - y} fill="#0a0c18" />
        ))}
        {[[14, 64], [40, 48], [40, 58], [62, 70], [92, 42], [92, 54], [116, 58], [144, 52], [166, 68]].map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="4" height="4" fill="#fcd34d" />
        ))}
      </>
    ),
  },
  "living-aurora": {
    top: "#04101e",
    mid: "#0a2236",
    low: "#183a50",
    body: (
      <>
        <path d="M10 46 Q50 10 90 34 T170 24" fill="none" stroke="#34d399" strokeWidth="9" opacity="0.55" strokeLinecap="round" />
        <path d="M20 58 Q70 24 110 46 T176 38" fill="none" stroke="#5eead4" strokeWidth="5" opacity="0.45" strokeLinecap="round" />
        {ground("M0 101 L40 66 L62 80 L96 54 L130 84 L152 70 L180 90 V101z", "#e2e8f0")}
      </>
    ),
  },
  "living-desert": { top: "#4a90d6", mid: "#9cc8ec", low: "#f2dcb4", body: <>{ground("M0 76 Q60 56 110 74 T180 68 V101 H0z", "#e0a96a")}{ground("M0 88 Q50 74 100 86 T180 84 V101 H0z", "#c98a4e")}<circle cx="40" cy="26" r="9" fill="#fff4d0" /></> },
};

export function LivingThumb({ id }: { id: string }) {
  const sky = LIVING_SKY[id] ?? LIVING_SKY["living-sky"];
  const gid = `la-sky-${id}`;
  return (
    <div className="la-lthumb" aria-hidden="true">
      <svg viewBox="0 0 180 101" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={sky.top} />
            <stop offset="0.6" stopColor={sky.mid} />
            <stop offset="1" stopColor={sky.low} />
          </linearGradient>
        </defs>
        <rect width="180" height="101" fill={`url(#${gid})`} />
        {sky.body}
      </svg>
    </div>
  );
}

/** A Backdrop Lab preset as the blend it paints, rather than a row of swatches. */
export function BackdropBlend({ colours }: { colours: string[] }) {
  const c = colours.length ? colours : ["#09090b", "#27272a"];
  const at = (i: number) => c[Math.min(c.length - 1, i)];
  const style: CSSProperties = {
    background: [
      `radial-gradient(60% 80% at 22% 30%, ${at(c.length - 1)}cc, transparent 70%)`,
      `radial-gradient(70% 90% at 80% 70%, ${at(Math.floor(c.length / 2))}dd, transparent 72%)`,
      `radial-gradient(50% 60% at 60% 20%, ${at(c.length - 2)}99, transparent 70%)`,
      `linear-gradient(160deg, ${at(1)}, ${at(0)})`,
    ].join(", "),
  };
  return <span className="la-blend" style={style} aria-hidden="true" />;
}
