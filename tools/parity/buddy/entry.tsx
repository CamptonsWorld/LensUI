// Lens Buddy on the parity harness: the studio and the Settings page exactly as Lens shows them,
// with Lens Core mocked. Two ways to use it.
//
//   Stills   ?scene=<name>&preset=<pack>[&view=settings][&who=&wear=&material=&palette=&eyes=&hair=
//            &lashes=&on=&shot=&level=&tab=&brain=&plan=&run=&memory=&desk=][&accent=RRGGBB]
//            scenes: still thinking working waiting asleep smile wink turn wave dance cheer bow,
//            or any move part way through, as move:<id>@<seconds> (move:point@1, move:jump@0.7).
//            Time is held, so a screenshot is the same every run (tools/parity/buddy/shoot.mjs).
//            The Buddy's look is `wear`, because the shared mock already reads `look` (a theme
//            pack's featured look) and `accent` (a custom accent colour). `on` is a list of things
//            to put on it: on=cap,glasses,scarf,cape,mug. `plan` is how Claude Code stands for the
//            Claude plan brain: get npm signin ready other unknown (core.ts). `run` is seconds to
//            let the Buddy stand first, so the cloud is seen further along its drift (run=4.5 has
//            every colour near the middle of its path). `card=real` draws it the way Lens decides on
//            this PC; left out, a program that stands in for a graphics card counts as one, so a
//            picture made on a server shows what a graphics card draws.
//
//   Preview  ?scene=live, or a build made with `node tools/parity/buddy/build.mjs --preview`.
//            The Buddy runs, a strip above the window switches between every theme pack, and a
//            switch shows the studio or the Lens Buddy page in Settings. This is the page to open in
//            a browser when there is no Windows PC to hand. A talk runs on stand-ins for the brain,
//            the voice and the microphone (previewPorts.ts).
//
//   App      The Lens Buddy app (apps/buddy) is this preview in a window of its own, built with
//            __BUDDY_APP__: the talk is the app's (appPorts.ts), the first brain is Lens's sample
//            lines, and a third view, Phone, shows Lens Mobile's Chat on the playground's stand-in
//            PC (tools/buddy/play).
import { DeskBuddySurface } from "../../../src/surfaces/DeskBuddySurface";
import { pointing } from "../../../src/buddy/pointing";
import { carried } from "../../../src/buddy/deskLife";
import { grooving } from "../../../src/buddy/groove";
import React, { useEffect, useMemo, useState } from "react";
import ReactDOM from "react-dom/client";
import "../../../src/styles/tokens.css";
import "../../../src/styles/global.css";
import "../../../src/styles/raised.css";
import { BuddyEngine } from "../../../src/buddy/engine";
import { drawWithStandIns } from "../../../src/buddy/render/drawer";
import { lookById } from "../../../src/buddy/looks";
import { MOVES, type MoveId } from "../../../src/buddy/moves";
import { SETTINGS_EDITION, SETTINGS_KEY, defaultSettings, loadSettings, readSettings, saveSettings, styleNow, withStyle, type BuddySettings } from "../../../src/buddy/store";
import { BuddyStudio } from "../../../src/buddy/studio/BuddyStudio";
import { lensGuide } from "../../../src/buddy/talk/lensGuide";
import { lensShows, lensWatches } from "../../../src/buddy/talk/lensPorts";
import { wordsOf } from "../../../src/buddy/talk/machine";
import type { TalkPorts } from "../../../src/buddy/talk/ports";
import { lensWalk } from "../../../src/buddy/talk/lensWalk";
import { lensPlanPort } from "../../../src/buddy/talk/planPort";
import { outsideFrom } from "../../../src/buddy/outside";
import { useDesk } from "../../../src/buddy/useDesk";
import type { Sky } from "../../../src/buddy/useOutside";
import type { PlaceWeather } from "../../../src/widgets/weather";
import { SHAPE_PRESETS } from "../../../src/buddy/render/shape";
import { readStyle, withLook } from "../../../src/buddy/style";
import type { MagicState } from "../../../src/buddy/types";
import { AUTO_WEAR, inHand, wearById, wearNow } from "../../../src/buddy/wear";
import { WindowButtons } from "../../../src/browser/WindowButtons";
import { useLensState } from "../../../src/hooks/useLensState";
import { ControlCenterSurface } from "../../../src/surfaces/ControlCenterSurface";
import { THEME_PACKS, applyThemePack } from "../../../src/themes/packs";
import { ThemePicker } from "./ThemePicker";
import { Chip, Segmented } from "../../../src/ui";
import { OPEN_EVENT } from "./core";
import { emitLocal } from "../mock/event";
import { actedMoves, actedSight } from "./actedSight";
import { appTalkPorts } from "./appPorts";
import { StateTester } from "./StateTester";
import { TalkView } from "./TalkView";
import { sixFromAddress } from "../../../src/buddy/studio/picture";
import { NO_CAPABILITIES, previewTalkPorts, type Capabilities, type Capability } from "./previewPorts";
import "./harness.css";

