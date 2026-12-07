// The full-screen tour window (`?surface=tour`, docs/plans/guide-and-tutorial.md wave 2). It shows
// nothing of its own: the TourLayer that main.tsx mounts on every surface plays desktop tours here,
// dimming the whole display and lighting up the Top Bar or the Dock. Hidden between tours.
import React from "react";
import "./guide.css";

export const TourHostSurface: React.FC = () => <div className="guide-tour-host" aria-hidden="true" />;

export default TourHostSurface;
