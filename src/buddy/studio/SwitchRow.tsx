// Lens Buddy studio: a switch on a row of its own, with what it is called and one line about it. The
// switch is named by the one and described by the other, so both are read out with it.
import React, { useId } from "react";
import { Toggle } from "../../ui";

export const SwitchRow: React.FC<{
  title: string;
  /** What it does, or how it is going. */
  line: string;
  /** The line changes by itself, and is read out when it does. */
  live?: boolean;
  icon?: React.ReactNode;
  checked: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => unknown;
}> = ({ title, line, live, icon, checked, disabled, onChange }) => {
  const id = useId();
  return (
    <div className="bst-row">
      {icon}
      <span className="bst-row-words">
        <b id={id}>{title}</b>
        <span id={`${id}-line`} role={live ? "status" : undefined}>
          {line}
        </span>
      </span>
      <Toggle labelledBy={id} describedBy={`${id}-line`} checked={checked} disabled={disabled} onChange={onChange} />
    </div>
  );
};
