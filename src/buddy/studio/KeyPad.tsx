// Lens Buddy studio: a pad of move keys. To the keyboard the pad is one stop: Tab goes to it and past
// it, and the arrow keys go from key to key, across and up and down as they stand.
import React, { useRef, useState } from "react";
import { KeyChip } from "../../ui";

export interface PadKey {
  id: string;
  label: string;
  /** The keyboard key that does the same from anywhere in the window. */
  shortcut?: string;
  /** For a key that stays down until it is pressed again. */
  pressed?: boolean;
  /** Shown as down, where its words say so already ("Wake up"). */
  lit?: boolean;
  onPress: () => void;
}

export const KeyPad: React.FC<{ keys: readonly PadKey[]; labelledBy: string }> = ({ keys, labelledBy }) => {
  const box = useRef<HTMLDivElement>(null);
  const [last, setLast] = useState("");
  const landing = keys.find((k) => k.id === last)?.id ?? keys[0]?.id;
  return (
    <div
      ref={box}
      className="bst-keys"
      role="toolbar"
      aria-labelledby={labelledBy}
      onKeyDown={(e) => {
        const all = [...(box.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
        const at = all.indexOf(e.target as HTMLButtonElement);
        const across = Math.max(1, all.filter((k) => k.offsetTop === all[0].offsetTop).length);
        const to = { ArrowRight: at + 1, ArrowLeft: at - 1, ArrowDown: at + across, ArrowUp: at - across, Home: 0, End: all.length - 1 }[e.key];
        if (at < 0 || to === undefined) return;
        e.preventDefault();
        all[to]?.focus();
      }}
    >
      {keys.map((k) => (
        <button
          key={k.id}
          type="button"
          className={`lens-key bst-key${k.shortcut ? "" : " is-plain"}${k.lit ? " is-on" : ""}`}
          data-weight="medium"
          tabIndex={k.id === landing ? 0 : -1}
          aria-keyshortcuts={k.shortcut}
          aria-pressed={k.pressed}
          onFocus={() => setLast(k.id)}
          onClick={k.onPress}
        >
          <span className="bst-key-label">{k.label}</span>
          {k.shortcut ? (
            <span className="bst-key-chip" aria-hidden="true">
              <KeyChip keys={k.shortcut} />
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
};
