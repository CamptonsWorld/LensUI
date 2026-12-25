// The settings pane of each Lens Studio part, in Simple and in Advanced (DESIGN §4.3, P8).
import { BUDDY_ON } from "../../features";
import React, { useMemo, useState } from "react";
import { FolderOpen, ImagePlus, Sparkles, Trash2, Wand2 } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { DockStylePreview } from "../../dock/DockStylePreview";
import { DockFinishPreview } from "../../dock/DockFinishPreview";
import { dockFinishInfo } from "../../dock/finishes";
import { dockStyleInfo, type DockStyleId } from "../../dock/styles";
import { THEME_PACKS, packById, packSwatch } from "../../themes/packs";
import { toast } from "../../ui/Toast";
import { LOOK_SETTINGS, lookSetting, type LookSetting, type PartId } from "./catalogue";
import { CHAT_CONTROLS, CHAT_GROUPS, CHAT_THEME_LIST, type ChatControl } from "./chatLook";
import { ChatControlView, ColourField, KeyChoices, RangeField, Row, SettingControl } from "./controls";
import { packChanges, packDockOffer, valueWords, type Values } from "./model";
import { vars } from "./vars";
import { ACCENT_SWATCHES, SIMPLE, SIMPLE_DOCK_FINISHES, SIMPLE_DOCK_STYLES, type SimpleControl } from "./parts";
import { deleteDesk, type DeskInfo } from "./desks";
import type { Mode } from "./StudioEditor";

/** The Buddy part's pane, fetched only in a build with the Buddy in it (src/features.ts). */
const BuddyPane = BUDDY_ON ? React.lazy(() => import("./BuddyPane")) : null;

