/**
 * Chat precedent doctor — look-class "what precedent do we have?" answer.
 *
 * First operational slice of the Precedent Bank (docs/PRECEDENT_BANK.md).
 * Reads the cross-bid corpus glance (`loop_context_precedent`) and answers
 * in case language. Look only: paints a card, never auto-opens; reply shape
 * matches the ingest doctor so `paintIngestDoctorTurn` is reused. An empty
 * bank is a state, not an error — "first of its kind seeds the bank."
 * Precedent proposes; RCD disposes — this doctor never ranks Do this #1.
 */

import { tr } from "./i18n.js";
import { lastPrecedent } from "./loop_context_client.js";

/**
 * Conservative matcher: precedent asks only. Never steals how-to, the
 * material doctor's evidence asks, or SOS what-now.
 * @param {string} text
 * @returns {boolean}
 */
export function matchPrecedentAsk(text) {
  const t = String(text || "").trim().toLowerCase();
  if (!t) return false;
  if (/^how (?:do i|to)\b/.test(t) || /^paano\b/.test(t)) return false;
  if (/\bwhat precedents? (?:do we have|exists?|is there)\b/.test(t)) return true;
  if (/\bwhat(?:'s|s| is)? next for (?:the )?precedents?\b/.test(t)) return true;
  if (/\b(?:any|got) precedents?\b/.test(t)) return true;
  if (/\bprecedent (?:bank|for this|on this bid)\b/.test(t)) return true;
  if (/\bmay precedent(?:e)? ba\b/.test(t)) return true;
  return false;
}

/**
 * @param {{ precedent?: object|null }} [opts] injectable glance for tests
 * @returns {{ answer: string, buttonLabel: string, pathwayId: string }}
 */
export function buildPrecedentDoctorReply(opts = {}) {
  const look = tr("Chat can read this bid's status. It won't take actions for you.");
  const rule = tr("Precedent proposes; RCD disposes — reuse chips and Vendor Links carry the Accept.");
  const glance = Object.prototype.hasOwnProperty.call(opts, "precedent")
    ? opts.precedent
    : lastPrecedent();
  if (!glance || glance.present !== true) {
    return {
      answer: [
        tr("Precedent glance not loaded — open a published bid so OpenClaw walks the corpus."),
        rule,
        look,
      ].join("\n"),
      buttonLabel: tr("Open Versions →"),
      pathwayId: "versions",
    };
  }
  const bids = Number(glance.bids_scanned || 0);
  if (!bids) {
    return {
      answer: [
        tr("The Precedent Bank is empty — no published bid carries a part index yet. First-of-its-kind climbs seed the bank."),
        rule,
        look,
      ].join("\n"),
      buttonLabel: tr("Open Versions →"),
      pathwayId: "versions",
    };
  }
  const lines = [
    `${tr("Precedent Bank")}: ${Number(glance.part_types || 0)} ${tr("part types across")} ${bids} ${tr("published bids")} · ${Number(glance.corpus_standard || 0)} ${tr("corpus-standard (≥2 bids)")} · ${Number(glance.with_step || 0)} ${tr("with STEP")}`,
  ];
  const validated = Number(glance.validated_reuse || 0);
  if (validated > 0) {
    lines.push(`${validated} ${tr("reused with source · basis · as-of")}`);
  } else {
    lines.push(tr("Reuse unread — no validated basis or as-of"));
  }
  if (typeof glance.this_bid_types === "number" && glance.this_bid_types > 0) {
    const withValid = Number(glance.this_bid_with_validated_reuse || 0);
    const withPrec = Number(glance.this_bid_with_precedent || 0);
    if (withValid > 0) {
      lines.push(
        `${tr("This bid")}: ${withValid} ${tr("of")} ${glance.this_bid_types} ${tr("types reused with source · basis · as-of.")}`,
      );
    } else {
      lines.push(
        `${tr("This bid")}: ${tr("Reuse unread — no validated basis or as-of")}`,
      );
    }
    const firstOfKind = Math.max(0, glance.this_bid_types - withPrec);
    if (firstOfKind > 0) {
      lines.push(
        `${tr("First of its kind")}: ${firstOfKind} — ${tr("fallback ladder: exact type → envelope class → this climb seeds the bank.")}`,
      );
    }
  }
  lines.push(rule);
  lines.push(look);
  const unread = validated <= 0;
  return {
    answer: lines.join("\n"),
    buttonLabel: unread ? tr("Open Decision Space →") : tr("Open Components"),
    pathwayId: unread ? "decision_space" : "components",
  };
}
