/**
 * R-4 — visible reuse contract on a parts-bank corpus row.
 *
 * Bid count / STEP path / corpus-standard are observations, not validation.
 * Only authored source · basis · as-of from a validated assembly count.
 */

import { tr } from "./i18n.js";

function text(value) {
  return String(value == null ? "" : value).trim();
}

function sourceFile(value) {
  const raw = text(value);
  if (!raw || raw === "0" || /%/.test(raw) || raw.startsWith("=")) return "";
  const lower = raw.toLowerCase();
  if (lower.startsWith("http://") || lower.startsWith("https://")) return "";
  return raw;
}

function readableCell(value) {
  const raw = text(value);
  return Boolean(raw && raw !== "0" && !/%/.test(raw) && !raw.startsWith("="));
}

/** @param {Record<string, unknown>|null|undefined} part */
export function corpusReuseLine(part) {
  const source = text(part?.reuse_source_prefix);
  const basis = text(part?.reuse_basis);
  const asOf = text(part?.reuse_as_of);
  if (!source || !basis || !asOf || /%/.test(basis) || /%/.test(asOf)) {
    return tr("Reuse unread — no validated basis or as-of");
  }
  let line = tr("Reused from {source} — {basis} — as of {as_of}")
    .replace("{source}", source)
    .replace("{basis}", basis)
    .replace("{as_of}", asOf);
  const rev = text(part?.reuse_source_revision);
  if (rev && !/%/.test(rev)) {
    line += " · " + tr("approved {rev}").replace("{rev}", rev);
  }
  const envelope = reuseEnvelopeClause(part);
  if (envelope) line += " · " + envelope;
  const laterEnvelope = reuseLaterEnvelopeClause(part);
  if (laterEnvelope) line += " · " + laterEnvelope;
  const requirement = reuseRequirementClause(part);
  if (requirement) line += " · " + requirement;
  const later = reuseLaterRequirementClause(part);
  if (later) line += " · " + later;
  const laterName = reuseLaterNameClause(part);
  if (laterName) line += " · " + laterName;
  const laterFire = reuseLaterFireClause(part);
  if (laterFire) line += " · " + laterFire;
  const laterPartition = reuseLaterPartitionClause(part);
  if (laterPartition) line += " · " + laterPartition;
  const laterInterface = reuseLaterInterfaceClause(part);
  if (laterInterface) line += " · " + laterInterface;
  const laterRevision = reuseLaterRevisionClause(part);
  if (laterRevision) line += " · " + laterRevision;
  const laterMill = reuseLaterMillClause(part);
  if (laterMill) line += " · " + laterMill;
  const authorizedLaterMill = reuseAuthorizedLaterMillClause(part);
  if (authorizedLaterMill) line += " · " + authorizedLaterMill;
  const authorizedBasis = reuseAuthorizedBasisClause(part);
  if (authorizedBasis) line += " · " + authorizedBasis;
  const authorizedAsOf = reuseAuthorizedAsOfClause(part);
  if (authorizedAsOf) line += " · " + authorizedAsOf;
  const authorizedSource = reuseAuthorizedSourceClause(part);
  if (authorizedSource) line += " · " + authorizedSource;
  const authorizedPart = reuseAuthorizedPartClause(part);
  if (authorizedPart) line += " · " + authorizedPart;
  const current = reuseCurrentSourceRequirementClause(part);
  if (current) line += " · " + current;
  const currentFile = reuseCurrentSourceRequirementFileClause(part);
  if (currentFile) line += " · " + currentFile;
  const currentFire = reuseCurrentSourceFireClause(part);
  if (currentFire) line += " · " + currentFire;
  const currentFireFile = reuseCurrentSourceFireFileClause(part);
  if (currentFireFile) line += " · " + currentFireFile;
  const currentPartition = reuseCurrentSourcePartitionClause(part);
  if (currentPartition) line += " · " + currentPartition;
  const currentPartitionFile = reuseCurrentSourcePartitionFileClause(part);
  if (currentPartitionFile) line += " · " + currentPartitionFile;
  return line;
}

