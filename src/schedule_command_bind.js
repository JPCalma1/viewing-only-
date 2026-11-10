/**
 * Stamp Command GET bind cells onto production_schedule.csv rows.
 *
 * Process CSV has as-of / FFF / STEP. Command overlays generated-STEP,
 * Decision Space authorization, the factory pack / FA, and Return
 * receipts. Components must consume that bind — not reconstruct it from
 * Withdraw or Decision Space.
 *
 * Missing Command payload stays unread. Never invents shop completion.
 */

import { _gatewayFetch } from "./manufacturing_gateway.js";
import { parseBidPrefixForViewer } from "./versions_bid_helpers.js";

const METHODOLOGY_KEYS = [
  "methodology_prefix",
  "methodology_project",
  "methodology_bid",
  "methodology_snapshot",
  "methodology_subject",
  "methodology_source",
  "methodology_source_revision",
  "methodology_coverage",
  "methodology_coverage_reason",
  "methodology_proposed",
  "methodology_authorized",
  "methodology_authorized_subject",
  "methodology_applicability",
  "methodology_applicable",
  "methodology_review_required",
  "methodology_review_reason",
  "methodology_assessment_complete",
  "methodology_recovery",
  "methodology_next",
];

function methodologyFromMatch(match, bidId) {
  if (!text(match?.methodology_coverage) && !text(match?.methodology_prefix)) return {};
  const ownedBid = text(match?.methodology_bid);
  const wanted = String(bidId || "").trim();
  const parsed = parseBidPrefixForViewer(text(match?.methodology_prefix));
  const foreign =
    Boolean(wanted) &&
    ((ownedBid && ownedBid !== wanted) || (parsed?.bid && parsed.bid !== wanted && parsed.project !== wanted));
  const out = {};
  if (foreign) {
    for (const key of METHODOLOGY_KEYS) out[key] = "";
    out.methodology_prefix = text(match?.methodology_prefix);
    out.methodology_project = text(match?.methodology_project);
    out.methodology_bid = ownedBid;
    out.methodology_coverage = "unresolved";
    out.methodology_coverage_reason = "other_bid";
    out.methodology_next = "Open Decision Space";
    return out;
  }
  for (const key of METHODOLOGY_KEYS) out[key] = text(match?.[key]);
  return out;
}

const AUTH_KEYS = [
  "authorized_state",
  "authorized_entry_id",
  "authorized_kind",
  "authorized_actor",
  "authorized_at",
  "authorized_revision",
  "authorized_consume_revision",
  "authorized_consume_later_mill_part_type_id",
  "authorized_consume_basis",
  "authorized_consume_as_of",
  "authorized_consume_source_prefix",
  "authorized_consume_part_type_id",
  "authorized_mill_part_type_id",
  "authorized_modality",
  "authorized_place",
  "authorized_acoustic_value",
  "authorized_acoustic_unit",
  "authorized_acoustic_key",
  "authorized_acoustic_source",
  "authorized_fire_value",
  "authorized_fire_unit",
  "authorized_fire_key",
  "authorized_fire_source",
  "authorized_partition_type",
  "authorized_partition_key",
  "authorized_partition_source",
  "make_or_buy",
  "proposal_basis",
  "acceptance_requirement",
  "recommended_vendor_id",
  "interpreter",
  "rationale",
  "source_from",
  "mill_part_type_id",
];

const HANDOFF_KEYS = [
  "handoff_pack_status",
  "handoff_pack_revision",
  "handoff_factory_id",
  "handoff_order_id",
  "handoff_item_count",
  "handoff_fa_status",
  "handoff_fa_pack_revision",
  "handoff_fa_order_id",
];

