// Every setup demo frame: the person's own app icons arrive as {lens:"icons"} (see ../core.ts).
import { ICONS } from "../core";

addEventListener("message", (e) => {
  if (e.source !== window.parent) return;
  const m = e.data;
  if (m && m.lens === "icons" && m.map && typeof m.map === "object") {
    for (const [k, v] of Object.entries(m.map)) if (typeof v === "string") ICONS[k.toLowerCase()] = v;
  }
});
