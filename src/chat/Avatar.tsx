// A face for anyone in Lens Chat: a photo, initials, an icon, or a pet drawn by Lens's own pet
// renderer. Circle or square, with an optional presence dot (online, away, safety, protected).
import React, { useEffect, useRef } from "react";
import { Bot, Shield, User, Users, Lock } from "lucide-react";
import { STARTER_PETS } from "../pets/art/starters";
import { drawPet } from "../pets/art/render";
import type { PetSpec } from "../pets/types";
import { initials, tileColor, type Avatar as AvatarSpec, type AvatarShape, type Presence } from "./model";

/** Pets an agent made in the Pet maker register here so their faces can be drawn. */
const extraPets = new Map<string, PetSpec>();
export function registerPet(spec: PetSpec) {
  extraPets.set(spec.id, spec);
}
const petById = (id: string) => extraPets.get(id) ?? STARTER_PETS.find((p) => p.id === id) ?? null;

const PetFace: React.FC<{ id: string; size: number }> = ({ id, size }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const spec = petById(id);
    if (!c || !spec) return;
    const dpr = Math.max(1, Math.round(window.devicePixelRatio || 1));
    const scale = Math.max(1, Math.floor((size * dpr) / spec.size));
    c.width = spec.size * scale;
    c.height = spec.size * scale;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    drawPet(ctx, spec, "idle", 0, scale, 0, 0);
  }, [id, size]);
  return <canvas ref={ref} className="lc-av-sprite" aria-hidden="true" />;
};

export const Avatar: React.FC<{
  name: string;
  avatar: AvatarSpec;
  size?: number;
  shape?: AvatarShape;
  presence?: Presence;
}> = ({ name, avatar, size = 40, shape = "circle", presence }) => {
  const style = { "--lc-av": `${size}px` } as React.CSSProperties;
  const glyph = Math.round(size * 0.48);
  let face: React.ReactNode;
  if (avatar.kind === "photo") face = <img src={avatar.src} alt="" draggable={false} />;
  else if (avatar.kind === "pet") face = <PetFace id={avatar.petId} size={size} />;
  else if (avatar.kind === "icon") {
    const Icon = avatar.icon === "group" ? Users : avatar.icon === "bot" ? Bot : User;
    face = <Icon size={glyph} strokeWidth={2} aria-hidden="true" />;
  } else face = <span className="lc-av-initials">{avatar.text ?? initials(name)}</span>;
  const tint = avatar.kind === "initials" || avatar.kind === "icon" ? { background: avatar.color ?? tileColor(name) } : undefined;
  return (
    <span className={`lc-av lc-av-${shape} lc-av-${avatar.kind}`} style={style} role="img" aria-label={presence ? `${name}, ${presenceLabel(presence)}` : name}>
      <span className="lc-av-face" style={tint}>{face}</span>
      {presence && presence !== "offline" ? (
        <span className={`lc-av-dot lc-av-dot-${presence}`} aria-hidden="true">
          {presence === "safety" ? <Lock size={6} strokeWidth={3} /> : presence === "protected" ? <Shield size={6} strokeWidth={3} /> : null}
        </span>
      ) : presence === "offline" ? (
        <span className="lc-av-dot lc-av-dot-offline" aria-hidden="true" />
      ) : null}
    </span>
  );
};

export function presenceLabel(p: Presence): string {
  return p === "online" ? "Online" : p === "away" ? "Away" : p === "safety" ? "Verified" : p === "protected" ? "Protected" : "Offline";
}
