/**
 * Open Form pick from extract_parts — source · lane · place · basis.
 * import() from paintRailOpen. Not on the entry graph.
 */
import { stampFormDecideExplain } from "./tuesday_rail_form_decide_explain_paint.js";
export const FORM_SOURCE_ATTR = "data-form-source";
export const FORM_LANE_ATTR = "data-form-lane";
export const FORM_PLACE_ATTR = "data-form-place";
export const FORM_BASIS_ATTR = "data-form-basis";
export const FFF_SOURCE_ATTR = "data-fff-source";
export const FFF_INTERFACES_ATTR = "data-fff-interfaces";
export const FFF_GEOMETRY_ATTR = "data-fff-geometry";

export const FORM_FROM_ATTR = "data-form-from";
export const FORM_INTERPRETER_ATTR = "data-form-interpreter";
export const FORM_STOOD_ATTR = "data-form-stood";
export const FORM_AUTHORED_ATTR = "data-form-authored";
export const FORM_APPROVES_ATTR = "data-form-approves";
export const FORM_BOQ_LINE_ATTR = "data-form-boq-line";
export const FORM_BOQ_QTY_ATTR = "data-form-boq-qty";
export const FORM_BOQ_UNIT_ATTR = "data-form-boq-unit";
export const FORM_BOQ_RATE_ATTR = "data-form-boq-rate";
export const FORM_BOQ_UNREAD_ATTR = "data-form-boq-unread";
export const FORM_BOQ_LAB_ATTR = "data-form-boq-lab";
export const FORM_BOQ_SOURCE_ATTR = "data-form-boq-source";
export const FORM_BOQ_JOIN_ATTR = "data-form-boq-basis";

export function paintDecideFormPick(el, step) {
  if (!el || !step || step.id !== "decide") return el;
  const rec = step.form_decide && typeof step.form_decide === "object" ? step.form_decide : {};
  const src = String(rec.from || rec.From || "").trim();
  const lane = String(rec.lane || "").trim();
  const place = String(rec.place || "").trim();
  const who = String(rec.interpreter || "").trim();
  const stood = String(rec.stood || "").trim();
  const authored = String(rec.dfma_modality || "").trim();
  const approver = String(rec.approves || "").trim();
  if (src && src !== "0") el.setAttribute(FORM_FROM_ATTR, src);
  else el.removeAttribute(FORM_FROM_ATTR);
  if (lane && lane !== "0") el.setAttribute(FORM_LANE_ATTR, lane);
  else el.removeAttribute(FORM_LANE_ATTR);
  if (place && place !== "0") el.setAttribute(FORM_PLACE_ATTR, place);
  else el.removeAttribute(FORM_PLACE_ATTR);
  if (who && who !== "0") el.setAttribute(FORM_INTERPRETER_ATTR, who);
  else el.removeAttribute(FORM_INTERPRETER_ATTR);
  if (stood && stood !== "0") el.setAttribute(FORM_STOOD_ATTR, stood);
  else el.removeAttribute(FORM_STOOD_ATTR);
  if (authored && authored !== "0") el.setAttribute(FORM_AUTHORED_ATTR, authored);
  else el.removeAttribute(FORM_AUTHORED_ATTR);
  if (approver && approver !== "0") el.setAttribute(FORM_APPROVES_ATTR, approver);
  else el.removeAttribute(FORM_APPROVES_ATTR);
  stampFormDecideExplain(el, step, { document: el.ownerDocument });
  return el;
}

export function paintRailFormDecide(rail, payload, opts = {}) {
  const doc = opts.document || rail?.ownerDocument;
  if (!doc?.querySelector) return null;
  const raw = Array.isArray(payload && payload.steps) ? payload.steps : [];
  const decide = raw.find((s) => s && s.id === "decide");
  const cell =
    (rail && rail.querySelector && rail.querySelector('[data-tuesday-step="decide"]')) ||
    doc.querySelector('[data-tuesday-step="decide"]');
  if (!cell || !decide) return null;
  return paintDecideFormPick(cell, decide);
}