/** Authored source Form Qto. Missing stays omitted. Never a bbox. */
export function reuseEnvelopeClause(part) {
  const unread = (value) => {
    const raw = text(value);
    return !raw || raw === "0" || /%/.test(raw) || raw.startsWith("=");
  };
  const length = text(part?.reuse_envelope_l_mm || part?.envelope_l_mm);
  const width = text(part?.reuse_envelope_w_mm || part?.envelope_w_mm);
  const height = text(part?.reuse_envelope_t_mm || part?.envelope_t_mm);
  if (unread(length) || unread(width) || unread(height)) return "";
  return tr("Envelope {L}×{W}×{H} mm")
    .replace("{L}", length)
    .replace("{W}", width)
    .replace("{H}", height);
}

/** Later controlling revision that is not the banked source. Never a green fit. */
export function reuseLaterRevisionClause(part) {
  const basis = text(part?.reuse_later_revision_basis || part?.later_revision_basis);
  const approved = text(part?.reuse_source_revision || part?.source_revision);
  if (!approved || approved === "0" || /%/.test(approved) || approved.startsWith("=")) return "";
  if (basis === "unread") {
    return tr("Later revision unread — named human must decide fitness");
  }
  if (basis !== "differs") return "";
  const later = text(part?.reuse_later_revision || part?.later_revision);
  if (!later || later === "0" || /%/.test(later) || later.startsWith("=") || later === approved) {
    return "";
  }
  return tr(
    "Later revision {later} — source approved {source} — named human must decide fitness",
  )
    .replace("{later}", later)
    .replace("{source}", approved);
}

/** Later Form Qto that differs from the banked source. Never a green fit. */
export function reuseLaterEnvelopeClause(part) {
  const unread = (value) => {
    const raw = text(value);
    return !raw || raw === "0" || /%/.test(raw) || raw.startsWith("=");
  };
  const basis = text(part?.reuse_later_envelope_basis || part?.later_envelope_basis);
  if (basis === "lines") {
    return tr(
      "Later envelope unread — extracts disagree — named human must decide fitness",
    );
  }
  if (basis === "name") {
    return tr(
      "Later envelope unread — shared name is not this assembly — named human must decide fitness",
    );
  }
  if (basis !== "differs") return "";
  const length = text(part?.reuse_later_envelope_l_mm || part?.later_envelope_l_mm);
  const width = text(part?.reuse_later_envelope_w_mm || part?.later_envelope_w_mm);
  const height = text(part?.reuse_later_envelope_t_mm || part?.later_envelope_t_mm);
  const sourceL = text(part?.reuse_envelope_l_mm || part?.envelope_l_mm);
  const sourceW = text(part?.reuse_envelope_w_mm || part?.envelope_w_mm);
  const sourceH = text(part?.reuse_envelope_t_mm || part?.envelope_t_mm);
  if ([length, width, height, sourceL, sourceW, sourceH].some(unread)) return "";
  return tr(
    "Later envelope {later} — source approved {source} — named human must decide fitness",
  )
    .replace("{later}", `${length}×${width}×${height} mm`)
    .replace("{source}", `${sourceL}×${sourceW}×${sourceH} mm`);
}

/** Authored source STC. Stud mm is not STC. Missing stays omitted. */
export function reuseRequirementClause(part) {
  const unread = (value) => {
    const raw = text(value);
    return !raw || raw === "0" || /%/.test(raw) || raw.startsWith("=");
  };
  const acoustic = text(part?.reuse_acoustic_value || part?.acoustic_value);
  const unit = text(part?.reuse_acoustic_unit || part?.acoustic_unit).toUpperCase();
  const key = text(part?.reuse_acoustic_key || part?.acoustic_key);
  const source = text(part?.reuse_acoustic_source || part?.acoustic_source);
  if (unread(acoustic) || unit !== "STC") return "";
  const src = unread(source) ? "" : ` · ${source}`;
  const keyBit = unread(key) ? "" : ` — ${key}`;
  return tr("Requirement STC {value}{key}{source}")
    .replace("{value}", acoustic)
    .replace("{key}", keyBit)
    .replace("{source}", src);
}

