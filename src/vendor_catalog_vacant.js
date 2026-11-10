/**
 * Vendor Catalog vacant / fault face — TARGET_STATE P6 hop 82.
 * Callers own copy; this module never invents a label.
 */

import { pathwayButton } from "./pathway_button.js";
import { paintFailStatus } from "./status_pathway.js";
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
 *   extra?: HTMLElement[],
 * }} opts
 * @returns {HTMLElement|null}
 */
export function paintVendorCatalogFace(host, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument || document;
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
  if (!node) return null;
  for (const extra of opts.extra || []) {
    if (extra) node.appendChild(extra);
  }
  host.appendChild(node);
  return node;
}

/**
 * @param {HTMLElement|null} host
 * @param {string} prefix
 * @param {unknown} error
 * @param {Document} [doc]
 * @returns {HTMLElement|null}
 */
export function paintVendorCatalogFail(host, prefix, error, doc) {
  if (!host) return null;
  const d = doc || host.ownerDocument || document;
  const node = paintFault({ basis: "unread", document: d });
  if (!node) return null;
  paintFailStatus(node, prefix, error);
  host.appendChild(node);
  return node;
}
