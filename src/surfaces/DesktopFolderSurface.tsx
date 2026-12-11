import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { FlyoutClose } from "../ui/FlyoutClose";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { Folder, ChevronRight, ChevronLeft } from "lucide-react";
import { useLensState } from "../hooks/useLensState";
import "./DesktopFolderSurface.css";
import "./desktop/desktopOrganiser.css";
import { clearPose, glide, glideIn, glideOut, reducedMotion, staggerDelay, staggerStep, type Pose } from "../ui/motion";
import type { LensConfig } from "../types/lens";
import { readDesktopGroups, type DesktopGroupsConfig } from "../utils/desktopGroups";
import { ToastHost } from "../ui";
import { oops, quiet } from "../ui/oops";
import { toast } from "../ui/toastBus";
import { DrawerHome, type UndoOffer } from "./desktop/DrawerHome";
import { OrganisePanel, type GroupChange } from "./desktop/OrganisePanel";
import { listDesktopItems, openDesktopItem, organiseHistory, organiseUndo, type OrganiseRun } from "./desktop/api";
import { formatWhen, type DItem } from "./desktop/organiseModel";

const ROUNDED_ARIAL = '"Arial Rounded MT Bold", "Arial Rounded", "Segoe UI Variable", sans-serif';

type ConfigWithGroups = LensConfig & { desktopGroups?: unknown };

type TabEdge = "left" | "right" | "free";
/** Where the tab is and what it does from there (app/desktop_folder.rs `DesktopFolderLayout`). */
interface TabLayout {
  edge: TabEdge;
  /** The side the drawer opens towards: the tab's arrow points that way. */
  opens?: "left" | "right";
  /** Mid-drag: the side it will stick to if dropped now, or "" to stay where it is. */
  snap?: "" | "left" | "right" | "top" | "bottom";
  /** In its first place (nothing to put back). */
  home?: boolean;
}
/** The visible tab inside its window (CSS px), what the drawer unfolds from and folds back into. */
const TAB_FACE_W = 80;
const TAB_FACE_H = 60;
/** At most this many items fly; the rest (scrolled out of view) simply appear. */
const FLY_MAX = 40;
/** A press that travels this far (px) moves the tab instead of opening it. */
const DRAG_SLOP = 5;
/** An Organise run is offered for undo in the drawer's footer for this long. */
const UNDO_OFFER_MS = 24 * 60 * 60 * 1000;

/**
 * Pure: may a view switch (drawer <-> Organise) still resize the window once its glide-out is
 * done? Not when the drawer began closing, or closed, meanwhile: the late resize then left the
 * window at the drawer's size, on top, with only the tab drawn in it. Lens Core reads "open" from
 * that size, so the tab sat in the wrong place inside an unseen window that took every click.
 */
export function maySwitchView(s: { expanded: boolean; closing: boolean }): boolean {
  return s.expanded && !s.closing;
}

/** The items in view inside the drawer, in reading order. */
function flyTargets(root: HTMLElement | null): HTMLElement[] {
  if (!root) return [];
  const box = root.getBoundingClientRect();
  return Array.from(root.querySelectorAll<HTMLElement>(".df-tile, .df-row"))
    .filter((el) => {
      const r = el.getBoundingClientRect();
      return r.height > 0 && r.bottom > box.top && r.top < box.bottom;
    })
    .slice(0, FLY_MAX);
}

/** The pose that puts `el` small and see-through at the tab (`origin`, window coordinates). */
function tabPose(el: HTMLElement, origin: [number, number]): Pose {
  const r = el.getBoundingClientRect();
  return {
    x: origin[0] - (r.left + r.width / 2),
    y: origin[1] - (r.top + r.height / 2),
    scale: 0.3,
    opacity: 0,
  };
}

/** Desktop items fly out of the tab into their places, one after another. */
function flyOut(root: HTMLElement | null, origin: [number, number] | null) {
  if (!origin) return;
  const step = Math.round(staggerStep() / 2);
  flyTargets(root).forEach((el, i) => {
    glide(el, tabPose(el, origin), { opacity: 1 }, { duration: "slower", ease: "drawer", delay: staggerDelay(i, step, 16) });
  });
}