export function paintVolumeFormQuote(el, vol, kind) {
  if (!el || !kind) return el;
  const rec = vol && vol.form && typeof vol.form === "object" ? vol.form : {};
  const src = String(rec.source || "").trim();
  const lane = String(rec.lane || "").trim();
  const place = String(rec.place || "").trim();
  const dest = String(rec.dest || "").trim();
  const flagOff = String(rec.flag_off || rec.line || "").trim();
  const destRefused = String(rec.dest_refused || "").trim();
  const srcAttr = `data-${kind}-volume-form-source`;
  const laneAttr = `data-${kind}-volume-form-lane`;
  const placeAttr = `data-${kind}-volume-form-place`;
  const destAttr = `data-${kind}-volume-form-dest`;
  const flagAttr = `data-${kind}-volume-form-flag-off`;
  const refusedAttr = `data-${kind}-volume-form-dest-refused`;
  const landedAttr = `data-${kind}-volume-form-landed`;
  if (src && src !== "0") el.setAttribute(srcAttr, src);
  else el.removeAttribute(srcAttr);
  if (lane && lane !== "0") el.setAttribute(laneAttr, lane);
  else el.removeAttribute(laneAttr);
  if (place && place !== "0") el.setAttribute(placeAttr, place);
  else el.removeAttribute(placeAttr);
  if (dest && dest !== "0") el.setAttribute(destAttr, dest);
  else el.removeAttribute(destAttr);
  if (flagOff && flagOff !== "0") el.setAttribute(flagAttr, flagOff);
  else el.removeAttribute(flagAttr);
  if (destRefused && destRefused !== "0") el.setAttribute(refusedAttr, destRefused);
  else el.removeAttribute(refusedAttr);
  el.removeAttribute(landedAttr);
  return el;
}

export function paintOpenFormPick(el, step) {
  if (!el || !step || step.id !== "open") return el;
  const pick = step.form_pick && typeof step.form_pick === "object" ? step.form_pick : {};
  const source = String(pick.source || "").trim();
  const lane = String(pick.lane || "").trim();
  const place = String(pick.place || "").trim();
  const basis = String(pick.basis || "").trim();
  const fffSource = String(step.fff_source || "").trim();
  const interfaces = String(step.extract_interface_line || "").trim();
  const geometry = String(step.extract_geometry_line || "").trim();
  const boq = pick.boq && typeof pick.boq === "object" ? pick.boq : {};
  const line = String(boq.boq_line_id || "").trim();
  const qty = String(boq.qty || "").trim();
  const unit = String(boq.unit || "").trim();
  const rate = String(boq.unit_rate || "").trim();
  const unread = String(pick.boq_unread || "").trim();
  const lab = String(boq.lab || "").trim();
  const workbook = String(boq.source_workbook || "").trim();
  const joinBasis = String(boq.basis || "").trim();
  if (source && source !== "0") el.setAttribute(FORM_SOURCE_ATTR, source);
  else el.removeAttribute(FORM_SOURCE_ATTR);
  if (lane && lane !== "0") el.setAttribute(FORM_LANE_ATTR, lane);
  else el.removeAttribute(FORM_LANE_ATTR);
  if (place && place !== "0") el.setAttribute(FORM_PLACE_ATTR, place);
  else el.removeAttribute(FORM_PLACE_ATTR);
  if (basis && basis !== "0") el.setAttribute(FORM_BASIS_ATTR, basis);
  else el.removeAttribute(FORM_BASIS_ATTR);
  if (fffSource && fffSource !== "0") el.setAttribute(FFF_SOURCE_ATTR, fffSource);
  else el.removeAttribute(FFF_SOURCE_ATTR);
  if (interfaces && interfaces !== "0") el.setAttribute(FFF_INTERFACES_ATTR, interfaces);
  else el.removeAttribute(FFF_INTERFACES_ATTR);
  if (geometry && geometry !== "0") el.setAttribute(FFF_GEOMETRY_ATTR, geometry);
  else el.removeAttribute(FFF_GEOMETRY_ATTR);
  if (line && line !== "0") el.setAttribute(FORM_BOQ_LINE_ATTR, line);
  else el.removeAttribute(FORM_BOQ_LINE_ATTR);
  if (qty && qty !== "0") el.setAttribute(FORM_BOQ_QTY_ATTR, qty);
  else el.removeAttribute(FORM_BOQ_QTY_ATTR);
  if (unit && unit !== "0") el.setAttribute(FORM_BOQ_UNIT_ATTR, unit);
  else el.removeAttribute(FORM_BOQ_UNIT_ATTR);
  if (rate && rate !== "0") el.setAttribute(FORM_BOQ_RATE_ATTR, rate);
  else el.removeAttribute(FORM_BOQ_RATE_ATTR);
  if (unread && unread !== "0") el.setAttribute(FORM_BOQ_UNREAD_ATTR, unread);
  else el.removeAttribute(FORM_BOQ_UNREAD_ATTR);
  if (lab && lab !== "0") el.setAttribute(FORM_BOQ_LAB_ATTR, lab);
  else el.removeAttribute(FORM_BOQ_LAB_ATTR);
  if (workbook && workbook !== "0") el.setAttribute(FORM_BOQ_SOURCE_ATTR, workbook);
  else el.removeAttribute(FORM_BOQ_SOURCE_ATTR);
  if (joinBasis && joinBasis !== "0") el.setAttribute(FORM_BOQ_JOIN_ATTR, joinBasis);
  else el.removeAttribute(FORM_BOQ_JOIN_ATTR);
  return el;
}

export default { paintDecideFormPick, paintOpenFormPick, paintRailFormDecide, paintVolumeFormQuote };