declare const __BUDDY_PREVIEW__: boolean | undefined;
declare const __BUDDY_APP__: boolean | undefined;
const APP = typeof __BUDDY_APP__ !== "undefined" && __BUDDY_APP__ === true;

const q = new URLSearchParams(location.search);
if (q.get("card") !== "real") drawWithStandIns();
const PREVIEW = APP || (typeof __BUDDY_PREVIEW__ !== "undefined" && __BUDDY_PREVIEW__ === true) || q.get("scene") === "live";
const scene = PREVIEW ? "live" : q.get("scene") || "still";
type View = "studio" | "settings" | "phone" | "site" | "desk" | "talk";
/** The site's Buddy page as `bun run buddy:site` serves it, from the site's own sources (play.mjs starts it with the app). */
const SITE_PAGE = "http://127.0.0.1:5182/buddy.html";

/** The Lens Buddy app's Site view: the website's proposed Buddy page, at desktop or phone width. A tester view: nothing here is published. */
function SiteView() {
  const [width, setWidth] = useState<"desktop" | "phone">("desktop");
  return (
    <div className="bh-site">
      <div className="bh-site-bar">
        <Segmented<"desktop" | "phone">
          label="Page width"
          value={width}
          options={[
            { id: "desktop", label: "Desktop" },
            { id: "phone", label: "Phone" },
          ]}
          onChange={setWidth}
        />
        <span className="bh-site-note">The proposed Buddy page, from the site's sources on this PC. Not published.</span>
      </div>
      <div className="bh-site-page" data-width={width}>
        <iframe src={SITE_PAGE} title="The Lens website's Buddy page, proposed" />
      </div>
    </div>
  );
}
/** Says a line without a sound: a word at a time, with the loudness a voice would have. */
const silent: TalkPorts["speak"] = (text, { onWord, onSound, signal }) =>
  new Promise((over) => {
    const words = wordsOf(text);
    onSound?.({ step: 40, levels: words.flatMap(() => [40, 95, 80, 90, 55, 15, 5]) });
    const next = (i: number) => {
      if (signal.aborted || i >= words.length) return over();
      onWord(i);
      window.setTimeout(next, 280, i + 1);
    };
    next(0);
  });

/** The Claude plan brain's setup, asked of the mocked Lens Core (core.ts answers from `?plan=`). */
const PLAN = lensPlanPort();

/** What the address asks the Buddy to have on, by place. */
function wornFrom(list: string | null): Record<string, string> {
  const worn: Record<string, string> = {};
  for (const id of (list ?? "").split(",").map((s) => s.trim()).filter(Boolean)) {
    if (id === AUTO_WEAR) worn.hand = AUTO_WEAR;
    const item = wearById(id);
    if (item) worn[item.slot] = item.id;
  }
  return worn;
}

