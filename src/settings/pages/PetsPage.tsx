// Lens › Pets (docs/plans/pets.md, wave 3): the desktop pet, how lively it is, the Pet studio, and the shelf of
// every pet you have. Simple first (P8): the pet, its switch and its level up top; where it may walk and its size
// under More options. Nothing replaces your pet until Adopt, and every change has an Undo next to it (P7).

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { Download, Maximize2, Pencil, Trash2, Upload } from "lucide-react";
import { Row, Section, Segmented, Slider, Toggle } from "../ui/primitives";
import { Button } from "../../ui";
import { MoreOptions } from "../simple/MoreOptions";
import { effectiveMode } from "../simple/mode";
import type { PageProps } from "./common";
import { BEHAVIOUR_LABEL, PET_BEHAVIOURS, type PetApps, type PetEnv, type PetLevel, type PetSettings, type PetSpec } from "../../pets/types";
import { STARTER_PETS, starterById } from "../../pets/art/starters";
import { AGENTS_EVENT, agentsFromEvent, agentsLine, type AgentStatus } from "../../pets/life/agentLink";
import { calmLine, effectiveLevel } from "../../pets/life/visibility";
import { PetCanvas } from "../../pets/studio/PetCanvas";
import { PetStudio } from "../../pets/studio/PetStudio";
import { askPetAi } from "../../pets/studio/askAi";
import {
  aiConfigured,
  bonesKey,
  exportFileName,
  exportPet,
  idForShelf,
  importCodex,
  importPetText,
  LAYER_COPY,
  NOTIFY_COPY,
  NOTIFY_OPTIONS,
  REACH_CARDS,
  LEVEL_COPY,
  LEVEL_OPTIONS,
  parseSoul,
  petSettingsOf,
  planAdopt,
  planImport,
  previewMaker,
  readPets,
  shouldAskSoul,
  soulPrompt,
} from "../../pets/studio/studio";
import { LIMITS } from "../../pets/art/validate";
import { oops, quiet } from "../../ui/oops";
import "./petsPage.css";

interface Notice {
  text: string;
  undo?: () => void;
}

const NoticeLine: React.FC<{ notice: Notice | null; onUndo: () => void }> = ({ notice, onUndo }) =>
  notice ? (
    <div className="pets-notice" role="status">
      <span>{notice.text}</span>
      {notice.undo && (
        <Button size="sm" variant="ghost" onClick={onUndo}>
          Undo
        </Button>
      )}
    </div>
  ) : null;

/** What each layer does (docs/plans/pets.md §11.2). */

const FPS_CAPS: { id: string; label: string }[] = [
  { id: "0", label: "By level" },
  { id: "8", label: "8" },
  { id: "15", label: "15" },
  { id: "30", label: "30" },
];

/** Lens apps the pet can join in with: setting key, chip label, what it does (docs/plans/pets.md §15). */
const APP_ROWS: [Exclude<keyof PetApps, "enabled">, string, string][] = [
  ["music", "Music", "Hops onto the Lens Music player and bobs while a song plays; sits when it is paused."],
  ["timer", "Timers", "Sits up for the last minute of a timer and is pleased when it ends."],
  ["browser", "Browser", "Is pleased when a download finishes."],
  ["voice", "Voice", "Looks up while Lens is listening."],
];

function feelSummary(s: PetSettings): string {
  const off = s.off.length;
  return `${s.throwStrength === 0 ? "No throw" : "Throw on"}${off ? `, ${off} thing${off === 1 ? "" : "s"} switched off` : ""}`;
}

const ZOOMS: { id: string; label: string }[] = [
  { id: "0", label: "Automatic" },
  { id: "1", label: "1×" },
  { id: "2", label: "2×" },
  { id: "3", label: "3×" },
  { id: "4", label: "4×" },
];

function readFile(file: File, as: "text" | "url"): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result ?? ""));
    r.onerror = () => reject(r.error ?? new Error("Couldn't read that file."));
    if (as === "text") r.readAsText(file);
    else r.readAsDataURL(file);
  });
}

