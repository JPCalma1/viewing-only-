/**
 * Three-pane layout — sealed before any code (app/docs/THREE_PANE_LAYOUT.md, phase 0).
 * Left: where am I. Middle: what am I working on. Right: what is waiting for me.
 * Not "workspace" — that word is the SharePoint library (WORKSPACE_FEED_*).
 */

/** Shell id on the existing per-person layout switch (`src/shell_pref.js`). */
export const THREE_PANE_SHELL_ID = "panes";

/** Panes is a layout of the spine shell: data-spine stays "1"; only this attribute differs. */
export const THREE_PANE_LAYOUT_ATTR = "data-layout";

/** The one existing read behind Waiting for you — no new endpoint. */
export const THREE_PANE_RIGHT_SOURCE = "/v1/runtime/awaits-me";

export const THREE_PANE_FACE =
  "Left: the four stages, this bid and More. Middle: the stage you are on, with the 3D viewer at full fidelity. Right: Waiting for you, then chat.";

export const THREE_PANE_BRIDGE =
  "Move, never rebuild: every element is an existing one in a new place, with the same data and the same buttons. Waiting for you is the Platform Command glance moved — it counts and links, never approves; not a second dashboard. One switch, always a way back to spine.";

export const THREE_PANE_RIGHT_TITLE = "Waiting for you";