const REUSE_KEYS = [
  "reuse_source_prefix",
  "reuse_basis",
  "reuse_as_of",
  "reuse_state",
  "reuse_part_type_id",
  "reuse_source_revision",
  "reuse_later_revision",
  "reuse_later_revision_basis",
  "reuse_envelope_l_mm",
  "reuse_envelope_w_mm",
  "reuse_envelope_t_mm",
  "reuse_acoustic_value",
  "reuse_acoustic_unit",
  "reuse_acoustic_key",
  "reuse_acoustic_source",
  "reuse_later_acoustic_value",
  "reuse_later_acoustic_unit",
  "reuse_later_acoustic_key",
  "reuse_later_acoustic_source",
  "reuse_fire_value",
  "reuse_fire_unit",
  "reuse_fire_key",
  "reuse_fire_source",
  "reuse_later_fire_value",
  "reuse_later_fire_unit",
  "reuse_later_fire_key",
  "reuse_later_fire_source",
  "reuse_later_name_basis",
  "reuse_interface_id",
  "reuse_interface_a",
  "reuse_interface_b",
  "reuse_interface_requirement",
  "reuse_later_interface_basis",
  "reuse_later_interface_id",
  "reuse_later_interface_a",
  "reuse_later_interface_b",
  "reuse_later_interface_requirement",
  "reuse_partition_type",
  "reuse_partition_key",
  "reuse_partition_source",
  "reuse_later_partition_type",
  "reuse_later_partition_key",
  "reuse_later_partition_source",
  "reuse_later_mill_part_type_id",
  "reuse_later_envelope_l_mm",
  "reuse_later_envelope_w_mm",
  "reuse_later_envelope_t_mm",
  "reuse_later_envelope_basis",
  "reuse_current_source_partition_type",
  "reuse_current_source_partition_key",
  "reuse_current_source_partition_source",
  "reuse_current_source_fire_value",
  "reuse_current_source_fire_unit",
  "reuse_current_source_fire_key",
  "reuse_current_source_fire_source",
  "reuse_current_source_acoustic_value",
  "reuse_current_source_acoustic_unit",
  "reuse_current_source_acoustic_key",
  "reuse_current_source_acoustic_source",
];

const BOUGHT_KEYS = [
  "bought_state",
  "bought_order_id",
  "bought_actor",
  "bought_at",
  "bought_qty",
  "bought_qty_basis",
  "bought_qty_design",
];

const RETURN_KEYS = [
  "return_state",
  "return_deliverable_id",
  "return_ts",
  "return_files_ok",
];

const INTENT_KEYS = ["intent"];

const OSM_KEYS = ["sourcing_class"];

const QTY_KEYS = [
  "total_qty",
  "uom",
  "qty_basis",
  "authorized_qty",
  "authorized_uom",
  "authorized_qty_code",
  "authorized_qty_review",
  "current_takeoff_qty",
  "current_takeoff_uom",
];

const PLACE_KEYS = ["section_path", "description"];

const ENVELOPE_KEYS = ["envelope_l_mm", "envelope_w_mm", "envelope_t_mm"];

const IDENTITY_KEYS = ["native_id", "identity_why", "extract_source"];

const REQUIREMENT_KEYS = [
  "acoustic_value",
  "acoustic_unit",
  "acoustic_key",
  "acoustic_source",
  "fire_value",
  "fire_unit",
  "fire_key",
  "fire_source",
  "partition_type",
  "partition_key",
  "partition_source",
];

const PACK_ISSUED_KEYS = [
  "pack_controlling_doc_revision",
  "pack_step_artifact_rel_path",
  "pack_envelope_l_mm",
  "pack_envelope_w_mm",
  "pack_envelope_t_mm",
  "pack_sourcing_class",
  "pack_takeoff_qty",
  "pack_takeoff_uom",
  "pack_native_id",
  "pack_identity_why",
  "pack_extract_source",
  "pack_method",
  "pack_method_basis",
  "pack_interface_id",
  "pack_interface_a",
  "pack_interface_b",
  "pack_interface_requirement",
  "pack_interface_basis",
  "pack_acceptance_requirement",
  "pack_acceptance_basis",
];

const INTERFACE_KEYS = [
  "interface_kind",
  "interface_id",
  "interface_a",
  "interface_b",
  "interface_requirement",
  "interface_basis",
  "interface_conflict",
];

const STEP_KEYS = [
  "step_artifact_rel_path",
  "step_artifact_status",
  "prerequisites",
];

function text(value) {
  return String(value == null ? "" : value).trim();
}

function emptyHandoff() {
  return {
    handoff_pack_status: "unread",
    handoff_pack_revision: "",
    handoff_factory_id: "",
    handoff_order_id: "",
    handoff_item_count: "",
    handoff_fa_status: "",
    handoff_fa_pack_revision: "",
    handoff_fa_order_id: "",
  };
}

/** @param {Record<string, unknown>|null|undefined} payload @param {string} bidId */
export function pickCommandBid(payload, bidId) {
  const bids = Array.isArray(payload?.bids) ? payload.bids : [];
  const want = text(bidId);
  if (want) {
    const hit = bids.find((b) => text(b?.bid_id) === want);
    return hit && typeof hit === "object" ? hit : null;
  }
  if (bids.length === 1 && typeof bids[0] === "object") return bids[0];
  return null;
}

