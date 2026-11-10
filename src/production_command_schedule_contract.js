/**
 * Visible execution contract for an issued production-schedule row.
 *
 * Reads authored cells only. Missing revision / STEP / Approve / FFF stay unread.
 * Never invents shop completion, dates, FFF, or an actor from a hash.
 */

import { FFF_FACE_LABEL, FFF_UNREAD_LINE, normalizeFff } from "./fff_face_read.js";
import { tr } from "./i18n.js";
import { maturityWordLine } from "./maturity_words.js";
import { corpusReuseLine, corpusReuseUnread } from "./part_corpus_reuse_face.js";
import {
  scheduleAuthorizedFireSourceLine,
  scheduleAuthorizedPartitionSourceLine,
  scheduleAuthorizedStcSourceLine,
} from "./schedule_authorized_source_face.js";
import {
  scheduleAuthorizedFireLine,
  scheduleAuthorizedPartitionLine,
  schedulePackFireStaleLine,
  schedulePackPartitionStaleLine,
} from "./schedule_pack_fire_face.js";
import { schedulePackEngineeringStaleLine } from "./schedule_pack_engineering_face.js";
import { useCaseLivedLine } from "./use_case_lived.js";
import { scheduleRequirementLine } from "./volume_requirement_face.js";
import { methodologySurfaceLine } from "./methodology_surface_line.js";

export { scheduleRequirementLine };

function text(value) {
  return String(value == null ? "" : value).trim();
}

function staleDrawing(row) {
  return ["true", "1", "yes"].includes(text(row?.has_stale_drawing).toLowerCase());
}

function envelopeUnread(value) {
  const raw = text(value);
  return !raw || raw === "0" || /%/.test(raw) || raw.startsWith("=");
}

/** Authored L×W×T or empty. 0 / % / = unread. Never a bbox. */
function envelopeTriple(row, prefix) {
  const key = String(prefix || "");
  const length = text(row?.[`${key}envelope_l_mm`]);
  const width = text(row?.[`${key}envelope_w_mm`]);
  const height = text(row?.[`${key}envelope_t_mm`]);
  if (envelopeUnread(length) || envelopeUnread(width) || envelopeUnread(height)) {
    return "";
  }
  return `${length}×${width}×${height}`;
}

/** Pack vs current Form envelope. Missing current stays current. */
export function schedulePackEnvelopeStaleLine(row, packPrefix, currentPrefix) {
  const current = envelopeTriple(row, currentPrefix);
  if (!current) return "";
  const pack = envelopeTriple(row, packPrefix);
  if (pack === current) return "";
  return tr("Pack envelope {pack} — current issued is {current} — named human must rebuild")
    .replace("{pack}", pack || tr("unread"))
    .replace("{current}", current);
}

function sourcingUnread(value) {
  const raw = text(value);
  return !raw || raw === "0" || /%/.test(raw) || raw.startsWith("=");
}

function authoredSourcingClass(value) {
  if (sourcingUnread(value)) return "";
  const cls = text(value).toLowerCase().replace(/[\s-]+/g, "_");
  return cls === "osm" || cls === "csm" || cls === "by_others" ? cls : "";
}

/** Pack vs current OSM class. Missing current stays current. */
export function schedulePackOsmStaleLine(row, packKey, currentKey) {
  const current = authoredSourcingClass(row?.[currentKey]);
  if (!current) return "";
  const pack = authoredSourcingClass(row?.[packKey]);
  if (pack === current) return "";
  return tr("Pack OSM {pack} — current issued is {current} — named human must rebuild")
    .replace("{pack}", pack || tr("unread"))
    .replace("{current}", current);
}

function requirementUnread(value) {
  const raw = text(value);
  return !raw || raw === "0" || /%/.test(raw) || raw.startsWith("=");
}

/** Compact authored STC token. Stud mm is not STC. */
function acousticToken(row, prefix) {
  const key = String(prefix || "");
  const value = text(row?.[`${key}acoustic_value`]);
  const unit = text(row?.[`${key}acoustic_unit`]).toUpperCase();
  const note = text(row?.[`${key}acoustic_key`]);
  if (requirementUnread(value) || unit !== "STC") return "";
  return requirementUnread(note) ? `STC ${value}` : `STC ${value} — ${note}`;
}

