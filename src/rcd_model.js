/**
 * Reference Condition Data (RCD) read model — the viewer-side projection of a
 * project's official design baseline (see `app/docs/REFERENCE_CONDITION_DATA.md`).
 *
 * Why this exists: Runtime Autonomy lets the engine *act* on the RCD (the
 * next-action planner can fire RCD-grounded recommendations). For that to be
 * trustworthy, operators must be able to *see* the RCD it is acting on — "the
 * runtime effects are based on the RCD ingested". This module normalizes
 * whatever RCD descriptor a publish advertises (today: `manifest.viewer.rcd`,
 * when present) into one stable shape the spine renders as a read-only project
 * window, and hands the planner a tiny `{ approvalStatus, unreviewedAssumptions }`
 * input.
 *
 * Doctrine: PURE + read-only. No DOM, no fetch, no bus. The backend RCD
 * pipeline (CSV schemas, publish copy-forward) is still deferred per the RCD
 * doc; this module is honest about that — when nothing is advertised it returns
 * a clear `present: false` descriptor so the window can teach the connection
 * instead of pretending a baseline exists.
 *
 * @typedef {object} RcdParamGroup
 * @property {string} id     Stable group id (e.g. "clearances").
 * @property {string} label  Human label for the window.
 * @property {number} count  How many rows/params this baseline carries.
 *
 * @typedef {object} RcdDescriptor
 * @property {boolean} present            Whether a baseline is advertised at all.
 * @property {string} status             "approved" | "draft" | "superseded" | "" .
 * @property {string} version            Free-form version/timestamp label.
 * @property {boolean} referenceModel    Whether a coordinated reference shell is linked.
 * @property {string} referenceModelUrl  URL of the reference IFC, when present.
 * @property {string} manifestUrl        URL of the copy-forwarded rcd_manifest.json,
 *   when the publish had a public base (lets the window open the real baseline
 *   manifest — version, checksums, CSV list — instead of only rendering counts).
 * @property {RcdParamGroup[]} params    Canonical groups, in doctrine order.
 * @property {number} totalParams        Sum of group counts.
 * @property {number} totalAssumptions   Recorded non-typical assumptions.
 * @property {number} unreviewedAssumptions  Assumptions awaiting sign-off.
 * @property {Object<string, number>} fabricationOverrides  Fabrication-catalogue
 *   limits this baseline retunes (constraint name → bound). Proof the RCD is
 *   actively changing a computation, not just being displayed.
 * @property {number} totalFabricationOverrides  Count of retuned fabrication limits.
 */

import { summarizeRcdSiteRows } from "./rcd_site_readiness.js";

/**
 * The canonical RCD parameter groups, in the order the doctrine lists them
 * (§3 of `REFERENCE_CONDITION_DATA.md`). The window renders this fixed order so
 * a project's baseline always reads the same way; missing groups show count 0.
 */
export const RCD_PARAM_GROUPS = Object.freeze([
  { id: "datums", label: "Datum references" },
  { id: "grids", label: "Centerlines & grids" },
  { id: "spatial_constraints", label: "Spatial constraints" },
  { id: "typical_layouts", label: "Typical layouts" },
  { id: "clearances", label: "Clearance requirements" },
  { id: "regulatory_minima", label: "Regulatory minima" },
  { id: "geometric_dependencies", label: "Geometric dependencies" },
  { id: "constructability", label: "Constructability" },
  { id: "manufacturability", label: "Manufacturability" },
  { id: "logistics", label: "Logistics & assembly" },
  { id: "lifecycle", label: "Lifecycle performance" },
  { id: "finishes", label: "Finishes & fit-out" }, // RCD_VACUUM.md — the interiors dialect
]);

const KNOWN_STATUSES = new Set(["approved", "draft", "superseded"]);

function str(v) {
  return String(v == null ? "" : v).trim();
}

function nonNegInt(v) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/**
 * Pull a per-group count from a liberal source. Accepts:
 *   • `source.params` as an object keyed by group id → count
 *   • `source.params` as an array of `{ id, count }`
 *   • `source.counts` (same shapes)
 * @param {any} source
 * @param {string} id
 * @returns {number}
 */
function countFor(source, id) {
  const bags = [source?.params, source?.counts];
  for (const bag of bags) {
    if (!bag) continue;
    if (Array.isArray(bag)) {
      const row = bag.find((r) => r && str(r.id) === id);
      if (row) return nonNegInt(row.count ?? row.rows ?? row.value);
    } else if (typeof bag === "object" && id in bag) {
      return nonNegInt(bag[id]);
    }
  }
  return 0;
}

