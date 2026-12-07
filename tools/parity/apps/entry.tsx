// Renders Lens Apps for screenshots: ?scene=…&preset=…
//   home · hover · popover-winget · popover-release · run · installing · setup · detail · detail-suite ·
//   search · category · settings · library · library-empty · library-error · update-all ·
//   library-updated · detail-gallery · detail-freeware ·
//   plugins · plugins-confirm · plugin-detail · plugins-search · library-plugins ·
//   overview · games · themes · wallpapers · embedded (chrome="embedded", section "plugins",
//   beside a stand-in for Lens Browser's left pane drawn from STORE_SECTIONS)
import React from "react";
import ReactDOM from "react-dom/client";
import "../../../src/styles/tokens.css";
import "../../../src/styles/global.css";
import "../../../src/surfaces/ControlCenterSurface.css";
import { useLensState } from "../../../src/hooks/useLensState";
import { LensApps, type LensAppsProps } from "../../../src/apps/LensApps";
import { StoreNav } from "../../../src/store/StoreNav";
import { useStoreBadges, type StoreSectionId } from "../../../src/store/sections";
import { AppsCard } from "../../../src/components/AppsCard";
import type { Catalog } from "../../../src/apps/types";
import type { QueueState } from "../../../src/apps/queue";
import catalogJson from "../../../catalog/apps/catalog.json";
import { SHOW, RECIPE, RELEASE, PLUGINS_INSTALLED } from "./mockCore";
import type { PluginInfo } from "../../../src/plugins/types";

const catalog = catalogJson as unknown as Catalog;
const p = new URLSearchParams(location.search);
const scene = p.get("scene") || "home";
const installed = { ollama: { version: "0.40.10", available: "0.40.16" }, krita: { version: "5.3.4.1", available: null }, "obs-studio": { version: "33.0.0", available: null } };
// The Library: three updates waiting, four up to date (a mix of licences and of checked / unchecked).
const shelf = {
  ...installed,
  blender: { version: "4.5.1", available: "4.5.3" },
  "obs-studio": { version: "32.0.2", available: "33.0.0" },
  libreoffice: { version: "25.8.2", available: null },
  vlc: { version: "3.0.21", available: null },
  obsidian: { version: "1.9.14", available: null },
};

const busyQueue: QueueState = {
  items: [
    { appId: "blender", op: "install", status: "running", jobId: "j1" },
    { appId: "concat", op: "install", status: "verified", token: "rel-1" },
    { appId: "libreoffice", op: "install", status: "queued" },
    { appId: "krita", op: "install", status: "done", setupPending: true },
  ],
};
const busyJobs = { blender: { jobId: "j1", appId: "blender", op: "install", stage: "downloading" as const, overall: 46, message: "62 MB of 118 MB", finished: false, ok: false } };
const kritaRecipe = [
  { index: 0, kind: "addToDock" as const, description: "Pin Krita to the Dock" },
  { index: 1, kind: "openWith" as const, description: 'Show "Open in Krita" for .kra, .psd, .png in Lens menus (Windows defaults unchanged)' },
  { index: 2, kind: "voiceVerbs" as const, description: 'Voice: "Lens, open krita"' },
];

// Plugins on this PC: Clock on, Pomodoro off (the Plugins tab and the Apps shelf).
const pluginsHome: PluginInfo[] = PLUGINS_INSTALLED.slice(0, 2);
// The Library: those two, CPU & Memory whose files fail the checks, and one added from a file.
const pluginsShelf: PluginInfo[] = PLUGINS_INSTALLED;