/** Pack vs current authored STC. Missing current stays current. */
export function schedulePackRequirementStaleLine(row, packPrefix, currentPrefix) {
  const current = acousticToken(row, currentPrefix);
  if (!current) return "";
  const pack = acousticToken(row, packPrefix);
  if (pack === current) return "";
  return tr("Pack requirement {pack} — current issued is {current} — named human must rebuild")
    .replace("{pack}", pack || tr("unread"))
    .replace("{current}", current);
}

function takeoffUnread(value) {
  const raw = text(value);
  return !raw || raw === "0" || /%/.test(raw) || raw.startsWith("=");
}

function takeoffToken(qty, uom) {
  if (takeoffUnread(qty)) return "";
  const unit = text(uom);
  if (!unit || takeoffUnread(unit)) return text(qty);
  return `${text(qty)} ${unit}`;
}

function identityUnread(value) {
  const raw = text(value);
  return !raw || raw === "0" || /%/.test(raw) || raw.startsWith("=");
}

/** Pack or current GlobalId token. Unread why stays visible. Missing stays empty. */
function identityToken(row, prefix) {
  const key = String(prefix || "");
  const nid = text(row?.[`${key}native_id`]);
  const why = text(row?.[`${key}identity_why`]);
  if (!identityUnread(nid)) return nid;
  if (identityUnread(why)) return "";
  return `${tr("unread")} — ${why}`;
}

/** Pack vs current extract identity. Missing current stays current. A Name is not identity. */
export function schedulePackIdentityStaleLine(row, packPrefix, currentPrefix) {
  const current = identityToken(row, currentPrefix);
  if (!current) return "";
  const pack = identityToken(row, packPrefix);
  if (pack === current) return "";
  return tr("Pack native id {pack} — current issued is {current} — named human must rebuild")
    .replace("{pack}", pack || tr("unread"))
    .replace("{current}", current);
}

/** Pack vs current takeoff qty. A conflict does not choose a number. Missing current stays current. */
export function schedulePackTakeoffStaleLine(row, packQtyKey, currentQtyKey, packUomKey, currentUomKey) {
  if (text(row?.qty_basis) === "conflict") {
    const pack = takeoffToken(row?.[packQtyKey], row?.[packUomKey]);
    if (!pack) return "";
    return tr(
      "Pack takeoff {pack} — current quantities disagree — named human must rebuild",
    ).replace("{pack}", pack);
  }
  const current = takeoffToken(row?.[currentQtyKey], row?.[currentUomKey]);
  if (!current) return "";
  const pack = takeoffToken(row?.[packQtyKey], row?.[packUomKey]);
  if (pack === current) return "";
  return tr("Pack takeoff {pack} — current issued is {current} — named human must rebuild")
    .replace("{pack}", pack || tr("unread"))
    .replace("{current}", current);
}

/** Sibling reuse as-of is later than this bid's Approve clock. */
function supersededReuse(row) {
  const reuseAsOf = text(row?.reuse_as_of);
  const approvedAt = text(row?.authorized_at);
  if (!reuseAsOf || !approvedAt || /%/.test(reuseAsOf) || /%/.test(approvedAt)) {
    return false;
  }
  return reuseAsOf > approvedAt;
}

/** Approve bound a different consume revision than the current bank. */
function supersededConsumeRevision(row) {
  const approved = text(row?.authorized_consume_revision);
  const current = text(row?.reuse_source_revision);
  if (
    !approved ||
    !current ||
    approved === "0" ||
    current === "0" ||
    /%/.test(approved) ||
    /%/.test(current) ||
    approved.startsWith("=") ||
    current.startsWith("=")
  ) {
    return false;
  }
  return approved !== current;
}

/** Approve bound a different drawing revision than the issued row. */
function supersededAuthRevision(row) {
  const approved = text(row?.authorized_revision);
  const issued = text(row?.controlling_doc_revision);
  if (!approved || !issued || /%/.test(approved) || /%/.test(issued)) {
    return false;
  }
  return approved !== issued;
}

/** Approve bound a different Process mill id than the current part_index. */
function supersededAuthorizedMill(row) {
  const unread = (value) =>
    !value || value === "0" || /%/.test(value) || value.startsWith("=");
  const approved = text(row?.authorized_mill_part_type_id);
  const current = text(row?.mill_part_type_id);
  if (unread(approved) || unread(current)) return false;
  return approved !== current;
}

