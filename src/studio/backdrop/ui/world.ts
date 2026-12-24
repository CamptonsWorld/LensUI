/** What the Lab knows about worlds, once their files are here. */
import { useEffect, useState } from "react";
import { loadWorld, worldNow, type World } from "../engine";
import { loadWorldCards, type WorldCards } from "./world-search";

/** The world a look shows: undefined while its file is on its way, null when there is none to show. */
export function useWorld(id: string | undefined): World | null | undefined {
  const [, arrived] = useState(0);
  useEffect(() => {
    if (!id) return;
    let gone = false;
    void loadWorld(id).then(() => {
      if (!gone) arrived((n) => n + 1);
    });
    return () => {
      gone = true;
    };
  }, [id]);
  return id ? worldNow(id) : null;
}

/** What is known about every world: null until it has arrived. */
export function useWorldCards(): WorldCards | null {
  const [cards, setCards] = useState<WorldCards | null>(null);
  useEffect(() => {
    let gone = false;
    void loadWorldCards().then((c) => {
      if (!gone) setCards(c);
    });
    return () => {
      gone = true;
    };
  }, []);
  return cards;
}
