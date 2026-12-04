// "Desktop row" in the Desktop drawer and Organise (docs/plans/desktop-row.md): one switch that
// shows the desktop as a row of kinds at the top left. Off by default. Nothing on the Desktop
// moves; Windows' icons step aside while it's on and come back when it's off.
import React from "react";
import { Toggle } from "../../ui";

export const ROW_TIP = "Your desktop as one row at the top left. No file moves, and turning it off puts every icon back.";

export const RowSwitch: React.FC<{ on: boolean; onChange: (v: boolean) => void }> = ({ on, onChange }) => (
  <div className="dfo-iconroom" data-desktop-row-switch>
    <div className="dfo-iconroom-text">
      <span id="dfo-deskrow" data-tip={ROW_TIP} data-tip-pos="below">
        Tidy into a row at the top left
      </span>
      {on && <span className="dfo-fine">Right-click anything in the row to pin it to the desktop.</span>}
    </div>
    <Toggle labelledBy="dfo-deskrow" checked={on} onChange={onChange} />
  </div>
);