/** Approve bound a different STC than the current issued overlay. */
function supersededAuthorizedRequirement(row) {
  const unread = (value) =>
    !value || value === "0" || /%/.test(value) || value.startsWith("=");
  const approved = text(row?.authorized_acoustic_value);
  const approvedUnit = text(row?.authorized_acoustic_unit).toUpperCase();
  const current = text(row?.acoustic_value);
  const currentUnit = text(row?.acoustic_unit).toUpperCase();
  if (unread(approved) || unread(current) || approvedUnit !== "STC" || currentUnit !== "STC") {
    return false;
  }
  const approvedKey = text(row?.authorized_acoustic_key);
  const currentKey = text(row?.acoustic_key);
  return approved !== current || approvedKey !== currentKey;
}

/** @param {Record<string, unknown>|null|undefined} row */
/** Approved Form · Formless · Fix vs the issued cell. Same word stays quiet. */
export function scheduleAuthorizedModalityLine(row) {
  const approved = normalizeFff(row?.authorized_modality);
  const live = normalizeFff(row?.dfma_modality);
  if (!approved || !live || approved === live) return "";
  return tr(
    "Authorized {approved} — current issued is {current} — named human must re-Approve",
  )
    .replace("{approved}", FFF_FACE_LABEL[approved])
    .replace("{current}", FFF_FACE_LABEL[live]);
}

/** Approved room vs the issued section path. KING is not GUESTROOM KING. */
export function scheduleAuthorizedPlaceLine(row) {
  const raw = (value) => {
    const token = text(value);
    if (!token || token === "0" || /%/.test(token) || token.startsWith("=")) return "";
    return token;
  };
  const approved = raw(row?.authorized_place);
  const live = raw(row?.section_path);
  if (!approved || !live || approved.toLowerCase() === live.toLowerCase()) return "";
  return tr(
    "Authorized place {approved} — current issued is {current} — named human must re-Approve",
  )
    .replace("{approved}", approved)
    .replace("{current}", live);
}

export function scheduleAuthorizationLine(row) {
  const state = text(row?.authorized_state).toLowerCase();
  const id = text(row?.authorized_entry_id);
  const actor = text(row?.authorized_actor);
  if (state === "committed") {
    if (staleDrawing(row)) {
      return tr("Authorized on a stale drawing — named human must re-Approve");
    }
    if (supersededReuse(row)) {
      return tr("Authorized on a superseded reuse — named human must re-Approve");
    }
    if (supersededConsumeRevision(row)) {
      return tr(
        "Authorized on consumed revision {approved} — current consume is {current} — named human must re-Approve",
      )
        .replace("{approved}", text(row?.authorized_consume_revision))
        .replace("{current}", text(row?.reuse_source_revision));
    }
    if (supersededAuthRevision(row)) {
      return tr("Authorized on revision {approved} — issued row is {issued} — named human must re-Approve")
        .replace("{approved}", text(row?.authorized_revision))
        .replace("{issued}", text(row?.controlling_doc_revision));
    }
    if (supersededAuthorizedMill(row)) {
      return tr(
        "Authorized mill {approved} — current issued is {current} — named human must re-Approve",
      )
        .replace("{approved}", text(row?.authorized_mill_part_type_id))
        .replace("{current}", text(row?.mill_part_type_id));
    }
    const modalityMoved = scheduleAuthorizedModalityLine(row);
    if (modalityMoved) return modalityMoved;
    const placeMoved = scheduleAuthorizedPlaceLine(row);
    if (placeMoved) return placeMoved;
    if (supersededAuthorizedRequirement(row)) {
      const currentKey = text(row?.acoustic_key);
      const source = text(row?.acoustic_source);
      const unread = (value) =>
        !value || value === "0" || /%/.test(value) || value.startsWith("=");
      const keyBit = unread(currentKey) ? "" : ` — ${currentKey}`;
      const src = unread(source) ? "" : ` · ${source}`;
      return tr(
        "Authorized requirement STC {approved} — current issued is STC {current}{key}{source} — named human must re-Approve",
      )
        .replace("{approved}", text(row?.authorized_acoustic_value))
        .replace("{current}", text(row?.acoustic_value))
        .replace("{key}", keyBit)
        .replace("{source}", src);
    }
    const fireMoved = scheduleAuthorizedFireLine(row);
    if (fireMoved) return fireMoved;
    const partitionMoved = scheduleAuthorizedPartitionLine(row);
    if (partitionMoved) return partitionMoved;
    const stcSource = scheduleAuthorizedStcSourceLine(row);
    if (stcSource) return stcSource;
    const fireSource = scheduleAuthorizedFireSourceLine(row);
    if (fireSource) return fireSource;
    const partitionSource = scheduleAuthorizedPartitionSourceLine(row);
    if (partitionSource) return partitionSource;
    return tr("Authorized: committed · {id} · {actor}")
      .replace("{id}", id || tr("unread"))
      .replace("{actor}", actor || tr("named human unread"));
  }
  if (state === "validated") {
    return tr("Validated — named human has not committed this row");
  }
  if (state === "proposed" || state === "open") {
    return tr("Decision open — named human has not Approved this row");
  }
  return tr("Not authorized — named human has not Approved this row");
}

