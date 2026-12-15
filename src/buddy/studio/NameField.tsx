// Lens Buddy: the Buddy's name, where it can be changed. One field, used at the top of the studio
// and on the Lens Buddy page in Settings, so the name is set the same way everywhere.
import React, { useEffect, useState } from "react";
import { NAME_MAX, tidyName } from "../store";

export const NameField: React.FC<{
  name: string;
  onName: (name: string) => void;
  className?: string;
  label?: string;
}> = ({ name, onName, className, label = "Your Buddy's name" }) => {
  const [typed, setTyped] = useState(name);
  // Another window can change the name under the field.
  useEffect(() => setTyped(name), [name]);
  const commit = () => {
    const next = tidyName(typed);
    setTyped(next);
    if (next !== name) onName(next);
  };
  return (
    <input
      className={className ?? "lens-pill-input bst-name"}
      type="text"
      value={typed}
      maxLength={NAME_MAX}
      spellCheck={false}
      autoComplete="off"
      aria-label={label}
      title="Name it whatever you like"
      onChange={(e) => setTyped(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          setTyped(name);
          e.currentTarget.blur();
        }
      }}
    />
  );
};
