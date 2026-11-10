/**
 * Assembly Architect seat — Chat/Help face.
 *
 * Design Director rank on the five frozen missions. Not a fifth ACL rank,
 * not a sixth mission, not Fit. Leaf so product_help.js stays at budget.
 *
 * Doctrine: app/docs/ASSEMBLY_ARCHITECT_SEAT.md · AA_SEAT_HYGIENE.md
 */

import { THREE_MONITORS_FACE } from "./three_monitors_face.js";

export const AA_SEAT_FACE =
  "Assembly Architect is the Design Director seat — approver who also does operator Feed. " +
  "The five missions are their Tuesday: Arrive → Evidence in → Take shape → Decide → Hand over. " +
  "Not a new rank. Not a sixth path. Yellow What's next owns the click. Humans Approve.";

export const AA_SEAT_NOUNS =
  "Fix not Fit. One library per project (Feed · RCD · Return) — not a Design Space app. " +
  "RCD¹ is Design Intent as a draft after Process (Load draft), not a baseline-file upload. " +
  "Partners plug in through SharePoint membership and the vendor drop (quarantine), not a storefront.";

export const AA_SEAT_TRUST =
  "Trust the package on a few slots: measured RCD drafts (notes tables), three lobby BOQ lines, " +
  "vendor sku/price is not BOQ, STEP is not RCD. Confidence ≤ 95. Hollow STP+CAD is named. " +
  "Ask Chat file transformer or what did this bid generate.";

/** Hop 3 — fleet reads exist; writes stay on www. No new panel. */
export const AA_SEAT_PLANNING =
  "Planning and costing can show a fleet read on www — writes stay here. " +
  "Not a second site, not a Gantt, not a new panel.";

/** Hop 4 — honesty copy only. No IRUQ engine. No UQ dashboard. */
export const AA_SEAT_UQ =
  "Trust = measured drafts + named skips. Kit-fed Open paints those drafts. " +
  "Interpreter · rationale · confidence stay on Decision Space. " +
  "Hollow vs measured is named. No IRUQ engine. No UQ dashboard.";

export const AA_SEAT_ANSWER = [
  AA_SEAT_FACE,
  AA_SEAT_NOUNS,
  AA_SEAT_TRUST,
  AA_SEAT_PLANNING,
  AA_SEAT_UQ,
  THREE_MONITORS_FACE,
].join("\n\n");

export const AA_SEAT_ASKS = Object.freeze([
  "assembly architect",
  "aa seat",
  "what is an aa",
  "what is aa",
  "who is the aa",
  "who is aa",
  "ano ang aa",
  "ano ang assembly architect",
  "aa journey",
  "assembly architect seat",
  "three monitors",
]);

export const AA_SEAT_HELP = Object.freeze({
  id: "aa_seat",
  title: "Assembly Architect — Design Director seat",
  keywords: AA_SEAT_ASKS,
  answer: AA_SEAT_ANSWER,
});
