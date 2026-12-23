// Pop-outs that show through the page. A page is a native view drawn above the frame, so a pop-out
// over it used to need the page hidden behind a still. Here the frame reports where the pop-out sits
// and Lens cuts that shape out of the page's window (host.rs `pierce`): the page keeps playing,
// scrolling and loading around it.
import { useLayoutEffect, useRef } from "react";
import { setHoles, type Hole } from "./api";
import { quiet } from "../ui/oops";

const open = new Map<object, Hole>();
let sent = "[]";
let live = false;

function send() {
  const list = [...open.values()];
  const key = JSON.stringify(list);
  if (!live || key === sent) return;
  sent = key;
  void setHoles(list).catch(quiet);
}

/** Keeps the element's box cut out of the page while it is mounted and `on`. */
export function useHole(ref: React.RefObject<HTMLElement | null>, on: boolean, radius: number) {
  const read = useRef(() => {});
  useLayoutEffect(() => {
    const el = ref.current;
    if (!on || !el) return;
    live = true;
    const me = {};
    read.current = () => {
      const b = el.getBoundingClientRect();
      open.set(me, { x: b.left, y: b.top, w: b.width, h: b.height, r: radius });
      send();
    };
    const again = () => read.current();
    again();
    const ro = new ResizeObserver(again);
    ro.observe(el);
    window.addEventListener("resize", again);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", again);
      read.current = () => {};
      open.delete(me);
      send();
    };
  }, [ref, on, radius]);
  // It may have moved without changing size.
  useLayoutEffect(() => read.current());
}