/**
 * Live package / apply rows so the panel can paint values, not only counts.
 * Liberal aliases match ingest `id,kind` and Process `parameter,value`.
 * @param {any} source
 * @returns {{rcd_group: string, parameter: string, value: string, unit: string, statement: string, source_ref: string}[]}
 */
function paramRowsFrom(source) {
  const raw = source?.paramRows || source?.param_rows;
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const parameter = str(row.parameter || row.id || row.name);
    if (!parameter) continue;
    const kept = {
      rcd_group: str(row.rcd_group || row.group),
      parameter,
      value: str(row.value || row.kind),
      unit: str(row.unit),
      statement: str(row.statement),
      source_ref: str(row.source_ref || row.source),
    };
    for (const key of Object.keys(row)) {
      if (key.startsWith("methodology_")) kept[key] = str(row[key]);
    }
    out.push(Object.freeze(kept));
    if (out.length >= 200) break;
  }
  return out;
}

/**
 * Normalize an arbitrary RCD source (a manifest `viewer.rcd` block, an injected
 * object, or nothing) into a stable {@link RcdDescriptor}. Never throws; an
 * empty / unrecognized source yields `{ present: false }` with zeroed groups.
 *
 * @param {any} [source]
 * @returns {RcdDescriptor}
 */
export function readRcd(source) {
  const s = source && typeof source === "object" ? source : null;

  const params = RCD_PARAM_GROUPS.map((g) => ({
    id: g.id,
    label: g.label,
    count: s ? countFor(s, g.id) : 0,
  }));
  const totalParams = params.reduce((sum, g) => sum + g.count, 0);

  const rawStatus = str(s?.approvalStatus || s?.status).toLowerCase();
  const status = KNOWN_STATUSES.has(rawStatus) ? rawStatus : rawStatus ? rawStatus : "";
  const version = str(s?.version);
  const referenceModelUrl = str(s?.referenceIfcUrl || s?.referenceModelUrl);
  const referenceModel = Boolean(referenceModelUrl) || Boolean(s?.referenceModel);
  const manifestUrl = str(s?.manifestUrl);
  // RS-1: structured reference geometry (STEP -> the RCD->STEP target, or the
  // legacy IFC shell) the runtime can surface as the reference scene.
  const _rg = s?.referenceGeometry && typeof s.referenceGeometry === "object" ? s.referenceGeometry : null;
  const referenceGeometry = Object.freeze({
    present: Boolean(_rg?.present),
    kind: str(_rg?.kind),
    relPath: str(_rg?.rel_path),
    rcdVersion: str(_rg?.rcd_version),
  });

  // Fabrication limits this baseline retunes (RCD doc §7). Accepts an object
  // keyed by constraint name → positive bound; anything else is ignored. This
  // is what proves the RCD changes a real computation, not just the window.
  const fabricationOverrides = {};
  const fabSrc = s?.fabricationOverrides;
  if (fabSrc && typeof fabSrc === "object" && !Array.isArray(fabSrc)) {
    for (const [key, value] of Object.entries(fabSrc)) {
      const name = str(key);
      const bound = Number(value);
      if (name && Number.isFinite(bound) && bound > 0) fabricationOverrides[name] = bound;
    }
  }
  const totalFabricationOverrides = Object.keys(fabricationOverrides).length;

  const _si = s?.siteInstances && typeof s.siteInstances === "object" ? s.siteInstances : null;
  const _siRows = Array.isArray(_si?.rows) ? _si.rows.map((r) => Object.freeze({ ...(r || {}) })) : [];
  // Prefer gateway ready_count; fall back to local row scan so the store never
  // greenwashes seeded blanks (China pilot / SOS ④).
  const localSum = summarizeRcdSiteRows(_siRows);
  const readyCount =
    _si?.ready_count != null || _si?.readyCount != null
      ? nonNegInt(_si?.ready_count ?? _si?.readyCount)
      : localSum.readyCount;
  const count = nonNegInt(_si?.count) || _siRows.length || localSum.count;
  const siteInstances = Object.freeze({
    present: Boolean(_si?.present),
    count,
    readyCount,
    // Snake alias — next_action / China pilot paths still read ready_count.
    ready_count: readyCount,
    ready: Boolean(_si?.ready) || (count > 0 && readyCount === count),
    authored: Boolean(_si?.authored) || _siRows.length > 0,
    relPath: str(_si?.rel_path || _si?.relPath || "csv/rcd_site_instances.csv"),
    rows: Object.freeze(_siRows),
  });

  const assumptionsSrc = s?.assumptions;
  let totalAssumptions = 0;
  let unreviewedAssumptions = 0;
  if (assumptionsSrc && typeof assumptionsSrc === "object") {
    totalAssumptions = nonNegInt(assumptionsSrc.total ?? assumptionsSrc.count);
    unreviewedAssumptions = nonNegInt(assumptionsSrc.unreviewed ?? assumptionsSrc.pending);
  } else {
    totalAssumptions = nonNegInt(s?.totalAssumptions ?? assumptionsSrc);
    unreviewedAssumptions = nonNegInt(s?.unreviewedAssumptions);
  }

  // "Present" = the publish actually advertised a baseline. Any concrete signal
  // (a status, a version, a reference model, or at least one param/assumption)
  // counts; a bare/empty object does not.
  const present = Boolean(
    s && (status || version || referenceModel || totalParams > 0 || totalAssumptions > 0),
  );
  const proposalRows = Array.isArray(s?.proposals)
    ? s.proposals
    : Array.isArray(s?.baselineProposals)
      ? s.baselineProposals
      : [];
  const proposalCount =
    nonNegInt(
      s?.proposalCount ??
        s?.proposal_count ??
        s?.rcdProposalCount ??
        s?.rcd_proposal_count ??
        s?.rcd_baseline_proposals,
    ) || proposalRows.length;

  const evidence =
    s?.evidence && typeof s.evidence === "object"
      ? Object.freeze({ ...s.evidence })
      : null;
  return Object.freeze({
    present,
    status,
    version,
    referenceModel,
    referenceModelUrl,
    referenceGeometry,
    manifestUrl,
    params,
    paramRows: Object.freeze(s ? paramRowsFrom(s) : []),
    totalParams,
    totalAssumptions,
    unreviewedAssumptions,
    proposalCount,
    fabricationOverrides: Object.freeze(fabricationOverrides),
    totalFabricationOverrides,
    siteInstances,
    keyPrefix: str(s?.keyPrefix || s?.key_prefix),
    scope: str(s?.scope || s?.paramRowsScope),
    asOf: str(s?.asOf),
    snapshot: str(s?.snapshot),
    revisionBinding: str(s?.revisionBinding),
    evidence,
  });
}

