/**
 * STEP Decisions vacant / fault face — TARGET_STATE P6 hop 74.
 * Callers own copy; this module never invents a label.
 */

import { pathwayButton } from "./pathway_button.js";
import { paintVacant } from "./ui/vacant.js";
import { paintFault } from "./ui/fault.js";

/**
 * @param {HTMLElement|null} host
 * @param {{
 *   does: string,
 *   pathways?: [string, object][],
 *   kind?: "vacant"|"fault",
 *   basis?: string,
 *   document?: Document,
 * }} opts
 * @returns {HTMLElement|null}
 */
export function paintStepDecisionsFace(host, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument || document;
  host.innerHTML = "";
  const kind = opts.kind === "fault" ? "fault" : "vacant";
  const paint = kind === "fault" ? paintFault : paintVacant;
  const node = paint({
    does: opts.does,
    basis: opts.basis || (kind === "fault" ? "unread" : "honest vacant"),
    pathway: (opts.pathways || []).map(([label, payload]) =>
      pathwayButton(label, payload, { document: doc }),
    ),
    document: doc,
  });
  if (node) host.appendChild(node);
  return node;
}
