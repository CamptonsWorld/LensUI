// The real Lens Dock (src/surfaces/DockSurface.tsx) for setup's desktop preview. Setup sends the
// config it will save ({lens:"config"}), so style, material, colours and size are the real ones.
import "../../site/live/surfaces/embed";
import "./bridge";
import React from "react";
import ReactDOM from "react-dom/client";
import "../../../src/styles/tokens.css";
import "../../../src/styles/global.css";
import { DockSurface } from "../../../src/surfaces/DockSurface";

ReactDOM.createRoot(document.getElementById("root")!).render(<DockSurface />);