/** Later-package STC that disagrees with the banked source. Never a green fit. */
export function reuseLaterRequirementClause(part) {
  const unread = (value) => {
    const raw = text(value);
    return !raw || raw === "0" || /%/.test(raw) || raw.startsWith("=");
  };
  const acoustic = text(part?.reuse_later_acoustic_value || part?.later_acoustic_value);
  const unit = text(part?.reuse_later_acoustic_unit || part?.later_acoustic_unit).toUpperCase();
  const key = text(part?.reuse_later_acoustic_key || part?.later_acoustic_key);
  const source = text(part?.reuse_later_acoustic_source || part?.later_acoustic_source);
  if (unread(acoustic) || unit !== "STC") return "";
  const srcVal = text(part?.reuse_acoustic_value || part?.acoustic_value);
  const srcKey = text(part?.reuse_acoustic_key || part?.acoustic_key);
  if (acoustic === srcVal && key === srcKey) return "";
  const src = unread(source) ? "" : ` · ${source}`;
  const keyBit = unread(key) ? "" : ` — ${key}`;
  return tr("Later package STC {value}{key}{source} — named human must decide fitness")
    .replace("{value}", acoustic)
    .replace("{key}", keyBit)
    .replace("{source}", src);
}

/** Disagreeing later display names. A missing rating is not fitness. */
export function reuseLaterNameClause(part) {
  const basis = text(part?.reuse_later_name_basis || part?.later_name_basis);
  if (basis !== "names") return "";
  return tr(
    "Later name unread — display names disagree — named human must decide fitness",
  );
}

/** Later-package fire below the banked floor. Never a green fit. */
export function reuseLaterFireClause(part) {
  const unread = (value) => {
    const raw = text(value);
    return !raw || raw === "0" || /%/.test(raw) || raw.startsWith("=");
  };
  const show = (value, unit) => {
    const raw = text(value);
    const unitText = text(unit);
    if (!raw) return "";
    if (!unitText || raw.toLowerCase().includes(unitText.toLowerCase())) return raw;
    return `${raw} ${unitText}`;
  };
  const later = show(
    part?.reuse_later_fire_value || part?.later_fire_value,
    part?.reuse_later_fire_unit || part?.later_fire_unit,
  );
  const approved = show(
    part?.reuse_fire_value || part?.fire_value,
    part?.reuse_fire_unit || part?.fire_unit,
  );
  const key = text(part?.reuse_later_fire_key || part?.later_fire_key);
  const approvedKey = text(part?.reuse_fire_key || part?.fire_key);
  if (unread(later) || unread(approved)) return "";
  if (later === approved && key.toUpperCase() === approvedKey.toUpperCase()) return "";
  const source = text(part?.reuse_later_fire_source || part?.later_fire_source);
  const src = unread(source) ? "" : ` · ${source}`;
  const keyBit = unread(key) ? "" : ` — ${key}`;
  return tr(
    "Later package fire {later}{key}{source} — source approved {approved} — named human must decide fitness",
  )
    .replace("{later}", later)
    .replace("{key}", keyBit)
    .replace("{source}", src)
    .replace("{approved}", approved);
}

/** Later connection beside the banked one. Equal evidence stays quiet. */
export function reuseLaterInterfaceClause(part) {
  const unread = (value) => {
    const raw = text(value);
    return !raw || raw === "0" || /%/.test(raw) || raw.startsWith("=");
  };
  const basis = text(part?.reuse_later_interface_basis || part?.later_interface_basis);
  if (basis === "unread") {
    return tr("Later interface unread — named human must decide fitness");
  }
  if (basis !== "differs") return "";
  const srcId = text(part?.reuse_interface_id || part?.interface_id);
  const srcA = text(part?.reuse_interface_a || part?.interface_a);
  const srcB = text(part?.reuse_interface_b || part?.interface_b);
  const srcReq = text(part?.reuse_interface_requirement || part?.interface_requirement);
  const laterId = text(part?.reuse_later_interface_id || part?.later_interface_id);
  const laterA = text(part?.reuse_later_interface_a || part?.later_interface_a);
  const laterB = text(part?.reuse_later_interface_b || part?.later_interface_b);
  const laterReq = text(
    part?.reuse_later_interface_requirement || part?.later_interface_requirement,
  );
  const laterBits = [];
  if (!unread(laterId) && laterId !== srcId) laterBits.push(laterId);
  const endsDiffer =
    !unread(laterA) &&
    !unread(laterB) &&
    !((laterA === srcA && laterB === srcB) || (laterA === srcB && laterB === srcA));
  if (endsDiffer) laterBits.push(`${laterA}–${laterB}`);
  if (!unread(laterReq) && laterReq !== srcReq) laterBits.push(laterReq);
  const approvedBits = [];
  if (!unread(srcId)) approvedBits.push(srcId);
  if (!unread(srcA) && !unread(srcB)) approvedBits.push(`${srcA}–${srcB}`);
  if (!unread(srcReq)) approvedBits.push(srcReq);
  const later = laterBits.join(" ");
  const approved = approvedBits.join(" ");
  if (!later) return "";
  if (!approved) {
    return tr("Later interface unread — named human must decide fitness");
  }
  return tr(
    "Later interface {later} — source approved {approved} — named human must decide fitness",
  )
    .replace("{later}", later)
    .replace("{approved}", approved);
}

