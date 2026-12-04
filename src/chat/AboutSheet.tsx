// About a chat: for your characters, their name, face, AI and personality, all changeable here;
// for people and groups, who they are. Opens from the info button in the chat header.
import React, { useState } from "react";
import { X } from "lucide-react";
import { STARTER_PETS } from "../pets/art/starters";
import { Avatar } from "./Avatar";
import { AI_ROUTES } from "./agents";
import { tileColor, type AgentAi, type Avatar as AvatarSpec, type Chat, type Contact } from "./model";

const COLOURS = ["#4b5563", "#155e75", "#3f6212", "#5b21b6", "#9d174d", "#1e40af", "#7c2d12", "#57534e"];
const AIS: AgentAi[] = ["chatgpt", "claude", "gemini", "local"];

export const AboutSheet: React.FC<{ chat: Chat; onClose: () => void; onChange: (c: Contact) => void }> = ({ chat, onClose, onChange }) => {
  const c = chat.contact;
  const mine = c.kind === "agent" && c.id !== "lens";
  const [name, setName] = useState(c.name);
  const [about, setAbout] = useState(c.about ?? "");
  const set = (patch: Partial<Contact>) => onChange({ ...c, ...patch });
  const faces: AvatarSpec[] = [
    { kind: "initials", color: c.avatar.kind === "initials" ? c.avatar.color ?? tileColor(c.name) : tileColor(c.name) },
    { kind: "icon", icon: "bot", color: "#3f3f46" },
    ...(c.avatar.kind === "pet" || c.avatar.kind === "photo" ? [c.avatar] : []),
    ...STARTER_PETS.filter((p) => !(c.avatar.kind === "pet" && c.avatar.petId === p.id)).slice(0, 6).map((p) => ({ kind: "pet" as const, petId: p.id })),
  ];
  const route = c.ai ? AI_ROUTES[c.ai] : null;
  return (
    <div className="lc-pop lc-about" role="dialog" aria-label={`About ${c.name}`} onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <div className="lc-info-head">
        <h3>{mine ? "Character" : "About"}</h3>
        <button type="button" className="lc-x" onClick={onClose} aria-label={`Close About ${c.name}`}>
          <X size={16} strokeWidth={2} />
        </button>
      </div>
      <div className="lc-about-hero">
        <Avatar name={c.name} avatar={c.avatar} size={72} presence={c.presence} />
        {mine ? (
          <input
            className="lc-about-name"
            value={name}
            maxLength={24}
            aria-label="Name"
            onChange={(e) => setName(e.target.value)}
            onBlur={() => name.trim() && name.trim() !== c.name && set({ name: name.trim() })}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          />
        ) : (
          <b className="lc-about-title">{c.name}</b>
        )}
        {route ? <span className="lc-about-sub">Talks through {route.title}</span> : null}
      </div>
      {mine ? (
        <div className="lc-about-body">
          <div className="lc-about-label">Face</div>
          <div className="lc-about-faces">
            {faces.map((f, i) => (
              <button key={i} type="button" className={sameFace(f, c.avatar) ? "on" : ""} onClick={() => set({ avatar: f })} aria-label={f.kind === "pet" ? `Pet ${f.petId}` : f.kind === "icon" ? "Icon" : f.kind === "photo" ? "Photo" : "Initials"} aria-pressed={sameFace(f, c.avatar)}>
                <Avatar name={c.name} avatar={f} size={36} />
              </button>
            ))}
          </div>
          {c.avatar.kind === "initials" ? (
            <div className="lc-about-colours">
              {COLOURS.map((col) => (
                <button key={col} type="button" style={{ background: col }} className={c.avatar.kind === "initials" && c.avatar.color === col ? "on" : ""} onClick={() => set({ avatar: { kind: "initials", color: col } })} aria-label={`Colour ${col}`} />
              ))}
            </div>
          ) : null}
          <div className="lc-about-label">AI</div>
          <div className="lc-about-ais" role="radiogroup" aria-label="AI">
            {AIS.map((ai) => (
              <button key={ai} type="button" role="radio" aria-checked={c.ai === ai} className={c.ai === ai ? "on" : ""} onClick={() => set({ ai })}>
                {AI_ROUTES[ai].title}
              </button>
            ))}
          </div>
          {route ? <p className="lc-about-how">{route.how}</p> : null}
          <div className="lc-about-label">Personality</div>
          <textarea
            className="lc-about-text"
            rows={3}
            maxLength={200}
            value={about}
            placeholder="Calm, a little funny, explains code slowly"
            aria-label="Personality"
            onChange={(e) => setAbout(e.target.value)}
            onBlur={() => about !== (c.about ?? "") && set({ about })}
          />
        </div>
      ) : (
        <p className="lc-about-how">{c.kind === "bridge" ? "Lens shows how many messages are waiting. Open the app to read them." : c.kind === "group" ? `${(chat.members?.length ?? 0) + 1} people` : ""}</p>
      )}
    </div>
  );
};

function sameFace(a: AvatarSpec, b: AvatarSpec): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === "pet" && b.kind === "pet") return a.petId === b.petId;
  if (a.kind === "icon" && b.kind === "icon") return a.icon === b.icon;
  if (a.kind === "photo" && b.kind === "photo") return a.src === b.src;
  return a.kind === "initials";
}
