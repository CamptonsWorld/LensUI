// Lens Buddy studio: the Share panel. Keep the Buddy you made, bring a kept one back out, send one
// to someone as a small file or a line of text, save its picture, or start over.
// A shared Buddy is a name and a look, and nothing else (src/buddy/share.ts).
import React, { useId, useRef, useState } from "react";
import { Bookmark, Camera, ClipboardPaste, Copy, Download, RotateCcw, Trash2, Upload } from "lucide-react";
import { Button, IconButton } from "../../ui";
import { BUDDY_FILE_EXT, BUDDY_FILE_MAX, buddyCode, buddyFileName, readBuddyCode, readBuddyFile, writeBuddyFile } from "../share";
import { SAVED_MAX, nameNow, styleNow, withBuddy, withKept, withSaved, withoutSaved, type BuddySettings, type SavedBuddy } from "../store";
import { BRAIN_COPY } from "../talk/brains";
import { useLensLook } from "../useLensLook";
import { TEMPER_COPY } from "./model";
import { portraitFor, useThumbs } from "./thumbs";

const ICON = { size: 14, strokeWidth: 2.2, "aria-hidden": true } as const;

/** Hands the browser something to save under a name. */
function saveAs(name: string, href: string): void {
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/** What comes out with a kept Buddy, in words: who answers for it, and how it is. */
const comesWith = (b: SavedBuddy): string =>
  [b.brain ? `${BRAIN_COPY[b.brain].label} answers` : "", b.temper ? TEMPER_COPY[b.temper].label : ""].filter(Boolean).join(". ");

export const ShareTab: React.FC<{
  settings: BuddySettings;
  onSettings: (next: BuddySettings) => void;
  /** A Buddy brought out or brought in takes the place of this one: the studio keeps this one for its Undo. */
  onReplace?: (next: BuddySettings) => void;
  /** The studio's Start over, kept here with the person's other Buddies. */
  onStartOver?: () => void;
}> = ({ settings, onSettings, onReplace = onSettings, onStartOver }) => {
  const id = useId();
  const theme = useLensLook();
  const style = styleNow(settings);
  const name = nameNow(settings);
  const [said, setSaid] = useState("");
  const [pasted, setPasted] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const pictures = useThumbs(settings.saved.map((b) => ({ id: b.id, style: b.style, temper: b.temper })), theme.light, theme.accent);

  const change = (next: BuddySettings, words: string) => {
    onReplace(next);
    setSaid(words);
  };
  const keep = () => {
    onSettings(withSaved(settings, Date.now().toString(36)));
    setSaid(`${name} is kept.`);
  };
  const toFile = () => {
    const blob = new Blob([writeBuddyFile(name, style)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    saveAs(buddyFileName(name), url);
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    setSaid("Saved as a file. It holds the name and the look, and nothing else.");
  };
  const fromFile = async (picked: File | undefined) => {
    if (!picked) return;
    const got = picked.size > BUDDY_FILE_MAX ? null : readBuddyFile(await picked.text());
    if (got) change(withBuddy(settings, got.name, got.style), `${got.name} is here.`);
    else setSaid("That file isn't a Lens Buddy.");
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(buddyCode(name, style));
      setSaid("Copied. Paste it to someone, and they paste it here.");
    } catch {
      setSaid("Lens couldn't reach the clipboard. Save it as a file instead.");
    }
  };
  const bringIn = () => {
    const got = readBuddyCode(pasted);
    if (!got) {
      setSaid("That text isn't a Lens Buddy.");
      return;
    }
    setPasted("");
    change(withBuddy(settings, got.name, got.style), `${got.name} is here.`);
  };
  const picture = () => {
    const url = portraitFor(style, theme.light, theme.accent, settings.shot);
    if (!url) {
      setSaid("The Buddy can't be drawn here, so there is no picture to save.");
      return;
    }
    saveAs(buddyFileName(name).replace(BUDDY_FILE_EXT, ".png"), url);
    setSaid("Picture saved, with nothing behind it.");
  };

  return (
    <div className="bst-tab" role="tabpanel" aria-label="Share">
      <section className="bst-sec" aria-labelledby={`${id}-kept`}>
        <h2 id={`${id}-kept`}>Your Buddies</h2>
        {settings.saved.length ? (
          <ul className="bst-kept">
            {settings.saved.map((b) => (
              <li key={b.id}>
                <button
                  type="button"
                  className="lens-key bst-kept-key"
                  data-weight="medium"
                  aria-label={[`Bring out ${b.name}`, comesWith(b)].filter(Boolean).join(". ")}
                  onClick={() => change(withKept(settings, b), `${b.name} is out.${b.brain && b.brain !== settings.brain ? ` ${BRAIN_COPY[b.brain].label} answers now.` : ""}`)}
                >
                  <span className="bst-thing-pic">{pictures[b.id] ? <img src={pictures[b.id]} alt="" draggable={false} /> : null}</span>
                  <span className="bst-look-name">{b.name}</span>
                  {b.brain ? <span className="bst-kept-ai">{BRAIN_COPY[b.brain].label}</span> : null}
                </button>
                <IconButton
                  size="sm"
                  className="bst-kept-drop"
                  label={`Remove ${b.name} from your Buddies`}
                  icon={<Trash2 size={12} strokeWidth={2.2} aria-hidden="true" />}
                  onClick={() => {
                    onSettings(withoutSaved(settings, b.id));
                    setSaid(`${b.name} is removed.`);
                  }}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="bst-line">None kept yet. Keep this one and it waits here, whatever you try next.</p>
        )}
        <div className="bst-keys-row">
          <Button icon={<Bookmark {...ICON} />} onClick={keep}>
            Keep {name}
          </Button>
          {onStartOver ? (
            <Button icon={<RotateCcw {...ICON} />} onClick={onStartOver}>
              Start over
            </Button>
          ) : null}
        </div>
        <p className="bst-line">
          Up to {SAVED_MAX} are kept, each with its own voice, AI and personality. Keeping one under a name you used before replaces it.
          {settings.saved.length ? ` To bring one out while you talk, say "be ${settings.saved[0].name}".` : null}
        </p>
      </section>

      <section className="bst-sec" aria-labelledby={`${id}-send`}>
        <h2 id={`${id}-send`}>Send it to someone</h2>
        <div className="bst-keys-row">
          <Button icon={<Download {...ICON} />} onClick={toFile}>
            Save as a file
          </Button>
          <Button icon={<Copy {...ICON} />} onClick={() => void copy()}>
            Copy as text
          </Button>
          <Button icon={<Camera {...ICON} />} onClick={picture}>
            Save a picture
          </Button>
        </div>
        <p className="bst-line">A shared Buddy is its name and its look. Nothing about you, your chats or your AI goes with it.</p>
      </section>

      <section className="bst-sec" aria-labelledby={`${id}-get`}>
        <h2 id={`${id}-get`}>Bring one in</h2>
        <div className="bst-keys-row">
          <Button icon={<Upload {...ICON} />} onClick={() => file.current?.click()}>
            Open a file
          </Button>
          <input
            ref={file}
            className="bst-file"
            type="file"
            accept={`${BUDDY_FILE_EXT},application/json`}
            aria-label="A Lens Buddy file"
            tabIndex={-1}
            onChange={(e) => {
              void fromFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </div>
        <div className="bst-paste">
          <input
            className="lens-pill-input"
            type="text"
            value={pasted}
            placeholder="Paste a Buddy's text here"
            aria-label="Paste a Buddy's text here"
            autoComplete="off"
            spellCheck={false}
            maxLength={BUDDY_FILE_MAX * 2}
            onChange={(e) => setPasted(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") bringIn();
            }}
          />
          <IconButton label="Bring it in" disabled={!pasted.trim()} icon={<ClipboardPaste size={15} strokeWidth={2.2} aria-hidden="true" />} onClick={bringIn} />
        </div>
        <p className="bst-line">It takes the place of the one that is out, which you can keep first. Lens reads only the name and the look from it.</p>
      </section>

      <p className="bst-line bst-said" role="status">
        {said}
      </p>
    </div>
  );
};