/**
 * The planner input derived from an RCD descriptor, or null when no baseline is
 * present (so the planner emits no RCD actions — RCD stays opt-in). Mirrors the
 * shape `next_action.js` consumes.
 * @param {RcdDescriptor|null} rcd
 * @returns {{approvalStatus: string, unreviewedAssumptions: number, siteInstances: {authored: boolean, count: number, readyCount: number, ready_count: number, ready: boolean}}|null}
 */
/**
 * True only when a human-approved baseline also has table weight.
 * Status-only approved (0 params, 0 fab overrides) is not grounding.
 * @param {RcdDescriptor|null} rcd
 * @returns {boolean}
 */
export function rcdIsGrounding(rcd) {
  if (!rcd || !rcd.present) return false;
  if (rcd.status !== "approved") return false;
  return (Number(rcd.totalParams) || 0) > 0 || (Number(rcd.totalFabricationOverrides) || 0) > 0;
}

/**
 * Paint key for chip/card class + meaning. Hollow approved is not green.
 * @param {RcdDescriptor|null} rcd
 * @returns {"approved"|"approved_hollow"|"draft"|"draft_hollow"|"superseded"|"none"|string}
 */
export function rcdTablesEmpty(rcd) {
  if (!rcd) return true;
  return (Number(rcd.totalParams) || 0) === 0 && (Number(rcd.totalFabricationOverrides) || 0) === 0;
}

export function rcdStatusPaintKey(rcd) {
  if (!rcd || !rcd.present) return "none";
  const status = rcd.status || "draft";
  if (status === "approved" && !rcdIsGrounding(rcd)) return "approved_hollow";
  if (status === "draft" && rcdTablesEmpty(rcd)) return "draft_hollow";
  return status;
}

export function rcdPlannerInput(rcd) {
  if (!rcd || !rcd.present) return null;
  const si = rcd.siteInstances && typeof rcd.siteInstances === "object" ? rcd.siteInstances : null;
  const readyCount = Number(si?.readyCount ?? si?.ready_count) || 0;
  return {
    approvalStatus: rcd.status || "draft",
    unreviewedAssumptions: rcd.unreviewedAssumptions || 0,
    siteInstances: {
      authored: Boolean(si?.authored),
      count: Number(si?.count) || 0,
      readyCount,
      ready_count: readyCount,
      ready: Boolean(si?.ready),
    },
  };
}

/**
 * One-line grounding label tying the runtime to the baseline. This is the
 * phrase that tells the operator the runtime effects are RCD-based.
 * @param {RcdDescriptor|null} rcd
 * @returns {string}
 */
