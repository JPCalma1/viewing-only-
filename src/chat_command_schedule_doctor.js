/**
 * Chat Command-schedule doctor — issued authorization · reuse · bought · pack identity.
 *
 * Command GET and Components already recite those cells. Chat had no
 * look-class answer, so operators reconstructed the methodology or hit
 * the LLM. Reads ``rememberCommandGlance`` only — never a Chat-only
 * Command fetch. Look only: paints a card, never clicks.
 */

import { lastCommandGlance } from "./chat_climb_doctor.js";
import { issuedExecutionLine, summarizeScheduleExecution } from "./production_command_execution_state.js";
import {
  scheduleHandoffLine,
  scheduleNeedsApprove,
  scheduleNeedsIdentity,
  scheduleNeedsProcurement,
  scheduleNeedsReuseDecision,
  scheduleNeedsWithdraw,
  scheduleRowContractLine,
} from "./production_command_schedule_contract.js";
import { tr } from "./i18n.js";

function _norm(text) {
  return String(text || "")
    .trim()
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/\s+/g, " ");
}

/**
 * Conservative matcher: issued shop / bought / fabricate asks only.
 * Never steals how-to, precedent, board-blank, or who-approved.
 * @param {string} text
 */
export function matchCommandScheduleAsk(text) {
  const t = _norm(text);
  if (!t || t.length > 220) return false;
  if (/^how (?:do i|to)\b/.test(t) || /^paano\b/.test(t)) return false;
  if (/\bwhat precedents?\b|\bprecedent bank\b|\bmay precedent/.test(t)) return false;
  if (/\bheat ?map\b|\bboard blank\b|\bwhy is the board\b|\bblanko ang board\b/.test(t)) {
    return false;
  }
  if (/\bwho (?:decided|approved)\b|\bsino\b/.test(t)) return false;
  if (/\bis (?:the |this |our )?(?:shop |issued (?:work|row|schedule) )?(?:authorized|approved for shop)\b/.test(t)) {
    return true;
  }
  if (/\b(?:is|was) (?:this |the )?(?:row |work )?(?:bought|purchased)\b/.test(t)) {
    return true;
  }
  if (/\bcan we (?:fabricate|release to shop)\b/.test(t)) return true;
  if (/\b(?:shop authorized|issued work authorized|was this bought)\b/.test(t)) {
    return true;
  }
  if (/\bauthorized ba (?:ang |si )?(?:shop|issued|ito)\b/.test(t)) return true;
  if (/\bnabili (?:na )?(?:ba )?(?:ito|ang)\b/.test(t)) return true;
  if (/\bpwede (?:na )?bang (?:fabricate|i-?shop)\b/.test(t)) return true;
  if (/\b(?:shop|issued|bought).{0,24}(?:re-?approve|re-?confirm|superseded)\b/.test(t)) {
    return true;
  }
  return false;
}

function _sequenceRows(payload) {
  const bids = Array.isArray(payload?.bids) ? payload.bids : [];
  const rows = [];
  for (const bid of bids) {
    const seq = Array.isArray(bid?.master_production_sequence)
      ? bid.master_production_sequence
      : [];
    for (const row of seq) {
      if (row && typeof row === "object") rows.push(row);
    }
  }
  return rows;
}

function _focusRow(rows) {
  return (
    rows.find(scheduleNeedsIdentity) ||
    rows.find(scheduleNeedsApprove) ||
    rows.find(scheduleNeedsReuseDecision) ||
    rows.find(scheduleNeedsProcurement) ||
    rows.find(scheduleNeedsWithdraw) ||
    rows[0]
  );
}

function _door(rows) {
  if (rows.some(scheduleNeedsIdentity)) {
    return { buttonLabel: tr("Open RCD →"), pathwayId: "rcd" };
  }
  if (rows.some(scheduleNeedsApprove) || rows.some(scheduleNeedsReuseDecision)) {
    return { buttonLabel: tr("Open Decision Space →"), pathwayId: "decision_space" };
  }
  if (rows.some(scheduleNeedsProcurement)) {
    return { buttonLabel: tr("Open Purchase Orders →"), pathwayId: "procurement" };
  }
  if (rows.some(scheduleNeedsWithdraw)) {
    return { buttonLabel: tr("Open Withdraw →"), pathwayId: "withdraw" };
  }
  return { buttonLabel: tr("Open Platform Command"), pathwayId: "manufacturing" };
}

/**
 * @param {{ payload?: object|null }} [opts] injectable Command glance for tests
 */
export function buildCommandScheduleDoctorReply(opts = {}) {
  const look = tr("Chat reads the Command glance. It does not click for you. Never a Chat-only Command fetch.");
  const payload = Object.prototype.hasOwnProperty.call(opts, "payload")
    ? opts.payload
    : lastCommandGlance();
  if (!payload) {
    return {
      answer: [
        tr("I can read issued authorization · reuse · bought only after Platform Command loads once — open it and ask again."),
        look,
      ].join("\n"),
      buttonLabel: tr("Open Platform Command"),
      pathwayId: "manufacturing",
    };
  }
  const rows = _sequenceRows(payload);
  if (!rows.length) {
    return {
      answer: [
        tr("No production sequence on this bid — gates may pass; shop has not been issued work."),
        look,
      ].join("\n"),
      buttonLabel: tr("Open Platform Command"),
      pathwayId: "manufacturing",
    };
  }
  const focus = _focusRow(rows);
  const execution = summarizeScheduleExecution(rows);
  const door = _door(rows);
  return {
    answer: [
      tr("{n} issued row(s) on the Command glance.").replace("{n}", String(rows.length)),
      tr(issuedExecutionLine(execution)),
      scheduleRowContractLine(focus),
      scheduleHandoffLine(focus),
      look,
    ].join("\n"),
    buttonLabel: door.buttonLabel,
    pathwayId: door.pathwayId,
  };
}
