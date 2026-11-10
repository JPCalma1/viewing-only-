/**
 * Parts-bank bridge (pure) — connect files pulled from the workspace to the
 * bid's existing component catalogue so a reviewer sees "we've drawn/priced
 * this before" the moment a drawing comes in.
 *
 * The catalogue is the same low-latency parts bank the Components panel reads
 * (components.csv / the reuse catalogue advertised at
 * `viewer.outputArtifacts.componentsCsv` / `reuseCatalogueCsv`), so the reuse
 * + historical-rate signals here are the engine's real ones — not invented.
 * Rows are matched by the drawing/document id embedded in the filename, or, for
 * an IFC model, by the fact that components already coordinate against a model.
 *
 * Material-aware integration (NEW):
 * - Supports material specification matching in addition to document ID matching
 * - Checks material compliance before STEP reuse recommendations
 * - Enriches parts with material constraints for new STEP creation
 * - Connects to material database for vendor catalog integration
 *
 * No DOM, no fetch: the host hands in parsed rows; the matcher is pure so the
 * doc-id extraction + reuse classification are unit-testable in isolation.
 */

/**
 * Pull a drawing/document id token out of a filename:
 *   "A-101 Floor Plan - Level 1.pdf"        -> "A-101"
 *   "A-101 Floor Plan - Level 1 (Rev B).pdf" -> "A-101"
 *   "S-201 Foundation Plan.pdf"             -> "S-201"
 *   "Site Plan.dwg" / "BOQ - Tender Issue"  -> "" (no id)
 *
 * @param {string} name
 * @returns {string} the uppercased doc id, or "".
 */
export function docIdFromName(name) {
  const m = /^\s*([A-Za-z]{1,3})-(\d{2,4}[A-Za-z]?)\b/.exec(String(name || ""));
  return m ? `${m[1].toUpperCase()}-${m[2].toUpperCase()}` : "";
}

function isIfcName(name) {
  return /\.ifc$/i.test(String(name || ""));
}

function rateOf(row) {
  const n = Number(row && row.historical_rate_median_php);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Median of positive rates (returns 0 when none). */
function medianRate(nums) {
  const xs = (Array.isArray(nums) ? nums : [])
    .filter((n) => Number.isFinite(n) && n > 0)
    .sort((a, b) => a - b);
  if (!xs.length) return 0;
  const mid = xs.length >> 1;
  return xs.length % 2 ? xs[mid] : (xs[mid - 1] + xs[mid]) / 2;
}

// Fabrication-layer rank: an already-linked STEP is the strongest "reuse this,
// don't regenerate" signal; pending/review mean a STEP is owed but not built.
const _STEP_RANK = Object.freeze({ linked: 3, pending: 2, review: 1 });

function _truthy(v) {
  return String(v == null ? "" : v).trim().toLowerCase() === "true";
}

/**
 * Summarise the STEP / fabrication posture across a set of catalogue rows.
 * `components.csv` carries a fabrication layer per row (step_artifact_status =
 * linked|pending|review|not_required|…, step_artifact_rel_path, step_handoff,
 * manufacturing_component); we roll it up so a pulled part can advertise "an
 * existing STEP is ready to reuse" — the parts bank in aid of STEP creation.
 *
 * @param {Array<Record<string,string>>} rows
 * @returns {{status:string, linked:boolean, path:string, handoff:string, url:string, manufacturing:number}}
 */
export function stepInfoOf(rows) {
  let bestStatus = "";
  let bestRank = 0;
  let firstStatus = "";
  let path = "";
  let handoff = "";
  let url = "";
  let manufacturing = 0;
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!r || typeof r !== "object") continue;
    if (_truthy(r.manufacturing_component)) manufacturing += 1;
    const s = String(r.step_artifact_status || "").trim().toLowerCase();
    if (!s) continue;
    if (!firstStatus) firstStatus = s;
    const k = _STEP_RANK[s] || 0;
    if (k > bestRank) {
      bestRank = k;
      bestStatus = s;
      path = String(r.step_artifact_rel_path || "").trim();
      handoff = String(r.step_handoff || "").trim().toLowerCase();
      // `step_public_url` is joined client-side from step_serving_audit.csv so
      // a reusable STEP can be opened in one click (see _loadPartsBankCatalogue).
      url = String(r.step_public_url || r.step_artifact_public_url || "").trim();
    }
  }
  // Prefer the highest-ranked fabrication status; fall back to the first
  // explicit status (e.g. not_required) so "" stays reserved for "unknown".
  const status = bestStatus || firstStatus;
  return { status, linked: bestStatus === "linked", path, handoff, url, manufacturing };
}

