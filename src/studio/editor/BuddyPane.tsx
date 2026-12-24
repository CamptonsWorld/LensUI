// Lens Studio: the Buddy part. Your Lens Buddy stands at the top of the pane and the same Look,
// Shape and Wear panels as its own studio sit under it, so the Buddy is edited where everything
// else about Lens is. The Buddy keeps its choices as you make them (src/buddy/store.ts), the way
// its studio does: they are not part of the desk's draft, and Apply and Undo leave them alone.
import React, { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { ExternalLink, Palette, PersonStanding, Shirt } from "lucide-react";
import { BuddyView } from "../../buddy/BuddyView";
import { BuddyEngine } from "../../buddy/engine";
import { nameNow, styleNow } from "../../buddy/store";
import { Choices } from "../../buddy/studio/Choices";
import { ColourTab, FaceTab } from "../../buddy/studio/LookTab";
import { ShapeTab } from "../../buddy/studio/ShapeTab";
import { WearTab } from "../../buddy/studio/WearTab";
import { NameField } from "../../buddy/studio/NameField";
import { useBuddySettings } from "../../buddy/useBuddySettings";
import { lensWallpaper } from "../../buddy/wallpaper";
import { Button, Segmented } from "../../ui";
import { oops } from "../../ui/oops";
import "../../buddy/studio/studio.css";
import { usePhoneLink } from "../../buddy/phoneLink";

type Panel = "look" | "shape" | "wear";
const PANELS: readonly { id: Panel; label: string; icon: React.ReactNode }[] = [
  { id: "look", label: "Look", icon: <Palette size={16} strokeWidth={2} aria-hidden="true" /> },
  { id: "shape", label: "Shape", icon: <PersonStanding size={16} strokeWidth={2} aria-hidden="true" /> },
  { id: "wear", label: "Wear", icon: <Shirt size={16} strokeWidth={2} aria-hidden="true" /> },
];

export function BuddyPane() {
  const engine = useMemo(() => new BuddyEngine(), []);
  const { settings, patch, restyle } = useBuddySettings();
  usePhoneLink();
  useEffect(() => {
    engine.temper = settings.temper;
  }, [engine, settings.temper]);
  const [panel, setPanel] = useState<Panel>("look");
  const style = styleNow(settings);
  const name = nameNow(settings);
  return (
    <div className="bst is-inline lse-buddy" data-who={style.who} data-material={style.material}>
      <div className="lse-buddy-stage">
        <BuddyView engine={engine} style={style} shot="full" follow turnable label={`${name}, your Lens Buddy`} ownColours={settings.ownColours} />
      </div>
      <div className="lse-buddy-bar">
        <NameField name={name} onName={(next) => patch({ name: next })} className="lens-pill-input is-small lse-buddy-name" />
        <Button
          icon={<ExternalLink size={14} strokeWidth={2.2} aria-hidden="true" />}
          onClick={() => void invoke("open_surface", { label: "buddy" }).catch(oops("open the Lens Buddy studio"))}
        >
          Open its studio
        </Button>
      </div>
      <Choices
        className="bst-rail lse-buddy-rail"
        label="Panel"
        value={panel}
        options={PANELS.map((p) => ({ id: p.id, name: p.label }))}
        onChange={setPanel}
        render={(o) => (
          <>
            {PANELS.find((p) => p.id === o.id)?.icon}
            <span className="bst-rail-name">{PANELS.find((p) => p.id === o.id)?.label}</span>
          </>
        )}
      />
      {panel === "look" ? (
        <>
          <ColourTab style={style} onStyle={restyle} ownColours={settings.ownColours} onOwnColours={(ownColours) => patch({ ownColours })} wallpaper={lensWallpaper} />
          <FaceTab style={style} onStyle={restyle} />
        </>
      ) : null}
      {panel === "shape" ? <ShapeTab style={style} onStyle={restyle} /> : null}
      {panel === "wear" ? <WearTab style={style} onStyle={restyle} /> : null}
      <p className="bst-line">Your Buddy keeps each change as you make it. Moves, talk and sharing are in its studio.</p>
    </div>
  );
}

export default BuddyPane;
