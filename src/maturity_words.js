/**
 * Five maturity words. The file funnel is not a lifecycle.
 * Installed and verified as-built stay unread.
 */
import { tr } from "./i18n.js";

const FILE_FUNNEL = new Set([
  "unknown",
  "boq-only",
  "quantified",
  "costed",
  "coordinated",
  "fabrication-ready",
]);

const LIFECYCLE = new Set([
  "concept",
  "installed",
  "verified as-built",
  "as-built",
  "verified",
  "approved",
]);

function evidenceSet(row) {
  return new Set(
    String(row?.maturity_evidence || "")
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean),
  );
}

/** Five sentences. A lifecycle word in the stage cell is not evidence. */
export function maturityWordLine(row) {
  const stored = String(row?.maturity_words || "").trim();
  if (stored) return stored;
  const raw = String(row?.maturity_stage || "").trim();
  const stage = LIFECYCLE.has(raw.toLowerCase()) || !FILE_FUNNEL.has(raw) ? "" : raw;
  const files = String(row?.maturity_basis || "").trim() === "files";
  const ev = evidenceSet(row);
  const coordinated =
    files &&
    (stage === "coordinated" || stage === "fabrication-ready") &&
    ev.has("drawing") &&
    ev.has("ifc");
  const ready =
    files &&
    stage === "fabrication-ready" &&
    ev.has("drawing") &&
    ev.has("ifc") &&
    ev.has("step");
  return [
    tr("concept — unread"),
    coordinated
      ? tr("coordinated — drawing and model linked. File availability only.")
      : tr("coordinated — unread"),
    ready
      ? tr("fabrication-ready — linked STEP. File availability only. Not authorized.")
      : tr("fabrication-ready — unread"),
    tr("installed — unread"),
    tr("verified as-built — unread"),
  ].join(" · ");
}
