/**
 * One sentence from the methodology cells already on a row or a trace.
 * Screens do not reclassify coverage or treat rcd_group as applicability.
 */
import { tr } from "./i18n.js";
import { parseBidPrefixForViewer } from "./versions_bid_helpers.js";

function text(value) {
  return String(value ?? "").trim();
}

function sameBid(left, right) {
  const a = parseBidPrefixForViewer(left);
  const b = parseBidPrefixForViewer(right);
  if (!a?.project || !b?.project) return left === right;
  return a.project === b.project && String(a.bid || "") === String(b.bid || "");
}

function coverageSentence(coverage) {
  if (coverage === "contract_linked") return tr("Contract coverage is linked.");
  if (coverage === "legacy") return tr("Contract coverage is legacy.");
  if (coverage === "not_applicable") return tr("Contract coverage is not applicable.");
  if (coverage === "unsupported") return tr("Contract coverage is unsupported.");
  return tr("Contract coverage is unresolved.");
}

function reasonSentence(reason) {
  if (reason === "unknown_instance") return tr("Component is not on the methodology record.");
  if (reason === "no_methodology_record") return tr("No methodology record for this bid.");
  if (reason === "methodology_record_unreadable") return tr("Methodology records for this bid could not be read.");
  if (reason === "conflicting_evidence_basis") return tr("Two readings disagree. Neither is chosen.");
  if (reason === "other_bid") return tr("This reading is for another bid.");
  if (reason === "no_instance_identity") return tr("No instance identity on this record.");
  if (reason === "missing_evidence") return tr("Evidence for this record is missing.");
  if (reason === "no_contract_version") return tr("This record has no contract version.");
  return reason;
}

/**
 * @param {Record<string, unknown>|null|undefined} row
 * @param {{ activePrefix?: string }} [opts]
 */
export function methodologySurfaceLine(row, opts = {}) {
  const coverage = text(row?.methodology_coverage);
  if (!coverage) return "";
  const active = text(opts?.activePrefix);
  const owned = text(row?.methodology_prefix);
  if (active && owned && !sameBid(active, owned)) {
    return tr("This reading is for another bid.");
  }
  const bits = [coverageSentence(coverage)];
  const reason = text(row?.methodology_coverage_reason);
  if (reason) bits.push(reasonSentence(reason));
  const subject = text(row?.methodology_applicability || row?.methodology_subject);
  if (subject) bits.push(tr("Applies to {subject}").replace("{subject}", subject));
  const authorizedSubject = text(row?.methodology_authorized_subject);
  if (authorizedSubject && authorizedSubject !== subject) {
    bits.push(tr("Authorized basis applies to {subject}").replace("{subject}", authorizedSubject));
  } else if (text(row?.methodology_authorized) === "authorized") {
    bits.push(tr("Authorized basis is recorded."));
  }
  const proposed = text(row?.methodology_proposed);
  if (proposed) bits.push(tr("Proposed basis: {basis}").replace("{basis}", proposed));
  const source = text(row?.methodology_source);
  const revision = text(row?.methodology_source_revision);
  if (source || revision) bits.push([source, revision && `rev ${revision}`].filter(Boolean).join(" "));
  if (text(row?.methodology_assessment_complete) === "false") {
    bits.push(tr("Not fully assessed."));
    const recovery = text(row?.methodology_recovery);
    if (recovery) bits.push(recovery);
  }
  if (text(row?.methodology_review_required) === "true") {
    bits.push(tr("Review required"));
    const why = text(row?.methodology_review_reason);
    if (why && why !== reason) bits.push(why);
  }
  const next = text(row?.methodology_next);
  if (next) bits.push(tr(next));
  return bits.join(" · ");
}