// Choices given in the address win over whatever an earlier visit stored.
function seed(): void {
  const asked = ["sky", "taught", "view", "who", "wear", "material", "palette", "own", "eyes", "hair", "haircolour", "lashes", "on", "shot", "level", "tab", "brain", "says", "shape", "tint", "turn", "memory"].some((k) => q.has(k));
  let visited = false;
  try {
    visited = PREVIEW && localStorage.getItem(SETTINGS_KEY) !== null;
  } catch {
    // Storage can be switched off for a page: it is a first visit every time then.
    visited = false;
  }
  if (!asked && (visited || !PREVIEW)) return;
  // The preview starts from what an earlier visit stored (a look chosen in the first preview carries
  // over); a still starts from the defaults, so a picture is the same on any machine.
  let next: BuddySettings = PREVIEW ? loadSettings() : defaultSettings();
  // A first visit to this preview starts with Claude as the brain, where the page can reach Claude.
  // The app has no Claude of its own to ask: it starts on Lens's sample lines.
  if (PREVIEW && !visited) next = { ...next, brain: APP ? "lens" : "claude" };
  // Each is read as a note of today's edition, so a look asked for in the address is taken as chosen.
  next = readSettings(JSON.stringify({ ...next, edition: SETTINGS_EDITION }));
  let style = styleNow(next);
  const look = q.get("wear") ? lookById(q.get("wear")!) : null;
  if (look) style = withLook(style, look);
  style = readStyle(
    {
      ...style,
      // who=iris gives it the slender body (the name the two bodies were first made under).
      who: q.get("who") ?? style.who,
      material: q.get("material") ?? style.material,
      // own=ff8800,… (six) puts colours of its own on; with palette=tide as well, they wait their turn.
      own: q.get("own")?.split(",").map((c) => `#${c}`) ?? style.own,
      palette: q.get("palette") ?? (q.has("own") ? "own" : style.palette),
      eyes: q.get("eyes") ?? style.eyes,
      hair: q.get("hair") ?? style.hair,
      hairColour: q.get("haircolour") ?? style.hairColour,
      lashes: q.has("lashes") ? q.get("lashes") === "1" : style.lashes,
      wear: { ...style.wear, ...wornFrom(q.get("on")) },
      // on=sign&says=Back in five (or says=time, says=timer): what is on the sign in its hands.
      sign: q.has("says") ? (["time", "timer"].includes(q.get("says")!) ? { shows: q.get("says") } : { words: q.get("says") }) : style.sign,
      // shape=sturdy puts a ready shape on; tint=head:blue,neck:gold colours what is worn.
      shape: SHAPE_PRESETS.find((p) => p.id === q.get("shape"))?.shape ?? style.shape,
      wearColour: { ...style.wearColour, ...Object.fromEntries((q.get("tint") ?? "").split(",").filter(Boolean).map((t) => t.split(":"))) },
    },
    style.who,
  );
  next = withStyle(next, style);
  next = readSettings(
    JSON.stringify({
      ...next, edition: SETTINGS_EDITION,
      spoken: q.get("view") === "talk" ? q.get("spoken") !== "0" : next.spoken,
      shot: q.get("shot") ?? next.shot, level: q.get("level") ?? next.level, tab: q.get("tab") ?? next.tab, brain: q.get("brain") ?? next.brain,
      temper: q.get("temper") ?? next.temper,
      weather: q.has("sky") ? q.get("sky")! in SKIES : next.weather,
      // memory=I like tea|My cat is called Pixel: what it was told to remember.
      memory: q.get("memory")?.split("|") ?? next.memory,
      // kept=Pip:rose:claude:playful|Max:chrome:local:sleepy: the Buddies it keeps, by name, look, AI and personality.
      saved: q.get("kept")?.split("|").map((k, i) => {
        const [name, look, brain, temper] = k.split(":");
        return { id: `k${i}`, name, style: withLook(style, lookById(look) ?? lookById("nebula")!), voice: "", brain, temper };
      }) ?? next.saved,
      // taught=The floss|Silly wave: the moves it has been taught.
      taught: q.has("taught") ? actedMoves(q.get("taught")!) : next.taught,
    }),
  );
  saveSettings(next);
}

