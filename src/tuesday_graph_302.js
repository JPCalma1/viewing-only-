/** Tuesday Graph /content 302 — I-01 only. */

import { tr } from "./i18n.js";

export const GRAPH_302_LINE = "Graph /content is 302 — Pull follows the preauth URL.";

export function paintTuesdayGraph302(host, stats, opts = {}) {
  const doc = opts.document || host?.ownerDocument || (typeof document !== "undefined" ? document : null);
  if (!doc) return null;
  let el = doc.querySelector("[data-role='tuesday-graph-302']");
  if (!el) {
    el = doc.createElement("p");
    el.setAttribute("data-role", "tuesday-graph-302");
    el.setAttribute("aria-label", tr(GRAPH_302_LINE));
    (host || doc.body).appendChild(el);
  }
  const blob = stats && typeof stats === "object" ? stats : {};
  const n302 = Number(blob.content302 || 0);
  const pre = Number(blob.preauthGets || 0);
  if (n302 > 0) el.setAttribute("data-content-302", String(n302));
  else el.removeAttribute("data-content-302");
  if (pre > 0) el.setAttribute("data-preauth", String(pre));
  else el.removeAttribute("data-preauth");
  el.textContent = n302 > 0 ? `${tr(GRAPH_302_LINE)} ${n302}` : "";
  return el;
}
