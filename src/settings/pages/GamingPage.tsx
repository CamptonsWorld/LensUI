import React from "react";
import { Gamepad2, ShieldOff } from "lucide-react";
import { Hero, HeroTile, LinkRow, Section, StateNote, WinLink } from "../ui/primitives";
import { useResource } from "../useResource";
import type { PageProps } from "./common";
import { ControllerCard } from "../../components/ControllerCard";

export const GamingPage: React.FC<PageProps> = ({ section, config, updateConfig }) => {
  const g = useResource<{ gameMode: boolean | null }>("sys_gaming_cmd");
  // Lens always steps aside in full screen (src-tauri/src/input.rs, win_cursor_fx.rs, win_wallpaper.rs).
  // There used to be a switch here (func.gamingPause) that nothing read: turning it off changed
  // nothing, so the page now says what Lens does instead of offering a choice it doesn't keep.
  return (
    <>
      <Hero>
        <HeroTile icon={<Gamepad2 size={15} aria-hidden />} label="Game Mode" value={g.data?.gameMode == null ? "—" : g.data.gameMode ? "On" : "Off"} active={!!g.data?.gameMode}>
          <WinLink uri="ms-settings:gaming-gamemode" label="Change" compact />
        </HeroTile>
        <HeroTile icon={<ShieldOff size={15} aria-hidden />} label="Pause Lens in games" value="Always" active />
      </Hero>
      <Section id="lens" title="Lens while gaming" summary="Steps aside in full screen" forceOpen={section === "lens"}>
        <StateNote kind="info">In full-screen games and video, Dock effects, pointer effects and the living wallpaper pause on their own. Lens never touches anti-cheat-protected games.</StateNote>
        <StateNote kind="info">Game Mode, Game Bar and captures are Windows features and are changed in Windows Settings.</StateNote>
        <LinkRow>
          <WinLink uri="ms-settings:gaming-gamemode" label="Game Mode" />
          <WinLink uri="ms-settings:gaming-gamebar" label="Game Bar" />
          <WinLink uri="ms-settings:gaming-gamedvr" label="Captures" />
        </LinkRow>
      </Section>
      <Section id="controller" title="Use a controller" summary="ThumbDesk: the whole PC from a gamepad" forceOpen={section === "controller"}>
        <ControllerCard config={config} updateConfig={updateConfig} />
      </Section>
    </>
  );
};
