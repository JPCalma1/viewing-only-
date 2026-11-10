/**
 * Viewer HUD — the same as-of line Platform Command / Bid Review / RCD read.
 *
 * W2: counts agree within one pulse. Not slice B (zones) and not slice C
 * (plan underlay). Geometry unbound stays said on the line.
 */

import { tr } from "./i18n.js";
import { fetchRuntimeState, lastRuntimeState } from "./runtime_state_face.js";
import { XEOKIT_RUNTIME_AS_OF_TITLE, XEOKIT_RUNTIME_HUD_TITLE } from "./xeokit_runtime_face.js";
import {
  CANVAS_LEANS_ATTR,
  CANVAS_LEANS_EXPLAIN,
  CANVAS_LEANS_UNREAD,
  canvasLeansLine,
} from "./viewer_climb_leans.js";

export const STATE_HUD_ID = "luxon-scene-state-hud";
export const STATE_HUD_STYLE_ID = "luxon-scene-state-hud-styles";

const PANE_W =
  "min(560px, calc(100vw - var(--luxon-shell-rail-w, 380px) - 48px))";

const CSS = `
  #${STATE_HUD_ID} {
    position: fixed;
    left: calc(var(--luxon-shell-gutter, 12px) + ${PANE_W} + 8px);
    bottom: calc(var(--luxon-shell-bottom-h, 48px) + 44px);
    z-index: 4;
    max-width: min(420px, calc(100vw - ${PANE_W} - var(--luxon-shell-rail-w, 380px) - 56px));
    font-size: var(--lux-fs-sm, 0.875rem);
    color: var(--lux-text-2, #b9c1cc);
    background: rgba(22, 25, 31, 0.85);
    padding: 3px 8px;
    border-radius: 6px;
    border: 1px solid #3a4250;
    pointer-events: none;
  }
  body:not(.has-spine) #${STATE_HUD_ID} { left: 12px; }
  body:has(#luxon_legacy_panels > [id$="_panel"].visible:not(.spine-rehosted)) #${STATE_HUD_ID},
  body.luxon-work-panel-open #${STATE_HUD_ID} {
    display: none !important;
  }
`;

function _ensureStyles(doc) {
  if (!doc?.head || doc.getElementById(STATE_HUD_STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STATE_HUD_STYLE_ID;
  style.textContent = CSS;
  doc.head.appendChild(style);
}

export function paintStateHud(host, state, opts = {}) {
  const doc = opts.document || host?.ownerDocument || (typeof document !== "undefined" ? document : null);
  if (!doc) return null;
  _ensureStyles(doc);
  let el = doc.getElementById(STATE_HUD_ID);
  const line = String(state?.line || "").trim();
  if (!line) {
    el?.remove();
    return null;
  }
  if (!el) {
    el = doc.createElement("div");
    el.id = STATE_HUD_ID;
    el.dataset.runtimeStateHud = "1";
    const parent = host || doc.body;
    parent.appendChild(el);
  }
  el.replaceChildren();
  const main = doc.createElement("span");
  main.textContent = state.asOf ? `${line} · ${tr("as of")} ${state.asOf}` : line;
  el.appendChild(main);
  // After Open only — selecting a bid without a snapshot must not invent slack.
  if (opts.opened !== false) {
    const leans = state.catch && typeof state.catch === "object" ? state.catch.leans : null;
    const named = canvasLeansLine(leans);
    const slack = doc.createElement("span");
    const unread = named === CANVAS_LEANS_UNREAD;
    slack.setAttribute(CANVAS_LEANS_ATTR, unread ? "unread" : "1");
    slack.setAttribute("data-see-explain", CANVAS_LEANS_EXPLAIN);
    slack.textContent = unread ? tr(CANVAS_LEANS_UNREAD) : named;
    slack.title = unread ? tr(XEOKIT_RUNTIME_AS_OF_TITLE) : tr(XEOKIT_RUNTIME_HUD_TITLE);
    el.appendChild(doc.createTextNode(" · "));
    el.appendChild(slack);
  }
  el.title = tr(XEOKIT_RUNTIME_HUD_TITLE);
  return el;
}

export async function refreshStateHud(opts = {}) {
  const host = opts.host || null;
  const prefix = String(opts.prefix || "").trim();
  if (!prefix) {
    paintStateHud(host, null, opts);
    return null;
  }
  paintStateHud(host, lastRuntimeState(), opts);
  const fetchState = typeof opts.fetchState === "function" ? opts.fetchState : fetchRuntimeState;
  try {
    const state = await fetchState(prefix, { gatewayJson: opts.gatewayJson });
    return paintStateHud(host, state, opts);
  } catch {
    return null;
  }
}
