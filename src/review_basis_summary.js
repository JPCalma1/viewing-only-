/** A compact projection of recorded evidence, never a second assessment. */
import { tr } from "./i18n.js";
import "./review_basis_summary.css";

const object = value => value && typeof value === "object" && !Array.isArray(value) ? value : {};
const present = value => value != null && value !== "" &&
  (typeof value !== "object" || Object.keys(value).length > 0);

export function renderReviewBasis(host, evidence, { item, payload, pin, value, sourceRefs, readable, isCurrent, mismatch }) {
  const root = document.createElement("section");
  root.dataset.reviewBasis = "";
  const header = document.createElement("div");
  header.className = "review-basis-heading";
  const title = document.createElement("h5"); title.textContent = tr("Basis comparison");
  const button = document.createElement("button");
  button.type = "button"; button.textContent = tr("Review basis");
  button.setAttribute("aria-expanded", "false");
  button.addEventListener("click", () => {
    if (!isCurrent()) return;
    evidence.open = true;
    evidence.querySelector(":scope > summary")?.focus();
    evidence.scrollIntoView?.({ block: "nearest" });
  });
  evidence.addEventListener("toggle", () => button.setAttribute("aria-expanded", String(evidence.open)));
  header.append(title, button); root.append(header);
  const facts = document.createElement("dl"), bases = document.createElement("div"), assessment = document.createElement("dl");
  bases.className = "review-basis-columns";
  root.append(facts, bases, assessment); host.insertBefore(root, evidence);
  function fact(parent, label, recorded) {
    const term = document.createElement("dt"), description = document.createElement("dd");
    term.textContent = tr(label);
    description.textContent = typeof recorded === "boolean" ? tr(recorded ? "Yes" : "No") :
      present(recorded) ? readable(recorded) : tr("Not recorded");
    parent.append(term, description);
  }
  const refs = sourceRefs.map(object);
  const p = object(payload);
  // Field 2026-10-14: decision rows carry their file on the payload (source_file / rel_path / workbook),
  // not in source_refs, so the panel said "Not recorded" while the source was on the row.
  const rowSource = [p.source_file || p.rel_path || p.source_workbook || p.step_artifact_rel_path]
    .filter(Boolean).map(file => (p.page ? `${file} · ${tr("page")} ${p.page}` : file));
  const rowRevision = p.source_revision || object(p.basis).source_revision || object(p.basis).revision;
  fact(facts, "Source revision", pin.source_revision || rowRevision || [...new Set(refs.map(row => row.revision || row.source_revision).filter(Boolean))]);
  const recorded = refs.map(row => row.spaces_key || row.upload_key || row.key || row.rel_path || row.source || row.workbook || row.doc_id).filter(Boolean);
  fact(facts, "Recorded source", recorded.length ? recorded : rowSource);
  for (const [label, basis] of [["Extracted source basis", item.source_basis || payload.extracted_basis],
    ["Authorized basis", item.authorized_basis || payload.authorized_basis]]) {
    const column = document.createElement("dl"); fact(column, label, basis); bases.append(column);
  }
  if (mismatch) {
    const warning = document.createElement("p");
    warning.textContent = tr("Evidence belongs to another snapshot. Open Versions and inspect the recorded run before using it.");
    root.append(warning);
  }
  const acceptance = object(item.acceptance);
  function update(reading = {}) {
    assessment.replaceChildren();
    const unsupported = reading.compatibility === "unsupported" || reading.coverage === "unsupported";
    fact(assessment, "Current applicability", unsupported ? null : reading.applicability);
    fact(assessment, "Authorized applicability", unsupported ? null : reading.authorized_applicability);
    fact(assessment, "Applicable to current work", unsupported ? null : reading.applicable_to_current_work ?? acceptance.applicable_to_current_work);
    fact(assessment, "Missing basis", reading.missing_basis ?? item.missing_basis);
    fact(assessment, "Review required", unsupported ? null : reading.review_required ?? acceptance.review_required);
    fact(assessment, "Review reason", reading.review_reason || acceptance.review_reason || value.payload?.methodology_impact?.reason || value.blocking_warnings);
    for (const [label, recorded] of [["Contract coverage", reading.coverage], ["Compatibility", reading.compatibility],
      ["Assessment complete", reading.assessment_complete], ["Recovery", reading.recovery]]) {
      if (recorded != null && recorded !== "") fact(assessment, label, recorded);
    }
  }
  update();
  return { root, update };
}
