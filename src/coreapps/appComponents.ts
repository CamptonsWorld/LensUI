// Each Lens app's component, loaded on demand: one map for the app's own window (CoreAppSurface)
// and for a Lens app opened inside Lens Browser (CoreAppEmbed).
import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import type { CoreAppId } from "./registry";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const APPS: Record<CoreAppId, LazyExoticComponent<ComponentType<any>>> = {
  monitor: lazy(() => import("./apps/Monitor").then((m) => ({ default: m.Monitor }))),
  startup: lazy(() => import("./apps/StartupUninstall").then((m) => ({ default: m.StartupUninstall }))),
  timer: lazy(() => import("./apps/Timer").then((m) => ({ default: m.Timer }))),
  calculator: lazy(() => import("./apps/Calculator").then((m) => ({ default: m.Calculator }))),
  color: lazy(() => import("./apps/Color").then((m) => ({ default: m.Color }))),
  notes: lazy(() => import("./apps/Notes").then((m) => ({ default: m.Notes }))),
  power: lazy(() => import("./apps/Power").then((m) => ({ default: m.Power }))),
  network: lazy(() => import("./apps/Network").then((m) => ({ default: m.Network }))),
  clipboard: lazy(() => import("./apps/Clipboard").then((m) => ({ default: m.Clipboard }))),
  feeds: lazy(() => import("./apps/Feeds").then((m) => ({ default: m.Feeds }))),
  messages: lazy(() => import("./apps/Messages").then((m) => ({ default: m.Messages }))),
};
