// The Lens Studio rig's page: the real Studio window (src/studio/StudioSurface.tsx) on the mock core.
// ?part=looks|desktop|dock|windows|chat|icons|colour|motion|share  &mode=simple|advanced  &preset=<pack>
import React from "react";
import ReactDOM from "react-dom/client";
import "../../../src/styles/tokens.css";
import "../../../src/styles/global.css";
import "../../../src/styles/raised.css";
import "../../../src/styles/motion.css";
import { useLensState } from "../../../src/hooks/useLensState";
import { StudioSurface } from "../../../src/studio/StudioSurface";

const p = new URLSearchParams(location.search);
localStorage.setItem("lens.studio.part", p.get("part") || "looks");
localStorage.setItem("lens.studio.mode", p.get("mode") || "simple");

function Scene() {
  useLensState();
  return <StudioSurface />;
}

ReactDOM.createRoot(document.getElementById("root")!).render(<Scene />);
