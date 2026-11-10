/**
 * R-1 / STAGE_DOD pathway — unread Formless pick carries Feed → {place}.
 * Pure. Joined pick has no want. Never a % or a sum.
 */
import { tr } from "./i18n.js";
import { formlessPickExplainLine, formlessPickJoinedLine } from "./formless_pick_explain.js";
import { PATH_FEED, VOLUME_DOORS } from "./volume_pathway.js";

function _bit(value) {
  return String(value ?? "").trim();
}

function _fill(template, vars) {
  return String(template).replace(/\{(\w+)\}/g, (_, key) => _bit(vars[key]));
}

function _pick(step) {
  const blob = step && typeof step === "object" ? step : {};
  return blob.formless_pick && typeof blob.formless_pick === "object" ? blob.formless_pick : {};
}

/**
 * Feed door for an unread Formless pick that already names a place.
 * @param {unknown} step
 * @param {(s: string) => string} [tr_]
 * @returns {{ door: string, panelId: string, place: string, label: string }|null}
 */
export function formlessPickPathwayRow(step, tr_ = tr) {
  const explain = formlessPickExplainLine(step, tr_);
  if (!explain || /%/.test(explain)) return null;
  if (formlessPickJoinedLine(step, tr_)) return null;
  const place = _bit(_pick(step).place);
  if (!place || place === "0" || /%/.test(place)) return null;
  const spec = VOLUME_DOORS.Feed;
  const label = _fill(tr_(PATH_FEED), { place });
  if (!label || /%/.test(label)) return null;
  return { door: spec.door, panelId: spec.panelId, place, label };
}

export default { formlessPickPathwayRow };
