/**
 * Loop HUD on the canvas (TARGET_STATE P9 · SPF-3b).
 *
 * Four cells — Pull · Process · Approve · Return — each with its as-of
 * and a pathway to the panel that owns it. Reads GET loop-turns. Never
 * POST. Yellow still owns the click. A turn that never happened has no
 * fake time and no em-dash.
 *
 * Mounted from the scene boot path (`xeokit_viewer_boot.js` · scene
 * chunk), never from the entry.
 */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import { resolveBidApiPrefix } from "./bid_api_prefix.js";
import { subscribe as subscribeBus } from "./event_bus.js";
import { TOPICS } from "./event_topics.js";
import { bidContext } from "./state/stores.js";
import { fetchLoopTurns } from "./loop_turns_fetch.js";

export const LOOP_HUD_ID = "luxon-loop-hud";
export const LOOP_HUD_STYLE_ID = "luxon-loop-hud-styles";
export const LOOP_TURN_KEYS = ["pull", "process", "approve", "return"];

export const LOOP_TURN_LABEL = Object.freeze({
  pull: "Pull",
  process: "Process",
  approve: "Approve",
  return: "Return",
});

export const LOOP_TURN_PANEL = Object.freeze({
  pull: "versions",
  process: "versions",
  approve: "decision_space",
  return: "withdraw",
});

export const LOOP_TURN_PATHWAY = Object.freeze({
  pull: "Open Versions →",
  process: "Process in Versions →",
  approve: "Open Decision Space →",
  return: "Return to SharePoint →",
});

const CSS = `
  #${LOOP_HUD_ID} {
    position: fixed;
    left: calc(var(--luxon-shell-left-w, 0px) + 12px);
    right: auto;
    bottom: calc(var(--luxon-shell-bottom-h, 48px) + 12px);
    z-index: 5;
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    max-width: min(520px, calc(100vw - var(--luxon-shell-rail-w, 380px) - 36px));
    pointer-events: auto;
  }
  #${LOOP_HUD_ID} .loop-hud-cell {
    min-width: 7.5rem;
    padding: 4px 8px;
    border-radius: 6px;
    border: 1px solid #3a4250;
    background: rgba(22, 25, 31, 0.88);
    color: var(--lux-text-2, #b9c1cc);
    font-size: var(--lux-fs-sm, 0.875rem);
  }
  #${LOOP_HUD_ID} .loop-hud-cell__name {
    display: block;
    font-weight: 700;
    color: var(--lux-text, #e8edf4);
  }
  #${LOOP_HUD_ID} .loop-hud-cell__asof {
    display: block;
    margin: 2px 0 0;
  }
`;

function _ensureStyles(doc) {
  if (!doc?.head || doc.getElementById(LOOP_HUD_STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = LOOP_HUD_STYLE_ID;
  style.textContent = CSS;
  doc.head.appendChild(style);
}

export function loopTurnAsOf(turn) {
  if (!turn || typeof turn !== "object") return "";
  const at = String(turn.at || "").trim();
  const rev = String(turn.as_of_revision || "").trim();
  if (at && rev) return `${at} · ${rev}`;
  return at || rev;
}

export function paintLoopHud(host, payload, opts = {}) {
  const doc = opts.document || host?.ownerDocument || (typeof document !== "undefined" ? document : null);
  if (!doc) return null;
  _ensureStyles(doc);
  let el = doc.getElementById(LOOP_HUD_ID);
  if (!el) {
    el = doc.createElement("div");
    el.id = LOOP_HUD_ID;
    el.setAttribute("data-loop-hud", "1");
    el.setAttribute("aria-label", tr("Loop turns"));
    const parent = host || doc.body;
    parent.appendChild(el);
  }
  el.replaceChildren();
  const pack = payload && typeof payload === "object" ? payload : {};
  for (const key of LOOP_TURN_KEYS) {
    const cell = doc.createElement("div");
    cell.className = "loop-hud-cell";
    cell.setAttribute("data-loop-turn", key);
    const name = doc.createElement("span");
    name.className = "loop-hud-cell__name";
    name.textContent = tr(LOOP_TURN_LABEL[key]);
    cell.appendChild(name);
    const turn = pack[key];
    const asOf = loopTurnAsOf(turn);
    if (asOf) {
      const line = doc.createElement("span");
      line.className = "loop-hud-cell__asof";
      line.textContent = asOf;
      cell.appendChild(line);
    }
    cell.appendChild(
      pathwayButton(tr(LOOP_TURN_PATHWAY[key]), { id: LOOP_TURN_PANEL[key] }, { quiet: true }),
    );
    el.appendChild(cell);
  }
  return el;
}

let _bound = false;

export async function refreshLoopHud(opts = {}) {
  const host = opts.host || null;
  const prefix = resolveBidApiPrefix(opts.prefix || opts.getPrefix);
  const fetchTurns = typeof opts.fetchTurns === "function" ? opts.fetchTurns : fetchLoopTurns;
  let payload = { kind: "loop_turns.v1" };
  if (prefix) {
    try {
      payload = await fetchTurns(prefix, opts);
    } catch {
      payload = { kind: "loop_turns.v1" };
    }
  }
  return paintLoopHud(host, payload, opts);
}

export function mountLoopHud(opts = {}) {
  const doc = opts.document || (typeof document !== "undefined" ? document : null);
  if (!doc) return { refresh: async () => null, el: null };
  const el = paintLoopHud(opts.host || doc.body, { kind: "loop_turns.v1" }, { document: doc });
  const refresh = () => refreshLoopHud({ ...opts, document: doc, host: el?.parentElement || opts.host });
  if (!_bound) {
    _bound = true;
    try {
      subscribeBus(TOPICS.SCENE_CHANGED, () => {
        void refresh();
      });
      subscribeBus(TOPICS.VIEWER_GEOMETRY_CHANGED, () => {
        void refresh();
      });
      subscribeBus(TOPICS.INGEST_ROW_ADDED, () => {
        void refresh();
      });
      subscribeBus(TOPICS.DECISION_ROW_ADDED, () => {
        void refresh();
      });
    } catch {
      /* bus optional in tests */
    }
    try {
      bidContext.subscribe?.(() => {
        void refresh();
      });
    } catch {
      /* store optional */
    }
  }
  void refresh();
  return { refresh, el };
}

export function _resetLoopHudBoundForTests() {
  _bound = false;
}
