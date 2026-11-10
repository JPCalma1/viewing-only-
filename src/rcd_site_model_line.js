/**
 * RCD² model line — what the table is, in one sentence, with an as-of stamp.
 *
 * Founder reading 2026-09-07: RCD² is the per-place record of the latest
 * SharePoint update — not a table waiting for an extraction engine. The field
 * read it as a broken pull because it looks like data that should have filled
 * itself. So the form says the model and the moment it reflects:
 *
 *   Rows come in via Pull → Process → ONM; rep and the three terminations
 *   (ceiling · wall · floor) are yours to write — as of Open <version>.
 *
 * No extraction, no proposals, no doctrine change (RCD² C/W/F stays authored).
 */

import { tr } from "./i18n.js";
import { bidContext } from "./state/stores.js";

export const RCD2_MODEL_LINE =
  "RCD² terminations are the per-place record of your latest SharePoint update: rows come in via Pull → Process → ONM; rep and the three terminations (ceiling · wall · floor) are yours to write.";

export const RCD2_AS_OF_NO_BID = "no bid open yet";

/**
 * "as of Open <version>" from the live bid context — never a clock, never invented.
 * @param {object|null|undefined} ctx bidContext value
 */
export function rcd2AsOfLabel(ctx) {
  const version = String(ctx?.version || "").trim();
  const run = String(ctx?.computeRunId || "").trim();
  const stamp = version || run;
  if (!stamp) return tr(RCD2_AS_OF_NO_BID);
  return `${tr("as of Open")} ${stamp}`;
}

/**
 * Paint (idempotent per host) the model line + as-of stamp.
 * @param {HTMLElement|null} host
 * @param {{ ctx?: object|null, document?: Document }} [opts]
 */
export function paintRcd2ModelLine(host, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument || document;
  let p = host.querySelector("[data-rcd2-model]");
  if (!p) {
    p = doc.createElement("p");
    p.className = "rcd-meaning";
    p.setAttribute("data-rcd2-model", "1");
    // The hook older specs and the hollow-state paint read — same honesty, fewer words.
    p.dataset.rcdManualHonesty = "1";
    host.appendChild(p);
  }
  const ctx = Object.prototype.hasOwnProperty.call(opts, "ctx") ? opts.ctx : _liveCtx();
  p.textContent = `${tr(RCD2_MODEL_LINE)} ${rcd2AsOfLabel(ctx)}.`;
  return p;
}

function _liveCtx() {
  try {
    return bidContext.get();
  } catch {
    return null;
  }
}

export default { RCD2_MODEL_LINE, rcd2AsOfLabel, paintRcd2ModelLine };