const place = (code: number, temp: number, lo: number, hi: number): PlaceWeather => ({ code, temp, lo, hi, wind: 9, unit: "°C", place: "Oslo" });
/** sky=rain (snow, cold, hot, or none for no Weather widget): what it is like outside, with the switch for it on. Any other word leaves it off. */
const SKIES: Record<string, Sky> = { rain: place(61, 12, 8, 14), snow: place(73, -1, -6, 1), cold: place(0, 3, -4, 6), hot: place(0, 33, 24, 36), none: "none" };
const sky: Sky | undefined = q.has("sky") ? SKIES[q.get("sky")!] ?? null : undefined;
/** The weather and the day (day=birthday or newyear), as useOutside.ts tells them in Lens. */
function outside(engine: BuddyEngine): void {
  const noon = new Date();
  noon.setHours(12);
  engine.notice({ ...outsideFrom(sky && typeof sky === "object" ? sky : null, noon), day: (["birthday", "newyear"] as const).find((d) => d === q.get("day")) ?? null });
}

/** A Buddy stepped to a moment worth a picture. */
function posed(name: string): BuddyEngine {
  const engine = new BuddyEngine({ seed: 7 });
  outside(engine);
  engine.level = "lively";
  engine.temper = loadSettings().temper;
  engine.settle();
  // turn=0.9 shows the figure as the person left it after dragging it round.
  if (q.has("turn")) engine.turn = { x: Number(q.get("turn")) || 0, y: 0 };
  // What is in its hand decides how that arm is held. The view tells the engine each frame; a still
  // holds time, so the engine hears of it here, while it is stepped to its moment.
  const style = styleNow(loadSettings());
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      engine.hold = inHand(wearNow(style, engine))?.hold ?? null;
      engine.step(1 / 60);
    }
  };
  const moves: Record<string, [MoveId, number]> = {
    smile: ["smile", 0.9], wink: ["winkLeft", 0.45], wave: ["hello", 1.1], dance: ["dance", 1.5], cheer: ["cheer", 0.9], bow: ["bow", 1.1],
  };
  const moods: Record<string, MagicState> = { thinking: "thinking", working: "acting", waiting: "waiting" };
  run(0.6 + Math.min(120, Math.max(0, Number(q.get("run")) || 0)));
  const asked = /^move:([A-Za-z]+)(?:@([\d.]+))?$/.exec(name);
  const move = asked ? MOVES.find((m) => m.id === asked[1]) : undefined;
  if (move) {
    engine.perform(move.id);
    run(Math.min(30, Number(asked?.[2] ?? 1) || 0));
  } else if (name in moves) {
    engine.perform(moves[name][0]);
    run(moves[name][1]);
  } else if (name in moods) {
    engine.setMagic(moods[name]);
    run(1.4);
  } else if (name === "asleep") {
    engine.perform("sleep");
    run(2.4);
  } else if (name.startsWith("point:")) {
    // point:-1,0.4 points that way on the screen, as Desk Buddy does at what Lens is pressing.
    const [x, y] = name.slice(6).split(",").map(Number);
    engine.setMagic("acting");
    engine.desk(pointing({ x: x || 0, y: y || 0 }, 1));
    run(1.4);
  } else if (name === "music") {
    engine.desk(grooving(0.47, 1));
    run(1.4);
  } else if (name === "carried") {
    engine.desk(carried(0.2, { x: 0.8, y: 0 }, 1));
    run(1.4);
  } else if (name === "turn") {
    engine.attend({ x: 0.9, y: 0.35 }, "pad");
    run(1.6);
  }
  return engine;
}

