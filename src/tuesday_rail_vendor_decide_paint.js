/**
 * Stamp Decide with KING vendor options — sku · fit · basis · price · STEP chip.
 * import() from tuesday_rail_open_paint — not on the entry graph.
 * Never a sum. Never a load-into-scene click. Lab stays lab.
 */

export const VENDOR_DECIDE_SKU_ATTR = "data-vendor-decide-sku";
export const VENDOR_DECIDE_FIT_ATTR = "data-vendor-decide-fit";
export const VENDOR_DECIDE_BASIS_ATTR = "data-vendor-decide-basis";
export const VENDOR_DECIDE_PRICE_ATTR = "data-vendor-decide-price";
export const VENDOR_DECIDE_STEP_ATTR = "data-vendor-decide-step";
export const VENDOR_DECIDE_INTERPRETER_ATTR = "data-vendor-decide-interpreter";
export const VENDOR_DECIDE_STOOD_ATTR = "data-vendor-decide-stood";
export const VENDOR_DECIDE_APPROVES_ATTR = "data-vendor-decide-approves";
export const VENDOR_DECIDE_UNREAD_ATTR = "data-vendor-decide-unread";
export const VENDOR_DECIDE_UNPROVEN_ATTR = "data-vendor-decide-unproven";
export const VENDOR_DECIDE_LAB_ATTR = "data-vendor-decide-lab";
export const VENDOR_DECIDE_PRECEDENT_ATTR = "data-vendor-decide-precedent";

const DROP = [
  VENDOR_DECIDE_SKU_ATTR,
  VENDOR_DECIDE_FIT_ATTR,
  VENDOR_DECIDE_BASIS_ATTR,
  VENDOR_DECIDE_PRICE_ATTR,
  VENDOR_DECIDE_STEP_ATTR,
  VENDOR_DECIDE_INTERPRETER_ATTR,
  VENDOR_DECIDE_STOOD_ATTR,
  VENDOR_DECIDE_APPROVES_ATTR,
  VENDOR_DECIDE_UNREAD_ATTR,
  VENDOR_DECIDE_UNPROVEN_ATTR,
  VENDOR_DECIDE_LAB_ATTR,
  VENDOR_DECIDE_PRECEDENT_ATTR,
];

function _clear(el) {
  for (const attr of DROP) el.removeAttribute(attr);
  return el;
}

export function paintDecideVendorPick(el, step) {
  if (!el || !step || step.id !== "decide") return el;
  const rec = step.vendor_decide && typeof step.vendor_decide === "object" ? step.vendor_decide : {};
  const unread = String(rec.unread || "").trim();
  const leftover = rec.unproven ? String(rec.line || "").trim() : "";
  const who = String(rec.interpreter || "").trim();
  const stood = String(rec.stood || "").trim();
  const approver = String(rec.approves || "").trim();
  const rows = Array.isArray(rec.options) ? rec.options : [];
  const skus = rows.map((row) => String((row && row.sku) || "").trim()).filter(Boolean);
  const fits = rows.map((row) => String((row && row.fit) || "").trim()).filter(Boolean);
  const basis = rows.map((row) => String((row && row.basis) || "").trim()).filter(Boolean);
  const prices = rows.map((row) => String((row && row.unit_price) || "").trim()).filter(Boolean);
  const steps = rows.map((row) => String((row && row.has_step_model) || "0").trim());
  if (unread && !leftover) {
    _clear(el);
    el.setAttribute(VENDOR_DECIDE_UNREAD_ATTR, unread);
    if (stood) el.setAttribute(VENDOR_DECIDE_STOOD_ATTR, stood);
    if (approver) el.setAttribute(VENDOR_DECIDE_APPROVES_ATTR, approver);
    el.setAttribute(VENDOR_DECIDE_LAB_ATTR, "1");
    return el;
  }
  if (leftover && !skus.length) {
    _clear(el);
    el.setAttribute(VENDOR_DECIDE_UNPROVEN_ATTR, leftover);
    if (stood) el.setAttribute(VENDOR_DECIDE_STOOD_ATTR, stood);
    if (approver) el.setAttribute(VENDOR_DECIDE_APPROVES_ATTR, approver);
    el.setAttribute(VENDOR_DECIDE_LAB_ATTR, "1");
    return el;
  }
  if (skus.length) el.setAttribute(VENDOR_DECIDE_SKU_ATTR, skus.join(" · "));
  else el.removeAttribute(VENDOR_DECIDE_SKU_ATTR);
  if (fits.length) el.setAttribute(VENDOR_DECIDE_FIT_ATTR, fits.join(" · "));
  else el.removeAttribute(VENDOR_DECIDE_FIT_ATTR);
  if (basis.length) el.setAttribute(VENDOR_DECIDE_BASIS_ATTR, [...new Set(basis)].join(" · "));
  else el.removeAttribute(VENDOR_DECIDE_BASIS_ATTR);
  if (prices.length) el.setAttribute(VENDOR_DECIDE_PRICE_ATTR, prices.join(" · "));
  else el.removeAttribute(VENDOR_DECIDE_PRICE_ATTR);
  if (steps.some((s) => s === "1")) el.setAttribute(VENDOR_DECIDE_STEP_ATTR, "chip");
  else el.setAttribute(VENDOR_DECIDE_STEP_ATTR, "0");
  if (who && who !== "0") el.setAttribute(VENDOR_DECIDE_INTERPRETER_ATTR, who);
  else el.removeAttribute(VENDOR_DECIDE_INTERPRETER_ATTR);
  if (stood) el.setAttribute(VENDOR_DECIDE_STOOD_ATTR, stood);
  else el.removeAttribute(VENDOR_DECIDE_STOOD_ATTR);
  if (approver) el.setAttribute(VENDOR_DECIDE_APPROVES_ATTR, approver);
  else el.removeAttribute(VENDOR_DECIDE_APPROVES_ATTR);
  const prec = [
    ...new Set(
      rows
        .map((row) => String((row && row.precedent && row.precedent.say) || "").trim())
        .filter(Boolean),
    ),
  ];
  if (prec.length) el.setAttribute(VENDOR_DECIDE_PRECEDENT_ATTR, prec.join(" · "));
  else el.removeAttribute(VENDOR_DECIDE_PRECEDENT_ATTR);
  el.removeAttribute(VENDOR_DECIDE_UNREAD_ATTR);
  if (leftover) el.setAttribute(VENDOR_DECIDE_UNPROVEN_ATTR, leftover);
  else el.removeAttribute(VENDOR_DECIDE_UNPROVEN_ATTR);
  el.setAttribute(VENDOR_DECIDE_LAB_ATTR, "1");
  return el;
}

export function paintRailVendorDecide(rail, payload, opts = {}) {
  const doc = opts.document || rail?.ownerDocument;
  if (!doc?.querySelector) return null;
  const raw = Array.isArray(payload && payload.steps) ? payload.steps : [];
  const decide = raw.find((s) => s && s.id === "decide");
  const cell =
    (rail && rail.querySelector && rail.querySelector('[data-tuesday-step="decide"]')) ||
    doc.querySelector('[data-tuesday-step="decide"]');
  if (!cell || !decide) return null;
  return paintDecideVendorPick(cell, decide);
}

export default { paintDecideVendorPick, paintRailVendorDecide };