/** @param {Record<string, unknown>|null|undefined} bid */
export function handoffCellsFromBid(bid) {
  const out = emptyHandoff();
  const seq = Array.isArray(bid?.master_production_sequence)
    ? bid.master_production_sequence
    : [];
  const first = seq[0] && typeof seq[0] === "object" ? seq[0] : {};
  const block =
    bid?.manufacturing && typeof bid.manufacturing.factory_handoff === "object"
      ? bid.manufacturing.factory_handoff
      : {};
  for (const key of HANDOFF_KEYS) {
    const fromSeq = text(first[key]);
    if (fromSeq) out[key] = fromSeq;
  }
  if (out.handoff_pack_status !== "present" && block.pack_present === true) {
    out.handoff_pack_status = "present";
  }
  if (!out.handoff_pack_revision) out.handoff_pack_revision = text(block.pack_revision);
  if (!out.handoff_factory_id) out.handoff_factory_id = text(block.factory_id);
  if (!out.handoff_order_id) out.handoff_order_id = text(block.order_id);
  if (!out.handoff_item_count && block.item_count != null && block.item_count !== "") {
    out.handoff_item_count = String(block.item_count);
  }
  if (!out.handoff_fa_status) out.handoff_fa_status = text(block.fa_status);
  if (!out.handoff_fa_pack_revision) {
    out.handoff_fa_pack_revision = text(block.fa_pack_revision);
  }
  if (!out.handoff_fa_order_id) out.handoff_fa_order_id = text(block.fa_order_id);
  if (out.handoff_pack_status !== "present") out.handoff_pack_status = "unread";
  return out;
}

function rowKeys(row) {
  return new Set(
    [text(row?.component_id), text(row?.boq_line_id), text(row?.schedule_row_id)].filter(
      Boolean,
    ),
  );
}

function pickSequenceRow(sequence, row) {
  const wanted = rowKeys(row);
  if (!wanted.size) return null;
  for (const item of sequence) {
    if (!item || typeof item !== "object") continue;
    const keys = rowKeys(item);
    for (const k of wanted) {
      if (keys.has(k)) return item;
    }
  }
  return null;
}

/**
 * @param {Array<Record<string, string>>} rows
 * @param {Record<string, unknown>|null|undefined} payload
 * @param {string} [bidId]
 */
export function applyCommandBindToScheduleRows(rows, payload, bidId) {
  const list = Array.isArray(rows) ? rows : [];
  const bid = pickCommandBid(payload, bidId);
  if (!bid) return list.map((row) => ({ ...row }));
  const handoff = handoffCellsFromBid(bid);
  const sequence = Array.isArray(bid.master_production_sequence)
    ? bid.master_production_sequence
    : [];
  return list.map((row) => {
    const out = { ...row, ...handoff };
    const match = pickSequenceRow(sequence, row);
    if (match) {
      for (const key of AUTH_KEYS) {
        out[key] = text(match[key]);
      }
      for (const key of REUSE_KEYS) {
        out[key] = text(match[key]);
      }
      for (const key of BOUGHT_KEYS) {
        out[key] = text(match[key]);
      }
      for (const key of RETURN_KEYS) {
        out[key] = text(match[key]);
      }
      for (const key of INTENT_KEYS) {
        out[key] = text(match[key]);
      }
      for (const key of OSM_KEYS) {
        out[key] = text(match[key]);
      }
      for (const key of QTY_KEYS) {
        const fromCmd = text(match[key]);
        if (fromCmd && !text(out[key])) out[key] = fromCmd;
      }
      for (const key of PLACE_KEYS) {
        const fromCmd = text(match[key]);
        if (fromCmd && !text(out[key])) out[key] = fromCmd;
      }
      for (const key of ENVELOPE_KEYS) {
        const fromCmd = text(match[key]);
        if (fromCmd && !text(out[key])) out[key] = fromCmd;
      }
      for (const key of IDENTITY_KEYS) {
        const fromCmd = text(match[key]);
        if (fromCmd && !text(out[key])) out[key] = fromCmd;
      }
      for (const key of REQUIREMENT_KEYS) {
        const fromCmd = text(match[key]);
        if (fromCmd && !text(out[key])) out[key] = fromCmd;
      }
      for (const key of PACK_ISSUED_KEYS) {
        out[key] = text(match[key]);
      }
      for (const key of INTERFACE_KEYS) {
        out[key] = text(match[key]);
      }
      Object.assign(out, methodologyFromMatch(match, bidId));
      if (!text(out.step_artifact_rel_path)) {
        for (const key of STEP_KEYS) {
          const fromCmd = text(match[key]);
          if (fromCmd && !text(out[key])) out[key] = fromCmd;
        }
      }
    }
    return out;
  });
}

/** @param {string} project */
export async function fetchCommandBindPayload(project) {
  const slug = text(project);
  if (!slug) return null;
  try {
    const r = await _gatewayFetch(
      `/v1/projects/${encodeURIComponent(slug)}/dashboard/production-command`,
    );
    if (!r.ok) return null;
    const data = await r.json();
    return data && typeof data === "object" ? data : null;
  } catch {
    return null;
  }
}
