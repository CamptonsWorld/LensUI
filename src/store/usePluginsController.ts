// The state behind the Plugins tab and the plugin rows in the Library: what is on this PC (Lens
// Core's `list_plugins_cmd`, refreshed on "lens://plugins-changed"), the one plugin being worked
// on, the last failure in plain words, and the one open pop-out. Pure rules live in model.ts.
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import catalogJson from "../../catalog/plugins/catalog.json";
import { toBase64 } from "../plugins/install";
import { PLUGINS_CHANGED_EVENT, type PluginInfo } from "../plugins/types";
import { quiet } from "../ui/oops";
import { toast } from "../ui/toastBus";
import { FIRST_PARTY } from "./firstParty.generated";
import { installFiles, needsConfirm, pluginLibrary, pluginPill, pluginStatus, sideloaded, storePlugins } from "./model";
import { plainError } from "./storeUi";
import type { PluginCatalog, PluginPill, PluginStatus, StorePlugin } from "./types";

export const PLUGIN_CATALOG = catalogJson as unknown as PluginCatalog;

export interface PluginsDemo {
  /** What `list_plugins_cmd` would say. */
  installed?: PluginInfo[];
  /** A plugin whose "Add" pop-out is open. */
  popover?: string;
}

export type PluginPopover = { id: string; mode: "add" | "remove" };

const encoder = new TextEncoder();

/** The PluginInfo Lens Core reports for a plugin it has just added (demo mode only). */
function demoInfo(p: StorePlugin, enabled: boolean): PluginInfo {
  return { id: p.id, manifest: p.manifest, enabled, error: null, grants: [], path: `%APPDATA%\\Lens\\plugins\\${p.id}` };
}

export function usePluginsController(demo?: PluginsDemo) {
  const [installed, setInstalled] = useState<PluginInfo[]>(demo?.installed ?? []);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ id: string; text: string } | null>(null);
  const [popover, setPopover] = useState<PluginPopover | null>(demo?.popover ? { id: demo.popover, mode: "add" } : null);
  const alive = useRef(true);
  useEffect(() => () => void (alive.current = false), []);
  const isDemo = !!demo;

  const refresh = useCallback(async () => {
    if (isDemo) return;
    try {
      const list = await invoke<PluginInfo[]>("list_plugins_cmd");
      if (alive.current) setInstalled(list ?? []);
    } catch {
      // The list stays as it was; the next change event or opening the store asks again.
    }
  }, [isDemo]);

  useEffect(() => {
    if (isDemo) return;
    void refresh();
    let un: (() => void) | undefined;
    let gone = false;
    listen(PLUGINS_CHANGED_EVENT, () => void refresh())
      .then((u) => (gone ? u() : (un = u)))
      .catch(quiet);
    return () => {
      gone = true;
      un?.();
    };
  }, [isDemo, refresh]);

  const catalogue = useMemo(() => storePlugins(PLUGIN_CATALOG, FIRST_PARTY), []);
  const plugins = useMemo(() => [...catalogue, ...sideloaded(installed, PLUGIN_CATALOG)], [catalogue, installed]);
  const byId = useMemo(() => new Map(plugins.map((p) => [p.id, p])), [plugins]);
  const library = useMemo(() => pluginLibrary(plugins, installed), [plugins, installed]);

  /** Runs one change for one plugin: busy while it runs, the list asked again after. */
  const run = useCallback(
    async (p: StorePlugin, action: "add" | "turnOn" | "turnOff" | "remove", work: () => Promise<unknown>, demoNext: (l: PluginInfo[]) => PluginInfo[]) => {
      if (busy) return;
      setBusy(p.id);
      setError(null);
      try {
        if (isDemo) setInstalled(demoNext);
        else await work();
      } catch (e) {
        const text = plainError(action, p.manifest.name, e);
        if (alive.current) setError({ id: p.id, text });
        toast.error(text);
      } finally {
        if (alive.current) setBusy(null);
        await refresh();
      }
    },
    [busy, isDemo, refresh],
  );

  const add = useCallback(
    (p: StorePlugin) => {
      setPopover(null);
      const files = installFiles(p).map((f) => ({ path: f.path, dataB64: toBase64(encoder.encode(f.text)) }));
      return run(
        p,
        "add",
        async () => {
          if (!files.length) throw new Error(`${p.manifest.name} has no files in this build of Lens.`);
          await invoke("install_plugin_files_cmd", { files });
          // Adding from the store turns it on: the person just asked for it (plan §5.3 rule 4).
          await invoke("set_plugin_enabled_cmd", { id: p.id, enabled: true });
        },
        (l) => [...l.filter((x) => x.id !== p.id), demoInfo(p, true)],
      );
    },
    [run],
  );

  const setEnabled = useCallback(
    (p: StorePlugin, enabled: boolean) =>
      run(
        p,
        enabled ? "turnOn" : "turnOff",
        () => invoke("set_plugin_enabled_cmd", { id: p.id, enabled }),
        (l) => l.map((x) => (x.id === p.id ? { ...x, enabled } : x)),
      ),
    [run],
  );

  const removeNow = useCallback(
    (p: StorePlugin) => {
      setPopover(null);
      return run(
        p,
        "remove",
        () => invoke("remove_plugin_cmd", { id: p.id }),
        (l) => l.filter((x) => x.id !== p.id),
      );
    },
    [run],
  );

  const status = useCallback((p: StorePlugin): PluginStatus => pluginStatus(p.id, installed), [installed]);
  const pill = useCallback((p: StorePlugin): PluginPill => pluginPill(status(p)), [status]);

  return {
    catalog: PLUGIN_CATALOG,
    plugins,
    byId,
    installed,
    library,
    busy,
    error,
    popover,
    status,
    pill,
    info: (p: StorePlugin) => installed.find((x) => x.id === p.id) ?? null,
    /** The pill's main press when it says "Add": asks first only when there is something to agree to. */
    askAdd: (p: StorePlugin) => (needsConfirm(p.manifest) ? (setError(null), setPopover({ id: p.id, mode: "add" })) : void add(p)),
    add,
    turnOn: (p: StorePlugin) => setEnabled(p, true),
    turnOff: (p: StorePlugin) => setEnabled(p, false),
    /** Store plugins come back in one press, so Remove goes at once; a plugin from a file can't
     *  come back from here, so it asks first. */
    remove: (p: StorePlugin) => (p.html ? void removeNow(p) : setPopover({ id: p.id, mode: "remove" })),
    removeNow,
    /** A broken store plugin is fixed by writing a fresh copy of its files. */
    repair: (p: StorePlugin) => (p.html ? void add(p) : setPopover({ id: p.id, mode: "remove" })),
    popoverFor: (p: StorePlugin): PluginPopover | null => (popover && popover.id === p.id ? popover : null),
    closePopover: () => setPopover(null),
    popoverOpen: !!popover,
  };
}

export type PluginsCtl = ReturnType<typeof usePluginsController>;
