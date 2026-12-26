import React, { useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  Check,
  Bell,
  BellOff,
  Play,
  Pause,
  RotateCcw,
  Download,
  Globe,
} from "lucide-react";
import {
  DAY_NAMES,
  WEEK_START_KEY,
  leadingBlanks,
  resolveWeekStart,
  weekdayLabels,
  type WeekStartPref,
} from "../utils/productivity";
import {
  CALENDAR_KEY,
  FOCUS_KEY,
  FOCUS_PRESETS,
  buildIcs,
  dueAt,
  focusLeft,
  focusPause,
  focusPreset,
  focusRunning,
  focusStart,
  freshDraft,
  readCalendar,
  readFocus,
  toDateKey,
  type CalendarEvent,
  type FocusTimer,
} from "../utils/calendarAlarms";
import { oops } from "../ui/oops";
import { useDnd } from "../hooks/useDnd";
import "./CalendarClockPane.css";

const WEEK_PREFS: WeekStartPref[] = ["auto", "1", "0", "6"];

function readWeekPref(): WeekStartPref {
  try {
    const v = localStorage.getItem(WEEK_START_KEY);
    return v === "0" || v === "1" || v === "6" ? v : "auto";
  } catch {
    return "auto";
  }
}

function load(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage unavailable: the change lasts until the flyout closes */
  }
}

/** The next whole hour, as HH:MM, for a new reminder's time. */
function nextHour(now: Date): string {
  return `${String((now.getHours() + 1) % 24).padStart(2, "0")}:00`;
}