function props(): LensAppsProps {
  const base = { catalog, installed };
  // Scenes from before the sections show the Apps section ("home" was the Apps tab).
  const apps = { ...base, view: "apps" };
  switch (scene) {
    case "overview":
    case "showcase-2":
    case "showcase-3":
    case "showcase-4":
    case "showcase-5":
      return { demo: { catalog, installed: shelf }, pluginsDemo: { installed: pluginsHome } };
    case "submit":
      return { demo: base, initialView: "submit", pluginsDemo: { installed: pluginsHome } };
    case "games":
      return { demo: base, initialView: "games", pluginsDemo: { installed: pluginsHome } };
    case "themes":
      return { demo: base, initialView: "themes", pluginsDemo: { installed: pluginsHome } };
    case "wallpapers":
      return { demo: base, initialView: "wallpapers", pluginsDemo: { installed: pluginsHome } };
    case "plugins":
      return { demo: base, initialView: "plugins", pluginsDemo: { installed: pluginsHome } };
    case "plugins-confirm":
      return { demo: base, initialView: "plugins", pluginsDemo: { installed: pluginsHome, popover: "cpu-sparkline" } };
    case "plugin-detail":
      return { demo: base, initialPlugin: "pomodoro", pluginsDemo: { installed: pluginsHome } };
    case "plugins-search":
      return { demo: base, initialView: "plugins", pluginsDemo: { installed: pluginsHome } };
    case "library-plugins":
      return { demo: { catalog, installed: shelf, view: "library" }, pluginsDemo: { installed: pluginsShelf } };
    case "hover":
      return { demo: { ...apps, hover: "degenview" } };
    case "popover-winget":
      return { demo: { ...base, shows: { "obs-studio": { ...SHOW, id: "OBSProject.OBSStudio", name: "OBS Studio", version: "33.0.0", publisher: "OBS Project", license: "GPL-2.0", installerUrl: "https://github.com/obsproject/obs-studio/releases/download/33.0.0/OBS-Studio-33.0.0-Windows-x64-Installer.exe", installerSize: 157_286_400, agreements: [] }, ollama: SHOW }, popover: { appId: "ollama", mode: "update" }, category: "ai", view: "apps" } };
    case "popover-release":
      return { demo: { ...apps, popover: { appId: "concat", mode: "get" } } };
    case "run":
      return { demo: { ...apps, queue: { items: [{ appId: "concat", op: "install", status: "verified", token: "rel-1" }] }, prepared: { concat: RELEASE as any }, popover: { appId: "concat", mode: "run" } } };
    case "installing":
      return { demo: { ...apps, queue: busyQueue, jobs: busyJobs, recipes: { krita: kritaRecipe } } };
    case "setup":
      return { demo: { ...apps, queue: { items: [{ appId: "krita", op: "install", status: "done", setupPending: true }] }, recipes: { krita: kritaRecipe } } };
    case "detail":
      return { demo: base, initialApp: "concat" };
    case "detail-suite":
      return { demo: base, initialApp: "wordcraft" };
    case "search":
      return { demo: apps, initialQuery: "slides" };
    case "category":
      return { demo: { ...apps, category: "markets" } };
    case "library":
      return { demo: { catalog, installed: shelf, view: "library" } };
    case "library-empty":
      return { demo: { catalog, installed: {}, view: "library" } };
    case "library-error":
      return { demo: { catalog, installed: {}, view: "library", installedError: "winget isn't installed. Get App Installer from the Microsoft Store." } };
    case "update-all":
      return { demo: { catalog, installed: shelf, view: "library", bulk: true } };
    case "library-updated":
      // One update just finished (the tick settles in), one is running, one is still waiting.
      return {
        demo: {
          catalog,
          installed: { ...shelf, blender: { version: "4.5.3", available: null } },
          view: "library",
          queue: { items: [{ appId: "blender", op: "upgrade", status: "done" }, { appId: "obs-studio", op: "upgrade", status: "running", jobId: "j2" }, { appId: "ollama", op: "upgrade", status: "queued" }] },
          jobs: { "obs-studio": { jobId: "j2", appId: "obs-studio", op: "upgrade", stage: "downloading" as const, overall: 38, message: "58 MB of 150 MB", finished: false, ok: false } },
        },
      };
    case "detail-gallery":
      return { demo: { ...base, shot: 1 }, initialApp: "artcraft" };
    case "detail-freeware":
      return { demo: base, initialApp: "obsidian" };
    case "detail-nopics":
      // A project that publishes no screenshots: the page offers "Choose a picture".
      return { demo: base, initialApp: "7zip" };
    case "detail-appflowy":
      // Screenshots found this wave (from the project's own listing).
      return { demo: base, initialApp: "appflowy" };
    default:
      return { demo: apps, pluginsDemo: { installed: pluginsHome } };
  }
}

/** A stand-in for Lens Browser's left pane: the same sections, drawn by the host, with the
 *  Library's count read from the store the page embeds (useStoreBadges). */
function EmbeddedHost() {
  const [section, setSection] = React.useState<StoreSectionId>("plugins");
  const badges = useStoreBadges();
  return (
    <div style={{ display: "grid", gridTemplateColumns: "200px minmax(0, 1fr)", gap: 16, alignItems: "start" }}>
      <div className="cc-card" style={{ padding: 10 }}>
        <StoreNav section={section} onSection={setSection} badges={badges} label="Lens Browser" />
      </div>
      <div className="cc-card" style={{ position: "relative" }}>
        <LensApps chrome="embedded" section={section} onSection={setSection} demo={{ catalog, installed: shelf }} pluginsDemo={{ installed: pluginsHome }} />
      </div>
    </div>
  );
}

function App() {
  useLensState();
  if (scene === "embedded")
    return (
      <div className="lens-glass cc-content" style={{ minHeight: "100%", boxSizing: "border-box", borderRadius: 0, position: "relative" }}>
        <EmbeddedHost />
      </div>
    );
  if (scene === "settings")
    return (
      <div className="lens-glass cc-content" style={{ minHeight: "100%", boxSizing: "border-box", borderRadius: 0 }}>
        <AppsCard />
      </div>
    );
  return (
    <div className="lens-glass cc-content" style={{ minHeight: "100%", boxSizing: "border-box", borderRadius: 0, position: "relative" }}>
      <div className="cc-card" style={{ position: "relative" }}>
        <LensApps {...props()} />
      </div>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root")!).render(<App />);

// plugins-search: type into the field the way a person would, once it exists.
if (scene === "plugins-search") {
  const typeQuery = () => {
    const input = document.querySelector<HTMLInputElement>('input[aria-label="Search plugins"]');
    if (!input) return void requestAnimationFrame(typeQuery);
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    set.call(input, "top bar");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  };
  requestAnimationFrame(typeQuery);
}
