// The full-screen tour window (`?surface=tour`, docs/plans/guide-and-tutorial.md wave 2). It shows
// nothing of its own: the TourLayer that main.tsx mounts on every surface plays desktop tours here,
// dimming the whole display and lighting up the Top Bar or the Dock. Hidden between tours.
// It applies the theme, so the tour card wears the Dock's finish like every desktop flyout.
import React from "react";
import { useLensState } from "../hooks/useLensState";
import "./guide.css";

export const TourHostSurface: React.FC = () => {
  useLensState(); // theme tokens and the Dock finish
  return <div className="guide-tour-host" aria-hidden="true" />;
};

export default TourHostSurface;