export function scheduleNeedsApprove(row) {
  const committed = text(row?.authorized_state).toLowerCase() === "committed";
  if (!committed) return true;
  return (
    staleDrawing(row) ||
    supersededReuse(row) ||
    supersededConsumeRevision(row) ||
    supersededAuthRevision(row) ||
    supersededAuthorizedMill(row) ||
    Boolean(scheduleAuthorizedModalityLine(row)) ||
    Boolean(scheduleAuthorizedPlaceLine(row)) ||
    supersededAuthorizedRequirement(row) ||
    Boolean(scheduleAuthorizedFireLine(row)) ||
    Boolean(scheduleAuthorizedPartitionLine(row)) ||
    Boolean(scheduleAuthorizedStcSourceLine(row)) ||
    Boolean(scheduleAuthorizedFireSourceLine(row)) ||
    Boolean(scheduleAuthorizedPartitionSourceLine(row))
  );
}

/** Bid-level factory pack + FA. FA approved is not shop completed. */
export function scheduleHandoffLine(row) {
  const packStatus = text(row?.handoff_pack_status).toLowerCase();
  const packRev = text(row?.handoff_pack_revision);
  const factory = text(row?.handoff_factory_id);
  const fa = text(row?.handoff_fa_status).toLowerCase();
  const faRev = text(row?.handoff_fa_pack_revision);
  if (packStatus !== "present") {
    if (fa) {
      return tr("Factory pack unread · FA {status} — Withdraw has no transmittal for this bid")
        .replace("{status}", fa);
    }
    return tr("Factory pack unread — Withdraw has no transmittal for this bid");
  }
  let faLine = tr("FA unread");
  if (fa === "pending") {
    faLine = tr("FA pending — named human has not released first article");
  } else if (fa === "approved") {
    faLine = tr("FA approved — first article released; not shop completed");
  } else if (fa === "rejected") {
    faLine = tr("FA rejected — shop must not treat this as released");
  } else if (fa === "concession") {
    faLine = tr("FA concession — named exception; not shop completed");
  }
  let line = tr("Pack {rev} · factory {factory} · {fa}")
    .replace("{rev}", packRev || tr("unrevisioned"))
    .replace("{factory}", factory || tr("unread"))
    .replace("{fa}", faLine);
  if (faRev && packRev && faRev !== packRev) {
    line +=
      " · " +
      tr("FA bound to {faRev} — pack is {packRev} — named human must re-bind")
        .replace("{faRev}", faRev)
        .replace("{packRev}", packRev);
  }
  const packIssued = text(row?.pack_controlling_doc_revision);
  const currentIssued = text(row?.controlling_doc_revision);
  if (
    packIssued &&
    currentIssued &&
    !/%/.test(packIssued) &&
    !/%/.test(currentIssued) &&
    packIssued !== currentIssued
  ) {
    line +=
      " · " +
      tr("Pack issued {pack} — current issued is {current} — named human must rebuild")
        .replace("{pack}", packIssued)
        .replace("{current}", currentIssued);
  }
  const packStep = text(row?.pack_step_artifact_rel_path);
  const currentStep = text(row?.step_artifact_rel_path);
  if (
    currentStep &&
    !/%/.test(currentStep) &&
    !/%/.test(packStep) &&
    packStep !== currentStep
  ) {
    line +=
      " · " +
      tr("Pack STEP {pack} — current issued is {current} — named human must rebuild")
        .replace("{pack}", packStep || tr("unread"))
        .replace("{current}", currentStep);
  }
  const envelopeStale = schedulePackEnvelopeStaleLine(row, "pack_", "");
  if (envelopeStale) line += " · " + envelopeStale;
  const osmStale = schedulePackOsmStaleLine(row, "pack_sourcing_class", "sourcing_class");
  if (osmStale) line += " · " + osmStale;
  const requirementStale = schedulePackRequirementStaleLine(row, "pack_", "");
  if (requirementStale) line += " · " + requirementStale;
  const fireStale = schedulePackFireStaleLine(row, "pack_", "");
  if (fireStale) line += " · " + fireStale;
  const partitionStale = schedulePackPartitionStaleLine(row, "pack_", "");
  if (partitionStale) line += " · " + partitionStale;
  const takeoffStale = schedulePackTakeoffStaleLine(
    row,
    "pack_takeoff_qty",
    "current_takeoff_qty",
    "pack_takeoff_uom",
    "current_takeoff_uom",
  );
  if (takeoffStale) line += " · " + takeoffStale;
  const identityStale = schedulePackIdentityStaleLine(row, "pack_", "");
  if (identityStale) line += " · " + identityStale;
  const engineeringStale = schedulePackEngineeringStaleLine(row);
  if (engineeringStale) line += " · " + engineeringStale;
  return line;
}

