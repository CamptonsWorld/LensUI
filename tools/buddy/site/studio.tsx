// Lens Buddy on the website (docs/site/buddy.html): the studio itself, the same component the Lens
// Buddy app and Lens show (src/buddy/studio/BuddyStudio.tsx), with the website's talk (ports.ts).
// Settings are kept in the visitor's own browser. js/buddy.js loads this once the first figure is up.
import React from "react";
import ReactDOM from "react-dom/client";
import "../../../src/styles/tokens.css";
import "../../../src/styles/raised.css";
import { BuddyStudio } from "../../../src/buddy/studio/BuddyStudio";
import { siteTalkPorts } from "./ports";
import "./studio.css";

const ports = siteTalkPorts();

/** Puts the studio in `host`, in place of whatever is there. Returns a way to take it away. */
function mount(host: HTMLElement): () => void {
  const root = ReactDOM.createRoot(host);
  root.render(<BuddyStudio ports={ports} micAllowed={false} />);
  return () => root.unmount();
}

(window as unknown as { LensBuddyStudio?: { mount: typeof mount; BuddyStudio: typeof BuddyStudio } }).LensBuddyStudio = { mount, BuddyStudio };
