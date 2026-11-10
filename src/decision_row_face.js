/**
 * R-2 — Decision row = From: · FFF · interpreter · ◌ or calibrated.
 * Absent source stays named. Never a percent. Model never SoR.
 */

import { decisionApproveRevisionLine } from "./decision_approve_revision_face.js";
import {
  decisionConsumeAsOfLine,
  decisionConsumeBasisLine,
  decisionConsumePartLine,
  decisionConsumeSourceLine,
  decisionConsumeLaterMillLine,
  decisionConsumeLine,
  decisionConsumeStaleLine,
} from "./decision_consume_line.js";
import { tr } from "./i18n.js";
import { decisionConfidenceWithBasis } from "./decision_confidence_basis.js";
import { decisionPageCheckLine } from "./decision_page_check_face.js";
import { decisionSourceLine } from "./decision_source_line.js";
import { fffFaceLine, readFffFace } from "./fff_face_read.js";
import { pendingApproveLine } from "./decision_pending_approve.js";
import { reconstructionAcceptState } from "./reconstruction_accept_state.js";
import { decisionRecordedStamp } from "./decision_recorded_stamp.js";
import { volumeRequirementFromLine } from "./volume_requirement_face.js";

export const DECISION_FROM_UNREAD = "From: unread";

/** U-4 — Decide method on the row. Model never SoR. */
export const U4_DECIDE_METHOD_LINE =
  "LLM proposes. Named human Approves. Model never SoR.";

/**
 * @param {unknown} entry
 * @param {unknown} [calibration]
 * @param {{ mu?: { fff?: string } }|null|undefined} [opts]
 * @returns {string}
 */
export function decisionRowLine(entry, calibration, opts) {
  const from = decisionSourceLine(entry, opts) || tr(DECISION_FROM_UNREAD);
  const fff = fffFaceLine(readFffFace(entry, opts));
  const conf = decisionConfidenceWithBasis(entry, calibration);
  const pageCheck = decisionPageCheckLine(entry);
  const bits = [from, ...(pageCheck ? [pageCheck] : []), fff, conf, tr(U4_DECIDE_METHOD_LINE)];
  const inherited = volumeRequirementFromLine(entry?.payload) || volumeRequirementFromLine(entry);
  if (inherited) bits.push(inherited);
  const consume = decisionConsumeLine(entry);
  if (consume) bits.push(consume);
  const consumeStale = decisionConsumeStaleLine(entry);
  if (consumeStale) bits.push(consumeStale);
  const consumeLaterMill = decisionConsumeLaterMillLine(entry);
  if (consumeLaterMill) bits.push(consumeLaterMill);
  const consumeBasis = decisionConsumeBasisLine(entry);
  if (consumeBasis) bits.push(consumeBasis);
  const consumeAsOf = decisionConsumeAsOfLine(entry);
  if (consumeAsOf) bits.push(consumeAsOf);
  const consumeSource = decisionConsumeSourceLine(entry);
  if (consumeSource) bits.push(consumeSource);
  const consumePart = decisionConsumePartLine(entry);
  if (consumePart) bits.push(consumePart);
  const revision = decisionApproveRevisionLine(entry);
  if (revision) bits.push(revision);
  const pending = pendingApproveLine(entry);
  if (pending) bits.push(pending);
  const acceptState = reconstructionAcceptState(entry);
  if (acceptState) bits.push(acceptState);
  const recorded = decisionRecordedStamp(entry);
  if (recorded) bits.push(recorded);
  return bits.join(" · ");
}

/**
 * @param {HTMLElement|null} host
 * @param {string} line
 * @param {Document|null|undefined} doc
 */
export function paintDecisionRowLine(host, line, doc) {
  const text = String(line || "").trim();
  if (!host || !doc?.createElement || !text) return null;
  const el = doc.createElement("div");
  el.dataset.decisionRow = "1";
  el.dataset.decideMethod = "1";
  el.className = "vlink-why ds-row-richness";
  el.textContent = text;
  host.appendChild(el);
  return el;
}

export default { decisionRowLine, paintDecisionRowLine };
