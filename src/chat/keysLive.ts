// The character sheet's keys on real Lens Core (src/chat/keys.ts). Kept apart so keys.ts stays pure.
import { aiCloudPresets, aiSetSecret, aiStatus } from "../ai/client";
import { openExternal } from "../ai/open";
import type { ChatKeys } from "./keys";

export const lensChatKeys: ChatKeys = {
  has: async (ai) => {
    if (ai === "claude") return (await aiStatus()).providers.some((p) => p.id === "claude" && p.has_key);
    if (ai === "gemini") return (await aiCloudPresets()).some((p) => p.id === "gemini" && p.has_key);
    return true;
  },
  save: async (ai, key) => {
    if (ai !== "claude" && ai !== "gemini") return;
    await aiSetSecret(ai, key.trim());
  },
  open: openExternal,
};