/** Later partition type that differs from the banked type. Never a green fit. */
export function reuseLaterPartitionClause(part) {
  const unread = (value) => {
    const raw = text(value);
    return !raw || raw === "0" || /%/.test(raw) || raw.startsWith("=");
  };
  const later = text(part?.reuse_later_partition_type || part?.later_partition_type);
  const approved = text(part?.reuse_partition_type || part?.partition_type);
  const key = text(part?.reuse_later_partition_key || part?.later_partition_key);
  const approvedKey = text(part?.reuse_partition_key || part?.partition_key);
  if (unread(later) || unread(approved)) return "";
  if (
    later.toLowerCase() === approved.toLowerCase() &&
    key.toUpperCase() === approvedKey.toUpperCase()
  ) {
    return "";
  }
  const source = text(
    part?.reuse_later_partition_source || part?.later_partition_source,
  );
  const src = unread(source) ? "" : ` · ${source}`;
  const keyBit = unread(key) ? "" : ` — ${key}`;
  return tr(
    "Later package partition {later}{key}{source} — source approved {approved} — named human must decide fitness",
  )
    .replace("{later}", later)
    .replace("{key}", keyBit)
    .replace("{source}", src)
    .replace("{approved}", approved);
}

/** Later-package mill that disagrees with the banked source mill. Never a green fit. */
export function reuseLaterMillClause(part) {
  const unread = (value) => {
    const raw = text(value);
    return !raw || raw === "0" || /%/.test(raw) || raw.startsWith("=");
  };
  const later = text(part?.reuse_later_mill_part_type_id || part?.later_mill_part_type_id);
  const source = text(
    part?.later_mill_part_type_id
      ? part?.part_type_id
      : part?.reuse_part_type_id,
  );
  if (unread(later) || unread(source) || later === source) return "";
  return tr("Later mill {later} — source approved {source} — named human must decide fitness")
    .replace("{later}", later)
    .replace("{source}", source);
}

/** Approved later mill versus the live later mill. Missing either side stays quiet. */
export function reuseAuthorizedLaterMillClause(part) {
  const unread = (value) => {
    const raw = text(value);
    return !raw || raw === "0" || /%/.test(raw) || raw.startsWith("=");
  };
  const approved = text(part?.authorized_consume_later_mill_part_type_id);
  const current = text(part?.reuse_later_mill_part_type_id || part?.later_mill_part_type_id);
  if (unread(approved) || unread(current) || approved === current) return "";
  return tr(
    "Authorized later mill {approved} — current later mill is {current} — named human must re-Approve",
  )
    .replace("{approved}", approved)
    .replace("{current}", current);
}

function reuseMovedTextClause(approvedRaw, currentRaw, template) {
  const unread = (value) => {
    const raw = text(value);
    return !raw || raw === "0" || /%/.test(raw) || raw.startsWith("=");
  };
  const approved = text(approvedRaw);
  const current = text(currentRaw);
  if (unread(approved) || unread(current) || approved === current) return "";
  return tr(template).replace("{approved}", approved).replace("{current}", current);
}

/** Approved consume basis versus the live bank. Missing either side stays quiet. */
export function reuseAuthorizedBasisClause(part) {
  return reuseMovedTextClause(
    part?.authorized_consume_basis,
    part?.reuse_basis || part?.basis,
    "Authorized basis {approved} — current basis is {current} — named human must re-Approve",
  );
}

/** Approved consume clock versus the live bank. Missing either side stays quiet. */
export function reuseAuthorizedAsOfClause(part) {
  return reuseMovedTextClause(
    part?.authorized_consume_as_of,
    part?.reuse_as_of || part?.as_of,
    "Authorized as of {approved} — current as-of is {current} — named human must re-Approve",
  );
}

/** Approved consume source versus the live bank. Missing either side stays quiet. */
export function reuseAuthorizedSourceClause(part) {
  return reuseMovedTextClause(
    part?.authorized_consume_source_prefix,
    part?.reuse_source_prefix,
    "Authorized reuse source {approved} — current reuse source is {current} — named human must re-Approve",
  );
}