/** A wallpaper to take colours from: a sunset over hills, drawn here so no picture has to be kept for it. */
function drawnWallpaper(): string {
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 180;
  const c = canvas.getContext("2d")!;
  const sky = c.createLinearGradient(0, 0, 0, 180);
  for (const [at, colour] of [[0, "#22245c"], [0.4, "#8a3f8c"], [0.7, "#f27a54"], [1, "#ffd27a"]] as const) sky.addColorStop(at, colour);
  c.fillStyle = sky;
  c.fillRect(0, 0, 320, 180);
  for (const [height, colour] of [[52, "#2f6b5a"], [30, "#173b3f"]] as const) {
    c.fillStyle = colour;
    c.beginPath();
    c.moveTo(0, 180);
    for (let x = 0; x <= 320; x += 8) c.lineTo(x, 180 - height - Math.sin(x / 38 + height) * 14);
    c.lineTo(320, 180);
    c.fill();
  }
  return canvas.toDataURL("image/png");
}

/** What this page can do beyond drawing: ask Claude, speak, take dictation. Each arrives when the page's host answers, or never. */
function useCapabilities(): [Capabilities, (gone: Capability) => void] {
  const [caps, setCaps] = useState<Capabilities>(NO_CAPABILITIES);
  useEffect(() => {
    let alive = true;
    let tries = 0;
    let timer = 0;
    const look = () => {
      const host = (window as unknown as { claude?: { use?: (name: string) => Promise<unknown> } }).claude;
      if (!host?.use) {
        // The host can arrive a moment after the page's own script.
        if (++tries < 20) timer = window.setTimeout(look, 500);
        return;
      }
      for (const name of ["sample", "tts", "dictation"] as const) {
        host.use(name).then(
          (ns) => {
            if (alive && ns) setCaps((c) => ({ ...c, [name]: ns }));
          },
          () => undefined,
        );
      }
    };
    look();
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, []);
  return [caps, (gone) => setCaps((c) => ({ ...c, [gone]: null }))];
}

/** sight=acted (nobody, none, camera): who is in front of the camera (actedSight.ts). Left out, there is none to be had. */
const sight = actedSight(q.get("sight"));

function App() {
  const { config, updateConfig } = useLensState();
  const engine = useMemo(() => {
    if (scene !== "live") return posed(scene);
    const live = new BuddyEngine();
    outside(live);
    // turn=3.14 opens it turned that far round (radians), for pictures of it from every side.
    if (q.has("turn")) live.turn = { x: Number(q.get("turn")) || 0, y: 0 };
    // For the sweeps in tools/parity/buddy: they drive moves, states and turns from outside.
    (window as unknown as { buddyEngine?: BuddyEngine }).buddyEngine = live;
    return live;
  }, []);
  const [caps, dropCapability] = useCapabilities();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const ports = useMemo(() => {
    const base = APP ? appTalkPorts(PLAN) : previewTalkPorts(caps, dropCapability, PLAN);
    // A stand-in PC for the pictures, so the "Your PC" part is on screen. It never does anything, and
    // its voice is the length of a line and makes no sound.
    // shows=<ShowNews>: Lens shows them that, whatever they ask. How it goes on is told as Lens tells it ("lens://pc/show").
    const shows = q.has("shows") ? lensShows : null;
    // watches=<WatchAnswer>: the same with what they showed Lens how to do ("lens://pc/watch").
    const watches = q.has("watches") ? lensWatches : null;
    // acts=1: the preview's talk has the stand-in PC too, for films of what Lens can do in an app.
    const act: TalkPorts["act"] = { read: async (say) => (q.has("open") ? { summary: say, run: async () => `Typed 5 characters in Notepad.` } : null), undo: async () => "Put back.", keep: async (name) => `${name} is saved.` };
    if (PREVIEW) return { ...base, shows, watches, ...(q.has("acts") ? { act } : {}) };
    // A stand-in microphone that hears one sentence, so its key can be pressed and held here. And
    // Lens's own Guide, so a question about Lens gets its real answer and its keys.
    return {
      ...base,
      shows,
      watches,
      speak: silent,
      guide: lensGuide,
      walk: lensWalk,
      wallpaper: () => sixFromAddress(drawnWallpaper()),
      wallpaperPicture: async () => drawnWallpaper(),
      copyFile: async () => true,
      act,
      listen: (on) => {
        on.partial("open Notepad");
        return { stop: () => on.final("open Notepad"), drop: () => {} };
      },
    };
  }, [caps]);
  const [view, setView] = useState<View>(((["settings", "desk", "talk"] as const).find((v) => v === q.get("view"))) ?? "studio");
  // desk=0 or desk=1 shows the switch that puts it on the desktop (core.ts answers it).
  const desk = useDesk();
  const preset = config?.theme.preset ?? "obsidian";
  const buttons = <WindowButtons styleVariant={config?.windowControls?.style} order={config?.windowControls?.order} />;

  // "Open the studio" on the Settings page opens a window in Lens. Here it shows the studio view.
  useEffect(() => {
    const open = () => setView("studio");
    window.addEventListener(OPEN_EVENT, open);
    return () => window.removeEventListener(OPEN_EVENT, open);
  }, []);
  // Settings opens on its Quick page; ask it for the Lens Buddy page once it is listening.
  useEffect(() => {
    if (view !== "settings") return;
    const timers = [60, 400, 1200].map((ms) => window.setTimeout(() => emitLocal("lens://settings-tab", "buddy"), ms));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [view]);

  const shown =
    view === "site" ? (
      <SiteView />
    ) : view === "phone" ? (
      <iframe className="bh-phone" src="/play/?app=1" title="Lens Mobile's Chat, on a stand-in PC" />
    ) : view === "desk" ? (
      <DeskBuddySurface ports={ports} engine={engine} startOpen={q.has("open")} startMenu={q.has("menu")} still={scene !== "live"} />
    ) : view === "talk" ? (
      <TalkView live={scene === "live"} />
    ) : view === "settings" ? (
      <ControlCenterSurface />
    ) : (
      <BuddyStudio ports={ports} engine={engine} windowButtons={buttons} desk={desk} sky={sky} still={scene !== "live"} micAllowed={!PREVIEW && scene === "live"} sight={sight} />
    );
  if (!PREVIEW) return shown;
  return (
    <div className="bh">
      <div className="bh-strip">
        <span className="bh-strip-name">{APP ? "Show" : "Preview"}</span>
        <Segmented<View>
          label="What to show"
          value={view}
          options={[
            { id: "studio", label: "Studio" },
            { id: "settings", label: "Settings page" },
            ...(APP ? [{ id: "phone" as const, label: "Phone" }, { id: "site" as const, label: "Site" }] : []),
          ]}
          onChange={setView}
        />
        <span className="bh-gap" />
        {APP && view === "studio" && scene === "live" ? <StateTester engine={engine} /> : null}
        <div className="bh-theme">
          <span className="bh-strip-name">Theme</span>
          <ThemePicker packs={THEME_PACKS} value={preset} onPick={(id) => config && void updateConfig(applyThemePack(config, id))} />
        </div>
        {/* Where the page is hosted as a claude.ai artifact, its own Share, Comment and who-is-here
            buttons sit here, in place of a second row above the preview. Each tag draws nothing
            anywhere else. */}
        <span className="bh-host">
          {React.createElement("claude-people")}
          {React.createElement("claude-comment")}
          {React.createElement("claude-share")}
        </span>
      </div>
      <div className="bh-window">{shown}</div>
    </div>
  );
}

seed();
document.documentElement.classList.add("lens-buddy-page");
ReactDOM.createRoot(document.getElementById("root")!).render(<App />);
