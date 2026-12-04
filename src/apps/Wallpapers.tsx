// Wallpapers: what Lens really ships behind your desktop, and the three places you use it. Lens
// sets wallpapers in the Wallpaper picker (Lens Studio) and Backdrop Lab, and its settings live in
// Settings › Appearance › Customise. Each of those needs its own window to apply and undo, so this
// section lists the real wallpapers by name and opens those places; it applies nothing itself.
import { Building2, CloudSun, Images, Leaf, Moon, Mountain, MountainSnow, Settings2, Sun, Sunset, Waves, Wand2, type LucideIcon } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { useMemo } from "react";
import { storeBackdrops, storeLivingWallpapers, type StoreBackdrop } from "../store/extras";
import { oops } from "../ui/oops";
import { openSettingsAt } from "../update/useLensUpdate";
import { openWallpaperPicker, setPendingStudioView } from "../wallpapers/open";
import { Section } from "./pieces";

const LIVING_ICON: Record<string, LucideIcon> = {
  "living-sky": Sun,
  "living-moonlight": Moon,
  "living-seasons": Leaf,
  "living-golden-hour": Sunset,
  "living-weather": CloudSun,
  "living-tides": Waves,
  "living-city-night": Building2,
  "living-aurora": MountainSnow,
  "living-desert": Mountain,
};

/** Lens Studio on Backdrop Lab, the way Settings' wallpaper card opens it. */
export function openBackdropLab(): void {
  setPendingStudioView("backdrop");
  invoke("open_surface", { label: "studio" }).catch(oops("open Backdrop Lab"));
}

const openWallpaperSettings = (): Promise<void> => openSettingsAt("appearance#customise");

const DOORS: { id: string; name: string; line: string; button: string; Icon: LucideIcon; open: () => void }[] = [
  { id: "picker", name: "Wallpaper picker", line: "Your own pictures, Backdrop Lab looks and living wallpapers in one fan of cards.", button: "Open picker", Icon: Images, open: openWallpaperPicker },
  { id: "backdrop", name: "Backdrop Lab", line: "Moving backdrops made from colours. Start from a preset and make it yours.", button: "Open Backdrop Lab", Icon: Wand2, open: openBackdropLab },
  { id: "settings", name: "Wallpaper settings", line: "Choose what sits behind your icons on each screen, in Settings › Appearance.", button: "Open in Settings", Icon: Settings2, open: () => void openWallpaperSettings() },
];

/** A backdrop's own colours as flat bands, drawn with SVG fills (no gradient, no picture). */
function Bands({ colours }: { colours: string[] }) {
  const w = 100 / Math.max(1, colours.length);
  return (
    <svg className="la-bands" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
      {colours.map((c, i) => (
        <rect key={i} x={i * w} y={0} width={w + 0.5} height={40} fill={c} />
      ))}
    </svg>
  );
}

function BackdropTile({ b }: { b: StoreBackdrop }) {
  return (
    <button type="button" className="la-backdrop" role="listitem" data-weight="heavy" data-backdrop-id={b.id} aria-label={`${b.name}, ${b.group}. Opens Backdrop Lab`} onClick={openBackdropLab}>
      <Bands colours={b.colours} />
      <span className="la-backdrop-name">{b.name}</span>
      <span className="la-backdrop-group">{b.group}</span>
    </button>
  );
}

export function Wallpapers() {
  const living = useMemo(() => storeLivingWallpapers(), []);
  const backdrops = useMemo(() => storeBackdrops(), []);
  return (
    <div className="la-sect">
      <div className="la-doors" role="list" aria-label="Where you set a wallpaper">
        {DOORS.map(({ id, name, line, button, Icon, open }) => (
          <div key={id} className="la-door" role="listitem" data-door={id}>
            <span className="la-door-icon" aria-hidden="true">
              <Icon size={18} strokeWidth={2.2} />
            </span>
            <div className="la-door-text">
              <span className="la-door-name">{name}</span>
              <span className="la-door-line">{line}</span>
            </div>
            <button type="button" className="la-pill la-door-btn" data-weight="medium" onClick={open}>
              {button}
            </button>
          </div>
        ))}
      </div>
      <Section
        title="Living wallpapers"
        subtitle="The real sky, Sun and Moon, moving with the time of day"
        count={living.length}
        action={
          <button type="button" className="la-see-all" data-weight="light" onClick={openWallpaperPicker}>
            Open picker
          </button>
        }
      >
        <div className="la-living" role="list" aria-label="Living wallpapers">
          {living.map((l) => {
            const Icon = LIVING_ICON[l.id] ?? Sun;
            return (
              <div key={l.id} className="la-living-row" role="listitem" data-living-id={l.id}>
                <span className="la-door-icon" aria-hidden="true">
                  <Icon size={16} strokeWidth={2.2} />
                </span>
                <div className="la-door-text">
                  <span className="la-living-name">{l.name}</span>
                  <span className="la-living-line">{l.line}</span>
                </div>
              </div>
            );
          })}
        </div>
      </Section>
      <Section
        title="Backdrop Lab presets"
        subtitle="Some of the built-in looks, in their own colours"
        count={backdrops.length}
        action={
          <button type="button" className="la-see-all" data-weight="light" onClick={openBackdropLab}>
            Open Backdrop Lab
          </button>
        }
      >
        <div className="la-backdrops" role="list" aria-label="Backdrop Lab presets">
          {backdrops.map((b) => (
            <BackdropTile key={b.id} b={b} />
          ))}
        </div>
      </Section>
    </div>
  );
}
