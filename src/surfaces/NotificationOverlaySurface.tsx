import React, { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { hideSurface, logFail, quiet } from "../failsafe/calls";
import { magicOpenFor } from "../magic/contract";
import { emit, listen } from "@tauri-apps/api/event";
import { Bell, Calendar, Music, Timer, Monitor, Sparkles, RotateCw, X } from "lucide-react";
import { useLensState } from "../hooks/useLensState";
import { useCalendarAlarms } from "../hooks/useCalendarAlarms";
import { useCatchUp } from "../hooks/useCatchUp";
import { PresenceList, duration } from "../ui/motion";
import "./NotificationOverlaySurface.css";
import { useNoticeArea } from "./noticeWindow";
import { dndBlocks, keepWindowFor } from "./surfaceRules";
import { openCoreApp } from "../coreapps/registry";
import type { DndStatus, UndoneAll, Waiting } from "../types/generated";

interface LensNotification {
  id: string;
  title: string;
  body: string;
  appName: string;
  category: "calendar" | "timer" | "windows" | "system" | string;
  timeStr: string;
  /** When it came (Unix ms). */
  at: number;
  /** Buttons under the text (the Spotify question). A toast with buttons stays up longer. */
  actions?: NotificationAction[];
}

interface NotificationAction {
  id: string;
  label: string;
}

/** What each known button does. Unknown ids just dismiss. */
function runAction(id: string) {
  if (id === "music.overlay.yes" || id === "music.overlay.no") {
    invoke("music_spotify_overlay_answer", { yes: id === "music.overlay.yes" }).catch(() => {});
  } else if (id.startsWith("told.file:")) {
    invoke("tellme_show", { file: id.slice("told.file:".length) }).catch(logFail("Lens Timer", "show the file"));
  } else if (id.startsWith("told.window:")) {
    invoke("tellme_front", { hwnd: Number(id.slice("told.window:".length)) }).catch(logFail("Lens Timer", "show the window"));
  } else if (id.startsWith(STOP) || id.startsWith(ENOUGH)) {
    invoke("tellme_stop", { id: Number(id.slice(id.indexOf(":") + 1)) }).catch(logFail("Lens Timer", "stop it"));
  } else if (id.startsWith("told.undo:")) {
    const ids = id.slice("told.undo:".length).split(",");
    // What went back can be seen. What didn't has to be said.
    const say = (r: UndoneAll) => (r.undone.length < ids.length ? invoke("push_notification_cmd", { title: "Lens", body: r.text, appName: "Lens", category: "told" }) : undefined);
    invoke<UndoneAll>("control_undo_all", { ids }).then(say).catch(logFail("Lens Timer", "take it back"));
  }
}

/** "Shutting down in a minute" has this button, with the number of what Lens waited for. */
const STOP = "told.stop:";
/** A reminder that comes every hour has this one: no more of them. */
const ENOUGH = "told.enough:";
/** Which one a toast is the notice of, if it is one. */
export const noticeOf = (n: Pick<LensNotification, "actions">): number | null => {
  const stop = n.actions?.find((a) => a.id.startsWith(STOP));
  return stop ? Number(stop.id.slice(STOP.length)) : null;
};

/** Plain toasts leave after 5.5 s; a question waits longer for an answer, and a notice until it is done or stopped. */
export const TOAST_MS = 5500;
export const QUESTION_MS = 20000;
export const NOTICE_MS = 60000;
/** An answer stays long enough to be read: some 14 letters a second. */
export const readingMs = (text: string): number => Math.min(QUESTION_MS, Math.max(TOAST_MS, 2000 + text.length * 70));

/** "Shutting down in a minute" as time goes by: "Shutting down in 45 seconds". */
export function noticeTitle(title: string, left: number): string {
  const s = Math.max(0, Math.ceil(left / 1000));
  if (s >= 60) return title;
  return title.replace(/ in a minute$/, s === 0 ? " now" : s === 1 ? " in 1 second" : ` in ${s} seconds`);
}

const Notice: React.FC<{ title: string; from: number }> = ({ title, from }) => {
  const [now, setNow] = useState(from);
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  return <>{noticeTitle(title, from + NOTICE_MS - now)}</>;
};

function CategoryIcon({ category }: { category: string }) {
  switch (category) {
    case "calendar":
      return <Calendar size={16} strokeWidth={2.3} />;
    case "timer":
    case "alarm":
    case "told":
      return <Timer size={16} strokeWidth={2.3} />;
    case "windows":
      return <Monitor size={16} strokeWidth={2.3} />;
    case "theme":
      return <Sparkles size={16} strokeWidth={2.3} />;
    case "update":
      return <RotateCw size={16} strokeWidth={2.3} />;
    case "music":
      return <Music size={16} strokeWidth={2.3} />;
    default:
      return <Bell size={16} strokeWidth={2.3} />;
  }
}

/** Once the pointer leaves, a toast stays at least this long. */
const AFTER_HOVER_MS = 1500;
/** At most this many at once; an older one makes room. */
const MOST = 4;

/** Pure: what is up once `n` has come. A minute's notice is the one way to stop what comes, so it never makes
 *  room, and it stays lowest: the window ends above, and three long answers fill more than it has. */
export function withNew<T extends Pick<LensNotification, "id" | "actions">>(shown: T[], n: T): T[] {
  const plain = (x: T) => noticeOf(x) === null;
  const rest = shown.filter((x) => x.id !== n.id);
  const gone = rest.filter(plain).slice(0, Math.max(0, rest.length - (MOST - 1)));
  const up = [...rest.filter((x) => !gone.includes(x)), n];
  return [...up.filter(plain), ...up.filter((x) => !plain(x))];
}

interface Clock {
  left: number;
  since: number;
  timer: number | null;
}

export const NotificationOverlaySurface: React.FC = () => {
  // Calendar reminders and the Focus timer pop up from here: this window always runs.
  useCalendarAlarms();
  useCatchUp();
  useLensState();
  const [items, setItems] = useState<LensNotification[]>([]);
  const root = useRef<HTMLDivElement>(null);
  useNoticeArea("notifications", root, ".nt-slot");
  // What is on screen right now, for timers that fire later.
  const shownRef = useRef<LensNotification[]>([]);
  // One clock per toast. The pointer on any of them stops them all, so none leaves (and moves the
  // others) while you read or reach for a button.
  const clocks = useRef(new Map<string, Clock>());
  const held = useRef(false);

  const show = (next: LensNotification[]) => {
    for (const [id, c] of clocks.current) {
      if (next.some((n) => n.id === id)) continue;
      if (c.timer !== null) window.clearTimeout(c.timer);
      clocks.current.delete(id);
    }
    shownRef.current = next;
    setItems(next);
    if (next.length) return;
    held.current = false;
    // The last toast glides out first, then the window is hidden, unless a new toast arrived
    // meanwhile (hiding then took the new one off screen with it).
    window.setTimeout(() => {
      if (!keepWindowFor(shownRef.current.length)) void hideSurface("notifications");
    }, duration("close") + 40);
  };
  const dismiss = (id: string) => show(shownRef.current.filter((x) => x.id !== id));

  const run = (id: string, c: Clock) => {
    c.since = Date.now();
    c.timer = window.setTimeout(() => dismiss(id), c.left);
  };
  const hold = (on: boolean) => {
    if (held.current === on) return;
    held.current = on;
    for (const [id, c] of clocks.current) {
      if (on) {
        if (c.timer !== null) window.clearTimeout(c.timer);
        c.timer = null;
        c.left = Math.max(AFTER_HOVER_MS, c.left - (Date.now() - c.since));
      } else {
        run(id, c);
      }
    }
  };

  useEffect(() => {
    // The window lets clicks through outside its toasts, so the page may not hear the pointer
    // leave: Lens Core says so (app/notices.rs).
    const pointer = listen<boolean>("lens://notice-pointer", (e) => {
      if (e.payload === false) hold(false);
    });
    // Stopped by voice, in Lens Timer or in search, done, or called off by a download that has just begun
    // (Lens goes on waiting): the notice goes with it.
    const waiting = listen<Waiting[]>("lens://tellme", (e) => {
      for (const n of shownRef.current) {
        const id = noticeOf(n);
        if (id !== null && !e.payload.some((w) => w.id === id && w.soon)) dismiss(n.id);
      }
    });
    const unlisten = listen<{
      id: string;
      title: string;
      body: string;
      appName?: string;
      category?: string;
      actions?: NotificationAction[];
    }>("lens://notification", async (e) => {
      // Do not disturb is Lens Core's (src/hooks/useDnd.ts): ask it, never a copy in this page.
      // Lens Core already holds back its own pop-ups; this applies the same rule to the ones sent
      // straight here (the Spotify question).
      const dnd = await invoke<DndStatus>("get_dnd_status_cmd")
        .then((s) => !!s?.active)
        .catch(() => false); // can't ask: the notification shows
      if (dndBlocks(dnd, e.payload.category)) {
        // A timer's toast may be up (it shows through Do not disturb): it keeps its window.
        if (!keepWindowFor(shownRef.current.length)) void hideSurface("notifications");
        return;
      }
      const n: LensNotification = {
        id: e.payload.id || `n-${Date.now()}`,
        title: e.payload.title,
        body: e.payload.body,
        appName: e.payload.appName || "Lens",
        category: e.payload.category || "system",
        timeStr: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        at: Date.now(),
        actions: Array.isArray(e.payload.actions) ? e.payload.actions.slice(0, 2) : undefined,
      };
      const old = clocks.current.get(n.id);
      if (old?.timer != null) window.clearTimeout(old.timer);
      const clock: Clock = { left: noticeOf(n) !== null ? NOTICE_MS : n.actions?.length ? QUESTION_MS : n.category === "answer" ? readingMs(n.body) : TOAST_MS, since: Date.now(), timer: null };
      clocks.current.set(n.id, clock);
      show(withNew(shownRef.current, n));
      if (!held.current) run(n.id, clock);
    });

    return () => {
      pointer.then((fn) => fn()).catch(quiet);
      waiting.then((fn) => fn()).catch(quiet);
      unlisten.then((fn) => fn()).catch(quiet);
    };
  }, []);

  return (
    <div ref={root} className="nt-window" onMouseLeave={() => hold(false)}>
    <PresenceList
      className="nt-stack"
      itemClassName="nt-slot"
      items={items}
      getKey={(n) => n.id}
      enter={{ x: 26, scale: 0.98, opacity: 0 }}
      exit={{ x: 18, scale: 0.98, opacity: 0 }}
    >
      {(n) => (
        <div
          className="nt-toast"
          data-answer={n.category === "answer" || undefined}
          onMouseEnter={() => hold(true)}
          onContextMenu={(e) => {
            // Right-click a notification: the magic window, with this notification as its target.
            e.preventDefault();
            magicOpenFor("notification", n.id, `${n.appName}: ${n.title}`);
          }}
          onClick={() => {
            if (n.category === "windows") {
              invoke("open_windows_setting_cmd", { uri: "ms-settings:notifications" }).catch(() => {});
            } else if (n.category === "calendar" || n.category === "timer") {
              invoke("open_quicksettings_tab_cmd", { tab: "calendar", section: "calendar" }).catch(() => {});
            } else if (n.category === "told" && n.actions?.[0].label === "Show it") {
              // "blender.zip is in Downloads": the notification does what its button does.
              runAction(n.actions[0].id);
            } else if (n.category === "alarm" || n.category === "told") {
              openCoreApp("timer").catch(logFail("Lens Timer", "open"));
            } else if (n.category === "update") {
              // "Lens 0.3.1 is ready": Settings › Help & Feedback › Updates has what's new and
              // Restart to update.
              invoke("open_surface", { label: "settings" })
                .then(() => emit("lens://settings-tab", "about#updates"))
                .catch(() => {});
            } else if (n.category === "failsafe") {
              // Lens paused or repaired something: Settings › Help & Feedback › Safety net has
              // the details and "Turn back on".
              invoke("open_surface", { label: "settings" })
                .then(() => emit("lens://settings-tab", "about"))
                .catch(() => {});
            }
            if (noticeOf(n) === null) dismiss(n.id);
          }}
        >
          <div className="nt-head">
            <div className="nt-source">
              <span className="nt-icon">
                <CategoryIcon category={n.category} />
              </span>
              <span className="nt-app">{n.appName}</span>
              <span className="nt-time lens-num">· {n.timeStr}</span>
            </div>
            {/* A minute's notice has only Stop: put away, it would still shut the PC down. */}
            {noticeOf(n) === null && (
              <button
                type="button"
                className="nt-close"
                aria-label="Dismiss notification"
                onClick={(e) => {
                  e.stopPropagation();
                  dismiss(n.id);
                }}
              >
                <X size={14} strokeWidth={2.4} />
              </button>
            )}
          </div>
          {n.category !== "answer" && <div className="nt-title lens-num">{noticeOf(n) === null ? n.title : <Notice title={n.title} from={n.at} />}</div>}
          {n.body && <div className="nt-body">{n.body}</div>}
          {n.actions && n.actions.length > 0 && (
            <div className="nt-actions">
              {n.actions.map((a, i) => (
                <button
                  key={a.id}
                  type="button"
                  data-weight={i === 0 ? "heavy" : "medium"}
                  className={`nt-action lens-raised${i === 0 ? " is-primary" : ""}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    runAction(a.id);
                    dismiss(n.id);
                  }}
                >
                  {a.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </PresenceList>
    </div>
  );
};
