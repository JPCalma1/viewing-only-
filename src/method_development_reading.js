/** Reading of a stored method development. It does not start generation. */
import { tr } from "./i18n.js";
import { renderConnectionReview } from "./prototyping_section_face.js";

function text(parent, tag, value) {
  const node = document.createElement(tag);
  node.textContent = value;
  parent.append(node);
  return node;
}

export function renderDevelopmentReading(output, data, options = {}) {
  const development = data && data.development;
  if (!development || typeof development !== "object") return;
  const section = document.createElement("section");
  section.dataset.methodDevelopment = "1";
  text(section, "h5", tr("Method candidates"));
  const candidates = Array.isArray(development.candidates) ? development.candidates : [];
  if (!candidates.length) text(section, "p", tr("No installation candidate was recorded."));
  for (const row of candidates) {
    const sequence = Array.isArray(row.sequence) ? row.sequence.join(" → ") : "";
    const state = row.rejected ? tr("Rejected") : tr("Retained");
    text(section, "p", `${row.candidate_id || ""}: ${sequence} — ${state}`);
  }
  text(section, "h5", tr("Checks that ran"));
  for (const row of Array.isArray(development.checks) ? development.checks : []) {
    text(section, "p", `${row.check_id || ""} ${row.status || ""} ${row.reason || ""}`.trim());
  }
  const conflicts = new Set();
  for (const row of candidates) {
    for (const line of Array.isArray(row.unresolved) ? row.unresolved : []) {
      if (!String(line).includes("Neither value is used.") || conflicts.has(line)) continue;
      conflicts.add(line);
      text(section, "p", line);
    }
  }
  const unevaluated = development.comparison && development.comparison.not_evaluated;
  text(section, "h5", tr("Not evaluated"));
  text(section, "p", Array.isArray(unevaluated) && unevaluated.length
    ? unevaluated.join(", ")
    : tr("No unevaluated check was named."));
  const successor = development.successor || {};
  text(section, "h5", tr("Selected method"));
  if (successor.revision_applied && successor.contradiction_resolved === false) {
    text(section, "p", tr("The failing input changed and the contradiction remains."));
  } else if (successor.revision_applied && successor.method && successor.method.title) {
    text(section, "p", `${tr("Revision changed the failing input.")} ${successor.method.title}`);
  } else {
    const title = data.method && data.method.title ? ` ${data.method.title}` : "";
    text(section, "p", `${tr("No evaluator revision was applied.")}${title}`);
  }
  if (development.incomplete) {
    const reason = development.incomplete_reason ? ` ${development.incomplete_reason}` : "";
    text(section, "p", `${tr("The revised method is incomplete.")}${reason}`);
  }
  const ranking = development.comparison && development.comparison.ranking;
  if (ranking && ranking.objective) {
    text(section, "p", `${tr("Advisory ranking does not approve the method.")} ${ranking.objective}`);
  }
  text(section, "p", tr("Evaluation does not approve the method."));
  const commercial = data.planning_successor;
  if (commercial && commercial.status === "successor") {
    text(section, "p", tr("A later commercial input wrote a successor evaluation."));
    text(section, "p", tr("The pinned evaluation stays the authorized one."));
    const pinned = commercial.pinned_total || {};
    const next = commercial.successor_total || {};
    const money = (row) => (row.amount ? `${row.amount} ${row.currency || ""}`.trim() : "");
    text(section, "p", money(pinned)
      ? `${tr("Pinned total")} ${money(pinned)}`
      : tr("The pinned total is unread. A missing total is not zero."));
    text(section, "p", money(next)
      ? `${tr("Successor total")} ${money(next)}`
      : tr("The successor total is unread. A missing total is not zero."));
    text(section, "p", tr("This successor does not approve the method."));
  }
  const recorded = data.recorded_outcomes;
  if (recorded && recorded.listing === "unread") {
    text(section, "p", tr("Recorded outcomes are unread."));
  } else if (recorded && Array.isArray(recorded.outcomes)) {
    if (!recorded.outcomes.length) {
      text(section, "p", tr("No outcome is recorded for this instance."));
    }
    for (const row of recorded.outcomes) {
      text(section, "p", `${tr("Recorded outcome verdict")} ${row.verdict || "unknown"}`);
      text(section, "p", row.field_observation
        ? tr("This outcome is stored as a field observation.")
        : tr("This outcome is not a field measurement."));
      text(section, "p", tr("This outcome does not qualify the method."));
    }
  }
  renderConnectionReview(section, data, options);
  output.append(section);
}