export function rcdGroundingText(rcd) {
  if (!rcd || !rcd.present) return "RCD: none ingested";
  if (rcd.status === "approved" && !rcdIsGrounding(rcd)) {
    return "RCD: approved — tables empty (not grounding yet)";
  }
  if (rcd.status === "draft" && rcdTablesEmpty(rcd)) {
    return "RCD: draft — tables empty (not just unapproved)";
  }
  const status = rcd.status ? rcd.status : "unversioned";
  const params = rcd.totalParams > 0 ? ` · ${rcd.totalParams} param${rcd.totalParams === 1 ? "" : "s"}` : "";
  const fab =
    rcd.totalFabricationOverrides > 0
      ? ` · ${rcd.totalFabricationOverrides} fab limit${rcd.totalFabricationOverrides === 1 ? "" : "s"}`
      : "";
  return `RCD: ${status}${params}${fab}`;
}

/**
 * Foot labels for the RCD window card, in render order. Pure — the spine maps
 * each to a `<span>`. Kept here (not inline in spine_shell.js) so the window's
 * textual content is unit-tested and the shell stays within its size budget.
 * Returns `[]` when no baseline is present.
 * @param {RcdDescriptor|null} rcd
 * @returns {string[]}
 */
/**
 * Summary parts for the compact RCD chip in the Bring in pane. Phase 1 of the
 * operator flow is "open the bid — RCD baseline, requirements & constraints",
 * so the baseline's presence and weight must be readable at the opening stage,
 * not only in the Understand window. Pure — the spine maps each part to a
 * `<span>` (separate text nodes keep the FIL pattern translation exact).
 * @param {RcdDescriptor|null} rcd
 * @returns {string[]}
 */
export function rcdProposalBridge(rcd) {
  if (rcd && rcd.present) return null;
  const proposalCount = nonNegInt(rcd?.proposalCount);
  if (proposalCount > 0) {
    return Object.freeze({
      proposalCount,
      prerequisite: "apply_proposals",
      panelId: "rcd",
      buttonLabel: "Review in RCD →",
    });
  }
  return Object.freeze({
    proposalCount: 0,
    prerequisite: "ingest_intent",
    panelId: "rcd",
    buttonLabel: "Open RCD →",
  });
}

export function rcdChipParts(rcd) {
  if (!rcd || !rcd.present) {
    const proposalCount = nonNegInt(rcd?.proposalCount);
    if (proposalCount > 0) {
      return [
        `No RCD baseline yet — ${proposalCount} extracted RCD¹ proposal${proposalCount === 1 ? "" : "s"} ready in rcd_baseline_proposals.csv. Open the newest snapshot in Versions or review in Reference Conditions.`,
      ];
    }
    return [
      "No RCD baseline yet — it rides in with the bid's publish. Open the newest snapshot in Versions.",
    ];
  }
  const groups = rcd.params.filter((p) => p.count > 0).length;
  const out = [];
  if (rcd.version) out.push(`Version ${rcd.version}`);
  if (rcd.status === "approved" && !rcdIsGrounding(rcd)) {
    out.push("Approved flag — tables empty (not grounding yet)");
    return out;
  }
  if (rcd.status === "draft" && rcdTablesEmpty(rcd)) {
    out.push("Draft — tables empty (not just unapproved)");
    return out;
  }
  out.push(
    `${rcd.totalParams} constraint${rcd.totalParams === 1 ? "" : "s"} in ${groups} group${groups === 1 ? "" : "s"}`,
  );
  if (rcd.unreviewedAssumptions > 0) {
    out.push(
      `${rcd.unreviewedAssumptions} assumption${rcd.unreviewedAssumptions === 1 ? "" : "s"} to review`,
    );
  }
  return out;
}

export function rcdFootLabels(rcd) {
  if (!rcd || !rcd.present) return [];
  const out = [];
  if (rcd.version) out.push(`Version ${rcd.version}`);
  out.push(
    rcd.referenceModel
      ? "Reference model linked"
      : "No RCD¹ reference IFC — not the C/W/F source",
  );
  if (rcd.unreviewedAssumptions > 0) {
    out.push(
      `${rcd.unreviewedAssumptions} assumption${rcd.unreviewedAssumptions === 1 ? "" : "s"} to review`,
    );
  }
  if (rcd.totalFabricationOverrides > 0) {
    out.push(
      `${rcd.totalFabricationOverrides} fabrication limit${
        rcd.totalFabricationOverrides === 1 ? "" : "s"
      } retuned`,
    );
  }
  return out;
}