/** Any image as a data:image/png URL, scaled by `scale` (a WebP sheet becomes PNG; a big one is halved to fit). */
function toPng(dataUrl: string, scale = 1): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.naturalWidth * scale));
      c.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = c.getContext("2d");
      if (!ctx) return reject(new Error("Couldn't read that image."));
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL("image/png"));
    };
    img.onerror = () => reject(new Error("Couldn't read that image."));
    img.src = dataUrl;
  });
}

/** Lens › Pets. */
export const PetsPage: React.FC<PageProps> = ({ section, config, updateConfig }) => {
  const settings = petSettingsOf(config.pet as Partial<PetSettings> | undefined);
  const cfgRef = useRef(config);
  cfgRef.current = config;
  const save = useCallback(
    (next: PetSettings) => updateConfig({ ...cfgRef.current, pet: next as unknown as NonNullable<typeof config.pet> }),
    [updateConfig],
  );
  const patch = (p: Partial<PetSettings>) => save({ ...petSettingsOf(cfgRef.current.pet as Partial<PetSettings> | undefined), ...p });

  const [shelf, setShelf] = useState<PetSpec[]>([]);
  const [previews, setPreviews] = useState<{ spec: PetSpec; maker: string }[]>([]);
  const [env, setEnv] = useState<PetEnv | null>(null);
  const [draft, setDraft] = useState<PetSpec>(() => ({ ...STARTER_PETS[0] }));
  const [adopting, setAdopting] = useState(false);
  const [agents, setAgents] = useState<AgentStatus[]>([]);
  useEffect(() => {
    const un = listen<unknown>(AGENTS_EVENT, (e) => setAgents(agentsFromEvent(e.payload))).catch(() => () => {});
    return () => void un.then((f) => f());
  }, []);
  const [appHint, setAppHint] = useState<keyof PetApps | null>(null);
  const [studioNotice, setStudioNotice] = useState<Notice | null>(null);
  const [shelfNotice, setShelfNotice] = useState<Notice | null>(null);
  const [moreOpen, setMoreOpen] = useState(section === "where");
  const aiOn = aiConfigured(config.ai as { enabled?: boolean; provider?: string } | undefined);

  const loadShelf = useCallback(
    () =>
      invoke<unknown[]>("pet_list")
        .then((rows) => setShelf(readPets(rows ?? []).map((r) => r.spec)))
        .catch(quiet),
    [],
  );
  const loadPreviews = useCallback(
    () =>
      invoke<unknown[]>("pet_previews")
        .then((rows) => setPreviews(readPets(rows ?? []).map((r) => ({ spec: r.spec, maker: previewMaker(r.raw) }))))
        .catch(quiet),
    [],
  );

  useEffect(() => {
    void loadShelf();
    void loadPreviews();
    invoke<PetEnv>("pet_env").then(setEnv).catch(quiet);
    const uns = [listen<PetEnv>("pet://env", (e) => setEnv(e.payload)), listen("pet://preview", () => void loadPreviews())];
    return () => uns.forEach((u) => u.then((f) => f()).catch(quiet));
  }, [loadShelf, loadPreviews]);

  useEffect(() => {
    if (section === "where") setMoreOpen(true);
  }, [section]);

  const active = useMemo(() => (settings.active ? (shelf.find((p) => p.id === settings.active) ?? starterById(settings.active) ?? null) : null), [settings.active, shelf]);
  // The studio starts on your pet, so Tweak changes the one you have; a pick or a roll replaces it there.
  const drafted = useRef(false);
  useEffect(() => {
    if (!drafted.current && active) {
      drafted.current = true;
      setDraft({ ...active });
    }
  }, [active]);
  const showing = settings.enabled && settings.level !== "off";
  const vis = env && showing ? effectiveLevel(settings.level, env, { pauseOnBattery: settings.pauseOnBattery, magicWaiting: false }) : null;
  const calm = vis && vis.reasons.length ? calmLine(vis.reasons) : null;

  // ---- adopt (heavy press) with Undo, and the soul
  const adopt = async (spec: PetSpec, nameEdited: boolean) => {
    if (adopting) return;
    setAdopting(true);
    try {
      const toSave = { ...spec, id: idForShelf(spec, shelf) };
      const id = await invoke<string>("pet_save", { json: toSave });
      const step = planAdopt(petSettingsOf(cfgRef.current.pet as Partial<PetSettings> | undefined), id || toSave.id);
      save(step.next);
      await loadShelf();
      setStudioNotice({ text: `${toSave.name} is your pet now.`, undo: () => save(step.undo) });
      if (shouldAskSoul(aiOn, nameEdited)) {
        // The soul: a name and one line, written once by the person's AI. Offline (or on any failure) it keeps its name.
        askPetAi(soulPrompt(toSave), { timeoutMs: 30000 })
          .then(async (reply) => {
            const soul = parseSoul(reply);
            if (!soul) return;
            const named: PetSpec = { ...toSave, id: id || toSave.id, name: soul.name, ...(soul.about ? { about: soul.about } : {}) };
            await invoke("pet_save", { json: named });
            await loadShelf();
            setStudioNotice({ text: `${named.name} is your pet now.`, undo: () => save(step.undo) });
          })
          .catch(quiet);
      }
    } catch (e) {
      setStudioNotice({ text: `Couldn't adopt ${spec.name}. ${String(e)}` });
    } finally {
      setAdopting(false);
    }
  };

  const keep = async (spec: PetSpec) => {
    try {
      const toSave = { ...spec, id: idForShelf(spec, shelf) };
      const id = await invoke<string>("pet_save", { json: toSave });
      await loadShelf();
      setStudioNotice({
        text: `Kept ${toSave.name} in Your pets.`,
        undo: () => void invoke("pet_remove", { id: id || toSave.id }).then(loadShelf).catch(quiet),
      });
    } catch (e) {
      setStudioNotice({ text: `Couldn't keep ${spec.name}. ${String(e)}` });
    }
  };

  // The main switch: with no pet yet, turning it on adopts the pet in the studio.
  const turn = (on: boolean) => {
    if (on && !settings.active) return void adopt(draft, false);
    patch({ enabled: on, level: on && settings.level === "off" ? "passive" : settings.level });
  };

  return (
    <>
      <Section id="pet" title="Your pet" summary={active ? (showing ? `${active.name} · ${LEVEL_OPTIONS.find((l) => l.id === settings.level)?.label}` : `${active.name} · put away`) : "No pet yet"} forceOpen={section === "pet"}>
        <div className="pets-hero" data-guide-id="pets.pet">
          <div className="pets-hero-stage">
            <PetCanvas spec={active ?? draft} pose={showing ? "idle" : "sleep"} box={88} className={active ? "" : "is-ghost"} />
          </div>
          <div className="pets-hero-text">
            <b>{active ? active.name : "No pet yet"}</b>
            <span>{active ? (active.about ?? "Your desktop pet.") : "Pick one in Make a pet below, then press Adopt."}</span>
          </div>
          <Toggle label="Desktop pet" checked={settings.enabled} onChange={turn} />
        </div>
        <Row label="Shows what Lens Magic is doing" desc="Thinks while Lens Magic works, looks up when it needs your OK, and is pleased when it's done.">
          <Toggle label="Shows what Lens Magic is doing" checked={settings.magicBody} disabled={!settings.enabled} onChange={(v) => patch({ magicBody: v })} />
        </Row>
      </Section>

      <Section id="level" title="How lively" summary={LEVEL_OPTIONS.find((l) => l.id === settings.level)?.label} forceOpen={section === "level"}>
        <div className="pets-level" data-guide-id="pets.level">
          <Segmented<PetLevel> label="How lively" value={settings.level} options={LEVEL_OPTIONS} disabled={!settings.enabled} onChange={(v) => patch({ level: v })} />
          <p className="pets-line">{LEVEL_COPY[settings.level]}</p>
          {calm && <p className="pets-line pets-calm">{calm}</p>}
        </div>
        <Row label="Where it roams" desc={(REACH_CARDS.find((c) => c.id === settings.reach) ?? REACH_CARDS[0]).line}>
          <Segmented
            label="Where it roams"
            value={settings.reach}
            options={REACH_CARDS.map((c) => ({ id: c.id, label: c.label }))}
            onChange={(v) => patch({ reach: v })}
          />
        </Row>
        <Row label="What it tells you" desc={NOTIFY_COPY[settings.notify]}>
          <Segmented label="What it tells you" value={settings.notify} options={NOTIFY_OPTIONS} onChange={(v) => patch({ notify: v })} />
        </Row>
        <Row label="Who roams" desc={settings.roamer === "orb" ? "The Lens orb rolls, hops and tucks behind the Dock instead of your pet." : "Your adopted pet. Pick the Lens orb to let Lens itself roam."}>
          <Segmented
            label="Who roams"
            value={settings.roamer}
            options={[
              { id: "pet", label: "Your pet" },
              { id: "orb", label: "Lens orb" },
            ]}
            onChange={(v) => patch({ roamer: v })}
          />
        </Row>
        <Row label="Layer" desc={LAYER_COPY[settings.layer]}>
          <Segmented
            label="Layer"
            value={settings.layer}
            options={[
              { id: "free", label: "Free" },
              { id: "front", label: "In front" },
              { id: "top", label: "Over everything" },
            ]}
            onChange={(v) => patch({ layer: v })}
          />
        </Row>
        <div className="pets-maker-row">
          <span>Try every move on a display you pick, with a map of what it can stand on.</span>
          <Button size="sm" onClick={() => void invoke("pet_lab_open", {}).catch(oops("open the Pet lab"))}>
            Open Pet lab
          </Button>
        </div>
      </Section>

      <Section id="make" title="Make a pet" summary="Starters, Roll, Describe, Tweak" forceOpen={section === "make"}>
        <div className="pets-maker-row">
          <span>Make a pet step by step, and see every pose it has.</span>
          <Button size="sm" icon={<Maximize2 size={13} aria-hidden />} onClick={() => void invoke("open_surface", { label: "petmaker" }).catch(oops("open the Pet maker"))}>
            Open Pet maker
          </Button>
        </div>
        <PetStudio
          draft={draft}
          onDraft={(s) => {
            drafted.current = true;
            setDraft(s);
            setStudioNotice(null);
          }}
          aiOn={aiOn}
          isActive={!!active && settings.enabled && draft.id === active.id && draft.name === active.name && bonesKey(draft) === bonesKey(active)}
          onAdopt={(s, named) => void adopt(s, named)}
          onKeep={(s) => void keep(s)}
          adopting={adopting}
          notice={
            <NoticeLine
              notice={studioNotice}
              onUndo={() => {
                studioNotice?.undo?.();
                setStudioNotice(null);
              }}
            />
          }
        />
      </Section>

      <Section id="shelf" title="Your pets" summary={shelf.length ? `${shelf.length} pet${shelf.length === 1 ? "" : "s"}` : "None yet"} forceOpen={section === "shelf"}>
        <Shelf
          shelf={shelf}
          activeId={settings.active}
          previews={previews}
          notice={shelfNotice}
          setNotice={setShelfNotice}
          reload={loadShelf}
          reloadPreviews={loadPreviews}
          onAdopt={(s) => void adopt(s, true)}
        />
      </Section>

      <Section
        id="apps"
        title="Lens apps"
        summary={settings.apps.enabled ? `Joins in with ${APP_ROWS.filter(([k]) => settings.apps[k]).length} of ${APP_ROWS.length}` : "Off"}
        forceOpen={section === "apps"}
      >
        <Row label="Pets join in with Lens apps" desc="Your pet hops onto the Lens Music player while a song plays, watches the last minute of a timer, and is pleased when a download finishes. It reads only what Lens already knows, like playing or paused.">
          <Toggle label="Pets join in with Lens apps" checked={settings.apps.enabled} onChange={(v) => patch({ apps: { ...settings.apps, enabled: v } })} />
        </Row>
        {settings.apps.enabled && (
          <Row label="Joins in with" desc={APP_ROWS.find(([k]) => k === appHint)?.[2] ?? "Each app has its own switch. Games, full screen and Do Not Disturb still keep it quiet."}>
            <div className="pets-walk" role="group" aria-label="Joins in with">
              {APP_ROWS.map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  data-weight="light"
                  className={`lens-chip ${settings.apps[k] ? "is-selected" : ""}`}
                  aria-pressed={settings.apps[k]}
                  onMouseEnter={() => setAppHint(k)}
                  onFocus={() => setAppHint(k)}
                  onClick={() => patch({ apps: { ...settings.apps, [k]: !settings.apps[k] } })}
                >
                  {label}
                </button>
              ))}
            </div>
          </Row>
        )}
      </Section>

      <Section id="ai" title="AI apps" summary={settings.agentPets ? "May show on your pet" : "Off"} forceOpen={section === "ai"}>
        <Row
          label="AI apps may show on your pet"
          desc={settings.agentPets ? agentsLine(agents, Date.now()) : "Apps you connected to Lens, like Claude Code, can show what they are doing through your pet: thinking, working, needs you, done. They send a state and a few plain words, nothing else."}
        >
          <Toggle label="AI apps may show on your pet" checked={settings.agentPets} onChange={(v) => patch({ agentPets: v })} />
        </Row>
      </Section>

      <MoreOptions enabled={effectiveMode(config) === "simple"} open={moreOpen} onToggle={setMoreOpen} summary="Battery, where it walks, size and displays">
        <Section id="where" title="Where it goes" summary={settings.displays === "all" ? "Every display" : "Main display"} forceOpen={section === "where"}>
          <Row label="Pause on battery" desc="On battery the pet stays at Passive or calmer.">
            <Toggle label="Pause on battery" checked={settings.pauseOnBattery} onChange={(v) => patch({ pauseOnBattery: v })} />
          </Row>
          <Row label="May walk on" desc="At Lively and Showtime. At Passive it shuffles near its spot.">
            <div className="pets-walk" role="group" aria-label="May walk on">
              {(
                [
                  ["dock", "Dock"],
                  ["topbar", "Top Bar"],
                  ["windows", "Windows"],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  data-weight="light"
                  className={`lens-chip ${settings.walkOn[k] ? "is-selected" : ""}`}
                  aria-pressed={settings.walkOn[k]}
                  onClick={() => patch({ walkOn: { ...settings.walkOn, [k]: !settings.walkOn[k] } })}
                >
                  {label}
                </button>
              ))}
            </div>
          </Row>
          <Row label="Size" desc={settings.zoom ? `Drawn ${settings.zoom}× as large on every display.` : "Crisp at each display's scale: 2× at 100 %, 3× at 150 %, 4× at 200 %."}>
            <Segmented label="Size" value={String(settings.zoom)} options={ZOOMS} onChange={(v) => patch({ zoom: Number(v) })} />
          </Row>
          <Row label="Displays" desc="At Showtime the pet may visit your other displays. At other levels it stays on the main display.">
            <Segmented
              label="Displays"
              value={settings.displays}
              options={[
                { id: "home", label: "Main display" },
                { id: "all", label: "All displays at Showtime" },
              ]}
              onChange={(v) => patch({ displays: v })}
            />
          </Row>
        </Section>

        <Section id="feel" title="How it feels" summary={feelSummary(settings)} forceOpen={section === "feel"}>
          <Row label="Throw" desc={settings.throwStrength === 0 ? "Let go and it drops straight down." : "Let go while your hand is moving and it flies, bounces off the side of the screen and lands."}>
            <Slider label="Throw" value={settings.throwStrength} min={0} max={200} step={10} onCommit={(v) => patch({ throwStrength: v })} />
          </Row>
          <Row label="Gravity" desc="Lower is floaty, higher is heavy.">
            <Slider label="Gravity" value={settings.gravity} min={40} max={200} step={10} onCommit={(v) => patch({ gravity: v })} />
          </Row>
          <Row label="Rides windows" desc="On a window top, it stays on while you move the window.">
            <Toggle label="Rides windows" checked={settings.rideWindows} onChange={(v) => patch({ rideWindows: v })} />
          </Row>
          <Row label="Day and night" desc="Naps more and wanders less from 10 at night to 6 in the morning.">
            <Toggle label="Day and night" checked={settings.dayNight} onChange={(v) => patch({ dayNight: v })} />
          </Row>
          <Row label="Pats and pokes" desc="A double-click on its head is a pat, on its body a poke. Off: every touch is a pat.">
            <Toggle label="Pats and pokes" checked={settings.touchZones} onChange={(v) => patch({ touchZones: v })} />
          </Row>
          <Row label="What it may do" desc="Switch off anything you'd rather it didn't do on its own. It can always stand still.">
            <div className="pets-walk pets-behaviours" role="group" aria-label="What it may do">
              {PET_BEHAVIOURS.map((b) => {
                const on = !settings.off.includes(b);
                return (
                  <button
                    key={b}
                    type="button"
                    data-weight="light"
                    className={`lens-chip ${on ? "is-selected" : ""}`}
                    aria-pressed={on}
                    onClick={() => patch({ off: on ? [...settings.off, b] : settings.off.filter((x) => x !== b) })}
                  >
                    {BEHAVIOUR_LABEL[b]}
                  </button>
                );
              })}
            </div>
          </Row>
        </Section>

        <Section id="seen" title="How it is drawn" summary={`${settings.opacity} % solid${settings.fpsCap ? `, ${settings.fpsCap} frames a second at most` : ""}`} forceOpen={section === "seen"}>
          <Row label="Opacity" desc="How solid the pet is.">
            <Slider label="Opacity" value={settings.opacity} min={30} max={100} step={5} onCommit={(v) => patch({ opacity: v })} />
          </Row>
          <Row label="Fade under the pointer" desc="The pet fades while the pointer rests on it, so you can read what is under it.">
            <Toggle label="Fade under the pointer" checked={settings.hideOnHover} onChange={(v) => patch({ hideOnHover: v })} />
          </Row>
          <Row label="Frames a second" desc={settings.fpsCap ? "Never draws faster than this, at any level." : "Each level has its own pace: 2 at Resting up to 30 at Showtime."}>
            <Segmented label="Frames a second" value={String(settings.fpsCap)} options={FPS_CAPS} onChange={(v) => patch({ fpsCap: Number(v) })} />
          </Row>
        </Section>

        <Section id="bubbles" title="Bubbles" summary={settings.bubblesPerHour ? `${settings.bubblesPerHour} an hour at most, ${settings.bubbleSeconds} s each` : `${settings.bubbleSeconds} s each`} forceOpen={section === "bubbles"}>
          <Row label="An hour at most" desc={settings.bubblesPerHour ? "Past this, the rest wait. They are all in the Notification Center." : "No hourly limit. Still never more than one every 20 seconds."}>
            <Slider label="An hour at most" value={settings.bubblesPerHour} min={0} max={60} step={1} unit="" onCommit={(v) => patch({ bubblesPerHour: v })} />
          </Row>
          <Row label="Stays for" desc="How long a bubble shows.">
            <Slider label="Stays for" value={settings.bubbleSeconds} min={3} max={20} step={1} unit=" s" onCommit={(v) => patch({ bubbleSeconds: v })} />
          </Row>
        </Section>
      </MoreOptions>
    </>
  );
};

