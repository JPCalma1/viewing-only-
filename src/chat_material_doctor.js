/**
 * Chat material doctor — look-class "what material evidence landed?" answer.
 *
 * Reads the ingest-ETL glance's domain families (Two-Way SharePoint Plane:
 * bid_cad · bid_commercial · rcd_content · vendor_declared · brochure ·
 * spec_schedule). Look only: paints a card, never auto-opens; reply shape
 * matches the ingest doctor so `paintIngestDoctorTurn` is reused. A summary
 * that predates the family column gets the honest re-Process line — never
 * invented counts, never a claimed catalog row.
 */

import { tr } from "./i18n.js";
import { lastIngestEtl } from "./loop_context_client.js";
import { lastCatalogDrop } from "./vendor_drop_catalog_face.js";

const _FAMILY_LABELS = Object.freeze({
  bid_cad: "bid CAD",
  bid_commercial: "commercial / BOQ",
  rcd_content: "RCD content",
  vendor_declared: "vendor declared (price/spec)",
  brochure: "brochures / cut-sheets",
  spec_schedule: "specs / sheets (PDF)",
  image: "images (image bank)",
  other: "other files",
});

/**
 * Conservative matcher: material-evidence asks only. Never steals how-to,
 * the ingest doctor's "why isn't it in", or the generation doctor's mints.
 * @param {string} text
 * @returns {boolean}
 */
export function matchMaterialAsk(text) {
  const t = String(text || "").trim().toLowerCase();
  if (!t) return false;
  if (/^how (?:do i|to)\b/.test(t) || /^paano\b/.test(t)) return false;
  // A precedent ask is more specific — let the precedent doctor take it even
  // when it mentions material evidence.
  if (/\bprecedents?\b/.test(t)) return false;
  if (/\bmaterial evidence\b/.test(t)) return true;
  if (/\bwhat(?:'s|s| is)? next for (?:the )?materials?\b/.test(t)) return true;
  if (/\bwhat materials? (?:landed|arrived|came in)\b/.test(t)) return true;
  if (/\b(?:materials?|brochures?) (?:not |never )(?:landed|arrived|pulled)\b/.test(t)) {
    return true;
  }
  if (/\bmaterial (?:files|intelligence) (?:on|for) this bid\b/.test(t)) return true;
  if (/\bbrochures? (?:in|on|make) the (?:catalog|flow)\b/.test(t)) return true;
  if (/\banong material (?:ang )?(?:pumasok|nandito)\b/.test(t)) return true;
  return false;
}

/**
 * @param {{ ingestEtl?: object|null }} [opts] injectable glance for tests
 * @returns {{ answer: string, buttonLabel: string, pathwayId: string }}
 */
export function buildMaterialDoctorReply(opts = {}) {
  const look = tr("Chat can read this bid's status. It won't take actions for you.");
  const neverMints = tr("Receipted is not extracted. A brochure never mints a part type.");
  const drop = lastCatalogDrop();
  if (drop && drop.status === "catalog_committed") {
    const n = Number(drop.skuCount);
    const vid = String(drop.vendorId || "").trim();
    const bits = [tr("Catalog ingest-complete")];
    if (Number.isFinite(n) && n > 0) bits.push(tr("{n} SKU").replace("{n}", String(n)));
    if (vid) bits.push(vid);
    return {
      answer: [bits.join(" — "), neverMints, look].join("\n"),
      buttonLabel: tr("Open Vendors"),
      pathwayId: "vendors",
      healthy: true,
    };
  }
  if (drop && drop.status === "pending_review") {
    return {
      answer: [
        tr("Draft only — not live. Save to catalog on Vendors."),
        neverMints,
        look,
      ].join("\n"),
      buttonLabel: tr("Open Vendors"),
      pathwayId: "vendors",
      healthy: false,
    };
  }
  const glance = Object.prototype.hasOwnProperty.call(opts, "ingestEtl")
    ? opts.ingestEtl
    : lastIngestEtl();
  const fams =
    glance && glance.present === true && glance.families && typeof glance.families === "object"
      ? glance.families
      : null;
  if (!fams) {
    return {
      answer: [
        tr("No file types are recorded for this bid yet. Reprocess it, or check that its files arrived."),
        neverMints,
        look,
      ].join("\n"),
      buttonLabel: tr("Open Add Files"),
      pathwayId: "bid_upload",
      healthy: false,
    };
  }
  const lines = [];
  const named = Object.entries(fams)
    .filter(([k, v]) => Number(v) > 0 && _FAMILY_LABELS[k])
    .map(([k, v]) => `${Number(v)} ${tr(_FAMILY_LABELS[k])}`);
  lines.push(`${tr("Material evidence ledger")}: ${named.join(" · ") || tr("no typed files")}`);
  const declared = Number(fams.vendor_declared || 0);
  if (declared > 0) {
    lines.push(tr("Declared vendor files are receipted — catalog ingest + Vendor Links Accept put them on the climb."));
  }
  const bro = Number(fams.brochure || 0);
  if (bro > 0) {
    lines.push(tr("Brochures help match. They never mint a part type."));
  }
  const rcd = Number(fams.rcd_content || 0);
  if (rcd > 0) {
    lines.push(tr("RCD content rides the same RCD API — re-pull when it revises."));
  }
  lines.push(look);
  const pathwayId = declared > 0 || bro > 0 ? "vendors" : "bid_upload";
  return {
    answer: lines.join("\n"),
    buttonLabel: pathwayId === "vendors" ? tr("Open Vendors") : tr("Open Add Files"),
    pathwayId,
    healthy: true,
  };
}
