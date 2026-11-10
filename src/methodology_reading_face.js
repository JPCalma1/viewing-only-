/**
 * Decision Space reads the shared methodology assessment.
 * The screen does not derive a second engineering state.
 */
import { tr } from "./i18n.js";
import { renderIssuedEvidence } from "./why_result_evidence.js";
import { pathwayButton } from "./pathway_button.js";

function coverageSentence(coverage) {
  if (coverage === "contract_linked") return tr("Contract coverage is linked.");
  if (coverage === "legacy") return tr("Contract coverage is legacy.");
  if (coverage === "not_applicable") return tr("Contract coverage is not applicable.");
  return tr("Contract coverage is unresolved.");
}

/** Paint the trace's methodology reading. No-op when the trace has none. */
export function renderMethodologyReading(host, trace, options = {}) {
  const reading = trace && trace.entry && trace.entry.methodology;
  if (!reading || typeof reading !== "object" || !reading.coverage) return null;
  if (options.evidenceView && options.evidenceView.update({ methodology: reading,
    context: { ...options.context, key_prefix: reading.key_prefix || options.context?.key_prefix,
      run_id: trace.entry?.compute_run_id || options.context?.run_id, entry_id: trace.entry?.entry_id } }) === false) return null;
  const line = document.createElement("div");
  line.className = "vlink-why ds-basis";
  line.dataset.methodologyCoverage = String(reading.coverage);
  if (reading.coverage_reason) {
    line.dataset.methodologyReason = String(reading.coverage_reason);
  }
  const bits = [coverageSentence(reading.coverage)];
  if (reading.coverage_reason) bits.push(String(reading.coverage_reason));
  line.textContent = bits.join(" · ");
  host.appendChild(line);
  if (reading.applicability) {
    const subject = document.createElement("div");
    subject.className = "vlink-why ds-basis";
    subject.dataset.methodologyApplicability = String(reading.applicability);
    subject.textContent = tr("Applies to {subject}").replace("{subject}", String(reading.applicability));
    host.appendChild(subject);
  }
  if (reading.review_required) {
    const review = document.createElement("div");
    review.className = "vlink-why ds-basis";
    review.dataset.methodologyReview = "required";
    const packs = Array.isArray(reading.issued_packs) ? reading.issued_packs : [];
    const keys = packs.map((row) => (row && row.manifest_key) || "").filter(Boolean);
    if (keys.length) review.dataset.issuedPacks = keys.join(",");
    review.textContent = tr("Review required");
    host.appendChild(review);
  }
  if (
    reading.authorized_applicability &&
    String(reading.authorized_applicability) !== String(reading.applicability || "")
  ) {
    const authorized = document.createElement("div");
    authorized.className = "vlink-why ds-basis";
    authorized.dataset.methodologyAuthorized = String(reading.authorized_applicability);
    authorized.textContent = tr("Authorized basis applies to {subject}").replace(
      "{subject}",
      String(reading.authorized_applicability),
    );
    host.appendChild(authorized);
  }
  if (reading.assessment_complete === false) {
    const gap = document.createElement("div");
    gap.className = "vlink-why ds-basis";
    gap.dataset.methodologyAssessment = "incomplete";
    const recovery = String(reading.recovery || "").trim();
    gap.textContent = recovery
      ? `${tr("Not fully assessed.")} ${recovery}`
      : tr("Not fully assessed.");
    host.appendChild(gap);
  }
  if (reading.next_action) {
    const next = document.createElement("div");
    next.className = "vlink-why ds-basis";
    next.dataset.methodologyNext = String(reading.next_action);
    next.append(pathwayButton("Open Decision Space", { id: "decision_space", prefix: reading.key_prefix || options.context?.key_prefix,
      run: trace.entry?.compute_run_id, entry_id: trace.entry?.entry_id }));
    host.appendChild(next);
  }
  if (!options.evidenceView) renderIssuedEvidence(host, [...(Array.isArray(reading.issued_packs) ? reading.issued_packs : []),
    ...(Array.isArray(reading.issued_unaffected) ? reading.issued_unaffected : [])], {
    ...options, context: options.context || { key_prefix: reading.key_prefix, run_id: trace.entry?.compute_run_id },
  });
  return line;
}
