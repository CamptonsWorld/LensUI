// Lens Buddy studio: a pad of move keys, by their words or as a picture each. To the keyboard the pad is
// one stop: Tab goes to it and past it, and the arrow keys go from key to key, across and up and down as
// they stand.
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
  /** Its picture, once there is one. */
  picture?: string;
  /** A small mark on the picture, for what it can't show. */
  sign?: React.ReactNode;
  onPress: () => void;
}

/** `pictures`: each key is a picture with its word under it, that many to a row. */
export const KeyPad: React.FC<{ keys: readonly PadKey[]; labelledBy: string; pictures?: 3 | 4 }> = ({ keys, labelledBy, pictures }) => {
  const box = useRef<HTMLDivElement>(null);
  const [last, setLast] = useState("");
  const landing = keys.find((k) => k.id === last)?.id ?? keys[0]?.id;
  return (
    <div
      ref={box}
      className={`bst-keys${pictures ? " is-pictures" : ""}${pictures === 3 ? " is-three" : ""}`}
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
      {keys.map((k) => {
        const chip = k.shortcut ? (
          <span className="bst-key-chip" aria-hidden="true">
            <KeyChip keys={k.shortcut} />
          </span>
        ) : null;
        return (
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
            {pictures ? (
              <span className="bst-thing-pic">
                {k.picture ? <img src={k.picture} alt="" draggable={false} /> : null}
                {k.sign ? <span className="bst-key-sign">{k.sign}</span> : null}
                {chip}
              </span>
            ) : null}
            <span className={pictures ? "bst-look-name" : "bst-key-label"}>{k.label}</span>
            {pictures ? null : chip}
          </button>
        );
      })}
    </div>
  );
};