/** "16:00" in the person's own clock style ("4:00 PM" or "16:00"). */
function clockLabel(time: string): string {
  const [h, m] = time.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return time;
  return new Date(2000, 0, 1, h, m).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function dayLabel(key: string, todayKey: string): string {
  if (key === todayKey) return "Today";
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
}

const WORLD_CLOCKS = [
  { city: "NYC", tz: "America/New_York" },
  { city: "LON", tz: "Europe/London" },
  { city: "TYO", tz: "Asia/Tokyo" },
  { city: "UTC", tz: "UTC" },
];

export const CalendarClockPane: React.FC = () => {
  const [now, setNow] = useState(() => new Date());
  const [viewMonth, setViewMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [selectedKey, setSelectedKey] = useState(() => toDateKey(new Date()));
  const [events, setEventsState] = useState<CalendarEvent[]>(() => readCalendar(load(CALENDAR_KEY)));
  // Every edit is saved at once; edits from the desk widgets or another window are read back.
  const setEvents = (fn: (prev: CalendarEvent[]) => CalendarEvent[]) =>
    setEventsState((prev) => {
      const next = fn(prev);
      save(CALENDAR_KEY, JSON.stringify(next));
      return next;
    });
  const [weekPref, setWeekPref] = useState<WeekStartPref>(readWeekPref);
  const weekStart = resolveWeekStart(weekPref, typeof navigator !== "undefined" ? navigator.language : "en-US");
  const cycleWeekStart = () => {
    const next = WEEK_PREFS[(WEEK_PREFS.indexOf(weekPref) + 1) % WEEK_PREFS.length];
    setWeekPref(next);
    try {
      if (next === "auto") localStorage.removeItem(WEEK_START_KEY);
      else localStorage.setItem(WEEK_START_KEY, next);
    } catch {
      /* storage unavailable: the choice lasts until the pane closes */
    }
  };
  const [draftTitle, setDraftTitle] = useState("");
  const [draftTime, setDraftTime] = useState(() => nextHour(new Date()));
  // Do not disturb is Lens Core's, the same switch as the bell and Settings (useDnd).
  const { manual: dnd, set: setDnd } = useDnd();
  // The Focus timer lives in storage, so it keeps running when the flyout closes or changes tab;
  // the notification window sends its "done" pop-up (useCalendarAlarms).
  const [timer, setTimerState] = useState<FocusTimer>(() => readFocus(load(FOCUS_KEY)));
  const setTimer = (next: FocusTimer) => {
    setTimerState(next);
    save(FOCUS_KEY, JSON.stringify(next));
  };

  // What the form offered is refreshed when the calendar is shown again, unless something is typed.
  const draft = useRef({ day: selectedKey, time: draftTime, title: draftTitle, shown: selectedKey });
  draft.current = { ...draft.current, day: selectedKey, time: draftTime, title: draftTitle };
  const freshen = (at: Date) => {
    const d = draft.current;
    const next = d.title.trim() ? d : freshDraft(d, at);
    if (next.day !== d.day) {
      setSelectedKey(next.day);
      setViewMonth(new Date(at.getFullYear(), at.getMonth(), 1));
    }
    if (next.time !== d.time) setDraftTime(next.time);
    draft.current = { ...d, shown: toDateKey(at) };
  };

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000);
    const onStorage = (e: StorageEvent) => {
      if (e.key === CALENDAR_KEY) setEventsState(readCalendar(e.newValue));
      if (e.key === FOCUS_KEY) setTimerState(readFocus(e.newValue));
    };
    // Quick settings sleeps while hidden: catch up on what changed when it is shown again.
    const onShow = () => {
      if (document.hidden) return;
      setNow(new Date());
      freshen(new Date());
      setEventsState(readCalendar(load(CALENDAR_KEY)));
      setTimerState(readFocus(load(FOCUS_KEY)));
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", onShow);
    document.addEventListener("visibilitychange", onShow);
    return () => {
      window.clearInterval(t);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", onShow);
      document.removeEventListener("visibilitychange", onShow);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reads the form through its ref
  }, []);

  const toggleDnd = () => {
    setDnd(!dnd).catch(oops("change Do Not Disturb"));
  };

  // Analog Circle Clock angles
  const secs = now.getSeconds();
  const mins = now.getMinutes() + secs / 60;
  const hrs = (now.getHours() % 12) + mins / 60;
  const secAngle = secs * 6;
  const minAngle = mins * 6;
  const hourAngle = hrs * 30;

  // Monthly calendar cells
  const calendarCells = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstDow = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: (Date | null)[] = [];
    for (let i = 0; i < leadingBlanks(firstDow, weekStart); i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d));
    return cells;
  }, [viewMonth, weekStart]);

  const todayKey = toDateKey(now);
  const eventDates = useMemo(() => new Set(events.filter((e) => !e.done).map((e) => e.dateKey)), [events]);
  const selectedEvents = useMemo(
    () => events.filter((e) => e.dateKey === selectedKey).sort((a, b) => a.time.localeCompare(b.time)),
    [events, selectedKey]
  );

  // A reminder for a time that is over would never pop up: say so instead of saving it.
  const due = dueAt({ dateKey: selectedKey, time: draftTime });
  const passed = due !== null && due <= now.getTime();
  const canAdd = draftTitle.trim().length > 0 && due !== null && !passed;
  const addEvent = () => {
    if (!canAdd) return;
    const createdAt = Date.now();
    setEvents((prev) => [
      ...prev,
      { id: `ev-${createdAt}`, dateKey: selectedKey, time: draftTime, title: draftTitle.trim(), done: false, createdAt },
    ]);
    setDraftTitle("");
  };

  const exportIcs = () => {
    const blob = new Blob([buildIcs(events, new Date())], { type: "text/calendar" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "lens-calendar.ics";
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const nowMs = now.getTime();
  const running = focusRunning(timer, nowMs);
  const left = focusLeft(timer, nowMs);
  const timerMM = String(Math.floor(left / 60)).padStart(2, "0");
  const timerSS = String(left % 60).padStart(2, "0");

  return (
    <div className="qs-pane" style={{ ["--qs-slide-from" as string]: "10px" }}>
      {/* Analog clock + live readout. Not a card: the close button sits in the space on its right. */}
      <div className="cal-head">
      <svg width="60" height="60" aria-hidden="true" viewBox="0 0 100 100" style={{ flexShrink: 0 }}>
        <defs>
          <radialGradient id="lensClockFace" cx="50%" cy="35%" r="65%">
            <stop offset="0%" stopColor="var(--lens-clock-face-a, #23242b)" />
            <stop offset="100%" stopColor="var(--lens-clock-face-b, #0b0b0e)" />
          </radialGradient>
        </defs>
        <circle
          cx="50"
          cy="50"
          r="46"
          fill="url(#lensClockFace)"
          stroke="rgb(var(--lens-ink) / 0.18)"
          strokeWidth="1.8"
        />
        {Array.from({ length: 12 }).map((_, i) => {
          const ang = (i * 30 * Math.PI) / 180;
          const inner = i % 3 === 0 ? 36 : 39;
          return (
            <line
              key={i}
              x1={50 + Math.sin(ang) * inner}
              y1={50 - Math.cos(ang) * inner}
              x2={50 + Math.sin(ang) * 43}
              y2={50 - Math.cos(ang) * 43}
              stroke={i % 3 === 0 ? "var(--lens-fg)" : "rgb(var(--lens-ink) / 0.35)"}
              strokeWidth={i % 3 === 0 ? 2.2 : 1.2}
              strokeLinecap="round"
            />
          );
        })}
        {/* Hour Hand */}
        <line
          x1="50"
          y1="50"
          x2="50"
          y2="25"
          stroke="var(--lens-fg)"
          strokeWidth="3.2"
          strokeLinecap="round"
          transform={`rotate(${hourAngle} 50 50)`}
        />
        {/* Minute Hand */}
        <line
          x1="50"
          y1="50"
          x2="50"
          y2="16"
          stroke="var(--lens-fg-2, #e4e4e7)"
          strokeWidth="2.2"
          strokeLinecap="round"
          transform={`rotate(${minAngle} 50 50)`}
        />
        {/* Sweeping Second Hand */}
        <line
          x1="50"
          y1="57"
          x2="50"
          y2="14"
          stroke="#FB7185"
          strokeWidth="1.2"
          strokeLinecap="round"
          transform={`rotate(${secAngle} 50 50)`}
        />
        <circle cx="50" cy="50" r="3.2" fill="var(--lens-fg)" />
        <circle cx="50" cy="50" r="1.4" fill="#FB7185" />
      </svg>
        <div className="cal-head-text">
          <div className="cal-head-time">
            {now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
          </div>
          <div className="cal-head-date">
            {now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}
          </div>
          <div className="cal-head-zone">{Intl.DateTimeFormat().resolvedOptions().timeZone}</div>
        </div>
      </div>

      {/* Month calendar */}
      <div className="qs-card" style={{ gap: 6 }}>
        <div className="qs-row">
          <span style={{ fontSize: 12.5, fontWeight: 700, color: "var(--lens-fg)" }}>
            {viewMonth.toLocaleDateString([], { month: "long", year: "numeric" })}
          </span>
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <button
              type="button"
              className="qs-seg-btn"
              style={{ flex: "none", padding: "3px 8px", fontSize: 10.5, whiteSpace: "nowrap" }}
              aria-label={`Week starts on ${DAY_NAMES[weekStart]}${weekPref === "auto" ? " (from your region)" : ""}. Click to change.`}
              onClick={cycleWeekStart}
            >
              {weekPref === "auto" ? "Auto · " : ""}
              {DAY_NAMES[weekStart].slice(0, 3)}
            </button>
            <button
              type="button"
              className="qs-seg-btn"
              style={{ flex: "none", padding: "3px 8px", fontSize: 10.5 }}
              onClick={() => {
                const t = new Date();
                setViewMonth(new Date(t.getFullYear(), t.getMonth(), 1));
                setSelectedKey(toDateKey(t));
              }}
            >
              Today
            </button>
            <button
              aria-label="Previous month"
              type="button"
              className="cal-icon-btn"
              onClick={() => setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1))}
            >
              <ChevronLeft size={14} />
            </button>
            <button
              aria-label="Next month"
              type="button"
              className="cal-icon-btn"
              onClick={() => setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1))}
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>

        <div className="cal-grid">
          {weekdayLabels(weekStart).map((d) => (
            <div key={d} className="cal-weekday">
              {d}
            </div>
          ))}
          {calendarCells.map((cell, idx) => {
            if (!cell) return <div key={`e-${idx}`} />;
            const key = toDateKey(cell);
            const isToday = key === todayKey;
            const isSel = key === selectedKey;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={isSel}
                aria-label={cell.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}
                className={`cal-day${isToday ? " is-today" : ""}${isSel ? " is-selected" : ""}`}
                onClick={() => setSelectedKey(key)}
              >
                {cell.getDate()}
                {eventDates.has(key) && <span className="cal-day-dot" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Agenda and reminders for the chosen day */}
      <div className="qs-card" style={{ gap: 8 }}>
        <div className="qs-row">
          <span className="qs-row-title">Agenda · {dayLabel(selectedKey, todayKey)}</span>
          <button
            type="button"
            className="cal-link-btn"
            onClick={exportIcs}
            disabled={events.length === 0}
            aria-label="Export .ics: save every reminder as a calendar file for Outlook or Google Calendar"
            style={events.length === 0 ? { opacity: 0.5, cursor: "default" } : undefined}
          >
            <Download size={12} />
            <span>Export .ics</span>
          </button>
        </div>

        <div style={{ display: "flex", gap: 6 }}>
          <input
            type="time"
            aria-label="Reminder time"
            className="cal-field cal-time"
            value={draftTime}
            onChange={(e) => setDraftTime(e.target.value)}
          />
          <input
            className="cal-field"
            aria-label="Reminder"
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") addEvent();
            }}
            placeholder="Add a reminder or event"
            style={{ flex: 1, minWidth: 0 }}
          />
          <button aria-label="Add reminder" type="button" className="cal-add" onClick={addEvent} disabled={!canAdd}>
            <Plus size={14} strokeWidth={2.6} />
          </button>
        </div>
        {passed && draftTitle.trim() && (
          <div className="cal-empty" role="status">
            {clockLabel(draftTime)} on this day has passed. Pick a later time.
          </div>
        )}

        {selectedEvents.length === 0 ? (
          <div className="cal-empty">Nothing planned for this day.</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
            {selectedEvents.map((ev) => (
              <div key={ev.id} className={`cal-ev${ev.done ? " is-done" : ""}`}>
                <button
                  type="button"
                  role="checkbox"
                  className="cal-ev-check"
                  aria-checked={!!ev.done}
                  aria-label={`Done: ${ev.title}`}
                  onClick={() => setEvents((prev) => prev.map((x) => (x.id === ev.id ? { ...x, done: !x.done } : x)))}
                >
                  {ev.done && <Check size={11} strokeWidth={3} />}
                </button>
                <span className="cal-ev-time">{clockLabel(ev.time)}</span>
                <span className="cal-ev-title">
                  {ev.title}
                </span>
                <button
                  aria-label={`Delete ${ev.title}`}
                  type="button"
                  className="cal-ev-delete"
                  onClick={() => setEvents((prev) => prev.filter((x) => x.id !== ev.id))}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Focus timer, world clocks, Do Not Disturb */}
      <div className="qs-card" style={{ gap: 8 }}>
        <div className="qs-row">
          <div>
            <div className="qs-row-title">Focus timer</div>
            <div className="cal-timer" role="timer" aria-live="off">
              {timerMM}:{timerSS}
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
            {FOCUS_PRESETS.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={timer.presetMin === m}
                className={`qs-seg-btn ${timer.presetMin === m ? "active" : ""}`}
                style={{ flex: "none", padding: "4px 7px", fontSize: 10.5 }}
                onClick={() => setTimer(focusPreset(m))}
              >
                {m}m
              </button>
            ))}
            <button
              aria-label={running ? "Pause timer" : "Start timer"}
              type="button"
              className="cal-timer-btn is-primary"
              onClick={() => setTimer(running ? focusPause(timer, Date.now()) : focusStart(timer, Date.now()))}
            >
              {running ? <Pause size={13} /> : <Play size={13} />}
            </button>
            <button
              aria-label="Reset timer"
              type="button"
              className="cal-timer-btn is-quiet"
              onClick={() => setTimer(focusPreset(timer.presetMin))}
            >
              <RotateCcw size={12} />
            </button>
          </div>
        </div>

        <div style={{ height: 1, background: "var(--lens-border)" }} />

        <div className="cal-zones">
          {WORLD_CLOCKS.map((wc) => (
            <div key={wc.city} className="cal-zone">
              <div className="cal-zone-city">
                <Globe size={9} />
                {wc.city}
              </div>
              <div className="cal-zone-time">
                {now.toLocaleTimeString([], { timeZone: wc.tz, hour: "2-digit", minute: "2-digit", hour12: false })}
              </div>
            </div>
          ))}
        </div>

        <div style={{ display: "flex", gap: 6 }}>
          <button
            type="button"
            aria-pressed={dnd}
            className={`qs-seg-btn ${dnd ? "active" : ""}`}
            style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "6px 8px" }}
            onClick={toggleDnd}
          >
            {dnd ? <BellOff size={13} /> : <Bell size={13} className="cal-bell-on" />}
            <span>{dnd ? "Do Not Disturb on" : "Do Not Disturb off"}</span>
          </button>
          <button
            type="button"
            className="qs-seg-btn"
            style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "6px 8px" }}
            onClick={() =>
              invoke("push_notification_cmd", {
                title: "Notifications work",
                body: "Reminders and the Focus timer pop up like this.",
                appName: "Lens",
                category: "calendar",
              }).catch(oops("show a test notification"))
            }
          >
            <Bell size={13} />
            <span>Test pop-up</span>
          </button>
        </div>
      </div>
    </div>
  );
};
