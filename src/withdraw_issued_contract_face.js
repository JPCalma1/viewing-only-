/**
 * Withdraw / factory pack reading of issued authorization.
 *
 * The transmittal manifest carries ``issued_schedule`` so the shop pack
 * names Approve · revision · acceptance. Missing block stays unread.
 * Never invents shop completion.
 */

import { tr } from "./i18n.js";
import {
  schedulePackEnvelopeStaleLine,
  schedulePackIdentityStaleLine,
  schedulePackOsmStaleLine,
  schedulePackRequirementStaleLine,
  schedulePackTakeoffStaleLine,
  scheduleRowContractLine,
} from "./production_command_schedule_contract.js";
import {
  schedulePackFireStaleLine,
  schedulePackPartitionStaleLine,
} from "./schedule_pack_fire_face.js";
import {
  schedulePackAuthorizationStaleLine,
  schedulePackMillStaleLine,
} from "./withdraw_issued_authorization_face.js";

function text(value) {
  return String(value == null ? "" : value).trim();
}

export function issuedPackHonesty() {
  return tr("Issued pending is not shop executed. AEP AI does not manufacture.");
}

/** Written pack drawing / STEP / envelope / OSM / STC vs current issued row. Missing current stays current. */
export function issuedPackStaleLine(block) {
  const row = Array.isArray(block?.rows) ? block.rows[0] : null;
  const bits = [];
  const pack = text(row?.controlling_doc_revision);
  const current = text(row?.current_controlling_doc_revision);
  if (pack && current && !/%/.test(pack) && !/%/.test(current) && pack !== current) {
    bits.push(
      tr("Pack issued {pack} — current issued is {current} — named human must rebuild")
        .replace("{pack}", pack)
        .replace("{current}", current),
    );
  }
  const packStep = text(row?.step_artifact_rel_path);
  const currentStep = text(row?.current_step_artifact_rel_path);
  if (
    currentStep &&
    !/%/.test(currentStep) &&
    !/%/.test(packStep) &&
    packStep !== currentStep
  ) {
    bits.push(
      tr("Pack STEP {pack} — current issued is {current} — named human must rebuild")
        .replace("{pack}", packStep || tr("unread"))
        .replace("{current}", currentStep),
    );
  }
  const envelopeStale = schedulePackEnvelopeStaleLine(row, "", "current_");
  if (envelopeStale) bits.push(envelopeStale);
  const osmStale = schedulePackOsmStaleLine(row, "sourcing_class", "current_sourcing_class");
  if (osmStale) bits.push(osmStale);
  const requirementStale = schedulePackRequirementStaleLine(row, "", "current_");
  if (requirementStale) bits.push(requirementStale);
  const fireStale = schedulePackFireStaleLine(row, "", "current_");
  if (fireStale) bits.push(fireStale);
  const partitionStale = schedulePackPartitionStaleLine(row, "", "current_");
  if (partitionStale) bits.push(partitionStale);
  const authorizationStale = schedulePackAuthorizationStaleLine(row);
  if (authorizationStale) bits.push(authorizationStale);
  const millStale = schedulePackMillStaleLine(row);
  if (millStale) bits.push(millStale);
  const identityStale = schedulePackIdentityStaleLine(row, "", "current_");
  if (identityStale) bits.push(identityStale);
  const takeoffStale = schedulePackTakeoffStaleLine(
    row,
    "current_takeoff_qty",
    "current_issued_takeoff_qty",
    "current_takeoff_uom",
    "current_issued_takeoff_uom",
  );
  if (takeoffStale) bits.push(takeoffStale);
  return bits.join(" · ");
}

/** @param {Record<string, unknown>|null|undefined} manifest */
export function issuedPackLine(manifest) {
  const block = manifest && typeof manifest === "object" ? manifest.issued_schedule : null;
  if (!block || typeof block !== "object") {
    return tr(
      "Issued schedule unread — rebuild the factory pack so the transmittal carries authorization · acceptance",
    );
  }
  const rows = Array.isArray(block.rows) ? block.rows : [];
  const bits = [
    tr("{n} issued row(s) on the factory pack").replace("{n}", String(rows.length)),
    text(block.honesty) || issuedPackHonesty(),
  ];
  const stale = issuedPackStaleLine(block);
  if (stale) bits.push(stale);
  if (rows[0]) bits.push(scheduleRowContractLine(rows[0]));
  return bits.join(" · ");
}

export default { issuedPackHonesty, issuedPackLine, issuedPackStaleLine };
