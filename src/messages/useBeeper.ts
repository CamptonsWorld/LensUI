// The Beeper link, seen from an open inbox (docs/plans/social-feed-inbox.md, rung 3). Lens asks
// the Beeper on this PC for its chat list while an inbox is on screen, and for a chat's recent
// lines while that chat is open. Nothing runs when no inbox is showing.
import { useEffect, useState } from "react";
import { messagesApi } from "./api";
import type { Conversation, Line } from "../types/generated";
import { quiet } from "../ui/oops";

export const BEEPER_EVERY_MS = 60_000;

export const isBeeper = (c: Pick<Conversation, "source"> | null | undefined): boolean => c?.source === "beeper";

/** Keeps Beeper's chats fresh while the calling surface is mounted. The sync itself announces
 *  the new unread count, which is what makes every open inbox re-read its rows. */
export function useBeeperSync(): void {
  useEffect(() => {
    let timer = 0;
    let alive = true;
    void messagesApi
      .settings()
      .then((s) => {
        if (!alive || !s.beeper) return;
        const tick = () => void messagesApi.beeperSync().catch(quiet);
        tick();
        timer = window.setInterval(tick, BEEPER_EVERY_MS);
      })
      .catch(quiet);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, []);
}

/** The recent lines of an open Beeper chat; empty for every other kind of conversation. */
export function useBeeperLines(c: Conversation | null, bump = 0): Line[] {
  const [lines, setLines] = useState<Line[]>([]);
  const id = isBeeper(c) ? c!.id : null;
  const stamp = c?.lastTs ?? 0;
  useEffect(() => {
    if (!id) {
      setLines([]);
      return;
    }
    let alive = true;
    void messagesApi
      .beeperLines(id)
      .then((l) => alive && setLines(l))
      .catch(quiet);
    return () => {
      alive = false;
    };
  }, [id, stamp, bump]);
  return lines;
}
