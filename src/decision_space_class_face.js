/**
 * Decision Space isolation class — A/B/C/D reading, never a filter.
 *
 * Field: PDF · STP · DWG open, rows look like another bid's BOQ.
 * Recites which class. Never hides rows. Never invents a count.
 * One-file-row stays a tripwire in grain_face — never paint it.
 */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import { paintVacant } from "./ui/vacant.js";
import { WAIT_TICKET_VERSIONS_LABEL } from "./process_vocabulary.js";

export const DS_CLASS_ATTR = "data-ds-class";

export const DS_CLASS_A_LINE =
  "Same bid, other files — From: names a workbook/csv on this Open snapshot. Looking at PDF · STP · DWG does not change the list.";

export const DS_CLASS_B_LINE = "{n} row(s) dropped — key_prefix was another bid";

export const DS_CLASS_D_UNRECEIPTED_LINE =
  "{n} row(s) name a workbook/csv that is not on this pull's receipts — leftover overlay is not this bid's mint";

export const DS_CLASS_D_LEFTOVER_LINE =
  "Leftover overlay is not this bid's mint — kit leftover is not this bid's components";

/** @type {{ cls: string, line: string, pathwayId: string, buttonLabel: string }|null} */
let _last = null;

function _n(v) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * @param {{
 *   droppedForeign?: number,
 *   unreceipted?: number,
 *   leftoverSchema?: boolean,
 *   bound?: boolean,
 *   dsCount?: number,
 * }} [src]
 */
export function dsClassView(src = {}) {
  const dropped = _n(src.droppedForeign);
  if (dropped) {
    return {
      cls: "B",
      line: tr(DS_CLASS_B_LINE).replace("{n}", String(dropped)),
      pathwayId: "versions",
      buttonLabel: tr("Open Versions →"),
    };
  }
  if (src.leftoverSchema) {
    return {
      cls: "D",
      line: tr(DS_CLASS_D_LEFTOVER_LINE),
      pathwayId: "versions",
      buttonLabel: tr(WAIT_TICKET_VERSIONS_LABEL),
    };
  }
  const unread = _n(src.unreceipted);
  if (unread) {
    return {
      cls: "D",
      line: tr(DS_CLASS_D_UNRECEIPTED_LINE).replace("{n}", String(unread)),
      pathwayId: "versions",
      buttonLabel: tr("Open Versions →"),
    };
  }
  if (src.bound === false && _n(src.dsCount)) {
    return {
      cls: "C",
      line: tr("No SharePoint bind on this bid"),
      pathwayId: "files",
      buttonLabel: tr("Open Files — Bind that library →"),
    };
  }
  return {
    cls: "A",
    line: tr(DS_CLASS_A_LINE),
    pathwayId: "decision_space",
    buttonLabel: tr("Open Decision Space"),
  };
}

export function noteClassReading(view) {
  _last = view && typeof view === "object" ? { ...view } : null;
  return _last;
}

export function lastClassReading() {
  return _last ? { ..._last } : null;
}

export function clearClassReading() {
  _last = null;
}

/**
 * Paint B / D only. A stays grain + From. C stays circuit bind.
 * Always notes the class for Chat.
 * @param {HTMLElement|null} host
 * @param {ReturnType<typeof dsClassView>} view
 * @param {{ document?: Document }} [opts]
 */
export function paintDecisionClass(host, view, opts = {}) {
  const reading = noteClassReading(view);
  if (!host) return null;
  const doc = opts.document || host.ownerDocument || (typeof document !== "undefined" ? document : null);
  const prev = host.querySelector?.(`[${DS_CLASS_ATTR}]`);
  if (!reading || reading.cls === "A" || reading.cls === "C") {
    prev?.remove();
    return null;
  }
  if (!doc?.createElement) return null;
  const wrap = paintVacant({
    does: reading.line,
    basis: "honest vacant",
    pathway: pathwayButton(reading.buttonLabel, { id: reading.pathwayId }, { document: doc }),
    document: doc,
  });
  if (!wrap) return null;
  wrap.setAttribute(DS_CLASS_ATTR, reading.cls);
  wrap.style.cssText = "margin:6px 0 8px;line-height:1.45";
  if (prev) prev.replaceWith(wrap);
  else host.appendChild(wrap);
  return wrap;
}

export default {
  DS_CLASS_ATTR,
  DS_CLASS_A_LINE,
  dsClassView,
  noteClassReading,
  lastClassReading,
  clearClassReading,
  paintDecisionClass,
};
