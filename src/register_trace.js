/**
 * Master Drawing & Model Register — live Linked-To trace.
 *
 * Doctrine: app/docs/MASTER_DRAWING_MODEL_REGISTER.md. The register names the
 * chain that unites RCD¹ (Design Intent + site conditions) with RCD² / STEP /
 * FIT production. This module derives each package row's state from signals
 * that already exist (RCD descriptor, SOS rungs, RCD² rows).
 *
 * Honesty rule: never assert APPROVED / IN REVIEW — there is no register
 * service. A package is `present`, `partial`, `missing`, or `unknown`
 * (unknown = no baseline advertised at all, which is not the same as absent).
 *
 * PURE: no DOM, no fetch, no bus.
 */

/** @typedef {"present"|"partial"|"missing"|"unknown"} RegisterState */

/**
 * @typedef {object} RegisterPackage
 * @property {string} code    Register code (BL-001 …).
 * @property {string} label   Human label.
 * @property {"rcd1"|"step"|"rcd2"} side  Which face of the squeeze it serves.
 * @property {string} panelId Panel that authors / fixes this package.
 */

/** @type {ReadonlyArray<RegisterPackage & { groups?: string[], source: string }>} */
export const REGISTER_PACKAGES = Object.freeze([
  Object.freeze({
    code: "BL-001",
    label: "Baseline Layout (plans)",
    side: "rcd1",
    panelId: "rcd",
    source: "rcd_params",
    groups: ["typical_layouts", "grids", "datums"],
  }),
  Object.freeze({
    code: "REF-001",
    label: "Reference Elevation",
    side: "rcd1",
    panelId: "rcd",
    source: "rcd_reference",
  }),
  Object.freeze({
    code: "SITE-001",
    label: "Site Condition Screening",
    side: "rcd1",
    panelId: "rcd",
    source: "rcd_params",
    groups: ["spatial_constraints", "constructability", "logistics"],
  }),
  Object.freeze({
    code: "MAT-001",
    label: "Material Compliance",
    side: "rcd1",
    panelId: "rcd",
    source: "rcd_params",
    groups: ["manufacturability", "lifecycle"],
  }),
  Object.freeze({
    code: "SEC-00X",
    label: "Section Standards (wall/roof/floor)",
    side: "rcd1",
    panelId: "rcd",
    source: "rcd_params",
    groups: ["geometric_dependencies", "clearances", "regulatory_minima"],
  }),
  Object.freeze({
    code: "STEP-00X",
    label: "STEP File (module family)",
    side: "step",
    panelId: "components",
    source: "sos_step",
  }),
  Object.freeze({
    code: "FIT-00X",
    label: "Production Fitting (joints)",
    side: "rcd2",
    panelId: "rcd",
    source: "site_instances",
  }),
]);

function rungPass(rungs, key) {
  const row = rungs && typeof rungs === "object" ? rungs[key] : null;
  if (!row || typeof row !== "object") return null;
  const st = String(row.status || "").trim().toLowerCase();
  const val = String(row.value || "").trim().toLowerCase();
  if (!st || st === "unknown") return null;
  return st === "pass" && val !== "na";
}

function countGroups(rcd, ids) {
  const params = Array.isArray(rcd?.params) ? rcd.params : [];
  let total = 0;
  for (const id of ids || []) {
    const row = params.find((p) => p && String(p.id) === id);
    total += Number(row?.count) > 0 ? Number(row.count) : 0;
  }
  return total;
}

/**
 * Derive the register chain from live signals. Missing inputs degrade to
 * `unknown` rows — the panel then teaches the connection instead of guessing.
 *
 * @param {{
 *   rcd?: object|null,
 *   sosLadder?: { rungs?: Record<string, {status?: string, value?: string}> }|null,
 * }} [signals]
 * @returns {Array<RegisterPackage & { state: RegisterState, detail: string }>}
 */
export function deriveRegisterTrace(signals = {}) {
  const rcd = signals.rcd && typeof signals.rcd === "object" ? signals.rcd : null;
  const rcdPresent = Boolean(rcd?.present);
  const rungs =
    signals.sosLadder && typeof signals.sosLadder === "object" ? signals.sosLadder.rungs : null;
  const si = rcd?.siteInstances && typeof rcd.siteInstances === "object" ? rcd.siteInstances : null;

  return REGISTER_PACKAGES.map((pkg) => {
    /** @type {RegisterState} */
    let state = "unknown";
    let detail = "no baseline advertised yet";

    if (pkg.source === "rcd_params") {
      if (!rcdPresent) {
        state = "unknown";
      } else {
        const n = countGroups(rcd, pkg.groups);
        state = n > 0 ? "present" : "missing";
        detail = n > 0 ? `${n} baseline row(s)` : "no rows in this baseline group";
      }
    } else if (pkg.source === "rcd_reference") {
      if (!rcdPresent) {
        state = "unknown";
      } else {
        const geom = Boolean(rcd?.referenceGeometry?.present) || Boolean(rcd?.referenceModel);
        state = geom ? "present" : "missing";
        detail = geom ? "reference shell / geometry linked" : "no reference shell in this baseline";
      }
    } else if (pkg.source === "sos_step") {
      const parts = rungPass(rungs, "parts");
      const compound = rungPass(rungs, "compound_step");
      if (parts === null && compound === null) {
        state = "unknown";
        detail = "no SOS reading yet — Request reprocess / Open a snapshot";
      } else if (compound) {
        state = "present";
        detail = "compound STEP family bound";
      } else if (parts) {
        state = "partial";
        detail = "STEP-backed parts present; compound family not bound yet";
      } else {
        state = "missing";
        detail = "no STEP-backed parts yet";
      }
    } else if (pkg.source === "site_instances") {
      if (!rcdPresent && !si) {
        state = "unknown";
      } else {
        const count = Number(si?.count) > 0 ? Number(si.count) : 0;
        const ready = Number(si?.readyCount ?? si?.ready_count) > 0
          ? Number(si.readyCount ?? si.ready_count)
          : 0;
        if (!count) {
          state = "missing";
          detail = "no site-instance rows yet";
        } else if (ready === count) {
          state = "present";
          detail = `Ready ${ready}/${count}`;
        } else {
          state = "partial";
          detail = `Ready ${ready}/${count} — terminations incomplete`;
        }
      }
    }

    return { ...pkg, state, detail };
  });
}

/**
 * @param {Array<{ state: RegisterState }>} rows
 * @returns {{ total: number, present: number, partial: number, missing: number, unknown: number }}
 */
export function summarizeRegisterTrace(rows) {
  const list = Array.isArray(rows) ? rows : [];
  return {
    total: list.length,
    present: list.filter((r) => r?.state === "present").length,
    partial: list.filter((r) => r?.state === "partial").length,
    missing: list.filter((r) => r?.state === "missing").length,
    unknown: list.filter((r) => r?.state === "unknown").length,
  };
}

/**
 * First package that is not `present` — the one honest "fix this next" hop.
 * @param {Array<RegisterPackage & { state: RegisterState, detail: string }>} rows
 * @returns {(RegisterPackage & { state: RegisterState, detail: string })|null}
 */
export function nextRegisterGap(rows) {
  const list = Array.isArray(rows) ? rows : [];
  return list.find((r) => r && r.state !== "present") || null;
}
