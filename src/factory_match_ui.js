/**
 * FO-3/FO-2 pure UI helpers for the Factories surface in the Vendor Catalog
 * panel. Kept DOM-free + import-free so the formatting/parsing logic is unit
 * tested without jsdom. See app/docs/FACTORY_ONBOARDING_PROGRAM.md.
 */

/** Human labels for the FO-2 onboarding funnel stages. */
export const FACTORY_STAGE_LABELS = {
  invited: "Invited",
  profile_submitted: "Profile submitted",
  docs_uploaded: "Docs uploaded",
  in_review: "In review",
  qualified: "Qualified",
  suspended: "Suspended",
  expired: "Expired",
};

export function stageLabel(stage) {
  const key = String(stage || "");
  return FACTORY_STAGE_LABELS[key] || (key ? key : "—");
}

export function kindLabel(kind) {
  return String(kind || "") === "fabricator" ? "Factory" : "Supplier";
}

/**
 * Build the `/v1/vendors/factory-match` request body from raw form values.
 * Numbers must be finite + positive to be sent (so blank/zero fields become
 * `null` = "unconstrained"); process/material strings are comma-split.
 */
export function buildFactoryRequirement(values = {}) {
  const num = (x) => {
    const n = parseFloat(x);
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  const list = (s) =>
    String(s == null ? "" : s)
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
  return {
    length_mm: num(values.length_mm),
    width_mm: num(values.width_mm),
    height_mm: num(values.height_mm),
    weight_kg: num(values.weight_kg),
    processes: list(values.processes),
    materials: list(values.materials),
    eligible_only: Boolean(values.eligible_only),
  };
}

/** Badge text + semantic class for one match row. */
export function matchBadge(match) {
  if (match && match.eligible) return { text: "Eligible", cls: "vcat-match-eligible" };
  if (match && match.envelope_ok === false) return { text: "Too large", cls: "vcat-match-no" };
  return { text: "Partial", cls: "vcat-match-partial" };
}

/** "process 100% · material 50%" coverage summary. */
export function formatCoverage(match) {
  const pct = (x) => `${Math.round((Number(x) || 0) * 100)}%`;
  return `process ${pct(match?.process_coverage)} · material ${pct(match?.material_coverage)}`;
}
