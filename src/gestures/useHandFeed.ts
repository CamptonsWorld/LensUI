// The live hand for Practice and the gestures setup: turns the camera on (Practice) while `on`
// and the window is on screen, and calls `onHand` with each check's points, in the person's own
// view (mirrored), or null when no hand is in view. The video itself never leaves the hidden
// gestures window; only these 21 points do (and, for the stick figure, 33 body points to
// `onBody`), and only while this is open.
import { useEffect, useRef } from "react";
import { listen } from "@tauri-apps/api/event";
import { gestures } from "../mobile/api";
import { oops, quiet } from "../ui/oops";
import type { Hand } from "./classify";
import { toBody, type Body } from "./figure";

export function useHandFeed(on: boolean, onHand: (hand: Hand | null) => void, onBody?: (body: Body | null) => void) {
  const cb = useRef(onHand);
  cb.current = onHand;
  const bodyCb = useRef(onBody);
  bodyCb.current = onBody;
  useEffect(() => {
    if (!on) return;
    let live = false;
    const set = (v: boolean) => {
      if (v === live) return;
      live = v;
      gestures.practice(v).catch(v ? oops("start the camera") : quiet);
    };
    // Hidden (window closed or minimised): the camera goes off, and back on when shown.
    const vis = () => set(document.visibilityState === "visible");
    vis();
    document.addEventListener("visibilitychange", vis);
    const un = listen<number[]>("lens://gestures/points", (e) => {
      const pts = e.payload;
      if (!Array.isArray(pts) || pts.length < 63) return cb.current(null);
      const hand: Hand = [];
      for (let i = 0; i < 21; i++) hand.push([pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]]);
      cb.current(hand);
    });
    const unBody = listen<number[]>("lens://gestures/body", (e) => bodyCb.current?.(toBody(e.payload)));
    return () => {
      document.removeEventListener("visibilitychange", vis);
      [un, unBody].forEach((u) => u.then((f) => f()).catch(quiet));
      set(false);
    };
  }, [on]);
}

/** The person's view back to the camera's own image, which the classifier expects. */
export const toCamera = (hand: Hand): Hand => hand.map((p) => [1 - p[0], p[1], p[2]]);
