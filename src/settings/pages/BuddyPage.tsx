// Lens › Lens Buddy (docs/plans/lens-buddy.md): the Buddy's place in Settings. The Buddy itself up
// top with the way into its studio, then the few choices most people want: who it is, its look, how
// lively it is, and who answers when you talk to it. Everything else is in the studio, one press away.
//
// The page and the studio window share one note of choices (src/buddy/store.ts), so a change here
// shows in the studio at once, and the other way round.
//
// Not shown yet: the page is listed only when Lens is built with LENS_BUDDY=1 (src/features.ts).
import React, { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Maximize2 } from "lucide-react";
import { Row, Section, Segmented, Toggle } from "../ui/primitives";
import { Button } from "../../ui";
import { oops } from "../../ui/oops";
import type { PageProps } from "./common";
import { BuddyView } from "../../buddy/BuddyView";
import { BuddyEngine } from "../../buddy/engine";
import { LOOKS, lookFor } from "../../buddy/looks";
import { NAME_MAX, nameNow, styleNow, tidyName } from "../../buddy/store";
import { Choices } from "../../buddy/studio/Choices";
import { MemoryList } from "../../buddy/studio/MemoryList";
import { PlanSteps } from "../../buddy/studio/PlanSteps";
import { DESK_COPY, LEVEL_COPY, SPOKEN_COPY, TALK_COPY, lookLine, lookName, memoryCount, pictureLabel, statusOf } from "../../buddy/studio/model";
import { Swatch } from "../../buddy/studio/Swatch";
import { useThumbs } from "../../buddy/studio/thumbs";
import { withLook } from "../../buddy/style";
import { NameField } from "../../buddy/studio/NameField";
import { BRAIN_COPY, BUDDY_BRAINS } from "../../buddy/talk/brains";
import { lensPlanPort } from "../../buddy/talk/planPort";
import { BUDDY_LEVELS, BUDDY_WHO, type BuddyLevel, type BuddyWho } from "../../buddy/types";
import { useKeptNote } from "../../buddy/keepNote";
import { useDesk } from "../../buddy/useDesk";
import { useBuddySettings } from "../../buddy/useBuddySettings";
import { useLensLook } from "../../buddy/useLensLook";
import "../../buddy/studio/studio.css";
import "./buddyPage.css";
import { usePhoneLink } from "../../buddy/phoneLink";

