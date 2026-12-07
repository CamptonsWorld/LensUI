// The Overview's showcase: a few big features, one at a time, each in its own colour with a real
// screenshot or a drawn scene. It turns by itself every 8 seconds, stops while the pointer or focus
// is on it, and never turns with reduced motion. The dots and arrows are keys; Left and Right work
// when it has focus. Nothing is ranked: Campton picks the slides (docs/plans/store-refresh.md §5.1).
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { StorePlugin } from "../store/types";
import type { PluginsCtl } from "../store/usePluginsController";
import type { StoreSectionId } from "../store/sections";
import { Pill } from "./pieces";
import { GameArt, PluginThumb } from "./thumbs";
import type { Catalog, CatalogApp } from "./types";
import type { Ctl } from "./useAppsController";
import { AppThumb } from "./visuals";

const TURN_MS = 8000;

interface Slide {
  id: string;
  kicker: string;
  title: string;
  line: string;
  art: ReactNode;
  action: ReactNode;
  open?: () => void;
}

function reducedMotion(): boolean {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

export interface ShowcaseProps {
  catalog: Catalog;
  ctl: Ctl;
  plugins: PluginsCtl;
  live: boolean;
  onOpen: (appId: string) => void;
  onSection: (id: StoreSectionId) => void;
  /** Start on this slide and don't turn (tests and the parity gallery). */
  still?: number;
}

const go = (label: string, onClick: () => void) => (
  <button
    type="button"
    className="la-pill la-pill-get"
    data-weight="heavy"
    onClick={(e) => {
      e.stopPropagation();
      onClick();
    }}
  >
    {label}
  </button>
);

function appSlide(app: CatalogApp | undefined, s: Omit<Slide, "art" | "action" | "open" | "line">, p: ShowcaseProps): Slide | null {
  if (!app) return null;
  return {
    ...s,
    // The catalogue's own words, so the showcase never claims more than the listing does.
    line: app.pitch,
    art: <AppThumb app={app} live={p.live} installed={!!p.ctl.installed[app.id]} large />,
    action: (
      <span onClick={(e) => e.stopPropagation()}>
        <Pill app={app} ctl={p.ctl} onDetails={() => p.onOpen(app.id)} />
      </span>
    ),
    open: () => p.onOpen(app.id),
  };
}

export function buildSlides(p: ShowcaseProps): Slide[] {
  const app = (id: string) => p.catalog.apps.find((a) => a.id === id);
  const ours: StorePlugin[] = p.plugins.plugins.filter((x) => x.trust === "campton").slice(0, 3);
  const slides: (Slide | null)[] = [
    appSlide(app("thumbdesk"), { id: "thumbdesk", kicker: "Made by Campton", title: "ThumbDesk" }, p),
    appSlide(app("artcraft"), { id: "artcraft", kicker: "Made by storytold", title: "ArtCraft" }, p),
    ours.length
      ? {
          id: "plugins",
          kicker: "Plugins made by Campton",
          title: "Add to your Top Bar",
          line: "A clock with seconds, a focus timer, the song playing now. Add one and it's there.",
          art: (
            <div className="la-show-stack">
              {ours.map((x) => (
                <PluginThumb key={x.id} p={x} on={p.plugins.status(x) === "on"} />
              ))}
            </div>
          ),
          action: go("See plugins", () => p.onSection("plugins")),
          open: () => p.onSection("plugins"),
        }
      : null,
    {
      id: "arcade",
      kicker: "Lens Arcade",
      title: "Small games, big screen",
      line: "Friends join from their phones and play on your PC. Nothing to install.",
      art: (
        <div className="la-show-stack is-games">
          <GameArt id="stars" />
          <GameArt id="duel" />
          <GameArt id="says" />
        </div>
      ),
      action: go("See games", () => p.onSection("games")),
      open: () => p.onSection("games"),
    },
    {
      id: "submit",
      kicker: "Made something?",
      title: "Put it in Lens Apps",
      line: "Send an app, plugin, theme, wallpaper or game. If it's listed, your name goes on it.",
      art: (
        <div className="la-show-submit">
          {["App", "Plugin", "Theme", "Wallpaper", "Game"].map((k, i) => (
            <span key={k} className="la-show-kind" data-i={i}>
              {k}
            </span>
          ))}
        </div>
      ),
      action: go("Submit yours", () => p.onSection("submit")),
      open: () => p.onSection("submit"),
    },
  ];
  return slides.filter((s): s is Slide => !!s);
}

export function Showcase(props: ShowcaseProps) {
  const slides = buildSlides(props);
  const n = slides.length;
  const [at, setAt] = useState(props.still ?? 0);
  const [held, setHeld] = useState(false);
  const ref = useRef<HTMLElement>(null);
  const step = useCallback((d: number) => setAt((i) => (((i + d) % n) + n) % n), [n]);

  useEffect(() => {
    if (props.still != null || held || n < 2 || reducedMotion()) return;
    const t = window.setInterval(() => step(1), TURN_MS);
    return () => window.clearInterval(t);
  }, [held, n, step, props.still]);

  if (!n) return null;
  const cur = slides[Math.min(at, n - 1)];
  const onKey = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === "ArrowRight") step(1);
    else if (e.key === "ArrowLeft") step(-1);
    else if (e.key === "Enter" && e.target === e.currentTarget) cur.open?.();
    else return;
    e.preventDefault();
  };
  return (
    <section
      ref={ref}
      className="la-show"
      role="region"
      aria-roledescription="carousel"
      aria-label="Showcase"
      tabIndex={0}
      onKeyDown={onKey}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={(e) => !ref.current?.contains(e.relatedTarget as Node) && setHeld(false)}
      data-slide={cur.id}
    >
      {slides.map((s, i) => (
        <div
          key={s.id}
          className={`la-show-slide${i === at ? " is-on" : ""}`}
          data-hue={s.id}
          role="group"
          aria-roledescription="slide"
          aria-label={`${i + 1} of ${n}: ${s.title}`}
          aria-hidden={i !== at}
          inert={i !== at ? true : undefined}
          onClick={s.open}
        >
          <div className="la-show-text">
            <span className="la-kicker">{s.kicker}</span>
            <span className="la-show-title">{s.title}</span>
            <span className="la-show-line">{s.line}</span>
            <div className="la-show-actions">{s.action}</div>
          </div>
          <div className="la-show-art">{s.art}</div>
        </div>
      ))}
      <div className="la-show-nav">
        <button type="button" className="la-show-arrow" data-weight="light" aria-label="Previous slide" onClick={() => step(-1)}>
          <ChevronLeft size={15} strokeWidth={2.6} aria-hidden="true" />
        </button>
        <div className="la-show-dots" role="tablist" aria-label="Slides">
          {slides.map((s, i) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              className={`la-show-dot${i === at ? " is-on" : ""}`}
              aria-selected={i === at}
              aria-label={s.title}
              data-weight="light"
              onClick={() => setAt(i)}
            />
          ))}
        </div>
        <button type="button" className="la-show-arrow" data-weight="light" aria-label="Next slide" onClick={() => step(1)}>
          <ChevronRight size={15} strokeWidth={2.6} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
