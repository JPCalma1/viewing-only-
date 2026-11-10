/**
 * R-2 / U-4 — Decide Form is From: · Form · interpreter · named human.
 * Pure. Mill token stays. Never a % or a sum. Never an invented line.
 */
import { tr } from "./i18n.js";

export const FORM_DECIDE_LINE = "From: {from} · Form · {interpreter} — {who} Approves";

function _bit(value) {
  return String(value ?? "").trim();
}

function _fill(template, vars) {
  return String(template).replace(/\{(\w+)\}/g, (_, key) => _bit(vars[key]));
}

function _rec(step) {
  const blob = step && typeof step === "object" ? step : {};
  return blob.form_decide && typeof blob.form_decide === "object" ? blob.form_decide : {};
}

/**
 * @param {unknown} step Tuesday Decide step
 * @param {(s: string) => string} [tr_]
 * @returns {string}
 */
export function formDecideExplainLine(step, tr_ = tr) {
  const rec = _rec(step);
  const from = _bit(rec.from || rec.From);
  const interpreter = _bit(rec.interpreter);
  const who = _bit(rec.approves);
  const authored = _bit(rec.dfma_modality).toLowerCase();
  if (!from || from === "0" || !interpreter || interpreter === "0" || !who || who === "0") {
    return "";
  }
  if (authored && authored !== "form") return "";
  if (/%/.test(from) || /%/.test(interpreter) || /%/.test(who)) return "";
  const line = _fill(tr_(FORM_DECIDE_LINE), { from, interpreter, who });
  if (!line || /%/.test(line)) return "";
  return line;
}

export default { FORM_DECIDE_LINE, formDecideExplainLine };