/** The drawer's clip that leaves only the tab showing: `el`'s box cut down to the tab's face around
 *  `origin` (the tab's centre, window coordinates), with the tab's rounded corners. */
function tabClip(el: HTMLElement, origin: [number, number]): Pose["clip"] {
  const r = el.getBoundingClientRect();
  const left = Math.max(0, origin[0] - TAB_FACE_W / 2 - r.left);
  const top = Math.max(0, origin[1] - TAB_FACE_H / 2 - r.top);
  const right = Math.max(0, r.right - (origin[0] + TAB_FACE_W / 2));
  const bottom = Math.max(0, r.bottom - (origin[1] + TAB_FACE_H / 2));
  return [top, right, bottom, left, 12];
}

/** The drawer unfolds out of the tab: it starts as exactly the tab's shape in the tab's place and
 *  opens out to its full size, so it's plain where it came from. */
function unfold(el: HTMLElement | null, origin: [number, number] | null) {
  if (!el) return;
  clearPose(el);
  if (!origin) {
    glideIn(el, { scale: 0.96, opacity: 0 });
    return;
  }
  glide(el, { clip: tabClip(el, origin), opacity: 0.6 }, { clip: [0, 0, 0, 0, 12], opacity: 1 }, { duration: "open", ease: "drawer" });
}

/** …and folds back into the tab before the window shrinks around it. */
function fold(el: HTMLElement | null, origin: [number, number] | null): Promise<void> {
  if (!el) return Promise.resolve();
  if (!origin) return glideOut(el, { scale: 0.98, opacity: 0 }).finished;
  return glide(el, { clip: [0, 0, 0, 0, 12], opacity: 1 }, { clip: tabClip(el, origin), opacity: 0.6 }, { duration: "close", ease: "close", hold: true }).finished;
}

/** …and back into the tab, last one first, before the drawer closes. */
function flyIn(root: HTMLElement | null, origin: [number, number] | null): Promise<void> {
  if (!origin) return Promise.resolve();
  const items = flyTargets(root).reverse();
  const step = Math.round(staggerStep() / 3);
  return Promise.all(
    items.map((el, i) => glide(el, { opacity: 1 }, tabPose(el, origin), { duration: "base", ease: "exit", delay: staggerDelay(i, step, 10), hold: true }).finished)
  ).then(() => undefined);
}

