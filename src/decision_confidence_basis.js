/**
 * Decision Space confidence + basis (TARGET_STATE P8 · SPF-2).
 *
 * Where a confidence is shown, the interpreter and evidence sit beside it.
 * If that interpreter's calibration bucket is staged (n_decided < 30), the
 * face paints ◌ unscored — never a percent. A numeric confidence with no
 * interpreter is no_basis.
 */

import { tr } from "./i18n.js";

function _ratio(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return n.toFixed(2);
}

function _confidenceOf(entry) {
  const raw = entry && entry.confidence;
  if (raw == null || raw === "") return null;
  return _ratio(raw);
}

function _interpreterOf(entry) {
  return String((entry && entry.interpreter) || "").trim();
}

function _evidenceOf(entry) {
  return String((entry && entry.source_status) || "").trim();
}

/** True when this interpreter has no scored bucket yet. */
export function interpreterBucketStaged(interpreter, calibration) {
  const name = String(interpreter || "").trim();
  if (!name) return true;
  const buckets = Array.isArray(calibration?.buckets) ? calibration.buckets : [];
  const mine = buckets.filter((b) => String(b?.interpreter || "").trim() === name);
  if (!mine.length) return true;
  return mine.every((b) => Boolean(b.staged) || Number(b.n_decided) < 30);
}

/**
 * One chip: ratio · interpreter · evidence, or ◌ unscored · basis.
 * Never a percent. Never a bare number.
 */
export function decisionConfidenceWithBasis(entry, calibration) {
  const e = entry && typeof entry === "object" ? entry : {};
  const interpreter = _interpreterOf(e);
  const evidence = _evidenceOf(e);
  const ratio = _confidenceOf(e);
  if (calibration && calibration.unread) {
    const basis = interpreter || tr("No basis given");
    const bits = [`◌ ${tr("could not read")}`, basis];
    if (evidence) bits.push(evidence);
    return bits.join(" · ");
  }
  if (!interpreter) {
    if (ratio == null) return "—";
    return `◌ ${tr("unscored")} · ${tr("No basis given")}${evidence ? ` · ${evidence}` : ""}`;
  }
  const basis = [interpreter, evidence].filter(Boolean).join(" · ");
  if (interpreterBucketStaged(interpreter, calibration)) {
    return `◌ ${tr("unscored")} · ${basis}`;
  }
  if (ratio == null) return `— · ${basis}`;
  return `${ratio} · ${basis}`;
}

export default { decisionConfidenceWithBasis, interpreterBucketStaged };