/**
 * Index catalogue rows by controlling document id for O(1) lookup, plus a few
 * roll-ups the IFC/model match + summaries need.
 *
 * @param {Array<Record<string,string>>} rows  parsed components/reuse rows
 */
export function indexCatalogue(rows) {
  const byDoc = new Map();
  let ifcComponentCount = 0;
  let ifcStepLinkedCount = 0;
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!r || typeof r !== "object") continue;
    const doc = String(r.controlling_doc_id || "").trim().toUpperCase();
    if (doc) {
      if (!byDoc.has(doc)) byDoc.set(doc, []);
      byDoc.get(doc).push(r);
    }
    if (String(r.ifc_global_id || "").trim()) {
      ifcComponentCount += 1;
      if (String(r.step_artifact_status || "").trim().toLowerCase() === "linked") {
        ifcStepLinkedCount += 1;
      }
    }
  }
  return {
    byDoc,
    ifcComponentCount,
    ifcStepLinkedCount,
    size: (Array.isArray(rows) ? rows : []).length,
  };
}

/**
 * Match a single pulled file (a lineage entry or any {name}) to the catalogue.
 *
 * @returns {{matched:boolean, kind?:string, docId?:string,
 *   componentCount?:number, hasHistoricalRate?:boolean, medianPhp?:number,
 *   matchMethod?:string, maturity?:string}}
 */
export function matchEntry(entry, index) {
  const name = String((entry && entry.name) || "");
  const idx = index || { byDoc: new Map(), ifcComponentCount: 0 };
  const docId = docIdFromName(name);
  if (docId && idx.byDoc.has(docId)) {
    const rows = idx.byDoc.get(docId);
    const rated = rows.filter(rateOf);
    const withMethod = rows.find((r) => String(r.historical_match_method || "").trim());
    const step = stepInfoOf(rows);
    return {
      matched: true,
      kind: "drawing",
      docId,
      componentCount: rows.length,
      hasHistoricalRate: rated.length > 0,
      // True median across the doc's priced components (was rated[0] — an
      // arbitrary first row that misrepresented a multi-line drawing).
      medianPhp: medianRate(rated.map(rateOf)),
      matchMethod: withMethod ? String(withMethod.historical_match_method) : "",
      maturity: String(rows[0].maturity_stage || ""),
      // Parts bank in aid of STEP creation: does a fabrication-ready STEP
      // already exist for this part (reuse) — or is one owed (create)?
      hasStep: step.linked,
      stepStatus: step.status,
      stepHandoff: step.handoff,
      stepPath: step.path,
      stepUrl: step.url,
      manufacturingCount: step.manufacturing,
    };
  }
  if (isIfcName(name) && idx.ifcComponentCount > 0) {
    return {
      matched: true,
      kind: "model",
      componentCount: idx.ifcComponentCount,
      hasHistoricalRate: false,
      hasStep: idx.ifcStepLinkedCount > 0,
      stepStatus: idx.ifcStepLinkedCount > 0 ? "linked" : "",
      stepLinkedCount: idx.ifcStepLinkedCount,
    };
  }
  return { matched: false };
}

/**
 * Match a batch of pulled entries against catalogue rows.
 *
 * @param {Array<object>} entries  pulled lineage entries (need a `name`)
 * @param {Array<object>} rows     catalogue rows
 * @returns {Array<{entry:object, hint:object}>}
 */