export const DesktopFolderSurface: React.FC = () => {
  const { config, updateConfig } = useLensState();
  const groupsCfg: DesktopGroupsConfig = useMemo(
    () => readDesktopGroups((config as ConfigWithGroups | null)?.desktopGroups),
    [config]
  );
  const saveGroups = (next: DesktopGroupsConfig) => {
    if (!config) return;
    // Groups are only a view: this writes config, never touches the files themselves.
    updateConfig({ ...(config as ConfigWithGroups), desktopGroups: next } as LensConfig);
  };
  const [expanded, setExpanded] = useState(false);
  const expandedRef = useRef(false);
  expandedRef.current = expanded;
  // "home" is the drawer; "organise" is the wide Organise view.
  const [mode, setMode] = useState<"home" | "organise">("home");
  const [items, setItems] = useState<DItem[]>([]);
  // Lens leaves the desktop icons where they are until the person tucks them away.
  const [iconsHidden, setIconsHidden] = useState(false);
  const [edge, setEdge] = useState<TabEdge>("left");
  const [opens, setOpens] = useState<"left" | "right">("right");
  const [home, setHome] = useState(true);
  // Mid-drag: the side the tab will stick to if dropped now (shown as a lit edge on that side).
  const [snap, setSnap] = useState<TabLayout["snap"]>("");
  const applyLayout = (l: TabLayout | null | undefined) => {
    if (!l) return;
    setEdge(l.edge);
    if (l.opens) setOpens(l.opens);
    if (l.home !== undefined) setHome(l.home);
  };
  // Alt over the tab: it turns see-through and lets clicks reach the desktop icon underneath.
  const [peeking, setPeeking] = useState(false);
  const originRef = useRef<[number, number] | null>(null);
  // Undo for Organise: the latest file run (from the journal) and the latest group change.
  const [lastRun, setLastRun] = useState<OrganiseRun | null>(null);
  const [groupChange, setGroupChange] = useState<GroupChange | null>(null);
  const busyRef = useRef(false);

  const refresh = () => {
    listDesktopItems()
      .then(setItems)
      .catch(() => {});
    invoke<boolean>("get_desktop_icons_hidden_cmd")
      .then(setIconsHidden)
      .catch(() => {});
  };
  const refreshHistory = () =>
    void organiseHistory()
      .then((h) => setLastRun(h[0] ?? null))
      .catch(() => setLastRun(null));

  // The drawer and its window (docs/SMOOTHNESS.md, G-10). The window changes size in one native
  // step, and never while anything is moving: opening grows the window first and then glides the
  // drawer in; closing glides the drawer out first and then shrinks the window around the tab.
  const drawerRef = useRef<HTMLDivElement>(null);
  const closingRef = useRef(false);
  const switchingRef = useRef(false);
  const setNativeExpanded = (open: boolean, wide = false) =>
    invoke<[number, number] | null>("set_desktop_folder_expanded_cmd", { expanded: open, wide })
      .then((o) => {
        originRef.current = o ?? null;
      })
      .catch(() => {});
  const collapseRef = useRef<() => void>(() => {});

  useEffect(() => {
    // A page that starts over (a reload after a crash) starts as the tab: tell Lens Core, or the
    // window keeps the drawer's size, on top, around a tab that isn't where it is drawn.
    void setNativeExpanded(false);
    refresh();
    // A hidden tab (Lens hidden, another app full screen) skips the poll and asks again when shown.
    const timer = window.setInterval(() => !document.hidden && refresh(), 5000);
    const onShown = () => !document.hidden && refresh();
    document.addEventListener("visibilitychange", onShown);
    const unlistenCollapse = listen("lens://desktopfolder-collapse", () => collapseRef.current());
    const unlistenLayout = listen<TabLayout>("lens://desktopfolder-layout", (e) => applyLayout(e.payload));
    const unlistenPeek = listen<boolean>("lens://desktopfolder-peek", (e) => setPeeking(e.payload));
    const unlistenIcons = listen<boolean>("lens://desktop-icons-hidden", (e) => setIconsHidden(e.payload));
    invoke<TabLayout>("desktop_folder_layout_cmd")
      .then(applyLayout)
      .catch(() => {});
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onShown);
      for (const u of [unlistenCollapse, unlistenLayout, unlistenPeek, unlistenIcons]) u.then((fn) => fn());
    };
  }, []);

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (mode === "organise") {
        if (!busyRef.current) switchMode("home");
        return;
      }
      collapse();
    };
    // Clicking away closes the drawer, but never in the middle of a suggestion or a move.
    const onBlur = () => {
      window.setTimeout(() => {
        if (!document.hasFocus() && !busyRef.current && mode === "home") collapse();
      }, 150);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("blur", onBlur);
    };
  }, [expanded, mode]);

  const openDrawer = () => {
    refresh();
    refreshHistory();
    closingRef.current = false;
    setMode("home");
    void setNativeExpanded(true).then(() => setExpanded(true));
  };

  // The drawer unfolds out of the tab and folds back into it (unfold / fold above), wherever the
  // tab sits: the tab's own shape grows into the drawer, and the items fly out of it.
  const collapse = () => {
    if (closingRef.current) return;
    closingRef.current = true;
    // Whatever happens to the animations, the drawer always ends closed and the tab comes back.
    void flyIn(drawerRef.current, originRef.current)
      .then(() => fold(drawerRef.current, originRef.current))
      // An interrupted animation still ends with the drawer closed (below).
      .catch(quiet)
      .finally(() => {
        closingRef.current = false;
        switchingRef.current = false;
        setExpanded(false);
        setMode("home");
        void setNativeExpanded(false);
      });
  };
  collapseRef.current = collapse;

  // Drawer <-> Organise: glide the panel out, resize the window in one step, glide the new view in.
  const switchMode = (next: "home" | "organise") => {
    if (switchingRef.current || next === mode) return;
    switchingRef.current = true;
    void glideOut(drawerRef.current, { scale: 0.98, opacity: 0 }, { duration: "fast" })
      .finished.then(() => {
        // Closed, or closing, while the view glided out: the drawer's close owns the window now.
        if (!maySwitchView({ expanded: expandedRef.current, closing: closingRef.current })) return false;
        return setNativeExpanded(true, next === "organise").then(() => true);
      })
      .then((go) => {
        switchingRef.current = false;
        if (!go || !maySwitchView({ expanded: expandedRef.current, closing: closingRef.current })) return;
        setMode(next);
        if (next === "home") refreshHistory();
      });
  };

  // Entry pose first, in the same frame the drawer mounts, then the glide.
  useLayoutEffect(() => {
    if (!expanded) return;
    unfold(drawerRef.current, originRef.current);
    flyOut(drawerRef.current, originRef.current);
  }, [expanded]);
  // The view that replaced the other settles in (the drawer root is keyed per view).
  const firstModeRef = useRef(true);
  useLayoutEffect(() => {
    if (!expanded) return;
    if (firstModeRef.current) {
      firstModeRef.current = false;
      return;
    }
    glideIn(drawerRef.current, { scale: 0.98, opacity: 0 });
  }, [mode]);

  // Dragging the tab (app/desktop_folder.rs owns it): a press that travels a few px starts a drag;
  // while the button is held the page asks the backend to follow the OS cursor once per frame
  // (pointer capture keeps the events coming if the pointer outruns the window); on release the
  // backend snaps the tab to a side, saves the spot and glides it there.
  const pressRef = useRef<{ x: number; y: number; gx: number; gy: number; id: number } | null>(null);
  const draggedRef = useRef(false);
  const dragFrameRef = useRef(0);
  const [dragging, setDragging] = useState(false);
  const stopFollowing = () => {
    window.cancelAnimationFrame(dragFrameRef.current);
    dragFrameRef.current = 0;
  };
  const endDrag = (phase: "end" | "cancel") => {
    pressRef.current = null;
    if (!dragFrameRef.current) return;
    stopFollowing();
    setDragging(false);
    // The backend's watchdog ends a drag whose end never arrives.
    setSnap("");
    invoke<TabLayout | null>("desktop_folder_drag_cmd", { phase, still: reducedMotion() })
      .then(applyLayout)
      .catch(quiet);
  };
  useEffect(() => () => stopFollowing(), []);
  const onTabPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    // Where the press landed inside the tab, so the tab stays under the same spot of the cursor.
    pressRef.current = { x: e.screenX, y: e.screenY, gx: e.clientX, gy: e.clientY, id: e.pointerId };
    draggedRef.current = false;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      quiet(); // no capture: the backend's watchdog still ends the drag
    }
  };
  const onTabPointerMove = (e: React.PointerEvent) => {
    const p = pressRef.current;
    if (p && dragFrameRef.current) {
      // Also on every move event, in case frames are throttled while the window is moving.
      moveStep();
      return;
    }
    if (!p || Math.hypot(e.screenX - p.x, e.screenY - p.y) < DRAG_SLOP) return;
    draggedRef.current = true;
    setDragging(true);
    void invoke("desktop_folder_drag_cmd", { phase: "start", grabX: p.gx, grabY: p.gy, still: reducedMotion() }).catch(quiet);
    const follow = () => {
      moveStep();
      dragFrameRef.current = window.requestAnimationFrame(follow);
    };
    dragFrameRef.current = window.requestAnimationFrame(follow);
  };
  // One drag step: the backend moves the window to the cursor (on whichever screen it's over) and
  // says which side the tab would stick to if dropped now.
  const moveStep = () =>
    void invoke<TabLayout | null>("desktop_folder_drag_cmd", { phase: "move" })
      .then((l) => pressRef.current && l && setSnap(l.snap ?? ""))
      .catch(quiet); // the next frame tries again

  // Without a mouse: arrows stick the tab to a side, pull it off one, or step it up and down;
  // Home puts it back in its first place.
  const moveTab = (to: "left" | "right" | "up" | "down" | "free" | "home") =>
    void invoke<TabLayout | null>("desktop_folder_move_cmd", { to, still: reducedMotion() })
      .then(applyLayout)
      .catch(quiet);
  const onTabKeyDown = (e: React.KeyboardEvent) => {
    const to =
      e.key === "ArrowLeft"
        ? edge === "right"
          ? "free"
          : "left"
        : e.key === "ArrowRight"
          ? edge === "left"
            ? "free"
            : "right"
          : e.key === "ArrowUp"
            ? "up"
            : e.key === "ArrowDown"
              ? "down"
              : e.key === "Home"
                ? "home"
                : null;
    if (!to) return;
    e.preventDefault();
    moveTab(to);
  };

  const onTabClick = () => {
    pressRef.current = null;
    if (draggedRef.current) {
      draggedRef.current = false;
      return;
    }
    openDrawer();
  };

  const setNativeIcons = (hide: boolean) => {
    setIconsHidden(hide);
    invoke<boolean>("set_desktop_icons_hidden_cmd", { hide })
      .then(setIconsHidden)
      .catch((e) => {
        setIconsHidden(!hide);
        oops(hide ? "tuck the icons away" : "show the icons")(e);
      });
  };
  const toggleNativeIcons = () => setNativeIcons(!iconsHidden);

  const openItem = (item: DItem) => {
    void openDesktopItem(item.path).catch(oops(`open ${item.name}`));
    collapse();
  };

  // Group changes from Organise remember the groups before, so one press puts them back.
  const saveGroupsUndoable = (next: DesktopGroupsConfig, label: string) => {
    const before = groupsCfg;
    saveGroups(next);
    setGroupChange({
      label,
      at: Date.now(),
      undo: () => {
        saveGroups(before);
        setGroupChange(null);
        toast.success("Groups are back as they were");
      },
    });
  };

  const undoRun = (run: OrganiseRun) => {
    void organiseUndo(run.id)
      .then((u) => {
        if (u.skipped.length === 0) toast.success(u.restored === 1 ? "1 item is back on your Desktop" : `${u.restored} items are back on your Desktop`);
        else toast(`${u.restored} back, ${u.skipped.length} left where they are: ${u.skipped[0].reason}`, { kind: "info" });
        refresh();
        refreshHistory();
      })
      .catch(oops("undo that"));
  };

  const undoOffer: UndoOffer | null = useMemo(() => {
    const runFresh = lastRun && !lastRun.undone && Date.now() - lastRun.at < UNDO_OFFER_MS ? lastRun : null;
    if (groupChange && (!runFresh || groupChange.at > runFresh.at)) {
      return { label: groupChange.label, detail: `Groups · ${formatWhen(groupChange.at)}`, run: groupChange.undo };
    }
    if (!runFresh) return null;
    const n = runFresh.moves.length;
    return { label: runFresh.label, detail: `${n === 1 ? "1 item moved" : `${n} items moved`} · ${formatWhen(runFresh.at)}`, run: () => undoRun(runFresh) };
  }, [lastRun, groupChange]);

  if (!expanded) {
    return (
      <div
        key="df-tab"
        className="df-tab-host"
        data-edge={dragging ? "free" : edge}
        data-dragging={dragging ? "true" : undefined}
        data-snap={dragging && snap ? snap : undefined}
        data-peek={peeking ? "true" : undefined}
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: dragging ? "center" : edge === "right" ? "flex-end" : edge === "free" ? "center" : "flex-start",
          fontFamily: ROUNDED_ARIAL,
        }}
      >
        <button
          type="button"
          onPointerDown={onTabPointerDown}
          onPointerMove={onTabPointerMove}
          onPointerUp={() => endDrag("end")}
          onPointerCancel={() => endDrag("end")}
          onLostPointerCapture={() => endDrag("end")}
          onClick={onTabClick}
          onKeyDown={onTabKeyDown}
          onContextMenu={(e) => {
            e.preventDefault();
            toggleNativeIcons();
          }}
          aria-label="Open Desktop. Drag to move: it sticks to a side, or hold Shift to drop it anywhere. Arrow keys move it, Home puts it back. Right-click to tuck away or show desktop icons. Hold Alt to click through."
          className="df-tab"
          style={
            {
              "--df-tab-border": iconsHidden ? "var(--lens-border)" : "rgb(56 189 248 / 0.45)",
              height: 60,
              background: "var(--lens-bg-surface)",
              backdropFilter: "blur(var(--lens-blur, 20px)) saturate(1.3)",
              boxShadow: "0 8px 24px rgb(0 0 0 / calc(0.5 * var(--lens-shade-k, 1)))",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 4,
              cursor: "pointer",
              fontFamily: ROUNDED_ARIAL,
            } as React.CSSProperties
          }
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 4,
              flex: 1,
            }}
          >
            {/* Minimalist outline folder matching the Bottom Dock with a subtle sky-blue hue */}
            <Folder
              size={22}
              strokeWidth={2.4}
              color="#38BDF8"
              style={{
                filter: iconsHidden
                  ? "drop-shadow(0 0 6px rgba(56, 189, 248, 0.32))"
                  : "drop-shadow(0 0 10px rgba(56, 189, 248, 0.65))",
              }}
            />
            <span
              style={{
                fontFamily: ROUNDED_ARIAL,
                fontSize: 10.5,
                fontWeight: 700,
                color: "var(--lens-fg)",
                letterSpacing: "0.01em",
                lineHeight: 1,
              }}
            >
              Desktop
            </span>
          </div>

          {/* The arrow points the way the drawer opens; sky blue while the desktop icons are out. */}
          {(() => {
            const Arrow = opens === "left" ? ChevronLeft : ChevronRight;
            return (
              <Arrow
                className="df-tab-arrow"
                size={14}
                strokeWidth={2.6}
                color={iconsHidden ? "rgb(var(--lens-ink) / 0.65)" : "#38BDF8"}
                style={{ flexShrink: 0 }}
                aria-hidden
              />
            );
          })()}
        </button>
      </div>
    );
  }

  return (
    <div
      // Its own key per view, never the tab's: the drawer and the tab never share a DOM node, so the
      // drawer's held exit pose (opacity 0) can never be left on the tab (that made the tab vanish).
      key={`df-drawer-${mode}`}
      ref={drawerRef}
      className="df-drawer"
      data-edge={edge}
      data-mode={mode}
    >
      <div className="lens-flyout-host df-drawer-panel dfo-panel">
        {mode === "home" ? (
          <DrawerHome
            items={items}
            iconsHidden={iconsHidden}
            onIconsHidden={setNativeIcons}
            groups={groupsCfg}
            onGroups={saveGroups}
            onOpen={openItem}
            onOrganise={() => switchMode("organise")}
            undo={undoOffer}
            keepIconsClear={config?.func.keepIconsClear === true}
            onKeepIconsClear={(on) => config && updateConfig({ ...config, func: { ...config.func, keepIconsClear: on } })}
            rowOn={config?.func.desktopRow === true}
            onRow={(on) => config && updateConfig({ ...config, func: { ...config.func, desktopRow: on } })}
            onTabHome={home ? undefined : () => moveTab("home")}
          />
        ) : (
          <OrganisePanel
            items={items}
            groups={groupsCfg}
            onGroups={saveGroupsUndoable}
            groupChange={groupChange}
            rowOn={config?.func.desktopRow === true}
            onRow={(on) => config && updateConfig({ ...config, func: { ...config.func, desktopRow: on } })}
            onBack={() => switchMode("home")}
            onChanged={() => {
              refresh();
              refreshHistory();
            }}
            onBusy={(b) => {
              busyRef.current = b;
            }}
          />
        )}
        <FlyoutClose onClose={collapse} />
        <ToastHost />
      </div>
    </div>
  );
};