/** Bid-level Return receipt. Pack left is not shop completed. */
export function scheduleReturnLine(row) {
  const state = text(row?.return_state).toLowerCase();
  if (state === "returned") {
    return tr("Returned {ts} · {n} files — pack left. Not shop executed.")
      .replace("{ts}", text(row?.return_ts) || tr("unread"))
      .replace("{n}", text(row?.return_files_ok) || tr("unread"));
  }
  if (state === "unread") {
    return tr("Return unread — Withdraw has no receipt for this bid");
  }
  return "";
}

export function scheduleNeedsReturn(row) {
  return text(row?.return_state).toLowerCase() === "unread";
}

/** Open μ RCD¹ squeeze on an issued row. Unread omitted. Never shop completed. */
export function scheduleIntentLine(row) {
  const intent = text(row?.intent);
  if (!intent || intent === "0" || /%/.test(intent)) return "";
  return useCaseLivedLine({ intent });
}

function sourcingClass(row) {
  return text(row?.sourcing_class).toLowerCase().replace(/[\s-]+/g, "_");
}

/** Authored scope_matrix class on an issued row. Unread omitted. Never shop completed. */
export function scheduleSourcingLine(row) {
  const cls = sourcingClass(row);
  if (cls === "osm") {
    return tr("OSM — owner supplies this item. Not shop fabricate.");
  }
  if (cls === "by_others") {
    return tr("By others — not this shop's fabricate. Not shop executed.");
  }
  return "";
}

/** Committed Decide make|buy on an issued row. Unread omitted. Buy ≠ OSM. */
export function scheduleMakeBuyLine(row) {
  const value = text(row?.make_or_buy).toLowerCase();
  if (value === "buy") {
    return tr("Buy — procure this item. Not shop fabricate.");
  }
  if (value === "make") {
    return tr("Make — shop fabricates this item.");
  }
  return "";
}

/** Committed Decide vendor on an issued row. Unread omitted. Not Process vendor_id. */
export function scheduleVendorLine(row) {
  const id = text(row?.recommended_vendor_id);
  if (!id || id === "0" || /%/.test(id)) return "";
  return tr("Vendor {id} — named human committed this vendor.")
    .replace("{id}", id);
}

/** Committed Decide interpreter + rationale. Confidence is never a why. */
export function scheduleBasisLine(row) {
  const interpreter = text(row?.interpreter);
  let rationale = text(row?.rationale);
  if (/%/.test(interpreter) || /%/.test(rationale)) return "";
  if (!interpreter && !rationale) return "";
  if (rationale.length > 140) rationale = `${rationale.slice(0, 137)}…`;
  if (interpreter && rationale) {
    return tr("Basis: {interpreter} — {rationale}")
      .replace("{interpreter}", interpreter)
      .replace("{rationale}", rationale);
  }
  if (interpreter) {
    return tr("Basis: {interpreter}").replace("{interpreter}", interpreter);
  }
  return tr("Basis: {rationale}").replace("{rationale}", rationale);
}

/** Committed Decide evidence file. Leftover glance unused. URLs omitted. */
export function scheduleSourceLine(row) {
  const src = text(row?.source_from);
  if (!src || src === "0" || /%/.test(src) || /^https?:/i.test(src)) return "";
  return tr("From: {source}").replace("{source}", src);
}

