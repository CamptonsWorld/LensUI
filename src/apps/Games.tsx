// Games: Lens Arcade's own games, in the Arcade's words. Play opens the Arcade on that game the way
// Settings › Lens Mobile does (`open_arcade_cmd`). Apps from the catalogue that are games would
// follow here; the catalogue has none today, so that block is left out rather than shown empty.
import { Hand, Keyboard, Smartphone, Sparkles, Star, Gamepad2 } from "lucide-react";
import { useMemo } from "react";
import { mobile } from "../mobile/api";
import { storeGames, type StoreGame } from "../store/extras";
import { oops } from "../ui/oops";
import type { GameId } from "../arcade/games";

export const GAME_ICON: Record<GameId, typeof Star> = { stars: Star, duel: Gamepad2, says: Sparkles };

export const playGame = (id: GameId): void => void mobile.openArcade(id).catch(oops("open Lens Arcade"));

function GameTile({ game }: { game: StoreGame }) {
  const Icon = GAME_ICON[game.id];
  return (
    <div className="la-game" role="listitem" data-game-id={game.id}>
      <span className="la-game-art" aria-hidden="true">
        <Icon size={30} strokeWidth={2} />
      </span>
      <div className="la-game-body">
        <span className="la-game-name">{game.name}</span>
        <span className="la-game-line">{game.line}</span>
        <span className="la-game-how">{game.how}</span>
      </div>
      <button type="button" className="la-pill la-pill-get la-game-play" data-weight="heavy" aria-label={`Play ${game.name}`} onClick={() => playGame(game.id)}>
        Play
      </button>
    </div>
  );
}

export function Games() {
  const games = useMemo(() => storeGames(), []);
  return (
    <div className="la-sect">
      <div className="la-arcade">
        <div className="la-arcade-text">
          <span className="la-kicker">Lens Arcade</span>
          <span className="la-arcade-title">Small games, big screen</span>
          <span className="la-arcade-line">Friends join from their own phones. Nothing to install.</span>
        </div>
        <ul className="la-arcade-ways" aria-label="Ways to play">
          <li>
            <Smartphone size={14} strokeWidth={2.4} aria-hidden="true" /> A phone, from Lens Mobile
          </li>
          <li>
            <Hand size={14} strokeWidth={2.4} aria-hidden="true" /> Your hand, on camera
          </li>
          <li>
            <Keyboard size={14} strokeWidth={2.4} aria-hidden="true" /> The keyboard
          </li>
        </ul>
      </div>
      <div className="la-games" role="list" aria-label="Lens Arcade games">
        {games.map((g) => (
          <GameTile key={g.id} game={g} />
        ))}
      </div>
    </div>
  );
}
