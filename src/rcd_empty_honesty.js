/**
 * Empty RCD¹ after Open STP+CAD — field UAT leftover 2026-09-03.
 *
 * Open snapshot can hold STP + CAD while the table stays empty. Process
 * extract is PDF notes + table cells → `rcd_baseline_proposals.csv`. Graph
 * does not scrape cells. RCD² C·W·F stays authored. Never mock rows.
 * Leftover Process after Open is not the next click (#121).
 * Next click lands From SharePoint (`rcd_pdf_notes_pull.js`) so the
 * operator can tick .pdf — not the computer drop zone.
 */

import {
  RCD_PDF_NOTES_LABEL,
  RCD_PDF_NOTES_PANEL,
  rcdPdfNotesPathwayPayload,
} from "./rcd_pdf_notes_pull.js";
import { rcdEmptyNextAfterExtract } from "./rcd_pdf_notes_landed.js";
import { appendStoppedMe } from "./stopped_me.js";

// Field 2026-09-08 (a field user, CAD-only bid): "the platform asks us to attach an RCD manually".
// The line names the cause in plain words — no PDF pages — and the one move that changes it.
export const RCD_EMPTY_NO_PROPOSALS_LINE =
  "Nothing to read yet: this bid has CAD files but no PDF pages. " +
  "The design-intent pass (RCD¹) is read from the tender's PDF — notes, keynotes, finish legends, schedules — not from STP or DWG geometry. " +
  "Pull the design-intent PDF from SharePoint into this bid, then Request reprocess. Room rows (RCD²) stay yours.";

export const RCD_EMPTY_NEXT_LABEL = RCD_PDF_NOTES_LABEL;

export const RCD_EMPTY_NEXT_PANEL = RCD_PDF_NOTES_PANEL;

/** Why the table did not grow — never a mocked row. */
export function rcdEmptyHonestyLine() {
  return RCD_EMPTY_NO_PROPOSALS_LINE;
}

/** Real next click when extract is not STP·CAD — not leftover Process. */
export function rcdEmptyNextPathway() {
  return Object.freeze({
    ...rcdPdfNotesPathwayPayload(),
    label: RCD_EMPTY_NEXT_LABEL,
  });
}

/**
 * Paint why + pathway. `includeLine: false` when the host already named why.
 * @param {object} opts
 * @param {HTMLElement} opts.host
 * @param {(tag: string, opts?: object, kids?: any) => HTMLElement} opts.el
 * @param {(label: string, payload: object, extras?: object) => HTMLElement} [opts.pathwayButton]
 * @param {(s: string) => string} [opts.tr]
 * @param {boolean} [opts.includeLine]
 * @param {boolean} [opts.primary]
 * @param {object|null} [opts.extraction]
 * @param {object|null} [opts.urls]
 * @returns {HTMLElement|null}
 */
export function appendRcdEmptyHonesty(opts) {
  const { host, el } = opts || {};
  if (!host || typeof el !== "function") return host || null;
  const t = typeof opts.tr === "function" ? opts.tr : (s) => s;
  const pathBtn = typeof opts.pathwayButton === "function" ? opts.pathwayButton : null;
  const next = rcdEmptyNextAfterExtract({
    extraction: opts.extraction,
    urls: opts.urls,
    ...(Object.prototype.hasOwnProperty.call(opts, "staged")
      ? { staged: opts.staged }
      : {}),
    ...(Object.prototype.hasOwnProperty.call(opts, "stagedServer")
      ? { stagedServer: opts.stagedServer }
      : {}),
  });
  host.dataset.rcdEmptyHonestyPath = "1";
  host.dataset.rcdEmptyNext = next.kind;
  if (opts.includeLine !== false) {
    const why = el("p", {
      cls: "rcd-empty-honesty",
      text: t(
        next.kind === "landed" || next.kind === "staged" || next.kind === "staged-server"
          ? next.line
          : RCD_EMPTY_NO_PROPOSALS_LINE,
      ),
    });
    why.dataset.rcdEmptyHonesty = "1";
    host.appendChild(why);
  }
  if (typeof pathBtn === "function") {
    host.appendChild(
      pathBtn(t(next.label), next.payload, {
        primary: opts.primary !== false,
        next: opts.primary !== false,
      }),
    );
  }
  // The honest empty asks one question back — aggregate, no name (FRICTION_EVIDENCE.md v3).
  appendStoppedMe(host, { face: `rcd_empty_${next.kind}`, panel: "rcd" });
  return host;
}

export default {
  rcdEmptyHonestyLine,
  rcdEmptyNextPathway,
  appendRcdEmptyHonesty,
};