/** OSM / by_others / committed buy are not this shop's fabricate. */
export function scheduleActorLine(row) {
  const cls = sourcingClass(row);
  if (cls === "osm") {
    return tr("Actor: owner (OSM) — shop does not fabricate");
  }
  if (cls === "by_others") {
    return tr("Actor: others — shop does not fabricate");
  }
  if (text(row?.make_or_buy).toLowerCase() === "buy") {
    return tr("Actor: procure — shop does not fabricate");
  }
  return tr("Actor: shop");
}

export function scheduleNeedsWithdraw(row) {
  const packStatus = text(row?.handoff_pack_status).toLowerCase();
  if (packStatus !== "present") return true;
  const fa = text(row?.handoff_fa_status).toLowerCase();
  if (fa !== "approved" && fa !== "concession") return true;
  const packRev = text(row?.handoff_pack_revision);
  const faRev = text(row?.handoff_fa_pack_revision);
  if (packRev && faRev && packRev !== faRev) return true;
  const packIssued = text(row?.pack_controlling_doc_revision);
  const currentIssued = text(row?.controlling_doc_revision);
  if (
    packIssued &&
    currentIssued &&
    !/%/.test(packIssued) &&
    !/%/.test(currentIssued) &&
    packIssued !== currentIssued
  ) {
    return true;
  }
  const packStep = text(row?.pack_step_artifact_rel_path);
  const currentStep = text(row?.step_artifact_rel_path);
  if (
    currentStep &&
    !/%/.test(currentStep) &&
    !/%/.test(packStep) &&
    packStep !== currentStep
  ) {
    return true;
  }
  if (schedulePackEnvelopeStaleLine(row, "pack_", "")) return true;
  if (schedulePackOsmStaleLine(row, "pack_sourcing_class", "sourcing_class")) return true;
  if (schedulePackRequirementStaleLine(row, "pack_", "")) return true;
  if (schedulePackFireStaleLine(row, "pack_", "")) return true;
  if (schedulePackPartitionStaleLine(row, "pack_", "")) return true;
  if (
    schedulePackTakeoffStaleLine(
      row,
      "pack_takeoff_qty",
      "current_takeoff_qty",
      "pack_takeoff_uom",
      "current_takeoff_uom",
    )
  ) {
    return true;
  }
  if (schedulePackIdentityStaleLine(row, "pack_", "")) return true;
  if (schedulePackEngineeringStaleLine(row)) return true;
  return scheduleNeedsReturn(row);
}

/** Authored takeoff place · description. Never invents a room. */
export function schedulePlaceLine(row) {
  const path = text(row?.section_path);
  const desc = text(row?.description);
  const pathOk = path && path !== "0" && !/%/.test(path) && !path.startsWith("=");
  const descOk = desc && desc !== "0" && !/%/.test(desc) && !desc.startsWith("=");
  if (pathOk && descOk) {
    return tr("Place {path} — {description}").replace("{path}", path).replace("{description}", desc);
  }
  if (pathOk) {
    return tr("Place {path}").replace("{path}", path);
  }
  if (descOk) {
    return tr("Place unread — {description}").replace("{description}", desc);
  }
  return tr("Place unread — takeoff names no room on this row");
}

/** Authored Form Qto mm. Never a bbox. Never vendor SKU mm. */
export function scheduleEnvelopeLine(row) {
  const length = text(row?.envelope_l_mm);
  const width = text(row?.envelope_w_mm);
  const height = text(row?.envelope_t_mm);
  const unread = (value) =>
    !value || value === "0" || /%/.test(value) || value.startsWith("=");
  if (unread(length) || unread(width) || unread(height)) {
    return tr("Envelope unread — takeoff names no size on this row");
  }
  return tr("Envelope {L}×{W}×{H} mm")
    .replace("{L}", length)
    .replace("{W}", width)
    .replace("{H}", height);
}

/** Unread extract identity with a why — first move is RCD, not a guess. */
export function scheduleNeedsIdentity(row) {
  const nid = text(row?.native_id);
  const why = text(row?.identity_why);
  const unread = !nid || nid === "0" || /%/.test(nid) || nid.startsWith("=");
  if (!unread) return false;
  if (!why || why === "0" || /%/.test(why) || why.startsWith("=")) return false;
  return true;
}