/** Approved consume part versus the live bank part. Missing either side stays quiet. */
export function reuseAuthorizedPartClause(part) {
  return reuseMovedTextClause(
    part?.authorized_consume_part_type_id,
    part?.reuse_part_type_id,
    "Authorized reuse part {approved} — current reuse part is {current} — named human must re-Approve",
  );
}

/** Current source STC that disagrees with the authorized Approve cell. */
export function reuseCurrentSourceRequirementClause(part) {
  const unread = (value) => {
    const raw = text(value);
    return !raw || raw === "0" || /%/.test(raw) || raw.startsWith("=");
  };
  const acoustic = text(
    part?.reuse_current_source_acoustic_value || part?.current_source_acoustic_value,
  );
  const unit = text(
    part?.reuse_current_source_acoustic_unit || part?.current_source_acoustic_unit,
  ).toUpperCase();
  const key = text(
    part?.reuse_current_source_acoustic_key || part?.current_source_acoustic_key,
  );
  const source = text(
    part?.reuse_current_source_acoustic_source || part?.current_source_acoustic_source,
  );
  const approved = text(part?.reuse_acoustic_value || part?.acoustic_value);
  const approvedKey = text(part?.reuse_acoustic_key || part?.acoustic_key);
  if (unread(acoustic) || unread(approved) || unit !== "STC") return "";
  if (acoustic === approved && key === approvedKey) return "";
  const src = unread(source) ? "" : ` · ${source}`;
  const keyBit = unread(key) ? "" : ` — ${key}`;
  return tr(
    "Authorized requirement STC {approved} — current source is STC {current}{key}{source} — named human must re-Approve",
  )
    .replace("{approved}", approved)
    .replace("{current}", acoustic)
    .replace("{key}", keyBit)
    .replace("{source}", src);
}

/** Live spec file that moved while the STC and the key stayed. */
export function reuseCurrentSourceRequirementFileClause(part) {
  const liveValue = text(
    part?.reuse_current_source_acoustic_value || part?.current_source_acoustic_value,
  );
  if (readableCell(liveValue)) return "";
  const approved = sourceFile(part?.reuse_acoustic_source || part?.acoustic_source);
  const current = sourceFile(
    part?.reuse_current_source_acoustic_source || part?.current_source_acoustic_source,
  );
  if (!approved || !current || approved === current) return "";
  const rating = text(part?.reuse_acoustic_value || part?.acoustic_value);
  const unit = text(part?.reuse_acoustic_unit || part?.acoustic_unit).toUpperCase();
  if (!rating || rating === "0" || /%/.test(rating) || rating.startsWith("=") || unit !== "STC") {
    return "";
  }
  const key = text(part?.reuse_acoustic_key || part?.acoustic_key);
  const keyBit = !key || key === "0" || /%/.test(key) || key.startsWith("=") ? "" : ` — ${key}`;
  return tr(
    "Authorized requirement source {approved} — current source is {current} — STC {rating}{key} — named human must re-Approve",
  )
    .replace("{approved}", approved)
    .replace("{current}", current)
    .replace("{rating}", rating)
    .replace("{key}", keyBit);
}

/** Approved fire whose live spec duration moved. The approval stays. */
export function reuseCurrentSourceFireClause(part) {
  const unread = (value) => {
    const raw = text(value);
    return !raw || raw === "0" || /%/.test(raw) || raw.startsWith("=");
  };
  const show = (value, unit) => {
    const raw = text(value);
    const unitText = text(unit);
    if (!raw) return "";
    if (!unitText || raw.toLowerCase().includes(unitText.toLowerCase())) return raw;
    return `${raw} ${unitText}`;
  };
  const approved = show(
    part?.reuse_fire_value || part?.fire_value,
    part?.reuse_fire_unit || part?.fire_unit,
  );
  const current = show(
    part?.reuse_current_source_fire_value || part?.current_source_fire_value,
    part?.reuse_current_source_fire_unit || part?.current_source_fire_unit,
  );
  const key = text(
    part?.reuse_current_source_fire_key || part?.current_source_fire_key,
  );
  const approvedKey = text(part?.reuse_fire_key || part?.fire_key);
  if (unread(approved) || unread(current)) return "";
  if (current === approved && key.toUpperCase() === approvedKey.toUpperCase()) return "";
  const source = text(
    part?.reuse_current_source_fire_source || part?.current_source_fire_source,
  );
  const src = unread(source) ? "" : ` · ${source}`;
  const keyBit = unread(key) ? "" : ` — ${key}`;
  return tr(
    "Authorized fire {approved} — current source is {current}{key}{source} — named human must re-Approve",
  )
    .replace("{approved}", approved)
    .replace("{current}", current)
    .replace("{key}", keyBit)
    .replace("{source}", src);
}

