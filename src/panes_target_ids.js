/**
 * Phase 14 — real mesh ids for a right-pane transformation card.
 *
 * Symbolic placeholders (`["vendor_catalog_fit"]`) highlight nothing in xeokit.
 * Item arrays already on the snapshot supply object ids, IFC ids, and marks.
 * When those arrays were not read, the card keeps its kind as the only id.
 */

const ID_KEYS = [
  "objectId",
  "object_id",
  "ifc_global_id",
  "ifcGlobalId",
  "entityId",
  "entity_id",
  "mark",
  "id",
  "name",
  "stepRelPath",
  "stem",
];

function clean(value) {
  return String(value ?? "").trim();
}

function idOf(item) {
  if (typeof item === "string" || typeof item === "number") return clean(item);
  if (!item || typeof item !== "object") return "";
  for (const key of ID_KEYS) {
    const raw = item[key];
    if (raw != null && !Array.isArray(raw) && clean(raw)) return clean(raw);
  }
  if (Array.isArray(item.objectIds)) {
    for (const id of item.objectIds) {
      if (clean(id)) return clean(id);
    }
  }
  return "";
}

function idsFrom(list) {
  if (!Array.isArray(list) || !list.length) return [];
  const out = [];
  for (const item of list) {
    const id = idOf(item);
    if (id && !out.includes(id)) out.push(id);
  }
  return out;
}

function firstIds(lists) {
  for (const list of lists) {
    const ids = idsFrom(list);
    if (ids.length) return ids;
  }
  return null;
}

function sourceLists(kind, manifest, dfma, rcd) {
  const v = manifest?.viewer && typeof manifest.viewer === "object" ? manifest.viewer : {};
  const map = {
    fix_datum_lock: [dfma?.fixUnready, v.fixUnready, manifest?.fixUnready, rcd?.fixUnready],
    parts_bank_reuse: [
      dfma?.bankedAssemblies,
      v.bankedAssemblies,
      manifest?.bankedAssemblies,
      v.partsBank?.items,
      v.partsBank?.candidates,
    ],
    vendor_catalog_fit: [
      dfma?.vendorWants,
      Array.isArray(v.vendorWants) ? v.vendorWants : v.vendorWants?.items,
      manifest?.vendorWants,
    ],
    osm_unbound_interface: [dfma?.osmItems, v.osmItems, manifest?.osmItems],
    revision_stale_reconcile: [
      dfma?.revisionStale,
      v.revisionStale,
      manifest?.revisionStale,
      rcd?.revisionStale,
      rcd?.rows,
    ],
    return_pack_ready: [dfma?.deliverables, v.deliverables, manifest?.deliverables, v.returnPack?.items],
    priced_boq_moved: [dfma?.pricedBoqMoved, v.pricedBoq?.moved, manifest?.pricedBoqMoved],
    production_handoff_ready: [
      dfma?.productionSchedule,
      v.productionHandoff?.rows,
      manifest?.productionSchedule,
    ],
    mai_reuse_pending: [dfma?.maiReusePending, v.maiReuse?.items, manifest?.maiReusePending],
    tolerance_gap_formless: [
      dfma?.masterlist?.rows ||
        dfma?.assemblyMasterlist?.rows ||
        v.masterlist?.rows ||
        v.assemblyMasterlist?.rows ||
        manifest?.masterlist?.rows,
    ],
    rcd_proposals: [rcd?.proposals, rcd?.rows, v.rcd?.proposals, v.rcd?.rows],
    step_leaf_minting: [v.ownerGltf?.files],
    document_control_review: [v.documentControl, manifest?.documentControl, v.document_control],
    decision_interpret: [dfma?.interpretRows, dfma?.interpretDrafts, v.interpretDrafts],
  };
  return map[kind] || [];
}

/**
 * @param {string} kind
 * @param {{ manifest?: object|null, dfma?: object|null, rcd?: object|null }} [state]
 * @param {string[]|null} [fallback]
 * @returns {string[]}
 */
/** Sheet and place shared by every item on the card. Mixed or missing stamps stay off. */
export function resolveTransformSpatialStamp(kind, state = {}) {
  const manifest = state?.manifest && typeof state.manifest === "object" ? state.manifest : null;
  const dfma = state?.dfma && typeof state.dfma === "object" ? state.dfma : null;
  const rcd = state?.rcd && typeof state.rcd === "object" ? state.rcd : null;
  let items = [];
  for (const list of sourceLists(String(kind || ""), manifest, dfma, rcd)) {
    if (!Array.isArray(list)) continue;
    const objects = list.filter((item) => item && typeof item === "object");
    if (objects.length) {
      items = objects;
      break;
    }
  }
  const sheets = [...new Set(items.map((item) => clean(item.sheet || item.sheetId)).filter(Boolean))];
  const places = [...new Set(items.map((item) => clean(item.place || item.volume)).filter(Boolean))];
  const stamp = {};
  if (sheets.length === 1) stamp.sheet = sheets[0];
  if (places.length === 1) stamp.place = places[0];
  return stamp;
}

export function resolveTransformTargetIds(kind, state = {}, fallback = null) {
  const manifest = state?.manifest && typeof state.manifest === "object" ? state.manifest : null;
  const dfma = state?.dfma && typeof state.dfma === "object" ? state.dfma : null;
  const rcd = state?.rcd && typeof state.rcd === "object" ? state.rcd : null;
  const found = firstIds(sourceLists(String(kind || ""), manifest, dfma, rcd));
  if (found) return found;
  if (Array.isArray(fallback) && fallback.length) return fallback.map((id) => clean(id)).filter(Boolean);
  return [clean(kind) || "transform"];
}