/** Extract GlobalId. A Name is not identity. Unread names why + first move RCD. */
export function scheduleNativeIdLine(row) {
  const nid = text(row?.native_id);
  const why = text(row?.identity_why);
  const source = text(row?.extract_source);
  const unread =
    !nid || nid === "0" || /%/.test(nid) || nid.startsWith("=");
  if (unread) {
    if (why) {
      return tr("Native id unread — {why} — name the GlobalId on RCD").replace(
        "{why}",
        why,
      );
    }
    return tr("Native id unread — extract names no GlobalId on this row");
  }
  if (source) {
    return tr("Native id {id} · {source}")
      .replace("{id}", nid)
      .replace("{source}", source);
  }
  return tr("Native id {id}").replace("{id}", nid);
}

/** Two authored connections. Neither is chosen. Absence stays quiet. */
export function scheduleInterfaceLine(row) {
  if (text(row?.interface_basis) !== "conflict") return "";
  const detail = text(row?.interface_conflict);
  if (!detail || detail === "0" || /%/.test(detail) || detail.startsWith("=")) {
    return tr("Interface unread — authored connections disagree — named human must decide");
  }
  return tr("Interface unread — {detail} — named human must decide").replace("{detail}", detail);
}

/** Authored takeoff qty · unit. Never a sum. Typical × N does not multiply. */
export function scheduleQtyLine(row) {
  if (text(row?.qty_basis) === "conflict") {
    return tr("Qty unread — takeoff quantities disagree — named human must decide");
  }
  const qty = text(row?.total_qty);
  const unit = text(row?.uom);
  let line;
  if (!qty || qty === "0" || /%/.test(qty) || /%/.test(unit) || qty.startsWith("=")) {
    line = tr("Qty unread — takeoff has no quantity on this row");
  } else if (unit) {
    line = tr("Qty {qty} {unit}").replace("{qty}", qty).replace("{unit}", unit);
  } else {
    line = tr("Qty {qty}").replace("{qty}", qty);
  }
  const review = text(row?.authorized_qty_review);
  if (review) return `${line} · ${review}`;
  const approved = text(row?.authorized_qty);
  const current = text(row?.current_takeoff_qty);
  const code = text(row?.authorized_qty_code);
  const unread = (value) =>
    !value || value === "0" || /%/.test(value) || String(value).startsWith("=");
  if (!unread(approved) && !unread(current) && approved !== current) {
    return `${line} · ${tr(
      "Authorized qty {approved} {code} — current takeoff is {current} — named human must re-Approve",
    )
      .replace("{approved}", approved)
      .replace("{code}", code || tr("unread"))
      .replace("{current}", current)}`;
  }
  return line;
}

/** Authored Form / Formless / Fix only. Never lean, never ifc_type. */
export function scheduleAssemblyLine(row) {
  const f = normalizeFff(row?.dfma_modality);
  if (f) return tr(FFF_FACE_LABEL[f]);
  return tr(FFF_UNREAD_LINE);
}

/** @param {Record<string, unknown>|null|undefined} row */
export function scheduleRowContractLine(row, opts) {
  const bits = [];
  const rev = text(row?.controlling_doc_revision);
  const doc = text(row?.controlling_doc_id);
  if (rev || doc) {
    bits.push(
      tr("As-of {rev} · {doc}")
        .replace("{rev}", rev || tr("unrevisioned"))
        .replace("{doc}", doc || tr("no controlling drawing")),
    );
  } else {
    bits.push(tr("As-of unread — no controlling drawing on this row"));
  }
  bits.push(schedulePlaceLine(row));
  bits.push(scheduleAssemblyLine(row));
  const stepPath = text(row?.step_artifact_rel_path);
  const stepStatus = text(row?.step_artifact_status);
  if (stepPath || stepStatus) {
    bits.push(
      tr("STEP {status} {path}")
        .replace("{status}", stepStatus || tr("unread"))
        .replace("{path}", stepPath)
        .trim(),
    );
  } else {
    bits.push(tr("STEP input unread"));
  }
  bits.push(scheduleQtyLine(row));
  bits.push(scheduleEnvelopeLine(row));
  bits.push(scheduleNativeIdLine(row));
  bits.push(scheduleRequirementLine(row));
  const iface = scheduleInterfaceLine(row);
  if (iface) bits.push(iface);
  bits.push(maturityWordLine(row));
  if (text(row?.maturity_basis) === "files") {
    bits.push(
      tr("Files on this row — not verified, not authorized, not fabricated, not as-built"),
    );
  }
  const prereq = text(row?.prerequisites);
  if (prereq) bits.push(prereq);
  if (staleDrawing(row)) {
    bits.push(tr("Stale drawing — reconsider before shop acts"));
  }
  bits.push(scheduleActorLine(row));
  const sourcing = scheduleSourcingLine(row);
  if (sourcing) bits.push(sourcing);
  const makeBuy = scheduleMakeBuyLine(row);
  if (makeBuy) bits.push(makeBuy);
  const vendor = scheduleVendorLine(row);
  if (vendor) bits.push(vendor);
  const basis = scheduleBasisLine(row);
  if (basis) bits.push(basis);
  const source = scheduleSourceLine(row);
  if (source) bits.push(source);
  const intent = scheduleIntentLine(row);
  if (intent) bits.push(intent);
  bits.push(scheduleAuthorizationLine(row));
  bits.push(scheduleReuseLine(row));
  const bought = scheduleBoughtLine(row);
  if (bought) bits.push(bought);
  const boughtQty = scheduleBoughtQtyLine(row);
  if (boughtQty) bits.push(boughtQty);
  const returned = scheduleReturnLine(row);
  if (returned) bits.push(returned);
  const method = methodologySurfaceLine(row, opts);
  if (method) bits.push(method);
  return bits.join(" · ");
}