/** Live fire file that moved while the duration and the key stayed. */
export function reuseCurrentSourceFireFileClause(part) {
  const liveValue = text(
    part?.reuse_current_source_fire_value || part?.current_source_fire_value,
  );
  if (readableCell(liveValue)) return "";
  const approved = sourceFile(part?.reuse_fire_source || part?.fire_source);
  const current = sourceFile(
    part?.reuse_current_source_fire_source || part?.current_source_fire_source,
  );
  if (!approved || !current || approved === current) return "";
  const value = text(part?.reuse_fire_value || part?.fire_value);
  const unit = text(part?.reuse_fire_unit || part?.fire_unit);
  if (!readableCell(value)) return "";
  const rating = !unit || value.toLowerCase().includes(unit.toLowerCase()) ? value : `${value} ${unit}`;
  const key = text(part?.reuse_fire_key || part?.fire_key);
  const keyBit = !readableCell(key) ? "" : ` — ${key}`;
  return tr(
    "Authorized fire source {approved} — current source is {current} — {rating}{key} — named human must re-Approve",
  )
    .replace("{approved}", approved)
    .replace("{current}", current)
    .replace("{rating}", rating)
    .replace("{key}", keyBit);
}

/** Approved partition type whose live spec moved. The approval stays. */
export function reuseCurrentSourcePartitionClause(part) {
  const unread = (value) => {
    const raw = text(value);
    return !raw || raw === "0" || /%/.test(raw) || raw.startsWith("=");
  };
  const approved = text(part?.reuse_partition_type || part?.partition_type);
  const current = text(
    part?.reuse_current_source_partition_type || part?.current_source_partition_type,
  );
  const key = text(
    part?.reuse_current_source_partition_key || part?.current_source_partition_key,
  );
  const approvedKey = text(part?.reuse_partition_key || part?.partition_key);
  if (unread(approved) || unread(current)) return "";
  if (
    current.toLowerCase() === approved.toLowerCase() &&
    key.toUpperCase() === approvedKey.toUpperCase()
  ) {
    return "";
  }
  const source = text(
    part?.reuse_current_source_partition_source || part?.current_source_partition_source,
  );
  const src = unread(source) ? "" : ` · ${source}`;
  const keyBit = unread(key) ? "" : ` — ${key}`;
  return tr(
    "Authorized partition {approved} — current source is {current}{key}{source} — named human must re-Approve",
  )
    .replace("{approved}", approved)
    .replace("{current}", current)
    .replace("{key}", keyBit)
    .replace("{source}", src);
}

/** Live partition file that moved while the type and the key stayed. */
export function reuseCurrentSourcePartitionFileClause(part) {
  const liveType = text(
    part?.reuse_current_source_partition_type || part?.current_source_partition_type,
  );
  if (readableCell(liveType)) return "";
  const approved = sourceFile(part?.reuse_partition_source || part?.partition_source);
  const current = sourceFile(
    part?.reuse_current_source_partition_source || part?.current_source_partition_source,
  );
  if (!approved || !current || approved === current) return "";
  const rating = text(part?.reuse_partition_type || part?.partition_type).replace(/\s+/g, " ");
  if (!readableCell(rating)) return "";
  const key = text(part?.reuse_partition_key || part?.partition_key);
  const keyBit = !readableCell(key) ? "" : ` — ${key}`;
  return tr(
    "Authorized partition source {approved} — current source is {current} — {rating}{key} — named human must re-Approve",
  )
    .replace("{approved}", approved)
    .replace("{current}", current)
    .replace("{rating}", rating)
    .replace("{key}", keyBit);
}

/** @param {Record<string, unknown>|null|undefined} part */
export function corpusReuseUnread(part) {
  const source = text(part?.reuse_source_prefix);
  const basis = text(part?.reuse_basis);
  const asOf = text(part?.reuse_as_of);
  return !source || !basis || !asOf || /%/.test(basis) || /%/.test(asOf);
}