/** Lens › Lens Buddy. */
export const BuddyPage: React.FC<PageProps> = ({ section }) => {
  const { settings, patch, restyle } = useBuddySettings();
  usePhoneLink();
  useKeptNote();
  const desk = useDesk();
  const engine = useMemo(() => new BuddyEngine(), []);
  useSyncExternalStore(engine.subscribe, () => engine.version);
  useEffect(() => {
    engine.level = settings.level;
  }, [engine, settings.level]);

  const style = styleNow(settings);
  const name = nameNow(settings);
  const theme = useLensLook();
  const chosen = lookFor(style.material, style.palette);
  const pictures = useThumbs(LOOKS.map((look) => ({ id: look.id, style: withLook(style, look) })), theme.light, theme.accent);
  const status = statusOf({ asleep: engine.asleep, magic: engine.magic, attention: "idle", level: settings.level, reel: false, talk: "idle" });

  const plan = useMemo(() => lensPlanPort(), []);

  return (
    <div className="bdy">
      <Section id="buddy" title="Your Buddy" summary={`${name}, ${lookName(style)}`} forceOpen={section === "buddy"}>
        <div className="bdy-hero">
          <div className="bdy-stage">
            <BuddyView engine={engine} style={style} shot="full" follow={settings.follow} label={pictureLabel(name, style, status)} maxFps={30} ownColours={settings.ownColours} />
          </div>
          <div className="bdy-about">
            <NameField name={name} onName={(next) => patch({ name: next })} className="lens-pill-input bdy-name" />
            <p className="bdy-line">{TALK_COPY.nameLine}</p>
            <div className="bdy-open">
              <Button
                variant="primary"
                icon={<Maximize2 size={13} aria-hidden />}
                onClick={() => void invoke("open_surface", { label: "buddy" }).catch(oops("open the Lens Buddy studio"))}
              >
                Open the studio
              </Button>
              <p className="bdy-line">Dress it, move it and talk to it, in a window of its own.</p>
            </div>
          </div>
        </div>
        {desk ? (
          <Row label={DESK_COPY.out} desc={DESK_COPY.line}>
            <Toggle label={DESK_COPY.out} checked={desk.on} onChange={desk.set} />
          </Row>
        ) : null}
        <Row label={SPOKEN_COPY.label} desc={SPOKEN_COPY.line}>
          <Toggle label={SPOKEN_COPY.label} checked={settings.spoken} onChange={(spoken) => patch({ spoken })} />
        </Row>
      </Section>

      <Section id="look" title="Look" summary={lookName(style)} forceOpen={section === "look"}>
        <Choices
          className="bst-looks bdy-looks"
          label="Ready-made looks"
          value={chosen?.id ?? ""}
          options={LOOKS.map((look) => ({ id: look.id, name: `${look.label}. ${look.line}` }))}
          onChange={(lookId) => {
            const look = LOOKS.find((l) => l.id === lookId);
            if (look) restyle(withLook(style, look));
          }}
          render={(o) => {
            const look = LOOKS.find((l) => l.id === o.id)!;
            return (
              <>
                <span className="bst-look-pic">
                  <Swatch palette={look.palette} accent={theme.accent} />
                  {pictures[look.id] ? <img src={pictures[look.id]} alt="" draggable={false} /> : null}
                </span>
                <span className="bst-look-name">{look.label}</span>
              </>
            );
          }}
        />
        <p className="bdy-line">{lookLine(style)} Colours, eyes, hair and things to wear are in the studio.</p>
      </Section>

      <Section id="level" title="How lively" summary={LEVEL_COPY[settings.level].label} forceOpen={section === "level"}>
        <div className="bdy-level">
          <Segmented<BuddyLevel>
            label="How lively"
            value={settings.level}
            options={BUDDY_LEVELS.map((l) => ({ id: l, label: LEVEL_COPY[l].label }))}
            onChange={(level) => patch({ level })}
          />
          <p className="bdy-line">{LEVEL_COPY[settings.level].line}</p>
        </div>
        <Row label="Follow the pointer" desc="It looks at your pointer while it is over the Buddy.">
          <Toggle label="Follow the pointer" checked={settings.follow} onChange={(follow) => patch({ follow })} />
        </Row>
      </Section>

      <Section id="talk" title="Talk" summary={BRAIN_COPY[settings.brain].label} forceOpen={section === "talk"}>
        {/* Six brains don't fit beside their own description in a narrow window, so they sit under
            it as keys, each with the one line that says what it needs. */}
        <Row label="Brain" desc={TALK_COPY.brain} />
        <Choices
          className="bst-brains bdy-brains"
          label="Brain"
          value={settings.brain}
          options={BUDDY_BRAINS.map((b) => ({ id: b, name: `${BRAIN_COPY[b].label}. ${BRAIN_COPY[b].line}` }))}
          onChange={(brain) => patch({ brain })}
          render={(o) => (
            <>
              <b>{BRAIN_COPY[o.id].label}</b>
              <span>{BRAIN_COPY[o.id].line}</span>
            </>
          )}
        />
        {settings.brain === "claude-plan" ? (
          <div className="bdy-plan">
            <PlanSteps port={plan} which={settings.claude} onWhich={(claude) => patch({ claude })} />
          </div>
        ) : null}
        <Row label={TALK_COPY.acts} desc={TALK_COPY.actsLine}>
          <Toggle label={TALK_COPY.acts} checked={settings.acts} onChange={(acts) => patch({ acts })} />
        </Row>
        <Row label={TALK_COPY.aloud} desc={TALK_COPY.aloudLine}>
          <Toggle label={TALK_COPY.aloud} checked={settings.speak} onChange={(speak) => patch({ speak })} />
        </Row>
        <Row label={TALK_COPY.followUp} desc={TALK_COPY.followUpLine}>
          <Toggle label={TALK_COPY.followUp} checked={settings.followUp && settings.speak} disabled={!settings.speak} onChange={(followUp) => patch({ followUp })} />
        </Row>
      </Section>

      <Section id="memory" title={TALK_COPY.memory} summary={memoryCount(settings.memory.length)} forceOpen={section === "memory"}>
        <div className="bdy-memory">
          <MemoryList memory={settings.memory} onChange={(memory) => patch({ memory })} />
        </div>
      </Section>
    </div>
  );
};