/** Confirmed buy whose reuse as-of is later than the confirm clock. */
function supersededBoughtReuse(row) {
  const reuseAsOf = text(row?.reuse_as_of);
  const boughtAt = text(row?.bought_at);
  if (!reuseAsOf || !boughtAt || /%/.test(reuseAsOf) || /%/.test(boughtAt)) {
    return false;
  }
  return reuseAsOf > boughtAt;
}

/** Confirmed PO qty that is not the design qty. Never installed. */
export function scheduleBoughtQtyLine(row) {
  const basis = text(row?.bought_qty_basis);
  if (basis === "lines") {
    return tr("Bought qty unread — PO lines disagree — named human decides. Not installed.");
  }
  const bought = text(row?.bought_qty);
  const design = text(row?.bought_qty_design);
  if (!bought || !design || (basis !== "approved" && basis !== "issued")) return "";
  const template =
    basis === "approved"
      ? "Bought qty {bought} — approved {design} — named human decides. Not installed."
      : "Bought qty {bought} — issued {design} — named human decides. Not installed.";
  return tr(template).replace("{bought}", bought).replace("{design}", design);
}

/** Confirmed PO on this issued row. Never shop completed. */
export function scheduleBoughtLine(row) {
  const state = text(row?.bought_state).toLowerCase();
  if (state === "unread") {
    return tr("Procurement unread — Command could not read confirmed POs");
  }
  if (state !== "confirmed") return "";
  if (staleDrawing(row)) {
    return tr("Bought on a stale drawing — named human must re-confirm");
  }
  if (supersededBoughtReuse(row)) {
    return tr("Bought on a superseded reuse — named human must re-confirm");
  }
  return tr("Bought — PO {id} · {actor} · as of {at}. Not shop executed.")
    .replace("{id}", text(row?.bought_order_id) || tr("unread"))
    .replace("{actor}", text(row?.bought_actor) || tr("named human unread"))
    .replace("{at}", text(row?.bought_at) || tr("unread"));
}

export function scheduleNeedsProcurement(row) {
  const state = text(row?.bought_state).toLowerCase();
  if (state === "unread") return true;
  if (state !== "confirmed") return false;
  return staleDrawing(row) || supersededBoughtReuse(row);
}

/** Sibling consume on an issued row. Never invents component_id == part_type_id. */
export function scheduleReuseLine(row) {
  return corpusReuseLine(row);
}

export function scheduleReuseUnread(row) {
  return corpusReuseUnread(row);
}

/** Join succeeded but sibling consume did not stamp — not this-bid mint. */
export function scheduleNeedsReuseDecision(row) {
  return Boolean(text(row?.reuse_part_type_id)) && corpusReuseUnread(row);
}

/** @param {Record<string, unknown>|null|undefined} row */
export function scheduleAcceptanceLine(row) {
  const authored = text(row?.acceptance_criteria);
  return authored || tr("Shop records completed with named evidence. AEP AI does not manufacture.");
}
