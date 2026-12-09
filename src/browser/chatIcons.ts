// One outline icon set for Lens chat (2026-12-08, Campton: "make icon pack of chat more like this
// type"). Lucide line icons, no fills, round ends, in four sizes; chatPage.css draws every one with
// the same 1.75 px line whatever its size (DESIGN.md §2.3). Use these sizes for any icon in the chat
// tab, the task card, the chat box and the side pane's Chats.
export const ICON = {
  /** Inside a chip or a pill. */
  xs: 14,
  /** Rows, menus, the reply's action row. */
  sm: 16,
  /** The chat box's keys, the chat's header. */
  md: 18,
  /** Tour cards and big choices. */
  lg: 20,
} as const;

/** The line every chat icon is drawn with, in screen pixels (chatPage.css). */
export const ICON_LINE_PX = 1.75;