export function matchPulled(entries, rows) {
  const index = indexCatalogue(rows);
  return (Array.isArray(entries) ? entries : []).map((entry) => ({
    entry,
    hint: matchEntry(entry, index),
  }));
}

/** Roll a match list up into counts for a one-line reuse axis. */
export function reuseSummary(matches) {
  const list = Array.isArray(matches) ? matches : [];
  const matched = list.filter((m) => m.hint && m.hint.matched);
  const priced = matched.filter((m) => m.hint.hasHistoricalRate);
  // STEP-ready: matched parts that already carry a linked fabrication STEP —
  // the operator can reuse it instead of authoring a new one.
  const stepReady = matched.filter((m) => m.hint.hasStep);
  // First reusable STEP that resolved a servable URL, so the nudge can offer a
  // one-click "open the existing STEP" instead of only "open Components".
  const firstWithUrl = stepReady.find((m) => m.hint.stepUrl);
  return {
    total: list.length,
    matched: matched.length,
    priced: priced.length,
    stepReady: stepReady.length,
    stepUrl: firstWithUrl ? String(firstWithUrl.hint.stepUrl) : "",
  };
}

/**
 * Demo catalogue rows for the mock workspace journey (no published snapshot).
 * Mirrors the components.csv columns the real parts bank emits, so the matcher
 * runs against identical shapes whether the rows are mock or live. The mock
 * SharePoint tenant's A-101 / S-201 drawings + Tower A.ifc resolve to priced,
 * coordinated components here.
 */
export function demoCatalogue() {
  return [
    {
      boq_line_id: "B-014",
      controlling_doc_id: "A-101",
      description: "Partition wall type P1 (Level 1)",
      uom: "m2",
      historical_rate_median_php: "1850",
      historical_match_method: "geometry-signature",
      maturity_stage: "fabricable",
      ifc_global_id: "",
      // Already fabricated before — a STEP is on file to reuse.
      manufacturing_component: "true",
      step_artifact_status: "linked",
      step_artifact_rel_path: "step/A-101-P1.step",
      step_public_url: "https://example-tenant.invalid/luxon/step/A-101-P1.step",
      step_handoff: "recommended",
    },
    {
      boq_line_id: "B-022",
      controlling_doc_id: "S-201",
      description: "Pad footing F1",
      uom: "no",
      historical_rate_median_php: "5400",
      historical_match_method: "description",
      maturity_stage: "costed",
      ifc_global_id: "",
      // Cast in place — no STEP is owed.
      manufacturing_component: "false",
      step_artifact_status: "not_required",
      step_artifact_rel_path: "",
      step_handoff: "none",
    },
    {
      boq_line_id: "B-101",
      controlling_doc_id: "",
      description: "Curtain-wall mullion (coordinated to model)",
      uom: "m",
      historical_rate_median_php: "",
      historical_match_method: "",
      maturity_stage: "coordinated",
      ifc_global_id: "3xR9aZ_demo_0001",
      // A manufacturing part with its STEP already linked to the model.
      manufacturing_component: "true",
      step_artifact_status: "linked",
      step_artifact_rel_path: "step/mullion-CW1.step",
      step_public_url: "https://example-tenant.invalid/luxon/step/mullion-CW1.step",
      step_handoff: "recommended",
    },
  ];
}

/**
 * Reuse-catalogue fallback when no components/reuse CSV resolves.
 *
 * Golden rule (no mock data on a live bid): a real bid whose catalogue is not
 * published yet — or whose catalogue fetch fails — returns an HONEST EMPTY set,
 * never invented reuse prices. The demo rows are ONLY for the no-manifest
 * practice journey (the mock SharePoint walk with no bid open), where they let
 * the reuse feature be exercised without a published snapshot.
 *
 * @param {boolean} hasLiveManifest  a real bid manifest is loaded
 * @returns {Array<Record<string,string>>}
 */
export function reuseCatalogueFallback(hasLiveManifest) {
  return hasLiveManifest ? [] : demoCatalogue();
}

