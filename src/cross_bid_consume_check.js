/**
 * A banked assembly from Bid A is not automatically suitable on Bid B.
 * Compatible still needs a human Approve.
 */

import { tr } from "./i18n.js";
import { installSeamStatusStyles } from "./seam_status_styles.js";

export const CONSUME_COMPATIBLE = "compatible";
export const CONSUME_REENGINEER = "needs_reengineering";
export const CONSUME_UNREAD = "conditions_unread";

function text(value) {
  return String(value == null ? "" : value).trim();
}

function conditions(row) {
  const src = row && typeof row === "object" ? row : {};
  const nested = src.validation_conditions && typeof src.validation_conditions === "object"
    ? src.validation_conditions
    : src;
  return {
    envelope: text(nested.envelope ?? src.envelope),
    fire_rating: text(nested.fire_rating ?? src.fire_rating),
    stc: text(nested.stc ?? src.stc),
    height: text(nested.height ?? src.height),
  };
}

function numberIn(value) {
  const match = text(value).match(/(\d+(?:\.\d+)?)/);
  return match ? Number(match[1]) : null;
}

function heightOf(row) {
  if (row.height) return numberIn(row.height);
  const dims = text(row.envelope).match(/\d+(?:\.\d+)?/g);
  if (!dims || dims.length < 2) return null;
  return Number(dims[1]);
}

function fill(template, map) {
  let out = tr(template);
  for (const [key, value] of Object.entries(map)) out = out.replace(`{${key}}`, String(value));
  return out;
}

export function crossBidConsumeCheck(banked, target) {
  if (!banked || !target) return null;
  const bank = conditions(banked);
  const need = conditions(target);
  const unread = [];
  if (!bank.fire_rating || !need.fire_rating) unread.push("fire_rating");
  if (!bank.stc || !need.stc) unread.push("stc");
  if (heightOf(bank) == null || heightOf(need) == null) unread.push("envelope");
  if (unread.length) {
    return {
      verdict: CONSUME_UNREAD,
      mismatches: unread,
      needs_human_approve: true,
      line: `${tr("conditions unread")} — ${unread.join(" · ")}`,
    };
  }
  const mismatches = [];
  const needFire = numberIn(need.fire_rating);
  const bankFire = numberIn(bank.fire_rating);
  if (needFire > bankFire) {
    mismatches.push(fill("Bid B requires {need} min fire > banked {bank} min", { need: needFire, bank: bankFire }));
  }
  const needStc = numberIn(need.stc);
  const bankStc = numberIn(bank.stc);
  if (needStc > bankStc) {
    mismatches.push(fill("Bid B requires STC {need} > banked STC {bank}", { need: needStc, bank: bankStc }));
  }
  const needHeight = heightOf(need);
  const bankHeight = heightOf(bank);
  if (needHeight > bankHeight) {
    mismatches.push(fill("Bid B height {need} mm > banked {bank} mm", { need: needHeight, bank: bankHeight }));
  }
  if (mismatches.length) {
    return {
      verdict: CONSUME_REENGINEER,
      mismatches,
      needs_human_approve: true,
      line: mismatches.join(" · "),
    };
  }
  return {
    verdict: CONSUME_COMPATIBLE,
    mismatches: [],
    needs_human_approve: true,
    line: tr("compatible — human Approve still required"),
  };
}

export function paintCrossBidConsumeCheck(host, banked, target, doc = host?.ownerDocument || document) {
  const check = crossBidConsumeCheck(banked, target);
  if (!host || !check || !doc) return null;
  installSeamStatusStyles(doc);
  const el = doc.createElement("p");
  el.dataset.crossBidConsume = "1";
  el.dataset.consumeVerdict = check.verdict;
  el.textContent = check.line;
  host.appendChild(el);
  return el;
}