// ------------------------------------------------------------------------------------------ the shelf

const Shelf: React.FC<{
  shelf: PetSpec[];
  activeId: string | null;
  previews: { spec: PetSpec; maker: string }[];
  notice: Notice | null;
  setNotice: (n: Notice | null) => void;
  reload: () => Promise<void>;
  reloadPreviews: () => Promise<void>;
  onAdopt: (s: PetSpec) => void;
}> = ({ shelf, activeId, previews, notice, setNotice, reload, reloadPreviews, onAdopt }) => {
  const [selected, setSelected] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const sel = shelf.find((p) => p.id === selected) ?? null;

  const saveBack = (spec: PetSpec) => invoke<string>("pet_save", { json: spec }).then(reload);

  const remove = async (spec: PetSpec) => {
    try {
      await invoke("pet_remove", { id: spec.id });
      setSelected(null);
      await reload();
      setNotice({ text: "Removed from Your pets. Undo brings it back.", undo: () => void saveBack(spec).catch(quiet) });
    } catch (e) {
      setNotice({ text: `Couldn't remove ${spec.name}. Try again.` });
    }
  };

  const rename = async (spec: PetSpec, name: string) => {
    setRenaming(null);
    const clean = name.replace(/\s+/g, " ").trim().slice(0, LIMITS.name);
    if (!clean || clean === spec.name) return;
    try {
      await saveBack({ ...spec, name: clean });
      setNotice({ text: `Renamed to ${clean}.`, undo: () => void saveBack(spec).catch(quiet) });
    } catch (e) {
      setNotice({ text: `Couldn't rename ${spec.name}. Try again.` });
    }
  };

  const exportOne = (spec: PetSpec) => {
    const url = URL.createObjectURL(new Blob([exportPet(spec)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = exportFileName(spec);
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    setNotice({ text: `Saved ${exportFileName(spec)} to your downloads.` });
  };

  const importFiles = async (list: FileList | null) => {
    const files = list ? Array.from(list) : [];
    if (!files.length) return;
    const plan = planImport(files);
    if (plan.kind === "error") return setNotice({ text: plan.message });
    const added: PetSpec[] = [];
    const problems: string[] = [];
    const add = async (r: { spec: PetSpec } | { error: string }) => {
      if (!("spec" in r)) return void problems.push(r.error);
      const spec = { ...r.spec, id: idForShelf(r.spec, [...shelf, ...added]) };
      const id = await invoke<string>("pet_save", { json: spec });
      added.push({ ...spec, id: id || spec.id });
    };
    try {
      if (plan.kind === "codex") {
        const text = await readFile(files[plan.json], "text");
        const raw = await readFile(files[plan.image], "url");
        let png = raw.startsWith("data:image/png;base64,") ? raw : await toPng(raw);
        let scale = 1;
        // A full Codex sheet can be larger than a pet may be; halve it until it fits.
        while (png.length > LIMITS.sheetBytes && scale > 0.25) {
          scale /= 2;
          png = await toPng(raw, scale);
        }
        await add(importCodex(text, png, scale));
      } else {
        for (const i of plan.files) await add(importPetText(await readFile(files[i], "text")));
      }
    } catch (e) {
      problems.push(String(e));
    }
    if (fileRef.current) fileRef.current.value = "";
    await reload();
    if (added.length) {
      setNotice({
        text: added.length === 1 ? `Added ${added[0].name} to Your pets.` : `Added ${added.length} pets.`,
        undo: () => void Promise.all(added.map((p) => invoke("pet_remove", { id: p.id }))).then(reload).catch(quiet),
      });
      setSelected(added[0].id);
    } else setNotice({ text: problems[0] ?? "Nothing to add." });
  };

  const keepPreview = async (spec: PetSpec) => {
    try {
      const toSave = { ...spec, id: idForShelf(spec, shelf) };
      const id = await invoke<string>("pet_save", { json: toSave });
      await invoke("pet_preview_discard", { id: spec.id });
      await Promise.all([reload(), reloadPreviews()]);
      setNotice({ text: `Kept ${toSave.name} in Your pets.`, undo: () => void invoke("pet_remove", { id: id || toSave.id }).then(reload).catch(quiet) });
    } catch (e) {
      setNotice({ text: `Couldn't keep ${spec.name}. ${String(e)}` });
    }
  };
  const discardPreview = (spec: PetSpec) => invoke("pet_preview_discard", { id: spec.id }).then(reloadPreviews).catch(quiet);

  return (
    <div className="pets-shelf" data-guide-id="pets.shelf">
      {previews.map(({ spec, maker }) => (
        <div key={spec.id} className="pets-preview">
          <PetCanvas spec={spec} box={44} />
          <div className="pets-preview-text">
            <b>{maker} made you a pet. Keep it?</b>
            <span>{spec.name}{spec.about ? `: ${spec.about}` : ""}</span>
          </div>
          <Button size="sm" onClick={() => void keepPreview(spec)}>
            Keep
          </Button>
          <Button size="sm" variant="ghost" onClick={() => void discardPreview(spec)}>
            Discard
          </Button>
        </div>
      ))}

      {shelf.length ? (
        <div className="pets-tiles" role="group" aria-label="Your pets">
          {shelf.map((p) => (
            <button
              key={p.id}
              type="button"
              data-weight="medium"
              className={`pets-tile ${selected === p.id ? "is-selected" : ""}`}
              aria-pressed={selected === p.id}
              aria-label={`${p.name}${p.id === activeId ? ", your pet" : ""}`}
              onClick={() => setSelected(selected === p.id ? null : p.id)}
            >
              <PetCanvas spec={p} box={44} />
              <span className="pets-tile-name">{p.name}</span>
              {p.id === activeId && <span className="pets-tile-tag">Your pet</span>}
            </button>
          ))}
        </div>
      ) : (
        <p className="pets-line">No pets yet. Pets you adopt, keep or import live here, and stay here when you change pets.</p>
      )}

      {sel && (
        <div className="pets-actions" role="group" aria-label={`${sel.name} actions`}>
          {renaming === sel.id ? (
            <form
              className="pets-rename"
              onSubmit={(e) => {
                e.preventDefault();
                void rename(sel, String(new FormData(e.currentTarget).get("name") ?? ""));
              }}
            >
              <input name="name" className="cc-input" defaultValue={sel.name} maxLength={LIMITS.name} aria-label={`New name for ${sel.name}`} autoFocus onKeyDown={(e) => e.key === "Escape" && (e.preventDefault(), setRenaming(null))} />
              <Button size="sm" type="submit">
                Save
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setRenaming(null)}>
                Cancel
              </Button>
            </form>
          ) : (
            <>
              <b className="pets-actions-name">{sel.name}</b>
              {sel.id !== activeId && (
                <Button size="sm" weight="heavy" onClick={() => onAdopt(sel)}>
                  Adopt
                </Button>
              )}
              <Button size="sm" variant="ghost" icon={<Pencil size={13} aria-hidden />} onClick={() => setRenaming(sel.id)}>
                Rename
              </Button>
              <Button size="sm" variant="ghost" icon={<Download size={13} aria-hidden />} onClick={() => exportOne(sel)}>
                Export
              </Button>
              {sel.id !== activeId && (
                <Button size="sm" variant="danger" icon={<Trash2 size={13} aria-hidden />} onClick={() => void remove(sel)}>
                  Remove
                </Button>
              )}
            </>
          )}
        </div>
      )}

      <div className="pets-import">
        <Button size="sm" icon={<Upload size={13} aria-hidden />} onClick={() => fileRef.current?.click()}>
          Import
        </Button>
        <span className="pets-fine">A .lenspet file, or a Codex pet's pet.json and spritesheet together.</span>
        <input ref={fileRef} type="file" multiple accept=".lenspet,.json,.png,.webp,application/json,image/png,image/webp" hidden onChange={(e) => void importFiles(e.target.files)} />
      </div>
      <NoticeLine
        notice={notice}
        onUndo={() => {
          notice?.undo?.();
          setNotice(null);
        }}
      />
    </div>
  );
};

export default PetsPage;