export interface PaneProps {
  part: PartId;
  mode: Mode;
  values: Values;
  base: Values;
  set: (path: string, value: unknown) => void;
  change: (changes: Record<string, unknown>) => void;
  reset: (path: string) => void;
  deskName: string;
  desks: DeskInfo[];
  onSaveDesk: (name: string) => void;
  onOpenDesk: (name: string) => void;
  onDesksChanged: () => void;
  onOpenTool?: (tool: "backdrop" | "wallpapers") => void;
  onShowAdvanced: () => void;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function PartPane(props: PaneProps) {
  const { part, mode } = props;
  return (
    <div className="lse-pane-body" data-part={part}>
      {part === "looks" ? <LooksPane {...props} /> : null}
      {part === "share" ? <SharePane {...props} /> : null}
      {part === "chat" ? <ChatPane {...props} /> : null}
      {part === "buddy" && BuddyPane ? (
        <React.Suspense fallback={null}>
          <BuddyPane />
        </React.Suspense>
      ) : null}
      {part === "desktop" ? <DesktopTools onOpenTool={props.onOpenTool} /> : null}
      {part !== "share" && part !== "chat" && part !== "buddy" ? mode === "simple" ? <SimpleList {...props} /> : <AdvancedList {...props} /> : null}
      {mode === "simple" && part !== "share" && part !== "buddy" ? (
        <button type="button" className="lse-more" onClick={props.onShowAdvanced}>
          Every setting for {part === "looks" ? "looks" : "this part"} is in Advanced
        </button>
      ) : null}
    </div>
  );
}

/* ---------- Simple ---------- */

function SimpleList({ part, values, base, set, reset }: PaneProps) {
  const list = SIMPLE[part] ?? [];
  return (
    <div className="lse-simple">
      {list.map((c) => (
        <section key={c.path} className={`lse-field${same(values[c.path], base[c.path]) ? "" : " is-changed"}`} data-path={c.path}>
          <div className="lse-field-head">
            <span className="lse-label">{c.title}</span>
            {!same(values[c.path], base[c.path]) ? (
              <button type="button" className="lse-reset-text" onClick={() => reset(c.path)}>
                Put back
              </button>
            ) : null}
          </div>
          <SimpleControlView c={c} value={values[c.path]} onSet={(v) => set(c.path, v)} />
        </section>
      ))}
    </div>
  );
}

function SimpleControlView({ c, value, onSet }: { c: SimpleControl; value: unknown; onSet: (v: unknown) => void }) {
  const s = lookSetting(c.path);
  switch (c.kind) {
    case "chips":
      return <KeyChoices label={c.title} value={value} options={c.options ?? []} onPick={onSet} columns={Math.min(4, c.options?.length ?? 1)} />;
    case "toggle":
      return (
        <KeyChoices
          label={c.title}
          value={value === true}
          options={[
            { value: true, label: "On" },
            { value: false, label: "Off" },
          ]}
          onPick={onSet}
          columns={2}
        />
      );
    case "slider": {
      const min = s?.schema.minimum ?? 0;
      const max = s?.schema.maximum ?? 100;
      const step = s?.schema.type === "integer" ? 1 : 0.01;
      return <RangeField label={c.title} value={Number(value ?? min)} min={min} max={max} step={step} unit={c.unit} onSet={onSet} />;
    }
    case "swatches":
      return (
        <div className="lse-swatches">
          {ACCENT_SWATCHES.map((w) => (
            <button
              key={w.hex}
              type="button"
              className="lse-swatch"
              aria-label={w.name}
              aria-pressed={String(value).toUpperCase() === w.hex}
              style={vars({ "--sw": w.hex })}
              onClick={() => onSet(w.hex)}
            />
          ))}
          <ColourField label="Any colour" value={value} onSet={onSet} />
        </div>
      );
    case "shapes":
      return (
        <KeyChoices
          label={c.title}
          value={value}
          columns={3}
          options={SIMPLE_DOCK_STYLES.map((id) => ({ value: id, label: dockStyleInfo(id).label, art: <DockStylePreview style={id as DockStyleId} selected={value === id} className="lse-art" /> }))}
          onPick={onSet}
        />
      );
    case "finishes":
      return (
        <KeyChoices
          label={c.title}
          value={value}
          columns={4}
          options={SIMPLE_DOCK_FINISHES.map((id) => ({ value: id, label: dockFinishInfo(id).label, art: <DockFinishPreview finish={id} size={14} className="lse-art" /> }))}
          onPick={onSet}
        />
      );
  }
}

/* ---------- Advanced ---------- */

function matches(s: { label: string; path: string; description?: string }, q: string) {
  const w = q.toLowerCase();
  return s.label.toLowerCase().includes(w) || s.path.toLowerCase().includes(w) || (s.description ?? "").toLowerCase().includes(w);
}

function AdvancedList({ part, values, base, set, reset }: PaneProps) {
  const [q, setQ] = useState("");
  const [names, setNames] = useState(false);
  const [onlyChanged, setOnlyChanged] = useState(false);
  const [more, setMore] = useState(false);
  const pool = q.trim() ? LOOK_SETTINGS.filter((s) => matches(s, q.trim())) : LOOK_SETTINGS.filter((s) => s.part === part);
  const filtered = pool.filter((s) => !onlyChanged || !same(values[s.path], base[s.path]));
  const main = filtered.filter((s) => !s.hidden);
  const rest = filtered.filter((s) => s.hidden);
  const chatHits = q.trim() ? CHAT_CONTROLS.filter((c) => matches({ label: c.title, path: `chat.${c.key}` }, q.trim())) : [];
  const row = (s: LookSetting) => (
    <Row key={s.path} title={s.label} path={s.path} showPath={names} changed={!same(values[s.path], base[s.path])} wide={wideControl(s)} onReset={() => reset(s.path)}>
      {s.schema.type === "object" || s.schema.type === "array" ? (
        <span className="lse-note">Set in its own editor in Settings</span>
      ) : (
        <SettingControl s={s} value={values[s.path]} onSet={(v) => set(s.path, v)} />
      )}
      {s.careful ? <span className="lse-note">Custom code for Lens surfaces. Lens asks before it uses it.</span> : null}
    </Row>
  );
  return (
    <div className="lse-adv">
      <input className="lens-pill-input is-small lse-find" aria-label="Find a setting" placeholder="Find any look setting" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="lse-filters">
        <button type="button" className="lens-raised is-small" aria-pressed={names} onClick={() => setNames(!names)}>
          Show setting names
        </button>
        <button type="button" className="lens-raised is-small" aria-pressed={onlyChanged} onClick={() => setOnlyChanged(!onlyChanged)}>
          Only changed
        </button>
      </div>
      <div className="lse-rows">
        {main.map(row)}
        {chatHits.map((c) => (
          <ChatRow key={c.key} c={c} values={values} base={base} set={set} reset={reset} names={names} />
        ))}
        {!main.length && !chatHits.length && !rest.length ? <p className="lse-note">{q ? "No look setting matches that." : "Nothing changed here yet."}</p> : null}
      </div>
      {rest.length ? (
        <>
          <button type="button" className="lse-more" aria-expanded={more} onClick={() => setMore(!more)}>
            {more ? "Fewer settings" : `${rest.length} more settings`}
          </button>
          {more ? <div className="lse-rows">{rest.map(row)}</div> : null}
        </>
      ) : null}
    </div>
  );
}

const wideControl = (s: LookSetting) => !!s.schema.enum && s.schema.enum.length <= 4;

function ChatRow({ c, values, base, set, reset, names }: { c: ChatControl; values: Values; base: Values; set: PaneProps["set"]; reset: PaneProps["reset"]; names: boolean }) {
  const path = `chat.${c.key}`;
  return (
    <Row title={c.title} path={path} showPath={names} changed={!same(values[path], base[path])} onReset={() => reset(path)}>
      <ChatControlView c={c} value={values[path]} onSet={(v) => set(path, v)} />
    </Row>
  );
}

/* ---------- Looks ---------- */

function LooksPane({ values, change, set }: PaneProps) {
  const current = String(values["theme.preset"] ?? "obsidian");
  const packs = useMemo(() => [...THEME_PACKS.filter((p) => p.recommended), ...THEME_PACKS.filter((p) => !p.recommended)], []);
  const offer = packDockOffer(current);
  const offerNeeded = offer && Object.entries(offer).some(([k, v]) => values[k] !== v);
  const pack = packById(current);
  return (
    <div className="lse-looks">
      <div className="lse-packs">
        {packs.map((p) => (
          <button key={p.id} type="button" className="lse-pack" aria-pressed={p.id === current} data-weight="medium" onClick={() => change(packChanges(p.id, values))} data-tip={p.description}>
            <span className="lse-pack-swatch" style={vars({ "--sw": packSwatch(p) })} />
            <span className="lse-pack-name">{p.label}</span>
            <span className="lse-pack-sub">{p.tier === "Light" || p.scheme === "light" ? "Light" : p.tier}</span>
          </button>
        ))}
      </div>
      {offerNeeded && pack ? (
        <div className="lse-offer">
          <span>
            {pack.label} was drawn with {offer!["dock.style"] ? `a ${valueWords("dock.style", offer!["dock.style"]).toLowerCase()} Dock` : "its own Dock"}
            {offer!["dock.finish"] ? ` in ${dockFinishInfo(String(offer!["dock.finish"])).label}` : ""}.
          </span>
          <button type="button" className="lens-raised is-small is-primary" onClick={() => change(offer!)}>
            Use it
          </button>
        </div>
      ) : null}
      <button type="button" className="lens-raised is-small lse-follow" onClick={() => set("theme.accentMode", values["theme.accentMode"] === "windows" ? "custom" : "windows")}>
        <Wand2 size={13} strokeWidth={2.4} aria-hidden /> {values["theme.accentMode"] === "windows" ? "Use the look's own accent" : "Follow my Windows accent"}
      </button>
    </div>
  );
}

/* ---------- Desktop ---------- */

function DesktopTools({ onOpenTool }: { onOpenTool?: PaneProps["onOpenTool"] }) {
  if (!onOpenTool) return null;
  return (
    <div className="lse-tools">
      <button type="button" className="lens-raised is-small" onClick={() => onOpenTool("wallpapers")}>
        <ImagePlus size={14} strokeWidth={2.4} aria-hidden /> Choose a picture
      </button>
      <button type="button" className="lens-raised is-small" onClick={() => onOpenTool("backdrop")}>
        <Sparkles size={14} strokeWidth={2.4} aria-hidden /> Make a moving backdrop
      </button>
    </div>
  );
}

/* ---------- Lens Chat ---------- */

function ChatPane({ mode, values, base, set, change, reset }: PaneProps) {
  const theme = String(values["chat.theme"] ?? "obsidian");
  const simple = CHAT_CONTROLS.filter((c) => c.level === "simple");
  const pickTheme = (id: string) => {
    const t = CHAT_THEME_LIST.find((x) => x.id === id);
    const start: Record<string, unknown> = { "chat.theme": id };
    for (const [k, v] of Object.entries(t?.start ?? {})) start[`chat.${k}`] = v;
    change(start);
  };
  return (
    <div className="lse-chat">
      <div className="lse-field-head">
        <span className="lse-label">Chat theme</span>
        <button type="button" className="lens-raised is-small" aria-pressed={values["chat.follow"] === true} onClick={() => set("chat.follow", values["chat.follow"] !== true)}>
          Wear my desktop theme
        </button>
      </div>
      <div className="lse-chat-themes">
        {CHAT_THEME_LIST.map((t) => (
          <button key={t.id} type="button" className="lse-chat-theme" aria-pressed={t.id === theme} data-tip={t.blurb} onClick={() => pickTheme(t.id)}>
            <span className="lse-chat-sample" style={vars({ "--bg": t.bg, "--theirs": t.surface, "--mine": t.mine })}>
              <span />
              <span />
            </span>
            <span className="lse-chat-name">{t.label}</span>
          </button>
        ))}
      </div>
      {mode === "simple" ? (
        <div className="lse-rows">
          {simple.map((c) => (
            <ChatRow key={c.key} c={c} values={values} base={base} set={set} reset={reset} names={false} />
          ))}
        </div>
      ) : (
        CHAT_GROUPS.map((g) => {
          const list = CHAT_CONTROLS.filter((c) => c.group === g);
          if (!list.length) return null;
          return (
            <section key={g} className="lse-group">
              <span className="lse-label">{g}</span>
              <div className="lse-rows">
                {list.map((c) => (
                  <ChatRow key={c.key} c={c} values={values} base={base} set={set} reset={reset} names={false} />
                ))}
              </div>
            </section>
          );
        })
      )}
      <p className="lse-note">Looks for one chat only are made in Lens Chat's own theme maker.</p>
    </div>
  );
}

/* ---------- Save & share ---------- */

function SharePane({ deskName, desks, onSaveDesk, onOpenDesk, onDesksChanged }: PaneProps) {
  const [name, setName] = useState(deskName === "My desk" ? "" : deskName);
  return (
    <div className="lse-share">
      <form
        className="lse-savebox"
        onSubmit={(e) => {
          e.preventDefault();
          onSaveDesk(name);
        }}
      >
        <span className="lse-label">Save this desk</span>
        <div className="lse-save-row">
          <input className="lens-pill-input is-small" aria-label="Desk name" placeholder="Name it, like Night coding" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
          <button type="submit" className="lens-raised is-small is-primary">
            Save
          </button>
        </div>
        <p className="lse-note">A desk keeps every look setting and your Lens Chat look. It's a small file with settings only, never programs, so it's safe to send.</p>
      </form>
      <span className="lse-label">Your desks</span>
      <div className="lse-rows">
        {desks.length ? (
          desks.map((d) => (
            <div key={d.name} className="lse-deskrow">
              <span className="lse-desk-swatch" style={vars({ "--sw": d.accent ?? "#60A5FA" })} />
              <span className="lse-deskrow-name">{d.name}</span>
              <span className="lse-head-gap" />
              <button type="button" className="lens-raised is-small" onClick={() => onOpenDesk(d.name)}>
                Open
              </button>
              <button
                type="button"
                className="lens-raised is-small is-icon is-quiet"
                aria-label={`Delete ${d.name}`}
                onClick={() =>
                  deleteDesk(d.name)
                    .then(() => {
                      toast(`Deleted "${d.name}".`);
                      onDesksChanged();
                    })
                    .catch((e) => toast.error(String(e)))
                }
              >
                <Trash2 size={13} strokeWidth={2.4} aria-hidden />
              </button>
            </div>
          ))
        ) : (
          <p className="lse-note">No desks yet. Save this one to come back to it.</p>
        )}
      </div>
      <button type="button" className="lens-raised is-small" onClick={() => invoke("open_themes_folder_cmd").catch((e) => toast.error(String(e)))}>
        <FolderOpen size={14} strokeWidth={2.4} aria-hidden /> Show desk files
      </button>
      <p className="lse-note">To share a desk, send its file. Opening one shows it as a draft first; nothing changes until Apply.</p>
    </div>
  );
}
