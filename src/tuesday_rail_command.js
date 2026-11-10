/** Tuesday Command board — this walk's artefacts. Not a twin dashboard. */

import {
  ARTEFACT_COMPUTE_LINE,
  ARTEFACT_DECIDE_LINE,
  ARTEFACT_OPEN_LINE,
  ARTEFACT_PACK_LINE,
} from "./command_artefact_problems.js";
import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import { volumeFaceLine } from "./volume_reader.js";

export const COMMAND_COMPUTE = "Command compute";
export const PACK_PATH = "Open Return →";
export const PACK_PATH_ATTR = "data-pack-path";
export const VOLUME_ATTR = "data-event-volume";
export const VOLUME_EMPTY_ATTR = "data-event-volume-empty";
export const VOLUME_PLACE_ATTR = "data-event-volume-place";
export const VOLUME_ENVELOPE_ATTR = "data-event-volume-envelope";
export const VOLUME_PATH_ATTR = "data-volume-path";
export const VOLUME_LINE_ATTR = "data-event-volume-line";

let _volumeState = null;

/** Last GET /v1/runtime/state.catch used on this walk's Command board. */
export function clearCommandVolume() {
  _volumeState = null;
}

/**
 * @param {{ catch?: { volumes?: { line?: string, present?: boolean, nodes?: object[] } } }|null|undefined} state
 */
export function commandVolumeLine(state) {
  const catchBlock = state && state.catch && typeof state.catch === "object" ? state.catch : null;
  const vol = catchBlock && catchBlock.volumes && typeof catchBlock.volumes === "object"
    ? catchBlock.volumes
    : null;
  const line = vol && String(vol.line || "").trim() ? String(vol.line) : "";
  return line && !/%/.test(line) ? line : "";
}

/**
 * Recite leftover FFF on the named volume. No place — no run. Never Form 0.
 * @param {HTMLElement|null|undefined} host
 * @param {object|null|undefined} state
 * @param {{ document?: Document }} [opts]
 */
export function paintCommandVolume(host, state, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument;
  if (!doc?.createElement) return null;
  if (state && typeof state === "object") _volumeState = state;
  const use = state && typeof state === "object" ? state : _volumeState;
  const line = commandVolumeLine(use);
  let el = host.querySelector(`[${VOLUME_ATTR}]`);
  if (!line) {
    el?.remove();
    return null;
  }
  if (!el) {
    el = doc.createElement("p");
    el.setAttribute(VOLUME_ATTR, "1");
    el.className = "event-volume-line";
    host.appendChild(el);
  }
  const vol = use && use.catch && use.catch.volumes && typeof use.catch.volumes === "object"
    ? use.catch.volumes
    : null;
  const first = vol && Array.isArray(vol.nodes) ? vol.nodes[0] : null;
  const present = Boolean(vol && vol.present && first);
  el.setAttribute(VOLUME_EMPTY_ATTR, present ? "0" : "1");
  if (present) {
    el.setAttribute(VOLUME_PLACE_ATTR, String(first.name || ""));
    const env = first.envelope && typeof first.envelope === "object" ? first.envelope : null;
    const kind = env && env.present ? String(env.kind || "").trim() : "";
    el.setAttribute(
      VOLUME_ENVELOPE_ATTR,
      kind === "typical" || kind === "authored" ? kind : "unread",
    );
  } else {
    el.removeAttribute(VOLUME_PLACE_ATTR);
    el.removeAttribute(VOLUME_ENVELOPE_ATTR);
  }
  el.setAttribute(VOLUME_LINE_ATTR, line);
  el.textContent = volumeFaceLine(line);
  // A named volume with slack is a next click, not a read-only line. No place
  // yet means the rooms are still in the finish schedule — that door is RCD.
  const door = present ? "decision_space" : "rcd";
  const label = present ? tr("Open Decision Space →") : tr("Open the intent folder (RCD) →");
  const path = pathwayButton(label, { id: door }, { document: doc });
  if (path) {
    path.setAttribute(VOLUME_PATH_ATTR, "1");
    el.appendChild(path);
  }
  return el;
}

const TITLES = Object.freeze({
  "artefact:compute": ARTEFACT_COMPUTE_LINE,
  "artefact:open": ARTEFACT_OPEN_LINE,
  "artefact:decide": ARTEFACT_DECIDE_LINE,
  "artefact:pack": ARTEFACT_PACK_LINE,
});

export function commandProblemsFromRail(payload) {
  const pack = payload && typeof payload === "object" ? payload : {};
  const raw = Array.isArray(pack.steps) ? pack.steps : [];
  const byId = new Map(raw.filter((s) => s && s.id).map((s) => [s.id, s]));
  const open = byId.get("open") || {};
  const process = byId.get("process") || {};
  const seen = new Set();
  const rows = [];
  for (const src of [open.problems, process.problems]) {
    for (const row of Array.isArray(src) ? src : []) {
      const id = String(row?.id || "").trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      rows.push(row);
    }
  }
  const asOf = String(process.as_of || open.as_of || "").trim();
  return { rows, asOf };
}

export function paintTuesdayCommand(host, payload, opts = {}) {
  const doc = opts.document || host?.ownerDocument || (typeof document !== "undefined" ? document : null);
  if (!doc) return null;
  const hosted =
    host &&
    host !== doc.body &&
    typeof host.getAttribute === "function" &&
    host.getAttribute("data-role") === "tuesday-command"
      ? host
      : null;
  let el = hosted || doc.querySelector("[data-role='tuesday-command']");
  if (!el) {
    el = doc.createElement("section");
    el.setAttribute("data-role", "tuesday-command");
    el.setAttribute("aria-label", tr("Platform Command"));
    (host || doc.body).appendChild(el);
  }
  el.replaceChildren();
  const { rows, asOf } = commandProblemsFromRail(payload);
  // WELL 12: Decide is the earlier verb. Pack gets the click only after Approve
  // drops decide — never a second yellow, never a Return door beside Decide.
  const hasDecide = rows.some((row) => String(row.id || "") === "artefact:decide");
  for (const row of rows) {
    const kind = String(row.id || "").replace(/^artefact:/, "");
    if (!kind) continue;
    const p = doc.createElement("p");
    p.setAttribute("data-artefact", kind);
    p.textContent = tr(TITLES[row.id] || row.id);
    if (kind === "pack" && !hasDecide) {
      const path = pathwayButton(tr(PACK_PATH), { id: "withdraw" }, { document: doc });
      if (path) {
        path.setAttribute(PACK_PATH_ATTR, "1");
        p.appendChild(path);
      }
    }
    el.appendChild(p);
  }
  if (asOf) {
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.setAttribute("data-role", "tuesday-command-compute");
    btn.setAttribute("data-receipt", asOf);
    btn.setAttribute("title", `${tr(COMMAND_COMPUTE)} · μ ${asOf}`);
    btn.textContent = tr(COMMAND_COMPUTE);
    el.appendChild(btn);
  }
  paintCommandVolume(el, opts.state, { document: doc });
  return el;
}
