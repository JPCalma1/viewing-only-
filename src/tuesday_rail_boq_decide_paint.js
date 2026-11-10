/**
 * Stamp Decide with joined KING BOQ seed — From · code · qty · Form stands.
 * import() from tuesday_rail_open_paint — not on the entry graph.
 * Never a sum. Lab stays lab.
 */

export const BOQ_DECIDE_FROM_ATTR = "data-boq-decide-from";
export const BOQ_DECIDE_PLACE_ATTR = "data-boq-decide-place";
export const BOQ_DECIDE_INTERPRETER_ATTR = "data-boq-decide-interpreter";
export const BOQ_DECIDE_QTY_ATTR = "data-boq-decide-qty";
export const BOQ_DECIDE_CODE_ATTR = "data-boq-decide-code";
export const BOQ_DECIDE_STOOD_ATTR = "data-boq-decide-stood";
export const BOQ_DECIDE_APPROVES_ATTR = "data-boq-decide-approves";
export const BOQ_DECIDE_UNREAD_ATTR = "data-boq-decide-unread";
export const BOQ_DECIDE_REVIEW_ATTR = "data-boq-decide-review";
export const BOQ_DECIDE_LAB_ATTR = "data-boq-decide-lab";

const DROP = [
  BOQ_DECIDE_FROM_ATTR,
  BOQ_DECIDE_PLACE_ATTR,
  BOQ_DECIDE_INTERPRETER_ATTR,
  BOQ_DECIDE_QTY_ATTR,
  BOQ_DECIDE_CODE_ATTR,
  BOQ_DECIDE_STOOD_ATTR,
  BOQ_DECIDE_APPROVES_ATTR,
  BOQ_DECIDE_UNREAD_ATTR,
  BOQ_DECIDE_REVIEW_ATTR,
  BOQ_DECIDE_LAB_ATTR,
];

function _clear(el) {
  for (const attr of DROP) el.removeAttribute(attr);
  return el;
}

export function paintDecideBoqPick(el, step) {
  if (!el || !step || step.id !== "decide") return el;
  const rec = step.boq_decide && typeof step.boq_decide === "object" ? step.boq_decide : {};
  const unread = String(rec.unread || "").trim();
  const src = String(rec.from || rec.From || "").trim();
  const place = String(rec.place || "").trim();
  const who = String(rec.interpreter || "").trim();
  const stood = String(rec.stood || "").trim();
  const approver = String(rec.approves || "").trim();
  const rows = Array.isArray(rec.lines) ? rec.lines : [];
  const qtys = rows.map((row) => String((row && row.qty) || "").trim()).filter(Boolean);
  const codes = rows.map((row) => String((row && row.code) || "").trim()).filter(Boolean);
  if (unread) {
    _clear(el);
    el.setAttribute(BOQ_DECIDE_UNREAD_ATTR, unread);
    if (stood) el.setAttribute(BOQ_DECIDE_STOOD_ATTR, stood);
    if (approver) el.setAttribute(BOQ_DECIDE_APPROVES_ATTR, approver);
    el.setAttribute(BOQ_DECIDE_LAB_ATTR, "1");
    return el;
  }
  if (src && src !== "0") el.setAttribute(BOQ_DECIDE_FROM_ATTR, src);
  else el.removeAttribute(BOQ_DECIDE_FROM_ATTR);
  if (place && place !== "0") el.setAttribute(BOQ_DECIDE_PLACE_ATTR, place);
  else el.removeAttribute(BOQ_DECIDE_PLACE_ATTR);
  if (who && who !== "0") el.setAttribute(BOQ_DECIDE_INTERPRETER_ATTR, who);
  else el.removeAttribute(BOQ_DECIDE_INTERPRETER_ATTR);
  if (qtys.length) el.setAttribute(BOQ_DECIDE_QTY_ATTR, qtys.join(" · "));
  else el.removeAttribute(BOQ_DECIDE_QTY_ATTR);
  if (codes.length) el.setAttribute(BOQ_DECIDE_CODE_ATTR, codes.join(" · "));
  else el.removeAttribute(BOQ_DECIDE_CODE_ATTR);
  if (stood) el.setAttribute(BOQ_DECIDE_STOOD_ATTR, stood);
  else el.removeAttribute(BOQ_DECIDE_STOOD_ATTR);
  if (approver) el.setAttribute(BOQ_DECIDE_APPROVES_ATTR, approver);
  else el.removeAttribute(BOQ_DECIDE_APPROVES_ATTR);
  const review = String(rec.review_say || "").trim();
  if (review) el.setAttribute(BOQ_DECIDE_REVIEW_ATTR, review);
  else el.removeAttribute(BOQ_DECIDE_REVIEW_ATTR);
  el.removeAttribute(BOQ_DECIDE_UNREAD_ATTR);
  el.setAttribute(BOQ_DECIDE_LAB_ATTR, "1");
  return el;
}

export function paintRailBoqDecide(rail, payload, opts = {}) {
  const doc = opts.document || rail?.ownerDocument;
  if (!doc?.querySelector) return null;
  const raw = Array.isArray(payload && payload.steps) ? payload.steps : [];
  const decide = raw.find((s) => s && s.id === "decide");
  const cell =
    (rail && rail.querySelector && rail.querySelector('[data-tuesday-step="decide"]')) ||
    doc.querySelector('[data-tuesday-step="decide"]');
  if (!cell || !decide) return null;
  return paintDecideBoqPick(cell, decide);
}

export default { paintDecideBoqPick, paintRailBoqDecide };
