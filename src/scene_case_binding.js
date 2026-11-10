/** Explicit scene identity for one pinned case. A pick does not start generation. */
import { tr } from "./i18n.js";

const PICK_KEYS = ["id", "objectId", "object_id", "entityId", "entity_id", "globalId", "global_id", "ifc_global_id", "section_path"];

const text = (value) => value == null ? "" : String(value).trim();

function pickKeys(occurrence) {
  const keys = [];
  for (const key of PICK_KEYS) {
    const value = text(occurrence?.[key]);
    if (value && !keys.includes(value)) keys.push(value);
  }
  return keys;
}

function coordinates(occurrence) {
  const value = occurrence?.coordinates;
  if (Array.isArray(value) && value.length === 3 && value.every((item) => typeof item === "number" && Number.isFinite(item))) return "recorded";
  return "unknown";
}

function geometry(occurrence) {
  const value = text(occurrence?.geometry);
  if (value === "present") return "present";
  if (!value || value === "missing") return "missing";
  return "unknown";
}

export function bindSceneOccurrence(occurrence, mappings, pin = {}) {
  const source = occurrence && typeof occurrence === "object" ? occurrence : {};
  const cut = source.cut_plane && typeof source.cut_plane === "object" ? source.cut_plane : {};
  const result = {
    version: 1,
    status: "unknown",
    reason: "occurrence_not_mapped",
    prefix: text(pin.prefix),
    run: text(pin.run),
    entity_keys: pickKeys(source),
    instance_id: "",
    case_id: "",
    coordinates: coordinates(source),
    geometry: geometry(source),
    geometric_cut: text(cut.plane_id) ? "recorded" : "not_recorded",
    layered_schematic: source.layered_schematic === "proposal" ? "proposal" : "not_recorded",
    construction_detail: source.construction_detail === "issued" && text(source.issued_sha256) ? "issued" : "not_recorded",
    document_only_usable: true,
    candidate_similarity: source.similarity ?? null,
    demonstrated_compatibility: "not_demonstrated",
    engineering_approved: false,
    starts_generation: false,
    starts_process: false,
    mcp_invocation: null,
    pin: {
      prefix: text(pin.prefix), run: text(pin.run), account: text(pin.account),
      revision: text(pin.revision), case_id: "", instance_id: "",
    },
  };
  const inScope = [];
  const foreign = [];
  for (const row of Array.isArray(mappings) ? mappings : []) {
    if (!row || typeof row !== "object") continue;
    const ids = [row.entity_id, row.instance_id, row.native_id].map(text).filter(Boolean);
    if (!result.entity_keys.length || !result.entity_keys.some((key) => ids.includes(key))) continue;
    if (text(row.prefix) !== result.prefix) { foreign.push("cross_project"); continue; }
    if (text(pin.firm) && text(row.firm) && text(row.firm) !== text(pin.firm)) { foreign.push("cross_firm"); continue; }
    if (text(row.run) !== result.run) { foreign.push("wrong_run"); continue; }
    if (!text(row.instance_id) || !text(row.case_id)) { foreign.push("mapping_incomplete"); continue; }
    inScope.push(row);
  }
  const instances = new Set(inScope.map((row) => text(row.instance_id)));
  const cases = new Set(inScope.map((row) => text(row.case_id)));
  if (instances.size > 1 || cases.size > 1) {
    result.status = "ambiguous";
    result.reason = "duplicate_occurrence";
    return result;
  }
  if (inScope.length === 1) {
    result.status = "bound";
    result.reason = result.coordinates === "unknown" ? "unknown_coordinates" : "exact_entity";
    result.instance_id = text(inScope[0].instance_id);
    result.case_id = text(inScope[0].case_id);
    result.pin.instance_id = result.instance_id;
    result.pin.case_id = result.case_id;
    return result;
  }
  if (!result.entity_keys.length) {
    result.status = "document_only";
    result.reason = text(source.mark || source.name) ? "mark_is_not_identity" : "no_entity";
    return result;
  }
  if (foreign.length) {
    result.status = "refused";
    result.reason = foreign[0];
    result.document_only_usable = foreign[0] !== "cross_project";
    return result;
  }
  if (result.geometry === "missing") result.reason = "missing_geometry";
  return result;
}

export function contextStillCurrent(held, next) {
  if (!held || held.status === "refused" || held.status === "ambiguous") return false;
  const pin = held.pin || {};
  const live = next || {};
  const keys = ["prefix", "run", "account", "revision", "case_id", "instance_id"];
  return keys.every((key) => !pin[key] || !live[key] || pin[key] === live[key]);
}

export function sectionCarry(binding, sectionBasis) {
  const interfaces = Array.isArray(sectionBasis?.interfaces) ? sectionBasis.interfaces : [];
  const wanted = text(binding?.interface_id);
  const matches = wanted ? interfaces.filter((row) => text(row?.interface_id) === wanted) : interfaces;
  let interfaceId = "";
  let interfaceStatus = "not_recorded";
  if (matches.length === 1 && text(matches[0]?.interface_id)) {
    interfaceId = text(matches[0].interface_id);
    interfaceStatus = "recorded";
  } else if (matches.length > 1) interfaceStatus = "ambiguous";
  return {
    interface_id: interfaceId,
    interface_status: interfaceStatus,
    geometric_cut: binding?.geometric_cut === "recorded" ? "recorded" : "not_recorded",
    layered_schematic: binding?.layered_schematic === "proposal" ? "proposal" : "not_recorded",
    construction_detail: binding?.construction_detail === "issued" ? "issued" : "not_recorded",
    document_only_usable: binding?.status !== "refused",
    engineering_approved: false,
  };
}

export function sectionCarryText(carry) {
  const cut = carry.geometric_cut === "recorded" ? tr("Geometric cut recorded") : tr("Geometric cut not recorded");
  const schematic = carry.layered_schematic === "proposal" ? tr("Layered schematic is a proposal") : tr("Layered schematic not recorded");
  const detail = carry.construction_detail === "issued" ? tr("Construction detail issued") : tr("Construction detail not recorded");
  return `${tr("Interface identity")}: ${carry.interface_id || tr("Not recorded")}. ${cut}. ${schematic}. ${detail}. ${tr("Document-only review remains available.")}`;
}
